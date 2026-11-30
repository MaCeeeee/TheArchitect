/**
 * Bericht — Policy-Regeln, die nicht auswertbar sind.
 *
 * Seit der Härtung der Regel-Auswertung zählen ungültige oder unsichere
 * Regex-Muster (RE2) und unbekannte Operatoren als NICHT konform und erzeugen
 * eine Verletzung „Rule could not be evaluated". Regeln, die vorher gespeichert
 * wurden, können genau das auslösen. Dieses Skript listet sie auf, damit ein
 * Mensch sie korrigiert.
 *
 * NUR LESEND. Nichts wird gelöscht oder geändert.
 *
 * Mac (Dev):  npm run report:invalid-policy-rules --workspace=@thearchitect/server
 * VPS (Prod): docker compose -f docker-compose.prod.yml exec app node packages/server/dist/scripts/report-invalid-policy-rules.js
 */
import mongoose from 'mongoose';
import { checkPolicyRule } from '../services/policyRuleValidation';

export interface InvalidPolicyRule {
  policyId: string;
  projectId: string;
  name: string;
  status: string;
  enabled: boolean;
  ruleId?: string;
  index: number;
  field?: unknown;
  operator?: unknown;
  value?: unknown;
  reason: string;
}

interface RawPolicy {
  _id: mongoose.Types.ObjectId;
  projectId?: mongoose.Types.ObjectId;
  name?: string;
  status?: string;
  enabled?: boolean;
  rules?: Array<{ ruleId?: string; field?: unknown; operator?: unknown; value?: unknown }>;
}

/** Testbarer Kern. Liest die Collection direkt — am Schema vorbei, wie der Altbestand entstand. */
export async function findInvalidPolicyRules(): Promise<InvalidPolicyRule[]> {
  const coll = mongoose.connection.db!.collection<RawPolicy>('policies');
  const out: InvalidPolicyRule[] = [];
  for await (const p of coll.find({}, { projection: { projectId: 1, name: 1, status: 1, enabled: 1, rules: 1 } })) {
    (p.rules ?? []).forEach((rule, index) => {
      const reason = checkPolicyRule(rule);
      if (!reason) return;
      out.push({
        policyId: String(p._id),
        projectId: String(p.projectId ?? ''),
        name: p.name ?? '',
        status: p.status ?? 'active',
        enabled: p.enabled !== false,
        ruleId: rule?.ruleId,
        index,
        field: rule?.field,
        operator: rule?.operator,
        value: rule?.value,
        reason,
      });
    });
  }
  return out;
}

if (require.main === module) {
  (async () => {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/thearchitect';
    await mongoose.connect(uri);
    const rows = await findInvalidPolicyRules();
    console.log(`[report-invalid-policy-rules] ${rows.length} non-evaluable rule(s)`);
    for (const r of rows) console.log(JSON.stringify(r));
    await mongoose.disconnect();
  })().catch((err) => { console.error(err); process.exit(1); });
}
