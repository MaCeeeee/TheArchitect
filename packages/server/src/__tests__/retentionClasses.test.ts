/**
 * THE-656 — Lösch- und Aufbewahrungsklassen (Option B): Form, Vollständigkeit, Kontrollen.
 *
 * Wächter: Jedes Mongo-Modell hat eine Klasse, und jede Nutzer-Referenz ist
 * behandelt. Wer eine neue Sammlung anlegt, ohne sie zu klassifizieren, wird
 * hier rot — die Tabelle driftet nicht still.
 *
 * Positiv-/Negativ-Kontrolle (DoD 2/3) prüfen die TABELLE. Den Laufzeitbeweis
 * („in keinem Speicher mehr auffindbar“) liefert die Kaskade in THE-536.
 *
 * Run: cd packages/server && npx jest retentionClasses
 */
import fs from 'fs';
import path from 'path';
import mongoose, { Schema } from 'mongoose';
import { loadRetentionTable, RetentionTableSchema, type RetentionClass } from '../compliance/retentionClasses';

const MODELS_DIR = path.resolve(__dirname, '../models');
for (const f of fs.readdirSync(MODELS_DIR)) {
  if (f.endsWith('.ts') && !f.endsWith('.test.ts')) require(path.join(MODELS_DIR, f));
}

const USER_FIELD = /^(userId|ownerId|authorId|approverId|createdBy|updatedBy|reviewerId|assigneeId|actorId|invitedBy)$|email$/i;

function schemaPaths(schema: Schema, prefix = ''): Array<{ path: string; userRef: boolean }> {
  const out: Array<{ path: string; userRef: boolean }> = [];
  schema.eachPath((p, type) => {
    const t = type as unknown as { options?: { ref?: string; enum?: unknown }; schema?: Schema };
    const o = t.options ?? {};
    const leaf = p.split('.').pop() ?? p;
    out.push({ path: prefix + p, userRef: o.ref === 'User' || (USER_FIELD.test(leaf) && !o.enum) });
    if (t.schema) out.push(...schemaPaths(t.schema, `${prefix}${p}.`));
  });
  return out;
}

const table = loadRetentionTable();
const byModel = (name: string): RetentionClass[] => table.classes.filter((c) => c.model === name);

describe('THE-656 Tabelle: Form', () => {
  it('ist schema-gültig (retain ⇒ Frist + Rechtsgrundlage, anonymize ⇒ Felder)', () => {
    expect(() => RetentionTableSchema.parse(require('../compliance/retention-classes.v1.json'))).not.toThrow();
  });

  it('IDs sind eindeutig', () => {
    const ids = table.classes.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('deckt alle 8 Speicher plus Dienstleister ab', () => {
    expect(new Set(table.classes.map((c) => c.store))).toEqual(
      new Set(['mongo', 'neo4j', 'qdrant', 'redis', 'memory', 'minio', 'nocodb', 'backup', 'vendor']),
    );
  });

  it('nichts ist ohne Abzeichnung als approved markiert (DoD 4 steht aus)', () => {
    expect(table.classes.filter((c) => c.status === 'approved').map((c) => c.id)).toEqual([]);
  });
});

describe('THE-656 Wächter: jede Sammlung klassifiziert, jede Nutzer-Referenz behandelt', () => {
  const models = mongoose.modelNames().sort();

  it.each(models)('%s hat eine Klasse', (name) => {
    expect({ model: name, classes: byModel(name).length > 0 }).toEqual({ model: name, classes: true });
  });

  it('keine Klasse verweist auf ein Modell, das es nicht gibt', () => {
    const unknown = table.classes.filter((c) => c.model && !models.includes(c.model)).map((c) => c.id);
    expect(unknown).toEqual([]);
  });

  const withRefs = models
    .map((name) => ({ name, refs: schemaPaths(mongoose.model(name).schema).filter((p) => p.userRef).map((p) => p.path) }))
    .filter((m) => m.refs.length > 0);

  it.each(withRefs.map((m) => [m.name, m.refs] as const))(
    '%s: Nutzer-Referenzen werden bei Kontolöschung nicht ignoriert',
    (name, refs) => {
      const actions = new Set(byModel(name).map((c) => c.onAccountDelete));
      // Löschen, blockieren oder anonymisieren — aber nie „via_project“/„none“ allein
      expect({ model: name, handled: ['delete', 'anonymize', 'block'].some((a) => actions.has(a as never)) }).toEqual({
        model: name,
        handled: true,
      });
      if (actions.has('anonymize') && !actions.has('delete')) {
        const listed = new Set(byModel(name).flatMap((c) => c.anonymizePaths ?? []));
        const missing = refs.filter((r) => !listed.has(r) && !/email$/i.test(r));
        expect({ model: name, missing }).toEqual({ model: name, missing: [] });
      }
    },
  );

  it('anonymizePaths existieren im Schema (Tippfehler = stille Lücke)', () => {
    for (const c of table.classes.filter((x) => x.model && x.anonymizePaths)) {
      const real = new Set(schemaPaths(mongoose.model(c.model!).schema).map((p) => p.path));
      for (const p of c.anonymizePaths!) expect({ id: c.id, path: p, exists: real.has(p) }).toEqual({ id: c.id, path: p, exists: true });
    }
  });

  it('kopierte Klarnamen neben einer Nutzer-ID werden mit anonymisiert (requesterName, approverName, authorName …)', () => {
    for (const c of table.classes.filter((x) => x.onAccountDelete === 'anonymize' && x.model)) {
      const all = new Set(schemaPaths(mongoose.model(c.model!).schema).map((p) => p.path));
      for (const ref of c.anonymizePaths ?? []) {
        const nameSibling = ref.replace(/(Id|By)$/, 'Name');
        if (nameSibling !== ref && all.has(nameSibling)) {
          expect({ id: c.id, ref, nameSibling, listed: c.anonymizePaths!.includes(nameSibling) }).toEqual({
            id: c.id,
            ref,
            nameSibling,
            listed: true,
          });
        }
      }
    }
  });
});

describe('THE-656 Kontrollen (DoD 2 und 3) — auf Ebene der Tabelle', () => {
  it('POSITIV: Stakeholder (namentlich benannte Dritte) werden gelöscht — im Projekt, im Graphen, als Vektor', () => {
    const stakeholders = table.classes.find((c) => c.id === 'mongo:projects.stakeholders')!;
    expect(stakeholders.personal).toBe('third_party');
    expect(stakeholders.onProjectDelete).toBe('delete');
    expect(stakeholders.retention).toBeUndefined();
    for (const id of ['neo4j:ArchitectureElement', 'qdrant:elements-{workspaceId}', 'memory:snapshotStore']) {
      expect({ id, onProjectDelete: table.classes.find((c) => c.id === id)!.onProjectDelete }).toEqual({ id, onProjectDelete: 'delete' });
    }
  });

  it('NEGATIV: Audit-Einträge überleben die Löschung — pseudonymisiert, mit Frist, mit Rechtsgrundlage', () => {
    const audit = table.classes.find((c) => c.id === 'mongo:auditlogs')!;
    expect(audit.onAccountDelete).toBe('anonymize'); // nicht delete: Nachweis bleibt
    expect(audit.onProjectDelete).toBe('retain');
    expect(audit.anonymizePaths).toEqual(expect.arrayContaining(['userId', 'ip', 'userAgent']));
    expect(audit.retention).toEqual({ period: 'P12M', from: 'event' });
    expect(audit.legalBasis).toMatch(/Art\. 6 Abs\. 1 lit\. f/);
  });

  it('jede Aufbewahrung ist befristet — nichts bleibt „für immer“', () => {
    const retained = table.classes.filter((c) => [c.onAccountDelete, c.onProjectDelete].includes('retain') || c.onAccountDelete === 'anonymize' && c.retention);
    for (const c of retained) expect({ id: c.id, period: c.retention?.period }).toEqual({ id: c.id, period: expect.stringMatching(/^P\d+[DMY]$/) });
  });
});
