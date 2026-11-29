/**
 * Requirement-Stage Routes Tests — THE-847 (availability, decision)
 *
 * Run: cd packages/server && npx jest src/__tests__/requirementStage.routes.test.ts --verbose
 */
import express, { type Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { SectionDerivation } from '../models/SectionDerivation';

// ─── Middleware stubs ─────────────────────────────────────────
jest.mock('../middleware/auth.middleware', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = { _id: new mongoose.Types.ObjectId('507f191e810c19729de860ea') };
    next();
  },
}));

jest.mock('../middleware/projectAccess.middleware', () => ({
  requireProjectAccess: () => (_req: any, _res: any, next: any) => next(),
}));

const auditEntrySpy = jest.fn().mockResolvedValue(undefined);
jest.mock('../middleware/audit.middleware', () => ({
  createAuditEntry: (...args: unknown[]) => auditEntrySpy(...args),
  audit: () => (_req: any, _res: any, next: any) => next(),
}));

const getPipelineNormMock = jest.fn();
jest.mock('../services/norm.service', () => ({
  getPipelineNorm: (...a: unknown[]) => getPipelineNormMock(...a),
}));

// Import AFTER mocks
import requirementStageRoutes from '../routes/requirementStage.routes';

const PROJECT_ID = '507f1f77bcf86cd799439011';

function buildApp(): Express {
  const app = express();
  app.use(express.json());
  app.use('/api/projects', requirementStageRoutes);
  return app;
}

describe('GET /:projectId/requirement-stage/availability', () => {
  afterEach(() => {
    delete process.env.PIPELINE_REQ_STAGE;
  });

  it('availability reports enabled=false when PIPELINE_REQ_STAGE is unset', async () => {
    delete process.env.PIPELINE_REQ_STAGE;
    const res = await request(buildApp()).get(
      `/api/projects/${PROJECT_ID}/requirement-stage/availability`,
    );
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ enabled: false });
  });

  it('availability reports enabled=true when PIPELINE_REQ_STAGE=true', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    const res = await request(buildApp()).get(
      `/api/projects/${PROJECT_ID}/requirement-stage/availability`,
    );
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ enabled: true });
  });
});

describe('POST /:projectId/requirement-stage/sections/decision', () => {
  let mongod: MongoMemoryServer;
  const NORM = 'corpus:dsgvo';
  const SECTION = 'dsgvo:art-32';
  const url = `/api/projects/${PROJECT_ID}/requirement-stage/sections/decision`;
  const body = { normId: NORM, sectionEId: SECTION, decision: 'no_obligation' };

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });
  beforeEach(() => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    auditEntrySpy.mockClear();
  });
  afterEach(async () => {
    delete process.env.PIPELINE_REQ_STAGE;
    await SectionDerivation.deleteMany({});
  });

  async function seedPreview(statsOver: Record<string, number> = {}, clauseOutcomes: unknown[] = []) {
    await SectionDerivation.create({
      projectId: new mongoose.Types.ObjectId(PROJECT_ID),
      normId: NORM,
      sectionEId: SECTION,
      status: 'preview_open',
      engine: 'chain',
      stats: {
        clauses: 1,
        unreadableExtractions: 0,
        splitCount: 0,
        clausesWithoutRequirement: 1,
        implFreedomViolations: 0,
        unreadableSysReqs: 0,
        ...statsOver,
      },
      clauseOutcomes,
      derivedBy: new mongoose.Types.ObjectId(),
      derivedAt: new Date(),
    });
  }

  it('decision returns 409 when no preview exists', async () => {
    const res = await request(buildApp()).post(url).send(body);
    expect(res.status).toBe(409);
    expect(res.body.currentStatus).toBe('none');
    expect(auditEntrySpy).not.toHaveBeenCalled();
  });

  it('decision writes audit entry', async () => {
    await seedPreview();
    const res = await request(buildApp()).post(url).send(body);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ status: 'no_obligation_confirmed' });
    expect(auditEntrySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'requirement_stage.decision',
        entityType: 'SectionDerivation',
        riskLevel: 'medium',
        projectId: PROJECT_ID,
        after: expect.objectContaining({ decision: 'no_obligation', supersededCount: 0 }),
      }),
    );
  });

  it('no_obligation returns 409 unreadable_clauses when clauses were unreadable (F3)', async () => {
    await seedPreview({ unreadableSysReqs: 1 }, [{ contentId: 'a'.repeat(16), outcome: 'unreadable' }]);
    const res = await request(buildApp()).post(url).send(body);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ success: false, error: 'unreadable_clauses', count: 2 });
    expect(auditEntrySpy).not.toHaveBeenCalled();
    expect((await SectionDerivation.findOne({}).lean())?.status).toBe('preview_open');
  });

  it('decision 404 when flag off', async () => {
    delete process.env.PIPELINE_REQ_STAGE;
    const res = await request(buildApp()).post(url).send(body);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'requirement stage disabled' });
  });
});

describe('GET /:projectId/requirement-stage/sections and /summary', () => {
  let mongod: MongoMemoryServer;
  const sectionsUrl = `/api/projects/${PROJECT_ID}/requirement-stage/sections`;
  const summaryUrl = `/api/projects/${PROJECT_ID}/requirement-stage/summary`;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });
  beforeEach(() => {
    getPipelineNormMock.mockReset();
  });
  afterEach(() => {
    delete process.env.PIPELINE_REQ_STAGE;
  });

  it('sections 404 when flag off', async () => {
    const res = await request(buildApp()).get(`${sectionsUrl}?normId=corpus:dsgvo`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'requirement stage disabled' });
  });

  it('summary 404 when flag off', async () => {
    const res = await request(buildApp()).get(summaryUrl);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'requirement stage disabled' });
  });

  it('sections 400 without normId', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    const res = await request(buildApp()).get(sectionsUrl);
    expect(res.status).toBe(400);
  });

  it('sections 404 when norm not found', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    getPipelineNormMock.mockResolvedValue(null);
    const res = await request(buildApp()).get(`${sectionsUrl}?normId=corpus:nope`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'norm not found' });
  });

  it('sections 200 returns section list', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    getPipelineNormMock.mockResolvedValue({
      id: 'corpus:dsgvo',
      source: 'corpus',
      name: 'DSGVO',
      type: 'legislation',
      sections: [{ id: 's1', title: 'Security', number: 'Art. 32', content: 'The controller shall act.', level: 1 }],
    });
    const res = await request(buildApp()).get(`${sectionsUrl}?normId=corpus:dsgvo`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ eId: 's1', number: 'Art. 32', derivation: null });
  });

  it('summary 200 shape', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    const res = await request(buildApp()).get(summaryUrl);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({
      activeRequirements: 0,
      covered: 0,
      enforced: 0,
      open: 0,
      clausesWithoutObligation: 0,
      sectionsNotDerived: 0,
      sectionsTotal: 0,
    });
  });
});
