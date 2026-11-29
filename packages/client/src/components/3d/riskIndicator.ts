// How a high-risk element shows in the scene: a thin torus around the element.
// Not a light: every light is paid on every lit pixel (65 lights = 370 ms per frame).
// A torus, not a flat ring: the camera sits level with the upper layers and would
// see a flat ring edge-on or from below.

/** Distance from the element centre to the middle of the tube. */
export const RISK_RING_RADIUS = 0.85;
/** Radius of the tube itself. */
export const RISK_RING_TUBE = 0.035;

const RISK_RING_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
};

/** Ring colour for a risk level, or null when the level gets no ring. */
export function riskRingColor(riskLevel: string | null | undefined): string | null {
  if (!riskLevel) return null;
  return RISK_RING_COLORS[riskLevel] ?? null;
}
