/**
 * THE-858 — Betriebswerkzeuge für versiegelte MFA-Secrets.
 *
 *  - `mfa:seal` versiegelt den Klartext-Altbestand und verweigert jeden Lauf
 *    ohne echten Schlüssel (kein Ersatzschlüssel gegen eine Prod-Datenbank)
 *  - `credentials:reencrypt` nimmt die MFA-Secrets bei einer Schlüsselrotation
 *    mit — sonst sperrt jede Rotation alle MFA-Nutzer aus
 *
 * Run: cd packages/server && npx jest mfaSecretMigration
 */
import { planMfaSealing, sealingKeyProblem } from '../scripts/seal-mfa-secrets';
import { planMfaReencryption, decryptWith, encryptWith } from '../scripts/reencrypt-credentials';
import { sealMfaSecret, openMfaSecret, isSealedMfaSecret } from '../models/mfaSecret';
import { __resetCredentialKeyCache } from '../models/Connection';
import { NULL_KEY } from '../models/credentialKey';

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);
const PLAIN = 'JBSWY3DPEHPK3PXP';

function useKey(key: string) {
  process.env.CREDENTIAL_ENCRYPTION_KEY = key;
  __resetCredentialKeyCache();
}

beforeEach(() => useKey(KEY_A));

describe('mfa:seal — Klartext-Altbestand versiegeln', () => {
  it('counts sealed vs plaintext and ignores users without MFA', () => {
    const plan = planMfaSealing([{ mfaSecret: PLAIN }, { mfaSecret: sealMfaSecret(PLAIN) }, { mfaSecret: undefined }, { mfaSecret: null }, {}]);
    expect(plan).toEqual({ total: 2, sealed: 1, plaintext: 1 });
  });

  it('refuses to run without a real key — never seals with a fallback against production data', () => {
    expect(sealingKeyProblem(undefined)).toMatch(/not set/);
    expect(sealingKeyProblem('')).toMatch(/not set/);
    expect(sealingKeyProblem(NULL_KEY)).toMatch(/insecure dev key/);
    expect(sealingKeyProblem('abc')).toMatch(/64 hex/);
    expect(sealingKeyProblem(KEY_A)).toBeNull();
  });
});

describe('credentials:reencrypt — MFA-Secrets wandern bei einer Rotation mit', () => {
  it('plans: sealed+readable is rotated, unreadable and plaintext are left alone', () => {
    const underA = sealMfaSecret(PLAIN);
    useKey(KEY_B);
    const underB = sealMfaSecret(PLAIN);
    const plan = planMfaReencryption([{ mfaSecret: underA }, { mfaSecret: underB }, { mfaSecret: PLAIN }, {}], KEY_A);
    expect(plan).toEqual({ total: 3, readable: 1, unreadable: 1, plaintext: 1 });
  });

  it('end-to-end: sealed under A, rotated to B, opens under B — and no longer under A', () => {
    const underA = sealMfaSecret(PLAIN);
    const rotated = encryptWith({ totp: decryptWith(underA, KEY_A)!.totp }, KEY_B);
    expect(isSealedMfaSecret(rotated)).toBe(true);
    useKey(KEY_B);
    expect(openMfaSecret(rotated)).toBe(PLAIN);
    useKey(KEY_A);
    expect(() => openMfaSecret(rotated)).toThrow();
  });
});
