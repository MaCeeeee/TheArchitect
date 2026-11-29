/**
 * mfaSecret — das TOTP-Secret verschlüsselt ablegen (THE-858, SECURITY).
 *
 * ── DER BEFUND ──
 *
 * `User.mfaSecret` lag unverändert in MongoDB. Wer die `users`-Collection oder
 * ein Backup lesen kann, konnte für jedes Konto gültige MFA-Codes erzeugen —
 * der zweite Faktor schützte dann nur noch gegen Angreifer OHNE Datenzugriff.
 *
 * ── DIE REGEL ──
 *
 * Keine zweite Krypto-Lösung: versiegelt wird mit `encryptCredentials`, also
 * DEMSELBEN Verfahren (AES-256-GCM, frische IV je Aufruf) und DEMSELBEN
 * Schlüssel (`CREDENTIAL_ENCRYPTION_KEY`, geprüft seit THE-534) wie die
 * Connector-Zugangsdaten. Wer den Schlüssel rotiert, muss die MFA-Secrets mit
 * umschlüsseln — `scripts/reencrypt-credentials.ts` tut das.
 *
 * ── ALTBESTAND ──
 *
 * Ein TOTP-Secret ist Base32 (A–Z, 2–7), ein versiegeltes ist
 * `iv:tag:cipher` in Kleinbuchstaben-Hex. Die Formate überschneiden sich nicht,
 * also kann `openMfaSecret` Altbestand im Klartext erkennen und unverändert
 * durchreichen — bestehende MFA-Nutzer bleiben bis zur Migration
 * (`npm run mfa:seal`) anmeldefähig.
 *
 * ── GESCHLOSSEN SCHEITERN ──
 *
 * `decryptCredentials` liefert bei falschem Schlüssel still `{}`. Für ein
 * Login-Geheimnis ist das falsch: Hier wird laut geworfen, die Route antwortet
 * mit 500 und gibt KEINE Tokens aus.
 *
 * Linear: THE-858
 */
import { encryptCredentials, decryptCredentials } from './Connection';

/** Format der versiegelten Ablage: 12-Byte-IV : 16-Byte-Tag : Chiffrat, je Hex. */
const SEALED = /^[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/;

export class MfaSecretUnreadableError extends Error {
  constructor() {
    super('MFA secret could not be decrypted — check CREDENTIAL_ENCRYPTION_KEY (was it rotated without re-encrypting?)');
    this.name = 'MfaSecretUnreadableError';
  }
}

export function isSealedMfaSecret(stored: string): boolean {
  return SEALED.test(stored);
}

export function sealMfaSecret(plain: string): string {
  return encryptCredentials({ totp: plain });
}

/** Klartext für den Code-Vergleich. Altbestand wird durchgereicht, Unlesbares wirft. */
export function openMfaSecret(stored: string): string {
  if (!isSealedMfaSecret(stored)) return stored;
  const totp = decryptCredentials(stored).totp;
  if (!totp) throw new MfaSecretUnreadableError();
  return totp;
}
