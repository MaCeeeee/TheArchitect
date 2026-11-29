import { describe, test, expect } from 'vitest';
import { riskRingColor, RISK_RING_RADIUS, RISK_RING_TUBE } from './riskIndicator';

describe('riskIndicator (THE-829)', () => {
  test('high and critical get a ring colour', () => {
    expect(riskRingColor('high')).toBe('#f97316');
    expect(riskRingColor('critical')).toBe('#ef4444');
  });

  test('low, medium and unknown values get no ring', () => {
    expect(riskRingColor('low')).toBeNull();
    expect(riskRingColor('medium')).toBeNull();
    expect(riskRingColor(undefined)).toBeNull();
    expect(riskRingColor(null)).toBeNull();
    expect(riskRingColor('')).toBeNull();
  });

  test('the ring sits between the hovered element body and the selection ring', () => {
    const hoveredBoxCorner = Math.SQRT1_2 * 1.15; // half diagonal of the unit box at hover scale
    expect(RISK_RING_RADIUS - RISK_RING_TUBE).toBeGreaterThan(hoveredBoxCorner);
    expect(RISK_RING_RADIUS + RISK_RING_TUBE).toBeLessThan(0.9); // inner radius of the selection ring
    expect(RISK_RING_TUBE).toBeGreaterThan(0);
  });
});
