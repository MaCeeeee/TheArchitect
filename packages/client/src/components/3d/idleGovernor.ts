// Awake or at rest. Every wake signal keeps the governor awake for idleMs more
// milliseconds. No React, no three: the component SceneIdleGovernor.tsx connects it.

export interface IdleGovernorOptions {
  /** Silence after which the governor goes to rest. */
  idleMs: number;
  /** Called each time the governor goes from rest to awake. */
  onWake: () => void;
}

export interface IdleGovernor {
  wake(source?: string): void;
  isAwake(): boolean;
  stats(): { wakeCount: number; lastSource: string };
  dispose(): void;
}

export function createIdleGovernor(options: IdleGovernorOptions): IdleGovernor {
  let awake = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let wakeCount = 0;
  let lastSource = '';
  let disposed = false;

  return {
    wake(source = 'unknown') {
      if (disposed) return;
      lastSource = source;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        awake = false;
      }, options.idleMs);
      if (!awake) {
        awake = true;
        wakeCount += 1;
        options.onWake();
      }
    },
    isAwake: () => awake,
    stats: () => ({ wakeCount, lastSource }),
    dispose() {
      disposed = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      awake = false;
    },
  };
}
