/**
 * THE-833 / THE-836 / THE-837 — moveElement: one PUT, one undo step, revert + toast on failure.
 * Run: cd packages/client && npx vitest run src/stores/architectureStore.move.test.ts
 */
import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/api', () => ({
  architectureAPI: { updateElement: vi.fn(), createElement: vi.fn(), deleteElement: vi.fn() },
}));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

import toast from 'react-hot-toast';
import { architectureAPI } from '../services/api';
import { useArchitectureStore, type ArchitectureElement } from './architectureStore';

const update = vi.mocked(architectureAPI.updateElement);
const toastError = vi.mocked(toast.error);
const s = () => useArchitectureStore.getState();

const element = (id: string, x: number): ArchitectureElement =>
  ({
    id, type: 'process', name: id, description: '', layer: 'business', togafDomain: 'business',
    maturityLevel: 1, riskLevel: 'low', status: 'current', position3D: { x, y: 8, z: 0 }, metadata: {},
  }) as ArchitectureElement;
const pos = (id: string) => s().elements.find((e) => e.id === id)!.position3D;

beforeEach(() => {
  update.mockReset();
  update.mockResolvedValue({} as never);
  toastError.mockReset();
  s().clearProject();
  useArchitectureStore.setState({ projectId: 'p1', elements: [element('a', 0), element('b', 3)], connections: [] });
});

describe('moveElement', () => {
  test('one PUT with the end position and one undo step', async () => {
    const ok = await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: -2 });
    expect(ok).toBe(true);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith('p1', 'a', { position3D: { x: 4.5, y: 8, z: -2 } });
    expect(pos('a')).toEqual({ x: 4.5, y: 8, z: -2 });
    expect(s().history).toHaveLength(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  test('same start and end: no PUT, no undo step', async () => {
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 0, y: 8, z: 0 });
    expect(update).not.toHaveBeenCalled();
    expect(s().history).toHaveLength(0);
  });

  test('server answers 500: element back at the start, no undo step, toast', async () => {
    update.mockRejectedValue(Object.assign(new Error('Request failed with status code 500'), { response: { status: 500 } }));
    const ok = await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: -2 });
    expect(ok).toBe(false);
    expect(pos('a')).toEqual({ x: 0, y: 8, z: 0 });
    expect(s().history).toHaveLength(0);
    expect(s().canUndo).toBe(false);
    expect(toastError).toHaveBeenCalledWith('Position not saved', expect.anything());
  });

  test('no answer (network error): same result', async () => {
    update.mockRejectedValue(new Error('Network Error'));
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: -2 });
    expect(pos('a')).toEqual({ x: 0, y: 8, z: 0 });
    expect(s().history).toHaveLength(0);
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  test('a failed move keeps the undo step of an earlier move', async () => {
    await s().moveElement('b', { x: 3, y: 8, z: 0 }, { x: 6, y: 8, z: 0 });
    update.mockRejectedValue(new Error('Network Error'));
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: -2 });
    expect(s().history).toHaveLength(1);
    s().undo();
    expect(pos('b')).toEqual({ x: 3, y: 8, z: 0 });
    expect(pos('a')).toEqual({ x: 0, y: 8, z: 0 });
  });
});

describe('undo and redo after moves (THE-836)', () => {
  test('one undo after the first move puts the element back', async () => {
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 4.5, y: 8, z: 0 });
    expect(s().canUndo).toBe(true);
    s().undo();
    expect(pos('a')).toEqual({ x: 0, y: 8, z: 0 });
    expect(s().canUndo).toBe(false);
  });

  test('two moves: undo goes back one move at a time, redo forward again', async () => {
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 2, y: 8, z: 0 });
    await s().moveElement('a', { x: 2, y: 8, z: 0 }, { x: 4, y: 8, z: 0 });
    s().undo();
    expect(pos('a').x).toBe(2);
    s().undo();
    expect(pos('a').x).toBe(0);
    s().redo();
    expect(pos('a').x).toBe(2);
    s().redo();
    expect(pos('a').x).toBe(4);
    expect(s().canRedo).toBe(false);
  });

  test('a new change after an undo drops the redo', async () => {
    await s().moveElement('a', { x: 0, y: 8, z: 0 }, { x: 2, y: 8, z: 0 });
    s().undo();
    await s().moveElement('b', { x: 3, y: 8, z: 0 }, { x: 9, y: 8, z: 0 });
    expect(s().canRedo).toBe(false);
    s().undo();
    expect(pos('b').x).toBe(3);
    expect(pos('a').x).toBe(0);
  });
});

describe('repeated moves of one element while saves are open (THE-837)', () => {
  const p0 = { x: 0, y: 8, z: 0 };
  const p1 = { x: 2, y: 8, z: 0 };
  const p2 = { x: 4, y: 8, z: 0 };
  /** A PUT that answers when the test says so. */
  const openPut = () => {
    let resolve!: (v: unknown) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    update.mockReturnValueOnce(promise as never);
    return { ok: () => resolve({}), fail: () => reject(new Error('timeout of 30000ms exceeded')) };
  };

  test('two moves, both fail in order: back at the start, no undo step, two toasts', async () => {
    const put1 = openPut(), put2 = openPut();
    const m1 = s().moveElement('a', p0, p1);
    const m2 = s().moveElement('a', p1, p2);
    put1.fail(); await m1;
    put2.fail(); await m2;
    expect(pos('a')).toEqual(p0);
    expect(s().history).toHaveLength(0);
    expect(toastError).toHaveBeenCalledTimes(2);
  });

  test('two moves, both fail in reverse order: back at the start', async () => {
    const put1 = openPut(), put2 = openPut();
    const m1 = s().moveElement('a', p0, p1);
    const m2 = s().moveElement('a', p1, p2);
    put2.fail(); await m2;
    put1.fail(); await m1;
    expect(pos('a')).toEqual(p0);
    expect(s().history).toHaveLength(0);
  });

  test('first fails, second succeeds: at the second position, one undo step', async () => {
    const put1 = openPut(), put2 = openPut();
    const m1 = s().moveElement('a', p0, p1);
    const m2 = s().moveElement('a', p1, p2);
    put1.fail(); await m1;
    put2.ok(); await m2;
    expect(pos('a')).toEqual(p2);
    expect(s().history).toHaveLength(1);
  });

  test('first succeeds, second fails: at the first position', async () => {
    const put1 = openPut(), put2 = openPut();
    const m1 = s().moveElement('a', p0, p1);
    const m2 = s().moveElement('a', p1, p2);
    put1.ok(); await m1;
    put2.fail(); await m2;
    expect(pos('a')).toEqual(p1);
    expect(s().history).toHaveLength(1);
  });

  test('a later success is not undone by an earlier failure', async () => {
    const put1 = openPut(), put2 = openPut();
    const m1 = s().moveElement('a', p0, p1);
    const m2 = s().moveElement('a', p1, p2);
    put2.ok(); await m2;
    put1.fail(); await m1;
    expect(pos('a')).toEqual(p2);
  });

  test('p0→p1, p1→p2, p2→p1 open; the first fails, the others succeed: at p1', async () => {
    const put1 = openPut(), put2 = openPut(), put3 = openPut();
    const m1 = s().moveElement('a', p0, p1);
    const m2 = s().moveElement('a', p1, p2);
    const m3 = s().moveElement('a', p2, p1);
    put1.fail(); await m1;
    expect(pos('a')).toEqual(p1);
    put2.ok(); await m2;
    put3.ok(); await m3;
    expect(pos('a')).toEqual(p1);
    expect(s().history).toHaveLength(2);
  });
});
