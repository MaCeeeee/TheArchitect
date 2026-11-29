// @vitest-environment jsdom
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const state = vi.hoisted(() => ({ enabled: true, stage: 'mapped' }));
vi.mock('../../stores/complianceStore', () => ({
  useComplianceStore: (sel: (s: Record<string, unknown>) => unknown) =>
    sel({ requirementStageEnabled: state.enabled, pipelineStates: [{ stage: state.stage }] }),
}));

import PipelineStepper from './PipelineStepper';

function renderStepper() {
  return render(
    <MemoryRouter initialEntries={['/project/p1/compliance/hub']}>
      <Routes>
        <Route path="/project/:projectId/compliance/:section" element={<PipelineStepper />} />
      </Routes>
    </MemoryRouter>,
  );
}

const stepButton = (label: string) => screen.getByText(label).closest('button') as HTMLButtonElement;

describe('PipelineStepper', () => {
  beforeEach(() => {
    state.enabled = true;
    state.stage = 'mapped';
  });

  test('flag on + backend stage mapped: Upload, Requirements, Map completed; Remediate clickable', () => {
    renderStepper();
    for (const label of ['Upload', 'Requirements', 'Map']) {
      expect(stepButton(label).querySelector('svg.lucide-check')).not.toBeNull();
    }
    // 'hub' is no pipeline stage, so no step is current; Remediate is the next, clickable step.
    expect(stepButton('Remediate')).not.toBeDisabled();
    expect(stepButton('Gen. Policies')).toBeDisabled();
  });

  test('flag off: no Requirements step, stages unchanged', () => {
    state.enabled = false;
    renderStepper();
    expect(screen.queryByText('Requirements')).not.toBeInTheDocument();
    expect(stepButton('Upload').querySelector('svg.lucide-check')).not.toBeNull();
    expect(stepButton('Remediate')).not.toBeDisabled();
    expect(stepButton('Gen. Policies')).toBeDisabled();
  });
});
