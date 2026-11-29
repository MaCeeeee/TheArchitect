/**
 * RequirementsStagePanel — the "Requirements" pipeline view (THE-848).
 * The architect derives the ISO requirement chain per section of a standard
 * (single or batch), reviews and confirms candidates, or marks a section
 * "no obligation" / "reject all".
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Loader2, Play, Square, ClipboardPaste, Check, ArrowRight } from 'lucide-react';
import { toNormWorkId } from '@thearchitect/shared';
import type { StageSectionView } from '@thearchitect/shared';
import {
  requirementStageAPI,
  requirementsAPI,
  normsAPI,
  type ChainStats,
  type RequirementCandidate,
} from '../../services/api';
import { useComplianceStore } from '../../stores/complianceStore';
import { useArchitectureStore } from '../../stores/architectureStore';
import { ChainCandidateReview } from './ChainCandidateReview';
import { RequirementStageCounter } from './RequirementStageCounter';
import type { EditableRequirement } from './requirementCandidateUi';
import RequirementsGeneratorModal from './RequirementsGeneratorModal';

/** Above this many clauses a batch needs an explicit second confirmation. */
export const REQUIREMENT_BATCH_CLAUSE_CAP = 200;
/** The server accepts 1..20 requirements per confirm call. */
const CONFIRM_CHUNK_SIZE = 20;
const DEFAULT_RETRY_AFTER_SECONDS = 60;

export function estimateAiCalls(clauseCount: number): { min: number; typical: number } {
  return { min: clauseCount, typical: clauseCount * 2 };
}

interface HttpErrorLike {
  response?: { status?: number; data?: { error?: string; retryAfter?: number } };
  message?: string;
}

function httpStatus(err: unknown): number | undefined {
  return (err as HttpErrorLike).response?.status;
}

function errorMessage(err: unknown): string {
  const e = err as HttpErrorLike;
  return e.response?.data?.error || (err instanceof Error ? err.message : 'Unknown error');
}

/** Longer server-side waits than this are not worth blocking the batch for (R6). */
const MAX_RETRY_WAIT_SECONDS = 120;

/** Resolves after `ms`, or as soon as the signal aborts. */
const abortableSleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });

export async function runDerivationBatch(args: {
  sections: StageSectionView[];
  derive: (eId: string) => Promise<void>;
  signal: AbortSignal;
  onProgress: (done: number, total: number, eId: string, error?: string) => void;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}): Promise<{
  completed: string[];
  failed: Array<{ eId: string; error: string }>;
  stoppedBy?: 'abort' | 'rate_limit';
}> {
  const { sections, derive, signal, onProgress } = args;
  const sleep = args.sleep ?? abortableSleep;
  const completed: string[] = [];
  const failed: Array<{ eId: string; error: string }> = [];
  const total = sections.length;
  let done = 0;

  for (const section of sections) {
    if (signal.aborted) return { completed, failed, stoppedBy: 'abort' };
    const { eId } = section;
    try {
      try {
        await derive(eId);
      } catch (err) {
        if (httpStatus(err) !== 429) throw err;
        const retryAfter = (err as HttpErrorLike).response?.data?.retryAfter ?? DEFAULT_RETRY_AFTER_SECONDS;
        if (retryAfter > MAX_RETRY_WAIT_SECONDS) return { completed, failed, stoppedBy: 'rate_limit' };
        await sleep(retryAfter * 1000, signal);
        if (signal.aborted) return { completed, failed, stoppedBy: 'abort' };
        await derive(eId);
      }
      completed.push(eId);
      done += 1;
      onProgress(done, total, eId);
    } catch (err) {
      if (httpStatus(err) === 429) return { completed, failed, stoppedBy: 'rate_limit' };
      const error = errorMessage(err);
      failed.push({ eId, error });
      done += 1;
      onProgress(done, total, eId, error);
    }
  }
  return { completed, failed };
}

/** Titles another section of the same standard already holds (409 title_conflict). */
function conflictingTitles(err: unknown): Set<string> | null {
  const e = err as { response?: { status?: number; data?: { error?: string; titles?: unknown } } };
  if (e.response?.status !== 409 || e.response.data?.error !== 'title_conflict') return null;
  const titles = e.response.data.titles;
  return new Set(Array.isArray(titles) ? titles.filter((t): t is string => typeof t === 'string') : []);
}

const MAX_TITLE_LENGTH = 200;

/** Appends ` (§ <label>)` and keeps the title within the server limit. */
function withSectionSuffix(title: string, label: string): string {
  const suffix = ` (§ ${label})`;
  return (title.slice(0, Math.max(0, MAX_TITLE_LENGTH - suffix.length)) + suffix).slice(0, MAX_TITLE_LENGTH);
}

// ─── Presentation helpers ───────────────────────────────────────────────────

function StatusBadge({ section }: { section: StageSectionView }) {
  const d = section.derivation;
  let label = 'Not derived';
  let cls = 'bg-[#334155] text-[#94a3b8]';
  if (d?.status === 'preview_open') {
    label = 'Proposal open';
    if (d.lastDecision) {
      label += ` · previously ${d.lastDecision.status === 'confirmed' ? 'Confirmed' : 'No obligation'}`;
    }
    cls = 'bg-amber-500/20 text-amber-300';
  } else if (d?.status === 'confirmed') {
    label = `Confirmed (${d.requirementCount})`;
    cls = 'bg-emerald-500/20 text-emerald-300';
  } else if (d?.status === 'no_obligation_confirmed') {
    label = 'No obligation';
    cls = 'bg-sky-500/20 text-sky-300';
  } else if (d?.status === 'all_rejected') {
    label = 'All rejected';
    cls = 'bg-rose-500/20 text-rose-300';
  }
  return <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${cls}`}>{label}</span>;
}

interface DerivedResult {
  requirements: RequirementCandidate[];
  chainStats: ChainStats | null;
  durationMs: number;
}

interface BatchDialogState {
  targets: StageSectionView[];
  openProposals: StageSectionView[];
}

export default function RequirementsStagePanel() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const pipelineStates = useComplianceStore((s) => s.pipelineStates);
  const loadPipelineStatus = useComplianceStore((s) => s.loadPipelineStatus);
  const portfolioOverview = useComplianceStore((s) => s.portfolioOverview);
  const loadPortfolio = useComplianceStore((s) => s.loadPortfolio);
  const elements = useArchitectureStore((s) => s.elements);

  const norms = useMemo(
    () =>
      pipelineStates.map((ps) => ({
        normId: ps.normId ?? toNormWorkId(ps.standardId),
        name:
          portfolioOverview?.portfolio.find((p) => p.standardId === ps.standardId)?.standardName ??
          (ps.normId ?? ps.standardId).replace(/^(corpus|upload):/, '').toUpperCase(),
      })),
    [pipelineStates, portfolioOverview],
  );

  // Display names come from the portfolio; load it once if it is not there yet.
  useEffect(() => {
    if (projectId && !portfolioOverview) void loadPortfolio(projectId);
  }, [projectId, portfolioOverview, loadPortfolio]);
  const [normId, setNormId] = useState<string>('');
  const [sections, setSections] = useState<StageSectionView[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyEId, setBusyEId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, DerivedResult>>({});
  const resultKey = useCallback((eId: string) => `${normId}|${eId}`, [normId]);
  const [reviewEId, setReviewEId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<EditableRequirement[]>([]);
  const [saving, setSaving] = useState(false);
  const [batchDialog, setBatchDialog] = useState<BatchDialogState | null>(null);
  const [includeOpenProposals, setIncludeOpenProposals] = useState(false);
  const [capAccepted, setCapAccepted] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // A running batch belongs to one norm: abort it when the norm changes or the panel unmounts.
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, [normId]);

  // Default selection: first standard from the pipeline.
  useEffect(() => {
    if (!normId && norms.length > 0) setNormId(norms[0].normId);
  }, [norms, normId]);

  const loadSections = useCallback(async () => {
    if (!projectId || !normId) return;
    setLoading(true);
    try {
      const res = await requirementStageAPI.sections(projectId, normId);
      setSections(res.data.data ?? []);
    } catch (err) {
      toast.error(`Could not load sections: ${errorMessage(err)}`);
      setSections([]);
    } finally {
      setLoading(false);
    }
  }, [projectId, normId]);

  useEffect(() => {
    setReviewEId(null);
    setCandidates([]);
    void loadSections();
  }, [loadSections]);

  const deriveSection = useCallback(
    async (eId: string): Promise<DerivedResult> => {
      if (!projectId) throw new Error('No project context');
      const t0 = performance.now();
      const res = await requirementsAPI.generate(projectId, { normId, sectionEId: eId });
      const data = res.data?.data;
      const result: DerivedResult = {
        requirements: data?.requirements ?? [],
        chainStats: data?.chainStats ?? null,
        durationMs: Math.round(performance.now() - t0),
      };
      setResults((prev) => ({ ...prev, [resultKey(eId)]: result }));
      return result;
    },
    [projectId, normId, resultKey],
  );

  const openReview = useCallback((eId: string, result: DerivedResult) => {
    setReviewEId(eId);
    setCandidates(
      result.requirements.map((r, i) => ({ ...r, _localId: `${eId}-${Date.now()}-${i}`, _selected: true })),
    );
  }, []);

  const handleDerive = useCallback(
    async (eId: string) => {
      setBusyEId(eId);
      try {
        const result = await deriveSection(eId);
        openReview(eId, result);
        if (result.requirements.length === 0) toast('No actionable requirements identified', { icon: 'ℹ️' });
        await loadSections();
      } catch (err) {
        const status = httpStatus(err);
        if (status === 429) {
          const wait = (err as HttpErrorLike).response?.data?.retryAfter ?? DEFAULT_RETRY_AFTER_SECONDS;
          toast.error(`Too many requests. Try again in ${wait} seconds.`);
        } else {
          toast.error(`Derivation failed: ${errorMessage(err)}`);
        }
      } finally {
        setBusyEId(null);
      }
    },
    [deriveSection, openReview, loadSections],
  );

  // ─── Batch ────────────────────────────────────────────────────────────────

  const startBatchDialog = useCallback(() => {
    setIncludeOpenProposals(false);
    setCapAccepted(false);
    setBatchDialog({
      targets: sections.filter((s) => s.derivation === null),
      openProposals: sections.filter((s) => s.derivation?.status === 'preview_open'),
    });
  }, [sections]);

  const batchTargets = useMemo(
    () => (batchDialog ? [...batchDialog.targets, ...(includeOpenProposals ? batchDialog.openProposals : [])] : []),
    [batchDialog, includeOpenProposals],
  );
  const batchClauses = batchTargets.reduce((sum, s) => sum + s.clauseCount, 0);
  const batchEstimate = estimateAiCalls(batchClauses);
  const overCap = batchClauses > REQUIREMENT_BATCH_CLAUSE_CAP;

  const runBatch = useCallback(async () => {
    if (!batchDialog) return;
    const targets = batchTargets;
    const startNormId = normId;
    const controller = new AbortController();
    abortRef.current = controller;
    setBatchDialog(null);
    setBatchSummary(null);
    setProgress({ done: 0, total: targets.length });
    const outcome = await runDerivationBatch({
      sections: targets,
      derive: async (eId) => {
        await deriveSection(eId);
      },
      signal: controller.signal,
      onProgress: (done, total) => setProgress({ done, total }),
    });
    if (abortRef.current !== controller) return; // norm changed or unmounted: do not touch state
    abortRef.current = null;
    setProgress(null);
    const parts = [`${outcome.completed.length} derived`];
    if (outcome.failed.length > 0) parts.push(`${outcome.failed.length} failed`);
    if (outcome.stoppedBy === 'rate_limit') parts.push('stopped: rate limit reached, try again later');
    if (outcome.stoppedBy === 'abort') parts.push('cancelled');
    setBatchSummary(parts.join(' · '));
    await loadSections();
  }, [batchDialog, batchTargets, deriveSection, loadSections, normId]);

  // ─── Review handlers ──────────────────────────────────────────────────────

  const updateField = useCallback(
    <K extends keyof EditableRequirement>(localId: string, field: K, value: EditableRequirement[K]) => {
      setCandidates((prev) => prev.map((r) => (r._localId === localId ? { ...r, [field]: value } : r)));
    },
    [],
  );
  const removeOne = useCallback((localId: string) => {
    setCandidates((prev) => prev.filter((r) => r._localId !== localId));
  }, []);
  const toggleSelect = useCallback((localId: string) => {
    setCandidates((prev) => prev.map((r) => (r._localId === localId ? { ...r, _selected: !r._selected } : r)));
  }, []);
  const toggleSelectAll = useCallback(() => {
    setCandidates((prev) => {
      const allSelected = prev.every((r) => r._selected);
      return prev.map((r) => ({ ...r, _selected: !allSelected }));
    });
  }, []);
  const elementById = useCallback((id: string) => elements.find((el) => el.id === id), [elements]);

  const afterDecision = useCallback(async () => {
    setReviewEId(null);
    setCandidates([]);
    if (projectId) await loadPipelineStatus(projectId);
    await loadSections();
  }, [projectId, loadPipelineStatus, loadSections]);

  const reviewSection = sections.find((s) => s.eId === reviewEId) ?? null;

  const handleConfirm = useCallback(async () => {
    if (!projectId || !reviewEId) return;
    const chosen = candidates.filter((r) => r._selected);
    if (chosen.length === 0) {
      toast.error('Select at least one requirement');
      return;
    }
    for (const r of chosen) {
      if (r.title.trim().length < 5) return void toast.error(`Title too short: "${r.title}"`);
      if (r.description.trim().length < 5) return void toast.error(`Description too short for "${r.title}"`);
    }
    setSaving(true);
    let confirmedCount = 0;
    try {
      const sec = await normsAPI.getSection(projectId, normId, reviewEId);
      const sourceParagraph = sec.data.data.text.slice(0, 5000);
      const payload = chosen.map((r) => ({
        title: r.title.trim(),
        description: r.description.trim(),
        priority: r.priority,
        linkedElementIds: r.linkedElementIds,
        extractionConfidence: r.extractionConfidence,
        extractionRationale: r.extractionRationale,
        mappingConfidence: r.mappingConfidence,
        mappingRationale: r.mappingRationale,
        ...(r.chain ? { chain: r.chain } : {}),
      }));
      // The server accepts 1..20 per call and keeps earlier chunks active (R1).
      // Confirmed chunks leave the review so a retry cannot send them twice.
      const sectionLabel = reviewSection ? reviewSection.number || reviewSection.title : reviewEId;
      for (let i = 0; i < payload.length; i += CONFIRM_CHUNK_SIZE) {
        const chunk = payload.slice(i, i + CONFIRM_CHUNK_SIZE);
        const send = (requirements: typeof chunk) =>
          requirementsAPI.confirm(projectId, { normId, sectionEId: reviewEId, sourceParagraph, requirements });
        try {
          await send(chunk);
        } catch (err) {
          // Another section holds one of these titles: rename exactly those, retry once.
          const clashes = conflictingTitles(err);
          if (!clashes || clashes.size === 0) throw err;
          let renamed = 0;
          const retry = chunk.map((r) => {
            if (!clashes.has(r.title)) return r;
            renamed += 1;
            return { ...r, title: withSectionSuffix(r.title, sectionLabel) };
          });
          if (renamed === 0) throw err;
          await send(retry);
          toast(`Renamed ${renamed} title(s) to avoid a clash with another section`);
        }
        const sentIds = new Set(chosen.slice(i, i + CONFIRM_CHUNK_SIZE).map((r) => r._localId));
        confirmedCount += sentIds.size;
        setCandidates((prev) => prev.filter((r) => !sentIds.has(r._localId)));
      }
      toast.success(`${chosen.length} requirement${chosen.length === 1 ? '' : 's'} confirmed`);
      await afterDecision();
    } catch (err) {
      toast.error(
        `Confirm failed: ${errorMessage(err)}${confirmedCount > 0 ? ` (${confirmedCount} of ${chosen.length} confirmed)` : ''}`,
      );
      if (confirmedCount > 0) await loadSections();
    } finally {
      setSaving(false);
    }
  }, [projectId, reviewEId, reviewSection, candidates, normId, afterDecision, loadSections]);

  const handleDecide = useCallback(
    async (decision: 'no_obligation' | 'all_rejected') => {
      if (!projectId || !reviewEId) return;
      setSaving(true);
      try {
        await requirementStageAPI.decide(projectId, { normId, sectionEId: reviewEId, decision });
        toast.success(decision === 'no_obligation' ? 'Marked as no obligation' : 'All candidates rejected');
        await afterDecision();
      } catch (err) {
        toast.error(`Decision failed: ${errorMessage(err)}`);
      } finally {
        setSaving(false);
      }
    },
    [projectId, reviewEId, normId, afterDecision],
  );

  const reviewResult = reviewEId ? results[resultKey(reviewEId)] : undefined;
  const selectedCount = candidates.filter((r) => r._selected).length;
  // "No obligation" needs every clause read (A4); the server refuses it otherwise.
  const unreadableCount = reviewResult?.chainStats
    ? reviewResult.chainStats.unreadableExtractions + reviewResult.chainStats.unreadableSysReqs
    : 0;
  const batchRunning = progress !== null;
  const openCount = sections.filter((s) => s.derivation === null).length;

  if (norms.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-[#94a3b8]">
        No standard in the pipeline yet. Add one in the Standards section first.
        <div>
          <button
            onClick={() => navigate(`/project/${projectId}/compliance/standards`)}
            className="mt-3 text-xs text-[#7c3aed] hover:underline"
          >
            Go to Standards
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-[#e2e8f0]">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs text-[#94a3b8]" htmlFor="req-stage-norm">Standard</label>
        <select
          id="req-stage-norm"
          value={normId}
          disabled={busyEId !== null || batchRunning || saving}
          onChange={(e) => setNormId(e.target.value)}
          className="rounded border border-[#334155] bg-[#0f172a] px-2 py-1 text-sm"
        >
          {norms.map((n) => (
            <option key={n.normId} value={n.normId}>{n.name}</option>
          ))}
        </select>
        <div className="ml-auto flex gap-2">
          <button
            onClick={() => setPasteOpen(true)}
            className="flex items-center gap-1.5 rounded border border-[#334155] px-3 py-1.5 text-xs hover:bg-[#1e293b]"
          >
            <ClipboardPaste size={14} /> Paste a single paragraph
          </button>
          <button
            onClick={startBatchDialog}
            disabled={busyEId !== null || batchRunning || loading || sections.length === 0}
            className="flex items-center gap-1.5 rounded bg-[#7c3aed] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#6d28d9] disabled:opacity-50"
          >
            <Play size={14} /> Derive all open sections
          </button>
        </div>
      </div>

      {projectId && normId && <RequirementStageCounter projectId={projectId} normId={normId} variant="full" />}

      {batchRunning && progress && (
        <div className="flex items-center gap-3 rounded border border-[#334155] bg-[#1e293b] px-3 py-2 text-xs">
          <Loader2 size={14} className="animate-spin" />
          <span>Deriving {progress.done} / {progress.total}</span>
          <button
            onClick={() => abortRef.current?.abort()}
            className="ml-auto flex items-center gap-1 rounded border border-[#334155] px-2 py-1 hover:bg-[#0f172a]"
          >
            <Square size={12} /> Cancel
          </button>
        </div>
      )}
      {batchSummary && (
        <div className="rounded border border-[#334155] bg-[#1e293b] px-3 py-2 text-xs">{batchSummary}</div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[#94a3b8]"><Loader2 size={14} className="animate-spin" /> Loading sections...</div>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-[11px] uppercase tracking-wider text-[#94a3b8]">
            <tr>
              <th className="py-2 pr-3">Section</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Clauses</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {sections.map((s) => {
              const cached = results[resultKey(s.eId)];
              return (
                <tr key={s.eId} className="border-t border-[#334155]">
                  <td className="py-2 pr-3">
                    <span className="text-[#94a3b8]">{s.number}</span> {s.title}
                  </td>
                  <td className="py-2 pr-3">
                    <StatusBadge section={s} />
                    {s.derivation?.truncated && (
                      <span className="ml-2 rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                        Truncated — only the first 12,000 characters were derived
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3">{s.clauseCount}</td>
                  <td className="py-2 text-right space-x-2">
                    {cached && s.derivation?.status === 'preview_open' && (
                      <button
                        onClick={() => openReview(s.eId, cached)}
                        className="rounded border border-[#334155] px-2 py-1 text-xs hover:bg-[#1e293b]"
                      >
                        Review
                      </button>
                    )}
                    <button
                      onClick={() => void handleDerive(s.eId)}
                      disabled={busyEId !== null || batchRunning}
                      className="rounded bg-[#7c3aed]/20 px-2 py-1 text-xs text-[#a78bfa] hover:bg-[#7c3aed]/30 disabled:opacity-50"
                    >
                      {busyEId === s.eId ? 'Deriving...' : 'Derive'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {reviewSection && reviewResult && (
        <section className="space-y-3 rounded border border-[#334155] bg-[#0f172a] p-4">
          <h3 className="text-sm font-semibold">
            Review: {reviewSection.number} {reviewSection.title}
          </h3>
          <ChainCandidateReview
            candidates={candidates}
            chainStats={reviewResult.chainStats}
            durationMs={reviewResult.durationMs}
            elementById={elementById}
            onUpdateField={updateField}
            onRemove={removeOne}
            onToggleSelect={toggleSelect}
            onToggleSelectAll={toggleSelectAll}
            warnUnreadable
          />
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void handleConfirm()}
              disabled={saving || selectedCount === 0}
              className="flex items-center gap-1.5 rounded bg-[#7c3aed] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#6d28d9] disabled:opacity-50"
            >
              <Check size={14} /> Confirm selected ({selectedCount})
            </button>
            {unreadableCount === 0 && (
              <button
                onClick={() => void handleDecide('no_obligation')}
                disabled={saving}
                className="rounded border border-[#334155] px-3 py-1.5 text-xs hover:bg-[#1e293b] disabled:opacity-50"
              >
                No obligation
              </button>
            )}
            <button
              onClick={() => void handleDecide('all_rejected')}
              disabled={saving}
              className="rounded border border-[#334155] px-3 py-1.5 text-xs hover:bg-[#1e293b] disabled:opacity-50"
            >
              Reject all
            </button>
          </div>
        </section>
      )}

      {batchDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" role="dialog" aria-label="Derive all open sections">
          <div className="w-full max-w-md space-y-3 rounded border border-[#334155] bg-[#0f172a] p-5 text-sm">
            <h3 className="font-semibold">Derive all open sections</h3>
            <p>
              {batchTargets.length} section{batchTargets.length === 1 ? '' : 's'}, {batchClauses} clauses.
              Estimated: at least {batchEstimate.min} AI calls (typically ~{batchEstimate.typical}).
            </p>
            {batchDialog.openProposals.length > 0 && (
              <label className="flex items-start gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={includeOpenProposals}
                  onChange={(e) => setIncludeOpenProposals(e.target.checked)}
                />
                Also re-derive {batchDialog.openProposals.length} section{batchDialog.openProposals.length === 1 ? '' : 's'} with an open proposal (replaces the proposal)
              </label>
            )}
            {overCap && (
              <label className="flex items-start gap-2 rounded border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-200">
                <input type="checkbox" checked={capAccepted} onChange={(e) => setCapAccepted(e.target.checked)} />
                This batch has more than {REQUIREMENT_BATCH_CLAUSE_CAP} clauses. I confirm the higher AI usage.
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setBatchDialog(null)} className="rounded border border-[#334155] px-3 py-1.5 text-xs hover:bg-[#1e293b]">
                Close
              </button>
              <button
                onClick={() => void runBatch()}
                disabled={batchTargets.length === 0 || (overCap && !capAccepted)}
                className="rounded bg-[#7c3aed] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#6d28d9] disabled:opacity-50"
              >
                Start
              </button>
            </div>
            {openCount === 0 && batchDialog.targets.length === 0 && (
              <p className="text-xs text-[#94a3b8]">All sections have been derived already.</p>
            )}
          </div>
        </div>
      )}

      <div className="flex justify-end border-t border-[#334155] pt-3">
        <button
          onClick={() => navigate(`/project/${projectId}/compliance/matrix`)}
          disabled={busyEId !== null || batchRunning || saving}
          className="flex items-center gap-1.5 rounded border border-[#334155] px-3 py-1.5 text-xs hover:bg-[#1e293b] disabled:opacity-50"
        >
          Next: Map to elements <ArrowRight size={14} />
        </button>
      </div>

      <RequirementsGeneratorModal isOpen={pasteOpen} onClose={() => setPasteOpen(false)} />
    </div>
  );
}
