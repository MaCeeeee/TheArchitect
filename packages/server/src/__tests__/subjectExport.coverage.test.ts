/**
 * THE-857 — Auskunft (Art. 15) / Export (Art. 20): reine Bausteine + Drift-Wächter.
 *
 * Der Wächter lädt ALLE Modelle und sucht jeden Pfad mit Nutzerbezug. Fehlt
 * einer in SUBJECT_SOURCES/SPECIAL_SOURCES, wird der Test rot: Wer eine neue
 * Sammlung mit userId anlegt, muss sie in die Auskunft aufnehmen.
 *
 * Run: cd packages/server && npx jest subjectExport.coverage
 */
import fs from 'fs';
import path from 'path';
import mongoose, { Schema } from 'mongoose';
import {
  SUBJECT_SOURCES,
  SPECIAL_SOURCES,
  redactSecrets,
  subjectFilter,
  projectView,
} from '../services/subjectExport.service';

const MODELS_DIR = path.resolve(__dirname, '../models');
for (const f of fs.readdirSync(MODELS_DIR)) {
  if (f.endsWith('.ts') && !f.endsWith('.test.ts')) require(path.join(MODELS_DIR, f));
}

/** Namen, die auf eine Person zeigen, auch ohne `ref: 'User'` (z. B. String-IDs). */
const USER_FIELD = /^(userId|ownerId|authorId|approverId|createdBy|updatedBy|reviewerId|assigneeId|actorId|invitedBy)$|email$/i;

function userReferencePaths(schema: Schema, prefix = ''): string[] {
  const out: string[] = [];
  schema.eachPath((p, type) => {
    const t = type as unknown as { options?: { ref?: string; enum?: unknown; type?: unknown }; schema?: Schema };
    const full = prefix + p;
    const o = t.options ?? {};
    const arrRef = Array.isArray(o.type) && (o.type[0] as { ref?: string } | undefined)?.ref === 'User';
    const leaf = p.split('.').pop() ?? p;
    if (o.ref === 'User' || arrRef || (USER_FIELD.test(leaf) && !o.enum)) out.push(full);
    if (t.schema) out.push(...userReferencePaths(t.schema, `${full}.`));
  });
  return out;
}

function declaredPaths(modelName: string): string[] {
  if (SPECIAL_SOURCES[modelName]) return SPECIAL_SOURCES[modelName].paths;
  const src = SUBJECT_SOURCES.find((s) => s.model.modelName === modelName);
  return src ? [...(src.byId ?? []), ...(src.byEmail ?? [])] : [];
}

describe('THE-857 Drift-Wächter: jede Sammlung mit Nutzerbezug ist in der Auskunft', () => {
  const withRefs = mongoose
    .modelNames()
    .map((name) => ({ name, paths: userReferencePaths(mongoose.model(name).schema) }))
    .filter((m) => m.paths.length > 0);

  it('findet überhaupt Modelle (sonst prüft der Wächter nichts)', () => {
    expect(withRefs.length).toBeGreaterThanOrEqual(25);
  });

  it.each(withRefs.map((m) => [m.name, m.paths] as const))('%s: alle Nutzer-Pfade deklariert', (name, paths) => {
    const declared = declaredPaths(name);
    const missing = paths.filter((p) => !declared.includes(p));
    expect({ model: name, missing }).toEqual({ model: name, missing: [] });
  });

  it('deklariert keine Pfade, die es im Schema nicht gibt (Tippfehler = stille Lücke)', () => {
    for (const s of SUBJECT_SOURCES) {
      const real = userReferencePaths(s.model.schema);
      for (const p of [...(s.byId ?? []), ...(s.byEmail ?? [])]) {
        expect({ model: s.model.modelName, path: p, known: real.includes(p) }).toEqual({
          model: s.model.modelName,
          path: p,
          known: true,
        });
      }
    }
  });

  it('jede Quelle nur einmal', () => {
    const names = SUBJECT_SOURCES.map((s) => s.model.modelName);
    expect(new Set(names).size).toBe(names.length);
    for (const special of Object.keys(SPECIAL_SOURCES)) expect(names).not.toContain(special);
  });
});

describe('redactSecrets', () => {
  it('entfernt Geheimnisse rekursiv, behält alles andere', () => {
    const oid = new mongoose.Types.ObjectId();
    const when = new Date('2026-11-29T00:00:00Z');
    const out = redactSecrets({
      _id: oid,
      email: 'a@example.test',
      passwordHash: 'x',
      mfaSecret: 'x',
      passwordResetToken: 'x',
      passwordResetExpires: when,
      emailVerificationToken: 'x',
      credentials: 'iv:tag:cipher',
      keyHash: 'x',
      token: 'x',
      prefix: 'ta_ab',
      nested: [{ apiSecret: 'x', label: 'keep' }],
    });
    expect(out).toEqual({
      _id: oid,
      email: 'a@example.test',
      passwordResetExpires: when,
      prefix: 'ta_ab',
      nested: [{ label: 'keep' }],
    });
    expect(out._id).toBe(oid); // ObjectId unverändert, nicht zerlegt
  });
});

describe('subjectFilter', () => {
  const id = new mongoose.Types.ObjectId().toString();
  it('trifft ObjectId- und String-IDs', () => {
    const f = subjectFilter({ byId: ['userId'] }, { id, email: 'a@x.test' }) as { userId: { $in: unknown[] } };
    expect(f.userId.$in.map(String)).toEqual([id, id]);
    expect(f.userId.$in[0]).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(typeof f.userId.$in[1]).toBe('string');
  });
  it('kombiniert ID- und E-Mail-Pfade mit $or; E-Mail kleingeschrieben', () => {
    const f = subjectFilter({ byId: ['inviterUserId'], byEmail: ['invitedEmail'] }, { id, email: 'A@X.test' }) as {
      $or: Record<string, unknown>[];
    };
    expect(f.$or).toHaveLength(2);
    expect(f.$or[1]).toEqual({ invitedEmail: 'a@x.test' });
  });
});

describe('projectView', () => {
  const me = new mongoose.Types.ObjectId().toString();
  const other = new mongoose.Types.ObjectId().toString();
  const base = {
    _id: 'p1',
    name: 'Bank',
    stakeholders: [{ id: 's1', name: 'Erika Muster', attitude: 'critic' }],
    versions: [
      { versionId: 'v1', snapshot: { elements: ['big'] }, createdBy: me },
      { versionId: 'v2', snapshot: { elements: ['big'] }, createdBy: other },
    ],
  };

  it('eigenes Projekt: Metadaten inkl. Stakeholder, ohne Versions-Snapshots', () => {
    const v = projectView({ ...base, ownerId: me, collaborators: [{ userId: other, role: 'editor' }] }, me);
    expect(v.relation).toBe('owner');
    expect(v.stakeholders).toEqual(base.stakeholders);
    expect(JSON.stringify(v)).not.toContain('big');
    expect((v.versions as unknown[]).length).toBe(2);
  });

  it('fremdes Projekt: nur die eigene Mitgliedschaft — keine Stakeholder, keine anderen Mitglieder', () => {
    const v = projectView(
      { ...base, ownerId: other, collaborators: [{ userId: me, role: 'viewer', joinedAt: 'd' }, { userId: 'x', role: 'editor' }] },
      me,
    );
    expect(v).toEqual({
      relation: 'collaborator',
      _id: 'p1',
      name: 'Bank',
      role: 'viewer',
      joinedAt: 'd',
      versionsCreatedByYou: [{ versionId: 'v1', createdBy: me }],
    });
  });
});
