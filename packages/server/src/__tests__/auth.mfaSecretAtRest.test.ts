/**
 * THE-858 — Das TOTP-Secret wird verschlüsselt abgelegt.
 *
 * Wer Lesezugriff auf die `users`-Collection oder ein Backup hat, darf daraus
 * keine gültigen MFA-Codes erzeugen können. Verschlüsselt wird mit DEMSELBEN
 * Verfahren und Schlüssel wie die Connector-Zugangsdaten (AES-256-GCM,
 * `CREDENTIAL_ENCRYPTION_KEY`, THE-534) — keine zweite Krypto-Lösung.
 *
 * Festgenagelt wird:
 *  - Setup legt das Secret versiegelt ab, nie im Klartext
 *  - Login-Prüfung und Setup-Bestätigung entschlüsseln vor dem Code-Vergleich
 *  - Altbestand im Klartext funktioniert weiter (bis zur Migration)
 *  - ein nicht entschlüsselbares Secret schlägt geschlossen fehl (keine Tokens)
 */
process.env.CREDENTIAL_ENCRYPTION_KEY = 'a'.repeat(64);

import express from 'express';
import request from 'supertest';
import bcrypt from 'bcrypt';

const PASSWORD = 'Correct-Horse-1!';
const PLAIN = 'JBSWY3DPEHPK3PXP';

interface Doc {
  _id: { toString: () => string };
  email: string;
  name: string;
  role: string;
  passwordHash: string;
  mfaEnabled: boolean;
  mfaSecret?: string;
  save: jest.Mock;
}

const doc: Doc = {
  _id: { toString: () => '507f1f77bcf86cd799439011' },
  email: 'mfa@example.com',
  name: 'MFA User',
  role: 'enterprise_architect',
  passwordHash: bcrypt.hashSync(PASSWORD, 4),
  mfaEnabled: true,
  mfaSecret: PLAIN,
  save: jest.fn(async () => undefined),
};

const asQuery = (d: unknown) => ({
  select: () => Promise.resolve(d),
  then: (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve(d).then(ok, fail),
});
jest.mock('../models/User', () => ({
  User: {
    findOne: jest.fn(() => Promise.resolve(doc)),
    findById: jest.fn(() => asQuery(doc)),
  },
}));
jest.mock('../config/redis', () => ({ getRedis: () => ({ get: jest.fn(async () => '{}'), set: jest.fn() }) }));
jest.mock('../services/session.service', () => ({
  createSession: jest.fn(async () => 'sid-full'),
  revokeSession: jest.fn(),
  revokeAllSessions: jest.fn(),
  isSessionActive: jest.fn(async () => true),
  touchSession: jest.fn(async () => undefined),
}));
jest.mock('../middleware/audit.middleware', () => ({ createAuditEntry: jest.fn(async () => undefined) }));
// Der Code-Vergleich gelingt NUR mit dem Klartext-Secret — so prüft der Test,
// dass die Route vor dem Vergleich entschlüsselt.
jest.mock('../utils/totp', () => ({
  isTotpCodeValid: (code: unknown, secret: unknown) => code === '424242' && secret === 'JBSWY3DPEHPK3PXP',
}));
jest.mock('otplib', () => ({
  generateSecret: () => 'JBSWY3DPEHPK3PXP',
  generateURI: () => 'otpauth://totp/x',
  TOTP: class {},
}));
jest.mock('qrcode', () => ({ toDataURL: async () => 'data:image/png;base64,QR' }));
jest.mock('../services/email.service', () => ({}));
jest.mock('../services/upload.service', () => ({}));
jest.mock('../services/oauth.service', () => ({}));
jest.mock('../models/HealthReport', () => ({}));
jest.mock('../models/Project', () => ({}));

import authRoutes from '../routes/auth.routes';
import { generateAccessToken } from '../middleware/auth.middleware';
import { __resetCredentialKeyCache } from '../models/Connection';
import { sealMfaSecret, openMfaSecret, isSealedMfaSecret, MfaSecretUnreadableError } from '../models/mfaSecret';

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  return app;
}

const access = () => generateAccessToken(doc._id.toString(), doc.role, 'sid-full');

async function mfaTokenAfterPassword(app: express.Express): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({ email: doc.email, password: PASSWORD });
  expect(res.body.mfaRequired).toBe(true);
  return res.body.mfaToken as string;
}

beforeEach(() => {
  process.env.CREDENTIAL_ENCRYPTION_KEY = 'a'.repeat(64);
  __resetCredentialKeyCache();
  doc.mfaEnabled = true;
  doc.mfaSecret = PLAIN;
  doc.save.mockClear();
});

describe('mfaSecret — versiegeln und öffnen (reine Funktionen)', () => {
  it('a sealed secret never contains the plaintext and opens to it again', () => {
    const sealed = sealMfaSecret(PLAIN);
    expect(isSealedMfaSecret(sealed)).toBe(true);
    expect(sealed).not.toContain(PLAIN);
    expect(openMfaSecret(sealed)).toBe(PLAIN);
  });

  it('every seal uses a fresh IV — identical secrets do not produce identical blobs', () => {
    expect(sealMfaSecret(PLAIN)).not.toBe(sealMfaSecret(PLAIN));
  });

  it('a base32 TOTP secret is recognised as legacy plaintext and passes through', () => {
    expect(isSealedMfaSecret(PLAIN)).toBe(false);
    expect(openMfaSecret(PLAIN)).toBe(PLAIN);
  });

  it('a sealed secret under another key fails loudly instead of returning garbage', () => {
    const sealed = sealMfaSecret(PLAIN);
    process.env.CREDENTIAL_ENCRYPTION_KEY = 'b'.repeat(64);
    __resetCredentialKeyCache();
    expect(() => openMfaSecret(sealed)).toThrow(MfaSecretUnreadableError);
  });
});

describe('Routen (THE-858)', () => {
  it('/mfa/setup stores the secret sealed — the user still gets the plaintext once for the authenticator app', async () => {
    doc.mfaEnabled = false;
    doc.mfaSecret = undefined;
    const res = await request(makeApp()).post('/api/auth/mfa/setup').set('Authorization', `Bearer ${access()}`).send({});
    expect(res.status).toBe(200);
    expect(res.body.secret).toBe(PLAIN);
    expect(doc.save).toHaveBeenCalled();
    expect(isSealedMfaSecret(doc.mfaSecret!)).toBe(true);
    expect(doc.mfaSecret).not.toContain(PLAIN);
  });

  it('/mfa/confirm decrypts before comparing the code', async () => {
    doc.mfaEnabled = false;
    doc.mfaSecret = sealMfaSecret(PLAIN);
    const res = await request(makeApp()).post('/api/auth/mfa/confirm').set('Authorization', `Bearer ${access()}`).send({ code: '424242' });
    expect(res.status).toBe(200);
    expect(doc.mfaEnabled).toBe(true);
  });

  it('/mfa/verify completes the login with a sealed secret', async () => {
    doc.mfaSecret = sealMfaSecret(PLAIN);
    const app = makeApp();
    const res = await request(app).post('/api/auth/mfa/verify').send({ mfaToken: await mfaTokenAfterPassword(app), code: '424242' });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
  });

  it('/mfa/verify still accepts a legacy plaintext secret — existing MFA users stay able to log in before the migration', async () => {
    doc.mfaSecret = PLAIN;
    const app = makeApp();
    const res = await request(app).post('/api/auth/mfa/verify').send({ mfaToken: await mfaTokenAfterPassword(app), code: '424242' });
    expect(res.status).toBe(200);
  });

  it('/mfa/verify fails closed when the secret cannot be decrypted (wrong key) — no tokens', async () => {
    doc.mfaSecret = sealMfaSecret(PLAIN);
    process.env.CREDENTIAL_ENCRYPTION_KEY = 'b'.repeat(64);
    __resetCredentialKeyCache();
    const app = makeApp();
    const res = await request(app).post('/api/auth/mfa/verify').send({ mfaToken: await mfaTokenAfterPassword(app), code: '424242' });
    expect(res.status).toBe(500);
    expect(res.body.accessToken).toBeUndefined();
  });
});
