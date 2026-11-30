/**
 * policyRegex — sichere Regex-Prüfung für Policy-Regeln (`operator: 'regex'`).
 *
 * Muster kommen aus LLM-Entwürfen (Normtext → Prompt → Regel, also ein
 * Prompt-Injection-Pfad) und aus Editoren. Die native `RegExp` backtrackt:
 * `^(a+)+$` gegen 26×"a"+"!" blockiert die Event-Loop für Sekunden, länger
 * für alle Nutzer. Deshalb RE2 (re2js, reines JS): garantiert lineare Laufzeit,
 * kein natives Build. Backtracking-Syntax (Lookaround, Rückverweise) lehnt RE2
 * ab — die gilt hier als ungültig, beim Speichern wie beim Auswerten.
 */
import { RE2JS } from 're2js';

/** Obergrenze der Musterlänge — Regeln prüfen Felder, keine Dokumente. */
export const MAX_REGEX_PATTERN_LENGTH = 500;

type Compiled = { ok: true; re: RE2JS } | { ok: false; reason: string };

// Kompilate cachen: dieselbe Regel wird je Element ausgewertet.
const CACHE_LIMIT = 500;
const cache = new Map<string, Compiled>();

export function compilePolicyRegex(pattern: unknown): Compiled {
  if (typeof pattern !== 'string') return { ok: false, reason: 'regex pattern must be a string' };
  const hit = cache.get(pattern);
  if (hit) return hit;

  let result: Compiled;
  if (pattern.length > MAX_REGEX_PATTERN_LENGTH) {
    result = { ok: false, reason: `invalid regex: pattern longer than ${MAX_REGEX_PATTERN_LENGTH} characters` };
  } else {
    try {
      result = { ok: true, re: RE2JS.compile(pattern) };
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      result = { ok: false, reason: `invalid regex: ${detail}` };
    }
  }
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(pattern, result);
  return result;
}

/** null = gültig und sicher; sonst der Grund (für 400-Antworten und Berichte). */
export function validatePolicyRegex(pattern: unknown): string | null {
  const c = compilePolicyRegex(pattern);
  return c.ok ? null : c.reason;
}

/** Wie `new RegExp(pattern).test(value)` — Treffer irgendwo im Wert. */
export function testPolicyRegex(re: RE2JS, value: string): boolean {
  return re.matcher(value).find();
}
