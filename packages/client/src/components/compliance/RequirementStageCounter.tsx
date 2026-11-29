/**
 * RequirementStageCounter — requirement counts (covered / enforced / open) from
 * the Requirements stage summary (THE-848). Renders nothing while the stage
 * flag is off, so flag-off screens stay unchanged.
 */
import { useEffect, useState } from 'react';
import type { RequirementStageSummary } from '@thearchitect/shared';
import { requirementStageAPI } from '../../services/api';
import { useComplianceStore } from '../../stores/complianceStore';

interface RequirementStageCounterProps {
  projectId: string;
  normId?: string;
  variant: 'full' | 'compact';
}

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="flex-1 text-center">
      <div className="text-sm font-semibold" style={color ? { color } : undefined}>{value}</div>
      <div className="text-[9px] text-[var(--text-tertiary)]">{label}</div>
    </div>
  );
}

export function RequirementStageCounter({ projectId, normId, variant }: RequirementStageCounterProps) {
  const enabled = useComplianceStore((s) => s.requirementStageEnabled);
  // A pipeline reload (confirm / decision) signals that the counts may have changed.
  const pipelineStates = useComplianceStore((s) => s.pipelineStates);
  const [summary, setSummary] = useState<RequirementStageSummary | null>(null);

  useEffect(() => {
    if (!enabled || !projectId) return;
    let cancelled = false;
    requirementStageAPI
      .summary(projectId, normId)
      .then((res) => {
        if (!cancelled) setSummary(res.data.data);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, projectId, normId, pipelineStates]);

  if (!enabled || !summary) return null;

  return (
    <div
      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-2.5"
      data-testid="requirement-stage-counter"
    >
      <div className="text-[10px] text-[var(--text-tertiary)] mb-1.5">Requirements</div>
      <div className="flex gap-1.5">
        <Stat label="covered" value={summary.covered} color="#22c55e" />
        <Stat label="enforced" value={summary.enforced} color="#7c3aed" />
        <Stat label="open" value={summary.open} color="#eab308" />
      </div>
      {variant === 'full' && (
        <div className="flex gap-1.5 mt-1.5 pt-1.5 border-t border-[var(--border-subtle)]">
          <Stat label="clauses without obligation" value={summary.clausesWithoutObligation} />
          <Stat label="sections not derived" value={summary.sectionsNotDerived} />
        </div>
      )}
    </div>
  );
}
