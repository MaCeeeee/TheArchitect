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
