// @vitest-environment jsdom
import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ChainCandidateReview } from './ChainCandidateReview';
import type { EditableRequirement } from './requirementCandidateUi';

const candidate = {
  _localId: 'L1',
  _selected: true,
  title: 'Meldung übermitteln',
  description: 'Das Unternehmen meldet Sicherheitsvorfälle fristgerecht.',
  priority: 'must',
  linkedElementIds: [],
  chain: {
    regulationKey: 'nis2:art23',
    clauseContentId: 'a3f19b2c4d5e6f70',
    clauseText: 'Die Einrichtungen übermitteln eine Meldung.',
    stakeholderRequirement: { text: 'x', slots: {}, kind: 'requirement', deadline: null },
    systemRequirement: { text: 'y', implementationFree: true },
  },
} as unknown as EditableRequirement;

const stats = {
  clauses: 3,
  unreadableExtractions: 0,
  splitCount: 1,
  clausesWithoutRequirement: 1,
  implFreedomViolations: 1,
  unreadableSysReqs: 0,
};

function renderReview(overrides: Partial<React.ComponentProps<typeof ChainCandidateReview>> = {}) {
  const props = {
    candidates: [candidate],
    chainStats: stats,
    elementById: () => undefined,
    onUpdateField: vi.fn(),
    onRemove: vi.fn(),
    onToggleSelect: vi.fn(),
    onToggleSelectAll: vi.fn(),
    ...overrides,
  };
  render(<ChainCandidateReview {...props} />);
  return props;
}

describe('ChainCandidateReview', () => {
  test('renders chain stats and provenance for chain candidates', () => {
    renderReview();
    expect(screen.getByTestId('chain-stats').textContent).toMatch(/3 clauses/);
    expect(screen.getByTestId('chain-provenance').textContent).toMatch(/nis2:art23/);
    expect(screen.getByText(/1 of 1 selected/)).toBeInTheDocument();
  });

  test('toggle select calls onToggleSelect with localId', () => {
    const props = renderReview();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(props.onToggleSelect).toHaveBeenCalledWith('L1');
  });

  test('empty result with unreadable clauses asks to re-derive when warnUnreadable is set (F3)', () => {
    renderReview({
      candidates: [],
      chainStats: { ...stats, unreadableExtractions: 1, unreadableSysReqs: 2 },
      warnUnreadable: true,
    });
    expect(screen.getByText('3 clause(s) could not be read — re-derive')).toBeInTheDocument();
    expect(screen.queryByText(/That's a valid result/)).not.toBeInTheDocument();
  });

  test('without warnUnreadable the empty text is unchanged (modal path)', () => {
    renderReview({ candidates: [], chainStats: { ...stats, unreadableExtractions: 1 } });
    expect(screen.getByText(/That's a valid result/)).toBeInTheDocument();
  });
});
