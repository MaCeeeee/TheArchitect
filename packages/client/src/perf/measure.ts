// Measurement functions of the perf harness. They read the real scene through the
// react-three-fiber root of the page. Every function returns plain JSON.
import { _roots, addAfterEffect, advance } from '@react-three/fiber';
import type { RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { useArchitectureStore } from '../stores/architectureStore';
import { useUIStore } from '../stores/uiStore';
import { flyToElement, flyToStation } from '../components/3d/ViewModeCamera';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const yieldTask = () =>
  new Promise<void>((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => r();
    c.port2.postMessage(0);
  });
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const round = (n: number, digits = 2) => Number(n.toFixed(digits));

function tryRootState(): RootState | null {
  const canvas = document.querySelector('canvas');
  const root = canvas ? _roots.get(canvas) : undefined;
  return root ? root.store.getState() : null;
}

function rootState(): RootState {
  const s = tryRootState();
  if (!s) throw new Error('Scene is not mounted. Is the Browser pane visible?');
  return s;
}

/** True once react-three-fiber has set up the canvas. */
export function mounted(): boolean {
  return tryRootState() !== null;
}

// Counts frames that were really drawn. The after-effect also runs on the last,
// empty tick of the loop, so we count only when the renderer's frame id moved.
let renderedFrames = 0;
let lastRenderId = -1;
addAfterEffect(() => {
  const s = tryRootState();
  if (!s) return;
  const id = s.gl.info.render.frame;
  if (id !== lastRenderId) {
    lastRenderId = id;
    renderedFrames += 1;
  }
});

export function env() {
  const s = rootState();
  const gl = s.gl.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const arch = useArchitectureStore.getState();
  return {
    renderer: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'n/a',
    dpr: s.viewport.dpr,
    css: [s.size.width, s.size.height],
    buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    frameloop: s.frameloop,
    elements: arch.elements.length,
    connections: arch.connections.length,
    highRisk: arch.elements.filter((e) => e.riskLevel === 'high' || e.riskLevel === 'critical').length,
    visibility: document.visibilityState,
  };
}

/** Draw calls and triangles of one whole frame (all passes), plus object counts. */
export function frameInfo() {
  const s = rootState();
  const info = s.gl.info;
  const previous = s.frameloop;
  s.setFrameloop('never');
  info.autoReset = false;
  info.reset();
  advance(performance.now());
  const calls = info.render.calls;
  const triangles = info.render.triangles;
  info.autoReset = true;
  s.setFrameloop(previous);
  s.invalidate();
  let meshes = 0;
  let lights = 0;
  let pointLights = 0;
  s.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes += 1;
    if ((o as THREE.Light).isLight) lights += 1;
    if ((o as THREE.PointLight).isPointLight) pointLights += 1;
  });
  return { calls, triangles, meshes, lights, pointLights };
}

/** GPU time of one frame (EXT_disjoint_timer_query_webgl2), median over `frames` frames. */
export async function gpu(frames = 40) {
  const s = rootState();
  const gl = s.gl.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) return { error: 'WebGL2 required' };
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return { error: 'EXT_disjoint_timer_query_webgl2 not available' };
  const TIME_ELAPSED = 0x88bf;
  const GPU_DISJOINT = 0x8fbb;
  const previous = s.frameloop;
  s.setFrameloop('never');
  for (let i = 0; i < 8; i++) advance(performance.now());
  const gpuMs: number[] = [];
  const cpuMs: number[] = [];
  for (let i = 0; i < frames; i++) {
    const query = gl.createQuery();
    if (!query) break;
    gl.beginQuery(TIME_ELAPSED, query);
    const t0 = performance.now();
    advance(t0);
    cpuMs.push(performance.now() - t0);
    gl.endQuery(TIME_ELAPSED);
    gl.flush();
    let waited = 0;
    while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) && waited < 40) {
      await nextFrame();
      waited += 1;
    }
    const usable = gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(GPU_DISJOINT);
    if (usable) gpuMs.push(Number(gl.getQueryParameter(query, gl.QUERY_RESULT)) / 1e6);
    gl.deleteQuery(query);
  }
  s.setFrameloop(previous);
  s.invalidate();
  if (gpuMs.length === 0) return { error: 'no samples (is the Browser pane visible?)' };
  return {
    gpuMs: round(median(gpuMs)),
    cpuMs: round(median(cpuMs)),
    samples: gpuMs.length,
    buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
  };
}

/** Frames drawn per second over the next `seconds` seconds. */
export async function fps(seconds = 2): Promise<number> {
  const f0 = renderedFrames;
  const t0 = performance.now();
  await sleep(seconds * 1000);
  return round((renderedFrames - f0) / ((performance.now() - t0) / 1000), 1);
}

/** Frame rate right after one input, and again from second 4 to second 7 after it. */
export async function idleAfterInput() {
  const canvas = rootState().gl.domElement;
  canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
  const awakeFps = await fps(2);
  await sleep(2000);
  const restingFps = await fps(3);
  return { awakeFps, restingFps };
}

function findElementMesh(p: { x: number; y: number; z: number }): THREE.Mesh | null {
  const hit: { mesh: THREE.Mesh | null } = { mesh: null };
  rootState().scene.traverse((o) => {
    if (hit.mesh || !(o as THREE.Group).isGroup) return;
    const near =
      Math.abs(o.position.x - p.x) < 1e-6 && Math.abs(o.position.y - p.y) < 1e-6 && Math.abs(o.position.z - p.z) < 1e-6;
    if (!near) return;
    const mesh = o.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh | undefined;
    if (mesh) hit.mesh = mesh;
  });
  return hit.mesh;
}

/** Time from one input at rest to the first drawn frame, for each kind of input. */
export async function wakeLatency() {
  const canvas = rootState().gl.domElement;
  const inputs: Array<[string, () => void]> = [
    ['pointermove', () => canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 12, clientY: 12 }))],
    ['wheel', () => canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 0 }))],
    [
      'click',
      () => {
        // A synthetic pointerdown has no real pointer behind it. OrbitControls would
        // start a rotation it can never end, so it sits this one out.
        const controls = rootState().controls as { enabled: boolean } | null;
        if (controls) controls.enabled = false;
        canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 12, clientY: 12, button: 0 }));
        canvas.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 12, clientY: 12, button: 0 }));
        if (controls) controls.enabled = true;
      },
    ],
    ['keydown', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }))],
  ];
  const latencyMs: Record<string, number> = {};
  for (const [name, fire] of inputs) {
    await sleep(4000);
    const f0 = renderedFrames;
    const t0 = performance.now();
    fire();
    while (renderedFrames === f0 && performance.now() - t0 < 1000) await nextFrame();
    latencyMs[name] = round(performance.now() - t0, 1);
  }
  return latencyMs;
}

/** A store change with no input: frames must follow and the selection animation must finish. */
export async function storeWake() {
  await sleep(4000);
  const before = renderedFrames;
  const el = useArchitectureStore.getState().elements[0];
  useArchitectureStore.getState().selectElement(el.id);
  await sleep(1500);
  const mesh = findElementMesh(el.position3D);
  const result = { framesAfterStoreChange: renderedFrames - before, selectedScale: mesh ? round(mesh.scale.x, 3) : null };
  useArchitectureStore.getState().selectElement(null);
  return result;
}

/** Station change with no input: a receded element must reach its end opacity (0.18). */
export async function salience() {
  const app = useArchitectureStore.getState().elements.find((e) => e.layer === 'application');
  if (!app) return { error: 'no application element in the fixture' };
  await sleep(4000);
  useUIStore.getState().setJourneyStation('vision', false);
  await sleep(2000);
  const mesh = findElementMesh(app.position3D);
  const recededOpacity = mesh ? round((mesh.material as THREE.Material).opacity, 3) : null;
  useUIStore.getState().setJourneyStation(null, true);
  return { recededOpacity };
}

/** A camera flight started from rest must move the camera and land on its target. */
export async function flight() {
  const el = useArchitectureStore.getState().elements[10];
  await sleep(4000);
  const start = rootState().camera.position.clone();
  flyToElement(el.position3D, el.id);
  await sleep(2500);
  const target = new THREE.Vector3(el.position3D.x + 5, el.position3D.y + 4, el.position3D.z + 5);
  const end = rootState().camera.position;
  return { moved: round(start.distanceTo(end)), distanceToTarget: round(end.distanceTo(target)) };
}

/** The second tempo: a station flight with `instant` must apply in one frame, also from rest. */
export async function instantFlight() {
  await sleep(4000);
  const start = rootState().camera.position.clone();
  flyToStation('explore', useArchitectureStore.getState().elements, { instant: true });
  await sleep(500);
  const afterHalfSecond = rootState().camera.position.clone();
  await sleep(300);
  const later = rootState().camera.position;
  return { moved: round(start.distanceTo(afterHalfSecond)), stillMoving: round(afterHalfSecond.distanceTo(later), 3) };
}

/** After a flight and the following rest, the label must sit on its element. */
export async function labelSync() {
  const el = useArchitectureStore.getState().elements[20];
  useArchitectureStore.getState().selectElement(el.id);
  flyToElement(el.position3D, el.id);
  await sleep(6000);
  const s = rootState();
  const text = [...document.querySelectorAll('div')].find((d) => d.childElementCount === 0 && d.textContent === el.name);
  if (!text) return { error: 'label not found' };
  const box = (text.parentElement ?? text).getBoundingClientRect();
  const canvasBox = s.gl.domElement.getBoundingClientRect();
  const p = new THREE.Vector3(el.position3D.x, el.position3D.y + 1.2, el.position3D.z).project(s.camera);
  const expectedX = canvasBox.left + ((p.x + 1) / 2) * canvasBox.width;
  const expectedY = canvasBox.top + ((1 - p.y) / 2) * canvasBox.height;
  const result = {
    labelOffsetPx: round(Math.hypot(box.left + box.width / 2 - expectedX, box.top + box.height / 2 - expectedY), 1),
  };
  useArchitectureStore.getState().selectElement(null);
  return result;
}

/** Lose and restore the WebGL context: the scene must draw again by itself. Run this last. */
export async function contextLoss() {
  const s = rootState();
  const gl = s.gl.getContext();
  const ext = gl.getExtension('WEBGL_lose_context');
  if (!ext) return { error: 'WEBGL_lose_context not available' };
  await sleep(4000);
  ext.loseContext();
  await sleep(500);
  const overlayShown = document.body.innerText.includes('Restoring 3D view');
  const before = renderedFrames;
  ext.restoreContext();
  await sleep(2000);
  return {
    overlayShown,
    overlayGone: !document.body.innerText.includes('Restoring 3D view'),
    framesAfterRestore: renderedFrames - before,
    contextLost: gl.isContextLost(),
  };
}

/** Cost of one drag step: a store update like on pointermove, until React has finished. */
export async function dragStep(times = 20) {
  const el = useArchitectureStore.getState().elements[0];
  const ms: number[] = [];
  for (let i = 0; i < times; i++) {
    const t0 = performance.now();
    useArchitectureStore.getState().updateElement(el.id, {
      position3D: { ...el.position3D, x: el.position3D.x + (i % 2) * 0.5 },
    });
    await yieldTask();
    await yieldTask();
    ms.push(performance.now() - t0);
  }
  return { dragStepMs: round(median(ms), 1) };
}

/** The numbers for the table: environment, one frame, GPU time, frame rate after input. */
export async function run() {
  return { env: env(), frame: frameInfo(), gpu: await gpu(), idle: await idleAfterInput() };
}

/** The behaviour probes for THE-831. Reload the page afterwards. */
export async function behaviour() {
  return {
    wakeLatency: await wakeLatency(),
    storeWake: await storeWake(),
    salience: await salience(),
    flight: await flight(),
    instantFlight: await instantFlight(),
    labelSync: await labelSync(),
    contextLoss: await contextLoss(),
  };
}
