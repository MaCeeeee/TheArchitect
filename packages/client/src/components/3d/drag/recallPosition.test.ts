/**
 * THE-817 — "Bring back to layer": a free place in the core of the element's own layer.
 * Run: cd packages/client && npx vitest run src/components/3d/drag/recallPosition.test.ts
 */
import { describe, test, expect } from 'vitest';
import { isOutsideFence, layerFence, type FenceElement } from './dragFence';
import { needsRecall, recallPosition, RECALL_CLEARANCE } from './recallPosition';

const el = (id: string, x: number, z: number, layer = 'business', y = 8, workspaceId?: string): FenceElement => ({
  id,
  layer,
  workspaceId,
  position3D: { x, y, z },
});
const grid = (n: number, layer = 'business', y = 8, dx = 0, workspaceId?: string) =>
  Array.from({ length: n }, (_, i) => el(`${layer}-${i}`, dx + (i % 5) * 3 - 6, Math.floor(i / 5) * 3 - 6, layer, y, workspaceId));

describe('recallPosition (Bring back to layer)', () => {
  const layer = grid(15);
  const outliers = [el('o1', -210, -213), el('o2', -204, -201)];
  const all = [...layer, ...outliers, ...grid(8, 'application', 0)];

  test('the two local outliers land inside the fence, on their layer, without overlap', () => {
    const placed = [...all];
    for (const o of outliers) {
      expect(needsRecall(o, placed, [])).toBe(true);
      const p = recallPosition(o, placed, []);
      expect(p.y).toBe(8);
      expect(isOutsideFence(p, layerFence(o, placed, []))).toBe(false);
      for (const other of placed.filter((e) => e.id !== o.id && Math.abs(e.position3D.y - 8) < 1)) {
        expect(Math.hypot(other.position3D.x - p.x, other.position3D.z - p.z)).toBeGreaterThanOrEqual(RECALL_CLEARANCE);
      }
      const i = placed.findIndex((e) => e.id === o.id);
      placed[i] = { ...o, position3D: p };
      expect(needsRecall(placed[i], placed, [])).toBe(false);
    }
  });

  test('an element inside the fence does not need the action', () => {
    expect(needsRecall(layer[3], all, [])).toBe(false);
  });

  test('an empty layer: the place is the centre of its workspace plane', () => {
    const lone = el('lone', 300, 300, 'business', 8, 'ws5');
    expect(recallPosition(lone, [lone], [{ id: 'ws5', offsetX: 160 }])).toEqual({ x: 160, y: 8, z: 0 });
  });
});

describe('recallPosition: guards, fallback, grid', () => {
  test('an element with non-finite y is not offered the action', () => {
    for (const y of [NaN, Infinity, -Infinity]) {
      const bad = el('bad', 300, 300, 'business', y);
      expect(needsRecall(bad, [...grid(10), bad], [])).toBe(false);
    }
  });

  test('a result lies on the grid and inside the fence', () => {
    const lone = el('lone', 300, 300);
    const p = recallPosition(lone, [lone, el('mate', 0, 0), el('mate2', 1, 1)], []);
    expect(isOutsideFence(p, layerFence(lone, [lone, el('mate', 0, 0), el('mate2', 1, 1)], []))).toBe(false);
    expect(Math.abs(p.x % 0.5)).toBe(0);
    expect(Math.abs(p.z % 0.5)).toBe(0);
  });

  test('a packed layer: no free place in the fence, so the fallback is the core, inside the fence', () => {
    // Blockers of another layer at the same height do not widen the fence but fill it.
    const packed: FenceElement[] = [];
    for (let x = -22; x <= 22; x += 1) for (let z = -22; z <= 22; z += 1) packed.push(el(`p${x}_${z}`, x, z, 'technology'));
    const lost = el('lost', 500, 500);
    const all = [...packed, lost];
    const f = layerFence(lost, all, []);
    expect(f).toEqual({ minX: -20, maxX: 20, minZ: -20, maxZ: 20 });
    const p = recallPosition(lost, all, []);
    expect(p).toEqual({ x: 0, y: 8, z: 0 });
    expect(isOutsideFence(p, f)).toBe(false);
  });

  test('a nearly packed layer leaves the one free place', () => {
    const packed: FenceElement[] = [];
    for (let x = -20; x <= 20; x += 1) for (let z = -20; z <= 20; z += 1) {
      if (Math.hypot(x - 8, z - 6) < 1.5) continue; // one free hole
      packed.push(el(`p${x}_${z}`, x, z));
    }
    const lost = el('lost', 500, 500);
    const all = [...packed, lost];
    const p = recallPosition(lost, all, []);
    for (const o of packed) expect(Math.hypot(o.position3D.x - p.x, o.position3D.z - p.z)).toBeGreaterThanOrEqual(RECALL_CLEARANCE);
    expect(isOutsideFence(p, layerFence(lost, all, []))).toBe(false);
  });
});
