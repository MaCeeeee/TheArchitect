// @vitest-environment jsdom
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type { StageSectionView } from '@thearchitect/shared';

vi.mock('../../services/api', () => ({
  requirementStageAPI: { sections: vi.fn(), decide: vi.fn(), summary: vi.fn(), availability: vi.fn() },
  requirementsAPI: { generate: vi.fn(), confirm: vi.fn() },
  normsAPI: { getSection: vi.fn() },
}));
vi.mock('react-hot-toast', () => ({
  default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));
const loadPipelineStatus = vi.fn().mockResolvedValue(undefined);
vi.mock('../../stores/complianceStore', () => ({
  useComplianceStore: (sel: (s: Record<string, unknown>) => unknown) =>
    sel({
      pipelineStates: [{ standardId: 'abc123', normId: 'corpus:nis2' }],
      portfolioOverview: { portfolio: [{ standardId: 'abc123', standardName: 'NIS2 Directive' }] },
      loadPortfolio: vi.fn(),
      loadPipelineStatus,
    }),
}));
vi.mock('../../stores/architectureStore', () => ({
  useArchitectureStore: (sel: (s: Record<string, unknown>) => unknown) => sel({ projectId: 'p1', elements: [] }),
}));
vi.mock('./RequirementsGeneratorModal', () => ({ default: () => null }));

import { requirementStageAPI, requirementsAPI, normsAPI } from '../../services/api';
import RequirementsStagePanel, {
  runDerivationBatch,
  estimateAiCalls,
  REQUIREMENT_BATCH_CLAUSE_CAP,
} from './RequirementsStagePanel';

const stats = { clauses: 1, unreadableExtractions: 0, splitCount: 0, clausesWithoutRequirement: 0, implFreedomViolations: 0, unreadableSysReqs: 0 };

function sec(eId: string, clauseCount: number, status?: 'preview_open' | 'confirmed' | 'no_obligation_confirmed' | 'all_rejected', requirementCount = 0): StageSectionView {
  return {
    eId,
    number: `Art. ${eId}`,
    title: `Title ${eId}`,
    clauseCount,
    derivation: status
      ? { status, stats, clauseOutcomes: [], requirementCount, derivedAt: '2026-01-01T00:00:00Z' }
      : null,
  } as StageSectionView;
}

const httpErr = (status: number, data: Record<string, unknown> = {}) =>
  Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });

describe('runDerivationBatch', () => {
  const noop = () => undefined;
  test('retries once after 429 then continues', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const derive = vi.fn()
      .mockRejectedValueOnce(httpErr(429))
      .mockResolvedValue(undefined);
    const res = await runDerivationBatch({
      sections: [sec('a', 1), sec('b', 1)],
      derive, signal: new AbortController().signal, onProgress: noop, sleep,
    });
    expect(sleep).toHaveBeenCalledWith(60_000);
    expect(derive).toHaveBeenCalledTimes(3);
    expect(res.completed).toEqual(['a', 'b']);
    expect(res.stoppedBy).toBeUndefined();
  });

  test('uses retryAfter from the response', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const derive = vi.fn().mockRejectedValueOnce(httpErr(429, { retryAfter: 7 })).mockResolvedValue(undefined);
    await runDerivationBatch({ sections: [sec('a', 1)], derive, signal: new AbortController().signal, onProgress: noop, sleep });
    expect(sleep).toHaveBeenCalledWith(7000);
  });

  test('stops with rate_limit on second 429 and keeps completed sections', async () => {
    const derive = vi.fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValue(httpErr(429));
    const res = await runDerivationBatch({
      sections: [sec('a', 1), sec('b', 1), sec('c', 1)],
      derive, signal: new AbortController().signal, onProgress: noop, sleep: vi.fn().mockResolvedValue(undefined),
    });
    expect(res.stoppedBy).toBe('rate_limit');
    expect(res.completed).toEqual(['a']);
    expect(derive).not.toHaveBeenCalledWith('c');
  });

  test('records 409 as failed and continues with the next section', async () => {
    const derive = vi.fn()
      .mockRejectedValueOnce(httpErr(409, { error: 'Corpus version changed' }))
      .mockResolvedValue(undefined);
    const onProgress = vi.fn();
    const res = await runDerivationBatch({
      sections: [sec('a', 1), sec('b', 1)],
      derive, signal: new AbortController().signal, onProgress,
    });
    expect(res.failed).toEqual([{ eId: 'a', error: 'Corpus version changed' }]);
    expect(res.completed).toEqual(['b']);
    expect(onProgress).toHaveBeenLastCalledWith(2, 2, 'b');
  });

  test('stops on abort before the next section', async () => {
    const controller = new AbortController();
    const derive = vi.fn().mockImplementation(async () => { controller.abort(); });
    const res = await runDerivationBatch({
      sections: [sec('a', 1), sec('b', 1)],
      derive, signal: controller.signal, onProgress: noop,
    });
    expect(res.stoppedBy).toBe('abort');
    expect(res.completed).toEqual(['a']);
    expect(derive).toHaveBeenCalledTimes(1);
  });
});

test('estimateAiCalls(37) returns { min: 37, typical: 74 }', () => {
  expect(estimateAiCalls(37)).toEqual({ min: 37, typical: 74 });
});

function renderPanel() {
  return render(
    <MemoryRouter initialEntries={['/project/p1/compliance/requirements']}>
      <Routes>
        <Route path="/project/:projectId/compliance/:section" element={<RequirementsStagePanel />} />
      </Routes>
    </MemoryRouter>,
  );
}

function candidate(i: number) {
  return {
    title: `Requirement number ${i}`,
    description: `Description for requirement ${i}`,
    priority: 'must' as const,
    linkedElementIds: [],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requirementStageAPI.sections).mockResolvedValue({
    data: { success: true, data: [sec('s1', 3), sec('s2', 4, 'confirmed', 2), sec('s3', 2, 'no_obligation_confirmed'), sec('s4', 2, 'all_rejected'), sec('s5', 1, 'preview_open')] },
  } as never);
});

describe('RequirementsStagePanel', () => {
  test('panel lists sections with status badges from requirementStageAPI.sections', async () => {
    renderPanel();
    await screen.findByText('Not derived');
    expect(requirementStageAPI.sections).toHaveBeenCalledWith('p1', 'corpus:nis2');
    expect(screen.getByRole('option', { name: 'NIS2 Directive' })).toBeInTheDocument();
    expect(screen.getByText('Confirmed (2)')).toBeInTheDocument();
    expect(screen.getByText('No obligation')).toBeInTheDocument();
    expect(screen.getByText('All rejected')).toBeInTheDocument();
    expect(screen.getByText('Proposal open')).toBeInTheDocument();
  });

  async function deriveAndOpenReview(count: number) {
    vi.mocked(requirementsAPI.generate).mockResolvedValue({
      data: { success: true, data: { engine: 'chain', regulation: {}, requirements: Array.from({ length: count }, (_, i) => candidate(i)), chainStats: stats } },
    } as never);
    vi.mocked(normsAPI.getSection).mockResolvedValue({
      data: { success: true, data: { eId: 's1', heading: 'h', number: '1', text: 'A'.repeat(6000) } },
    } as never);
    vi.mocked(requirementsAPI.confirm).mockResolvedValue({ data: { data: [] } } as never);
    renderPanel();
    await screen.findByText('Not derived');
    fireEvent.click(screen.getAllByRole('button', { name: 'Derive' })[0]);
    await screen.findByRole('button', { name: /Confirm selected/ });
  }

  test('confirm sends normId and sectionEId without regulationId', async () => {
    await deriveAndOpenReview(2);
    fireEvent.click(screen.getByRole('button', { name: /Confirm selected/ }));
    await waitFor(() => expect(requirementsAPI.confirm).toHaveBeenCalledTimes(1));
    const body = vi.mocked(requirementsAPI.confirm).mock.calls[0][1];
    expect(body.normId).toBe('corpus:nis2');
    expect(body.sectionEId).toBe('s1');
    expect(body).not.toHaveProperty('regulationId');
    expect(body.sourceParagraph).toHaveLength(5000);
    expect(body.requirements).toHaveLength(2);
    await waitFor(() => expect(loadPipelineStatus).toHaveBeenCalledWith('p1'));
  });

  test('confirm with 25 selected sends two calls (20 + 5)', async () => {
    await deriveAndOpenReview(25);
    fireEvent.click(screen.getByRole('button', { name: /Confirm selected \(25\)/ }));
    await waitFor(() => expect(requirementsAPI.confirm).toHaveBeenCalledTimes(2));
    const calls = vi.mocked(requirementsAPI.confirm).mock.calls;
    expect(calls[0][1].requirements).toHaveLength(20);
    expect(calls[1][1].requirements).toHaveLength(5);
    expect(calls[1][1].normId).toBe('corpus:nis2');
    expect(calls[1][1].sectionEId).toBe('s1');
    expect(calls[1][1].sourceParagraph).toBe(calls[0][1].sourceParagraph);
  });

  test('No obligation calls decide', async () => {
    await deriveAndOpenReview(1);
    fireEvent.click(screen.getByRole('button', { name: 'No obligation' }));
    await waitFor(() =>
      expect(requirementStageAPI.decide).toHaveBeenCalledWith('p1', { normId: 'corpus:nis2', sectionEId: 's1', decision: 'no_obligation' }),
    );
  });

  test('batch above 200 clauses asks for extra confirmation', async () => {
    vi.mocked(requirementStageAPI.sections).mockResolvedValue({
      data: { success: true, data: [sec('s1', REQUIREMENT_BATCH_CLAUSE_CAP), sec('s2', 5)] },
    } as never);
    renderPanel();
    await screen.findAllByText('Not derived');
    fireEvent.click(screen.getByRole('button', { name: /Derive all open sections/ }));
    expect(await screen.findByText(/at least 205, typically 410/)).toBeInTheDocument();
    const start = screen.getByRole('button', { name: 'Start' });
    expect(start).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/more than 200 clauses/));
    expect(start).toBeEnabled();
  });
});
