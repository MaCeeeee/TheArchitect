/**
 * ChainCandidateReview — reviewable list of requirement candidates
 * (header counts, ISO-chain stats, editable cards). Extracted from
 * RequirementsGeneratorModal (THE-848); pure presentation, state lives in the parent.
 */
import { CheckCircle2, Trash2, Link2, Info, ScanSearch, X } from 'lucide-react';
import type { ChainStats } from '../../services/api';
import {
  PRIORITY_BADGE,
  ScorePill,
  AutoTextarea,
  RationaleField,
  type Priority,
  type EditableRequirement,
} from './requirementCandidateUi';

export interface ChainCandidateReviewProps {
  candidates: EditableRequirement[];
  chainStats: ChainStats | null;
  durationMs?: number | null;
  elementById: (id: string) => { id: string; name: string; type: string } | undefined;
  onUpdateField: <K extends keyof EditableRequirement>(localId: string, field: K, value: EditableRequirement[K]) => void;
  onRemove: (localId: string) => void;
  onToggleSelect: (localId: string) => void;
  onToggleSelectAll: () => void;
  /** Empty result with unreadable clauses is not a valid "no obligation" result (A4). */
  warnUnreadable?: boolean;
}

export function ChainCandidateReview({
  candidates: preview,
  chainStats,
  durationMs = null,
  elementById,
  onUpdateField: updateField,
  onRemove: removeOne,
  onToggleSelect: toggleSelect,
  onToggleSelectAll: toggleSelectAll,
  warnUnreadable = false,
}: ChainCandidateReviewProps) {
  const mustCount = preview.filter((r) => r.priority === 'must').length;
  const shouldCount = preview.filter((r) => r.priority === 'should').length;
  const mayCount = preview.filter((r) => r.priority === 'may').length;
  const selectedCount = preview.filter((r) => r._selected).length;
  const unreadableCount = chainStats ? chainStats.unreadableExtractions + chainStats.unreadableSysReqs : 0;

  return (
    <div className="rounded border border-[#7c3aed]/30 bg-[#7c3aed]/5 p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckCircle2 size={14} className="text-[#7c3aed]" />
          <span className="text-xs font-semibold text-white">
            {selectedCount} of {preview.length} selected
          </span>
          <span className="text-[11px] text-[var(--text-tertiary)]">
            ({mustCount} MUST · {shouldCount} SHOULD · {mayCount} MAY)
          </span>
        </div>
        <div className="flex items-center gap-2">
          {preview.length > 0 && (
            <button
              onClick={toggleSelectAll}
              className="text-[11px] text-[var(--accent-text)] hover:text-white transition"
              type="button"
            >
              {selectedCount === preview.length ? 'Deselect all' : 'Select all'}
            </button>
          )}
          {durationMs !== null && (
            <span className="text-[10px] text-[var(--text-tertiary)]">{(durationMs / 1000).toFixed(1)}s</span>
          )}
        </div>
      </div>

      {chainStats && (
        <div className="mb-2 rounded border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2 py-1.5">
          <div className="flex items-center gap-2 text-[10px] text-[var(--text-tertiary)]">
            <span className="rounded bg-[var(--accent-bg,#7c3aed22)] px-1.5 py-0.5 font-medium text-[var(--accent-text)]">ISO chain</span>
            <span data-testid="chain-stats">
              {chainStats.clauses} clauses · {chainStats.clausesWithoutRequirement} without requirement · {chainStats.splitCount} split · {chainStats.implFreedomViolations} rejected (implementation-bound) · {chainStats.unreadableExtractions + chainStats.unreadableSysReqs} unreadable
            </span>
          </div>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            In about 1 of 3 cases the chain merges what an architect would build separately (measured: 68.8% agreement with human judgement). Review before confirming.
          </p>
        </div>
      )}

      {preview.length === 0 && warnUnreadable && unreadableCount > 0 ? (
        <div className="text-[11px] text-amber-300 py-2">
          {unreadableCount} clause(s) could not be read — re-derive
        </div>
      ) : preview.length === 0 ? (
        <div className="text-[11px] text-[var(--text-secondary)] italic py-2">
          No actionable requirement detected in this paragraph. That's a valid result — not every text contains concrete obligations.
        </div>
      ) : (
        <div className="space-y-2">
          {preview.map((req) => {
            const badge = PRIORITY_BADGE[req.priority];
            return (
              <div
                key={req._localId}
                className={`rounded border bg-[var(--surface-base)] p-2.5 space-y-2 transition-opacity ${
                  req._selected
                    ? 'border-[#7c3aed]/40'
                    : 'border-[var(--border-subtle)] opacity-45'
                }`}
              >
                {/* Checkbox + Priority + Title + Delete */}
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={req._selected}
                    onChange={() => toggleSelect(req._localId)}
                    className="mt-1 shrink-0 w-3.5 h-3.5 accent-[#7c3aed] cursor-pointer"
                    title={req._selected ? 'Deselect — will not be saved' : 'Select for saving'}
                  />
                  <select
                    value={req.priority}
                    onChange={(e) => updateField(req._localId, 'priority', e.target.value as Priority)}
                    className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border-none outline-none cursor-pointer shrink-0"
                    style={{ backgroundColor: badge.bg, color: badge.fg }}
                    title="Change priority"
                  >
                    <option value="must">MUST</option>
                    <option value="should">SHOULD</option>
                    <option value="may">MAY</option>
                  </select>
                  <input
                    type="text"
                    value={req.title}
                    onChange={(e) => updateField(req._localId, 'title', e.target.value)}
                    className="flex-1 rounded border border-transparent hover:border-[var(--border-subtle)] focus:border-[#7c3aed] bg-transparent px-1.5 py-0.5 text-[13px] font-semibold text-white outline-none"
                    placeholder="Imperative title (5-200 chars)"
                  />
                  <button
                    onClick={() => removeOne(req._localId)}
                    className="text-[var(--text-tertiary)] hover:text-red-400 transition shrink-0 mt-0.5"
                    title="Remove"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                {/* Description — auto-growing, never clipped */}
                <AutoTextarea
                  value={req.description}
                  onChange={(v) => updateField(req._localId, 'description', v)}
                  minRows={2}
                  className="w-full rounded border border-transparent hover:border-[var(--border-subtle)] focus:border-[#7c3aed] bg-transparent px-1.5 py-1 text-[12px] text-[var(--text-secondary)] outline-none leading-relaxed"
                  placeholder="Concrete action: WHAT must be done HOW?"
                />

                {/* Provenance: chain candidates carry clause refs instead of
                    one-shot confidence scores — showing 0.00 there would read
                    as a bad score where none exists (ADR-0008). */}
                {req.chain ? (
                  <div className="flex items-center gap-1.5" data-testid="chain-provenance">
                    <span className="rounded bg-[#7c3aed22] px-1.5 py-0.5 text-[8px] font-medium uppercase tracking-wider text-[#a78bfa]">
                      ISO chain
                    </span>
                    <span
                      className="text-[9px] text-[var(--text-tertiary)] cursor-help"
                      title={req.chain.clauseText}
                    >
                      {req.chain.clausePath ?? req.chain.clauseContentId.slice(0, 8)} · {req.chain.regulationKey}
                      {req.chain.stakeholderRequirement.deadline &&
                        ` · ${req.chain.stakeholderRequirement.deadline.dauer.wert}${req.chain.stakeholderRequirement.deadline.dauer.einheit} from ${req.chain.stakeholderRequirement.deadline.bezugspunkt}`}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <ScorePill
                      label="Extraction"
                      value={req.extractionConfidence ?? 0}
                      tip="How certain the AI is that this is a genuine legal obligation stated in the text (anti-hallucination)."
                    />
                    <ScorePill
                      label="Mapping"
                      value={req.mappingConfidence ?? 0}
                      tip="How well the linked architecture elements actually implement this obligation. 0 = no element matched."
                    />
                  </div>
                )}

                {/* Linked Elements */}
                {req.linkedElementIds.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[var(--border-subtle)]/40">
                    <Link2 size={11} className="text-[var(--text-tertiary)]" />
                    {req.linkedElementIds.map((id) => {
                      const el = elementById(id);
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-[#7c3aed]/15 text-[#a78bfa] border border-[#7c3aed]/30"
                          title={el ? `${el.type} — ${el.name}` : id}
                        >
                          {el?.name ?? id}
                          <button
                            onClick={() =>
                              updateField(
                                req._localId,
                                'linkedElementIds',
                                req.linkedElementIds.filter((x) => x !== id),
                              )
                            }
                            className="text-[#a78bfa]/60 hover:text-red-400"
                            title="Remove link"
                          >
                            <X size={9} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Audit rationales — the "why" behind score + element choice */}
                <div className="space-y-1 rounded bg-black/20 p-1.5 border border-[var(--border-subtle)]/40">
                  <RationaleField
                    icon={<Info size={11} />}
                    label="Why score"
                    value={req.extractionRationale ?? ''}
                    onChange={(v) => updateField(req._localId, 'extractionRationale', v)}
                    placeholder="Why is this a genuine obligation from the text?"
                  />
                  <RationaleField
                    icon={<ScanSearch size={11} />}
                    label="Why elements"
                    value={req.mappingRationale ?? ''}
                    onChange={(v) => updateField(req._localId, 'mappingRationale', v)}
                    placeholder="Why exactly these elements must implement it?"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
