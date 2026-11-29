// Upper bounds for what one frame of the 3D scene may cost. One object, so the
// perf harness (src/perf) can override single values per run.

export interface RenderSettings {
  /** Upper bound for the device pixel ratio the canvas renders at. */
  maxDpr: number;
  /** MSAA samples of the post-processing buffers: 0, 2, 4 or 8. */
  multisampling: number;
  /** Bloom post-processing on or off. */
  bloom: boolean;
  /** SMAA post-processing pass; edge smoothing at a fraction of MSAA's cost. */
  smaa: boolean;
}

/** Measured choice (docs/evals/the503/messung.md): the highest resolution that keeps one frame at or below 3 ms. */
export const DEFAULT_RENDER_SETTINGS: RenderSettings = {
  maxDpr: 1.5,
  multisampling: 0,
  bloom: true,
  smaa: true,
};

const MSAA_STEPS = [0, 2, 4, 8];

export function resolveRenderSettings(overrides: Partial<RenderSettings> = {}): RenderSettings {
  const maxDpr =
    typeof overrides.maxDpr === 'number' && Number.isFinite(overrides.maxDpr)
      ? Math.min(3, Math.max(1, overrides.maxDpr))
      : DEFAULT_RENDER_SETTINGS.maxDpr;
  const multisampling =
    typeof overrides.multisampling === 'number' && MSAA_STEPS.includes(overrides.multisampling)
      ? overrides.multisampling
      : DEFAULT_RENDER_SETTINGS.multisampling;
  const bloom = typeof overrides.bloom === 'boolean' ? overrides.bloom : DEFAULT_RENDER_SETTINGS.bloom;
  const smaa = typeof overrides.smaa === 'boolean' ? overrides.smaa : DEFAULT_RENDER_SETTINGS.smaa;
  return { maxDpr, multisampling, bloom, smaa };
}
