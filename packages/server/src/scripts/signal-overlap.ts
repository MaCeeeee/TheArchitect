/**
 * THE-842 — Signal-Überlappung in den Anwendbarkeitsregeln (UC-LAW-001).
 *
 *   npx ts-node src/scripts/signal-overlap.ts
 *
 * Frage: Zählt eine Regel dieselbe Evidenz doppelt, weil zwei ihrer Signale
 * auf dieselben Elemente bzw. Projekttexte feuern? noisy-OR (`combineWeights`)
 * setzt unabhängige Belege voraus.
 *
 * Gemessen wird rein lesend und deterministisch (kein LLM, kein Netz, keine DB)
 * über alle Fixtures im Repo, die Elementdaten tragen:
 *   - Discovery-Golden v1 (12 Profile; einzige Quelle mit PII-Markierungen)
 *   - Demo-Banking, Demo-BSH (Seed-Daten)
 *   - thearchitect-self-architecture.csv, nemoclaw-phase1-architecture.csv
 *
 * Ausgabe:
 *   1. je Regel und Signalpaar: Projekte mit A, B, A∧B; Elemente, die BEIDE
 *      Signale auslösen; Projekte, in denen A NUR über solche geteilte Evidenz
 *      erkannt wird („redundant“)
 *   2. Regressionswächter: personal-data darf nur noch über Namensmuster feuern
 *      (seit THE-842, Option A'). Jede Abweichung wird gelistet.
 *   3. Kontrollen aus der DoD von THE-842 (aktuelle Scores)
 *
 * Linear: THE-842
 */
import fs from 'node:fs';
import path from 'node:path';
import { SIGNAL_DEFS, APPLICABILITY_RULES, type SignalDef } from '../data/applicability-rules';
import {
  evaluateSignals,
  assessRules,
  type ElementFact,
  type ProjectFacts,
} from '../services/regulationApplicability.service';
import { verdictFromScore } from '@thearchitect/shared';
import { DEMO_ELEMENTS, DEMO_PROJECT_NAME } from '../data/demo-architecture';
import { DEMO_ELEMENTS_BSH, DEMO_PROJECT_NAME_BSH } from '../data/demo-architecture-bsh';
import { loadDiscoveryGoldenSet } from '../evals/discoveryGolden';

// ─── Fixtures laden ────────────────────────────────────────────────

/** Discovery-Profilzeile: `[layer] Name (type, PII, AI-generated): description` */
const PROFILE_LINE = /^\[([^\]]*)\]\s+(.+?)\s+\(([a-z_]+)((?:,\s*[A-Za-z-]+)*)\):\s*(.*)$/;

export function factsFromProfileText(caseId: string, text: string): ProjectFacts {
  const elements: ElementFact[] = [];
  const projectFields: ProjectFacts['projectFields'] = [];
  text.split('\n').forEach((line, i) => {
    const m = PROFILE_LINE.exec(line.trim());
    if (m) {
      const marks = m[4].split(',').map(s => s.trim()).filter(Boolean);
      elements.push({
        id: `${caseId}#${i}`,
        name: m[2],
        type: m[3],
        description: m[5],
        sensitivity: marks.includes('PII') ? 'PII' : undefined,
        fromWizard: marks.includes('AI-generated'),
        layer: m[1],
      });
      return;
    }
    const kv = /^(project name|description|vision|tags|stakeholders):\s*(.*)$/.exec(line.trim());
    if (kv) projectFields.push({ name: kv[1], value: kv[2] });
  });
  return { projectId: caseId, elements, projectFields };
}

/** Minimaler RFC-4180-Parser (Anführungszeichen, eingebettete Kommas). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function factsFromCsv(id: string, file: string): ProjectFacts {
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  const header = rows[0];
  const col = (n: string) => header.indexOf(n);
  const elements: ElementFact[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r[0] === 'sourceName') break; // Beginn des Verbindungsteils
    if (r.length < 3 || !r[col('name')]) continue;
    elements.push({
      id: `${id}#${i}`,
      name: r[col('name')],
      type: r[col('type')],
      description: r[col('description')] ?? '',
      fromWizard: false,
      layer: r[col('layer')],
    });
  }
  return { projectId: id, elements, projectFields: [{ name: 'project name', value: id }] };
}

function factsFromDemo(id: string, name: string, els: Array<{ id: string; type: string; name: string; description: string; layer: string; metadata: Record<string, unknown> }>): ProjectFacts {
  return {
    projectId: id,
    elements: els.map(e => ({
      id: e.id,
      name: e.name,
      type: e.type,
      description: e.description,
      sensitivity: typeof e.metadata?.sensitivity === 'string' ? (e.metadata.sensitivity as string) : undefined,
      fromWizard: false,
      layer: e.layer,
    })),
    projectFields: [{ name: 'project name', value: name }],
  };
}

export function loadAllFixtures(repoRoot: string): ProjectFacts[] {
  const golden = loadDiscoveryGoldenSet();
  return [
    ...golden.cases.map(c => factsFromProfileText(`discovery:${c.caseId}`, c.profileText)),
    factsFromDemo('demo:banking', DEMO_PROJECT_NAME, DEMO_ELEMENTS),
    factsFromDemo('demo:bsh', DEMO_PROJECT_NAME_BSH, DEMO_ELEMENTS_BSH),
    factsFromCsv('csv:self', path.join(repoRoot, 'thearchitect-self-architecture.csv')),
    factsFromCsv('csv:nemoclaw', path.join(repoRoot, 'nemoclaw-phase1-architecture.csv')),
  ];
}

// ─── Überlappung messen ────────────────────────────────────────────

/** Evidenz-Schlüssel je Signal, ohne die Kürzung in `evaluateSignals`. */
export function evidenceKeys(def: SignalDef, facts: ProjectFacts): Set<string> {
  const keys = new Set<string>();
  const one = (f: ProjectFacts) => evaluateSignals(f).find(s => s.id === def.id)?.detected ?? false;
  for (const el of facts.elements) {
    if (one({ projectId: facts.projectId, elements: [el], projectFields: [] })) keys.add(`el:${el.id}`);
  }
  for (const pf of facts.projectFields) {
    if (one({ projectId: facts.projectId, elements: [], projectFields: [pf] })) keys.add(`pf:${pf.name}`);
  }
  return keys;
}

export interface PairOverlap {
  ruleId: string;
  a: string;
  b: string;
  projectsA: number;
  projectsB: number;
  projectsBoth: number;
  /** Elemente/Projekttexte, die beide Signale auslösen (über alle Fixtures). */
  sharedEvidence: number;
  /** Projekte, in denen A erkannt ist, aber nur über Evidenz, die auch B auslöst. */
  aRedundant: number;
  bRedundant: number;
  /** false = mind. ein Signal hat Gate/Typ-Schwelle → Element-Überlappung nicht messbar. */
  elementwiseMeasurable: boolean;
}

export function measureOverlaps(fixtures: ProjectFacts[]): PairOverlap[] {
  const defById = new Map(SIGNAL_DEFS.map(d => [d.id, d]));
  // Signale mit Gate (requiresSignals) oder Typ-Schwelle lassen sich nicht je Element
  // auswerten — für sie zählt nur die Projektebene.
  const elementwise = (d: SignalDef) => !d.requiresSignals?.length && !(d.minTypeMatches && d.minTypeMatches > 1);
  const perProject = fixtures.map(f => {
    const detected = new Set(evaluateSignals(f).filter(s => s.detected).map(s => s.id));
    const keys = new Map<string, Set<string>>();
    for (const d of SIGNAL_DEFS) if (elementwise(d)) keys.set(d.id, evidenceKeys(d, f));
    return { detected, keys };
  });

  const out: PairOverlap[] = [];
  for (const rule of APPLICABILITY_RULES) {
    const ids = rule.contributions.map(c => c.signalId);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]];
        const both = elementwise(defById.get(a)!) && elementwise(defById.get(b)!);
        const row: PairOverlap = { ruleId: rule.ruleId, a, b, projectsA: 0, projectsB: 0, projectsBoth: 0, sharedEvidence: 0, aRedundant: 0, bRedundant: 0, elementwiseMeasurable: both };
        for (const p of perProject) {
          const hasA = p.detected.has(a);
          const hasB = p.detected.has(b);
          if (hasA) row.projectsA++;
          if (hasB) row.projectsB++;
          if (hasA && hasB) row.projectsBoth++;
          if (!both) continue;
          const ka = p.keys.get(a)!;
          const kb = p.keys.get(b)!;
          const shared = [...ka].filter(k => kb.has(k));
          row.sharedEvidence += shared.length;
          if (hasA && hasB && ka.size > 0 && [...ka].every(k => kb.has(k))) row.aRedundant++;
          if (hasA && hasB && kb.size > 0 && [...kb].every(k => ka.has(k))) row.bRedundant++;
        }
        out.push(row);
      }
    }
  }
  return out;
}

// ─── Musterprüfung (vor THE-842 eine Simulation, seither Regressionswächter) ──

const PERSONAL_DATA = SIGNAL_DEFS.find(d => d.id === 'personal-data')!;

/** personal-data feuert nur über Namensmuster, nicht über die PII-Markierung (THE-842). */
export function personalDataByPatternOnly(facts: ProjectFacts): boolean {
  return facts.elements.some(el => (PERSONAL_DATA.elementPatterns ?? []).some(re => re.test(`${el.name} ${el.description}`)));
}

export interface ScoreDelta {
  projectId: string;
  ruleId: string;
  today: number;
  optionA: number;
  verdictToday: string;
  verdictA: string;
}

export function simulateOptionA(fixtures: ProjectFacts[]): ScoreDelta[] {
  const out: ScoreDelta[] = [];
  for (const f of fixtures) {
    const signals = evaluateSignals(f);
    const today = assessRules(signals);
    const modified = signals.map(s => (s.id === 'personal-data' ? { ...s, detected: personalDataByPatternOnly(f) } : s));
    const optA = assessRules(modified);
    for (const ruleId of ['dsgvo', 'iso27001']) {
      const t = today.find(r => r.ruleId === ruleId)!;
      const a = optA.find(r => r.ruleId === ruleId)!;
      if (t.score !== a.score) {
        out.push({ projectId: f.projectId, ruleId, today: t.score, optionA: a.score, verdictToday: verdictFromScore(t.score), verdictA: verdictFromScore(a.score) });
      }
    }
  }
  return out;
}

// ─── Kontrollen (DoD THE-842) ──────────────────────────────────────

export interface ControlResult {
  name: string;
  dsgvoToday: number;
  dsgvoA: number;
  isoToday: number;
  isoA: number;
}

function scoreBoth(facts: ProjectFacts): Omit<ControlResult, 'name'> {
  const signals = evaluateSignals(facts);
  const t = assessRules(signals);
  const a = assessRules(signals.map(s => (s.id === 'personal-data' ? { ...s, detected: personalDataByPatternOnly(facts) } : s)));
  const pick = (r: typeof t, id: string) => r.find(x => x.ruleId === id)!.score;
  return { dsgvoToday: pick(t, 'dsgvo'), dsgvoA: pick(a, 'dsgvo'), isoToday: pick(t, 'iso27001'), isoA: pick(a, 'iso27001') };
}

/** Positiv: PII-markiert ohne Namensmuster. Negativ: Namensmuster ohne Markierung. Beides: Muster + Markierung. */
export function runControls(): ControlResult[] {
  const el = (over: Partial<ElementFact>): ElementFact => ({ id: 'x', name: 'Order Ledger', type: 'data_object', description: 'stores order positions', fromWizard: false, ...over });
  const facts = (e: ElementFact): ProjectFacts => ({ projectId: 'control', elements: [e], projectFields: [] });
  return [
    { name: 'Positiv: PII-markiert, kein Namensmuster („Order Ledger“)', ...scoreBoth(facts(el({ sensitivity: 'PII' }))) },
    { name: 'Negativ: Namensmuster, nicht markiert („Customer Master“)', ...scoreBoth(facts(el({ name: 'Customer Master' }))) },
    { name: 'Beides: Namensmuster + PII-Markierung', ...scoreBoth(facts(el({ name: 'Customer Master', sensitivity: 'PII' }))) },
  ];
}

// ─── CLI ────────────────────────────────────────────────────────────

if (require.main === module) {
  const repoRoot = path.resolve(__dirname, '../../../..');
  const fixtures = loadAllFixtures(repoRoot);
  console.log(`Fixtures: ${fixtures.length} Projekte, ${fixtures.reduce((n, f) => n + f.elements.length, 0)} Elemente, ${fixtures.reduce((n, f) => n + f.elements.filter(e => e.sensitivity === 'PII').length, 0)} davon PII-markiert\n`);

  console.log('| Regel | Signal A | Signal B | Projekte A / B / A∧B | geteilte Evidenz | A nur über geteilte Evidenz | B nur über geteilte Evidenz |');
  console.log('|---|---|---|---|---|---|---|');
  for (const r of measureOverlaps(fixtures)) {
    const [s, ra, rb] = r.elementwiseMeasurable ? [r.sharedEvidence, r.aRedundant, r.bRedundant] : ['n/a', 'n/a', 'n/a'];
    console.log(`| ${r.ruleId} | ${r.a} | ${r.b} | ${r.projectsA} / ${r.projectsB} / ${r.projectsBoth} | ${s} | ${ra} | ${rb} |`);
  }
  console.log('\n_n/a: Signal mit Vorbedingung oder Typ-Schwelle — Element-Überlappung nicht messbar, nur Projektebene._');

  console.log('\nKontrollen (ein Element, keine Projekttexte):\n');
  console.log('| Fall | DSGVO | ISO 27001 |');
  console.log('|---|---|---|');
  for (const c of runControls()) {
    const v = (x: number) => `${x} (${verdictFromScore(x)})`;
    console.log(`| ${c.name} | ${v(c.dsgvoToday)} | ${v(c.isoToday)} |`);
  }

  console.log('\nRegressionswächter THE-842 (personal-data nur über Namensmuster) — Abweichungen:\n');
  const deltas = simulateOptionA(fixtures);
  if (deltas.length === 0) console.log('keine ✅');
  for (const d of deltas) {
    console.log(`- ${d.projectId} · ${d.ruleId}: ${d.today} (${d.verdictToday}) → ${d.optionA} (${d.verdictA})${d.verdictToday !== d.verdictA ? '  ⚠️ Urteil ändert sich' : ''}`);
  }
}
