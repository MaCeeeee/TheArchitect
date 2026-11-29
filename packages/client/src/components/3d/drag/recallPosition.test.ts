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
    for (let x = -27; x <= 27; x += 1) for (let z = -27; z <= 27; z += 1) packed.push(el(`p${x}_${z}`, x, z, 'technology'));
    const lost = el('lost', 500, 500);
    const all = [...packed, lost];
    const f = layerFence(lost, all, []);
    expect(f).toEqual({ minX: -25, maxX: 25, minZ: -25, maxZ: 25 });
    const p = recallPosition(lost, all, []);
    expect(p).toEqual({ x: 0, y: 8, z: 0 });
    expect(isOutsideFence(p, f)).toBe(false);
  });

  test('a nearly packed layer leaves the one free place', () => {
    const packed: FenceElement[] = [];
    for (let x = -25; x <= 25; x += 1) for (let z = -25; z <= 25; z += 1) {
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

describe('production row of 33 motivation elements (THE-816, scan 29.11.2026)', () => {
  const pts: Array<[number, number, number]> = [
    [-13, 16, -3], [-13, 16, -3], [-13, 16, -3], [-10.2, 16, -3], [-10.2, 16, -3], [-10.2, 16, -3],
    [-10, 16, 8], [-8.5, 29, -1], [-8, 16, -5.5], [-7.5, 16, 8], [-7.4, 16, -3], [-7.4, 16, -3],
    [-4.6, 16, -3], [-4.6, 16, -3], [-4.6, 16, -3], [-4.5, 29, 4.5], [-2.5, 29, 0], [-1.8, 16, -3],
    [1, 16, -3], [3.8, 16, -3], [6.6, 16, -3], [9.4, 16, -3], [12.2, 16, -3], [15, 16, -3],
    [17, 16, 9], [17.8, 16, -3], [20.6, 16, -3], [23.4, 16, -3], [26.2, 16, -3], [29, 16, -3],
    [33, 16, -4], [34.6, 16, -3], [40.2, 16, -3],
  ];
  const row: FenceElement[] = pts.map(([x, y, z], i) => ({ id: `m${i}`, layer: 'motivation', position3D: { x, y, z } }));

  test('none of the 33 is outside the fence or offered the recall', () => {
    expect(row).toHaveLength(33);
    for (const e of row) {
      expect(needsRecall(e, row, [])).toBe(false);
      expect(isOutsideFence(e.position3D, layerFence(e, row, []))).toBe(false);
    }
  });

  test('the one real outlier is outside and offered the recall; the 33 stay inside', () => {
    const out: FenceElement = { id: 'info', layer: 'motivation', position3D: { x: -812.5, y: 16, z: -384.5 } };
    const all = [...row, out];
    expect(needsRecall(out, all, [])).toBe(true);
    for (const e of row) expect(needsRecall(e, all, [])).toBe(false);
  });
});
