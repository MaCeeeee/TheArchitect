// THE-847: Ableitungslauf je Abschnitt festhalten, Ersetzen, Entscheidung.
import mongoose from 'mongoose';
import type { ChainStatsView, ClauseOutcome, SectionDerivationStatus } from '@thearchitect/shared';
import { SectionDerivation, type ISectionDerivation } from '../models/SectionDerivation';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { ACTIVE_REQUIREMENT_FILTER, markRequirementsDerived } from './activeRequirement';

export class SectionDerivationStateError extends Error {
  constructor(public readonly status: SectionDerivationStatus | 'none') {
    super(`section derivation is not open for a decision (status: ${status})`);
    this.name = 'SectionDerivationStateError';
  }
}

interface SectionKey {
  projectId: string;
  normId: string;
  sectionEId: string;
}

const oid = (id: string) => new mongoose.Types.ObjectId(id);

/** Upsert auf `preview_open`; `requirementIds` bleibt unverändert. */
export async function recordPreview(
  args: SectionKey & { userId: string; stats: ChainStatsView; clauseOutcomes: ClauseOutcome[] },
): Promise<void> {
  await SectionDerivation.updateOne(
    { projectId: oid(args.projectId), normId: args.normId, sectionEId: args.sectionEId },
    {
      $set: {
        status: 'preview_open',
        engine: 'chain',
        stats: args.stats,
        clauseOutcomes: args.clauseOutcomes,
        derivedBy: oid(args.userId),
        derivedAt: new Date(),
      },
      $unset: { confirmedAt: '', decidedBy: '' },
    },
    { upsert: true },
  );
}

/**
 * Bestätigt den Abschnitt und ersetzt veraltete aktive Ketten-Anforderungen.
 * Ersetzt wird nur, was VOR dem letzten Vorschau-Lauf entstand und nicht erneut
 * bestätigt wurde — Bestätigungen in Teilmengen (≤20 je Request) nach derselben
 * Vorschau ersetzen einander nicht.
 */
export async function recordConfirm(
  args: SectionKey & { userId: string; requirementIds: string[] },
): Promise<{ supersededCount: number }> {
  const projectId = oid(args.projectId);
  const key = { projectId, normId: args.normId, sectionEId: args.sectionEId };
  const now = new Date();
  const ids = args.requirementIds.map(oid);

  const existing = await SectionDerivation.findOne(key);
  const derivedAt = existing?.derivedAt ?? now;

  // Teilmengen derselben Vorschau: bereits bestätigte Ids bleiben geschützt.
  const keepPrior = existing?.status === 'confirmed' ? existing.requirementIds : [];
  const merged = new Map<string, mongoose.Types.ObjectId>();
  for (const id of [...keepPrior, ...ids]) merged.set(String(id), id);

  const result = await ComplianceRequirement.updateMany(
    {
      ...key,
      chain: { $exists: true },
      status: { $ne: 'waived' },
      ...ACTIVE_REQUIREMENT_FILTER,
      createdAt: { $lt: derivedAt },
      _id: { $nin: [...merged.values()] },
    },
    { $set: { supersededAt: now } },
  );

  await SectionDerivation.updateOne(
    key,
    {
      $set: {
        status: 'confirmed',
        requirementIds: [...merged.values()],
        confirmedAt: now,
        decidedBy: oid(args.userId),
      },
      $setOnInsert: {
        engine: 'chain',
        stats: {
          clauses: 0,
          unreadableExtractions: 0,
          splitCount: 0,
          clausesWithoutRequirement: 0,
          implFreedomViolations: 0,
          unreadableSysReqs: 0,
        },
        clauseOutcomes: [],
        derivedBy: oid(args.userId),
        derivedAt: now,
      },
    },
    { upsert: true },
  );

  await markRequirementsDerived(args.projectId, args.normId);
  return { supersededCount: result.modifiedCount };
}

/** Menschliche Entscheidung ohne Anforderungen; nur aus `preview_open`. */
export async function recordDecision(
  args: SectionKey & { userId: string; decision: 'no_obligation' | 'all_rejected' },
): Promise<ISectionDerivation> {
  const key = {
    projectId: oid(args.projectId),
    normId: args.normId,
    sectionEId: args.sectionEId,
  };
  const status: SectionDerivationStatus =
    args.decision === 'no_obligation' ? 'no_obligation_confirmed' : 'all_rejected';
  const updated = await SectionDerivation.findOneAndUpdate(
    { ...key, status: 'preview_open' },
    { $set: { status, decidedBy: oid(args.userId), confirmedAt: new Date() } },
    { new: true },
  );
  if (updated) return updated;
  const current = await SectionDerivation.findOne(key).select('status').lean();
  throw new SectionDerivationStateError(current?.status ?? 'none');
}
