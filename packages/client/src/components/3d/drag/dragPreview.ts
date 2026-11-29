// The preview position of the element that is being dragged (THE-835).
//
// During a gesture the position lives here, not in the architecture store: a store write
// per pointer move re-rendered every element (47.5 ms per step at 600 elements, frame included; 31.7 ms without the frame, see docs/evals/the832/messung.md).
// livePosition() is the one answer to "where is this element right now?". Everything that
// draws an element's position (node, label, selection ring, connections, halos, connection
// preview) reads it through livePosition or useLivePosition.
import { create } from 'zustand';
import type { Point3 } from './dragFence';

export interface DragPreview {
  elementId: string | null;
  position: Point3 | null;
}

interface DragPreviewState extends DragPreview {
  show: (elementId: string, position: Point3) => void;
  clear: () => void;
}

export const useDragPreview = create<DragPreviewState>((set) => ({
  elementId: null,
  position: null,
  show: (elementId, position) => set({ elementId, position }),
  clear: () => set({ elementId: null, position: null }),
}));

/** The position to draw for an element: the preview while it is dragged, else its stored position. */
export function livePosition<P extends Point3>(
  element: { id: string; position3D: P },
  preview: DragPreview = useDragPreview.getState(),
): Point3 {
  return preview.elementId === element.id && preview.position ? preview.position : element.position3D;
}

/** livePosition as a hook. Re-renders only the component of the dragged element. */
export function useLivePosition(element: { id: string; position3D: Point3 }): Point3 {
  const position = useDragPreview((s) => (s.elementId === element.id ? s.position : null));
  return livePosition(element, { elementId: position ? element.id : null, position });
}
