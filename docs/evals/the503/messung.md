# THE-503 — Messung Vorher und Nachher

**Messaufbau:** `packages/client/perf/README.md` · **Befehl:** `npm --prefix packages/client run perf:measure -- <table|matrix|behaviour>` · **Fenster:** 1728 × 1000 CSS-Pixel bei Pixelverhältnis 2 (3456 × 2000) · **Hardware:** ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)

GPU-Zeit je Bild ist der Median aus 40 Bildern (`EXT_disjoint_timer_query_webgl2`), gemessen in Chromium ohne Fenster.

## Ergebnis (Endstand des Branches, nach dem Ring-Fix)

| Zielwert | Vorher (8250ef8) | Nachher |
|---|---|---|
| Leerlauf ≤ 1 Bild/s (`default`, `fps at rest`) | 120 | 0 |
| In Bewegung ≤ 3 ms GPU je Bild (`default`) | 6,17 ms | 1,99 ms |
| 0 → 8 Hochrisiko bei 75 Elementen ≤ 0,5 ms Unterschied | 1,55 ms | 0,01 ms |
| 600 Elemente mit 64 Hochrisiko ≤ 10 ms GPU je Bild | 399,65 ms | 6,63 ms |
| Lichter bei 0 und 64 Hochrisiko gleich | 3 / 67 | 3 / 3 |

Werte aus der Tabelle im letzten Abschnitt („Befund aus der echten App“). Gewählte Einstellung: Pixelverhältnis höchstens 1,5, kein Multisampling, Bloom an (Abschnitt „Auflösung und Multisampling einzeln“).

Streuung: Die blinde Prüfung (29.11.2026, Last 2,9–3,1) maß den ausgelieferten Stand in 13 Läufen zu je 40 Bildern. 9 Läufe lagen bei 1,91–2,39 ms, 4 bei 4,57–5,88 ms; der Median liegt bei 2,2–2,4 ms. Der alte Stand sprang in 6 Läufen nie (5,99–6,19 ms). Ein einzelner Lauf kann also über 3 ms liegen; das Ziel gilt für den Median. Ursache der zweigipfligen Verteilung ist nicht untersucht (Vermutung: Taktstufe der GPU bei geringer Last).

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

Bildrate im Leerlauf: rund 100 Bilder/s (`frameloop: 'always'`), damals in der Browser-Fläche der Desktop-App gemessen. Im Messaufbau ohne Fenster sind es 120 Bilder/s (Tabelle darunter).

## Vorher, neu gemessen (origin/master 8250ef8 plus Messaufbau, Einstellungen unverändert)

| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest | buffer |
|---|---|---|---|---|---|---|---|---|---|
| default | 75 | 0 | 3 | 270 | 6.17 | 0.9 | 120 | 120 | 3456 x 2000 |
| 10% high risk | 75 | 8 | 11 | 270 | 7.72 | 1 | 120 | 120 | 3456 x 2000 |
| 8 copies | 600 | 0 | 3 | 1306 | 8.63 | 4.7 | 119.8 | 120 | 3456 x 2000 |
| 8 copies, 10% high risk | 600 | 64 | 67 | 1306 | 399.65 | 4.9 | 7 | 5 | 3456 x 2000 |

Fußnote: Die Zeile `8 copies` (8,63 ms) wurde bei einer Last von 19–25 gemessen (Load Average, Spotlight-Indexierung). In sechs Läufen unter dieser Last lag sie zwischen 8,1 und 11,3 ms, bei einer Last von rund 5 bei 7,3 ms.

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

Befund: Bei einem WebGL-Kontextverlust stürzt die Szene ab (`contextLoss`). Behoben, indem die Nachbearbeitung (Bloom) in eine memoisierte Komponente zog (`SceneEffects.tsx`): Der Hinweis „Restoring 3D view“ rendert `Scene` neu, die Nachbearbeitung baut ihre Pässe dabei nicht mehr auf dem verlorenen Kontext neu.

Nach der Behebung besteht `contextLoss`:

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

75 Elemente, kein Hochrisiko, Bloom an (außer in der letzten Zeile). Last (Load Average, 1 Minute) vor dem Lauf 2,41, danach 3,79.

| settings | GPU ms | buffer |
|---|---|---|
| dpr 2, msaa 8 | 6.13 | 3456 x 2000 |
| dpr 2, msaa 4 | 6.21 | 3456 x 2000 |
| dpr 2, msaa 2 | 4.61 | 3456 x 2000 |
| dpr 2, msaa 0 | 3.21 | 3456 x 2000 |
| dpr 1.5, msaa 8 | 4.86 | 2592 x 1500 |
| dpr 1.5, msaa 4 | 3.52 | 2592 x 1500 |
| dpr 1.5, msaa 2 | 2.75 | 2592 x 1500 |
| dpr 1.5, msaa 0 | 2.24 | 2592 x 1500 |
| dpr 1, msaa 8 | 3.25 | 1728 x 1000 |
| dpr 1, msaa 4 | 3.96 | 1728 x 1000 |
| dpr 1, msaa 2 | 3.76 | 1728 x 1000 |
| dpr 1, msaa 0 | 3.13 | 1728 x 1000 |
| dpr 2, no post-processing | 1.14 | 3456 x 2000 |

Gegenproben: Die Spalte `buffer` zeigt je Pixelverhältnis 3456 × 2000, 2592 × 1500 und 1728 × 1000. Die Zeile `dpr 2, msaa 8` (6,13 ms) liegt 0,6 % unter dem Lauf `default` aus dem Vorher-Stand (6,17 ms).

Die Zeilen mit `dpr 1` liegen alle über `dpr 1.5, msaa 0`. Das passt zum Herunter-Takten der GPU bei sehr geringer Last (siehe Plan, Task 5 Step 2); für die Regel ist es ohne Folge, weil keine `dpr 1`-Zeile die Schwelle hält.

**Regel:** Unter allen Kombinationen mit GPU-Zeit ≤ 2,7 ms gewinnt die mit dem höchsten `dpr`, bei Gleichstand das höhere `msaa`. Bloom bleibt an. Unter 2,7 ms liegt nur `dpr 1.5, msaa 0` (2,24 ms); `dpr 1.5, msaa 2` verfehlt die Schwelle knapp (2,75 ms).

**Gewählt: `maxDpr` 1,5, `multisampling` 0, Bloom an.**

Drei Wiederholungen (`table --query "dpr=1.5&msaa=0"`, Zeile `default`, Last vor den Läufen 4,13 / 3,96 / 3,81):

| Wiederholung | GPU ms | buffer |
|---|---|---|
| 1 | 1.89 | 2592 x 1500 |
| 2 | 1.99 | 2592 x 1500 |
| 3 | 1.95 | 2592 x 1500 |

Der höchste Wert (1,99 ms) liegt unter 3,0 ms. Die Wahl gilt.

## Nachher S1 (Task 8)

Neue Standardwerte (`maxDpr` 1,5, `multisampling` 0, Bloom an) und Risiko-Ring statt Punktlicht. Last (Load Average, 1 Minute) vor dem Lauf 3,59, danach 3,65.

| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest | buffer |
|---|---|---|---|---|---|---|---|---|---|
| default | 75 | 0 | 3 | 270 | 2.03 | 1.1 | 120 | 120 | 2592 x 1500 |
| 10% high risk | 75 | 8 | 3 | 278 | 2.08 | 1.2 | 120 | 120 | 2592 x 1500 |
| 8 copies | 600 | 0 | 3 | 1306 | 6.08 | 4.8 | 119.9 | 120 | 2592 x 1500 |
| 8 copies, 10% high risk | 600 | 64 | 3 | 1349 | 6.46 | 4.8 | 119.4 | 120 | 2592 x 1500 |

Erwartungen:

| Erwartung | Soll | Ist | erfüllt |
|---|---|---|---|
| `default` GPU (THE-828) | ≤ 3,0 ms | 2,03 ms | ja |
| `lights` in allen vier Zeilen (THE-829) | 3 | 3 / 3 / 3 / 3 | ja |
| `8 copies, 10% high risk` GPU (THE-829) | ≤ 10 ms | 6,46 ms (vorher 399,65) | ja |
| `10% high risk` minus `default` (THE-829) | ≤ 0,5 ms | 0,05 ms | ja |

Beobachtung: Jeder Ring kostet einen Draw-Call (75 Elemente: +8 bei 8 Hochrisiko). Bei 600 Elementen und 64 Hochrisiko sind es +43, nicht +64; vermutlich liegen die übrigen Ringe außerhalb des Bildausschnitts (Frustum-Culling). Nicht weiter untersucht, weil keine Erwartung davon abhängt.

Bild: `nachher-s1.png` (`shot --query "risk=0.1"`, 3456 × 2000).

## Nachher S2 (Task 12)

Leerlauf-Regler aktiv (`frameloop="demand"`, Ruhe 3 s nach dem letzten Wecksignal), Einstellungen wie in S1. Last (Load Average, 1 Minute) vor dem Lauf `table` 2,17, danach 1,87; vor dem Lauf `behaviour` 1,96, danach 2,04.

| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest | buffer |
|---|---|---|---|---|---|---|---|---|---|
| default | 75 | 0 | 3 | 270 | 1.98 | 1 | 120 | 0 | 2592 x 1500 |
| 10% high risk | 75 | 8 | 3 | 278 | 2.51 | 1.2 | 120 | 0 | 2592 x 1500 |
| 8 copies | 600 | 0 | 3 | 1306 | 6.96 | 5 | 119.4 | 0 | 2592 x 1500 |
| 8 copies, 10% high risk | 600 | 64 | 3 | 1349 | 5.86 | 4.7 | 119.4 | 0 | 2592 x 1500 |

Verhaltensproben (jede wartet zuerst 4 Sekunden, bis die Szene ruht, und belegt damit das Wecken aus der Ruhe):

```json
{
  "wakeLatency": {
    "pointermove": 9.8,
    "wheel": 7.2,
    "click": 6.9,
    "keydown": 6.9
  },
  "storeWake": {
    "framesAfterStoreChange": 179,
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
    "overlayShown": true,
    "overlayGone": true,
    "framesAfterRestore": 234,
    "contextLost": false
  },
  "pageErrors": []
}
```

Erwartungen:

| Erwartung | Soll | Ist | erfüllt |
|---|---|---|---|
| `fps after input` in `default`, `10% high risk`, `8 copies` (THE-827) | > 30 | 120 / 120 / 119,4 | ja |
| `fps at rest` in `default`, `10% high risk`, `8 copies` (THE-827) | ≤ 1 | 0 / 0 / 0 | ja |
| `default` GPU | ≤ 3,0 ms | 1,98 ms | ja |
| `8 copies, 10% high risk` GPU und `fps at rest` | ≤ 10 ms, ≤ 1 | 5,86 ms, 0 | ja |
| `wakeLatency` pointermove / wheel / click / keydown | je < 50 ms | 9,8 / 7,2 / 6,9 / 6,9 | ja |
| `storeWake.framesAfterStoreChange` | > 30 | 179 | ja |
| `storeWake.selectedScale` | 1,13–1,16 | 1,15 | ja |
| `salience.recededOpacity` | 0,17–0,19 | 0,18 | ja |
| `flight.moved`, `flight.distanceToTarget` | > 1, < 0,05 | 32,03, 0 | ja |
| `instantFlight.moved`, `instantFlight.stillMoving` | > 1, < 0,01 | 21,25, 0 | ja |
| `labelSync.labelOffsetPx` | < 8 | 0 | ja |
| `contextLoss` overlayShown / overlayGone / framesAfterRestore / contextLost (THE-831) | true / true / ≥ 1 / false | true / true / 234 / false | ja |
| `pageErrors` | `[]` | `[]` | ja |

Zielwerte aus THE-503:

Stand vor dem Ring-Fix; den Endstand zeigt der Abschnitt „Ergebnis“ oben.

| Zielwert | Vorher (8250ef8) | Nachher S2 (vor dem Ring-Fix) |
|---|---|---|
| Leerlauf ≤ 1 Bild/s (`default`, `fps at rest`) | 120 | 0 |
| In Bewegung ≤ 3 ms GPU je Bild (`default`) | 6,17 ms | 1,98 ms |
| 600 Elemente mit 64 Hochrisiko ≤ 10 ms GPU je Bild | 399,65 ms | 5,86 ms |

Beobachtung: In diesem Lauf liegt `8 copies` (6,96 ms) über `8 copies, 10% high risk` (5,86 ms), in S1 war es umgekehrt (6,08 / 6,46 ms). `10% high risk` liegt 0,53 ms über `default` (S1: 0,05 ms). Der Regler ändert nichts an dem, was ein Bild zeichnet; beide Abweichungen sehe ich als Streuung einzelner Läufe. Gegenprobe: ein zweiter Lauf `table` direkt danach (Last 1,53 vor, 1,66 nach dem Lauf) ergab `default` 2,04, `10% high risk` 2,07 (Abstand 0,03 ms), `8 copies` 6,91, `8 copies, 10% high risk` 6,77 ms; `fps at rest` wieder 0 in allen vier Zeilen. Keine Erwartung von Task 12 hängt davon ab.

## Befund aus der echten App (Ring)

**Eingabe:** Demo-Projekt (Enterprise Banking Platform), klassische Projektansicht, Standardkamera (20, 15, 20), Client :3001 (Vite dev), Playwright headless, 1728×1000, DPR 2.

**Erwartet:** Jedes Element mit Risiko high/critical zeigt seinen Ring.

**Ist (vor dem Fix):** Ringe sichtbar bei Business x = −5…1 und links in Application/Technology. Ohne Ring: Risk Management (high, x = 7), Wealth Management (high, x = 3), HashiCorp Vault (critical, x = 5). In Nahaufnahme (F) war der Ring da.

**Ursache (gemessen, nicht vermutet):** Hook auf `Object3D.prototype.onBeforeRender` im laufenden Client; er schreibt die tatsächliche Zeichenreihenfolge von Ringen und Ebenen eines Bildes mit. Der Ring war transparent (`transparent`, `opacity 0.9`) und lag in derselben transparenten Liste wie die Ebenen aus `LayerPlane.tsx` (30 × 30, `transparent`, `opacity 0.05`, `depthWrite` Standard = true, Mitte bei x = 0). Three sortiert diese Liste nach der Entfernung der Objektmitte. Ausschnitt der Reihenfolge vorher:

```
… PLANE(0,0,0) RING(-5,8,0) RING(5,-4,0) … PLANE(0,12,0) RING(3,8,0) PLANE(0,16,0) RING(7,8,0)
```

Business liegt im Client bei y = 8, Technology bei y = −4. Die Ringe von Wealth (3,8,0) und Risk Management (7,8,0) kommen nach der Strategy-Ebene (y = 12). Der Ring von Vault (5,−4,0) kommt nach der Application-Ebene (y = 0). Jede dieser Ebenen liegt zwischen Kamera (y = 15) und Ring und hat ihre Tiefe schon über die ganze Fläche geschrieben. Der Ring scheitert am Tiefentest. Ringe, die vor der Ebene über ihnen gezeichnet werden (Mitte weiter weg als die Ebenenmitte, also x ≤ 1), bleiben sichtbar. Dass Ring und eigene Ebene in einer Höhe liegen, ist nicht die Ursache: Die obere Hälfte des Torus liegt immer über der eigenen Ebene.

**Fix:** Der Ring ist opak (`RISK_RING_MATERIAL = { transparent: false, depthWrite: true }` in `riskIndicator.ts`, von `NodeObject3D.tsx` gespreizt). Opake Objekte zeichnet three vor allen transparenten. Der Ring steht damit im Tiefenpuffer, bevor irgendeine Ebene gezeichnet wird. Eine Ebene kann ihn nur noch mit 5 % Deckkraft tönen, nie verdecken. Das gilt unabhängig vom Kamerawinkel, weil die Reihenfolge opak vor transparent nicht von der Kamera abhängt: von oben, von unten und streifend. Kein Epsilon, kein Anheben, Ebene und Drag-Handler unverändert, `raycast={() => null}` bleibt.

Reihenfolge nachher: alle 13 Ringe zuerst (opak), dann die 8 Ebenen.

**Sichtprobe nachher:** Standardkamera zeigt Ringe an allen drei Elementen. Kamera tief (22.6, 2.4, 22.6): unter der Business-Ebene und fast streifend zur Application-Ebene; alle 13 Ringe sichtbar. Kamera senkrecht von oben (0, 32, 0): alle sichtbar.

**Tabelle nachher** (Last 1 min 2,48 vor, 2,18 nach dem Lauf):

| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest |
|---|---|---|---|---|---|---|---|---|
| default | 75 | 0 | 3 | 270 | 1.99 | 1.1 | 120 | 0 |
| 10% high risk | 75 | 8 | 3 | 278 | 2 | 1.1 | 120 | 0 |
| 8 copies | 600 | 0 | 3 | 1306 | 6.78 | 4.5 | 119.4 | 0 |
| 8 copies, 10% high risk | 600 | 64 | 3 | 1349 | 6.63 | 4.8 | 119.2 | 0 |

Puffer bei diesen Standardwerten: 2592 × 1500 (Pixelverhältnis 1,5; von der blinden Prüfung bestätigt).

`default` 1,99 ms (≤ 3,0), Abstand 0 → 8 Hochrisiko 0,01 ms (≤ 0,5), 600/64 6,63 ms (≤ 10), Lichter 3 in allen Zeilen, `fps at rest` 0. Bild: `nachher-s2.png` (`shot --query "risk=0.1"`).
