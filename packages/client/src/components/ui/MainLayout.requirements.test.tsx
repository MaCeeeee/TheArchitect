// @vitest-environment jsdom
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

const state = vi.hoisted(() => ({ projectId: 'p1' as string | null, enabled: false }));
const loadAvailability = vi.hoisted(() => vi.fn());
const setState = vi.hoisted(() => vi.fn());

vi.mock('./Toolbar', () => ({
  default: (props: { onOpenRequirementsGenerator?: () => void }) => (
    <button onClick={props.onOpenRequirementsGenerator}>req-button</button>
  ),
}));
vi.mock('./Sidebar', () => ({ default: () => null }));
vi.mock('./BreadcrumbBar', () => ({ default: () => null }));
vi.mock('./BPMNImportDialog', () => ({ default: () => null }));
vi.mock('./N8nImportDialog', () => ({ default: () => null }));
vi.mock('./CSVImportDialog', () => ({ default: () => null }));
vi.mock('../import/ImportMappingDialog', () => ({ default: () => null }));
vi.mock('./Walkthrough', () => ({ default: () => null }));
vi.mock('../collaboration/TeamChat', () => ({ default: () => null }));
vi.mock('../security/MFASetup', () => ({ default: () => null }));
vi.mock('../copilot/RedundancyPanel', () => ({ default: () => null }));
vi.mock('../patterns/DecisionPatternLibrary', () => ({ default: () => null }));
vi.mock('./CriticalityBreakdownPopover', () => ({ default: () => null }));
vi.mock('../compliance/LiveMappingModal', () => ({ default: () => null }));
vi.mock('../compliance/RequirementsGeneratorModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div>generator-modal</div> : null),
}));
vi.mock('../../stores/uiStore', () => ({
  useUIStore: Object.assign(
    (sel?: (s: Record<string, unknown>) => unknown) => {
      const s = { isSidebarOpen: false, showChat: false, toggleChat: vi.fn() };
      return sel ? sel(s) : s;
    },
    {},
  ),
}));
vi.mock('../../stores/architectureStore', () => ({
  useArchitectureStore: (sel: (s: Record<string, unknown>) => unknown) => sel({ projectId: state.projectId }),
}));
vi.mock('../../stores/complianceStore', () => ({
  useComplianceStore: Object.assign(
    (sel: (s: Record<string, unknown>) => unknown) => sel({ requirementStageEnabled: state.enabled }),
    { getState: () => ({ loadRequirementStageAvailability: loadAvailability }), setState },
  ),
}));

import MainLayout from './MainLayout';

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/project/p1']}>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="*" element={<Where />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('MainLayout requirements button', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.projectId = 'p1';
    state.enabled = false;
  });

  test('Requirements button navigates to compliance/requirements when flag on', () => {
    state.enabled = true;
    renderLayout();
    fireEvent.click(screen.getByText('req-button'));
    expect(screen.getByTestId('where')).toHaveTextContent('/project/p1/compliance/requirements');
    expect(screen.queryByText('generator-modal')).not.toBeInTheDocument();
  });

  test('opens modal when flag off', () => {
    renderLayout();
    fireEvent.click(screen.getByText('req-button'));
    expect(screen.getByText('generator-modal')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/project/p1');
  });

  test('resets the global flag before loading availability when the project changes', async () => {
    const order: string[] = [];
    setState.mockImplementation(() => order.push('reset'));
    loadAvailability.mockImplementation((id: string) => {
      order.push(`load:${id}`);
      return Promise.resolve();
    });
    const { rerender } = renderLayout();
    expect(setState).toHaveBeenCalledWith({ requirementStageEnabled: false });
    state.projectId = 'p2';
    await act(async () => {
      rerender(
        <MemoryRouter initialEntries={['/project/p1']}>
          <Routes>
            <Route element={<MainLayout />}>
              <Route path="*" element={<Where />} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );
    });
    await waitFor(() => expect(loadAvailability).toHaveBeenCalledWith('p2'));
    expect(order).toEqual(['reset', 'load:p1', 'reset', 'load:p2']);
  });
});
