/**
 * Requirement-Stage Routes — THE-847 (ADR-0008 Phase 2).
 *
 *   GET  /:projectId/requirement-stage/availability
 *   GET  /:projectId/requirement-stage/sections?normId=
 *   GET  /:projectId/requirement-stage/summary[?normId=]
 *   POST /:projectId/requirement-stage/sections/decision
 *
 * Gemountet unter /api/projects. Weitere Endpunkte folgen in späteren Tasks.
 */
import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import type { RequirementStageAvailability } from '@thearchitect/shared';
import { authenticate } from '../middleware/auth.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';
import { createAuditEntry } from '../middleware/audit.middleware';
import { isPipelineReqStageEnabled } from '../config/featureFlags';
import {
  recordDecision,
  SectionDerivationStateError,
  UnreadableClausesError,
} from '../services/sectionDerivation.service';
import { listStageSections, computeRequirementStageSummary } from '../services/requirementStage.service';
import { getPipelineNorm } from '../services/norm.service';
import { log } from '../config/logger';

const router = Router();

router.get(
  '/:projectId/requirement-stage/availability',
  authenticate,
  requireProjectAccess('viewer'),
  (_req: Request, res: Response) => {
    const data: RequirementStageAvailability = { enabled: isPipelineReqStageEnabled() };
    res.json({ success: true, data });
  },
);

router.get(
  '/:projectId/requirement-stage/sections',
  authenticate,
  requireProjectAccess('viewer'),
  async (req: Request, res: Response) => {
    if (!isPipelineReqStageEnabled()) {
      return res.status(404).json({ error: 'requirement stage disabled' });
    }
    const projectId = String(req.params.projectId);
    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({ success: false, error: 'invalid projectId' });
    }
    const normId = typeof req.query.normId === 'string' ? req.query.normId : '';
    if (!normId) return res.status(400).json({ success: false, error: 'normId is required' });
    try {
      const data = await listStageSections(projectId, normId);
      if (!data) return res.status(404).json({ error: 'norm not found' });
      res.json({ success: true, data });
    } catch (err) {
      log.error({ err, projectId }, '[requirement-stage.sections] failed');
      res.status(500).json({ success: false, error: 'listing sections failed' });
    }
  },
);

router.get(
  '/:projectId/requirement-stage/summary',
  authenticate,
  requireProjectAccess('viewer'),
  async (req: Request, res: Response) => {
    if (!isPipelineReqStageEnabled()) {
      return res.status(404).json({ error: 'requirement stage disabled' });
    }
    const projectId = String(req.params.projectId);
    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({ success: false, error: 'invalid projectId' });
    }
    const normId = typeof req.query.normId === 'string' && req.query.normId ? req.query.normId : undefined;
    try {
      if (normId && !(await getPipelineNorm(projectId, normId))) {
        return res.status(404).json({ error: 'norm not found' });
      }
      const data = await computeRequirementStageSummary(projectId, normId);
      res.json({ success: true, data });
    } catch (err) {
      log.error({ err, projectId }, '[requirement-stage.summary] failed');
      res.status(500).json({ success: false, error: 'summary failed' });
    }
  },
);

const DecisionBodySchema = z.object({
  normId: z.string().min(1),
  sectionEId: z.string().min(1),
  decision: z.enum(['no_obligation', 'all_rejected']),
});

router.post(
  '/:projectId/requirement-stage/sections/decision',
  authenticate,
  requireProjectAccess('editor'),
  async (req: Request, res: Response) => {
    if (!isPipelineReqStageEnabled()) {
      return res.status(404).json({ error: 'requirement stage disabled' });
    }
    const projectId = String(req.params.projectId);
    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({ success: false, error: 'invalid projectId' });
    }
    const parsed = DecisionBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res
        .status(400)
        .json({ success: false, error: 'invalid body', details: parsed.error.issues });
    }
    if (!req.user) return res.status(401).json({ success: false, error: 'unauthorized' });
    const userId = req.user._id.toString();

    try {
      const { derivation, supersededCount } = await recordDecision({ projectId, userId, ...parsed.data });
      await createAuditEntry({
        userId,
        projectId,
        action: 'requirement_stage.decision',
        entityType: 'SectionDerivation',
        entityId: String(derivation._id),
        ip: req.ip,
        userAgent: req.get('user-agent') ?? undefined,
        riskLevel: 'medium',
        after: {
          normId: parsed.data.normId,
          sectionEId: parsed.data.sectionEId,
          decision: parsed.data.decision,
          status: derivation.status,
          supersededCount,
        },
      });
      res.json({ success: true, data: { status: derivation.status } });
    } catch (err) {
      if (err instanceof UnreadableClausesError) {
        return res
          .status(409)
          .json({ success: false, error: 'unreadable_clauses', count: err.count });
      }
      if (err instanceof SectionDerivationStateError) {
        return res.status(409).json({
          success: false,
          error: err.message,
          currentStatus: err.status,
        });
      }
      log.error({ err, projectId }, '[requirement-stage.decision] failed');
      res.status(500).json({ success: false, error: 'decision failed' });
    }
  },
);

export default router;
