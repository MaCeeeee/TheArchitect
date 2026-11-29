// How a high-risk element shows in the scene: a thin torus around the element.
// Not a light: every light is paid on every lit pixel (65 lights = 370 ms per frame).
// A torus, not a flat ring: the camera sits level with the upper layers and would
// see a flat ring edge-on or from below.

/** Distance from the element centre to the middle of the tube. */
export const RISK_RING_RADIUS = 0.85;
/** Radius of the tube itself. */
export const RISK_RING_TUBE = 0.035;

/**
 * The ring is opaque. Three draws all opaque objects first, then the transparent ones
 * back to front by object centre. The layer planes are transparent, 30×30 wide, centred
 * at x=0, and write depth. A transparent ring nearer the camera than the centre of a plane
 * that lies between camera and ring was drawn after that plane and failed the depth test
 * (Risk Management, Wealth Management, HashiCorp Vault in the demo project). Opaque, the
 * ring is in the depth buffer before any plane is drawn, so a plane can only tint it at
 * its 5 % opacity — from above, from below and edge-on alike.
 */
export const RISK_RING_MATERIAL = { transparent: false, depthWrite: true } as const;

const RISK_RING_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
};

/** Ring colour for a risk level, or null when the level gets no ring. */
export function riskRingColor(riskLevel: string | null | undefined): string | null {
  if (!riskLevel) return null;
  return RISK_RING_COLORS[riskLevel] ?? null;
}
