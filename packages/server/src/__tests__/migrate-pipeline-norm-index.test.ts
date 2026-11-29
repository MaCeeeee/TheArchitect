/**
 * Index-Fix `unique_pipeline_norm`: der alte Index war `sparse` auf
 * (projectId, normId). Ein sparse COMPOUND-Index nimmt ein Dokument nur aus,
 * wenn ALLE Felder fehlen — projectId ist immer da, also kollidieren zwei
 * Upload-States (beide ohne normId) im selben Projekt mit E11000.
 * Ersatz: partieller Index nur für String-normIds.
 *
 * Run: cd packages/server && npx jest migrate-pipeline-norm-index --verbose
 */
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  runPipelineNormIndexMigration,
  LEGACY_INDEX_NAME,
  PARTIAL_INDEX_NAME,
} from '../scripts/migrate-pipeline-norm-index';

let mongod: MongoMemoryServer;
const COLL = 'compliancepipelinestates';

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await mongoose.connection.db!.collection(COLL).drop().catch(() => undefined);
});

async function createLegacyIndex() {
  await mongoose.connection.db!
    .collection(COLL)
    .createIndex({ projectId: 1, normId: 1 }, { unique: true, sparse: true, name: LEGACY_INDEX_NAME });
}

function uploadState(projectId: mongoose.Types.ObjectId) {
  return { projectId, standardId: new mongoose.Types.ObjectId(), stage: 'uploaded' };
}

describe('migrate-pipeline-norm-index', () => {
  it('reproduces the bug: legacy sparse index rejects a second upload state in one project', async () => {
    await createLegacyIndex();
    const coll = mongoose.connection.db!.collection(COLL);
    const projectId = new mongoose.Types.ObjectId();
    await coll.insertOne(uploadState(projectId));
    await expect(coll.insertOne(uploadState(projectId))).rejects.toThrow(/E11000/);
  });

  it('drops the legacy index and allows several upload states per project', async () => {
    await createLegacyIndex();
    const result = await runPipelineNormIndexMigration();
    expect(result).toEqual({ droppedLegacy: true, createdPartial: true });

    const coll = mongoose.connection.db!.collection(COLL);
    const names = (await coll.indexes()).map((i) => i.name);
    expect(names).not.toContain(LEGACY_INDEX_NAME);
    expect(names).toContain(PARTIAL_INDEX_NAME);

    const projectId = new mongoose.Types.ObjectId();
    await coll.insertOne(uploadState(projectId));
    await expect(coll.insertOne(uploadState(projectId))).resolves.toBeDefined();
  });

  it('still rejects two states with the same string normId in one project', async () => {
    await runPipelineNormIndexMigration();
    const coll = mongoose.connection.db!.collection(COLL);
    const projectId = new mongoose.Types.ObjectId();
    await coll.insertOne({ ...uploadState(projectId), normId: 'corpus:dsgvo' });
    await expect(coll.insertOne({ ...uploadState(projectId), normId: 'corpus:dsgvo' })).rejects.toThrow(/E11000/);
  });

  it('is idempotent', async () => {
    await createLegacyIndex();
    await runPipelineNormIndexMigration();
    const second = await runPipelineNormIndexMigration();
    expect(second).toEqual({ droppedLegacy: false, createdPartial: false });
  });
});
