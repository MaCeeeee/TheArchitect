// @vitest-environment jsdom
/**
 * THE-860 — sign-out flow: server session first, then local state, then /login.
 * Signing out must never hang, even when the server call fails or stalls.
 */
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { performLogout } from './logout';
import { useAuthStore } from '../stores/authStore';

const USER = { id: 'u1', email: 'a@example.test', name: 'A', role: 'viewer' };

beforeEach(() => {
  localStorage.clear();
  useAuthStore.getState().login(USER, 'access-1', 'refresh-1');
});

describe('performLogout', () => {
  test('revokes the server session BEFORE clearing local state, then redirects to /login', async () => {
    const calls: string[] = [];
    const result = await performLogout({
      revokeServerSession: async () => {
        // The access token must still be present when the server is asked.
        calls.push(`server:${useAuthStore.getState().token}`);
      },
      clearLocalSession: () => {
        calls.push('local');
        useAuthStore.getState().logout();
      },
      redirect: (to) => calls.push(`redirect:${to}`),
    });
    expect(result).toBe('revoked');
    expect(calls).toEqual(['server:access-1', 'local', 'redirect:/login']);
  });

  test('server failure (offline, 401, 5xx) still signs out locally', async () => {
    const redirect = vi.fn();
    const result = await performLogout({
      revokeServerSession: () => Promise.reject(new Error('Network Error')),
      redirect,
    });
    expect(result).toBe('failed');
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(redirect).toHaveBeenCalledWith('/login');
  });

  test('a stalled server call does not block sign-out', async () => {
    vi.useFakeTimers();
    try {
      const redirect = vi.fn();
      const pending = performLogout({
        revokeServerSession: () => new Promise(() => {}), // never settles
        redirect,
        timeoutMs: 3000,
      });
      await vi.advanceTimersByTimeAsync(3000);
      await expect(pending).resolves.toBe('timeout');
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
      expect(redirect).toHaveBeenCalledWith('/login');
    } finally {
      vi.useRealTimers();
    }
  });

  test('no tokens remain in the persisted thearchitect-auth entry', async () => {
    expect(localStorage.getItem('thearchitect-auth')).toContain('refresh-1');
    await performLogout({ revokeServerSession: async () => undefined, redirect: () => {} });
    const persisted = JSON.parse(localStorage.getItem('thearchitect-auth') ?? '{}');
    expect(persisted.state).toMatchObject({ token: null, refreshToken: null, user: null, isAuthenticated: false });
    expect(localStorage.getItem('thearchitect-auth')).not.toContain('refresh-1');
  });
});
