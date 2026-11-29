# ADR-0014: Die Mission ist das Rückgrat — Rail, Linse und Abschnitt

- **Status:** Accepted (2026-11-29, Matthias Ganzmann). Die Entscheidungen hat der PO am 29.11. einzeln getroffen und den Entwurf freigegeben; den Wortlaut dieses ADR hat er noch nicht gegengelesen.
- **Datum:** 2026-11-29
- **Entscheidet:** Entwurf „Eine Welt, ein Rahmen“, Entscheidung E1
- **Ändert:** ADR-0005 Lock 2 und Lock 6; verallgemeinert das Addendum zu Lock 7
- **Baut auf:** ADR-0005 (eine persistente 3D-Welt) · ADR-0003 (Conformance) · `docs/superpowers/specs/2026-11-29-eine-welt-ein-rahmen-design.md` · `docs/evals/funktionspfade/README.md` · `docs/strategy/mission-graph.json`

## Kontext

ADR-0005 hat die sechs ADM-Stationen zum sichtbaren Rückgrat gemacht (Lock 2) und je Station höchstens drei bis vier Aktionen plus ⌘K als einzige Vollliste vorgesehen (Lock 6). Eine „parallele Landkarte“ neben der ADM-Achse hat es ausdrücklich verworfen.

Seitdem ist gemessen worden (Code-Stand `191f074`, Details in `docs/evals/funktionspfade/README.md`):

- Der Client kann 299 Funktionen auslösen, 190 davon im Projekt. Mit drei bis vier Aktionen je Station sind sie nicht erreichbar; in der v2-Shell verlassen deshalb 18 von 26 Inhaltskanten die Welt.
- Eine Vollliste hinter einer Eingabezeile wäre für 159 von 190 Funktionen langsamer als die heutigen Menüs.
- Die vier Missionen aus dem Mission-Graph brauchen heute 5 bis 8 Klicks, 19 bis 29 Bits Auswahl-Last und 4 bis 7 Ortswechsel. Als geführte Kette sind es 6 bis 7 Klicks, 6 bis 7 Bits und kein Ortswechsel.
- Nur eine dieser Missionen ist die ADM-Runde. Die Leiter „Model check“ und die Kette „vom Gesetz zum Attest“ folgen nicht den sechs Phasen.

Der Entwurf vom 29.11. hatte zuerst fünf Linsen als ersten Navigator vorgesehen. Das wäre die zweite Landkarte gewesen, die ADR-0005 verworfen hat.

## Entscheidung

**E1 — Die Rail zeigt die gewählte Mission.** Eine Mission ist eine Kette von Fragen aus dem Mission-Graph. Die Rail zeigt ihre Schritte in Reihenfolge: erledigt, aktuell, offen. Es gibt weiterhin genau eine Rail; ihr Inhalt wechselt mit der Mission. Die ADM-Runde ist eine Mission, deren Schritte die sechs Phasen sind. Das ändert Lock 2.

**E2 — Die Phase bleibt die Einheit des Fortschritts.** `journeyStore` behält die Abschluss-Logik und den Zeiger auf die aktuelle Phase. Die Namen aus Lock 10 (Vision · Model · Explore · Plan · Govern · Track) bleiben die Schritte der ADM-Runde.

**E3 — Ein Schritt verallgemeinert die Station.** Ein Schritt ist: wo man steht (Tiefe und Linse), eine Hauptaktion, und das Sheet, das dazugehört. Ein Klick auf einen Schritt stellt das ein.

**E4 — Direkter Zugang über Linse und Abschnitt.** Jede Sicht ist ein Abschnitt genau einer von fünf Linsen (Plain · Risk · Cost · Duties · Change), höchstens sieben je Linse. Die Abschnitte der aktiven Linse stehen sichtbar neben der Linsen-Auswahl. Linse und Abschnitt sind Werkzeuge, keine Orte, und funktionieren ohne Mission. Das ersetzt die Deckelung aus Lock 6. Die Eingabezeile (⌘K) bleibt Suche und Rückfall, nicht der Hauptweg.

**E5 — Was leuchtet, bestimmen Linse und Schritt.** Das Addendum zu Lock 7 (`stationSalience`: Wichtigkeit je Station) gilt weiter, aber je Linse statt je Station. Ein Schritt darf den Stamm der Linse durch seine eigenen Objekte ersetzen.

**E6 — Nichts wird ausgeblendet.** Ein Schritt, dessen Voraussetzung fehlt, bleibt sichtbar und sagt, was fehlt. Kein Abschnitt verschwindet je nach Phase. Das schärft Lock 3 (freie Landkarte, kein Riegel).

**Unverändert aus ADR-0005:** Lock 1 (Klarheit vor Erlebnis), Lock 3, Lock 4 (Conformance komponieren), Lock 5 (die World mountet nie ab, Sheet über World), Lock 8 (zwei Tempi), Lock 9 (additive v2-Shell bis zum Cutover), Lock 10 (Klartext-Namen).

## Betrachtete Optionen

| Option | Folgelast | Zielwirkung |
|---|---|---|
| **Mission als Rückgrat (gewählt)** | Rail verallgemeinern; Missions-Fortschritt speichern (für zwei Missionen vorhanden, für die übrigen ein Feld am Server) | ↑G2 (ein Viertel der Auswahl-Last, kein Ortswechsel in den Ketten) · ↑G5 |
| Linse als erster Navigator | fünf Linsen als zweite Landkarte neben der ADM-Achse | ↑G2 für den direkten Zugang · widerspricht ADR-0005 Q2-B |
| Stationen bleiben der Navigator, jede trägt ihre Abschnitte | die Linse entfällt als eigene Achse; „Plan“ trägt rund zehn Abschnitte | ADR-0005 bleibt unberührt · ↓G2 (was man sieht, hängt daran, wo man im Ablauf steht) |
| Eingabezeile als einzige Vollliste (Lock 6 wörtlich) | keine | ↓G2 (für 159 von 190 Funktionen langsamer als heute) |

## Konsequenzen

**Positiv**

- Jede Sicht ist höchstens zwei Klicks entfernt, jede Funktion höchstens drei; die 40 Funktionen mit vier Klicks entfallen.
- Die Ketten des Mission-Graphen bekommen einen Ort in der Oberfläche. Bisher standen sie nur in einer Datei.
- Die ADM-Sprache bleibt: als Mission, als Abzeichen und als Motor des Fortschritts.

**Negativ / Aufwand**

- Zwei neue Begriffe für den Nutzer (Mission, Linse). Ob sie sich von selbst erklären, ist nicht gemessen; der Entwurf sieht dafür einen Modellierversuch vor.
- Die Zuordnung von 23 Abschnitten zu fünf Linsen ist eine Setzung, kein Befund.
- Die Zahlen stammen aus einem Modell für den geübten Nutzer; im Browser nachgespielt sind 12 von 190 Pfaden.
- `CONTEXT.md` braucht die neuen Begriffe (Rahmen, Linse, Abschnitt, Mission, Karte) und die erweiterte Bedeutung von Rail.

**Nicht-Ziele**

- Kein Ersetzen der ADM-Logik.
- Keine Rollen und kein Besitz von Gruppen oder Ebenen.

## Verwandt

ADR-0005 (geändert in Lock 2 und Lock 6) · ADR-0003 · Entwurf „Eine Welt, ein Rahmen“ (weitere Entscheidungen des Tages: Streichliste, erster Blick am Schritt der Mission, Grün als Marke und Cyan als Arbeitsfläche, „From law to attest“ als erste weitere Mission, Undo über Umkehr-Aufrufe) · nächster Schritt: Pre-Flight für den Slice „Rahmen“.
