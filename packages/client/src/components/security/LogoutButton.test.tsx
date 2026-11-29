// @vitest-environment jsdom
/**
 * THE-860 — the sign-out entry is visible and triggers the logout flow once.
 */
import '@testing-library/jest-dom/vitest';
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const performLogout = vi.fn(() => new Promise(() => {})); // keeps the button busy
vi.mock('../../services/logout', () => ({ performLogout: () => performLogout() }));

const { LogoutButton } = await import('./LogoutButton');

beforeEach(() => {
  performLogout.mockClear();
});

describe('LogoutButton', () => {
  test.each(['icon', 'link'] as const)('%s variant is labelled "Sign out" and starts the logout flow', (variant) => {
    render(<LogoutButton variant={variant} />);
    const button = screen.getByRole('button', { name: 'Sign out' });
    fireEvent.click(button);
    expect(performLogout).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
  });

  test('double click does not start a second logout', () => {
    render(<LogoutButton />);
    const button = screen.getByRole('button', { name: 'Sign out' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(performLogout).toHaveBeenCalledTimes(1);
  });
});
