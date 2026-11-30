// Glue between the scene and the drag gesture: builds the press from an R3F pointer event
// and the dependencies from the R3F root and the stores. NodeObject3D calls pressElement.
import * as THREE from 'three';
import type { RootState, ThreeEvent } from '@react-three/fiber';
import { useArchitectureStore } from '../../../stores/architectureStore';
import { useWorkspaceStore } from '../../../stores/workspaceStore';
import { useDragPreview } from './dragPreview';
import { layerFence } from './dragFence';
import { startGesture, type DragDeps } from './elementDrag';

function depsFor(get: () => RootState): DragDeps {
  return {
    events: window,
    setControlsEnabled: (enabled) => {
      // Synchronous: OrbitControls listens on the same element after R3F, so it sees
      // `enabled = false` for this very press and never starts a rotation.
      const controls = get().controls as unknown as { enabled: boolean } | null;
      if (controls) controls.enabled = enabled;
    },
    setDragging: (dragging) => useArchitectureStore.getState().setDragging(dragging),
    pauseSceneEvents: (paused) => get().setEvents({ enabled: !paused }),
    showPreview: (id, position) => useDragPreview.getState().show(id, position),
    clearPreview: () => useDragPreview.getState().clear(),
    commit: (id, from, to) => {
      void useArchitectureStore.getState().moveElement(id, from, to);
    },
  };
}

/** Starts the drag of an element on a left press. True when a gesture started. */
export function pressElement(elementId: string, e: ThreeEvent<PointerEvent>, get: () => RootState): boolean {
  const state = get();
  const arch = useArchitectureStore.getState();
  const element = arch.elements.find((el) => el.id === elementId);
  if (!element) return false; // proposal overlays (remediation preview) are not in the store
  const rect = state.gl.domElement.getBoundingClientRect();
  const camera = state.camera;
  const raycaster = new THREE.Raycaster();
  const rayAt = (clientX: number, clientY: number) => {
    raycaster.setFromCamera(
      new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1),
      camera,
    );
    return raycaster.ray.clone();
  };
  return startGesture(
    {
      pointerId: e.pointerId,
      elementId,
      start: { ...element.position3D },
      fence: layerFence(element, arch.elements, useWorkspaceStore.getState().workspaces),
      clientX: e.nativeEvent.clientX,
      clientY: e.nativeEvent.clientY,
      rayAt,
    },
    depsFor(get),
  );
}
