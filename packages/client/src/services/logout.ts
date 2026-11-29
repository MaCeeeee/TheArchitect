// Sign-out flow (THE-860).
//
// Order matters:
//  1. Ask the server to revoke the session (POST /auth/logout, THE-535). This
//     invalidates the refresh token and writes the audit entry.
//  2. Clear local auth state, so `thearchitect-auth` in localStorage no longer
//     holds tokens.
//  3. Hard redirect to /login. A full page load also drops every other
//     in-memory store (architecture data, socket connection), which a
//     client-side navigate() would keep alive.
//
// Signing out must never hang: if the server call fails (offline, 401, 5xx) or
// does not answer within SERVER_TIMEOUT_MS, the local sign-out still happens.
import { authAPI } from './api';
import { useAuthStore } from '../stores/authStore';

export const SERVER_TIMEOUT_MS = 3000;

export interface LogoutDeps {
  revokeServerSession: () => Promise<unknown>;
  clearLocalSession: () => void;
  redirect: (to: string) => void;
  timeoutMs: number;
}

const defaultDeps: LogoutDeps = {
  revokeServerSession: () => authAPI.logout(),
  clearLocalSession: () => useAuthStore.getState().logout(),
  redirect: (to) => window.location.assign(to),
  timeoutMs: SERVER_TIMEOUT_MS,
};

export type ServerRevocation = 'revoked' | 'failed' | 'timeout';

export async function performLogout(overrides: Partial<LogoutDeps> = {}): Promise<ServerRevocation> {
  const deps = { ...defaultDeps, ...overrides };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<ServerRevocation>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), deps.timeoutMs);
  });
  const revoke = deps
    .revokeServerSession()
    .then((): ServerRevocation => 'revoked')
    .catch((): ServerRevocation => 'failed');

  const result = await Promise.race([revoke, timeout]);
  if (timer) clearTimeout(timer);

  deps.clearLocalSession();
  deps.redirect('/login');
  return result;
}
