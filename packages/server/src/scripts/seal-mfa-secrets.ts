/**
 * seal-mfa-secrets — Klartext-Altbestand der MFA-Secrets versiegeln (THE-858).
 *
 *   npm run mfa:seal            # Trockenlauf: zählt nur
 *   npm run mfa:seal -- --apply # versiegelt
 *
 * ── REIHENFOLGE ──
 *
 * ERST den Server mit THE-858 deployen, DANN dieses Skript. Der alte Code
 * liest das Secret als Klartext — würde vorher versiegelt, schlüge jede
 * MFA-Anmeldung fehl. Der neue Code liest beide Formate.
 *
 * ── DERSELBE SCHLÜSSEL WIE DER SERVER ──
 *
 * Versiegelt wird mit `CREDENTIAL_ENCRYPTION_KEY` aus der Umgebung — es muss
 * exakt der Schlüssel des laufenden Servers sein. Anders als der Server fällt
 * das Skript NIE auf den Entwicklungs-Ersatzschlüssel zurück: Ein lokaler Lauf
 * ohne Schlüssel gegen die Prod-Datenbank würde sonst alles mit dem
 * Null-Schlüssel versiegeln.
 *
 * ── KEINE KLARTEXT-AUSGABE ──
 *
 * Das Skript gibt nie ein Secret aus, auch nicht gekürzt. Es zählt nur
 * (Muster: reencrypt-credentials.ts, THE-534).
 *
 * ── UND DANACH ──
 *
 * Versiegeln schützt ab jetzt. Es macht nicht ungeschehen, dass die Secrets im
 * Klartext lagen — auch in Backups, die vor diesem Lauf entstanden sind.
 * Ob betroffene Nutzer MFA neu einrichten sollen, ist eine Risiko-Entscheidung
 * (siehe Abschlussmeldung).
 *
 * Linear: THE-858
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { validateCredentialKey } from '../models/credentialKey';
import { isSealedMfaSecret, sealMfaSecret } from '../models/mfaSecret';

export interface SealPlan {
  total: number;
  sealed: number;
  plaintext: number;
}

/** Was ein Lauf täte — ohne zu schreiben. REIN. */
export function planMfaSealing(users: Array<{ mfaSecret?: string | null }>): SealPlan {
  const plan: SealPlan = { total: 0, sealed: 0, plaintext: 0 };
  for (const u of users) {
    if (!u.mfaSecret) continue;
    plan.total += 1;
    if (isSealedMfaSecret(u.mfaSecret)) plan.sealed += 1;
    else plan.plaintext += 1;
  }
  return plan;
}

/** Bricht ab, wenn kein echter Schlüssel gesetzt ist — kein Ersatzschlüssel. REIN. */
export function sealingKeyProblem(key: string | undefined): string | null {
  return validateCredentialKey(key);
}

async function main(): Promise<void> {
  const apply = process.argv.slice(2).includes('--apply');

  const problem = sealingKeyProblem(process.env.CREDENTIAL_ENCRYPTION_KEY);
  if (problem) {
    console.error(`[mfa:seal] Abbruch: ${problem}`);
    console.error('[mfa:seal] Es muss exakt der CREDENTIAL_ENCRYPTION_KEY des laufenden Servers gesetzt sein.');
    process.exitCode = 2;
    return;
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[mfa:seal] MONGODB_URI fehlt.');
    process.exitCode = 2;
    return;
  }

  await mongoose.connect(uri);
  const users = mongoose.connection.collection('users');
  const docs = (await users
    .find({ mfaSecret: { $exists: true, $ne: null } }, { projection: { mfaSecret: 1 } })
    .toArray()) as unknown as Array<{ _id: unknown; mfaSecret?: string }>;

  const plan = planMfaSealing(docs);
  console.log(`[mfa:seal] ${plan.total} MFA-Secret(s): ${plan.sealed} bereits versiegelt · ${plan.plaintext} im Klartext`);

  if (!apply) {
    console.log('[mfa:seal] TROCKENLAUF — nichts geschrieben. Mit --apply ausführen, wenn die Zahlen stimmen.');
    await mongoose.disconnect();
    return;
  }

  let written = 0;
  for (const d of docs) {
    if (!d.mfaSecret || isSealedMfaSecret(d.mfaSecret)) continue;
    await users.updateOne({ _id: d._id as never }, { $set: { mfaSecret: sealMfaSecret(d.mfaSecret) } });
    written += 1;
  }
  console.log(`[mfa:seal] ${written} MFA-Secret(s) versiegelt.`);
  console.log(
    '[mfa:seal] WICHTIG: Versiegeln schützt ab jetzt — die Secrets lagen bis heute im Klartext, auch in ' +
      'älteren Backups. Wer Zugriff auf solche Backups hatte oder haben könnte, kann für diese Konten ' +
      'weiterhin Codes erzeugen. Im Zweifel MFA für die betroffenen Konten neu einrichten lassen.',
  );
  await mongoose.disconnect();
}

if (require.main === module) {
  void main();
}
