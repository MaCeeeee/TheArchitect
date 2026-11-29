import { describe, test, expect, vi } from 'vitest';
import { registerSceneWake, wakeScene } from './sceneWake';

describe('sceneWake (THE-827)', () => {
  test('wakeScene without a registered scene does nothing', () => {
    expect(() => wakeScene('nobody-listens')).not.toThrow();
  });

  test('a registered scene receives the wake call with its source', () => {
    const wake = vi.fn();
    const unregister = registerSceneWake(wake);
    wakeScene('camera-flight');
    expect(wake).toHaveBeenCalledWith('camera-flight');
    unregister();
  });

  test('after unregistering, the scene no longer receives calls', () => {
    const wake = vi.fn();
    const unregister = registerSceneWake(wake);
    unregister();
    wakeScene('late');
    expect(wake).not.toHaveBeenCalled();
  });

  test('unregistering an old scene does not remove a newer one', () => {
    const first = vi.fn();
    const second = vi.fn();
    const unregisterFirst = registerSceneWake(first);
    const unregisterSecond = registerSceneWake(second);
    unregisterFirst();
    wakeScene('still-there');
    expect(second).toHaveBeenCalledWith('still-there');
    unregisterSecond();
  });
});
