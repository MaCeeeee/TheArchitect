import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { createIdleGovernor } from './idleGovernor';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('idleGovernor (THE-827)', () => {
  test('it starts at rest', () => {
    const g = createIdleGovernor({ idleMs: 3000, onWake: () => {} });
    expect(g.isAwake()).toBe(false);
  });

  test('a wake signal makes it awake and calls onWake once', () => {
    const onWake = vi.fn();
    const g = createIdleGovernor({ idleMs: 3000, onWake });
    g.wake('dom:pointermove');
    expect(g.isAwake()).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
  });

  test('it rests again after idleMs without a signal', () => {
    const g = createIdleGovernor({ idleMs: 3000, onWake: () => {} });
    g.wake();
    vi.advanceTimersByTime(2999);
    expect(g.isAwake()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(g.isAwake()).toBe(false);
  });

  test('a signal while awake extends the time and does not call onWake again', () => {
    const onWake = vi.fn();
    const g = createIdleGovernor({ idleMs: 3000, onWake });
    g.wake();
    vi.advanceTimersByTime(2000);
    g.wake();
    vi.advanceTimersByTime(2000);
    expect(g.isAwake()).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(g.isAwake()).toBe(false);
  });

  test('signals every 16 ms keep it awake for as long as they come (a running animation)', () => {
    const onWake = vi.fn();
    const g = createIdleGovernor({ idleMs: 3000, onWake });
    for (let t = 0; t < 5000; t += 16) {
      g.wake('camera-flight');
      vi.advanceTimersByTime(16);
    }
    expect(g.isAwake()).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3000);
    expect(g.isAwake()).toBe(false);
  });

  test('waking from rest calls onWake again', () => {
    const onWake = vi.fn();
    const g = createIdleGovernor({ idleMs: 3000, onWake });
    g.wake();
    vi.advanceTimersByTime(3000);
    g.wake();
    expect(onWake).toHaveBeenCalledTimes(2);
  });

  test('stats report how often it woke and the last source', () => {
    const g = createIdleGovernor({ idleMs: 3000, onWake: () => {} });
    g.wake('store:architecture');
    g.wake('dom:wheel');
    expect(g.stats()).toEqual({ wakeCount: 1, lastSource: 'dom:wheel' });
  });

  test('after dispose it stays at rest and ignores signals', () => {
    const onWake = vi.fn();
    const g = createIdleGovernor({ idleMs: 3000, onWake });
    g.wake();
    g.dispose();
    expect(g.isAwake()).toBe(false);
    g.wake();
    expect(g.isAwake()).toBe(false);
    expect(onWake).toHaveBeenCalledTimes(1);
  });
});
