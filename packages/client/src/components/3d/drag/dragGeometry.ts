// Geometry of one drag gesture (THE-814, THE-815). Pure functions on three.js rays.
//
// Why this exists: a drag used to put the element on the absolute point where the mouse
// ray meets the horizontal plane at the element's height. When the camera is nearly at
// that height, the ray meets the plane at a grazing angle: one pixel moved the element by
// 10–150 units and the first move jumped by up to 1,478 units (THE-813).
//
// Now: the grab offset keeps the distance between grab point and element; a ray flatter
// than MIN_RAY_ANGLE_DEG is ignored; one event moves the element by at most MAX_STEP
// (plus the grid); at a flat view the gesture drags sideways on an upright plane that
// faces the camera.
import * as THREE from 'three';
import { clampToFence, GRID, type Fence, type Point3 } from './dragFence';

export { GRID };

/** A ray flatter than this against the drag plane is not used. */
export const MIN_RAY_ANGLE_DEG = 5;
/** Largest move of one pointer event before the grid. With the grid: at most MAX_EVENT_MOVE. */
export const MAX_STEP = 2;
/** The fixed upper bound of one event (THE-814): MAX_STEP plus the grid rounding (≤ 0.354). */
export const MAX_EVENT_MOVE = MAX_STEP + GRID;
/** Pointer travel (px) before a press becomes a drag. Below it, the press is a click. */
export const DRAG_THRESHOLD_PX = 3;

const MIN_SIN = Math.sin((MIN_RAY_ANGLE_DEG * Math.PI) / 180);

/** plane = horizontal plane at the element's height; lateral = upright plane facing the camera. */
export type DragMode = 'plane' | 'lateral';

export interface DragFrame {
  mode: DragMode;
  plane: THREE.Plane;
  /** element − grab point, in x/z. */
  offset: { x: number; z: number };
}

export const snap = (v: number) => Math.round(v / GRID) * GRID;

const finite = (p: Point3) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

/** sin of the angle between ray and plane (0 = grazing, 1 = head-on). */
export function raySin(ray: THREE.Ray, plane: THREE.Plane): number {
  return Math.abs(ray.direction.clone().normalize().dot(plane.normal));
}

/** Where the ray meets the plane, if it does so steeply enough and in front of the camera. */
export function usableHit(ray: THREE.Ray, plane: THREE.Plane): THREE.Vector3 | null {
  if (raySin(ray, plane) < MIN_SIN) return null;
  const hit = ray.intersectPlane(plane, new THREE.Vector3());
  if (!hit || !Number.isFinite(hit.x) || !Number.isFinite(hit.z)) return null;
  return hit;
}

/**
 * The plane and grab offset of a new gesture, from the ray at the press.
 * Horizontal plane when the ray meets it steeply enough, else the upright plane through
 * the element that faces the camera. Null when neither gives a usable hit.
 */
export function beginFrame(ray: THREE.Ray, element: Point3): DragFrame | null {
  const center = new THREE.Vector3(element.x, element.y, element.z);
  const horizontal = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), center);
  const h = usableHit(ray, horizontal);
  if (h) return { mode: 'plane', plane: horizontal, offset: { x: element.x - h.x, z: element.z - h.z } };

  const toCamera = new THREE.Vector3(ray.origin.x - element.x, 0, ray.origin.z - element.z);
  if (toCamera.lengthSq() < 1e-9) return null;
  const upright = new THREE.Plane().setFromNormalAndCoplanarPoint(toCamera.normalize(), center);
  const v = usableHit(ray, upright);
  if (!v) return null;
  return { mode: 'lateral', plane: upright, offset: { x: element.x - v.x, z: element.z - v.z } };
}

/**
 * The next position of the element for this ray, or null when the event is not used
 * (grazing ray, no hit, not a number). y never changes. The result is on the grid, at most
 * MAX_EVENT_MOVE from `last`, and inside the fence.
 */
export function stepPosition(frame: DragFrame, ray: THREE.Ray, last: Point3, fence: Fence): Point3 | null {
  const hit = usableHit(ray, frame.plane);
  if (!hit) return null;
  let dx = hit.x + frame.offset.x - last.x;
  let dz = hit.z + frame.offset.z - last.z;
  const len = Math.hypot(dx, dz);
  if (len > MAX_STEP) {
    dx *= MAX_STEP / len;
    dz *= MAX_STEP / len;
  }
  const next = clampToFence({ x: snap(last.x + dx), y: last.y, z: snap(last.z + dz) }, fence);
  return finite(next) ? next : null;
}

export const samePosition = (a: Point3, b: Point3) => a.x === b.x && a.y === b.y && a.z === b.z;
