// "Bring back to layer" (THE-817): a free place on the element's own layer, in the core of
// the model. Pure function. The core is the median of the other elements of the layer
// (without outliers); with no other element it is the centre of the layer plane.
import {
  GRID,
  isOutsideFence,
  layerCore,
  layerFence,
  planeCenterX,
  type FenceElement,
  type FenceWorkspace,
  type Point3,
} from './dragFence';

/** Distance between candidate places. */
export const RECALL_SPACING = 2;
/**
 * No other element of the same height may be closer than this (x/z) to the new place. Enough for
 * the element meshes (box 1, sphere 1.2); policy tiles (2.5 × 1.4) are not scene elements and
 * never get the action.
 */
export const RECALL_CLEARANCE = 1.5;
/** Elements whose heights differ by less than this can overlap. Meshes are about 1 high. */
const SAME_HEIGHT = 1;
const MAX_RINGS = 40;

const snap = (v: number) => Math.round(v / GRID) * GRID;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** True when the element stands outside the fence of its layer: the action is offered. A corrupt height gets no action (its layer is unknown). */
export function needsRecall(element: FenceElement, elements: FenceElement[], workspaces: FenceWorkspace[]): boolean {
  if (!Number.isFinite(element.position3D.y)) return false;
  return isOutsideFence(element.position3D, layerFence(element, elements, workspaces));
}

/** The free place nearest to the core of the layer. y stays. */
export function recallPosition(element: FenceElement, elements: FenceElement[], workspaces: FenceWorkspace[]): Point3 {
  const core = layerCore(element, elements);
  const cx = core.length ? median(core.map((e) => e.position3D.x)) : planeCenterX(element, workspaces);
  const cz = core.length ? median(core.map((e) => e.position3D.z)) : 0;
  const fence = layerFence(element, elements, workspaces);
  const y = element.position3D.y;
  const blockers = elements.filter(
    (e) =>
      e.id !== element.id &&
      Number.isFinite(e.position3D.x) &&
      Number.isFinite(e.position3D.z) &&
      Math.abs(e.position3D.y - y) < SAME_HEIGHT,
  );
  const free = (x: number, z: number) =>
    !isOutsideFence({ x, y, z }, fence) &&
    blockers.every((b) => Math.hypot(b.position3D.x - x, b.position3D.z - z) >= RECALL_CLEARANCE);

  // Rings of candidates around the core, nearest first; within a ring by angle.
  for (let r = 0; r <= MAX_RINGS; r++) {
    const ring: Array<[number, number]> = [];
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        ring.push([snap(cx + i * RECALL_SPACING), snap(cz + j * RECALL_SPACING)]);
      }
    }
    ring.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz) || Math.atan2(a[1] - cz, a[0] - cx) - Math.atan2(b[1] - cz, b[0] - cx));
    const hit = ring.find(([x, z]) => free(x, z));
    if (hit) return { x: hit[0], y, z: hit[1] };
  }
  // A layer packed to the edge: the core itself (overlap is better than staying far away).
  return { x: snap(cx), y, z: snap(cz) };
}
