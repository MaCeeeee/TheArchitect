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

  async function seedPreview() {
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
      },
      clauseOutcomes: [],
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
      }),
    );
  });

  it('decision 404 when flag off', async () => {
    delete process.env.PIPELINE_REQ_STAGE;
    const res = await request(buildApp()).post(url).send(body);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'requirement stage disabled' });
  });
});
