# THE-503 — Messung Vorher und Nachher

**Messaufbau:** `packages/client/perf/README.md` · **Befehl:** `npm --prefix packages/client run perf:measure -- <table|matrix|behaviour>` · **Fenster:** 1728 × 1000 CSS-Pixel bei Pixelverhältnis 2 (3456 × 2000) · **Hardware:** ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)

GPU-Zeit je Bild ist der Median aus 40 Bildern (`EXT_disjoint_timer_query_webgl2`), gemessen in Chromium ohne Fenster.

## Vorher-Stand vom 27.11.2026 (Pre-Flight, Messaufbau im Scratchpad, master 1f727c6, Apple M4 Max)

| Lauf | GPU je Bild |
|---|---|
| 75 Elemente, wie ausgeliefert | 6,2 ms |
| 75 Elemente, ohne EffectComposer | 2,3 ms |
| 75 Elemente, Pixelverhältnis 1, ohne EffectComposer | 0,8 ms |
| 600 Elemente, wie ausgeliefert | 7,5 ms |
| 75 Elemente, 9 Punktlichter | 7,8 ms |
| 225 Elemente, 25 Punktlichter | 27,2 ms |
| 600 Elemente, 65 Punktlichter | 370 ms |

Bildrate im Leerlauf: rund 100 Bilder/s (`frameloop: 'always'`).

## Vorher, neu gemessen (origin/master 8250ef8 plus Messaufbau, Einstellungen unverändert)

| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest | buffer |
|---|---|---|---|---|---|---|---|---|---|
| default | 75 | 0 | 3 | 270 | 6.17 | 0.9 | 120 | 120 | 3456 x 2000 |
| 10% high risk | 75 | 8 | 11 | 270 | 7.72 | 1 | 120 | 120 | 3456 x 2000 |
| 8 copies | 600 | 0 | 3 | 1306 | 8.63 | 4.7 | 119.8 | 120 | 3456 x 2000 |
| 8 copies, 10% high risk | 600 | 64 | 67 | 1306 | 399.65 | 4.9 | 7 | 5 | 3456 x 2000 |

Verhaltensproben:

```json
{
  "wakeLatency": {
    "pointermove": 7.1,
    "wheel": 8.5,
    "click": 7.1,
    "keydown": 7.1
  },
  "storeWake": {
    "framesAfterStoreChange": 180,
    "selectedScale": 1.15
  },
  "salience": {
    "recededOpacity": 0.18
  },
  "flight": {
    "moved": 32.03,
    "distanceToTarget": 0
  },
  "instantFlight": {
    "moved": 21.25,
    "stillMoving": 0
  },
  "labelSync": {
    "labelOffsetPx": 0
  },
  "contextLoss": {
    "overlayShown": false,
    "overlayGone": true,
    "framesAfterRestore": 0,
    "contextLost": true
  },
  "pageErrors": [
    "TypeError: Cannot read properties of null (reading 'alpha')",
    "TypeError: Cannot read properties of null (reading 'alpha')",
    "TypeError: Cannot read properties of null (reading 'alpha')",
    "TypeError: Cannot read properties of null (reading 'alpha')"
  ]
}
```

Befund: Bei einem WebGL-Kontextverlust stürzt die Szene ab (`contextLoss`). Behoben in Task 4a.

Nach Task 4a: `contextLoss` besteht:

```json
{
  "contextLoss": {
    "overlayShown": true,
    "overlayGone": true,
    "framesAfterRestore": 233,
    "contextLost": false
  },
  "pageErrors": []
}
```

## Auflösung und Multisampling einzeln (Task 5)

## Nachher S1 (Task 8)

## Nachher S2 (Task 12)
