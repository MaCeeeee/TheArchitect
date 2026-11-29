/**
 * THE-818 / THE-833 / THE-853 — the drag gesture: one per pointer, one write at release,
 * release and cancel always end it, nothing in React state.
 * Run: cd packages/client && npx vitest run src/components/3d/drag/elementDrag.test.ts
 */
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { startGesture, endGesture, openGestureCount, draggedBy, cancelGesture, type DragDeps } from './elementDrag';
import type { Fence, Point3 } from './dragFence';

const W = 1728;
const H = 1000;
const FENCE: Fence = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
const cam = new THREE.PerspectiveCamera(60, W / H, 0.1, 1000);
cam.position.set(20, 15, 20);
cam.lookAt(0, 4, 0);
cam.updateMatrixWorld();

const rayAt = (x: number, y: number) => {
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2((x / W) * 2 - 1, -(y / H) * 2 + 1), cam);
  return rc.ray.clone();
};
const screenOf = (p: Point3) => {
  const v = new THREE.Vector3(p.x, p.y, p.z).project(cam);
  return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
};
const pointer = (type: string, pointerId: number, clientX = 0, clientY = 0, extra: { buttons?: number } = {}) =>
  Object.assign(new Event(type), { pointerId, clientX, clientY, ...extra });

function makeDeps(events: EventTarget) {
  return {
    events,
    setControlsEnabled: vi.fn<(enabled: boolean) => void>(),
    setDragging: vi.fn<(dragging: boolean) => void>(),
    pauseSceneEvents: vi.fn<(paused: boolean) => void>(),
    showPreview: vi.fn<(elementId: string, position: Point3) => void>(),
    clearPreview: vi.fn<() => void>(),
    commit: vi.fn<(elementId: string, from: Point3, to: Point3) => void>(),
  } satisfies DragDeps;
}

let events: EventTarget;
let deps: ReturnType<typeof makeDeps>;

beforeEach(() => {
  events = new EventTarget();
  deps = makeDeps(events);
});
afterEach(() => {
  for (let id = 0; id < 5; id++) cancelGesture(id);
});

function press(elementId: string, start: Point3, pointerId = 1) {
  const s = screenOf(start);
  const ok = startGesture({ pointerId, elementId, start, fence: FENCE, clientX: s.x, clientY: s.y, rayAt }, deps);
  return { ok, ...s };
}

describe('one write per gesture (THE-833)', () => {
  test('press, 50 moves, release: commit exactly once, with the last preview position', () => {
    const start = { x: 0, y: 8, z: 0 };
    const p = press('a', start);
    for (let i = 1; i <= 50; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 4 * i, p.y));
    events.dispatchEvent(pointer('pointerup', 1, p.x + 200, p.y));
    expect(deps.commit).toHaveBeenCalledTimes(1);
    const [id, from, to] = deps.commit.mock.calls[0];
    expect(id).toBe('a');
    expect(from).toEqual(start);
    expect(to).toEqual(deps.showPreview.mock.calls.at(-1)![1]);
    expect(to).not.toEqual(start);
    expect(deps.clearPreview).toHaveBeenCalledTimes(1);
  });

  test('press and release without a move: no commit, no preview', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointerup', 1, p.x, p.y));
    expect(deps.commit).not.toHaveBeenCalled();
    expect(deps.showPreview).not.toHaveBeenCalled();
  });

  test('a 2 px jitter is a click, not a drag', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointermove', 1, p.x + 2, p.y));
    events.dispatchEvent(pointer('pointerup', 1, p.x + 2, p.y));
    expect(deps.showPreview).not.toHaveBeenCalled();
    expect(deps.commit).not.toHaveBeenCalled();
  });

  test('drag away and back to the start: no commit', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    for (let i = 1; i <= 10; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 10 * i, p.y));
    for (let i = 9; i >= 0; i--) events.dispatchEvent(pointer('pointermove', 1, p.x + 10 * i, p.y));
    events.dispatchEvent(pointer('pointerup', 1, p.x, p.y));
    expect(deps.showPreview).toHaveBeenCalled();
    expect(deps.commit).not.toHaveBeenCalled();
  });

  test('pointercancel: no commit, preview cleared, gesture closed', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointermove', 1, p.x + 40, p.y));
    events.dispatchEvent(pointer('pointercancel', 1));
    expect(deps.commit).not.toHaveBeenCalled();
    expect(deps.clearPreview).toHaveBeenCalledTimes(1);
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls).toEqual([[false], [true]]);
    expect(deps.setDragging.mock.calls).toEqual([[true], [false]]);
    expect(deps.pauseSceneEvents.mock.calls).toEqual([[true], [false]]);
  });

  test('focus loss (blur): same as cancel', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointermove', 1, p.x + 40, p.y));
    events.dispatchEvent(new Event('blur'));
    expect(deps.commit).not.toHaveBeenCalled();
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls).toEqual([[false], [true]]);
    expect(deps.setDragging.mock.calls).toEqual([[true], [false]]);
  });
});

describe('release ends every gesture (THE-853)', () => {
  test('release right after the press (0 ms): gesture closed, controls on, isDragging off', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointerup', 1, p.x, p.y));
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls).toEqual([[false], [true]]);
    expect(deps.setDragging.mock.calls).toEqual([[true], [false]]);
    // later moves without a button move nothing
    for (let i = 1; i <= 5; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 12 * i, p.y));
    expect(deps.showPreview).not.toHaveBeenCalled();
  });

  test('a missed release: the next move without a button ends the gesture and writes once', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    for (let i = 1; i <= 5; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 10 * i, p.y));
    events.dispatchEvent(pointer('pointermove', 1, p.x + 60, p.y, { buttons: 0 }));
    expect(openGestureCount()).toBe(0);
    expect(deps.commit).toHaveBeenCalledTimes(1);
    expect(deps.setControlsEnabled.mock.calls.at(-1)).toEqual([true]);
  });

  test('a commit that throws still gives the camera and the scene events back', () => {
    deps.commit.mockImplementation(() => {
      throw new Error('boom');
    });
    const p = press('a', { x: 0, y: 8, z: 0 });
    for (let i = 1; i <= 5; i++) events.dispatchEvent(pointer('pointermove', 1, p.x + 10 * i, p.y));
    expect(() => endGesture(1)).toThrow('boom');
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls.at(-1)).toEqual([true]);
    expect(deps.pauseSceneEvents.mock.calls.at(-1)).toEqual([false]);
  });

  test('events of another pointer do not end or move the gesture', () => {
    const p = press('a', { x: 0, y: 8, z: 0 }, 1);
    events.dispatchEvent(pointer('pointermove', 2, p.x + 40, p.y));
    events.dispatchEvent(pointer('pointerup', 2, p.x + 40, p.y));
    expect(openGestureCount()).toBe(1);
    expect(deps.showPreview).not.toHaveBeenCalled();
  });
});

describe('one gesture per pointer, its own plane (THE-818)', () => {
  test('two nodes pressed in the same pointer event: only the first drags, on its own height', () => {
    const first = press('high', { x: 0, y: 8, z: 0 });
    const second = press('low', { x: 0, y: 0, z: 0 });
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(draggedBy(1)).toBe('high');
    for (let i = 1; i <= 5; i++) events.dispatchEvent(pointer('pointermove', 1, first.x + 10 * i, first.y));
    events.dispatchEvent(pointer('pointerup', 1));
    expect(deps.showPreview.mock.calls.every(([id, pos]) => id === 'high' && pos.y === 8)).toBe(true);
    expect(deps.commit).toHaveBeenCalledTimes(1);
    expect(deps.commit.mock.calls[0][0]).toBe('high');
  });

  test('after the release the next press of the same pointer drags again', () => {
    const p = press('a', { x: 0, y: 8, z: 0 });
    events.dispatchEvent(pointer('pointerup', 1, p.x, p.y));
    expect(press('b', { x: 2, y: 0, z: 2 }).ok).toBe(true);
    expect(draggedBy(1)).toBe('b');
  });
});

describe('one gesture at a time (THE-853)', () => {
  test('a second pointer cannot start a gesture while one is open; ending the first gives everything back', () => {
    const first = press('a', { x: 0, y: 8, z: 0 }, 1);
    const second = press('b', { x: 2, y: 0, z: 2 }, 2);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(openGestureCount()).toBe(1);
    expect(draggedBy(2)).toBeNull();
    for (let i = 1; i <= 5; i++) {
      events.dispatchEvent(pointer('pointermove', 1, first.x + 10 * i, first.y));
      events.dispatchEvent(pointer('pointermove', 2, second.x + 10 * i, second.y));
    }
    events.dispatchEvent(pointer('pointerup', 1));
    events.dispatchEvent(pointer('pointerup', 2));
    expect(openGestureCount()).toBe(0);
    expect(deps.setControlsEnabled.mock.calls).toEqual([[false], [true]]);
    expect(deps.setDragging.mock.calls).toEqual([[true], [false]]);
    expect(deps.pauseSceneEvents.mock.calls).toEqual([[true], [false]]);
    expect(deps.commit).toHaveBeenCalledTimes(1);
    expect(deps.commit.mock.calls[0][0]).toBe('a');
    expect(deps.showPreview.mock.calls.every(([id]) => id === 'a')).toBe(true);
  });
});
