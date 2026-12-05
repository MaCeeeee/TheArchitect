#!/usr/bin/env python3
"""
Gegenrechnung zu KonfliktLesarten.lean — KEIN Beweis, sondern eine unabhängige
Nachrechnung jeder Zahl und jeder Aussage, die die Lean-Datei behauptet.

Liest die Theoreme mit Zahlen direkt aus der .lean-Datei und prüft sie gegen
eine Python-Fassung derselben Definitionen. Fällt eine Zahl auseinander, ist
entweder die Lean-Aussage oder dieses Spiegelbild falsch — beides muss man
dann ansehen.

Aufruf:  python3 pruefe.py
"""
import itertools
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LEAN = open(os.path.join(HERE, "KonfliktLesarten.lean"), encoding="utf-8").read()


def lesart(n):
    return {"v": n % 2 == 1, "a": n // 2 % 2 == 1, "t": n // 4 % 2 == 1, "j": n // 8 % 2 == 1}


ALLE = [lesart(n) for n in range(16)]
ZUL = [x for x in ALLE if x["v"] and x["a"]]


def folge(x):
    if not x["v"] and not x["a"]:
        return "konflikt"
    if x["v"] and not x["a"]:
        return "loeschen"
    if not x["v"] and x["a"]:
        return "aufbewahren"
    return "aufbewahren" if x["t"] else "loeschen"


def kollision(x):
    return folge(x) == "konflikt"


def erfuellt(d, x):
    f = folge(x)
    if d == "klartextAufbewahren":
        return f == "aufbewahren"
    if d == "loeschen":
        return f == "loeschen"
    return f == "aufbewahren" or x["j"]


def umdrehen(k, x):
    y = dict(x)
    y[k] = not y[k]
    return y


FUNKTIONEN = {
    "folge": folge,
    "kollision": kollision,
    "(erfuellt .pseudonymTrennung)": lambda x: erfuellt("pseudonymTrennung", x),
}
MENGEN = {"alle": ALLE, "zulaessige": ZUL}

fehler = []


def check(name, ok):
    print(("ok    " if ok else "FALSCH") + "  " + name)
    if not ok:
        fehler.append(name)


# 1. Alle Einfluss-Theoreme aus der Lean-Datei
pat = re.compile(r"theorem (\w+) : einfluss (.+?) \.(V|A|T|J) (alle|zulaessige) = \((\d+), (\d+)\)")
n_inf = 0
for m in pat.finditer(LEAN):
    name, g, k, S, z, n = m.groups()
    f = FUNKTIONEN[g]
    menge = MENGEN[S]
    kipper = sum(1 for x in menge if f(x) != f(umdrehen(k.lower(), x)))
    check(f"{name}: {kipper}/{len(menge)} == {z}/{n}", (kipper, len(menge)) == (int(z), int(n)))
    n_inf += 1
check(f"Einfluss-Theoreme gefunden: {n_inf} (erwartet 16 = alle Zeilen „theorem inf_…“)", n_inf == len(re.findall(r"^theorem inf_", LEAN, re.M)) == 16)

# 2. Mengen und Zählungen
check("alle_laenge = 16", len(ALLE) == 16)
check("alle_vollstaendig (16 verschiedene Lesarten)", len({tuple(x.values()) for x in ALLE}) == 16)
check("zulaessige_laenge = 4", len(ZUL) == 4)
check("kollisionen_alle = 4", sum(map(kollision, ALLE)) == 4)
check("kollisionen_zulaessig = 0", sum(map(kollision, ZUL)) == 0)

# 3. Die Sätze aus Abschnitt 3 und 4
B = [False, True]
check("woertlich_kollision", all(kollision({"v": False, "a": False, "t": t, "j": j}) for t in B for j in B))
check("zulaessig_keine_kollision", not any(kollision({"v": True, "a": True, "t": t, "j": j}) for t in B for j in B))
check("zwei_lesarten", all(folge({"v": True, "a": True, "t": True, "j": j}) == "aufbewahren"
                           and folge({"v": True, "a": True, "t": False, "j": j}) == "loeschen" for j in B))
check("keine_eindeutige_folge",
      len({folge({"v": True, "a": True, "t": t, "j": j}) for t in B for j in B}) > 1)
check("klartext_nicht_robust", not any(erfuellt("klartextAufbewahren", {"v": True, "a": True, "t": False, "j": j}) for j in B))
check("loeschen_nicht_robust", not any(erfuellt("loeschen", {"v": True, "a": True, "t": True, "j": j}) for j in B))
check("pseudonym_robust_gdw_J", all(
    all(erfuellt("pseudonymTrennung", {"v": True, "a": True, "t": t, "j": j}) for t in B) == j for j in B))
check("einziges_robustes_design", [d for d in ("klartextAufbewahren", "loeschen", "pseudonymTrennung")
                                   if all(erfuellt(d, {"v": True, "a": True, "t": t, "j": True}) for t in B)]
      == ["pseudonymTrennung"])

# 4. PCA-Abschnitt: Randverteilung 8/16, Kovarianz 0
check("randverteilung", all(sum(x[k] for x in ALLE) == 8 for k in "vatj"))
check("kovarianz_null", all(16 * sum(x[k] and x[l] for x in ALLE) == 8 * 8
                            for k, l in itertools.combinations("vatj", 2)))

print()
print("Alle Aussagen stimmen." if not fehler else f"{len(fehler)} Abweichung(en): {fehler}")
sys.exit(1 if fehler else 0)
