# Probe — ein echtes Modell in der Mockup-Welt

**Stand:** 2026-12-05 · **Mockup:** Version 20 (Version 19 plus Probe-Modus) · **Bezug:** `docs/superpowers/2026-12-05-hochzeit-preflight.md`, Option B

**Was das ist:** Eine Messung, kein Produkt-Code. Ein Adapter liest ein Projekt aus der lokalen Datenbank (nur lesend) und schreibt eine Daten-Datei. Das Mockup baut daraus die Welt statt aus seinen Beispielwerten. Ohne Daten-Datei ist die Seite unverändert Version 19.

**Frage:** Trägt das Bild der Welt mit einem echten Modell (Prämisse P2)?

**Antwort bisher:** Mechanisch hält es bei allen drei Größen. Fachlich sind zwei Stellen offen: die Bereiche und die Elemente ohne Beziehung. Das Urteil des PO (drei Fragen, mit Gegenprobe) steht aus.

---

## 1. Die drei Modelle

Alle drei stammen aus der lokalen Entwicklungs-Datenbank. Kundenmodelle sind nicht dabei.

| | Self-Model | „TheArchitect“ | Testmodell (n8n-Import) |
|---|---|---|---|
| Elemente im Projekt | 114 | 264 | 762 |
| davon in der Welt | 114 | 239 | 762 |
| ohne Platte (Ebene „implementation_migration“) | 0 | 25 | 0 |
| Ebene „information“, auf die Application-Platte gelegt | 8 | 14 | 32 |
| Beziehungen im Projekt / in der Welt | 172 / 172 | 131 / 114 | 1 340 / 1 340 |
| Elemente ohne jede Beziehung | 1 | 142 | 0 |
| Bereiche (berechnet), Größen | 32 · 25 · 21 · 20 · 15 · 1 | 62 · 28 · 3 · 2 · 2 · 142 | 159 · 150 · 129 · 121 · 110 · 93 |
| Beziehungen, die in einem Bereich bleiben | 141 von 172 | 107 von 114 | 1 340 von 1 340 |
| Gesetze und Normen in der Welt | GDPR (11 Artikel) | ISO 15288, ISO 27001 (22 Abschnitte) | keine |
| Pflichten / davon offen | 55 / 55 | 69 / 18 | 0 |
| Norm-Lücken ohne Element (nicht darstellbar) | 0 | 19 | 0 |
| Risiko „high“ oder „critical“ | 6 | 2 | 0 |
| Elemente mit Kosten | 0 | 0 | 0 |
| Elemente mit Verantwortlichem | 0 | 0 | 0 |
| Elemente mit gespeichertem Platz (von der Welt nicht benutzt) | 114 | 229 | 128 |
| Art der Quelle je Element | Import 114 | Person 239 | Person 640, angebundenes System 122 |

## 2. Mechanische Messung

Chromium ohne Fenster, Apple-GPU, Zeichenfläche 3024 × 1750, je 6 Läufe mit 60 Bildern, nach jedem Bild auf die GPU gewartet. Angegeben ist der beste Lauf, in Klammern der mittlere. Last des Rechners beim Messen: rund 3.

| Modell | Elemente | Raster | Elemente ohne Platz | Zeichenaufrufe | Zeit je Bild, Firma | Zeit je Bild, Ebene zerlegt |
|---|---|---|---|---|---|---|
| Beispiel (Version 19) | 290 | 0,9 | — | 30 | 1,26 ms (1,29) | 1,14 ms (1,58) |
| Self-Model | 114 | 1,40 | 0 | 30 | 1,23 ms (1,28) | 1,08 ms (1,62) |
| „TheArchitect“ | 239 | 1,03 | 0 | 30 | 1,20 ms (1,31) | 1,15 ms (1,71) |
| Testmodell | 762 | 0,79 | 0 | 30 | 1,26 ms (1,34) | 1,26 ms (1,38) |

- Die Zeit je Bild hängt in diesem Bereich nicht von der Größe des Modells ab. Die Zahl der Zeichenaufrufe bleibt 30.
- Das Kill-Kriterium „mehr als 10 ms je Bild“ ist nicht erreicht.
- Zum Vergleich, nicht unter gleichen Bedingungen: Die Szene des Produkts braucht 2,22 ms bei 75 Elementen und 7,66 ms bei 600 (`docs/evals/the503/messung.md`). Das Produkt zeichnet aber nur bei Bedarf; das Mockup zeichnet dauernd.
- Fehler-Durchlauf: jede Frage, jeder Abschnitt, jede Höhe, jede Facette, Suche und Tasten, auf sechs Seiten (drei Modelle am Desktop, Beispiel, Self-Model am Handy hoch, Testmodell am Handy quer). Ergebnis steht in Abschnitt 6.

## 3. Was im Probe-Modus echt rechnet

| Teil der Welt | Rechnet aus |
|---|---|
| Elemente, Typ, Ebene, Name, Beschreibung | Feldern des Elements |
| Beziehungen | Beziehungen des Projekts; über Ebenen hinweg gilt immer „die untere Ebene trägt die obere“ |
| Bereiche einer Ebene | **berechnet** aus den Beziehungen (höchstens sechs Gruppen, dichteste Nachbarschaft); Name = das am stärksten verbundene Element |
| Frage „What is there?“ | Zahl der Elemente |
| Frage „What can fail?“ | Feld `riskLevel` (high, critical), dazu was darauf steht |
| Frage „What does it cost to run?“ | Feld `annualCost` (in allen drei Modellen leer) |
| Frage „Which duties are open?“ | Zuordnungen Gesetz/Norm → Element; offen = nicht bestätigt oder nicht erfüllt |
| Frage „Where does this model come from?“ | Art der Quelle je Element |
| Höhe „Data“ | Felder des Elements, seine Pflichten, seine Beziehungen, Anlage- und Änderungsdatum |
| Abschnitte | Patterns, Repair, Hotspots, Risk, Impact, Cost, Portfolio, Laws, Requirements, Gaps, Measures, Vision, Import |

## 4. Was leer bleibt, weil das Produkt die Daten nicht hat

Diese Teile sind im Probe-Modus abgeschaltet oder sagen im Rahmen selbst, dass sie Beispiel sind.

- **Standorte** (drei Fragen, Anordnung nach Standort): kein Feld.
- **Plan und Zeit** (Halte, Wellen, „Change“, „Change cost“, „Reactions“, Vergleich der Pläne): Die Probe lädt keine Roadmap. Im Produkt gibt es Roadmaps und Szenarien; nur „TheArchitect“ hat welche (16 Roadmaps).
- **Personas** (CEO, CTO, Architekt): keine Sicht je Person im Produkt.
- **Missionen**: abgeschaltet; die Schritte hängen an der Beispiel-Geschichte.
- **Verben** (Add, Connect, Group, Change, Name owner): abgeschaltet, die Probe liest nur.
- **Wartende Lieferungen, „Bring in“, „Send back“, Undo**: Im Produkt schreibt jeder Import sofort.
- **Verantwortlicher einer Pflicht**: kein Feld. Die Welt zeigt stattdessen „offen“.
- **Quelle je Wert**: Das Produkt kennt die Quelle nur je Element.
- **Partner („Network“) und andere Unternehmen („Space“)**: keine Daten. Die Stadt ist Kulisse.
- **Abschnitte** Team, Export, Range, Policies, Audit, Certify.

## 5. Befunde

1. **Das Bild steht bei 114, 239 und 762 Elementen.** Kein Element blieb ohne Platz. Das Raster passt sich an: weiter bei kleinen Modellen, enger bei großen.
2. **Bereiche sind die schwächste Stelle.** Das Produkt hat kein Feld dafür; die Probe rechnet sie.
   - Self-Model: fünf Gruppen mit lesbaren Namen (MiroFish Simulation, Trust/Provenance-Tech, Compliance-Engineering, EA-Methodik, Datenakquise); 82 % der Beziehungen bleiben in einem Bereich.
   - „TheArchitect“: 142 von 239 Elementen haben keine Beziehung und landen in „Not connected“. Die übrigen Bereiche heißen nach Einzelelementen („Export PDF Report“), nicht nach Domänen.
   - Testmodell: Die Gruppen sind die importierten Workflows; drei heißen gleich.
3. **Der gespeicherte Platz wird nicht benutzt.** 114 von 114, 229 von 239 und 128 von 762 Elementen haben einen. Wer im Produkt Elemente von Hand geordnet hat, findet diese Ordnung in der Welt nicht wieder.
4. **Die Welt hat sechs Platten, das Produkt acht Ebenen.** „Law“ ist im Produkt keine Ebene. 25 Elemente der Ebene „implementation_migration“ haben keine Platte. „information“ liegt in der Probe auf „Application“.
5. **Kosten und Verantwortliche fehlen in allen drei Modellen.** Die Kosten-Frage zeigt nichts.
6. **Pflichten sind da, aber anders gemeint.** Im Self-Model sind alle 55 Zuordnungen unbestätigte Vorschläge. Bei „TheArchitect“ lassen sich 19 Norm-Lücken nicht zeichnen, weil kein Element dazugehört.
7. **Die Regel „untere Ebene trägt obere“ ist eine Vereinfachung.** Sie gilt in der Probe für jede Beziehung über Ebenen hinweg, auch für „influence“ und „association“. Sätze wie „it carries …“ können dort fachlich schief sein.
8. **Echte Namen sind länger als „Example Corp“.** Am Handy brach der Projektname in drei Zeilen und schob den Rahmen über die Welt. Die Probe kürzt ihn jetzt auf eine Zeile.
9. **Der Mockup-Code hängt an seiner Geschichte.** 45 Stellen mussten einen Zweig für echte Daten bekommen. Das bestätigt den Watch-Point des Pre-Flights: Der Code wird nicht ins Produkt kopiert.

## 6. Fehler-Durchlauf

Letzter Lauf am 05.12.: sechs Seiten, keine Fehlermeldung in der Konsole. Die Seite ohne Daten-Datei (Beispiel, Version 19) lief im selben Durchlauf mit allen elf Fragen ebenfalls ohne Fehler.

Ein Fehler wurde auf dem Weg gefunden und behoben: Die Suche stolperte über Abschnitte der Frage „Change“, die im Probe-Modus fehlt.

Nicht geprüft: ein echtes Handy, eine schwache GPU, die Zeit des Compositors, Bedienung mit echter Maus und echtem Finger.

## 7. Offen: das Urteil des PO

Am Self-Model, ohne Hilfe, mit Stoppuhr. Erst in der Welt, dann dieselben Fragen in der heutigen Oberfläche.

| Frage | Welt: Sekunden / „wie?“ | Heute: Sekunden / „wie?“ |
|---|---|---|
| 1. Wo liegt „Compliance & Regulations“, und in welchem Bereich? | | |
| 2. Was hängt an „MiroFish Simulation“? | | |
| 3. Wie viele Pflichten sind offen, und woher kommt die Zahl? | | |

Dazu zwei Urteile ohne Stoppuhr:

- Sind die fünf berechneten Bereiche des Self-Models die, die du selbst ziehen würdest?
- Ist das Testmodell mit 762 Elementen für dich lesbar?

### Urteile des PO vom 05.12.

- **762 Elemente:** „ist lesbar“.
- **Bereiche des Self-Models:** „ich finde den vorschlag nicht schlecht - aber sind es wirklich die Kern bereiche?“ Der PO fragt, wie gerechnet wird und ob Capabilities eingegangen sind. Das Urteil ist damit offen.

### Wie die Bereiche gerechnet sind

Der Rechenweg steht im Adapter (`probe_export.py`), nicht im Produkt. Das Produkt hat keine Logik, die Bereiche findet: `togafDomain` ist nur die Ebene, und `services/groups/planGroup.ts` schreibt eine Gruppe, deren Mitglieder der Nutzer gewählt hat.

1. Alle Beziehungen gelten als ungerichtete Linien, jede gleich schwer. Typ, Ebene und Elementart zählen nicht.
2. Am Anfang ist jedes Element seine eigene Gruppe. Dann werden immer die zwei Gruppen vereinigt, zwischen denen mehr Linien laufen, als bei zufälliger Verteilung zu erwarten wäre (Modularität).
3. Eine Gruppe darf dabei höchstens ein Drittel des Modells halten. Bei sechs Gruppen ist Schluss.
4. Elemente ohne jede Beziehung bilden die Gruppe „Not connected“.
5. Der Name ist das am stärksten verbundene Element der Gruppe auf der Strategy- oder Business-Ebene.

**Capabilities gehen in den Schnitt nicht ein.** Sie tauchen nur in Schritt 5 auf, weil sie auf der Strategy-Ebene liegen.

### Was die fünf Bereiche des Self-Models wirklich sind

| Name in der Welt | Elemente | Was die Gruppe zusammenhält | Capabilities darin |
|---|---|---|---|
| MiroFish Simulation | 32 | alles, was an „Server API“ hängt (28 Beziehungen); 16 Application, 11 Technology | Reproduzierbare Delivery |
| Trust/Provenance-Tech | 25 | das oberste Ziel und seine Prinzipien; 20 von 25 liegen auf Motivation | Trust/Provenance-Tech, Notary Certification Workflow |
| Compliance-Engineering | 21 | Compliance und das Geschäftsmodell zusammen | Compliance-Engineering, Pricing, Sales / Packaging |
| EA-Methodik | 20 | Methode und Produktentwicklung um „Client SPA (3D)“ | EA-Methodik, Produktentwicklung, Predictive Architecture |
| Datenakquise | 15 | Crawler und Workflows | Datenakquise, Agent-Driven Architecture Discovery |

Zwei der fünf sind keine Geschäftsbereiche: der erste ist der technische Kern, der zweite die Motivations-Wolke. Der Name des ersten führt in die Irre.

### Gegenrechnung: Schnitt nach Capabilities

Jedes Element wird der Capability zugeordnet, zu der der Weg über Beziehungen am kürzesten ist. Das Self-Model hat 11 Capabilities und 103 andere Elemente.

- 84 Elemente liegen einer Capability am nächsten.
- 18 Elemente liegen mehreren gleich nah (zum Beispiel „Client SPA (3D)“ und „React + Three.js/R3F“ je fünf). Das sind geteilte Bausteine.
- 1 Element erreicht keine Capability.
- Drei Capabilities bekommen kein oder ein eigenes Element (Predictive Architecture, Pricing, Notary Certification Workflow). Vier Beziehungen laufen von Capability zu Capability; das deutet auf Unter-Capabilities.

### Entwurfsregel des PO vom 05.12. (ISO/IEC/IEEE 42010)

Der PO hat das Begriffsmodell der Architekturbeschreibung vorgelegt und bestätigt: **Wonach eine Ebene zerfällt, gehört zum Viewpoint, nicht zum Modell.** Ein Stakeholder hat ein Concern, ein Viewpoint rahmt es, der Viewpoint bestimmt die View. Die Frage „Capability oder Nachbarschaft“ ist damit keine Einstellung der Welt, sondern die Anordnung je eines Viewpoints.

Was dafür an echten Daten da ist (lokale Datenbank):

- Das Self-Model hat sechs Stakeholder am Projekt, jeder mit zwei bis drei Interessen als Stichwort. Im Modell selbst stehen sieben Stakeholder-Elemente mit null oder einer Beziehung.
- Von 425 lokalen Projekten haben 67 Stakeholder und 50 Interessen (12 %). Das sind Entwicklungsdaten, keine Kundendaten.
- Eine Beziehung „Concern → Viewpoint“ gibt es im Produkt nicht. Interessen sind Freitext; der Typ `Viewpoint` mit `stakeholders` und `concerns` ist ungenutzt.

## 7a. Version 21 — wer fragt (05.12.)

Der PO hat bestätigt, dass die Persona oben rechts der Stakeholder ist, dessen Blick man einnimmt, und den Umbau beauftragt. Version 21 baut auf Version 20 auf (`patch25.py`).

**Was sich geändert hat**

- **Wer schaut, ist ein Stakeholder des Projekts.** Die Liste oben rechts zeigt die Stakeholder, die am Projekt gepflegt sind, mit ihrer Rolle. Hat ein Projekt keine, steht dort „Reader“.
- **Eine Linse ist ein Viewpoint und sagt, was sie rahmt.** Im Linsen-Fach steht je Viewpoint das Concern und wessen Concern es ist. Ein Viewpoint, nach dem kein Stakeholder fragt, sagt das.
- **Die Anordnung gehört zum Viewpoint.**

| Viewpoint | Angeordnet nach | Gruppen im Self-Model |
|---|---|---|
| What is there? · What can fail? · What does it cost to run? | Capability; ohne Capabilities im Modell: Nachbarschaft | 13 |
| Which duties are open? | Gesetz oder Norm (gebunden von einem, von mehreren, von keinem) | 2 |
| Where does this model come from? | Art der Quelle | 1 |

- **Schnitt nach Capability:** Jedes Element geht zu der Capability, zu der der Weg über Beziehungen am kürzesten ist. Was mehreren gleich nah ist, steht in „Shared by several“; was keine erreicht, in „No capability“. Bei mehr als zwölf Capabilities bleiben die elf größten, der Rest steht in „Other capabilities“.

**Zahlen**

| | Self-Model | „TheArchitect“ | Testmodell |
|---|---|---|---|
| Stakeholder am Projekt / mit Interessen | 6 / 6 | 0 | 0 |
| Capabilities im Modell | 11 | 27 | 0 |
| Elemente, die genau einer Capability am nächsten sind | 84 | 45 | — |
| mehreren gleich nah | 18 | 39 | — |
| erreichen keine | 1 | 128 | — |
| Beziehungen, die in einer Gruppe bleiben | 114 von 172 | 93 von 114 | — |
| Schnitt | Capability | Capability | Nachbarschaft |

**Die Kette Stakeholder → Concern → Viewpoint im Self-Model**

- 14 Interessen stehen an den sechs Stakeholdern. 12 davon rahmt ein Viewpoint, 2 nicht: eines hat keinen passenden Viewpoint, eines bräuchte einen Plan, den die Probe nicht lädt.
- Vier der sechs Stakeholder landen beim selben Viewpoint (offene Pflichten). Nach „What can fail?“ fragt kein Stakeholder.
- Die Zuordnung macht eine Wortregel in der Probe (zum Beispiel „Audit“, „Compliance“, „DSGVO“ → Pflichten; „Budget“ → Kosten). **Das Produkt hat diese Verbindung nicht.** Der Rahmen sagt das an jeder Linse.

**Befunde**

1. Der Schnitt nach Capability hält weniger Beziehungen in einer Gruppe als die Nachbarschaft (114 statt 141 von 172). Dafür heißen die Gruppen wie im Modell.
2. Bei „TheArchitect“ erreichen 128 von 239 Elementen keine Capability, und mehrere Capabilities heißen gleich. Der Schnitt zeigt damit eine Schwäche des Modells, keine der Welt.
3. Drei Capabilities des Self-Models haben kein oder ein eigenes Element. Ihre Felder sind fast leer.
4. 13 Felder auf einer Platte sind eng. In der Übersicht stehen nur die Namen der sechs größten Gruppen.
5. Die Zahl oben rechts ändert sich nicht mit dem Stakeholder; nur die Reihenfolge der Viewpoints und die Anordnung ändern sich.

**Geprüft:** alle sechs Stakeholder mit allen fünf Viewpoints und zerlegter Ebene ohne Fehler; dazu der vollständige Durchlauf auf sechs Seiten (drei Modelle am Desktop, Beispiel, Handy hoch, Handy quer) ohne Fehler in der Konsole. Nicht geprüft: echtes Handy, Messung der Zeit je Bild für Version 21.

### Zwei Fehler, vom PO am 05.12. gefunden

1. **Elemente lagen neben den Feldern.** Beim Wechsel der Anordnung zogen Felder und Namen um, die Elemente blieben am Platz der ersten Anordnung. Meine Prüfung hatte nur Gruppen gezählt, nicht die Plätze.
   - Behoben: Jedes Element fährt mit seiner Anordnung.
   - Neu ist ein Test in der Probe: Bei zerlegter Ebene muss jedes Element auf dem Feld seiner Gruppe liegen. Ergebnis für drei Modelle, vier Viewpoints und zwei Ebenen: 0 Elemente außerhalb.
   - Gegenprobe am alten Stand (Self-Model): nach Gesetz 21 von 21 und 31 von 33 außerhalb, nach Quelle 16 von 21 und 27 von 33. Der Test findet den Fehler also.
2. **Wer nach Pflichten fragt, sah auf Höhe „Network“ nicht, woher das Gesetz kommt.** Die Quellen waren dort nur für zwei Viewpoints beschriftet.
   - Behoben: Für den Viewpoint der Pflichten steht die Quelle des Gesetzes an ihrem Platz außen, mit Linie in die Law-Platte. Die Zahl oben nennt die Gesetze, die von außen kommen.
   - Die Herkunft ist echt: Das Produkt hält je Artikel fest, wo er gelesen wurde, wann, in welcher Fassung und für welchen Rechtsraum; je Norm, dass sie hochgeladen wurde, wann und in welcher Fassung.
   - Nebenbefund: Die Artikel der DSGVO im Self-Model sind nicht aus dem Amtsblatt gelesen, sondern von einer Seite, die den Text wiedergibt.

### Was der Grill am 05.12. daraus gemacht hat

Der PO hat danach in einem Grill 17 Punkte entschieden; sie stehen im Entwurf, Abschnitt 18 (`docs/superpowers/specs/2026-11-29-eine-welt-ein-rahmen-design.md`). Für diese Probe heißt das:

- **Version 21 ist überholt, was oben rechts steht.** Statt der Stakeholder des Projekts stehen dort sechs feste Plätze (CEO, CFO, CTO, CIO, Architect, Compliance), die Stakeholder besetzen.
- **Die Streifen aus Version 13 fehlten in der Probe.** Version 20 hat die Wahl abgeschaltet, Version 21 zeigt nur eine Liste. Der PO hat das gefunden. Version 22 soll sie zurückbringen: drei senkrechte Streifen, als Ring zum Wischen.
- **„Kein Element hat Kosten“ war irreführend.** Das Produkt nimmt Kosten an (smart-cost); die Probe hat nur erfasste Kosten gelesen. Der CFO soll beide getrennt sehen, mit dem Anteil der Annahmen.
- **Die Wortregel für Concern → Viewpoint bleibt ein Vorschlag.** Ein Mensch bestätigt die Zuordnung; FCA prüft sie erst nach dem Re-Trigger.

## 8. Wiederholen

Alle Dateien liegen außerhalb des Repos in `~/.claude/sicherungen/architect-world-mockup-2026-11-30/`:

- `probe_export.py <Projekt-ID> <Datei.json>` liest ein lokales Projekt und schreibt die Daten-Datei.
- `patch24.py` macht aus Version 19 die Version 20; `mkprobe.py` baut aus Welt und Daten-Datei eine Seite.
- `pshot.js`, `psweep.js`, `pbench.js` nehmen Bilder auf, laufen alle Ansichten durch und messen.
- Die Daten-Dateien enthalten echte Modelldaten. Sie gehören nicht ins öffentliche Repo.
