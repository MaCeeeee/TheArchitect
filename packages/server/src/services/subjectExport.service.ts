/**
 * subjectExport — Auskunft und Datenübertragbarkeit (Art. 15/20 DSGVO, THE-857).
 *
 * Ein Kern für beide Wege:
 *  - `GET /api/settings/export`: der Nutzer holt seine Daten selbst
 *  - `npm run dsr:export -- --email …`: E-Mail-Anfragen an privacy@ (Ablauf:
 *    docs/runbooks/betroffenenanfragen.md)
 *
 * ── UMFANG (PO-Entscheidung 29.11.2026) ──
 *
 * Konto, Sitzungen und JEDER Datensatz, der auf den Nutzer verweist (per ID
 * oder E-Mail). Bei eigenen Projekten die Metadaten inkl. Stakeholder, aber
 * OHNE Architektur-Inhalte (Neo4j-Elemente, Versions-Snapshots). Auch
 * Aufbewahrtes (Audit-Log) gehört dazu: Art. 15 fragt, was wir verarbeiten,
 * nicht, was eine Löschung überlebt (THE-656).
 *
 * ── DRIFT-SCHUTZ ──
 *
 * `SUBJECT_SOURCES` ist eine Liste, und Listen veralten. Der Test
 * `subjectExport.coverage.test.ts` lädt alle Modelle und wird rot, sobald ein
 * Pfad mit Nutzerbezug (ref: 'User', userId/createdBy/…/…Email) hier fehlt.
 *
 * ── KEINE GEHEIMNISSE ──
 *
 * Passwort-Hash, MFA-Secret, Tokens und Zugangsdaten sind keine Auskunft,
 * sondern ein Angriffswerkzeug. `redactSecrets` entfernt sie nach Feldnamen,
 * rekursiv und in jeder Sammlung — auch in künftigen Feldern.
 *
 * Linear: THE-857
 */
import mongoose, { Model } from 'mongoose';
import { User } from '../models/User';
import { ApiKey } from '../models/ApiKey';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { AuditChecklist } from '../models/AuditChecklist';
import { AuditLog } from '../models/AuditLog';
import { ComplianceRequirement } from '../models/ComplianceRequirement';
import { Connection } from '../models/Connection';
import { ContextTrace } from '../models/ContextTrace';
import { CustomPersona } from '../models/CustomPersona';
import { ImportProfile } from '../models/ImportProfile';
import { Invitation } from '../models/Invitation';
import { NormMapping } from '../models/NormMapping';
import { OracleAssessment } from '../models/OracleAssessment';
import { PatternAdoptionModel as PatternAdoption } from '../models/PatternAdoption';
import { PatternEndorsementModel as PatternEndorsement } from '../models/PatternEndorsement';
import { Policy } from '../models/Policy';
import { PolicyViolation } from '../models/PolicyViolation';
import { Project } from '../models/Project';
import { RegisterEntry } from '../models/RegisterEntry';
import { RemediationProposal } from '../models/RemediationProposal';
import { SectionDerivation } from '../models/SectionDerivation';
import { SimulationRun } from '../models/SimulationRun';
import { Standard } from '../models/Standard';
import { StandardMapping } from '../models/StandardMapping';
import { Template } from '../models/Template';
import { TransformationRoadmap } from '../models/TransformationRoadmap';
import { WfcompAssessment } from '../models/WfcompAssessment';
import { Workspace } from '../models/Workspace';

export const SUBJECT_EXPORT_FORMAT = 'thearchitect.subject-export.v1';
export const PRIVACY_POLICY_URL = 'https://thearchitect.site/privacy';
export const PRIVACY_CONTACT = 'privacy@thearchitect.site';

export interface SubjectSource {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>;
  /** Pfade, die die ID des Nutzers tragen (ObjectId oder String). */
  byId?: string[];
  /** Pfade, die die E-Mail-Adresse des Nutzers tragen. */
  byEmail?: string[];
}

/**
 * Jede Sammlung mit Nutzerbezug außer `users` und `projects` (Sonderfälle,
 * siehe `SPECIAL_SOURCES`). Reihenfolge = Reihenfolge im Export.
 */
export const SUBJECT_SOURCES: SubjectSource[] = [
  { model: ApiKey, byId: ['userId'] },
  { model: Connection, byId: ['userId'] },
  { model: AuditLog, byId: ['userId'] },
  { model: Invitation, byId: ['inviterUserId'], byEmail: ['invitedEmail'] },
  { model: ApprovalRequest, byId: ['requesterId', 'steps.approverId'] },
  { model: AuditChecklist, byId: ['responsibleUserId', 'items.assignedTo'] },
  { model: ComplianceRequirement, byId: ['assigneeId'] },
  { model: ContextTrace, byId: ['userId'] },
  { model: CustomPersona, byId: ['userId'] },
  { model: ImportProfile, byId: ['userId'] },
  { model: NormMapping, byId: ['createdBy'] },
  { model: OracleAssessment, byId: ['userId'] },
  { model: PatternAdoption, byId: ['userId'] },
  { model: PatternEndorsement, byId: ['userId'] },
  { model: Policy, byId: ['createdBy', 'updatedBy'] },
  { model: PolicyViolation, byId: ['resolvedBy', 'suppressedBy'] },
  { model: RegisterEntry, byId: ['createdBy'] },
  { model: RemediationProposal, byId: ['createdBy', 'appliedBy'] },
  { model: SectionDerivation, byId: ['derivedBy', 'decidedBy', 'lastDecision.by'] },
  { model: SimulationRun, byId: ['createdBy'] },
  { model: Standard, byId: ['uploadedBy'] },
  { model: StandardMapping, byId: ['createdBy'] },
  { model: Template, byId: ['authorId'] },
  { model: TransformationRoadmap, byId: ['createdBy'] },
  { model: WfcompAssessment, byId: ['assessedBy'] },
  { model: Workspace, byId: ['createdBy'] },
];

/** Sammlungen mit eigener Logik — für den Abdeckungs-Test deklariert. */
export const SPECIAL_SOURCES: Record<string, { paths: string[]; why: string }> = {
  User: { paths: ['_id', 'email', 'oauthProviders.email'], why: 'das Konto selbst → Abschnitt "account"' },
  Project: {
    paths: ['ownerId', 'collaborators.userId', 'versions.createdBy'],
    why: 'eigene Projekte als Metadaten ohne Architektur-Inhalte, fremde nur als Mitgliedschaft → Abschnitt "projects"',
  },
};

// ─── Reine Bausteine ─────────────────────────────────────────────────────────

/** Feldnamen, die nie in einen Export gehören (Endung, Groß/Klein egal). */
export const SECRET_KEY = /(password|secret|token|hash|credentials?)$/i;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

/** Entfernt Geheimnis-Felder rekursiv. Lässt ObjectId/Date/Buffer unangetastet. REIN. */
export function redactSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => redactSecrets(v)) as unknown as T;
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (SECRET_KEY.test(k)) continue;
    out[k] = redactSecrets(v);
  }
  return out as T;
}

/** Filter, der jeden Datensatz einer Quelle mit Bezug zum Nutzer trifft. REIN. */
export function subjectFilter(
  source: Pick<SubjectSource, 'byId' | 'byEmail'>,
  subject: { id: string; email: string },
): Record<string, unknown> {
  const ids: unknown[] = [subject.id];
  if (mongoose.Types.ObjectId.isValid(subject.id)) ids.unshift(new mongoose.Types.ObjectId(subject.id));
  const or: Record<string, unknown>[] = [
    ...(source.byId ?? []).map((p) => ({ [p]: { $in: ids } })),
    ...(source.byEmail ?? []).map((p) => ({ [p]: subject.email.toLowerCase() })),
  ];
  return or.length === 1 ? or[0] : { $or: or };
}

interface ProjectDoc {
  _id: unknown;
  name?: string;
  ownerId?: unknown;
  collaborators?: Array<{ userId?: unknown; role?: string; joinedAt?: unknown }>;
  versions?: Array<Record<string, unknown>>;
  [k: string]: unknown;
}

/**
 * Eigenes Projekt → Metadaten ohne Architektur-Inhalte (Versions-Snapshots).
 * Fremdes Projekt → nur die eigene Mitgliedschaft; die Daten der anderen
 * gehören nicht in diese Auskunft (Art. 15 Abs. 4). REIN.
 */
export function projectView(project: ProjectDoc, userId: string): Record<string, unknown> {
  if (String(project.ownerId) === userId) {
    const versions = (project.versions ?? []).map(({ snapshot: _snapshot, ...meta }) => meta);
    return { relation: 'owner', ...redactSecrets({ ...project, versions }) };
  }
  const membership = (project.collaborators ?? []).find((c) => String(c.userId) === userId);
  const ownVersions = (project.versions ?? [])
    .filter((v) => String(v.createdBy) === userId)
    .map(({ snapshot: _snapshot, ...meta }) => meta);
  return {
    relation: membership ? 'collaborator' : 'contributor',
    _id: project._id,
    name: project.name,
    ...(membership ? { role: membership.role, joinedAt: membership.joinedAt } : {}),
    ...(ownVersions.length ? { versionsCreatedByYou: ownVersions } : {}),
  };
}

// ─── Zusammenbau ─────────────────────────────────────────────────────────────

export class SubjectNotFoundError extends Error {
  constructor() {
    super('No account for this subject');
    this.name = 'SubjectNotFoundError';
  }
}

export interface SubjectExport {
  meta: {
    format: string;
    generatedAt: string;
    subject: { id: string; email: string };
    legalBasis: string;
    information: string;
    scope: string;
    omitted: string;
    counts: Record<string, number>;
  };
  account: Record<string, unknown>;
  sessions: unknown[];
  projects: Record<string, unknown>[];
  records: Record<string, unknown[]>;
}

export interface SubjectExportDeps {
  listSessions: (userId: string) => Promise<unknown[]>;
  now: () => Date;
}

/** Lookup per E-Mail für den Admin-Weg (E-Mail-Anfragen). */
export async function findSubjectIdByEmail(email: string): Promise<string | null> {
  const user = await User.findOne({ email: email.toLowerCase().trim() }, { _id: 1 }).lean();
  return user ? String(user._id) : null;
}

export async function buildSubjectExport(userId: string, deps: SubjectExportDeps): Promise<SubjectExport> {
  const user = await User.findById(userId).lean();
  if (!user) throw new SubjectNotFoundError();
  const subject = { id: String(user._id), email: String(user.email) };

  const records: Record<string, unknown[]> = {};
  for (const source of SUBJECT_SOURCES) {
    const docs = await source.model.find(subjectFilter(source, subject)).lean();
    records[source.model.collection.collectionName] = docs.map((d) => redactSecrets(d));
  }

  const projectDocs = (await Project.find(
    subjectFilter({ byId: SPECIAL_SOURCES.Project.paths }, subject),
  ).lean()) as unknown as ProjectDoc[];
  const projects = projectDocs.map((p) => projectView(p, subject.id));

  const sessions = await deps.listSessions(subject.id);
  const account = redactSecrets(user as unknown as Record<string, unknown>);

  const counts: Record<string, number> = { sessions: sessions.length, projects: projects.length };
  for (const [k, v] of Object.entries(records)) counts[k] = v.length;

  return {
    meta: {
      format: SUBJECT_EXPORT_FORMAT,
      generatedAt: deps.now().toISOString(),
      subject,
      legalBasis: 'Art. 15 DSGVO (Auskunft) und Art. 20 DSGVO (Datenübertragbarkeit)',
      information:
        `Zwecke, Empfänger, Speicherdauer, Herkunft und Ihre Rechte: ${PRIVACY_POLICY_URL}. ` +
        `Fragen und weitere Anträge: ${PRIVACY_CONTACT}.`,
      scope:
        'Ihr Konto, Ihre Sitzungen und jeder Datensatz, der auf Sie verweist (per Nutzer-ID oder E-Mail-Adresse), ' +
        'einschließlich aufbewahrter Audit-Einträge. Eigene Projekte als Metadaten inklusive der dort erfassten Stakeholder.',
      omitted:
        'Nicht enthalten: Passwort-Hash, MFA-Secret, Tokens und Zugangsdaten (Sicherheitsgeheimnisse, keine Auskunftsdaten); ' +
        'Architektur-Inhalte Ihrer Projekte (Elemente, Verbindungen, Versions-Snapshots) — auf Anfrage an ' +
        `${PRIVACY_CONTACT}; Daten anderer Nutzer in Projekten, an denen Sie nur mitarbeiten.`,
      counts,
    },
    account,
    sessions,
    projects,
    records,
  };
}
