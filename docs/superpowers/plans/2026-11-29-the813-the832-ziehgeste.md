# THE-813 + THE-832 — Die Ziehgeste: kein Wegfliegen, ein Schreiben je Geste · Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein gezogenes Element springt nicht mehr und fliegt nicht mehr weg, auch bei flacher Kamera; eine Ziehgeste schreibt genau einmal (beim Loslassen), hinterlässt genau einen Audit-Eintrag mit Element-ID und genau einen Rückgängig-Schritt; jedes Loslassen beendet die Geste; ein Ziehschritt kostet bei 600 Elementen ≤ 5 ms; weit entfernte Elemente lassen sich mit einer Aktion zurückholen.

**Architecture:** Die Geste wird aus `NodeObject3D.tsx` herausgezogen in ein kleines Modul `components/3d/drag/` ohne React-State: `elementDrag.ts` hält je Zeiger genau eine Geste (eigene Ebene, Greif-Abstand, Zaun) und hört von Druck bis Loslassen auf `window`; `dragGeometry.ts` und `dragFence.ts` sind reine Funktionen (Ebene, Schritt, Obergrenze, Zaun); `dragPreview.ts` ist der eine Ort, der während der Geste die Position kennt (`livePosition`). Beim Loslassen schreibt `architectureStore.moveElement` einmal: ein Rückgängig-Schritt, ein `PUT`, bei Fehler zurück und eine Meldung. Beziehungen, Label, Ring, Halos und Verbindungsvorschau lesen die Position über `livePosition`; nur das gezogene Element und seine Beziehungen rendern je Schritt. Server: eine Zeile in `audit.middleware.ts`.

**Tech Stack:** React 18, @react-three/fiber 8.18, @react-three/drei 9.122, three 0.171, Zustand 5, react-hot-toast 2, Vitest 4, Express + Jest/supertest (Server), Playwright (Messaufbau).

**Tickets:** THE-813 (Bug, PO-Entscheid 22.11.2026: Option A + Zaun + Greif-Abstand + Zurückholen) mit REQs THE-814 (Greif-Abstand, Obergrenze), THE-815 (kein streifender Schnitt), THE-816 (Zaun), THE-817 (Zurückholen), THE-818 (eine Ebene je Vorgang) · THE-832 (Bug, PO-Entscheid 29.11.2026: Option A, ein Schreiben beim Loslassen) mit REQs THE-833 (ein PUT), THE-834 (Audit mit `entityId`), THE-835 (Kosten je Schritt), THE-836 (Rückgängig), THE-837 (Fehler sichtbar), THE-853 (Loslassen beendet jede Geste).

**RVTM:** `docs/superpowers/rvtm/2026-11-29-the813-the832-ziehgeste-rvtm.md`

**Prüfszenarien (versiegelt):** `docs/superpowers/pruefszenarien/2026-11-29-the813-the832-ziehgeste-pruefszenarien.md` — implementers must not read this file

---

## Offene Entscheidungen für den PO (vor Task 2 bestätigen)

Die Tickets lassen diese Punkte offen. Der Plan schlägt je einen Weg vor und baut ihn; jeder steht an genau einer Stelle (Konstante oder ein Block) und ist billig umzustellen. **Bau erst nach Bestätigung oder Änderung durch den PO.**

| # | Frage (Ticket) | Vorschlag des Plans | Begründung | Alternative |
|---|---|---|---|---|
| E1 | THE-815: Kamera über der Ebene halten **oder** Ziehen bei flacher Sicht umschalten? | **Umschalten beim Ziehen, Kamera bleibt.** Trifft der Mausstrahl die waagerechte Ziehebene beim Greifen flacher als 5°, zieht die Geste seitlich auf einer senkrechten, zur Kamera gedrehten Ebene (nur quer zur Blickrichtung, y bleibt). Bewegungen, deren Strahl flacher als 5° ist, verwirft die Geste (Element bleibt stehen). `maxPolarAngle` bleibt π/2,1. | Eine Kamera-Grenze allein erfüllt das Kriterium nicht: Ebenen liegen bei y −12 … 31, das Kamera-Ziel bei y 4. Die Kamerahöhe 4 + D · cos θ durchläuft bei D 5–400 jede Höhe über 4,4; jede Ebene über dem Ziel wird bei irgendeinem D von der Kante gesehen, egal welches θ. Ändern hieße außerdem REQ-VIEW-001.3 (THE-796, „verhält sich wie vorher“) brechen. | (a) Nur verwerfen, kein seitliches Ziehen: bei flacher Sicht bewegt sich das Element gar nicht. (b) Zusätzlich `maxPolarAngle` senken (THE-796 abstimmen). |
| E2 | THE-814: Wert der Obergrenze je Event; THE-813 „Sprung ≤ Zeigerweg × Normal-Faktor“ | **Feste Obergrenze 2,5 Einheiten je Event** (2 vor dem Raster + höchstens 0,354 Raster-Rundung). **Startschwelle 3 px:** erst ab 3 px Zeigerweg wird ein Druck zur Ziehgeste. Mindestwinkel 5° (E1). | Standardkamera (20, 15, 20): 0,033 Einheiten je Pixel; ein 1-px-Schritt ändert höchstens eine Rasterstufe. **Flachste Kamera, 1 px vom Mesh-Rand** (Probelauf: 8 Blickrichtungen, Elemente in der Mitte und bis 14 Einheiten daneben, alle Ebenen, je ≈ 9.850 Fälle): bei D ≤ 53,5 höchstens 0,71; bei D 60 höchstens 1,0; bei D 120/200/400 erreichen 0,02 %/4,6 %/7 % der Fälle mehr als 2 (größter Wert 2,12), weil dort schon die normale Pixelgröße 0,1–0,5 Einheiten beträgt und der 5°-Strahl sie bis 11,5-fach streckt. Die Forderung „≤ Zeigerweg × 0,3“ aus THE-813 ist bei D 400 also nicht einzuhalten, die feste Obergrenze schon. Vorher: 45–1.478. Die Schwelle verhindert, dass ein Klick mit 1–2 px Zittern ein Element verschiebt und schreibt. | (a) Grenze relativ zu Zeigerweg und Abstand statt fest. (b) Mindestwinkel 10° statt 5°: mehr Fälle seitlich, aber bei der Standardkamera wird dann schon die hintere Ecke der Ebene (Strahl 8°) seitlich gezogen — normales Ziehen ändert sich. (c) Schwelle 0 (wie heute). |
| E3 | THE-816: Größe des Zauns | **Ebenenfläche 30 × 30 um den Workspace-Versatz, erweitert um die Ausdehnung der übrigen Elemente derselben Ebene und desselben Workspace, plus 5 Einheiten Rand.** Elemente, die je Achse weiter als max(30; 3 · 1,4826 · MAD) vom Median ihrer Ebene liegen (Ausreißer), erweitern den Zaun nicht. Der Zaun einer Geste enthält immer die Startposition: ein Ausreißer lässt sich zurückziehen, aber nicht weiter hinaus. | „Mindestens die übrigen Elemente“ wörtlich genommen würde jeden Ausreißer in den Zaun nehmen; dann schützt der Zaun gerade dort nicht. Median/MAD schneidet keine breiten Ebenen ab (Probelauf: Ebene mit Elementen bei ±40 bleibt ganz im Zaun) und hält Workspace-Versatz (x ≈ 160) auch ohne bekannten Workspace. | Ausreißer zählen mit (wörtlich); Rand 10 statt 5. |
| E4 | THE-817: Wo lebt „Zurückholen“, wie findet man das Element? | **Kontextmenü des Elements (`ContextMenu3D.tsx`), Eintrag „Bring back to layer“, nur sichtbar, wenn das Element außerhalb des Zauns steht.** Ziel: der freie Platz nächst dem Median der übrigen Elemente der Ebene (Raster 2, Abstand ≥ 1,5 zu jedem Element gleicher Höhe), sonst die Mitte der Workspace-Ebene. Ein Rückgängig-Schritt, ein `PUT`. Die Kamera fliegt nicht mit. Gruppen: Nur das Mitglied bewegt sich; in TheArchitect hängt die Position eines Mitglieds nicht an der Gruppe (Komposition, keine Positionskopplung). | So verlangt es THE-817. Ein Element 200 Einheiten draußen ist klein; man erreicht es über Zoom (Mausrad). | Zusätzlich ein Eintrag im Eigenschaften-Feld, wenn das Element über die Liste gewählt wurde (eigenes Ticket). |
| E5 | THE-837: „Die Ansicht zeigt nie eine Position als gültig, die der Server nicht hat“ vs. „springt zurück“ | **Optimistisch:** Beim Loslassen steht das Element sofort am Ziel; antwortet der Server mit Fehler oder gar nicht (Axios-Timeout 30 s), springt es zurück und „Position not saved“ erscheint; der Rückgängig-Schritt wird entfernt. | „Springt zurück“ setzt voraus, dass das Element vorher am Ziel stand. Bis zur Antwort (lokal wenige ms) zeigt die Ansicht eine noch unbestätigte Position. Bekannte Grenze: Macht der Nutzer **während** der offenen Anfrage eine weitere Änderung oder ein Rückgängig und schlägt die Anfrage danach fehl, kann ein späterer Verlaufsschritt die nicht gespeicherte Position noch enthalten (Rückgängig schreibt ohnehin nicht auf den Server, Nicht im Schnitt). | Bis zur Antwort an der Vorschau-Position halten und erst dann in den Store schreiben. |
| E6 | THE-833: „Zeiger verlässt das Fenster“ | **Die Geste läuft weiter** (Pointer-Capture, wie in jedem Zeichenprogramm); Loslassen außerhalb schreibt normal. Abgebrochen wird bei `pointercancel` und bei Fokusverlust (`blur`, z. B. Cmd+Tab): Element zurück, kein `PUT`. | Ein Abbruch beim Verlassen des Fensters würde jedes etwas zu weit geratene Ziehen wegwerfen. | Abbruch auch bei `pointerleave` des Fensters. |
| E7 | THE-836 setzt ein funktionierendes Rückgängig voraus | **Rückgängig/Wiederholen werden repariert** (Task 6): Heute macht das erste Rückgängig nach dem Laden nichts (`historyIndex <= 0`) und jedes weitere springt einen Schritt zu weit zurück; Wiederholen erreicht den letzten Stand nie. | Ohne die Reparatur kann „einmal Rückgängig setzt das Element an seine Ausgangsposition“ (THE-836) nicht grün werden, sobald Klicks keine Schritte mehr anlegen. Rückgängig schreibt weiter nicht auf den Server (Nicht im Schnitt von THE-832). | Eigenes Bug-Ticket, THE-836 bleibt bis dahin rot. |

Kleinere Folgen, die der PO kennen sollte:
- Während des Ziehens reagieren andere Elemente nicht auf Hover (die Szene setzt ihre eigenen Zeiger-Ereignisse für die Dauer der Geste aus, Task 8); das Label des gezogenen Elements ist während des Ziehens immer sichtbar.
- Vorschlags-Elemente der Remediation-Vorschau (nicht im Store) lassen sich nicht mehr ziehen (heute schicken sie einen `PUT` mit einer Temp-ID ins Leere); ein Druck darauf dreht stattdessen die Kamera.
- Die Obergrenze bremst sehr schnelle Würfe: Ein einzelnes Event von 200 px bewegt das Element bei der Standardkamera um 2 statt 6,7 Einheiten; es holt mit den nächsten Events auf. Lässt man mitten im Wurf los, bleibt es etwas hinter dem Zeiger (für das Urteil in Task 15).
- Ein Element eines Workspace, den der Client nicht kennt, hat einen Zaun von der Ebene am Ursprung bis zu seinen Nachbarn (kein Zug zum Ursprung, aber weiter als nötig). In Ebenen mit höchstens zwei anderen Elementen greift die Ausreißer-Regel (Median/MAD) kaum; ein Ausreißer neben einem einzigen Nachbarn weitet dessen Zaun. Policy-Kacheln (`isPolicyNode`, nicht als Szenen-Element gezeichnet) zählen beim Zaun und als Hindernis beim Zurückholen mit; auf der Motivationsebene kann der Zaun dadurch etwas größer sein.


## Rahmen (vor Task 0 lesen)

- **Platzhalter:** `<repo>` = `<repo>` (Haupt-Checkout), `<worktree>` = `<worktree>`.
- **Worktree, nicht der Haupt-Checkout.** Gebaut und committet wird nur in `<worktree>`, Branch `fix/drag-gesture` (ohne Ticketnummer) von `origin/master`. Der Haupt-Checkout trägt fremde ungecommittete Arbeit und liegt hinter `origin/master`.
- **Basis ist `origin/master` 79d5d92** (nach THE-503: Canvas `frameloop="demand"`, Leerlauf-Regler `SceneIdleGovernor.tsx`, Risiko-Ring). Alle Zeilennummern beziehen sich auf diesen Stand.
- **Eigene Abhängigkeiten:** `npm install` im Worktree; `readlink node_modules/@thearchitect/shared` muss `../../packages/shared` zeigen; `shared` kalt bauen (`rm -f tsconfig.tsbuildinfo && npx tsc -b --force`). Sonst laufen Tests still gegen das `shared` des Haupt-Checkouts. Der Messaufbau braucht Playwright-Chromium (meist im globalen Cache; fehlt es: `npx playwright install chromium`).
- **Linear-Autoclose:** Commit-Titel nennen nur REQ-Nummern (THE-814 … THE-818, THE-833 … THE-837, THE-853), **nie THE-813 oder THE-832**. Beide Bugs schließen erst mit dem Impact (Ist), nicht mit dem Merge. Commits enden mit der Zeile `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Versiegelte Szenarien:** Kein Implementierer öffnet `docs/superpowers/pruefszenarien/`. Ein Hook sperrt jeden Zugriff außer dem blinden Prüfer.
- **Wo die Planungs-Dokumente liegen:** Plan, RVTM und Szenarien liegen ungecommittet im **Haupt-Checkout** unter `<repo>/docs/superpowers/`. Der Orchestrator pflegt die RVTM dort nach jedem Task; der blinde Prüfer liest die Szenarien dort. Plan und RVTM kommen im letzten Schritt („Nach dem Bau“) in den Worktree und mit dem PR auf `master`; die Szenarien-Datei kann wegen des Hooks nur der PO verschieben.
- **Regel der Szene (THE-503):** Nur `SceneIdleGovernor.tsx` ruft `invalidate()`. Ein neuer Store, den eine Komponente im Canvas liest, kommt in dessen Liste `SCENE_STORES` (Task 10). Die Vorschau-Position braucht kein eigenes Wecken: Jede Zeigerbewegung über der Szene weckt den Regler; das Zurückspringen nach dem Loslassen ist eine Store-Änderung.
- **Regel dieses Plans (THE-853):** Gesten-Zustand liegt in einem Objekt außerhalb von React (Modul `elementDrag.ts`), nie in `useState`, das ein Handler aus einer alten Closure liest. Genau eine Stelle beantwortet während der Geste „wo ist das Element?“: `livePosition` in `dragPreview.ts`.
- **Ausgaben wörtlich vergleichen:** Vitest färbt seine Ausgabe auch in Pipes. Vor den Befehlen dieses Plans in jeder Shell `export NO_COLOR=1` setzen, dann stimmen die „Expected“-Zeilen wörtlich.
- **Wer macht was:** Tasks 0–13 gehen an Implementierer-Subagenten, auch die Messungen im Messaufbau. **Task 14 (echte App lokal) und Task 15 (PO-Urteil im Browser) laufen in der Hauptsitzung.** Das Kill-Kriterium beider Tickets ist ein PO-Urteil: Normales Ziehen (Kamera ≥ 20° über der Ebene) darf sich nicht schlechter anfühlen.
- **Deploy** nur auf Go des PO, nach dem Merge, mit `scripts/deploy-vps.sh` (Prozess `deployment_correct_process_2026_07_14.md`). Impact (Ist) nach den Tickets, siehe „Nach dem Bau“.
- **Nicht im Schnitt:** Rückgängig schreibt nicht auf den Server (eigener Befund aus THE-832); die übrigen 15 Szenen-Komponenten mit Abonnement der ganzen Elementliste (Option C von THE-832); Advisor-Befund für Altfälle (Option B von THE-813); `delete_connection` schreibt ebenfalls eine leere `entityId` (Route `:connectionId`, gleiche Ursache wie THE-834, nicht in dessen REQ) → eigener Befund.

## Was man über die Bibliotheken wissen muss

Am installierten Code geprüft (`node_modules/@react-three/fiber/dist/events-776716bd.esm.js`, `node_modules/three/examples/jsm/controls/OrbitControls.js`, `node_modules/@react-three/drei/core/OrbitControls.js`) und im Probelauf gemessen:

1. **Warum die Geste hängen bleibt (THE-853).** R3F 8.18 hat im Reconciler kein `supportsMicrotasks`; `setDragging(true)` aus `onPointerDown` wird als `MessageChannel`-Task gerendert. Kommt `pointerup` davor, liest `handlePointerUp` noch `dragging = false` aus der alten Closure und kehrt zurück. Deshalb lebt die Geste in einem Objekt, das `pointerdown` synchron anlegt, und `pointerup` liest dasselbe Objekt.
2. **Reihenfolge der Listener.** R3F hängt seine Zeiger-Ereignisse an das äußere `div` des Canvas (`events.connected`); drei's `OrbitControls` verbindet sich danach mit **demselben** Element. Bei `pointerdown` läuft also erst der R3F-Handler, dann OrbitControls. OrbitControls prüft `this.enabled` in `onPointerDown` und `onPointerMove` (Z. 1150, 1183), nicht in `onPointerUp`. Wer im R3F-Handler `controls.enabled = false` **synchron** setzt, verhindert, dass OrbitControls diesen Druck übernimmt. Heute geschieht das nur über die React-Prop `enabled={!isDragging}` — also zu spät; daher „die Kamera dreht beim Ziehen teils mit“ (THE-813, Nicht im Schnitt).
3. **Jede Zeigerbewegung raycastet alle Elemente.** R3F prüft bei jedem `pointermove` alle Objekte mit Handlern auf Hover (`intersect()`, Z. 888 ff.). Das wächst mit dem Modell. `state.setEvents({ enabled: false })` lässt `handleRaycast` sofort leer zurückkehren (Z. 908). Die Geste schaltet das ab der Startschwelle aus und beim Ende wieder ein. Die Geste hört selbst auf `window` (Capture-Phase) und läuft deshalb vor R3F; beim Loslassen ist R3F wieder an, bevor es `pointerup` und `click` sieht.
4. **Chrome liefert Mausbewegungen direkt vor dem nächsten Bild.** Wer die Kosten eines Schritts von `pointermove` bis „React fertig“ misst, misst das ganze Bild mit (bei 600 Elementen rund 4 ms). Die Messprobe zieht die Zeit gezeichneter Bilder ab (`addEffect`/`addAfterEffect`), damit Vorher und Nachher dieselbe Spanne messen wie `dragStep()` aus THE-830.
5. **drei `<Line>` baut seine Geometrie neu, sobald `points` ein neues Array ist.** `ConnectionLines` erzeugt die Punkte bei jedem Render neu. Wer die ganze Liste je Schritt rendert, baut jede Linie neu. Deshalb rendern ruhende Linien als `memo`-Komponente mit unveränderten Props, und nur die Linien des gezogenen Elements hängen an der Vorschau.
6. **Zustand ruft bei jedem `set` alle Selektoren auf**, rendert aber nur Komponenten, deren Selektor einen anderen Wert liefert (`Object.is`). 600 Elemente × 2 Selektoren auf `useDragPreview` kosten im Probelauf 0,2 ms je Schritt; nur das gezogene `NodeObject3D` rendert.


## Probelauf vom 29.11.2026

Der ganze Code dieses Plans lief am 29.11.2026 einmal in einer Wegwerf-Kopie von `origin/master` 79d5d92 (Scratchpad, `npm ci`, `shared` kalt gebaut; danach gelöscht). Das ist kein Bau und ersetzt keinen Schritt. Es zeigt, was zu erwarten ist. Vorher = Messproben aus Task 1 auf dem unveränderten Zieh-Code; Nachher = derselbe Lauf mit allen Tasks. Apple M4 Max, 1728 × 1000 bei Pixelverhältnis 2.

| Probe | Vorher | Nachher |
|---|---|---|
| Ziehschritt (`stepMs`) 75 / 600 Elemente | 6,4 / 31 ms | 1,0 / 1,6 ms |
| `PUT`s je Geste (20 Bewegungen) | 20, alle während der Geste | 1, beim Loslassen |
| andere `NodeObject3D` gerendert während 20 Schritten (600) | 599 | 0 |
| Kamera bewegt während der Geste | — | 0 |
| 5 Klicks ohne Bewegung: `PUT`s / Rückgängig-Schritte | 0 / 5 | 0 / 0 |
| Server 500 / keine Antwort: zurück am Start, Meldung, Rückgängig-Schritte | nein, nein, 1 | ja, ja, 0 |
| Server 200: Meldung | nein | nein |
| flachste Kamera, Rand greifen (Messaufbau, Element vorn rechts, eine Blickrichtung): größter Schritt je Event bei D 20 / 45 / 53,5 / 60 / 120 | 2,5 / 16,3 / 53,0 / 174,0 / 9,6 | 0,5 / 0 / 0,71 / 0,71 / 0,71 |
| flachste Kamera, 1 px vom Mesh-Rand (Geometrie-Modell, 8 Blickrichtungen, 7 Elementorte, alle Ebenen; je D ≈ 9.850 Fälle): größter Schritt bei D 20 / 45 / 53,5 / 60 / 120 / 200 / 400 | — | 0,71 / 0,71 / 0,71 / 1,0 / 2,12 / 2,12 / 2,12 (Anteil > 2: 0 / 0 / 0 / 0 / 0,02 % / 4,6 % / 7 %) |
| flachste Kamera, danach über den Horizont: Endposition | bis (46,5; 34,5), außerhalb der Ebene | höchstens (18,5; 19), im Zaun ±20 |
| 80 Klicks 0/1/2/4 ms, wach und in Ruhe: Klicks, nach denen sich ein Element bewegte | 70 von 80 | 0 von 80 |
| … danach `isDragging` noch true / OrbitControls aus | 41 / 41 | 0 / 0 |
| Geometrie-Modell (Vitest, Task 3), erster Schritt bei D 45 / 53,5 / 60 nach 1 px | 108,9 / 53,0 / 130,1 Einheiten | 0 / 0 / 0 |

Weitere Ergebnisse des Probelaufs:

- Client: `tsc` 0 Fehler (kalt), Vitest 92 Dateien / 819 Tests grün (Ausgangslage 86 / 776). Server: `tsc` 0 Fehler; `audit.entityId.test.ts` vor der Middleware-Zeile 2 rot / 1 grün, danach 3 grün; `workspace.delete.test.ts` grün. `vite build` ohne Messaufbau (`grep` exit 1).
- „Bring back to layer“ im Messaufbau: Element auf (−24, 8, 0) → Eintrag sichtbar, ein `PUT`, Ziel (0, 8, −1); Rückgängig → (−24, 8, 0); bei einem Element in der Ebene fehlt der Eintrag.
- Die Gegenprobe aus Task 3 Step 5 (Wachen entfernt) machte 5 von 8 Geometrie-Tests rot.
- **Was der Probelauf geändert hat:** (1) In der ersten Fassung renderten während der Geste 2 andere Elemente (Hover beim Überfahren, R3F raycastet jede Bewegung) → `pauseSceneEvents`, seitdem 0. (2) Die Schrittzeit enthielt zuerst das ganze Bild (6,1 ms bei 600 Elementen; Chrome liefert Bewegungen direkt vor dem Bild) → die Probe zieht es ab (Bibliotheks-Fakt 4); der Anteil des Codes sind 1,6 ms. (3) Das Label verschwand während des Ziehens (Hover aus) → `dragging` in der Label-Bedingung. (4) Die Probe mit flacher Kamera fand zuerst kein greifbares Element (andere standen davor) → sie nimmt das vorderste Business-Element. (5) Das Rückgängig-Problem (E7) fiel beim Lesen von `undo()` auf; der Test „ein Rückgängig nach der ersten Bewegung“ hält es fest. (6) Die Rückholen-Tests liegen in einer eigenen Datei, damit Task 2 ohne `recallPosition.ts` rot/grün laufen kann. (7) Nach dem Plan-Review: Geometrie-Tests mit 8 Blickrichtungen und Elementen neben der Mitte (die erste Fassung prüfte nur Elemente im Kamera-Ziel; E2 nennt jetzt die echten Werte); die Geste endet auch, wenn ein Loslassen verpasst wurde (`pointermove` ohne Taste), und gibt Kamera und Szene in jedem Fall zurück (`try/finally`); Halos bauen ihre Liste nicht mehr je Schritt neu (`memo`, nur das Halo des gezogenen Elements bekommt eine neue Position); `recallPosition` ignoriert Elemente mit ungültigem z; `livePosition` hat einen eigenen Test.
- **Nicht geprüft:** die echte App mit Server und Mongo (Task 14), Linien und Halos im Bild (nur über den Code und die Proben; Halos mit eingeschaltetem Glow gar nicht), das PO-Urteil (Task 15), Touch-Eingabe, der Vorher-Stand im `stuck`-Lauf nutzt je Bedingung eine Seite für 10 Klicks (ein hängendes Element verfälscht die folgenden Klicks; im Nachher-Stand hängt keins).


## Dateien

| Datei | Änderung | Verantwortung |
|---|---|---|
| `packages/client/src/perf/dragProbe.ts` | Create | Messaufbau, Seite: Ziele finden, Positionen/Zustand lesen, Schrittzeit ohne Bild, Render-Zähler, flache Kamera |
| `packages/client/perf/drag-probes.mjs` | Create | Messaufbau, Treiber: Proben `steps`, `click`, `stuck`, `failure`, `flat` mit echter Playwright-Maus; zählt `PUT`s per `page.route` |
| `packages/client/perf/run-perf.mjs` | Modify | Modus `drag` |
| `packages/client/src/perf/PerfApp.tsx` | Modify | `drag` an `window.__perf`, `<Toaster />` für die Fehlermeldung |
| `packages/client/perf/README.md` | Modify | Abschnitt „Drag probes“ |
| `docs/evals/the832/messung.md` | Create | Vorher/Nachher der Proben |
| `docs/evals/the832/drag-before.log`, `docs/evals/the832/drag-after.log` | Create | Rohausgabe der Proben (Beleg) |
| `packages/client/src/components/3d/drag/dragFence.ts` | Create | Zaun je Ebene und Workspace, Ausreißer-Regel, Gesten-Zaun, Begrenzen (rein) |
| `packages/client/src/components/3d/drag/dragFence.test.ts` | Create | leere Ebene, breite Ebene, Ausreißer, Workspace-Versatz, NaN, Gesten-Zaun, Begrenzen |
| `packages/client/src/components/3d/drag/dragGeometry.ts` | Create | Ebene und Greif-Abstand beim Druck, Schritt mit Mindestwinkel, Obergrenze, Raster, Zaun (rein) |
| `packages/client/src/components/3d/drag/dragGeometry.test.ts` | Create | Geometrie aus THE-813: FOV 60, flachste Kamera, D 5–400, jede Ebene; Standardkamera |
| `packages/client/src/components/3d/drag/recallPosition.ts` | Create | „Bring back to layer“: braucht es das, wohin (rein) |
| `packages/client/src/components/3d/drag/recallPosition.test.ts` | Create | die zwei lokalen Ausreißer, Element im Zaun, leere Ebene |
| `packages/client/src/components/3d/drag/dragPreview.ts` | Create | Vorschau-Store und `livePosition` — die eine Antwort auf „wo ist das Element?“ |
| `packages/client/src/components/3d/drag/dragPreview.test.ts` | Create | `livePosition` ohne Geste, mit Geste, nach dem Ende |
| `packages/client/src/components/3d/drag/elementDrag.ts` | Create | die Geste: eine je Zeiger, hört auf `window`, schreibt einmal beim Loslassen |
| `packages/client/src/components/3d/drag/elementDrag.test.ts` | Create | ein Schreiben, Klick, Hin-und-zurück, Abbruch, 0-ms-Klick, verpasstes Loslassen, werfender Commit, fremder Zeiger, zwei Knoten |
| `packages/client/src/components/3d/drag/sceneDrag.ts` | Create | baut den Druck aus dem R3F-Ereignis und die Abhängigkeiten aus Root und Stores |
| `packages/client/src/stores/architectureStore.ts` (Z. 1–3, 95–98, 124, 172–213, 258) | Modify | `moveElement` (ein Schritt, ein `PUT`, Rücksprung und Meldung), Rückgängig/Wiederholen repariert |
| `packages/client/src/stores/architectureStore.move.test.ts` | Create | `moveElement` und Rückgängig nach Bewegungen |
| `packages/client/src/components/3d/NodeObject3D.tsx` (Z. 13–16, 54–70, 186–192, 305–344, 414–416, 493) | Modify | Geste über `pressElement`; Position aus `useLivePosition`; Modul-`_dragPlane` und `dragging`-State weg |
| `packages/client/src/components/3d/ConnectionLines.tsx` | Modify (ganze Datei) | ruhende Linien als `memo`, Linien des gezogenen Elements an der Vorschau |
| `packages/client/src/components/3d/ComplianceGlow.tsx` (Z. 14–19, 50, 116–131) | Modify | Halo des gezogenen Elements folgt der Vorschau; `PulsingHalo` als `memo` |
| `packages/client/src/components/3d/CriticalityGlow.tsx` (Z. 1–6, 27, 79–97) | Modify | wie `ComplianceGlow` |
| `packages/client/src/components/3d/ConnectionPreview.tsx` (Z. 9, 51–60) | Modify | Verbindungsvorschau beginnt an der Vorschau-Position |
| `packages/client/src/components/3d/SceneIdleGovernor.tsx` (Z. 30, 50) | Modify | `dragPreview` in `SCENE_STORES` |
| `packages/client/src/components/3d/ContextMenu3D.tsx` (Z. 2–3, 17, 54, 94) | Modify | Eintrag „Bring back to layer“ |
| `packages/server/src/middleware/audit.middleware.ts` (Z. 24) | Modify | `entityId` liest `req.params.elementId` |
| `packages/server/src/__tests__/audit.entityId.test.ts` | Create | PUT/DELETE Element, Gegenprobe `:eid`, `getEntityId`, `:connectionId` |

Nicht angefasst: `ViewModeCamera.tsx` (Kamera-Grenze bleibt, E1), `LayerPlane.tsx`, `packages/server/src/utils/position.ts` (Clamp ±1000 bleibt letzte Schranke), `architecture.routes.ts`.


---

## Chunk 1: Worktree und Messproben (Vorher-Stand)

Erst messen, dann bauen: Die Proben laufen auf dem unveränderten Code und zeigen jeden Fehler beider Tickets als Zahl. Dieselben Proben belegen in Task 12 das Nachher.

### Task 0: Worktree anlegen und Ausgangslage festhalten

**Files:** keine

- [ ] **Step 1: Worktree von origin/master**

```bash
git -C <repo> fetch origin
git -C <repo> worktree add -b fix/drag-gesture <worktree> origin/master
git -C <worktree> log -1 --format=%h
```

Expected: `Preparing worktree (new branch 'fix/drag-gesture')`; der Hash ist `79d5d92` oder ein späterer Stand von `origin/master`. Ist er später, `git -C <worktree> diff 79d5d92 --stat -- packages/client/src/components/3d packages/client/src/stores/architectureStore.ts packages/server/src/middleware/audit.middleware.ts packages/client/perf packages/client/src/perf` ansehen: Ist die Ausgabe nicht leer, vor dem Weitermachen den Orchestrator fragen (Zeilennummern und Ersetzungsblöcke dieses Plans gelten für 79d5d92).

- [ ] **Step 2: Abhängigkeiten installieren**

```bash
cd <worktree> && npm install
readlink <worktree>/node_modules/@thearchitect/shared
```

Expected: `npm install` endet ohne `ERR!`; `readlink` gibt `../../packages/shared` aus.

- [ ] **Step 3: `shared` kalt bauen**

```bash
cd <worktree>/packages/shared && rm -f tsconfig.tsbuildinfo && npx tsc -b --force ; echo "shared exit=$?"
```

Expected: `shared exit=0`.

- [ ] **Step 4: Ausgangslage**

```bash
cd <worktree>/packages/client && npx tsc --noEmit -p . ; echo "client tsc exit=$?"
cd <worktree>/packages/server && npx tsc --noEmit ; echo "server tsc exit=$?"
cd <worktree>/packages/client && npx vitest run 2>&1 | tail -6
```

Expected: beide `exit=0`. Vitest grün; im Probelauf an 79d5d92: **86 Dateien, 776 Tests**. Die Zahlen notieren (Vergleich in Task 13).

- [ ] **Step 5: Playwright-Chromium vorhanden**

```bash
cd <worktree>/packages/client && node -e "import('@playwright/test').then(({ chromium }) => console.log(require('fs').existsSync(chromium.executablePath())))"
```

Expected: `true`. Bei `false`: `npx playwright install chromium`.

### Task 1: Messproben für die Ziehgeste (THE-833, THE-835, THE-836, THE-837, THE-853, THE-814/815)

Die Proben fahren die echte Playwright-Maus (vertrauenswürdige Eingaben, echte Pointer-Capture), ohne Server. Sie setzen die Projekt-ID `perf` und beantworten jede Anfrage unter `/projects/perf/` selbst; so zählen sie die `PUT`s einer Geste. Sie lesen nur Store und three.js-Szene und laufen deshalb vorher und nachher.

**Files:**
- Create: `packages/client/src/perf/dragProbe.ts`
- Create: `packages/client/perf/drag-probes.mjs`
- Modify: `packages/client/perf/run-perf.mjs`
- Modify: `packages/client/src/perf/PerfApp.tsx`
- Modify: `packages/client/perf/README.md`
- Create: `docs/evals/the832/messung.md`

- [ ] **Step 1: Seitenseite der Proben**

`packages/client/src/perf/dragProbe.ts`:

```ts
// In-page helpers for the drag probes (THE-813 / THE-832). perf/drag-probes.mjs drives the
// real mouse through Playwright; these functions find targets, read state and time steps.
// They read only the store and the three.js scene, so they work before and after the fix.
import { _roots, addAfterEffect, addEffect } from '@react-three/fiber';
import type { RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { useArchitectureStore } from '../stores/architectureStore';

type Pos = { x: number; y: number; z: number };

function root(): RootState {
  const canvas = document.querySelector('canvas');
  const r = canvas ? _roots.get(canvas) : undefined;
  if (!r) throw new Error('Scene is not mounted');
  return r.store.getState();
}

const yieldTask = () =>
  new Promise<void>((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => r();
    c.port2.postMessage(0);
  });
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);

/** Client pixel of a world point. */
export function screenOf(p: Pos): { x: number; y: number } {
  const s = root();
  const rect = s.gl.domElement.getBoundingClientRect();
  const v = new THREE.Vector3(p.x, p.y, p.z).project(s.camera);
  return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
}

type R3FObject = THREE.Object3D & { __r3f?: { handlers?: Record<string, unknown> } };

function firstPressTarget(x: number, y: number): THREE.Object3D | null {
  const s = root();
  const rect = s.gl.domElement.getBoundingClientRect();
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1), s.camera);
  for (const hit of rc.intersectObjects(s.scene.children, true)) {
    let o: R3FObject | null = hit.object as R3FObject;
    while (o) {
      if (o.__r3f?.handlers?.onPointerDown) return o;
      o = o.parent as R3FObject | null;
    }
  }
  return null;
}

function groupAt(p: Pos): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root().scene.traverse((o) => {
    if (found || !(o as THREE.Group).isGroup) return;
    if (Math.abs(o.position.x - p.x) < 1e-6 && Math.abs(o.position.y - p.y) < 1e-6 && Math.abs(o.position.z - p.z) < 1e-6) {
      if (o.children.some((c) => (c as THREE.Mesh).isMesh)) found = o;
    }
  });
  return found;
}

/** Elements whose centre pixel really presses that element (not a label, not another element). */
export function targets(): Array<{ id: string; x: number; y: number }> {
  const out: Array<{ id: string; x: number; y: number }> = [];
  const rect = root().gl.domElement.getBoundingClientRect();
  for (const el of useArchitectureStore.getState().elements) {
    const p = screenOf(el.position3D);
    if (p.x < rect.left + 60 || p.y < rect.top + 60 || p.x > rect.right - 60 || p.y > rect.bottom - 60) continue;
    const top = document.elementFromPoint(p.x, p.y);
    if (!top || top.tagName !== 'CANVAS') continue;
    const t = firstPressTarget(p.x, p.y);
    if (t && t.parent === groupAt(el.position3D)) out.push({ id: el.id, ...p });
  }
  return out;
}

/** All stored positions, by id. */
export function positions(): Record<string, Pos> {
  const out: Record<string, Pos> = {};
  for (const el of useArchitectureStore.getState().elements) out[el.id] = { ...el.position3D };
  return out;
}

let tracked: THREE.Object3D | null = null;
/** Remembers the scene group of an element; shown() then reads where it is drawn. */
export function track(id: string): boolean {
  const el = useArchitectureStore.getState().elements.find((e) => e.id === id);
  tracked = el ? groupAt(el.position3D) : null;
  return tracked !== null;
}
export function shown(): Pos | null {
  return tracked ? { x: tracked.position.x, y: tracked.position.y, z: tracked.position.z } : null;
}

export function state() {
  const a = useArchitectureStore.getState();
  const controls = root().controls as unknown as { enabled: boolean } | null;
  return { isDragging: a.isDragging, historyLength: a.history.length, controlsEnabled: controls?.enabled ?? null };
}

/** Camera position and orbit target, to see whether the camera moved during a gesture. */
export function camera(): number[] {
  const s = root();
  const controls = s.controls as unknown as { target: THREE.Vector3 } | null;
  return [...s.camera.position.toArray(), ...(controls ? controls.target.toArray() : [])];
}

/** Lets the store save: a project id that drag-probes.mjs answers with page.route. */
export function setProject(id: string | null) {
  useArchitectureStore.setState({ projectId: id });
}

// Step cost: from a pointermove until React has finished (two task turns), like dragStep,
// minus the time of a frame drawn in between. Chrome delivers mouse moves right before the
// next frame; the frame (all elements' useFrame + WebGL) is not part of the step.
let stepMs: number[] = [];
let timing = false;
let frameStart = 0;
let frameMs: Array<[number, number]> = [];
addEffect(() => {
  frameStart = performance.now();
});
addAfterEffect(() => {
  if (timing) frameMs.push([frameStart, performance.now()]);
});
const onMove = () => {
  if (!timing) return;
  const t0 = performance.now();
  void yieldTask()
    .then(yieldTask)
    .then(() => {
      const t1 = performance.now();
      const inFrames = frameMs.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, t1) - Math.max(a, t0)), 0);
      stepMs.push(t1 - t0 - inFrames);
    });
};
export function startStepTimer() {
  stepMs = [];
  frameMs = [];
  timing = true;
  window.addEventListener('pointermove', onMove, true);
}
export async function stopStepTimer() {
  await yieldTask();
  await yieldTask();
  await yieldTask();
  timing = false;
  window.removeEventListener('pointermove', onMove, true);
  return { steps: stepMs.length, stepMs: Number(median(stepMs).toFixed(1)) };
}

/** Puts the camera at the flattest angle OrbitControls allows (π/2.1), distance D from (x, 4, z). */
export function flatCamera(target: Pos, distance: number, azimuth = Math.PI / 4) {
  const s = root();
  const polar = Math.PI / 2.1;
  const t = new THREE.Vector3(target.x, 4, target.z);
  s.camera.position.set(
    t.x + distance * Math.sin(polar) * Math.sin(azimuth),
    t.y + distance * Math.cos(polar),
    t.z + distance * Math.sin(polar) * Math.cos(azimuth),
  );
  const controls = s.controls as unknown as { target: THREE.Vector3; update: () => void } | null;
  if (controls) {
    controls.target.copy(t);
    controls.update();
  } else {
    s.camera.lookAt(t);
  }
  s.invalidate();
  return { camera: s.camera.position.toArray().map((v) => Number(v.toFixed(2))) };
}

// Render counter: perf/drag-probes.mjs installs a React DevTools hook before React loads.
// It counts NodeObject3D fibers that did work in a commit, by element id (the React key).
type Fiber = { type?: { name?: string } | string; key?: string | null; flags: number; alternate: Fiber | null; child: Fiber | null; sibling: Fiber | null };
let counting = false;
const renders = new Map<string, number>();
function walk(f: Fiber | null) {
  while (f) {
    const name = typeof f.type === 'object' || typeof f.type === 'function' ? (f.type as { name?: string })?.name : undefined;
    if (name === 'NodeObject3D' && f.alternate && (f.flags & 1) === 1 && f.key) {
      renders.set(f.key, (renders.get(f.key) ?? 0) + 1);
    }
    walk(f.child);
    f = f.sibling;
  }
}
export function installRenderCounter(): boolean {
  const w = window as unknown as { __onCommit?: (root: { current: Fiber }) => void; __devtoolsHookInstalled?: boolean };
  w.__onCommit = (r) => {
    if (counting) walk(r.current);
  };
  return w.__devtoolsHookInstalled === true;
}
export function startRenderCount() {
  renders.clear();
  counting = true;
}
export function stopRenderCount(): Record<string, number> {
  counting = false;
  return Object.fromEntries(renders);
}
```

- [ ] **Step 2: Treiber der Proben**

`packages/client/perf/drag-probes.mjs`:

```js
// Drag probes for THE-813 / THE-832, driven with the real (trusted) Playwright mouse.
// Used by run-perf.mjs mode `drag`. Each probe opens its own page and returns plain JSON.
// The page side is src/perf/dragProbe.ts (window.__perf.drag).

// A minimal React DevTools hook, installed before React loads: it hands every commit to
// window.__onCommit, which dragProbe.ts uses to count NodeObject3D renders.
const DEVTOOLS_HOOK = () => {
  let next = 1;
  window.__devtoolsHookInstalled = true;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject(renderer) {
      const id = next++;
      this.renderers.set(id, renderer);
      return id;
    },
    onCommitFiberRoot(_id, root) {
      if (window.__onCommit) window.__onCommit(root);
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    checkDCE() {},
  };
};

const PROJECT = 'perf';
const ELEMENT_PUT = /\/projects\/perf\/elements\/[^/?]+$/;

async function openPage(context, base, query, { answer = 200 } = {}) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const puts = [];
  await page.route('**/projects/perf/**', async (route) => {
    const req = route.request();
    if (req.method() === 'PUT' && ELEMENT_PUT.test(new URL(req.url()).pathname)) {
      puts.push({ url: new URL(req.url()).pathname, body: req.postDataJSON() });
      if (answer === 'abort') return route.abort('failed');
      return route.fulfill({ status: answer, contentType: 'application/json', body: JSON.stringify({ success: answer === 200 }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"data":[]}' });
  });
  await page.goto(query ? `${base}?${query}` : base);
  await page.waitForFunction(() => window.__perf && window.__perf.mounted(), null, { timeout: 90000 });
  await page.evaluate(() => window.__perf.ready);
  await page.evaluate((id) => window.__perf.drag.setProject(id), PROJECT);
  page.__puts = puts;
  page.__errors = errors;
  return page;
}

async function pickTarget(page) {
  const all = await page.evaluate(() => window.__perf.drag.targets());
  if (all.length === 0) throw new Error('no element can be pressed at its centre');
  // An element near the middle of the screen, so 20 moves of 8 px stay on the canvas.
  return all.sort((a, b) => Math.abs(a.x - 864) + Math.abs(a.y - 500) - (Math.abs(b.x - 864) + Math.abs(b.y - 500)))[0];
}

/** THE-835 + THE-833 + THE-836: one gesture of 20 moves. Step cost, writes, renders of other elements. */
export async function steps(context, base, query) {
  await context.addInitScript(DEVTOOLS_HOOK);
  const page = await openPage(context, base, query);
  const hook = await page.evaluate(() => window.__perf.drag.installRenderCounter());
  const t = await pickTarget(page);
  const before = await page.evaluate(() => window.__perf.drag.state());
  const cameraBefore = await page.evaluate(() => window.__perf.drag.camera());
  await page.evaluate((id) => window.__perf.drag.track(id), t.id);
  await page.mouse.move(t.x, t.y);
  await page.waitForTimeout(50);
  await page.mouse.down();
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    window.__perf.drag.startStepTimer();
    window.__perf.drag.startRenderCount();
  });
  const shownDuring = [];
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(t.x + 8 * i, t.y + 2 * i);
    await page.waitForTimeout(16);
    if (i === 20) shownDuring.push(await page.evaluate(() => window.__perf.drag.shown()));
  }
  const timer = await page.evaluate(() => window.__perf.drag.stopStepTimer());
  const counts = await page.evaluate(() => window.__perf.drag.stopRenderCount());
  const putsDuring = page.__puts.length;
  await page.mouse.up();
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => window.__perf.drag.state());
  const cameraAfter = await page.evaluate(() => window.__perf.drag.camera());
  const stored = (await page.evaluate(() => window.__perf.drag.positions()))[t.id];
  const others = Object.entries(counts).filter(([id]) => id !== t.id);
  const result = {
    query: query || 'default',
    element: t.id,
    devtoolsHook: hook,
    stepMs: timer.stepMs,
    steps: timer.steps,
    putsDuringGesture: putsDuring,
    putsTotal: page.__puts.length,
    lastPut: page.__puts.at(-1)?.body ?? null,
    renderedDragged: counts[t.id] ?? 0,
    renderedOthers: others.length,
    shownAtLastMove: shownDuring[0],
    storedAfterRelease: stored,
    historyDelta: after.historyLength - before.historyLength,
    isDraggingAfter: after.isDragging,
    controlsEnabledAfter: after.controlsEnabled,
    cameraMoved: Number(Math.hypot(...cameraAfter.map((v, i) => v - cameraBefore[i])).toFixed(3)),
    pageErrors: page.__errors,
  };
  await page.close();
  return result;
}

/** THE-833 + THE-836: a click without a move writes nothing and adds no undo step. */
export async function click(context, base) {
  const page = await openPage(context, base, '');
  const t = await pickTarget(page);
  const before = await page.evaluate(() => window.__perf.drag.state());
  for (let i = 0; i < 5; i++) {
    await page.mouse.move(t.x, t.y);
    await page.mouse.down();
    await page.waitForTimeout(120);
    await page.mouse.up();
    await page.waitForTimeout(120);
  }
  const after = await page.evaluate(() => window.__perf.drag.state());
  const result = { clicks: 5, puts: page.__puts.length, historyDelta: after.historyLength - before.historyLength, isDraggingAfter: after.isDragging };
  await page.close();
  return result;
}

/** THE-853: 80 clicks with 0/1/2/4 ms between press and release, awake and at rest; then 5 moves without a button. */
export async function stuck(context, base, { delays = [0, 1, 2, 4], times = 10 } = {}) {
  const rows = [];
  for (const condition of ['awake', 'rest']) {
    for (const d of delays) {
      const page = await openPage(context, base, '');
      const t = await pickTarget(page);
      let moved = 0;
      let draggingAfter = 0;
      let controlsOff = 0;
      for (let k = 0; k < times; k++) {
        const before = await page.evaluate(() => window.__perf.drag.positions());
        await page.mouse.move(t.x, t.y);
        await page.waitForTimeout(condition === 'rest' ? 4000 : 50);
        await page.mouse.down();
        if (d) await page.waitForTimeout(d);
        await page.mouse.up();
        await page.waitForTimeout(100);
        const s = await page.evaluate(() => window.__perf.drag.state());
        if (s.isDragging) draggingAfter += 1;
        if (s.controlsEnabled === false) controlsOff += 1;
        for (let i = 1; i <= 5; i++) await page.mouse.move(t.x + 12 * i, t.y);
        await page.waitForTimeout(100);
        const after = await page.evaluate(() => window.__perf.drag.positions());
        if (Object.keys(after).some((id) => after[id].x !== before[id].x || after[id].z !== before[id].z)) moved += 1;
      }
      rows.push({ condition, delayMs: d, clicks: times, elementsMoved: moved, isDraggingAfter: draggingAfter, controlsOffAfter: controlsOff, puts: page.__puts.length });
      await page.close();
    }
  }
  return rows;
}

/** THE-837: the server answers 500 / does not answer. Element back at the start, toast, no undo step. */
export async function failure(context, base) {
  const out = [];
  for (const answer of [500, 'abort']) {
    const page = await openPage(context, base, '', { answer });
    const t = await pickTarget(page);
    const start = (await page.evaluate(() => window.__perf.drag.positions()))[t.id];
    const before = await page.evaluate(() => window.__perf.drag.state());
    await page.mouse.move(t.x, t.y);
    await page.mouse.down();
    await page.waitForTimeout(150);
    for (let i = 1; i <= 10; i++) await page.mouse.move(t.x + 10 * i, t.y);
    await page.mouse.up();
    await page.waitForTimeout(800);
    const end = (await page.evaluate(() => window.__perf.drag.positions()))[t.id];
    const after = await page.evaluate(() => window.__perf.drag.state());
    const toast = await page.evaluate(() => document.body.innerText.includes('Position not saved'));
    out.push({ answer, puts: page.__puts.length, backAtStart: end.x === start.x && end.z === start.z, toast, historyDelta: after.historyLength - before.historyLength });
    await page.close();
  }
  // Control: a successful save shows no toast.
  const page = await openPage(context, base, '');
  const t = await pickTarget(page);
  await page.mouse.move(t.x, t.y);
  await page.mouse.down();
  await page.waitForTimeout(150);
  for (let i = 1; i <= 10; i++) await page.mouse.move(t.x + 10 * i, t.y);
  await page.mouse.up();
  await page.waitForTimeout(800);
  out.push({ answer: 200, puts: page.__puts.length, toast: await page.evaluate(() => document.body.innerText.includes('Position not saved')) });
  await page.close();
  return out;
}

/** THE-814/815/816: flattest camera at the height of the business layer; grab at the edge, move 1–2 px, then sweep to the horizon. */
export async function flat(context, base) {
  const out = [];
  for (const distance of [20, 45, 53.5, 60, 120]) {
    const page = await openPage(context, base, '');
    // Business elements, front corner first: the camera looks from +x/+z, nothing stands in front.
    const business = await page.evaluate(() => {
      const els = window.__perf.drag.positions();
      return Object.keys(els)
        .filter((k) => els[k].y === 8)
        .map((id) => ({ id, p: els[id] }))
        .sort((a, b) => b.p.x + b.p.z - (a.p.x + a.p.z));
    });
    let el = null;
    let t = null;
    for (const candidate of business.slice(0, 6)) {
      await page.evaluate(({ p, d }) => window.__perf.drag.flatCamera(p, d), { p: candidate.p, d: distance });
      await page.waitForTimeout(400);
      t = (await page.evaluate(() => window.__perf.drag.targets())).find((c) => c.id === candidate.id) ?? null;
      if (t) {
        el = candidate;
        break;
      }
    }
    if (!el) {
      out.push({ distance, pressable: false });
      await page.close();
      continue;
    }
    // Grab off-centre: 90 % of the way to the screen point of the mesh edge (+0.4 in y).
    const edge = await page.evaluate((p) => window.__perf.drag.screenOf({ x: p.x, y: p.y + 0.4, z: p.z }), el.p);
    const gx = t.x + (edge.x - t.x) * 0.9;
    const gy = t.y + (edge.y - t.y) * 0.9;
    await page.evaluate((id) => window.__perf.drag.track(id), el.id);
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    await page.waitForTimeout(150);
    // Past the 3 px threshold, then single pixels: the largest change of one event.
    let prev = el.p;
    let maxEventMove = 0;
    for (const [dx, dy] of [[3, 0], [4, 0], [5, 0], [5, 1], [5, 2], [6, 2]]) {
      await page.mouse.move(gx + dx, gy + dy);
      await page.waitForTimeout(30);
      const s = await page.evaluate(() => window.__perf.drag.shown());
      if (s) {
        maxEventMove = Math.max(maxEventMove, Math.hypot(s.x - prev.x, s.z - prev.z));
        prev = s;
      }
    }
    // Sweep up past the horizon and to the left.
    for (let i = 1; i <= 15; i++) await page.mouse.move(gx - 40 * i, gy - 60 * i);
    await page.mouse.up();
    await page.waitForTimeout(400);
    const end = (await page.evaluate(() => window.__perf.drag.positions()))[el.id];
    out.push({
      distance,
      element: el.id,
      start: el.p,
      maxEventMove: Number(maxEventMove.toFixed(2)),
      end,
      endDistanceFromStart: Number(Math.hypot(end.x - el.p.x, end.z - el.p.z).toFixed(1)),
      puts: page.__puts.length,
    });
    await page.close();
  }
  return out;
}
```

- [ ] **Step 3: Modus `drag` in `run-perf.mjs`**

In `packages/client/perf/run-perf.mjs` die Kopfzeile ersetzen:

```js
// Usage (from packages/client): node perf/run-perf.mjs <table|matrix|behaviour|shot> [--query "n=8&risk=0.1"] [--out file] [--port 3077]
```

durch:

```js
// Usage (from packages/client): node perf/run-perf.mjs <table|matrix|behaviour|shot|drag> [--query "n=8&risk=0.1"] [--probe steps|click|stuck|failure|flat] [--out file] [--port 3077]
```

Nach `import './ensure-shared.mjs';` einfügen:

```js
import * as dragProbes from './drag-probes.mjs';
```

Den letzten `else`-Zweig

```js
  } else {
    throw new Error(`unknown mode "${mode}" (use table, matrix, behaviour or shot)`);
```

ersetzen durch:

```js
  } else if (mode === 'drag') {
    // THE-813 / THE-832. Each probe uses a fresh browser context (the steps probe adds an init script).
    const probe = arg('probe');
    const run = async (name, fn) => {
      if (probe && probe !== name) return;
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: DEVICE_SCALE_FACTOR });
      try {
        console.log(JSON.stringify({ probe: name, result: await fn(ctx) }, null, 2));
      } finally {
        await ctx.close();
      }
    };
    const queries = arg('query') !== undefined ? [arg('query')] : ['', 'n=8'];
    for (const q of queries) await run('steps', (ctx) => dragProbes.steps(ctx, base, q));
    await run('click', (ctx) => dragProbes.click(ctx, base));
    await run('failure', (ctx) => dragProbes.failure(ctx, base));
    await run('flat', (ctx) => dragProbes.flat(ctx, base));
    await run('stuck', (ctx) => dragProbes.stuck(ctx, base));
  } else {
    throw new Error(`unknown mode "${mode}" (use table, matrix, behaviour, shot or drag)`);
```

- [ ] **Step 4: `PerfApp.tsx`**

Nach `import { MemoryRouter } from 'react-router-dom';` einfügen:

```tsx
import { Toaster } from 'react-hot-toast';
```

Nach `import * as measure from './measure';` einfügen:

```tsx
import * as drag from './dragProbe';
```

`export const perfApi = { ...measure, settings, ready: whenReady() };` ersetzen durch:

```tsx
export const perfApi = { ...measure, drag, settings, ready: whenReady() };
```

Direkt nach dem schließenden `</div>` des Blocks mit `<Scene renderOverrides={params.overrides} />` einfügen:

```tsx
      {/* The drag probes read the "Position not saved" toast (THE-837). */}
      <Toaster position="top-center" />
```

- [ ] **Step 5: README**

Ans Ende von `packages/client/perf/README.md` anhängen:

````markdown
## Drag probes (THE-813 / THE-832)

```bash
npm --prefix packages/client run perf:measure -- drag            # all probes, about 10 minutes
npm --prefix packages/client run perf:measure -- drag --probe steps --query "n=8"
```

Real (trusted) Playwright mouse, no server: the probe sets the project id `perf` and answers every request under `/projects/perf/` itself, so it can count the PUTs of a gesture.

| Probe | What it shows |
|---|---|
| `steps` | one gesture of 20 moves: `stepMs` (pointermove until React has finished, minus the frame drawn in between), PUTs during and after the gesture, NodeObject3D renders of other elements (React DevTools hook), stored vs. shown position, undo steps, camera moved |
| `click` | 5 clicks without a move: PUTs and undo steps |
| `failure` | the server answers 500 / does not answer / answers 200: element back at the start, toast "Position not saved", undo steps |
| `flat` | flattest camera (polar π/2.1) at D 20–120: largest move of one event after grabbing at the mesh edge, end position after a sweep past the horizon |
| `stuck` | 80 clicks with 0/1/2/4 ms between press and release, awake and at rest, then 5 moves without a button: elements moved, `isDragging`, controls off |

`stepMs` before THE-832 was a store write per move; the probe measures the same span (input until React is done) on whatever path the scene takes, so before and after are comparable. Chrome delivers mouse moves right before the next frame; the frame is subtracted.
````

- [ ] **Step 6: Typen**

```bash
cd <worktree>/packages/client && npx tsc --noEmit -p . ; echo "tsc exit=$?"
```

Expected: `tsc exit=0`.

- [ ] **Step 7: Vorher messen (der unveränderte Zieh-Code)**

```bash
mkdir -p <worktree>/docs/evals/the832
cd <worktree>/packages/client && npm run perf:measure -- drag 2>&1 | tee <worktree>/docs/evals/the832/drag-before.log | grep -E '"probe"|devtoolsHook|stepMs|putsDuring|putsTotal|renderedOthers|historyDelta|cameraMoved|backAtStart|toast|maxEventMove|elementsMoved|isDraggingAfter|controlsOffAfter|pageErrors'
```

Dauer etwa 10 Minuten (die Ruhe-Klicks warten je 4 s). Werte, die über mehrere Zeilen gehen (`storedAfterRelease`, `shownAtLastMove`, `end`), in der ganzen Datei `docs/evals/the832/drag-before.log` nachlesen. Expected — der Vorher-Stand zeigt jeden Fehler (Probelauf an 79d5d92, Apple M4 Max):

| Probe | Vorher (Probelauf) |
|---|---|
| `steps` 75 / 600: `stepMs` | 6,4 / 31 ms |
| `steps`: `PUT`s während der Geste | 20 (je Bewegung einer) |
| `steps`: andere `NodeObject3D` gerendert | 74 / 599 (alle) |
| `click`: Rückgängig-Schritte nach 5 Klicks | 5 |
| `failure` 500 / Abbruch: zurück am Start, Meldung | nein, nein |
| `steps`: `devtoolsHook` | `true` (sonst zählt der Render-Zähler nichts und meldet still 0) |
| `flat`: `maxEventMove` bei D 20 / 45 / 53,5 / 60 / 120 | 2,5 / 16,3 / 53,0 / 174,0 / 9,6 |
| `flat`: `end` | bis (46,5; 8; 34,5), außerhalb der Ebene |
| `stuck`: Klicks, nach denen sich ein Element bewegt | 70 von 80 |
| `stuck`: danach `isDragging` / Kamera aus | 41 / 41 |

Weicht ein Wert grob ab (z. B. `putsDuringGesture` 0 vorher oder `devtoolsHook` false), stimmt die Probe nicht: Stopp und Befund an den Orchestrator.

- [ ] **Step 8: Messprotokoll anlegen**

`docs/evals/the832/messung.md` anlegen mit: Datum, Rechner (`renderer` aus `npm run perf:measure -- table --query ""`, erste Zeile auf stderr), Fenster 1728 × 1000 bei Pixelverhältnis 2, Stand (`git -C <worktree> log -1 --format=%h`), und der Tabelle aus Step 7 unter der Überschrift „Vorher“ (alle Probewerte als JSON-Auszug darunter). Die Abschnitte „Nachher“ und „Ergebnis“ als leere Überschriften anlegen; Task 12 füllt sie.

```bash
grep -E "^## (Vorher|Nachher|Ergebnis)" <worktree>/docs/evals/the832/messung.md
```

Expected: drei Zeilen.

- [ ] **Step 9: Commit**

```bash
cd <worktree> && git add packages/client/src/perf/dragProbe.ts packages/client/perf/drag-probes.mjs packages/client/perf/run-perf.mjs packages/client/src/perf/PerfApp.tsx packages/client/perf/README.md docs/evals/the832/messung.md docs/evals/the832/drag-before.log
git commit -m "test(perf): drag probes for writes, renders, stuck clicks and flat camera (THE-833, THE-835, THE-853)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```


---

## Chunk 2: Reine Funktionen — Zaun, Geometrie, Zurückholen (THE-814, THE-815, THE-816, THE-817)

Alles in diesem Chunk ist ohne React, ohne Store, ohne Browser testbar. Die Grenzwerte (E1–E3) stehen als exportierte Konstanten oben in den Dateien.

### Task 2: Zaun je Ebene und Workspace (THE-816)

**Files:**
- Create: `packages/client/src/components/3d/drag/dragFence.test.ts`
- Create: `packages/client/src/components/3d/drag/dragFence.ts`

- [ ] **Step 1: Test schreiben**

`packages/client/src/components/3d/drag/dragFence.test.ts`:

```ts
/**
 * THE-816 — the fence of a layer: plane, other elements, outliers, workspace offset, NaN.
 * Run: cd packages/client && npx vitest run src/components/3d/drag/dragFence.test.ts
 */
import { describe, test, expect } from 'vitest';
import { clampToFence, gestureFence, isOutsideFence, layerFence, FENCE_MARGIN, PLANE_HALF, type FenceElement } from './dragFence';

const el = (id: string, x: number, z: number, layer = 'business', y = 8, workspaceId?: string): FenceElement => ({
  id,
  layer,
  workspaceId,
  position3D: { x, y, z },
});
const grid = (n: number, layer = 'business', y = 8, dx = 0, workspaceId?: string) =>
  Array.from({ length: n }, (_, i) => el(`${layer}-${i}`, dx + (i % 5) * 3 - 6, Math.floor(i / 5) * 3 - 6, layer, y, workspaceId));

describe('layerFence', () => {
  test('empty layer: the plane plus margin', () => {
    const me = el('me', 0, 0);
    expect(layerFence(me, [me], [])).toEqual({
      minX: -PLANE_HALF - FENCE_MARGIN, maxX: PLANE_HALF + FENCE_MARGIN, minZ: -PLANE_HALF - FENCE_MARGIN, maxZ: PLANE_HALF + FENCE_MARGIN,
    });
  });

  test('a layer wider than the plane widens the fence (legitimate large layer)', () => {
    const wide = [el('w1', -40, 0), el('w2', -20, 0), el('w3', 0, 0), el('w4', 20, 0), el('w5', 40, 0)];
    const me = el('me', 0, 3);
    const f = layerFence(me, [...wide, me], []);
    expect(f.minX).toBe(-40 - FENCE_MARGIN);
    expect(f.maxX).toBe(40 + FENCE_MARGIN);
  });

  test('an outlier of the layer does not widen the fence', () => {
    const layer = [...grid(10), el('outlier', -210, -213)];
    const me = el('me', 0, 0);
    const f = layerFence(me, [...layer, me], []);
    expect(f.minX).toBe(-PLANE_HALF - FENCE_MARGIN);
    expect(f.minZ).toBe(-PLANE_HALF - FENCE_MARGIN);
    expect(isOutsideFence({ x: -210, y: 8, z: -213 }, f)).toBe(true);
  });

  test('workspace offset: the plane of the workspace counts (x ≈ 160)', () => {
    const ws = [{ id: 'ws5', offsetX: 160 }];
    const layer = grid(10, 'business', 8, 160, 'ws5');
    const me = el('me', 162, 0, 'business', 8, 'ws5');
    const f = layerFence(me, [...layer, me], ws);
    expect(f.minX).toBe(160 - PLANE_HALF - FENCE_MARGIN);
    expect(f.maxX).toBe(160 + PLANE_HALF + FENCE_MARGIN);
    expect(isOutsideFence(me.position3D, f)).toBe(false);
  });

  test('workspace offset without a known workspace: the elements still define the fence (no pull to the origin)', () => {
    const layer = grid(10, 'business', 8, 160, 'ws-unknown');
    const me = el('me', 162, 0, 'business', 8, 'ws-unknown');
    const f = layerFence(me, [...layer, me], []);
    expect(isOutsideFence(me.position3D, f)).toBe(false);
    expect(clampToFence({ x: 165, y: 8, z: 2 }, f)).toEqual({ x: 165, y: 8, z: 2 });
  });

  test('other layers and other workspaces do not count', () => {
    const me = el('me', 0, 0);
    const f = layerFence(me, [me, el('app', 60, 0, 'application', 0), el('other-ws', 60, 0, 'business', 8, 'ws2')], []);
    expect(f.maxX).toBe(PLANE_HALF + FENCE_MARGIN);
  });

  test('NaN positions of other elements are ignored; a NaN position is outside', () => {
    const me = el('me', 0, 0);
    const f = layerFence(me, [me, el('nan', NaN, 0)], []);
    expect(f.maxX).toBe(PLANE_HALF + FENCE_MARGIN);
    expect(isOutsideFence({ x: NaN, y: 8, z: 0 }, f)).toBe(true);
  });
});

describe('gestureFence and clampToFence', () => {
  test('the gesture fence holds the start of an outlier: it can come back, not go further out', () => {
    const f = gestureFence({ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }, { x: -204, y: 8, z: -201 });
    expect(clampToFence({ x: -300, y: 8, z: -300 }, f)).toEqual({ x: -204, y: 8, z: -201 });
    expect(clampToFence({ x: -100, y: 8, z: -100 }, f)).toEqual({ x: -100, y: 8, z: -100 });
  });

  test('beyond the fence the element stops at the edge', () => {
    expect(clampToFence({ x: 50, y: 8, z: -50 }, { minX: -20, maxX: 20, minZ: -20, maxZ: 20 })).toEqual({ x: 20, y: 8, z: -20 });
  });
});
```

- [ ] **Step 2: Test läuft rot**

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/dragFence.test.ts 2>&1 | grep -E "Cannot find module|Test Files"
```

Expected: `Error: Cannot find module './dragFence' imported from …` und `Test Files  1 failed (1)`.

- [ ] **Step 3: Implementierung**

`packages/client/src/components/3d/drag/dragFence.ts`:

```ts
// The fence of a drag (THE-816): the area of its layer an element may be dragged to.
// Pure functions, no React, no store. The drag computes the fence once per gesture.
//
// Rule: the fence is the visible layer plane of the element's workspace, widened to the
// extent of the other elements of the same layer and workspace, plus FENCE_MARGIN.
// Elements far from the rest of their layer (outliers) do not widen it. The fence of one
// gesture also always holds the start position, so an outlier can be dragged back but
// not further out.

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface FenceElement {
  id: string;
  layer: string;
  workspaceId?: string;
  position3D: Point3;
}

export interface FenceWorkspace {
  id: string;
  offsetX: number;
}

export interface Fence {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Position grid of the scene, as before THE-813. */
export const GRID = 0.5;
/** Half the edge of a layer plane. LayerPlane.tsx draws 30 x 30 around (offsetX, y, 0). */
export const PLANE_HALF = 15;
/** Room beyond the plane and beyond the other elements. */
export const FENCE_MARGIN = 5;
/** An element counts as outlier when it is farther than this from the median of its layer (per axis) … */
export const OUTLIER_MIN_REACH = 30;
/** … and farther than this many robust standard deviations (1.4826 · MAD). */
export const OUTLIER_MADS = 3;
/** Hidden activities of the drill-down live at y <= -50 (see alignYToLayer); they are not part of a layer. */
const HIDDEN_Y = -50;

const finite = (p: Point3) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Values within the robust reach around their median. */
function inReach(values: number[]): (v: number) => boolean {
  if (values.length === 0) return () => false;
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med)));
  const reach = Math.max(OUTLIER_MIN_REACH, OUTLIER_MADS * 1.4826 * mad);
  return (v) => Math.abs(v - med) <= reach;
}

/** The other elements of the same layer and workspace that are not outliers. */
export function layerCore(element: FenceElement, elements: FenceElement[]): FenceElement[] {
  const ws = element.workspaceId ?? null;
  const others = elements.filter(
    (e) =>
      e.id !== element.id &&
      e.layer === element.layer &&
      (e.workspaceId ?? null) === ws &&
      e.position3D.y > HIDDEN_Y &&
      finite(e.position3D),
  );
  const okX = inReach(others.map((e) => e.position3D.x));
  const okZ = inReach(others.map((e) => e.position3D.z));
  return others.filter((e) => okX(e.position3D.x) && okZ(e.position3D.z));
}

/** Centre x of the plane the element belongs to (its workspace offset, else 0). */
export function planeCenterX(element: FenceElement, workspaces: FenceWorkspace[]): number {
  return workspaces.find((w) => w.id === element.workspaceId)?.offsetX ?? 0;
}

const down = (v: number) => Math.floor(v / GRID) * GRID;
const up = (v: number) => Math.ceil(v / GRID) * GRID;

/** The fence of the element's layer, without the element itself. Bounds lie on the grid. */
export function layerFence(element: FenceElement, elements: FenceElement[], workspaces: FenceWorkspace[]): Fence {
  const cx = planeCenterX(element, workspaces);
  let minX = cx - PLANE_HALF;
  let maxX = cx + PLANE_HALF;
  let minZ = -PLANE_HALF;
  let maxZ = PLANE_HALF;
  for (const e of layerCore(element, elements)) {
    minX = Math.min(minX, e.position3D.x);
    maxX = Math.max(maxX, e.position3D.x);
    minZ = Math.min(minZ, e.position3D.z);
    maxZ = Math.max(maxZ, e.position3D.z);
  }
  return {
    minX: down(minX - FENCE_MARGIN),
    maxX: up(maxX + FENCE_MARGIN),
    minZ: down(minZ - FENCE_MARGIN),
    maxZ: up(maxZ + FENCE_MARGIN),
  };
}

/** True when the position lies outside the fence (or is not a number). */
export function isOutsideFence(p: Point3, f: Fence): boolean {
  if (!finite(p)) return true;
  return p.x < f.minX || p.x > f.maxX || p.z < f.minZ || p.z > f.maxZ;
}

/** The fence of one gesture: the layer fence, widened so it holds the start position. */
export function gestureFence(f: Fence, start: Point3): Fence {
  if (!finite(start)) return f;
  return {
    minX: Math.min(f.minX, down(start.x)),
    maxX: Math.max(f.maxX, up(start.x)),
    minZ: Math.min(f.minZ, down(start.z)),
    maxZ: Math.max(f.maxZ, up(start.z)),
  };
}

/** Clamps x/z into the fence; y stays. */
export function clampToFence(p: Point3, f: Fence): Point3 {
  return {
    x: Math.min(f.maxX, Math.max(f.minX, p.x)),
    y: p.y,
    z: Math.min(f.maxZ, Math.max(f.minZ, p.z)),
  };
}
```

- [ ] **Step 4: Test läuft grün**

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/dragFence.test.ts 2>&1 | tail -5
```

Expected: `Tests  9 passed (9)`.

- [ ] **Step 5: Commit**

```bash
cd <worktree> && git add packages/client/src/components/3d/drag/dragFence.ts packages/client/src/components/3d/drag/dragFence.test.ts
git commit -m "feat(3d): fence of a layer for dragging, outliers do not widen it (THE-816)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 3: Geometrie einer Geste — Greif-Abstand, Mindestwinkel, Obergrenze (THE-814, THE-815)

Der Test übernimmt die Geometrie aus THE-813: FOV 60, Fenster 1728 × 1000, Kamera-Ziel y = 4, flachster erlaubter Polarwinkel π/2,1, D 5–400, alle Ebenen- und Unterebenen-Höhen von −12 bis 31, Greifen am Mesh-Rand (±0,4), acht Blickrichtungen (je Test jede zweite) und Elemente in der Mitte sowie bis 14 Einheiten daneben. Er enthält den Fall „Kamera genau auf Ebenenhöhe“ (D ≈ 53,5 für y = 8), der heute 53 Einheiten weit springt. Die zwei großen Tests laufen je 2–3 s und haben deshalb 30 s Zeitlimit.

**Files:**
- Create: `packages/client/src/components/3d/drag/dragGeometry.test.ts`
- Create: `packages/client/src/components/3d/drag/dragGeometry.ts`

- [ ] **Step 1: Test schreiben**

`packages/client/src/components/3d/drag/dragGeometry.test.ts`:

```ts
/**
 * THE-814 / THE-815 — drag geometry with the camera of THE-813: FOV 60, the flattest angle
 * OrbitControls allows (maxPolarAngle π/2.1), target y = 4, D 5–400, every layer height.
 * Run: cd packages/client && npx vitest run src/components/3d/drag/dragGeometry.test.ts
 */
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { beginFrame, stepPosition, MAX_EVENT_MOVE, MIN_RAY_ANGLE_DEG, GRID } from './dragGeometry';
import { gestureFence, isOutsideFence, type Fence } from './dragFence';

const W = 1728;
const H = 1000;
const TARGET = new THREE.Vector3(0, 4, 0);
const FLATTEST = Math.PI / 2.1;
// Layer planes and the sub-levels of motivation/strategy (togaf.constants.ts).
const LAYER_HEIGHTS = [-12, -8, -4, 0, 4, 8, 12, 13, 14.5, 16, 18.5, 21, 23.5, 26, 28.5, 31];
const DISTANCES = [5, 7, 10, 15, 20, 30, 45, 53, 60, 80, 120, 200, 300, 400];
const FENCE: Fence = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
// Camera around the target from several sides; elements at the target and off-centre on the plane.
const AZIMUTHS = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, -Math.PI / 4, -Math.PI / 2, (-3 * Math.PI) / 4];
const OFFSETS: Array<[number, number]> = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14], [10, -10], [-14, 12]];

function camera(distance: number, polar: number, azimuth = Math.PI / 4, target = TARGET): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
  cam.position.set(
    target.x + distance * Math.sin(polar) * Math.sin(azimuth),
    target.y + distance * Math.cos(polar),
    target.z + distance * Math.sin(polar) * Math.cos(azimuth),
  );
  cam.lookAt(target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
}

function screenOf(cam: THREE.Camera, p: THREE.Vector3): { x: number; y: number } {
  const v = p.clone().project(cam);
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
}

function rayAt(cam: THREE.Camera, x: number, y: number): THREE.Ray {
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1), cam);
  return rc.ray.clone();
}

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('drag geometry at the flattest camera (THE-813 repro)', () => {
  const edges = [
    [0.4, 0, 0], [-0.4, 0, 0], [0, 0.4, 0], [0, -0.4, 0], [0, 0, 0.4], [0, 0, -0.4],
  ] as const;

  test('grab at the mesh edge, move 1 px: no event moves the element more than MAX_EVENT_MOVE', () => {
    let gestures = 0;
    for (const D of DISTANCES) for (const azimuth of AZIMUTHS.filter((_, i) => i % 2 === 1)) for (const [ox, oz] of OFFSETS) {
      const cam = camera(D, FLATTEST, azimuth);
      for (const y of LAYER_HEIGHTS) {
        const element = { x: ox, y, z: oz };
        for (const [ex, ey, ez] of edges) {
          const grab = screenOf(cam, new THREE.Vector3(ox + ex, y + ey, oz + ez));
          const frame = beginFrame(rayAt(cam, grab.x, grab.y), element);
          if (!frame) continue; // no usable plane: the press does not drag at all
          gestures += 1;
          const fence = gestureFence(FENCE, element);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2]]) {
            const next = stepPosition(frame, rayAt(cam, grab.x + dx, grab.y + dy), element, fence);
            if (!next) continue;
            expect(dist(next, element), `D=${D} az=${azimuth} at ${ox},${oz} y=${y} edge=${ex},${ey},${ez} move=${dx},${dy}`).toBeLessThanOrEqual(MAX_EVENT_MOVE);
            expect(isOutsideFence(next, fence)).toBe(false);
            expect(next.y).toBe(y);
          }
        }
      }
    }
    expect(gestures).toBeGreaterThan((DISTANCES.length * AZIMUTHS.length * OFFSETS.length * LAYER_HEIGHTS.length) / 2);
  }, 30_000);

  test('a sweep over the whole screen never leaves the fence and never jumps', () => {
    // Every second azimuth and a coarser screen grid keep the sweep near one second.
    for (const D of DISTANCES) for (const azimuth of AZIMUTHS.filter((_, i) => i % 2 === 0)) for (const [ox, oz] of OFFSETS) {
      const cam = camera(D, FLATTEST, azimuth);
      for (const y of LAYER_HEIGHTS) {
        const element = { x: ox, y, z: oz };
        const grab = screenOf(cam, new THREE.Vector3(ox, y, oz));
        const frame = beginFrame(rayAt(cam, grab.x, grab.y), element);
        if (!frame) continue;
        const fence = gestureFence(FENCE, element);
        let last = element;
        for (let sy = 0; sy <= H; sy += 100) {
          for (let sx = 0; sx <= W; sx += 192) {
            const next = stepPosition(frame, rayAt(cam, sx, sy), last, fence);
            if (!next) continue;
            expect(isOutsideFence(next, fence), `D=${D} y=${y} at ${sx},${sy}`).toBe(false);
            expect(dist(next, last)).toBeLessThanOrEqual(MAX_EVENT_MOVE);
            last = next;
          }
        }
      }
    }
  }, 30_000);

  test('camera exactly at the height of the layer: the gesture drags sideways (upright plane)', () => {
    // Business plane y = 8 is seen edge-on at D ≈ 53.5 (4 + D · cos(π/2.1) = 8).
    const D = 4 / Math.cos(FLATTEST);
    const cam = camera(D, FLATTEST);
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0, 8.3, 0));
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element);
    expect(frame?.mode).toBe('lateral');
  });
});

describe('drag geometry at the standard camera (20, 15, 20)', () => {
  const cam = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
  cam.position.set(20, 15, 20);
  cam.lookAt(TARGET);
  cam.updateMatrixWorld();

  test('the element follows the pointer: displacement = displacement of the plane hit (grid 0.5)', () => {
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0.3, 8.2, 0)); // off-centre grab
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element)!;
    expect(frame.mode).toBe('plane');
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -8);
    const hit0 = rayAt(cam, grab.x, grab.y).intersectPlane(plane, new THREE.Vector3())!;
    let last = element;
    const fence = gestureFence(FENCE, element);
    for (let i = 1; i <= 10; i++) last = stepPosition(frame, rayAt(cam, grab.x + 10 * i, grab.y), last, fence) ?? last;
    const hit = rayAt(cam, grab.x + 100, grab.y).intersectPlane(plane, new THREE.Vector3())!;
    expect(Math.abs(last.x - (hit.x - hit0.x))).toBeLessThanOrEqual(GRID / 2);
    expect(Math.abs(last.z - (hit.z - hit0.z))).toBeLessThanOrEqual(GRID / 2);
  });

  test('the first event does not put the element onto the pointer (grab offset)', () => {
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0.4, 8.4, 0.4));
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element)!;
    const next = stepPosition(frame, rayAt(cam, grab.x + 1, grab.y), element, gestureFence(FENCE, element));
    expect(next === null || dist(next, element) <= GRID).toBe(true);
  });

  test('a far element of the plane is still dragged on the plane (ray steeper than the limit)', () => {
    const element = { x: -15, y: 8, z: -15 };
    const grab = screenOf(cam, new THREE.Vector3(-15, 8, -15));
    expect(beginFrame(rayAt(cam, grab.x, grab.y), element)?.mode).toBe('plane');
    expect(MIN_RAY_ANGLE_DEG).toBeLessThan(8); // that ray meets the plane at about 8°
  });

  test('a ray above the horizon gives no position', () => {
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0, 8, 0));
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element)!;
    expect(stepPosition(frame, rayAt(cam, grab.x, 0), element, gestureFence(FENCE, element))).toBeNull();
  });

  test('a ray of NaN gives no position (the element keeps the last valid one)', () => {
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0, 8, 0));
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element)!;
    const bad = new THREE.Ray(new THREE.Vector3(NaN, NaN, NaN), new THREE.Vector3(0, -1, 0));
    expect(stepPosition(frame, bad, element, gestureFence(FENCE, element))).toBeNull();
  });
});
```

- [ ] **Step 2: Test läuft rot**

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/dragGeometry.test.ts 2>&1 | grep -E "Cannot find module|Test Files"
```

Expected: `Error: Cannot find module './dragGeometry' imported from …` und `Test Files  1 failed (1)`.

- [ ] **Step 3: Implementierung**

`packages/client/src/components/3d/drag/dragGeometry.ts`:

```ts
// Geometry of one drag gesture (THE-814, THE-815). Pure functions on three.js rays.
//
// Why this exists: a drag used to put the element on the absolute point where the mouse
// ray meets the horizontal plane at the element's height. When the camera is nearly at
// that height, the ray meets the plane at a grazing angle: one pixel moved the element by
// 10–150 units and the first move jumped by up to 1,478 units (THE-813).
//
// Now: the grab offset keeps the distance between grab point and element; a ray flatter
// than MIN_RAY_ANGLE_DEG is ignored; one event moves the element by at most MAX_STEP
// (plus the grid); at a flat view the gesture drags sideways on an upright plane that
// faces the camera.
import * as THREE from 'three';
import { clampToFence, GRID, type Fence, type Point3 } from './dragFence';

export { GRID };

/** A ray flatter than this against the drag plane is not used. */
export const MIN_RAY_ANGLE_DEG = 5;
/** Largest move of one pointer event before the grid. With the grid: at most MAX_EVENT_MOVE. */
export const MAX_STEP = 2;
/** The fixed upper bound of one event (THE-814): MAX_STEP plus the grid rounding (≤ 0.354). */
export const MAX_EVENT_MOVE = MAX_STEP + GRID;
/** Pointer travel (px) before a press becomes a drag. Below it, the press is a click. */
export const DRAG_THRESHOLD_PX = 3;

const MIN_SIN = Math.sin((MIN_RAY_ANGLE_DEG * Math.PI) / 180);

/** plane = horizontal plane at the element's height; lateral = upright plane facing the camera. */
export type DragMode = 'plane' | 'lateral';

export interface DragFrame {
  mode: DragMode;
  plane: THREE.Plane;
  /** element − grab point, in x/z. */
  offset: { x: number; z: number };
}

export const snap = (v: number) => Math.round(v / GRID) * GRID;

const finite = (p: Point3) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

/** sin of the angle between ray and plane (0 = grazing, 1 = head-on). */
export function raySin(ray: THREE.Ray, plane: THREE.Plane): number {
  return Math.abs(ray.direction.clone().normalize().dot(plane.normal));
}

/** Where the ray meets the plane, if it does so steeply enough and in front of the camera. */
export function usableHit(ray: THREE.Ray, plane: THREE.Plane): THREE.Vector3 | null {
  if (raySin(ray, plane) < MIN_SIN) return null;
  const hit = ray.intersectPlane(plane, new THREE.Vector3());
  if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.z)) return null;
  return hit;
}

/**
 * The plane and grab offset of a new gesture, from the ray at the press.
 * Horizontal plane when the ray meets it steeply enough, else the upright plane through
 * the element that faces the camera. Null when neither gives a usable hit.
 */
export function beginFrame(ray: THREE.Ray, element: Point3): DragFrame | null {
  const center = new THREE.Vector3(element.x, element.y, element.z);
  const horizontal = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), center);
  const h = usableHit(ray, horizontal);
  if (h) return { mode: 'plane', plane: horizontal, offset: { x: element.x - h.x, z: element.z - h.z } };

  const toCamera = new THREE.Vector3(ray.origin.x - element.x, 0, ray.origin.z - element.z);
  if (toCamera.lengthSq() < 1e-9) return null;
  const upright = new THREE.Plane().setFromNormalAndCoplanarPoint(toCamera.normalize(), center);
  const v = usableHit(ray, upright);
  if (!v) return null;
  return { mode: 'lateral', plane: upright, offset: { x: element.x - v.x, z: element.z - v.z } };
}

/**
 * The next position of the element for this ray, or null when the event is not used
 * (grazing ray, no hit, not a number). y never changes. The result is on the grid, at most
 * MAX_EVENT_MOVE from `last`, and inside the fence.
 */
export function stepPosition(frame: DragFrame, ray: THREE.Ray, last: Point3, fence: Fence): Point3 | null {
  const hit = usableHit(ray, frame.plane);
  if (!hit) return null;
  let dx = hit.x + frame.offset.x - last.x;
  let dz = hit.z + frame.offset.z - last.z;
  const len = Math.hypot(dx, dz);
  if (len > MAX_STEP) {
    dx *= MAX_STEP / len;
    dz *= MAX_STEP / len;
  }
  const next = clampToFence({ x: snap(last.x + dx), y: last.y, z: snap(last.z + dz) }, fence);
  return finite(next) ? next : null;
}

export const samePosition = (a: Point3, b: Point3) => a.x === b.x && a.y === b.y && a.z === b.z;
```

- [ ] **Step 4: Test läuft grün**

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/dragGeometry.test.ts 2>&1 | tail -5
```

Expected: `Tests  8 passed (8)`.

- [ ] **Step 5: Gegenprobe — der Test fängt das alte Verfahren**

Prüfen, dass die Tests ohne die Wachen rot würden. Erst sichern:

```bash
cd <worktree>/packages/client/src/components/3d/drag && cp dragGeometry.ts /tmp/dragGeometry.keep.ts
```

Dann in `dragGeometry.ts` vorübergehend (a) in `usableHit` die Zeile `if (raySin(ray, plane) < MIN_SIN) return null;` auskommentieren, (b) in `stepPosition` den Block `if (len > MAX_STEP) { … }` auskommentieren, (c) in `beginFrame` die erste Rückgabe zu `if (h) return { mode: 'plane', plane: horizontal, offset: { x: 0, z: 0 } };` ändern.

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/dragGeometry.test.ts 2>&1 | grep -E "Tests "
cp /tmp/dragGeometry.keep.ts <worktree>/packages/client/src/components/3d/drag/dragGeometry.ts
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/dragGeometry.test.ts 2>&1 | grep -E "Tests "
```

Expected: erst `Tests  5 failed | 3 passed (8)` (Probelauf: Sprung über `MAX_EVENT_MOVE`, im Geometrie-Modell bis 130 Einheiten), nach dem Zurückkopieren `Tests  8 passed (8)`.

- [ ] **Step 6: Commit**

```bash
cd <worktree> && git add packages/client/src/components/3d/drag/dragGeometry.ts packages/client/src/components/3d/drag/dragGeometry.test.ts
git commit -m "feat(3d): drag geometry with grab offset, step bound and flat-view guard (THE-814, THE-815)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: Zurückholen — braucht es das, wohin (THE-817)

**Files:**
- Create: `packages/client/src/components/3d/drag/recallPosition.test.ts`
- Create: `packages/client/src/components/3d/drag/recallPosition.ts`

- [ ] **Step 1: Test schreiben**

`packages/client/src/components/3d/drag/recallPosition.test.ts`:

```ts
/**
 * THE-817 — "Bring back to layer": a free place in the core of the element's own layer.
 * Run: cd packages/client && npx vitest run src/components/3d/drag/recallPosition.test.ts
 */
import { describe, test, expect } from 'vitest';
import { isOutsideFence, layerFence, type FenceElement } from './dragFence';
import { needsRecall, recallPosition, RECALL_CLEARANCE } from './recallPosition';

const el = (id: string, x: number, z: number, layer = 'business', y = 8, workspaceId?: string): FenceElement => ({
  id,
  layer,
  workspaceId,
  position3D: { x, y, z },
});
const grid = (n: number, layer = 'business', y = 8, dx = 0, workspaceId?: string) =>
  Array.from({ length: n }, (_, i) => el(`${layer}-${i}`, dx + (i % 5) * 3 - 6, Math.floor(i / 5) * 3 - 6, layer, y, workspaceId));

describe('recallPosition (Bring back to layer)', () => {
  const layer = grid(15);
  const outliers = [el('o1', -210, -213), el('o2', -204, -201)];
  const all = [...layer, ...outliers, ...grid(8, 'application', 0)];

  test('the two local outliers land inside the fence, on their layer, without overlap', () => {
    const placed = [...all];
    for (const o of outliers) {
      expect(needsRecall(o, placed, [])).toBe(true);
      const p = recallPosition(o, placed, []);
      expect(p.y).toBe(8);
      expect(isOutsideFence(p, layerFence(o, placed, []))).toBe(false);
      for (const other of placed.filter((e) => e.id !== o.id && Math.abs(e.position3D.y - 8) < 1)) {
        expect(Math.hypot(other.position3D.x - p.x, other.position3D.z - p.z)).toBeGreaterThanOrEqual(RECALL_CLEARANCE);
      }
      const i = placed.findIndex((e) => e.id === o.id);
      placed[i] = { ...o, position3D: p };
      expect(needsRecall(placed[i], placed, [])).toBe(false);
    }
  });

  test('an element inside the fence does not need the action', () => {
    expect(needsRecall(layer[3], all, [])).toBe(false);
  });

  test('an empty layer: the place is the centre of its workspace plane', () => {
    const lone = el('lone', 300, 300, 'business', 8, 'ws5');
    expect(recallPosition(lone, [lone], [{ id: 'ws5', offsetX: 160 }])).toEqual({ x: 160, y: 8, z: 0 });
  });
});
```

- [ ] **Step 2: Test läuft rot**

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/recallPosition.test.ts 2>&1 | grep -E "Cannot find module|Test Files"
```

Expected: `Error: Cannot find module './recallPosition' imported from …` und `Test Files  1 failed (1)`.

- [ ] **Step 3: Implementierung**

`packages/client/src/components/3d/drag/recallPosition.ts`:

```ts
// "Bring back to layer" (THE-817): a free place on the element's own layer, in the core of
// the model. Pure function. The core is the median of the other elements of the layer
// (without outliers); with no other element it is the centre of the layer plane.
import {
  GRID,
  isOutsideFence,
  layerCore,
  layerFence,
  planeCenterX,
  type FenceElement,
  type FenceWorkspace,
  type Point3,
} from './dragFence';

/** Distance between candidate places. */
export const RECALL_SPACING = 2;
/**
 * No other element of the same height may be closer than this (x/z) to the new place. Enough for
 * the element meshes (box 1, sphere 1.2); policy tiles (2.5 × 1.4) are not scene elements and
 * never get the action.
 */
export const RECALL_CLEARANCE = 1.5;
/** Elements whose heights differ by less than this can overlap. Meshes are about 1 high. */
const SAME_HEIGHT = 1;
const MAX_RINGS = 40;

const snap = (v: number) => Math.round(v / GRID) * GRID;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** True when the element stands outside the fence of its layer: the action is offered. */
export function needsRecall(element: FenceElement, elements: FenceElement[], workspaces: FenceWorkspace[]): boolean {
  return isOutsideFence(element.position3D, layerFence(element, elements, workspaces));
}

/** The free place nearest to the core of the layer. y stays. */
export function recallPosition(element: FenceElement, elements: FenceElement[], workspaces: FenceWorkspace[]): Point3 {
  const core = layerCore(element, elements);
  const cx = core.length ? median(core.map((e) => e.position3D.x)) : planeCenterX(element, workspaces);
  const cz = core.length ? median(core.map((e) => e.position3D.z)) : 0;
  const fence = layerFence(element, elements, workspaces);
  const y = element.position3D.y;
  const blockers = elements.filter(
    (e) =>
      e.id !== element.id &&
      Number.isFinite(e.position3D.x) &&
      Number.isFinite(e.position3D.z) &&
      Math.abs(e.position3D.y - y) < SAME_HEIGHT,
  );
  const free = (x: number, z: number) =>
    !isOutsideFence({ x, y, z }, fence) &&
    blockers.every((b) => Math.hypot(b.position3D.x - x, b.position3D.z - z) >= RECALL_CLEARANCE);

  // Rings of candidates around the core, nearest first; within a ring by angle.
  for (let r = 0; r <= MAX_RINGS; r++) {
    const ring: Array<[number, number]> = [];
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        ring.push([snap(cx + i * RECALL_SPACING), snap(cz + j * RECALL_SPACING)]);
      }
    }
    ring.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz) || Math.atan2(a[1] - cz, a[0] - cx) - Math.atan2(b[1] - cz, b[0] - cx));
    const hit = ring.find(([x, z]) => free(x, z));
    if (hit) return { x: hit[0], y, z: hit[1] };
  }
  // A layer packed to the edge: the core itself (overlap is better than staying far away).
  return { x: snap(cx), y, z: snap(cz) };
}
```

- [ ] **Step 4: Test läuft grün**

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/recallPosition.test.ts 2>&1 | tail -5
```

Expected: `Tests  3 passed (3)`.

- [ ] **Step 5: Commit**

```bash
cd <worktree> && git add packages/client/src/components/3d/drag/recallPosition.ts packages/client/src/components/3d/drag/recallPosition.test.ts
git commit -m "feat(3d): free place in the core of a layer for bringing an element back (THE-817)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```


---

## Chunk 3: Geste, Vorschau, Store, Audit (THE-818, THE-833, THE-834, THE-836, THE-837, THE-853)

### Task 5: Die Geste und die Vorschau (THE-818, THE-833, THE-853)

`elementDrag.ts` kennt weder React noch Stores: Alles, was es braucht, bekommt es als `DragDeps`. Der Test ersetzt `window` durch ein `EventTarget` und prüft damit auch den Weg über die Listener (Release 0 ms nach dem Druck, `pointercancel`, `blur`, fremder Zeiger).

**Files:**
- Create: `packages/client/src/components/3d/drag/dragPreview.test.ts`
- Create: `packages/client/src/components/3d/drag/dragPreview.ts`
- Create: `packages/client/src/components/3d/drag/elementDrag.test.ts`
- Create: `packages/client/src/components/3d/drag/elementDrag.ts`

- [ ] **Step 1: Vorschau-Store, Test zuerst**

`packages/client/src/components/3d/drag/dragPreview.test.ts`:

```ts
/**
 * THE-835 — livePosition is the one answer to "where is this element right now?".
 * Run: cd packages/client && npx vitest run src/components/3d/drag/dragPreview.test.ts
 */
import { describe, test, expect, beforeEach } from 'vitest';
import { livePosition, useDragPreview } from './dragPreview';

const a = { id: 'a', position3D: { x: 1, y: 8, z: 2 } };
const b = { id: 'b', position3D: { x: 5, y: 0, z: 5 } };

beforeEach(() => useDragPreview.getState().clear());

describe('livePosition', () => {
  test('no gesture: the stored position (same object)', () => {
    expect(livePosition(a)).toBe(a.position3D);
  });

  test('the dragged element: the preview; any other element: its stored position', () => {
    useDragPreview.getState().show('a', { x: 3.5, y: 8, z: -1 });
    expect(livePosition(a)).toEqual({ x: 3.5, y: 8, z: -1 });
    expect(livePosition(b)).toBe(b.position3D);
  });

  test('after clear: the stored position again', () => {
    useDragPreview.getState().show('a', { x: 3.5, y: 8, z: -1 });
    useDragPreview.getState().clear();
    expect(livePosition(a)).toBe(a.position3D);
  });
});
```

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/dragPreview.test.ts 2>&1 | grep -E "Cannot find module|Test Files"
```

Expected: `Cannot find module './dragPreview'`, `Test Files  1 failed (1)`. Dann `packages/client/src/components/3d/drag/dragPreview.ts`:

```ts
// The preview position of the element that is being dragged (THE-835).
//
// During a gesture the position lives here, not in the architecture store: a store write
// per pointer move re-rendered every element (47.5 ms per step at 600 elements).
// livePosition() is the one answer to "where is this element right now?". Everything that
// draws an element's position (node, label, selection ring, connections, halos, connection
// preview) reads it through livePosition or useLivePosition.
import { create } from 'zustand';
import type { Point3 } from './dragFence';

export interface DragPreview {
  elementId: string | null;
  position: Point3 | null;
}

interface DragPreviewState extends DragPreview {
  show: (elementId: string, position: Point3) => void;
  clear: () => void;
}

export const useDragPreview = create<DragPreviewState>((set) => ({
  elementId: null,
  position: null,
  show: (elementId, position) => set({ elementId, position }),
  clear: () => set({ elementId: null, position: null }),
}));

/** The position to draw for an element: the preview while it is dragged, else its stored position. */
export function livePosition<P extends Point3>(
  element: { id: string; position3D: P },
  preview: DragPreview = useDragPreview.getState(),
): Point3 {
  return preview.elementId === element.id && preview.position ? preview.position : element.position3D;
}

/** livePosition as a hook. Re-renders only the component of the dragged element. */
export function useLivePosition(element: { id: string; position3D: Point3 }): Point3 {
  const position = useDragPreview((s) => (s.elementId === element.id ? s.position : null));
  return livePosition(element, { elementId: position ? element.id : null, position });
}
```

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/dragPreview.test.ts 2>&1 | grep -E "Tests "
```

Expected: `Tests  3 passed (3)`.

- [ ] **Step 2: Test der Geste schreiben**

`packages/client/src/components/3d/drag/elementDrag.test.ts`:

```ts
/**
 * THE-818 / THE-833 / THE-853 — the drag gesture: one per pointer, one write at release,
 * release and cancel always end it, nothing in React state.
 * Run: cd packages/client && npx vitest run src/components/3d/drag/elementDrag.test.ts
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { startGesture, endGesture, openGestureCount, draggedBy, cancelGesture, type DragDeps } from './elementDrag';
import type { Fence, Point3 } from './dragFence';

const W = 1728;
const H = 1000;
const FENCE: Fence = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
const cam = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
cam.position.set(20, 15, 20);
cam.lookAt(0, 4, 0);
cam.updateMatrixWorld();

const rayAt = (x: number, y: number) => {
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1), cam);
  return rc.ray.clone();
};
const screenOf = (p: Point3) => {
  const v = new THREE.Vector3(p.x, p.y, p.z).project(cam);
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
};
const pointer = (type: string, pointerId: number, clientX = 0, clientY = 0, extra: { buttons?: number } = {}) =>
  Object.assign(new Event(type), { pointerId, clientX, clientY, ...extra });

function makeDeps(events: EventTarget) {
  return {
    events,
    setControlsEnabled: vi.fn<(enabled: boolean) => void>(),
    setDragging: vi.fn<(dragging: boolean) => void>(),
    pauseSceneEvents: vi.fn<(paused: boolean) => void>(),
    showPreview: vi.fn<(elementId: string, position: Point3) => void>(),
    clearPreview: vi.fn<() => void>(),
    commit: vi.fn<(elementId: string, from: Point3, to: Point3) => void>(),
  } satisfies DragDeps;
}

let events: EventTarget;
let deps: ReturnType<typeof makeDeps>;

beforeEach(() => {
  events = new EventTarget();
  deps = makeDeps(events);
});
afterEach(() => {
  for (let id = 0; id < 5; id++) cancelGesture(id);
});

function press(elementId: string, start: Point3, pointerId = 1) {
  const s = screenOf(start);
  const ok = startGesture({ pointerId, elementId, start, fence: FENCE, clientX: s.x, clientY: s.y, rayAt }, deps);
  return { ok, ...s };
}

describe('one write per gesture (THE-833)', () => {
  test('press, 50 moves, release: commit exactly once, with the last preview position', () => {
    const start = { x: 0, y: 8, z: 0 };
    const p = press('a', start);
    for (let i = 1; i <= 50; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 4 * i, p.y));
    events.dispatchEvent(pointer('pointerup', 1, p.x + 200, p.y));
    expect(deps.commit).toHaveBeenCalledTimes(1);
    const [id, from, to] = deps.commit.mock.calls[0];
    expect(id).toBe('a');
    expect(from).toEqual(start);
    expect(to).toEqual(deps.showPreview.mock.calls.at(-1)![1]);
    expect(to).not.toEqual(start);
    expect(deps.clearPreview).toHaveBeenCalledTimes(1);
  });

  test('press and release without a move: no commit, no preview', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointerup', 1, p.x, p.y));
    expect(deps.commit).not.toHaveBeenCalled();
    expect(deps.showPreview).not.toHaveBeenCalled();
  });

  test('a 2 px jitter is a click, not a drag', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointermove', 1, p.x + 2, p.y));
    events.dispatchEvent(pointer('pointerup', 1, p.x + 2, p.y));
    expect(deps.showPreview).not.toHaveBeenCalled();
    expect(deps.commit).not.toHaveBeenCalled();
  });

  test('drag away and back to the start: no commit', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    for (let i = 1; i <= 10; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 10 * i, p.y));
    for (let i = 9; i >= 0; i--) events.dispatchEvent(pointer('pointermove', 1, p.x + 10 * i, p.y));
    events.dispatchEvent(pointer('pointerup', 1, p.x, p.y));
    expect(deps.showPreview).toHaveBeenCalled();
    expect(deps.commit).not.toHaveBeenCalled();
  });

  test('pointercancel: no commit, preview cleared, gesture closed', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointermove', 1, p.x + 40, p.y));
    events.dispatchEvent(pointer('pointercancel', 1));
    expect(deps.commit).not.toHaveBeenCalled();
    expect(deps.clearPreview).toHaveBeenCalledTimes(1);
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls).toEqual([[false], [true]]);
    expect(deps.setDragging.mock.calls).toEqual([[true], [false]]);
    expect(deps.pauseSceneEvents.mock.calls).toEqual([[true], [false]]);
  });

  test('focus loss (blur): same as cancel', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointermove', 1, p.x + 40, p.y));
    events.dispatchEvent(new Event('blur'));
    expect(deps.commit).not.toHaveBeenCalled();
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls).toEqual([[false], [true]]);
    expect(deps.setDragging.mock.calls).toEqual([[true], [false]]);
  });
});

describe('release ends every gesture (THE-853)', () => {
  test('release right after the press (0 ms): gesture closed, controls on, isDragging off', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointerup', 1, p.x, p.y));
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls).toEqual([[false], [true]]);
    expect(deps.setDragging.mock.calls).toEqual([[true], [false]]);
    // later moves without a button move nothing
    for (let i = 1; i <= 5; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 12 * i, p.y));
    expect(deps.showPreview).not.toHaveBeenCalled();
  });

  test('a missed release: the next move without a button ends the gesture and writes once', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    for (let i = 1; i <= 5; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 10 * i, p.y));
    events.dispatchEvent(pointer('pointermove', 1, p.x + 60, p.y, { buttons: 0 }));
    expect(openGestureCount()).toBe(0);
    expect(deps.commit).toHaveBeenCalledTimes(1);
    expect(deps.setControlsEnabled.mock.calls.at(-1)).toEqual([true]);
  });

  test('a commit that throws still gives the camera and the scene events back', () => {
    deps.commit.mockImplementation(() => {
      throw new Error('boom');
    });
    const p = press('a', { x: 0, y: 8, z: 0 });
    for (let i = 1; i <= 5; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 10 * i, p.y));
    expect(() => endGesture(1)).toThrow('boom');
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls.at(-1)).toEqual([true]);
    expect(deps.pauseSceneEvents.mock.calls.at(-1)).toEqual([false]);
  });

  test('events of another pointer do not end or move the gesture', () => {
    const p = press('a', { x: 0, y: 8, z: 0 }, 1);
    events.dispatchEvent(pointer('pointermove', 2, p.x + 40, p.y));
    events.dispatchEvent(pointer('pointerup', 2, p.x + 40, p.y));
    expect(openGestureCount()).toBe(1);
    expect(deps.showPreview).not.toHaveBeenCalled();
  });
});

describe('one gesture per pointer, its own plane (THE-818)', () => {
  test('two nodes pressed in the same pointer event: only the first drags, on its own height', () => {
    const first = press('high', { x: 0, y: 8, z: 0 });
    const second = press('low', { x: 0, y: 0, z: 0 });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(draggedBy(1)).toBe('high');
    for (let i = 1; i <= 5; i++) events.dispatchEvent(pointer('pointermove', 1, first.x + 10 * i, first.y));
    events.dispatchEvent(pointer('pointerup', 1));
    expect(deps.showPreview.mock.calls.every(([id, pos]) => id === 'high' && pos.y === 8)).toBe(true);
    expect(deps.commit).toHaveBeenCalledTimes(1);
    expect(deps.commit.mock.calls[0][0]).toBe('high');
  });

  test('after the release the next press of the same pointer drags again', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointerup', 1, p.x, p.y));
    expect(press('b', { x: 2, y: 0, z: 2 }).ok).toBe(true);
    expect(draggedBy(1)).toBe('b');
  });
});
```

- [ ] **Step 3: Test läuft rot**

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/elementDrag.test.ts 2>&1 | grep -E "Cannot find module|Test Files"
```

Expected: `Cannot find module './elementDrag'`, `Test Files  1 failed (1)`.

- [ ] **Step 4: Implementierung**

`packages/client/src/components/3d/drag/elementDrag.ts`:

```ts
// The drag gesture of a scene element (THE-813, THE-832). No React state.
//
// Rules:
// - All state of a gesture lives in one object here, keyed by pointer id. React state would
//   be read from an old closure: a pointerup that came before React committed
//   `dragging = true` used to leave the gesture open forever (THE-853).
// - At most one gesture per pointer (THE-818). Each gesture has its own plane.
// - The gesture listens on `events` (window in the app) from press to release, so release,
//   cancel and focus loss always end it, wherever the pointer is.
// - During the gesture nothing is written: the position goes to the preview. Release writes
//   once through `commit`, and only when the position changed (THE-833, THE-836).
import type * as THREE from 'three';
import { beginFrame, DRAG_THRESHOLD_PX, samePosition, stepPosition, type DragFrame } from './dragGeometry';
import { gestureFence, type Fence, type Point3 } from './dragFence';

export interface DragDeps {
  /** Where the gesture listens for pointermove/pointerup/pointercancel/blur (window in the app). */
  events: EventTarget;
  /** Switches the camera controls; called synchronously at press and at the end. */
  setControlsEnabled: (enabled: boolean) => void;
  /** Mirrors the gesture in the store flag `isDragging`. */
  setDragging: (dragging: boolean) => void;
  /**
   * Pauses the scene's own pointer events while the element moves. Otherwise every move
   * raycasts all elements for hover (cost grows with the model, THE-835).
   */
  pauseSceneEvents: (paused: boolean) => void;
  showPreview: (elementId: string, position: Point3) => void;
  clearPreview: () => void;
  /** The one write of a gesture. */
  commit: (elementId: string, from: Point3, to: Point3) => void;
}

export interface GestureStart {
  pointerId: number;
  elementId: string;
  /** Position of the element at the press (from the store). */
  start: Point3;
  /** Fence of the element's layer (layerFence). */
  fence: Fence;
  clientX: number;
  clientY: number;
  /** The mouse ray for a pointer position in client pixels. */
  rayAt: (clientX: number, clientY: number) => THREE.Ray;
}

interface Gesture {
  elementId: string;
  start: Point3;
  last: Point3;
  fence: Fence;
  frame: DragFrame;
  downX: number;
  downY: number;
  moved: boolean;
  rayAt: GestureStart['rayAt'];
  deps: DragDeps;
  detach: () => void;
}

const gestures = new Map<number, Gesture>();

type PointerLike = Event & { pointerId?: number; clientX?: number; clientY?: number; buttons?: number };

/** Starts a gesture. False when this pointer already drags or the press gives no usable plane. */
export function startGesture(s: GestureStart, deps: DragDeps): boolean {
  if (gestures.has(s.pointerId)) return false;
  const frame = beginFrame(s.rayAt(s.clientX, s.clientY), s.start);
  if (!frame) return false;

  const onMove = (e: Event) => {
    const p = e as PointerLike;
    if (p.pointerId !== s.pointerId) return;
    // A move without a pressed button means the release was missed: end the gesture there.
    if (p.buttons === 0) endGesture(s.pointerId);
    else moveGesture(s.pointerId, p.clientX ?? 0, p.clientY ?? 0);
  };
  const onUp = (e: Event) => {
    if ((e as PointerLike).pointerId === s.pointerId) endGesture(s.pointerId);
  };
  const onCancel = (e: Event) => {
    if ((e as PointerLike).pointerId === s.pointerId) cancelGesture(s.pointerId);
  };
  const onBlur = () => cancelGesture(s.pointerId);
  deps.events.addEventListener('pointermove', onMove, true);
  deps.events.addEventListener('pointerup', onUp, true);
  deps.events.addEventListener('pointercancel', onCancel, true);
  deps.events.addEventListener('blur', onBlur);
  const detach = () => {
    deps.events.removeEventListener('pointermove', onMove, true);
    deps.events.removeEventListener('pointerup', onUp, true);
    deps.events.removeEventListener('pointercancel', onCancel, true);
    deps.events.removeEventListener('blur', onBlur);
  };

  gestures.set(s.pointerId, {
    elementId: s.elementId,
    start: { ...s.start },
    last: { ...s.start },
    fence: gestureFence(s.fence, s.start),
    frame,
    downX: s.clientX,
    downY: s.clientY,
    moved: false,
    rayAt: s.rayAt,
    deps,
    detach,
  });
  deps.setControlsEnabled(false);
  deps.setDragging(true);
  return true;
}

export function moveGesture(pointerId: number, clientX: number, clientY: number): void {
  const g = gestures.get(pointerId);
  if (!g) return;
  if (!g.moved) {
    if (Math.hypot(clientX - g.downX, clientY - g.downY) < DRAG_THRESHOLD_PX) return;
    g.moved = true;
    g.deps.pauseSceneEvents(true);
  }
  const next = stepPosition(g.frame, g.rayAt(clientX, clientY), g.last, g.fence);
  if (!next || samePosition(next, g.last)) return;
  g.last = next;
  g.deps.showPreview(g.elementId, next);
}

function finish(pointerId: number, write: boolean): void {
  const g = gestures.get(pointerId);
  if (!g) return;
  gestures.delete(pointerId);
  g.detach();
  try {
    if (write && g.moved && !samePosition(g.last, g.start)) g.deps.commit(g.elementId, g.start, g.last);
  } finally {
    // Whatever commit does, the scene gets its events, the flag and the camera back.
    if (g.moved) {
      g.deps.clearPreview();
      g.deps.pauseSceneEvents(false);
    }
    g.deps.setDragging(false);
    g.deps.setControlsEnabled(true);
  }
}

/** Release: writes once when the position changed. */
export function endGesture(pointerId: number): void {
  finish(pointerId, true);
}

/** Cancel (pointercancel, focus loss): the element goes back, nothing is written. */
export function cancelGesture(pointerId: number): void {
  finish(pointerId, false);
}

/** Number of open gestures (tests and perf probes). */
export function openGestureCount(): number {
  return gestures.size;
}

/** The element a pointer drags, if any (tests and perf probes). */
export function draggedBy(pointerId: number): string | null {
  return gestures.get(pointerId)?.elementId ?? null;
}
```

- [ ] **Step 5: Test läuft grün, Typen**

```bash
cd <worktree>/packages/client && npx vitest run src/components/3d/drag/elementDrag.test.ts 2>&1 | tail -5
cd <worktree>/packages/client && npx tsc --noEmit -p . ; echo "tsc exit=$?"
```

Expected: `Tests  12 passed (12)`; `tsc exit=0` (die Testdatei liegt unter `src/` und wird mitgeprüft; `vi.fn<…>()` ist getypt).

- [ ] **Step 6: Commit**

```bash
cd <worktree> && git add packages/client/src/components/3d/drag/dragPreview.ts packages/client/src/components/3d/drag/dragPreview.test.ts packages/client/src/components/3d/drag/elementDrag.ts packages/client/src/components/3d/drag/elementDrag.test.ts
git commit -m "feat(3d): drag gesture outside React state, one per pointer, one write at release (THE-818, THE-833, THE-853)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 6: `moveElement` und ein Rückgängig, das stimmt (THE-833, THE-836, THE-837)

Heute legt `pushHistory()` den Stand **vor** einer Änderung ab, aber `undo()` springt auf `history[historyIndex - 1]`: Das erste Rückgängig nach dem Laden tut nichts (`historyIndex <= 0`), jedes weitere springt einen Schritt zu weit zurück, und `redo()` erreicht den letzten Stand nie (er wird nirgends abgelegt). Bisher fiel das kaum auf, weil jeder Klick einen Schritt anlegte. Jetzt legen Klicks keinen Schritt mehr an (THE-836); deshalb wird das Rückgängig repariert (E7). Neue Regel: `history[0..historyIndex]` sind Stände vor Änderungen; das erste Rückgängig am neuesten Stand legt den aktuellen Stand ans Ende, damit Wiederholen zurückfindet.

**Files:**
- Create: `packages/client/src/stores/architectureStore.move.test.ts`
- Modify: `packages/client/src/stores/architectureStore.ts`

- [ ] **Step 1: Test schreiben**

`packages/client/src/stores/architectureStore.move.test.ts`:

```ts
/**
 * THE-833 / THE-836 / THE-837 — moveElement: one PUT, one undo step, revert + toast on failure.
 * Run: cd packages/client && npx vitest run src/stores/architectureStore.move.test.ts
 */
import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/api', () => ({
  architectureAPI: { updateElement: vi.fn(), createElement: vi.fn(), deleteElement: vi.fn() },
}));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

import toast from 'react-hot-toast';
import { architectureAPI } from '../services/api';
import { useArchitectureStore, type ArchitectureElement } from './architectureStore';

const update = vi.mocked(architectureAPI.updateElement);
const toastError = vi.mocked(toast.error);
const s = () => useArchitectureStore.getState();

const element = (id: string, x: number): ArchitectureElement =>
  ({
    id, type: 'process', name: id, description: '', layer: 'business', togafDomain: 'business',
    maturityLevel: 1, riskLevel: 'low', status: 'current', position3D: { x, y: 8, z: 0 }, metadata: {},
  }) as ArchitectureElement;
const pos = (id: string) => s().elements.find((e) => e.id === id)!.position3D;

beforeEach(() => {
  update.mockReset();
  update.mockResolvedValue({} as never);
  toastError.mockReset();
  s().clearProject();
  useArchitectureStore.setState({ projectId: 'p1', elements: [element('a', 0), element('b', 3)], connections: [] });
});

describe('moveElement', () => {
  test('one PUT with the end position and one undo step', async () => {
    const ok = await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: -2 });
    expect(ok).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith('p1', 'a', { position3D: { x: 4.5, y: 8, z: -2 } });
    expect(pos('a')).toEqual({ x: 4.5, y: 8, z: -2 });
    expect(s().history).toHaveLength(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  test('same start and end: no PUT, no undo step', async () => {
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 0, y: 8, z: 0 });
    expect(update).not.toHaveBeenCalled();
    expect(s().history).toHaveLength(0);
  });

  test('server answers 500: element back at the start, no undo step, toast', async () => {
    update.mockRejectedValue(Object.assign(new Error('Request failed with status code 500'), { response: { status: 500 } }));
    const ok = await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: -2 });
    expect(ok).toBe(false);
    expect(pos('a')).toEqual({ x: 0, y: 8, z: 0 });
    expect(s().history).toHaveLength(0);
    expect(s().canUndo).toBe(false);
    expect(toastError).toHaveBeenCalledWith('Position not saved', expect.anything());
  });

  test('no answer (network error): same result', async () => {
    update.mockRejectedValue(new Error('Network Error'));
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: -2 });
    expect(pos('a')).toEqual({ x: 0, y: 8, z: 0 });
    expect(s().history).toHaveLength(0);
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  test('a failed move keeps the undo step of an earlier move', async () => {
    await s().moveElement('b', { x: 3, y: 8, z: 0 }, { x: 6, y: 8, z: 0 });
    update.mockRejectedValue(new Error('Network Error'));
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: -2 });
    expect(s().history).toHaveLength(1);
    s().undo();
    expect(pos('b')).toEqual({ x: 3, y: 8, z: 0 });
    expect(pos('a')).toEqual({ x: 0, y: 8, z: 0 });
  });
});

describe('undo and redo after moves (THE-836)', () => {
  test('one undo after the first move puts the element back', async () => {
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: 0 });
    expect(s().canUndo).toBe(true);
    s().undo();
    expect(pos('a')).toEqual({ x: 0, y: 8, z: 0 });
    expect(s().canUndo).toBe(false);
  });

  test('two moves: undo goes back one move at a time, redo forward again', async () => {
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 2, y: 8, z: 0 });
    await s().moveElement('a', { x: 2, y: 8, z: 0 }, { x: 4, y: 8, z: 0 });
    s().undo();
    expect(pos('a').x).toBe(2);
    s().undo();
    expect(pos('a').x).toBe(0);
    s().redo();
    expect(pos('a').x).toBe(2);
    s().redo();
    expect(pos('a').x).toBe(4);
    expect(s().canRedo).toBe(false);
  });

  test('a new change after an undo drops the redo', async () => {
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 2, y: 8, z: 0 });
    s().undo();
    await s().moveElement('b', { x: 3, y: 8, z: 0 }, { x: 9, y: 8, z: 0 });
    expect(s().canRedo).toBe(false);
    s().undo();
    expect(pos('b').x).toBe(3);
    expect(pos('a').x).toBe(0);
  });
});
```

- [ ] **Step 2: Test läuft rot**

```bash
cd <worktree>/packages/client && npx vitest run src/stores/architectureStore.move.test.ts 2>&1 | grep -E "is not a function|Tests " | head -3
```

Expected: `TypeError: s(...).moveElement is not a function` und `Tests  8 failed (8)`.

- [ ] **Step 3: Import und Helfer**

In `packages/client/src/stores/architectureStore.ts` nach `import { create } from 'zustand';` einfügen:

```ts
import toast from 'react-hot-toast';
```

Nach dem Block `interface HistoryEntry { … }` (Z. 95–98) einfügen:

```ts

const snapshot = (elements: ArchitectureElement[], connections: Connection[]): HistoryEntry => ({
  elements: JSON.parse(JSON.stringify(elements)),
  connections: JSON.parse(JSON.stringify(connections)),
});

const samePosition = (a: Position3D, b: Position3D) => a.x === b.x && a.y === b.y && a.z === b.z;
```

- [ ] **Step 4: Schnittstelle**

Im `interface ArchitectureState` nach der Zeile `updateElement: (id: string, changes: Partial<ArchitectureElement>) => void;` einfügen:

```ts
  /**
   * Moves an element as one undo step and saves the position (THE-832): one PUT.
   * On failure the element goes back to `from`, the undo step is dropped and a toast says so.
   * Resolves true when saved (or when there is no project to save to).
   */
  moveElement: (id: string, from: Position3D, to: Position3D) => Promise<boolean>;
```

- [ ] **Step 5: `pushHistory`, `undo`, `redo` ersetzen**

Den ganzen Block von `pushHistory: () => {` bis zum Ende von `redo` (Z. 172–213):

```ts
  pushHistory: () => {
    const { elements, connections, history, historyIndex } = get();
    const entry: HistoryEntry = {
      elements: JSON.parse(JSON.stringify(elements)),
      connections: JSON.parse(JSON.stringify(connections)),
    };
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(entry);
    if (newHistory.length > MAX_HISTORY) newHistory.shift();
    set({
      history: newHistory,
      historyIndex: newHistory.length - 1,
      canUndo: true,
      canRedo: false,
    });
  },

  undo: () => {
    const { historyIndex, history } = get();
    if (historyIndex <= 0) return;
    const prev = history[historyIndex - 1];
    set({
      elements: JSON.parse(JSON.stringify(prev.elements)),
      connections: JSON.parse(JSON.stringify(prev.connections)),
      historyIndex: historyIndex - 1,
      canUndo: historyIndex - 1 > 0,
      canRedo: true,
    });
  },

  redo: () => {
    const { historyIndex, history } = get();
    if (historyIndex >= history.length - 1) return;
    const next = history[historyIndex + 1];
    set({
      elements: JSON.parse(JSON.stringify(next.elements)),
      connections: JSON.parse(JSON.stringify(next.connections)),
      historyIndex: historyIndex + 1,
      canUndo: true,
      canRedo: historyIndex + 1 < history.length - 1,
    });
  },
```

ersetzen durch:

```ts
  // history[0..historyIndex] are the states before the last changes; history[historyIndex + 1]
  // (only after an undo) is the state undo left, history[historyIndex + 2] the one redo returns to.
  pushHistory: () => {
    const { elements, connections, history, historyIndex } = get();
    const entry = snapshot(elements, connections);
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(entry);
    if (newHistory.length > MAX_HISTORY) newHistory.shift();
    set({
      history: newHistory,
      historyIndex: newHistory.length - 1,
      canUndo: true,
      canRedo: false,
    });
  },

  undo: () => {
    const { historyIndex, history, elements, connections } = get();
    if (historyIndex < 0) return;
    // At the newest step the present state is not in the list yet. Keep it, so redo can return.
    const list = historyIndex === history.length - 1 ? [...history, snapshot(elements, connections)] : history;
    const prev = list[historyIndex];
    set({
      elements: JSON.parse(JSON.stringify(prev.elements)),
      connections: JSON.parse(JSON.stringify(prev.connections)),
      history: list,
      historyIndex: historyIndex - 1,
      canUndo: historyIndex - 1 >= 0,
      canRedo: true,
    });
  },

  redo: () => {
    const { historyIndex, history } = get();
    const next = history[historyIndex + 2];
    if (!next) return;
    set({
      elements: JSON.parse(JSON.stringify(next.elements)),
      connections: JSON.parse(JSON.stringify(next.connections)),
      historyIndex: historyIndex + 1,
      canUndo: true,
      canRedo: historyIndex + 3 <= history.length - 1,
    });
  },
```

- [ ] **Step 6: `moveElement`**

Direkt vor `removeElement: (id) => {` (Z. 258) einfügen:

```ts
  moveElement: async (id, from, to) => {
    if (!get().elements.some((el) => el.id === id) || samePosition(from, to)) return true;
    get().pushHistory();
    const step = get().history[get().historyIndex];
    const place = (p: Position3D) =>
      set((state) => ({
        elements: state.elements.map((el) => (el.id === id ? { ...el, position3D: { ...p } } : el)),
      }));
    place(to);
    const projectId = get().projectId;
    if (!projectId) return true;
    try {
      await architectureAPI.updateElement(projectId, id, { position3D: to });
      return true;
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to save position:', err);
      // Back to the start, unless the element was changed again in the meantime.
      const now = get().elements.find((el) => el.id === id);
      if (now && samePosition(now.position3D, to)) place(from);
      set((state) => {
        const i = state.history.indexOf(step);
        if (i < 0) return {};
        const history = state.history.filter((_, k) => k !== i);
        const historyIndex = state.historyIndex >= i ? state.historyIndex - 1 : state.historyIndex;
        return { history, historyIndex, canUndo: historyIndex >= 0, canRedo: historyIndex + 2 <= history.length - 1 };
      });
      toast.error('Position not saved', { id: 'position-not-saved' });
      return false;
    }
  },
```

- [ ] **Step 7: Test grün, Typen, übrige Store-Tests**

```bash
cd <worktree>/packages/client && npx vitest run src/stores 2>&1 | tail -5
cd <worktree>/packages/client && npx tsc --noEmit -p . ; echo "tsc exit=$?"
```

Expected: alle Store-Tests grün, darunter `architectureStore.move.test.ts` mit `8 passed`; `tsc exit=0`.

- [ ] **Step 8: Commit**

```bash
cd <worktree> && git add packages/client/src/stores/architectureStore.ts packages/client/src/stores/architectureStore.move.test.ts
git commit -m "fix(store): moveElement writes once, reverts and tells on failure; undo and redo step correctly (THE-833, THE-836, THE-837)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 7: Audit-Eintrag nennt das Element (THE-834)

**Files:**
- Create: `packages/server/src/__tests__/audit.entityId.test.ts`
- Modify: `packages/server/src/middleware/audit.middleware.ts:24`

- [ ] **Step 1: Test schreiben**

`packages/server/src/__tests__/audit.entityId.test.ts`:

```ts
/**
 * THE-834 — the audit entry of an element change names the element (entityId).
 * Run: cd packages/server && npx jest src/__tests__/audit.entityId.test.ts --forceExit
 */
import express from 'express';
import request from 'supertest';

const auditCreate = jest.fn().mockResolvedValue({});
jest.mock('../models/AuditLog', () => ({ AuditLog: { create: (...a: unknown[]) => auditCreate(...a) } }));

import { audit } from '../middleware/audit.middleware';

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  (req as unknown as { user: { _id: string } }).user = { _id: 'user-1' };
  next();
});
const ok = (_req: express.Request, res: express.Response) => { res.json({ success: true }); };
app.put('/projects/:projectId/elements/:elementId', audit({ action: 'update_element', entityType: 'element', getAfter: (req) => req.body }), ok);
app.delete('/projects/:projectId/elements/:elementId', audit({ action: 'delete_element', entityType: 'element', riskLevel: 'high' }), ok);
app.delete('/projects/:projectId/legacy/:eid', audit({ action: 'legacy_eid', entityType: 'element' }), ok);
app.post('/projects/:projectId/translations/:connectionId', audit({ action: 'with_getter', entityType: 'connection', getEntityId: (req) => `got-${req.params.connectionId}` }), ok);
app.delete('/projects/:projectId/connections/:connectionId', audit({ action: 'delete_connection', entityType: 'connection' }), ok);

beforeEach(() => auditCreate.mockClear());

test('PUT element: entityId is the element id, after holds the end position', async () => {
  const res = await request(app).put('/projects/p1/elements/el-42').send({ position3D: { x: 4.5, y: 8, z: -2 } });
  expect(res.status).toBe(200);
  expect(auditCreate).toHaveBeenCalledTimes(1);
  expect(auditCreate.mock.calls[0][0]).toMatchObject({
    action: 'update_element', projectId: 'p1', entityId: 'el-42', after: { position3D: { x: 4.5, y: 8, z: -2 } },
  });
});

test('DELETE element: entityId is the element id', async () => {
  await request(app).delete('/projects/p1/elements/el-43');
  expect(auditCreate.mock.calls[0][0]).toMatchObject({ action: 'delete_element', entityId: 'el-43' });
});

// The last value pins today's behaviour of :connectionId (empty entityId, a separate finding, not
// THE-834). Fixing that finding changes this expectation on purpose.
test('other routes keep their entityId: :eid fallback, getEntityId wins, :connectionId stays empty', async () => {
  await request(app).delete('/projects/p1/legacy/e-1');
  await request(app).post('/projects/p1/translations/c-1');
  await request(app).delete('/projects/p1/connections/c-2');
  expect(auditCreate.mock.calls.map((c) => c[0].entityId)).toEqual(['e-1', 'got-c-1', '']);
});
```

- [ ] **Step 2: Test läuft rot**

```bash
cd <worktree>/packages/server && npx jest src/__tests__/audit.entityId.test.ts --forceExit 2>&1 | grep -E "✓|✕|Tests:"
```

Expected (Probelauf): `✕ PUT element …`, `✕ DELETE element …`, `✓ other routes keep their entityId …`; `Tests: 2 failed, 1 passed, 3 total`.

- [ ] **Step 3: Implementierung**

In `packages/server/src/middleware/audit.middleware.ts` die Zeile

```ts
          entityId: options.getEntityId?.(req) || req.params.eid || req.params.cid || '',
```

ersetzen durch:

```ts
          // Element routes name their parameter :elementId (THE-834); without it update_element
          // and delete_element were written with an empty entityId.
          entityId: options.getEntityId?.(req) || req.params.elementId || req.params.eid || req.params.cid || '',
```

- [ ] **Step 4: Grün, Gegenprobe, Typen**

```bash
cd <worktree>/packages/server && npx jest src/__tests__/audit.entityId.test.ts src/__tests__/workspace.delete.test.ts --forceExit 2>&1 | grep -E "Tests:|Suites:"
cd <worktree>/packages/server && npx tsc --noEmit ; echo "server tsc exit=$?"
cd <worktree>/packages/server/src/routes && grep -n -B4 "audit({" *.ts | grep -o "'/[^']*:elementId[^']*'" | sort | uniq -c
```

Expected: `Test Suites: 2 passed`, `Tests: 9 passed`; `server tsc exit=0`. Der letzte Befehl sucht jede Route mit `:elementId`, die `audit(...)` trägt: genau eine Zeile `2 '/:projectId/elements/:elementId'` (PUT `update_element`, DELETE `delete_element`). Keine andere auditierte Route bekommt durch die Änderung plötzlich eine `entityId`. Routen mit `:eid` oder `:cid` gibt es im Server nicht; die Gegenprobe läuft deshalb im Test mit einer eigenen Route `:eid`. `delete_connection` (`:connectionId`) behält seine leere `entityId` — eigener Befund, nicht in THE-834.

- [ ] **Step 5: Commit**

```bash
cd <worktree> && git add packages/server/src/middleware/audit.middleware.ts packages/server/src/__tests__/audit.entityId.test.ts
git commit -m "fix(audit): element entries carry the element id (THE-834)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```


---

## Chunk 4: Die Szene verdrahten und nachmessen (THE-813, THE-817, THE-835)

Diese Tasks sind nur im Browser beobachtbar; ihre Prüfung sind `tsc`, die ganze Suite und die Messproben aus Task 1 (Task 12). Die Änderungen an bestehenden Dateien kommen als Patch gegen `79d5d92`; `git apply` bricht ab, wenn der Stand nicht passt. Dann nicht von Hand anpassen, sondern Befund an den Orchestrator.

### Task 8: `NodeObject3D` nutzt die Geste (THE-813, THE-835, THE-853)

`pressElement` baut aus dem R3F-Ereignis den Druck: Position aus dem **Store** (nicht aus der Prop; Vorschlags-Elemente ohne Store-Eintrag werden nicht gezogen), Zaun der Ebene, eine Strahl-Funktion mit Kamera und Canvas-Rechteck vom Druck. Die Abhängigkeiten schalten OrbitControls synchron ab (Bibliotheks-Fakt 2) und setzen R3F-Ereignisse während der Bewegung aus (Fakt 3).

**Files:**
- Create: `packages/client/src/components/3d/drag/sceneDrag.ts`
- Modify: `packages/client/src/components/3d/NodeObject3D.tsx`

- [ ] **Step 1: Glue**

`packages/client/src/components/3d/drag/sceneDrag.ts`:

```ts
// Glue between the scene and the drag gesture: builds the press from an R3F pointer event
// and the dependencies from the R3F root and the stores. NodeObject3D calls pressElement.
import * as THREE from 'three';
import type { RootState, ThreeEvent } from '@react-three/fiber';
import { useArchitectureStore } from '../../../stores/architectureStore';
import { useWorkspaceStore } from '../../../stores/workspaceStore';
import { useDragPreview } from './dragPreview';
import { layerFence } from './dragFence';
import { startGesture, type DragDeps } from './elementDrag';

function depsFor(get: () => RootState): DragDeps {
  return {
    events: window,
    setControlsEnabled: (enabled) => {
      // Synchronous: OrbitControls listens on the same element after R3F, so it sees
      // `enabled = false` for this very press and never starts a rotation.
      const controls = get().controls as unknown as { enabled: boolean } | null;
      if (controls) controls.enabled = enabled;
    },
    setDragging: (dragging) => useArchitectureStore.getState().setDragging(dragging),
    pauseSceneEvents: (paused) => get().setEvents({ enabled: !paused }),
    showPreview: (id, position) => useDragPreview.getState().show(id, position),
    clearPreview: () => useDragPreview.getState().clear(),
    commit: (id, from, to) => {
      void useArchitectureStore.getState().moveElement(id, from, to);
    },
  };
}

/** Starts the drag of an element on a left press. True when a gesture started. */
export function pressElement(elementId: string, e: ThreeEvent<PointerEvent>, get: () => RootState): boolean {
  const state = get();
  const arch = useArchitectureStore.getState();
  const element = arch.elements.find((el) => el.id === elementId);
  if (!element) return false; // proposal overlays (remediation preview) are not in the store
  const rect = state.gl.domElement.getBoundingClientRect();
  const camera = state.camera;
  const raycaster = new THREE.Raycaster();
  const rayAt = (clientX: number, clientY: number) => {
    raycaster.setFromCamera(
      new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1),
      camera,
    );
    return raycaster.ray.clone();
  };
  return startGesture(
    {
      pointerId: e.pointerId,
      elementId,
      start: { ...element.position3D },
      fence: layerFence(element, arch.elements, useWorkspaceStore.getState().workspaces),
      clientX: e.nativeEvent.clientX,
      clientY: e.nativeEvent.clientY,
      rayAt,
    },
    depsFor(get),
  );
}
```

- [ ] **Step 2: `NodeObject3D.tsx` umstellen**

```bash
cd <worktree> && git apply <<'PATCH'
diff --git a/packages/client/src/components/3d/NodeObject3D.tsx b/packages/client/src/components/3d/NodeObject3D.tsx
index 3d96b8b..99f2663 100644
--- a/packages/client/src/components/3d/NodeObject3D.tsx
+++ b/packages/client/src/components/3d/NodeObject3D.tsx
@@ -13,6 +13,8 @@ import { computeRequirementCoverage } from '../../utils/coverageScore';
 import { getSensitivityColor } from './sensitivityColors';
 import { riskRingColor, RISK_RING_MATERIAL, RISK_RING_RADIUS, RISK_RING_TUBE } from './riskIndicator';
 import { isAssumption, HYPOTHESIS_OPACITY } from '../../utils/evidence';
+import { useDragPreview, useLivePosition } from './drag/dragPreview';
+import { pressElement } from './drag/sceneDrag';
 // Single source of truth — official ArchiMate layer palette (shared constants)
 import { LAYER_COLORS } from '@thearchitect/shared/src/constants/togaf.constants';
 
@@ -51,23 +53,20 @@ const HYPOTHESIS_COLOR = '#f59e0b';
 const HYPOTHESIS_DASHES = 12;
 const HYPOTHESIS_DASH_ARC = (Math.PI * 2) / HYPOTHESIS_DASHES / 2;
 
-const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
-const _intersection = new THREE.Vector3();
-
 export default function NodeObject3D({ element, salience = 1, labelForced = false }: NodeObject3DProps) {
   const meshRef = useRef<THREE.Mesh>(null);
   const [hovered, setHovered] = useState(false);
-  const [dragging, setDragging] = useState(false);
+  // During a drag the position comes from the preview (THE-835); the gesture itself lives
+  // in drag/elementDrag.ts, never in React state (THE-853).
+  const livePosition = useLivePosition(element);
+  const dragging = useDragPreview((s) => s.elementId === element.id);
 
   const selectedId = useArchitectureStore((s) => s.selectedElementId);
   const selectedIds = useArchitectureStore((s) => s.selectedElementIds);
   const inGroupSelection = useGroupModeStore((s) => s.active && s.selected.includes(element.id));
   const selectElement = useArchitectureStore((s) => s.selectElement);
   const toggleSelectElement = useArchitectureStore((s) => s.toggleSelectElement);
-  const updateElement = useArchitectureStore((s) => s.updateElement);
-  const pushHistory = useArchitectureStore((s) => s.pushHistory);
   const openContextMenu = useArchitectureStore((s) => s.openContextMenu);
-  const setDraggingStore = useArchitectureStore((s) => s.setDragging);
 
   const isSelected = selectedId === element.id || selectedIds.has(element.id) || inGroupSelection;
   const hypothesis = isAssumption(element);
@@ -186,10 +185,11 @@ export default function NodeObject3D({ element, salience = 1, labelForced = fals
   // Final position: X-Ray override > Default 3D position
   const finalPosition = useMemo((): [number, number, number] => {
     if (xrayPosition) return [xrayPosition.x, xrayPosition.y, xrayPosition.z];
-    return [element.position3D.x, element.position3D.y, element.position3D.z];
-  }, [xrayPosition, element.position3D]);
+    return [livePosition.x, livePosition.y, livePosition.z];
+  }, [xrayPosition, livePosition]);
 
-  const { raycaster, camera, gl } = useThree();
+  const gl = useThree((s) => s.gl);
+  const getRoot = useThree((s) => s.get);
 
   useFrame((state, delta) => {
     if (!meshRef.current) return;
@@ -305,43 +305,10 @@ export default function NodeObject3D({ element, salience = 1, labelForced = fals
   const handlePointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
     if (e.button !== 0) return;
     e.stopPropagation();
-    setDragging(true);
-    setDraggingStore(true);
-    pushHistory();
-    // Drag on the element's own layer plane
-    const dragY = element.position3D.y;
-    _dragPlane.set(new THREE.Vector3(0, 1, 0), -dragY);
-    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
-  }, [element.position3D.y, pushHistory, setDraggingStore]);
-
-  const handlePointerMove = useCallback((e: ThreeEvent<PointerEvent>) => {
-    if (!dragging) return;
-    e.stopPropagation();
-
-    const rect = gl.domElement.getBoundingClientRect();
-    const mouse = new THREE.Vector2(
-      ((e.nativeEvent.clientX - rect.left) / rect.width) * 2 - 1,
-      -((e.nativeEvent.clientY - rect.top) / rect.height) * 2 + 1
-    );
-    raycaster.setFromCamera(mouse, camera);
-
-    if (raycaster.ray.intersectPlane(_dragPlane, _intersection)) {
-      updateElement(element.id, {
-        position3D: {
-          x: Math.round(_intersection.x * 2) / 2,
-          y: element.position3D.y,
-          z: Math.round(_intersection.z * 2) / 2,
-        },
-      });
+    if (pressElement(element.id, e, getRoot)) {
+      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
     }
-  }, [dragging, camera, raycaster, gl.domElement, element.id, element.position3D.y, updateElement]);
-
-  const handlePointerUp = useCallback((e: ThreeEvent<PointerEvent>) => {
-    if (!dragging) return;
-    e.stopPropagation();
-    setDragging(false);
-    setDraggingStore(false);
-  }, [dragging, setDraggingStore]);
+  }, [element.id, getRoot]);
 
   const renderGeometry = () => {
     // Policy tiles: flat engraved cards on the motivation layer
@@ -412,8 +379,6 @@ export default function NodeObject3D({ element, salience = 1, labelForced = fals
         onDoubleClick={handleDoubleClick}
         onContextMenu={handleContextMenu}
         onPointerDown={isXRayActive ? undefined : handlePointerDown}
-        onPointerMove={isXRayActive ? undefined : handlePointerMove}
-        onPointerUp={isXRayActive ? undefined : handlePointerUp}
         onPointerOver={() => { setHovered(true); gl.domElement.style.cursor = isXRayActive ? 'default' : 'pointer'; }}
         onPointerOut={() => { setHovered(false); gl.domElement.style.cursor = 'auto'; }}
         castShadow
@@ -490,7 +455,7 @@ export default function NodeObject3D({ element, salience = 1, labelForced = fals
 
       {/* Label - in X-Ray only for critical path + hover/selection
           (color/size/glow already communicate the metric — labels would obscure connections) */}
-      {(hovered || isSelected || (isXRayActive && xrayData?.isCriticalPath) || (journeyActive && !isXRayActive && labelForced)) && (
+      {(hovered || isSelected || dragging || (isXRayActive && xrayData?.isCriticalPath) || (journeyActive && !isXRayActive && labelForced)) && (
         <Html
           position={isPolicyNode ? [0, 0.15, 0] : [0, 1.2, 0]}
           center
PATCH
```

Was der Patch tut: entfernt `_dragPlane`/`_intersection` (Modul-Ebene, THE-818), den React-State `dragging`, `handlePointerMove`/`handlePointerUp` und die Props `onPointerMove`/`onPointerUp`; `dragging` kommt aus dem Vorschau-Store; `finalPosition` liest `useLivePosition`; `handlePointerDown` ruft `pressElement` und setzt Pointer-Capture nur, wenn eine Geste begann.

- [ ] **Step 3: Label bleibt während des Ziehens sichtbar (im Patch enthalten)**

Während der Bewegung sind R3F-Ereignisse aus; `onPointerOut` setzt `hovered` dabei auf false. Der Patch nimmt deshalb `dragging` in die Bedingung des Labels auf. Prüfen:

```bash
grep -c "hovered || isSelected || dragging ||" <worktree>/packages/client/src/components/3d/NodeObject3D.tsx
```

Expected: `1`.

- [ ] **Step 4: Typen und Suite**

```bash
cd <worktree>/packages/client && npx tsc --noEmit -p . ; echo "tsc exit=$?"
cd <worktree>/packages/client && npx vitest run 2>&1 | tail -5
grep -n "_dragPlane\|useState(false);\|onPointerMove\|onPointerUp" <worktree>/packages/client/src/components/3d/NodeObject3D.tsx
```

Expected: `tsc exit=0`; Suite grün; `grep` zeigt nur `const [hovered, setHovered] = useState(false);`.

- [ ] **Step 5: Commit**

```bash
cd <worktree> && git add packages/client/src/components/3d/drag/sceneDrag.ts packages/client/src/components/3d/NodeObject3D.tsx
git commit -m "fix(3d): nodes drag through the gesture, position from the preview (THE-814, THE-818, THE-853)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 9: Beziehungen folgen der Vorschau, ruhende Linien rendern nicht (THE-835)

`ConnectionLines` abonniert nur noch die ID des gezogenen Elements (ändert sich zweimal je Geste). Die Linien des gezogenen Elements wandern für die Dauer der Geste in `DraggedLines`, das als einziges die Vorschau-Position abonniert. Ruhende Linien sind `memo` mit unveränderten Props und rendern deshalb weder je Schritt noch beim Start der Geste (Bibliotheks-Fakt 5); beim Loslassen einmal, weil das Store-Schreiben `elements` und damit die Salienz ändert. Die Darstellung je Linie (Farben, Breiten, X-Ray, Salienz, Partikel) ist unverändert aus der alten Schleife übernommen.

**Files:**
- Modify: `packages/client/src/components/3d/ConnectionLines.tsx` (ganze Datei)

- [ ] **Step 1: Datei ersetzen**

`packages/client/src/components/3d/ConnectionLines.tsx`:

```tsx
import { memo, useRef, useMemo } from 'react';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useArchitectureStore } from '../../stores/architectureStore';
import { useXRayStore } from '../../stores/xrayStore';
import { useStationSalience } from '../../hooks/useStationSalience';
import { livePosition, useDragPreview } from './drag/dragPreview';
import type { ArchitectureElement, Connection } from '../../stores/architectureStore';
import type { XRayElementData, XRayPosition, XRaySubView } from '../../stores/xrayStore';

const CONNECTION_COLORS: Record<string, string> = {
  depends_on: '#ef4444',
  connects_to: '#3b82f6',
  belongs_to: '#22c55e',
  implements: '#f97316',
  data_flow: '#06b6d4',
  triggers: '#eab308',
  uses: '#00ff41',
  produces: '#06b6d4',
  runs_on: '#00ff41',
  stored_in: '#3b82f6',
  integrates: '#f59e0b',
  orchestrated_by: '#ec4899',
  cross_architecture: '#fbbf24',
};

function FlowParticle({ curve, color, speed, offset }: {
  curve: THREE.QuadraticBezierCurve3;
  color: string;
  speed: number;
  offset: number;
}) {
  const ref = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!ref.current) return;
    const t = ((state.clock.elapsedTime * speed + offset) % 1);
    const point = curve.getPoint(t);
    ref.current.position.copy(point);
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.08, 8, 8]} />
      <meshBasicMaterial color={color} transparent opacity={0.9} />
    </mesh>
  );
}

function CrossArchitectureLine({ points, color, lineWidth, opacity }: {
  points: THREE.Vector3[];
  color: string;
  lineWidth: number;
  opacity: number;
}) {
  // Render every other segment for a dashed effect
  const segments: THREE.Vector3[][] = [];
  for (let i = 0; i < points.length - 1; i += 2) {
    const seg = [points[i]];
    if (i + 1 < points.length) seg.push(points[i + 1]);
    if (seg.length === 2) segments.push(seg);
  }

  return (
    <group>
      {segments.map((seg, i) => (
        <Line
          key={i}
          points={seg}
          color={color}
          lineWidth={lineWidth}
          transparent
          opacity={opacity}
        />
      ))}
    </group>
  );
}

interface LineContext {
  selectedConnectionId: string | null;
  selectedElementId: string | null;
  isXRayActive: boolean;
  xraySubView: XRaySubView;
  xrayElementData: Map<string, XRayElementData>;
  criticalPathSet: Set<string>;
  xrayPositions: Map<string, XRayPosition>;
  salience: ReturnType<typeof useStationSalience>;
}

type Point = { x: number; y: number; z: number };

export default function ConnectionLines() {
  const elements = useArchitectureStore((s) => s.elements);
  const connections = useArchitectureStore((s) => s.connections);
  const visibleLayers = useArchitectureStore((s) => s.visibleLayers);
  const selectedConnectionId = useArchitectureStore((s) => s.selectedConnectionId);
  const selectedElementId = useArchitectureStore((s) => s.selectedElementId);
  // Changes twice per gesture (start, end). The steps in between re-render only DraggedLines.
  const draggedId = useDragPreview((s) => s.elementId);

  const isXRayActive = useXRayStore((s) => s.isActive);
  const xraySubView = useXRayStore((s) => s.subView);
  const xrayElementData = useXRayStore((s) => s.elementData);
  const criticalPath = useXRayStore((s) => s.criticalPath);
  const xrayPositions = useXRayStore((s) => s.xrayPositions);

  const salience = useStationSalience();

  const criticalPathSet = useMemo(() => new Set(criticalPath), [criticalPath]);

  const elementMap = useMemo(() => {
    const map = new Map<string, (typeof elements)[0]>();
    for (const el of elements) map.set(el.id, el);
    return map;
  }, [elements]);

  // Build set of policy node IDs to filter their connections
  const policyNodeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const el of elements) {
      if (el.metadata?.isPolicyNode) ids.add(el.id);
    }
    return ids;
  }, [elements]);

  // Build set of activity node IDs (drill-down sub-processes hidden in main scene)
  const activityIds = useMemo(() => {
    const ids = new Set<string>();
    for (const el of elements) {
      if (el.metadata?.isActivity) ids.add(el.id);
    }
    return ids;
  }, [elements]);

  const visibleConnections = useMemo(() => {
    // Dedupe by connection.id — Neo4j has no unique constraint on Connection.id,
    // and EnvisionPanel.syncToExplorer can create same-id duplicates on repeated runs.
    // This also prevents two 3D-lines being rendered on top of each other.
    const seen = new Set<string>();
    return connections.filter((conn) => {
      if (seen.has(conn.id)) return false;
      seen.add(conn.id);
      const source = elementMap.get(conn.sourceId);
      const target = elementMap.get(conn.targetId);
      if (!source || !target) return false;
      // Filter out connections to/from policy nodes (INFLUENCES are internal plumbing)
      if (policyNodeIds.has(conn.sourceId) || policyNodeIds.has(conn.targetId)) return false;
      // Filter out connections to/from activities (only visible inside Activity-View)
      if (activityIds.has(conn.sourceId) || activityIds.has(conn.targetId)) return false;
      if (!visibleLayers.has(source.layer) || !visibleLayers.has(target.layer)) return false;
      return true;
    });
  }, [connections, elementMap, visibleLayers, policyNodeIds, activityIds]);

  const ctx = useMemo<LineContext>(
    () => ({ selectedConnectionId, selectedElementId, isXRayActive, xraySubView, xrayElementData, criticalPathSet, xrayPositions, salience }),
    [selectedConnectionId, selectedElementId, isXRayActive, xraySubView, xrayElementData, criticalPathSet, xrayPositions, salience],
  );

  // The connections of the dragged element move to DraggedLines for the gesture.
  const [resting, moving] = useMemo(() => {
    if (!draggedId) return [visibleConnections, [] as Connection[]];
    const still: Connection[] = [];
    const dragged: Connection[] = [];
    for (const c of visibleConnections) (c.sourceId === draggedId || c.targetId === draggedId ? dragged : still).push(c);
    return [still, dragged];
  }, [visibleConnections, draggedId]);

  return (
    <group>
      {resting.map((conn) => {
        const source = elementMap.get(conn.sourceId)!;
        const target = elementMap.get(conn.targetId)!;
        return <ConnectionLine key={conn.id} conn={conn} source={source} target={target} from={source.position3D} to={target.position3D} ctx={ctx} />;
      })}
      {moving.length > 0 && <DraggedLines connections={moving} elementMap={elementMap} ctx={ctx} />}
    </group>
  );
}

/** The connections of the dragged element. Re-renders on every drag step; nothing else does. */
function DraggedLines({ connections, elementMap, ctx }: {
  connections: Connection[];
  elementMap: Map<string, ArchitectureElement>;
  ctx: LineContext;
}) {
  const elementId = useDragPreview((s) => s.elementId);
  const position = useDragPreview((s) => s.position);
  const preview = { elementId, position };
  return (
    <>
      {connections.map((conn) => {
        const source = elementMap.get(conn.sourceId)!;
        const target = elementMap.get(conn.targetId)!;
        return (
          <ConnectionLine
            key={conn.id}
            conn={conn}
            source={source}
            target={target}
            from={livePosition(source, preview)}
            to={livePosition(target, preview)}
            ctx={ctx}
          />
        );
      })}
    </>
  );
}

// memo: a resting line keeps its props during a gesture and does not re-render.
const ConnectionLine = memo(function ConnectionLine({ conn, source, target, from, to, ctx }: {
  conn: Connection;
  source: ArchitectureElement;
  target: ArchitectureElement;
  from: Point;
  to: Point;
  ctx: LineContext;
}) {
  const { selectedConnectionId, selectedElementId, isXRayActive, xraySubView, xrayElementData, criticalPathSet, xrayPositions, salience } = ctx;
  const isSelected = selectedConnectionId === conn.id;
  const isHighlighted =
    selectedElementId === conn.sourceId || selectedElementId === conn.targetId;
  const connColor = CONNECTION_COLORS[conn.type] || '#4a5a4a';

  // Determine source/target positions based on mode
  let start: THREE.Vector3;
  let end: THREE.Vector3;

  if (isXRayActive && xraySubView !== 'simulation') {
    // Use X-Ray scale positions
    const srcPos = xrayPositions.get(source.id);
    const tgtPos = xrayPositions.get(target.id);
    start = srcPos
      ? new THREE.Vector3(srcPos.x, srcPos.y, srcPos.z)
      : new THREE.Vector3(from.x, from.y, from.z);
    end = tgtPos
      ? new THREE.Vector3(tgtPos.x, tgtPos.y, tgtPos.z)
      : new THREE.Vector3(to.x, to.y, to.z);
  } else {
    start = new THREE.Vector3(from.x, from.y, from.z);
    end = new THREE.Vector3(to.x, to.y, to.z);
  }

  const isCrossArchitecture = conn.type === 'cross_architecture';

  const mid = start.clone().lerp(end, 0.5);
  mid.y += isCrossArchitecture ? 4 : 1.5;

  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const points = curve.getPoints(32);

  // X-Ray mode: connections between high-risk elements are brighter and thicker
  let lineColor: string;
  let lineWidth: number;
  let opacity: number;
  let showParticles: boolean;

  if (isXRayActive && xraySubView === 'risk') {
    const sourceData = xrayElementData.get(source.id);
    const targetData = xrayElementData.get(target.id);
    const avgRisk = ((sourceData?.riskScore || 0) + (targetData?.riskScore || 0)) / 2;

    const isCriticalConn = criticalPathSet.has(source.id) && criticalPathSet.has(target.id);
    if (isCriticalConn) {
      lineColor = '#ffffff';
      lineWidth = 0.5;
      opacity = 0.1;
      showParticles = false;
    } else if (avgRisk >= 6) {
      lineColor = '#ef4444';
      lineWidth = 2.5;
      opacity = 0.6;
      showParticles = true;
    } else if (avgRisk >= 4) {
      lineColor = '#f97316';
      lineWidth = 1.5;
      opacity = 0.4;
      showParticles = false;
    } else {
      lineColor = '#1a2a1a';
      lineWidth = 0.8;
      opacity = 0.15;
      showParticles = false;
    }
  } else if (isXRayActive && xraySubView === 'cost') {
    const sourceData = xrayElementData.get(source.id);
    const targetData = xrayElementData.get(target.id);
    const avgCost = ((sourceData?.estimatedCost || 0) + (targetData?.estimatedCost || 0)) / 2;

    // Connections between expensive elements are highlighted
    if (avgCost >= 50000) {
      lineColor = '#ef4444';
      lineWidth = 2.5;
      opacity = 0.5;
      showParticles = true;
    } else if (avgCost >= 25000) {
      lineColor = '#f97316';
      lineWidth = 1.8;
      opacity = 0.35;
      showParticles = false;
    } else if (avgCost >= 10000) {
      lineColor = '#3b82f6';
      lineWidth = 1.2;
      opacity = 0.25;
      showParticles = false;
    } else {
      lineColor = '#1a2a1a';
      lineWidth = 0.6;
      opacity = 0.1;
      showParticles = false;
    }

    // Connections involving optimization targets get green tint
    const hasOptimization = (sourceData?.optimizationPotential || 0) > 0
      || (targetData?.optimizationPotential || 0) > 0;
    if (hasOptimization) {
      lineColor = '#22c55e';
      opacity = Math.max(opacity, 0.3);
    }
  } else if (isCrossArchitecture) {
    lineColor = '#fbbf24';
    lineWidth = isSelected ? 3 : 2;
    opacity = isSelected ? 1 : 0.6;
    showParticles = true;
  } else {
    lineColor = isSelected ? '#ffffff' : isHighlighted ? connColor : '#4a5a4a';
    lineWidth = isSelected ? 3 : isHighlighted ? 2 : 1.5;
    opacity = isSelected ? 1 : isHighlighted ? 0.8 : 0.4;
    showParticles = isHighlighted || isSelected;
  }

  // Station-adaptive salience (THE-500): dim by the weaker endpoint. Skipped
  // under X-Ray, which already owns opacity. Inert in classic (map is all-1).
  if (!isXRayActive) {
    const edgeSalience = Math.min(salience.get(conn.sourceId) ?? 1, salience.get(conn.targetId) ?? 1);
    opacity = opacity * edgeSalience;
  }

  return (
    <group key={conn.id}>
      {isCrossArchitecture ? (
        <CrossArchitectureLine points={points} color={lineColor} lineWidth={lineWidth} opacity={opacity} />
      ) : (
        <Line
          points={points}
          color={lineColor}
          lineWidth={lineWidth}
          transparent
          opacity={opacity}
        />
      )}
      {showParticles && (
        <>
          <FlowParticle curve={curve} color={isXRayActive ? lineColor : connColor} speed={isCrossArchitecture ? 0.2 : isXRayActive ? 0.5 : 0.3} offset={0} />
          <FlowParticle curve={curve} color={isXRayActive ? lineColor : connColor} speed={isCrossArchitecture ? 0.2 : isXRayActive ? 0.5 : 0.3} offset={0.5} />
        </>
      )}
    </group>
  );
});
```

- [ ] **Step 2: Gegenprobe — Darstellung unverändert**

```bash
T=$(mktemp -d)
cd <worktree> && git diff -U0 origin/master -- packages/client/src/components/3d/ConnectionLines.tsx | grep "^-" | grep -v "^---" | sed 's/^-[[:space:]]*//' | sort -u > $T/old.txt
cd <worktree> && git diff -U0 origin/master -- packages/client/src/components/3d/ConnectionLines.tsx | grep "^+" | grep -v "^+++" | sed 's/^+[[:space:]]*//' | sort -u > $T/new.txt
comm -23 $T/old.txt $T/new.txt
```

Expected (Probelauf): genau sechs Zeilen — vier mit `source.position3D.x, …` bzw. `target.position3D.x, …` (die Positionen kommen jetzt als `from`/`to`), `import { useRef, useMemo } from 'react';` und `{visibleConnections.map((conn) => {`. Keine Zeile mit einer Farbe, Breite oder Deckkraft. Der Vergleich prüft nur Zeilentexte; zusätzlich den Rumpf von `ConnectionLine` neben die alte Schleife legen (`git show origin/master:packages/client/src/components/3d/ConnectionLines.tsx`, Z. 141–283) und Reihenfolge und Bedingungen vergleichen.

- [ ] **Step 3: Typen und Suite**

```bash
cd <worktree>/packages/client && npx tsc --noEmit -p . ; echo "tsc exit=$?"
cd <worktree>/packages/client && npx vitest run 2>&1 | tail -5
```

Expected: `tsc exit=0`; Suite grün.

- [ ] **Step 4: Commit**

```bash
cd <worktree> && git add packages/client/src/components/3d/ConnectionLines.tsx
git commit -m "perf(3d): only the dragged element's connections follow each step (THE-835)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 10: Halos, Verbindungsvorschau und Leerlauf-Regler kennen die Vorschau (THE-835)

Die Halos (`ComplianceGlow`, `CriticalityGlow`) abonnieren die Vorschau nur, solange sie eingeschaltet sind. Die Liste der Halos wird wie bisher nur aus dem Store gebaut; je Schritt bekommt allein das Halo des gezogenen Elements über `livePosition` eine neue Position, `PulsingHalo` ist `memo` — die übrigen Halos rendern nicht. Die Verbindungsvorschau liest `livePosition` je Bild ohne Abonnement. `dragPreview` kommt in `SCENE_STORES`, damit auch ein Abbruch ohne Zeigerbewegung (Fokusverlust) ein Bild zeichnet.

**Files:**
- Modify: `packages/client/src/components/3d/ComplianceGlow.tsx`
- Modify: `packages/client/src/components/3d/CriticalityGlow.tsx`
- Modify: `packages/client/src/components/3d/ConnectionPreview.tsx`
- Modify: `packages/client/src/components/3d/SceneIdleGovernor.tsx`

- [ ] **Step 1: Patch**

```bash
cd <worktree> && git apply <<'PATCH'
diff --git a/packages/client/src/components/3d/ComplianceGlow.tsx b/packages/client/src/components/3d/ComplianceGlow.tsx
index d317ca8..5ff70dd 100644
--- a/packages/client/src/components/3d/ComplianceGlow.tsx
+++ b/packages/client/src/components/3d/ComplianceGlow.tsx
@@ -11,11 +11,12 @@
  *
  * Toggle via useComplianceStore.showComplianceGlow.
  */
-import { useEffect, useMemo, useRef } from 'react';
+import { memo, useEffect, useMemo, useRef } from 'react';
 import { useFrame } from '@react-three/fiber';
 import * as THREE from 'three';
 import { useComplianceStore } from '../../stores/complianceStore';
 import { useArchitectureStore } from '../../stores/architectureStore';
+import { livePosition, useDragPreview } from './drag/dragPreview';
 
 // ─── Coverage-Score Computation ────────────────────────────────
 // We rank each element into 4 tiers based on:
@@ -46,7 +47,8 @@ interface HaloProps {
   baseScale: number;
 }
 
-function PulsingHalo({ position, color, pulseSpeedHz, baseScale }: HaloProps) {
+// memo: during a drag only the dragged element's halo gets new props (THE-835).
+const PulsingHalo = memo(function PulsingHalo({ position, color, pulseSpeedHz, baseScale }: HaloProps) {
   const ref = useRef<THREE.Mesh>(null);
   const startTime = useRef<number>(performance.now());
 
@@ -73,7 +75,7 @@ function PulsingHalo({ position, color, pulseSpeedHz, baseScale }: HaloProps) {
       />
     </mesh>
   );
-}
+});
 
 // ─── Main Component ─────────────────────────────────────────────
 export function ComplianceGlow() {
@@ -115,6 +117,17 @@ export function ComplianceGlow() {
       .filter((h): h is NonNullable<typeof h> => h !== null);
   }, [showComplianceGlow, elements, mappingsByElement]);
 
+  // Halos follow a dragged element (THE-835). Subscribed only while the glow is on; only the
+  // dragged element's halo gets a new position, the others keep theirs.
+  const previewId = useDragPreview((s) => (showComplianceGlow ? s.elementId : null));
+  const previewPosition = useDragPreview((s) => (showComplianceGlow ? s.position : null));
+  const positionOf = (h: { id: string; position: [number, number, number] }): [number, number, number] => {
+    if (h.id !== previewId) return h.position;
+    const [x, y, z] = h.position;
+    const p = livePosition({ id: h.id, position3D: { x, y, z } }, { elementId: previewId, position: previewPosition });
+    return [p.x, p.y, p.z];
+  };
+
   if (!showComplianceGlow || halos.length === 0) return null;
 
   return (
@@ -122,7 +135,7 @@ export function ComplianceGlow() {
       {halos.map((h) => (
         <PulsingHalo
           key={h.id}
-          position={h.position}
+          position={positionOf(h)}
           color={h.color}
           pulseSpeedHz={h.pulseSpeedHz}
           baseScale={h.baseScale}
diff --git a/packages/client/src/components/3d/ConnectionPreview.tsx b/packages/client/src/components/3d/ConnectionPreview.tsx
index eff6f47..3029d8b 100644
--- a/packages/client/src/components/3d/ConnectionPreview.tsx
+++ b/packages/client/src/components/3d/ConnectionPreview.tsx
@@ -7,6 +7,7 @@ import { useFrame, useThree } from '@react-three/fiber';
 import * as THREE from 'three';
 import { useUIStore } from '../../stores/uiStore';
 import { useArchitectureStore } from '../../stores/architectureStore';
+import { livePosition } from './drag/dragPreview';
 
 const DASH_SIZE = 0.3;
 const GAP_SIZE = 0.15;
@@ -49,15 +50,12 @@ export default function ConnectionPreview() {
 
     lineRef.current.visible = true;
 
-    // Source position
-    const srcPos = new THREE.Vector3(
-      sourceEl.position3D.x,
-      sourceEl.position3D.y,
-      sourceEl.position3D.z
-    );
+    // Source position (the preview while the source is dragged, THE-835)
+    const live = livePosition(sourceEl);
+    const srcPos = new THREE.Vector3(live.x, live.y, live.z);
 
     // Raycast pointer to a horizontal plane at source Y
-    planeRef.current.set(new THREE.Vector3(0, 1, 0), -sourceEl.position3D.y);
+    planeRef.current.set(new THREE.Vector3(0, 1, 0), -live.y);
     raycaster.setFromCamera(pointer, camera);
     raycaster.ray.intersectPlane(planeRef.current, intersectPoint.current);
 
diff --git a/packages/client/src/components/3d/CriticalityGlow.tsx b/packages/client/src/components/3d/CriticalityGlow.tsx
index 1ad3c8d..87f5a27 100644
--- a/packages/client/src/components/3d/CriticalityGlow.tsx
+++ b/packages/client/src/components/3d/CriticalityGlow.tsx
@@ -1,8 +1,9 @@
-import { useMemo, useRef } from 'react';
+import { memo, useMemo, useRef } from 'react';
 import { useFrame } from '@react-three/fiber';
 import * as THREE from 'three';
 import { useCriticalityStore } from '../../stores/criticalityStore';
 import { useArchitectureStore } from '../../stores/architectureStore';
+import { livePosition, useDragPreview } from './drag/dragPreview';
 
 // Thresholds match the max-blend score model.
 const TIER_CRITICAL = 60;
@@ -23,7 +24,8 @@ interface HaloProps {
   baseScale: number;
 }
 
-function PulsingHalo({ position, color, pulseSpeedHz, baseScale }: HaloProps) {
+// memo: during a drag only the dragged element's halo gets new props (THE-835).
+const PulsingHalo = memo(function PulsingHalo({ position, color, pulseSpeedHz, baseScale }: HaloProps) {
   const ref = useRef<THREE.Mesh>(null);
   const startTime = useRef<number>(performance.now());
 
@@ -50,7 +52,7 @@ function PulsingHalo({ position, color, pulseSpeedHz, baseScale }: HaloProps) {
       />
     </mesh>
   );
-}
+});
 
 export function CriticalityGlow() {
   const scores = useCriticalityStore((s) => s.scores);
@@ -78,6 +80,17 @@ export function CriticalityGlow() {
       .filter((h): h is NonNullable<typeof h> => h !== null);
   }, [scores, elements, showGlow]);
 
+  // Halos follow a dragged element (THE-835). Subscribed only while the glow is on; only the
+  // dragged element's halo gets a new position, the others keep theirs.
+  const previewId = useDragPreview((s) => (showGlow ? s.elementId : null));
+  const previewPosition = useDragPreview((s) => (showGlow ? s.position : null));
+  const positionOf = (h: { id: string; position: [number, number, number] }): [number, number, number] => {
+    if (h.id !== previewId) return h.position;
+    const [x, y, z] = h.position;
+    const p = livePosition({ id: h.id, position3D: { x, y, z } }, { elementId: previewId, position: previewPosition });
+    return [p.x, p.y, p.z];
+  };
+
   if (halos.length === 0) return null;
 
   return (
@@ -85,7 +98,7 @@ export function CriticalityGlow() {
       {halos.map((h) => (
         <PulsingHalo
           key={h.id}
-          position={h.position}
+          position={positionOf(h)}
           color={h.color}
           pulseSpeedHz={h.pulseSpeedHz}
           baseScale={h.baseScale}
diff --git a/packages/client/src/components/3d/SceneIdleGovernor.tsx b/packages/client/src/components/3d/SceneIdleGovernor.tsx
index 4647c0e..53592af 100644
--- a/packages/client/src/components/3d/SceneIdleGovernor.tsx
+++ b/packages/client/src/components/3d/SceneIdleGovernor.tsx
@@ -28,6 +28,7 @@ import { useRemediationStore } from '../../stores/remediationStore';
 import { useGroupModeStore } from '../../stores/groupModeStore';
 import { useCriticalityStore } from '../../stores/criticalityStore';
 import { useCollaborationStore } from '../../stores/collaborationStore';
+import { useDragPreview } from './drag/dragPreview';
 
 /** Silence after which the scene stops drawing (THE-503, option A). */
 export const IDLE_MS = 3000;
@@ -49,6 +50,7 @@ const SCENE_STORES: Array<[string, Subscribable]> = [
   ['groupMode', useGroupModeStore],
   ['criticality', useCriticalityStore],
   ['collaboration', useCollaborationStore],
+  ['dragPreview', useDragPreview],
 ];
 
 const POINTER_EVENTS = ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'touchstart'] as const;
PATCH
```

- [ ] **Step 2: Nur `livePosition` liest die Position während der Geste**

```bash
cd <worktree>/packages/client/src/components/3d && grep -n "position3D\.[xyz]" ConnectionLines.tsx ConnectionPreview.tsx NodeObject3D.tsx ; echo "grep exit=$?"
grep -c "position={positionOf(h)}" ComplianceGlow.tsx CriticalityGlow.tsx
```

Expected: der erste Befehl findet keine Zeile (`grep exit=1`); findet er eine, liest diese Stelle während der Geste die alte Position statt `livePosition`. Der zweite zeigt je `1` (die Halos bauen ihre Liste weiter aus `position3D`, das Halo des gezogenen Elements bekommt seine Position aber über `positionOf` → `livePosition`).

- [ ] **Step 3: Typen und Suite**

```bash
cd <worktree>/packages/client && npx tsc --noEmit -p . ; echo "tsc exit=$?"
cd <worktree>/packages/client && npx vitest run 2>&1 | tail -5
```

Expected: `tsc exit=0`; Suite grün.

- [ ] **Step 4: Commit**

```bash
cd <worktree> && git add packages/client/src/components/3d/ComplianceGlow.tsx packages/client/src/components/3d/CriticalityGlow.tsx packages/client/src/components/3d/ConnectionPreview.tsx packages/client/src/components/3d/SceneIdleGovernor.tsx
git commit -m "fix(3d): halos and the connection preview follow the dragged element (THE-835)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 11: „Bring back to layer“ im Kontextmenü (THE-817)

**Files:**
- Modify: `packages/client/src/components/3d/ContextMenu3D.tsx`

- [ ] **Step 1: Patch**

```bash
cd <worktree> && git apply <<'PATCH'
diff --git a/packages/client/src/components/3d/ContextMenu3D.tsx b/packages/client/src/components/3d/ContextMenu3D.tsx
index 30baef6..0206eea 100644
--- a/packages/client/src/components/3d/ContextMenu3D.tsx
+++ b/packages/client/src/components/3d/ContextMenu3D.tsx
@@ -1,7 +1,9 @@
 import { useEffect, useRef, useState } from 'react';
-import { Trash2, Copy, Link, Eye, Edit3, GitBranch, Boxes } from 'lucide-react';
+import { Trash2, Copy, Link, Eye, Edit3, GitBranch, Boxes, LocateFixed } from 'lucide-react';
 import { useArchitectureStore } from '../../stores/architectureStore';
 import { useUIStore } from '../../stores/uiStore';
+import { useWorkspaceStore } from '../../stores/workspaceStore';
+import { needsRecall, recallPosition } from './drag/recallPosition';
 import SavePatternDialog from '../ui/SavePatternDialog';
 import { extractPattern, saveCustomPattern } from '../../utils/patternUtils';
 import toast from 'react-hot-toast';
@@ -15,6 +17,8 @@ export default function ContextMenu3D() {
   const connections = useArchitectureStore((s) => s.connections);
   const selectedElementIds = useArchitectureStore((s) => s.selectedElementIds);
   const addElement = useArchitectureStore((s) => s.addElement);
+  const moveElement = useArchitectureStore((s) => s.moveElement);
+  const workspaces = useWorkspaceStore((s) => s.workspaces);
   const ref = useRef<HTMLDivElement>(null);
   const [showSaveDialog, setShowSaveDialog] = useState(false);
 
@@ -51,6 +55,13 @@ export default function ContextMenu3D() {
     closeContextMenu();
   };
 
+  // THE-817: an element far outside the fence of its layer comes back to a free place in the core.
+  const farAway = needsRecall(element, elements, workspaces);
+  const handleRecall = () => {
+    void moveElement(element.id, { ...element.position3D }, recallPosition(element, elements, workspaces));
+    closeContextMenu();
+  };
+
   const handleDelete = () => {
     removeElement(contextMenu.elementId);
     closeContextMenu();
@@ -92,6 +103,7 @@ export default function ContextMenu3D() {
       closeContextMenu();
     }},
     { icon: GitBranch, label: 'Show Dependencies', onClick: () => closeContextMenu() },
+    ...(farAway ? [{ icon: LocateFixed, label: 'Bring back to layer', onClick: handleRecall }] : []),
     ...(hasMultiSelect ? [
       { icon: Boxes, label: `Save Selection as Pattern (${selectedElementIds.size})`, onClick: () => setShowSaveDialog(true) },
     ] : []),
PATCH
```

Der Eintrag erscheint nur, wenn `needsRecall` wahr ist (E4). `moveElement` legt den Rückgängig-Schritt an und schreibt einmal; die Gruppe eines Mitglieds bewegt sich nicht mit, weil in TheArchitect keine Position an einer Gruppe hängt.

- [ ] **Step 2: Typen und Suite**

```bash
cd <worktree>/packages/client && npx tsc --noEmit -p . ; echo "tsc exit=$?"
cd <worktree>/packages/client && npx vitest run 2>&1 | tail -5
```

Expected: `tsc exit=0`; Suite grün.

- [ ] **Step 3: Commit**

```bash
cd <worktree> && git add packages/client/src/components/3d/ContextMenu3D.tsx
git commit -m "feat(3d): bring a far-away element back to its layer from the context menu (THE-817)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 12: Nachher messen (THE-814, THE-815, THE-833, THE-835, THE-836, THE-837, THE-853)

**Files:**
- Modify: `docs/evals/the832/messung.md`

- [ ] **Step 1: Alle Proben**

```bash
cd <worktree>/packages/client && npm run perf:measure -- drag 2>&1 | tee <worktree>/docs/evals/the832/drag-after.log | grep -E '"probe"|devtoolsHook|stepMs|putsDuring|putsTotal|renderedOthers|historyDelta|cameraMoved|backAtStart|toast|maxEventMove|elementsMoved|isDraggingAfter|controlsOffAfter|pageErrors'
```

Werte über mehrere Zeilen (`storedAfterRelease`, `shownAtLastMove`, `"puts"` von `click`/`failure`, `end` von `flat`) in der ganzen Datei `docs/evals/the832/drag-after.log` nachlesen. Expected (Probelauf):

| Probe | Soll | Probelauf |
|---|---|---|
| `steps` 600: `stepMs` | ≤ 5 ms (THE-835) | 1,6 ms |
| `steps` 600 − 75 | ≤ 2 ms | 0,6 ms (1,0 → 1,6) |
| `steps`: `devtoolsHook` | true (sonst ist `renderedOthers` wertlos) | true |
| `steps`: `putsDuringGesture` / `putsTotal` | 0 / 1 (THE-833) | 0 / 1 |
| `steps`: `renderedOthers` | 0 (THE-835) | 0 |
| `steps`: `storedAfterRelease` = `shownAtLastMove` | gleich (THE-835) | gleich |
| `steps`: `historyDelta` | 1 (THE-836) | 1 |
| `steps`: `cameraMoved` | 0 (OrbitControls dreht nicht mit) | 0 |
| `click`: `puts` / `historyDelta` | 0 / 0 (THE-833, THE-836) | 0 / 0 |
| `failure` 500 und Abbruch: `backAtStart`, `toast`, `historyDelta` | true, true, 0 (THE-837) | true, true, 0 |
| `failure` 200: `toast` | false | false |
| `flat`: `maxEventMove` | ≤ 2,5 (THE-814) | ≤ 0,71 |
| `flat`: `end` | im Zaun ±20 (THE-815/816) | höchstens (18,5; 19) |
| `stuck`: `elementsMoved`, `isDraggingAfter`, `controlsOffAfter` | je 0 in allen 8 Zeilen (THE-853) | je 0 |
| `pageErrors` | leer | leer |

Liegt ein Wert außerhalb des Solls: Stopp, Befund (Probe, Wert, erwartet) an den Orchestrator. Loop-Budget 3 Zyklen am selben Kriterium. Nicht gemessen: Halos bei eingeschaltetem Glow (die Proben laufen ohne Mappings und Kritikalität); das prüft Task 14 Step 4 im Browser.

- [ ] **Step 2: Messprotokoll**

In `docs/evals/the832/messung.md` den Abschnitt „Nachher“ mit der Tabelle aus Step 1 (Spalten Probe, Vorher, Nachher) und dem JSON-Auszug füllen, „Ergebnis“ mit einem Satz je Soll.

- [ ] **Step 3: Commit**

```bash
cd <worktree> && git add docs/evals/the832/messung.md docs/evals/the832/drag-after.log
git commit -m "docs(evals): drag gesture before and after (THE-833, THE-835, THE-853)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```


---

## Chunk 5: Tore, echte App, PO-Urteil

### Task 13: Tore

**Files:** keine

- [ ] **Step 1: Ganze Client-Suite**

```bash
cd <worktree>/packages/client && npx vitest run 2>&1 | tail -6
```

Expected: alle grün; **6 Testdateien und 43 Tests mehr** als in Task 0 (Probelauf: 92 Dateien, 819 Tests; Zuwachs `dragFence` 9, `recallPosition` 3, `dragGeometry` 8, `dragPreview` 3, `elementDrag` 12, `architectureStore.move` 8). Kein in Task 0 grüner Test ist rot.

- [ ] **Step 2: Typen kalt**

```bash
cd <worktree>/packages/shared && rm -f tsconfig.tsbuildinfo && npx tsc -b --force ; echo "shared exit=$?"
cd <worktree>/packages/client && rm -f tsconfig.tsbuildinfo && npx tsc --noEmit -p . ; echo "client tsc exit=$?"
cd <worktree>/packages/server && npx tsc --noEmit ; echo "server tsc exit=$?"
```

Expected: alle drei `exit=0`.

- [ ] **Step 3: Server-Tests, die `audit` berühren**

```bash
cd <worktree>/packages/server && npx jest src/__tests__/audit.entityId.test.ts src/__tests__/workspace.delete.test.ts src/__tests__/certification.audit.test.ts --forceExit 2>&1 | grep -E "Tests:|Suites:|✕"
```

Expected: `audit.entityId` und `workspace.delete` grün. `certification.audit.test.ts` braucht einen laufenden Server; schlägt es nur wegen fehlender Verbindung (`ECONNREFUSED`) fehl, ist das vorbestehend (Notiz „Flaky Server-Suites“) und kein Befund; jeder andere Fehler ist einer.

- [ ] **Step 4: Produktions-Build ohne Messaufbau**

```bash
cd <worktree>/packages/client && npx vite build 2>&1 | tail -2 && grep -rl "__perf\|dragProbe\|__devtoolsHookInstalled" dist/assets ; echo "grep exit=$?"
```

Expected: `✓ built in …`, `grep exit=1`.

- [ ] **Step 5: Umfang, Autoclose-Falle, Kamera unverändert, Clamp unverändert**

```bash
git -C <worktree> diff --stat origin/master | tail -30
git -C <worktree> log --format=%s origin/master.. | grep -cE "THE-813|THE-832" ; git -C <worktree> branch --show-current
git -C <worktree> diff origin/master --stat -- packages/client/src/components/3d/ViewModeCamera.tsx packages/server/src/utils/position.ts packages/client/src/components/3d/LayerPlane.tsx
cd <worktree> && git diff --name-only origin/master | xargs grep -n "/Us[e]rs/" ; echo "grep exit=$?"
```

Expected: nur Dateien aus der Tabelle „Dateien“. Zählung `0`; Branch `fix/drag-gesture`. Der dritte Befehl gibt nichts aus (E1: Kamera-Grenze unverändert; Clamp ±1000 unverändert). Die Suche nach absoluten Pfaden findet nichts (`grep exit=1` oder `123`).

- [ ] **Step 6: Eine Stelle für „wo ist das Element?“**

```bash
cd <worktree>/packages/client/src && grep -rln -e "useDragPreview" -e "livePosition" . | grep -v "\.test\." | grep -v "components/3d/drag/"
```

Expected: genau sechs Dateien unter `components/3d/`: `NodeObject3D.tsx`, `ConnectionLines.tsx`, `ComplianceGlow.tsx`, `CriticalityGlow.tsx`, `ConnectionPreview.tsx`, `SceneIdleGovernor.tsx`. Jede liest über `livePosition`/`useLivePosition` oder abonniert nur; geschrieben wird die Vorschau allein in `drag/sceneDrag.ts`.

### Task 14: Probe in der echten App, lokal

**Wer:** Hauptsitzung (Browser). Rezept: Notiz „Lokaler Browser-Beweis“ (`reference_local_browser_proof_recipe.md`).

Wichtig: **Auch der Server läuft aus dem Worktree**, sonst fehlt die Änderung aus Task 7 und die Audit-Probe misst den alten Stand.

- [ ] **Step 1: Stack aus dem Worktree starten**

Docker starten (`open -a Docker`). Die `.env` des Servers ist im Haupt-Checkout ein Link auf die Root-`.env`; im Worktree denselben Link anlegen (ignoriert durch `.gitignore`, nie committen):

```bash
ln -s <repo>/.env <worktree>/packages/server/.env
git -C <worktree> status --short packages/server/.env
```

Expected: `git status` zeigt nichts (ignoriert). Läuft der Server des Haupt-Checkouts auf :4000, ihn mit `preview_stop` beenden. In `<repo>/.claude/launch.json` zwei Einträge ergänzen und mit `preview_start` starten:

```json
{
  "name": "server-drag",
  "runtimeExecutable": "npm",
  "runtimeArgs": ["run", "dev", "--prefix", "<worktree>/packages/server"],
  "port": 4000
},
{
  "name": "client-drag",
  "runtimeExecutable": "npx",
  "runtimeArgs": ["vite", "<worktree>/packages/client", "--port", "3002", "--strictPort", "--force"],
  "port": 3002
}
```

Mit dem Testkonto (`…@thearchitect-test.local`) anmelden, „Banking Demo“ öffnen (28 Elemente, keine Beziehungen) oder ein eigenes Testprojekt mit mindestens zwei verbundenen Elementen anlegen (Verbindungsmodus `C`), damit Linien sichtbar sind.

- [ ] **Step 2: Ein `PUT` und ein Audit-Eintrag je Geste (THE-833, THE-834; Impact THE-832 (1))**

Während dieser Probe läuft kein zweiter Client (der Vorher-Client aus Task 15 schreibt je Bewegung). t0 in UTC notieren (`date -u +%Y-%m-%dT%H:%M:%SZ`) und die Projekt-ID `<pid>` aus der Adresszeile. 10 Ziehgesten an Elementen ausführen, je mit neuer Endposition. In der Netzwerkliste je Geste genau einen `PUT /api/projects/<pid>/elements/<id>`. Dann in der lokalen Mongo — das Geheimnis wird im selben Aufruf geladen und nie ausgegeben (nicht in Chat, RVTM oder Erlaubnisliste kopieren):

```bash
export MONGODB_URI="$(grep '^MONGODB_URI=' <repo>/.env | cut -d= -f2-)"
docker exec -e MONGODB_URI thearchitect-mongodb sh -c 'mongosh "$MONGODB_URI" --quiet --eval "printjson(db.auditlogs.find({ action: \"update_element\", projectId: ObjectId(\"<pid>\"), timestamp: { \$gte: ISODate(\"<t0>\") } }, { entityId: 1, \"after.position3D\": 1, _id: 0 }).toArray())"'
```

Expected: genau 10 Einträge, keiner mit leerer `entityId`, `after.position3D` = Endpositionen. (`AuditLog.projectId` ist eine ObjectId, deshalb `ObjectId(…)` im Filter; ein String-Filter findet 0 Einträge.) Danach ein Element über das Kontextmenü löschen und dieselbe Abfrage mit `action: \"delete_element\"` ausführen: genau ein Eintrag mit `entityId` = ID des gelöschten Elements. Im Server-Log (morgan) je Geste genau eine `PUT …/elements/…`-Zeile; die Route startet je `PUT` eine Policy-Auswertung, also höchstens eine je Geste.

- [ ] **Step 3: Flache Kamera, Rand greifen (THE-814, THE-815, THE-816; Impact THE-813 (2))**

Kamera mit gedrückter Maus so weit absenken, wie es geht (flachster Winkel), Mausrad bis die Business-Ebene von der Kante gesehen wird. Ein Business-Element am Rand greifen, 1–2 px ziehen, dann weit nach oben über den Horizont. Expected: kein Sprung; das Element bleibt im Zaun der Ebene; beim Loslassen ein `PUT`. Bild sichern.

- [ ] **Step 4: Was mitläuft (THE-835)**

Element auswählen und ziehen: Label, Auswahlring und die Linien seiner Beziehungen folgen bei jedem Schritt; nach dem Loslassen bleibt alles am Ziel. Compliance-Glow einschalten (wenn das Projekt Mappings hat) und ziehen: das Halo folgt. Im Verbindungsmodus die Quelle ziehen: die Vorschau-Linie beginnt am Element. Bild mitten im Ziehen sichern. **Das ist die Prüfung des Kill-Kriteriums von THE-832** („Beziehungen, Halos oder Labels lassen sich nicht ohne Store-Update je Schritt mitführen“): Folgt eines davon nicht, Stopp und Befund (Re-Trigger Option B).

- [ ] **Step 5: Klicks, Rückgängig, hängende Geste (THE-836, THE-853; Kommentar THE-813 vom 22.11.)**

- Klickfolge Order → Shop → Order (oder drei beliebige Elemente A → B → A): kein `PUT`, keine Position ändert sich.
- Schnell auf ein Element tippen (Trackpad-Tippen), dann die Maus ohne Taste über die Szene bewegen: nichts folgt dem Zeiger, die Kamera lässt sich danach drehen.
- Eine Geste, dann Strg+Z: das Element steht wieder am Ausgangsort. Strg+Umschalt+Z: wieder am Ziel.

- [ ] **Step 6: Speichern schlägt fehl (THE-837)**

Den Server (`server-drag`) mit `preview_stop` anhalten, eine Geste ausführen. Expected: das Element springt zurück, die Meldung „Position not saved“ erscheint, Strg+Z macht nichts Neues rückgängig. Server wieder starten, Seite neu laden: das Element steht am Ausgangsort.

- [ ] **Step 7: Zurückholen (THE-817; Impact THE-813 (3))**

Die zwei lokalen Ausreißer suchen (Business-Ebene, ≈(−210, −213) und ≈(−204, −201), Audit vom 21.11.). Das Passwort wird im selben Aufruf geladen und als Umgebungsvariable übergeben (`cypher-shell` liest `NEO4J_PASSWORD`; so steht es nicht in der Prozessliste):

```bash
export NEO4J_PASSWORD="$(grep '^NEO4J_PASSWORD=' <repo>/.env | cut -d= -f2-)"
docker exec -e NEO4J_USERNAME=neo4j -e NEO4J_PASSWORD thearchitect-neo4j cypher-shell "MATCH (e:ArchitectureElement) WHERE e.layer = 'business' AND (abs(e.posX) > 100 OR abs(e.posZ) > 100) RETURN e.projectId, e.id, e.name, e.posX, e.posZ"
```

Treffer mit x ≈ 120–200 und kleinem z sind meist Elemente eines zweiten Workspace (Versatz 40 je Workspace), keine Ausreißer. Dann den Besitzer des Projekts prüfen (Mongo, Sammlung `projects`, Feld `ownerId`, dazu die Mitglieder). Gehört es nicht dem Testkonto: **kein Login mit einem fremden Passwort.** Den PO fragen, ob er das Testkonto als Mitglied einlädt oder den Schritt selbst klickt.

(Label `ArchitectureElement`, Eigenschaften `posX`/`posZ` wie in `architecture.routes.ts`; Passwort aus der lokalen `.env`, nicht in Chat oder RVTM.) Projekt öffnen, hinzoomen, Rechtsklick auf den Ausreißer → „Bring back to layer“. Expected: das Element steht im Kern seiner Ebene ohne Überlappung, ein `PUT`; Strg+Z stellt die alte Position her (dann erneut zurückholen). Für ein Element innerhalb der Ebene zeigt das Kontextmenü den Eintrag nicht. Gibt es die Ausreißer nicht mehr: ein Testelement über den API-Client der angemeldeten Seite hinauslegen (Browser-Konsole bzw. `javascript_tool`, nutzt die Sitzung der App, kein Token kopieren):

```js
const { architectureAPI } = await import('/src/services/api.ts');
await architectureAPI.updateElement('<pid>', '<elementId>', { position3D: { x: -210, y: 8, z: -213 } });
location.reload();
```

und die Aktion daran prüfen. Das belegt die Funktion, **nicht** den Impact (3) von THE-813 („die zwei lokalen Ausreißer“): In der RVTM dann IMP-003 als „nicht messbar wie formuliert, Ersatzbeleg …“ eintragen, nicht als erfüllt. Gruppen: in einem Projekt mit „Make a group“ ein Mitglied hinauslegen und zurückholen; Gruppe und andere Mitglieder bewegen sich nicht.

- [ ] **Step 8: Schneidet der Zaun ein legitimes Layout? (Kill-Kriterium THE-813, zweite Hälfte)**

Für jedes lokale Projekt mit mehr als einem Workspace oder großen Ebenen (mindestens eines; sonst eines mit dem CSV-Import in einen zweiten Workspace anlegen) das Projekt öffnen und in der Konsole lesend prüfen, welche Elemente die Zaun-Regel als „draußen“ sieht:

```js
const { needsRecall } = await import('/src/components/3d/drag/recallPosition.ts');
const { useWorkspaceStore } = await import('/src/stores/workspaceStore.ts');
const els = window.useArchitectureStore.getState().elements;
const ws = useWorkspaceStore.getState().workspaces;
els.filter((e) => e.position3D.y > -50 && needsRecall(e, els, ws)).map((e) => ({ name: e.name, layer: e.layer, ws: e.workspaceId, p: e.position3D }));
```

Ist `ws` bei einem Projekt mit mehreren Workspaces leer, hat der Import eine zweite Modul-Kopie geliefert (nach HMR): Seite neu laden und erneut ausführen. Expected: nur echte Ausreißer. Steht ein Element in der Liste, das der PO für richtig platziert hält, oder lässt sich ein Element im zweiten Workspace nicht normal ziehen (springt, bleibt an einer Kante hängen, die nicht der Rand seiner Ebene ist): **Kill** — Stopp, Befund an den PO (Re-Trigger nach THE-813: Option B + C ohne Drag-Eingriff, oder E3 ändern).

- [ ] **Step 9: Befunde und Aufräumen**

Jede Abweichung als Befund (Eingabe, erwartet, tatsächlich) festhalten und vor dem Review beheben (Loop-Budget 3). Danach `server-drag`/`client-drag` stoppen, die Einträge aus `<repo>/.claude/launch.json` entfernen, den Server des Haupt-Checkouts bei Bedarf wieder starten. Den Link `<worktree>/packages/server/.env` stehen lassen, bis der Worktree weg ist.

### Task 15: PO-Urteil im Browser (Kill-Kriterium)

**Wer:** Hauptsitzung mit dem PO.

- [ ] **Step 1: Vorher und Nachher nebeneinander**

Der Haupt-Checkout ist nicht der Vorher-Stand (er liegt hinter `origin/master` und trägt fremde Arbeit). Deshalb einen sauberen Vorher-Client aus der Basis des Branches bauen:

```bash
B=$(git -C <worktree> merge-base HEAD origin/master)
git -C <repo> worktree add --detach <before-worktree> $B
cd <before-worktree> && npm ci && cd packages/shared && rm -f tsconfig.tsbuildinfo && npx tsc -b --force
```

In `<repo>/.claude/launch.json` einen Eintrag `client-drag-before` (vite `<before-worktree>/packages/client --port 3000 --strictPort --force`) ergänzen und starten. Dem PO beide Adressen geben (:3000 vorher = `$B`, :3002 nachher = Branch). Achtung: Beide Clients sprechen mit demselben Server aus dem Worktree; der Vorher-Client schreibt beim Ziehen weiter je Bewegung (nur ein Testprojekt benutzen).

- [ ] **Step 2: Urteil einholen**

Der PO zieht bei normaler Kamera (≥ 20° über der Ebene) und bei flacher Kamera. Gefragt sind genau drei Urteile: (1) Normales Ziehen fühlt sich nicht schlechter an (Kill-Kriterium THE-813 und THE-832). (2) Seitliches Ziehen bei flacher Sicht ist akzeptabel (E1). (3) „Bring back to layer“ ist auffindbar genug (E4). Urteile mit Datum in die RVTM (Zeilen PO-001, PO-002, PO-003). Fällt (1) negativ aus: Kill — Stopp, Befund, Re-Trigger nach den Tickets (THE-813: Option B + C ohne Drag-Eingriff; THE-832: Option B).

- [ ] **Step 3: Aufräumen**

`client-drag-before` stoppen, den Eintrag aus `<repo>/.claude/launch.json` entfernen, `git -C <repo> worktree remove <before-worktree>`.

## Nach dem Bau

1. **Review und blinde Prüfung** nach @superpowers:subagent-driven-development: Spec- und Quality-Review je Task, Gesamt-Review, dann der blinde Prüfer (`blind-verifier`) mit dem ganzen Szenarien-Katalog. Er kann den Messaufbau selbst fahren (`perf:measure` braucht kein Fenster) und Playwright aus `node_modules` des Worktrees nutzen; für die Szenarien in der echten App braucht er Stack, Server und Client aus dem Worktree (Task 14 Step 1) und das Testkonto.
2. **PO-Urteil** (Task 15) liegt vor dem Merge vor.
3. **PR** von `fix/drag-gesture` nach `master`. Vorher Plan und RVTM aus `<repo>/docs/superpowers/plans/` und `<repo>/docs/superpowers/rvtm/` in den Worktree kopieren und committen (Titel `docs: plan and RVTM for the drag gesture`); vorher die absoluten Home-Pfade darin durch `<repo>`/`<worktree>` ersetzen, das Repo ist öffentlich. Titel des PR ohne `THE-813`/`THE-832`. Die Beschreibung nennt die REQs, die Tabelle aus `docs/evals/the832/messung.md`, die Entscheidungen E1–E7 mit dem Stand der PO-Bestätigung und das PO-Urteil; THE-813 und THE-832 höchstens als „Ref“, nie mit einem schließenden Wort („fixes“, „closes“, „resolves“).
4. **Deploy** nur auf Go des PO, nach dem Merge, mit `scripts/deploy-vps.sh` (Prozess `deployment_correct_process_2026_07_14.md`, immer `-f docker-compose.prod.yml`; Rollback-Image vorher taggen).
5. **Impact (Ist)**
   - THE-832 (1): in Prod mit PO-Go ein Testprojekt anlegen, 10 Ziehgesten, dann auf dem VPS (`ssh` wie in `deployment_correct_process_2026_07_14.md`) zählen — die Verbindungsangaben liegen dort in der Umgebung der Container und werden nicht kopiert: `MONGODB_URI` steht im App-Container, `mongosh` gibt es im Mongo-Container. Den Wert ohne Ausgabe hinüberreichen: `docker exec -e MONGODB_URI="$(docker exec thearchitect-app printenv MONGODB_URI)" thearchitect-mongodb sh -c 'mongosh "$MONGODB_URI" --quiet --eval "…"'` mit demselben Filter wie Task 14 Step 2. Werte nie ausgeben. Soll: genau 10 Einträge, jeder mit `entityId` (vorher Hunderte, leer). Danach das Prod-Testprojekt löschen (PO-Go). (2) und (3) sind mit Task 12 belegt (Messaufbau); im Linear-Kommentar die Tabelle.
   - THE-813 (1) Geometrie-Test grün (Task 3), (2) Browser (Task 14 Step 3), (3) die zwei lokalen Ausreißer zurückgeholt (Task 14 Step 7), (4) mit PO-Go Prod-Scan auf Elemente außerhalb des Zauns direkt nach dem Deploy und **4 Wochen danach: 0 neue**. Der Scan ist lesend: im Browser an jedem Prod-Projekt, das das Konto sehen darf, dieselbe Konsolen-Abfrage wie Task 14 Step 8 (im Prod-Bundle gibt es `window.useArchitectureStore` nicht — dann ein kleines Lese-Skript auf dem VPS, das die Regel aus `dragFence.ts` nachrechnet — Positionen aus Neo4j, die Workspace-Versätze (`offsetX`) aus der Mongo-Sammlung `workspaces`, sonst gelten alle Elemente eines zweiten Workspace als Ausreißer; Skript im Scratchpad, nicht im Repo). Steht dabei ein richtig platziertes Element in der Liste, gilt das Kill-Kriterium (Zaun schneidet ein legitimes Layout). Altfälle mit dem PO durchgehen (Zurückholen oder lassen); zeigt der Scan Altfälle in Menge, kommt Option B (Advisor-Befund) zurück. Für die Nachschau nach 4 Wochen mit PO-Zustimmung ein Fälligkeitsdatum an THE-813 setzen (oder eine geplante Aufgabe anlegen).
   - Danach THE-813 und THE-832 von Hand auf Done (der Merge schließt sie nicht, siehe Autoclose-Falle).
6. **Eigene Befunde anlegen** (Linear, nach Rückfrage beim PO): `delete_connection` schreibt leere `entityId`; Rückgängig schreibt nicht auf den Server (schon in THE-832 genannt).
