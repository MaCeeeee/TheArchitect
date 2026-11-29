// packages/server/src/services/requirementStage.service.ts
// THE-847: Abschnittsliste und Zähler der Requirements-Stufe.
import mongoose from 'mongoose';
import { toNormWorkId } from '@thearchitect/shared';
import type { StageSectionView, RequirementStageSummary } from '@thearchitect/shared';
import { segmentClauses } from '../evals/reqtrace/clauseSegmenter';
import type { ReqtraceArticle } from '../evals/reqtrace/lawsFixture';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { CompliancePipelineState } from '../models/CompliancePipelineState';
import { SectionDerivation } from '../models/SectionDerivation';
import { ACTIVE_REQUIREMENT_FILTER } from './activeRequirement';
import { deriveCovered } from './requirementGates.service';
import { getPipelineNorm } from './norm.service';

/** Aktive Systemanforderung der Kette: `chain` gesetzt, nicht verworfen, nicht ersetzt. */
const ACTIVE_CHAIN_FILTER = {
  chain: { $exists: true },
  status: { $ne: 'waived' },
  ...ACTIVE_REQUIREMENT_FILTER,
} as const;

const DECIDED_STATUSES = ['confirmed', 'no_obligation_confirmed'];

export async function listStageSections(
  projectId: string,
  normId: string,
): Promise<StageSectionView[] | null> {
  const norm = await getPipelineNorm(projectId, normId);
  if (!norm) return null;
  const workId = toNormWorkId(normId);

  const [derivations, counts] = await Promise.all([
    SectionDerivation.find({ projectId, normId: workId }).lean(),
    ComplianceRequirement.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          projectId: new mongoose.Types.ObjectId(projectId),
          normId: workId,
          ...ACTIVE_CHAIN_FILTER,
        },
      },
      { $group: { _id: '$sectionEId', count: { $sum: 1 } } },
    ]),
  ]);
  const derivationBySection = new Map(derivations.map((d) => [d.sectionEId, d]));
  const countBySection = new Map(counts.map((c) => [c._id, c.count]));

  return norm.sections.map((section) => {
    const article = {
      source: norm.name,
      article: section.number || section.title,
      fullText: section.content,
    } as unknown as ReqtraceArticle;
    const d = derivationBySection.get(section.id);
    return {
      eId: section.id,
      number: section.number,
      title: section.title,
      clauseCount: segmentClauses(article).length,
      derivation: d
        ? {
            status: d.status,
            stats: d.stats,
            clauseOutcomes: d.clauseOutcomes,
            requirementCount: countBySection.get(section.id) ?? 0,
            derivedAt: d.derivedAt.toISOString(),
            ...(d.confirmedAt ? { confirmedAt: d.confirmedAt.toISOString() } : {}),
            ...(d.lastDecision
              ? { lastDecision: { status: d.lastDecision.status, at: d.lastDecision.at.toISOString() } }
              : {}),
            truncated: d.truncated ?? false,
          }
        : null,
    };
  });
}

async function resolveNormIds(projectId: string, normId?: string): Promise<string[]> {
  if (normId) return [toNormWorkId(normId)];
  const states = await CompliancePipelineState.find({ projectId }).select('normId standardId').lean();
  const ids = states.map((s) => s.normId ?? toNormWorkId(String(s.standardId)));
  return [...new Set(ids)];
}

export async function computeRequirementStageSummary(
  projectId: string,
  normId?: string,
): Promise<RequirementStageSummary> {
  const normIds = await resolveNormIds(projectId, normId);

  const requirements = await ComplianceRequirement.find({
    projectId,
    normId: { $in: normIds },
    ...ACTIVE_CHAIN_FILTER,
  })
    .select('gates linkedElementIds')
    .lean();

  let covered = 0;
  let enforced = 0;
  let open = 0;
  for (const r of requirements) {
    const isCovered = r.gates
      ? r.gates.covered?.state === 'yes'
      : deriveCovered(r.linkedElementIds ?? []).state === 'yes';
    const isEnforced = r.gates?.enforced?.state === 'yes';
    if (isCovered) covered++;
    if (isEnforced) enforced++;
    if (!isCovered && !isEnforced) open++;
  }

  const derivations = await SectionDerivation.find({ projectId, normId: { $in: normIds } }).lean();
  let clausesWithoutObligation = 0;
  for (const d of derivations) {
    if (!DECIDED_STATUSES.includes(d.status)) continue;
    clausesWithoutObligation += d.clauseOutcomes.filter((o) => o.outcome === 'no_requirement').length;
  }
  const derivedKeys = new Set(derivations.map((d) => `${d.normId}\u0000${d.sectionEId}`));

  let sectionsTotal = 0;
  let sectionsNotDerived = 0;
  for (const id of normIds) {
    const norm = await getPipelineNorm(projectId, id);
    if (!norm) continue;
    sectionsTotal += norm.sections.length;
    sectionsNotDerived += norm.sections.filter((s) => !derivedKeys.has(`${id}\u0000${s.id}`)).length;
  }

  return {
    activeRequirements: requirements.length,
    covered,
    enforced,
    open,
    clausesWithoutObligation,
    sectionsNotDerived,
    sectionsTotal,
  };
}
