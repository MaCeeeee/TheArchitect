// packages/server/src/services/activeRequirement.ts
// THE-847: Requirements-Stufe der Compliance-Pipeline.
import { ICompliancePipelineState } from '../models/CompliancePipelineState';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { isPipelineReqStageEnabled } from '../config/featureFlags';
import { findPipelineState, recomputeStage } from './compliance-pipeline.service';

/** Aktiv = nicht ersetzt (supersededAt fehlt oder null). */
export const ACTIVE_REQUIREMENT_FILTER = { supersededAt: null } as const;

/** `'upload:<id>'` → `'<id>'` (legacy standardId); alles andere bleibt unverändert. */
export function toPipelineRef(normId: string): string {
  return normId.startsWith('upload:') ? normId.slice('upload:'.length) : normId;
}

/**
 * Hebt den Pipeline-State einer Norm auf `requirements_derived`, sobald aktive,
 * nicht verworfene Ketten-Anforderungen existieren. Flag aus oder Norm nicht in der
 * Pipeline → null, kein Schreibzugriff.
 */
export async function markRequirementsDerived(
  projectId: string,
  normId: string
): Promise<ICompliancePipelineState | null> {
  if (!isPipelineReqStageEnabled()) return null;
  // Nur Normen, die schon in der Pipeline stehen — Bestätigen legt keine an (F6).
  const state = await findPipelineState(projectId, toPipelineRef(normId));
  if (!state) return null;
  const count = await ComplianceRequirement.countDocuments({
    projectId,
    normId,
    chain: { $exists: true },
    status: { $ne: 'waived' },
    ...ACTIVE_REQUIREMENT_FILTER,
  });
  recomputeStage(state, { hasChainRequirements: count > 0 });
  await state.save();
  return state;
}

