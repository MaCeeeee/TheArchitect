// In-page helpers for the drag probes (THE-813 / THE-832). perf/drag-probes.mjs drives the
// real mouse through Playwright; these functions find targets, read state and time steps.
// They read only the store and the three.js scene, so they work before and after the fix.
import { _roots, addAfterEffect, addEffect } from '@react-three/fiber';
import type { RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { useArchitectureStore } from '../stores/architectureStore';

type Pos = { x: number; y: number; z: number };

function root(): RootState {
  const canvas = document.querySelector('canvas');
  const r = canvas ? _roots.get(canvas) : undefined;
  if (!r) throw new Error('Scene is not mounted');
  return r.store.getState();
}

const yieldTask = () =>
  new Promise<void>((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => r();
    c.port2.postMessage(0);
  });
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);

/** Client pixel of a world point. */
export function screenOf(p: Pos): { x: number; y: number } {
  const s = root();
  const rect = s.gl.domElement.getBoundingClientRect();
  const v = new THREE.Vector3(p.x, p.y, p.z).project(s.camera);
  return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
}

type R3FObject = THREE.Object3D & { __r3f?: { handlers?: Record<string, unknown> } };

function firstPressTarget(x: number, y: number): THREE.Object3D | null {
  const s = root();
  const rect = s.gl.domElement.getBoundingClientRect();
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1), s.camera);
  for (const hit of rc.intersectObjects(s.scene.children, true)) {
    let o: R3FObject | null = hit.object as R3FObject;
    while (o) {
      if (o.__r3f?.handlers?.onPointerDown) return o;
      o = o.parent as R3FObject | null;
    }
  }
  return null;
}

function groupAt(p: Pos): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root().scene.traverse((o) => {
    if (found || !(o as THREE.Group).isGroup) return;
    if (Math.abs(o.position.x - p.x) < 1e-6 && Math.abs(o.position.y - p.y) < 1e-6 && Math.abs(o.position.z - p.z) < 1e-6) {
      if (o.children.some((c) => (c as THREE.Mesh).isMesh)) found = o;
    }
  });
  return found;
}

/** Elements whose centre pixel really presses that element (not a label, not another element). */
export function targets(): Array<{ id: string; x: number; y: number }> {
  const out: Array<{ id: string; x: number; y: number }> = [];
  const rect = root().gl.domElement.getBoundingClientRect();
  for (const el of useArchitectureStore.getState().elements) {
    const p = screenOf(el.position3D);
    if (p.x < rect.left + 60 || p.y < rect.top + 60 || p.x > rect.right - 60 || p.y > rect.bottom - 60) continue;
    const top = document.elementFromPoint(p.x, p.y);
    if (!top || top.tagName !== 'CANVAS') continue;
    const t = firstPressTarget(p.x, p.y);
    if (t && t.parent === groupAt(el.position3D)) out.push({ id: el.id, ...p });
  }
  return out;
}

/** All stored positions, by id. */
export function positions(): Record<string, Pos> {
  const out: Record<string, Pos> = {};
  for (const el of useArchitectureStore.getState().elements) out[el.id] = { ...el.position3D };
  return out;
}

let tracked: THREE.Object3D | null = null;
/** Remembers the scene group of an element; shown() then reads where it is drawn. */
export function track(id: string): boolean {
  const el = useArchitectureStore.getState().elements.find((e) => e.id === id);
  tracked = el ? groupAt(el.position3D) : null;
  return tracked !== null;
}
export function shown(): Pos | null {
  return tracked ? { x: tracked.position.x, y: tracked.position.y, z: tracked.position.z } : null;
}

export function state() {
  const a = useArchitectureStore.getState();
  const controls = root().controls as unknown as { enabled: boolean } | null;
  return { isDragging: a.isDragging, historyLength: a.history.length, controlsEnabled: controls?.enabled ?? null };
}

/** Camera position and orbit target, to see whether the camera moved during a gesture. */
export function camera(): number[] {
  const s = root();
  const controls = s.controls as unknown as { target: THREE.Vector3 } | null;
  return [...s.camera.position.toArray(), ...(controls ? controls.target.toArray() : [])];
}

/** Lets the store save: a project id that drag-probes.mjs answers with page.route. */
export function setProject(id: string | null) {
  useArchitectureStore.setState({ projectId: id });
}

// Step cost: from a pointermove until React has finished (two task turns), like dragStep,
// minus the time of a frame drawn in between. Chrome delivers mouse moves right before the
// next frame; the frame (all elements' useFrame + WebGL) is not part of the step.
let stepMs: number[] = [];
let timing = false;
let frameStart = 0;
let frameMs: Array<[number, number]> = [];
addEffect(() => {
  frameStart = performance.now();
});
addAfterEffect(() => {
  if (timing) frameMs.push([frameStart, performance.now()]);
});
const onMove = () => {
  if (!timing) return;
  const t0 = performance.now();
  void yieldTask()
    .then(yieldTask)
    .then(() => {
      const t1 = performance.now();
      const inFrames = frameMs.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, t1) - Math.max(a, t0)), 0);
      stepMs.push(t1 - t0 - inFrames);
    });
};
export function startStepTimer() {
  stepMs = [];
  frameMs = [];
  timing = true;
  window.addEventListener('pointermove', onMove, true);
}
export async function stopStepTimer() {
  await yieldTask();
  await yieldTask();
  await yieldTask();
  timing = false;
  window.removeEventListener('pointermove', onMove, true);
  return { steps: stepMs.length, stepMs: Number(median(stepMs).toFixed(1)) };
}

/** Puts the camera at the flattest angle OrbitControls allows (π/2.1), distance D from (x, 4, z). */
export function flatCamera(target: Pos, distance: number, azimuth = Math.PI / 4) {
  const s = root();
  const polar = Math.PI / 2.1;
  const t = new THREE.Vector3(target.x, 4, target.z);
  s.camera.position.set(
    t.x + distance * Math.sin(polar) * Math.sin(azimuth),
    t.y + distance * Math.cos(polar),
    t.z + distance * Math.sin(polar) * Math.cos(azimuth),
  );
  const controls = s.controls as unknown as { target: THREE.Vector3; update: () => void } | null;
  if (controls) {
    controls.target.copy(t);
    controls.update();
  } else {
    s.camera.lookAt(t);
  }
  s.invalidate();
  return { camera: s.camera.position.toArray().map((v) => Number(v.toFixed(2))) };
}

// Render counter: perf/drag-probes.mjs installs a React DevTools hook before React loads.
// It counts NodeObject3D fibers that did work in a commit, by element id (the React key).
type Fiber = { type?: { name?: string } | string; key?: string | null; flags: number; alternate: Fiber | null; child: Fiber | null; sibling: Fiber | null };
let counting = false;
const renders = new Map<string, number>();
function walk(f: Fiber | null) {
  while (f) {
    const name = typeof f.type === 'object' || typeof f.type === 'function' ? (f.type as { name?: string })?.name : undefined;
    if (name === 'NodeObject3D' && f.alternate && (f.flags & 1) === 1 && f.key) {
      renders.set(f.key, (renders.get(f.key) ?? 0) + 1);
    }
    walk(f.child);
    f = f.sibling;
  }
}
export function installRenderCounter(): boolean {
  const w = window as unknown as { __onCommit?: (root: { current: Fiber }) => void; __devtoolsHookInstalled?: boolean };
  w.__onCommit = (r) => {
    if (counting) walk(r.current);
  };
  return w.__devtoolsHookInstalled === true;
}
export function startRenderCount() {
  renders.clear();
  counting = true;
}
export function stopRenderCount(): Record<string, number> {
  counting = false;
  return Object.fromEntries(renders);
}
