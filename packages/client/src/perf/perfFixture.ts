// Turns the self-model into a scene fixture: n copies side by side, with a chosen
// share of high-risk elements. Used only by the perf harness.
import type { ArchitectureElement, Connection } from '../stores/architectureStore';

export interface PerfElement {
  id: string;
  type: string;
  name: string;
  description: string;
  layer: string;
  togafDomain: string;
  maturityLevel: number;
  riskLevel: string;
  status: string;
  position3D: { x: number; y: number; z: number };
  metadata: Record<string, unknown>;
}

export interface PerfConnection {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  label?: string;
}

export interface PerfModel {
  elements: PerfElement[];
  connections: PerfConnection[];
}

export interface FixtureOptions {
  /** How many copies of the model to place side by side. */
  copies?: number;
  /** Share of elements marked high-risk, e.g. 0.1 = every tenth element. */
  riskShare?: number;
}

const COPIES_PER_ROW = 4;
const COPY_WIDTH = 24;
const COPY_DEPTH = 20;

export function buildFixture(
  model: PerfModel,
  { copies = 1, riskShare = 0 }: FixtureOptions = {},
): { elements: ArchitectureElement[]; connections: Connection[] } {
  const every = riskShare > 0 ? Math.max(1, Math.round(1 / riskShare)) : 0;
  const elements: PerfElement[] = [];
  const connections: PerfConnection[] = [];
  for (let k = 0; k < copies; k++) {
    const dx = (k % COPIES_PER_ROW) * COPY_WIDTH - ((Math.min(copies, COPIES_PER_ROW) - 1) * COPY_WIDTH) / 2;
    const dz = Math.floor(k / COPIES_PER_ROW) * COPY_DEPTH;
    model.elements.forEach((e, i) => {
      elements.push({
        ...e,
        id: `${e.id}-${k}`,
        riskLevel: every > 0 && i % every === 0 ? 'high' : e.riskLevel,
        position3D: { x: e.position3D.x + dx, y: e.position3D.y, z: e.position3D.z + dz },
      });
    });
    model.connections.forEach((c) => {
      connections.push({ ...c, id: `${c.id}-${k}`, sourceId: `${c.sourceId}-${k}`, targetId: `${c.targetId}-${k}` });
    });
  }
  return {
    elements: elements as unknown as ArchitectureElement[],
    connections: connections as Connection[],
  };
}
