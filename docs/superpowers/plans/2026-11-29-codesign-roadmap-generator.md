# Co-Design im Roadmap-Generator — Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Roadmap-Generator wählt je Element eine Lösungsoption und einen Planungsschritt so, dass Kapazität, Deadline und Budget eingehalten werden und Budget + Cost of Delay minimal ist.

**Architecture:** Ein reines, I/O-freies Planungsmodul in `packages/shared/src/codesign/` (Typen, Pareto, Graph-Vorrang, Suche, Wellen-Bündelung). Der Server speichert Optionen als `:DesignOption`-Knoten in Neo4j, führt die Suche in einem Worker-Thread aus und ersetzt in `generateRoadmap` die Kahn-Wellenbildung durch den Planer. Der Client erfasst Optionen im PropertyPanel und zeigt Grenzen, Schritte, Alternativen und Lockerungen im RoadmapPanel.

**Tech Stack:** TypeScript (strict), Express, neo4j-driver (`runCypher`), Mongoose (`TransformationRoadmap`, Felder `Mixed`), Node `worker_threads`, Jest + ts-jest (Server), Vitest + Testing Library (Client), Zod.

> **Status 2026-11-29: BLOCKIERT durch Pre-Flight.** Der Plan wurde vor dem Pre-Flight geschrieben (Prozessfehler). Nicht ausführen, bevor das Entscheidungs-Ticket geschlossen ist.

**Spec:** `docs/superpowers/specs/2026-11-29-codesign-roadmap-generator-design.md` (vom User abgenommen am 2026-11-29). Der Plan argumentiert aus der Spec; bei Widerspruch gilt die Spec.

## Global Constraints

- Neues Neo4j-Label `:DesignOption`, Kante `(:DesignOption)-[:OPTION_FOR]->(:ArchitectureElement)`. Optionen tragen **nie** das Label `:ArchitectureElement`.
- Option: `budget ≥ 0` (EUR), `fte > 0`, `months` ganzzahlig `≥ 1`.
- Standard-Kapazität nach Strategie: `conservative: 6`, `balanced: 10`, `aggressive: 15` FTE. Standard-Teamgröße implizite Option: `2`. Implizite FTE = `min(defaultTeamFte, fteCapacity)`.
- Implizite Monate = `max(1, ceil(estimatedHours / (160 × fte)))`. Topologie- und Friktionsmultiplikatoren nur auf implizite Optionen.
- 1 Monat = `52/12` Wochen. Cost of Delay = Σ `costOfDelayPerWeek × Abschlussmonat × 52/12`.
- Zielfunktion: minimiere `totalBudget + costOfDelay`. Tie-Breaks: `totalMonths`, dann `peakFte`, dann Strategie-Regel (Task 3).
- Harte Grenzen: `peakFte ≤ fteCapacity`, `totalMonths ≤ deadlineMonths`, `totalBudget ≤ budgetCap`. `maxWaves` (2–8) wirkt nur auf die Darstellung.
- Suche im Worker-Thread, harte Zeitgrenze **20 s**; danach bester bisheriger Plan, markiert `isApproximate: true`.
- Leistungsziel: 200 Kandidaten × 4 Optionen < 10 s.
- `config.engine = 'codesign-v1'` an neuen Roadmaps. Unzulässige Roadmaps: `status: 'completed'`, `waves: []`, `summary.codesign.feasible = false` mit `relaxations`.
- UI-Texte Englisch, Dark Theme (`bg-[#0f172a]`, `border-[#334155]`, Akzent `#7c3aed`). Fehlermeldungen Englisch.
- Shared muss vor Server und Client gebaut sein: `npm run build -w @thearchitect/shared`.

## Review Focus

1. **Alle Optionen eines Elements über der Kapazität** → kein Absturz, `feasible: false`, Lockerung `fteCapacity` = kleinste Options-FTE dieses Elements. Test in Task 4.
2. **Alte Roadmap ohne `summary.codesign`** im Client → RoadmapPanel rendert wie bisher, ohne Codesign-Kopf. Test in Task 10.
3. **Zyklus aus Rückbau- und Migrations-Kandidat** → Block landet in der Migrationsphase, ein Schritt, kein Endlosloop. Test in Task 2.
4. **Element ohne Kostendaten (0 Stunden, 0 €)** → implizite Option `budget 0`, `months 1`, Plan zulässig. Test in Task 1.
5. **Zeitgrenze erreicht** → bester bisheriger Plan mit `isApproximate: true`, kein Fehler; ohne jeden vollständigen Plan bis zur Zeitgrenze → `feasible: false` mit Hinweis `timedOut: true`. Test in Task 3.

---

### Task 1: Shared-Grundlagen — Typen, Standardwerte, Pareto, implizite Option

**Files:**
- Create: `packages/shared/src/codesign/types.ts`, `packages/shared/src/codesign/defaults.ts`, `packages/shared/src/codesign/pareto.ts`, `packages/shared/src/codesign/index.ts`
- Create: `packages/shared/src/types/designOption.types.ts`
- Modify: `packages/shared/src/index.ts` (Exporte `./codesign` und `./types/designOption.types` ergänzen)
- Test: `packages/server/src/__tests__/codesign-basics.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export interface PlanOption { id: string; name: string; budget: number; fte: number; months: number; isImplicit: boolean }
  export type PlanItemKind = 'migrate' | 'retire';
  export interface PlanItem { id: string; options: PlanOption[]; dependsOn: string[]; kind: PlanItemKind; costOfDelayPerWeek: number; riskScore: number }
  export interface PlanConstraints { fteCapacity: number; deadlineMonths?: number; budgetCap?: number }
  export type ConstraintKey = 'fteCapacity' | 'deadlineMonths' | 'budgetCap';
  export interface PlanAssignment { itemId: string; optionId: string }
  export interface PlanStep { index: number; months: number; fte: number; assignments: PlanAssignment[] }
  export interface PlanMetrics { totalBudget: number; totalMonths: number; peakFte: number; costOfDelay: number; totalValue: number }
  export interface ScheduledPlan { steps: PlanStep[]; metrics: PlanMetrics }
  export interface PlanAlternative extends ScheduledPlan { lostBecause: string; isApproximate: boolean }
  export interface Relaxation { constraint: ConstraintKey; requiredValue: number }
  export type PlanObjective = 'totalValue' | 'peakFte' | 'totalMonths' | 'totalBudget';
  export interface PlanSearchOptions { objective?: PlanObjective; maxStates?: number; maxReadyForExactEnumeration?: number; alternatives?: number; deadlineAt?: number; strategy?: 'conservative' | 'balanced' | 'aggressive' }
  export interface PlanResult { feasible: boolean; best: ScheduledPlan | null; alternatives: PlanAlternative[]; bindingConstraints: ConstraintKey[]; relaxations: Relaxation[]; isApproximate: boolean; timedOut: boolean }
  ```
- Produces (`defaults.ts`): `DEFAULT_FTE_CAPACITY: Record<RoadmapStrategy, number>` (6/10/15), `DEFAULT_TEAM_FTE = 2`, `WEEKS_PER_MONTH = 52 / 12`, `HOURS_PER_FTE_MONTH = 160`, `implicitOption(elementId: string, estimatedCost: number, estimatedHours: number, fteCapacity: number, defaultTeamFte?: number): PlanOption` (id `implicit:<elementId>`, name `'Current plan'`).
- Produces (`pareto.ts`): `dominates(a: PlanMetrics, b: PlanMetrics): boolean` über `totalBudget, totalMonths, costOfDelay, peakFte` (≤ überall, < mindestens einmal); `paretoFilter<T>(xs: T[], metrics: (x: T) => PlanMetrics): T[]`.
- Produces (`designOption.types.ts`): `interface DesignOption { id; projectId; elementId; name; description?: string; budget; fte; months; provenance?: Provenance; createdBy?: string; createdAt: string; updatedAt: string }`.

- [ ] **Step 1: Failing Tests schreiben** in `codesign-basics.test.ts` (Import aus `@thearchitect/shared`):
  - `implicitOption('e1', 120000, 640, 10)` → `{ budget: 120000, fte: 2, months: 2, isImplicit: true, id: 'implicit:e1' }`
  - `implicitOption('e1', 0, 0, 10)` → `{ budget: 0, months: 1 }` (Review Focus 4)
  - `implicitOption('e1', 50000, 320, 1)` → `fte: 1`, `months: 2` (Kappung auf Kapazität)
  - `DEFAULT_FTE_CAPACITY` gleich `{ conservative: 6, balanced: 10, aggressive: 15 }`
  - `dominates` wahr für (1,1,1,1) vs (1,2,1,1); falsch für gleiche Metriken; falsch für unvergleichbar (budget besser, Monate schlechter)
  - `paretoFilter` auf K2-Optionen aus der Spec (als Metriken: budget, months, fte, cod 0) liefert A, B, C und nicht D
- [ ] **Step 2: Laufen lassen, Fehlschlag prüfen.** Run: `npm run build -w @thearchitect/shared; cd packages/server && npx jest src/__tests__/codesign-basics.test.ts` · Expected: FAIL (Build- oder Importfehler, Exporte fehlen)
- [ ] **Step 3: Implementieren** gemäß Interfaces. `months` per `Math.max(1, Math.ceil(hours / (HOURS_PER_FTE_MONTH * fte)))`.
- [ ] **Step 4: Bauen und Tests grün.** Gleiches Kommando · Expected: PASS
- [ ] **Step 5: Commit** `feat(codesign): Planungs-Typen, Standardwerte, Pareto und implizite Option`

### Task 2: Shared — Vorrangregeln und Zyklus-Blöcke

**Files:**
- Create: `packages/shared/src/codesign/precedence.ts`
- Test: `packages/server/src/__tests__/codesign-precedence.test.ts`

**Interfaces:**
- Consumes: `PlanItem` (Task 1)
- Produces:
  ```ts
  export interface PlanBlock { id: string; itemIds: string[]; kind: PlanItemKind; predecessors: string[] /* Block-IDs */ }
  export function buildBlocks(items: PlanItem[]): PlanBlock[]
  ```
  Regeln: Abhängigkeiten auf Elemente außerhalb von `items` werden ignoriert. Migration: Vorgänger = Blöcke der `dependsOn`. Rückbau: Kante umgekehrt (hängt e von d ab und beide sind Rückbau, ist **e** Vorgänger von d). Jeder Rückbau-Block hat zusätzlich **alle** Migrations-Blöcke als Vorgänger. Zyklen per Tarjan-SCC zu einem Block; ein Block mit gemischten Arten ist `migrate`. Block-ID = sortierte, mit `|` verbundene Item-IDs.

- [ ] **Step 1: Failing Tests:**
  - Kette a←b←c (Migration): Vorgänger b = [a], c = [b]
  - Rückbau x hängt von y ab (beide retire): Vorgänger von y enthält x
  - Rückbau-Block hat Migrations-Blöcke als Vorgänger
  - Zyklus p↔q (migrate) → genau ein Block `p|q`
  - Zyklus r↔s mit r migrate, s retire → ein Block `r|s`, `kind: 'migrate'` (Review Focus 3)
  - Abhängigkeit auf unbekannte ID wird ignoriert
- [ ] **Step 2: Fehlschlag prüfen.** `npm run build -w @thearchitect/shared; cd packages/server && npx jest src/__tests__/codesign-precedence.test.ts` · Expected: FAIL
- [ ] **Step 3: `buildBlocks` implementieren** (Tarjan iterativ, keine Rekursion, damit 200+ Knoten keinen Stack-Overflow erzeugen).
- [ ] **Step 4: Tests grün.** · Expected: PASS
- [ ] **Step 5: Commit** `feat(codesign): Vorrangregeln mit Rückbau-Semantik und Zyklus-Blöcken`

### Task 3: Shared — Suche (Kern)

**Files:**
- Create: `packages/shared/src/codesign/planner.ts`
- Test: `packages/server/src/__tests__/codesign-planner.test.ts`

**Interfaces:**
- Consumes: Task 1, `buildBlocks` (Task 2)
- Produces: `export function planRoadmap(items: PlanItem[], constraints: PlanConstraints, opts?: PlanSearchOptions): PlanResult` — in dieser Task nur `feasible`, `best`, `isApproximate`, `timedOut` befüllt; `alternatives`, `bindingConstraints`, `relaxations` als leere Arrays (Task 4 füllt sie).

**Verfahren** (vom Plan festgelegt, weil Signatur und Tests es nicht bestimmen):
```
Zustand: done (Set Block-IDs), steps[], budget, elapsed, cod, peakFte, riskOrder
Start: leerer Zustand
Solange es unfertige Zustände gibt:
  für jeden Zustand: ready = Blöcke, deren Vorgänger alle in done sind
    Kandidaten-Schritte:
      wenn |ready| ≤ maxReadyForExactEnumeration (Default 10):
        alle nichtleeren Teilmengen von ready × alle Optionskombinationen
        (je Item eines Blocks eine Option), mit Σfte ≤ fteCapacity
      sonst: gierig packen (Blöcke nach costOfDelayPerWeek/fte absteigend,
        je Block günstigste passende Option), 3 Varianten (CoD-, Budget-,
        Dauer-Priorität); Zustand isApproximate = true
    neuer Zustand: elapsed += max months; cod += Σ CoD(Items) × elapsed × 52/12;
      budget += Σ budget; peakFte = max(peakFte, Σ fte)
    verwerfen, wenn budget > budgetCap oder elapsed > deadlineMonths
  Je identischem done-Set nur Pareto-optimale Zustände (dominates, Task 1) behalten
  Mehr als maxStates (Default 2000) Zustände: nach objective + untere Schranke
    (Σ billigste Restoption-Budgets) kürzen → isApproximate = true
  Vollständige Zustände (done = alle Blöcke) sammeln
  Date.now() > deadlineAt: abbrechen → timedOut = true, isApproximate = true
Bester vollständiger Zustand nach objective (Default totalValue), dann
  totalMonths, dann peakFte, dann Strategie-Tie-Break:
  conservative: maximiere Σ riskScore × stepIndex (riskante Elemente später),
  balanced/aggressive: minimiere Σ riskScore × stepIndex
```
Eine erfasste Option mit `fte > fteCapacity` wird vorab entfernt; hat ein Item danach keine Option, ist das Ergebnis `feasible: false`.

- [ ] **Step 1: Failing Tests** (Budgets in EUR, Omnichannel-Zahlen aus der Spec, K2 und T2 ohne Abhängigkeit, CoD 0):
  - `fteCapacity 6, deadlineMonths 10` → `best` hat 2 Schritte; K2 = B, T2 = X; `metrics` = `{ totalBudget: 2_600_000, peakFte: 6, totalMonths: 10 }`
  - `fteCapacity 6, deadlineMonths 9` → 1 Schritt mit K2 = C, T2 = Y; `totalBudget 2_900_000` (entspricht „nur parallel" aus der Spec)
  - CoD-Fall (`fteCapacity 10`, keine Deadline): ein Item P mit Optionen slow (1_000_000 €, 2 FTE, 12 M) und fast (1_200_000 €, 2 FTE, 6 M); `costOfDelayPerWeek 0` → slow (Gesamtwert 1_000_000); `costOfDelayPerWeek 10_000` → fast (Gesamtwert 1_460_000 statt 1_520_000)
  - Abhängigkeit b→a: a liegt in einem früheren Schritt als b
  - Kapazität 1, Option fte 2 einziges → `feasible: false`
  - `maxStates: 1` bei 6 unabhängigen Items mit je 2 Optionen → `isApproximate: true`, `feasible: true`
  - `deadlineAt: Date.now() - 1` → `timedOut: true`; ist trotzdem ein vollständiger Plan entstanden, `feasible: true` mit `isApproximate: true`, sonst `feasible: false` (Review Focus 5)
- [ ] **Step 2: Fehlschlag prüfen.** `npm run build -w @thearchitect/shared; cd packages/server && npx jest src/__tests__/codesign-planner.test.ts` · Expected: FAIL
- [ ] **Step 3: `planRoadmap` implementieren** nach obigem Verfahren. Zeitprüfung mindestens einmal je Expansionsrunde.
- [ ] **Step 4: Tests grün.** · Expected: PASS
- [ ] **Step 5: Commit** `feat(codesign): Suche über Optionen und Planungsschritte mit Pareto-Beschneidung`

### Task 4: Shared — Alternativen, bindende Grenzen, Lockerungen, Wellen-Bündelung

**Files:**
- Modify: `packages/shared/src/codesign/planner.ts`
- Create: `packages/shared/src/codesign/grouping.ts`
- Test: `packages/server/src/__tests__/codesign-explain.test.ts`

**Interfaces:**
- Consumes: Task 3
- Produces:
  - `planRoadmap` füllt jetzt `alternatives` (bis `opts.alternatives`, Default 3), `bindingConstraints`, `relaxations`.
    - Alternative = bester vollständiger Zustand je **Options-Signatur** (sortierte `itemId:optionId`), Signatur ≠ Gewinner. `lostBecause`: englischer Satz mit der größten Differenz, z. B. `"€300,000 higher total value"`, `"violates nothing but takes 3 months longer at equal value"`. `isApproximate` erbt vom Lauf.
    - Bindend: `peakFte === fteCapacity`, `totalMonths === deadlineMonths`, `totalBudget === budgetCap`.
    - Bei `feasible: false`: je gesetzter Grenze ein Lauf mit dieser Grenze = `Infinity` und `objective` = zugehörige Metrik (`peakFte`/`totalMonths`/`totalBudget`); zulässig → `Relaxation { constraint, requiredValue: best.metrics[...] }`. Die Lockerungsläufe selbst berechnen keine Lockerungen.
  - `grouping.ts`: `export function groupStepsIntoWaves(steps: PlanStep[], maxWaves: number): number[][]` — aufeinanderfolgende Schritt-Indizes, höchstens `maxWaves` Gruppen, keine leere Gruppe; Ziel: Monatssummen der Gruppen möglichst gleich (gierig: nächste Gruppe schließen, sobald kumulierte Monate ≥ Gesamtmonate × k / Gruppenzahl).

- [ ] **Step 1: Failing Tests:**
  - Omnichannel (6 FTE, 10 M): `alternatives[0]` hat Signatur ≠ B/X; `bindingConstraints` enthält `fteCapacity` und `deadlineMonths`
  - Omnichannel mit `fteCapacity 6, deadlineMonths 5` → `feasible: false`; `relaxations` enthält `{ constraint: 'deadlineMonths', requiredValue: 9 }`
  - Item mit Optionen fte 8 und fte 12 bei Kapazität 6 → `relaxations` enthält `{ constraint: 'fteCapacity', requiredValue: 8 }` (Review Focus 1)
  - `groupStepsIntoWaves` mit 9 Schritten à 1 Monat, `maxWaves 4` → 4 Gruppen, zusammen alle 9 Indizes in Reihenfolge; mit 2 Schritten, `maxWaves 4` → 2 Gruppen
- [ ] **Step 2: Fehlschlag prüfen.** `npm run build -w @thearchitect/shared; cd packages/server && npx jest src/__tests__/codesign-explain.test.ts` · Expected: FAIL
- [ ] **Step 3: Implementieren** gemäß Interfaces.
- [ ] **Step 4: Tests grün, Tasks 1–3 weiterhin grün.** `npx jest src/__tests__/codesign-` · Expected: PASS
- [ ] **Step 5: Commit** `feat(codesign): Alternativen, bindende Grenzen, Lockerungen und Wellen-Bündelung`

### Task 5: Lasttest des Planers

**Files:**
- Test: `packages/server/src/__tests__/codesign-planner.perf.test.ts`

**Interfaces:**
- Consumes: `planRoadmap` (Task 4)

- [ ] **Step 1: Test schreiben:** deterministischer Generator (fester Seed, z. B. Mulberry32) für 200 Items × 4 Optionen (budget 50k–2M, fte 1–6, months 1–12, CoD 0–20k), zufälliger DAG mit ≤ 2 Abhängigkeiten je Item, `fteCapacity 15`, `deadlineMonths 60`. Assertions: Laufzeit < 10_000 ms, `feasible: true`. Laufzeit und `isApproximate` per `console.log` ausgeben.
- [ ] **Step 2: Ausführen.** `cd packages/server && npx jest src/__tests__/codesign-planner.perf.test.ts` · Expected: PASS. Bei FAIL: Defaults `maxStates` / `maxReadyForExactEnumeration` in `planner.ts` senken, bis bestanden; gewählte Werte im Commit nennen.
- [ ] **Step 3: Commit** `test(codesign): Lasttest 200 Kandidaten × 4 Optionen unter 10 s`

### Task 6: Server — DesignOption-Speicher, API und Löschpfade

**Files:**
- Create: `packages/server/src/services/designOption.service.ts`
- Modify: `packages/server/src/routes/architecture.routes.ts` (vier Routen neben dem Element-Update bei Zeile ~698)
- Modify (Löschpfade; vor Beginn mit `grep -rn "DETACH DELETE\|DELETE e\b" packages/server/src` gegenprüfen): `routes/architecture.routes.ts:870`, `services/remediation-apply.service.ts:221`, `services/upload.service.ts:684`, `routes/workspace.routes.ts:90`, `routes/demo.routes.ts:421`, `services/workspace-integrity.service.ts:237`, `services/redundancyResolution.service.ts:117`, `services/wfcomp/persist.ts:45`, `services/policy-graph.service.ts:106`
- Test: `packages/server/src/__tests__/design-options.routes.test.ts` (Integrationstest gegen laufenden Server wie `roadmap.test.ts`)

**Interfaces:**
- Produces (`designOption.service.ts`):
  ```ts
  export const DesignOptionInputSchema // Zod: name 1..200, description ≤2000 optional, budget ≥0, fte >0, months int ≥1
  export type DesignOptionInput = z.infer<typeof DesignOptionInputSchema>
  export async function listDesignOptions(projectId: string, elementId: string): Promise<DesignOption[]>
  export async function createDesignOption(projectId: string, elementId: string, input: DesignOptionInput, userId: string): Promise<DesignOption>
  export async function updateDesignOption(projectId: string, elementId: string, optionId: string, input: DesignOptionInput): Promise<DesignOption | null>
  export async function deleteDesignOption(projectId: string, elementId: string, optionId: string): Promise<boolean>
  export async function loadDesignOptionsForProject(projectId: string): Promise<Map<string, DesignOption[]>> // elementId → Optionen
  export async function moveDesignOptions(projectId: string, fromElementId: string, toElementId: string): Promise<number>
  export async function deleteOrphanDesignOptions(projectId: string): Promise<number>
  export const DETACH_ELEMENT_OPTIONS_CYPHER: string // Fragment: 'OPTIONAL MATCH (e)<-[:OPTION_FOR]-(o:DesignOption) DETACH DELETE o' – vor dem DETACH DELETE e einzufügen, Variable e
  ```
- Routen (Prefix `/api/projects`): `GET|POST /:projectId/elements/:elementId/design-options`, `PUT|DELETE /:projectId/elements/:elementId/design-options/:optionId`. GET: `requireProjectAccess('viewer')`; Schreiben: `requireProjectAccess('editor')`, `requirePermission(PERMISSIONS.ELEMENT_UPDATE)`, `audit({ action: 'create_design_option' | 'update_design_option' | 'delete_design_option', entityType: 'element' })`. Antwortformat `{ success, data }` wie im Router. 404, wenn Element nicht existiert; 400 mit Zod-Fehler.

- [ ] **Step 1: Failing Tests** (`design-options.routes.test.ts`, Setup wie `roadmap.test.ts`):
  - POST gültige Option → 201, `data.id` gesetzt; GET listet sie
  - POST `months: 0` → 400; `fte: 0` → 400; `budget: -1` → 400
  - PUT ändert `budget`; DELETE → GET leer
  - POST auf unbekanntes Element → 404
  - Viewer darf GET, nicht POST (403)
  - Element löschen (bestehende DELETE-Route) → Cypher-Check `MATCH (o:DesignOption {elementId: $id}) RETURN count(o)` = 0
  - Element-Liste `GET /:projectId/elements` enthält keine Option
- [ ] **Step 2: Fehlschlag prüfen.** Server starten (`npm run dev` im Root), dann `cd packages/server && npx jest src/__tests__/design-options.routes.test.ts --forceExit` · Expected: FAIL (404 auf neue Routen)
- [ ] **Step 3: Service und Routen implementieren.** IDs per `crypto.randomUUID()`. Properties top-level, nicht in `metadataJson`.
- [ ] **Step 4: Alle Löschpfade umstellen:** `DETACH_ELEMENT_OPTIONS_CYPHER` vor jedes `DETACH DELETE` auf `:ArchitectureElement` (bei `FOREACH`-Varianten entsprechend über `collect`). In `redundancyResolution` vor dem Löschen `moveDesignOptions(source → target)`. In `workspace-integrity.service.ts` beim Integritätslauf zusätzlich `deleteOrphanDesignOptions`.
- [ ] **Step 5: Tests grün.** · Expected: PASS
- [ ] **Step 6: Commit** `feat(codesign): DesignOption-Speicher, CRUD-API und Mitlöschen an allen Element-Löschpfaden`

### Task 7: Server — Planer im Worker-Thread

**Files:**
- Create: `packages/server/src/services/codesign/planRunner.ts`
- Test: `packages/server/src/__tests__/codesign-plan-runner.test.ts`

**Interfaces:**
- Consumes: `planRoadmap`, Typen (Tasks 1–4)
- Produces: `export async function runPlanner(items: PlanItem[], constraints: PlanConstraints, opts?: PlanSearchOptions & { timeLimitMs?: number }): Promise<PlanResult>` — Default `timeLimitMs 20_000`, übergibt `deadlineAt = Date.now() + timeLimitMs` an den Planer. Worker per `new Worker(src, { eval: true, workerData })`, wobei `src` als JS-String `require('@thearchitect/shared').planRoadmap(...)` aufruft. Damit braucht der Worker keine TS-Kompilierung und läuft gleich unter `ts-node-dev` und in `dist`. Sicherheitsnetz: Worker nach `timeLimitMs + 5_000` per `terminate()` beenden und mit `Error('Planner did not finish in time')` ablehnen. `Infinity` in Constraints vor dem Senden als `undefined` kodieren.

- [ ] **Step 1: Failing Tests:**
  - Omnichannel-Eingabe über `runPlanner` → gleiches `best` wie direkter Aufruf
  - Event-Loop bleibt frei: während eines Laufs mit 200 Items (Generator aus Task 5) feuert ein `setInterval(…, 50)` mindestens 3-mal
  - `timeLimitMs: 1` → Ergebnis mit `timedOut: true`, kein Throw
- [ ] **Step 2: Fehlschlag prüfen.** `cd packages/server && npx jest src/__tests__/codesign-plan-runner.test.ts` · Expected: FAIL
- [ ] **Step 3: `runPlanner` implementieren.**
- [ ] **Step 4: Tests grün.** · Expected: PASS
- [ ] **Step 5: Commit** `feat(codesign): Planer im Worker-Thread mit Zeitgrenze`

### Task 8: Server — Integration in `generateRoadmap`

**Files:**
- Modify: `packages/shared/src/types/roadmap.types.ts`
- Modify: `packages/server/src/services/roadmap.service.ts` (Pipeline Zeile 116–268; `sequenceWaves`/`kahnSort`/`splitByArchitectureLayer`/`fitToWaveCount` 668–850 entfernen; Kosten-/Stunden-Logik aus `enrichWaves` 858ff. herauslösen)
- Modify: `packages/server/src/routes/roadmap.routes.ts` (Zod `CreateRoadmapSchema` Zeile 15; Aufrufe Zeile 36 und 324)
- Test: `packages/server/src/__tests__/roadmap-codesign.test.ts` (Integrationstest gegen laufenden Server)
- Modify: `packages/server/src/__tests__/roadmap.test.ts` (nur Assertions zur alten Dauer-Semantik und Wellen-Topologie anpassen)

**Interfaces:**
- Consumes: `runPlanner` (Task 7), `loadDesignOptionsForProject` (Task 6), `implicitOption`, `groupStepsIntoWaves`, `DEFAULT_FTE_CAPACITY`, `DEFAULT_TEAM_FTE`
- Produces (Typen in `roadmap.types.ts`):
  ```ts
  RoadmapConfig += { constraints?: { fteCapacity?: number; deadlineMonths?: number; budgetCap?: number }; defaultTeamFte?: number; engine?: 'codesign-v1' }
  WaveElement += { optionId?: string; optionName?: string; isImplicitOption?: boolean; fte?: number; months?: number; stepIndex?: number; completionMonth?: number; costOfDelay?: number }
  RoadmapWave += { steps?: Array<{ index: number; months: number; fte: number; elementIds: string[] }>; peakFte?: number }
  RoadmapSummary += { codesign?: CodesignSummary }
  export interface CodesignSummary { constraints: PlanConstraints; feasible: boolean; isApproximate: boolean; timedOut: boolean; totalBudget: number; totalMonths: number; peakFte: number; costOfDelay: number; totalValue: number; bindingConstraints: ConstraintKey[]; alternatives: Array<{ metrics: PlanMetrics; lostBecause: string; isApproximate: boolean; choices: PlanAssignment[] }>; relaxations?: Relaxation[] }
  ```
  Alle neuen Felder optional, damit alte Dokumente gültig bleiben.
- Server-intern: `function computeImplicitCost(node: GraphNode, data: EnrichmentData, strategy: string): { estimatedCost: number; estimatedHours: number }` (bisherige Logik aus `enrichWaves` inkl. Topologie- und Friktionsmultiplikator, unverändert).
- Ablauf in `generateRoadmap`: Kandidaten wie bisher → Kapazität = `config.constraints?.fteCapacity ?? DEFAULT_FTE_CAPACITY[strategy]` → `PlanItem` je Kandidat (erfasste Optionen, sonst `implicitOption(...computeImplicitCost)`; `kind` aus `targetStatus === 'retired'`; `costOfDelayPerWeek` aus Element, sonst 0; `riskScore` aus `riskMap`) → `runPlanner` → bei `feasible`: `groupStepsIntoWaves(best.steps, maxWaves)` → Wellen bauen (Risiko, Fatigue, Compliance, Texte wie bisher; Kosten = Options-Budget; `estimatedDurationMonths` = Σ Schrittmonate der Welle) → `summary.codesign` → Monte Carlo wie bisher → `config.engine = 'codesign-v1'`. Bei `!feasible`: `waves: []`, `status: 'completed'`, `summary.codesign` mit `relaxations`.
- Zod: `constraints: z.object({ fteCapacity: z.number().positive().max(10000).optional(), deadlineMonths: z.number().int().min(1).max(240).optional(), budgetCap: z.number().nonnegative().optional() }).optional()`, `defaultTeamFte: z.number().positive().max(100).optional()`. Beide Aufrufe (Generate, Regenerate) reichen `constraints` und `defaultTeamFte` durch.

- [ ] **Step 1: Failing Tests** (`roadmap-codesign.test.ts`):
  - Projekt mit Omnichannel-Elementen K2, T2 (Optionen per Task-6-API) und zwei Elementen ohne Optionen; `constraints { fteCapacity: 6, deadlineMonths: 30 }` → `summary.codesign.feasible`, K2 trägt `optionName` einer erfassten Option, die anderen `isImplicitOption: true`
  - `constraints { fteCapacity: 6, deadlineMonths: 1 }` → HTTP 201, `status 'completed'`, `waves.length === 0`, `summary.codesign.relaxations` nicht leer
  - 100 Elemente ohne Optionen, keine `constraints`, Strategie `balanced` → `summary.codesign.constraints.fteCapacity === 10`, `waves.length ≤ maxWaves`, `feasible: true`
  - `config.engine === 'codesign-v1'`
  - Rückbau-Kandidaten liegen in späteren Schritten als alle Migrationen
- [ ] **Step 2: Fehlschlag prüfen.** Server laufen lassen; `cd packages/server && npx jest src/__tests__/roadmap-codesign.test.ts --forceExit` · Expected: FAIL
- [ ] **Step 3: Typen, Service und Routen umbauen** wie in Interfaces beschrieben. Feste Parallelität und Kettenstrafe entfallen.
- [ ] **Step 4: Tests grün.** · Expected: PASS
- [ ] **Step 5: Bestandstest anpassen.** `npx jest src/__tests__/roadmap.test.ts --forceExit`; nur Assertions ändern, die alte Dauer-Semantik (Parallelität 1/2/3, Kettenstrafe) oder Kahn-Wellen-Topologie fest verdrahten. Jede geänderte Assertion im Commit-Text auflisten. · Expected: PASS
- [ ] **Step 6: Commit** `feat(roadmap): Generator plant mit Co-Design unter Kapazität, Deadline und Budget`

### Task 9: Client — Lösungsoptionen im PropertyPanel

**Files:**
- Modify: `packages/client/src/services/api.ts` (neues `designOptionAPI` nach `architectureAPI`, Zeile ~205)
- Create: `packages/client/src/components/ui/DesignOptionsSection.tsx`
- Modify: `packages/client/src/components/ui/PropertyPanel.tsx` (neue `<Section title="Solution Options">` nach `"Assessment"`, Zeile ~461)
- Test: `packages/client/src/components/ui/DesignOptionsSection.test.tsx`

**Interfaces:**
- Consumes: Routen aus Task 6, `DesignOption` (Task 1)
- Produces: `designOptionAPI = { list(projectId, elementId), create(projectId, elementId, data), update(projectId, elementId, optionId, data), remove(projectId, elementId, optionId) }`; `export function DesignOptionsSection(props: { projectId: string; elementId: string; readOnly?: boolean }): JSX.Element`

- [ ] **Step 1: Failing Tests** (Vitest, `vi.mock('../../services/api')`):
  - lädt und zeigt zwei Optionen mit Name, `€`-Budget, FTE, Months
  - Formular „Add option" mit Months 0 zeigt Validierungsfehler und ruft `create` nicht auf
  - gültiges Formular ruft `create` mit `{ name, budget, fte, months }` (Zahlen) auf
  - Löschen ruft `remove` auf; `readOnly` blendet Add/Delete aus
  - Leerzustand: Text `"No options yet. The roadmap generator will use a cost estimate."`
- [ ] **Step 2: Fehlschlag prüfen.** `cd packages/client && npx vitest run src/components/ui/DesignOptionsSection.test.tsx` · Expected: FAIL
- [ ] **Step 3: Implementieren**, Stil wie bestehende Sections, Fehler per `toast`.
- [ ] **Step 4: Tests grün.** · Expected: PASS
- [ ] **Step 5: Commit** `feat(client): Lösungsoptionen je Element im PropertyPanel erfassen`

### Task 10: Client — Grenzen und Ergebnis im RoadmapPanel

**Files:**
- Modify: `packages/client/src/components/analytics/RoadmapPanel.tsx` (Konfiguration um Zeile 200–240, `handleGenerate` Zeile 105, Ergebnisansicht)
- Create: `packages/client/src/components/analytics/CodesignResultView.tsx`
- Test: `packages/client/src/components/analytics/CodesignResultView.test.tsx`

**Interfaces:**
- Consumes: Typen aus Task 8, `DEFAULT_FTE_CAPACITY` (Task 1)
- Produces: `export function CodesignResultView(props: { codesign: CodesignSummary }): JSX.Element` (Komponente heißt bewusst anders als der Typ `CodesignSummary`); RoadmapPanel-State `fteCapacity` (vorbelegt `DEFAULT_FTE_CAPACITY[strategy]`, folgt Strategiewechsel solange nicht manuell geändert), `deadlineMonths?`, `budgetCap?`, `defaultTeamFte` (2); `handleGenerate` sendet `constraints` und `defaultTeamFte`.

- [ ] **Step 1: Failing Tests:**
  - zulässig: zeigt Total value, Budget, Cost of delay, Duration, `Peak 6 / 6 FTE`; bindende Grenzen als Chips; drei Alternativen mit `lostBecause`
  - `isApproximate` → Hinweis `"Approximate result: the search was cut short."`
  - unzulässig: Banner `"No plan fits these limits."` und je Lockerung eine Zeile, z. B. `"Raise capacity to 8 FTE"`, `"Extend deadline to 9 months"`, `"Raise budget to €2.6M"`
  - RoadmapPanel mit alter Roadmap ohne `summary.codesign` rendert ohne Fehler und ohne CodesignResultView (Review Focus 2)
  - Wellenansicht: Welle mit zwei `steps` zeigt zwei FTE-Balken mit Kapazitätslinie
- [ ] **Step 2: Fehlschlag prüfen.** `cd packages/client && npx vitest run src/components/analytics/CodesignResultView.test.tsx` · Expected: FAIL
- [ ] **Step 3: Implementieren**, Palette aus Global Constraints.
- [ ] **Step 4: Tests grün, bestehende Client-Tests grün.** `cd packages/client && npx vitest run` · Expected: PASS (bekannte, vorbestehende Fehlschläge vorher per `git stash` ermitteln und im Commit nennen)
- [ ] **Step 5: Gesamt-Build.** `npm run build` im Root · Expected: Exit 0
- [ ] **Step 6: Commit** `feat(client): Kapazität, Deadline, Budget und Co-Design-Ergebnis im RoadmapPanel`
