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
