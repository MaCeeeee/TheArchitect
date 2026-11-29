// Upper bounds for what one frame of the 3D scene may cost. One object, so the
// perf harness (src/perf) can override single values per run.

export interface RenderSettings {
  /** Upper bound for the device pixel ratio the canvas renders at. */
  maxDpr: number;
  /** MSAA samples of the post-processing buffers: 0, 2, 4 or 8. */
  multisampling: number;
  /** Bloom post-processing on or off. */
  bloom: boolean;
}

/** Today's behaviour: the library defaults of Canvas (dpr up to 2) and EffectComposer (8 samples). */
export const DEFAULT_RENDER_SETTINGS: RenderSettings = {
  maxDpr: 2,
  multisampling: 8,
  bloom: true,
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
  return { maxDpr, multisampling, bloom };
}
