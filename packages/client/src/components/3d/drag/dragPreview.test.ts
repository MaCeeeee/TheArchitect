/**
 * THE-835 — livePosition is the one answer to "where is this element right now?".
 * Run: cd packages/client && npx vitest run src/components/3d/drag/dragPreview.test.ts
 */
import { describe, test, expect, beforeEach } from 'vitest';
import { livePosition, useDragPreview } from './dragPreview';

const a = { id: 'a', position3D: { x: 1, y: 8, z: 2 } };
const b = { id: 'b', position3D: { x: 5, y: 0, z: 5 } };

beforeEach(() => useDragPreview.getState().clear());

describe('livePosition', () => {
  test('no gesture: the stored position (same object)', () => {
    expect(livePosition(a)).toBe(a.position3D);
  });

  test('the dragged element: the preview; any other element: its stored position', () => {
    useDragPreview.getState().show('a', { x: 3.5, y: 8, z: -1 });
    expect(livePosition(a)).toEqual({ x: 3.5, y: 8, z: -1 });
    expect(livePosition(b)).toBe(b.position3D);
  });

  test('after clear: the stored position again', () => {
    useDragPreview.getState().show('a', { x: 3.5, y: 8, z: -1 });
    useDragPreview.getState().clear();
    expect(livePosition(a)).toBe(a.position3D);
  });
});
