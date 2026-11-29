# Funktionspfade — Funktionsanalyse des Clients mit kürzesten Bedienpfaden

**Stand:** 2026-11-29 · **Code-Stand:** `191f074` (origin/master) · **Status:** Analyse, kein Ticket

## Was das Skript tut

`funktionspfade.mjs` liest den Client-Quelltext mit dem TypeScript-Parser und rechnet in drei Stufen:

1. **Funktion** = ein Server-Aufruf, den der Client absetzen kann (Methode + Pfad).
2. **Auslöser** = die Komponente, die ihn absetzt. Aufrufe in Stores und Hilfsdateien verfolgt das Skript über den Namen der Aktion bis zur ersten Komponente mit JSX zurück.
3. **Ort** = der Anker, unter dem die Komponente hängt (Toolbar, Sidebar-Abschnitt, PropertyPanel, Seite …), gefunden über den umgekehrten Import-Graphen.

Je Funktion gibt es den kürzesten Weg vom geöffneten Projekt aus, mit drei Kosten:

- **Schritte:** Klicks bis zum Auslösen.
- **Bits:** Summe von log2(n+1) über die Auswahl je Schritt (Hick-Hyman).
- **Zeit:** je Schritt 2,65 s (KLM: M 1,35 + P 1,1 + K 0,2), dazu 0,15 s je Bit.

Für die vier Missionen aus `docs/strategy/mission-graph.json` rechnet es den kürzesten Weg über alle Schritte (dynamische Programmierung über die möglichen Flächen je Schritt) und zählt Ortswechsel und Abzweigungen.

## Aufruf

```bash
node docs/evals/funktionspfade/funktionspfade.mjs <pfad-zum-checkout> --json ergebnis.json
```

Der Checkout braucht `node_modules` (für `typescript`).

## Kernzahlen (191f074)

| Größe | Wert |
|---|---|
| Funktionen | 299 (175 schreibend, 124 lesend), in 47 Familien |
| im Projekt erreichbar | 190 |
| nur im Konto-Bereich / außerhalb des Projekts | 36 / 20 |
| definiert, aber von keiner Datei aufgerufen | 39 |
| Auslöser vom Skript nicht gefunden | 14 |
| Schritte heute (Median / 90 % / Maximum), kalibriert | 3 / 4 / 4 |
| Bits heute (Median / 90 % / Maximum), kalibriert | 7,6 / 11,6 / 12,9 |
| Anteil der Bits für den Weg statt für das Auslösen | 1024 von 1 466 |
| Funktionen an mehr als einem Ort | 51 |

## Neuer Rahmen im Modell (Fassung 2: Linse × Abschnitt)

Regeln R1–R4 im Skript: Verb und Feld am Objekt, Bühne, und jede Sicht als Abschnitt einer Linse (5 Linsen, höchstens 8 Abschnitte). Die erste Fassung („alles über die Eingabezeile“) war für 159 von 190 Funktionen langsamer als heute und ist verworfen.

| Größe | heute | neu, kalt | neu, schon in der Linse |
|---|---|---|---|
| Schritte (Median / Maximum) | 3 / 4 | 3 / 3 | 2 / 3 |
| Bits (Median / Maximum) | 7,6 / 12,9 | 8,1 / 11,5 | 5,5 / 8,9 |
| Summe Bits über 190 Funktionen | 1 466 | 1 395 | — |
| Funktionen mit 4 Klicks | 40 | 0 | 0 |

Lesart: Für einzelne Funktionen bringt eine neue Ordnung dem geübten Nutzer rechnerisch wenig: gleicher Median, aber die 40 Funktionen mit vier Klicks fallen auf drei. Ein Menü der Tiefe 2 ist im Modell das Optimum (Tabelle `tiefe` im Ergebnis), und Tiefe 2 hat die Oberfläche schon heute.

| Mission | heute: Klicks / Bits / Ortswechsel | neu geführt: Klicks / Bits | neu frei: Klicks / Bits |
|---|---|---|---|
| Vom Gesetz zum Attest | 7 / 25,9 / 6 | 7 / 7 | 6 / 18,4 |
| ADM-Runde | 5 / 19,1 / 4 | 6 / 6 | 7 / 20,4 |
| Bewertung einer Änderung | 8 / 29,4 / 7 | 7 / 7 | 13 / 37,7 |
| Fähigkeiten | 2 / 6,5 / 1 | 4 / 4 | 2 / 5,8 |

Der Gewinn liegt in der geführten Kette: gleich viele Klicks, ein Viertel der Auswahl-Last, kein Ortswechsel. „Bewertung einer Änderung“ wechselt frei sechsmal die Linse; das spricht dafür, ihre Schritte in weniger Linsen zu legen.

## Nachspiel im Browser (29.11.)

**Aufbau:** Client `191f074` lokal auf :3000, frisches Testkonto, Projekt „Banking Demo“ (28 Elemente, keine Verbindungen), Fenster 1440 × 900. **Stichprobe vor dem Nachspiel festgelegt:** je Ort die alphabetisch erste schreibende Funktion, für die 12 häufigsten Orte. Kein schreibender Aufruf und kein KI-Aufruf wurde ausgelöst; gezählt ist bis zum sichtbaren Auslöser. „All features“ war eingeschaltet (die Einstellung bleibt im Browser gespeichert).

| # | Funktion | Ort | Modell | Wirklich | Weg im Browser |
|---|---|---|---|---|---|
| 1 | `oracleAPI.assess` | Analyze-Abschnitt | 3 | 3 | Analyze, Oracle, Assess (dazu Formular ausfüllen) |
| 2 | `certificationAPI.certify` | Seite Compliance | 3 | ≥ 4 | Conformance, Certify, Open Certification; ohne Daten kein Auslöser sichtbar |
| 3 | `compliancePipelineAPI.acceptSuggestedElement` | Compliance-Overlay | 3 | ≥ 4 | Conformance, Elements, AI Elements; ohne Daten kein Auslöser sichtbar |
| 4 | `complianceMappingAPI.confirm` | Dialog aus der Toolbar | 2 | 4 | Paste & See, Load demo text, Start Live Mapping, bestätigen |
| 5 | `enrichmentAPI.apply` | Seite Analyze | 3 | 5 | Analyze, Cost, Full View, Enrich Cost Data, anwenden |
| 6 | Datenobjekte anwenden | PropertyPanel | 3 | 4 | Element wählen, Advanced, erzeugen, anwenden |
| 7 | `architectureAPI.createConnection` | Sidebar › Vision | 2 | 2 | Stakeholders, Sync to 3D Explorer |
| 8 | `architectureAPI.deleteElement` | Toolbar | 1 | 2–3 | Element wählen, Entf-Taste; oder Delete Element und bestätigen |
| 9 | `architectureAPI.fetchN8nWorkflow` | Import-Dialog | 3 | 4 | More, n8n Workflow, n8n API, abrufen |
| 10 | Snapshot teilen | Seite Portfolio | 4 | 4 | Analyze, Portfolio, Portfolio Overview, Share |
| 11 | `advisorAPI.ladder` (lesend) | Projektansicht | 0 | 0 | lädt von selbst |
| 12 | `remediationAPI.applyProposal` | Sidebar › Copilot › Remediate | 3 | 4 | AI Copilot, Remediate, Generate Remediation, Apply |

**Ergebnis:** 4 von 12 treffen genau, 8 sind in Wirklichkeit länger, keiner kürzer. Über die 10 Pfade mit erreichbarem Auslöser: 24 Klicks im Modell, 32 im Browser (+33 %).

**Ursachen der Abweichung:**
1. **Erst erzeugen, dann anwenden.** Der Auslöser erscheint erst nach einem vorangehenden Schritt (Text laden und abbilden, KI-Vorschlag erzeugen). Betrifft 4, 6, 12. Das Skript sieht nur den letzten Aufruf. Nicht korrigiert.
2. **Der Sidebar-Abschnitt zeigt nur eine Zusammenfassung oder einen Link;** das Bedienelement liegt eine Seite weiter. Betrifft 2, 3, 5. In der Anker-Tabelle korrigiert (+1 Klick für die Seiten).
3. **Die Auswahl fehlt im Modell,** wenn eine Taste oder die Toolbar auf das gewählte Element wirkt. Betrifft 8. Nicht korrigiert.
4. **Auswahlgrößen:** Toolbar 23 statt 27; More-Menü 4 statt 6; PropertyPanel 6 bis 18 sichtbare Bedienelemente je Reiter statt 65 in der Datei; n8n-Dialog 7 statt 17. In der Anker-Tabelle korrigiert. Bestätigt: 13 Conformance- und 12 Analyze-Abschnitte.

**Nebenbefunde:**
- Im geführten Modus (frisches Projekt, Phase B–D) fehlen die Reiter Conformance und Analyze. Erst „All features“ im Fuß der Sidebar zeigt sie. Bis dahin sind rund 100 Funktionen unsichtbar.
- Esc schließt den Dialog „Paste & See“ nicht.
- `advisor/ladder` wurde in einer Sitzung mindestens fünfmal abgerufen.
- Auf den Compliance-Seiten stehen zwei Abschnittsmenüs gleichzeitig (Sidebar mit 13, Seite mit 17 Einträgen).
- „Banking Demo“ meldet „Failed to create demo project“, legt das Projekt aber an (bekannt).

Das Testkonto `pfade-replay-…@thearchitect-test.local` und sein Demo-Projekt liegen in der lokalen Dev-DB.

## Grenzen

- **Die Anker-Tabelle ist von Hand gepflegt** (`ANCHORS` im Skript): wie viele Klicks und welche Auswahlgröße bis zu einem Ort. Quelle ist die Inventur der Oberfläche vom 29.11.
- **Die Auswahlgröße im letzten Schritt ist ein Stellvertreter:** die Zahl der `onClick`/`onChange`/`onSubmit` in der auslösenden Datei.
- **KLM beschreibt den geübten Nutzer.** Die Zeit, einen Ort zu finden, den man nicht kennt, steckt nicht in der Rechnung.
- **Nachgespielt ist nur eine Stichprobe von 12 Pfaden** (siehe unten), nicht alle 190.
- **Der „neue Rahmen“ ist ein Modell nach festen Regeln** (R1–R5 im Skript), kein Messwert.
- Die Arbeit auf einer Fläche (Formular ausfüllen, lesen) ist nicht enthalten, nur der Weg.
