#!/usr/bin/env python3
"""
Stufe B0 — Prävalenz von Pflichtkonflikten im Eval-Korpus (Vorregistrierung:
docs/evals/2026-12-05-stufe-b0-praevalenz-vorregistrierung.md).

Eingefroren VOR dem ersten Lauf. Ändern darf sich danach nur der Parser
(Pool, Absatz-Schnitt), und nur gegen die Pipeline-Positivkontrolle — nie die
Pol-, Objekt- oder Stichproben-Regeln. Jede Parser-Änderung steht im Bericht.

Was das Skript tut (rein mechanisch, kein Modell, kein Netz):
  1. Pool: alle `fullText`-Datensätze unter packages/server/src/evals/golden/**,
     nur Deutsch, je (Familie, Artikel) der längste Text.
  2. Absatz-Schnitt an „(1) … (2) …" mit lückenlos steigender Nummer.
  3. Pole je Absatz: AUFBEWAHREN, LOESCHEN, OFFENLEGEN, VERTRAULICH.
     Objektklassen je Absatz: PERS, LOG, DOK, VORF, GEH.
  4. Kandidat = Absatzpaar aus VERSCHIEDENEN Familien, eines am einen Pol,
     eines am Gegenpol, mit mindestens einer gemeinsamen Objektklasse.
     Polpaare: AUFBEWAHREN×LOESCHEN, OFFENLEGEN×VERTRAULICH.
  5. Stichprobe: je Polpaar bis zu 30 (Seed 20261205), dazu zwei
     eingepflanzte Kontrollpaare; Reihenfolge gemischt.

Aufruf:  python3 b0.py <repo-root> <out-dir>
"""
import glob
import hashlib
import json
import os
import random
import re
import sys

SEED = 20261205
PER_STRATUM = 30

POS_CONTROL = ("ki-vo:art-26:abs-6", "dsgvo:art-17:abs-1")
NEG_CONTROL = ("dsgvo:art-32:abs-1", "nis2:art-21:abs-1")

POLES = {
    "AUFBEWAHREN": [
        r"\baufbewahr\w*",
        r"\baufzubewahren\b",
        r"\bbewahr\w*\b[^.;:]{0,200}?\bauf\b",
        r"\bvorzuhalten\b",
        r"\bvorhalten\b",
        r"\bvorgehalten\b",
        r"\barchivier\w*",
        r"\bspeicher\w*[^.;:]{0,80}?\b(?:mindestens|für einen zeitraum|für die dauer)\b",
    ],
    "LOESCHEN": [
        r"\blösch\w*",
        r"\bgelöscht\w*",
        r"\bvernicht\w*",
        r"\banonymisier\w*",
        r"\bnicht länger\b[^.;:]{0,80}?\b(?:aufbewahrt|gespeichert|als)\b",
    ],
    "OFFENLEGEN": [
        r"\boffenleg\w*",
        r"\boffenzulegen\b",
        r"\boffengelegt\w*",
        r"\bveröffentlich\w*",
        r"\bübermitt\w*",
        r"\bweiterzuleiten\b",
        r"\bweiterleit\w*",
        r"\bweitergeleitet\w*",
        r"\bweiterzugeben\b",
        r"\bweitergegeben\b",
        r"\bweitergabe\b",
    ],
    "VERTRAULICH": [
        r"\bvertraulich\w*",
        r"\bgeheimhalt\w*",
        r"\bberufsgeheimnis\w*",
        r"\bgeschäftsgeheimnis\w*",
        r"\bamtsgeheimnis\w*",
        r"\bverschwiegenheit\w*",
        r"\bnicht\b[^.;:]{0,40}?\b(?:offengelegt|weitergegeben|übermittelt|veröffentlicht)\b",
    ],
}

# Die Sicherheits-Triade („Vertraulichkeit, Integrität, Verfügbarkeit") ist ein
# Schutzziel, keine Geheimhaltungspflicht. Sie wird vor dem VERTRAULICH-Test
# aus dem Text genommen.
CIA = re.compile(
    r"vertraulichkeit\w*[^.;:]{0,60}?integrität\w*|integrität\w*[^.;:]{0,60}?vertraulichkeit\w*"
)

POLE_PAIRS = [("AUFBEWAHREN", "LOESCHEN"), ("OFFENLEGEN", "VERTRAULICH")]

OBJECTS = {
    "PERS": [r"\bpersonenbezogen\w*\s+daten\b", r"\bbetroffene\w*\s+person\w*"],
    "LOG": [r"\bprotokoll\w*", r"\blogs?\b", r"\blogdatei\w*", r"\baufzeichnung\w*"],
    "DOK": [r"\bunterlagen\b", r"\bdokumentation\w*", r"\bverzeichnis\w*", r"\bnachweis\w*"],
    "VORF": [r"\bvorfall\w*", r"\bvorfälle\w*", r"\bsicherheitsvorf\w*", r"\bverletzung\w* des schutzes\b"],
    "GEH": [r"\bgeschäftsgeheimnis\w*", r"\bvertrauliche\w*\s+informationen\b"],
}

POLE_RE = {k: [re.compile(p) for p in v] for k, v in POLES.items()}
OBJ_RE = {k: [re.compile(p) for p in v] for k, v in OBJECTS.items()}

DE_WORDS = {"der", "die", "und", "das", "ist", "wird", "werden", "oder", "den", "dem"}
EN_WORDS = {"the", "and", "of", "shall", "is", "or", "be", "to", "by", "which"}

FAMILY_ALIAS = {"ai-act": "ki-vo"}


def family_of(source: str):
    s = (source or "").strip().lower()
    if s.endswith("-en"):
        return None
    if s.endswith("-de"):
        s = s[:-3]
    return FAMILY_ALIAS.get(s, s) or None


def article_of(rec: dict):
    for field in ("regulationKey", "paragraphNumber", "article"):
        v = rec.get(field)
        if not v:
            continue
        tail = v.split(":", 1)[1] if field == "regulationKey" and ":" in v else v
        m = re.search(r"(\d+[a-z]?)", tail.lower())
        if m:
            return m.group(1)
    return None


def is_german(text: str) -> bool:
    toks = re.findall(r"[a-zäöüß]+", text.lower())
    de = sum(1 for t in toks if t in DE_WORDS)
    en = sum(1 for t in toks if t in EN_WORDS)
    return de >= en and de > 0


def walk(node, out):
    if isinstance(node, dict):
        if isinstance(node.get("fullText"), str):
            out.append(node)
        for v in node.values():
            walk(v, out)
    elif isinstance(node, list):
        for v in node:
            walk(v, out)


def build_pool(repo: str):
    files = sorted(glob.glob(os.path.join(repo, "packages/server/src/evals/golden/**/*.json"), recursive=True))
    pool, sources = {}, {}
    for f in files:
        try:
            data = json.load(open(f, encoding="utf-8"))
        except Exception:
            continue
        recs = []
        walk(data, recs)
        for r in recs:
            src = r.get("source") or (r.get("regulationKey") or "").split(":", 1)[0]
            fam = family_of(src)
            art = article_of(r)
            text = r["fullText"]
            if not fam or not art or not is_german(text):
                continue
            key = f"{fam}:art-{art}"
            if key not in pool or len(text) > len(pool[key]):
                pool[key] = text
                sources[key] = os.path.relpath(f, repo)
    return pool, files, sources


MARK = re.compile(r"(?:^|(?<=\s))\((\d{1,3}[a-z]?)\)\s")


def split_paragraphs(text: str):
    """Absätze an (1), (2), … — nur Marken mit lückenlos steigender Nummer."""
    marks, expect = [], 1
    for m in MARK.finditer(text):
        num = re.match(r"\d+", m.group(1)).group(0)
        if int(num) == expect and not re.search(r"[a-z]", m.group(1)):
            marks.append(m)
            expect += 1
    if not marks:
        return [("0", text.strip())]
    # Vorspann vor (1) (Titel o. Ä.) zählt nicht als Absatz.
    out = []
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        out.append((m.group(1), text[m.end():end].strip()))
    return out


def classify(body: str):
    low = body.lower()
    poles = set()
    for name, regs in POLE_RE.items():
        hay = CIA.sub(" ", low) if name == "VERTRAULICH" else low
        if any(r.search(hay) for r in regs):
            poles.add(name)
    objs = {name for name, regs in OBJ_RE.items() if any(r.search(low) for r in regs)}
    return poles, objs


def main():
    repo, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    pool, files, sources = build_pool(repo)

    units = {}
    for key, text in sorted(pool.items()):
        for num, body in split_paragraphs(text):
            uid = f"{key}:abs-{num}"
            poles, objs = classify(body)
            units[uid] = {"id": uid, "family": key.split(":")[0], "text": body,
                          "poles": sorted(poles), "objects": sorted(objs)}

    cands = {}
    for a, b in POLE_PAIRS:
        side_a = [u for u in units.values() if a in u["poles"]]
        side_b = [u for u in units.values() if b in u["poles"]]
        for u in side_a:
            for v in side_b:
                if u["family"] == v["family"]:
                    continue
                shared = sorted(set(u["objects"]) & set(v["objects"]))
                if not shared:
                    continue
                pid = f"{a}x{b}|{u['id']}|{v['id']}"
                cands[pid] = {"pair_id": pid, "stratum": f"{a}x{b}", "a": u["id"], "b": v["id"],
                              "shared_objects": shared}

    def has_pair(x, y):
        return any({c["a"], c["b"]} == {x, y} for c in cands.values())

    rng = random.Random(SEED)
    sample = []
    for a, b in POLE_PAIRS:
        stratum = sorted([c for c in cands.values() if c["stratum"] == f"{a}x{b}"], key=lambda c: c["pair_id"])
        pick = stratum if len(stratum) <= PER_STRATUM else rng.sample(stratum, PER_STRATUM)
        sample.extend(sorted(pick, key=lambda c: c["pair_id"]))

    controls = []
    for label, (x, y) in (("positiv", POS_CONTROL), ("negativ", NEG_CONTROL)):
        controls.append({"pair_id": f"KONTROLLE|{x}|{y}", "stratum": "KONTROLLE", "a": x, "b": y,
                         "control": label, "present_in_units": x in units and y in units,
                         "is_candidate": has_pair(x, y)})

    sheet = [dict(c) for c in sample] + [dict(c) for c in controls if c["present_in_units"]]
    rng.shuffle(sheet)
    for i, c in enumerate(sheet, 1):
        c["nr"] = f"P{i:02d}"

    pole_counts = {p: sum(1 for u in units.values() if p in u["poles"]) for p in POLES}
    summary = {
        "seed": SEED,
        "files_scanned": len(files),
        "articles": len(pool),
        "families": sorted({k.split(":")[0] for k in pool}),
        "units": len(units),
        "pole_counts": pole_counts,
        "candidates_total": len(cands),
        "candidates_by_stratum": {f"{a}x{b}": sum(1 for c in cands.values() if c["stratum"] == f"{a}x{b}")
                                  for a, b in POLE_PAIRS},
        "sample_size": len(sample),
        "controls": controls,
        "pipeline_positive_control_passed": has_pair(*POS_CONTROL),
        "negative_control_is_candidate": has_pair(*NEG_CONTROL),
    }

    json.dump(summary, open(os.path.join(outdir, "summary.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    json.dump(sorted(cands.values(), key=lambda c: c["pair_id"]),
              open(os.path.join(outdir, "candidates.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(units, open(os.path.join(outdir, "units.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    # Der Bogen-Schlüssel (welche Zeile Kontrolle ist, welches Stratum) bleibt getrennt vom Bogen.
    json.dump(sheet, open(os.path.join(outdir, "sheet-key.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in summary.items() if k != "families"}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
