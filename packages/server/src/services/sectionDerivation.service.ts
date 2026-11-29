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

/** „Keine Pflicht" setzt voraus, dass jede Klausel lesbar war (A4). */
export class UnreadableClausesError extends Error {
  constructor(public readonly count: number) {
    super(`${count} clause(s) could not be read — re-derive before deciding "no obligation"`);
    this.name = 'UnreadableClausesError';
  }
}

interface SectionKey {
  projectId: string;
  normId: string;
  sectionEId: string;
}

const oid = (id: string) => new mongoose.Types.ObjectId(id);

/**
 * Upsert auf `preview_open`; `requirementIds` und `lastDecision` bleiben unverändert —
 * ein erneuter Lauf löscht nie die frühere menschliche Entscheidung.
 */
export async function recordPreview(
  args: SectionKey & {
    userId: string;
    stats: ChainStatsView;
    clauseOutcomes: ClauseOutcome[];
    truncated: boolean;
  },
): Promise<void> {
  await SectionDerivation.updateOne(
    { projectId: oid(args.projectId), normId: args.normId, sectionEId: args.sectionEId },
    {
      $set: {
        status: 'preview_open',
        engine: 'chain',
        stats: args.stats,
        clauseOutcomes: args.clauseOutcomes,
        truncated: args.truncated,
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
        lastDecision: { status: 'confirmed', at: now, by: oid(args.userId) },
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

/**
 * Menschliche Entscheidung ohne Anforderungen; nur aus `preview_open`.
 * - `no_obligation`: nur ohne unlesbare Klauseln; ersetzt noch aktive Ketten-Anforderungen.
 * - `all_rejected`: verwirft nur den neuen Vorschlag — gab es vorher eine Entscheidung,
 *   gilt sie wieder (Anforderungen bleiben aktiv).
 */
export async function recordDecision(
  args: SectionKey & { userId: string; decision: 'no_obligation' | 'all_rejected' },
): Promise<{ derivation: ISectionDerivation; supersededCount: number }> {
  const key = {
    projectId: oid(args.projectId),
    normId: args.normId,
    sectionEId: args.sectionEId,
  };
  const current = await SectionDerivation.findOne(key).lean();
  if (!current || current.status !== 'preview_open') {
    throw new SectionDerivationStateError(current?.status ?? 'none');
  }

  const now = new Date();
  const userId = oid(args.userId);
  let update: mongoose.UpdateQuery<ISectionDerivation>;
  if (args.decision === 'no_obligation') {
    const unreadable =
      current.clauseOutcomes.filter((o) => o.outcome === 'unreadable').length +
      (current.stats?.unreadableSysReqs ?? 0);
    if (unreadable > 0) throw new UnreadableClausesError(unreadable);
    update = {
      $set: {
        status: 'no_obligation_confirmed',
        requirementIds: [],
        decidedBy: userId,
        confirmedAt: now,
        lastDecision: { status: 'no_obligation_confirmed', at: now, by: userId },
      },
    };
  } else if (current.lastDecision) {
    update = {
      $set: {
        status: current.lastDecision.status,
        decidedBy: current.lastDecision.by,
        confirmedAt: current.lastDecision.at,
      },
    };
  } else {
    update = { $set: { status: 'all_rejected', decidedBy: userId, confirmedAt: now } };
  }

  // Wettlauf-Schutz: nur derselbe offene Vorschlag wird entschieden.
  const updated = await SectionDerivation.findOneAndUpdate(
    { ...key, status: 'preview_open', derivedAt: current.derivedAt },
    update,
    { new: true },
  );
  if (!updated) {
    const latest = await SectionDerivation.findOne(key).select('status').lean();
    throw new SectionDerivationStateError(latest?.status ?? 'none');
  }

  let supersededCount = 0;
  if (args.decision === 'no_obligation') {
    const result = await ComplianceRequirement.updateMany(
      { ...key, chain: { $exists: true }, status: { $ne: 'waived' }, ...ACTIVE_REQUIREMENT_FILTER },
      { $set: { supersededAt: now } },
    );
    supersededCount = result.modifiedCount;
  }
  return { derivation: updated, supersededCount };
}
