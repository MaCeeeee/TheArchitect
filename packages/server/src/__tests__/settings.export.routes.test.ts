/**
 * THE-857 — GET /api/settings/export: nur interaktiv, als Datei, protokolliert, begrenzt.
 * Run: cd packages/server && npx jest settings.export.routes
 */
// Der Limiter liest NODE_ENV beim Import (isDev → großzügig) — Prod-Kontingent testen.
const PREV_ENV = process.env.NODE_ENV;
process.env.NODE_ENV = 'production';

import express, { type Express } from 'express';
import request from 'supertest';

const USER_ID = '665f1f77bcf86cd799439011';

jest.mock('../middleware/auth.middleware', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = { _id: req.get('x-test-user') ?? '665f1f77bcf86cd799439011' };
    req.authMethod = req.get('x-test-auth') ?? 'jwt';
    req.jwtPayload = { sid: 'current' };
    next();
  },
}));
const createAuditEntry = jest.fn().mockResolvedValue(undefined);
jest.mock('../middleware/audit.middleware', () => ({ createAuditEntry: (...a: unknown[]) => createAuditEntry(...a) }));
jest.mock('../config/redis', () => ({ getRedis: () => ({}) }));
jest.mock('../services/session.service', () => ({
  listSessions: jest.fn().mockResolvedValue([]),
  revokeSession: jest.fn(),
  revokeAllSessions: jest.fn(),
}));

const buildSubjectExport = jest.fn();
jest.mock('../services/subjectExport.service', () => {
  class SubjectNotFoundError extends Error {}
  return { buildSubjectExport: (...a: unknown[]) => buildSubjectExport(...a), SubjectNotFoundError };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const settingsRouter = require('../routes/settings.routes').default;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { SubjectNotFoundError } = require('../services/subjectExport.service');

function app(): Express {
  const a = express();
  a.use(express.json());
  a.use('/api/settings', settingsRouter);
  return a;
}

const EXPORT = { meta: { generatedAt: '2026-11-29T12:00:00.000Z', counts: {} }, account: { email: 'me@example.test' } };

beforeEach(() => {
  buildSubjectExport.mockReset().mockResolvedValue(EXPORT);
  createAuditEntry.mockClear();
});

afterAll(() => {
  process.env.NODE_ENV = PREV_ENV;
});

describe('GET /api/settings/export (THE-857)', () => {
  it('liefert die Datei als Anhang, nicht cachebar, und protokolliert den Abruf', async () => {
    const res = await request(app()).get('/api/settings/export').set('x-test-user', '665f1f77bcf86cd799439012');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(EXPORT);
    expect(res.headers['content-disposition']).toBe('attachment; filename="thearchitect-data-export-2026-11-29.json"');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(buildSubjectExport).toHaveBeenCalledWith('665f1f77bcf86cd799439012', expect.any(Object));
    expect(createAuditEntry).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'settings.account.export', userId: '665f1f77bcf86cd799439012', riskLevel: 'high' }),
    );
  });

  it('verweigert API-Keys: ein abgeflossener Schlüssel leitet nicht das ganze Konto aus', async () => {
    const res = await request(app()).get('/api/settings/export').set('x-test-auth', 'api_key').set('x-test-user', '665f1f77bcf86cd799439013');
    expect(res.status).toBe(403);
    expect(buildSubjectExport).not.toHaveBeenCalled();
    expect(createAuditEntry).not.toHaveBeenCalled();
  });

  it('unbekanntes Konto → 404, kein Audit-Eintrag', async () => {
    buildSubjectExport.mockRejectedValue(new SubjectNotFoundError());
    const res = await request(app()).get('/api/settings/export').set('x-test-user', '665f1f77bcf86cd799439014');
    expect(res.status).toBe(404);
    expect(createAuditEntry).not.toHaveBeenCalled();
  });

  it('begrenzt auf 5 Abrufe pro Stunde und Nutzer', async () => {
    const a = app();
    for (let i = 0; i < 5; i++) {
      expect((await request(a).get('/api/settings/export').set('x-test-user', USER_ID)).status).toBe(200);
    }
    expect((await request(a).get('/api/settings/export').set('x-test-user', USER_ID)).status).toBe(429);
    // ein anderer Nutzer ist davon nicht betroffen
    expect((await request(a).get('/api/settings/export').set('x-test-user', '665f1f77bcf86cd799439015')).status).toBe(200);
  });
});
