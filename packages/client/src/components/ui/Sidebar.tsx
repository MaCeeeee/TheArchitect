import { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDoubleClick } from '../../hooks/useDoubleClick';
import {
  FolderTree, Search, Plus, ChevronRight, ChevronDown, Eye, EyeOff,
  Settings, BookOpen, BarChart3, Sparkles, X, ShieldCheck,
  FileText, Grid3X3, Wrench, FileCheck, TrendingUp, ClipboardCheck, ShieldAlert,
  Briefcase, Users, Bot, Cable,
  AlertCircle, AlertTriangle, Info, CheckCircle2, Loader2, ArrowRight,
  Shield, History, Target, Lock, Unlock, BadgeCheck,
} from 'lucide-react';
import { useComplianceStore } from '../../stores/complianceStore';
import { useArchitectureStore, ArchitectureElement } from '../../stores/architectureStore';
import { useUIStore } from '../../stores/uiStore';
import { useJourneyStore } from '../../stores/journeyStore';
import { flyToElement } from '../3d/CameraControls';
import ArchitectPanel from './ArchitectPanel';
import EnvisionPanel from '../envision/EnvisionPanel';
import ElementPalette from './ElementPalette';
import type { StarterTemplate } from './ElementPalette';
import ImpactAnalysis from '../analytics/ImpactAnalysis';
import RiskDashboard from '../analytics/RiskDashboard';
import CostOptimization from '../analytics/CostOptimization';
import CostBreakdown from '../analytics/CostBreakdown';
import ProbabilisticCost from '../analytics/ProbabilisticCost';
import ScenarioDashboard from '../analytics/ScenarioDashboard';
import CapacityPlanning from '../simulation/CapacityPlanning';
import MonteCarloSimulation from '../simulation/MonteCarloSimulation';
import SimulationPanel from '../simulation/SimulationPanel';
import OraclePanel from '../oracle/OraclePanel';
import AICopilot from '../copilot/AICopilot';
import RoadmapPanel from '../analytics/RoadmapPanel';
import CriticalHotspotsWidget from './CriticalHotspotsWidget';
import PhaseBar from './PhaseBar';
import { RequirementStageCounter } from '../compliance/RequirementStageCounter';
import PhaseTransition from './PhaseTransition';
import { getVisibleTabs } from '../../utils/phaseVisibility';
import { ARCHITECTURE_LAYERS, LAYER_Y } from '@thearchitect/shared/src/constants/togaf.constants';
import type { ArchitectureLayer, ElementType, TOGAFDomain } from '@thearchitect/shared/src/types/architecture.types';

const LAYER_CONFIG = ARCHITECTURE_LAYERS.map(l => ({ id: l.id, label: l.label, color: l.color }));

const NAV_ITEMS = [
  { id: 'envision', icon: Target, label: 'Vision' },
  { id: 'explorer', icon: FolderTree, label: 'Explorer' },
  { id: 'architect', icon: BookOpen, label: 'Architect' },
  { id: 'comply', icon: ShieldCheck, label: 'Conformance' },
  { id: 'analyze', icon: BarChart3, label: 'Analyze' },
  { id: 'copilot', icon: Sparkles, label: 'AI Copilot' },
] as const;

export default function Sidebar() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const projectId = useArchitectureStore((s) => s.projectId);
  const elements = useArchitectureStore((s) => s.elements);
  const allConnections = useArchitectureStore((s) => s.connections);
  const visibleLayers = useArchitectureStore((s) => s.visibleLayers);
  const toggleLayer = useArchitectureStore((s) => s.toggleLayer);
  const selectElement = useArchitectureStore((s) => s.selectElement);
  const selectedElementId = useArchitectureStore((s) => s.selectedElementId);
  const addElement = useArchitectureStore((s) => s.addElement);
  const addConnection = useArchitectureStore((s) => s.addConnection);
  const { sidebarPanel, setSidebarPanel, isPaletteOpen, togglePalette, showAllSections, toggleShowAll } = useUIStore();
  const currentPhase = useJourneyStore((s) => s.currentPhase);
  const visibleTabs = getVisibleTabs(currentPhase, showAllSections);

  const filteredElements = elements.filter((el) =>
    el.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const elementsByLayer = LAYER_CONFIG.map((layer) => ({
    ...layer,
    elements: filteredElements.filter((el) => el.layer === layer.id),
  }));

  const handleAddElement = (type: ElementType, layer: ArchitectureLayer, domain: TOGAFDomain) => {
    const layerElements = elements.filter((el) => el.layer === layer);
    const xOffset = (layerElements.length % 5) * 3 - 6;
    const zOffset = Math.floor(layerElements.length / 5) * 3;
    // Find label from ELEMENT_CATEGORIES or fallback
    const label = type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

    const newElement: ArchitectureElement = {
      id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      name: `New ${label}`,
      description: '',
      layer,
      togafDomain: domain,
      maturityLevel: 3,
      riskLevel: 'low',
      status: 'current',
      position3D: { x: xOffset, y: LAYER_Y[layer], z: zOffset },
      metadata: {},
    };
    addElement(newElement);
    selectElement(newElement.id);
    flyToElement(newElement.position3D, newElement.id);
  };

  const handleAddTemplate = (template: StarterTemplate) => {
    const ids: string[] = [];
    template.elements.forEach((elDef, idx) => {
      const id = `el-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
      ids.push(id);
      const layerElements = elements.filter((el) => el.layer === elDef.layer);
      const col = (layerElements.length + idx) % 5;
      const row = Math.floor((layerElements.length + idx) / 5);
      const newElement: ArchitectureElement = {
        id,
        type: elDef.type,
        name: elDef.name,
        description: '',
        layer: elDef.layer,
        togafDomain: elDef.domain,
        maturityLevel: 3,
        riskLevel: 'low',
        status: 'current',
        position3D: { x: col * 3 - 6, y: LAYER_Y[elDef.layer], z: row * 3 },
        metadata: {},
      };
      addElement(newElement);
    });
    // Create connections between template elements
    template.connections.forEach(([fromIdx, toIdx, relType]) => {
      if (ids[fromIdx] && ids[toIdx]) {
        addConnection({
          id: `conn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sourceId: ids[fromIdx],
          targetId: ids[toIdx],
          type: relType,
        });
      }
    });
    if (ids[0]) selectElement(ids[0]);
  };

  const handleElementClick = (id: string) => {
    const el = elements.find((e) => e.id === id);
    if (!el) {
      selectElement(id);
      return;
    }

    // If element is an Activity (drill-down sub-process), route through Activity-View:
    // find the composition-parent process and open its pyramid, then select the activity.
    if (el.metadata?.isActivity) {
      const allConnections = useArchitectureStore.getState().connections;
      const compEdge = allConnections.find(
        (c) => c.targetId === id && c.type === 'composition',
      );
      if (compEdge) {
        void import('../../stores/activityViewStore').then(({ useActivityViewStore }) => {
          useActivityViewStore.getState().enter(compEdge.sourceId);
          // Select the clicked activity AFTER the pyramid is loaded so the property panel + ring highlight match.
          setTimeout(() => selectElement(id), 350);
        });
        return;
      }
    }

    selectElement(id);
    flyToElement(el.position3D, el.id);
  };

  return (
    <>
    <aside className="flex h-full w-64 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-raised)]">
      {/* Navigation tabs — filtered by current TOGAF phase */}
      <div className="flex border-b border-[var(--border-subtle)]">
        {NAV_ITEMS.filter((item) => visibleTabs.includes(item.id)).map((item) => (
          <NavButton
            key={item.id}
            item={item}
            isActive={sidebarPanel === item.id}
            setSidebarPanel={setSidebarPanel}
          />
        ))}
      </div>

      {/* Phase Progress Bar */}
      <PhaseBar />

      {sidebarPanel === 'explorer' && (
        <>
          {!projectId ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
              <FolderTree size={32} className="text-[#1a2a1a] mb-3" />
              <p className="text-sm font-medium text-[var(--text-tertiary)]">No project open</p>
              <p className="text-xs text-[var(--text-disabled)] mt-1">Open a project from the dashboard to explore its architecture elements.</p>
            </div>
          ) : (
            <>
              {/* Search */}
              <div className="p-3">
                <div className="flex items-center gap-2 rounded-md bg-[var(--surface-base)] px-3 py-1.5">
                  <Search size={14} className="text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search elements..."
                    className="flex-1 bg-transparent text-xs text-white placeholder:text-[var(--text-tertiary)] outline-none"
                  />
                </div>
              </div>

              {/* Layer toggles & elements */}
              <div className="flex-1 overflow-y-auto px-2">
                {elementsByLayer.map((layer) => (
                  <LayerSection
                    key={layer.id}
                    layer={layer}
                    connections={allConnections}
                    isVisible={visibleLayers.has(layer.id)}
                    onToggleVisibility={() => toggleLayer(layer.id)}
                    selectedElementId={selectedElementId}
                    onSelectElement={handleElementClick}
                  />
                ))}
              </div>
            </>
          )}

          {/* Smart Element Palette (collapsible) */}
          {projectId && isPaletteOpen && (
            <ElementPalette onAddElement={handleAddElement} onAddTemplate={handleAddTemplate} />
          )}

          {/* Add element toggle button */}
          {projectId && (
            <div className="border-t border-[var(--border-subtle)] p-3">
              <button
                onClick={togglePalette}
                className={`flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition ${
                  isPaletteOpen
                    ? 'bg-[var(--surface-base)] text-[#00ff41] border border-[#00ff41]/30'
                    : 'bg-[#00ff41] text-black hover:bg-[#00cc33]'
                }`}
              >
                <Plus size={14} className={isPaletteOpen ? 'rotate-45 transition-transform' : 'transition-transform'} />
                {isPaletteOpen ? 'Close Palette' : 'Add Element'}
              </button>
            </div>
          )}
        </>
      )}

      {sidebarPanel === 'envision' && <EnvisionPanel />}

      {sidebarPanel === 'architect' && <ArchitectPanel />}

      {sidebarPanel === 'comply' && <CompliancePanel />}

      {sidebarPanel === 'analyze' && <AnalyticsPanel />}

      {sidebarPanel === 'copilot' && (
        <div className="flex-1 overflow-hidden">
          <AICopilot />
        </div>
      )}

      {/* Footer: Show All toggle + Settings */}
      <div className="border-t border-[var(--border-subtle)] p-2 space-y-1">
        <button
          onClick={toggleShowAll}
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-[var(--text-tertiary)] hover:bg-[var(--surface-base)] hover:text-[var(--text-secondary)] transition"
          title={showAllSections ? 'Showing all features (click to follow guided workflow)' : 'Following guided workflow (click to show all features)'}
        >
          {showAllSections ? <Unlock size={14} /> : <Lock size={14} />}
          {showAllSections ? 'All Features' : 'Guided Mode'}
        </button>
        <button
          onClick={() => navigate('/settings')}
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-base)] hover:text-white transition"
          title="Settings"
        >
          <Settings size={14} />
          Settings
        </button>
      </div>
    </aside>
    <PhaseTransition />
    </>
  );
}

// ─── NavButton with single/double-click support ───

function NavButton({
  item,
  isActive,
  setSidebarPanel,
}: {
  item: (typeof NAV_ITEMS)[number];
  isActive: boolean;
  setSidebarPanel: (panel: 'envision' | 'explorer' | 'architect' | 'analyze' | 'comply' | 'copilot' | 'none') => void;
}) {
  const navigate = useNavigate();
  const projectId = useArchitectureStore((s) => s.projectId);

  const handleAnalyze = useDoubleClick(
    useCallback(() => setSidebarPanel('analyze'), [setSidebarPanel]),
    useCallback(() => {
      if (projectId) navigate(`/project/${projectId}/analyze/dashboard`);
      else setSidebarPanel('analyze');
    }, [projectId, navigate, setSidebarPanel]),
  );

  const handleComply = useDoubleClick(
    useCallback(() => setSidebarPanel('comply'), [setSidebarPanel]),
    useCallback(() => {
      if (projectId) navigate(`/project/${projectId}/compliance/hub`);
      else setSidebarPanel('comply');
    }, [projectId, navigate, setSidebarPanel]),
  );

  const handleClick = () => {
    if (item.id === 'analyze') return handleAnalyze();
    if (item.id === 'comply') return handleComply();
    setSidebarPanel(item.id as typeof item.id);
  };

  return (
    <button
      onClick={handleClick}
      className={`flex-1 flex items-center justify-center p-2.5 transition ${
        isActive
          ? 'text-[#00ff41] border-b-2 border-[#00ff41]'
          : 'text-[var(--text-secondary)] hover:text-white'
      }`}
      title={
        item.id === 'analyze' || item.id === 'comply'
          ? `${item.label} (double-click for full view)`
          : item.label
      }
    >
      <item.icon size={16} />
    </button>
  );
}

// ─── Compliance Sidebar Panel ───

const COMPLIANCE_SECTIONS = [
  { id: 'pipeline', label: 'Pipeline', icon: ShieldAlert, group: 'workflow' },
  { id: 'standards', label: 'Standards', icon: FileText, group: 'workflow' },
  { id: 'matrix', label: 'Matrix', icon: Grid3X3, group: 'workflow' },
  { id: 'remediate', label: 'Remediate', icon: Wrench, group: 'workflow' },
  { id: 'policies', label: 'Gen. Policies', icon: FileCheck, group: 'govern' },
  { id: 'elements', label: 'Elements', icon: Sparkles, group: 'govern' },
  { id: 'progress', label: 'Progress', icon: TrendingUp, group: 'track' },
  { id: 'audit', label: 'Audit', icon: ClipboardCheck, group: 'track' },
  { id: 'compliance-dashboard', label: 'Dashboard', icon: Shield, group: 'governance' },
  { id: 'approvals', label: 'Approvals', icon: CheckCircle2, group: 'governance' },
  { id: 'policy-mgr', label: 'Policy Mgr', icon: FileText, group: 'governance' },
  { id: 'audit-trail', label: 'Audit Trail', icon: History, group: 'governance' },
  { id: 'certify', label: 'Certify', icon: BadgeCheck, group: 'governance' },
] as const;

const COMPLIANCE_GROUPS = [
  { key: 'workflow', label: 'Workflow' },
  { key: 'govern', label: 'Govern' },
  { key: 'track', label: 'Track' },
  { key: 'governance', label: 'Governance' },
] as const;

function ComplianceSectionButton({ section, isActive, onActivate, projectId, isGovernance }: {
  section: typeof COMPLIANCE_SECTIONS[number];
  isActive: boolean;
  onActivate: (id: string) => void;
  projectId: string | null;
  isGovernance: boolean;
}) {
  const navigate = useNavigate();
  const handleClick = useDoubleClick(
    useCallback(() => onActivate(section.id), [section.id, onActivate]),
    useCallback(() => {
      if (projectId) navigate(`/project/${projectId}/compliance/${section.id}`);
    }, [projectId, section.id, navigate]),
  );

  return (
    <button
      onClick={handleClick}
      title={`${section.label} (double-click for full view)`}
      className={`flex items-center justify-center gap-1 px-1.5 py-1.5 rounded text-[10px] font-medium transition ${
        isGovernance ? 'basis-[calc(50%-1px)]' : 'flex-1'
      } ${
        isActive
          ? 'bg-[var(--accent-default)]/15 text-[var(--accent-text)]'
          : 'text-[var(--text-tertiary)] hover:bg-[var(--surface-base)] hover:text-[var(--text-secondary)]'
      }`}
    >
      <section.icon size={11} />
      {section.label}
    </button>
  );
}

function CompliancePanel() {
  const navigate = useNavigate();
  const projectId = useArchitectureStore((s) => s.projectId);
  const [activeSection, setActiveSection] = useState('pipeline');

  const {
    pipelineStates, portfolioOverview, violations, auditChecklists, snapshots,
    isLoading, isLoadingViolations, isLoadingChecklists,
    loadPortfolio, loadPipelineStatus, loadViolations, loadAuditChecklists, loadSnapshots,
  } = useComplianceStore();

  useEffect(() => {
    if (!projectId) return;
    loadPortfolio(projectId);
    loadPipelineStatus(projectId);
    loadViolations(projectId);
    loadAuditChecklists(projectId);
    loadSnapshots(projectId);
  }, [projectId, loadPortfolio, loadPipelineStatus, loadViolations, loadAuditChecklists, loadSnapshots]);

  // Aggregate mapping stats across all standards
  const totalMapping = pipelineStates.reduce(
    (acc, ps) => ({
      total: acc.total + ps.mappingStats.total,
      compliant: acc.compliant + ps.mappingStats.compliant,
      partial: acc.partial + ps.mappingStats.partial,
      gap: acc.gap + ps.mappingStats.gap,
      unmapped: acc.unmapped + ps.mappingStats.unmapped,
    }),
    { total: 0, compliant: 0, partial: 0, gap: 0, unmapped: 0 },
  );

  // Latest snapshot for summary
  const latestSnapshot = snapshots
    .filter((s) => s.type === 'actual')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];

  // Violation severity counts
  const violationSeverity = violations.reduce(
    (acc, v) => {
      if (v.severity === 'critical') acc.critical++;
      else if (v.severity === 'high') acc.high++;
      else if (v.severity === 'medium') acc.medium++;
      else acc.low++;
      return acc;
    },
    { critical: 0, high: 0, medium: 0, low: 0 },
  );

  // Stage labels for pipeline
  const STAGE_LABELS: Record<string, string> = {
    uploaded: 'Uploaded', mapped: 'Mapped', policies_generated: 'Policies',
    roadmap_ready: 'Roadmap', tracking: 'Tracking', audit_ready: 'Audit Ready',
  };

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Header with Full View link */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-subtle)]">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Conformance</p>
        {projectId && (
          <button
            onClick={() => navigate(`/project/${projectId}/compliance/${activeSection}`)}
            className="text-[10px] text-[var(--status-purple)] hover:text-[#c4b5fd] transition"
          >
            Full View →
          </button>
        )}
      </div>

      {/* Section buttons grouped */}
      <div className="overflow-y-auto border-b border-[var(--border-subtle)] px-2 py-2 space-y-2">
        {COMPLIANCE_GROUPS.map((group) => (
          <div key={group.key}>
            <p className="text-[9px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)] px-1 mb-1">
              {group.label}
            </p>
            <div className="flex flex-wrap gap-0.5">
              {COMPLIANCE_SECTIONS.filter((s) => s.group === group.key).map((section) => (
                <ComplianceSectionButton
                  key={section.id}
                  section={section}
                  isActive={activeSection === section.id}
                  onActivate={setActiveSection}
                  projectId={projectId}
                  isGovernance={group.key === 'governance'}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Inline content per tab */}
      <div className="flex-1 overflow-y-auto">
        {/* ── Pipeline Overview ── */}
        {activeSection === 'pipeline' && (
          <div className="p-3 space-y-3">
            {latestSnapshot ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5 text-center">
                    <div className="text-lg font-bold text-[#7c3aed]">{Math.min(100, latestSnapshot.standardCoverageScore)}%</div>
                    <div className="text-[10px] text-[var(--text-tertiary)]">Coverage</div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5 text-center">
                    <div className="text-lg font-bold text-[#22c55e]">{latestSnapshot.policyComplianceScore}%</div>
                    <div className="text-[10px] text-[var(--text-tertiary)]">Policy Score</div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5 text-center">
                    <div className="text-lg font-bold text-[#eab308]">L{latestSnapshot.maturityLevel}</div>
                    <div className="text-[10px] text-[var(--text-tertiary)]">Maturity</div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5 text-center">
                    <div className="text-lg font-bold text-[#ef4444]">{latestSnapshot.totalViolations}</div>
                    <div className="text-[10px] text-[var(--text-tertiary)]">Violations</div>
                  </div>
                </div>
                {/* Section breakdown */}
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5">
                  <div className="text-[10px] text-[var(--text-tertiary)] mb-1.5">Sections</div>
                  <div className="flex gap-1.5">
                    {[
                      { label: 'Compliant', count: latestSnapshot.compliantSections, color: '#22c55e' },
                      { label: 'Partial', count: latestSnapshot.partialSections, color: '#eab308' },
                      { label: 'Gap', count: latestSnapshot.gapSections, color: '#ef4444' },
                    ].map((s) => (
                      <div key={s.label} className="flex-1 text-center">
                        <div className="text-sm font-semibold" style={{ color: s.color }}>{s.count}</div>
                        <div className="text-[9px] text-[var(--text-tertiary)]">{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : totalMapping.total > 0 ? (
              <>
                {/* Pipeline data exists but no snapshot captured yet — show live
                    mapping breakdown instead of falsely claiming "no data" (THE-389) */}
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5">
                  <div className="text-[10px] text-[var(--text-tertiary)] mb-1.5">Sections</div>
                  <div className="flex gap-1.5">
                    {[
                      { label: 'Compliant', count: totalMapping.compliant, color: '#22c55e' },
                      { label: 'Partial', count: totalMapping.partial, color: '#eab308' },
                      { label: 'Gap', count: totalMapping.gap, color: '#ef4444' },
                    ].map((s) => (
                      <div key={s.label} className="flex-1 text-center">
                        <div className="text-sm font-semibold" style={{ color: s.color }}>{s.count}</div>
                        <div className="text-[9px] text-[var(--text-tertiary)]">{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="text-[10px] text-[var(--text-tertiary)] text-center">
                  No snapshot yet — capture one in the Progress tab for scores &amp; trend.
                </p>
              </>
            ) : (
              <div className="text-center py-6">
                <ShieldCheck size={20} className="text-[var(--text-tertiary)] mx-auto mb-2" />
                <p className="text-xs text-[var(--text-tertiary)]">No compliance data yet. Upload a standard to begin.</p>
              </div>
            )}
            {projectId && <RequirementStageCounter projectId={projectId} variant="compact" />}
            {projectId && (
              <button
                onClick={() => navigate(`/project/${projectId}/compliance/pipeline`)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed]/15 px-3 py-2 text-[10px] font-medium text-[#a78bfa] hover:bg-[#7c3aed]/25 transition"
              >
                <ArrowRight size={12} /> Open Pipeline
              </button>
            )}
          </div>
        )}

        {/* ── Standards / Portfolio ── */}
        {activeSection === 'standards' && (
          <div className="p-3 space-y-2">
            {isLoading ? (
              <div className="flex justify-center py-6"><Loader2 size={18} className="animate-spin text-[var(--text-tertiary)]" /></div>
            ) : portfolioOverview && portfolioOverview.portfolio.length > 0 ? (
              <>
                <div className="text-[10px] text-[var(--text-tertiary)] mb-1">
                  {portfolioOverview.trackedStandards}/{portfolioOverview.totalStandards} standards tracked
                </div>
                {portfolioOverview.portfolio.map((item) => (
                  <button
                    key={item.standardId}
                    onClick={() => navigate(`/project/${projectId}/compliance/standards`)}
                    className="flex items-center gap-2.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5 text-left transition hover:border-[#7c3aed]/50"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">{item.standardName}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#7c3aed]/15 text-[#a78bfa]">
                          {STAGE_LABELS[item.stage] || item.stage}
                        </span>
                        <span className="text-[9px] text-[var(--text-tertiary)]">
                          {item.coverage}% coverage
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold" style={{
                        color: item.coverage >= 80 ? '#22c55e' : item.coverage >= 40 ? '#eab308' : '#ef4444',
                      }}>{item.coverage}%</div>
                    </div>
                  </button>
                ))}
              </>
            ) : (
              <div className="text-center py-6">
                <FileText size={20} className="text-[var(--text-tertiary)] mx-auto mb-2" />
                <p className="text-xs text-[var(--text-tertiary)]">No standards uploaded yet.</p>
              </div>
            )}
            {projectId && (
              <button
                onClick={() => navigate(`/project/${projectId}/compliance/standards`)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed]/15 px-3 py-2 text-[10px] font-medium text-[#a78bfa] hover:bg-[#7c3aed]/25 transition"
              >
                <ArrowRight size={12} /> Manage Standards
              </button>
            )}
          </div>
        )}

        {/* ── Matrix / Mapping Stats ── */}
        {activeSection === 'matrix' && (
          <div className="p-3 space-y-3">
            {totalMapping.total > 0 ? (
              <>
                <div className="space-y-2">
                  {[
                    { label: 'Compliant', count: totalMapping.compliant, color: '#22c55e' },
                    { label: 'Partial', count: totalMapping.partial, color: '#eab308' },
                    { label: 'Gap', count: totalMapping.gap, color: '#ef4444' },
                    { label: 'Unmapped', count: totalMapping.unmapped, color: '#64748b' },
                  ].map((row) => {
                    const pct = totalMapping.total > 0 ? (row.count / totalMapping.total) * 100 : 0;
                    return (
                      <div key={row.label}>
                        <div className="flex justify-between text-[10px] mb-0.5">
                          <span className="text-[var(--text-secondary)]">{row.label}</span>
                          <span style={{ color: row.color }}>{row.count} ({Math.round(pct)}%)</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--surface-overlay)]">
                          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: row.color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="text-center text-[10px] text-[var(--text-tertiary)]">
                  {totalMapping.total} total sections across {pipelineStates.length} standard{pipelineStates.length !== 1 ? 's' : ''}
                </div>
              </>
            ) : (
              <div className="text-center py-6">
                <Grid3X3 size={20} className="text-[var(--text-tertiary)] mx-auto mb-2" />
                <p className="text-xs text-[var(--text-tertiary)]">No mappings yet. Map standards to architecture elements.</p>
              </div>
            )}
            {projectId && (
              <button
                onClick={() => navigate(`/project/${projectId}/compliance/matrix`)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed]/15 px-3 py-2 text-[10px] font-medium text-[#a78bfa] hover:bg-[#7c3aed]/25 transition"
              >
                <ArrowRight size={12} /> Open Matrix
              </button>
            )}
          </div>
        )}

        {/* ── Remediate ── */}
        {activeSection === 'remediate' && (
          <div className="p-3 space-y-3">
            {totalMapping.gap + totalMapping.partial > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/10 p-2.5 text-center">
                    <div className="text-lg font-bold text-[#ef4444]">{totalMapping.gap}</div>
                    <div className="text-[10px] text-[#ef4444]/70">Gaps</div>
                  </div>
                  <div className="rounded-lg border border-[#eab308]/30 bg-[#eab308]/10 p-2.5 text-center">
                    <div className="text-lg font-bold text-[#eab308]">{totalMapping.partial}</div>
                    <div className="text-[10px] text-[#eab308]/70">Partial</div>
                  </div>
                </div>
                <p className="text-[10px] text-[var(--text-tertiary)]">
                  {totalMapping.gap + totalMapping.partial} section{totalMapping.gap + totalMapping.partial !== 1 ? 's' : ''} need remediation across {pipelineStates.length} standard{pipelineStates.length !== 1 ? 's' : ''}.
                </p>
              </>
            ) : totalMapping.total > 0 ? (
              <div className="text-center py-6">
                <CheckCircle2 size={20} className="text-[#22c55e] mx-auto mb-2" />
                <p className="text-xs text-[#22c55e]">No gaps found — all sections compliant or partially covered.</p>
              </div>
            ) : (
              <div className="text-center py-6">
                <Wrench size={20} className="text-[var(--text-tertiary)] mx-auto mb-2" />
                <p className="text-xs text-[var(--text-tertiary)]">Map standards first to identify gaps.</p>
              </div>
            )}
            {projectId && (
              <button
                onClick={() => navigate(`/project/${projectId}/compliance/remediate`)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed]/15 px-3 py-2 text-[10px] font-medium text-[#a78bfa] hover:bg-[#7c3aed]/25 transition"
              >
                <ArrowRight size={12} /> Open Remediation
              </button>
            )}
          </div>
        )}

        {/* ── Gen. Policies / Violations ── */}
        {activeSection === 'policies' && (
          <div className="p-3 space-y-3">
            {isLoadingViolations ? (
              <div className="flex justify-center py-6"><Loader2 size={18} className="animate-spin text-[var(--text-tertiary)]" /></div>
            ) : violations.length > 0 ? (
              <>
                <div className="grid grid-cols-4 gap-2">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2 text-center">
                    <div className="text-sm font-bold text-[#ef4444]">{violationSeverity.critical}</div>
                    <div className="text-[9px] text-[var(--text-tertiary)]">Critical</div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2 text-center">
                    <div className="text-sm font-bold text-[#f97316]">{violationSeverity.high}</div>
                    <div className="text-[9px] text-[var(--text-tertiary)]">High</div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2 text-center">
                    <div className="text-sm font-bold text-[#eab308]">{violationSeverity.medium}</div>
                    <div className="text-[9px] text-[var(--text-tertiary)]">Medium</div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2 text-center">
                    <div className="text-sm font-bold text-[#3b82f6]">{violationSeverity.low}</div>
                    <div className="text-[9px] text-[var(--text-tertiary)]">Low</div>
                  </div>
                </div>
                <div className="space-y-1">
                  {violations.slice(0, 8).map((v) => (
                    <div key={v._id} className="flex items-start gap-2 py-1.5 px-2 rounded hover:bg-[var(--surface-overlay)]">
                      {v.severity === 'critical'
                        ? <AlertCircle size={12} className="text-[#ef4444] shrink-0 mt-0.5" />
                        : v.severity === 'high'
                        ? <AlertCircle size={12} className="text-[#f97316] shrink-0 mt-0.5" />
                        : v.severity === 'medium'
                        ? <AlertTriangle size={12} className="text-[#eab308] shrink-0 mt-0.5" />
                        : <Info size={12} className="text-[#3b82f6] shrink-0 mt-0.5" />}
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] text-[var(--text-primary)] truncate">{v.message || v.field}</p>
                        <p className="text-[9px] text-[var(--text-tertiary)] truncate">{v.details}</p>
                      </div>
                    </div>
                  ))}
                  {violations.length > 8 && (
                    <p className="text-[9px] text-[var(--text-disabled)] text-center">+{violations.length - 8} more</p>
                  )}
                </div>
              </>
            ) : (
              <div className="text-center py-6">
                <ShieldCheck size={20} className="text-[#22c55e] mx-auto mb-2" />
                <p className="text-xs text-[#22c55e]">No policy violations detected.</p>
              </div>
            )}
            {projectId && (
              <button
                onClick={() => navigate(`/project/${projectId}/compliance/policies`)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed]/15 px-3 py-2 text-[10px] font-medium text-[#a78bfa] hover:bg-[#7c3aed]/25 transition"
              >
                <ArrowRight size={12} /> Gen. Policies
              </button>
            )}
          </div>
        )}

        {/* ── Elements ── */}
        {activeSection === 'elements' && (
          <div className="p-3 space-y-2">
            <button
              onClick={() => projectId && navigate(`/project/${projectId}/compliance/elements`)}
              className="flex items-center gap-3 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface-base)] p-3 text-left transition hover:border-[#7c3aed]/50 hover:bg-[var(--surface-overlay)]"
            >
              <Sparkles size={16} className="text-[#a78bfa] shrink-0" />
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">AI Elements</p>
                <p className="text-[10px] text-[var(--text-tertiary)]">AI-suggested architecture elements to improve compliance</p>
              </div>
            </button>
          </div>
        )}

        {/* ── Progress ── */}
        {activeSection === 'progress' && (
          <div className="p-3 space-y-3">
            {latestSnapshot ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5 text-center">
                    <div className="text-lg font-bold text-[#7c3aed]">{Math.min(100, latestSnapshot.standardCoverageScore)}%</div>
                    <div className="text-[10px] text-[var(--text-tertiary)]">Coverage</div>
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5 text-center">
                    <div className="text-lg font-bold text-[#22c55e]">{latestSnapshot.policyComplianceScore}%</div>
                    <div className="text-[10px] text-[var(--text-tertiary)]">Policy</div>
                  </div>
                </div>
                {/* Trend indicator — show number of snapshots */}
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[var(--text-tertiary)]">Snapshots</span>
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      {snapshots.filter((s) => s.type === 'actual').length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[10px] text-[var(--text-tertiary)]">Maturity</span>
                    <span className="text-xs font-medium text-[#eab308]">Level {latestSnapshot.maturityLevel}</span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[10px] text-[var(--text-tertiary)]">Violations</span>
                    <span className="text-xs font-medium" style={{
                      color: latestSnapshot.totalViolations > 0 ? '#ef4444' : '#22c55e',
                    }}>{latestSnapshot.totalViolations}</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-6">
                <TrendingUp size={20} className="text-[var(--text-tertiary)] mx-auto mb-2" />
                <p className="text-xs text-[var(--text-tertiary)]">Capture a snapshot to track compliance progress.</p>
              </div>
            )}
            {projectId && (
              <button
                onClick={() => navigate(`/project/${projectId}/compliance/progress`)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed]/15 px-3 py-2 text-[10px] font-medium text-[#a78bfa] hover:bg-[#7c3aed]/25 transition"
              >
                <ArrowRight size={12} /> Full Progress View
              </button>
            )}
          </div>
        )}

        {/* ── Audit Readiness ── */}
        {activeSection === 'audit' && (
          <div className="p-3 space-y-3">
            {isLoadingChecklists ? (
              <div className="flex justify-center py-6"><Loader2 size={18} className="animate-spin text-[var(--text-tertiary)]" /></div>
            ) : auditChecklists.length > 0 ? (
              <div className="space-y-2">
                {auditChecklists.map((cl) => (
                  <div key={cl._id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">{cl.name}</p>
                      <span className="text-xs font-bold" style={{
                        color: cl.overallReadiness >= 80 ? '#22c55e' : cl.overallReadiness >= 40 ? '#eab308' : '#ef4444',
                      }}>{cl.overallReadiness}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--surface-overlay)]">
                      <div className="h-full rounded-full transition-all" style={{
                        width: `${cl.overallReadiness}%`,
                        backgroundColor: cl.overallReadiness >= 80 ? '#22c55e' : cl.overallReadiness >= 40 ? '#eab308' : '#ef4444',
                      }} />
                    </div>
                    <div className="flex justify-between mt-1.5 text-[9px] text-[var(--text-tertiary)]">
                      <span>{cl.items.length} items</span>
                      <span>{cl.items.filter((i) => i.status === 'verified').length} verified</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6">
                <ClipboardCheck size={20} className="text-[var(--text-tertiary)] mx-auto mb-2" />
                <p className="text-xs text-[var(--text-tertiary)]">No audit checklists yet.</p>
              </div>
            )}
            {projectId && (
              <button
                onClick={() => navigate(`/project/${projectId}/compliance/audit`)}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed]/15 px-3 py-2 text-[10px] font-medium text-[#a78bfa] hover:bg-[#7c3aed]/25 transition"
              >
                <ArrowRight size={12} /> Audit Dashboard
              </button>
            )}
          </div>
        )}

        {/* ── Governance sections — navigate to full view ── */}
        {(['compliance-dashboard', 'approvals', 'policy-mgr', 'audit-trail', 'certify'] as const).includes(activeSection as 'compliance-dashboard') && (
          <GovernanceInlineContent section={activeSection} projectId={projectId} navigate={navigate} />
        )}
      </div>
    </div>
  );
}

function GovernanceInlineContent({ section, projectId, navigate }: {
  section: string;
  projectId: string | null;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const showPolicyBoard = useUIStore((s) => s.showPolicyBoard);
  const togglePolicyBoard = useUIStore((s) => s.togglePolicyBoard);

  const labels: Record<string, { title: string; desc: string }> = {
    'compliance-dashboard': { title: 'Compliance Dashboard', desc: 'Overview of compliance status across all standards and policies.' },
    'approvals': { title: 'Approvals', desc: 'Review and approve pending governance actions and policy changes.' },
    'policy-mgr': { title: 'Policy Manager', desc: 'Create, edit, and manage governance policies. Seed templates from DORA, NIS2, TOGAF.' },
    'audit-trail': { title: 'Audit Trail', desc: 'Chronological log of all governance actions and policy evaluations.' },
    'certify': { title: 'Certification', desc: 'Notary queue: review machine-generated atoms and certify them as a notary (Trust-Spine).' },
  };
  const info = labels[section] || { title: section, desc: '' };

  return (
    <div className="p-3 space-y-3">
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-3">
        <p className="text-xs font-semibold text-[var(--text-primary)] mb-1">{info.title}</p>
        <p className="text-[10px] text-[var(--text-tertiary)] leading-relaxed">{info.desc}</p>
      </div>
      {section === 'policy-mgr' && (
        <button
          onClick={togglePolicyBoard}
          className={`flex w-full items-center gap-2 rounded-md border px-3 py-2 text-[10px] font-medium transition ${
            showPolicyBoard
              ? 'border-[#7c3aed]/30 bg-[#7c3aed]/10 text-[#a78bfa]'
              : 'border-[var(--border-subtle)] bg-[var(--surface-base)] text-[var(--text-tertiary)]'
          }`}
        >
          {showPolicyBoard ? <Eye size={12} /> : <EyeOff size={12} />}
          3D Policy Board {showPolicyBoard ? 'visible' : 'hidden'}
        </button>
      )}
      {projectId && (
        <button
          onClick={() => navigate(`/project/${projectId}/compliance/${section}`)}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed]/15 px-3 py-2 text-[10px] font-medium text-[#a78bfa] hover:bg-[#7c3aed]/25 transition"
        >
          <ArrowRight size={12} /> Open {info.title}
        </button>
      )}
    </div>
  );
}

// ─── Analytics Sidebar Panel ───

const ANALYTICS_GROUPS = [
  {
    key: 'assess',
    label: 'Assess',
    items: [
      { id: 'hotspots', label: 'Hotspots' },
      { id: 'risk', label: 'Risk' },
      { id: 'impact', label: 'Impact' },
      { id: 'cost', label: 'Cost' },
    ],
  },
  {
    key: 'simulate',
    label: 'Simulate',
    items: [
      { id: 'monte', label: 'Monte Carlo' },
      { id: 'scenario', label: 'Scenarios' },
      { id: 'capacity', label: 'Capacity' },
      { id: 'mirofish', label: 'MiroFish' },
      { id: 'oracle', label: 'Oracle' },
    ],
  },
  {
    key: 'plan',
    label: 'Plan',
    items: [
      { id: 'roadmap', label: 'Roadmap' },
    ],
  },
  {
    key: 'manage',
    label: 'Manage',
    items: [
      { id: 'portfolio', label: 'Portfolio' },
      { id: 'integrations', label: 'Integrations' },
    ],
  },
] as const;

type AnalyticsTab = 'hotspots' | 'risk' | 'impact' | 'cost' | 'monte' | 'scenario' | 'capacity' | 'mirofish' | 'oracle' | 'roadmap' | 'portfolio' | 'integrations';

const ANALYTICS_ROUTE_MAP: Record<string, string> = {
  monte: 'monte-carlo',
  scenario: 'scenarios',
  portfolio: 'portfolio',
  integrations: 'integrations',
};

function AnalyticsSectionButton({ item, isActive, onActivate, projectId }: {
  item: { id: string; label: string };
  isActive: boolean;
  onActivate: (id: string) => void;
  projectId: string | null;
}) {
  const navigate = useNavigate();
  const routeId = ANALYTICS_ROUTE_MAP[item.id] || item.id;
  const handleClick = useDoubleClick(
    useCallback(() => onActivate(item.id), [item.id, onActivate]),
    useCallback(() => {
      if (projectId) navigate(`/project/${projectId}/analyze/${routeId}`);
    }, [projectId, routeId, navigate]),
  );

  return (
    <button
      onClick={handleClick}
      title={`${item.label} (double-click for full view)`}
      className={`flex-1 px-1.5 py-1.5 rounded text-[10px] font-medium transition ${
        isActive
          ? 'bg-[var(--accent-default)]/15 text-[var(--accent-text)]'
          : 'text-[var(--text-tertiary)] hover:bg-[var(--surface-base)] hover:text-[var(--text-secondary)]'
      }`}
    >
      {item.label}
    </button>
  );
}

function AnalyticsPanel() {
  const navigate = useNavigate();
  const projectId = useArchitectureStore((s) => s.projectId);
  const [tab, setTab] = useState<AnalyticsTab>('risk');

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Header with Full View link */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border-subtle)]">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Analyze</p>
        {projectId && (
          <button
            onClick={() => navigate(`/project/${projectId}/analyze/${ANALYTICS_ROUTE_MAP[tab] || tab}`)}
            className="text-[10px] text-[var(--status-purple)] hover:text-[#c4b5fd] transition"
          >
            Full View →
          </button>
        )}
      </div>
      <div className="overflow-y-auto border-b border-[var(--border-subtle)] px-2 py-2 space-y-2">
        {ANALYTICS_GROUPS.map((group) => (
          <div key={group.key}>
            <p className="text-[9px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)] px-1 mb-1">
              {group.label}
            </p>
            <div className="flex gap-0.5">
              {group.items.map((item) => (
                <AnalyticsSectionButton
                  key={item.id}
                  item={item}
                  isActive={tab === item.id}
                  onActivate={(id) => setTab(id as AnalyticsTab)}
                  projectId={projectId}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto">
        {tab === 'hotspots' && (
          <div className="p-3">
            <CriticalHotspotsWidget projectId={projectId} />
          </div>
        )}
        {tab === 'risk' && <RiskDashboard />}
        {tab === 'impact' && <ImpactAnalysis />}
        {tab === 'cost' && (
          <>
            <CostOptimization />
            <CostBreakdown />
            <ProbabilisticCost />
          </>
        )}
        {tab === 'monte' && <MonteCarloSimulation />}
        {tab === 'scenario' && <ScenarioDashboard />}
        {tab === 'capacity' && <CapacityPlanning />}
        {tab === 'mirofish' && <SimulationPanel />}
        {tab === 'oracle' && <OraclePanel />}
        {tab === 'roadmap' && <RoadmapPanel />}
        {tab === 'portfolio' && (
          <div className="p-3 space-y-2">
            {[
              { label: 'Portfolio Overview', desc: 'Lifecycle, risk & status', icon: Briefcase, path: 'portfolio' },
              { label: 'Stakeholder Dashboard', desc: 'Stakeholder mapping', icon: Users, path: 'stakeholder' },
              { label: 'AI Agent Inventory', desc: 'AI agents & governance', icon: Bot, path: 'ai-agents' },
            ].map((card) => (
              <button
                key={card.path}
                onClick={() => projectId && navigate(`/project/${projectId}/${card.path}`)}
                className="flex items-center gap-3 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface-base)] p-3 text-left transition hover:border-[#7c3aed]/50 hover:bg-[var(--surface-overlay)]"
              >
                <card.icon size={16} className="text-[#a78bfa] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{card.label}</p>
                  <p className="text-[10px] text-[var(--text-tertiary)]">{card.desc}</p>
                </div>
              </button>
            ))}
          </div>
        )}
        {tab === 'integrations' && (
          <div className="p-3 space-y-2">
            <button
              onClick={() => projectId && navigate(`/project/${projectId}/analyze/integrations`)}
              className="flex items-center gap-3 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface-base)] p-3 text-left transition hover:border-[#7c3aed]/50 hover:bg-[var(--surface-overlay)]"
            >
              <Cable size={16} className="text-[#a78bfa] shrink-0" />
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">Integrations</p>
                <p className="text-[10px] text-[var(--text-tertiary)]">Import & sync external tools</p>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type LayerElement = {
  id: string;
  name: string;
  type: string;
  metadata?: Record<string, unknown>;
};

function LayerSection({
  layer, connections, isVisible, onToggleVisibility, selectedElementId, onSelectElement,
}: {
  layer: { id: string; label: string; color: string; elements: LayerElement[] };
  connections: { sourceId: string; targetId: string; type: string }[];
  isVisible: boolean;
  onToggleVisibility: () => void;
  selectedElementId: string | null;
  onSelectElement: (id: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(true);

  // Build composition parent → children map limited to this layer
  const { topLevel, childrenByParent } = useMemo<{
    topLevel: LayerElement[];
    childrenByParent: Map<string, LayerElement[]>;
  }>(() => {
    const elementIds = new Set(layer.elements.map((e) => e.id));

    // childId → parentId (only composition edges where both are in this layer)
    const parentByChild = new Map<string, string>();
    for (const c of connections) {
      if (c.type !== 'composition') continue;
      if (!elementIds.has(c.sourceId) || !elementIds.has(c.targetId)) continue;
      parentByChild.set(c.targetId, c.sourceId);
    }

    // parentId → children[]
    const cMap = new Map<string, LayerElement[]>();
    for (const el of layer.elements) {
      const parentId = parentByChild.get(el.id);
      if (parentId) {
        if (!cMap.has(parentId)) cMap.set(parentId, []);
        cMap.get(parentId)!.push(el);
      }
    }

    // Sort children by sequenceIndex (BPMN-Reihenfolge)
    for (const list of cMap.values()) {
      list.sort((a, b) => {
        const ai = (a.metadata as { sequenceIndex?: number } | undefined)?.sequenceIndex ?? 999;
        const bi = (b.metadata as { sequenceIndex?: number } | undefined)?.sequenceIndex ?? 999;
        return ai - bi;
      });
    }

    // Top-level = elements without a composition-parent in the same layer
    const top = layer.elements.filter((el) => !parentByChild.has(el.id));

    return { topLevel: top, childrenByParent: cMap };
  }, [layer.elements, connections]);

  return (
    <div className="mb-1">
      <div className="flex items-center gap-1 rounded px-1 py-1 hover:bg-[var(--surface-base)]">
        <button onClick={() => setIsOpen(!isOpen)} className="text-[var(--text-secondary)]">
          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        <div className="h-2 w-2 rounded-full" style={{ backgroundColor: layer.color }} />
        <span className="flex-1 text-xs font-medium text-[var(--text-primary)]">{layer.label}</span>
        <span className="text-[10px] text-[var(--text-tertiary)] mr-1">{layer.elements.length}</span>
        <button onClick={onToggleVisibility} className="text-[var(--text-secondary)] hover:text-white">
          {isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
        </button>
      </div>

      {isOpen && (
        <div className="ml-5">
          {topLevel.map((el) => (
            <ElementTreeRow
              key={el.id}
              element={el}
              depth={0}
              childrenByParent={childrenByParent}
              selectedElementId={selectedElementId}
              onSelectElement={onSelectElement}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ElementTreeRow({
  element, depth, childrenByParent, selectedElementId, onSelectElement,
}: {
  element: LayerElement;
  depth: number;
  childrenByParent: Map<string, LayerElement[]>;
  selectedElementId: string | null;
  onSelectElement: (id: string) => void;
}) {
  const children = childrenByParent.get(element.id) ?? [];
  const hasChildren = children.length > 0;
  const [expanded, setExpanded] = useState(false);
  const isSelected = selectedElementId === element.id;
  const seqIndex = (element.metadata as { sequenceIndex?: number } | undefined)?.sequenceIndex;

  return (
    <>
      <div
        className={`flex items-center gap-1 rounded px-1 py-0.5 text-xs transition ${
          isSelected
            ? 'bg-[#00ff41]/20 text-[#33ff66] shadow-[0_0_10px_rgba(0,255,65,0.15)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-base)] hover:text-white'
        }`}
        style={{ paddingLeft: `${depth * 12}px` }}
      >
        {hasChildren ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
            className="text-[var(--text-tertiary)] hover:text-[#00ff41] transition shrink-0"
            title={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          </button>
        ) : (
          <span className="w-[11px] shrink-0" />
        )}
        <button
          onClick={() => onSelectElement(element.id)}
          className="flex-1 truncate text-left"
        >
          {seqIndex !== undefined && (
            <span className="text-[10px] font-mono text-[var(--text-tertiary)] mr-1">
              {String(seqIndex).padStart(2, '0')}
            </span>
          )}
          {element.name}
          {hasChildren && (
            <span className="text-[10px] text-[var(--text-tertiary)] ml-1.5">({children.length})</span>
          )}
        </button>
      </div>

      {expanded && hasChildren && (
        <div>
          {children.map((child) => (
            <ElementTreeRow
              key={child.id}
              element={child}
              depth={depth + 1}
              childrenByParent={childrenByParent}
              selectedElementId={selectedElementId}
              onSelectElement={onSelectElement}
            />
          ))}
        </div>
      )}
    </>
  );
}
