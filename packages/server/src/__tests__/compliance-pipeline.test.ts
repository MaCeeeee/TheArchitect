// packages/server/src/__tests__/compliance-pipeline.test.ts
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { CompliancePipelineState } from '../models/CompliancePipelineState';
import { Standard } from '../models/Standard';
import { StandardMapping } from '../models/StandardMapping';
import {
  getOrCreatePipelineState,
  recomputeStage,
  refreshMappingStats,
  refreshPolicyStats,
  getPipelineStatus,
  getPortfolioOverview,
} from '../services/compliance-pipeline.service';
import { validateConfidence } from '../services/ai.service';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { markRequirementsDerived, toPipelineRef } from '../services/activeRequirement';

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
  await CompliancePipelineState.deleteMany({});
  await Standard.deleteMany({});
  await StandardMapping.deleteMany({});
});

const PROJECT_ID = new mongoose.Types.ObjectId().toString();
const STANDARD_ID = new mongoose.Types.ObjectId().toString();
const USER_ID = new mongoose.Types.ObjectId().toString();

describe('getOrCreatePipelineState', () => {
  it('creates a new state if none exists', async () => {
    const state = await getOrCreatePipelineState(PROJECT_ID, STANDARD_ID);
    expect(state.stage).toBe('uploaded');
    expect(state.mappingStats.total).toBe(0);
    expect(state.policyStats.generated).toBe(0);
  });

  it('returns existing state on second call', async () => {
    const first = await getOrCreatePipelineState(PROJECT_ID, STANDARD_ID);
    const second = await getOrCreatePipelineState(PROJECT_ID, STANDARD_ID);
    expect(String(first._id)).toBe(String(second._id));
  });
});

describe('CompliancePipelineState stage enum', () => {
  it('accepts stage requirements_derived on save', async () => {
    await expect(
      CompliancePipelineState.create({
        projectId: PROJECT_ID,
        standardId: STANDARD_ID,
        stage: 'requirements_derived',
      }),
    ).resolves.toBeDefined();
  });
});

describe('refreshMappingStats', () => {
  it('throws when standard not found', async () => {
    await expect(refreshMappingStats(PROJECT_ID, STANDARD_ID))
      .rejects.toThrow('Standard not found');
  });

  it('computes stats from mappings and advances stage', async () => {
    // Create a standard with 3 sections
    const standard = await Standard.create({
      projectId: PROJECT_ID,
      name: 'Test Standard',
      type: 'custom',
      uploadedBy: USER_ID,
      sections: [
        { number: '1.1', title: 'Section A', content: 'a', level: 1 },
        { number: '1.2', title: 'Section B', content: 'b', level: 1 },
        { number: '1.3', title: 'Section C', content: 'c', level: 1 },
      ],
    });

    const sectionIds = standard.sections.map((s: any) => s.id);

    // Create one compliant mapping for section A
    await StandardMapping.create({
      projectId: PROJECT_ID,
      standardId: String(standard._id),
      sectionId: sectionIds[0],
      elementId: new mongoose.Types.ObjectId().toString(),
      status: 'compliant',
      source: 'manual',
      createdBy: USER_ID,
    });

    const state = await refreshMappingStats(PROJECT_ID, String(standard._id));
    expect(state.mappingStats.compliant).toBe(1);
    expect(state.mappingStats.unmapped).toBe(2);
    expect(state.stage).toBe('mapped'); // advanced from 'uploaded'
  });
});

describe('refreshPolicyStats', () => {
  it('returns zero stats (Policy.standardId not yet implemented)', async () => {
    const state = await refreshPolicyStats(PROJECT_ID, STANDARD_ID);
    expect(state.policyStats.generated).toBe(0);
    expect(state.policyStats.approved).toBe(0);
  });
});

describe('getPipelineStatus', () => {
  it('returns all states for a project', async () => {
    await getOrCreatePipelineState(PROJECT_ID, STANDARD_ID);
    await getOrCreatePipelineState(PROJECT_ID, new mongoose.Types.ObjectId().toString());
    const states = await getPipelineStatus(PROJECT_ID);
    expect(states).toHaveLength(2);
  });

  it('heals all-zero stats from pre-THE-389 data on read', async () => {
    // Mapping written directly (as legacy code did) — pipeline state still zeros
    const standard = await Standard.create({
      projectId: PROJECT_ID,
      name: 'Legacy Standard',
      type: 'custom',
      uploadedBy: USER_ID,
      sections: [
        { number: '1', title: 'A', content: 'a', level: 1 },
        { number: '2', title: 'B', content: 'b', level: 1 },
      ],
    });
    const standardId = String(standard._id);
    await getOrCreatePipelineState(PROJECT_ID, standardId);
    await StandardMapping.create({
      projectId: PROJECT_ID,
      standardId,
      sectionId: standard.sections[0].id,
      elementId: new mongoose.Types.ObjectId().toString(),
      status: 'partial',
      source: 'manual',
      createdBy: USER_ID,
    });

    const states = await getPipelineStatus(PROJECT_ID);
    const healed = states.find((s) => String(s.standardId) === standardId);
    expect(healed?.mappingStats.total).toBe(2);
    expect(healed?.mappingStats.partial).toBe(1);
    expect(healed?.stage).toBe('mapped');
  });
});

describe('getPortfolioOverview', () => {
  it('computes maturity levels correctly', async () => {
    const standard = await Standard.create({
      projectId: PROJECT_ID,
      name: 'ISO 21434',
      type: 'iso',
      version: '2021',
      uploadedBy: USER_ID,
      sections: [
        { number: '1', title: 'A', content: 'a', level: 1 },
        { number: '2', title: 'B', content: 'b', level: 1 },
      ],
    });
    await getOrCreatePipelineState(PROJECT_ID, String(standard._id));

    const overview = await getPortfolioOverview(PROJECT_ID);
    expect(overview.totalStandards).toBe(1);
    expect(overview.trackedStandards).toBe(1);
    expect(overview.portfolio[0].maturityLevel).toBe(1); // 0% coverage
    expect(overview.portfolio[0].standardName).toBe('ISO 21434');
  });
});

describe('validateConfidence', () => {
  const elements = [
    { id: 'el1', layer: 'application', type: 'application_component' },
    { id: 'el2', layer: 'technology', type: 'node' },
  ];

  it('returns original confidence for coverage gaps', () => {
    const result = validateConfidence({ elementId: '__COVERAGE_GAP__', confidence: 0.8 }, elements);
    expect(result).toBe(0.8);
  });

  it('reduces confidence on layer mismatch', () => {
    const result = validateConfidence(
      { elementId: 'el1', layer: 'technology', confidence: 1.0 },
      elements
    );
    expect(result).toBe(0.7); // 1.0 * 0.7
  });

  it('reduces confidence on type mismatch', () => {
    const result = validateConfidence(
      { elementId: 'el1', elementType: 'node', confidence: 1.0 },
      elements
    );
    expect(result).toBe(0.8); // 1.0 * 0.8
  });

  it('compounds layer + type mismatch penalties', () => {
    const result = validateConfidence(
      { elementId: 'el1', layer: 'technology', elementType: 'node', confidence: 1.0 },
      elements
    );
    expect(result).toBe(0.56); // 1.0 * 0.7 * 0.8
  });
});


describe('THE-847: requirements_derived stage', () => {
  const OID = () => new mongoose.Types.ObjectId();

  async function makeChainReq(normId: string, extra: Record<string, unknown> = {}) {
    return ComplianceRequirement.create({
      projectId: PROJECT_ID,
      normId,
      regulationId: OID(),
      sourceParagraph: '4.1',
      title: 'Chain requirement',
      description: 'Derived from clause',
      priority: 'must',
      createdBy: 'chain',
      chain: {
        clauseContentId: 'a'.repeat(16),
        stakeholderRequirementIds: [OID()],
        systemRequirementId: OID(),
      },
      ...extra,
    });
  }

  beforeEach(() => {
    process.env.PIPELINE_REQ_STAGE = 'true';
  });

  afterEach(async () => {
    delete process.env.PIPELINE_REQ_STAGE;
    await ComplianceRequirement.deleteMany({});
  });

  it('toPipelineRef strips upload prefix and keeps corpus refs', () => {
    expect(toPipelineRef('upload:abc123')).toBe('abc123');
    expect(toPipelineRef('corpus:eu-ai-act')).toBe('corpus:eu-ai-act');
    expect(toPipelineRef('abc123')).toBe('abc123');
  });

  it('getOrCreatePipelineState accepts upload: refs without CastError', async () => {
    const state = await getOrCreatePipelineState(PROJECT_ID, `upload:${STANDARD_ID}`);
    expect(String(state.standardId)).toBe(STANDARD_ID);
  });

  it('markRequirementsDerived returns null and writes nothing when flag off', async () => {
    delete process.env.PIPELINE_REQ_STAGE;
    await makeChainReq(`upload:${STANDARD_ID}`);
    const result = await markRequirementsDerived(PROJECT_ID, `upload:${STANDARD_ID}`);
    expect(result).toBeNull();
    expect(await CompliancePipelineState.countDocuments({})).toBe(0);
  });

  it('markRequirementsDerived advances uploaded upload-standard to requirements_derived', async () => {
    await getOrCreatePipelineState(PROJECT_ID, STANDARD_ID);
    await makeChainReq(`upload:${STANDARD_ID}`);
    const result = await markRequirementsDerived(PROJECT_ID, `upload:${STANDARD_ID}`);
    expect(result?.stage).toBe('requirements_derived');
    const persisted = await CompliancePipelineState.findOne({ projectId: PROJECT_ID, standardId: STANDARD_ID });
    expect(persisted?.stage).toBe('requirements_derived');
  });

  it('markRequirementsDerived advances corpus norm by normId', async () => {
    await getOrCreatePipelineState(PROJECT_ID, 'corpus:eu-ai-act');
    await makeChainReq('corpus:eu-ai-act');
    const result = await markRequirementsDerived(PROJECT_ID, 'corpus:eu-ai-act');
    expect(result?.stage).toBe('requirements_derived');
    expect(result?.normId).toBe('corpus:eu-ai-act');
  });

  it('markRequirementsDerived never moves mapped back', async () => {
    const state = await getOrCreatePipelineState(PROJECT_ID, STANDARD_ID);
    state.stage = 'mapped';
    await state.save();
    await makeChainReq(`upload:${STANDARD_ID}`);
    const result = await markRequirementsDerived(PROJECT_ID, `upload:${STANDARD_ID}`);
    expect(result?.stage).toBe('mapped');
  });

  it('superseded-only section does not advance stage', async () => {
    await getOrCreatePipelineState(PROJECT_ID, STANDARD_ID);
    await makeChainReq(`upload:${STANDARD_ID}`, { supersededAt: new Date() });
    await makeChainReq(`upload:${STANDARD_ID}`, { status: 'waived' });
    const result = await markRequirementsDerived(PROJECT_ID, `upload:${STANDARD_ID}`);
    expect(result?.stage).toBe('uploaded');
  });

  // F6: Bestätigen im Modal darf keine Norm still in die Pipeline aufnehmen.
  it('markRequirementsDerived creates no pipeline state for a norm outside the pipeline', async () => {
    await makeChainReq(`upload:${STANDARD_ID}`);
    await makeChainReq('corpus:eu-ai-act');
    expect(await markRequirementsDerived(PROJECT_ID, `upload:${STANDARD_ID}`)).toBeNull();
    expect(await markRequirementsDerived(PROJECT_ID, 'corpus:eu-ai-act')).toBeNull();
    expect(await CompliancePipelineState.countDocuments({})).toBe(0);
  });

  it('recomputeStage ignores chain requirements while flag is off', async () => {
    delete process.env.PIPELINE_REQ_STAGE;
    const state = await getOrCreatePipelineState(PROJECT_ID, STANDARD_ID);
    recomputeStage(state, { hasChainRequirements: true });
    expect(state.stage).toBe('uploaded');
  });
});
