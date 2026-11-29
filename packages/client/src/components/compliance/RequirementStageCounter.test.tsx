// @vitest-environment jsdom
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('../../services/api', () => ({
  requirementStageAPI: { summary: vi.fn() },
}));
const storeMock = vi.hoisted(() => ({ enabled: true }));
vi.mock('../../stores/complianceStore', () => ({
  useComplianceStore: (sel: (s: Record<string, unknown>) => unknown) =>
    sel({ requirementStageEnabled: storeMock.enabled, pipelineStates: [] }),
}));

import { requirementStageAPI } from '../../services/api';
import { RequirementStageCounter } from './RequirementStageCounter';

const summary = {
  activeRequirements: 9, covered: 5, enforced: 3, open: 4,
  clausesWithoutObligation: 2, sectionsNotDerived: 7, sectionsTotal: 12,
};

describe('RequirementStageCounter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storeMock.enabled = true;
    vi.mocked(requirementStageAPI.summary).mockResolvedValue({ data: { success: true, data: summary } } as never);
  });

  test('counter renders null when flag off', () => {
    storeMock.enabled = false;
    const { container } = render(<RequirementStageCounter projectId="p1" variant="full" />);
    expect(container).toBeEmptyDOMElement();
    expect(requirementStageAPI.summary).not.toHaveBeenCalled();
  });

  test('counter shows covered/enforced/open from summary', async () => {
    render(<RequirementStageCounter projectId="p1" normId="corpus:nis2" variant="full" />);
    await waitFor(() => expect(screen.getByText('covered').previousSibling).toHaveTextContent('5'));
    expect(requirementStageAPI.summary).toHaveBeenCalledWith('p1', 'corpus:nis2');
    expect(screen.getByText('Requirements')).toBeInTheDocument();
    expect(screen.getByText('enforced').previousSibling).toHaveTextContent('3');
    expect(screen.getByText('open').previousSibling).toHaveTextContent('4');
    expect(screen.getByText('clauses without obligation').previousSibling).toHaveTextContent('2');
    expect(screen.getByText('sections not derived').previousSibling).toHaveTextContent('7');
  });

  test('compact variant omits section counts', async () => {
    render(<RequirementStageCounter projectId="p1" variant="compact" />);
    await waitFor(() => expect(screen.getByText('covered')).toBeInTheDocument());
    expect(screen.queryByText('clauses without obligation')).not.toBeInTheDocument();
    expect(screen.queryByText('sections not derived')).not.toBeInTheDocument();
  });
});
