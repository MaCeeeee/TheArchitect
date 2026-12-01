/**
 * Bestandsbericht: Policies, deren Regeln vor der Härtung gespeichert wurden und
 * nicht auswertbar sind (ungültige/unsichere Regex, unbekannter Operator).
 * Nur lesen — nichts wird gelöscht oder geändert.
 */
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Policy } from '../models/Policy';
import { findInvalidPolicyRules } from '../scripts/report-invalid-policy-rules';

let mongod: MongoMemoryServer;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
afterEach(async () => {
  await Policy.deleteMany({});
});

const projectId = new mongoose.Types.ObjectId();
const base = {
  projectId,
  description: '',
  category: 'naming',
  severity: 'medium',
  enabled: true,
  status: 'active',
  source: 'custom',
  scope: { domains: [], elementTypes: [], layers: [] },
  createdBy: new mongoose.Types.ObjectId(),
};

it('lists every non-evaluable rule of stored policies and changes nothing', async () => {
  await Policy.create({ ...base, name: 'Valid', rules: [{ field: 'name', operator: 'regex', value: '^.{3,}$', message: 'm' }] });
  // Altbestand am Schema vorbei — so wie er vor der Härtung entstehen konnte.
  const legacy = await Policy.collection.insertOne({
    ...base,
    name: 'Legacy',
    rules: [
      { ruleId: 'r-ok', field: 'description', operator: 'exists', value: true, message: 'ok' },
      { ruleId: 'r-bad', field: 'name', operator: 'regex', value: '([a-z]', message: 'broken' },
      { ruleId: 'r-op', field: 'owner', operator: 'looks_like', value: 'x', message: 'unknown' },
    ],
  });

  const before = await Policy.collection.findOne({ _id: legacy.insertedId });
  const report = await findInvalidPolicyRules();

  expect(report).toEqual([
    expect.objectContaining({ policyId: String(legacy.insertedId), name: 'Legacy', ruleId: 'r-bad', index: 1, reason: expect.stringMatching(/invalid regex/i) }),
    expect.objectContaining({ policyId: String(legacy.insertedId), name: 'Legacy', ruleId: 'r-op', index: 2, reason: expect.stringMatching(/unknown operator/i) }),
  ]);
  expect(await Policy.collection.findOne({ _id: legacy.insertedId })).toEqual(before);
});

it('returns an empty list when all rules are evaluable', async () => {
  await Policy.create({ ...base, name: 'Valid', rules: [{ field: 'name', operator: 'exists', value: true, message: 'm' }] });
  expect(await findInvalidPolicyRules()).toEqual([]);
});
