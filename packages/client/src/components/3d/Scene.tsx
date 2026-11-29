import { Canvas } from '@react-three/fiber';
import { Grid, Environment } from '@react-three/drei';
import SceneEffects from './SceneEffects';
import { Suspense, useEffect, useState, useCallback, useMemo } from 'react';
import LayerPlane from './LayerPlane';
import ArchitectureElements from './ArchitectureElements';
import ConnectionLines from './ConnectionLines';
import ViewModeCamera from './ViewModeCamera';
import ContextMenu3D from './ContextMenu3D';
import TransformationXRay from './TransformationXRay';
import PlateauRenderer from './PlateauRenderer';
import ActivityScene from './ActivityScene';
import AgentAvatars3D from './AgentAvatars3D';
import DiscussionBubbles3D from './DiscussionBubbles3D';
import PolicyBoard from './PolicyBoard';
import ConnectionPreview from './ConnectionPreview';
import CriticalityGlow from './CriticalityGlow';
import ComplianceGlow from './ComplianceGlow';
import XRayHUD from './XRayHUD';
import CursorOverlay from '../collaboration/CursorOverlay';
import WorkspaceBar from '../ui/WorkspaceBar';
import PlateauBar from '../ui/PlateauBar';
import PlateauHUD from '../ui/PlateauHUD';
import ActivityHUD from '../ui/ActivityHUD';
import Minimap from '../ui/Minimap';
import { acquireSceneSlot } from './sceneSingleton';
import { resolveRenderSettings, type RenderSettings } from './renderSettings';
import SceneIdleGovernor, { WakeOnMount } from './SceneIdleGovernor';
import { wakeScene } from './sceneWake';
import { useArchitectureStore } from '../../stores/architectureStore';
import { useUIStore } from '../../stores/uiStore';
import { useXRayStore } from '../../stores/xrayStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useRoadmapStore } from '../../stores/roadmapStore';
import { useActivityViewStore } from '../../stores/activityViewStore';
import { ARCHITECTURE_LAYERS } from '@thearchitect/shared/src/constants/togaf.constants';

const LAYER_CONFIG = ARCHITECTURE_LAYERS.map(l => ({
  id: l.id,
  label: l.label,
  y: l.yPosition,
  color: l.color,
}));

interface SceneProps {
  /** Overrides for resolution and post-processing. Only the perf harness passes this. */
  renderOverrides?: Partial<RenderSettings>;
}

export default function Scene({ renderOverrides }: SceneProps = {}) {
  const renderSettings = useMemo(() => resolveRenderSettings(renderOverrides), [renderOverrides]);
  // ADR-0005 AC-6: exactly one architecture canvas may live at a time.
  useEffect(() => acquireSceneSlot(), []);

  const visibleLayers = useArchitectureStore((s) => s.visibleLayers);
  const clearSelection = useArchitectureStore((s) => s.clearSelection);
  const closeContextMenu = useArchitectureStore((s) => s.closeContextMenu);
  const isXRayActive = useXRayStore((s) => s.isActive);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const isPlateauActive = useRoadmapStore((s) => s.isPlateauViewActive);
  // Track re-form (THE-500): station-driven, gated on computed plateaus — NOT
  // roadmaps.length. PlateauRenderer returns null with 0 snapshots, so gating on
  // the roadmap list alone would swap the box-world for a blank renderer.
  const journeyStation = useUIStore((s) => s.journeyStation);
  const hasPlateaus = useRoadmapStore((s) => s.plateauSnapshots.length > 0);
  const trackReform = journeyStation === 'track' && hasPlateaus;
  const isActivityActive = useActivityViewStore((s) => s.isActive);

  // WebGL context-loss recovery. The browser drops the GL context under memory
  // pressure or too many live contexts (many tabs). Without preventDefault() on
  // 'webglcontextlost' the browser never attempts to restore it, so the canvas
  // stays permanently black. We preventDefault (three.js re-inits GL on restore)
  // and surface a calm overlay for the brief gap instead of a dead scene. The
  // scene renders on demand, so the restore handler must wake it to repaint.
  const [contextLost, setContextLost] = useState(false);
  const handleContextLost = useCallback((e: Event) => {
    e.preventDefault();
    setContextLost(true);
  }, []);
  const handleContextRestored = useCallback(() => {
    setContextLost(false);
    wakeScene('context-restored');
  }, []);

  const handleCanvasClick = () => {
    clearSelection();
    closeContextMenu();
  };

  return (
    <div className="relative w-full h-full">
      <Canvas
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        dpr={[1, renderSettings.maxDpr]}
        frameloop="demand"
        style={{ background: isXRayActive ? '#080e1a' : '#0a0a0a' }}
        onPointerMissed={handleCanvasClick}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          canvas.addEventListener('webglcontextlost', handleContextLost, false);
          canvas.addEventListener('webglcontextrestored', handleContextRestored, false);
        }}
      >
        <SceneIdleGovernor />
        <Suspense fallback={null}>
          <WakeOnMount source="scene-content" />
          {/* Lighting */}
          <ambientLight intensity={isXRayActive ? 0.25 : 0.4} />
          <directionalLight position={[10, 20, 10]} intensity={isXRayActive ? 0.5 : 0.8} castShadow />
          <pointLight position={[-10, 10, -10]} intensity={0.3} color="#00ff41" />

          {/* Activity View: replaces normal rendering with pyramid drill-down */}
          {isActivityActive ? (
            <ActivityScene />
          ) : (isPlateauActive || trackReform) ? (
            <>
              <PlateauRenderer />
              <AgentAvatars3D />
              <DiscussionBubbles3D plateauMode />
            </>
          ) : (
            <>
              {/* Render layer planes per workspace (or once if no workspaces) */}
              {(workspaces.length > 0 ? workspaces : [{ id: 'default', name: '', offsetX: 0 }]).map((ws) =>
                LAYER_CONFIG.map(
                  (layer) => {
                    if (!visibleLayers.has(layer.id)) return null;
                    return (
                      <LayerPlane
                        key={`${ws.id}-${layer.id}`}
                        layerId={layer.id}
                        label={layer.label}
                        yPosition={layer.y}
                        color={layer.color}
                        offsetX={ws.offsetX}
                        workspaceName={layer.id === 'strategy' && workspaces.length > 1 ? ws.name : undefined}
                      />
                    );
                  }
                )
              )}

              <ArchitectureElements />
              <ConnectionLines />
              <ConnectionPreview />
              <CriticalityGlow />
              <ComplianceGlow />
              {!isXRayActive && <CursorOverlay />}

              {/* TransformationXRay renders its own lights, sub-views, and HUD */}
              <TransformationXRay />

              {/* MiroFish Agent Avatars + Discussion Bubbles (visible during/after simulation) */}
              <AgentAvatars3D />
              <DiscussionBubbles3D />
              <PolicyBoard />
            </>
          )}

          {/* Ground grid */}
          <Grid
            args={[50, 50]}
            position={[0, -6, 0]}
            cellSize={1}
            cellThickness={isXRayActive ? 0.2 : 0.5}
            cellColor={isXRayActive ? '#0a0a0a' : '#111111'}
            sectionSize={5}
            sectionThickness={isXRayActive ? 0.3 : 1}
            sectionColor={isXRayActive ? '#111111' : '#1a2a1a'}
            fadeDistance={50}
            infiniteGrid
          />

          <ViewModeCamera />
          <Environment files="/hdri/dikhololo_night_1k.hdr" />

          {/* Bloom — luminous "glassy orb" glow on the emissive ArchiMate elements.
              Labels are drei <Html> (DOM), so they stay crisp. */}
          {renderSettings.bloom && (
            <SceneEffects
              multisampling={renderSettings.multisampling}
              smaa={renderSettings.smaa}
              isXRayActive={isXRayActive}
            />
          )}
        </Suspense>
      </Canvas>

      {/* Context menu overlay - hide in X-Ray mode */}
      {!isXRayActive && <ContextMenu3D />}

      {/* Workspace navigation bar (hidden during plateau view) */}
      {!isXRayActive && !isPlateauActive && <WorkspaceBar />}

      {/* Plateau navigation bar + HUD */}
      {isPlateauActive && !isActivityActive && <PlateauBar />}
      {isPlateauActive && !isActivityActive && <PlateauHUD />}

      {/* Activity-View HUD */}
      {isActivityActive && <ActivityHUD />}

      {/* Minimap */}
      {!isXRayActive && !isPlateauActive && workspaces.length > 1 && <Minimap />}

      {/* X-Ray HUD - rendered OUTSIDE Canvas so it stays fixed on screen */}
      {isXRayActive && <XRayHUD />}

      {/* WebGL context-loss recovery overlay — calm feedback during the restore
          gap instead of a dead black canvas. Clears itself on 'webglcontextrestored'. */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#0a0a0a]/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#334155] border-t-[#7c3aed]" />
            <p className="text-sm font-medium text-slate-200">Restoring 3D view…</p>
            <p className="text-xs text-slate-400">Reconnecting the graphics context — this only takes a moment.</p>
          </div>
        </div>
      )}
    </div>
  );
}
