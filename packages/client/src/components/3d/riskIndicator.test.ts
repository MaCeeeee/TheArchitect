import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { riskRingColor, RISK_RING_MATERIAL, RISK_RING_RADIUS, RISK_RING_TUBE } from './riskIndicator';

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

  test('the ring is opaque, so no transparent layer plane can hide it', () => {
    // Opaque objects are drawn before every transparent one. A transparent ring was sorted
    // with the 30×30 layer planes by centre distance; a plane between camera and ring that
    // was drawn first had written depth over its whole area, and the ring failed the depth test.
    expect(RISK_RING_MATERIAL).toMatchObject({ transparent: false, depthWrite: true });
    const material = new THREE.MeshBasicMaterial({ color: '#f97316', ...RISK_RING_MATERIAL });
    expect(material.transparent).toBe(false);
    expect(material.opacity).toBe(1);
    expect(material.depthWrite).toBe(true);
    expect(material.depthTest).toBe(true);
  });

  test('the ring sits between the hovered element body and the selection ring', () => {
    const hoveredBoxCorner = Math.SQRT1_2 * 1.15; // half diagonal of the unit box at hover scale
    expect(RISK_RING_RADIUS - RISK_RING_TUBE).toBeGreaterThan(hoveredBoxCorner);
    expect(RISK_RING_RADIUS + RISK_RING_TUBE).toBeLessThan(0.9); // inner radius of the selection ring
    expect(RISK_RING_TUBE).toBeGreaterThan(0);
  });
});
