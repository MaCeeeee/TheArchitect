import { create } from 'zustand';
import toast from 'react-hot-toast';
import { architectureAPI } from '../services/api';
import { ARCHITECTURE_LAYERS, LAYER_Y, resolveElementY } from '@thearchitect/shared/src/constants/togaf.constants';
import type { ArchitectureLayer, TOGAFDomain } from '@thearchitect/shared/src/types/architecture.types';

/**
 * Layer-Y enforcement: keep `position3D.y` consistent with the element's layer.
 * Hidden drilldown activities (parked at y <= -50, see ACTIVITY_HIDDEN_Y in
 * server data files) are exempt — they live in a separate frame.
 *
 * Without this guard, malformed inbound data (legacy persistence quirks across
 * multiple writers: blueprint.calculatePositions, envisionSync, manual drag,
 * AI generators) leaves elements rendering on the wrong layer plateau even
 * though their `layer` field is correct.
 */
function alignYToLayer<T extends { layer: ArchitectureLayer; type: string; position3D: { x: number; y: number; z: number } }>(el: T): T {
  if (el.position3D.y <= -50) return el; // hidden activity — leave it
  // Motivation elements stack by type along the ArchiMate dependency chain
  // (resolveElementY); every other layer snaps to its flat plane.
  const expected = resolveElementY(el.layer, el.type);
  if (expected === undefined || el.position3D.y === expected) return el;
  return { ...el, position3D: { ...el.position3D, y: expected } };
}

export interface Position3D {
  x: number;
  y: number;
  z: number;
}

export interface ArchitectureElement {
  id: string;
  type: string;
  name: string;
  description: string;
  layer: ArchitectureLayer;
  togafDomain: TOGAFDomain;
  maturityLevel: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  status: 'current' | 'target' | 'transitional' | 'retired';
  position3D: Position3D;
  metadata: Record<string, unknown>;
  workspaceId?: string;
  // Cost fields (Tier 1)
  annualCost?: number;
  userCount?: number;
  recordCount?: number;
  transformationStrategy?: 'retain' | 'retire' | 'rehost' | 'relocate' | 'replatform' | 'repurchase' | 'refactor';
  // Cost fields (Tier 2)
  ksloc?: number;
  technicalFitness?: number;
  functionalFitness?: number;
  errorRatePercent?: number;
  hourlyRate?: number;
  monthlyInfraCost?: number;
  technicalDebtRatio?: number;
  // Cost fields (Tier 3)
  costEstimateOptimistic?: number;
  costEstimateMostLikely?: number;
  costEstimatePessimistic?: number;
  successProbability?: number;
  costOfDelayPerWeek?: number;
  // AI Agent fields (populated when type === 'ai_agent')
  agentProvider?: 'openai' | 'anthropic' | 'google' | 'azure' | 'custom';
  agentModel?: string;
  agentPurpose?: string;
  autonomyLevel?: 'copilot' | 'semi_autonomous' | 'autonomous';
  costPerMonth?: number;
  lastActiveDate?: string;
  dataSources?: string[];
  outputTargets?: string[];
  // Provenance & Trust (UC-PROV-001) — serverseitig gesetzt, im Client read-only (Anzeige)
  provenance?: 'user' | 'import' | 'ai_generated' | 'mcp_discovered';
  source?: string;
  confidence?: number;
  certifiedBy?: string;
  certifiedAt?: string;
}

export interface Connection {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  label?: string;
  metadata?: Record<string, unknown>;
  // Provenance & Trust (UC-PROV-001) — serverseitig gesetzt, im Client read-only
  provenance?: 'user' | 'import' | 'ai_generated' | 'mcp_discovered';
  source?: string;
  confidence?: number;
  certifiedBy?: string;
  certifiedAt?: string;
}

interface HistoryEntry {
  elements: ArchitectureElement[];
  connections: Connection[];
}

const snapshot = (elements: ArchitectureElement[], connections: Connection[]): HistoryEntry => ({
  elements: JSON.parse(JSON.stringify(elements)),
  connections: JSON.parse(JSON.stringify(connections)),
});

const samePosition = (a: Position3D, b: Position3D) => a.x === b.x && a.y === b.y && a.z === b.z;

/**
 * Saving positions while earlier saves of the same element are still open (THE-837, THE-853).
 * Per element we keep `saved` (the position of the newest move whose PUT succeeded, or where the
 * element stood before its first open move) and the moves whose PUT has not answered yet.
 * Rule: a success only advances `saved`, and only when it is newer. A failure moves the element
 * only when no newer move of it is still open and it still shows this move's position; it then
 * goes to the newest of `saved` and the still-open older moves. So when all PUTs have answered,
 * the element stands where the newest successful move put it, or at its start if none succeeded.
 */
interface MoveTrack {
  saved: { seq: number; at: Position3D };
  open: Map<number, Position3D>;
}
const moveTracks = new Map<string, MoveTrack>();
let moveSeq = 0;

interface ArchitectureState {
  projectId: string | null;
  projectName: string | null;
  elements: ArchitectureElement[];
  connections: Connection[];
  selectedElementId: string | null;
  selectedConnectionId: string | null;
  selectedElementIds: Set<string>;
  visibleLayers: Set<string>;
  isScenarioMode: boolean;
  contextMenu: { x: number; y: number; elementId: string } | null;
  isDragging: boolean;

  // Undo/Redo
  history: HistoryEntry[];
  historyIndex: number;
  canUndo: boolean;
  canRedo: boolean;

  setProjectId: (projectId: string | null) => void;
  setProjectName: (name: string | null) => void;
  setElements: (elements: ArchitectureElement[]) => void;
  addElement: (element: ArchitectureElement) => void;
  addFromServer: (elements: ArchitectureElement[], connections: Connection[]) => void;
  updateElement: (id: string, changes: Partial<ArchitectureElement>) => void;
  /**
   * Moves an element as one undo step and saves the position (THE-832): one PUT.
   * On failure the element goes back to the last saved position (see MoveTrack), the undo step
   * is dropped and a toast says so.
   * Resolves true when saved (or when there is no project to save to).
   */
  moveElement: (id: string, from: Position3D, to: Position3D) => Promise<boolean>;
  removeElement: (id: string) => void;
  selectElement: (id: string | null) => void;
  toggleSelectElement: (id: string) => void;
  clearSelection: () => void;

  setConnections: (connections: Connection[]) => void;
  addConnection: (connection: Connection) => void;
  removeConnection: (id: string) => void;
  selectConnection: (id: string | null) => void;

  toggleLayer: (layer: string) => void;
  setScenarioMode: (enabled: boolean) => void;

  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  openContextMenu: (x: number, y: number, elementId: string) => void;
  closeContextMenu: () => void;
  setDragging: (dragging: boolean) => void;

  importElements: (elements: ArchitectureElement[], connections: Connection[], workspaceId: string) => void;
  getElementsByWorkspace: (workspaceId: string) => ArchitectureElement[];
  removeWorkspaceElements: (workspaceId: string) => void;
  clearProject: () => void;
}

const ALL_LAYERS = new Set(ARCHITECTURE_LAYERS.map(l => l.id));
const MAX_HISTORY = 50;

export const useArchitectureStore = create<ArchitectureState>((set, get) => ({
  projectId: null,
  projectName: null,
  elements: [],
  connections: [],
  selectedElementId: null,
  selectedConnectionId: null,
  selectedElementIds: new Set<string>(),
  visibleLayers: new Set(ALL_LAYERS),
  isScenarioMode: false,
  contextMenu: null,
  isDragging: false,
  history: [],
  historyIndex: -1,
  canUndo: false,
  canRedo: false,

  // history[0..historyIndex] are the states before the last changes; history[historyIndex + 1]
  // (only after an undo) is the state undo left, history[historyIndex + 2] the one redo returns to.
  pushHistory: () => {
    const { elements, connections, history, historyIndex } = get();
    const entry = snapshot(elements, connections);
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(entry);
    if (newHistory.length > MAX_HISTORY) newHistory.shift();
    set({
      history: newHistory,
      historyIndex: newHistory.length - 1,
      canUndo: true,
      canRedo: false,
    });
  },

  undo: () => {
    const { historyIndex, history, elements, connections } = get();
    if (historyIndex < 0) return;
    // At the newest step the present state is not in the list yet. Keep it, so redo can return.
    const list = historyIndex === history.length - 1 ? [...history, snapshot(elements, connections)] : history;
    const prev = list[historyIndex];
    set({
      elements: JSON.parse(JSON.stringify(prev.elements)),
      connections: JSON.parse(JSON.stringify(prev.connections)),
      history: list,
      historyIndex: historyIndex - 1,
      canUndo: historyIndex - 1 >= 0,
      canRedo: true,
    });
  },

  redo: () => {
    const { historyIndex, history } = get();
    const next = history[historyIndex + 2];
    if (!next) return;
    set({
      elements: JSON.parse(JSON.stringify(next.elements)),
      connections: JSON.parse(JSON.stringify(next.connections)),
      historyIndex: historyIndex + 1,
      canUndo: true,
      canRedo: historyIndex + 3 <= history.length - 1,
    });
  },

  setProjectId: (projectId) => set({ projectId }),
  setProjectName: (name) => set({ projectName: name }),
  setElements: (elements) => set({ elements: elements.map(alignYToLayer) }),
  addElement: (element) => {
    get().pushHistory();
    const aligned = alignYToLayer(element);
    set((state) => ({ elements: [...state.elements, aligned] }));
    const projectId = get().projectId;
    if (projectId) {
      architectureAPI.createElement(projectId, { ...aligned } as Record<string, unknown>).catch((err) => {
        if (import.meta.env.DEV) console.error('Failed to sync addElement:', err);
      });
    }
  },
  /** Adds what the server already created (UC-METH-002): no POST, no history step. */
  addFromServer: (elements, connections) =>
    set((state) => ({
      elements: [...state.elements, ...elements.map(alignYToLayer)],
      connections: [...state.connections, ...connections],
    })),
  updateElement: (id, changes) => {
    set((state) => ({
      elements: state.elements.map((el) =>
        el.id === id ? { ...el, ...changes } : el
      ),
    }));
    const projectId = get().projectId;
    if (projectId) {
      architectureAPI.updateElement(projectId, id, changes as Record<string, unknown>).catch((err) => {
        if (import.meta.env.DEV) console.error('Failed to sync updateElement:', err);
      });
    }
    // If X-Ray is active and the change affects a metric the X-Ray uses for
    // bucketing (status, riskLevel, maturityLevel, annualCost), recompute so
    // the element snaps to its new column without requiring an X-Ray toggle.
    const metricKeys = ['status', 'riskLevel', 'maturityLevel', 'annualCost', 'transformationStrategy'];
    const changed = metricKeys.some((k) => k in (changes as Record<string, unknown>));
    if (changed) {
      void import('./xrayStore').then(({ useXRayStore }) => {
        if (useXRayStore.getState().isActive) useXRayStore.getState().recompute();
      });
    }
  },
  moveElement: async (id, from, to) => {
    if (!get().elements.some((el) => el.id === id) || samePosition(from, to)) return true;
    get().pushHistory();
    const step = get().history[get().historyIndex];
    const place = (p: Position3D) =>
      set((state) => ({
        elements: state.elements.map((el) => (el.id === id ? { ...el, position3D: { ...p } } : el)),
      }));
    place(to);
    const projectId = get().projectId;
    if (!projectId) return true;
    const seq = ++moveSeq;
    const track: MoveTrack = moveTracks.get(id) ?? { saved: { seq: 0, at: { ...from } }, open: new Map() };
    moveTracks.set(id, track);
    track.open.set(seq, { ...to });
    const settle = () => {
      track.open.delete(seq);
      if (track.open.size === 0) moveTracks.delete(id);
    };
    try {
      await architectureAPI.updateElement(projectId, id, { position3D: to });
      if (seq > track.saved.seq) track.saved = { seq, at: { ...to } };
      settle();
      return true;
    } catch (err) {
      if (import.meta.env.DEV) console.error('Failed to save position:', err);
      settle();
      // See MoveTrack: fall back only if no newer move is open and nothing else moved the element.
      const newerOpen = [...track.open.keys()].some((k) => k > seq);
      const now = get().elements.find((el) => el.id === id);
      if (!newerOpen && now && samePosition(now.position3D, to)) {
        let back = track.saved;
        for (const [k, at] of track.open) if (k > back.seq) back = { seq: k, at };
        place(back.at);
      }
      set((state) => {
        const i = state.history.indexOf(step);
        if (i < 0) return {};
        const history = state.history.filter((_, k) => k !== i);
        const historyIndex = state.historyIndex >= i ? state.historyIndex - 1 : state.historyIndex;
        return { history, historyIndex, canUndo: historyIndex >= 0, canRedo: historyIndex + 2 <= history.length - 1 };
      });
      toast.error('Position not saved', { id: 'position-not-saved' });
      return false;
    }
  },
  removeElement: (id) => {
    get().pushHistory();
    set((state) => ({
      elements: state.elements.filter((el) => el.id !== id),
      connections: state.connections.filter(
        (c) => c.sourceId !== id && c.targetId !== id
      ),
      selectedElementId: state.selectedElementId === id ? null : state.selectedElementId,
      selectedElementIds: (() => {
        const next = new Set(state.selectedElementIds);
        next.delete(id);
        return next;
      })(),
    }));
    const projectId = get().projectId;
    if (projectId) {
      architectureAPI.deleteElement(projectId, id).catch((err) => {
        if (import.meta.env.DEV) console.error('Failed to sync removeElement:', err);
      });
    }
  },
  selectElement: (id) =>
    set({ selectedElementId: id, selectedConnectionId: null, selectedElementIds: id ? new Set([id]) : new Set() }),
  toggleSelectElement: (id) =>
    set((state) => {
      const next = new Set(state.selectedElementIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return {
        selectedElementIds: next,
        selectedElementId: next.size === 1 ? Array.from(next)[0] : next.size === 0 ? null : state.selectedElementId,
        selectedConnectionId: null,
      };
    }),
  clearSelection: () =>
    set({ selectedElementId: null, selectedConnectionId: null, selectedElementIds: new Set() }),

  setConnections: (connections) => set({ connections }),
  addConnection: (connection) => {
    get().pushHistory();
    set((state) => ({ connections: [...state.connections, connection] }));
    const projectId = get().projectId;
    if (projectId) {
      architectureAPI.createConnection(projectId, { ...connection } as Record<string, unknown>).catch((err) => {
        if (import.meta.env.DEV) console.error('Failed to sync addConnection:', err);
      });
    }
  },
  removeConnection: (id) => {
    get().pushHistory();
    set((state) => ({
      connections: state.connections.filter((c) => c.id !== id),
      selectedConnectionId: state.selectedConnectionId === id ? null : state.selectedConnectionId,
    }));
    const projectId = get().projectId;
    if (projectId) {
      architectureAPI.deleteConnection(projectId, id).catch((err) => {
        if (import.meta.env.DEV) console.error('Failed to sync removeConnection:', err);
      });
    }
  },
  selectConnection: (id) => set({ selectedConnectionId: id, selectedElementId: null }),

  toggleLayer: (layer) =>
    set((state) => {
      const next = new Set(state.visibleLayers);
      if (next.has(layer)) next.delete(layer);
      else next.add(layer);
      return { visibleLayers: next };
    }),
  setScenarioMode: (enabled) => set({ isScenarioMode: enabled }),

  openContextMenu: (x, y, elementId) => set({ contextMenu: { x, y, elementId } }),
  closeContextMenu: () => set({ contextMenu: null }),
  setDragging: (dragging) => set({ isDragging: dragging }),

  importElements: (newElements, newConnections, workspaceId) => {
    get().pushHistory();
    // alignYToLayer so imported motivation elements get their vertical sub-Y stack
    // (stakeholder/driver/goal/…) immediately — not only after a page reload.
    const tagged = newElements.map((el) => alignYToLayer({ ...el, workspaceId }));
    set((state) => ({
      elements: [...state.elements, ...tagged],
      connections: [...state.connections, ...newConnections],
    }));
  },

  getElementsByWorkspace: (workspaceId) => {
    return get().elements.filter((el) => el.workspaceId === workspaceId);
  },

  removeWorkspaceElements: (workspaceId) => {
    get().pushHistory();
    set((state) => {
      const removedIds = new Set(
        state.elements.filter((el) => el.workspaceId === workspaceId).map((el) => el.id)
      );
      return {
        elements: state.elements.filter((el) => el.workspaceId !== workspaceId),
        connections: state.connections.filter(
          (c) => !removedIds.has(c.sourceId) && !removedIds.has(c.targetId)
        ),
      };
    });
  },

  clearProject: () => {
    set({
      projectId: null,
      projectName: null,
      elements: [],
      connections: [],
      selectedElementId: null,
      selectedConnectionId: null,
      selectedElementIds: new Set<string>(),
      history: [],
      historyIndex: -1,
      canUndo: false,
      canRedo: false,
    });
  },
}));


// Dev-only: expose store on window for smoke tests + debugging.
// No-op in production builds.
if (typeof window !== "undefined" && import.meta.env.DEV) {
  (window as unknown as { useArchitectureStore: typeof useArchitectureStore }).useArchitectureStore = useArchitectureStore;
}

