// Owns the render loop of the scene. The canvas runs in demand mode.
// While the governor is awake it asks for the next frame from inside each frame;
// IDLE_MS after the last wake signal it stops asking and the loop ends by itself.
//
// Wake signals: input on the canvas, a change in a store the scene reads, a resize,
// and explicit calls of wakeScene() (camera flight, context restore, scene content
// mounted).
//
// The libraries also request single frames on their own: react-three-fiber when a
// three.js prop changes, drei's OrbitControls on every camera change. Those frames
// do not pass through this governor. They draw the change, but they do not open the
// three-second window, and their first delta is the whole pause. Anything that must
// animate goes through a wake signal.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createIdleGovernor, type IdleGovernor as Governor } from './idleGovernor';
import { registerSceneWake, wakeScene } from './sceneWake';
import { useArchitectureStore } from '../../stores/architectureStore';
import { useUIStore } from '../../stores/uiStore';
import { useXRayStore } from '../../stores/xrayStore';
import { useRoadmapStore } from '../../stores/roadmapStore';
import { useSimulationStore } from '../../stores/simulationStore';
import { useComplianceStore } from '../../stores/complianceStore';
import { useActivityViewStore } from '../../stores/activityViewStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useScenarioStore } from '../../stores/scenarioStore';
import { useRemediationStore } from '../../stores/remediationStore';
import { useGroupModeStore } from '../../stores/groupModeStore';
import { useCriticalityStore } from '../../stores/criticalityStore';
import { useCollaborationStore } from '../../stores/collaborationStore';
import { useDragPreview } from './drag/dragPreview';

/** Silence after which the scene stops drawing (THE-503, option A). */
export const IDLE_MS = 3000;

type Subscribable = { subscribe: (listener: () => void) => () => void };

// Every store a component inside the canvas reads. A new scene store goes here.
const SCENE_STORES: Array<[string, Subscribable]> = [
  ['architecture', useArchitectureStore],
  ['ui', useUIStore],
  ['xray', useXRayStore],
  ['roadmap', useRoadmapStore],
  ['simulation', useSimulationStore],
  ['compliance', useComplianceStore],
  ['activityView', useActivityViewStore],
  ['workspace', useWorkspaceStore],
  ['scenario', useScenarioStore],
  ['remediation', useRemediationStore],
  ['groupMode', useGroupModeStore],
  ['criticality', useCriticalityStore],
  ['collaboration', useCollaborationStore],
  ['dragPreview', useDragPreview],
];

const POINTER_EVENTS = ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'touchstart'] as const;

function isTextInput(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

export default function SceneIdleGovernor() {
  const invalidate = useThree((s) => s.invalidate);
  const clock = useThree((s) => s.clock);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  // The element R3F attached its pointer events to (the outer div of <Canvas>).
  // OrbitControls and drei <Html> labels live there too.
  const connected = useThree((s) => s.events.connected) as unknown;
  const governorRef = useRef<Governor | null>(null);

  useEffect(() => {
    const governor = createIdleGovernor({
      idleMs: IDLE_MS,
      onWake: () => {
        // The clock kept running while nothing was drawn. Without this line the first
        // frame gets the whole pause as delta and every lerp jumps to its end.
        clock.oldTime = performance.now();
        invalidate();
      },
    });
    governorRef.current = governor;

    const unregister = registerSceneWake((source) => governor.wake(source));
    // Listen where R3F connected its events (the outer div of <Canvas>). OrbitControls
    // listens there, and drei <Html> labels are appended there, so a pointer over a
    // label counts as a pointer over the scene. Before R3F connects, fall back to the
    // canvas wrapper; the effect runs again once `connected` is set.
    const surface: HTMLElement =
      connected instanceof HTMLElement ? connected : (gl.domElement.parentElement ?? gl.domElement);
    const onPointer = (e: Event) => governor.wake(`dom:${e.type}`);
    const onKey = (e: KeyboardEvent) => {
      if (!isTextInput(e.target)) governor.wake('dom:keydown');
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') governor.wake('visibility');
    };
    POINTER_EVENTS.forEach((name) => surface.addEventListener(name, onPointer, { passive: true }));
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisible);
    const unsubscribe = SCENE_STORES.map(([name, store]) => store.subscribe(() => governor.wake(`store:${name}`)));

    const devWindow = window as unknown as { __sceneGovernor?: unknown };
    const devHandle = { isAwake: governor.isAwake, stats: governor.stats };
    if (import.meta.env.DEV) devWindow.__sceneGovernor = devHandle;

    governor.wake('mount');

    return () => {
      unregister();
      POINTER_EVENTS.forEach((name) => surface.removeEventListener(name, onPointer));
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisible);
      unsubscribe.forEach((off) => off());
      governor.dispose();
      governorRef.current = null;
      // Do not leave a handle to a disposed governor; a newer scene may own it already.
      if (devWindow.__sceneGovernor === devHandle) delete devWindow.__sceneGovernor;
    };
  }, [invalidate, clock, gl, connected]);

  // A resize gets one frame from the library; give it the full window.
  useEffect(() => {
    governorRef.current?.wake('resize');
  }, [size]);

  // Awake: ask for one more frame from inside this frame. At rest nobody asks.
  useFrame(() => {
    if (governorRef.current?.isAwake()) invalidate();
  });

  return null;
}

/** Wakes the scene when it mounts. Inside <Suspense> it fires when late content (the HDRI) arrives. */
export function WakeOnMount({ source }: { source: string }) {
  useEffect(() => {
    wakeScene(source);
  }, [source]);
  return null;
}
