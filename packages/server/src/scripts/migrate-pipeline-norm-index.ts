/**
 * Migration — Pipeline-State-Index auf (projectId, normId) reparieren.
 *
 * Problem: Der Index `unique_pipeline_norm` war `sparse`. Ein sparse
 * COMPOUND-Index nimmt ein Dokument nur aus, wenn ALLE indizierten Felder
 * fehlen — `projectId` ist immer gesetzt. Damit indiziert er Upload-States
 * ohne `normId` als `normId: null`, und ein zweiter Upload-Standard im selben
 * Projekt scheitert mit E11000. Gemeint war (Kommentar THE-390 P2):
 * Bestands-States ohne normId gar nicht indizieren.
 *
 * Was sie tut:
 *   1. alten Index `unique_pipeline_norm` löschen, falls vorhanden.
 *   2. partiellen Unique-Index `unique_pipeline_norm_partial` anlegen
 *      (nur Dokumente mit String-normId), falls nicht vorhanden.
 *
 * Idempotent. Keine Datenänderung.
 *
 * Mac (Dev):  npm run migrate:pipeline-norm-index --workspace=@thearchitect/server
 * VPS (Prod): docker compose exec app node packages/server/dist/scripts/migrate-pipeline-norm-index.js
 */
import mongoose from 'mongoose';

export const LEGACY_INDEX_NAME = 'unique_pipeline_norm';
export const PARTIAL_INDEX_NAME = 'unique_pipeline_norm_partial';
const COLLECTION = 'compliancepipelinestates';

export interface PipelineNormIndexMigrationResult {
  droppedLegacy: boolean;
  createdPartial: boolean;
}

/** Testbarer Kern. */
export async function runPipelineNormIndexMigration(): Promise<PipelineNormIndexMigrationResult> {
  const coll = mongoose.connection.db!.collection(COLLECTION);
  const existing = await coll.indexes().catch(() => [] as Array<{ name?: string }>);
  const names = new Set(existing.map((i) => i.name));

  let droppedLegacy = false;
  if (names.has(LEGACY_INDEX_NAME)) {
    await coll.dropIndex(LEGACY_INDEX_NAME);
    droppedLegacy = true;
  }

  let createdPartial = false;
  if (!names.has(PARTIAL_INDEX_NAME)) {
    await coll.createIndex(
      { projectId: 1, normId: 1 },
      { unique: true, partialFilterExpression: { normId: { $type: 'string' } }, name: PARTIAL_INDEX_NAME },
    );
    createdPartial = true;
  }

  return { droppedLegacy, createdPartial };
}

if (require.main === module) {
  (async () => {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/thearchitect';
    await mongoose.connect(uri);
    const result = await runPipelineNormIndexMigration();
    console.log('[migrate-pipeline-norm-index]', result);
    await mongoose.disconnect();
  })().catch((err) => { console.error(err); process.exit(1); });
}
