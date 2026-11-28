/**
 * feedback-inventory — zählt, welche menschlichen Entscheidungen (Feedback-Signale)
 * zu KI-/Score-Vorschlägen in der DB liegen, und ob sie für eine Kalibrierung
 * von Konfidenz-Schwellen reichen.
 *
 * STRIKT READ-ONLY: nur aggregate()/countDocuments(). Gibt ausschließlich
 * Aggregat-Zahlen aus — keine Inhalte, keine Namen, keine Projekt-IDs.
 *
 *   npx ts-node src/scripts/feedback-inventory.ts
 *   npx ts-node src/scripts/feedback-inventory.ts --json > feedback-inventory.json
 */
import mongoose, { type Model, type PipelineStage } from 'mongoose';
import { LawDiscoveryFinding } from '../models/LawDiscoveryFinding';
import { ComplianceMapping } from '../models/ComplianceMapping';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { RemediationProposal } from '../models/RemediationProposal';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { RegisterEntry } from '../models/RegisterEntry';
import { AuditLog } from '../models/AuditLog';

// ─── Reine Logik (ohne DB — testbar) ─────────────────────────────

export const CONFIDENCE_BUCKETS = [0, 0.2, 0.4, 0.5, 0.6, 0.8, 0.9, 1.000001];

/**
 * Faustregel (keine harte Statistik): Für eine grobe Schwellen-Kalibrierung braucht
 * man pro Klasse (positiv / negativ) ~100 Entscheidungen, für eine verlässliche
 * Konfidenz-Kalibrierung über mehrere Buckets eher ~300+ insgesamt.
 */
export type Readiness = 'keine-negativen' | 'zu-wenig' | 'grob' | 'kalibrierbar';

export function assessReadiness(positives: number, negatives: number): Readiness {
  if (negatives === 0) return 'keine-negativen';
  if (Math.min(positives, negatives) < 100) return 'zu-wenig';
  if (positives + negatives < 300) return 'grob';
  return 'kalibrierbar';
}

export function bucketLabel(lower: number | string): string {
  if (typeof lower !== 'number') return String(lower);
  const i = CONFIDENCE_BUCKETS.indexOf(lower);
  const upper = CONFIDENCE_BUCKETS[i + 1];
  return `${lower.toFixed(1)}–${upper >= 1 ? '1.0' : upper.toFixed(1)}`;
}

// ─── DB-Abfragen ─────────────────────────────────────────────────

type Row = Record<string, unknown> & { n: number };

async function groupCount(model: Model<any>, by: Record<string, string>, match: object = {}): Promise<Row[]> {
  const pipeline: PipelineStage[] = [
    { $match: match },
    { $group: { _id: by, n: { $sum: 1 } } },
    { $sort: { n: -1 } },
  ];
  const rows = await model.aggregate<{ _id: Record<string, unknown>; n: number }>(pipeline);
  return rows.map((r) => ({ ...r._id, n: r.n }));
}

async function confidenceByStatus(model: Model<any>, field: string, match: object = {}): Promise<Row[]> {
  const rows = await model.aggregate<{ _id: { status: string; bucket: number | string }; n: number }>([
    { $match: match },
    {
      $addFields: {
        bucket: {
          $let: {
            vars: { c: `$${field}` },
            in: {
              $cond: [
                { $isNumber: '$$c' },
                {
                  $last: {
                    $filter: {
                      input: CONFIDENCE_BUCKETS.slice(0, -1),
                      as: 'b',
                      cond: { $gte: ['$$c', '$$b'] },
                    },
                  },
                },
                'none',
              ],
            },
          },
        },
      },
    },
    { $group: { _id: { status: '$status', bucket: '$bucket' }, n: { $sum: 1 } } },
    { $sort: { '_id.status': 1, '_id.bucket': 1 } },
  ]);
  return rows.map((r) => ({ status: r._id.status, bucket: bucketLabel(r._id.bucket), n: r.n }));
}

async function distinctProjects(model: Model<any>, match: object): Promise<number> {
  return (await model.distinct('projectId', match)).length;
}

function sum(rows: Row[], pred: (r: Row) => boolean): number {
  return rows.filter(pred).reduce((a, r) => a + r.n, 0);
}

async function collect() {
  const lawFindings = await groupCount(LawDiscoveryFinding, { status: '$status', createdBy: '$createdBy', judgeModel: '$judgeModel' });
  const mappings = await groupCount(ComplianceMapping, { status: '$status', createdBy: '$createdBy' });
  const requirements = await groupCount(ComplianceRequirement, { status: '$status', createdBy: '$createdBy' });
  const remediation = await groupCount(RemediationProposal, { status: '$status', source: '$source' });
  const approvals = await groupCount(ApprovalRequest, { status: '$status' });
  const register = await groupCount(RegisterEntry, { status: '$status', source: '$source' });
  const auditFeedback = await groupCount(
    AuditLog,
    { action: '$action', month: { $dateToString: { format: '%Y-%m', date: '$timestamp' } } as unknown as string },
    { action: { $regex: /confirm|reject|attest|approv|redundancy|resolve|dismiss|accept/i } },
  );

  const confidence = {
    lawFindings: await confidenceByStatus(LawDiscoveryFinding, 'confidence'),
    mappings: await confidenceByStatus(ComplianceMapping, 'confidence'),
    requirements: await confidenceByStatus(ComplianceRequirement, 'extractionConfidence', { createdBy: 'llm' }),
    remediation: await confidenceByStatus(RemediationProposal, 'confidence'),
  };

  const projects = {
    lawFindingsReviewed: await distinctProjects(LawDiscoveryFinding, { status: { $in: ['confirmed', 'rejected'] } }),
    mappingsConfirmed: await distinctProjects(ComplianceMapping, { status: 'confirmed' }),
  };

  // Positiv/Negativ je Signal. Achtung bei der Interpretation – s. Kommentare.
  const readiness = {
    lawDiscovery: (() => {
      const p = sum(lawFindings, (r) => r.status === 'confirmed');
      const n = sum(lawFindings, (r) => r.status === 'rejected');
      return { positives: p, negatives: n, readiness: assessReadiness(p, n) };
    })(),
    // Es gibt keinen Reject-Endpoint für Mappings → negatives sind strukturell 0.
    complianceMapping: (() => {
      const p = sum(mappings, (r) => r.status === 'confirmed');
      const n = sum(mappings, (r) => r.status === 'rejected');
      return { positives: p, negatives: n, readiness: assessReadiness(p, n) };
    })(),
    // 'waived' ist KEIN sauberes "falsch extrahiert" – nur ein Proxy.
    requirementsLlm: (() => {
      const llm = requirements.filter((r) => r.createdBy === 'llm');
      const p = sum(llm, (r) => r.status === 'done' || r.status === 'in_progress');
      const n = sum(llm, (r) => r.status === 'waived');
      return { positives: p, negatives: n, readiness: assessReadiness(p, n), note: 'waived ist nur ein Proxy für Ablehnung' };
    })(),
    // 'rejected' wird heute auch bei LLM-/Parse-Fehlern gesetzt → kein Mensch-Signal.
    remediation: (() => {
      const p = sum(remediation, (r) => r.status === 'applied' || r.status === 'partially_applied');
      const n = sum(remediation, (r) => r.status === 'expired');
      return { positives: p, negatives: n, readiness: assessReadiness(p, n), note: "'rejected' = technischer Fehler, nicht gezählt" };
    })(),
  };

  return { generatedAt: new Date().toISOString(), readiness, projects, counts: { lawFindings, mappings, requirements, remediation, approvals, register }, confidence, auditFeedback };
}

function printTable(title: string, rows: Row[]): void {
  console.log(`\n## ${title}`);
  if (rows.length === 0) {
    console.log('  (keine Daten)');
    return;
  }
  console.table(rows);
}

async function main(): Promise<void> {
  const dotenv = await import('dotenv');
  dotenv.config();
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[feedback-inventory] MONGODB_URI not set');
    process.exit(1);
  }
  await mongoose.connect(uri, { readPreference: 'secondaryPreferred' });
  try {
    const report = await collect();
    if (process.argv.includes('--json')) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    console.log(`# Feedback-Inventar (${report.generatedAt})`);
    console.log('\n## Kalibrierungs-Readiness');
    console.table(report.readiness);
    console.log('Projekte mit Review-Entscheidungen:', report.projects);
    for (const [k, rows] of Object.entries(report.counts)) printTable(`Status-Verteilung: ${k}`, rows);
    for (const [k, rows] of Object.entries(report.confidence)) printTable(`Konfidenz × Status: ${k}`, rows);
    printTable('Audit-Log: Feedback-Aktionen pro Monat', report.auditFeedback);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[feedback-inventory] failed', err);
    process.exit(1);
  });
}
