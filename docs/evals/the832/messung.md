# THE-813 / THE-832 — Messung der Ziehgeste

- **Datum:** 29.11.2026, 19:21–19:25 (Ortszeit)
- **Rechner:** Apple M4 Max (Mac16,6); `renderer: ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)`
- **Fenster:** 1728 × 1000 bei Pixelverhältnis 2 (headless Chromium, Playwright)
- **Stand:** `77b533a` (origin/master; alle Plan-Pfade gleich 79d5d92), Branch `fix/drag-gesture`, nur die Messproben dazu, Zieh-Code unverändert
- **Last:** 1-min-Last vor dem Lauf 6,83 (vorher Spotlight-Indexierung bis 28; gewartet, bis < 8), am Ende 3,32
- **Befehl:** `npm run perf:measure -- drag` (aus `packages/client`), Rohausgabe: `drag-before.log`

## Vorher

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
| `flat`: `end` (Start (9; 8; −3)) | (20,5; 10,5) / (40; 28,5) / (46,5; 34,5) / (−26,5; −39,5) / (8; −5) | bis (46,5; 8; 34,5), außerhalb der Ebene |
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

## Ergebnis
