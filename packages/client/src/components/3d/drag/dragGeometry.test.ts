/**
 * THE-814 / THE-815 — drag geometry with the camera of THE-813: FOV 60, the flattest angle
 * OrbitControls allows (maxPolarAngle π/2.1), target y = 4, D 5–400, every layer height.
 * Run: cd packages/client && npx vitest run src/components/3d/drag/dragGeometry.test.ts
 */
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { beginFrame, stepPosition, MAX_EVENT_MOVE, MIN_RAY_ANGLE_DEG, GRID } from './dragGeometry';
import { gestureFence, isOutsideFence, type Fence } from './dragFence';

const W = 1728;
const H = 1000;
const TARGET = new THREE.Vector3(0, 4, 0);
const FLATTEST = Math.PI / 2.1;
// Layer planes and the sub-levels of motivation/strategy (togaf.constants.ts).
const LAYER_HEIGHTS = [-12, -8, -4, 0, 4, 8, 12, 13, 14.5, 16, 18.5, 21, 23.5, 26, 28.5, 31];
const DISTANCES = [5, 7, 10, 15, 20, 30, 45, 53, 60, 80, 120, 200, 300, 400];
const FENCE: Fence = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
// Camera around the target from several sides; elements at the target and off-centre on the plane.
const AZIMUTHS = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, -Math.PI / 4, -Math.PI / 2, (-3 * Math.PI) / 4];
const OFFSETS: Array<[number, number]> = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14], [10, -10], [-14, 12]];

function camera(distance: number, polar: number, azimuth = Math.PI / 4, target = TARGET): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
  cam.position.set(
    target.x + distance * Math.sin(polar) * Math.sin(azimuth),
    target.y + distance * Math.cos(polar),
    target.z + distance * Math.sin(polar) * Math.cos(azimuth),
  );
  cam.lookAt(target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
}

function screenOf(cam: THREE.Camera, p: THREE.Vector3): { x: number; y: number } {
  const v = p.clone().project(cam);
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
}

function rayAt(cam: THREE.Camera, x: number, y: number): THREE.Ray {
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1), cam);
  return rc.ray.clone();
}

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('drag geometry at the flattest camera (THE-813 repro)', () => {
  const edges = [
    [0.4, 0, 0], [-0.4, 0, 0], [0, 0.4, 0], [0, -0.4, 0], [0, 0, 0.4], [0, 0, -0.4],
  ] as const;

  test('grab at the mesh edge, move 1 px: no event moves the element more than MAX_EVENT_MOVE', () => {
    let gestures = 0;
    for (const D of DISTANCES) for (const azimuth of AZIMUTHS.filter((_, i) => i % 2 === 1)) for (const [ox, oz] of OFFSETS) {
      const cam = camera(D, FLATTEST, azimuth);
      for (const y of LAYER_HEIGHTS) {
        const element = { x: ox, y, z: oz };
        for (const [ex, ey, ez] of edges) {
          const grab = screenOf(cam, new THREE.Vector3(ox + ex, y + ey, oz + ez));
          const frame = beginFrame(rayAt(cam, grab.x, grab.y), element);
          if (!frame) continue; // no usable plane: the press does not drag at all
          gestures += 1;
          const fence = gestureFence(FENCE, element);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2]]) {
            const next = stepPosition(frame, rayAt(cam, grab.x + dx, grab.y + dy), element, fence);
            if (!next) continue;
            expect(dist(next, element), `D=${D} az=${azimuth} at ${ox},${oz} y=${y} edge=${ex},${ey},${ez} move=${dx},${dy}`).toBeLessThanOrEqual(MAX_EVENT_MOVE);
            expect(isOutsideFence(next, fence)).toBe(false);
            expect(next.y).toBe(y);
          }
        }
      }
    }
    expect(gestures).toBeGreaterThan((DISTANCES.length * AZIMUTHS.length * OFFSETS.length * LAYER_HEIGHTS.length) / 2);
  }, 30_000);

  test('a sweep over the whole screen never leaves the fence and never jumps', () => {
    // Every second azimuth and a coarser screen grid keep the sweep near one second.
    for (const D of DISTANCES) for (const azimuth of AZIMUTHS.filter((_, i) => i % 2 === 0)) for (const [ox, oz] of OFFSETS) {
      const cam = camera(D, FLATTEST, azimuth);
      for (const y of LAYER_HEIGHTS) {
        const element = { x: ox, y, z: oz };
        const grab = screenOf(cam, new THREE.Vector3(ox, y, oz));
        const frame = beginFrame(rayAt(cam, grab.x, grab.y), element);
        if (!frame) continue;
        const fence = gestureFence(FENCE, element);
        let last = element;
        for (let sy = 0; sy <= H; sy += 100) {
          for (let sx = 0; sx <= W; sx += 192) {
            const next = stepPosition(frame, rayAt(cam, sx, sy), last, fence);
            if (!next) continue;
            expect(isOutsideFence(next, fence), `D=${D} y=${y} at ${sx},${sy}`).toBe(false);
            expect(dist(next, last)).toBeLessThanOrEqual(MAX_EVENT_MOVE);
            last = next;
          }
        }
      }
    }
  }, 30_000);

  test('camera exactly at the height of the layer: the gesture drags sideways (upright plane)', () => {
    // Business plane y = 8 is seen edge-on at D ≈ 53.5 (4 + D · cos(π/2.1) = 8).
    const D = 4 / Math.cos(FLATTEST);
    const cam = camera(D, FLATTEST);
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0, 8.3, 0));
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element);
    expect(frame?.mode).toBe('lateral');
  });
});

describe('drag geometry at the standard camera (20, 15, 20)', () => {
  const cam = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
  cam.position.set(20, 15, 20);
  cam.lookAt(TARGET);
  cam.updateMatrixWorld();

  test('the element follows the pointer: displacement = displacement of the plane hit (grid 0.5)', () => {
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0.3, 8.2, 0)); // off-centre grab
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element)!;
    expect(frame.mode).toBe('plane');
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -8);
    const hit0 = rayAt(cam, grab.x, grab.y).intersectPlane(plane, new THREE.Vector3())!;
    let last = element;
    const fence = gestureFence(FENCE, element);
    for (let i = 1; i <= 10; i++) last = stepPosition(frame, rayAt(cam, grab.x + 10 * i, grab.y), last, fence) ?? last;
    const hit = rayAt(cam, grab.x + 100, grab.y).intersectPlane(plane, new THREE.Vector3())!;
    expect(Math.abs(last.x - (hit.x - hit0.x))).toBeLessThanOrEqual(GRID / 2);
    expect(Math.abs(last.z - (hit.z - hit0.z))).toBeLessThanOrEqual(GRID / 2);
  });

  test('the first event does not put the element onto the pointer (grab offset)', () => {
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0.4, 8.4, 0.4));
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element)!;
    const next = stepPosition(frame, rayAt(cam, grab.x + 1, grab.y), element, gestureFence(FENCE, element));
    expect(next === null || dist(next, element) <= GRID).toBe(true);
  });

  test('a far element of the plane is still dragged on the plane (ray steeper than the limit)', () => {
    const element = { x: -15, y: 8, z: -15 };
    const grab = screenOf(cam, new THREE.Vector3(-15, 8, -15));
    expect(beginFrame(rayAt(cam, grab.x, grab.y), element)?.mode).toBe('plane');
    expect(MIN_RAY_ANGLE_DEG).toBeLessThan(8); // that ray meets the plane at about 8°
  });

  test('a ray above the horizon gives no position', () => {
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0, 8, 0));
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element)!;
    expect(stepPosition(frame, rayAt(cam, grab.x, 0), element, gestureFence(FENCE, element))).toBeNull();
  });

  test('a ray of NaN gives no position (the element keeps the last valid one)', () => {
    const element = { x: 0, y: 8, z: 0 };
    const grab = screenOf(cam, new THREE.Vector3(0, 8, 0));
    const frame = beginFrame(rayAt(cam, grab.x, grab.y), element)!;
    const bad = new THREE.Ray(new THREE.Vector3(NaN, NaN, NaN), new THREE.Vector3(0, -1, 0));
    expect(stepPosition(frame, bad, element, gestureFence(FENCE, element))).toBeNull();
  });
});
