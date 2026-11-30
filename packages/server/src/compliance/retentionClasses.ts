/**
 * Lösch- und Aufbewahrungsklassen v1 (THE-656, Option B).
 *
 * Die Tabelle selbst ist KONFIGURATION: `retention-classes.v1.json`. Dieser
 * Baustein prüft nur ihre Form. Die Lösch-Kaskade (THE-536) läuft gegen diese
 * Tabelle statt gegen eine handgepflegte Liste.
 *
 * ── ENTSCHIEDEN (PO, 30.11.2026) ──
 *  - Modell: Löschen als Default, dokumentierte Ausnahmen (Option B)
 *  - Audit-Log: pseudonymisieren, 12 Monate ab Ereignis, dann löschen
 *  - Eigene Projekte mit weiteren Mitgliedern: Kontolöschung blockieren, bis
 *    übertragen oder allein
 *  - Warteliste: auf Wunsch sofort, sonst 12 Monate nach Eintrag
 *
 * ── STATUS ──
 * Jede Zeile ist `proposed`, bis eine fachlich qualifizierte Person sie
 * abzeichnet (DoD 4 von THE-656). Erst dann `approved`.
 *
 * Linear: THE-656 · baut darauf: THE-536 (Kaskade), THE-655, THE-537, THE-855
 */
import { z } from 'zod';

export const STORES = ['mongo', 'neo4j', 'qdrant', 'redis', 'memory', 'minio', 'nocodb', 'backup', 'vendor'] as const;

/** Was beim jeweiligen Auslöser mit der Klasse geschieht. */
export const ACTIONS = [
  'delete', // vollständig entfernen
  'anonymize', // Personenbezug entfernen (anonymizePaths), Inhalt bleibt
  'retain', // bewusst aufbewahren — nur mit Rechtsgrundlage + Frist
  'block', // Auslöser verweigern, bis eine Bedingung erfüllt ist
  'via_project', // folgt der Projektlöschung (keine eigene Nutzer-Referenz)
  'expires', // läuft per TTL/Fenster ohnehin kurzfristig ab
  'none', // keine personenbezogenen Daten / nicht betroffen
] as const;

const action = z.enum(ACTIONS);

export const RetentionClassSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+:[A-Za-z0-9_{}*:.-]+$/),
    store: z.enum(STORES),
    /** Mongoose-Modellname, nur bei store=mongo. */
    model: z.string().optional(),
    personal: z.enum(['direct', 'indirect', 'third_party', 'none']),
    what: z.string().min(3),
    onAccountDelete: action,
    onProjectDelete: action,
    /** Felder, die beim Anonymisieren ersetzt werden (IDs UND kopierte Klarnamen). */
    anonymizePaths: z.array(z.string()).optional(),
    /** ISO-8601-Dauer + Bezugspunkt, Pflicht bei retain/anonymize mit Aufbewahrung. */
    retention: z.object({ period: z.string().regex(/^P\d+[DMY]$/), from: z.enum(['event', 'entry', 'deletion']) }).optional(),
    legalBasis: z.string().optional(),
    note: z.string().optional(),
    status: z.enum(['proposed', 'approved']),
  })
  .strict()
  .superRefine((c, ctx) => {
    const acts = [c.onAccountDelete, c.onProjectDelete];
    if (acts.includes('retain') && (!c.retention || !c.legalBasis)) {
      ctx.addIssue({ code: 'custom', message: `${c.id}: retain verlangt retention UND legalBasis` });
    }
    if (acts.includes('anonymize') && !c.anonymizePaths?.length) {
      ctx.addIssue({ code: 'custom', message: `${c.id}: anonymize verlangt anonymizePaths` });
    }
    if ((c.store === 'mongo') !== Boolean(c.model)) {
      ctx.addIssue({ code: 'custom', message: `${c.id}: model genau bei store=mongo` });
    }
    if (c.personal === 'none' && acts.some((a) => a === 'retain' || a === 'anonymize')) {
      ctx.addIssue({ code: 'custom', message: `${c.id}: ohne Personenbezug gibt es nichts aufzubewahren oder zu anonymisieren` });
    }
  });

export type RetentionClass = z.infer<typeof RetentionClassSchema>;

export const RetentionTableSchema = z.object({
  $comment: z.string(),
  version: z.literal(1),
  decided: z.object({ ticket: z.literal('THE-656'), option: z.literal('B'), date: z.string() }),
  pseudonymization: z.string(),
  classes: z.array(RetentionClassSchema),
});

export type RetentionTable = z.infer<typeof RetentionTableSchema>;

// eslint-disable-next-line @typescript-eslint/no-var-requires
export const loadRetentionTable = (): RetentionTable => RetentionTableSchema.parse(require('./retention-classes.v1.json'));
