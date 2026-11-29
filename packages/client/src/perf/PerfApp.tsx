// Perf harness page: the real Scene with the self-model as fixture, no backend.
// URL parameters: n (copies), risk (share of high-risk elements), display (emulate
// a display with this pixel ratio), dpr / msaa / bloom / aa (render overrides).
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Scene from '../components/3d/Scene';
import { resolveRenderSettings, type RenderSettings } from '../components/3d/renderSettings';
import { useArchitectureStore } from '../stores/architectureStore';
import { buildFixture, type PerfModel } from './perfFixture';
import model from './model.json';
import * as measure from './measure';
import * as drag from './dragProbe';

function readParams() {
  const q = new URLSearchParams(window.location.search);
  const num = (key: string) => (q.has(key) ? Number(q.get(key)) : undefined);
  const overrides: Partial<RenderSettings> = {};
  const dpr = num('dpr');
  if (dpr !== undefined) overrides.maxDpr = dpr;
  const msaa = num('msaa');
  if (msaa !== undefined) overrides.multisampling = msaa;
  if (q.has('bloom')) overrides.bloom = q.get('bloom') !== '0';
  // aa=none switches SMAA off, aa=smaa switches it on; absent keeps the default.
  const aa = q.get('aa');
  if (aa === 'none') overrides.smaa = false;
  else if (aa === 'smaa') overrides.smaa = true;
  return { copies: num('n') ?? 1, riskShare: num('risk') ?? 0, display: num('display'), overrides };
}

const params = readParams();

// Emulate a display with another pixel ratio. The canvas re-reads
// window.devicePixelRatio on every resize and every re-render, so setting the
// ratio once by hand does not last. Overriding the property does.
if (params.display !== undefined) {
  const display = params.display;
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => display });
}

const settings = resolveRenderSettings(params.overrides);
const fixture = buildFixture(model as PerfModel, { copies: params.copies, riskShare: params.riskShare });
useArchitectureStore.setState({ elements: fixture.elements, connections: fixture.connections, projectId: null });

/** Resolves when react-three-fiber has set up the canvas and the first frames are drawn. */
async function whenReady(): Promise<void> {
  for (let i = 0; i < 300 && !measure.mounted(); i++) await new Promise((r) => setTimeout(r, 100));
  if (!measure.mounted()) throw new Error('Scene did not mount. Is the page visible?');
  await new Promise((r) => setTimeout(r, 500));
}

export const perfApi = { ...measure, drag, settings, ready: whenReady() };

export default function PerfApp() {
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);

  const onMeasure = async () => {
    setBusy(true);
    await perfApi.ready;
    setResult(JSON.stringify(await measure.run(), null, 2));
    setBusy(false);
  };

  return (
    <MemoryRouter>
      <div style={{ width: '100vw', height: '100vh' }}>
        <Scene renderOverrides={params.overrides} />
      </div>
      {/* The drag probes read the "Position not saved" toast (THE-837). */}
      <Toaster position="top-center" />
      <div
        style={{
          position: 'fixed', right: 8, bottom: 8, zIndex: 100, maxWidth: 360, maxHeight: '60vh', overflow: 'auto',
          background: 'rgba(15, 23, 42, 0.92)', border: '1px solid #334155', borderRadius: 6, padding: 8,
          color: '#e2e8f0', font: '11px ui-monospace, monospace',
        }}
      >
        <button onClick={onMeasure} disabled={busy} style={{ padding: '2px 8px', border: '1px solid #7c3aed', borderRadius: 4 }}>
          {busy ? 'Measuring…' : 'Measure'}
        </button>
        <span style={{ marginLeft: 8 }}>
          dpr ≤ {settings.maxDpr} · msaa {settings.multisampling} · bloom {settings.bloom ? 'on' : 'off'} · aa {settings.smaa ? 'smaa' : 'none'}
        </span>
        {result && <pre style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{result}</pre>}
      </div>
    </MemoryRouter>
  );
}
