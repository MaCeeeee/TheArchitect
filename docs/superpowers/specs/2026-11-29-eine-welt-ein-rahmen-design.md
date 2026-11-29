# Eine Welt, ein Rahmen — Entwurf für das Frontend

**Stand:** 2026-11-29 · **Status:** Freigegeben vom PO am 29.11.2026. Alle sechs Entscheidungen sind getroffen (Abschnitt 11); die Änderung an ADR-0005 steht in ADR-0014 · am 29.11. nach dem Pre-Flight an sechs Stellen korrigiert (Abschnitt 12) · von einem frischen Leser auf Baubarkeit geprüft (29.11., acht Rückfragen eingearbeitet) · **Code-Stand der Messungen:** `191f074`

**Baut auf:** ADR-0005 (eine persistente 3D-Welt), ADR-0003 (Conformance), `docs/strategy/2026-11-27-frontend-analyse.md`, `docs/strategy/2026-11-22-jarvis-werkbank-linse.md`, Controller-Linse vom 21.11., `docs/evals/funktionspfade/README.md`.

**Anschauung:** klickbares Mockup „Architect Stage Mockup“ (Artifact `DeptnMNzdE5UoaReozHc3a`, Version 4). Das Mockup zeigt das Prinzip mit Beispieldaten; verbindlich ist dieses Dokument.

**Vokabular:** `CONTEXT.md` gilt (World, Sheet, Phase, Station, Rail). Neu in diesem Entwurf: **Rahmen**, **Linse**, **Abschnitt**, **Mission**, **Karte**. **Rail** bekommt eine weitere Bedeutung (6.6). Die Begriffe wandern erst nach der Freigabe nach `CONTEXT.md`.

---

## 1. Anlass

Wiederkehrende Rückmeldung: Die Anwendung ist zu komplex, und niemand findet die Funktionen. Der PO will eine Bedienung, die Fragen beantwortet, bevor sie entstehen, und die kognitive Last so gering wie möglich hält.

Die Oberfläche bildet heute die Struktur des Codes ab: je Modul ein Panel, je Fähigkeit ein Knopf. Es gibt zwei Oberflächen (klassisch und v2), und die neue kann weder anlegen noch verbinden.

## 2. Was gemessen ist

Alle Zahlen stammen aus `docs/evals/funktionspfade/` (Skript, Ergebnis, Nachspiel im Browser).

| Befund | Wert |
|---|---|
| Funktionen, die der Client auslösen kann | 299, davon 190 im Projekt erreichbar |
| Klicks bis zur Funktion heute (Median / Maximum), kalibriert | 3 / 4; 40 Funktionen brauchen 4 |
| Nachspiel im Browser (12 Pfade) | 4 treffen das Modell, 8 sind länger (+33 % Klicks), keiner kürzer |
| Gleichzeitig sichtbare Bedienelemente beim Öffnen eines Projekts | 69 |
| Missionen heute | 5 bis 8 Klicks, 19 bis 29 Bits Auswahl-Last, 4 bis 7 Ortswechsel |
| Missionen geführt (Modell) | 6 bis 7 Klicks, 6 bis 7 Bits, 0 Ortswechsel |
| Funktionen an mehr als einem Ort | 51 |
| Definiert, aber von keiner Datei aufgerufen | 39 |
| Undo heute | stellt nur den lokalen Zustand wieder her, ohne Aufruf an den Server (`architectureStore.ts:189`; aus dem Code gelesen, nicht im Browser nachgestellt) |

Drei Lehren daraus bestimmen den Entwurf:

1. **Der Weg zur einzelnen Funktion ist nicht das Hauptproblem.** Eine Menütiefe von zwei ist im Modell das Optimum, und die hat die Oberfläche schon. Eine neue Ordnung darf hier nichts verschlechtern; sie gewinnt nur am langen Rand (4 Klicks → 3).
2. **Der Gewinn liegt in den Ketten.** Heute wechselt jede Mission mehrfach den Ort, und der Inhalt bietet den nächsten Schritt nicht an. Geführt fällt die Auswahl-Last auf rund ein Viertel.
3. **„Alles über eine Eingabezeile“ ist langsamer als ein Menü.** Die erste Mockup-Fassung wäre für 159 von 190 Funktionen langsamer gewesen als heute. Auch die Regel „höchstens sieben Möglichkeiten je Schritt“ trägt die Rechnung nicht: Ein zusätzlicher Klick kostet mehr als ein breiteres Menü.

Nicht berechenbar und nicht gemessen ist, ob ein neuer Nutzer die Dinge schneller findet. Das Modell beschreibt den geübten Nutzer.

## 3. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**

- **Z1 — Eine Oberfläche.** Die Welt aus ADR-0005 ist die einzige Projektoberfläche. Die klassische Oberfläche wird abgeschaltet.
- **Z2 — Acht Fragen, feste Orte.** Jede der acht Fragen aus Abschnitt 6.1 hat genau einen Ort im Rahmen.
- **Z3 — Kein Weg wird länger.** Jede Sicht ist höchstens zwei Klicks entfernt, jede Funktion höchstens drei. Keine Funktion braucht mehr Klicks als heute.
- **Z4 — Die Mission ist das Rückgrat.** Jede Mission läuft als Kette in der Welt, ohne Ortswechsel; jeder Schritt ist ein Klick.
- **Z5 — Feste Grammatik.** Jede Taste und jedes Verb hat überall dieselbe Bedeutung.
- **Z6 — Farbe gehört ArchiMate.** Nur Elemente und ihre Ebenen tragen gesättigte Farbe.
- **Z7 — Ruhe.** Im Ruhezustand bewegt sich nichts (Voraussetzung THE-503).

**Nicht-Ziele**

- Die Inhalte der Sheets (Matrix, Roadmap, Simulationen, Settings) werden nicht neu gestaltet. Sie ziehen um, wie sie sind.
- Stimme, Gesten, Weltkugel, Fachnotationen als Projektionen.
- Änderungen am Server, außer ein Slice verlangt sie ausdrücklich.
- Der Konto-Bereich (Dashboard, Settings) bleibt außerhalb der Welt.
- Rollen und Besitz (wem eine Gruppe gehört, wer welche Ebene ändern darf). Der Gedanke kam am 29.11. aus dem Vergleich mit einem Mehrspieler-Spiel; er ist ein eigenes Thema.
- Bedienung auf dem Handy als gleichwertige Arbeitsfläche.

**Anti-Ziele** (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Funktionen hinter einer Eingabezeile verstecken.
- Ein Schalter, der ganze Bereiche ausblendet (heute: „Guided Mode“ versteckt Conformance und Analyze).
- Eine Funktion entfällt, ohne dass der PO es entschieden hat.
- Eine Farbwelt, die die ArchiMate-Farben bricht.
- Bewegung ohne Handlung des Nutzers.

## 4. Randbedingungen

- **ADR-0005** gilt mit einer Änderung an Lock 2 und Lock 6 (siehe 6.6): Die Rail zeigt die gewählte Mission, und die ADM-Runde ist eine davon. Das hält ADR-0014 fest. Lock 1 (Klarheit vor Erlebnis), Lock 5 (die World mountet nie ab, Sheet über World) und Lock 8 (zwei Tempi, `prefers-reduced-motion`) bleiben unberührt.
- **ADR-0003** bleibt: Der Conformance Hub macht Einstieg und Scoping; er wird ein Sheet der Linse „Duties“.
- **THE-503** (Rendern bei Bedarf, Ruhe nach drei Sekunden) ist Voraussetzung, keine Kür.
- **Nav-Graph-Tor:** `nav:check` läuft im Docker-Build. Der Umbau ändert die Baseline; sie wird je Slice mit Begründung neu geschrieben.
- **Eine Person baut und betreibt** (G4). Jeder Slice muss für sich auslieferbar sein.
- **UI-Texte sind englisch** und folgen ASD-STE100, wo es schon gilt.
- **Es gibt keine echten Nutzer.** Der Umbau darf mutig sein; es gibt aber auch keine Nutzungsdaten.
- Das Repository ist öffentlich; keine Kundendaten in Beispielen.

## 5. Ansätze

| Ansatz | Inhalt | Folgelast | Zielwirkung |
|---|---|---|---|
| **A — Eine Welt, ein Rahmen (gewählt)** | Fester Rahmen um die Welt; Linse mit Abschnitten als direkter Zugang; Missionen als Ketten; Verben am Objekt | groß: mehrere Slices, bis zum Cutover zwei Oberflächen | ↑G2 (Zeit bis zur beantworteten Frage) · ↑G5 (die 3D-Welt wird bedienbar) · ↓G4 bis zum Cutover, danach ↑G4 (eine Oberfläche statt zwei) |
| A, erste Fassung | wie A, aber alles Weitere über die Eingabezeile | — | verworfen: für 159 von 190 Funktionen langsamer als heute (↓G2) |
| **B — Frage zuerst** | nur Kugel und Eingabezeile, die Welt ist die Antwort | mittel; alles hängt am Sprachmodell (Latenz, Kosten, „ja ist kein erledigt“) | ↓G1 (Aktionen ohne Quittung) · ↓G2 · ADR-0005 hat „nur Palette“ schon verworfen |
| **C — Leitstand** | dichte Telemetrie-Panels um die Szene | mittel | ↓G2 (rund 200 Datenpunkte auf einmal, Gegenteil des Ziels) |
| **D — Nichts ändern** | — | zwei Oberflächen bleiben, v2 bleibt ohne Verben | ↓G2 · ↓G4 · ↓G5 |

Der PO hat A gewählt (29.11.), das Mockup gesehen, nach der Pfadrechnung den Umbau auf die zweite Fassung verlangt und das Nachspiel im Browser abgewartet.

## 6. Der Entwurf

### 6.1 Der Rahmen: acht Fragen, feste Orte

| # | Frage des Nutzers | Antwort | Ort |
|---|---|---|---|
| 1 | Wo bin ich? | Brotkrumen der Tiefe; daneben, wohin Esc führt | oben links |
| 2 | Was stimmt nicht? | eine Zahl je Linse; ein heller Pfad in der Welt | oben rechts, Welt |
| 3 | Was ist das? | Name, Art in Alltagssprache, ein Satz; ArchiMate-Typ als Abzeichen | Karte am Objekt |
| 4 | Was kann ich tun? | vier Verben am Objekt; „Add here“ auf der Ebene | Karte |
| 5 | Was passiert dann? | Vorschau in der Welt vor dem Bestätigen | Welt |
| 6 | Hat es geklappt? | Quittung mit „Undo“; ohne Quittung ist nichts passiert | unten links |
| 7 | Was als Nächstes? | die Rail der gewählten Mission; ihr nächster Schritt ist hervorgehoben | Rail |
| 8 | Woher weißt du das? | Rechnung und Quelle hinter der Zahl | „why?“ an der Zahl |

Linse mit ihren Abschnitten, Zeit und Eingabezeile stehen in einer festen Leiste am unteren Rand. Über der Welt liegen höchstens zwei Dinge gleichzeitig: die Karte des gewählten Objekts und ein Sheet.

### 6.2 Drei Achsen

Jeder Zustand der Oberfläche ist ein Punkt auf drei unabhängigen Achsen. Alles andere ist ein Kommando.

| Achse | Frage | Werte | Ersetzt heute |
|---|---|---|---|
| **Tiefe** | Wo bin ich? | Unternehmen › Ebene › Element | Explorer-Baum, Ebenen-Augen, Viewpoint-Menü, Activity-Drilldown, Workspace-Wechsel |
| **Linse** | Was sehe ich an den Dingen? | Plain · Risk · Cost · Duties · Change | Criticality-Glow, X-Ray mit fünf Sichten, Compliance-Heat-Map, Policy Board |
| **Zeit** | Wann? | Today · Plateau 1 … n · Target | Plateau-Ansicht, X-Ray „Timeline“ |

- **Tiefe:** „Betreten“ führt eine Stufe hinein, Esc eine Stufe hinaus. Die Stufen sind fest: Unternehmen › Workspace › Ebene › Element. Die Stufe „Workspace“ gibt es nur, wenn ein Projekt mehr als einen Workspace hat. Eine Gruppe ist keine Stufe, sondern ein wählbares Objekt mit Karte. Beim Betreten einer Ebene bleiben die anderen Ebenen an ihrem Platz, gedimmt und nicht bedienbar. Die Stufe „Ebene“ ist eine Kamerafahrt mit Dimmen in der 3D-Welt, kein Ansichtsmodus: Der Layer-Modus, den THE-793 entfernt hat, kommt nicht zurück, und der Wächter-Test `stores/uiStore.viewMode.test.ts` bleibt grün. Auf der Stufe „Element“ steht das Element in der Mitte, seine Nachbarn darum, mit Klartext-Beschriftung („carries“, „runs on“, „must follow“); bei einem Prozess stehen dort auch seine Aktivitäten, das ersetzt die eigene Activity-Ansicht.
- **Linse:** Drei Helligkeiten statt Filter. Der Stamm (was die Linse betrifft) leuchtet und trägt seinen Namen und den Grund am Rand; die Äste (was daran hängt) sind sichtbar; der Rest tritt zurück, verschwindet aber nie. Das ist die Verallgemeinerung von `stationSalience` (ADR-0005, Addendum zu Lock 7). Im Bestand gibt es davon nur „Plain“ und „Duties“; „Risk“, „Cost“ und „Change“ sind Neubau samt Datenladen, und X-Ray, Plateau- und Activity-Ansicht müssen dabei geordnet werden, weil sie sich heute gegenseitig ausschalten.
- **Zeit:** Elemente, die kommen oder gehen, zeigt die Linse „Change“ als Umriss mit Plus oder Minus. „Target“ ist das letzte Plateau der Roadmap. Bearbeitet wird nur in „Today“; Plateaus und Target sind Ansichten. Die Zahlen der Linsen „Change“ und „Cost“ folgen der gewählten Zeit, die übrigen zeigen den Stand von heute und sagen das. Hat ein Projekt keine Roadmap, ist die Zeit ausgegraut und bietet den Abschnitt „Roadmap“ an. Die Zeit-Achse wird mit der Linse „Change“ gebaut (S3), nicht in S1.

Was je Linse leuchtet:

| Linse | Stamm (leuchtet, trägt Namen und Grund) | Reihenfolge beim Durchgehen (Taste N) |
|---|---|---|
| Plain | keiner; alle Elemente in voller Farbe | Elemente der betretenen Ebene, sonst alle, in Explorer-Reihenfolge |
| Risk | die Elemente, die der heutige Criticality-Glow als kritisch oder hoch zeigt, und die mit Risk Level „high“ oder „critical“ | nach Criticality absteigend |
| Cost | die drei teuersten Elemente | nach Kosten absteigend |
| Duties | Elemente mit Compliance-Lücke oder offenem Policy-Verstoß | nach Zahl der offenen Punkte absteigend |
| Change | Elemente, deren Dasein oder Status sich zwischen Today und Target ändert | nach Zeitpunkt |

Äste sind in jeder Linse die direkten Nachbarn des Stamms, über alle Beziehungstypen, einen Schritt weit. Die Zahl der Linse zählt den Stamm; bei „Duties“ zählt sie zusätzlich Pflichten, die an keinem Element hängen. Solche Pflichten leuchten nicht in der Welt; ihre Zeile hinter „why?“ öffnet den Abschnitt „Gaps“ an dieser Stelle.

### 6.3 Direkter Zugang: Linse × Abschnitt

Linse und Abschnitte sind Werkzeuge, keine Orte. Sie sind der direkte Zugang neben der Mission, für alles, was gerade nicht zur Kette gehört.

Jede heutige Sicht wird ein Abschnitt genau einer Linse. Die Abschnitte der aktiven Linse stehen sichtbar neben der Linsen-Auswahl. Ein Klick auf einen Abschnitt öffnet sein Sheet. Damit ist jede Sicht zwei Klicks entfernt (Linse, Abschnitt) und einen Klick, wenn die Linse schon stimmt.

| Linse | Abschnitt | Nimmt heute auf |
|---|---|---|
| Plain | Vision | Sidebar › Vision (Scope, Stakeholders, Readiness, KI-Erzeugung, PDF-Extraktion) |
| Plain | Patterns | Pattern Catalog, Template Marketplace, Pattern Library, „Save as Pattern“ |
| Plain | Import | BPMN, n8n, CSV, Data Mapping, Blueprint („Generate with AI“), Integrations |
| Plain | Repair | Advisor-Befunde, Heal Workspace, Redundancy Detector |
| Plain | Team | Project Members, Team-Chat, Anwesenheit |
| Plain | Export | Executive Summary, Inventory, geteilter Snapshot |
| Risk | Hotspots | Hotspots, Criticality-Aufschlüsselung |
| Risk | Risk | Risk Dashboard, X-Ray „Risk“ |
| Risk | Impact | Impact Analysis |
| Cost | Cost | Cost Optimization, Breakdown, Cost Enrichment, X-Ray „Cost“ |
| Cost | Range | Probabilistic Cost, Monte Carlo |
| Cost | Portfolio | Portfolio, Stakeholder Dashboard, AI Agent Inventory |
| Duties | Laws | Standards mit Upload und Anwendbarkeitsprüfung, Regulations, „Paste & See“ |
| Duties | Requirements | Requirements Generator, erzeugte Anforderungen |
| Duties | Gaps | Pipeline, Matrix, Gap Analysis, Progress |
| Duties | Measures | Remediate (Compliance und Copilot), AI Elements |
| Duties | Policies | Generated Policies, Policy Manager, Approvals, Governance Dashboard |
| Duties | Audit | Audit-Checklisten, Audit Trail, Evidence |
| Duties | Certify | Assess Workflow, Certify |
| Change | Roadmap | Roadmap Panel, Compliance Roadmap |
| Change | Scenarios | Scenario Dashboard, Oracle, Scenario-Vergleich |
| Change | Capacity | Capacity Planning |
| Change | Reactions | MiroFish-Simulation |

Das sind 23 Abschnitte, höchstens sieben je Linse. Die Namen sind Arbeitstitel; das Mockup zeigt an einzelnen Stellen andere Beispiele.

Regeln für Abschnitte:

- **Ein Abschnitt öffnet das Sheet mit den Bedienelementen selbst**, nie eine Zusammenfassung mit Link (Ursache 2 aus dem Nachspiel).
- **Die Kennzahlen eines Abschnitts** (Coverage, Policy-Score, Zähler) stehen nicht im Abschnitt, sondern in der Zahl der Linse und hinter „why?“.
- **Kein Abschnitt ist je nach Phase ausgeblendet.** Was noch keine Daten hat, zeigt einen leeren Zustand mit dem Einstieg (ADR-0005 Lock 3).
- **Erst erzeugen, dann anwenden wird ein Schritt:** Ein erzeugter Vorschlag erscheint als Vorschau in der Welt und im Sheet; „Apply“ und „Discard“ stehen daneben (Ursache 1 aus dem Nachspiel).

**Wann ein Abschnitt als umgezogen gilt (Pflicht in S3):** Das bestehende Panel läuft in einem Sheet über der Welt; es gibt keine Zwischenseite mit Link; ein Klick auf eine Zeile, die ein Element meint, wählt es in der Welt. Mehr verlangt S3 nicht. Das Herauslösen der Kennzahlen und der Schritt „erzeugen und anwenden“ sind Verbesserungen je Abschnitt nach dem Umzug; bis S6 dürfen Kennzahlen doppelt stehen.

### 6.4 Sheet

Wie in `CONTEXT.md`: ein Sheet liegt über der Welt, ändert die Route nicht und mountet die Welt nicht ab. Dazu:

- Es ist höchstens ein Sheet offen. Esc schließt es.
- Ein Sheet darf die Welt steuern (Auswahl, Linse), nie umgekehrt verdecken, was es gerade zeigt: Klick auf eine Zeile wählt das Element in der Welt.
- Routen bleiben als Deep-Links: eine Route öffnet Linse und Abschnitt.

### 6.5 Das Objekt: Karte, Verben, Felder

- **Karte:** erscheint am gewählten Objekt. Inhalt: Name, Art in Alltagssprache, ein Satz, eine Tatsache der aktiven Linse.
- **Vier Verben, überall dieselben:** Connect, Group, Explain, Delete.
  - *Connect:* Ziel anklicken. Richtung und Typ schlägt die Software nach Regel vor (die untere Ebene dient der oberen); der Typ lässt sich in der Quittung ändern. Verbinden öffnet den Blick auf alle Ebenen, auch aus einer betretenen Ebene oder einem geöffneten Element heraus; sonst wäre ein Ziel auf einer anderen Ebene nicht erreichbar.
  - *Group:* Die Software schlägt Mitglieder und Namen vor; Vorschau in der Welt; bestätigen.
  - *Explain:* ein Absatz in Alltagssprache, dazu höchstens zwei angebotene nächste Verben.
  - *Delete:* Vorschau in Rot, Folge im Klartext („… would have nothing left to run on“), bestätigen, Quittung mit „Undo“. Auch die Entf-Taste geht durch diese Vorschau.
- **Die Verben hängen an der Art des Objekts, ihr Platz und ihre Bedeutung bleiben gleich.** „Explain“ und „Delete“ gibt es an jedem Objekt.

| Objekt | Verben |
|---|---|
| Element | Connect, Group, Explain, Delete |
| Verbindung (anklickbar, mit eigener Karte) | Change type, Reverse, Explain, Delete |
| Gruppe | Rename, Add members, Explain, Delete |
| Mehrfachauswahl (Umschalt-Klick) | Group, Save as pattern, Delete |
| Ebene | Add here, Open |

„Duplicate“ liegt auf ⌘D und in der Eingabezeile. „Focus“ und „Edit Properties“ aus dem Kontextmenü entfallen; sie sind Wählen und Betreten.
- **Anlegen:** Auf einer Ebene (gewählt oder betreten) bietet die Karte „Add here“ mit den häufigsten Typen dieser Ebene und einem Eintrag für die übrigen. Die Palette mit allen 68 Typen entfällt als Einstieg.
- **Felder folgen der Linse:** Auf der Stufe „Element“ zeigt die Karte die Felder der aktiven Linse.

| Linse | Felder (aus dem heutigen PropertyPanel) |
|---|---|
| Plain | Name, Status, Beschreibung, Evidence-Abzeichen; Typ und Ebene nur lesend |
| Risk | Risk Level, Maturity, Single Instance, Support-Ende, AI Suitability Check |
| Cost | Annual Cost, 7R-Strategie, Users, Records; erweiterte und probabilistische Werte aufklappbar |
| Duties | Verstöße, Regulations-Zuordnungen, erzeugte Anforderungen mit Evidence und Status |
| Change | Status (current, target, transition), Lebenszyklus, Activity-Profil |

Verbindungen stehen nicht mehr als Liste in der Karte; auf der Stufe „Element“ sind sie die Nachbarn in der Welt. Erzeuger, die an einem Element hängen (Prozesse aus einer Capability, Datenobjekte aus einem Prozess), sind Aktionen in den Plain-Feldern dieses Elements.

### 6.6 Die Mission ist das Rückgrat

Entschieden vom PO am 29.11. Auslöser war die Frage, wie ein Spielestudio die Aufgabe anginge: Dort ist weder ein Sichtmodus noch ein Kapitel der Ort. Das Rückgrat ist die Aufgabenkette, und alles andere ist Werkzeug.

Eine Mission ist eine Kette von Fragen aus `docs/strategy/mission-graph.json`. Die **Rail** zeigt die Schritte der gewählten Mission in ihrer Reihenfolge: erledigt, aktuell, offen. Die bestehende `StationRail` der v2-Shell wird dafür verallgemeinert: Sie zeigt nicht mehr fest die sechs Stationen, sondern die Schritte der gewählten Mission.

Ein Schritt verallgemeinert die heutige Station: wo man steht (Tiefe und Linse), eine Hauptaktion, und das Sheet, das dazugehört.

Regeln:

- **Ein Klick auf einen Schritt** stellt Linse und Abschnitt ein, öffnet das Sheet und wählt, was der Schritt meint. Der nächste Schritt ist hervorgehoben.
- **Freie Landkarte, kein Riegel** (ADR-0005 Lock 3): Jeder Schritt ist jederzeit anklickbar. Ein Schritt, dessen Voraussetzung fehlt, bleibt sichtbar und sagt, was fehlt („needs two groups“). Nichts wird ausgeblendet.
- **Der Schritt bestimmt, was leuchtet.** Er darf den Stamm der Linse durch seine eigenen Objekte ersetzen. Beispiel: Im Schritt „Closed paths“ von „Model check“ leuchtet der geschlossene Pfad, dessen Faktoren sich nicht zu 1 multiplizieren, und die Zahl ist das Produkt. Das Hindernis steht damit in der Welt, nicht in einer Liste.
- **Ein Projekt öffnet am aktuellen Schritt der gewählten Mission** (E3, entschieden am 29.11.): mit der Linse dieses Schritts und der Hervorhebung, die er bestimmt. Es gibt keinen zweiten Mechanismus, der den ersten Blick wählt.
- **Es ist immer genau eine Mission gewählt.** Der Name der Mission steht am Anfang der Rail; ein Klick darauf zeigt die Auswahl.
- **Der direkte Zugang bleibt daneben:** Linse und Abschnitte (6.3) funktionieren ohne Mission.

| Mission | Schritte | Linsen |
|---|---|---|
| Model check | 5 (die bestehende Leiter bis zur Kohomologie-Prüfung) | Plain, Duties, Change |
| From law to attest | 7 | Duties |
| Weigh a change | 7 | Risk, Change, Cost |
| ADM round | 6 (die sechs Phasen) | Plain, Duties, Change |

„Capabilities“ kommt hinzu, sobald ihre zwei Schritte ohne Ort einen Ort haben. „Weigh a change“ wechselt in der heutigen Zuordnung sechsmal die Linse; ihre Schritte sollten beim Bau in höchstens drei Linsen-Wechsel gelegt werden.

**Verhältnis zu ADR-0005:** Die Phase bleibt die Einheit des Fortschritts und behält ihre Abschluss-Logik. Die ADM-Achse ist aber nicht mehr das einzige sichtbare Rückgrat, sondern die Rail der Mission „ADM round“. Das ändert Lock 2 (ADM als sichtbares Rückgrat) und Lock 6 (höchstens drei bis vier Aktionen je Station; an ihre Stelle treten Hauptaktion des Schritts und die Abschnitte der Linse). Die Sorge von ADR-0005 vor einer „parallelen Landkarte“ bleibt berücksichtigt: Es gibt weiterhin genau eine Rail, nur ihr Inhalt wechselt mit der Mission.

Der Fortschritt einer Mission gehört zum Projekt und gilt für alle, die daran arbeiten. Welche Mission gerade gewählt ist, gehört zum Nutzer.

Ein Schritt gilt als erledigt, wenn seine Datenbedingung erfüllt ist, wo es eine gibt: bei „Model check“ die bestehende Leiter, bei „ADM round“ die Abschluss-Logik der Phasen in `journeyStore` (ihr `nextAction` ist der nächste Schritt). Wo es keine Datenbedingung gibt, gilt ein Schritt als besucht, sobald er geöffnet wurde, und die Rail zeigt das als „visited“, nicht als „done“. Diese beiden Missionen brauchen deshalb kein neues Feld am Server. Die v2-Shell muss aber laden, was die Phasen 4 bis 6 für „erledigt“ brauchen (Roadmaps, Simulationsläufe, Snapshots, Audit-Checklisten); heute lädt das nur die klassische Oberfläche. Im Übrigen gilt: das Speichern des besuchten Stands der übrigen Missionen braucht eines und ist Teil von S4.

### 6.7 Zahl und Rechnung

Jede Linse hat genau eine Zahl. „why?“ zeigt die Formel in Klartext und die Zeilen, aus denen sie entsteht; jede Zeile führt zum Element. Die Zahl wird gerechnet, nie von einem Sprachmodell geschätzt (ADR-0012).

| Linse | Zahl | Quelle heute |
|---|---|---|
| Plain | Health Score des Advisors | Advisor (fünf Faktoren); wird in v2 heute nicht geladen |
| Risk | Zahl der Elemente im Risiko | Criticality, Risk Dashboard |
| Cost | Kosten pro Jahr | Cost Analytics |
| Duties | Pflichten ohne Deckung oder ohne Träger | Compliance Pipeline, Policies |
| Change | Elemente, die sich bis zum Ziel ändern | Roadmap, Plateaus |

Der Wert `healthScore` im `journeyStore` (Anteil erledigter Phasen) ist etwas anderes als der Health Score des Advisors und bekommt beim Bau einen eigenen Namen.

### 6.8 Tasten

| Taste | Bedeutung, überall |
|---|---|
| Klick | wählen |
| Enter oder Doppelklick | eine Stufe hinein |
| Esc | einen Schritt zurück: offenes Sheet oder offene Vorschau, sonst eine Stufe hinaus, sonst Auswahl aufheben |
| L und Umschalt-L | Linse vor und zurück |
| , und . | Zeit zurück und vor |
| N und Umschalt-N | den hellen Pfad entlang, vor und zurück |
| ←, →, Pos1, 1 bis 9 | wie heute: Workspace wechseln, in der Plateau-Ansicht das Plateau (THE-44, Done). Sie bleiben unverändert, bis die Zeit-Achse die Plateau-Ansicht ablöst. |
| / oder ⌘K | Eingabezeile |
| M | Rechnung |
| ⌘Z | Undo |

Es gibt genau einen Tastatur-Stapel für die Welt (heute 15 globale Listener, 9 Bedeutungen von Esc). Tab bleibt die Fokus-Navigation des Browsers.

### 6.9 Eingabezeile

Die Eingabezeile ist Suche und Rückfall, nicht der Hauptweg. Sie findet Elemente, Abschnitte und Kommandos und zeigt beim Fokussieren höchstens drei Vorschläge aus dem Zusammenhang. Der Copilot-Chat zieht hierher. Sofortbefehle (Linse, Zeit, Auswahl) gehen nie an ein Sprachmodell.

### 6.10 Texte: Regel, nicht Sprachmodell

Alle Texte des Rahmens entstehen nach Regel, ohne Sprachmodell: der Satz in der Karte (die Beschreibung des Elements, sonst ein fester Satz je Typ), „Explain“ (aus Beziehungen und den Tatsachen der Linse), der Gruppen-Vorschlag (gemeinsame Ziele), die Folge beim Löschen, die Vorschläge der Eingabezeile. Ein Sprachmodell läuft nur dort, wo es heute schon läuft (Erzeuger, Chat, Remediation), und nur nach einem ausdrücklichen Klick. Für den festen Satz je Typ braucht es einen Text für jeden der 68 ArchiMate-Typen; das ist Inhaltsarbeit in S2.

### 6.11 Quittung und Undo

**Heute** (aus dem Code gelesen, `origin/master`): Der Store ändert erst den lokalen Zustand und schickt den Aufruf danach ab; ein Fehler steht nur in der Entwicklerkonsole. Löschen ist am Server sofort endgültig (`DETACH DELETE`, `architecture.routes.ts:870`). `undo()` stellt nur den lokalen Zustand wieder her, ohne Aufruf an den Server (`architectureStore.ts:189`). Nach Löschen und Undo zeigt die Oberfläche ein Element, das am Server nicht mehr existiert.

**Neu:**

- **Quittung:** Jeder schreibende Aufruf erzeugt eine Quittung aus der Antwort des Servers: was, wo, wie viele. Schlägt der Aufruf fehl, sagt die Quittung das, und die Oberfläche nimmt die lokale Änderung zurück. Das ist eine gemeinsame Schicht aus S1, kein Sonderfall je Verb.
- **Undo über Umkehr-Aufrufe** (E6, entschieden am 29.11.): Undo schickt den Gegen-Aufruf an den Server. Gelöschtes wird mit derselben ID und seinen Beziehungen neu angelegt, Angelegtes gelöscht, ein Feld auf den alten Wert zurückgeschrieben. Auch ⌘Z läuft über diesen Weg; der heutige lokale Verlauf entfällt.
- **Grenze:** Abgedeckt sind die Verben am Objekt, „Add here“ und Feldänderungen. Nicht abgedeckt sind Compliance-Zuordnungen, Nachweise und alles, was der Server beim Löschen eines Elements sonst noch verliert; die Quittung beim Löschen nennt deshalb, was Undo nicht zurückbringt. Aktionen ohne Umkehr-Aufruf (Importe, angewendete KI-Vorschläge) tragen kein „Undo“ und sagen, dass sie endgültig sind.
- **Im Pre-Flight zu prüfen:** ob der Server beim Anlegen eine mitgegebene ID annimmt, und was beim Löschen eines Elements außer Knoten und Beziehungen verloren geht.
- Gleichzeitige Änderungen durch andere Nutzer behandelt dieser Entwurf nicht; es gilt wie heute der letzte Schreibzugriff.

### 6.12 Farbe und Bewegung

- **Füllfarbe = ArchiMate-Ebene**, aus `LAYER_COLORS`. Ebenen und ihre Namen tragen denselben Ton, schwach.
- **Grün ist Marke, Cyan ist Arbeitsfläche** (E4, entschieden am 29.11.). Die Hauptfarbe des Produkts ist heute Matrix-Grün (`#00ff41`: `--color-primary`, `--accent-default`, `design-system/tokens.ts`; 508 Fundstellen im Client, meist fest eingetragen). Logo, Landing und Login behalten es. In der Welt und auf allen Seiten innerhalb eines Projekts gilt der kühle Rahmen; die Projektseiten ziehen mit S6 nach.
- **Der Rahmen** ist dunkel und kühl (Cyan), ohne gefüllte Farbflächen.
- **Eine Ebene, ein Ton:** `--color-technology` (heute `#00ff41`) wird an `LAYER_COLORS` (`#22c55e`) angeglichen. Die Layer-Farben kommen überall aus `LAYER_COLORS`.
- **Ein Befund ist Licht, kein Farbton:** ein leuchtender Umriss in Weiß, bei „Risk“ in Rot. ArchiMate belegt den Farbkreis; frei sind nur Rot und Weiß.
- **Bewegung** gibt es nur als Antwort auf eine Handlung: der Übergang zwischen den Stufen der Tiefe und das einmalige Entschlüsseln der Formel.

### 6.13 Was entfällt oder umzieht

Entschieden vom PO am 29.11. (E2).

**Ersetzt oder tot, ohne Verlust für den Nutzer**

| Heute | Verbleib |
|---|---|
| Sidebar links, Toolbar, PropertyPanel rechts | entfallen als Orte; Inhalte nach 6.3 und 6.5 |
| PhaseBar, Mission Control, Aktionsfeld | Rail der Mission, Zahl oben rechts |
| „Guided Mode / All Features“ | entfällt; nichts wird je nach Phase ausgeblendet |
| Kontextmenü am Element | die Verben je Objektart |
| Minimap-Knopf, Scenario Mode, „Show Dependencies“, unerreichbarer KI-Text im X-Ray, nie geöffnete MFA-Einrichtung im Rahmen | entfallen (tote Schalter) |
| 51 Funktionen an mehreren Orten | genau ein Abschnitt je Sicht |
| fünf nie eingebundene Komponenten; Client-Hüllen der 39 nie aufgerufenen Funktionen | entfallen im Client; die Endpunkte am Server bleiben unberührt |
| Dashboard, Settings | bleiben Seiten außerhalb der Welt |

**Funktionen, die wegfallen**

| Was | Warum | Was der Nutzer verliert |
|---|---|---|
| Viewpoint-Menü (20 Viewpoints) | ändert das Bild heute nicht, filtert nur die Palette | die Typ-Filterung beim Anlegen; „Add here“ je Ebene ersetzt sie |
| Tour (8 Schritte) | der Rahmen beantwortet die Fragen selbst | die Einführung beim ersten Besuch |
| TOGAF-Nachschlagewerk (Architect › Framework) | Lesetext ohne Bezug zum Modell | die ADM-Übersicht in der Anwendung |
| Felder „3D Position“ (X/Y/Z) | Ziehen in der Welt genügt | genaues Setzen per Zahl |

**Bleibt und zieht um:** alle Analyse-, Simulations- und Compliance-Funktionen, auch MiroFish, Oracle, Capacity und Monte Carlo. Für ihre Nutzung gibt es keine Daten, also auch keinen Beleg zum Streichen.

## 7. Schnitt in Projekte

Das ist kein einzelnes Projekt. Vorschlag für die Reihenfolge; jeder Slice geht einzeln durch Pre-Flight und Plan.

**Stand 29.11.:** Der Pre-Flight für S1 ist gefahren (`docs/superpowers/2026-11-29-s1-rahmen-preflight.md`). S1 ist als ein Slice zu groß, und die Annahme hinter Rail, Tiefe und Linse ist geglaubt, nicht gemessen. Der PO hat entschieden, zuerst zu messen (THE-854); bis dahin entsteht kein Bau-Ticket. Der dort vorgeschlagene Schnitt von S1 in sechs Teile ersetzt die Zeile S1 unten, sobald die Messung vorliegt.

| # | Slice | Inhalt | Hängt ab von |
|---|---|---|---|
| S0 | Voraussetzungen | THE-503 ist gemergt (`79d5d92`, PR #219). ADR-0014 ändert ADR-0005 Lock 2 und Lock 6. | — |
| S1 | Rahmen | Missions-Rail mit „Model check“ und „ADM round“ (beide rechnen ihren Stand aus Daten, die es gibt; v2 muss sie laden), Brotkrumen und Tiefe, Linse als Achse (Regeln aus 6.2; im Bestand nur „Plain“ und „Duties“), Zahl mit „why?“, Quittungs-Schicht für jeden schreibenden Aufruf, ein Tastatur-Stapel | S0 |
| S2 | Verben | Karte für Element, Verbindung, Gruppe und Mehrfachauswahl; Connect, Group, Delete mit Vorschau; „Add here“; Satz je Typ; Undo über Umkehr-Aufrufe | S1 |
| S3 | Abschnitte | Sichten als Sheets nach der Umzugs-Regel aus 6.3, eine Linse je Slice; „Duties“ zuerst (der Conformance Hub ist schon ein Sheet); die Zeit-Achse mit „Change“ | S1 |
| S4 | Weitere Missionen | „From law to attest“ zuerst, dann „Weigh a change“; besuchter Stand am Projekt (ein Feld am Server) | S3 für die betroffene Linse |
| S5 | Felder | PropertyPanel nach Linsen teilen | S2 |
| S6 | Cutover | klassische Oberfläche abschalten, Streichliste umsetzen, Projektseiten auf den kühlen Rahmen umstellen (fest eingetragenes Grün durch Tokens ersetzen), Nav-Graph-Baseline neu | S2 bis S5 |

Bis S6 leben zwei Oberflächen. S1 und S2 schließen die Lücke, wegen der v2 heute nicht allein benutzbar ist.

## 8. Messgrößen und Abbruch

**Impact-Soll** (jede Größe ist mit einem vorhandenen Werkzeug messbar):

| Größe | Heute | Soll | Werkzeug |
|---|---|---|---|
| Klicks je Funktion, Maximum | 4 | 3 | `funktionspfade.mjs` |
| Funktionen mit mehr Klicks als heute | — | 0 | `funktionspfade.mjs`, Vergleich je Funktion |
| Ortswechsel je Mission | 4 bis 7 | 0 | `funktionspfade.mjs`, Missionen |
| Sackgassen im Inhaltsgraphen | 31 | sinkt je Slice | `nav-graph.mjs` |
| v2-Kanten, die die Welt verlassen | 18 von 26 | 0 | `nav-graph.mjs` |
| Globale Tastatur-Listener / Bedeutungen von Esc | 15 / 9 | 1 / 1 | Zählung im Code |
| Sichtbare Bedienelemente beim Öffnen eines Projekts | 69 | höchstens 30 | Zählung im Browser |

`funktionspfade.mjs` braucht für die neue Oberfläche eine neue Anker-Tabelle; sie wird je Slice mit einem Nachspiel im Browser kalibriert.

**Modellierversuch** (nicht rechenbar, deshalb ein Versuch): Eine Person, die die neue Oberfläche nicht kennt, legt ohne Hilfe ein Element an, verbindet es und bildet eine Gruppe. Soll: unter zehn Minuten und ohne die Frage „wie?“.

**Kill-Kriterien**

- Nach S2 scheitert der Modellierversuch zweimal an derselben Stelle der Grammatik → Rahmen überdenken, nicht weiterbauen.
- Ein Slice macht eine Funktion länger erreichbar als heute und es gibt keinen Ausgleich → der Slice ist nicht fertig.
- Budget je Slice: drei Anläufe (Loop-Kontrakt).

## 9. Was dem Bauenden überlassen bleibt

- Zustandsmodell (ein Store für Tiefe, Linse, Zeit oder die Erweiterung bestehender Stores) und die Form des Tastatur-Stapels.
- Wie ein bestehendes Panel technisch zum Sheet wird.
- Layout der Stufe „Element“ und der Randbeschriftung.
- Häufigste Typen je Ebene für „Add here“.
- Genaue Namen und Reihenfolge der Abschnitte innerhalb der Regeln aus 6.3.
- Texte nach ASD-STE100.

## 10. Meine Festlegungen (vom PO nicht ausdrücklich entschieden)

Diese Punkte habe ich gesetzt, damit der Entwurf vollständig ist. Jeder lässt sich ändern, ohne den Rest zu berühren.

- **Die Zahl der Linse „Plain“ ist der Health Score** des Advisors (im Mockup: Zahl der Elemente).
- **Die Linse liegt auf L, der helle Pfad auf N** (jeweils mit Umschalt zurück). Tab bleibt die Fokus-Navigation. Die Tasten 1 bis 5 und die Pfeiltasten sind verworfen, weil sie Workspaces und Plateaus gehören (THE-44).
- **Der Fortschritt einer Mission wird am Projekt gespeichert.**
- **Die Entf-Taste löscht nie ohne Vorschau.**
- **Verbindungen stehen nicht mehr als Liste in der Karte.**
- **Die Reihenfolge der Slices** aus Abschnitt 7.
- **Ein Abschnitt gilt als umgezogen**, wenn die drei Bedingungen aus 6.3 erfüllt sind; mehr verlangt S3 nicht.
- **Die Regeln je Linse** (Stamm, Äste, Reihenfolge) aus 6.2.
- **Die Stufen der Tiefe** und dass eine Gruppe keine Stufe ist.
- **Plateaus und Target sind nur Ansichten;** bearbeitet wird in „Today“.
- **Eine Verbindung ist ein wählbares Objekt** mit eigener Karte; die Verben je Objektart aus 6.5.
- **Missions-Fortschritt gilt für das ganze Projekt,** die gewählte Mission für den Nutzer.
- **Alle Texte des Rahmens entstehen nach Regel,** ohne Sprachmodell.
- **In einem neuen Projekt ist „Model check“ die gewählte Mission.** Sie führt bis zur Kohomologie-Prüfung und hat schon heute für jeden Schritt eine Datenbedingung.
- **Die Rail steht dort, wo die `StationRail` der v2-Shell heute steht** (im Mockup: unten rechts, nur der nächste Schritt).
- **Zielnutzer ist der Architekt, der selbst modelliert**, nicht der Zuschauer einer Demo. (Annahme vom 29.11., vom PO nicht widersprochen.)

## 11. Entscheidungen des PO (alle getroffen am 29.11.)

| # | Frage | Entscheidung | Verworfen |
|---|---|---|---|
| **E1** | Was ist der erste Navigator? | **Die Mission.** Linse und Abschnitte sind Werkzeuge daneben; die ADM-Runde ist eine Mission (6.6). | Linse als Navigator (zweite Landkarte gegen ADR-0005); Stationen als Navigator (die Linse entfiele als Achse, „Plan“ trüge rund zehn Abschnitte) |
| **E2** | Was wird gestrichen? | Tote Schalter, Ersetztes und Doppelangebote; dazu Viewpoint-Menü, Tour, TOGAF-Nachschlagewerk und die Felder „3D Position“ (6.13). | nichts streichen; zusätzlich Analyse- oder Simulationsfunktionen streichen (keine Nutzungsdaten) |
| **E3** | Was zeigt ein Projekt beim Öffnen? | **Den aktuellen Schritt der gewählten Mission** (6.6). | immer „Plain“; die Linse mit dem dringendsten Befund (der erste Blick würde von Tag zu Tag wechseln) |
| **E4** | Wo gilt welche Farbe? | **Grün ist Marke, Cyan ist Arbeitsfläche** (6.12). | überall Cyan (508 Fundstellen, die Marke verlöre ihr Grün); überall Grün (bricht die ArchiMate-Farben) |
| **E5** | Welche Mission kommt nach „Model check“ und „ADM round“ als erste dazu? | **„From law to attest“.** Damit zieht die Linse „Duties“ in S3 zuerst um. | „Weigh a change“ (drei Linsen, sechs Linsen-Wechsel); „Capabilities“ (zwei Schritte ohne Ort) |
| **E6** | Wie wird Undo wahr? | **Über Umkehr-Aufrufe an den Server,** auch für ⌘Z (6.11). | kein Undo beim Löschen; Löschen als Markieren (jede Abfrage müsste die Markierung kennen); so lassen |

## 12. Korrekturen nach dem Pre-Flight (29.11., vom PO beauftragt)

Der Code-Scan des Pre-Flights und die Vorbereitung des Versuchs haben sechs Stellen dieses Entwurfs widerlegt oder unvollständig gezeigt. Sie sind oben eingetragen; hier steht, was sich geändert hat und warum.

| # | Stelle | Vorher | Jetzt | Grund |
|---|---|---|---|---|
| K1 | 6.8, Abschnitt 10 | Linse auf 1 bis 5, heller Pfad auf ← und → | Linse auf L, Pfad auf N; Pfeile und Ziffern bleiben bei Workspaces und Plateaus | THE-44 (Done) belegt diese Tasten (`3d/ViewModeCamera.tsx:355`) |
| K2 | 6.2 | Stufe „Ebene“ ohne Abgrenzung | Kamerafahrt mit Dimmen in 3D, kein Ansichtsmodus | THE-793 hat den Layer-Modus entfernt; ein Wächter-Test verbietet ihn |
| K3 | 6.2, Abschnitt 7 | „Linse als Achse über die bestehenden Sichten“ | nur „Plain“ und „Duties“ gibt es; der Rest ist Neubau | `journey/stationSalience.ts:28–46`; die Modi schalten sich gegenseitig aus |
| K4 | 6.6, Abschnitt 7 | „ADM round“ rechnet aus vorhandenen Daten | v2 muss die Daten für die Phasen 4 bis 6 erst laden | geladen nur in `ui/Sidebar.tsx:415–418` und zwei klassischen Panels |
| K5 | 6.7 | „Health Score“ | Health Score des Advisors; der gleichnamige Wert im `journeyStore` wird umbenannt | zwei verschiedene Werte mit demselben Namen |
| K6 | 6.5 | Verbinden ohne Aussage zur Tiefe | Verbinden öffnet den Blick auf alle Ebenen | aus einer betretenen Ebene wäre ein Ziel auf einer anderen Ebene nicht anklickbar |
