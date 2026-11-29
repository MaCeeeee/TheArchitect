# Perf harness for the 3D scene

Mounts the real `Scene.tsx` with the self-model as fixture. No server, no login.

## Measure (one command)

```bash
npm --prefix packages/client run perf:measure -- table
```

The command (and `perf`) builds `packages/shared` first if its `dist` is missing (fresh checkout). Starts the harness, opens it in headless Chromium (Playwright) at 1728 × 1000 with pixel ratio 2, measures, prints a Markdown table and stops.

| Mode | What it does |
|---|---|
| `table` | four standard runs: default, 10% high risk, 8 copies, 8 copies with 10% high risk. `--query "n=8"` runs that one row instead |
| `matrix` | GPU time for pixel ratio 2 / 1.5 / 1 times multisampling 8 / 4 / 2 / 0 (all without SMAA), pixel ratio 1.5 without MSAA with and without SMAA, plus one run without post-processing |
| `behaviour` | probes: each kind of input draws a frame at once, a store change wakes the scene, the salience transition finishes, camera flights land in both tempi, the label sits on its element, context loss recovers |
| `shot --out file.png` | screenshot at full resolution; `--query` picks the run |

If Chromium is missing: `npx playwright install chromium`. If port 3077 is taken: `--port 3078`.

## Look at it yourself

```bash
npm --prefix packages/client run perf
```

Open `http://localhost:3077/perf.html`. Press **Measure**, or call `await __perf.run()` in the console.

## URL parameters

| Parameter | Meaning | Default |
|---|---|---|
| `n` | copies of the model side by side (8 = 600 elements) | 1 |
| `risk` | share of high-risk elements (0.1 = every tenth) | 0 |
| `display` | emulate a display with this pixel ratio (for a browser on a non-Retina screen) | the real ratio |
| `dpr` | override: upper bound of the pixel ratio | from `renderSettings.ts` |
| `msaa` | override: MSAA samples (0, 2, 4, 8) | from `renderSettings.ts` |
| `bloom` | override: `0` switches post-processing off (bloom and SMAA) | on |
| `aa` | override: `none` switches the SMAA pass off, `smaa` switches it on | from `renderSettings.ts` (SMAA on) |

`?dpr=2&msaa=8&aa=none` reproduces the settings before THE-828. `?aa=none` shows the default without SMAA (the image the PO judged too jagged).

## Functions on `window.__perf`

- `ready` — promise; resolves when the canvas is mounted. Await it first.
- `run()` — environment, draw calls, lights, GPU and CPU time per frame, frame rate after one input and at rest.
- `behaviour()` — the probes of the `behaviour` mode. Takes about a minute. Reload afterwards.
- `gpu()`, `fps(seconds)`, `idleAfterInput()`, `frameInfo()`, `dragStep()`, `env()` — the single measurements.

## Pitfalls

- **The page must be visible** when you open it by hand. A hidden tab throttles `requestAnimationFrame`; the canvas is then never set up and `gpu()` returns no samples. `perf:measure` does not have this problem.
- **A window resize resets the pixel ratio.** The canvas re-reads `window.devicePixelRatio` on every resize and on every re-render. A ratio set by hand in the console does not last. Use `?display=2`, which overrides the property.
- **Compare only equal windows.** The reference is 1728 × 1000 at pixel ratio 2 (3456 × 2000).
- **GPU numbers are hardware numbers.** The reference machine is an Apple M4 Max. On other hardware compare ratios, not milliseconds.
- **`frameInfo()` and `gpu()` restart the scene clock.** Pulses jump once. That does not affect the numbers.

## Fixture

`src/perf/model.json` comes from `thearchitect-self-architecture.csv` (75 elements, 74 connections). Rebuild it with `node perf/build-model.mjs` from `packages/client`.

## Drag probes (THE-813 / THE-832)

```bash
npm --prefix packages/client run perf:measure -- drag            # all probes, about 4 minutes
npm --prefix packages/client run perf:measure -- drag --probe steps --query "n=8"
```

Real (trusted) Playwright mouse, no server: the probe sets the project id `perf` and answers every request under `/projects/perf/` itself, so it can count the PUTs of a gesture.

| Probe | What it shows |
|---|---|
| `steps` | one gesture of 20 moves: `stepMs` (pointermove until React has finished, minus the frame drawn in between), PUTs during and after the gesture, NodeObject3D renders of other elements (React DevTools hook), stored vs. shown position, undo steps, camera moved |
| `click` | 5 clicks without a move: PUTs and undo steps |
| `failure` | the server answers 500 / the request fails with a network error (`route.abort`; the 30 s timeout itself is not exercised) / answers 200: element back at the start, toast "Position not saved", undo steps |
| `flat` | flattest camera (polar π/2.1) at D 20–120: largest move of one event after grabbing at the mesh edge, end position after a sweep past the horizon |
| `stuck` | 80 clicks with 0/1/2/4 ms between press and release, awake and at rest, then 5 moves without a button: elements moved, `isDragging`, controls off |

`stepMs` before THE-832 was a store write per move; the probe measures the same span (input until React is done) on whatever path the scene takes, so before and after are comparable. Chrome delivers mouse moves right before the next frame; the frame is subtracted.
