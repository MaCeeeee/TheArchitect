/**
 * THE-862 (REQ-REQSTAGE-001.8): Rückverfolgung zeigt nur aktive Anforderungen.
 *
 * Neu-Ableitung eines Abschnitts (recordPreview → recordConfirm) markiert die
 * alten Ketten-Anforderungen mit `supersededAt`. Vorwärts darf eine Klausel danach
 * nur noch die neue Anforderung tragen; rückwärts darf ein Element nicht mehr an
 * einer ersetzten Anforderung hängen. Ohne Neu-Ableitung (Flag aus: nichts wird
 * ersetzt) bleibt alles sichtbar wie bisher.
 */
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { forwardTrace, backwardTrace } from '../services/traceability.service';
import { recordPreview, recordConfirm } from '../services/sectionDerivation.service';
import { StakeholderRequirement } from '../models/StakeholderRequirement';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { SectionDerivation } from '../models/SectionDerivation';

let mongod: MongoMemoryServer;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await Promise.all([
    StakeholderRequirement.deleteMany({}),
    ComplianceRequirement.deleteMany({}),
    SectionDerivation.deleteMany({}),
  ]);
});

const projectId = new mongoose.Types.ObjectId();
const USER_ID = new mongoose.Types.ObjectId().toString();
const NORM = 'corpus:nis2';
const SECTION = 'nis2:art-23';
const CLAUSE = 'cccc19b2c4d5e6f7';
const STATS = {
  clauses: 1,
  unreadableExtractions: 0,
  splitCount: 0,
  clausesWithoutRequirement: 0,
  implFreedomViolations: 0,
  unreadableSysReqs: 0,
};

async function seedChainReq(title: string, linked: string[], createdAt?: Date) {
  const str = await StakeholderRequirement.create({
    projectId,
    regulationKey: 'nis2:art23',
    clause: { contentId: CLAUSE, positionalId: 'nis2:art23:c01', path: 'Abs. 1', text: 'Klauseltext.' },
    text: 'Das Unternehmen meldet erhebliche Sicherheitsvorfälle.',
    slots: { action: 'melden', recipient: 'CSIRT', modality: 'pflicht', condition: '' },
    kind: 'requirement',
  });
  const doc = await ComplianceRequirement.create({
    projectId,
    regulationId: new mongoose.Types.ObjectId(),
    normId: NORM,
    sectionEId: SECTION,
    title,
    description: 'Das Unternehmen meldet den Vorfall fristgerecht.',
    priority: 'must',
    createdBy: 'chain',
    linkedElementIds: linked,
    chain: {
      clauseContentId: CLAUSE,
      clausePath: 'Abs. 1',
      stakeholderRequirementIds: [str._id],
      systemRequirementId: new mongoose.Types.ObjectId(),
    },
  });
  if (createdAt) {
    await ComplianceRequirement.collection.updateOne({ _id: doc._id }, { $set: { createdAt } });
  }
  return doc;
}

/** Erste Ableitung (alt, verlinkt el-old) → Neu-Ableitung (neu, verlinkt el-new). */
async function rederive() {
  await seedChainReq('Vorfall melden (alt)', ['el-old'], new Date(Date.now() - 60_000));
  await recordPreview({
    projectId: String(projectId),
    normId: NORM,
    sectionEId: SECTION,
    userId: USER_ID,
    stats: STATS,
    clauseOutcomes: [{ contentId: CLAUSE, outcome: 'requirements' }],
    truncated: false,
  });
  const fresh = await seedChainReq('Vorfall melden (neu)', ['el-new']);
  const { supersededCount } = await recordConfirm({
    projectId: String(projectId),
    normId: NORM,
    sectionEId: SECTION,
    userId: USER_ID,
    requirementIds: [String(fresh._id)],
  });
  expect(supersededCount).toBe(1); // Vorbedingung: die alte Anforderung ist ersetzt
  return fresh;
}

describe('THE-862 — Rückverfolgung nach Neu-Ableitung', () => {
  it('forward: counts the clause exactly once, with the new requirement only', async () => {
    const fresh = await rederive();

    const r = await forwardTrace(projectId);
    const clauses = r.norms.flatMap((n) => n.clauses).filter((c) => c.contentId === CLAUSE);
    expect(clauses).toHaveLength(1);
    expect(clauses[0].requirements.map((q) => q.id)).toEqual([String(fresh._id)]);
    expect(clauses[0].linkedElementIds).toEqual(['el-new']);
  });

  it('backward: an element linked only to the superseded requirement has none left', async () => {
    await rederive();

    const old = await backwardTrace(projectId, 'el-old');
    expect(old.requirements).toEqual([]);
    expect(old.impact).toEqual({ wouldLoseCoverage: 0, laws: [] });

    const now = await backwardTrace(projectId, 'el-new');
    expect(now.requirements.map((q) => q.title)).toEqual(['Vorfall melden (neu)']);
  });

  it('without re-derivation (flag off: nothing superseded) both requirements stay visible', async () => {
    await seedChainReq('Vorfall melden (alt)', ['el-old']);
    await seedChainReq('Vorfall melden (neu)', ['el-new']);

    const r = await forwardTrace(projectId);
    expect(r.norms[0].clauses[0].requirements).toHaveLength(2);
    expect((await backwardTrace(projectId, 'el-old')).requirements).toHaveLength(1);
  });
});
