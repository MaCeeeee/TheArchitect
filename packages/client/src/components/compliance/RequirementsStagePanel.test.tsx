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
const storeMock = vi.hoisted(() => ({
  pipelineStates: [{ standardId: 'abc123', normId: 'corpus:nis2' }] as Array<{ standardId: string; normId?: string }>,
}));
const loadPipelineStatus = vi.fn().mockResolvedValue(undefined);
vi.mock('../../stores/complianceStore', () => ({
  useComplianceStore: (sel: (s: Record<string, unknown>) => unknown) =>
    sel({
      pipelineStates: storeMock.pipelineStates,
      portfolioOverview: { portfolio: [{ standardId: 'abc123', standardName: 'NIS2 Directive' }, { standardId: 'def456', standardName: 'DORA' }] },
      loadPortfolio: vi.fn(),
      loadPipelineStatus,
    }),
}));
vi.mock('../../stores/architectureStore', () => ({
  useArchitectureStore: (sel: (s: Record<string, unknown>) => unknown) => sel({ projectId: 'p1', elements: [] }),
}));
vi.mock('./RequirementsGeneratorModal', () => ({ default: () => null }));

import toast from 'react-hot-toast';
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
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep.mock.calls[0][0]).toBe(60_000);
    expect(derive).toHaveBeenCalledTimes(3);
    expect(res.completed).toEqual(['a', 'b']);
    expect(res.stoppedBy).toBeUndefined();
  });

  test('uses retryAfter from the response', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const derive = vi.fn().mockRejectedValueOnce(httpErr(429, { retryAfter: 7 })).mockResolvedValue(undefined);
    await runDerivationBatch({ sections: [sec('a', 1)], derive, signal: new AbortController().signal, onProgress: noop, sleep });
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep.mock.calls[0][0]).toBe(7000);
  });

  test('abort during the 429 wait stops promptly with abort', async () => {
    const controller = new AbortController();
    const derive = vi.fn().mockRejectedValue(httpErr(429)); // default wait: 60 s
    const started = Date.now();
    const pending = runDerivationBatch({
      sections: [sec('a', 1), sec('b', 1)], derive, signal: controller.signal, onProgress: noop,
    });
    setTimeout(() => controller.abort(), 10);
    const res = await pending;
    expect(res.stoppedBy).toBe('abort');
    expect(Date.now() - started).toBeLessThan(2000);
    expect(derive).toHaveBeenCalledTimes(1);
  });

  test('retryAfter above 120 s stops with rate_limit without sleeping', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const derive = vi.fn().mockRejectedValue(httpErr(429, { retryAfter: 3600 }));
    const res = await runDerivationBatch({
      sections: [sec('a', 1), sec('b', 1)], derive, signal: new AbortController().signal, onProgress: noop, sleep,
    });
    expect(res.stoppedBy).toBe('rate_limit');
    expect(sleep).not.toHaveBeenCalled();
    expect(derive).toHaveBeenCalledTimes(1);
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
  storeMock.pipelineStates = [{ standardId: 'abc123', normId: 'corpus:nis2' }];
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
    expect(await screen.findByText(/at least 205 AI calls \(typically ~410\)/)).toBeInTheDocument();
    const start = screen.getByRole('button', { name: 'Start' });
    expect(start).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/more than 200 clauses/));
    expect(start).toBeEnabled();
  });
});

describe('RequirementsStagePanel fix round 1', () => {
  test('partial chunk failure removes confirmed candidates and reports X of Y', async () => {
    vi.mocked(requirementsAPI.generate).mockResolvedValue({
      data: { success: true, data: { engine: 'chain', regulation: {}, requirements: Array.from({ length: 25 }, (_, i) => candidate(i)), chainStats: stats } },
    } as never);
    vi.mocked(normsAPI.getSection).mockResolvedValue({ data: { success: true, data: { eId: 's1', heading: 'h', number: '1', text: 'A'.repeat(100) } } } as never);
    vi.mocked(requirementsAPI.confirm)
      .mockResolvedValueOnce({ data: { data: [] } } as never)
      .mockRejectedValueOnce(httpErr(500, { error: 'boom' }))
      .mockResolvedValue({ data: { data: [] } } as never);
    renderPanel();
    await screen.findByText('Not derived');
    fireEvent.click(screen.getAllByRole('button', { name: 'Derive' })[0]);
    fireEvent.click(await screen.findByRole('button', { name: /Confirm selected \(25\)/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(vi.mocked(toast.error).mock.calls[0][0]).toContain('20 of 25');
    fireEvent.click(await screen.findByRole('button', { name: /Confirm selected \(5\)/ }));
    await waitFor(() => expect(requirementsAPI.confirm).toHaveBeenCalledTimes(3));
    const retry = vi.mocked(requirementsAPI.confirm).mock.calls[2][1].requirements;
    expect(retry).toHaveLength(5);
    expect(retry[0].title).toBe('Requirement number 20');
  });

  test('norm select is disabled while a derive is running', async () => {
    let resolveGen: (v: unknown) => void = () => undefined;
    vi.mocked(requirementsAPI.generate).mockReturnValue(new Promise((r) => { resolveGen = r; }) as never);
    renderPanel();
    await screen.findByText('Not derived');
    const select = screen.getByLabelText('Standard');
    expect(select).toBeEnabled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Derive' })[0]);
    await waitFor(() => expect(select).toBeDisabled());
    resolveGen({ data: { data: { requirements: [], chainStats: stats } } });
    await waitFor(() => expect(select).toBeEnabled());
  });

  test('results of norm A are not shown for the same eId under norm B', async () => {
    storeMock.pipelineStates = [
      { standardId: 'abc123', normId: 'corpus:nis2' },
      { standardId: 'def456', normId: 'corpus:dora' },
    ];
    vi.mocked(requirementStageAPI.sections).mockResolvedValue({
      data: { success: true, data: [sec('s1', 3, 'preview_open')] },
    } as never);
    vi.mocked(requirementsAPI.generate).mockResolvedValue({
      data: { success: true, data: { engine: 'chain', regulation: {}, requirements: [candidate(1)], chainStats: stats } },
    } as never);
    renderPanel();
    await screen.findByText('Proposal open');
    fireEvent.click(screen.getByRole('button', { name: 'Derive' }));
    await screen.findByRole('button', { name: /Confirm selected/ });
    expect(screen.getByRole('button', { name: 'Review' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Standard'), { target: { value: 'corpus:dora' } });
    await waitFor(() => expect(requirementStageAPI.sections).toHaveBeenLastCalledWith('p1', 'corpus:dora'));
    await screen.findByText('Proposal open');
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm selected/ })).not.toBeInTheDocument();
  });

  test('unmount aborts the running batch', async () => {
    vi.mocked(requirementStageAPI.sections).mockResolvedValue({
      data: { success: true, data: [sec('s1', 1), sec('s2', 1)] },
    } as never);
    let resolveGen: (v: unknown) => void = () => undefined;
    vi.mocked(requirementsAPI.generate).mockReturnValue(new Promise((r) => { resolveGen = r; }) as never);
    const { unmount } = renderPanel();
    await screen.findAllByText('Not derived');
    fireEvent.click(screen.getByRole('button', { name: /Derive all open sections/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
    await waitFor(() => expect(requirementsAPI.generate).toHaveBeenCalledTimes(1));
    unmount();
    resolveGen({ data: { data: { requirements: [], chainStats: stats } } });
    await new Promise((r) => setTimeout(r, 20));
    expect(requirementsAPI.generate).toHaveBeenCalledTimes(1);
  });
});

describe('RequirementsStagePanel final fix wave', () => {
  function mockDerive(requirements: unknown[], chainStats = stats) {
    vi.mocked(requirementsAPI.generate).mockResolvedValue({
      data: { success: true, data: { engine: 'chain', regulation: {}, requirements, chainStats } },
    } as never);
    vi.mocked(normsAPI.getSection).mockResolvedValue({
      data: { success: true, data: { eId: 's1', heading: 'h', number: '1', text: 'A'.repeat(100) } },
    } as never);
  }

  test('F1: title_conflict renames exactly the clashing titles and retries the chunk once', async () => {
    mockDerive([candidate(1), candidate(2)]);
    vi.mocked(requirementsAPI.confirm)
      .mockRejectedValueOnce(httpErr(409, { error: 'title_conflict', titles: ['Requirement number 2'] }))
      .mockResolvedValue({ data: { data: [] } } as never);
    renderPanel();
    await screen.findByText('Not derived');
    fireEvent.click(screen.getAllByRole('button', { name: 'Derive' })[0]);
    fireEvent.click(await screen.findByRole('button', { name: /Confirm selected/ }));
    await waitFor(() => expect(requirementsAPI.confirm).toHaveBeenCalledTimes(2));
    const retry = vi.mocked(requirementsAPI.confirm).mock.calls[1][1].requirements.map((r) => r.title);
    expect(retry).toEqual(['Requirement number 1', 'Requirement number 2 (§ Art. s1)']);
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Renamed 1 title(s) to avoid a clash with another section'));
    expect(toast.success).toHaveBeenCalled();
  });

  test('F1: renamed titles stay within 200 characters and the section title is used without a number', async () => {
    vi.mocked(requirementStageAPI.sections).mockResolvedValue({
      data: { success: true, data: [{ ...sec('s1', 3), number: '' }] },
    } as never);
    const long = { ...candidate(1), title: 'L'.repeat(200) };
    mockDerive([long]);
    vi.mocked(requirementsAPI.confirm)
      .mockRejectedValueOnce(httpErr(409, { error: 'title_conflict', titles: [long.title] }))
      .mockResolvedValue({ data: { data: [] } } as never);
    renderPanel();
    await screen.findByText('Not derived');
    fireEvent.click(screen.getByRole('button', { name: 'Derive' }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm selected/ }));
    await waitFor(() => expect(requirementsAPI.confirm).toHaveBeenCalledTimes(2));
    const title = vi.mocked(requirementsAPI.confirm).mock.calls[1][1].requirements[0].title;
    expect(title).toHaveLength(200);
    expect(title.endsWith(' (§ Title s1)')).toBe(true);
  });

  test('F1: a second title_conflict is not retried again', async () => {
    mockDerive([candidate(1)]);
    vi.mocked(requirementsAPI.confirm).mockRejectedValue(
      httpErr(409, { error: 'title_conflict', titles: ['Requirement number 1'] }),
    );
    renderPanel();
    await screen.findByText('Not derived');
    fireEvent.click(screen.getAllByRole('button', { name: 'Derive' })[0]);
    fireEvent.click(await screen.findByRole('button', { name: /Confirm selected/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(requirementsAPI.confirm).toHaveBeenCalledTimes(2);
  });

  test('F2: an open proposal shows the earlier decision', async () => {
    const s = sec('s1', 3, 'preview_open');
    s.derivation!.lastDecision = { status: 'confirmed', at: '2026-11-01T00:00:00Z' };
    vi.mocked(requirementStageAPI.sections).mockResolvedValue({ data: { success: true, data: [s] } } as never);
    renderPanel();
    expect(await screen.findByText('Proposal open · previously Confirmed')).toBeInTheDocument();
  });

  test('F3: unreadable clauses without candidates ask to re-derive and hide No obligation', async () => {
    mockDerive([], { ...stats, unreadableExtractions: 1, unreadableSysReqs: 1 });
    renderPanel();
    await screen.findByText('Not derived');
    fireEvent.click(screen.getAllByRole('button', { name: 'Derive' })[0]);
    expect(await screen.findByText('2 clause(s) could not be read — re-derive')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'No obligation' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject all' })).toBeInTheDocument();
  });

  test('F3: a readable empty result still offers No obligation', async () => {
    mockDerive([]);
    renderPanel();
    await screen.findByText('Not derived');
    fireEvent.click(screen.getAllByRole('button', { name: 'Derive' })[0]);
    expect(await screen.findByRole('button', { name: 'No obligation' })).toBeInTheDocument();
  });

  test('F4: a truncated derivation shows the warning badge', async () => {
    const s = sec('s1', 3, 'preview_open');
    s.derivation!.truncated = true;
    vi.mocked(requirementStageAPI.sections).mockResolvedValue({ data: { success: true, data: [s, sec('s2', 1, 'confirmed')] } } as never);
    renderPanel();
    expect(await screen.findAllByText('Truncated — only the first 12,000 characters were derived')).toHaveLength(1);
  });

  test('F8: Derive all is disabled while a single derive runs', async () => {
    let resolveGen: (v: unknown) => void = () => undefined;
    vi.mocked(requirementsAPI.generate).mockReturnValue(new Promise((r) => { resolveGen = r; }) as never);
    renderPanel();
    await screen.findByText('Not derived');
    const deriveAll = screen.getByRole('button', { name: /Derive all open sections/ });
    expect(deriveAll).toBeEnabled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Derive' })[0]);
    await waitFor(() => expect(deriveAll).toBeDisabled());
    resolveGen({ data: { data: { requirements: [], chainStats: stats } } });
    await waitFor(() => expect(deriveAll).toBeEnabled());
  });
});

describe('RequirementsStagePanel navigation (nav-graph: no dead end)', () => {
  function renderWithMatrix() {
    return render(
      <MemoryRouter initialEntries={['/project/p1/compliance/requirements']}>
        <Routes>
          <Route path="/project/:projectId/compliance/requirements" element={<RequirementsStagePanel />} />
          <Route path="/project/:projectId/compliance/matrix" element={<div>MATRIX VIEW</div>} />
          <Route path="/project/:projectId/compliance/standards" element={<div>STANDARDS VIEW</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  beforeEach(() => {
    vi.mocked(requirementStageAPI.sections).mockResolvedValue({ data: { data: [sec('a', 1, 'confirmed', 1)] } } as never);
  });

  test('next button leads to the Map stage (matrix)', async () => {
    renderWithMatrix();
    fireEvent.click(await screen.findByRole('button', { name: /Next: Map to elements/ }));
    expect(await screen.findByText('MATRIX VIEW')).toBeInTheDocument();
  });

  test('empty state leads back to Standards', async () => {
    const saved = storeMock.pipelineStates;
    storeMock.pipelineStates = [];
    try {
      renderWithMatrix();
      fireEvent.click(await screen.findByRole('button', { name: 'Go to Standards' }));
      expect(await screen.findByText('STANDARDS VIEW')).toBeInTheDocument();
    } finally {
      storeMock.pipelineStates = saved;
    }
  });
});
