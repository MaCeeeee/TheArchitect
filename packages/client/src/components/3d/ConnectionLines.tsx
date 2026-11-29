import { memo, useRef, useMemo } from 'react';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useArchitectureStore } from '../../stores/architectureStore';
import { useXRayStore } from '../../stores/xrayStore';
import { useStationSalience } from '../../hooks/useStationSalience';
import { livePosition, useDragPreview } from './drag/dragPreview';
import type { ArchitectureElement, Connection } from '../../stores/architectureStore';
import type { XRayElementData, XRayPosition, XRaySubView } from '../../stores/xrayStore';

const CONNECTION_COLORS: Record<string, string> = {
  depends_on: '#ef4444',
  connects_to: '#3b82f6',
  belongs_to: '#22c55e',
  implements: '#f97316',
  data_flow: '#06b6d4',
  triggers: '#eab308',
  uses: '#00ff41',
  produces: '#06b6d4',
  runs_on: '#00ff41',
  stored_in: '#3b82f6',
  integrates: '#f59e0b',
  orchestrated_by: '#ec4899',
  cross_architecture: '#fbbf24',
};

function FlowParticle({ curve, color, speed, offset }: {
  curve: THREE.QuadraticBezierCurve3;
  color: string;
  speed: number;
  offset: number;
}) {
  const ref = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!ref.current) return;
    const t = ((state.clock.elapsedTime * speed + offset) % 1);
    const point = curve.getPoint(t);
    ref.current.position.copy(point);
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.08, 8, 8]} />
      <meshBasicMaterial color={color} transparent opacity={0.9} />
    </mesh>
  );
}

function CrossArchitectureLine({ points, color, lineWidth, opacity }: {
  points: THREE.Vector3[];
  color: string;
  lineWidth: number;
  opacity: number;
}) {
  // Render every other segment for a dashed effect
  const segments: THREE.Vector3[][] = [];
  for (let i = 0; i < points.length - 1; i += 2) {
    const seg = [points[i]];
    if (i + 1 < points.length) seg.push(points[i + 1]);
    if (seg.length === 2) segments.push(seg);
  }

  return (
    <group>
      {segments.map((seg, i) => (
        <Line
          key={i}
          points={seg}
          color={color}
          lineWidth={lineWidth}
          transparent
          opacity={opacity}
        />
      ))}
    </group>
  );
}

interface LineContext {
  selectedConnectionId: string | null;
  selectedElementId: string | null;
  isXRayActive: boolean;
  xraySubView: XRaySubView;
  xrayElementData: Map<string, XRayElementData>;
  criticalPathSet: Set<string>;
  xrayPositions: Map<string, XRayPosition>;
  salience: ReturnType<typeof useStationSalience>;
}

type Point = { x: number; y: number; z: number };

export default function ConnectionLines() {
  const elements = useArchitectureStore((s) => s.elements);
  const connections = useArchitectureStore((s) => s.connections);
  const visibleLayers = useArchitectureStore((s) => s.visibleLayers);
  const selectedConnectionId = useArchitectureStore((s) => s.selectedConnectionId);
  const selectedElementId = useArchitectureStore((s) => s.selectedElementId);
  // Changes twice per gesture (start, end). The steps in between re-render only DraggedLines.
  const draggedId = useDragPreview((s) => s.elementId);

  const isXRayActive = useXRayStore((s) => s.isActive);
  const xraySubView = useXRayStore((s) => s.subView);
  const xrayElementData = useXRayStore((s) => s.elementData);
  const criticalPath = useXRayStore((s) => s.criticalPath);
  const xrayPositions = useXRayStore((s) => s.xrayPositions);

  const salience = useStationSalience();

  const criticalPathSet = useMemo(() => new Set(criticalPath), [criticalPath]);

  const elementMap = useMemo(() => {
    const map = new Map<string, (typeof elements)[0]>();
    for (const el of elements) map.set(el.id, el);
    return map;
  }, [elements]);

  // Build set of policy node IDs to filter their connections
  const policyNodeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const el of elements) {
      if (el.metadata?.isPolicyNode) ids.add(el.id);
    }
    return ids;
  }, [elements]);

  // Build set of activity node IDs (drill-down sub-processes hidden in main scene)
  const activityIds = useMemo(() => {
    const ids = new Set<string>();
    for (const el of elements) {
      if (el.metadata?.isActivity) ids.add(el.id);
    }
    return ids;
  }, [elements]);

  const visibleConnections = useMemo(() => {
    // Dedupe by connection.id — Neo4j has no unique constraint on Connection.id,
    // and EnvisionPanel.syncToExplorer can create same-id duplicates on repeated runs.
    // This also prevents two 3D-lines being rendered on top of each other.
    const seen = new Set<string>();
    return connections.filter((conn) => {
      if (seen.has(conn.id)) return false;
      seen.add(conn.id);
      const source = elementMap.get(conn.sourceId);
      const target = elementMap.get(conn.targetId);
      if (!source || !target) return false;
      // Filter out connections to/from policy nodes (INFLUENCES are internal plumbing)
      if (policyNodeIds.has(conn.sourceId) || policyNodeIds.has(conn.targetId)) return false;
      // Filter out connections to/from activities (only visible inside Activity-View)
      if (activityIds.has(conn.sourceId) || activityIds.has(conn.targetId)) return false;
      if (!visibleLayers.has(source.layer) || !visibleLayers.has(target.layer)) return false;
      return true;
    });
  }, [connections, elementMap, visibleLayers, policyNodeIds, activityIds]);

  const ctx = useMemo<LineContext>(
    () => ({ selectedConnectionId, selectedElementId, isXRayActive, xraySubView, xrayElementData, criticalPathSet, xrayPositions, salience }),
    [selectedConnectionId, selectedElementId, isXRayActive, xraySubView, xrayElementData, criticalPathSet, xrayPositions, salience],
  );

  // The connections of the dragged element move to DraggedLines for the gesture.
  const [resting, moving] = useMemo(() => {
    if (!draggedId) return [visibleConnections, [] as Connection[]];
    const still: Connection[] = [];
    const dragged: Connection[] = [];
    for (const c of visibleConnections) (c.sourceId === draggedId || c.targetId === draggedId ? dragged : still).push(c);
    return [still, dragged];
  }, [visibleConnections, draggedId]);

  return (
    <group>
      {resting.map((conn) => {
        const source = elementMap.get(conn.sourceId)!;
        const target = elementMap.get(conn.targetId)!;
        return <ConnectionLine key={conn.id} conn={conn} source={source} target={target} from={source.position3D} to={target.position3D} ctx={ctx} />;
      })}
      {moving.length > 0 && <DraggedLines connections={moving} elementMap={elementMap} ctx={ctx} />}
    </group>
  );
}

/** The connections of the dragged element. Re-renders on every drag step; nothing else does. */
function DraggedLines({ connections, elementMap, ctx }: {
  connections: Connection[];
  elementMap: Map<string, ArchitectureElement>;
  ctx: LineContext;
}) {
  const elementId = useDragPreview((s) => s.elementId);
  const position = useDragPreview((s) => s.position);
  const preview = { elementId, position };
  return (
    <>
      {connections.map((conn) => {
        const source = elementMap.get(conn.sourceId)!;
        const target = elementMap.get(conn.targetId)!;
        return (
          <ConnectionLine
            key={conn.id}
            conn={conn}
            source={source}
            target={target}
            from={livePosition(source, preview)}
            to={livePosition(target, preview)}
            ctx={ctx}
          />
        );
      })}
    </>
  );
}

// memo: a resting line keeps its props during a gesture and does not re-render.
const ConnectionLine = memo(function ConnectionLine({ conn, source, target, from, to, ctx }: {
  conn: Connection;
  source: ArchitectureElement;
  target: ArchitectureElement;
  from: Point;
  to: Point;
  ctx: LineContext;
}) {
  const { selectedConnectionId, selectedElementId, isXRayActive, xraySubView, xrayElementData, criticalPathSet, xrayPositions, salience } = ctx;
  const isSelected = selectedConnectionId === conn.id;
  const isHighlighted =
    selectedElementId === conn.sourceId || selectedElementId === conn.targetId;
  const connColor = CONNECTION_COLORS[conn.type] || '#4a5a4a';

  // Determine source/target positions based on mode
  let start: THREE.Vector3;
  let end: THREE.Vector3;

  if (isXRayActive && xraySubView !== 'simulation') {
    // Use X-Ray scale positions
    const srcPos = xrayPositions.get(source.id);
    const tgtPos = xrayPositions.get(target.id);
    start = srcPos
      ? new THREE.Vector3(srcPos.x, srcPos.y, srcPos.z)
      : new THREE.Vector3(from.x, from.y, from.z);
    end = tgtPos
      ? new THREE.Vector3(tgtPos.x, tgtPos.y, tgtPos.z)
      : new THREE.Vector3(to.x, to.y, to.z);
  } else {
    start = new THREE.Vector3(from.x, from.y, from.z);
    end = new THREE.Vector3(to.x, to.y, to.z);
  }

  const isCrossArchitecture = conn.type === 'cross_architecture';

  const mid = start.clone().lerp(end, 0.5);
  mid.y += isCrossArchitecture ? 4 : 1.5;

  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const points = curve.getPoints(32);

  // X-Ray mode: connections between high-risk elements are brighter and thicker
  let lineColor: string;
  let lineWidth: number;
  let opacity: number;
  let showParticles: boolean;

  if (isXRayActive && xraySubView === 'risk') {
    const sourceData = xrayElementData.get(source.id);
    const targetData = xrayElementData.get(target.id);
    const avgRisk = ((sourceData?.riskScore || 0) + (targetData?.riskScore || 0)) / 2;

    const isCriticalConn = criticalPathSet.has(source.id) && criticalPathSet.has(target.id);
    if (isCriticalConn) {
      lineColor = '#ffffff';
      lineWidth = 0.5;
      opacity = 0.1;
      showParticles = false;
    } else if (avgRisk >= 6) {
      lineColor = '#ef4444';
      lineWidth = 2.5;
      opacity = 0.6;
      showParticles = true;
    } else if (avgRisk >= 4) {
      lineColor = '#f97316';
      lineWidth = 1.5;
      opacity = 0.4;
      showParticles = false;
    } else {
      lineColor = '#1a2a1a';
      lineWidth = 0.8;
      opacity = 0.15;
      showParticles = false;
    }
  } else if (isXRayActive && xraySubView === 'cost') {
    const sourceData = xrayElementData.get(source.id);
    const targetData = xrayElementData.get(target.id);
    const avgCost = ((sourceData?.estimatedCost || 0) + (targetData?.estimatedCost || 0)) / 2;

    // Connections between expensive elements are highlighted
    if (avgCost >= 50000) {
      lineColor = '#ef4444';
      lineWidth = 2.5;
      opacity = 0.5;
      showParticles = true;
    } else if (avgCost >= 25000) {
      lineColor = '#f97316';
      lineWidth = 1.8;
      opacity = 0.35;
      showParticles = false;
    } else if (avgCost >= 10000) {
      lineColor = '#3b82f6';
      lineWidth = 1.2;
      opacity = 0.25;
      showParticles = false;
    } else {
      lineColor = '#1a2a1a';
      lineWidth = 0.6;
      opacity = 0.1;
      showParticles = false;
    }

    // Connections involving optimization targets get green tint
    const hasOptimization = (sourceData?.optimizationPotential || 0) > 0
      || (targetData?.optimizationPotential || 0) > 0;
    if (hasOptimization) {
      lineColor = '#22c55e';
      opacity = Math.max(opacity, 0.3);
    }
  } else if (isCrossArchitecture) {
    lineColor = '#fbbf24';
    lineWidth = isSelected ? 3 : 2;
    opacity = isSelected ? 1 : 0.6;
    showParticles = true;
  } else {
    lineColor = isSelected ? '#ffffff' : isHighlighted ? connColor : '#4a5a4a';
    lineWidth = isSelected ? 3 : isHighlighted ? 2 : 1.5;
    opacity = isSelected ? 1 : isHighlighted ? 0.8 : 0.4;
    showParticles = isHighlighted || isSelected;
  }

  // Station-adaptive salience (THE-500): dim by the weaker endpoint. Skipped
  // under X-Ray, which already owns opacity. Inert in classic (map is all-1).
  if (!isXRayActive) {
    const edgeSalience = Math.min(salience.get(conn.sourceId) ?? 1, salience.get(conn.targetId) ?? 1);
    opacity = opacity * edgeSalience;
  }

  return (
    <group key={conn.id}>
      {isCrossArchitecture ? (
        <CrossArchitectureLine points={points} color={lineColor} lineWidth={lineWidth} opacity={opacity} />
      ) : (
        <Line
          points={points}
          color={lineColor}
          lineWidth={lineWidth}
          transparent
          opacity={opacity}
        />
      )}
      {showParticles && (
        <>
          <FlowParticle curve={curve} color={isXRayActive ? lineColor : connColor} speed={isCrossArchitecture ? 0.2 : isXRayActive ? 0.5 : 0.3} offset={0} />
          <FlowParticle curve={curve} color={isXRayActive ? lineColor : connColor} speed={isCrossArchitecture ? 0.2 : isXRayActive ? 0.5 : 0.3} offset={0.5} />
        </>
      )}
    </group>
  );
});
