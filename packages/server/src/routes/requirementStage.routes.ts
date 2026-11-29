/**
 * Requirement-Stage Routes — THE-847 (ADR-0008 Phase 2).
 *
 *   GET  /:projectId/requirement-stage/availability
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
import { recordDecision, SectionDerivationStateError } from '../services/sectionDerivation.service';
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
      const derivation = await recordDecision({ projectId, userId, ...parsed.data });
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
        },
      });
      res.json({ success: true, data: { status: derivation.status } });
    } catch (err) {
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
