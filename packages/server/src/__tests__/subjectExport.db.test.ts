/**
 * THE-857 — buildSubjectExport gegen eine echte MongoDB (MongoMemoryServer).
 *
 * Positiv-Kontrolle: alles, was auf mich verweist (per ID ODER E-Mail, als
 *   ObjectId ODER String), ist im Export.
 * Negativ-Kontrolle: nichts von anderen Nutzern, keine Stakeholder fremder
 *   Projekte, kein Geheimnis (Hash, MFA-Secret, Zugangsdaten, Tokens).
 *
 * Run: cd packages/server && npx jest subjectExport.db
 */
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../models/User';
import { ApiKey } from '../models/ApiKey';
import { AuditLog } from '../models/AuditLog';
import { Connection } from '../models/Connection';
import { Invitation } from '../models/Invitation';
import { ContextTrace } from '../models/ContextTrace';
import { Project } from '../models/Project';
import { buildSubjectExport, SubjectNotFoundError, SUBJECT_EXPORT_FORMAT } from '../services/subjectExport.service';

let mongod: MongoMemoryServer;

const ME = new mongoose.Types.ObjectId();
const OTHER = new mongoose.Types.ObjectId();
const NOW = new Date('2026-11-29T12:00:00Z');
const deps = { listSessions: async () => [{ id: 's1', device: 'Mac', ip: '10.0.0.1' }], now: () => NOW };

// Werte, die NIE im Export stehen dürfen
const SECRETS = ['HASH-OF-MY-PASSWORD', 'SEALED-MFA', 'RESET-TOKEN', 'KEYHASH-MINE', 'iv:tag:CIPHER', 'INVITE-TOKEN'];

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  // Rohes insertOne: der Test prüft die Abfrage, nicht die Schema-Validierung.
  await User.collection.insertMany([
    { _id: ME, email: 'me@example.test', name: 'Me', passwordHash: 'HASH-OF-MY-PASSWORD', mfaSecret: 'SEALED-MFA', passwordResetToken: 'RESET-TOKEN', oauthProviders: [] },
    { _id: OTHER, email: 'other@example.test', name: 'Other', passwordHash: 'OTHER-HASH', oauthProviders: [] },
  ]);
  await ApiKey.collection.insertMany([
    { userId: ME, name: 'mine', prefix: 'ta_me', keyHash: 'KEYHASH-MINE' },
    { userId: OTHER, name: 'NOT-MINE-KEY', prefix: 'ta_ot', keyHash: 'KEYHASH-OTHER' },
  ]);
  await AuditLog.collection.insertMany([
    { userId: ME, action: 'login', entityType: 'auth', ip: '10.0.0.1' },
    { userId: OTHER, action: 'NOT-MINE-ACTION', entityType: 'auth' },
  ]);
  await Connection.collection.insertOne({ userId: ME, name: 'jira', credentials: 'iv:tag:CIPHER' });
  await Invitation.collection.insertMany([
    { invitedEmail: 'me@example.test', inviterUserId: OTHER, token: 'INVITE-TOKEN', role: 'viewer' },
    { invitedEmail: 'third@example.test', inviterUserId: OTHER, token: 'X', role: 'viewer' },
  ]);
  await ContextTrace.collection.insertOne({ userId: String(ME), useCase: 'string-id' });
  await Project.collection.insertMany([
    {
      name: 'Mine',
      ownerId: ME,
      stakeholders: [{ id: 's1', name: 'Erika Mine', attitude: 'critic' }],
      collaborators: [{ userId: OTHER, role: 'editor' }],
      versions: [{ versionId: 'v1', snapshot: { elements: ['ARCH-CONTENT'] }, createdBy: ME }],
    },
    {
      name: 'Theirs',
      ownerId: OTHER,
      stakeholders: [{ id: 's2', name: 'FOREIGN-STAKEHOLDER' }],
      collaborators: [{ userId: ME, role: 'viewer' }],
    },
    { name: 'NOT-MINE-PROJECT', ownerId: OTHER, collaborators: [] },
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('buildSubjectExport (THE-857)', () => {
  it('Positiv: alles mit Bezug zu mir — per ID, per E-Mail, als ObjectId und als String', async () => {
    const ex = await buildSubjectExport(String(ME), deps);
    expect(ex.meta.format).toBe(SUBJECT_EXPORT_FORMAT);
    expect(ex.meta.generatedAt).toBe(NOW.toISOString());
    expect(ex.meta.subject).toEqual({ id: String(ME), email: 'me@example.test' });
    expect(ex.account.email).toBe('me@example.test');
    expect(ex.sessions).toHaveLength(1);
    expect(ex.records.apikeys).toHaveLength(1);
    expect(ex.records.auditlogs).toHaveLength(1);
    expect(ex.records.connections).toHaveLength(1);
    expect(ex.records.invitations).toHaveLength(1); // per E-Mail gefunden
    expect(ex.records.contexttraces).toHaveLength(1); // String-ID gefunden
    expect(ex.projects.map((p) => [p.name, p.relation]).sort()).toEqual([
      ['Mine', 'owner'],
      ['Theirs', 'collaborator'],
    ]);
    const mine = ex.projects.find((p) => p.name === 'Mine')!;
    expect(mine.stakeholders).toEqual([{ id: 's1', name: 'Erika Mine', attitude: 'critic' }]);
    expect(ex.meta.counts.apikeys).toBe(1);
  });

  it('Negativ: nichts von anderen, keine fremden Stakeholder, keine Architektur-Inhalte, keine Geheimnisse', async () => {
    const json = JSON.stringify(await buildSubjectExport(String(ME), deps));
    for (const foreign of ['NOT-MINE-KEY', 'NOT-MINE-ACTION', 'NOT-MINE-PROJECT', 'FOREIGN-STAKEHOLDER', 'third@example.test', 'OTHER-HASH']) {
      expect(json).not.toContain(foreign);
    }
    expect(json).not.toContain('ARCH-CONTENT');
    for (const secret of SECRETS) expect(json).not.toContain(secret);
  });

  it('unbekannte Person → SubjectNotFoundError (kein leerer Export, der „nichts gespeichert“ behauptet)', async () => {
    await expect(buildSubjectExport(String(new mongoose.Types.ObjectId()), deps)).rejects.toBeInstanceOf(
      SubjectNotFoundError,
    );
  });
});
