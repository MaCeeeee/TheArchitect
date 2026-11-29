/**
 * Requirement-Stage Routes — THE-847 (ADR-0008 Phase 2).
 *
 *   GET /:projectId/requirement-stage/availability
 *
 * Gemountet unter /api/projects. Weitere Endpunkte folgen in späteren Tasks.
 */
import { Router, Request, Response } from 'express';
import type { RequirementStageAvailability } from '@thearchitect/shared';
import { authenticate } from '../middleware/auth.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';
import { isPipelineReqStageEnabled } from '../config/featureFlags';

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

export default router;
