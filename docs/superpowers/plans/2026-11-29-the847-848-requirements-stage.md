# Requirements-Stufe (THE-847 + THE-848) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die Conformance-Pipeline bekommt hinter einem Feature-Flag die sichtbare Stufe „Requirements“: je Abschnitt eines Standards wird die ISO-Kette abgeleitet, bestätigt und gezählt; der Toolbar-Button führt dorthin.

**Architecture:** Server: neues Modell `SectionDerivation` (Ableitungslauf je Abschnitt), die bestehenden Generate-/Confirm-Routen schreiben es bei aktivem Flag mit; neue Stufe `requirements_derived` in `recomputeStage`; neuer Router `requirementStage.routes.ts` (Verfügbarkeit, Abschnitte, Zähler, Entscheidung). Client: Stufen-Tabelle zentral in `pipelineStages.ts`, neue Ansicht `RequirementsStagePanel` mit aus dem Modal herausgelöster Review-Komponente, Zähler-Komponente, Toolbar-Navigation. Flag aus = heutiges Verhalten.

**Tech Stack:** Express + Mongoose + Jest/ts-jest + mongodb-memory-server + supertest (Server); React 18 + Zustand + Vitest + Testing Library (Client); `@thearchitect/shared` für gemeinsame Typen.

**Spec:** `docs/superpowers/specs/2026-11-29-pipeline-requirements-stage-design.md` (v2) · Tickets THE-846 (Parent), THE-847, THE-848 · Entscheidung THE-844

## Global Constraints

- Flag-Name exakt `PIPELINE_REQ_STAGE`; aktiv nur bei Wert `'true'`. Flag aus ⇒ alle bestehenden Endpoints, Stufen und UI byte-gleich zu heute.
- Die Stufe `requirements_derived` wird **nur bei aktivem Flag** gespeichert (Spec §5.7, expand-then-enable).
- Stufen-Rang Server: `uploaded 0 · requirements_derived 1 · mapped 2 · policies_generated 3 · roadmap_ready 4 · tracking 5 · audit_ready 6`; Stufe geht nie zurück.
- Aktive Ketten-Anforderung = `ComplianceRequirement` mit `chain` gesetzt, `status !== 'waived'`, `supersededAt` nicht gesetzt.
- „Keine Pflicht“ zählt erst nach menschlicher Entscheidung (`no_obligation_confirmed`).
- Nichts wird gelöscht; Ersetzen = `supersededAt` setzen.
- Bestandskacheln (`mappingStats`, Sidebar-Tiles) bleiben in Quelle und Einheit unverändert; der neue Zähler steht daneben.
- KI ordnet keine Elemente zu (Ketten-Kandidaten haben `linkedElementIds: []`, unverändert).
- Batch-Deckel Default **200 Klauseln**, darüber Rückfrage. Kosten-Anzeige: „at least N AI calls (typically ~2N)“ mit N = Klauselzahl.
- UI-Texte Englisch, Fehlermeldungen Englisch (CLAUDE.md). Dark-Theme-Palette (`bg-[#0f172a]`, `border-[#334155]`, Akzent `#7c3aed`).
- Sicherheitsrelevante Schreibaktionen erzeugen `createAuditEntry` mit IP und User-Agent.

## Review Focus

1. **Upload-Norm-Schlüssel:** Anforderungen tragen `normId = 'upload:<standardId>'`, der Pipeline-State nur `standardId`. Erwartet: Bestätigen einer Upload-Section hebt die Stufe dieses Standards → Test in Task 3 (`markRequirementsDerived` mit `upload:`).
2. **Re-Bestätigung mit gleichen Titeln:** Der Confirm-Upsert trifft dieselben Dokumente (Index `projectId+regulationId+title`). Erwartet: diese Dokumente werden **nicht** als ersetzt markiert, nur die nicht erneut bestätigten → Test in Task 4.
3. **Batch trifft 429:** Erwartet: einmal `retryAfter` abwarten, erneut versuchen; zweites 429 stoppt den Batch mit Meldung, bereits erzeugte Vorschläge bleiben `preview_open` → Test in Task 8.
4. **Korpus-Section mit Versions-Gate (409) im Batch:** Erwartet: Abschnitt zeigt Fehler, Batch läuft mit dem nächsten weiter → Test in Task 8.
5. **Flag aus:** Erwartet: Stepper-Tabellen, `generate`-/`confirm`-Antworten und Sidebar wie heute → Tests in Task 1, 4, 6.

Bekannt und **nicht** Teil dieses Plans: `audit_ready` fehlt in `project.routes.ts` und `journeyStore.ts` (−1, vorbestehend); `RequirementsGeneratorModal` setzt `chainStats` beim Schließen nicht zurück (vorbestehend). Audit-Bundle (`requirements.routes.ts:890`) zeigt ersetzte Anforderungen weiterhin — gewollt (Nachweis-Historie).

---

## File Structure

| Datei | Verantwortung |
|---|---|
| Create `packages/shared/src/types/requirementStage.types.ts` | gemeinsame Typen der Stufe |
| Create `packages/server/src/config/featureFlags.ts` | `isPipelineReqStageEnabled()` |
| Create `packages/server/src/models/SectionDerivation.ts` | Ableitungslauf je Abschnitt |
| Create `packages/server/src/services/activeRequirement.ts` | `ACTIVE_REQUIREMENT_FILTER` (eine Definition von „aktiv“) |
| Create `packages/server/src/services/sectionDerivation.service.ts` | Vorschau/Bestätigung/Entscheidung festhalten, Ersetzen |
| Create `packages/server/src/services/requirementStage.service.ts` | Abschnittsliste mit Klauselzahl, Zähler |
| Create `packages/server/src/routes/requirementStage.routes.ts` | Verfügbarkeit, Abschnitte, Zähler, Entscheidung |
| Modify `packages/server/src/models/CompliancePipelineState.ts:14,40` | Enum um `requirements_derived` |
| Modify `packages/server/src/models/ComplianceRequirement.ts` | Feld `supersededAt?: Date` |
| Modify `packages/server/src/services/compliance-pipeline.service.ts` | Rang, `toPipelineRef`, `markRequirementsDerived` |
| Modify `packages/server/src/services/requirementChain.service.ts:72-127` | `clauseOutcomes` in `deriveChain` |
| Modify `packages/server/src/services/chainGenerate.service.ts:63-66,121-157` | `clauseOutcomes` durchreichen |
| Modify `packages/server/src/routes/requirements.routes.ts` | Generate/Confirm schreiben `SectionDerivation`; Lese-Filter |
| Modify `packages/server/src/services/compliance-gaps.service.ts:121` | aktive Anforderungen |
| Modify `packages/server/src/routes/project.routes.ts:109-111` | `requirements_derived: 0` |
| Modify `packages/server/src/index.ts:212` | Router mounten |
| Modify `.env.example:153-156` | `PIPELINE_REQ_STAGE=false` dokumentieren |
| Create `packages/client/src/components/compliance/pipelineStages.ts` | Stufen-Tabelle je Flag |
| Create `packages/client/src/components/compliance/requirementCandidateUi.tsx` | aus dem Modal verschobene Hilfsbausteine |
| Create `packages/client/src/components/compliance/ChainCandidateReview.tsx` | Kandidaten-Review (wiederverwendbar) |
| Create `packages/client/src/components/compliance/RequirementsStagePanel.tsx` | neue Ansicht inkl. Batch |
| Create `packages/client/src/components/compliance/RequirementStageCounter.tsx` | Zähler „Requirements“ |
| Modify `packages/client/src/services/api.ts` | `requirementStageAPI`; `confirm.regulationId` optional |
| Modify `packages/client/src/stores/complianceStore.ts:7-26,130` | Flag-Zustand, Stufen-Typ |
| Modify `PipelineStepper.tsx`, `CompliancePage.tsx`, `ComplianceSidebar.tsx`, `RequirementsGeneratorModal.tsx`, `stores/journeyStore.ts:78`, `dashboard/ComplianceOverview.tsx:9-25,52`, `ui/Toolbar.tsx`, `ui/MainLayout.tsx`, `ui/Sidebar.tsx` | Verdrahtung |

---

### Task 1: Flag, Verfügbarkeit, Stufen-Enum (expand)

**Files:**
- Create: `packages/shared/src/types/requirementStage.types.ts`; Modify: `packages/shared/src/index.ts` (re-export)
- Create: `packages/server/src/config/featureFlags.ts`
- Create: `packages/server/src/routes/requirementStage.routes.ts` (nur Verfügbarkeit in diesem Task); Modify: `packages/server/src/index.ts` (nach Zeile 212 `app.use('/api/projects', requirementStageRoutes)`)
- Modify: `packages/server/src/models/CompliancePipelineState.ts:14,40`, `packages/server/src/routes/project.routes.ts:109-111`, `.env.example`
- Test: `packages/server/src/__tests__/requirementStage.routes.test.ts`, `packages/server/src/__tests__/compliance-pipeline.test.ts`

**Interfaces:**
- Produces (shared):
  ```ts
  export type SectionDerivationStatus = 'preview_open' | 'confirmed' | 'no_obligation_confirmed' | 'all_rejected';
  export interface ChainStatsView { clauses: number; unreadableExtractions: number; splitCount: number; clausesWithoutRequirement: number; implFreedomViolations: number; unreadableSysReqs: number; }
  export interface ClauseOutcome { contentId: string; path?: string; outcome: 'requirements' | 'no_requirement' | 'unreadable'; }
  export interface StageSectionView { eId: string; number: string; title: string; clauseCount: number;
    derivation: { status: SectionDerivationStatus; stats: ChainStatsView; clauseOutcomes: ClauseOutcome[]; requirementCount: number; derivedAt: string; confirmedAt?: string } | null; }
  export interface RequirementStageSummary { activeRequirements: number; covered: number; enforced: number; open: number; clausesWithoutObligation: number; sectionsNotDerived: number; sectionsTotal: number; }
  export interface RequirementStageAvailability { enabled: boolean; }
  ```
- Produces (server): `isPipelineReqStageEnabled(): boolean` (liest `process.env` bei jedem Aufruf); `GET /api/projects/:projectId/requirement-stage/availability` → `{ success: true, data: RequirementStageAvailability }` (`requireProjectAccess('viewer')`).

- [ ] **Step 1: Abhängigkeiten installieren** — `cd /home/user/TheArchitect && npm install`; Expected: Exit 0. Danach `npm run build --workspace=packages/shared` (Build-Reihenfolge laut CLAUDE.md).
- [ ] **Step 2: Failing tests schreiben**
  - `requirementStage.routes.test.ts` (Muster `requirements.routes.test.ts:1-90`: Auth-/ProjectAccess-/Audit-Mocks, `buildApp()` mit dem neuen Router):
    - `availability reports enabled=false when PIPELINE_REQ_STAGE is unset` → `res.body.data).toEqual({ enabled: false })`
    - `availability reports enabled=true when PIPELINE_REQ_STAGE=true` (Env im Test setzen und in `afterEach` löschen)
  - `compliance-pipeline.test.ts`: `accepts stage requirements_derived on save` → `CompliancePipelineState.create({ ..., stage: 'requirements_derived' })` wirft nicht.
- [ ] **Step 3: Tests laufen lassen** — `cd packages/server && npx jest src/__tests__/requirementStage.routes.test.ts src/__tests__/compliance-pipeline.test.ts`; Expected: FAIL (Modul fehlt / Enum-Validierung).
- [ ] **Step 4: Implementieren** — Typen + Re-Export; `featureFlags.ts`; Router mit Verfügbarkeits-Route; Enum `['uploaded','requirements_derived','mapped','policies_generated','roadmap_ready','tracking','audit_ready']` und Union-Typ; `project.routes.ts` `STAGE_ORDER` um `requirements_derived: 0` (Schwellen `>= 1/2/3` bleiben gleich); `.env.example` Block „# ADR-0008 Phase 2 — Requirements-Stufe (THE-846)\nPIPELINE_REQ_STAGE=false“.
- [ ] **Step 5: Tests laufen lassen** — gleicher Befehl; Expected: PASS. Zusätzlich `npx jest src/__tests__/requirements.routes.test.ts` → unverändertes Ergebnis gegenüber `git stash`-Stand notieren (der Explore-Befund nennt einen möglicherweise schon roten Test bei Zeile 136; nicht in diesem Task reparieren, nur dokumentieren).
- [ ] **Step 6: Commit** — `git commit -m "feat(THE-847): PIPELINE_REQ_STAGE flag, availability endpoint, requirements_derived stage enum"`

### Task 2: Grund je Klausel aus der Kette

**Files:**
- Modify: `packages/server/src/services/requirementChain.service.ts:72-127`, `packages/server/src/services/chainGenerate.service.ts:63-66,121-157`
- Test: `packages/server/src/__tests__/requirementChainSvc.test.ts`, `packages/server/src/__tests__/chainGenerateSvc.test.ts`

**Interfaces:**
- Consumes: `ClauseOutcome` (Task 1, shared)
- Produces: `ChainDerivation` = `{ items; stats; clauseOutcomes: ClauseOutcome[] }`; `ChainPreviewResult` = `{ candidates; stats; clauseOutcomes: ClauseOutcome[] }` — genau ein Eintrag je Eingabe-Klausel in Eingabe-Reihenfolge.

- [ ] **Step 1: Failing test** — in `requirementChainSvc.test.ts`: `deriveChain reports one outcome per clause` mit drei Klauseln und `ask`-Stub, der für Klausel 1 Kandidaten, für Klausel 2 `{"candidates":[]}`, für Klausel 3 Unlesbares liefert → `expect(d.clauseOutcomes.map(o => o.outcome)).toEqual(['requirements','no_requirement','unreadable'])` und `contentId` je Eintrag = Eingabe-`contentId`. In `chainGenerateSvc.test.ts`: `chainPreview passes clauseOutcomes through` → `result.clauseOutcomes.length === result.stats.clauses`.
- [ ] **Step 2: Laufen lassen** — `npx jest requirementChainSvc chainGenerateSvc`; Expected: FAIL.
- [ ] **Step 3: Implementieren** — im Klausel-Loop von `deriveChain` je Zweig (`null` / `[]` / Kandidaten) einen `ClauseOutcome` anhängen; `chainPreview` reicht ihn durch. Bestehende `toEqual`-Assertions auf das Rückgabeobjekt ggf. um das Feld ergänzen.
- [ ] **Step 4: Laufen lassen** — gleicher Befehl + `npx jest chainDriftPass chainPersistDb`; Expected: PASS.
- [ ] **Step 5: Commit** — `feat(THE-847): per-clause outcomes from deriveChain`

### Task 3: Stufe `requirements_derived` berechnen

**Files:**
- Modify: `packages/server/src/services/compliance-pipeline.service.ts:22-42,45,108-148`, `packages/server/src/models/ComplianceRequirement.ts` (Feld `supersededAt: { type: Date }`)
- Create: `packages/server/src/services/activeRequirement.ts`
- Test: `packages/server/src/__tests__/compliance-pipeline.test.ts`

**Interfaces:**
- Consumes: `isPipelineReqStageEnabled` (Task 1)
- Produces:
  - `activeRequirement.ts`: `export const ACTIVE_REQUIREMENT_FILTER = { supersededAt: null } as const;`
  - `export function toPipelineRef(normId: string): string` — `'upload:<id>'` → `'<id>'`; alles andere unverändert.
  - `export async function markRequirementsDerived(projectId: string, normId: string): Promise<ICompliancePipelineState | null>` — Flag aus → `null` ohne Schreibzugriff; sonst State über `getOrCreatePipelineState(projectId, toPipelineRef(normId))`, aktive Ketten-Anforderungen zählen (`{ projectId, normId, chain: { $exists: true }, status: { $ne: 'waived' }, ...ACTIVE_REQUIREMENT_FILTER }`), `recomputeStage(state, { hasChainRequirements: count > 0 })`, speichern.
  - `recomputeStage(state, opts?: { hasChainRequirements?: boolean })` — neuer Rang laut Global Constraints; `requirements_derived` nur wenn `opts.hasChainRequirements && isPipelineReqStageEnabled()`.
  - `getOrCreatePipelineState` normalisiert `normRef` mit `toPipelineRef` (behebt nebenbei den CastError für `upload:` in `POST /norms/:workId/pipeline`).

- [ ] **Step 1: Failing tests**
  - `toPipelineRef strips upload prefix and keeps corpus refs`
  - `markRequirementsDerived returns null and writes nothing when flag off`
  - `markRequirementsDerived advances uploaded upload-standard to requirements_derived` (State mit `standardId`, Anforderung mit `normId: 'upload:<standardId>'`)
  - `markRequirementsDerived advances corpus norm by normId`
  - `markRequirementsDerived never moves mapped back` (State `mapped` bleibt `mapped`)
  - `superseded-only section does not advance stage`
  - `existing stage transitions unchanged` (mapping/policy/roadmap/snapshot-Fälle der bestehenden Suite laufen unverändert grün)
- [ ] **Step 2: Laufen lassen** — `npx jest compliance-pipeline norm-pipeline`; Expected: FAIL.
- [ ] **Step 3: Implementieren** — wie Interfaces; `refreshMappingStats`/`refreshPolicyStats` rufen `recomputeStage` weiterhin ohne Optionen (Verhalten gleich).
- [ ] **Step 4: Laufen lassen** — `npx jest compliance-pipeline norm-pipeline`; Expected: PASS.
- [ ] **Step 5: Commit** — `feat(THE-847): requirements_derived stage with normalized norm keys`

### Task 4: Ableitungslauf festhalten, Ersetzen, Entscheidung

**Files:**
- Create: `packages/server/src/models/SectionDerivation.ts`, `packages/server/src/services/sectionDerivation.service.ts`
- Modify: `packages/server/src/routes/requirements.routes.ts` (Generate-Chain-Zweig ~L426-470, Confirm ~L681-704, Liste ~L800-836, by-element ~L856), `packages/server/src/services/compliance-gaps.service.ts:121`, `packages/server/src/routes/requirementStage.routes.ts`
- Test: `packages/server/src/__tests__/sectionDerivation.service.test.ts`, `packages/server/src/__tests__/requirements.routes.stage.test.ts`, `packages/server/src/__tests__/requirementStage.routes.test.ts`, `packages/server/src/__tests__/compliance-gaps.service.test.ts`

**Interfaces:**
- Consumes: `isPipelineReqStageEnabled` (Task 1), `ClauseOutcome`/`ChainStatsView` (Task 1), `chainPreview(...).clauseOutcomes` (Task 2), `markRequirementsDerived` und `ACTIVE_REQUIREMENT_FILTER` (Task 3)
- Produces:
  - Modell `SectionDerivation`: `{ projectId: ObjectId; normId: string; sectionEId: string; status: SectionDerivationStatus; engine: 'chain'; stats: ChainStatsView; clauseOutcomes: ClauseOutcome[]; requirementIds: ObjectId[]; derivedBy: ObjectId; derivedAt: Date; confirmedAt?: Date; decidedBy?: ObjectId }`, Unique-Index `{ projectId: 1, normId: 1, sectionEId: 1 }`.
  - `recordPreview(args: { projectId: string; normId: string; sectionEId: string; userId: string; stats: ChainStatsView; clauseOutcomes: ClauseOutcome[] }): Promise<void>` — Upsert auf `preview_open`, `requirementIds` bleibt unverändert.
  - `recordConfirm(args: { projectId: string; normId: string; sectionEId: string; userId: string; requirementIds: string[] }): Promise<{ supersededCount: number }>` — Status `confirmed`, `requirementIds` = übergebene; setzt `supersededAt` auf aktive Ketten-Anforderungen mit gleichem `projectId`/`normId`/`sectionEId`, deren `_id` **nicht** in `requirementIds` liegt; ruft danach `markRequirementsDerived(projectId, normId)`.
  - `recordDecision(args: { projectId: string; normId: string; sectionEId: string; userId: string; decision: 'no_obligation' | 'all_rejected' }): Promise<ISectionDerivation>` — nur aus `preview_open`, sonst `throw new SectionDerivationStateError(currentStatus)`; `no_obligation` → `no_obligation_confirmed`, `all_rejected` → `all_rejected`.
  - Route `POST /api/projects/:projectId/requirement-stage/sections/decision` Body `{ normId: string; sectionEId: string; decision: 'no_obligation' | 'all_rejected' }` (`requireProjectAccess('editor')`; Flag aus → 404 `{ error: 'requirement stage disabled' }`; State-Fehler → 409; Audit `action: 'requirement_stage.decision'`, `entityType: 'SectionDerivation'`, `riskLevel: 'medium'`).
  - Generate-Antwort zusätzlich `data.clauseOutcomes` (immer, Chain-Zweig). Confirm-Antwort unverändert.

- [ ] **Step 1: Failing tests**
  - `sectionDerivation.service.test.ts` (Mongo-Memory-Server):
    - `recordPreview creates preview_open and keeps prior requirementIds`
    - `recordConfirm supersedes only requirements not re-confirmed` — drei aktive Ketten-Docs A,B,C im Abschnitt; Confirm mit `[A, D]` → B und C haben `supersededAt`, A und D nicht; Rückgabe `{ supersededCount: 2 }`
    - `recordConfirm ignores waived and other sections` — `waived`-Doc und Doc mit anderem `sectionEId` bleiben ohne `supersededAt`
    - `recordConfirm calls markRequirementsDerived(projectId, normId)`
    - `recordDecision rejects when not preview_open` → `SectionDerivationStateError`
  - `requirements.routes.stage.test.ts` (Muster `requirements.routes.test.ts`, `chainPreview` und `getPipelineNorm` gemockt):
    - `flag off: generate with normId+sectionEId writes no SectionDerivation`
    - `flag on: generate writes preview_open with stats and clauseOutcomes`
    - `flag on: confirm with normId+sectionEId marks derivation confirmed`
    - `flag off: confirm response body equals the pre-change shape` (`Object.keys(res.body)` = `['success','data']`)
  - `requirementStage.routes.test.ts`: `decision returns 409 when no preview exists`, `decision writes audit entry`, `decision 404 when flag off`.
  - `compliance-gaps.service.test.ts`: `superseded requirements are excluded`.
- [ ] **Step 2: Laufen lassen** — `npx jest sectionDerivation requirements.routes.stage requirementStage.routes compliance-gaps`; Expected: FAIL.
- [ ] **Step 3: Implementieren** — Modell, Service, Fehlerklasse `SectionDerivationStateError extends Error { constructor(public readonly status: SectionDerivationStatus | 'none') }`. In der Generate-Route nach erfolgreichem `chainPreview`: wenn Flag an und `normId` + `sectionEId` gesetzt → `recordPreview(...)` in `try/catch` mit `log.warn` (darf die Antwort nie brechen). In der Confirm-Route nach `persisted`: wenn Flag an und `normId` + `sectionEId` gesetzt → `recordConfirm({ requirementIds: persisted.map(d => String(d._id)) })`, ebenfalls fehlertolerant. `ACTIVE_REQUIREMENT_FILTER` in Liste (`GET /requirements`, außer bei Query `includeSuperseded=true`), by-element und `compliance-gaps.service.ts:121` einmischen.
- [ ] **Step 4: Laufen lassen** — gleicher Befehl + `npx jest requirements.routes compliance-gaps chainPersistDb`; Expected: PASS (bzw. derselbe vorbestehende Stand aus Task 1 Step 5).
- [ ] **Step 5: Commit** — `feat(THE-847): SectionDerivation records preview/confirm/decision; supersede on re-derivation`

### Task 5: Abschnittsliste und Zähler

**Files:**
- Create: `packages/server/src/services/requirementStage.service.ts`
- Modify: `packages/server/src/routes/requirementStage.routes.ts`
- Test: `packages/server/src/__tests__/requirementStage.service.test.ts`, `packages/server/src/__tests__/requirementStage.routes.test.ts`

**Interfaces:**
- Consumes: `getPipelineNorm` (`norm.service.ts:437`), `segmentClauses` (`evals/reqtrace/clauseSegmenter.ts:152`, Aufruf wie `chainGenerate.service.ts:131-136`), `SectionDerivation`, `ACTIVE_REQUIREMENT_FILTER`
- Produces:
  - `listStageSections(projectId: string, normId: string): Promise<StageSectionView[] | null>` — `null` wenn Norm fehlt; je Section `eId = section.id`, `number`, `title`, `clauseCount = segmentClauses({ source: norm.name, article: section.number || section.title, fullText: section.content }).length`, `derivation` aus `SectionDerivation` (`requirementCount` = Anzahl aktiver Anforderungen mit diesem `sectionEId`).
  - `computeRequirementStageSummary(projectId: string, normId?: string): Promise<RequirementStageSummary>` — Einheit aktive Systemanforderung: `covered` = `gates.covered.state === 'yes'` bzw. ohne `gates` `deriveCovered(linkedElementIds).state === 'yes'`; `enforced` = `gates.enforced.state === 'yes'`; `open` = weder covered noch enforced; `clausesWithoutObligation` = Summe `clauseOutcomes` mit `no_requirement` über Läufe mit Status `confirmed` oder `no_obligation_confirmed`; `sectionsNotDerived` = Sections ohne Lauf; ohne `normId` über alle Pipeline-Normen des Projekts (`normId ?? toNormWorkId(String(standardId))`).
  - `GET /:projectId/requirement-stage/sections?normId=` → `{ success, data: StageSectionView[] }`; `GET /:projectId/requirement-stage/summary[?normId=]` → `{ success, data: RequirementStageSummary }`; beide `viewer`, Flag aus → 404 `{ error: 'requirement stage disabled' }`, fehlende Norm → 404 `{ error: 'norm not found' }`, fehlender `normId` bei `sections` → 400.

- [ ] **Step 1: Failing tests** — Service: `lists sections with clauseCount and null derivation`, `includes derivation with active requirementCount only`, `summary counts covered/enforced/open per active system requirement`, `summary excludes superseded and waived`, `summary counts clausesWithoutObligation only from decided runs`, `summary without normId aggregates all pipeline norms`. Routen: `sections 404 when flag off`, `sections 400 without normId`, `summary 200 shape`.
- [ ] **Step 2: Laufen lassen** — `npx jest requirementStage`; Expected: FAIL.
- [ ] **Step 3: Implementieren** — wie Interfaces.
- [ ] **Step 4: Laufen lassen** — `npx jest requirementStage`; Expected: PASS. Dann Server-Gesamtlauf `npx jest` und `npm run lint --workspace=packages/server`; Expected: keine neuen Fehler gegenüber Task-1-Notiz.
- [ ] **Step 5: Commit** — `feat(THE-847): stage sections and requirement summary endpoints`

### Task 6: Client — Flag-Zustand und Stufen-Tabellen

**Files:**
- Create: `packages/client/src/components/compliance/pipelineStages.ts`
- Modify: `packages/client/src/services/api.ts` (neues `requirementStageAPI`; `requirementsAPI.confirm` Body `regulationId?: string`), `packages/client/src/stores/complianceStore.ts:7-26,130,166,472`, `components/compliance/PipelineStepper.tsx:5-47`, `stores/journeyStore.ts:78-80`, `components/dashboard/ComplianceOverview.tsx:9-25,52`
- Test: `packages/client/src/components/compliance/pipelineStages.test.ts`, `packages/client/src/stores/complianceStore.requirementStage.test.ts`

**Interfaces:**
- Consumes: Endpoints aus Task 1/3/5; shared Typen aus Task 1
- Produces:
  - `requirementStageAPI = { availability(projectId: string), sections(projectId: string, normId: string), summary(projectId: string, normId?: string), decide(projectId: string, body: { normId: string; sectionEId: string; decision: 'no_obligation' | 'all_rejected' }) }` — typisiert mit `api.get<{ success: boolean; data: … }>`.
  - Store: `requirementStageEnabled: boolean` (initial `false`, Reset auf `false`), `loadRequirementStageAvailability(projectId: string): Promise<void>` (Fehler ⇒ `false`). `PipelineState.stage` Union um `'requirements_derived' | 'audit_ready'`.
  - `pipelineStages.ts`: `export interface PipelineStageDef { id: string; label: string; icon: LucideIcon; section: string }`; `export function getPipelineStages(reqStageEnabled: boolean): { stages: PipelineStageDef[]; stageOrder: Record<string, number>; sectionToStageIdx: Record<string, number> }`. Flag aus = exakt die heutigen Werte aus `PipelineStepper.tsx:5-47`. Flag an = Eintrag `{ id: 'requirements_derived', label: 'Requirements', icon: ListChecks, section: 'requirements' }` an Index 1; Folgeindizes +1; `stageOrder.requirements_derived = 1`, `sectionToStageIdx.requirements = 1`.
  - `journeyStore.ts`: `requirements_derived: 0` im `STAGE_ORDER` (Phasen unverändert). `ComplianceOverview.tsx`: Array `['uploaded','requirements_derived','mapped',…]`, `STAGE_LABELS.requirements_derived = 'Requirements'`, Farbe wie `uploaded`.

- [ ] **Step 1: Failing tests** — `getPipelineStages(false) equals today's tables` (Literal-Vergleich mit den heutigen Werten), `getPipelineStages(true) inserts Requirements at index 1 and shifts the rest`, Store: `loadRequirementStageAvailability sets true from API`, `… falls back to false on error`.
- [ ] **Step 2: Laufen lassen** — `cd packages/client && npx vitest run src/components/compliance/pipelineStages.test.ts src/stores/complianceStore.requirementStage.test.ts`; Expected: FAIL.
- [ ] **Step 3: Implementieren** — `PipelineStepper` liest `requirementStageEnabled` aus dem Store und nutzt `getPipelineStages`; restliche Logik (`effectiveMaxIdx`, Klicks) unverändert.
- [ ] **Step 4: Laufen lassen** — gleicher Befehl; Expected: PASS.
- [ ] **Step 5: Commit** — `feat(THE-848): requirement stage flag in client and stage tables`

### Task 7: Review-Komponente aus dem Modal herauslösen

**Files:**
- Create: `packages/client/src/components/compliance/requirementCandidateUi.tsx` (verschoben aus `RequirementsGeneratorModal.tsx:41-162`: `Priority`, `EditableRequirement`, `PRIORITY_BADGE`, `ScorePill`, `AutoTextarea`, `RationaleField`), `packages/client/src/components/compliance/ChainCandidateReview.tsx`
- Modify: `packages/client/src/components/compliance/RequirementsGeneratorModal.tsx` (Block 699-888 durch `<ChainCandidateReview …/>` ersetzen)
- Test: bestehend `RequirementsGeneratorModal.chain.test.tsx` (Regression), neu `ChainCandidateReview.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  export interface ChainCandidateReviewProps {
    candidates: EditableRequirement[];
    chainStats: ChainStats | null;
    durationMs?: number | null;
    elementById: (id: string) => { id: string; name: string; type: string } | undefined;
    onUpdateField: <K extends keyof EditableRequirement>(localId: string, field: K, value: EditableRequirement[K]) => void;
    onRemove: (localId: string) => void;
    onToggleSelect: (localId: string) => void;
    onToggleSelectAll: () => void;
  }
  export function ChainCandidateReview(props: ChainCandidateReviewProps): JSX.Element
  ```
  `data-testid`s (`chain-stats`, `chain-provenance`) bleiben erhalten.

- [ ] **Step 1: Failing test** — `ChainCandidateReview.test.tsx`: `renders chain stats and provenance for chain candidates`, `toggle select calls onToggleSelect with localId`.
- [ ] **Step 2: Laufen lassen** — `npx vitest run src/components/compliance/ChainCandidateReview.test.tsx`; Expected: FAIL.
- [ ] **Step 3: Verschieben + Modal umstellen** (reine Umstrukturierung, keine Verhaltensänderung).
- [ ] **Step 4: Laufen lassen** — `npx vitest run src/components/compliance/ChainCandidateReview.test.tsx src/components/compliance/RequirementsGeneratorModal.chain.test.tsx`; Expected: PASS (alle 6 Bestandstests des Modals unverändert grün).
- [ ] **Step 5: Commit** — `refactor(THE-848): extract ChainCandidateReview from RequirementsGeneratorModal`

### Task 8: Ansicht „Requirements“ mit Batch

**Files:**
- Create: `packages/client/src/components/compliance/RequirementsStagePanel.tsx`
- Modify: `packages/client/src/components/compliance/CompliancePage.tsx:34-36,121-212`, `packages/client/src/components/compliance/ComplianceSidebar.tsx:23-45,66-109`
- Test: `packages/client/src/components/compliance/RequirementsStagePanel.test.tsx`

**Interfaces:**
- Consumes: `requirementStageAPI` (Task 6), `requirementsAPI.generate/confirm`, `normsAPI.getSection`, `ChainCandidateReview` (Task 7), `pipelineStates` aus dem Store, `toNormWorkId` aus `@thearchitect/shared`
- Produces:
  - `export default function RequirementsStagePanel(): JSX.Element` (liest `projectId` aus `useParams`)
  - `export const REQUIREMENT_BATCH_CLAUSE_CAP = 200;`
  - `export function estimateAiCalls(clauseCount: number): { min: number; typical: number }` → `{ min: clauseCount, typical: clauseCount * 2 }`
  - `export async function runDerivationBatch(args: { sections: StageSectionView[]; derive: (eId: string) => Promise<void>; signal: AbortSignal; onProgress: (done: number, total: number, eId: string, error?: string) => void; sleep?: (ms: number) => Promise<void> }): Promise<{ completed: string[]; failed: Array<{ eId: string; error: string }>; stoppedBy?: 'abort' | 'rate_limit' }>` — sequenziell; HTTP 429 → einmal `retryAfter` Sekunden (aus Antwort, Default 60) warten, erneut; zweites 429 → `stoppedBy: 'rate_limit'`; andere Fehler (z. B. 409) → in `failed`, weiter mit dem nächsten; `signal.aborted` vor jedem Abschnitt prüfen.

Verhalten der Ansicht:
- Standard-Auswahl aus `pipelineStates` (Schlüssel `ps.normId ?? toNormWorkId(ps.standardId)`), Name über bestehende Portfolio-/Norm-Daten.
- Tabelle der Abschnitte mit Status-Badges `Not derived` · `Proposal open` · `Confirmed (n)` · `No obligation` · `All rejected`, Klauselzahl, Aktion „Derive“.
- „Derive all open sections“: offene = ohne Lauf; Abschnitte mit `preview_open` nur nach Rückfrage. Vor dem Start Dialog mit Summe der Klauseln und `estimateAiCalls`; über `REQUIREMENT_BATCH_CLAUSE_CAP` zusätzliche Bestätigung. Fortschritt, „Cancel“.
- Review je Abschnitt mit `ChainCandidateReview`; „Confirm selected“ ruft `requirementsAPI.confirm(projectId, { normId, sectionEId, sourceParagraph: (await normsAPI.getSection(...)).data.data.text.slice(0, 5000), requirements })` **ohne** `regulationId`; „No obligation“ / „Reject all“ rufen `requirementStageAPI.decide`. Danach Abschnittsliste + `loadPipelineStatus` neu laden.
- Knopf „Paste a single paragraph“ öffnet den bestehenden `RequirementsGeneratorModal`.
- `CompliancePage`: `'requirements'` in `PIPELINE_SECTIONS`; `{activeSection === 'requirements' && <RequirementsStagePanel />}`. `ComplianceSidebar`: Eintrag `{ id: 'requirements', label: 'Requirements', icon: ListChecks, group: 'cover' }` direkt nach `standards`, nur wenn `requirementStageEnabled`.

- [ ] **Step 1: Failing tests** (Mock-Muster `RequirementsGeneratorModal.chain.test.tsx:11-34`):
  - `runDerivationBatch retries once after 429 then continues` (fake `sleep`, Aufruf mit `60_000` geprüft)
  - `runDerivationBatch stops with rate_limit on second 429 and keeps completed sections`
  - `runDerivationBatch records 409 as failed and continues with the next section`
  - `runDerivationBatch stops on abort before the next section`
  - `estimateAiCalls(37) returns { min: 37, typical: 74 }`
  - `panel lists sections with status badges from requirementStageAPI.sections`
  - `confirm sends normId and sectionEId without regulationId`
  - `batch above 200 clauses asks for extra confirmation`
- [ ] **Step 2: Laufen lassen** — `npx vitest run src/components/compliance/RequirementsStagePanel.test.tsx`; Expected: FAIL.
- [ ] **Step 3: Implementieren** — wie oben.
- [ ] **Step 4: Laufen lassen** — gleicher Befehl; Expected: PASS.
- [ ] **Step 5: Commit** — `feat(THE-848): Requirements stage view with batch derivation`

### Task 9: Zähler, Toolbar-Navigation, Gesamtprüfung

**Files:**
- Create: `packages/client/src/components/compliance/RequirementStageCounter.tsx`
- Modify: `RequirementsStagePanel.tsx` (Zähler je Norm), `CompliancePage.tsx` (Zähler unter dem Stepper, wenn `showStepper && requirementStageEnabled`), `components/ui/Sidebar.tsx` (~L536-556, kompakter Zähler **unter** den unveränderten Tiles), `components/ui/MainLayout.tsx:30-89`, `components/ui/Toolbar.tsx` (Tooltip-Text)
- Test: `packages/client/src/components/compliance/RequirementStageCounter.test.tsx`, `packages/client/src/components/ui/MainLayout.requirements.test.tsx`

**Interfaces:**
- Consumes: `requirementStageAPI.summary`, Store-Flag
- Produces: `export function RequirementStageCounter(props: { projectId: string; normId?: string; variant: 'full' | 'compact' }): JSX.Element | null` — rendert `null`, wenn Flag aus. Beschriftung: `Requirements` · `covered` · `enforced` · `open`; bei `full` zusätzlich `clauses without obligation` und `sections not derived`.
- MainLayout: `onOpenRequirementsGenerator={projectId ? () => (requirementStageEnabled ? navigate(`/project/${projectId}/compliance/requirements`) : setShowRequirementsGenerator(true)) : undefined}`; `loadRequirementStageAvailability(projectId)` beim Projektwechsel. Toolbar-Tooltip bei aktivem Flag: „Requirements — derive the ISO requirement chain in the conformance pipeline“.

- [ ] **Step 1: Failing tests** — `counter renders null when flag off`, `counter shows covered/enforced/open from summary`, `compact variant omits section counts`, MainLayout: `Requirements button navigates to compliance/requirements when flag on`, `opens modal when flag off`.
- [ ] **Step 2: Laufen lassen** — `npx vitest run src/components/compliance/RequirementStageCounter.test.tsx src/components/ui/MainLayout.requirements.test.tsx`; Expected: FAIL.
- [ ] **Step 3: Implementieren.**
- [ ] **Step 4: Gesamtprüfung** — `cd /home/user/TheArchitect && npm run build && npm run lint && npm run test`; Expected: Build grün (Reihenfolge shared → server → client), keine neuen Lint-Fehler, alle Suiten grün bzw. nur der in Task 1 dokumentierte Vorbestand.
- [ ] **Step 5: Sichtprüfung im Browser** (Skill `run`) mit `PIPELINE_REQ_STAGE=true`: Toolbar „Requirements“ → Ansicht; einen Abschnitt eines Upload-Standards ableiten (mit gestubbtem Anthropic-Client oder echtem Key), bestätigen; Stepper zeigt „Requirements“ als erreicht; Zähler zeigt die Anforderung als `open`. Mit Flag `false`: Stepper, Sidebar, Toolbar wie vorher (Screenshot-Vergleich).
- [ ] **Step 6: Commit** — `feat(THE-848): requirement counter and toolbar navigation`

---

## RVTM (THE-847 / THE-848 → Task → Test)

| REQ-Kriterium | Task | Test |
|---|---|---|
| 847: Stufe in allen Stufen-Tabellen, Journey-Phasen gleich | 1, 6 | `compliance-pipeline` enum; `pipelineStages.test` |
| 847: Enum ein Release vor Einschalten, Stufe nur bei Flag | 1, 3 | `markRequirementsDerived … flag off` |
| 847: Stufe mit normalisiertem Schlüssel, nie zurück | 3 | `… upload-standard`, `… corpus`, `… never moves mapped back` |
| 847: Ableitungslauf mit Status, Stats, Grund je Klausel | 2, 4 | `deriveChain reports one outcome per clause`; `recordPreview …` |
| 847: „Keine Pflicht“ nur nach Mensch | 4 | `recordDecision rejects when not preview_open` |
| 847: Re-Ableitung ersetzt, löscht nichts | 4 | `recordConfirm supersedes only …` |
| 847: Endpoint Abschnitte mit Zustand | 5 | `lists sections …`, `sections 404 when flag off` |
| 847: Flag aus byte-gleich | 1, 4, 6 | `flag off: …`-Tests |
| 848: Ansicht, Stepper, Sidebar | 6, 8 | `pipelineStages.test`, `panel lists sections …` |
| 848: Ableiten je Abschnitt + Batch, Upload und Korpus, normId-Confirm | 8 | `confirm sends normId … without regulationId`, Batch-Tests |
| 848: Kosten, Deckel, Rate-Limit, Abbruch | 8 | `estimateAiCalls`, `… above 200 clauses`, 429-/Abort-Tests |
| 848: Review mit Provenienz + 68,8 %-Hinweis | 7 | `ChainCandidateReview.test`, Modal-Regression |
| 848: Einzelparagraph-Weg erhalten | 8, 9 | `opens modal when flag off`; Knopf im Panel |
| 848: Toolbar navigiert | 9 | `MainLayout.requirements.test` |
| 848: Zähler neben Bestandskacheln | 5, 9 | `summary …`, `RequirementStageCounter.test` |

---

## Ergebnis der Umsetzung (29.11.2026, subagent-driven)

Commits `19ca6fe..d402f12` auf `claude/lucid-pasteur-0q2iid`. Jede Task mit Review; Abschluss-Review über den ganzen Branch + eine Korrekturrunde (F1–F9), Re-Review sauber. Tests: Client 789/789; Server nur die 11 vorbestehenden Fehler (13 Suiten); `tsc` und `npm run build` grün. Lint repo-weit kaputt (kein `eslint.config.*`, vorbestehend). Browser-Sichtprüfung (Task 9 Step 5) **nicht** durchgeführt — braucht MongoDB/Neo4j/Redis.

### Controller-Entscheidungen
- **R1** Ersetzen nur für Ketten-Anforderungen mit `createdAt < derivedAt` und `_id` außerhalb der bereits bestätigten Ids; Client bestätigt > 20 in Paketen ≤ 20.
- **R2** Flag-aus-Tabellen byte-gleich (später durch F5 um `requirements_derived: 0` ergänzt).
- **R3** `requirements_derived` in die `$in`-Listen von `roadmap.routes.ts` / `standards.routes.ts`.
- **R4** `clauseOutcomes` in der Generate-Antwort und `$unset supersededAt` nur bei aktivem Flag (Spec schlägt Plan-Text „immer“).
- **R5** Stepper-Test mit Flag an; Flag beim Projektwechsel zurücksetzen, dann neu laden.
- **R6** Rate-Limit-Wartezeit > 120 s → Batch stoppt sofort; sonst abbrechbare Wartezeit.
- **F1–F9** (Abschluss-Review): Titelkonflikt zwischen Abschnitten → 409 + Suffix „(§ n)“; letzte Entscheidung bleibt bei Neu-Ableitung erhalten, „No obligation“ ersetzt aktive Anforderungen, „Reject all“ stellt vorherige Entscheidung wieder her; „No obligation“ bei unlesbaren Klauseln gesperrt; Hinweis „Truncated“ ab 12.000 Zeichen; Flag-aus-Stepper kennt `requirements_derived`; Modal-Bestätigen legt keinen Pipeline-Zustand mehr an; Kostentext; „Derive all“ während Einzel-Ableitung gesperrt; Typprüfung `complianceMappingAPI.confirm` zurückgenommen.

### Vor dem Einschalten in Prod (Folge-Tickets)
1. Zeitüberschreitung: Client-Timeout 120 s reicht für große Abschnitte nicht (≥ 1 LLM-Aufruf je Klausel) — längeres Timeout, Klausel-Deckel je Aufruf oder Server-Job.
2. Rückverfolgung (`traceability.service.ts` forward/backward) und Modell-Projektion (`requirementProjection.service.ts`) ignorieren `supersededAt`.
3. Batch-Ergebnisse leben nur im Komponenten-State — in den Store (Schlüssel Projekt|Norm|Abschnitt), Warnung beim Verlassen.
4. Projektweiter Zähler lädt je Norm sequenziell den Volltext (N+1) und doppelt — parallel/zählend.
5. Pre-Flight BSH: vorhandene Ketten-Anforderungen prüfen, Vorher/Nachher-Zahlen aller Kacheln; Rollback-Runbook (Image-Rollback hinter dieses Release nach Einschalten nicht unterstützt; Notfall-Skript `requirements_derived → uploaded`); Flag in VPS-Compose/Env.
6. Browser-Sichtprüfung mit Flag an/aus, sobald ein Stack verfügbar ist.

### Kleinere offene Punkte (gesammelt)
Import-Zyklus `activeRequirement.ts` ↔ `compliance-pipeline.service.ts`; `no_obligation`-Ersetzen nicht atomar mit Statuswechsel; Statistik nach „Reject all“-Wiederherstellung zeigt den verworfenen Lauf; `recordConfirm` nicht atomar; `includeSuperseded` ungeprüft aus der Query; Availability-Loader ohne Projekt-Guard; `runBatch`-Abbruch-Guard wirkungslos (verirrtes `loadSections`); `retryAfter` nicht als Zahl validiert; axios-429-Interceptor retryt zusätzlich; ungenutzte Icon-Importe im Modal; dünne Tests (ChainCandidateReview, Icons im Stepper-Test, Roadmap-`$in`); 404-Antworten ohne `success:false`; `normId` beim Schreiben nicht normalisiert; Audit des Ersetzens ohne `supersededBy`.
