// The drag gesture of a scene element (THE-813, THE-832). No React state.
//
// Rules:
// - All state of a gesture lives in one object here, keyed by pointer id. React state would
//   be read from an old closure: a pointerup that came before React committed
//   `dragging = true` used to leave the gesture open forever (THE-853).
// - At most one gesture at a time, whatever the pointer (THE-818, THE-853): camera controls,
//   scene events and `isDragging` are global switches, so a second touch must not own them too.
//   Each gesture has its own plane.
// - The gesture listens on `events` (window in the app) from press to release, so release,
//   cancel and focus loss always end it, wherever the pointer is.
// - During the gesture nothing is written: the position goes to the preview. Release writes
//   once through `commit`, and only when the position changed (THE-833, THE-836).
import type * as THREE from 'three';
import { beginFrame, DRAG_THRESHOLD_PX, samePosition, stepPosition, type DragFrame } from './dragGeometry';
import { gestureFence, type Fence, type Point3 } from './dragFence';

export interface DragDeps {
  /** Where the gesture listens for pointermove/pointerup/pointercancel/blur (window in the app). */
  events: EventTarget;
  /** Switches the camera controls; called synchronously at press and at the end. */
  setControlsEnabled: (enabled: boolean) => void;
  /** Mirrors the gesture in the store flag `isDragging`. */
  setDragging: (dragging: boolean) => void;
  /**
   * Pauses the scene's own pointer events while the element moves. Otherwise every move
   * raycasts all elements for hover (cost grows with the model, THE-835).
   */
  pauseSceneEvents: (paused: boolean) => void;
  showPreview: (elementId: string, position: Point3) => void;
  clearPreview: () => void;
  /** The one write of a gesture. */
  commit: (elementId: string, from: Point3, to: Point3) => void;
}

export interface GestureStart {
  pointerId: number;
  elementId: string;
  /** Position of the element at the press (from the store). */
  start: Point3;
  /** Fence of the element's layer (layerFence). */
  fence: Fence;
  clientX: number;
  clientY: number;
  /** The mouse ray for a pointer position in client pixels. */
  rayAt: (clientX: number, clientY: number) => THREE.Ray;
}

interface Gesture {
  elementId: string;
  start: Point3;
  last: Point3;
  fence: Fence;
  frame: DragFrame;
  downX: number;
  downY: number;
  moved: boolean;
  rayAt: GestureStart['rayAt'];
  deps: DragDeps;
  detach: () => void;
}

const gestures = new Map<number, Gesture>();

type PointerLike = Event & { pointerId?: number; clientX?: number; clientY?: number; buttons?: number };

/** Starts a gesture. False when a gesture is already open or the press gives no usable plane. */
export function startGesture(s: GestureStart, deps: DragDeps): boolean {
  if (gestures.size > 0) return false;
  const frame = beginFrame(s.rayAt(s.clientX, s.clientY), s.start);
  if (!frame) return false;
  // Pure computations before any listener is attached: a throw here leaks nothing.
  const fence = gestureFence(s.fence, s.start);

  const onMove = (e: Event) => {
    const p = e as PointerLike;
    if (p.pointerId !== s.pointerId) return;
    // A move without a pressed button means the release was missed: end the gesture there.
    if (p.buttons === 0) endGesture(s.pointerId);
    else moveGesture(s.pointerId, p.clientX ?? 0, p.clientY ?? 0);
  };
  const onUp = (e: Event) => {
    if ((e as PointerLike).pointerId === s.pointerId) endGesture(s.pointerId);
  };
  const onCancel = (e: Event) => {
    if ((e as PointerLike).pointerId === s.pointerId) cancelGesture(s.pointerId);
  };
  const onBlur = () => cancelGesture(s.pointerId);
  deps.events.addEventListener('pointermove', onMove, true);
  deps.events.addEventListener('pointerup', onUp, true);
  deps.events.addEventListener('pointercancel', onCancel, true);
  deps.events.addEventListener('blur', onBlur);
  const detach = () => {
    deps.events.removeEventListener('pointermove', onMove, true);
    deps.events.removeEventListener('pointerup', onUp, true);
    deps.events.removeEventListener('pointercancel', onCancel, true);
    deps.events.removeEventListener('blur', onBlur);
  };

  gestures.set(s.pointerId, {
    elementId: s.elementId,
    start: { ...s.start },
    last: { ...s.start },
    fence,
    frame,
    downX: s.clientX,
    downY: s.clientY,
    moved: false,
    rayAt: s.rayAt,
    deps,
    detach,
  });
  deps.setControlsEnabled(false);
  deps.setDragging(true);
  return true;
}

export function moveGesture(pointerId: number, clientX: number, clientY: number): void {
  const g = gestures.get(pointerId);
  if (!g) return;
  if (!g.moved) {
    if (Math.hypot(clientX - g.downX, clientY - g.downY) < DRAG_THRESHOLD_PX) return;
    g.moved = true;
    g.deps.pauseSceneEvents(true);
  }
  const next = stepPosition(g.frame, g.rayAt(clientX, clientY), g.last, g.fence);
  if (!next || samePosition(next, g.last)) return;
  g.last = next;
  g.deps.showPreview(g.elementId, next);
}

function finish(pointerId: number, write: boolean): void {
  const g = gestures.get(pointerId);
  if (!g) return;
  gestures.delete(pointerId);
  g.detach();
  try {
    if (write && g.moved && !samePosition(g.last, g.start)) g.deps.commit(g.elementId, g.start, g.last);
  } finally {
    // Whatever commit does, the scene gets its events, the flag and the camera back.
    if (g.moved) {
      g.deps.clearPreview();
      g.deps.pauseSceneEvents(false);
    }
    g.deps.setDragging(false);
    g.deps.setControlsEnabled(true);
  }
}

/** Release: writes once when the position changed. */
export function endGesture(pointerId: number): void {
  finish(pointerId, true);
}

/** Cancel (pointercancel, focus loss): the element goes back, nothing is written. */
export function cancelGesture(pointerId: number): void {
  finish(pointerId, false);
}

/** Number of open gestures (tests and perf probes). */
export function openGestureCount(): number {
  return gestures.size;
}

/** The element a pointer drags, if any (tests and perf probes). */
export function draggedBy(pointerId: number): string | null {
  return gestures.get(pointerId)?.elementId ?? null;
}
