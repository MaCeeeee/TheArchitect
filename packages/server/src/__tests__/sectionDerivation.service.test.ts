/**
 * SectionDerivation service tests — THE-847 Task 4.
 * Run: cd packages/server && npx jest sectionDerivation
 */
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { SectionDerivation } from '../models/SectionDerivation';

const markDerivedMock = jest.fn().mockResolvedValue(null);
jest.mock('../services/activeRequirement', () => ({
  ...jest.requireActual('../services/activeRequirement'),
  markRequirementsDerived: (...args: unknown[]) => markDerivedMock(...args),
}));

import {
  recordPreview,
  recordConfirm,
  recordDecision,
  SectionDerivationStateError,
  UnreadableClausesError,
} from '../services/sectionDerivation.service';

let mongod: MongoMemoryServer;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
afterEach(async () => {
  await ComplianceRequirement.deleteMany({});
  await SectionDerivation.deleteMany({});
  markDerivedMock.mockClear();
});

const PROJECT_ID = new mongoose.Types.ObjectId().toString();
const USER_ID = new mongoose.Types.ObjectId().toString();
const NORM = 'corpus:dsgvo';
const SECTION = 'dsgvo:art-32';
const STATS = {
  clauses: 3,
  unreadableExtractions: 0,
  splitCount: 0,
  clausesWithoutRequirement: 1,
  implFreedomViolations: 0,
  unreadableSysReqs: 0,
};
const OUTCOMES = [{ contentId: 'a'.repeat(16), outcome: 'requirements' as const }];

async function makeReq(
  title: string,
  over: Record<string, unknown> = {},
  createdAt?: Date,
) {
  const doc = await ComplianceRequirement.create({
    projectId: PROJECT_ID,
    regulationId: new mongoose.Types.ObjectId(),
    normId: NORM,
    sectionEId: SECTION,
    title,
    description: 'A description of the obligation',
    priority: 'must',
    createdBy: 'chain',
    chain: {
      clauseContentId: 'a'.repeat(16),
      stakeholderRequirementIds: [new mongoose.Types.ObjectId()],
      systemRequirementId: new mongoose.Types.ObjectId(),
    },
    ...over,
  });
  if (createdAt) {
    await ComplianceRequirement.collection.updateOne({ _id: doc._id }, { $set: { createdAt } });
  }
  return doc;
}

const OLD = new Date(Date.now() - 60_000);
const preview = (over: Partial<Parameters<typeof recordPreview>[0]> = {}) =>
  recordPreview({
    projectId: PROJECT_ID,
    normId: NORM,
    sectionEId: SECTION,
    userId: USER_ID,
    stats: STATS,
    clauseOutcomes: OUTCOMES,
    truncated: false,
    ...over,
  });
const confirm = (ids: string[]) =>
  recordConfirm({
    projectId: PROJECT_ID,
    normId: NORM,
    sectionEId: SECTION,
    userId: USER_ID,
    requirementIds: ids,
  });
const isSuperseded = async (id: unknown) =>
  !!(await ComplianceRequirement.findById(id).lean())?.supersededAt;

describe('recordPreview', () => {
  it('recordPreview creates preview_open and keeps prior requirementIds', async () => {
    const a = await makeReq('Anforderung A', {}, OLD);
    await preview();
    await confirm([String(a._id)]);
    await preview();

    const docs = await SectionDerivation.find({});
    expect(docs).toHaveLength(1);
    expect(docs[0].status).toBe('preview_open');
    expect(docs[0].stats).toEqual(STATS);
    expect(docs[0].clauseOutcomes).toHaveLength(1);
    expect(docs[0].requirementIds.map(String)).toEqual([String(a._id)]);
  });
});

describe('recordConfirm', () => {
  it('recordConfirm supersedes only requirements not re-confirmed', async () => {
    const a = await makeReq('Anforderung A', {}, OLD);
    const b = await makeReq('Anforderung B', {}, OLD);
    const c = await makeReq('Anforderung C', {}, OLD);
    await preview();
    const d = await makeReq('Anforderung D'); // neu nach der Vorschau

    const res = await confirm([String(a._id), String(d._id)]);

    expect(res).toEqual({ supersededCount: 2 });
    expect(await isSuperseded(a._id)).toBe(false);
    expect(await isSuperseded(d._id)).toBe(false);
    expect(await isSuperseded(b._id)).toBe(true);
    expect(await isSuperseded(c._id)).toBe(true);
    const deriv = await SectionDerivation.findOne({});
    expect(deriv?.status).toBe('confirmed');
    expect(deriv?.confirmedAt).toBeInstanceOf(Date);
  });

  it('recordConfirm ignores waived and other sections', async () => {
    const waived = await makeReq('Verworfene Anforderung', { status: 'waived' }, OLD);
    const other = await makeReq('Andere Sektion', { sectionEId: 'dsgvo:art-33' }, OLD);
    const legacy = await makeReq('Ohne Kette', { chain: undefined, createdBy: 'human' }, OLD);
    await preview();

    const res = await confirm([]);

    expect(await isSuperseded(other._id)).toBe(false);
    expect(await isSuperseded(legacy._id)).toBe(false);
    expect(await isSuperseded(waived._id)).toBe(false);
    expect(res.supersededCount).toBe(0);
  });

  it('two confirm chunks after one preview do not supersede each other', async () => {
    const stale = await makeReq('Veraltete Anforderung', {}, OLD);
    await preview();
    const x1 = await makeReq('Chunk eins Anforderung');
    const y1 = await makeReq('Chunk zwei Anforderung');

    await confirm([String(x1._id)]);
    const second = await confirm([String(y1._id)]);

    expect(second.supersededCount).toBe(0);
    expect(await isSuperseded(x1._id)).toBe(false);
    expect(await isSuperseded(y1._id)).toBe(false);
    expect(await isSuperseded(stale._id)).toBe(true);
    const deriv = await SectionDerivation.findOne({});
    expect(deriv?.requirementIds.map(String).sort()).toEqual(
      [String(x1._id), String(y1._id)].sort(),
    );
  });

  it('a pre-existing doc re-confirmed in chunk 1 is not superseded by chunk 2', async () => {
    const a = await makeReq('Anforderung A', {}, OLD);
    await preview();
    const y = await makeReq('Chunk zwei Anforderung');

    await confirm([String(a._id)]);
    const second = await confirm([String(y._id)]);

    expect(second.supersededCount).toBe(0);
    expect(await isSuperseded(a._id)).toBe(false);
    expect(await isSuperseded(y._id)).toBe(false);
  });

  it('two chunks with no prior preview do not supersede each other', async () => {
    const x = await makeReq('Chunk eins Anforderung');

    await confirm([String(x._id)]);
    const y = await makeReq('Chunk zwei Anforderung');
    const second = await confirm([String(y._id)]);

    expect(second.supersededCount).toBe(0);
    expect(await isSuperseded(x._id)).toBe(false);
    expect(await isSuperseded(y._id)).toBe(false);
  });

  it('recordConfirm calls markRequirementsDerived(projectId, normId)', async () => {
    await preview();
    await confirm([]);
    expect(markDerivedMock).toHaveBeenCalledWith(PROJECT_ID, NORM);
  });
});

describe('recordDecision', () => {
  const decide = (decision: 'no_obligation' | 'all_rejected') =>
    recordDecision({
      projectId: PROJECT_ID,
      normId: NORM,
      sectionEId: SECTION,
      userId: USER_ID,
      decision,
    });

  it('recordDecision rejects when not preview_open', async () => {
    await expect(decide('no_obligation')).rejects.toBeInstanceOf(SectionDerivationStateError);
    await preview();
    await confirm([]);
    await expect(decide('all_rejected')).rejects.toMatchObject({ status: 'confirmed' });
  });

  it('recordDecision maps decisions to statuses', async () => {
    await preview();
    const { derivation: doc } = await decide('no_obligation');
    expect(doc.status).toBe('no_obligation_confirmed');
    expect(String(doc.decidedBy)).toBe(USER_ID);
  });

  // F2 (a): die menschliche Entscheidung überlebt einen erneuten Vorschau-Lauf.
  it('recordConfirm sets lastDecision and a re-derive keeps it', async () => {
    await preview();
    await confirm([]);
    const confirmed = await SectionDerivation.findOne({}).lean();
    expect(confirmed?.lastDecision?.status).toBe('confirmed');
    expect(String(confirmed?.lastDecision?.by)).toBe(USER_ID);
    expect(confirmed?.lastDecision?.at).toBeInstanceOf(Date);

    await preview();
    const reDerived = await SectionDerivation.findOne({}).lean();
    expect(reDerived?.status).toBe('preview_open');
    expect(reDerived?.lastDecision?.status).toBe('confirmed');
  });

  it('no_obligation sets lastDecision', async () => {
    await preview();
    await decide('no_obligation');
    await preview();
    const doc = await SectionDerivation.findOne({}).lean();
    expect(doc?.lastDecision?.status).toBe('no_obligation_confirmed');
  });

  // F2 (b): keine Pflicht ersetzt die noch aktiven Ketten-Anforderungen des Abschnitts.
  it('no_obligation supersedes active chain requirements of the section only', async () => {
    const a = await makeReq('Anforderung A', {}, OLD);
    const waived = await makeReq('Verworfene Anforderung', { status: 'waived' }, OLD);
    const other = await makeReq('Andere Sektion', { sectionEId: 'dsgvo:art-33' }, OLD);
    const legacy = await makeReq('Ohne Kette', { chain: undefined, createdBy: 'human' }, OLD);
    await preview();
    await confirm([String(a._id)]);
    await preview();

    const res = await decide('no_obligation');

    expect(res.supersededCount).toBe(1);
    expect(res.derivation.status).toBe('no_obligation_confirmed');
    expect(res.derivation.requirementIds).toEqual([]);
    expect(await isSuperseded(a._id)).toBe(true);
    expect(await isSuperseded(waived._id)).toBe(false);
    expect(await isSuperseded(other._id)).toBe(false);
    expect(await isSuperseded(legacy._id)).toBe(false);
  });

  // F2 (c): Verwerfen betrifft nur den neuen Vorschlag.
  it('all_rejected after a confirm restores the earlier decision and keeps requirements active', async () => {
    const a = await makeReq('Anforderung A', {}, OLD);
    await preview();
    await confirm([String(a._id)]);
    const confirmedAt = (await SectionDerivation.findOne({}).lean())?.confirmedAt;
    await preview();

    const res = await decide('all_rejected');

    expect(res.derivation.status).toBe('confirmed');
    expect(res.supersededCount).toBe(0);
    expect(res.derivation.confirmedAt?.getTime()).toBe(confirmedAt?.getTime());
    expect(res.derivation.lastDecision?.status).toBe('confirmed');
    expect(await isSuperseded(a._id)).toBe(false);
  });

  it('all_rejected without an earlier decision stays all_rejected', async () => {
    await preview();
    const res = await decide('all_rejected');
    expect(res.derivation.status).toBe('all_rejected');
    expect(res.derivation.lastDecision).toBeUndefined();
  });

  // F3: "keine Pflicht" nur, wenn jede Klausel lesbar war (A4).
  it('no_obligation is refused when a clause was unreadable', async () => {
    await preview({
      clauseOutcomes: [
        { contentId: 'a'.repeat(16), outcome: 'no_requirement' },
        { contentId: 'b'.repeat(16), outcome: 'unreadable' },
      ],
    });
    await expect(decide('no_obligation')).rejects.toMatchObject({
      name: 'UnreadableClausesError',
      count: 1,
    });
    expect((await SectionDerivation.findOne({}).lean())?.status).toBe('preview_open');
  });

  it('no_obligation is refused when system requirements were unreadable', async () => {
    await preview({ stats: { ...STATS, unreadableSysReqs: 2 } });
    const err = await decide('no_obligation').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnreadableClausesError);
    expect((err as UnreadableClausesError).count).toBe(2);
  });

  it('all_rejected is still allowed with unreadable clauses', async () => {
    await preview({ stats: { ...STATS, unreadableSysReqs: 1 } });
    const res = await decide('all_rejected');
    expect(res.derivation.status).toBe('all_rejected');
  });
});

describe('recordPreview truncated (F4)', () => {
  it('stores the truncated flag and overwrites it on the next run', async () => {
    await preview({ truncated: true });
    expect((await SectionDerivation.findOne({}).lean())?.truncated).toBe(true);
    await preview({ truncated: false });
    expect((await SectionDerivation.findOne({}).lean())?.truncated).toBe(false);
  });
});
