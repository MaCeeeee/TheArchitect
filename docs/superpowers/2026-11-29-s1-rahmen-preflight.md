# Pre-Flight — Slice S1 „Rahmen“ (Eine Welt, ein Rahmen)

**Stand:** 2026-11-29 · **Code-Stand:** `origin/master` `79d5d92` · **Status:** Der PO hat am 29.11. Option C gewählt: erst messen, nichts bauen. Angelegt ist allein das Entscheidungs-Ticket THE-854. Bau-Tickets gibt es nicht.

**Vorhaben:** `docs/superpowers/specs/2026-11-29-eine-welt-ein-rahmen-design.md`, Abschnitt 7, Zeile S1: Missions-Rail, Tiefe, Linse, Zahl mit „why?“, Quittungs-Schicht, ein Tastatur-Stapel; alles in der v2-Shell.

**Urteil:** Go mit Schnitt. S1 ist als ein Slice zu groß, und seine tragende Annahme ist geglaubt, nicht gemessen. Drei Teile stehen auf gemessenen Mängeln und können gebaut werden; drei Teile warten auf eine Entscheidung mit Messung.

---

## Stufe 1 — Linear

| Ticket | Stand | Bedeutung für S1 |
|---|---|---|
| THE-481 UC-JOURNEY-001 | Backlog; Slices 1 bis 5 Done (THE-482, 485, 487, 492, 493, 500, 494, 488) | natürliches Eltern-Ticket; S1 ist der nächste Slice |
| THE-663 UC-FOCUS-001 (WSJF 68,8) mit THE-664, 665, 696 | Backlog | überschneidet sich stark. Sein Kill-Kriterium („mehr als drei Aktionen je Station unverzichtbar → Stations-Schnitt falsch, Befund an ADR-0005“) ist mit der Pfadrechnung und ADR-0014 eingetreten. Fünf seiner offenen Produktfragen sind am 29.11. mit E1 und E2 beantwortet. THE-665 (nichts jenseits von 1280 px) bleibt gültig. THE-696 steht im Backlog, obwohl `scripts/nav-graph.mjs` gebaut und als Tor aktiv ist. |
| THE-803 Modellierversuch | Backlog | misst, ob die Führung der Leiter bis Stufe 2 in zehn Minuten trägt; das ist der Kern der Missions-Rail |
| THE-783 mit THE-798, THE-792 · THE-820 · THE-842 | In Progress | drei Vorhaben in Arbeit; die WIP-Grenze liegt bei zwei |
| THE-832 | Backlog (Bug) | Ziehen schreibt je Mausbewegung auf den Server; dieselbe Schreibstrecke wie die Quittungs-Schicht |
| THE-846, 847 | Backlog | Requirements-Stufe in der Conformance-Pipeline; berührt später die Linse „Duties“, nicht S1 |

**Schutzraum** (bestehende Anforderungen, die S1 nicht brechen darf): THE-44 (Workspace-Navigation per Tastatur: ←/→, 1–9), THE-800 (Make a group aus einem Befehl in klassisch und v2), THE-811 (keine Taste dringt durch den Verbindungsdialog), THE-792 (Leiter-Texte nach STE100), THE-665 (1280 px), die Akzeptanzkriterien der erledigten Journey-Slices und der Wächter-Test aus THE-793 (`stores/uiStore.viewMode.test.ts`).

## Stufe 2 — Bestand im Code

**Was es schon gibt**

- Die v2-Shell mountet dieselbe `Scene` wie die klassische Ansicht, dazu Rail, ein Sheet, ⌘K und Hinweise (`journey/JourneyShell.tsx:181–230`).
- Die Leiter wird in v2 geladen (`useLadderSync`, `JourneyShell.tsx:28`), mit Stufen, Status und nächstem Schritt (`shared/src/types/ladder.types.ts:14–26`).
- `stationSalience` dimmt Elemente je Station (`journey/stationSalience.ts:23–46`).
- Ein Schreibweg mit Quittung existiert als Vorbild: „Make a group“ ruft erst den Server und zeigt dann die Rückmeldung (`stores/groupModeStore.ts:116–136`).
- `react-hot-toast` ist global eingebunden und in 55 Dateien benutzt.

**Was fehlt oder anders ist, als der Entwurf annimmt**

| # | Befund | Fundstelle | Folge |
|---|---|---|---|
| B1 | Die sechs Stationen sind an rund zwölf Stellen fest verdrahtet (Typen, Arrays, Kamera, Kommandos, Salience, Nav-Graph), und sieben Testdateien prüfen genau sechs. | `stations.ts:7,23–30`, `journeyStore.ts:16,41–48`, `stationCommands.ts:12–19`, `ViewModeCamera.tsx:141–148`, `scripts/nav-graph.mjs:423` | Die Rail zu verallgemeinern ist kein kleiner Umbau. |
| B2 | Die Stufen der Leiter zeigt v2 nicht. Sie erscheint nur als Vorrang-Kommando „Make a group“. | `StationActions.tsx:31`, `LadderPanel` nur in `AdvisorPanel.tsx:145` | „Model check“ als Rail ist neu, nicht nur umgehängt. |
| B3 | v2 lädt nicht, was die Phasen 4 bis 6 für „erledigt“ brauchen (Roadmaps, Simulationsläufe, Snapshots, Audit-Checklisten). | geladen nur in `ui/Sidebar.tsx:415–418`, `RoadmapPanel`, `SimulationPanel` | Der Entwurf sagt, „ADM round“ rechne aus vorhandenen Daten. Das stimmt nur, wenn v2 diese Daten lädt. Ein Feld am Server braucht es weiterhin nicht. |
| B4 | Von fünf Linsen gibt es zwei als Salience: „Plain“ (Station model) und „Duties“ (explore: keine Zuordnung; govern: Verstöße). „Plan“ fällt immer auf 1 zurück, weil `roadmapElementIds` leer bleibt. Kosten und Grad werden berechnet und nicht benutzt. | `stationSalience.ts:28–46`, `useStationSalience.ts:37` | „Risk“, „Cost“ und „Change“ sind Neubau samt Datenladen. |
| B5 | X-Ray, Plateau-Ansicht und Activity-Ansicht schalten sich gegenseitig aus und ersetzen den Normalzweig der Szene; Glows und Policy Board gibt es nur dort. v2 setzt einen aus der klassischen Ansicht mitgebrachten Modus nicht zurück. | `xrayStore.ts:183–201`, `roadmapStore.ts:276–300`, `activityViewStore.ts:60–77`, `Scene.tsx:113–158` | Die Linse muss diese Modi ordnen, nicht nur überlagern. |
| B6 | Zahlen: Health Score des Advisors wird in v2 nicht geladen und beim Schließen des Panels gelöscht. Summe der Kosten entsteht nur beim Einschalten von X-Ray. Lücken, Roadmap-Änderungen und Criticality sind in v2 nicht geladen. Verstöße und Elemente sind da. Es gibt zwei verschiedene „Health Scores“ (`advisorStore` und `journeyStore.ts:171`). | `AdvisorPanel.tsx:19–23`, `xrayStore.ts:297` | Jede Zahl braucht ihren eigenen Ladeweg. |
| B7 | Tastatur: Unter v2 sind acht globale Listener aktiv. `ViewModeCamera` belegt ←/→, Home und 1–9 für Workspaces und Plateaus. Die übrigen (Undo, C, V, Entf, Esc im Verbindungsmodus) gehören zur klassischen Toolbar. | `ViewModeCamera.tsx:355`, `Toolbar.tsx:194` | Der Entwurf legt die Linse auf 1–5 und den hellen Pfad auf ←/→. Beides kollidiert mit THE-44. |
| B8 | Schreiben: Alle fünf Aktionen des `architectureStore` ändern erst lokal und rufen dann den Server; ein Fehler steht nur in der Entwicklerkonsole, ohne Rücknahme. Der Toast „Element deleted“ erscheint vor der Antwort des Servers. | `architectureStore.ts:218–318`, `PropertyPanel.tsx:851` | Die Quittungs-Schicht ändert den Kern-Store beider Oberflächen. |
| B9 | Eine „betretene Ebene“ gibt es nicht mehr. THE-793 hat `viewMode` und `focusedLayer` entfernt, und ein Wächter-Test verbietet diese Namen und Muster wie `isLayerMode`. `LayerPlane` hat keinen Klick-Handler. Auswahl bewegt die Kamera nicht. | `stores/uiStore.viewMode.test.ts:17–36` | Die Stufe „Ebene“ der Tiefe muss klar etwas anderes sein als der entfernte Layer-Modus. |
| B10 | Nav-Graph-Tor: `StationRail.tsx` zählt über seinen Dateinamen als Menü. Eine Umbenennung, neue Links in `JourneyShell` oder ein geänderter Stations-Satz bewegen die Baseline. | `scripts/nav-graph.mjs:34,277–286` | Jeder Teil-Slice braucht eine begründete neue Baseline. |

## Stufe 3 — Prämissen

| Prämisse | Urteil | Beleg |
|---|---|---|
| **P1 (tragend für Rail, Tiefe, Linse): Eine geführte Kette und ein fester Rahmen machen die Oberfläche ohne Hilfe bedienbar.** | **geglaubt** | Die Bits und Klicks sind gerechnet (Modell für den geübten Nutzer). Kein Mensch hat es versucht. THE-803 ist offen. |
| P2: v2 ist heute nicht allein benutzbar. | gemessen | 18 von 26 Inhaltskanten verlassen die Welt; kein Anlegen, kein Verbinden; B3 |
| P3: Schreibfehler bleiben still, und Erfolgsmeldungen kommen vor der Antwort. | gemessen (Code) | B8 |
| P4: Tasten haben mehrere Bedeutungen. | gemessen | B7; Vorfall THE-810 |
| P5: Die Linse baut auf bestehenden Sichten auf. | zu zwei Fünfteln | B4, B5 |
| P6: Zielnutzer ist der Architekt, der selbst modelliert. | geglaubt | Annahme vom 29.11. |

Nach der Regel des Pre-Flights darf kein Bau-Ticket entstehen, dessen tragende Prämisse ungemessen ist. Das trifft Rail, Tiefe und Linse (P1). Es trifft nicht die Teile, die gemessene Mängel beheben (P2 bis P4).

### Optionen

| Option | Was sie kostet | Was sie verbaut oder eröffnet | Rückholbarkeit |
|---|---|---|---|
| **A — S1 als ein Slice, wie im Entwurf** | groß: zwölf fest verdrahtete Stellen, sieben Testdateien, fünf Stores, Kern-Store beider Oberflächen | eröffnet alle späteren Slices auf einmal; verbaut die Möglichkeit, bei einem gescheiterten Versuch billig umzukehren | teuer |
| **B — Go mit Schnitt (Empfehlung)** | mittel: drei kleine Bau-Slices auf gemessenen Mängeln, dazu ein Entscheidungs-Ticket mit zwei Versuchen von je rund zehn Minuten | eröffnet S2 (Verben, Undo) über die Schreibstrecke; hält Rail, Tiefe und Linse offen, bis die Messung da ist | billig |
| **C — Erst messen, nichts bauen** | klein: nur das Entscheidungs-Ticket | verbaut nichts; die gemessenen Mängel (stille Schreibfehler) bleiben bestehen | billig |
| **D — Nichts tun** | keine | Entwurf und ADR-0014 bleiben Papier; THE-663 bleibt mit eingetretenem Kill-Kriterium liegen | billig |

### Folgen je Option

**Wenn A gewinnt:**
- Sofort: ein Bau-Ticket unter THE-481 mit rund acht Anforderungen; THE-663 wird abgelöst; ein vierter Strang in Arbeit.
- Entblockt / entfällt: S2 bis S6 in einem Zug; der Modellierversuch misst erst am fertigen Bau.
- Neue Pflicht: Rail, Linse und Tiefe pflegen, bevor belegt ist, dass sie tragen. Trägt P1 nicht, ist der Rückbau teuer.

**Wenn B gewinnt:**
- Sofort: ein Entscheidungs-Ticket „Trägt die Führung und die Grammatik des Rahmens?“; drei Bau-Tickets unter THE-481 (Schreibstrecke mit Quittung; ein Tastatur-Stapel in der Welt; die v2-Welt lädt, was sie zeigt); drei weitere Tickets (Missions-Rail, Tiefe, Linse mit Zahl) mit `blockedBy` auf die Entscheidung. THE-663 wird umgeschnitten.
- Entblockt / entfällt: S2 kann nach der Schreibstrecke beginnen. Fällt die Messung gegen P1 aus, entfallen Rail, Tiefe und Linse in dieser Form, und ADR-0014 E1 kommt zurück auf den Tisch.
- Neue Pflicht: Server-Antworten als Quelle jeder Erfolgsmeldung; ein Tastatur-Stapel, an den sich jede neue Fläche halten muss.

**Wenn C gewinnt:**
- Sofort: nur das Entscheidungs-Ticket; kein Bau.
- Entblockt / entfällt: nach der Messung derselbe Stand wie B, nur später.
- Neue Pflicht: keine.

**Wenn D gewinnt:**
- Sofort: nichts.
- Entblockt / entfällt: der Umbau; die v2-Shell bleibt ohne Verben, die Schreibfehler bleiben still.
- Neue Pflicht: zwei Oberflächen weiter pflegen.

### Zielwirkung

- **A:** ↑G2 (wenn P1 trägt) · ↓G4 (vier Stränge, großer Slice) · Risiko für G1 (Rahmen vor Beleg)
- **B:** ↑G1 (keine Meldung ohne Antwort des Servers) · ↑G2 · ↓G4 leicht (ein weiterer Strang)
- **C:** neutral bis zur Messung · ↓G1 bleibt (stille Fehler)
- **D:** ↓G2 · ↓G4 · ↓G5

### Das Entscheidungs-Ticket (Vorschlag)

**ENTSCHEIDUNG: Trägt die geführte Kette und die Grammatik des Rahmens?**

- **Positiv-Kontrolle 1 (Führung, im Produkt):** THE-803 wie beschrieben. Der PO erreicht auf der Kopie des Self-Models mit der Führung Stufe 2 in höchstens zehn Minuten, ohne „wie?“ fragen zu müssen.
- **Positiv-Kontrolle 2 (Grammatik, am Mockup):** Eine Person, die das Mockup nicht kennt, erledigt ohne Hilfe drei Aufgaben: ein Element anlegen, es verbinden, die Zahl der offenen Pflichten erklären. Höchstens zehn Minuten, kein „wie?“.
- **Negativ-Kontrolle:** Dieselbe Person bekommt eine vierte Aufgabe, für die das Mockup keine Führung bietet (zum Beispiel: „Finde heraus, was der Ausfall der Datenbank kostet“). Gelingt sie genauso schnell, misst der Versuch nicht die Führung, sondern die Person.
- **Wenn P1 hält:** Rail, Tiefe und Linse werden frei.
- **Wenn P1 fällt:** Die Stelle, an der es hakt, entscheidet: Hakt die Führung, geht E1 (Mission als Rückgrat) zurück an den PO. Hakt die Grammatik, wird das Mockup geändert und der Versuch wiederholt, bevor gebaut wird.

## Stufe 4 — WSJF

Meine Einschätzung, je Kriterium 0 bis 5, gleich gewichtet. Der PO bewertet neu.

| Teil | Value | Risk | Impl. | Success | Compl. | Rel. | Urg. | Status | Score |
|---|---|---|---|---|---|---|---|---|---|
| S1a Schreibstrecke mit Quittung | 4 | 4 | 3 | 4 | 3 | 4 | 3 | 3 | **70,0** |
| S1c Die v2-Welt lädt, was sie zeigt | 3 | 2 | 4 | 4 | 1 | 4 | 2 | 4 | **60,0** |
| S1b Ein Tastatur-Stapel in der Welt | 3 | 3 | 3 | 4 | 1 | 4 | 2 | 3 | **57,5** |
| S1d–f Missions-Rail, Tiefe, Linse mit Zahl | 5 | 3 | 2 | 3 | 1 | 4 | 2 | 2 | **55,0** (blockiert) |

Zum Vergleich: THE-663 steht bei 68,8.

## Stufe 5 — Komplexität (Ousterhout)

| Dimension | S1 als Ganzes | S1a Schreibstrecke | S1b Tastatur | S1c Laden |
|---|---|---|---|---|
| Change Amplification | hoch (B1) | mittel | mittel | niedrig |
| Cognitive Load | hoch (Mission, Linse, Tiefe neben Phase, Station, Workspace, Plateau, Activity; zwei Health Scores) | niedrig | mittel | niedrig |
| Unknown Unknowns | **hoch** (B5, B9, B10) | mittel (klassische Oberfläche hängt am selben Store) | mittel (THE-44) | niedrig |
| Abhängigkeiten | **hoch** (acht Stores, Kern-Store beider Oberflächen) | mittel | mittel | niedrig |
| Obscurity | mittel | niedrig | niedrig | niedrig |

Regel: Hoch bei Unknown Unknowns oder Abhängigkeiten heißt umschneiden, bevor Tickets entstehen. Das spricht gegen A.

**Haupt-Watch-Points**

- **S1a:** 55 Dateien melden Erfolg per Toast. Die Schicht darf nicht neben diesen Meldungen stehen, sie muss sie ersetzen, wo sie vor der Antwort kommen. Ziehen (THE-832) braucht den lokalen Zustand sofort.
- **S1b:** ←/→ und 1–9 gehören heute den Workspaces und Plateaus (THE-44).
- **S1d–f:** Die Stufe „Ebene“ darf den Layer-Modus nicht zurückbringen, den THE-793 entfernt hat.

## Stufe 6 — Vorgeschlagene Tickets (nicht angelegt)

Bei Option B, alle unter THE-481:

1. **ENTSCHEIDUNG: Trägt die geführte Kette und die Grammatik des Rahmens?** (Label `Decision`), mit den Optionen und Kontrollen oben.
2. **Slice 6a — Schreibstrecke mit Quittung** (`Improvement`). Anforderungen: jede der fünf schreibenden Aktionen meldet erst nach der Antwort des Servers Erfolg; ein Fehler nimmt die lokale Änderung zurück und sagt es; Ziehen bleibt flüssig; ein Test erzwingt einen Serverfehler je Aktion.
3. **Slice 6b — Ein Tastatur-Stapel in der Welt** (`Improvement`). Anforderungen: genau ein Listener für die Welt unter v2; Esc hat eine Bedeutung; ein Dialog besitzt die Tastatur, solange er offen ist; THE-44 bleibt erfüllt oder wird ausdrücklich abgelöst.
4. **Slice 6c — Die v2-Welt lädt, was sie zeigt** (`Improvement`). Anforderungen: Phasen 4 bis 6 rechnen in v2 wie in der klassischen Ansicht; ein mitgebrachter Modus (X-Ray, Plateau, Activity) wird beim Betreten zurückgesetzt; kein Abschnitt ist je nach Phase ausgeblendet.
5. **Slice 6d — Missions-Rail**, **6e — Tiefe**, **6f — Linse mit Zahl** (`Feature`), jeweils `blockedBy` Ticket 1.
6. **THE-663 umschneiden:** THE-664 ist durch E1, E2 und ADR-0014 beantwortet; THE-665 wandert als Anforderung in 6d; THE-696 auf Done (das Skript ist gebaut und als Tor aktiv).

### Loop-Kontrakt

| | Slice 6a — Schreibstrecke mit Quittung |
|---|---|
| **Kill-Kriterium** | Zeigt der Bau, dass „erst Server, dann Anzeige“ eine einfache Aktion lokal spürbar verzögert (mehr als 200 ms bis zur sichtbaren Reaktion) und sich das nicht durch Vorgreifen mit Rücknahme lösen lässt, wird gestoppt. Re-Trigger: ein Sammel-Endpunkt am Server. |
| **Loop-Budget** | 3 |
| **Impact (Soll)** | Von den fünf schreibenden Aktionen des `architectureStore` meldet keine mehr Erfolg vor der Antwort des Servers (heute: fünf von fünf). Ein erzwungener Serverfehler zeigt eine Fehl-Meldung und stellt den Zustand wieder her (heute: stiller Fehler). Beleg: Test je Aktion und ein Durchlauf im Browser. |

| | Entscheidung „Trägt die Führung?“ |
|---|---|
| **Kill-Kriterium** | Scheitert Positiv-Kontrolle 2 zweimal an derselben Stelle, wird der Rahmen an dieser Stelle neu entworfen, nicht gebaut. |
| **Loop-Budget** | 3 Versuche |
| **Impact (Soll)** | Zwei Protokolle mit Minuten, Klicks und jeder Stelle, an der „wie?“ gefragt wurde. |

Für 6b und 6c folgt der Loop-Kontrakt mit dem jeweiligen Plan.

## Was das für den freigegebenen Entwurf heißt

Sechs Stellen des Entwurfs brauchen eine Korrektur. Ich habe sie nicht eingetragen, weil der Entwurf freigegeben ist.

1. **Tasten 1–5 für die Linse und ←/→ für den Pfad** kollidieren mit THE-44. Vorschlag: Die Linse wechselt mit `L` und Umschalt-`L`; ←/→ und 1–9 bleiben bei Workspaces und Plateaus.
2. **Die Stufe „Ebene“** braucht den Zusatz, dass sie eine Kamerafahrt mit Dimmen in 3D ist und kein Ansichtsmodus (THE-793).
3. **„Linse als Achse über die bestehenden Sichten“** stimmt nur für „Plain“ und „Duties“.
4. **„ADM round rechnet aus vorhandenen Daten“** gilt erst, wenn v2 diese Daten lädt (6c).
5. **Die Zahl der Linse „Plain“** heißt Health Score des Advisors; der gleichnamige Wert im `journeyStore` braucht einen anderen Namen.
6. **Verbinden aus einer betretenen Ebene:** Der Entwurf macht die anderen Ebenen dort unbedienbar; ein Ziel auf einer anderen Ebene wäre nicht anklickbar. Beim Vorbereiten des Versuchs aufgefallen. Im Mockup (Version 6) öffnet „Connect“ deshalb den Blick auf alle Ebenen.

## Offene Fragen an den PO

1. Option A, B, C oder D?
2. Welcher der drei laufenden Stränge (THE-783, THE-820, THE-842) pausiert, wenn ein Slice dazukommt?
3. Wer ist die Person für Positiv-Kontrolle 2? Sie darf das Mockup nicht kennen.
4. Soll ich die sechs Korrekturen in den Entwurf eintragen?

## Nachtrag 29.11. — nach der Wahl von Option C

- **THE-854** „ENTSCHEIDUNG: Trägt die geführte Kette und die Grammatik des Rahmens?“ ist angelegt (Label `Decision`, Backlog), mit Positiv-Kontrolle 1 (THE-803), Positiv-Kontrolle 2 (drei Aufgaben am Mockup) und der Negativ-Kontrolle (dieselben Aufgaben in der heutigen Oberfläche).
- **Das Mockup** ist auf den freigegebenen Stand gebracht (Artifact-Version 6): Die Rail zeigt alle Schritte der gewählten Mission, ein Schritt mit fehlender Voraussetzung bleibt sichtbar, die Linse wechselt auch mit `L`.
- **Für den Versuch:** Die Person darf den Knopf „Notes“ nicht benutzen; dort steht die Erklärung. Das Mockup ist privat und muss für sie freigegeben oder am eigenen Bildschirm gezeigt werden.
- **Die sechs Korrekturen sind im Entwurf eingetragen** (dort Abschnitt 12), auf Auftrag des PO. Abweichend vom ersten Vorschlag liegt der helle Pfad auf `N`, weil ←/→ bei Workspaces und Plateaus bleiben.
- Offen bleiben die Fragen 2 und 3.
