// Runs the perf harness in headless Chromium and prints the numbers.
// Usage (from packages/client): node perf/run-perf.mjs <table|matrix|behaviour|shot|drag> [--query "n=8&risk=0.1"] [--probe steps|click|stuck|failure|flat] [--out file] [--port 3077]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import './ensure-shared.mjs';
import * as dragProbes from './drag-probes.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] ?? 'table';
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

// Reference setup of all THE-503 numbers: window 1728 x 1000 on a display with pixel ratio 2.
const VIEWPORT = { width: 1728, height: 1000 };
const DEVICE_SCALE_FACTOR = 2;

const TABLE_RUNS = [
  ['default', ''],
  ['10% high risk', 'risk=0.1'],
  ['8 copies', 'n=8'],
  ['8 copies, 10% high risk', 'n=8&risk=0.1'],
];
// The MSAA rows pass aa=none so they measure multisampling alone, as before SMAA was the default.
const MATRIX_RUNS = [2, 1.5, 1]
  .flatMap((dpr) => [8, 4, 2, 0].map((msaa) => [`dpr ${dpr}, msaa ${msaa}`, `dpr=${dpr}&msaa=${msaa}&aa=none`]))
  .concat([
    ['dpr 1.5, msaa 0, no smaa', 'dpr=1.5&msaa=0&aa=none'],
    ['dpr 1.5, msaa 0, smaa', 'dpr=1.5&msaa=0&aa=smaa'],
    ['dpr 2, no post-processing', 'dpr=2&bloom=0'],
  ]);

const server = await createServer({
  configFile: path.join(HERE, 'vite.perf.config.mts'),
  server: { port: Number(arg('port') ?? 3077) },
  logLevel: 'error',
});
await server.listen();
const base = `http://localhost:${server.config.server.port}/perf.html`;

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: DEVICE_SCALE_FACTOR });

async function open(query) {
  const page = await context.newPage();
  await page.goto(query ? `${base}?${query}` : base);
  await page.waitForFunction(() => window.__perf && window.__perf.mounted(), null, { timeout: 60000 });
  await page.evaluate(() => window.__perf.ready);
  return page;
}

try {
  if (mode === 'table') {
    const query = arg('query');
    const runs = query !== undefined ? [[query || 'default', query]] : TABLE_RUNS;
    console.log('| run | elements | high risk | lights | draw calls | GPU ms | CPU ms | fps after input | fps at rest | buffer |');
    console.log('|---|---|---|---|---|---|---|---|---|---|');
    for (const [label, q] of runs) {
      const page = await open(q);
      const r = await page.evaluate(() => window.__perf.run());
      console.log(
        `| ${label} | ${r.env.elements} | ${r.env.highRisk} | ${r.frame.lights} | ${r.frame.calls} | ${r.gpu.gpuMs ?? r.gpu.error} | ${r.gpu.cpuMs ?? ''} | ${r.idle.awakeFps} | ${r.idle.restingFps} | ${r.env.buffer.join(' x ')} |`,
      );
      if (label === runs[0][0]) console.error(`renderer: ${r.env.renderer}`);
      await page.close();
    }
  } else if (mode === 'matrix') {
    console.log('| settings | GPU ms | buffer |');
    console.log('|---|---|---|');
    for (const [label, q] of MATRIX_RUNS) {
      const page = await open(q);
      const g = await page.evaluate(() => window.__perf.gpu());
      console.log(`| ${label} | ${g.gpuMs ?? g.error} | ${(g.buffer ?? []).join(' x ')} |`);
      await page.close();
    }
  } else if (mode === 'behaviour') {
    const page = await open(arg('query') ?? '');
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    const b = await page.evaluate(() => window.__perf.behaviour());
    console.log(JSON.stringify({ ...b, pageErrors: errors }, null, 2));
    await page.close();
  } else if (mode === 'shot') {
    const out = arg('out');
    if (!out) throw new Error('shot needs --out <file.png>');
    const page = await open(arg('query') ?? '');
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.resolve(out) });
    console.log(`screenshot: ${path.resolve(out)}`);
    await page.close();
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
  }
} finally {
  await browser.close();
  await server.close();
}
