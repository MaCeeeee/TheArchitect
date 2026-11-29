# THE-503 — Messung Vorher und Nachher

**Messaufbau:** `packages/client/perf/README.md` · **Befehl:** `npm --prefix packages/client run perf:measure -- <table|matrix|behaviour>` · **Fenster:** 1728 × 1000 CSS-Pixel bei Pixelverhältnis 2 (3456 × 2000) · **Hardware:** ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)

GPU-Zeit je Bild ist der Median aus 40 Bildern (`EXT_disjoint_timer_query_webgl2`), gemessen in Chromium ohne Fenster.

## Ergebnis (Endstand des Branches, mit SMAA nach dem PO-Urteil)

| Zielwert | Vorher (8250ef8) | Nachher |
|---|---|---|
| Einstellung | Pixelverhältnis ≤ 2, MSAA 8, Bloom an | Pixelverhältnis ≤ 1,5, MSAA 0, SMAA an, Bloom an |
| Leerlauf ≤ 1 Bild/s (`default`, `fps at rest`) | 120 | 0 |
| In Bewegung ≤ 3 ms GPU je Bild (`default`) | 6,17 ms | 2,22 ms |
| 0 → 8 Hochrisiko bei 75 Elementen ≤ 0,5 ms Unterschied | 1,55 ms | 0,07 ms |
| 600 Elemente mit 64 Hochrisiko ≤ 10 ms GPU je Bild | 399,65 ms | 7,66 ms |
| Lichter bei 0 und 64 Hochrisiko gleich | 3 / 67 | 3 / 3 |

Werte: Median aus drei Läufen `table` im letzten Abschnitt („Kantenglättung nach PO-Urteil“). Gewählte Einstellung: Pixelverhältnis höchstens 1,5, kein Multisampling, SMAA an, Bloom an. Ohne SMAA (Stand nach dem Ring-Fix, Abschnitt „Befund aus der echten App“) waren es 1,99 ms / 0,01 ms / 6,63 ms; SMAA kostet in der Matrix 0,30 ms je Bild bei 75 Elementen.

Streuung: Die blinde Prüfung (29.11.2026, Last 2,9–3,1) maß den Stand ohne SMAA in 13 Läufen zu je 40 Bildern. 9 Läufe lagen bei 1,91–2,39 ms, 4 bei 4,57–5,88 ms; der Median liegt bei 2,2–2,4 ms. Der alte Stand sprang in 6 Läufen nie (5,99–6,19 ms). Ein einzelner Lauf kann also über 3 ms liegen; das Ziel gilt für den Median. Ursache der zweigipfligen Verteilung ist nicht untersucht (Vermutung: Taktstufe der GPU bei geringer Last).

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

## Kantenglättung nach PO-Urteil (29.11.2026)

**PO-Urteil zum Stand ohne Kantenglättung** (Pixelverhältnis 1,5, MSAA 0): „Kanten zu treppig“.

**MSAA-Kandidaten, neu gemessen** (GPU ms je Bild, drei Läufe, ohne SMAA):

| Einstellung | Lauf 1 | Lauf 2 | Lauf 3 | Median | Ziel ≤ 3,0 ms |
|---|---|---|---|---|---|
| Pixelverhältnis 1,5, MSAA 2 | 3,32 | 2,77 | 2,64 | 2,77 | Rand (Median darunter, ein Lauf darüber) |
| Pixelverhältnis 1,5, MSAA 4 | 4,14 | 3,50 | 3,57 | 3,57 | nein |
| Pixelverhältnis 1, MSAA 8 | 4,43 | 3,40 | 2,93 | 3,40 | nein |
| Pixelverhältnis 1, MSAA 4 | 2,78 | 4,26 | 3,59 | 3,59 | nein |
| Pixelverhältnis 1,5, MSAA 0 (Vergleich) | 1,91 | 2,02 | 1,98 | 1,98 | ja |

MSAA 4 und 8 reißen das 3-ms-Ziel im Median. MSAA 2 bei Pixelverhältnis 1,5 liegt am Rand: Median 2,77 ms, aber ein Lauf bei 3,32 ms, und es kostet je Lauf 0,7–1,4 ms mehr als ohne Glättung (SMAA in der Matrix: 0,30 ms). **FXAA** an derselben Stelle (letzter Effekt nach Bloom) erzeugte dunkle Höfe um die Objekte: verworfen. **SMAA** im Wegwerf-Versuch: `default` 2,85 / 2,29 / 2,32 ms, Kanten nahe am alten Bild mit Pixelverhältnis 2 und MSAA 8.

**Entscheidung (PO, 29.11.2026):** Pixelverhältnis 1,5 + SMAA, MSAA bleibt 0. Umsetzung: `smaa: true` in `renderSettings.ts`; `SceneEffects.tsx` hängt `<SMAA />` hinter `<Bloom />` in denselben EffectComposer (SMAA ist ein Faltungseffekt und läuft deshalb in einem eigenen EffectPass nach Bloom; daher die 3 zusätzlichen Draw-Calls). Messaufbau: URL-Parameter `aa=none|smaa`; die MSAA-Zeilen der Matrix laufen jetzt mit `aa=none`, damit sie weiter MSAA allein messen.

**Tabelle, drei Läufe** (Last 1 min vor dem Lauf):

Lauf 1 (Last 3,72):

| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest | buffer |
|---|---|---|---|---|---|---|---|---|---|
| default | 75 | 0 | 3 | 273 | 2.22 | 1.1 | 120 | 0 | 2592 x 1500 |
| 10% high risk | 75 | 8 | 3 | 281 | 2.24 | 1.2 | 119.9 | 0 | 2592 x 1500 |
| 8 copies | 600 | 0 | 3 | 1309 | 7.62 | 4.6 | 119.4 | 0 | 2592 x 1500 |
| 8 copies, 10% high risk | 600 | 64 | 3 | 1352 | 7.8 | 4.7 | 119.4 | 0 | 2592 x 1500 |

Lauf 2 (Last 3,42):

| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest | buffer |
|---|---|---|---|---|---|---|---|---|---|
| default | 75 | 0 | 3 | 273 | 2.22 | 1.1 | 120 | 0 | 2592 x 1500 |
| 10% high risk | 75 | 8 | 3 | 281 | 2.29 | 1.2 | 120 | 0 | 2592 x 1500 |
| 8 copies | 600 | 0 | 3 | 1309 | 7.51 | 4.7 | 119.4 | 0 | 2592 x 1500 |
| 8 copies, 10% high risk | 600 | 64 | 3 | 1352 | 7.41 | 4.8 | 119.9 | 0 | 2592 x 1500 |

Lauf 3 (Last 3,89; danach 2,98):

| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest | buffer |
|---|---|---|---|---|---|---|---|---|---|
| default | 75 | 0 | 3 | 273 | 2.21 | 1.1 | 119.9 | 0 | 2592 x 1500 |
| 10% high risk | 75 | 8 | 3 | 281 | 2.32 | 1.1 | 120 | 0 | 2592 x 1500 |
| 8 copies | 600 | 0 | 3 | 1309 | 7.64 | 4.9 | 115.9 | 0 | 2592 x 1500 |
| 8 copies, 10% high risk | 600 | 64 | 3 | 1352 | 7.66 | 4.7 | 119.3 | 0 | 2592 x 1500 |

Median: `default` 2,22 ms (≤ 3,0), `10% high risk` 2,29 ms, Abstand 0 → 8 Hochrisiko je Lauf 0,02 / 0,07 / 0,11 ms (Median 0,07; ≤ 0,5), `8 copies, 10% high risk` 7,66 ms (≤ 10), Lichter 3 in allen Zeilen, `fps at rest` 0 in allen Zeilen. SMAA kostet 3 Draw-Calls je Bild (273 statt 270). Keiner der drei Läufe sprang in die obere Gruppe von 4,6–5,9 ms, die die blinde Prüfung beim Stand ohne SMAA sah; bei drei Läufen schließt das den Sprung nicht aus.

**Matrix** (Last 2,98 vor, 3,04 nach dem Lauf; MSAA-Zeilen mit `aa=none`):

| settings | GPU ms | buffer |
|---|---|---|
| dpr 2, msaa 8 | 6.09 | 3456 x 2000 |
| dpr 2, msaa 4 | 6.26 | 3456 x 2000 |
| dpr 2, msaa 2 | 4.69 | 3456 x 2000 |
| dpr 2, msaa 0 | 3.24 | 3456 x 2000 |
| dpr 1.5, msaa 8 | 3.5 | 2592 x 1500 |
| dpr 1.5, msaa 4 | 3.7 | 2592 x 1500 |
| dpr 1.5, msaa 2 | 2.63 | 2592 x 1500 |
| dpr 1.5, msaa 0 | 2.09 | 2592 x 1500 |
| dpr 1, msaa 8 | 2.97 | 1728 x 1000 |
| dpr 1, msaa 4 | 4.61 | 1728 x 1000 |
| dpr 1, msaa 2 | 3.87 | 1728 x 1000 |
| dpr 1, msaa 0 | 2.16 | 1728 x 1000 |
| dpr 1.5, msaa 0, no smaa | 2.07 | 2592 x 1500 |
| dpr 1.5, msaa 0, smaa | 2.37 | 2592 x 1500 |
| dpr 2, no post-processing | 1.14 | 3456 x 2000 |

**Verhaltensproben** (Last 2,95 vor dem Lauf), mit SMAA:

```json
{
  "wakeLatency": {
    "pointermove": 8,
    "wheel": 7.8,
    "click": 6.6,
    "keydown": 6.1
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
    "overlayShown": true,
    "overlayGone": true,
    "framesAfterRestore": 234,
    "contextLost": false
  },
  "pageErrors": []
}
```

Alle Erwartungen wie in S2 erfüllt (wakeLatency < 50 ms, storeWake > 30 Bilder und Skala 1,15, Salienz 0,18, Flug Abstand 0, Sofortflug stillMoving 0, Label < 8 px, Kontextverlust true / true / ≥ 1 / false, keine Seitenfehler).

**Kontextverlust mit SMAA, Bild:** Eigene Probe (`risk=0.1`): Bildschirmfoto in Ruhe, dann `__perf.contextLoss()`, 5 s Ruhe, zweites Bildschirmfoto. Mit `aa=smaa` 0 geänderte Pixel zwischen vorher und nach der Wiederherstellung; das wiederhergestellte Bild unterscheidet sich weiter in 121 731 Pixeln von `aa=none`. SMAA ist nach dem Wiederherstellen also noch aktiv, keine Seitenfehler.

**Asynchrone SMAA-Texturen und `frameloop="demand"`:** `SMAAEffect` (postprocessing 6.38.3) lädt seine zwei Nachschlagetexturen aus Data-URLs über `Image` und setzt sie erst im `load`-Ereignis. Käme das Ereignis nach dem Einschlafen des Reglers, bliebe das erste Bild ungeglättet bis zum nächsten Wecken. Probe (`risk=0.1`, Zeitstempel ab Seitenstart, Hook auf `HTMLImageElement.src` und `__sceneGovernor.isAwake()`):

| Ereignis | `aa=smaa` |
|---|---|
| Szene eingehängt, Regler wach | 822,7 ms |
| SMAA-Bilder gesetzt → geladen (64 × 16, 160 × 560) | 819,7 → 824,4 ms; zweite Instanz 857 → 942,4 ms |
| Regler schläft ein | 3871,9 ms |
| erstes Bildschirmfoto | 1178,5 ms |

Die Texturen sind rund 3 s vor dem Einschlafen da. Erstes Bildschirmfoto gegen Bildschirmfoto nach 5 s Ruhe gegen Bildschirmfoto nach erneutem Wecken und Ruhe: je 0 geänderte Pixel. Gegen `aa=none` zum selben Zeitpunkt: 121 731 geänderte Pixel, Kanten in der Vergrößerung sichtbar geglättet. Kein Befund, kein Eingriff nötig. Der Modus `shot` wartet nach `ready` (Einhängen + 0,5 s) 3 s, fotografiert also kurz nach dem Einschlafen; das Bild ist dasselbe.

**Echte App:** Demo-Projekt (Enterprise Banking Platform), klassische Ansicht, Standardkamera, Client :3001 (Vite dev, Worktree), API :4000, Playwright headless 1728 × 1000, DPR 2. Nach 5 s Ruhe fotografiert; `__sceneGovernor.isAwake()` nach 5 s und 6 s `false`; keine Seitenfehler (12 × 401 und 1 × ERR_FAILED in der Konsole wie schon in den Proben vor dieser Änderung). Kanten der Kegel und Ebenenränder gegenüber dem Bild ohne SMAA sichtbar geglättet.

Bild: `nachher-smaa.png` (`shot --query "risk=0.1"`, 3456 × 2000).
