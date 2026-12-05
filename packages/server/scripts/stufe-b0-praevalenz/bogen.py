#!/usr/bin/env python3
"""
Erzeugt aus sheet-key.json + units.json den Adjudikationsbogen für den Menschen.

Der Bogen enthält NUR die beiden Absatztexte je Paar und die Fragen — kein
Stratum, keine Pol- oder Objekt-Treffer, keine Kennzeichnung der Kontrollen.
Was die Maschine gefunden hat, darf das Urteil nicht lenken.

Aufruf:  python3 bogen.py <out-dir>
Schreibt: bogen.md, antworten.csv (leere Vorlage)
"""
import csv
import json
import os
import sys

FRAGE = """\
## Wie du antwortest

Je Paar **eine** Kategorie in die Spalte `urteil` von `antworten.csv`:

| Code | Bedeutung |
|---|---|
| **K1** | Echter Konflikt: Derselbe Adressat muss in derselben Lage am selben Objekt Unvereinbares tun, und **kein** Text löst das auf. |
| **K2** | Konflikt, aber **im Text aufgelöst**: Eine der Normen tritt ausdrücklich zurück („sofern … nichts anderes bestimmt", „unbeschadet", Ausnahme mit Verweis). |
| **Na** | Kein Konflikt, weil die **Bedingungen sich ausschließen** — beide Lagen können nicht zugleich eintreten. |
| **No** | Kein Konflikt: **verschiedene Objekte** (z. B. Protokolle ≠ Kundendaten), obwohl dasselbe Stichwort vorkommt. |
| **Nd** | Kein Konflikt: **verschiedene Adressaten**, die nie dieselbe Stelle sind. |
| **Np** | Kein Konflikt: Mindestens ein Absatz enthält **keine Pflicht** des Unternehmens (Definition, Befugnis einer Behörde, Verfahrensregel …). |
| **Nh** | Kein Konflikt: Die Handlungen sind **gar nicht unvereinbar** (das Stichwort täuscht). |
| **Ns** | Kein Konflikt, sonstiger Grund (bitte in `notiz`). |
| **U** | Unklar — ich kann es nicht entscheiden. |

Spalte `merkmale` (freiwillig): Welche Merkmale des Sachverhalts entscheiden es?
Zum Beispiel „Hochrisiko-KI", „Löschantrag liegt vor", „Schwelle 250 MA", „gesetzliche
Aufbewahrungspflicht". Diese Antworten werden das Merkmals-Vokabular für Stufe B1.

Bitte **ohne** Hilfsmittel, die die Paare vorsortieren, und ohne den versiegelten
Maschinen-Schlüssel zu öffnen. Ein Paar dauert erfahrungsgemäß ein bis drei Minuten.
"""


def main():
    outdir = sys.argv[1]
    sheet = json.load(open(os.path.join(outdir, "sheet-key.json"), encoding="utf-8"))
    units = json.load(open(os.path.join(outdir, "units.json"), encoding="utf-8"))
    sheet = sorted(sheet, key=lambda c: c["nr"])

    lines = ["# Stufe B0 — Adjudikationsbogen: Kollidieren diese Pflichten?", "",
             f"{len(sheet)} Paare von Absätzen aus **verschiedenen** Rechtsakten.", "", FRAGE, "---", ""]
    for c in sheet:
        a, b = units[c["a"]], units[c["b"]]
        lines += [f"## {c['nr']}", "",
                  f"**A — {c['a']}**", "", "> " + a["text"].replace("\n", " "), "",
                  f"**B — {c['b']}**", "", "> " + b["text"].replace("\n", " "), "",
                  "---", ""]
    open(os.path.join(outdir, "bogen.md"), "w", encoding="utf-8").write("\n".join(lines))

    with open(os.path.join(outdir, "antworten.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["nr", "urteil", "merkmale", "notiz"])
        for c in sheet:
            w.writerow([c["nr"], "", "", ""])
    print(f"bogen.md + antworten.csv: {len(sheet)} Paare")


if __name__ == "__main__":
    main()
