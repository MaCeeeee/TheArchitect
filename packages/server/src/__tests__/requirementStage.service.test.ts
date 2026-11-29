/**
 * Requirement-Stage service tests — THE-847 Task 5.
 * Run: cd packages/server && npx jest requirementStage.service
 */
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { CompliancePipelineState } from '../models/CompliancePipelineState';
import { SectionDerivation } from '../models/SectionDerivation';

const getPipelineNormMock = jest.fn();
jest.mock('../services/norm.service', () => ({
  getPipelineNorm: (...a: unknown[]) => getPipelineNormMock(...a),
}));

import { listStageSections, computeRequirementStageSummary } from '../services/requirementStage.service';

let mongod: MongoMemoryServer;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

const PROJECT_ID = new mongoose.Types.ObjectId().toString();
const USER_ID = new mongoose.Types.ObjectId();
const NORM = 'corpus:dsgvo';
const NORM_B = 'corpus:nis2';
const STATS = {
  clauses: 2,
  unreadableExtractions: 0,
  splitCount: 0,
  clausesWithoutRequirement: 1,
  implFreedomViolations: 0,
  unreadableSysReqs: 0,
};

function norm(id: string, sections: Array<{ id: string; content: string }>) {
  return {
    id,
    source: 'corpus',
    name: id,
    type: 'legislation',
    sections: sections.map((s) => ({ id: s.id, title: `T ${s.id}`, number: `Art. ${s.id}`, content: s.content, level: 1 })),
  };
}

beforeEach(() => {
  getPipelineNormMock.mockReset();
  getPipelineNormMock.mockImplementation(async (_p: string, ref: string) =>
    ref === NORM
      ? norm(NORM, [
          { id: 's1', content: 'The controller shall implement measures.' },
          { id: 's2', content: 'The processor shall notify the controller.' },
        ])
      : ref === NORM_B
        ? norm(NORM_B, [{ id: 'n1', content: 'Entities shall report incidents.' }])
        : null,
  );
});
afterEach(async () => {
  await ComplianceRequirement.deleteMany({});
  await SectionDerivation.deleteMany({});
  await CompliancePipelineState.deleteMany({});
});

async function makeReq(over: Record<string, unknown> = {}) {
  return ComplianceRequirement.create({
    projectId: PROJECT_ID,
    regulationId: new mongoose.Types.ObjectId(),
    normId: NORM,
    sectionEId: 's1',
    title: 'Requirement title',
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
}

async function makeDerivation(sectionEId: string, status: string, outcomes: Array<{ contentId: string; outcome: string }>, normId = NORM) {
  return SectionDerivation.create({
    projectId: PROJECT_ID,
    normId,
    sectionEId,
    status,
    stats: STATS,
    clauseOutcomes: outcomes,
    derivedBy: USER_ID,
    derivedAt: new Date(),
  });
}

const gate = (state: 'yes' | 'no' | 'unknown') => ({ state, setBy: 'system', setAt: new Date().toISOString(), reason: 'x' });

describe('listStageSections', () => {
  it('lists sections with clauseCount and null derivation', async () => {
    const out = await listStageSections(PROJECT_ID, NORM);
    expect(out).toHaveLength(2);
    expect(out![0]).toMatchObject({ eId: 's1', number: 'Art. s1', title: 'T s1', derivation: null });
    expect(out![0].clauseCount).toBeGreaterThan(0);
  });

  it('returns null when the norm is missing', async () => {
    expect(await listStageSections(PROJECT_ID, 'corpus:unknown')).toBeNull();
  });

  it('includes derivation with active requirementCount only', async () => {
    await makeDerivation('s1', 'confirmed', [{ contentId: 'a'.repeat(16), outcome: 'requirements' }]);
    await makeReq();
    await makeReq();
    await makeReq({ supersededAt: new Date() });
    await makeReq({ status: 'waived' });
    await makeReq({ sectionEId: 's2' });
    await makeReq({ chain: undefined }); // legacy requirement without chain
    const out = await listStageSections(PROJECT_ID, NORM);
    expect(out![0].derivation).toMatchObject({ status: 'confirmed', requirementCount: 2 });
    expect(typeof out![0].derivation!.derivedAt).toBe('string');
    expect(out![1].derivation).toBeNull();
  });

  it('exposes lastDecision and truncated (F2, F4)', async () => {
    const at = new Date('2026-11-01T10:00:00Z');
    const d = await makeDerivation('s1', 'preview_open', []);
    await SectionDerivation.updateOne(
      { _id: d._id },
      { $set: { truncated: true, lastDecision: { status: 'confirmed', at, by: USER_ID } } },
    );
    await makeDerivation('s2', 'preview_open', []);
    const out = await listStageSections(PROJECT_ID, NORM);
    expect(out![0].derivation).toMatchObject({
      truncated: true,
      lastDecision: { status: 'confirmed', at: at.toISOString() },
    });
    expect(out![1].derivation?.truncated).toBe(false);
    expect(out![1].derivation).not.toHaveProperty('lastDecision');
  });
});

describe('computeRequirementStageSummary', () => {
  it('counts covered/enforced/open per active system requirement', async () => {
    await makeReq({ gates: { covered: gate('yes'), enforced: gate('no'), attested: gate('unknown') } });
    await makeReq({ gates: { covered: gate('yes'), enforced: gate('yes'), attested: gate('unknown') } });
    await makeReq({ gates: { covered: gate('no'), enforced: gate('yes'), attested: gate('unknown') } });
    await makeReq({ linkedElementIds: ['el-1'] }); // no gates -> derived covered
    await makeReq(); // no gates, no links -> open
    await makeReq({ gates: { covered: gate('no'), enforced: gate('no'), attested: gate('unknown') } });
    const s = await computeRequirementStageSummary(PROJECT_ID, NORM);
    expect(s).toMatchObject({ activeRequirements: 6, covered: 3, enforced: 2, open: 2 });
  });

  it('excludes superseded and waived', async () => {
    await makeReq();
    await makeReq({ supersededAt: new Date() });
    await makeReq({ status: 'waived' });
    await makeReq({ chain: undefined }); // legacy requirement without chain
    const s = await computeRequirementStageSummary(PROJECT_ID, NORM);
    expect(s.activeRequirements).toBe(1);
  });

  it('counts clausesWithoutObligation only from decided runs', async () => {
    const nr = { contentId: 'b'.repeat(16), outcome: 'no_requirement' };
    await makeDerivation('s1', 'confirmed', [nr, nr, { contentId: 'c'.repeat(16), outcome: 'requirements' }]);
    await makeDerivation('s2', 'preview_open', [nr]);
    const s = await computeRequirementStageSummary(PROJECT_ID, NORM);
    expect(s.clausesWithoutObligation).toBe(2);
    expect(s.sectionsTotal).toBe(2);
    expect(s.sectionsNotDerived).toBe(0);
  });

  it('counts sections without a run as not derived', async () => {
    await makeDerivation('s1', 'confirmed', []);
    const s = await computeRequirementStageSummary(PROJECT_ID, NORM);
    expect(s).toMatchObject({ sectionsTotal: 2, sectionsNotDerived: 1 });
  });

  it('summary without normId aggregates all pipeline norms', async () => {
    const uploadId = new mongoose.Types.ObjectId();
    await CompliancePipelineState.collection.insertMany([
      { projectId: new mongoose.Types.ObjectId(PROJECT_ID), standardId: new mongoose.Types.ObjectId(), normId: NORM },
      { projectId: new mongoose.Types.ObjectId(PROJECT_ID), standardId: new mongoose.Types.ObjectId(), normId: NORM_B },
      { projectId: new mongoose.Types.ObjectId(PROJECT_ID), standardId: uploadId },
    ]);
    getPipelineNormMock.mockImplementation(async (_p: string, ref: string) =>
      ref === NORM
        ? norm(NORM, [{ id: 's1', content: 'The controller shall act.' }, { id: 's2', content: 'The processor shall act.' }])
        : ref === NORM_B
          ? norm(NORM_B, [{ id: 'n1', content: 'Entities shall report.' }])
          : ref === `upload:${uploadId}`
            ? norm(ref, [{ id: 'u1', content: 'Users shall comply.' }])
            : null,
    );
    await makeReq();
    await makeReq({ normId: NORM_B, sectionEId: 'n1' });
    await makeReq({ normId: 'corpus:other' });
    await makeDerivation('n1', 'confirmed', [], NORM_B);
    const s = await computeRequirementStageSummary(PROJECT_ID);
    expect(s).toMatchObject({ activeRequirements: 2, sectionsTotal: 4, sectionsNotDerived: 3 });
  });

  it('does not double count when several pipeline states resolve to the same norm', async () => {
    const projectOid = new mongoose.Types.ObjectId(PROJECT_ID);
    const uploadId = new mongoose.Types.ObjectId();
    getPipelineNormMock.mockImplementation(async (_p: string, ref: string) =>
      ref === NORM
        ? norm(NORM, [{ id: 's1', content: 'The controller shall act.' }, { id: 's2', content: 'The processor shall act.' }])
        : ref === `upload:${uploadId}`
          ? norm(ref, [{ id: 'u1', content: 'Users shall comply.' }])
          : null,
    );
    await makeReq();
    await makeReq({ normId: `upload:${uploadId}`, sectionEId: 'u1' });
    const single = [
      { projectId: projectOid, standardId: new mongoose.Types.ObjectId(), normId: NORM },
      { projectId: projectOid, standardId: uploadId },
    ];
    await CompliancePipelineState.collection.insertMany(single);
    const before = await computeRequirementStageSummary(PROJECT_ID);
    // Second state whose normId canonicalises to the same upload norm as the legacy state above.
    await CompliancePipelineState.collection.insertOne({
      projectId: projectOid,
      standardId: new mongoose.Types.ObjectId(),
      normId: `upload:${uploadId}`,
    });
    const after = await computeRequirementStageSummary(PROJECT_ID);
    expect(before).toMatchObject({ activeRequirements: 2, sectionsTotal: 3 });
    expect(after).toEqual(before);
  });
});
