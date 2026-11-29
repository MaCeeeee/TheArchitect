// The one door for waking the 3D scene. The scene renders on demand: when nothing
// happens for a while it stops drawing. Code that starts something the scene must
// show, without an input event or a store change, calls wakeScene().
//
// Do not request frames or change the loop mode anywhere else. SceneIdleGovernor.tsx owns the loop.

type WakeFn = (source?: string) => void;

let current: WakeFn | null = null;

/** Called by SceneIdleGovernor. Returns the function that unregisters it. */
export function registerSceneWake(fn: WakeFn): () => void {
  current = fn;
  return () => {
    if (current === fn) current = null;
  };
}

/** Wake the scene. `source` names the cause; it shows up in the dev diagnostics. */
export function wakeScene(source?: string): void {
  current?.(source);
}
