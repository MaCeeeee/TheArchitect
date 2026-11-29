// packages/server/src/__tests__/compliance-gaps.service.test.ts
//
// UC-GAP-001 (THE-307): live gap aggregation from ComplianceRequirement.
// Covers AC-1 (filters), AC-2 (age/regulation per item) and the summary
// semantics: gap = open|in_progress; done|waived = closed.
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { buildRegulationKey } from '@thearchitect/shared';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { StakeholderRequirement } from '../models/StakeholderRequirement';
import { Regulation } from '../models/Regulation';
import { ContextTrace } from '../models/ContextTrace';
import { computeComplianceGaps } from '../services/compliance-gaps.service';
import { computeVersionHash } from '../utils/regulationVersion';

let mongod: MongoMemoryServer;
const originalEnv = { ...process.env };

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
  process.env = originalEnv;
});

afterEach(async () => {
  await ComplianceRequirement.deleteMany({});
  await Regulation.deleteMany({});
  await ContextTrace.deleteMany({});
  process.env = { ...originalEnv };
});

const PROJECT_ID = new mongoose.Types.ObjectId().toString();

async function createRegulation(title: string) {
  return Regulation.create({
    projectId: PROJECT_ID,
    title,
    source: 'custom',
    jurisdiction: 'DE',
    paragraphNumber: `§ ${title}`,
    fullText: 'x'.repeat(60),
    sourceUrl: 'https://example.org/law',
    effectiveFrom: new Date('2024-01-01'),
    language: 'de',
  });
}

async function createRequirement(opts: {
  regulationId: string;
  title: string;
  priority?: 'must' | 'should' | 'may';
  status?: 'open' | 'in_progress' | 'done' | 'waived';
  linkedElementIds?: string[];
  createdAt?: Date;
}) {
  const doc = await ComplianceRequirement.create({
    projectId: PROJECT_ID,
    regulationId: opts.regulationId,
    title: opts.title,
    description: 'A description of the obligation',
    priority: opts.priority ?? 'must',
    status: opts.status ?? 'open',
    linkedElementIds: opts.linkedElementIds ?? [],
    createdBy: 'human',
  });
  if (opts.createdAt) {
    // createdAt is immutable under mongoose timestamps — bypass via raw collection
    await ComplianceRequirement.collection.updateOne(
      { _id: doc._id },
      { $set: { createdAt: opts.createdAt } },
    );
  }
  return doc;
}

describe('computeComplianceGaps (UC-GAP-001)', () => {
  it('computes global summary: open = open + in_progress, closed = done + waived', async () => {
    const reg = await createRegulation('LkSG');
    const regId = String(reg._id);
    await createRequirement({ regulationId: regId, title: 'Risikoanalyse durchführen', status: 'open', priority: 'must' });
    await createRequirement({ regulationId: regId, title: 'Präventionsmaßnahmen definieren', status: 'in_progress', priority: 'should' });
    await createRequirement({ regulationId: regId, title: 'Grundsatzerklärung veröffentlichen', status: 'done', priority: 'must' });
    await createRequirement({ regulationId: regId, title: 'Beschwerdeverfahren einrichten', status: 'waived', priority: 'may' });

    const { summary } = await computeComplianceGaps(PROJECT_ID);
    expect(summary.total).toBe(4);
    expect(summary.open).toBe(1);
    expect(summary.inProgress).toBe(1);
    expect(summary.done).toBe(1);
    expect(summary.waived).toBe(1);
    expect(summary.openMust).toBe(1); // only the open must; the done must is closed
  });

  it('per-regulation KPI: "N of M open" with pctOpen (view A)', async () => {
    const lksg = await createRegulation('LkSG');
    const nis2 = await createRegulation('NIS2');
    await createRequirement({ regulationId: String(lksg._id), title: 'LkSG requirement one', status: 'open' });
    await createRequirement({ regulationId: String(lksg._id), title: 'LkSG requirement two', status: 'done' });
    await createRequirement({ regulationId: String(nis2._id), title: 'NIS2 requirement one', status: 'open' });

    const { summary } = await computeComplianceGaps(PROJECT_ID);
    const lksgSummary = summary.byRegulation.find((r) => r.regulationTitle === 'LkSG');
    expect(lksgSummary).toMatchObject({ total: 2, open: 1, done: 1, pctOpen: 50 });
    const nis2Summary = summary.byRegulation.find((r) => r.regulationTitle === 'NIS2');
    expect(nis2Summary).toMatchObject({ total: 1, open: 1, pctOpen: 100 });
  });

  it('topElements ranks by open MUST first, only counts open work (view C)', async () => {
    const reg = await createRegulation('LkSG');
    const regId = String(reg._id);
    await createRequirement({ regulationId: regId, title: 'Must requirement on hr-platform', priority: 'must', status: 'open', linkedElementIds: ['el-hr'] });
    await createRequirement({ regulationId: regId, title: 'Second must on hr-platform', priority: 'must', status: 'in_progress', linkedElementIds: ['el-hr'] });
    await createRequirement({ regulationId: regId, title: 'May requirement on crm and erp', priority: 'may', status: 'open', linkedElementIds: ['el-crm', 'el-erp'] });
    await createRequirement({ regulationId: regId, title: 'Done must does not count', priority: 'must', status: 'done', linkedElementIds: ['el-crm'] });

    const { summary } = await computeComplianceGaps(PROJECT_ID);
    expect(summary.topElements[0]).toMatchObject({ elementId: 'el-hr', open: 2, openMust: 2 });
    const crm = summary.topElements.find((e) => e.elementId === 'el-crm');
    expect(crm).toMatchObject({ open: 1, openMust: 0 });
  });

  it('counts unlinked open requirements and computes ageDays (AC-2)', async () => {
    const reg = await createRegulation('LkSG');
    const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000);
    await createRequirement({
      regulationId: String(reg._id),
      title: 'Unlinked open requirement',
      status: 'open',
      linkedElementIds: [],
      createdAt: tenDaysAgo,
    });

    const { items, summary } = await computeComplianceGaps(PROJECT_ID);
    expect(summary.unlinked).toBe(1);
    expect(items[0].ageDays).toBeGreaterThanOrEqual(9);
    expect(items[0].ageDays).toBeLessThanOrEqual(11);
    expect(items[0].regulationTitle).toBe('LkSG');
  });

  it('applies regulationId, elementId and priority filters (AC-1)', async () => {
    const lksg = await createRegulation('LkSG');
    const nis2 = await createRegulation('NIS2');
    await createRequirement({ regulationId: String(lksg._id), title: 'LkSG must on element', priority: 'must', linkedElementIds: ['el-1'] });
    await createRequirement({ regulationId: String(lksg._id), title: 'LkSG should elsewhere', priority: 'should', linkedElementIds: ['el-2'] });
    await createRequirement({ regulationId: String(nis2._id), title: 'NIS2 must on element', priority: 'must', linkedElementIds: ['el-1'] });

    const byRegulation = await computeComplianceGaps(PROJECT_ID, { regulationId: String(lksg._id) });
    expect(byRegulation.summary.total).toBe(2);

    const byElement = await computeComplianceGaps(PROJECT_ID, { elementId: 'el-1' });
    expect(byElement.summary.total).toBe(2);
    expect(byElement.items.every((i) => i.linkedElementIds.includes('el-1'))).toBe(true);

    const byPriority = await computeComplianceGaps(PROJECT_ID, { priority: 'must' });
    expect(byPriority.summary.total).toBe(2);
  });

  it('superseded requirements are excluded', async () => {
    const reg = await createRegulation('LkSG');
    const regId = String(reg._id);
    await createRequirement({ regulationId: regId, title: 'Aktive Anforderung bleibt' });
    const old = await createRequirement({ regulationId: regId, title: 'Ersetzte Anforderung entfällt' });
    await ComplianceRequirement.collection.updateOne(
      { _id: old._id },
      { $set: { supersededAt: new Date() } },
    );

    const { items, summary } = await computeComplianceGaps(PROJECT_ID);
    expect(summary.total).toBe(1);
    expect(items.map((i) => i.title)).toEqual(['Aktive Anforderung bleibt']);
  });

  it('returns empty result for a project without requirements', async () => {
    const { items, summary } = await computeComplianceGaps(PROJECT_ID);
    expect(items).toHaveLength(0);
    expect(summary.total).toBe(0);
    expect(summary.byRegulation).toHaveLength(0);
    expect(summary.topElements).toHaveLength(0);
  });
});

// THE-423 Task 8 — gap → ContextTrace (feature 'gap'), direct, retrieval unchanged.
describe('computeComplianceGaps() → ContextTrace (THE-423 Task 8)', () => {
  beforeEach(() => {
    process.env.CONTEXT_TRACING_ENABLED = 'true';
  });

  it('records a ContextTrace(feature:gap) with consumed built from the read regulations (key+hash, direct), and returns contextTraceId', async () => {
    const reg = await createRegulation('LkSG');
    const regId = String(reg._id);
    await createRequirement({ regulationId: regId, title: 'Risikoanalyse durchführen', status: 'open', priority: 'must' });

    const result = await computeComplianceGaps(PROJECT_ID);

    expect(result.contextTraceId).toBeDefined();

    const traces = await ContextTrace.find({ feature: 'gap', projectId: PROJECT_ID });
    expect(traces).toHaveLength(1);
    expect(traces[0].requestId).toBe(result.contextTraceId);
    expect(traces[0].llmTraceRef).toBeUndefined();

    const expectedKey = buildRegulationKey(reg.source, reg.paragraphNumber);
    const expectedHash = computeVersionHash(reg.fullText);
    expect(traces[0].consumed).toHaveLength(1);
    expect(traces[0].consumed[0]).toMatchObject({
      regulationKey: expectedKey,
      versionHash: expectedHash,
      retrievalMethod: 'direct',
    });
  });

  it('does not change the gap retrieval or gap result: items/summary are byte-identical whether tracing is on or off', async () => {
    const reg = await createRegulation('LkSG');
    const regId = String(reg._id);
    await createRequirement({ regulationId: regId, title: 'Risikoanalyse durchführen', status: 'open', priority: 'must' });
    await createRequirement({ regulationId: regId, title: 'Präventionsmaßnahmen definieren', status: 'done', priority: 'should' });

    process.env.CONTEXT_TRACING_ENABLED = 'false';
    const disabled = await computeComplianceGaps(PROJECT_ID);

    process.env.CONTEXT_TRACING_ENABLED = 'true';
    const enabled = await computeComplianceGaps(PROJECT_ID);

    expect(enabled.items).toEqual(disabled.items);
    expect(enabled.summary).toEqual(disabled.summary);
  });

  it('is additive: still returns a (generated) contextTraceId and computes gaps normally when tracing is disabled', async () => {
    process.env.CONTEXT_TRACING_ENABLED = 'false';
    const reg = await createRegulation('LkSG');
    await createRequirement({ regulationId: String(reg._id), title: 'Risikoanalyse durchführen', status: 'open' });

    const result = await computeComplianceGaps(PROJECT_ID);
    expect(result.summary.total).toBe(1);
    expect(result.contextTraceId).toBeDefined();

    const traces = await ContextTrace.find({ feature: 'gap', projectId: PROJECT_ID });
    expect(traces).toHaveLength(0);
  });

  it('skips regulations missing regulationKey/versionHash inputs — consumed stays empty for those, never throws', async () => {
    // Legacy regulation missing `source`/`paragraphNumber` cannot yield a
    // regulationKey — write it directly via the collection to bypass Mongoose
    // required-field validation, simulating pre-existing legacy data.
    const legacyReg = await createRegulation('Legacy');
    await Regulation.collection.updateOne(
      { _id: legacyReg._id },
      { $unset: { source: '', paragraphNumber: '' } },
    );
    await createRequirement({ regulationId: String(legacyReg._id), title: 'Legacy requirement', status: 'open' });

    const result = await computeComplianceGaps(PROJECT_ID);
    expect(result.summary.total).toBe(1);
    expect(result.contextTraceId).toBeDefined();

    const traces = await ContextTrace.find({ feature: 'gap', projectId: PROJECT_ID });
    expect(traces).toHaveLength(1);
    expect(traces[0].consumed).toHaveLength(0);
  });
});

// ─── THE-574: die Frist erreicht die Lücken-Ansicht ──────────────────────
//
// Gemessen in der Abnahme (THE-571): 13 von 15 Stakeholder-Anforderungen
// tragen eine strukturierte Frist — im Lücken-Eintrag kam sie nur noch als
// Fließtext in der Beschreibung an. Bei einer Meldepflicht IST die Uhr das
// Handlungsrelevante; sie fiel genau dort heraus, wo gehandelt wird.
describe('THE-574 — die Frist reist bis in den Lücken-Eintrag', () => {
  async function createChainRequirement(opts: {
    title: string;
    deadline?: Record<string, unknown>;
  }) {
    const str = await StakeholderRequirement.create({
      projectId: PROJECT_ID,
      regulationKey: 'nis2:art-23',
      clause: { contentId: 'aaaa19b2c4d5e6f7', text: 'Die Einrichtungen melden unverzüglich.' },
      text: 'Das Unternehmen meldet den Vorfall.',
      slots: { action: 'melden', recipient: 'CSIRT', modality: 'pflicht', condition: '' },
      kind: 'requirement',
      ...(opts.deadline ? { deadline: opts.deadline } : {}),
    });
    return ComplianceRequirement.create({
      projectId: PROJECT_ID,
      regulationId: new mongoose.Types.ObjectId(),
      title: opts.title,
      description: 'Das Unternehmen meldet den Vorfall nachweisbar.',
      priority: 'must',
      status: 'open',
      createdBy: 'human',
      linkedElementIds: [],
      chain: {
        clauseContentId: 'aaaa19b2c4d5e6f7',
        stakeholderRequirementIds: [str._id],
        systemRequirementId: new mongoose.Types.ObjectId(),
      },
    });
  }

  afterEach(async () => {
    await StakeholderRequirement.deleteMany({});
  });

  it('carries the deadline as a STRUCTURE, not as prose', async () => {
    await createChainRequirement({
      title: 'Frühwarnung übermitteln',
      deadline: { dauer: { wert: 24, einheit: 'h' }, bezugspunkt: 'kenntnis', stufe: 'erst', quelle: 'binnen 24 Stunden nach Kenntnisnahme' },
    });

    const r = await computeComplianceGaps(PROJECT_ID, {});
    const item = r.items.find((i) => i.title === 'Frühwarnung übermitteln')!;
    expect(item.deadline).toEqual({
      dauer: { wert: 24, einheit: 'h' },
      bezugspunkt: 'kenntnis',
      stufe: 'erst',
      quelle: 'binnen 24 Stunden nach Kenntnisnahme',
    });
  });

  it('keeps the source sentence — a deadline without it is unverifiable', async () => {
    await createChainRequirement({
      title: 'Abschlussbericht vorlegen',
      deadline: { dauer: { wert: 1, einheit: 'mon' }, bezugspunkt: 'vorherige-meldung', stufe: 'abschluss', quelle: 'spätestens einen Monat nach Übermittlung der Meldung' },
    });

    const r = await computeComplianceGaps(PROJECT_ID, {});
    const item = r.items.find((i) => i.title === 'Abschlussbericht vorlegen')!;
    expect(item.deadline!.quelle).toMatch(/einen Monat nach Übermittlung/);
    expect(item.deadline!.stufe).toBe('abschluss');
  });

  it('keeps multi-stage deadlines distinguishable — NIS2 Art. 23 has three', async () => {
    await createChainRequirement({ title: 'Frühwarnung', deadline: { dauer: { wert: 24, einheit: 'h' }, bezugspunkt: 'kenntnis', stufe: 'erst', quelle: 'binnen 24 Stunden' } });
    await createChainRequirement({ title: 'Meldung', deadline: { dauer: { wert: 72, einheit: 'h' }, bezugspunkt: 'kenntnis', stufe: 'erst', quelle: 'binnen 72 Stunden' } });
    await createChainRequirement({ title: 'Abschluss', deadline: { dauer: { wert: 1, einheit: 'mon' }, bezugspunkt: 'vorherige-meldung', stufe: 'abschluss', quelle: 'binnen eines Monats' } });

    const r = await computeComplianceGaps(PROJECT_ID, {});
    const byTitle = new Map(r.items.map((i) => [i.title, i.deadline]));
    expect(byTitle.get('Frühwarnung')!.dauer).toEqual({ wert: 24, einheit: 'h' });
    expect(byTitle.get('Meldung')!.dauer).toEqual({ wert: 72, einheit: 'h' });
    expect(byTitle.get('Abschluss')!.bezugspunkt).toBe('vorherige-meldung');
  });

  it('NEGATIV-KONTROLLE: no deadline means NO field — never "unbefristet"', async () => {
    // Fehlen ist kein Ergebnis. Ein Platzhalter wie „—" oder „unbefristet"
    // läse sich wie eine erhobene Aussage; das Feld bleibt schlicht weg.
    await createChainRequirement({ title: 'Ohne Frist' });

    const r = await computeComplianceGaps(PROJECT_ID, {});
    const item = r.items.find((i) => i.title === 'Ohne Frist')!;
    expect(item.deadline).toBeUndefined();
    expect('deadline' in item).toBe(false);
  });

  it('legacy requirements without a chain pass through untouched', async () => {
    const reg = await createRegulation('LkSG');
    await createRequirement({ regulationId: String(reg._id), title: 'Altbestand ohne Kette' });

    const r = await computeComplianceGaps(PROJECT_ID, {});
    const item = r.items.find((i) => i.title === 'Altbestand ohne Kette')!;
    expect(item.deadline).toBeUndefined();
    expect(item.title).toBe('Altbestand ohne Kette'); // sonst unverändert
  });
});
