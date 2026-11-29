// @vitest-environment jsdom
/**
 * THE-860 — the classic toolbar (present on every MainLayout page) offers "Sign out".
 */
import '@testing-library/jest-dom/vitest';
import { describe, test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Toolbar from './Toolbar';

describe('Toolbar sign-out entry', () => {
  test('renders a "Sign out" button without an open project', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Toolbar
          onOpenBPMNImport={() => {}}
          onOpenN8nImport={() => {}}
          onOpenCSVImport={() => {}}
          onOpenWalkthrough={() => {}}
          onOpenPatternLibrary={() => {}}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
  });
});
