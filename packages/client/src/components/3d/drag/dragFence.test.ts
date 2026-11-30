/**
 * THE-816 — the fence of a layer: plane, other elements, outliers, workspace offset, NaN.
 * Run: cd packages/client && npx vitest run src/components/3d/drag/dragFence.test.ts
 */
import { describe, test, expect } from 'vitest';
import { clampToFence, gestureFence, isOutsideFence, layerFence, FENCE_MARGIN, PLANE_HALF, type FenceElement } from './dragFence';

const el = (id: string, x: number, z: number, layer = 'business', y = 8, workspaceId?: string): FenceElement => ({
  id,
  layer,
  workspaceId,
  position3D: { x, y, z },
});
const grid = (n: number, layer = 'business', y = 8, dx = 0, workspaceId?: string) =>
  Array.from({ length: n }, (_, i) => el(`${layer}-${i}`, dx + (i % 5) * 3 - 6, Math.floor(i / 5) * 3 - 6, layer, y, workspaceId));

describe('layerFence', () => {
  test('empty layer: the plane plus margin', () => {
    const me = el('me', 0, 0);
    expect(layerFence(me, [me], [])).toEqual({
      minX: -PLANE_HALF - FENCE_MARGIN, maxX: PLANE_HALF + FENCE_MARGIN, minZ: -PLANE_HALF - FENCE_MARGIN, maxZ: PLANE_HALF + FENCE_MARGIN,
    });
  });

  test('a layer wider than the plane widens the fence (legitimate large layer)', () => {
    const wide = [el('w1', -40, 0), el('w2', -20, 0), el('w3', 0, 0), el('w4', 20, 0), el('w5', 40, 0)];
    const me = el('me', 0, 3);
    const f = layerFence(me, [...wide, me], []);
    expect(f.minX).toBe(-40 - FENCE_MARGIN);
    expect(f.maxX).toBe(40 + FENCE_MARGIN);
  });

  test('an outlier of the layer does not widen the fence', () => {
    const layer = [...grid(10), el('outlier', -210, -213)];
    const me = el('me', 0, 0);
    const f = layerFence(me, [...layer, me], []);
    expect(f.minX).toBe(-PLANE_HALF - FENCE_MARGIN);
    expect(f.minZ).toBe(-PLANE_HALF - FENCE_MARGIN);
    expect(isOutsideFence({ x: -210, y: 8, z: -213 }, f)).toBe(true);
  });

  test('workspace offset: the plane of the workspace counts (x ≈ 160)', () => {
    const ws = [{ id: 'ws5', offsetX: 160 }];
    const layer = grid(10, 'business', 8, 160, 'ws5');
    const me = el('me', 162, 0, 'business', 8, 'ws5');
    const f = layerFence(me, [...layer, me], ws);
    expect(f.minX).toBe(160 - PLANE_HALF - FENCE_MARGIN);
    expect(f.maxX).toBe(160 + PLANE_HALF + FENCE_MARGIN);
    expect(isOutsideFence(me.position3D, f)).toBe(false);
  });

  test('workspace offset without a known workspace: the elements still define the fence (no pull to the origin)', () => {
    const layer = grid(10, 'business', 8, 160, 'ws-unknown');
    const me = el('me', 162, 0, 'business', 8, 'ws-unknown');
    const f = layerFence(me, [...layer, me], []);
    expect(isOutsideFence(me.position3D, f)).toBe(false);
    expect(clampToFence({ x: 165, y: 8, z: 2 }, f)).toEqual({ x: 165, y: 8, z: 2 });
  });

  test('other layers and other workspaces do not count', () => {
    const me = el('me', 0, 0);
    const f = layerFence(me, [me, el('app', 60, 0, 'application', 0), el('other-ws', 60, 0, 'business', 8, 'ws2')], []);
    expect(f.maxX).toBe(PLANE_HALF + FENCE_MARGIN);
  });

  test('NaN positions of other elements are ignored; a NaN position is outside', () => {
    const me = el('me', 0, 0);
    const f = layerFence(me, [me, el('nan', NaN, 0)], []);
    expect(f.maxX).toBe(PLANE_HALF + FENCE_MARGIN);
    expect(isOutsideFence({ x: NaN, y: 8, z: 0 }, f)).toBe(true);
  });
});

describe('gestureFence and clampToFence', () => {
  test('the gesture fence holds the start of an outlier: it can come back, not go further out', () => {
    const f = gestureFence({ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }, { x: -204, y: 8, z: -201 });
    expect(clampToFence({ x: -300, y: 8, z: -300 }, f)).toEqual({ x: -204, y: 8, z: -201 });
    expect(clampToFence({ x: -100, y: 8, z: -100 }, f)).toEqual({ x: -100, y: 8, z: -100 });
  });

  test('beyond the fence the element stops at the edge', () => {
    expect(clampToFence({ x: 50, y: 8, z: -50 }, { minX: -20, maxX: 20, minZ: -20, maxZ: 20 })).toEqual({ x: 20, y: 8, z: -20 });
  });
});

describe('confirmed numbers (PO 29.11.2026), pinned literally', () => {
  test('empty layer at offset 0: bounds are -25 / 25', () => {
    const me = el('me', 0, 0);
    expect(layerFence(me, [me], [])).toEqual({ minX: -25, maxX: 25, minZ: -25, maxZ: 25 });
  });

  test('workspace offset 100: bounds are 75 / 125 in x', () => {
    const me = el('me', 100, 0, 'business', 8, 'w');
    expect(layerFence(me, [me], [{ id: 'w', offsetX: 100 }])).toEqual({ minX: 75, maxX: 125, minZ: -25, maxZ: 25 });
  });

  test('an element at reach 25 widens the fence to 35', () => {
    const me = el('me', 0, 0);
    const f = layerFence(me, [me, el('a', 25, 0), el('b', 1, 1), el('c', -1, 1)], []);
    expect(f.maxX).toBe(35);
  });

  test('an element beyond the outlier reach (60 from the median) does not widen the fence', () => {
    const me = el('me', 0, 0);
    const near = [el('b', 1, 1), el('c', -1, 1), el('d', 0, 2)];
    expect(layerFence(me, [me, ...near, el('in', 60, 0)], []).maxX).toBe(70); // exactly 60 from the median 0..: still in
    expect(layerFence(me, [me, ...near, el('out', 61, 0)], []).maxX).toBe(25);
  });

  test('a hidden activity (y <= -50) is ignored', () => {
    const me = el('me', 0, 0);
    expect(layerFence(me, [me, el('hidden', 25, 0, 'business', -50)], []).maxX).toBe(25);
    expect(layerFence(me, [me, el('shown', 25, 0, 'business', -49.5)], []).maxX).toBe(35);
  });

  test('a non-finite workspace offset counts as 0', () => {
    const me = el('me', 3, 0, 'business', 8, 'w');
    for (const bad of [NaN, Infinity, -Infinity]) {
      expect(layerFence(me, [me], [{ id: 'w', offsetX: bad }])).toEqual({ minX: -25, maxX: 25, minZ: -25, maxZ: 25 });
    }
  });
});
