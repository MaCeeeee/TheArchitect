# Eine Welt, ein Rahmen — Entwurf für das Frontend

**Stand:** 2026-11-29 · **Status:** Freigegeben vom PO am 29.11.2026. Alle sechs Entscheidungen sind getroffen (Abschnitt 11); die Änderung an ADR-0005 steht in ADR-0014 · am 29.11. nach dem Pre-Flight an sechs Stellen korrigiert (Abschnitt 12) · von einem frischen Leser auf Baubarkeit geprüft (29.11., acht Rückfragen eingearbeitet) · am 29.11. abends um die 3D-Richtung ergänzt (Abschnitt 13; dort sind vier Entscheidungen offen) · **Code-Stand der Messungen:** `191f074`

**Baut auf:** ADR-0005 (eine persistente 3D-Welt), ADR-0003 (Conformance), `docs/strategy/2026-11-27-frontend-analyse.md`, `docs/strategy/2026-11-22-jarvis-werkbank-linse.md`, Controller-Linse vom 21.11., `docs/evals/funktionspfade/README.md`.

**Anschauung:** klickbares Mockup „Architect Stage Mockup“ (Artifact `DeptnMNzdE5UoaReozHc3a`, Version 4). Das Mockup zeigt das Prinzip mit Beispieldaten; verbindlich ist dieses Dokument. Der PO hat dieses erste Mockup am 29.11. als nicht überzeugend abgelehnt. Die Richtung für Aussehen und Wirkung zeigt seitdem das „Architect World Mockup“ (Artifact `Qqmj8dMv1LVFreRXMAeeRN`, Version 5), siehe Abschnitt 13.

**Vokabular:** `CONTEXT.md` gilt (World, Sheet, Phase, Station, Rail). Neu in diesem Entwurf: **Rahmen**, **Linse**, **Abschnitt**, **Mission**, **Karte**. **Rail** bekommt eine weitere Bedeutung (6.6). Die Begriffe wandern erst nach der Freigabe nach `CONTEXT.md`. Weitere Begriffe aus dem Nachtrag stehen in 13.8.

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

- **Tiefe:** „Betreten“ führt eine Stufe hinein, Esc eine Stufe hinaus. Die Stufen sind fest: Unternehmen › Workspace › Ebene › Element. Die Stufe „Workspace“ gibt es nur, wenn ein Projekt mehr als einen Workspace hat. Eine Gruppe ist keine Stufe, sondern ein wählbares Objekt mit Karte. Beim Betreten einer Ebene bleiben die anderen Ebenen an ihrem Platz, gedimmt und nicht bedienbar. Die Stufe „Ebene“ ist eine Kamerafahrt mit Dimmen in der 3D-Welt, kein Ansichtsmodus: Der Layer-Modus, den THE-793 entfernt hat, kommt nicht zurück, und der Wächter-Test `stores/uiStore.viewMode.test.ts` bleibt grün. Auf der Stufe „Element“ steht das Element in der Mitte, seine Nachbarn darum, mit Klartext-Beschriftung („carries“, „runs on“, „must follow“); bei einem Prozess stehen dort auch seine Aktivitäten, das ersetzt die eigene Activity-Ansicht. *Geändert durch 13.3: Das Betreten einer Ebene ist eine Explosionsdarstellung (N2), und eine Gruppe ist eine Hülle ohne eigenen Knoten (N7).*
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

Äste sind in jeder Linse die direkten Nachbarn des Stamms, über alle Beziehungstypen, einen Schritt weit. *(Im 3D-Mockup für „Risk“ anders: 13.3 N9.)* Die Zahl der Linse zählt den Stamm; bei „Duties“ zählt sie zusätzlich Pflichten, die an keinem Element hängen. Solche Pflichten leuchten nicht in der Welt; ihre Zeile hinter „why?“ öffnet den Abschnitt „Gaps“ an dieser Stelle.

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
  - *Connect:* Ziel anklicken. Richtung und Typ schlägt die Software nach Regel vor (die untere Ebene dient der oberen); der Typ lässt sich in der Quittung ändern. Verbinden öffnet den Blick auf alle Ebenen, auch aus einer betretenen Ebene oder einem geöffneten Element heraus; sonst wäre ein Ziel auf einer anderen Ebene nicht erreichbar. *Ergänzt durch 13.3 N5: Auf derselben Ebene folgt eine Frage zur Art.*
  - *Group:* Die Software schlägt Mitglieder und Namen vor; Vorschau in der Welt; bestätigen. *Ergänzt durch 13.3 N6: mehrere Vorschläge, Mitglieder frei änderbar, auf jeder Ebene.*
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
- **Es ist immer genau eine Mission gewählt.** Der Name der Mission steht am Anfang der Rail; ein Klick darauf zeigt die Auswahl. *Die Auswahl ist ein Missionsrad: 13.3 N4.*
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
| M | Rechnung *(im 3D-Mockup das Missionsrad; Vorschlag in 13.3 N10)* |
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
- **Grün ist Marke, Cyan ist Arbeitsfläche** (E4, entschieden am 29.11.). Die Hauptfarbe des Produkts ist heute Matrix-Grün (`#00ff41`: `--color-primary`, `--accent-default`, `design-system/tokens.ts`; 508 Fundstellen im Client, meist fest eingetragen). Logo, Landing und Login behalten es. In der Welt und auf allen Seiten innerhalb eines Projekts gilt der kühle Rahmen; die Projektseiten ziehen mit S6 nach. *Offen seit dem 3D-Mockup: 13.6 E8.*
- **Der Rahmen** ist dunkel und kühl (Cyan), ohne gefüllte Farbflächen.
- **Eine Ebene, ein Ton:** `--color-technology` (heute `#00ff41`) wird an `LAYER_COLORS` (`#22c55e`) angeglichen. Die Layer-Farben kommen überall aus `LAYER_COLORS`.
- **Ein Befund ist Licht, kein Farbton:** ein leuchtender Umriss in Weiß, bei „Risk“ in Rot. ArchiMate belegt den Farbkreis; frei sind nur Rot und Weiß.
- **Bewegung** gibt es nur als Antwort auf eine Handlung: der Übergang zwischen den Stufen der Tiefe und das einmalige Entschlüsseln der Formel. *Offen seit dem 3D-Mockup: 13.6 E7.*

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

**Stand 29.11. abends:** Aus dem 3D-Mockup kommen Kandidaten für weitere Slices; sie stehen mit ihren offenen Entscheidungen in 13.7.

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
- **Zielnutzer ist der Architekt, der selbst modelliert**, nicht der Zuschauer einer Demo. (Annahme vom 29.11., vom PO nicht widersprochen.) *Zu prüfen: 13.6, letzter Absatz.*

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

## 13. Nachtrag: die Welt in 3D (29.11. abends)

Dieser Abschnitt trägt nach, was nach der Freigabe am 3D-Mockup entstanden ist. Er ändert die Abschnitte 6.2, 6.5, 6.6, 6.8 und 6.12; dort steht jeweils ein Verweis. Wo dieser Abschnitt einem älteren widerspricht, gilt dieser Abschnitt, soweit der PO den Punkt bestätigt hat (Spalte „Stand“ in 13.3). Alles Übrige ist meine Setzung im Mockup und noch nicht entschieden.

**Anschauung:** „Architect World Mockup“ (Artifact `Qqmj8dMv1LVFreRXMAeeRN`, Version 5), echtes WebGL mit Beispieldaten: 282 Elemente auf sechs Flächen. Die Versionen 6 bis 9 stehen in Abschnitt 14. Den Wortlaut dieses Abschnitts hat der PO noch nicht gegengelesen.

### 13.1 Anlass

Der PO hat das erste Mockup abgelehnt: Es überzeuge nicht; gebraucht werde etwas, „was jeden von den Socken haut“. Als Richtung nannte er vier Quellen: godsviewai.com, `bilawalsidhu/gods-eye-view`, `Nutlope/hallmark`, `cathrynlavery/diagram-design`.

Meine Diagnose zum ersten Mockup: ein flaches Diagramm mit 20 Elementen, ohne Tiefe und ohne Bewegung, mit dem üblichen Dashboard-Look.

Aus den Quellen übernommen ist das Handwerk, nicht der Inhalt:

| Quelle | Übernommen | Nicht übernommen |
|---|---|---|
| God's Eye View | Tiefe, Dichte, Kamera, die ein Objekt verfolgt, Sicht-Modi, geführte Szenen | Globus, Live-Feeds, Koordinaten (entschieden am 30.08., am 12.09. bestätigt; die Daten sind ein Graph ohne Orte); dichte Telemetrie im Rahmen |
| diagram-design, hallmark | ein Akzent, wenige Blickpunkte, nichts Dekoratives im Rahmen, keine gesperrten Großbuchstaben | — |

Die Begriffe des Entwurfs bleiben; sie bekommen ein Gegenstück aus der Vorlage: Sicht-Modus = Linse, Kamera-Verfolgung = Tiefe, Szenen-Regie = Mission.

### 13.2 Was der PO gesagt hat

| Zu | Aussage des PO | Folge im Mockup |
|---|---|---|
| Version 1 | „now we are talking“; „besonders nice“ der Start mit den Paragraphen; Klick auf eine Ebene soll eine Explosionsdarstellung geben; „das ganze Thema Gesetze und Requirements ist verschwunden?!“ | Explosionsdarstellung; Law-Fläche mit Requirements; zweite Mission |
| Version 2 | Explosionsdarstellung „sehr nice“, die Ebenen aber weiter in y auseinander, damit die gewählte im Vordergrund steht; Missionswahl neben den Schritten „nicht so gut zu bedienen“ (Dropdown, Slider, Rädchen?); Schrift „filigraner“ | größerer Abstand; Missionsrad; dünnere Schrift |
| Version 3 | „gut soweit, lass uns weiter bauen“ | Verben Connect, Group, Delete |
| Version 4 | Fragen: Warum geht Connect nicht auf derselben Ebene? Ist Group nur auf derselben Ebene sinnvoll? | beides waren Abkürzungen im Mockup; behoben |
| Version 5 | Die Gruppe sei „zwar keine Blase, aber so sieht es futuristischer aus; mag ich sehr gerne“ | Hülle bleibt |

### 13.3 Was sich am Entwurf ändert

| # | Stelle | Bisher | Jetzt | Stand |
|---|---|---|---|---|
| N1 | 6.1, 6.2 | Die Welt war im Mockup ein Diagramm | Flächen je Ebene in echter Perspektive; Elemente stehen in einem Raster nach Bereichen; Beziehungen sind Lichtlinien; die Kamera fliegt zum gewählten Element | Richtung vom PO bestätigt |
| N2 | 6.2, Tiefe | Beim Betreten einer Ebene bleiben die anderen an ihrem Platz, gedimmt | **Explosionsdarstellung:** Die anderen Ebenen rücken nach oben und unten weg, gestaffelt nach Abstand, und verblassen. Die gewählte Ebene zerfällt in ihre Bereiche; über jedem Bereich steht eine Kennzahl, die der Linse folgt | vom PO gewünscht und bestätigt |
| N3 | neu | Gesetze waren Elemente der Motivation-Ebene | **Law-Fläche** über der Motivation-Ebene: je Gesetz seine Requirements. Ein Requirement, das ein Element bindet, ist eine Pflicht. Die Linse „Duties“ zeigt den Weg Gesetz → Requirement → Element als fallende Zeichen | Sichtbarkeit vom PO verlangt; die Form (eigene Fläche) ist meine Setzung, siehe E10 |
| N4 | 6.6 | Klick auf den Namen der Mission zeigt die Auswahl | **Missionsrad:** eigener Knopf neben der Rail; die Missionen stehen in vier Richtungen, jede mit ihrer Frage und ihrem Stand; Wahl per Klick oder Pfeiltaste | vom PO gewünscht („intuitiver“); das Rad ist meine Wahl, der PO hat danach weiterbauen lassen |
| N5 | 6.5, Connect | Richtung und Typ nach Regel | Zwischen Ebenen bleibt es ein Klick ohne Frage. **Auf derselben Ebene** folgt genau eine Frage mit Antworten in Klartext; die Richtung ist die Klick-Reihenfolge und lässt sich umdrehen. Im Produkt kommen die Antworten aus der Regeltabelle (`archimate-rules.ts`), nicht aus den drei Beispielen des Mockups | Anlass war eine Frage des PO; die Lösung ist meine Setzung |
| N6 | 6.5, Group | Die Software schlägt Mitglieder und Namen vor | Drei Vorschläge zum Durchblättern (Nachbarn auf einer Ebene, eine Plattform mit allem darauf, der senkrechte Schnitt durch die Ebenen). Die Mitglieder lassen sich in der Vorschau per Klick ändern, auf jeder Ebene; der Name ist ein Feld; mindestens zwei Mitglieder | wie N5 |
| N7 | 6.2, 6.5 | „Eine Gruppe ist ein wählbares Objekt mit Karte“ | **Die Gruppe ist eine Hülle** um ihre Mitglieder und hat keinen eigenen Knoten. Liegt sie auf mehreren Ebenen, bekommt jede Ebene ihre eigene enge Hülle; eine feine Linie verbindet die Teile. Das Schild nennt Name, Zahl der Mitglieder und die Zahl der Fremden in der Hülle | Form vom PO bestätigt; die Entscheidung THE-859 steht formal aus |
| N8 | 6.5 | Felder der Linse „Duties“ | Erstes Verb in den Feldern: **Name owner** an einer offenen Pflicht, mit Quittung und Undo | meine Setzung |
| N9 | 6.2, Linse | Äste sind die direkten Nachbarn, einen Schritt weit | In „Risk“ leuchtet alles, was am Stamm hängt, drei Schritte aufwärts. In „Cost“ ist die Höhe eines Elements sein Betrag | meine Setzung |
| N10 | 6.8 | M öffnet die Rechnung | Im Mockup öffnet M das Missionsrad; die Rechnung hat dort keine Taste. Vorschlag: M bleibt beim Rad, die Rechnung zieht auf W („why?“). C und G starten Connect und Group am gewählten Element | meine Setzung |
| N11 | 6.12, Ziel Z7 | Bewegung nur als Antwort auf eine Handlung; im Ruhezustand bewegt sich nichts (Z7) | Das Mockup bewegt sich auch ohne Handlung: Auftakt, Lichtpunkte auf den Beziehungen, Pulsieren der Befunde, langsame Drehung im Leerlauf | offen, siehe E7 |
| N12 | 6.12 | Grün ist Marke, in der Welt gilt Cyan; für Befunde sind nur Rot und Weiß frei | Die Law-Fläche und die fallenden Zeichen sind neongrün | offen, siehe E8 |
| N13 | Rahmen | — | dünnere Schrift, feinere Linien, die Zahl als feine Ziffer | vom PO gewünscht |

**Zu N2: Der Wächter aus K2 gilt weiter.** Die Explosionsdarstellung verschiebt Dinge nur in der Darstellung. Sie ist kein Ansichtsmodus und ändert keine gespeicherte Position.

### 13.4 Was dem 3D-Mockup gegenüber dem Entwurf fehlt

Das Mockup ist eine Studie für Wirkung und Lesbarkeit. Verbindlich bleibt dieses Dokument. Es fehlen:

- **Abschnitte und Sheets** (6.3, 6.4) vollständig. Der direkte Zugang zu den 23 Sichten ist im 3D-Mockup nicht gezeigt.
- **„Add here“** (6.5). Ein Element lässt sich nicht anlegen. Der Modellierversuch aus Abschnitt 8 ist mit diesem Mockup deshalb noch nicht durchführbar.
- **Explain**, die Verbindung als wählbares Objekt, die Mehrfachauswahl und die Felder je Linse (6.5).
- **Eingabezeile** (6.9), die Stufe „Workspace“ (6.2), Plateaus aus einer Roadmap (drei feste Jahre stehen dafür).
- **Undo** hat einen Schritt und läuft lokal; 6.11 verlangt Umkehr-Aufrufe.
- **Die Zahl der Linse „Plain“** ist die Zahl der Elemente, nicht der Health Score.
- Die Tasten N, ⌘Z und / sind anders belegt oder fehlen.

### 13.5 Befunde aus dem Mockup

- **Fremde in der Hülle.** Auch eine enge Hülle schließt Elemente ein, die nicht zur Gruppe gehören: in den Beispielen 2, 6 und 9. Als ein Körper über zwei Ebenen waren es 21. Die Hülle allein reicht also nicht; nötig ist zusätzlich eine Markierung der Mitglieder oder ein Zusammenrücken beim Anlegen.
- **Dauerndes Zeichnen.** Das Mockup zeichnet in jedem Bild. THE-503 hat die Szene des Produkts auf Zeichnen bei Bedarf umgestellt; das Urteil des PO dazu war „Lüfter ruhig“. Bewegung ohne Handlung hebt diesen Gewinn auf.
- **Zwei Grüntöne.** Law (`#00ff41`) und Technology (`#22c55e`) liegen an den beiden Enden des Stapels, bleiben aber verwechselbar.
- **Wonach eine Ebene zerfällt, ist im Produkt offen.** Das Mockup hat sechs feste Bereiche. Das Produkt kennt kein solches Merkmal am Element.
- **Schmaler Bildschirm.** Die untere Leiste braucht dort fünf Zeilen.
- **Nicht gemessen:** Bildrate, Verhalten auf einem echten Handy, Lesbarkeit der dünnen Schrift bei 10 px.

### 13.6 Offene Entscheidungen

Jede Option nennt ihre Folge. Die Zielwirkung bezieht sich auf `docs/strategy/ziele.md`.

**E7 — Wie viel Bewegung ohne Handlung?**

| Option | Folge | Zielwirkung |
|---|---|---|
| A — nur als Antwort, dazu ein einmaliger Auftakt | 6.12 und Z7 bleiben bis auf den Auftakt; THE-503 bleibt wirksam; die Welt steht still, solange niemand etwas tut | ↑G4 (Rechner bleibt ruhig) · ↓G5 (weniger Wirkung im ersten Blick) |
| B — zusätzlich Lichtpunkte nur auf dem hellen Pfad | Zeichnen bei Bedarf gilt nur, wenn kein Pfad leuchtet; Messung mit `perf:measure` vor dem Bau | ↑G2 (Richtung der Beziehung ist sichtbar) · ↓G4 (Last, solange eine Linse einen Stamm hat) |
| C — wie im Mockup, auch Drehung im Leerlauf | Ziel Z7 entfällt; THE-503 wird für die Welt aufgehoben | ↑G5 · ↓G4 (Lüfter läuft im Leerlauf) |

**E8 — Darf Grün in die Welt?**

| Option | Folge | Zielwirkung |
|---|---|---|
| A — Law-Fläche und fallende Zeichen neongrün | E4 ändert sich: Grün ist Marke *und* Recht; ein zweiter Grünton neben Technology | ↑G5 (das Recht ist das Erkennungszeichen) · ↓G2 (Verwechslung mit Technology) |
| B — Grün nur im Auftakt, das Recht in Weiß | E4 bleibt; der Regen in „Duties“ wird weiß, wie jeder Befund | ↑G2 (ein Ton, eine Bedeutung) · ↓G5 |
| nichts tun | bleibt wie im Mockup, unentschieden; jede spätere Farbfrage erbt den Widerspruch | ↓G4 (Nacharbeit) |

**E9 — Wonach zerfällt eine Ebene im Produkt?**

| Option | Folge | Zielwirkung |
|---|---|---|
| A — nach Gruppen | braucht Gruppen in jedem Modell; Elemente ohne Gruppe bilden einen Rest; hängt an THE-859 | ↑G2 (die eigene Gliederung des Nutzers) · ↓G4 (Rest-Fall und Überlappung) |
| B — nach Workspace | sofort verfügbar; Projekte mit einem Workspace zerfallen nicht | ↑G4 · ↓G2 (in den meisten Projekten ohne Wirkung) |
| C — nach einem neuen Merkmal „Bereich“ | neues Feld, Pflege und Migration; Import muss es füllen | ↑G2 · ↓G4 |
| nichts tun | die Explosionsdarstellung zieht nur die Ebenen auseinander und zerlegt sie nicht | ↑G4 · ↓G2 |

**E10 — Wo leben Gesetze und Requirements in der Welt?**

| Option | Folge | Zielwirkung |
|---|---|---|
| A — eigene Fläche über der Motivation-Ebene | eine Fläche, die keine ArchiMate-Ebene ist; sie zeigt Daten der Conformance (ADR-0003); braucht ein ADR | ↑G5 (das Recht ist sichtbar das Dach) · ↑G1 (jede Pflicht zeigt ihre Quelle) · ↓G4 |
| B — als Elemente der Motivation-Ebene | ArchiMate-treu (Requirement und Constraint); die Ebene wird voll; Gesetze konkurrieren mit Zielen | ↑G4 · ↓G2 |
| C — nur in der Linse „Duties“ sichtbar | keine neue Fläche; außerhalb der Linse ist das Recht unsichtbar, was der PO am 29.11. bemängelt hat | ↑G4 · ↓G5 |

**Zu prüfen, keine Entscheidung mit Optionen:** Abschnitt 10 setzt als Zielnutzer den Architekten, der selbst modelliert, „nicht den Zuschauer einer Demo“. Der Auftrag „was jeden von den Socken haut“ nennt auch den Zuschauer. Solange beides gilt, entscheidet E7 den Konflikt im Einzelfall.

### 13.7 Folgen für Schnitt und Messung

- **THE-854 bleibt offen.** Die Annahme hinter Rail, Tiefe und Linse ist weiter geglaubt. Die Zustimmung des PO zum 3D-Mockup ist ein Urteil über die Richtung, kein Versuch mit einer fremden Person.
- **Der Mockup-Versuch aus THE-854 läuft mit dem 3D-Mockup,** sobald dort „Add here“ vorhanden ist.
- **Kein neuer Slice ohne Pre-Flight.** Explosionsdarstellung, Law-Fläche, Missionsrad und Hülle sind Kandidaten für eigene Slices. Jeder braucht vorher seine Entscheidung aus 13.6: N2 braucht E9, N3 braucht E10 und E8, N11 braucht E7, N7 braucht THE-859.
- **Neue Messgröße:** Bilder pro Sekunde im Leerlauf und Zeit je Bild in Bewegung, mit dem Messaufbau aus THE-503 (`perf:measure`). Soll: nicht schlechter als nach THE-503, außer E7 entscheidet es anders.
- **Kill-Kriterien** aus Abschnitt 8 gelten unverändert.

### 13.8 Vokabular

Neu in diesem Nachtrag: **Law-Fläche**, **Requirement** und **Pflicht** (ein Requirement, das ein Element bindet), **Bereich**, **Explosionsdarstellung**, **Missionsrad**, **Hülle**. Sie wandern mit den Begriffen aus dem Kopf dieses Dokuments nach `CONTEXT.md`, sobald 13.6 entschieden ist.

## 14. Nachtrag: eine Adresse je Funktion, ruhiger Rahmen, Höhe (30.11.)

Dieser Abschnitt trägt die Versionen 6 bis 9 des 3D-Mockups nach (Artifact `Qqmj8dMv1LVFreRXMAeeRN`; Mockup-Stand 9, im Artifact als Version 10 geführt). Er ergänzt die Abschnitte 6.3 bis 6.8 und 13. Wo der PO einen Punkt bestätigt hat, steht es in der Spalte „Stand“; alles Übrige ist meine Setzung im Mockup. Den Wortlaut hat der PO nicht gegengelesen.

### 14.1 Was der PO gesagt hat

- Zu Version 6 (jede Funktion hat eine Adresse): „stark, wie alles animiert ist“, aber „der Screen ist komplett überladen“. Frage: Wie stellen 3D-Spieleentwickler Informationen bereit, ohne von der Handlung abzulenken?
- Zu Version 7 (ruhiger Rahmen): „an sich schon ganz nett“.
- Zu Version 8: Auftrag, sie in den Entwurf nachzutragen.
- Neuer Auftrag am 30.11.: TheArchitect soll für alle Unternehmen der Welt gelten, mit ihrer Vernetzung und der Einhaltung von Gesetzen. Dafür links ein Drehregler für die „Höhe“, vom Weltall bis zur kleinsten Datenbasis; er wird größer, wenn man in seine Nähe kommt. Alles so vorbereiten, dass es später mit Brille und Smartphone steuerbar ist.

### 14.2 Was sich am Entwurf ändert

| # | Version | Jetzt | Stand |
|---|---|---|---|
| N14 | 6 | **Eine Adresse je Funktion.** Die 190 Funktionen eines Projekts aus der Funktionspfad-Analyse haben je genau einen Ort: 162 in 23 Abschnitten der fünf Linsen, 17 am Element, 10 in der Welt, 1 in der Suchzeile. Längster Weg 3 Klicks, heute 4. Die Zuordnung innerhalb einer Linse folgt der API-Familie und ist ungefähr. | meine Setzung |
| N15 | 6 | **Fünf Wege hinein:** Befund in der Welt, Karte am Element, Mission, Linse › Abschnitt, Name in der Suche. Die Suche kennt auch die heutigen Namen. | meine Setzung |
| N16 | 7 | **Ruhezustand:** Welt, ein Satz ohne Kasten, ein Dock. 13 statt 29 Schaltflächen. | Richtung vom PO bestätigt |
| N17 | 7 | **Ebenen-Namen an den Platten** statt einer Liste; sie drehen mit. | Richtung vom PO bestätigt |
| N18 | 7 | **Dock und Tray:** Mission, Linse und Zeit zeigen nur den aktuellen Wert; die Auswahl liegt in einem Tray über dem Dock. Die Abschnitte einer Linse stehen im Linsen-Tray. | Richtung vom PO bestätigt |
| N19 | 7 | **Ein Panel zur Zeit:** Karte oder Sheet; in den Modi Connect, Group und Delete bleibt eine einzige Aufforderung. | Richtung vom PO bestätigt |
| N20 | 7 | **Der Rahmen tritt zurück:** nach 6 Sekunden ohne Eingabe wird er blass. | meine Setzung |
| N21 | 8 | **Blick, Hover, Handeln:** fünf Marken im Dock, rot heißt „dort wartet etwas“; Hover öffnet das Tray, Klick heftet es an; im Tray steht die Zahl jeder Linse. | meine Setzung |
| N22 | 8 | **Verben als Ring am Element.** Die Karte zeigt nur noch Name, einen Satz, Fakt und Pfade. | meine Setzung |
| N23 | 8 | **Tippziele mindestens 48 px** auf schmalen Schirmen und bei ungenauem Zeiger. | meine Setzung |
| N24 | 9 | **Höhe:** ein Regler am linken Rand mit sechs Stufen: Space, Network, Company, Layer, Element, Data. Er wächst, wenn der Zeiger nahe kommt. Ziehen fährt die Kamera stufenlos; weit genug hinaus- oder hineinzoomen wechselt die Stufe von selbst. | vom PO beauftragt, Urteil offen |
| N25 | 9 | **Space und Network:** eine Kugel mit 1.017 Beispiel-Unternehmen in sieben Rechtsräumen; darunter das Netz von Example Corp mit 16 Partnern nach Rolle. Die Kugel ist keine Landkarte. | vom PO beauftragt, Urteil offen |
| N26 | 9 | **Data:** die Werte eines Elements, jeder mit seiner Quelle. Die Quellen im Mockup sind Beispieltext. | vom PO beauftragt, Urteil offen |
| N27 | 9 | **Ein Eingang für jedes Gerät:** Maus, Finger und Tasten rufen dieselben Absichten auf (`height`, `turn`, `zoom`, `lens`, `time`, `select`, `verb`, `back`, `search`). | vom PO beauftragt, Urteil offen |

**Zu N24: Die Höhe ersetzt keine Tiefe.** „Tiefe“ aus 6.4 bleibt der Weg Company › Layer › Element. Die Höhe setzt zwei Stufen darüber (Space, Network) und eine darunter (Data).

### 14.3 Befunde

- **Die Spiele-Regel trägt.** Zeigen, wenn es gebraucht wird: Das hat die Zahl der Schaltflächen im Ruhezustand mehr als halbiert, ohne eine Funktion zu streichen.
- **Der Nebel der Szene blendet ferne Linien aus.** Was oberhalb von Company liegt, braucht Material ohne Nebel. Für den Bau: Sichtweite und Höhe gehören zusammen entschieden.
- **Auf dem Handy liegen bei Elementen mit vielen Nachbarn deren Namen unter dem Ring.**
- **Nicht geprüft:** die veröffentlichte Seite selbst, Bilder pro Sekunde, ein echtes Handy, eine Brille. Getestet wurde lokal bei 1000×680 und 375×812.

### 14.4 Was für Brille und Smartphone vorbereitet ist, und was nicht

Vorbereitet: ein Eingang für alle Geräte (N27); nichts hängt allein am Hover; große Ziele bei ungenauem Zeiger (N23); der Regler wächst bei Annäherung, was auch einem Blick- oder Handstrahl hilft; die Szene ist echtes 3D.

Nicht vorbereitet: keine WebXR-Sitzung; Namen, Karte und Dock sind flache HTML-Schichten über dem Bild und müssten in einer Brille in den Raum; keine Steuerung über Lage oder Sprache.

### 14.5 Offene Entscheidungen

Jede Option nennt ihre Folge. Die Zielwirkung bezieht sich auf `docs/strategy/ziele.md`.

**E11 — Wie weit reicht die Welt nach oben?** Die tragende Annahme „ein Kunde will über sein Unternehmen hinaus sehen“ ist geglaubt, nicht gemessen. Vor einem Bau braucht sie ein Entscheidungs-Ticket.

| Option | Folge | Zielwirkung |
|---|---|---|
| A — bis Company (heute; nichts tun) | kein neues Datenmodell; der Regler hat vier Stufen | ↑G4 · ↓G5 (kein Bild für „alle Unternehmen“) |
| B — bis Network | Partner werden Knoten mit Rolle; passt zu „Lieferant wird Knoten“ aus dem Lieferantennetz-Grill vom 30.08.; die Lieferkettenpflicht aus NIS2 bekommt einen Ort; Daten kommen vom Kunden selbst | ↑G2 (Pflicht mit Reichweite sichtbar) · ↓G4 (ein weiteres Modell zu pflegen) |
| C — bis Space | braucht Daten über fremde Unternehmen; offen ist, woher sie kommen und ob Mandanten einander sehen dürfen; jede Aussage über ein fremdes Unternehmen braucht einen Beleg | ↑G5 (starkes Bild) · ↓G1 (Aussagen ohne Beleg drohen) · ↓G4 · ↓G6 (Mandantentrennung berührt) |

**E12 — Was zeigt die unterste Höhe?**

| Option | Folge | Zielwirkung |
|---|---|---|
| A — Werte mit Quelle und Datum | braucht Herkunft je Feld; heute liegt sie nicht für jedes Feld vor | ↑G1 (jeder Wert zeigt seine Quelle) · ↓G4 |
| B — Werte ohne Quelle | schnell gebaut; wiederholt, was die Karte schon zeigt | ↑G4 · ↓G1 |
| C — nichts tun, die Höhe endet bei Element | der Regler hat eine Stufe weniger | ↑G4 · ↓G1 |

**E13 — Meine Setzungen im Rahmen (N20, N21):** Das Verblassen bei Ruhe und das Öffnen des Trays per Hover sind nicht vom PO entschieden. „Nichts tun“ heißt hier: nur Klick, kein Verblassen. E13 hängt an E7 (Bewegung ohne Handlung).

### 14.6 Folgen für Schnitt und Messung

- **THE-854 bleibt offen.** Der Mockup-Versuch mit einer fremden Person ist seit Version 6 machbar, weil dort angelegt, verbunden und gruppiert werden kann.
- **Kein Slice für N24 bis N26 ohne E11 und E12.**
- **N14 ist ein Kandidat für die Funktionspfad-Analyse:** Die Zuordnung der 190 Funktionen liegt als Skript und Ergebnis nur in der Sicherung des Mockups, nicht im Repo.

### 14.7 Vokabular

Neu: **Dock**, **Tray**, **Ring**, **Höhe** mit den Stufen **Space**, **Network** und **Data**, **Rechtsraum**, **Partner**. Die oberste Stufe heißt „Space“ und nicht „World“, weil „World“ in `CONTEXT.md` schon die 3D-Welt eines Projekts meint.


## 15. Nachtrag: Erde, Stadt, Typ-Palette, Fächer (01.12.)

Dieser Abschnitt trägt die Versionen 10 und 11 des 3D-Mockups nach (Artifact `Qqmj8dMv1LVFreRXMAeeRN`; im Artifact als Version 11 und 12 geführt). Er ergänzt Abschnitt 14 und 6.5. Wo der PO einen Punkt bestätigt hat, steht es in der Spalte „Stand“; alles Übrige ist meine Setzung im Mockup. Den Wortlaut hat der PO nicht gegengelesen.

### 15.1 Was der PO gesagt hat

- Zu Version 9, Space: Er dachte „eher an sowas“ wie eine interaktive 3D-Karte des Internets auf der Erdkugel.
- Zu Version 9, Network: „schon ganz nice“, aber die Company mit den Layern darin „noch nicht gut“. Vorbild: ein Stadt-Zwilling.
- Zu Version 9, Company: die Layer „schon ganz nice“, aber hochwertiger und interaktiver, „natürlich ohne die Anforderungen an eine ArchiMate View zu verletzen“.
- Zu Version 10: Er kann sich vorstellen, wie im Video eines Stadt-Zwillings auf der Company-Ebene einzusteigen. Mit der Data-Ebene ist er „nicht ganz zufrieden“. Frage: „evtl. unseren Claim ändern und doch eine neue Welt aufmachen?“
- Auf meine Empfehlung (keine zweite Welt; die unterste Höhe als Fächer in derselben Welt): „Ja, V11 bauen“. Das ist ein Auftrag für das Mockup. Ein Urteil zu Version 11 steht aus.

### 15.2 Was sich am Entwurf ändert

| # | Version | Jetzt | Stand |
|---|---|---|---|
| N28 | 10 | **Space ist die Erde.** Küsten als grobe, von Hand gesetzte Umrisse, Land als Punkte, ein Gradnetz, Lichtpulse auf den Hauptverbindungen. Example Corp liegt bei Frankfurt, die Rechtsräume an ihren Orten. Es wird kein Kartenmaterial geladen. Das ersetzt in N25 den Satz „Die Kugel ist keine Landkarte“. | Richtung vom PO vorgegeben, Urteil offen |
| N29 | 10 | **Network ist eine Stadt.** Die Unternehmen im Umkreis sind dunkle Blöcke; die 16 Partner sind Türme mit den sechs Ebenenfarben. | Richtung vom PO vorgegeben, Urteil offen |
| N30 | 10 | **Ebenen als Platten:** jede Ebene hat eine Kante, vier Pfosten halten den Stapel, darunter liegt Licht. Der Zeiger auf einem Ebenen-Namen hebt die Platte hervor. | Richtung vom PO vorgegeben, Urteil offen |
| N31 | 10 | **Befunde als Marker:** eine Spitze und ein Ring am Element, dazu ein Schild, das man anklicken kann. Der Zeiger auf einem Element zeigt seine Beziehungen und Nachbarn. | meine Setzung |
| N32 | 11 | **Einstieg in der Stadt.** Example Corp steht beim Start zwischen ihren Nachbarn; der Boden liegt direkt unter dem Stapel. Die Stadt ist blass, einfarbig und nicht anklickbar. Sie tritt zurück, wenn ein Element gewählt ist, und verschwindet bei Layer und Data. Gebäude zwischen Kamera und Stapel blenden aus. Die Farben der Partner-Türme kommen erst auf Network-Höhe. | vom PO beauftragt, Urteil offen |
| N33 | 11 | **Typ-Palette.** „+ add“ fragt am Bereich nach dem ArchiMate-Typ der Ebene, bevor das Element entsteht. Jedes Element trägt seinen Typ auf der Karte und beim Zeigen. Das setzt „Add here“ aus 6.5 um; den „Eintrag für die übrigen“ Typen hat das Mockup nicht. | von mir vorgeschlagen, vom PO beauftragt, Urteil offen |
| N34 | 11 | **Form nach Aspekt.** Ein Block ist aktive Struktur, ein flacher Block ist Verhalten, eine Platte ist passive Struktur. Elemente der Motivation bleiben Blöcke. In der Linse Cost zeigt die Höhe weiter die Kosten. | meine Setzung |
| N35 | 11 | **Data ist ein Fächer.** Das Element steht in der Mitte. Fünf Facetten liegen daneben: Values, Sources, Duties, Relations, History, jede mit ihrer Zahl und einer roten Marke, wo etwas fehlt. Die gewählte Facette fächert in ihre Einträge auf; die Karte zeigt einen Eintrag mit seiner Quelle. Die übrige Welt wird dunkel. Das ersetzt die Tabelle mit Punktgitter aus N26. | vom PO beauftragt, Urteil offen |
| N36 | 11 | **Lücken am Ort schließen.** Ein Wert ohne Quelle bekommt dort eine Quelle, eine Pflicht ohne Besitzer dort einen Besitzer; beides mit Quittung und Undo. | meine Setzung |
| N37 | 11 | **Die Linse wählt die erste Facette:** Duties öffnet Duties, Risk öffnet Relations, Change öffnet History, sonst Values. Tasten 1 bis 5 wählen die Facette. Die Absicht `facet` ergänzt N27. | meine Setzung |

**Zu N33: Welche Typen das Mockup anbietet.** Motivation: Goal, Driver, Outcome, Principle, Requirement, Stakeholder. Strategy: Capability, Value stream, Course of action, Resource. Business: Process, Function, Service, Actor, Role, Object. Application: Component, Interface, Service, Function, Data object. Technology: Node, Device, System software, Service, Artifact, Communication network. Das ist eine Auswahl von 27 Typen; welche „die häufigsten“ je Ebene sind, bleibt wie in Abschnitt 9 offen. Die Beispiel-Elemente bekommen ihren Typ nach einer Regel aus dem Namen.

**Zu N34: Was die Form sagt und was nicht.** Die Form zeigt den Aspekt, nicht den Typ. Component und Interface sehen gleich aus. Die Zeichen der ArchiMate-Notation je Typ fehlen im Mockup weiter.

### 15.3 Befunde

- **Stadt und zerlegte Ebene schließen sich aus.** Beim Zerlegen sinken die unteren Ebenen unter den Boden. Deshalb verschwindet die Stadt dort. Für den Bau: Boden und Explosionsdarstellung gehören zusammen entschieden.
- **Farbe zieht den Blick.** Mit farbigen Partner-Türmen stand auf Company-Höhe nicht mehr der eigene Stapel im Vordergrund. Einfarbig trägt.
- **Gebäude im Vordergrund stören.** Auf dem Handy lag ein Gebäude vor dem Dock. Was näher an der Kamera steht als der Stapel, blendet deshalb aus.
- **Der Fächer braucht am Handy eine andere Form.** Bei 375 px passen fünf Facetten nicht auf einen Bogen. Dort liegen sie als Reihe, die Einträge als Liste darunter; die Karte kommt erst, wenn ein Eintrag gewählt ist.
- **Die Aktion gehört über die Zeilen.** Auf dem Handy lag der Knopf zum Schließen einer Lücke unter dem Kartenrand.
- **ArchiMate bleibt unverändert** in Reihenfolge und Farbe der Ebenen, in den Beziehungstypen und in den Namen.
- **Bekannt und nicht behoben:** Auf der zerlegten Ebene überlagern sich links oben Ebenen-Name und Bereichsname. Die Küsten sind grob.
- **Nicht geprüft:** die veröffentlichte Seite selbst, Bilder pro Sekunde, ein echtes Handy. Getestet wurde lokal bei 1000×680 und 375×812. Von den Vorlagen habe ich Einzelbilder gesehen, nicht die Videos im Ganzen.

### 15.4 Offene Entscheidungen

Jede Option nennt ihre Folge. Die Zielwirkung bezieht sich auf `docs/strategy/ziele.md`.

**E12 — Stand.** Das Mockup zeigt jetzt Option A (Werte mit Quelle) als Fächer. Die Folge von A bleibt: Das Produkt braucht die Herkunft je Feld. Die Quellen und Lücken im Mockup sind Beispieldaten.

**E14 — Eine Welt oder zwei?** Die Frage hat der PO gestellt. Entschieden ist nur, was das Mockup zeigt. Über den Claim „Eine Welt, ein Rahmen“ ist nicht entschieden.

| Option | Folge | Rückholbarkeit | Zielwirkung |
|---|---|---|---|
| A — Fächer in derselben Welt (Mockup, Version 11) | eine neue Figur auf der untersten Höhe; Regler, Linse, Dock und Karte bleiben; der Claim bleibt | billig: Der Fächer ist eine Darstellung über denselben Daten | ↑G1 (jeder Wert zeigt seine Quelle) · ↑G2 · ↓G4 (eine Figur mehr zu pflegen) |
| B — zweite Welt für Recht und Daten | der Claim wird „zwei Welten“; zwei Arten zu navigieren und ein Wechsel dazwischen; ADR-0014 und dieser Entwurf werden neu geschrieben | teuer: Zwei Navigationsmodelle wachsen auseinander | ↑G5 (eigenes Bild für Regulatorik) · ↓G2 (mehr zu lernen) · ↓G4 |
| C — nichts tun (Tabelle mit Punktgitter, Version 9 und 10) | kein Aufwand; der PO ist damit nicht zufrieden | — | ↑G4 · ↓G1 |

B kommt zurück, wenn belegt ist, dass der zahlende Kunde vor allem Regulatorik kauft und die Architektur Nebensache ist (G3). Dazu gibt es keine Messung.

**E15 — Trägt die Form den Aspekt? (N34)**

| Option | Folge | Zielwirkung |
|---|---|---|
| A — Form nach Aspekt (Mockup) | drei Formen; der Typ steht auf der Karte und beim Zeigen | ↑G2 (Typwahl hat eine sichtbare Folge) · ↓G1, wenn ein Architekt die Form für ein ArchiMate-Zeichen hält |
| B — ein Zeichen je Typ am Element | braucht einen Zeichensatz, der aus der Ferne lesbar bleibt; bei rund 300 Elementen wird das Bild dichter | ↑G1 (Notation erkennbar) · ↓G4 · gegen die Ruhe-Regel aus N16 |
| C — nichts tun: alle Elemente sind Würfel | der Typ steht nur auf der Karte | ↑G4 · ↓G2 |

**E16 — Stadt schon auf Company-Höhe? (N32)** E16 hängt an E11. Bei E11 A (Welt reicht bis Company) gibt es keine Stadt.

| Option | Folge | Zielwirkung |
|---|---|---|
| A — Stadt ab Company, sobald Partnerdaten da sind (Mockup) | der Einstieg zeigt, was über dem Unternehmen liegt; ohne Partnerdaten bleibt der Stapel allein, also zwei Zustände des Einstiegs | ↑G5 · ↑G2 (der Regler erklärt sich selbst) · ↓G4 · berührt E7 und die Bildrate aus THE-503 |
| B — Stadt erst ab Network (Version 10; nichts tun) | der Einstieg bleibt ruhig; wer nie aufsteigt, sieht das Netz nie | ↑G4 · ↓G5 |

**Zu N28:** Der Entscheid vom 30.08. (Lieferantennetz-Grill) heißt „kein MapLibre“. Das Mockup lädt keine Karte und verletzt ihn nicht. Ein Bau mit genauen Küsten bräuchte Kartenmaterial und würde den Entscheid wieder öffnen.

### 15.5 Folgen für Schnitt und Messung

- **THE-854 bleibt offen.** Im Mockup-Versuch hat „Element anlegen“ jetzt einen Schritt mehr: den Typ wählen. Das gehört in die Aufgabenbeschreibung des Versuchs.
- **Kein Slice für N32 ohne E11, keiner für N35 und N36 ohne E12.**
- **N33 hängt an keiner offenen Entscheidung aus diesem Abschnitt.** Es bleibt bei Slice S2 aus Abschnitt 7.
- **Die Quelle des Mockups liegt außerhalb des Repos.**

### 15.6 Vokabular

Neu: **Stadt** (das Umfeld auf Company- und Network-Höhe), **Palette** (die Typwahl bei „+ add“), **Fächer**, **Facette** mit den Namen **Values**, **Sources**, **Duties**, **Relations**, **History**, **Lücke** (ein Wert ohne Quelle, eine Pflicht ohne Besitzer), **Aspekt**.


## 16. Nachtrag: Linse ist Viewpoint, Standorte, Persona, Blick (01.12.)

Dieser Abschnitt trägt die Versionen 12 bis 14 des 3D-Mockups nach (Artifact `Qqmj8dMv1LVFreRXMAeeRN`; im Artifact als Version 13 bis 15 geführt). Er ergänzt die Abschnitte 6.3, 6.5, 14 und 15. Wo der PO einen Punkt bestätigt hat, steht es in der Spalte „Stand“; alles Übrige ist meine Setzung im Mockup. Den Wortlaut hat der PO nicht gegengelesen.

### 16.1 Was der PO gesagt hat

- Zu Version 11: „optisch finde ich dies echt gelungen“. Neue Frage: Ein Enterprise Architect orchestriert Prozess-, Applikations-, Daten- und Technologie-Architekturen über Standorte hinweg. „Wie könnte man dies sinnig darstellen?“
- Ein Fall dazu, aus Termin- und Aktivitätenplanung: Ein Standort nutzt Jira, ein anderer eine APEX-Datenbank, mit je eigenen Projekten, Gliederungen, Meilensteinen, Vorgehensweisen und Labels. Folge: Alle sehen Projekte verschieden, Anforderungen werden verschieden geschrieben, „Prozesse greifen nicht ineinander“.
- Zur Frage, welches Bild dafür das richtige ist: Das hängt vom Anwendungsfall ab; „genau deswegen baut man ja in TOGAF mit ArchiMate Viewpoints auf Basis des Concerns auf“.
- Auftrag für Version 12, mit der Vorlage „Total Data“: „nimm deine drei geratenen Concerns und bau V12 und sind Linsen nicht genau Viewpoints?!“
- Zu Version 12: Das seien nur Beispiel-Viewpoints. Andere Benutzer haben andere Fragen, etwa Enterprise Architect, CTO, CEO. „Wie gehen wir damit um?“
- Auf meine Empfehlung (Katalog mit Rollen-Voreinstellung als nächster Mockup-Schritt, eigene Linsen als Richtung): „ich folge deiner Empfehlung“. Dazu der Wunsch: oben rechts ein Benutzer-Logo mit Benutzerverwaltung darunter, daneben der Viewpoint, den der Benutzer gerade innehat; der Wechsel der Persona animiert, etwa indem sich die Architektur um 90 Grad dreht. „Ich bin offen für alles. Bloß weniger Komplexität. Einfache, intuitive Bedienung ist das A und O.“
- Auf meinen Gegenvorschlag (Persona statt Linse neben dem Avatar; Streifen über der stehenden Welt statt einer Drehung): „Ja, bau V13“.
- Zu Version 13: „ich bin sehr zufrieden“.
- Frage mit der Vorlage eines gemalten Stadtpanoramas in Kurvenperspektive: Müssen wir für die Brille solche Perspektiven berücksichtigen? Bringt das einen Mehrwert, senkt es Komplexität?
- Auf meinen Vorschlag, den Standpunkt-Gedanken am Flachbild zu probieren: „Ja, probier es“. Das ist ein Auftrag für das Mockup. Urteile zu Version 12 und 14 stehen aus.

### 16.2 Was sich am Entwurf ändert

| # | Version | Jetzt | Stand |
|---|---|---|---|
| N38 | 12 | **Eine Linse ist ein Viewpoint.** Sie stellt drei Dinge ein: „Shows“ (welche Typen), „Arranged by“ (Area oder Site), „Marks“ (was hervortritt). Das Linsen-Tray zeigt die drei Einstellungen der gewählten Linse. Es gibt keinen zweiten Begriff „Viewpoint“ neben der Linse. | vom PO angestoßen, Urteil offen |
| N39 | 12 | **Anordnung nach Standort.** Dieselben Platten bekommen Bahnen: hinten ein Streifen „All sites“ für alles Geteilte, vorn je Standort eine Bahn. Die Elemente wandern beim Umschalten sichtbar an ihren Platz. Jede Linse bringt ihre Anordnung mit; der Benutzer kann sie umstellen. Die Gesetzes-Ebene hat keine Bahnen. Der Standort ist keine neue Höhe und kein eigenes Gebäude. | meine Setzung |
| N40 | 12 | **Drei Fragen über Standorte hinweg,** als Linsen: „Do the sites work the same way?“, „Can work pass from site to site?“, „What changes with one tool for all?“. | von mir geraten, vom PO für das Mockup übernommen |
| N41 | 12 | **Begriffe im Fächer.** Auf Data-Höhe zeigt ein Werkzeug seine Begriffe mit dem Stand „matched“ oder „no match“. „Name the match“ schließt die Abweichung am Ort, mit Quittung und Undo. Das ergänzt N35 und N36. | meine Setzung |
| N42 | 12 | **Standorte auf der Erde.** Auf Space-Höhe stehen die Standorte als Punkte mit Linien dazwischen; die anderen Unternehmen treten zurück. Das ergänzt N28. | Vorlage vom PO, Urteil offen |
| N43 | 13 | **Jede Linse trägt eine Frage und einen Adressaten.** Das Tray listet Fragen statt Linsen-Namen; der Kurzname bleibt im Dock. | vom PO für das Mockup entschieden (E17, Option B) |
| N44 | 13 | **Persona.** Sie sortiert die Fragen vor (drei zuerst, die übrigen unter „More questions“ mit Adressat), setzt den Startabstand der Kamera und sagt, wer das Modell ändert. Nur der Architekt ändert: Bei den anderen fehlt „+ add“, der Ring zeigt nur „Explain“, der Name ist fest. Die Persona ist eine Voreinstellung, kein Recht. | von mir vorgeschlagen, vom PO beauftragt; PO „sehr zufrieden“ |
| N45 | 13 | **Oben rechts steht, wer schaut.** Ein Knopf „You look as …“ und daneben der Avatar; unter dem Avatar Konto, Benutzer und Rollen, Abmelden. Die große Zahl rückt darunter. Neben dem Avatar steht die Persona und nicht die Linse, weil die Linse sonst zwei Adressen hätte (N14). | Avatar und Ort vom PO gewünscht; Persona statt Linse ist meine Setzung, vom PO beauftragt |
| N46 | 13 | **Wechsel über Streifen.** Die Welt bleibt stehen. Je Persona liegt ein Streifen darüber, der dieselbe Welt mit den Markierungen ihrer ersten Frage zeigt. Der Zeiger weitet einen Streifen; ein Klick weitet ihn auf das ganze Bild und setzt Persona und Linse. Escape, „Close“ oder die eigene Persona bringen zurück an die Stelle davor. Auf schmalen Schirmen sind es Bänder untereinander. | von mir vorgeschlagen statt der Drehung, vom PO beauftragt; PO „sehr zufrieden“ |
| N47 | 14 | **Blick am Element.** Auf Element-Höhe darf die Ansicht unter den Horizont kippen. Der Blick nach oben zeigt, was das Element trägt und welche Anforderung es bindet; der Blick nach unten, worauf es läuft. Auslöser: senkrecht ziehen, Pfeil hoch und runter, zwei Chips am Element. Die Kamera rückt die gemeinten Nachbarn ins Bild, die Karte sagt es in einem Satz, und der Blick bleibt beim Weitergehen zum Nachbarn erhalten. | Probe, vom PO beauftragt, Urteil offen |
| N48 | 14 | **Eine Zählung.** Karte, Risikotext und Blick zählen nur Beziehungen zu Elementen, die im gewählten Jahr bestehen. | meine Setzung |

**Zu N27:** Neue Absichten sind `arrange`, `persona`, `choosePersona` und `look`.

**Zu N39: Was die Anordnung nicht ist.** Sie ändert keine Beziehung und keinen Typ. Ein Element hat genau einen Standort oder gilt für alle. Ein Element, das an einem Standort neu angelegt wird, hat noch keinen Bereich; das Mockup sagt das beim Anlegen.

**Zu N40: Was das Mockup meldet.** „Same way“: 9 von 18 Fähigkeiten werden verschieden umgesetzt, zuerst der Fall des PO (Plant A mit Jira, Plant B mit APEX database, Hub C mit MS Project). „Handover“: 86 Beziehungen kreuzen eine Standortgrenze, 2 davon sind Übergaben, und 3 von 6 Planungsbegriffen haben kein Gegenstück. „One tool“: Drei Werkzeuge gehen 2028, eines kommt, die Betriebskosten sinken von € 200 k auf € 150 k. Standorte, Werkzeuge, Begriffe und der Plan sind erfunden; die 86 entstehen aus einer Zufallsverteilung der Elemente auf Standorte.

**Zu N43 und N44: Fragen und Personas im Mockup.** Die Fragen: „What is there?“, „What can fail?“, „What does it cost to run?“, „Which duties have no owner?“, „What changes until 2028?“ und die drei aus N40. CEO: Kosten, Risiko, Pflichten. CTO: Risiko, Änderung, ein Werkzeug für alle. Architect: Bestand und die zwei übrigen Standort-Fragen. Die Personas und ihre Zuordnung sind geraten.

**Zu N44: Die Höhe unterscheidet sich nur leicht.** Alle drei Personas starten auf Company-Höhe; der CEO steht weiter weg, der Architekt näher.

### 16.3 Befunde

- **Der Fall des PO ist eine Abweichung, keine Lücke.** Dort fehlt nichts; es ist verschieden. Die rote Marke für „fehlt“ aus N35 ist dafür das falsche Zeichen. Das Mockup zeigt Abweichung bisher nur an den Begriffen im Fächer.
- **Was der Code heute hat** (geprüft am 01.12. im Haupt-Checkout): Die 15 ArchiMate-Viewpoints in `packages/shared/src/constants/archimate-viewpoints.ts` sind Typ-Filter ohne Concern, Stakeholder und Anordnung; benutzt werden sie in Toolbar, Element-Palette und Verbindungswahl. Ein Typ `Viewpoint` mit `stakeholders` und `concerns` steht in `packages/shared/src/types/togaf.types.ts` und wird nirgends verwendet. `location` ist ein Elementtyp. Die sieben Benutzerrollen sind Architekten, Analyst und Viewer; CEO und CTO gibt es nur als Stakeholder im Projekt, mit einem Feld `interests`, das heute nur die Simulation speist.
- **Die Leiter hilft bei Begriffen nicht.** Ihre Schleifenprüfung gilt laut Methodenkatalog nur für umkehrbare Zahlen-Übersetzungen.
- **„Handover“ ist dicht.** Die zwei Übergaben leuchten, die übrigen 84 Linien sind gedimmt, aber das Bild bleibt voll.
- **„One tool“ ist dünn.** Die Linse zeigt wenige Elemente.
- **Die Streifen kosten Rechenzeit.** Die Welt wird je Streifen einmal gezeichnet, solange die Auswahl offen ist.
- **Am Handy brauchen die Streifen eine andere Form.** Waagerechte Bänder schneiden bei schräger Sicht je eine andere Ebene heraus. Deshalb schaut die Kamera dort von oben entlang der langen Seite. Das Band des CEO (Kosten) wirkt dabei blass.
- **Das Linsen-Tray ist am Desktop hoch.** Offen überdeckt es die große Zahl.
- **Der Blick nach oben ist das stärkere Bild.** Am Flachbild ersetzt er die Pfad-Knöpfe der Karte nicht sicher, weil die waagerechte Ansicht die Nachbarn schon zeigt. Der Gewinn liegt darin, dass der Blick die gemeinten Nachbarn ins Bild rückt und den Rest abdunkelt. Am Handy überdecken Ring und Chips die Nachbarn. Das ist meine Einschätzung aus den Bildern, kein Messwert.
- **Bekannt und nicht behoben:** die Überlagerung der Namen auf der zerlegten Ebene aus 15.3.
- **Nicht geprüft:** die veröffentlichte Seite selbst, Bilder pro Sekunde, ein echtes Handy, eine Brille; ob Kunden Standorte modellieren und ob sie die Stakeholder-Interessen pflegen. Getestet wurde lokal bei 1000×680 und 375×812. Von den Vorlagen habe ich Einzelbilder gesehen: bei „Total Data“ Einzelbilder der Animation, beim Stadtpanorama vier von sieben Bildern.

### 16.4 Brille: was aus der Vorlage folgt, und was nicht

Die Vorlage biegt gerade Linien, damit der Blick nach oben und nach unten auf ein flaches Bild passt. Das übernimmt der Entwurf nicht. In einer Brille liefert die Kopfbewegung das weite Blickfeld, und am Flachbild verzerrt die Biegung Längen und Lagen; in der Linse Cost ist die Höhe einer Säule die Aussage.

Übernommen ist der Standpunkt: Bis Layer-Höhe liegt die Welt als Gegenstand vor dem Betrachter, ab Element-Höhe steht er am Element (N47).

Drei Regeln ergänzen 14.4. Sie sind mein Vorschlag und vom PO nicht entschieden (E22):

1. **Kein Rahmen an Bildschirmecken als einzige Form.** Dock, Zahl und Avatar hängen heute an den Rändern; in einer Brille müssten sie an der Hand oder an der Welt hängen.
2. **Die Kamera fliegt nicht von selbst.** Die Höhenfahrten bewegen heute den Betrachter; in einer Brille müsste sich die Welt bewegen.
3. **Oben und unten behalten ihre Bedeutung.** Keine Linse und keine Anordnung dreht die Reihenfolge der Ebenen um.

Die Brille als Zielgerät ist nicht belegt; kein Kunde hat danach gefragt. Die Aussagen zur Brille stammen aus meinem Wissen und sind an keinem Gerät geprüft.

### 16.5 Offene Entscheidungen

Jede Option nennt ihre Folge. Die Zielwirkung bezieht sich auf `docs/strategy/ziele.md`.

**E17 — Woher kommen die Fragen?** Für das Mockup hat der PO am 01.12. Option B gewählt und C als Richtung genannt. Für das Produkt ist nichts entschieden. C steht auf der Annahme, dass Kunden die Interessen ihrer Stakeholder pflegen; sie ist geglaubt, nicht gemessen, und braucht vor einem Bau ein Entscheidungs-Ticket.

| Option | Folge | Rückholbarkeit | Zielwirkung |
|---|---|---|---|
| A — feste Liste für alle (Version 12) | kein Aufwand; jede neue Frage ist ein Release | — | ↑G4 · ↓G2 (fremde Fragen bleiben unbeantwortet) |
| B — Katalog, jede Linse mit Frage und Adressat, die Rolle sortiert vor (Version 13) | wir pflegen den Katalog und raten die Zuordnung | billig: Die Zuordnung ist eine Tabelle | ↑G2 · leicht ↓G4 |
| C — B und eigene Linsen aus den Interessen der Stakeholder | ein neues Datenobjekt, das geteilt und migriert werden muss; der ungenutzte Typ `Viewpoint` bekäme einen Zweck | teuer, sobald Kunden eigene Linsen gespeichert haben | ↑G2 · ↑G5 (Concern führt zum Viewpoint, wie in TOGAF) · ↓G4 |
| D — nur die freie Frage, kein Katalog | die Antwort ist nicht wiederholbar; braucht die Ask-Schicht | billig | ↑G5 · ↓G1 (gleiche Frage, anderes Bild) |
| nichts tun | die acht Linsen bleiben Beispiele | — | neutral |

**E18 — Was ist ein Standort in der Welt?** Die Annahme „Kunden modellieren Standorte“ ist geglaubt, nicht gemessen.

| Option | Folge | Zielwirkung |
|---|---|---|
| A — eine Anordnung auf denselben Platten (Version 12) | jedes Element braucht einen Standort oder „alle“; ohne diese Angabe ist die Anordnung leer | ↑G2 (ein Bild für „über Standorte hinweg“) · ↓G4 |
| B — je Standort ein eigener Stapel | Vergleiche zwischen Standorten brauchen einen Ortswechsel; geteilte Elemente stehen mehrfach oder nirgends | ↑G5 · ↓G2 (mehr zu lernen) · ↓G4 |
| C — nichts tun: Standort bleibt ein Elementtyp | kein Aufwand; die Frage des PO bleibt ohne Bild | ↑G4 · ↓G2 |

**E19 — Wie zeigt das Produkt eine Abweichung?**

| Option | Folge | Zielwirkung |
|---|---|---|
| A — Begriffe je Werkzeug, Abgleich von Hand (Version 12) | ein neues Datenobjekt; jemand muss die Begriffe erfassen; jeder Abgleich braucht einen Beleg | ↑G2 (trifft den Fall des PO) · ↑G1, wenn der Abgleich seine Quelle zeigt · ↓G4 |
| B — nur der Hinweis „dieselbe Fähigkeit, verschiedene Werkzeuge“ | lässt sich aus Prozessen, Anwendungen und Standorten ableiten; sagt nichts über Begriffe | ↑G4 · ↑G2 (kleiner als bei A) |
| C — nichts tun | Abweichungen bleiben unsichtbar | ↑G4 · ↓G2 |

**E20 — Persona: Voreinstellung oder Recht?** E20 hängt an E17.

| Option | Folge | Zielwirkung |
|---|---|---|
| A — Voreinstellung; der Architekt wechselt sie, um durch fremde Augen zu sehen (Version 13) | ein Mechanismus für beide Fälle: Loggt später ein CEO selbst ein, startet er mit seiner Persona. Was jemand darf, bleibt Sache der Rollen | ↑G2 (weniger auf dem Schirm) · ↓G1, wenn jemand die Persona für eine Zugriffsgrenze hält |
| B — Persona an die Benutzerrolle gebunden | neue Rollen für Nicht-Architekten; die Persona wird zur Zugriffsgrenze und braucht Prüfung und Audit | ↑G1 · ↓G4 · berührt G6 |
| C — nichts tun: keine Persona | alle sehen alle Fragen und alle Verben | ↑G4 · ↓G2 |

**E21 — Bleibt der Blick am Element? (N47)**

| Option | Folge | Zielwirkung |
|---|---|---|
| A — am Flachbild behalten | zwei Chips mehr am Element; die Neigung bekommt eine Bedeutung, die gelernt werden muss | ↑G2, wenn er die Pfad-Knöpfe ersetzt; das ist nicht belegt · ↓G4 |
| B — nur als Regel für eine spätere Brille festhalten | kein Bau; der Gedanke bleibt in 16.4 | ↑G4 |
| C — nichts tun: die Probe entfällt | wie Version 13 | ↑G4 |

**E22 — Die drei Brillen-Regeln aus 16.4 verbindlich machen?** „Nichts tun“ heißt: Der Rahmen darf fest an den Bildschirmrändern hängen. E22 hängt an E7 (Bewegung ohne Handlung).

| Option | Folge | Zielwirkung |
|---|---|---|
| A — als Regeln in den Entwurf | der Rahmen muss sich von den Rändern lösen lassen; Kamerafahrten brauchen eine zweite Form | ↑G5 · ↓G4 |
| B — nichts tun, bis ein Kunde eine Brille nennt | kein Aufwand heute; ein späterer Umbau wird teurer | ↑G4 · ↓G5 |

### 16.6 Folgen für Schnitt und Messung

- **THE-854 bleibt offen.** Im Mockup-Versuch muss die Aufgabenbeschreibung die Persona nennen: Nur als Architekt lässt sich anlegen, verbinden und gruppieren.
- **Kein Slice für N39 bis N42 ohne E18 und E19, keiner für N43 bis N46 ohne E17 und E20, keiner für N47 ohne E21.**
- **N45 berührt Slice S1 aus Abschnitt 7.** Der Rahmen bekommt oben rechts zwei Elemente mehr, und die Zahl rückt darunter.
- **N38 hängt an keiner offenen Entscheidung.** Die drei Einstellungen beschreiben, was eine Linse schon tut.
- **Die Quelle des Mockups liegt außerhalb des Repos.**

### 16.7 Vokabular

Neu: **Anordnung** mit den Werten **Area** und **Site**, **Standort**, **Bahn**, **Übergabe**, **Begriff** und **Abgleich**, **Frage** und **Adressat** (an der Linse), **Persona**, **Streifen** (schmal: **Band**), **Blick** mit den Werten **up**, **level** und **down**. „Viewpoint“ wird kein eigener Begriff: Gemeint ist die Linse.

## 17. Nachtrag: die feine Linie (02.12.)

Dieser Abschnitt trägt Version 15 des 3D-Mockups nach (Artifact `Qqmj8dMv1LVFreRXMAeeRN`; im Artifact als Version 16 geführt; gebaut am 01.12.). Er ergänzt die Abschnitte 14 bis 16. Version 15 bringt keine neue Funktion, kein neues Bedienelement und keine neue Absicht (N27). Geändert ist nur, wie stark jeder Strich ist. Wo der PO einen Punkt bestätigt hat, steht es in der Spalte „Stand“; alles Übrige ist meine Setzung im Mockup. Den Wortlaut hat der PO nicht gegengelesen.

### 17.1 Was der PO gesagt hat

- Mit drei Vorlagen-Bildern (Karten mit dünnen Verbindungslinien, Bündel aus Haarlinien, Glasflächen): „Was ich mir als Nächstes wünsche, ist, dass die Anzeige filigraner wird, ohne die Frames oder die GPU-Last hochgehen zu lassen.“
- Auf meine Frage, ob Version 15 in den Entwurf soll: „Ja, nachtragen“. Ein Urteil zu Version 15 steht aus.

### 17.2 Was sich am Entwurf ändert

| # | Version | Jetzt | Stand |
|---|---|---|---|
| N49 | 15 | **Ein Element ist ein Glasblock mit Haarlinien-Kanten.** Gefüllt ist nur ein markiertes Element. Aus der Ferne bekommen die Flächen etwas mehr Farbe, damit die Blöcke nicht verschwinden. | Wunsch „filigraner“ vom PO; Ausführung meine Setzung, Urteil offen |
| N50 | 15 | **Der Halo ist ein schwaches Glimmen.** Ein feiner Ring erscheint nur an markierten Elementen, und nur, wenn das Element groß genug im Bild steht. | meine Setzung, Urteil offen |
| N51 | 15 | **Eine Beziehung ist eine geschwungene Haarlinie.** Sie verlässt das Element senkrecht und ist in der Mitte blasser. Zwischen zwei Elementen derselben Ebene ist sie ein flacher Bogen. Viele Beziehungen bilden am Element einen Stiel, der sich auffächert. Die Lichtpunkte und der Regen aus Abschnitt 13 laufen auf derselben Kurve. | meine Setzung nach der Vorlage, Urteil offen |
| N52 | 15 | **Eine Platte hat einen Haarlinien-Rand und kleine Kreuze.** Das volle Raster ist nur noch schwach und verschwindet, wenn es zu dicht wird. Die Bahn-Linien aus N39 sind Haarlinien, die Scheibe unter der Platte ist dünner, und die Erde hat einen dünnen Luftrand statt eines breiten Scheins. | meine Setzung, Urteil offen |
| N53 | 15 | **Der Rahmen hat Haarlinien-Ränder und dünnere Schrift.** Ein Rand ist auf dichten Bildschirmen einen Gerätepixel breit. Die große Zahl ist dünner und hat keinen Schein, kleine Etiketten stehen in Versalien, und die Farbpunkte leuchten nicht mehr. Hinter den Flächen wird nichts mehr weichgezeichnet; dafür sind die Flächen dunkler. | meine Setzung, Urteil offen |
| N54 | 15 | **Vier Regeln für die Grafiklast:** kein neuer Zeichenaufruf, kein größeres Sprite, keine größere Zeichenfläche, kein Weichzeichner über der Welt. | mein Vorschlag, nicht entschieden (E23) |

**Zu N49: Die Füllung trägt jetzt eine Bedeutung.** Bis Version 14 waren alle Elemente gefüllt. Jetzt heißt gefüllt: Die gewählte Linse markiert dieses Element, oder es ist ausgewählt. Die Schwelle ist derselbe Wert, der die Größe des Halos bestimmt. In der Linse Plain ist deshalb kein Element gefüllt.

**Zu N51: Was die Kurve nicht ist.** Sie ändert keine Beziehung und trägt keine Aussage. Die Form folgt nur aus den zwei Endpunkten.

**Zu N53: Warum kein Weichzeichner.** Das Mockup zeichnet die Welt in jedem Bild neu. Jede weichgezeichnete Fläche darüber muss der Browser deshalb in jedem Bild neu weichzeichnen.

### 17.3 Messung

Gemessen wurde im Browser-Pane am Mac bei 1000×680 CSS-Pixeln; die Zeichenfläche hat dabei 1750×1190 Pixel. Verfahren: dieselbe Szene vielfach direkt hintereinander zeichnen, nach jedem Bild auf die GPU warten, den besten von sechs Läufen zählen.

| | Version 14 | Version 15 |
|---|---|---|
| Grafikzeit pro Bild, Company-Höhe, Linse Plain | 0,52 ms | 0,52 ms |
| Grafikzeit pro Bild, Linse Risk | 0,53 ms | 0,52 ms |
| Grafikzeit pro Bild bei vierfacher Pixelzahl | 1,25 ms | 1,23 ms |
| Zeichenaufrufe | 30 | 30 |
| Dreiecke | 20.894 | 20.894 |
| Punkte | 7.429 | 7.429 |
| Liniensegmente | 7.824 | 14.675 |
| Weichgezeichnete Fläche in Ruhe | 26.772 px² | 0 |
| Weichgezeichnete Fläche mit offener Karte | rund 105.000 px² | 0 |

- **Die Zahl der Liniensegmente ist fast doppelt so hoch,** weil jede Kurve aus 14 Stücken besteht. Die CPU schreibt wie vorher zwei Endpunkte je Beziehung; die Kurve entsteht in der Grafikkarte.
- **Ein erster Lauf mit Mittelwerten zeigte 1,4 gegen 1,5 ms.** Die Gegenprobe mit Bestwert und mit einzeln abgeschalteten Teilen zeigte, dass das Rauschen war.
- **Die Messung trennt auf diesem Gerät kaum.** Schaltet man ein einzelnes Teil der Welt ab (Platten, Elemente, Halos oder Beziehungen), sinkt die Zeit nur um 0,01 bis 0,03 ms. Der Lauf mit vierfacher Pixelzahl ist ein Ersatz für ein schwächeres Gerät, kein Beleg dafür.
- **Nicht gemessen:** die Zeit des Compositors (dort liegt der Gewinn aus dem entfallenen Weichzeichner), ein echtes Handy, eine schwache Grafikkarte, Bilder pro Sekunde auf der veröffentlichten Seite.

### 17.4 Befunde

- **Unmarkierte Elemente fallen in der Übersicht weniger auf als in Version 14.** Das ist gewollt und nicht beurteilt.
- **Gedimmte Elemente wirken als fast schwarze Blöcke.** Sie verdecken, was hinter ihnen liegt, ohne selbst etwas zu sagen.
- **„Filigran“ hängt an der Pixeldichte.** Geprüft ist nur ein Bildschirm mit Faktor 2. Auf einem Bildschirm mit Faktor 1 bleibt eine Haarlinie einen ganzen Pixel breit.
- **Die Lesbarkeit der dünnen Schrift ist nicht gemessen.** Die große Zahl hat Schriftstärke 100, Überschriften haben 200. Kontrast und Barrierefreiheit sind nicht geprüft.
- **Versalien machen die kleinen Etiketten breiter.** Das Dock wird dadurch etwas breiter.
- **Network- und Space-Höhe sind kaum verändert.** Dort sind nur der Rahmen und der Rand der Erde feiner; die Gebäude der Stadt sind wie in Version 11.
- **Was der Code heute hat** (geprüft am 02.12. im Haupt-Checkout): Die 3D-Szene des Produkts zeichnet nur bei Bedarf (`frameloop="demand"` in `packages/client/src/components/3d/Scene.tsx`), das Mockup in jedem Bild. Die Messwerte aus 17.3 gelten deshalb nicht für das Produkt. Im Client stehen 37 Weichzeichner-Regeln in 27 Dateien; welche davon über der Szene liegen, ist nicht geprüft.
- **Beim Prüfen gesehen, nicht behoben:** Eine Absicht, die während des Schließens der Streifen eintrifft, hinterlässt einen gemischten Zustand: Der gemeldete Zustand und das Bild passen nicht zusammen. Der Code dazu ist seit Version 13 unverändert.
- **Nicht geprüft:** die veröffentlichte Seite selbst, ein echtes Handy, eine Brille. Getestet wurde lokal bei 1000×680 und 375×812, ohne Konsolenfehler, in den Ansichten Company, Risk, Layer, Element, Streifen, Data, Network und Space.

### 17.5 Offene Entscheidungen

Jede Option nennt ihre Folge. Die Zielwirkung bezieht sich auf `docs/strategy/ziele.md`.

**E23 — Die vier Regeln aus N54 verbindlich machen?**

| Option | Folge | Rückholbarkeit | Zielwirkung |
|---|---|---|---|
| A — als Regeln in den Entwurf | Glasflächen mit Weichzeichner über der Welt sind ausgeschlossen; jede Regel lässt sich am Code prüfen | billig: eine Regel streichen | ↑G4 (prüfbar ohne Messgerät) · ↓G5 (kein Milchglas wie in der Vorlage) |
| B — keine Regeln, sondern eine Obergrenze für die Zeit pro Bild | jede Änderung braucht eine Messung auf einem festgelegten Gerät; das Gerät fehlt bisher | billig | ↑G5 · ↓G4 |
| nichts tun | Version 15 bleibt ein Einzelfall; die nächste Änderung kann die Last wieder heben | — | neutral |

**E24 — Bleibt die Füllung das Zeichen für „markiert“? (N49)**

| Option | Folge | Rückholbarkeit | Zielwirkung |
|---|---|---|---|
| A — gefüllt heißt markiert (Version 15) | ein Zeichen mehr, das gelernt werden muss; in der Linse Plain ist nichts gefüllt, und die Ebenenfarbe trägt schwächer | billig: ein Schwellenwert | ↑G2, wenn das Auge schneller beim Befund ist; das ist nicht belegt · ↓G2, wenn unmarkierte Elemente übersehen werden |
| B — alle Elemente gefüllt, nur die Kanten fein | die Füllung bleibt ohne Bedeutung; das Bild ist dichter | billig | neutral |
| nichts tun | Elemente wie in Version 14 | — | neutral |

**E25 — Übernimmt das Produkt die feine Linie?** Die Annahme „eine feinere Darstellung senkt die Last beim Lesen“ ist geglaubt, nicht gemessen. E25 hängt an THE-854.

| Option | Folge | Rückholbarkeit | Zielwirkung |
|---|---|---|---|
| A — nur der Rahmen: Haarlinien, dünnere Schrift, kein Weichzeichner über der Szene | Stilregeln für Slice S1; die 37 Weichzeichner-Regeln müssen gesichtet werden | billig | ↑G4 · ↑G5 (kleiner als bei B) |
| B — Rahmen und Welt: Glasblöcke, Kurven, Platten | eigene Shader im Produkt; eine Messung im Produkt ist nötig, weil die Werte aus 17.3 dort nicht gelten | teuer: Shader und Messaufbau müssen gepflegt werden | ↑G5 · ↓G4 |
| nichts tun | die feine Linie bleibt im Mockup | — | ↑G4 |

### 17.6 Folgen für Schnitt und Messung

- **THE-854 bleibt offen.** Der Mockup-Versuch muss die Version nennen, mit der er läuft; ein Lauf mit Version 14 und einer mit Version 15 sind nicht vergleichbar.
- **Kein Slice für N49 bis N52 ohne E24 und E25, keiner für N53 ohne E25.**
- **N53 berührt Slice S1 aus Abschnitt 7.** Der Rahmen bekäme Stilregeln, aber kein neues Element.
- **Die Quelle des Mockups und die Messwerte liegen außerhalb des Repos.**

### 17.7 Vokabular

Neu: **Haarlinie** (ein Strich von einem Gerätepixel) und **Füllung** (das Zeichen für ein markiertes Element). „Glasblock“ ist eine Beschreibung und kein eigener Begriff: Gemeint ist das Element.

## 18. Nachtrag: Plätze, Concerns und Linsen nach ISO/IEC/IEEE 42010 (05.12.)

Dieser Abschnitt hält fest, was der PO am 05.12. in einem Grill entschieden hat. Anlass war die Probe mit einem echten Modell (Version 20 und 21, Protokoll in `docs/evals/2026-12-05-probe-echtes-modell.md`). Der PO stoppte dort mit der Norm ISO/IEC/IEEE 42010: Der Schnitt in Bereiche gehört zum Viewpoint, nicht zum Modell. Daraus folgte die Frage, wer oben rechts steht.

Die 18 Punkte in 18.2 hat der PO entschieden. Was meine Setzung ist, steht ausdrücklich dabei. Der Abschnitt ersetzt die **Persona** aus N45, N46 und 16.7 durch den **Platz**. Er gilt für das Mockup. Jeder Punkt, der den Bestand des Produkts ändert, braucht vor dem Bau ein Entscheidungs-Ticket und einen Pre-Flight (18.6).

### 18.1 Die Kette

| ISO 42010 | Hier | Was es ist |
|---|---|---|
| Stakeholder | Stakeholder | Person oder Gruppe aus dem Projekt; kann einen Platz besetzen |
| — | Platz | einer von sechs festen Blicken oben rechts |
| Concern | Concern | Frage eines Platzes: Standard-Concern oder eigener Concern des Besetzers |
| Architecture Viewpoint | Linse | rahmt Concerns; legt fest, was leuchtet und wie angeordnet wird |
| Architecture View | View | die Welt unter einer Linse |
| — | Anordnung | Schnitt der Welt in Felder; gehört zur Linse |

### 18.2 Entscheidungen des PO

| # | Entscheidung | Wortlaut des PO |
|---|---|---|
| 1 | Oben rechts steht ein Blick, den man einnimmt. Er sagt nicht, wer eingeloggt ist, und gibt kein Recht. Damit ist E20 für das Mockup beantwortet (Option A). | „Blick, den man einnimmt“ |
| 2 | Dort stehen feste Rollen **und** die Stakeholder des Projekts. | „ich sage beides […] wenn man die Architektur beim CEO CTO CIO vorstellen möchte und dessen sichtweise nicht […] berücksichtigt hat dreht man wieder schleifen“ |
| 3 | Eine feste Rolle ist ein Platz, den ein Stakeholder besetzt. Leere Plätze bleiben sichtbar; Stakeholder ohne Platz stehen darunter. | „Platz, der besetzt wird“ |
| 4 | Sechs Plätze, in jedem Projekt dieselben: CEO, CFO, CTO, CIO, Architect, Compliance. | „diese fünf Plätze, fest für jedes Projekt“, dann „nimm den cfo mit dazu“ |
| 5 | Jeder Platz trägt Standard-Concerns und dazu die Concerns seines Besetzers, je mit Herkunft gekennzeichnet. | „Ja, mit Kennzeichnung“ |
| 6 | Die Standard-Concerns stehen in der Tabelle unten. | „passt so, nimm die Standard-Concerns“ |
| 7 | Der CFO sieht angenommene und erfasste Kosten getrennt; jede Zahl nennt den Anteil der Annahmen. | „Ja, getrennt sichtbar“ |
| 8 | Wer einen Platz besetzt, schlägt die KI vor, ein Mensch bestätigt. Nur interne Stakeholder besetzen Plätze. | „Ja, Vorschlag und Mensch bestätigt, nur intern“ |
| 9 | Ob eine Person mehrere Plätze besetzt, wird einmal in einer eigenen Unterhaltung über Träger und Rolle entschieden und hier übernommen. Bis dahin vorläufig: Blick mehrfach, Stimme einmal je Person. | „einmal im Lean-Chat, hier übernehmen“ |
| 10 | Die sechs Plätze ersetzen die fünf festen Personas von Oracle und MiroFish. | „das ist okay, da dies eh nur test szenarien waren“ |
| 11 | Welche Linse einen Concern rahmt, schlägt die KI vor, ein Mensch bestätigt. Ein Concern ohne Linse bleibt sichtbar als „Not framed“. Damit ist E17 für das Mockup beantwortet (Richtung C). | „Vorschlag, Mensch bestätigt gehe ich mit“ |
| 12 | FCA ist ein Prüfinstrument neben dem Vorschlag, nicht der Weg dorthin (18.6). | „Prüfinstrument mit Re-Trigger“ |
| 13 | In der Oberfläche heißt es „Lens“, in den Dokumenten auch „Viewpoint“. | „Lens bleibt“ |
| 14 | Simulierte Reaktionen bleiben der Abschnitt „Reactions“ der Linse „Change“. Jede Zeile trägt „simulated“ und nennt die Concerns, mit denen der Platz sprach. | „Abschnitt unter Change“ |
| 15 | Die Zahl einer Linse und der Reiter der Executive Summary rechnen je Platz mit derselben Funktion. | „Eine Quelle je Platz“ |
| 16 | Man wählt einen Platz über Streifen wie in Version 13 (N46): immer drei senkrechte Streifen nebeneinander, am Desktop und am Handy, hoch wie quer. Bei mehr als drei Plätzen dreht man sie durch Wischen als Ring. Das ersetzt die Bänder am Handy aus N46 und 16.3. | „genau so wie auf dem computer, 3 streifen immer längs egal wie man das handy hält“; „also genau so wie wir es hatten - außer dass bei mehr Rollen eben die rotation hinzukommt wann man wischt“ |
| 17 | Ein Platz trägt eine Zuständigkeit (Datenhoheit), kein Schreibrecht. Wer Schreibrecht hat, darf weiter überall ändern; im Ressort eines anderen Platzes bleibt eine Änderung ein Vorschlag, bis dieser Platz bestätigt. Bei einem leeren Platz bestätigt der Architect. | „ist es nicht eher als eine funktion zu sehen? […] sollte nicht jeder für seine Rolle die sachen verändern können für die sein Resort die datenhoheit hat“, dann „Zuständigkeit, bestätigt“ |

| 18 | Ein Platz, dessen Daten noch nicht im Modell sind, zeigt den Zustand „Preliminary“ (TOGAF: Vorbereitung). Das Bild bleibt, wie es ist: Der Streifen ist so dunkel wie seine Daten; eine Zeile sagt, warum. Gründe können sein: kein Anschluss, nichts geliefert, nicht vereinbart. | „Perfekt so. so wie die zwei angehängten bilder lassen“; „Phase - Vorbereitung, also Preliminary als Zustand am Platz zeigen“ |

**Die Standard-Concerns (zu 6):**

| Platz | Standard-Concern |
|---|---|
| CEO | Do our goals reach the work that carries them? |
| CFO | What does it cost to run, and what does a change cost? |
| CTO | What can fail, and what stands on it? |
| CIO | Which applications carry which work, and what do they run on? |
| Architect | Is the model sound and complete? |
| Compliance | Which duties are open, and where does the law come from? |

**Meine Setzungen, vom PO nicht ausdrücklich entschieden:**

- **Ressorts (zu 17):** CEO verantwortet Ziele und Treiber, CFO Kosten, CTO die Technik-Ebene, CIO die Anwendungs-Ebene, Compliance Pflichten und ihre Bindungen, Architect die Beziehungen über die Ebenen und alles Übrige. Die Ebene „Business“ hat damit keinen eigenen Platz.
- **Streifen (zu 16):** Beim Wischen bleibt die Welt stehen; die Plätze wandern durch die drei Fenster. Der aktuelle Platz steht in der Mitte. Der Ring läuft rund.
- **Fuß eines Streifens (zu 3 und 17):** „<Name> · suggested · owns goals“ oder „empty · owns costs · the Architect confirms“ statt „reads the model“ und „changes the model“ aus Version 13. Ist auch der Platz des Architect leer, steht dort „nobody confirms“. Die alte Zeile nannte ein Recht und widersprach damit Punkt 1.
- **Besetzung (zu 8):** In Version 22 schlägt eine Wortregel auf der Rolle den Besetzer vor (zum Beispiel „Gründer“ → CEO, „Datenschutz“ → Compliance), je Person ein Platz, nur Stakeholder, die nicht „external“ sind. Das Produkt kennt kein Merkmal „intern“; Stakeholder vom Typ „business_unit“ können auch Kunden sein.
- **Wann ein Platz in Preliminary ist (zu 18):** wenn in seinem Ressort nichts im Modell steht. CEO: kein Element auf der Ebene Motivation. CFO: kein Element mit erfassten Kosten. CTO: keine Technik. CIO: keine Anwendung. Compliance: keine Pflicht, die ein Element bindet. Architect: keine Beziehung. Welcher der drei Gründe vorliegt, kann das Mockup nicht unterscheiden, weil das Produkt dafür kein Merkmal hat. Die Journey (`CONTEXT.md`) hat keine Station für Preliminary; „Vision“ (Phase A) ist die erste.
- **Single Points of Failure (zu 15):** Sie wandern vom Reiter des CIO zum CTO, weil sie „What can fail?“ beantworten. Ob CTO, Architect und Compliance eigene Reiter bekommen, bleibt bis zum Bau offen.

### 18.3 Was die Probe falsch hatte

- **Die Streifen fehlten.** Version 20 hat die Wahl der Persona abgeschaltet, Version 21 zeigt eine Liste „Who looks?“. Eine Liste beantwortet „Was sehe ich hier?“ erst nach der Wahl. Der PO hat das gefunden, nicht ich.
- **„Kein Element hat Kosten“ war für den CFO irreführend.** Das Produkt nimmt Kosten an (`server/src/services/smart-cost.service.ts`: Richtwert nach Name, nach Typ, nach Ebene, sonst KI), jede mit `confidence` und `source`. Daraus folgt Punkt 7.

### 18.4 Was der Code heute hat

Geprüft am 05.12. im Worktree dieses Entwurfs.

- **Rechte hängen nur an der Benutzerrolle** (`packages/shared/src/constants/permissions.constants.ts`). Alle Architekten-Rollen dürfen jedes Element und jede Beziehung anlegen, ändern und löschen; Analyst und Viewer lesen. Es gibt kein Recht je Ebene, Feld oder Ressort.
- **Zuständigkeit je Element pflegt niemand.** `businessOwner` und `technicalOwner` (`packages/shared/src/types/architecture.types.ts`) sind in den drei lokalen Modellen der Probe bei 0 von 1.115 Elementen gefüllt.
- **Es gibt keine Schicht für vorgeschlagene Änderungen.** Importe und Konnektoren schreiben direkt.
- **Executive Summary:** Reiter für CEO, CIO und CFO (`packages/shared/src/types/executive-summary.types.ts`, `packages/client/src/components/analyze/exec/`). Der TCO des CFO enthält die angenommenen Kosten und nennt ihren Anteil nicht.
- **Oracle und MiroFish:** fünf feste Personas (CTO, Business Unit Lead, IT Operations Manager, Head of Data & Analytics, CISO). Das Oracle gewichtet nach Art (`STAKEHOLDER_WEIGHTS`, C-Level 0,30); CTO und CISO sind beide C-Level, C-Level zählt also doppelt. MiroFish-Runden koppeln zurück: Jeder Agent sieht die Zusammenfassung der Vorrunde.
- **Stakeholder am Projekt** haben `name`, `role`, `stakeholderType` und `interests`. Eine Verbindung von Interesse zu Viewpoint gibt es nicht; der Typ `Viewpoint` mit `stakeholders` und `concerns` ist ungenutzt.

### 18.5 Was aus 16.5 wird

- **E17** ist für das Mockup beantwortet: Concerns kommen vom Platz und vom Besetzer, die Linse wird vorgeschlagen und bestätigt (Punkte 5 und 11). Für das Produkt bleibt die Annahme geglaubt, dass Kunden die Interessen ihrer Stakeholder pflegen (12 % der lokalen Projekte haben welche).
- **E20** ist beantwortet: Option A. Der Platz ist ein Blick, kein Recht (Punkt 1). Die Zuständigkeit aus Punkt 17 ist ebenfalls kein Recht.

### 18.6 Folgen für Schnitt und Messung

- **Zwei Entscheidungs-Tickets vor jedem Bau im Produkt:**
  1. Die Plätze ersetzen die Personas von Oracle und MiroFish, und Linse und Executive Summary rechnen aus einer Quelle (Punkte 10 und 15).
  2. Zuständigkeit mit Bestätigung (Punkt 17). Sie braucht die fehlende Schicht für vorgeschlagene Änderungen und ist die größte Änderung aus diesem Grill.
- **Mockup Version 22:** Streifen als Ring mit den sechs Plätzen auf dem echten Modell. Kill-Kriterium: Liegt die Zeit je Bild bei offener Wahl mit 762 Elementen über 16 ms, oder ist ein Streifen am Handy (etwa 130 Pixel breit) nicht lesbar, zeigen die Streifen ein Standbild statt der laufenden Welt. Erwartet ist etwa das Dreifache einer einzelnen Welt, weil nur drei Fenster gleichzeitig gezeichnet werden; das ist geschätzt, nicht gemessen.
- **FCA (Punkt 12):** Gegenstände sind Concerns, Merkmale das, was ein Concern vom Modell braucht. Pflicht-Baseline „gleiche Zeilen gruppieren“; ein Befund zählt nur, wenn die Baseline ihn nicht findet (ADR-0007 E8, Präzedenz THE-780). Re-Trigger: mindestens drei Projekte mit je mindestens zehn bestätigten Zuordnungen von Concern zu Linse.
- **Vor dem Zählen simulierter Reaktionen** wird geprüft, ob jeder Platz mit seinen Concerns spricht (Anregung aus arXiv 2608.04205; dort hielten sich 91,5 % der Personas an ihr Profil).
- **THE-854 bleibt offen.** Der Mockup-Versuch muss nennen, ob er mit Personas (bis Version 19) oder Plätzen läuft.

### 18.7 Vokabular

Neu: **Platz**, **Standard-Concern** und **eigener Concern**, **Not framed**, **View**, **Zuständigkeit** mit **Eigentümer bestätigt**, **simulierte Reaktion**, **Ring** (an den Streifen). **Persona** entfällt; gemeint ist der Platz. Die Regel aus 16.7 („Viewpoint wird kein eigener Begriff“) gilt weiter für die Oberfläche; in den Dokumenten ist Viewpoint der Name der Norm für die Linse. Die Begriffe stehen seit dem 05.12. in `CONTEXT.md`.
