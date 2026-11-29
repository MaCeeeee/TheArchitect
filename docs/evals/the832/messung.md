# THE-813 / THE-832 — Messung der Ziehgeste

- **Datum:** 29.11.2026, 19:21–19:25 (Ortszeit)
- **Rechner:** Apple M4 Max (Mac16,6); `renderer: ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)`
- **Fenster:** 1728 × 1000 bei Pixelverhältnis 2 (headless Chromium, Playwright)
- **Stand:** `77b533a` (origin/master; alle Plan-Pfade gleich 79d5d92), Branch `fix/drag-gesture`, nur die Messproben dazu, Zieh-Code unverändert
- **Last:** 1-min-Last vor dem Lauf 6,83 (vorher Spotlight-Indexierung bis 28; gewartet, bis < 8), am Ende 3,32
- **Befehl:** `npm run perf:measure -- drag` (aus `packages/client`), Rohausgabe: `drag-before.log`

## Vorher

> **Zum Ausgangswert des Ziehschritts:** Diese Probe zieht die Zeit gezeichneter Bilder ab (Plan, Bibliotheks-Fakt 4). Ihr Vorher-Wert bei 600 Elementen ist deshalb 31,7 ms, nicht die 43 ms bzw. 47,5 ms aus THE-503 und dem Re-Pre-Flight von THE-832 — jene Spanne enthielt das ganze Bild. Verglichen wird hier dieselbe Spanne vorher und nachher.

| Probe | Vorher (gemessen) | Probelauf 79d5d92 |
|---|---|---|
| `steps` 75 / 600: `stepMs` | 6,3 / 31,7 ms | 6,4 / 31 ms |
| `steps`: `PUT`s während der Geste | 20 / 20 (je Bewegung einer) | 20 |
| `steps`: andere `NodeObject3D` gerendert | 74 / 599 (alle) | 74 / 599 |
| `steps`: `devtoolsHook` | `true` / `true` | `true` |
| `steps`: Rückgängig-Schritte, Kamera bewegt | 1, 0 / 1, 0 | — |
| `click`: `PUT`s / Rückgängig-Schritte nach 5 Klicks | 0 / 5 | 0 / 5 |
| `failure` 500 / Abbruch: zurück am Start, Meldung, Rückgängig-Schritte | nein, nein, 1 / nein, nein, 1 | nein, nein, 1 |
| `failure` 200: Meldung | nein | nein |
| `flat`: `maxEventMove` bei D 20 / 45 / 53,5 / 60 / 120 | 2,5 / 16,26 / 53,03 / 173,95 / 9,55 | 2,5 / 16,3 / 53,0 / 174,0 / 9,6 |
| `flat`: `end` (Start (9; 8; −3)) | (20,5; 10,5) / (40; 28,5) / (46,5; 34,5) / (−26,5; −39,5) / (8; −5) | bis (46,5; 34,5), außerhalb der Ebene |
| `stuck`: Klicks, nach denen sich ein Element bewegt | 58 von 80 | 70 von 80 |
| `stuck`: danach `isDragging` / Kamera aus | 36 / 36 | 41 / 41 |

`stuck` je Bedingung (10 Klicks, eine Seite je Zeile; ein hängendes Element verfälscht die folgenden Klicks):

| Bedingung | 0 ms | 1 ms | 2 ms | 4 ms |
|---|---|---|---|---|
| wach: bewegt / `isDragging` / Kamera aus / `PUT`s | 9 / 6 / 6 / 11 | 9 / 6 / 6 / 11 | 9 / 6 / 6 / 11 | 7 / 6 / 6 / 11 |
| Ruhe: bewegt / `isDragging` / Kamera aus / `PUT`s | 10 / 5 / 5 / 10 | 6 / 3 / 3 / 6 | 8 / 4 / 4 / 8 | 0 / 0 / 0 / 0 |

Abweichung vom Probelauf: `stuck` liegt niedriger (58 statt 70 bewegt, 36 statt 41 hängend); in Ruhe bei 4 ms hing in diesem Lauf kein Klick. Der Fehler zeigt sich trotzdem in 7 von 8 Bedingungen. Die Probe hängt am Zeitpunkt des Renderns relativ zu `pointerup` (Bibliotheks-Fakt 1) und schwankt deshalb von Lauf zu Lauf. Alle anderen Werte liegen innerhalb von ±0,7 ms bzw. stimmen exakt.

JSON-Auszug (vollständig in `drag-before.log`):

```json
{"probe":"steps","query":"default","element":"e65-0","devtoolsHook":true,"stepMs":6.3,"steps":20,"putsDuringGesture":20,"putsTotal":20,"lastPut":{"position3D":{"x":4,"y":-4,"z":-5.5}},"renderedDragged":20,"renderedOthers":74,"shownAtLastMove":{"x":4,"y":-4,"z":-5.5},"storedAfterRelease":{"x":4,"y":-4,"z":-5.5},"historyDelta":1,"isDraggingAfter":false,"controlsEnabledAfter":true,"cameraMoved":0,"pageErrors":[]}
{"probe":"steps","query":"n=8","element":"e61-1","devtoolsHook":true,"stepMs":31.7,"steps":20,"putsDuringGesture":20,"putsTotal":20,"lastPut":{"position3D":{"x":1.5,"y":-4,"z":-8.5}},"renderedDragged":20,"renderedOthers":599,"shownAtLastMove":{"x":1.5,"y":-4,"z":-8.5},"storedAfterRelease":{"x":1.5,"y":-4,"z":-8.5},"historyDelta":1,"isDraggingAfter":false,"controlsEnabledAfter":true,"cameraMoved":0,"pageErrors":[]}
{"probe":"click","clicks":5,"puts":0,"historyDelta":5,"isDraggingAfter":false}
{"probe":"failure","result":[{"answer":500,"puts":10,"backAtStart":false,"toast":false,"historyDelta":1},{"answer":"abort","puts":10,"backAtStart":false,"toast":false,"historyDelta":1},{"answer":200,"puts":10,"toast":false}]}
{"probe":"flat","result":[
  {"distance":20,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":2.5,"end":{"x":20.5,"y":8,"z":10.5},"endDistanceFromStart":17.7,"puts":21},
  {"distance":45,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":16.26,"end":{"x":40,"y":8,"z":28.5},"endDistanceFromStart":44.2,"puts":21},
  {"distance":53.5,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":53.03,"end":{"x":46.5,"y":8,"z":34.5},"endDistanceFromStart":53,"puts":21},
  {"distance":60,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":173.95,"end":{"x":-26.5,"y":8,"z":-39.5},"endDistanceFromStart":50.9,"puts":6},
  {"distance":120,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":9.55,"end":{"x":8,"y":8,"z":-5},"endDistanceFromStart":2.2,"puts":6}]}
{"probe":"stuck","result":[
  {"condition":"awake","delayMs":0,"clicks":10,"elementsMoved":9,"isDraggingAfter":6,"controlsOffAfter":6,"puts":11},
  {"condition":"awake","delayMs":1,"clicks":10,"elementsMoved":9,"isDraggingAfter":6,"controlsOffAfter":6,"puts":11},
  {"condition":"awake","delayMs":2,"clicks":10,"elementsMoved":9,"isDraggingAfter":6,"controlsOffAfter":6,"puts":11},
  {"condition":"awake","delayMs":4,"clicks":10,"elementsMoved":7,"isDraggingAfter":6,"controlsOffAfter":6,"puts":11},
  {"condition":"rest","delayMs":0,"clicks":10,"elementsMoved":10,"isDraggingAfter":5,"controlsOffAfter":5,"puts":10},
  {"condition":"rest","delayMs":1,"clicks":10,"elementsMoved":6,"isDraggingAfter":3,"controlsOffAfter":3,"puts":6},
  {"condition":"rest","delayMs":2,"clicks":10,"elementsMoved":8,"isDraggingAfter":4,"controlsOffAfter":4,"puts":8},
  {"condition":"rest","delayMs":4,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0}]}
```

## Nachher

- **Datum:** 29.11.2026, 19:47–19:50 (Ortszeit), gleicher Rechner, gleiches Fenster
- **Stand:** `2c4c9db` (Branch `fix/drag-gesture`, alle Tasks 1–11), Messproben unverändert seit `c2be795`
- **Last:** 1-min-Last vor dem Lauf 6,79 (kurz davor 8,36; gewartet, bis < 7,5), am Ende 4,34
- **Befehl:** `npm run perf:measure -- drag` (aus `packages/client`), Rohausgabe: `drag-after.log`

| Probe | Soll | Vorher | Nachher | Probelauf (Nachher) |
|---|---|---|---|---|
| `steps` 75 / 600: `stepMs` | 600: ≤ 5 ms (THE-835) | 6,3 / 31,7 ms | 1,0 / 1,8 ms | 1,0 / 1,6 ms |
| `steps` 600 − 75 | ≤ 2 ms | 25,4 ms | 0,8 ms | 0,6 ms |
| `steps`: `devtoolsHook` | true | `true` / `true` | `true` / `true` | true |
| `steps`: `putsDuringGesture` / `putsTotal` | 0 / 1 (THE-833) | 20 / 20 | 0 / 1 (beide) | 0 / 1 |
| `steps`: andere `NodeObject3D` gerendert (`renderedOthers`) | 0 (THE-835) | 74 / 599 | 0 / 0 | 0 |
| `steps`: `storedAfterRelease` = `shownAtLastMove` | gleich (THE-835) | gleich | gleich: (4; −4; −5,5) / (1,5; −4; −8,5) | gleich |
| `steps`: `historyDelta` | 1 (THE-836) | 1 / 1 | 1 / 1 | 1 |
| `steps`: `cameraMoved` | 0 | 0 / 0 | 0 / 0 | 0 |
| `click`: `PUT`s / Rückgängig-Schritte nach 5 Klicks | 0 / 0 (THE-833, THE-836) | 0 / 5 | 0 / 0 | 0 / 0 |
| `failure` 500: zurück am Start, Meldung, Rückgängig-Schritte | true, true, 0 (THE-837) | nein, nein, 1 (10 `PUT`s) | ja, ja, 0 (1 `PUT`) | ja, ja, 0 |
| `failure` Netzwerkfehler (`route.abort`; der 30-s-Timeout selbst ist nicht geprüft): dito | true, true, 0 (THE-837) | nein, nein, 1 (10 `PUT`s) | ja, ja, 0 (1 `PUT`) | ja, ja, 0 |
| `failure` 200: Meldung | false | nein | nein (1 `PUT`) | nein |
| `flat`: `maxEventMove` bei D 20 / 45 / 53,5 / 60 / 120 | ≤ 2,5 (THE-814) | 2,5 / 16,26 / 53,03 / 173,95 / 9,55 | 0,5 / 0 / 0,71 / 0,71 / 0,71 | 0,5 / 0 / 0,71 / 0,71 / 0,71 |
| `flat`: `end` (Start (9; 8; −3)) | im Zaun ±20 (THE-815/816) | (20,5; 10,5) / (40; 28,5) / (46,5; 34,5) / (−26,5; −39,5) / (8; −5) | (18,5; 8,5) / (−11,5; 17,5) / (−13; 19) / (−13; 19) / (−13; 19) | höchstens (18,5; 19) |
| `flat`: `PUT`s je Lauf | 1 | 21 / 21 / 21 / 6 / 6 | 1 / 1 / 1 / 1 / 1 | — |
| `stuck`: Klicks, nach denen sich ein Element bewegt | 0 (THE-853) | 58 von 80 | 0 von 80 | 0 von 80 |
| `stuck`: danach `isDragging` / Kamera aus | 0 / 0 (THE-853) | 36 / 36 | 0 / 0 | 0 / 0 |
| `stuck`: `PUT`s | 0 | 68 | 0 | — |
| `pageErrors` | leer | leer | leer | leer |

Die `stuck`-Werte von Vorher hängen von der Reihenfolge ab: ein hängendes Element verfälscht die folgenden Klicks derselben Bedingung. Der Nachher-Lauf wird deshalb mit „0 erwartet“ verglichen, nicht als Differenz zu 58 bzw. 80. In allen 8 Bedingungen (wach und Ruhe, 0/1/2/4 ms) ist jeder Wert 0.

Nebenbefund ohne Soll: `renderedDragged` sinkt von 20 auf 15 (75) bzw. 18 (600). Das gezogene Element rendert nur, wenn sich die Vorschau-Position ändert; Bewegungen unter der Startschwelle (3 px) und Bewegungen, die auf dieselbe Rasterstelle fallen, ändern sie nicht. Die gespeicherte Position stimmt trotzdem mit der zuletzt gezeigten überein.

JSON-Auszug (vollständig in `drag-after.log`):

```json
{"probe":"steps","query":"default","element":"e65-0","devtoolsHook":true,"stepMs":1,"steps":20,"putsDuringGesture":0,"putsTotal":1,"lastPut":{"position3D":{"x":4,"y":-4,"z":-5.5}},"renderedDragged":15,"renderedOthers":0,"shownAtLastMove":{"x":4,"y":-4,"z":-5.5},"storedAfterRelease":{"x":4,"y":-4,"z":-5.5},"historyDelta":1,"isDraggingAfter":false,"controlsEnabledAfter":true,"cameraMoved":0,"pageErrors":[]}
{"probe":"steps","query":"n=8","element":"e61-1","devtoolsHook":true,"stepMs":1.8,"steps":20,"putsDuringGesture":0,"putsTotal":1,"lastPut":{"position3D":{"x":1.5,"y":-4,"z":-8.5}},"renderedDragged":18,"renderedOthers":0,"shownAtLastMove":{"x":1.5,"y":-4,"z":-8.5},"storedAfterRelease":{"x":1.5,"y":-4,"z":-8.5},"historyDelta":1,"isDraggingAfter":false,"controlsEnabledAfter":true,"cameraMoved":0,"pageErrors":[]}
{"probe":"click","clicks":5,"puts":0,"historyDelta":0,"isDraggingAfter":false}
{"probe":"failure","result":[{"answer":500,"puts":1,"backAtStart":true,"toast":true,"historyDelta":0},{"answer":"abort","puts":1,"backAtStart":true,"toast":true,"historyDelta":0},{"answer":200,"puts":1,"toast":false}]}
{"probe":"flat","result":[
  {"distance":20,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":0.5,"end":{"x":18.5,"y":8,"z":8.5},"endDistanceFromStart":14.9,"puts":1},
  {"distance":45,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":0,"end":{"x":-11.5,"y":8,"z":17.5},"endDistanceFromStart":29,"puts":1},
  {"distance":53.5,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":0.71,"end":{"x":-13,"y":8,"z":19},"endDistanceFromStart":31.1,"puts":1},
  {"distance":60,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":0.71,"end":{"x":-13,"y":8,"z":19},"endDistanceFromStart":31.1,"puts":1},
  {"distance":120,"element":"e23-0","start":{"x":9,"y":8,"z":-3},"maxEventMove":0.71,"end":{"x":-13,"y":8,"z":19},"endDistanceFromStart":31.1,"puts":1}]}
{"probe":"stuck","result":[
  {"condition":"awake","delayMs":0,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0},
  {"condition":"awake","delayMs":1,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0},
  {"condition":"awake","delayMs":2,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0},
  {"condition":"awake","delayMs":4,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0},
  {"condition":"rest","delayMs":0,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0},
  {"condition":"rest","delayMs":1,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0},
  {"condition":"rest","delayMs":2,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0},
  {"condition":"rest","delayMs":4,"clicks":10,"elementsMoved":0,"isDraggingAfter":0,"controlsOffAfter":0,"puts":0}]}
```

## Ergebnis

29.11.2026, nach dem Prod-Scan: Ausreißer-Abstand 30 → 60, Rand 5 → 10 (PO); der Zaun einer leeren Ebene reicht jetzt ±25.

- **THE-835 (Kosten je Schritt):** Ein Ziehschritt kostet bei 600 Elementen 1,8 ms (Soll ≤ 5 ms, vorher 31,7 ms); von 75 auf 600 Elemente wächst er um 0,8 ms (Soll ≤ 2 ms).
- **THE-835 (nur das Gezogene rendert):** Während 20 Schritten rendert kein anderes `NodeObject3D` (0 statt 74 bzw. 599), und die gespeicherte Position ist die zuletzt gezeigte.
- **THE-833 (ein `PUT`):** Eine Geste schreibt genau einmal, beim Loslassen (0 während der Geste, 1 gesamt; vorher 20 während der Geste); 5 Klicks ohne Bewegung schreiben nichts.
- **THE-836 (Rückgängig):** Eine Geste legt genau einen Rückgängig-Schritt an, 5 Klicks keinen (vorher 5).
- **THE-837 (Fehler sichtbar):** Bei Server 500 und bei ausbleibender Antwort steht das Element wieder am Start, „Position not saved“ erscheint, und der Rückgängig-Schritt ist entfernt; bei 200 erscheint keine Meldung.
- **THE-814 (Obergrenze):** Bei flachster Kamera ist der größte Schritt je Event 0,71 Einheiten (Soll ≤ 2,5; vorher bis 173,95).
- **THE-815/THE-816 (flache Sicht, Zaun):** Über den Horizont gezogen endet das Element höchstens bei (−13; 19) bzw. (18,5; 8,5), also im Zaun ±20 (vorher bis (46,5; 34,5) außerhalb der Ebene).
- **THE-853 (Loslassen beendet jede Geste):** In 80 Klicks (wach und in Ruhe, 0/1/2/4 ms) bewegt sich kein Element, `isDragging` bleibt nie true, die Kamera bleibt nie aus, kein `PUT` (vorher 58 / 36 / 36 / 68; Vergleich mit „0 erwartet“, siehe oben).
- **Kamera:** OrbitControls dreht während der Geste nicht mit (`cameraMoved` 0).
- **Nicht gemessen:** Halos bei eingeschaltetem Glow (die Proben laufen ohne Mappings und Kritikalität), die echte App mit Server und Mongo, Touch-Eingabe.
