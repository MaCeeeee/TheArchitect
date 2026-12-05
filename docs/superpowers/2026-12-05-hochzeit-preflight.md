# Pre-Flight — Mockup „Architect World“ und Produkt-Code zusammenführen

**Stand:** 2026-12-05 · **Code-Stand:** `origin/master` `d3f572c` (Scan auf `3d91360` plus Doku) · **Mockup:** Version 19 · **Status:** Vorschlag. Es ist kein Ticket angelegt und nichts gebaut.

**Vorhaben:** Das WebGL-Mockup „Architect World“ (eine HTML-Datei, 19 Versionen) und der Client des Produkts sollen zusammenkommen. Der Auftrag des PO vom 05.12. lautet: „pre flight für mockup und product code zusammenführung“. Was „zusammenführen“ technisch heißt, ist nicht festgelegt. Dieser Pre-Flight legt die Wege nebeneinander.

**Urteil:** Go mit Schnitt. Die Zusammenführung als Ganzes steht auf zwei geglaubten Annahmen. Der erste Schritt ist deshalb eine Messung: ein echtes Modell in der Mockup-Welt, nur lesend, ohne Produkt-Code. Erst ihr Ergebnis entscheidet, auf welchem Weg gebaut wird.

---

## Stufe 1 — Linear

| Ticket | Stand | Bedeutung |
|---|---|---|
| THE-854 ENTSCHEIDUNG „Trägt die geführte Kette und die Grammatik des Rahmens?“ | Backlog, seit 29.11. unverändert | Keine der drei Kontrollen ist gelaufen. Rail, Tiefe und Linse bleiben blockiert. |
| THE-803 Modellierversuch des PO | Backlog | Positiv-Kontrolle 1 von THE-854 |
| THE-481 UC-JOURNEY-001 (eine persistente 3D-Welt) | Backlog; Slices 1 bis 5 Done | natürliches Eltern-Ticket |
| THE-663 UC-FOCUS-001 | Backlog | Kill-Kriterium eingetreten; umschneiden (Stand vom 29.11.) |
| THE-410 UC-SPACE-001 Spatial Grammar (62,9) | Backlog | Überschneidet sich stark. Verlangt „Positionen sind ein Vertrag“ und ein Layout-Modul. Das Mockup ist der Sache nach eine zweite Raumgrammatik (Stadtraster nach Bereich, Standorte als Bahnen). |
| THE-859 ENTSCHEIDUNG „Wo liegt eine Gruppe?“ | Backlog | Das Mockup zeigt Option D (Hülle) in 3D. |
| THE-869 BUG „Rückgängig ändert nur die Ansicht“ | Backlog | Das Mockup verspricht Undo an jeder Quittung. |
| THE-868 BUG „Audit-Einträge nennen kein Objekt“ | Backlog | Das Mockup zeigt Quittungen als Abschnitt „Audit“. |
| THE-339 UC-MCP-001 · THE-95 UC-IMP-001 | Todo · Backlog | Agenten und Import; das Mockup zeigt beides als „Quellen“. |
| THE-813, THE-656, THE-783 (mit 798, 792), THE-820 | In Progress | vier Stränge in Arbeit; die Grenze liegt bei zwei |

**Schutzraum** (darf nicht brechen): THE-827 bis 831 (im Leerlauf kein Bild; höchstens 3 ms je Bild bei 75 Elementen, 10 ms bei 600), THE-833 bis 837 und THE-814 bis 818 (Ziehen), THE-44 (Tasten ←/→, 1–9), THE-800, THE-811, THE-665 (1280 px), der Wächter-Test aus THE-793, das Nav-Graph-Tor, ADR-0005 Lock 5 (die World mountet nie ab) und Lock 9 (v2 bleibt additiv bis zum Cutover), ADR-0014.

## Stufe 2 — Bestand

### Das Mockup (gemessen an Version 19)

- Eine Datei, 301 KB: 251 KB Skript in 251 Funktionen mit globalem Zustand, 44 KB Stil.
- three.js r128 von cdnjs, drei Schriften von Google Fonts. Beides sind Abrufe bei fremden Servern.
- Kein einziger Datenabruf. Alle 290 Elemente, 3 Gesetze, 11 Anforderungen, Quellen, Pläne und Zahlen sind Beispielwerte in der Datei.
- 9 eigene Tastatur-Lauscher, 30 Stellen mit `innerHTML`.
- Zeichnet jedes Bild neu. Firmen-Ansicht: 30 Zeichenaufrufe, 0,52 ms je Bild (Zeichenfläche 1750×1190).
- Der Platz eines Elements wird gerechnet (Stadtraster nach Bereich). Ziehen gibt es nicht.
- Entstanden aus 23 Patches; die Namen sind kurz (`S`, `res`, `put`). Es ist Versuchs-Code.

### Das Produkt

| Punkt | Befund | Fundstelle |
|---|---|---|
| Technik | three r171, react-three-fiber 8, drei 9, React 18 | `packages/client/package.json` |
| Szene | eine `Scene` für beide Oberflächen; Bild nur bei Bedarf (`frameloop="demand"`); Bloom und SMAA | `components/3d/Scene.tsx:92–179` |
| Element | ein Mesh-Baum je Element (Körper, Symbol, bei Bedarf Ringe und Punkte); kein Instancing | `components/3d/NodeObject3D.tsx:375–514` |
| Beziehung | eine dicke Linie je Beziehung | `components/3d/ConnectionLines.tsx` |
| Namen | DOM-Etikett nur bei Hover, Auswahl oder Station | `NodeObject3D.tsx:458–512` |
| Kosten heute | 270 Zeichenaufrufe bei 75 Elementen, 1 306 bei 600; 2,22 ms und 7,66 ms je Bild; Leerlauf 0 Bilder | `docs/evals/the503/messung.md` |
| Platz | je Element gespeichert (`posX/posY/posZ`); keine Layout-Funktion zur Laufzeit; nur die Höhe folgt der Ebene | `architecture.routes.ts:190`, `architectureStore.ts:17–24` |
| Ebenen | acht definiert, sieben in Gebrauch | `shared/src/constants/togaf.constants.ts:19–28` |
| v2-Shell | Route `/v2/project/:projectId/:station?`, additiv, ohne Schalter, außerhalb des `MainLayout` | `App.tsx:75–84`, `journey/JourneyShell.tsx` |
| Nur eine Welt | ein Wächter meldet, wenn zwei Architektur-Flächen zugleich gemountet sind | `components/3d/sceneSingleton.ts` |
| Tasten | 16 globale Lauscher | u. a. `Toolbar.tsx:198`, `ViewModeCamera.tsx:355` |
| Tore | Wächter-Test (verbietet u. a. `OrthographicCamera`); Nav-Graph in CI und im Docker-Build, also vor jedem Deploy | `stores/uiStore.viewMode.test.ts`, `scripts/nav-graph.mjs`, `Dockerfile:77` |
| Einbetten | kein `iframe`, kein reines three.js im Client; Caddy sendet `X-Frame-Options: DENY` (Stand der Repo-Kopie) | `Caddyfile` |
| Schriften | es wird keine Schrift geladen | `src/index.css:66` |

Die Messwerte von Mockup und Produkt sind nicht eins zu eins vergleichbar: andere Zeichenfläche, anderer Inhalt, und das Mockup zeichnet dauernd.

### Was das Mockup zeigt, und was das Produkt dafür hat

Geprüft im Code und in der lokalen Datenbank (37 Projekte mit mindestens 100 Elementen, zusammen 4 055 Elemente; größtes Projekt 762 Elemente und 1 340 Beziehungen).

| Das Mockup zeigt | Das Produkt hat | Stand |
|---|---|---|
| Element mit Name, Typ, Ebene, Status, Risiko, Herkunft | alle sechs Felder, an 100 % der Elemente | da |
| Beziehungen mit Typ; Regeltabelle | da; der Server prüft die Regeln beim Anlegen nicht | da |
| Gruppen | `POST /groups` (Element plus Composition); keine Liste, kein Auflösen | da |
| Gesetze, Anforderungen, offene Pflichten | da; je Projekt eine Zahl (`/compliance/gaps`); je Element nur die obersten fünf | teilweise |
| Platz in der Welt | gespeichert an 84 % der Elemente; das Mockup rechnet den Platz selbst | Widerspruch |
| Bereiche innerhalb einer Ebene (Explosions-Sicht) | kein Feld; `togafDomain` ist nur die Ebene | fehlt |
| Standort | kein Feld | fehlt |
| Verantwortlicher | Felder `businessOwner` und `technicalOwner`; lokal an 0 von 4 055 Elementen gesetzt | Feld da, Daten fehlen |
| Laufkosten | `annualCost` an 53 von 4 055 Elementen (1,3 %) | Feld da, Daten fehlen |
| Sechs Ebenen (mit „Law“) | acht Ebenen; Gesetze sind keine Ebene, sie liegen in Mongo | Abweichung |
| Quellen, Vorschau, „Bring in“ / „Send back“ | 11 Anbindungen und drei Importe schreiben direkt ins Modell; keine wartende Lieferung, kein Zurückschicken | fehlt |
| Agent schlägt vor, wendet nie an | kein MCP-Server im Code; ein API-Schlüssel schreibt direkt | fehlt |
| „An der Quelle verschwunden“ wird markiert | nicht gebaut | fehlt |
| Undo an jeder Quittung | nur lokal, ohne Server (THE-869) | fehlt |
| Zeit: Halte, Wellen, Pläne im Vergleich | Roadmap-Wellen und Szenarien mit Kostenspanne; Plateaus rechnet der Client | teilweise |
| Reaktionen der Stakeholder | Oracle und MiroFish; Ergebnis je Vorschlag, nicht je Element | teilweise |
| Personas (CEO, CTO, Architekt) | nur Rollen und Rechte; keine Sicht je Person | fehlt |
| Höhe „Network“ (Partner) und „Space“ (andere Unternehmen) | keine Daten | fehlt |

**Kurz:** Von sechs Höhen tragen heute drei echte Daten (Company, Layer, Element), eine teilweise (Data), zwei gar nicht. Von den Fragen tragen „Plain“ und „Duties“; „Risk“ hat ein Feld; „Cost“ hat fast keine Daten; alles zu Standorten, Quellen und Personas ist Beispiel.

## Stufe 3 — Prämissen

| Prämisse | Urteil | Beleg |
|---|---|---|
| **P1 (tragend): Die geführte Kette und die Grammatik des Rahmens machen die Oberfläche ohne Hilfe bedienbar.** | **geglaubt** | THE-854: 0 von 3 Kontrollen gelaufen |
| **P2 (tragend): Das Bild der Welt trägt mit einem echten Modell.** | **geglaubt** | Das Mockup zeigt 290 von Hand gesetzte Beispiel-Elemente. Echte Modelle haben keine Bereiche, bis zu 762 Elemente und zu 16 % keinen gespeicherten Platz. |
| P3: Dem PO gefällt die Richtung. | gemessen für Version 11 und 13 | „optisch echt gelungen“, „ich bin sehr zufrieden“; Urteil zu 12, 14 bis 16, 18, 19 offen |
| P4: Die Welt des Mockups zeichnet billiger als die Szene des Produkts. | zum Teil gemessen | 30 gegen 270 Zeichenaufrufe, aber nicht unter gleichen Bedingungen; das Mockup zeichnet dauernd, das Produkt nur bei Bedarf |
| P5: Die Daten für das, was die Welt zeigt, sind da. | gemessen: etwa zur Hälfte | Tabelle oben |
| P6: Ein Kunde oder ein fremder Architekt will diese Welt. | geglaubt | kein Fremder hat sie gesehen |

Nach der Regel entsteht kein Bau-Ticket auf einer geglaubten tragenden Prämisse. P1 und P2 tragen die Zusammenführung als Ganzes.

### Optionen

| Option | Was sie kostet | Was sie verbaut oder eröffnet | Rückholbarkeit |
|---|---|---|---|
| **A — Umzug in einem Zug.** Die Welt des Mockups ersetzt Szene und Shell des Produkts. | sehr groß: Zeichner, Rahmen, alle Datenwege, Verben mit Server, dazu die fehlenden Daten | eröffnet alles auf einmal; verbaut den billigen Rückweg, wenn P1 oder P2 fällt | teuer |
| **B — Probe mit echtem Modell (Empfehlung).** Ein Adapter liest ein echtes Projekt (Elemente, Beziehungen, Pflichten) und füttert das Mockup. Nur lesen, kein Produkt-Code, weiter als eigene Seite. | klein: ein bis zwei Sitzungen | verbaut nichts; misst P2 und P5; gibt THE-854 ein echtes Modell für Kontrolle 2 | billig |
| **C — Die Welt als zweite Tür im Produkt, nur lesen.** Eine neue Route neben v2 zeigt das echte Projekt mit dem Zeichner des Mockups. Keine Verben. | mittel bis groß: Zeichner als sauberes Modul neu schreiben (r171, Tests), Datenwege, Nav-Graph-Baseline | eröffnet den Cutover Stück für Stück; bindet für die Dauer zwei Zeichner | mittel |
| **D — Stück für Stück in die bestehende Szene.** Das Mockup bleibt Vorlage. Einzelne Muster wandern in `Scene` und `JourneyShell` (zuerst Instancing und feine Linie, dann Rahmen). | mittel je Slice | hält einen Zeichner; der Sprung im Bild kommt langsamer; jede Station und jeder Modus muss mit | mittel |
| **E — Nichts tun.** Das Mockup bleibt Mockup. | keine | der Entwurf bleibt Papier; THE-854 wartet weiter | billig |

Verworfen ohne eigene Zeile: das Mockup als `iframe` einbetten. `X-Frame-Options: DENY` sperrt es, und es bliebe ein zweites Programm mit eigenen Tasten und eigenem Zustand.

### Folgen je Option

**Wenn A gewinnt:**
- Sofort: ein Bau-Ticket mit rund 20 Anforderungen unter THE-481; ein fünfter Strang; ein ADR zum Zeichner und eines zum Layout.
- Entblockt / entfällt: S1 bis S6 des Entwurfs in einem Zug; THE-410 und THE-663 gehen darin auf. Die Kontrollen von THE-854 laufen erst am fertigen Bau.
- Neue Pflicht: alles, was die Welt zeigt und das Produkt nicht hat (wartende Lieferungen, Undo am Server, Bereiche, Standorte, Personas), wird Pflicht, bevor belegt ist, dass es trägt.

**Wenn B gewinnt:**
- Sofort: ein Adapter-Skript und eine Daten-Datei außerhalb des Repos; das Mockup liest sie statt der Beispielwerte. Dazu ein Entscheidungs-Ticket „Auf welchem Weg kommen Welt und Produkt zusammen?“ mit dieser Probe als Messung.
- Entblockt / entfällt: Danach ist belegt, ob das Bild trägt und was fehlt. Die Wahl zwischen C und D fällt auf Fakten. Die Kontrollen von THE-854 können am echten Modell laufen.
- Neue Pflicht: keine im Produkt. Die Daten-Datei darf nicht ins öffentliche Repo und nicht ins Artifact, wenn sie Kundendaten enthält.

**Wenn C gewinnt:**
- Sofort: ein ADR „ein zweiter Zeichner bis zum Cutover“; Bau-Tickets für Zeichner-Modul, Datenwege und Route; neue Nav-Graph-Baseline; Schriften selbst ausliefern.
- Entblockt / entfällt: Die Welt ist mit echten Projekten im Produkt zu sehen. Verben, Abschnitte und Missionen folgen als Slices. THE-410 muss vorher entschieden sein (gespeicherter Platz oder gerechneter).
- Neue Pflicht: jede Änderung an der Szene zweimal, bis eine Oberfläche abgeschaltet ist; die Zusagen aus THE-827 bis 831 gelten auch für den zweiten Zeichner.

**Wenn D gewinnt:**
- Sofort: ein Bau-Ticket „Elemente und Beziehungen instanziert zeichnen“ mit dem Messaufbau aus THE-503 als Beleg; danach der Rahmen in der v2-Shell nach dem Schnitt vom 29.11.
- Entblockt / entfällt: kein zweiter Zeichner. Höhen, Fächer, Quellen und Personas kommen spät oder gar nicht.
- Neue Pflicht: die sechs Stationen, die drei Modi (X-Ray, Plateau, Activity) und die klassische Oberfläche müssen bei jedem Slice mitziehen.

**Wenn E gewinnt:**
- Sofort: nichts.
- Entblockt / entfällt: die Zusammenführung; das Mockup bleibt Vorführmaterial.
- Neue Pflicht: keine.

### Zielwirkung

- **A:** ↑G5 (das Bild ist die Identität) · ↓G4 (fünfter Strang, größter Slice) · Risiko für G1 (die Welt verspricht Undo und Vorschau, die der Server nicht hält)
- **B:** ↑G4 (ein Irrweg wird billig erkannt) · ↑G2 (belegt, welche Frage die Welt mit echten Daten beantwortet)
- **C:** ↑G5 · ↑G2 · ↓G4 (zwei Zeichner)
- **D:** ↑G4 (ein Zeichner) · ↑G2 langsam · ↓G5 (der Sprung im Bild bleibt aus)
- **E:** ↓G5 · ↓G2

### Die Probe (Option B) als Messung

- **Positiv-Kontrolle:** Der PO beantwortet am eigenen Modell in der Welt drei Fragen ohne Hilfe: wo ein genanntes Element liegt, was an einem genannten Element hängt, wie viele Pflichten offen sind.
- **Negativ-Kontrolle:** Dieselben drei Fragen in der heutigen Oberfläche. Ist er dort gleich schnell, zeigt die Welt keinen Vorteil.
- **Mechanisch dazu:** Anteil der Elemente mit Platz; Zeichenaufrufe und Zeit je Bild bei drei Modellgrößen (bis 762 Elemente und 1 340 Beziehungen); Liste der Mockup-Teile, die ohne Daten leer bleiben.
- **Wenn P2 hält:** Wahl zwischen C und D. **Wenn P2 fällt:** Die Stelle entscheidet. Fehlen die Bereiche, geht THE-410 vor. Ist das Bild bei 762 Elementen nicht lesbar, braucht die Welt Verdichtung, bevor gebaut wird.

### Vier Entscheidungen, die in jeder Zusammenführung stecken

Sie stehen an, sobald C oder D gewählt ist. Die Probe liefert Belege für die ersten zwei.

1. **Platz:** gespeichert und von Hand ziehbar (heute; THE-813, THE-832) oder gerechnet (Mockup). THE-410 verlangt genau diese Entscheidung.
2. **Wonach eine Ebene zerfällt** (E9): Es gibt kein Feld für Bereiche.
3. **Bewegung ohne Handlung** (E7): Das Mockup zeichnet dauernd; THE-827 sagt, im Leerlauf entsteht kein Bild.
4. **Fremde Abrufe:** cdnjs und Google Fonts gehen im Produkt nicht (G6); beides muss selbst ausgeliefert werden.

## Stufe 4 — WSJF

Meine Einschätzung, je Kriterium 0 bis 5, gleich gewichtet. Der PO bewertet neu.

| Teil | Value | Risk | Impl. | Success | Compl. | Rel. | Urg. | Status | Score |
|---|---|---|---|---|---|---|---|---|---|
| B Probe mit echtem Modell | 4 | 4 | 5 | 4 | 1 | 4 | 4 | 3 | **72,5** |
| C Zweite Tür, nur lesen | 4 | 3 | 2 | 3 | 1 | 4 | 3 | 2 | **55,0** (wartet auf B) |
| D Stück für Stück, erster Slice | 3 | 3 | 2 | 3 | 1 | 4 | 2 | 2 | **50,0** (wartet auf B) |
| A Umzug in einem Zug | 5 | 1 | 1 | 2 | 1 | 4 | 2 | 1 | **42,5** |

Zum Vergleich: S1a Schreibstrecke mit Quittung stand am 29.11. bei 70,0; ein Teil davon ist mit THE-832 erledigt.

## Stufe 5 — Komplexität (Ousterhout)

| Dimension | A Umzug | B Probe | C Zweite Tür | D Stück für Stück |
|---|---|---|---|---|
| Change Amplification | hoch | niedrig | hoch (jede Szenen-Änderung zweimal) | mittel |
| Cognitive Load | hoch | niedrig | hoch (zwei Szenen, zwei Zustände) | mittel |
| Unknown Unknowns | **hoch** | niedrig | **hoch** (r128 nach r171, Platz, Wächter „nur eine Welt“, Nav-Graph) | mittel (drei Modi ersetzen den Normalzweig der Szene) |
| Abhängigkeiten | **hoch** | niedrig | mittel | **hoch** (`Scene` gehört beiden Oberflächen) |
| Obscurity | hoch | mittel (Mockup-Code) | hoch, wenn der Mockup-Code übernommen wird | niedrig |

Regel: Hoch bei Unknown Unknowns oder Abhängigkeiten heißt umschneiden, bevor Tickets entstehen. Das trifft A, C und D. Nur B ist ohne Umschneiden machbar.

**Haupt-Watch-Point:** Der Code des Mockups ist Versuchs-Code. Er wird nicht ins Produkt kopiert. Was übernommen wird, sind das Bild, die Regeln und die gemessenen Zahlen. Ein Zeichner fürs Produkt wird neu geschrieben, mit Tests und den Zusagen aus THE-503.

## Stufe 6 — Vorschlag (nichts angelegt)

1. **ENTSCHEIDUNG: Auf welchem Weg kommen die Welt und das Produkt zusammen?** (Label `Decision`, verwandt mit THE-854, THE-410, THE-481). Optionen A bis E mit den Folgen von oben; Messung ist die Probe.
2. **Die Probe selbst** ist kein Bau-Ticket. Sie ist die Messung dieses Entscheidungs-Tickets und läuft außerhalb des Produkt-Codes.
3. **Kein Bau-Ticket**, bis Ticket 1 entschieden ist. Rail, Tiefe und Linse bleiben zusätzlich an THE-854 gebunden.

### Loop-Kontrakt für die Probe

| | |
|---|---|
| **Kill-Kriterium** | Ist das Bild am größten Modell (762 Elemente, 1 340 Beziehungen) für den PO nicht lesbar, oder liegt die Zeit je Bild über 10 ms, dann geht die Welt nicht ins Produkt, bevor sie verdichtet. Re-Trigger: ein Entwurf für die Verdichtung (THE-410, Semantic Zoom). |
| **Loop-Budget** | 3 Anläufe am Adapter |
| **Impact (Soll)** | Ein Protokoll: drei Fragen mit Sekunden in der Welt und in der heutigen Oberfläche; Anteil der Elemente mit Platz; Zeichenaufrufe und Millisekunden bei drei Modellgrößen; Liste der leeren Mockup-Teile. Die Antwort auf P2 ist „hält“ oder „fällt an Stelle X“. |

## Offene Fragen an den PO

1. Welcher Weg: A, B, C, D oder E?
2. Welches Projekt für die Probe? Es darf kein Kundenmodell sein, wenn das Ergebnis ins Artifact soll.
3. Soll ich das Entscheidungs-Ticket anlegen?
4. Vier Stränge sind in Arbeit, die Grenze liegt bei zwei. Die Probe ist klein, aber sie ist ein fünfter.
