/**
 * Requirements Routes — THE-847 Requirements-Stufe (SectionDerivation).
 * Run: cd packages/server && npx jest requirements.routes.stage
 */
import express, { type Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { SectionDerivation } from '../models/SectionDerivation';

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

const STATS = {
  clauses: 2,
  unreadableExtractions: 0,
  splitCount: 0,
  clausesWithoutRequirement: 1,
  implFreedomViolations: 0,
  unreadableSysReqs: 0,
};
const OUTCOMES = [
  { contentId: 'a'.repeat(16), path: '(1)', outcome: 'requirements' },
  { contentId: 'b'.repeat(16), path: '(2)', outcome: 'no_requirement' },
];
const chainPreviewMock = jest.fn();
jest.mock('../services/chainGenerate.service', () => ({
  chainPreview: (...args: unknown[]) => chainPreviewMock(...args),
  persistChainItem: jest.fn(),
}));

const getPipelineNormMock = jest.fn();
jest.mock('../services/norm.service', () => ({
  ...jest.requireActual('../services/norm.service'),
  getPipelineNorm: (...args: unknown[]) => getPipelineNormMock(...args),
}));

jest.mock('../services/governedRetrieval.service', () => ({
  resolveGovernedRegulations: jest.fn().mockResolvedValue([{}]),
  tracedResolveGovernedRegulations: jest.fn().mockResolvedValue({ contextTraceId: undefined }),
}));

jest.mock('../services/activeRequirement', () => ({
  ...jest.requireActual('../services/activeRequirement'),
  markRequirementsDerived: jest.fn().mockResolvedValue(null),
}));

import requirementsRoutes from '../routes/requirements.routes';

const PROJECT_ID = '507f1f77bcf86cd799439011';
const NORM = 'upload:507f1f77bcf86cd799439022';
const SECTION = 'sec-1';

function buildApp(): Express {
  const app = express();
  app.use(express.json());
  app.use('/api/projects', requirementsRoutes);
  return app;
}

const generateBody = { normId: NORM, sectionEId: SECTION };
const confirmBody = {
  normId: NORM,
  sectionEId: SECTION,
  sourceParagraph: 'a'.repeat(40),
  requirements: [
    {
      title: 'Zugriff protokollieren',
      description: 'Der Zugriff auf personenbezogene Daten muss protokolliert werden.',
      priority: 'must',
      linkedElementIds: [],
    },
  ],
};

describe('Requirements Routes — requirement stage', () => {
  let mongod: MongoMemoryServer;
  let app: Express;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await SectionDerivation.ensureIndexes();
    await ComplianceRequirement.ensureIndexes();
    app = buildApp();
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });
  beforeEach(() => {
    chainPreviewMock.mockResolvedValue({ candidates: [], stats: STATS, clauseOutcomes: OUTCOMES });
    getPipelineNormMock.mockResolvedValue({
      source: 'upload',
      name: 'Test Norm',
      sections: [
        { id: SECTION, number: '1', title: 'Abschnitt', content: 'Der Betreiber muss Zugriffe protokollieren.' },
      ],
    });
  });
  afterEach(async () => {
    delete process.env.PIPELINE_REQ_STAGE;
    await SectionDerivation.deleteMany({});
    await ComplianceRequirement.deleteMany({});
    chainPreviewMock.mockReset();
    getPipelineNormMock.mockReset();
  });

  it('flag off: generate with normId+sectionEId writes no SectionDerivation', async () => {
    const res = await request(app)
      .post(`/api/projects/${PROJECT_ID}/requirements/generate`)
      .send(generateBody);
    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty('clauseOutcomes');
    expect(await SectionDerivation.countDocuments({})).toBe(0);
  });

  it('flag on: generate writes preview_open with stats and clauseOutcomes', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    const res = await request(app)
      .post(`/api/projects/${PROJECT_ID}/requirements/generate`)
      .send(generateBody);
    expect(res.status).toBe(200);
    expect(res.body.data.clauseOutcomes).toEqual(OUTCOMES);
    const doc = await SectionDerivation.findOne({}).lean();
    expect(doc?.status).toBe('preview_open');
    expect(doc?.normId).toBe(NORM);
    expect(doc?.sectionEId).toBe(SECTION);
    expect(doc?.stats).toEqual(STATS);
    expect(doc?.clauseOutcomes).toEqual(OUTCOMES);
  });

  it('flag on: confirm with normId+sectionEId marks derivation confirmed', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    await request(app).post(`/api/projects/${PROJECT_ID}/requirements/generate`).send(generateBody);
    const res = await request(app).post(`/api/projects/${PROJECT_ID}/requirements`).send(confirmBody);
    expect(res.status).toBe(200);
    const doc = await SectionDerivation.findOne({}).lean();
    expect(doc?.status).toBe('confirmed');
    expect(doc?.requirementIds.map(String)).toEqual(res.body.data.map((d: { _id: string }) => String(d._id)));
  });

  it('flag on: generate stores truncated for sections over 12,000 characters (F4)', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    getPipelineNormMock.mockResolvedValue({
      source: 'upload',
      name: 'Test Norm',
      sections: [{ id: SECTION, number: '1', title: 'Abschnitt', content: 'x'.repeat(12_001) }],
    });
    await request(app).post(`/api/projects/${PROJECT_ID}/requirements/generate`).send(generateBody);
    expect((await SectionDerivation.findOne({}).lean())?.truncated).toBe(true);
    expect(chainPreviewMock.mock.calls[0][0].text).toHaveLength(12_000);
  });

  it('flag on: generate stores truncated=false for short sections (F4)', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    await request(app).post(`/api/projects/${PROJECT_ID}/requirements/generate`).send(generateBody);
    expect((await SectionDerivation.findOne({}).lean())?.truncated).toBe(false);
  });

  it('flag on: confirming a title held by another section returns 409 and writes nothing (F1)', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    const first = await request(app).post(`/api/projects/${PROJECT_ID}/requirements`).send(confirmBody);
    expect(first.status).toBe(200);
    const before = await ComplianceRequirement.findOne({}).lean();

    const res = await request(app)
      .post(`/api/projects/${PROJECT_ID}/requirements`)
      .send({
        ...confirmBody,
        sectionEId: 'sec-2',
        sourceParagraph: 'b'.repeat(40),
        requirements: [
          { ...confirmBody.requirements[0], description: 'Section B overwrites the description of A.' },
          { title: 'Eigene Anforderung B', description: 'Only section B has this one.', priority: 'should', linkedElementIds: [] },
        ],
      });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ success: false, error: 'title_conflict', titles: ['Zugriff protokollieren'] });
    expect(await ComplianceRequirement.countDocuments({})).toBe(1);
    const after = await ComplianceRequirement.findOne({}).lean();
    expect(after?.sectionEId).toBe(SECTION);
    expect(after?.description).toBe(before?.description);
    expect(after?.sourceParagraph).toBe(before?.sourceParagraph);
    expect(await SectionDerivation.countDocuments({ sectionEId: 'sec-2' })).toBe(0);
  });

  it('flag on: the same section may re-confirm its own title (F1)', async () => {
    process.env.PIPELINE_REQ_STAGE = 'true';
    await request(app).post(`/api/projects/${PROJECT_ID}/requirements`).send(confirmBody);
    const res = await request(app).post(`/api/projects/${PROJECT_ID}/requirements`).send(confirmBody);
    expect(res.status).toBe(200);
  });

  it('flag off: a cross-section title clash keeps the pre-change upsert (F1)', async () => {
    await request(app).post(`/api/projects/${PROJECT_ID}/requirements`).send(confirmBody);
    const res = await request(app)
      .post(`/api/projects/${PROJECT_ID}/requirements`)
      .send({ ...confirmBody, sectionEId: 'sec-2' });
    expect(res.status).toBe(200);
    expect(await ComplianceRequirement.countDocuments({})).toBe(1);
  });

  it('flag off: confirm response body equals the pre-change shape', async () => {
    const res = await request(app).post(`/api/projects/${PROJECT_ID}/requirements`).send(confirmBody);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(['success', 'data']);
    expect(await SectionDerivation.countDocuments({})).toBe(0);
  });
});
