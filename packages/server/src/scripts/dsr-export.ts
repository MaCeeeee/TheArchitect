/**
 * dsr-export — Auskunft für E-Mail-Anfragen an privacy@ (Art. 15/20 DSGVO, THE-857).
 *
 *   Mac (Dev):  npm run dsr:export -- --email person@example.com --out export.json
 *   VPS (Prod): siehe docs/runbooks/betroffenenanfragen.md (Datei im Container
 *               erzeugen, per `cat` abholen, im Container löschen)
 *
 * Erzeugt dieselbe Datei wie `GET /api/settings/export` (ein Kern,
 * services/subjectExport.service.ts). Ablauf, Frist und Identitätsprüfung:
 * docs/runbooks/betroffenenanfragen.md
 *
 * ── AUSGABE ──
 *
 * Die JSON-Datei geht nach `--out` (Rechte 0600), nie nach stdout: Der Logger
 * schreibt dort hin (z. B. „[Redis] Connected“) und würde die Datei verderben,
 * und personenbezogene Daten gehören nicht in die Scrollback-Historie eines
 * Terminals. Statusmeldungen gehen nach stderr. Eine vorhandene Datei wird
 * nicht überschrieben.
 *
 * ── IDENTITÄT (PO-Entscheidung 29.11.2026) ──
 *
 * Die Datei geht AUSSCHLIESSLICH an die E-Mail-Adresse des Kontos. Das Skript
 * nennt sie am Ende noch einmal — kam die Anfrage von einer anderen Adresse,
 * wird nichts verschickt.
 *
 * Der Abruf wird im Audit-Log des Betroffenen vermerkt (action
 * `dsr.export.admin`), damit er in einer späteren Auskunft sichtbar ist.
 *
 * Linear: THE-857
 */
import 'dotenv/config';
import fs from 'fs';
import mongoose from 'mongoose';
import { buildSubjectExport, findSubjectIdByEmail } from '../services/subjectExport.service';
import { listSessions } from '../services/session.service';
import { getRedis } from '../config/redis';
import { AuditLog } from '../models/AuditLog';

function arg(argv: string[], flag: string): string | undefined {
  const i = argv.indexOf(flag);
  return i !== -1 ? argv[i + 1] : undefined;
}

/** Prüft die Aufrufbedingungen, bevor irgendetwas gelesen wird. REIN. */
export function dsrExportProblem(
  email: string | undefined,
  out: string | undefined,
  outExists: (p: string) => boolean = fs.existsSync,
): string | null {
  if (!email || !email.includes('@') || !out) return 'Usage: dsr-export --email <adresse> --out <datei.json>';
  if (outExists(out)) return `${out} existiert bereits — wird nicht überschrieben.`;
  return null;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const email = arg(argv, '--email');
  const out = arg(argv, '--out');
  const problem = dsrExportProblem(email, out);
  if (problem) {
    console.error(`[dsr:export] ${problem}`);
    process.exitCode = 2;
    return;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[dsr:export] MONGODB_URI fehlt.');
    process.exitCode = 2;
    return;
  }
  await mongoose.connect(uri);
  try {
    const userId = await findSubjectIdByEmail(email!);
    if (!userId) {
      console.error('[dsr:export] Kein Konto mit dieser Adresse. Antwort an die anfragende Person: Es sind keine Kontodaten gespeichert.');
      console.error('[dsr:export] Hinweis: Das prüft nur Konten — die Warteliste (THE-537) ist hier nicht erfasst.');
      process.exitCode = 3;
      return;
    }
    const data = await buildSubjectExport(userId, {
      listSessions: async (uid) => {
        try {
          return await listSessions(getRedis(), uid);
        } catch {
          console.error('[dsr:export] WARNUNG: Redis nicht erreichbar — Sitzungen fehlen im Export.');
          return [];
        }
      },
      now: () => new Date(),
    });
    await AuditLog.create({
      userId,
      action: 'dsr.export.admin',
      entityType: 'user',
      entityId: userId,
      riskLevel: 'high',
      ip: '',
      userAgent: 'scripts/dsr-export',
    });
    fs.writeFileSync(out!, JSON.stringify(data, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    console.error(`[dsr:export] Export geschrieben nach ${out}: ${JSON.stringify(data.meta.counts)}`);
    console.error(`[dsr:export] NUR an die Konto-Adresse ${data.meta.subject.email} senden — an keine andere.`);
  } finally {
    await mongoose.disconnect();
    try {
      getRedis().disconnect();
    } catch {
      /* nichts zu schließen */
    }
  }
}

if (require.main === module) {
  void main();
}
