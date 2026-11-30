/**
 * Prüfung von Policy-Regeln an den Schreibgrenzen (governance POST/PUT,
 * approve-policies). Ergänzt das Mongoose-Schema: dort würde ein Fehler als
 * 500 enden und bei insertMany den ganzen Freigabe-Stapel kippen.
 */
import { POLICY_RULE_OPERATORS } from '../models/Policy';
import { validatePolicyRegex } from './policyRegex';

export interface RejectedRule {
  index: number;
  field?: unknown;
  operator?: unknown;
  value?: unknown;
  reason: string;
}

/** null = Regel ist auswertbar; sonst der Grund. Pflichtfelder prüft weiter das Schema. */
export function checkPolicyRule(rule: unknown): string | null {
  if (!rule || typeof rule !== 'object') return 'rule must be an object';
  const { operator, value } = rule as { operator?: unknown; value?: unknown };
  if (!(POLICY_RULE_OPERATORS as readonly unknown[]).includes(operator)) {
    return `unknown operator "${String(operator)}"`;
  }
  return operator === 'regex' ? validatePolicyRegex(value) : null;
}

/** Erster Fehler als `rules[i]: Grund` — für 400-Antworten. */
export function firstRuleError(rules: unknown[]): string | null {
  for (let i = 0; i < rules.length; i++) {
    const reason = checkPolicyRule(rules[i]);
    if (reason) return `rules[${i}]: ${reason}`;
  }
  return null;
}

/** Trennt auswertbare von abgelehnten Regeln — für Stapel, die nicht als Ganzes scheitern dürfen. */
export function partitionPolicyRules<T>(rules: T[]): { valid: T[]; rejected: RejectedRule[] } {
  const valid: T[] = [];
  const rejected: RejectedRule[] = [];
  rules.forEach((rule, index) => {
    const reason = checkPolicyRule(rule);
    if (!reason) {
      valid.push(rule);
      return;
    }
    const r = (rule && typeof rule === 'object' ? rule : {}) as { field?: unknown; operator?: unknown; value?: unknown };
    rejected.push({ index, field: r.field, operator: r.operator, value: r.value, reason });
  });
  return { valid, rejected };
}
