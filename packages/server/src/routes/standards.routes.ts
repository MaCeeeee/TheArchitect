import { Router, Request, Response } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/rbac.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';
import { PERMISSIONS, mapLegacySeverity, VIOLATION_SEVERITIES, type ViolationSeverity } from '@thearchitect/shared';
import { findMatchingDriver, projectPoliciesAsRequirements } from '../services/policy-to-requirement.service';
import {
  parseAndStore,
  getStandards,
  getStandard,
  deleteStandard,
  getMappings,
  getMappingMatrix,
  upsertMapping,
  bulkCreateMappings,
  deleteMapping,
} from '../services/standards.service';
import { generateMappingSuggestions, validateConfidence, generatePoliciesFromStandard, suggestMissingElements } from '../services/ai.service';
import { getPipelineNorm, getNorm, derivePipelineAnchorId } from '../services/norm.service';
import { mapRegulationsBatch } from '../services/complianceMapping.service';
import { loadProjectCandidateElements } from '../services/complianceElements.service';
import { StandardMapping } from '../models/StandardMapping';
import { Policy, ensureRuleIds } from '../models/Policy';
import { partitionPolicyRules, type RejectedRule } from '../services/policyRuleValidation';
import {
  getOrCreatePipelineState,
  refreshMappingStats,
  refreshPolicyStats,
  getPipelineStatus,
  getPortfolioOverview,
  captureComplianceSnapshot,
  getComplianceSnapshots,
} from '../services/compliance-pipeline.service';
import { AuditChecklist } from '../models/AuditChecklist';

const router = Router();
router.use(authenticate);

function getUserId(req: Request): string {
  const user = req.user as unknown as { _id: { toString(): string }; userId?: string };
  return user.userId || user._id.toString();
}
function pid(req: Request): string {
  return String(req.params.projectId);
}
function sid(req: Request): string {
  return String(req.params.standardId);
}

// Multer config: memory storage, PDF only, max 20MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

// ─── Standards CRUD ───

// Upload + parse PDF
router.post(
  '/:projectId/standards/upload',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  upload.single('standard'),
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No PDF file uploaded' });
      }

      const { name, version, type, description } = req.body;
      if (!name) {
        return res.status(400).json({ error: 'name is required' });
      }

      const standard = await parseAndStore(
        pid(req),
        req.file.buffer,
        {
          name,
          version: version || '',
          type: type || 'iso',
          description: description || '',
        },
        getUserId(req),
      );

      // Create pipeline state for new standard
      await getOrCreatePipelineState(pid(req), String(standard._id));

      res.status(201).json({
        id: standard._id,
        name: standard.name,
        version: standard.version,
        type: standard.type,
        pageCount: standard.pageCount,
        sectionsCount: standard.sections.length,
        sections: standard.sections.map((s) => ({
          id: s.id,
          number: s.number,
          title: s.title,
          level: s.level,
        })),
      });
    } catch (err) {
      console.error('[Standards] Upload error:', err);
      res.status(500).json({ error: 'Failed to parse and store PDF' });
    }
  },
);

// List all standards for a project
router.get(
  '/:projectId/standards',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const standards = await getStandards(pid(req));
      res.json(standards);
    } catch (err) {
      console.error('[Standards] List error:', err);
      res.status(500).json({ error: 'Failed to list standards' });
    }
  },
);

// --- Compliance Pipeline Endpoints (BEFORE :standardId routes) ---

// GET pipeline status for all standards in project
router.get(
  '/:projectId/standards/pipeline-status',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const projectId = pid(req);
      const states = await getPipelineStatus(projectId);
      res.json(states);
    } catch (err) {
      console.error('[Pipeline] Status error:', err);
      res.status(500).json({ error: 'Failed to get pipeline status' });
    }
  }
);

// GET portfolio overview (aggregated)
router.get(
  '/:projectId/standards/portfolio',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const projectId = pid(req);
      const overview = await getPortfolioOverview(projectId);
      res.json(overview);
    } catch (err) {
      console.error('[Pipeline] Portfolio error:', err);
      res.status(500).json({ error: 'Failed to get portfolio' });
    }
  }
);

// ─── Compliance Snapshots (REQ-CDTP-016, REQ-CDTP-017) ───

// GET snapshot timeline for project
router.get(
  '/:projectId/standards/compliance-snapshots',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const standardId = req.query.standardId ? String(req.query.standardId) : undefined;
      const snapshots = await getComplianceSnapshots(pid(req), standardId);
      res.json(snapshots);
    } catch (err) {
      console.error('[Compliance] Snapshots error:', err);
      res.status(500).json({ error: 'Failed to get snapshots' });
    }
  }
);

// POST capture a new snapshot
router.post(
  '/:projectId/standards/compliance-snapshots/capture',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const standardId = req.body.standardId || undefined;
      const snapshot = await captureComplianceSnapshot(pid(req), standardId);

      // Advance pipeline states to 'tracking'
      const { CompliancePipelineState } = await import('../models/CompliancePipelineState');
      const filter: Record<string, unknown> = { projectId: pid(req) };
      if (standardId) filter.standardId = standardId;
      await CompliancePipelineState.updateMany(
        { ...filter, stage: { $in: ['uploaded', 'requirements_derived', 'mapped', 'policies_generated', 'roadmap_ready'] } },
        { $set: { lastSnapshotAt: new Date(), stage: 'tracking' } },
      );

      res.status(201).json(snapshot);
    } catch (err) {
      console.error('[Compliance] Capture snapshot error:', err);
      res.status(500).json({ error: 'Failed to capture snapshot' });
    }
  }
);

// ─── Audit Checklists (REQ-CDTP-020, REQ-CDTP-021, REQ-CDTP-023) ───

// GET all audit checklists for project
router.get(
  '/:projectId/standards/audit-checklists',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const checklists = await AuditChecklist.find({ projectId: pid(req) })
        .sort({ targetDate: 1 })
        .populate('responsibleUserId', 'name email');
      res.json(checklists);
    } catch (err) {
      console.error('[Audit] List checklists error:', err);
      res.status(500).json({ error: 'Failed to list audit checklists' });
    }
  }
);

// POST create audit checklist (auto-generates items from standard sections)
router.post(
  '/:projectId/standards/audit-checklists',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const { standardId, name, targetDate, responsibleUserId } = req.body;
      if (!standardId || !name || !targetDate) {
        return res.status(400).json({ error: 'standardId, name, and targetDate are required' });
      }

      const { Standard } = await import('../models/Standard');
      const standard = await Standard.findOne({ _id: standardId, projectId: pid(req) });
      if (!standard) return res.status(404).json({ error: 'Standard not found' });

      const crypto = await import('crypto');
      const items = standard.sections.map((s) => ({
        id: crypto.randomUUID(),
        sectionNumber: s.number,
        title: s.title,
        status: 'not_started' as const,
        evidence: [],
        notes: '',
      }));

      const checklist = await AuditChecklist.create({
        projectId: pid(req),
        standardId,
        name,
        targetDate: new Date(targetDate),
        responsibleUserId: responsibleUserId || undefined,
        items,
        overallReadiness: 0,
      });

      // Advance pipeline state to 'audit_ready'
      const { CompliancePipelineState } = await import('../models/CompliancePipelineState');
      await CompliancePipelineState.updateMany(
        { projectId: pid(req), standardId },
        { $set: { stage: 'audit_ready' } },
      );

      res.status(201).json(checklist);
    } catch (err) {
      console.error('[Audit] Create checklist error:', err);
      res.status(500).json({ error: 'Failed to create audit checklist' });
    }
  }
);

// GET single audit checklist
router.get(
  '/:projectId/standards/audit-checklists/:id',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const checklist = await AuditChecklist.findOne({
        _id: req.params.id,
        projectId: pid(req),
      }).populate('responsibleUserId', 'name email');
      if (!checklist) return res.status(404).json({ error: 'Checklist not found' });
      res.json(checklist);
    } catch (err) {
      console.error('[Audit] Get checklist error:', err);
      res.status(500).json({ error: 'Failed to get audit checklist' });
    }
  }
);

// PATCH update a checklist item (status, evidence, notes)
router.patch(
  '/:projectId/standards/audit-checklists/:id/items/:itemId',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const checklist = await AuditChecklist.findOne({
        _id: req.params.id,
        projectId: pid(req),
      });
      if (!checklist) return res.status(404).json({ error: 'Checklist not found' });

      const item = checklist.items.find((i) => i.id === req.params.itemId);
      if (!item) return res.status(404).json({ error: 'Item not found' });

      const { status, evidence, notes, assignedTo, dueDate } = req.body;
      if (status) item.status = status;
      if (evidence) item.evidence = evidence;
      if (notes !== undefined) item.notes = notes;
      if (assignedTo !== undefined) item.assignedTo = assignedTo || undefined;
      if (dueDate !== undefined) item.dueDate = dueDate ? new Date(dueDate) : undefined;

      // Recalculate overall readiness
      const total = checklist.items.length;
      if (total > 0) {
        const weights: Record<string, number> = {
          not_started: 0,
          in_progress: 0.25,
          evidence_collected: 0.75,
          verified: 1,
        };
        const score = checklist.items.reduce((sum, i) => sum + (weights[i.status] || 0), 0);
        checklist.overallReadiness = Math.round((score / total) * 100);
      }

      await checklist.save();
      res.json(checklist);
    } catch (err) {
      console.error('[Audit] Update item error:', err);
      res.status(500).json({ error: 'Failed to update checklist item' });
    }
  }
);

// Get single standard with sections
router.get(
  '/:projectId/standards/:standardId',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const standard = await getStandard(pid(req), sid(req));
      if (!standard) return res.status(404).json({ error: 'Standard not found' });
      res.json(standard);
    } catch (err) {
      console.error('[Standards] Get error:', err);
      res.status(500).json({ error: 'Failed to get standard' });
    }
  },
);

// Delete standard + all mappings
router.delete(
  '/:projectId/standards/:standardId',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const deleted = await deleteStandard(pid(req), sid(req));
      if (!deleted) return res.status(404).json({ error: 'Standard not found' });
      res.json({ success: true });
    } catch (err) {
      console.error('[Standards] Delete error:', err);
      res.status(500).json({ error: 'Failed to delete standard' });
    }
  },
);

// ─── Mappings ───

// Get all mappings for a standard
router.get(
  '/:projectId/standards/:standardId/mappings',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const mappings = await getMappings(pid(req), sid(req));
      res.json(mappings);
    } catch (err) {
      console.error('[Standards] Mappings list error:', err);
      res.status(500).json({ error: 'Failed to get mappings' });
    }
  },
);

// Get aggregated matrix (Sections × Layers)
router.get(
  '/:projectId/standards/:standardId/matrix',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const sectionIds = req.query.sectionIds
        ? String(req.query.sectionIds).split(',')
        : undefined;
      const matrix = await getMappingMatrix(pid(req), sid(req), sectionIds);
      res.json(matrix);
    } catch (err) {
      console.error('[Standards] Matrix error:', err);
      res.status(500).json({ error: 'Failed to build matrix' });
    }
  },
);

// Create or update a mapping
router.post(
  '/:projectId/standards/:standardId/mappings',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const { sectionId, sectionNumber, elementId, elementName, elementLayer, status, notes } = req.body;
      if (!sectionId || !elementId) {
        return res.status(400).json({ error: 'sectionId and elementId are required' });
      }

      const mapping = await upsertMapping({
        projectId: pid(req),
        standardId: sid(req),
        sectionId,
        sectionNumber: sectionNumber || '',
        elementId,
        elementName: elementName || '',
        elementLayer: elementLayer || '',
        status: status || 'gap',
        notes: notes || '',
        source: 'manual',
        createdBy: getUserId(req),
      });

      res.status(201).json(mapping);
    } catch (err) {
      console.error('[Standards] Mapping create error:', err);
      res.status(500).json({ error: 'Failed to create mapping' });
    }
  },
);

// Bulk create mappings (for AI suggestions)
router.post(
  '/:projectId/standards/:standardId/mappings/bulk',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const { mappings } = req.body;
      if (!Array.isArray(mappings)) {
        return res.status(400).json({ error: 'mappings array is required' });
      }

      const userId = getUserId(req);
      const prepared = mappings.map((m: Record<string, unknown>) => ({
        projectId: pid(req),
        standardId: sid(req),
        sectionId: String(m.sectionId || ''),
        sectionNumber: String(m.sectionNumber || ''),
        elementId: String(m.elementId || ''),
        elementName: String(m.elementName || ''),
        elementLayer: String(m.elementLayer || ''),
        status: (m.status as 'compliant' | 'partial' | 'gap' | 'not_applicable') || 'gap',
        notes: String(m.notes || ''),
        source: 'ai' as const,
        confidence: Number(m.confidence) || 0,
        createdBy: userId,
      }));

      const count = await bulkCreateMappings(prepared);
      res.status(201).json({ created: count });
    } catch (err) {
      console.error('[Standards] Bulk create error:', err);
      res.status(500).json({ error: 'Failed to bulk create mappings' });
    }
  },
);

// Delete a mapping
router.delete(
  '/:projectId/standards/:standardId/mappings/:mappingId',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const deleted = await deleteMapping(pid(req), String(req.params.mappingId));
      if (!deleted) return res.status(404).json({ error: 'Mapping not found' });
      res.json({ success: true });
    } catch (err) {
      console.error('[Standards] Mapping delete error:', err);
      res.status(500).json({ error: 'Failed to delete mapping' });
    }
  },
);

// POST refresh mapping stats for a standard
router.post(
  '/:projectId/standards/:standardId/refresh-stats',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const projectId = pid(req);
      const standardId = sid(req);
      const state = await refreshMappingStats(projectId, standardId);
      res.json(state);
    } catch (err) {
      console.error('[Pipeline] Refresh stats error:', err);
      res.status(500).json({ error: 'Failed to refresh stats' });
    }
  }
);

// ─── AI Policy Generation (SSE) — REQ-CDTP-006 ───

router.post(
  '/:projectId/standards/:standardId/generate-policies',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    if (!process.env.OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
      return res.status(503).json({ error: 'AI not configured' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    try {
      await generatePoliciesFromStandard(
        pid(req),
        sid(req),
        (text) => {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        },
        async (drafts) => {
          res.write(`data: ${JSON.stringify({ drafts, done: true })}\n\n`);
          res.end();
        },
        (err) => {
          res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
          res.end();
        },
      );
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Policy generation failed' });
      } else {
        res.write(`data: ${JSON.stringify({ error: 'Stream failed' })}\n\n`);
        res.end();
      }
    }
  },
);

// ─── Approve Policy Drafts — REQ-CDTP-009 ───

router.post(
  '/:projectId/standards/:standardId/approve-policies',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const { approved } = req.body;
      if (!Array.isArray(approved) || approved.length === 0) {
        return res.status(400).json({ error: 'approved array is required' });
      }

      const userId = getUserId(req);
      const projectId = pid(req);
      const standardId = sid(req);
      // THE-390 P4b: `standardId` kann ein `corpus:<source>`-workId sein. Policy.standardId
      // ist eine ObjectId — Korpus-Policies ankern deshalb (wie der Pipeline-State) über die
      // deterministische Pseudo-ObjectId, damit refreshPolicyStats sie wiederfindet (ADR-0004 E5).
      const isCorpus = standardId.startsWith('corpus:');
      const persistId = isCorpus ? String(derivePipelineAnchorId(standardId)) : standardId;

      // Ungültige Regeln (Regex, Operator) aus LLM-Entwürfen verwerfen statt den
      // ganzen Stapel an insertMany scheitern zu lassen — und offen zurückmelden.
      const rejectedRules: Array<RejectedRule & { policyName: unknown }> = [];
      const rulesOf = (draft: Record<string, unknown>) => {
        const { valid, rejected } = partitionPolicyRules(Array.isArray(draft.rules) ? (draft.rules as unknown[]) : []);
        for (const r of rejected) rejectedRules.push({ policyName: draft.name, ...r });
        return valid as Array<{ ruleId?: string }>;
      };

      const policies = await Policy.insertMany(
        approved.map((draft: Record<string, unknown>) => ({
          projectId,
          name: draft.name,
          description: draft.description || '',
          category: 'compliance' as const,
          // Policy.source validates against NORM_ONTOLOGY.normSources (THE-413); default 'custom'.
          // Standards uploaded by users (e.g. ESRS-1) are not in the ontology, so we
          // store them as 'custom' and keep the actual standard id on standardId
          // + sourceSectionNumber for traceability.
          framework: 'custom' as const,
          // THE-442: normalize legacy error/warning/info from older clients/drafts
          // to the ViolationSeverity domain and clamp out-of-domain LLM values to
          // 'medium' (one junk draft must not 500 the whole approve batch at
          // insertMany). enforcementLevel is a human governance decision — always
          // start LLM-drafted policies as 'advisory', never let the LLM or the
          // request escalate it.
          severity:
            mapLegacySeverity(String(draft.severity ?? '')) ??
            (VIOLATION_SEVERITIES.includes(draft.severity as ViolationSeverity)
              ? (draft.severity as ViolationSeverity)
              : 'medium'),
          enforcementLevel: 'advisory' as const,
          scope: draft.scope || { domains: [], elementTypes: [], layers: [] },
          // THE-442 AC-3: per-policy-unique ruleId also on THIS write boundary —
          // duplicate ruleIds within a draft would upsert into the SAME violation
          // document later (silent last-write-wins, one rule permanently masked).
          rules: ensureRuleIds(rulesOf(draft)),
          standardId: persistId,
          sourceSectionNumber: draft.sourceSection || '',
          enabled: true,
          createdBy: userId,
        }))
      );

      // ─── ArchiMate Requirement projection ───
      // Per ArchiMate 3.2 §6 a Disclosure Requirement from a regulatory
      // standard belongs in the Motivation layer as a `requirement` element,
      // influenced by the regulatory Driver and realized by Capabilities.
      // Without this projection the policies live only in the Policy Manager
      // silo, not in the architecture graph — breaking traceability from
      // Driver → Requirement → Capability → Process → Activity.
      // Name quellenagnostisch: Upload-Standard ODER Korpus-Norm (getStandard liefert
      // für corpus:X nichts, die Facade den Gesetzesnamen).
      const norm = await getPipelineNorm(projectId, standardId).catch(() => null);
      const standardName = norm?.name ?? '';
      const driverMatch = await findMatchingDriver(projectId, standardName);

      const requirementSummary = await projectPoliciesAsRequirements({
        projectId,
        standardId: persistId,
        standardName,
        driverId: driverMatch?.id ?? null,
        policies: policies as unknown as Array<{ _id: { toString(): string }; name: string; description: string; sourceSectionNumber: string }>,
      });

      // Update pipeline state
      await refreshPolicyStats(projectId, standardId);

      if (rejectedRules.length > 0) {
        console.warn(`[Standards] approve-policies dropped ${rejectedRules.length} invalid rule(s)`, rejectedRules);
      }

      res.status(201).json({
        created: policies.length,
        policies,
        requirements: requirementSummary,
        rejectedRules,
      });
    } catch (err) {
      console.error('[Standards] Approve policies error:', err);
      res.status(500).json({ error: 'Failed to approve policies' });
    }
  },
);

// ─── AI Mapping Suggestions (SSE) ───

router.post(
  '/:projectId/standards/:standardId/ai-suggest',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    if (!process.env.OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY) {
      return res.status(503).json({ error: 'AI not configured' });
    }

    const { sectionIds } = req.body;

    // SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // THE-390 P4b: Korpus-Normen laufen über den ICM-Auto-Mapping-Flow
    // (mapRegulationsBatch → ComplianceMapping mit regulationKey) — NICHT über
    // StandardMapping. Die Paragraphen sind die Sections der Norm.
    try {
      const norm = await getPipelineNorm(pid(req), sid(req));
      if (norm && norm.source === 'corpus') {
        const lawSource = norm.id.slice('corpus:'.length);
        let sections = norm.sections;
        if (Array.isArray(sectionIds) && sectionIds.length > 0) {
          sections = sections.filter((s) => sectionIds.includes(s.id));
        }
        const candidateElements = await loadProjectCandidateElements(pid(req)).catch(() => []);
        res.write(`data: ${JSON.stringify({ text: `Mapping ${sections.length} paragraphs of ${norm.name} against ${candidateElements.length} elements…\n` })}\n\n`);

        // Sprache/Jurisdiktion aus der vollen Norm-Sicht (PipelineNormView trägt sie nicht).
        const fullNorm = await getNorm(pid(req), norm.id);
        const language: 'de' | 'en' =
          fullNorm?.identity.expressionLanguage === 'en' ? 'en' : 'de';
        const jurisdiction = fullNorm?.jurisdiction ?? 'EU';

        const regulations = sections
          .filter((s) => (s.content ?? '').trim().length >= 50)
          .map((s) => ({
            _id: derivePipelineAnchorId(s.id),
            source: lawSource,
            paragraphNumber: s.number || s.id.slice(lawSource.length + 1),
            title: s.title,
            fullText: s.content,
            language,
            jurisdiction,
          }));

        const batch = await mapRegulationsBatch({
          regulations,
          candidateElements,
          projectId: pid(req),
        });

        res.write(`data: ${JSON.stringify({ text: `Mapped ${batch.totalMapped} element links across ${batch.totalRegulations} paragraphs.\n` })}\n\n`);
        res.write(`data: ${JSON.stringify({ done: true, count: batch.totalMapped })}\n\n`);
        return res.end();
      }

      await generateMappingSuggestions(
        pid(req),
        sid(req),
        sectionIds,
        (text) => {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        },
        async (suggestions) => {
          // Save AI suggestions as mappings
          if (suggestions.length > 0) {
            const userId = getUserId(req);

            // Separate non-gap suggestions from coverage gaps
            const nonGapSuggestions = suggestions.filter((s: any) => s.coverageGap !== true);
            // existing bulkCreateMappings processes only non-gap suggestions
            if (nonGapSuggestions.length > 0) {
              const prepared = nonGapSuggestions.map((s) => ({
                ...s,
                projectId: pid(req),
                standardId: sid(req),
                source: 'ai' as const,
                createdBy: userId,
              }));
              await bulkCreateMappings(prepared);
            }

            // Coverage gap entries — inserted separately with suggestedNewElement
            const coverageGaps = suggestions.filter((s: any) => s.coverageGap === true);
            if (coverageGaps.length > 0) {
              const gapMappings = coverageGaps.map((g: any) => ({
                projectId: pid(req),
                standardId: sid(req),
                sectionId: g.sectionId,
                sectionNumber: g.sectionNumber || '',
                elementId: '__COVERAGE_GAP__',
                elementName: 'Coverage Gap',
                elementLayer: g.suggestedElementLayer || 'technology',
                status: 'gap' as const,
                notes: `AI identified coverage gap. Suggested element: ${g.suggestedElementName}`,
                source: 'ai' as const,
                confidence: validateConfidence(g, []),  // No element to compare for gaps
                createdBy: getUserId(req),
                suggestedNewElement: {
                  name: g.suggestedElementName || 'Unknown',
                  type: g.suggestedElementType || 'application_component',
                  layer: g.suggestedElementLayer || 'application',
                  description: g.description || '',
                },
              }));
              // Use StandardMapping.insertMany directly since bulkCreateMappings
              // type signature doesn't include suggestedNewElement yet
              await StandardMapping.insertMany(gapMappings);
            }
          }
          // Refresh pipeline stats — may advance stage to 'mapped'
          await refreshMappingStats(pid(req), sid(req));
          res.write(`data: ${JSON.stringify({ suggestions, done: true })}\n\n`);
          res.end();
        },
        (err) => {
          res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
          res.end();
        },
      );
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ error: 'AI suggestion failed' });
      } else {
        res.write(`data: ${JSON.stringify({ error: 'Stream failed' })}\n\n`);
        res.end();
      }
    }
  },
);

// ─── Suggest Missing Elements (REQ-CDTP-024) ───

router.get(
  '/:projectId/standards/:standardId/suggest-elements',
  requireProjectAccess('viewer'),
  requirePermission(PERMISSIONS.GOVERNANCE_VIEW),
  async (req: Request, res: Response) => {
    try {
      const suggestions = await suggestMissingElements(pid(req), sid(req));
      res.json(suggestions);
    } catch (err) {
      console.error('[Standards] Suggest elements error:', err);
      res.status(500).json({ error: 'Failed to suggest elements' });
    }
  },
);

// ─── Accept Suggested Element (REQ-CDTP-026) ───

router.post(
  '/:projectId/standards/:standardId/accept-suggested-element',
  requireProjectAccess('editor'),
  requirePermission(PERMISSIONS.GOVERNANCE_MANAGE_POLICIES),
  async (req: Request, res: Response) => {
    try {
      const { name, type, layer, description, sectionId, sectionNumber } = req.body;
      if (!name || !type || !layer) {
        return res.status(400).json({ error: 'name, type, and layer are required' });
      }

      const { runCypher: runNeo4j } = await import('../config/neo4j');
      const crypto = await import('crypto');
      const elementId = crypto.randomUUID();
      const projectId = pid(req);

      // Create element in Neo4j
      await runNeo4j(
        `CREATE (e:ArchitectureElement {
          id: $id, projectId: $projectId, name: $name, type: $type,
          layer: $layer, description: $description, status: 'planned',
          riskLevel: 'medium', maturityLevel: 1,
          provenance: 'ai_generated', source: 'standards-coverage',
          createdAt: datetime(), updatedAt: datetime()
        })`,
        { id: elementId, projectId, name, type, layer, description: description || '' },
      );

      // Update the coverage gap mapping to reference the new element
      if (sectionId) {
        await StandardMapping.findOneAndUpdate(
          { projectId, standardId: sid(req), sectionId, elementId: '__COVERAGE_GAP__' },
          {
            elementId,
            elementName: name,
            elementLayer: layer,
            status: 'partial',
            notes: `Created from suggested element`,
            suggestedNewElement: undefined,
          },
        );
        await refreshMappingStats(projectId, sid(req));
      }

      res.status(201).json({ elementId, name, type, layer });
    } catch (err) {
      console.error('[Standards] Accept suggested element error:', err);
      res.status(500).json({ error: 'Failed to create element' });
    }
  },
);

export default router;
