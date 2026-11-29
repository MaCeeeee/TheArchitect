// The fence of a drag (THE-816): the area of its layer an element may be dragged to.
// Pure functions, no React, no store. The drag computes the fence once per gesture.
//
// Rule: the fence is the visible layer plane of the element's workspace, widened to the
// extent of the other elements of the same layer and workspace, plus FENCE_MARGIN.
// Elements far from the rest of their layer (outliers) do not widen it. The fence of one
// gesture also always holds the start position, so an outlier can be dragged back but
// not further out.

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface FenceElement {
  id: string;
  layer: string;
  workspaceId?: string;
  position3D: Point3;
}

export interface FenceWorkspace {
  id: string;
  offsetX: number;
}

export interface Fence {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Position grid of the scene, as before THE-813. */
export const GRID = 0.5;
/** Half the edge of a layer plane. LayerPlane.tsx draws 30 x 30 around (offsetX, y, 0). */
export const PLANE_HALF = 15;
/** Room beyond the plane and beyond the other elements (5 -> 10: a 2.8-step row of 33 ended 5.6 past its neighbour in the production scan). */
export const FENCE_MARGIN = 10;
/** An element counts as outlier when it is farther than this from the median of its layer (per axis) … (30 -> 60: a production auto-layout row runs x -13 .. 40.2) */
export const OUTLIER_MIN_REACH = 60;
/** … and farther than this many robust standard deviations (1.4826 · MAD). */
export const OUTLIER_MADS = 3;
/** Hidden activities of the drill-down live at y <= -50 (see alignYToLayer); they are not part of a layer. */
const HIDDEN_Y = -50;

const finite = (p: Point3) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Values within the robust reach around their median. */
function inReach(values: number[]): (v: number) => boolean {
  if (values.length === 0) return () => false;
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med)));
  const reach = Math.max(OUTLIER_MIN_REACH, OUTLIER_MADS * 1.4826 * mad);
  return (v) => Math.abs(v - med) <= reach;
}

/** The other elements of the same layer and workspace that are not outliers. */
export function layerCore(element: FenceElement, elements: FenceElement[]): FenceElement[] {
  const ws = element.workspaceId ?? null;
  const others = elements.filter(
    (e) =>
      e.id !== element.id &&
      e.layer === element.layer &&
      (e.workspaceId ?? null) === ws &&
      e.position3D.y > HIDDEN_Y &&
      finite(e.position3D),
  );
  const okX = inReach(others.map((e) => e.position3D.x));
  const okZ = inReach(others.map((e) => e.position3D.z));
  return others.filter((e) => okX(e.position3D.x) && okZ(e.position3D.z));
}

/** Centre x of the plane the element belongs to (its workspace offset, else 0). */
export function planeCenterX(element: FenceElement, workspaces: FenceWorkspace[]): number {
  const x = workspaces.find((w) => w.id === element.workspaceId)?.offsetX;
  return typeof x === 'number' && Number.isFinite(x) ? x : 0;
}

const down = (v: number) => Math.floor(v / GRID) * GRID;
const up = (v: number) => Math.ceil(v / GRID) * GRID;

/** The fence of the element's layer, without the element itself. Bounds lie on the grid. */
export function layerFence(element: FenceElement, elements: FenceElement[], workspaces: FenceWorkspace[]): Fence {
  const cx = planeCenterX(element, workspaces);
  let minX = cx - PLANE_HALF;
  let maxX = cx + PLANE_HALF;
  let minZ = -PLANE_HALF;
  let maxZ = PLANE_HALF;
  for (const e of layerCore(element, elements)) {
    minX = Math.min(minX, e.position3D.x);
    maxX = Math.max(maxX, e.position3D.x);
    minZ = Math.min(minZ, e.position3D.z);
    maxZ = Math.max(maxZ, e.position3D.z);
  }
  return {
    minX: down(minX - FENCE_MARGIN),
    maxX: up(maxX + FENCE_MARGIN),
    minZ: down(minZ - FENCE_MARGIN),
    maxZ: up(maxZ + FENCE_MARGIN),
  };
}

/** True when the position lies outside the fence (or is not a number). */
export function isOutsideFence(p: Point3, f: Fence): boolean {
  if (!finite(p)) return true;
  return p.x < f.minX || p.x > f.maxX || p.z < f.minZ || p.z > f.maxZ;
}

/** The fence of one gesture: the layer fence, widened so it holds the start position. */
export function gestureFence(f: Fence, start: Point3): Fence {
  if (!finite(start)) return f;
  return {
    minX: Math.min(f.minX, down(start.x)),
    maxX: Math.max(f.maxX, up(start.x)),
    minZ: Math.min(f.minZ, down(start.z)),
    maxZ: Math.max(f.maxZ, up(start.z)),
  };
}

/** Clamps x/z into the fence; y stays. */
export function clampToFence(p: Point3, f: Fence): Point3 {
  return {
    x: Math.min(f.maxX, Math.max(f.minX, p.x)),
    y: p.y,
    z: Math.min(f.maxZ, Math.max(f.minZ, p.z)),
  };
}
