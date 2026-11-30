import { ViolationSeverity } from '@thearchitect/shared';
import { compilePolicyRegex, testPolicyRegex } from './policyRegex';
import { Policy, IPolicy } from '../models/Policy';
import { runCypher } from '../config/neo4j';

export interface ComplianceViolation {
  elementId: string;
  elementName: string;
  elementType: string;
  policyId: string;
  policyName: string;
  severity: ViolationSeverity;
  category: string;
  message: string;
  field: string;
  ruleId?: string; // Persistenz-Identität (THE-442); fehlt bei getBuiltInChecks
  currentValue: unknown;
  expectedValue: unknown;
  operator?: string; // THE-499: optional, damit getBuiltInChecks (setzt kein operator) unangetastet bleibt
}

export interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface ComplianceReport {
  projectId: string;
  timestamp: string;
  totalElements: number;
  totalPolicies: number;
  violations: ComplianceViolation[];
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    complianceScore: number;
  };
  byCategory: Record<string, number>;
}

// THE-442: Gewichte so gewählt, dass migrierte Alt-Daten (error→high,
// warning→medium, info→low) exakt den Alt-Score reproduzieren.
const SEVERITY_SCORE_WEIGHTS: Record<ViolationSeverity, number> = {
  critical: 4,
  high: 3,
  medium: 1,
  low: 0,
};

export function computeComplianceScore(counts: SeverityCounts, maxPossible: number): number {
  const max = Math.max(maxPossible, 1);
  const penalty =
    counts.critical * SEVERITY_SCORE_WEIGHTS.critical +
    counts.high * SEVERITY_SCORE_WEIGHTS.high +
    counts.medium * SEVERITY_SCORE_WEIGHTS.medium +
    counts.low * SEVERITY_SCORE_WEIGHTS.low;
  return Math.max(0, Math.min(100, Math.round(((max - penalty) / max) * 100)));
}

/**
 * Coerce a Neo4j numeric property to a JS number. The driver returns three
 * shapes depending on how the value was stored: a Neo4j Integer object
 * (has toNumber()), a plain JS number (FLOAT properties — e.g.
 * maturityLevel=3.0 written by the CSV import, since plain JS numbers are
 * stored as floats), or null. The old `?.toNumber?.() || fallback` chain
 * silently discarded floats, so every float-stored maturity collapsed to 1
 * and maturity rules (gte 2) failed across the board.
 */
export function coerceNeo4jNumber(raw: unknown, fallback: number): number {
  if (raw == null) return fallback;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : fallback;
  const maybe = raw as { toNumber?: () => number };
  if (typeof maybe.toNumber === 'function') return maybe.toNumber();
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

// Run compliance check against all enabled policies
export async function checkCompliance(projectId: string): Promise<ComplianceReport> {
  const policies = await Policy.find({
    projectId,
    enabled: true,
    status: { $in: ['active', undefined, null] },
  });

  // Same scope exclusions as loadProjectElements (policy-evaluation.service):
  // policy nodes, compliance-policy projections and motivation-layer elements
  // are never evaluated by the persistence paths — the report must count the
  // same population, otherwise the dashboard score and the violations list
  // diverge.
  const records = await runCypher(
    `MATCH (e:ArchitectureElement {projectId: $projectId})
     WHERE NOT (e.metadataJson CONTAINS '"isPolicyNode":true' OR e.metadataJson CONTAINS '"isPolicyNode": true')
       AND NOT (e.metadataJson CONTAINS '"source":"compliance-policy"' OR e.metadataJson CONTAINS '"source": "compliance-policy"')
       AND e.sourcePolicyId IS NULL
       AND e.layer <> 'motivation'
     RETURN e.id as id, e.name as name, e.type as type, e.layer as layer,
            e.togafDomain as domain, e.maturityLevel as maturity,
            e.riskLevel as riskLevel, e.status as status,
            e.description as description, e.metadataJson as metadataJson`,
    { projectId }
  );

  const elements = records.map((r) => ({
    id: r.get('id'),
    name: r.get('name'),
    type: r.get('type'),
    layer: r.get('layer'),
    domain: r.get('domain'),
    maturity: coerceNeo4jNumber(r.get('maturity'), 1),
    riskLevel: r.get('riskLevel') || 'low',
    status: r.get('status') || 'current',
    description: r.get('description') || '',
    metadata: (() => {
      const raw = r.get('metadataJson');
      if (!raw) return {};
      if (typeof raw === 'string') try { return JSON.parse(raw); } catch { return {}; }
      return raw;
    })(),
  }));

  const violations: ComplianceViolation[] = [];
  const now = new Date();

  for (const policy of policies) {
    if (policy.effectiveFrom && policy.effectiveFrom > now) continue;
    if (policy.effectiveUntil && policy.effectiveUntil < now) continue;

    const matchingElements = elements.filter((el) => elementMatchesScope(el, policy));

    for (const el of matchingElements) {
      for (const rule of policy.rules) {
        const fieldValue = getFieldValue(el, rule.field);
        const evaluation = evaluateRuleDetailed(fieldValue, rule.operator, rule.value);
        if (!evaluation.compliant) {
          violations.push({
            elementId: el.id,
            elementName: el.name,
            elementType: el.type,
            policyId: policy._id.toString(),
            policyName: policy.name,
            severity: policy.severity,
            category: policy.category,
            message: violationMessage(rule.message, evaluation),
            field: rule.field,
            ruleId: rule.ruleId,
            currentValue: fieldValue,
            expectedValue: rule.value,
            operator: rule.operator,
          });
        }
      }
    }
  }

  const counts = {
    critical: violations.filter((v) => v.severity === 'critical').length,
    high: violations.filter((v) => v.severity === 'high').length,
    medium: violations.filter((v) => v.severity === 'medium').length,
    low: violations.filter((v) => v.severity === 'low').length,
  };
  const maxPossible = Math.max(elements.length * policies.length, 1);

  const byCategory: Record<string, number> = {};
  for (const v of violations) {
    byCategory[v.category] = (byCategory[v.category] || 0) + 1;
  }

  // summary shape: errors/warnings/infos → bySeverity (Konsumenten: ComplianceDashboard, advisor.service)
  return {
    projectId,
    timestamp: new Date().toISOString(),
    totalElements: elements.length,
    totalPolicies: policies.length,
    violations,
    summary: {
      ...counts,
      complianceScore: computeComplianceScore(counts, maxPossible),
    },
    byCategory,
  };
}

// Built-in architecture best-practice checks (no policies needed)
export function getBuiltInChecks(elements: { name: string; description: string; type: string; status: string; maturity: number; riskLevel: string }[]): ComplianceViolation[] {
  const violations: ComplianceViolation[] = [];

  for (const el of elements) {
    if (!el.description || el.description.length < 10) {
      violations.push({
        elementId: '', elementName: el.name, elementType: el.type,
        policyId: 'builtin-description', policyName: 'Description Required',
        severity: 'medium', category: 'architecture', message: 'Element should have a description (min 10 chars)',
        field: 'description', currentValue: el.description, expectedValue: 'min 10 chars',
      });
    }

    if (el.status === 'retired' && el.riskLevel === 'critical') {
      violations.push({
        elementId: '', elementName: el.name, elementType: el.type,
        policyId: 'builtin-retired-risk', policyName: 'Retired Critical Risk',
        severity: 'high', category: 'security', message: 'Retired elements should not have critical risk level',
        field: 'riskLevel', currentValue: el.riskLevel, expectedValue: 'low or medium',
      });
    }

    if (el.maturity <= 1 && el.status === 'current') {
      violations.push({
        elementId: '', elementName: el.name, elementType: el.type,
        policyId: 'builtin-low-maturity', policyName: 'Low Maturity Current',
        severity: 'medium', category: 'architecture', message: 'Current elements with maturity 1 should be reviewed',
        field: 'maturityLevel', currentValue: el.maturity, expectedValue: '>= 2',
      });
    }
  }

  return violations;
}

export function elementMatchesScope(el: { type: string; domain: string; layer: string }, policy: IPolicy): boolean {
  const scope = policy.scope;
  if (scope.domains.length > 0 && !scope.domains.includes(el.domain)) return false;
  if (scope.elementTypes.length > 0 && !scope.elementTypes.includes(el.type)) return false;
  if (scope.layers.length > 0 && !scope.layers.includes(el.layer)) return false;
  return true;
}

export function getFieldValue(el: Record<string, unknown>, field: string): unknown {
  // THE-501: rule fields target `maturityLevel`, but both read paths (checkCompliance
  // above and policy-evaluation.service, which imports this function) map the Neo4j
  // column onto the object key `maturity` — resolve the alias here so one fix covers both.
  const resolved = field === 'maturityLevel' ? 'maturity' : field;
  return resolved.split('.').reduce((obj, key) => (obj && typeof obj === 'object' ? (obj as Record<string, unknown>)[key] : undefined), el as unknown);
}

export interface RuleEvaluation {
  compliant: boolean;
  /** Gesetzt, wenn die Regel nicht auswertbar war — dann ist `compliant` immer false (fail-closed). */
  error?: string;
}

/**
 * Wertet eine Regel aus. Nicht auswertbare Regeln (ungültiges oder unsicheres
 * Regex-Muster, unbekannter Operator) zählen NIE als konform und werfen nie —
 * ein kaputtes Muster darf weder die Prüfschleife abbrechen noch eine Lücke
 * verdecken. Regex läuft über RE2 (lineare Laufzeit, kein ReDoS).
 */
export function evaluateRuleDetailed(value: unknown, operator: string, expected: unknown): RuleEvaluation {
  switch (operator) {
    case 'equals': return { compliant: value === expected };
    case 'not_equals': return { compliant: value !== expected };
    case 'contains': return { compliant: typeof value === 'string' && typeof expected === 'string' && value.includes(expected) };
    case 'gt': return { compliant: typeof value === 'number' && typeof expected === 'number' && value > expected };
    case 'lt': return { compliant: typeof value === 'number' && typeof expected === 'number' && value < expected };
    case 'gte': return { compliant: typeof value === 'number' && typeof expected === 'number' && value >= expected };
    case 'lte': return { compliant: typeof value === 'number' && typeof expected === 'number' && value <= expected };
    case 'exists': return { compliant: expected ? (value != null && value !== '') : (value == null || value === '') };
    case 'regex': {
      const compiled = compilePolicyRegex(expected);
      if (!compiled.ok) return { compliant: false, error: compiled.reason };
      return { compliant: typeof value === 'string' && testPolicyRegex(compiled.re, value) };
    }
    default: return { compliant: false, error: `unknown operator "${operator}"` };
  }
}

export function evaluateRule(value: unknown, operator: string, expected: unknown): boolean {
  return evaluateRuleDetailed(value, operator, expected).compliant;
}

/** Text einer Verletzung: bei nicht auswertbarer Regel steht der Grund vorn. */
export function violationMessage(ruleMessage: string, evaluation: RuleEvaluation): string {
  return evaluation.error ? `Rule could not be evaluated: ${evaluation.error} (${ruleMessage})` : ruleMessage;
}
