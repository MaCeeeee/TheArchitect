/**
 * THE-834 — the audit entry of an element change names the element (entityId).
 * Run: cd packages/server && npx jest src/__tests__/audit.entityId.test.ts --forceExit
 */
import express from 'express';
import request from 'supertest';

const auditCreate = jest.fn().mockResolvedValue({});
jest.mock('../models/AuditLog', () => ({ AuditLog: { create: (...a: unknown[]) => auditCreate(...a) } }));

import { audit } from '../middleware/audit.middleware';

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  (req as unknown as { user: { _id: string } }).user = { _id: 'user-1' };
  next();
});
const ok = (_req: express.Request, res: express.Response) => { res.json({ success: true }); };
app.put('/projects/:projectId/elements/:elementId', audit({ action: 'update_element', entityType: 'element', getAfter: (req) => req.body }), ok);
app.delete('/projects/:projectId/elements/:elementId', audit({ action: 'delete_element', entityType: 'element', riskLevel: 'high' }), ok);
app.delete('/projects/:projectId/legacy/:eid', audit({ action: 'legacy_eid', entityType: 'element' }), ok);
app.post('/projects/:projectId/translations/:connectionId', audit({ action: 'with_getter', entityType: 'connection', getEntityId: (req) => `got-${req.params.connectionId}` }), ok);
app.delete('/projects/:projectId/connections/:connectionId', audit({ action: 'delete_connection', entityType: 'connection' }), ok);

beforeEach(() => auditCreate.mockClear());

test('PUT element: entityId is the element id, after holds the end position', async () => {
  const res = await request(app).put('/projects/p1/elements/el-42').send({ position3D: { x: 4.5, y: 8, z: -2 } });
  expect(res.status).toBe(200);
  expect(auditCreate).toHaveBeenCalledTimes(1);
  expect(auditCreate.mock.calls[0][0]).toMatchObject({
    action: 'update_element', projectId: 'p1', entityId: 'el-42', after: { position3D: { x: 4.5, y: 8, z: -2 } },
  });
});

test('DELETE element: entityId is the element id', async () => {
  await request(app).delete('/projects/p1/elements/el-43');
  expect(auditCreate.mock.calls[0][0]).toMatchObject({ action: 'delete_element', entityId: 'el-43' });
});

// The last value pins today's behaviour of :connectionId (empty entityId, a separate finding, not
// THE-834). Fixing that finding changes this expectation on purpose.
test('other routes keep their entityId: :eid fallback, getEntityId wins, :connectionId stays empty', async () => {
  await request(app).delete('/projects/p1/legacy/e-1');
  await request(app).post('/projects/p1/translations/c-1');
  await request(app).delete('/projects/p1/connections/c-2');
  expect(auditCreate.mock.calls.map((c) => c[0].entityId)).toEqual(['e-1', 'got-c-1', '']);
});
