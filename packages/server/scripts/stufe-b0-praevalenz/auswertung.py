#!/usr/bin/env python3
"""
Auswertung Stufe B0 — wendet die vorregistrierten Urteilsregeln an.
Regeln: docs/evals/2026-12-05-stufe-b0-praevalenz-vorregistrierung.md, Abschnitt „Urteil".

Aufruf:  python3 auswertung.py <out-dir> [antworten.csv] [maschinen-schluessel.json]
"""
import csv
import json
import math
import os
import sys

K = {"K1", "K2"}
N = {"Na", "No", "Nd", "Np", "Nh", "Ns"}
VALID = K | N | {"U"}


# ── Jeffreys-Intervall (wie packages/server/src/evals/proportionInterval.ts) ──
def _betacf(x, a, b):
    qab, qap, qam = a + b, a + 1.0, a - 1.0
    c, d = 1.0, 1.0 - qab * x / qap
    d = 1.0 / (d if abs(d) > 1e-300 else 1e-300)
    h = d
    for m in range(1, 300):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d; d = 1.0 / (d if abs(d) > 1e-300 else 1e-300)
        c = 1.0 + aa / c; c = c if abs(c) > 1e-300 else 1e-300
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d; d = 1.0 / (d if abs(d) > 1e-300 else 1e-300)
        c = 1.0 + aa / c; c = c if abs(c) > 1e-300 else 1e-300
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < 1e-12:
            break
    return h


def betainc(x, a, b):
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    lbeta = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b)
    front = math.exp(lbeta + a * math.log(x) + b * math.log(1 - x))
    if x < (a + 1) / (a + b + 2):
        return front * _betacf(x, a, b) / a
    return 1.0 - front * _betacf(1 - x, b, a) / b


def beta_quantile(p, a, b):
    lo, hi = 0.0, 1.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if betainc(mid, a, b) < p:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def jeffreys(k, n, alpha=0.05):
    if n == 0:
        return None
    lo = 0.0 if k == 0 else beta_quantile(alpha / 2, k + 0.5, n - k + 0.5)
    hi = 1.0 if k == n else beta_quantile(1 - alpha / 2, k + 0.5, n - k + 0.5)
    return [round(lo, 4), round(hi, 4)]


def cohen_kappa(x, y):
    cats = sorted(set(x) | set(y))
    n = len(x)
    if n == 0:
        return None
    po = sum(1 for a, b in zip(x, y) if a == b) / n
    pe = sum((x.count(c) / n) * (y.count(c) / n) for c in cats)
    return None if pe == 1 else round((po - pe) / (1 - pe), 3)


def collapse(v):
    if v in K:
        return "K"
    if v == "Na":
        return "Na"
    if v in N:
        return "N-rest"
    return "U"


def main():
    outdir = sys.argv[1]
    answers_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(outdir, "antworten.csv")
    key_path = sys.argv[3] if len(sys.argv) > 3 else None
    sheet = {c["nr"]: c for c in json.load(open(os.path.join(outdir, "sheet-key.json"), encoding="utf-8"))}
    summary = json.load(open(os.path.join(outdir, "summary.json"), encoding="utf-8"))

    human = {}
    for row in csv.DictReader(open(answers_path, encoding="utf-8")):
        v = (row.get("urteil") or "").strip()
        if v:
            if v not in VALID:
                sys.exit(f"Ungültiges Urteil {v!r} in {row['nr']}")
            human[row["nr"]] = {"urteil": v, "merkmale": row.get("merkmale", ""), "notiz": row.get("notiz", "")}

    missing = [nr for nr in sheet if nr not in human]
    if missing:
        sys.exit(f"Noch nicht beurteilt: {', '.join(sorted(missing))}")

    # ── Rater-Kontrolle ──
    rater = {}
    for nr, c in sheet.items():
        if c.get("control") == "positiv":
            rater["positiv"] = human[nr]["urteil"] in K
        if c.get("control") == "negativ":
            rater["negativ"] = human[nr]["urteil"] in N
    rater_ok = all(rater.values())

    rows = [(nr, c, human[nr]["urteil"]) for nr, c in sheet.items() if c["stratum"] != "KONTROLLE"]
    n = len(rows)
    k = sum(1 for _, _, v in rows if v in K)
    n_u = sum(1 for _, _, v in rows if v == "U")
    neg = [v for _, _, v in rows if v in N]
    na = neg.count("Na")
    share_na = na / len(neg) if neg else 0.0
    k2 = sum(1 for _, _, v in rows if v == "K2")

    if k >= 3:
        praevalenz = "TRAEGT"
    elif k <= 1:
        praevalenz = "KILL"
    else:
        praevalenz = "RUHT"

    if na >= 5 and share_na >= 0.25:
        polyeder = "TRAEGT"
    elif na <= 2 or share_na < 0.10:
        polyeder = "KILL"
    else:
        polyeder = "ZWISCHENZONE"

    strata = {}
    for s, total in summary["candidates_by_stratum"].items():
        rs = [v for _, c, v in rows if c["stratum"] == s]
        ks = sum(1 for v in rs if v in K)
        ci = jeffreys(ks, len(rs))
        strata[s] = {"n": len(rs), "konflikte": ks, "quote_ci95": ci, "kandidaten_gesamt": total,
                     "hochgerechnet_ci95": [round(ci[0] * total, 1), round(ci[1] * total, 1)] if ci else None}

    result = {
        "rater_kontrolle": rater, "rater_ok": rater_ok,
        "n_stichprobe": n, "konflikte_K1_K2": k, "davon_K2_im_text_aufgeloest": k2, "unklar_U": n_u,
        "nicht_konflikte": len(neg), "davon_Na_bedingungen_disjunkt": na, "anteil_Na": round(share_na, 3),
        "verteilung": {c: sum(1 for _, _, v in rows if v == c) for c in sorted(VALID)},
        "strata": strata,
        "urteil_praevalenz": praevalenz if rater_ok else "KEIN_URTEIL (Rater-Kontrolle)",
        "urteil_polyeder": polyeder if rater_ok else "KEIN_URTEIL (Rater-Kontrolle)",
        "merkmale_Na": [human[nr]["merkmale"] for nr, c, v in rows if v == "Na" and human[nr]["merkmale"]],
    }

    if key_path and os.path.exists(key_path):
        machine = json.load(open(key_path, encoding="utf-8"))
        mm = {m["nr"]: m["urteil"] for m in machine}
        common = [nr for nr, _, _ in rows if nr in mm]
        hx = [collapse(human[nr]["urteil"]) for nr in common]
        mx = [collapse(mm[nr]) for nr in common]
        result["maschine_kappa_4klassen"] = cohen_kappa(hx, mx)
        result["maschine_n"] = len(common)

    json.dump(result, open(os.path.join(outdir, "ergebnis.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
