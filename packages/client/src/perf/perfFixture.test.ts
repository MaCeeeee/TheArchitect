import { describe, test, expect } from 'vitest';
import model from './model.json';
import { buildFixture, type PerfModel } from './perfFixture';

const base = model as PerfModel;
const highRisk = (els: Array<{ riskLevel: string }>) => els.filter((e) => e.riskLevel === 'high').length;

describe('perfFixture (THE-830)', () => {
  test('the base model is the self-model: 75 elements, 74 connections, none high-risk', () => {
    const f = buildFixture(base);
    expect(f.elements).toHaveLength(75);
    expect(f.connections).toHaveLength(74);
    expect(highRisk(f.elements)).toBe(0);
  });

  test('copies multiply elements and connections', () => {
    const f = buildFixture(base, { copies: 8 });
    expect(f.elements).toHaveLength(600);
    expect(f.connections).toHaveLength(592);
  });

  test('ids stay unique and every connection points at existing elements', () => {
    const f = buildFixture(base, { copies: 3 });
    const ids = new Set(f.elements.map((e) => e.id));
    expect(ids.size).toBe(f.elements.length);
    expect(new Set(f.connections.map((c) => c.id)).size).toBe(f.connections.length);
    for (const c of f.connections) {
      expect(ids.has(c.sourceId)).toBe(true);
      expect(ids.has(c.targetId)).toBe(true);
    }
  });

  test('riskShare 0.1 marks every tenth element: 8 of 75, 64 of 600', () => {
    expect(highRisk(buildFixture(base, { riskShare: 0.1 }).elements)).toBe(8);
    expect(highRisk(buildFixture(base, { copies: 8, riskShare: 0.1 }).elements)).toBe(64);
  });

  test('copies do not sit on top of each other', () => {
    const f = buildFixture(base, { copies: 2 });
    const a = f.elements[0].position3D;
    const b = f.elements[75].position3D;
    expect(a.x === b.x && a.z === b.z).toBe(false);
  });
});
