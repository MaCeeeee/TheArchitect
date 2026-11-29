// @vitest-environment jsdom
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const flags = vi.hoisted(() => ({ enabled: false }));
const loadAvailability = vi.hoisted(() => vi.fn());
vi.mock('../../services/api', () => ({
  requirementStageAPI: { sections: vi.fn() },
}));
vi.mock('../../stores/complianceStore', () => ({
  useComplianceStore: (sel: (s: Record<string, unknown>) => unknown) =>
    sel({ pipelineStates: [], requirementStageEnabled: flags.enabled, loadRequirementStageAvailability: loadAvailability }),
}));
vi.mock('./PipelineStepper', () => ({ default: () => <div data-testid="stepper" /> }));
vi.mock('./RequirementsStagePanel', () => ({ default: () => <div data-testid="req-panel" /> }));
vi.mock('./ConformanceHub', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./AssessWorkflow', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../copilot/StandardsManager', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../copilot/ComplianceMatrix', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../copilot/ComplianceProgressChart', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../copilot/AuditReadinessDashboard', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../analytics/RoadmapPanel', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./RemediateGateway', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./GapAnalysis', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./RegulationsPanel', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./ApplicabilityCheck', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./LegalApplicabilityCheck', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./AuditBundleButton', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./SharedMeasuresPanel', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./ClauseCoveragePanel', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../governance/ComplianceDashboard', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../governance/ApprovalWorkflow', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../governance/PolicyManager', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../governance/AuditTrail', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('../governance/CertificationQueue', () => ({ default: () => null, GATE_CARDS: [] }));
vi.mock('./ComplianceSidebar', () => ({ default: () => null, SECTIONS: [{ id: 'requirements', group: 'cover', label: 'Requirements' }], GROUPS: [{ key: 'cover', label: 'Cover', verb: 'Cover', subject: 'architecture' }], SUBJECTS: [{ key: 'architecture', label: 'Architecture Conformance', hint: '' }] }));
vi.mock('../copilot/CompliancePipelineWizard', () => ({ CompliancePipelineWizard: () => null }));
vi.mock('../governance/CompliancePortfolioView', () => ({ CompliancePortfolioView: () => null }));
vi.mock('../governance/PolicyDraftReview', () => ({ PolicyDraftReview: () => null }));
vi.mock('../copilot/SuggestedElements', () => ({ SuggestedElements: () => null }));

import { requirementStageAPI } from '../../services/api';
import CompliancePage from './CompliancePage';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/project/p1/compliance/requirements']}>
      <Routes>
        <Route path="/project/:projectId/compliance/:section" element={<CompliancePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('CompliancePage requirements section gating', () => {
  beforeEach(() => vi.clearAllMocks());

  test('flag off: no panel, no stepper and no stage API call for the direct URL', () => {
    flags.enabled = false;
    renderPage();
    expect(screen.queryByTestId('req-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stepper')).not.toBeInTheDocument();
    expect(requirementStageAPI.sections).not.toHaveBeenCalled();
  });

  test('flag on: panel and stepper render', () => {
    flags.enabled = true;
    renderPage();
    expect(screen.getByTestId('req-panel')).toBeInTheDocument();
    expect(screen.getByTestId('stepper')).toBeInTheDocument();
  });
});
