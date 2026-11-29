/**
 * Requirement-Stage Routes Tests — THE-847 (Task 1: availability only)
 *
 * Run: cd packages/server && npx jest src/__tests__/requirementStage.routes.test.ts --verbose
 */
import express, { type Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';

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

jest.mock('../middleware/audit.middleware', () => ({
  createAuditEntry: jest.fn().mockResolvedValue(undefined),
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
