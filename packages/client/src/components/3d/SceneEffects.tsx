// Post-processing of the scene: bloom on the emissive ArchiMate elements.
//
// Memoized on purpose. Scene re-renders when the WebGL context is lost (it shows
// an overlay). A re-render hands EffectComposer a new children array; it then
// rebuilds its passes on the lost context, throws, and the whole tree unmounts.
// With memo a re-render of Scene does not reach the composer.
import { memo } from 'react';
import { EffectComposer, Bloom } from '@react-three/postprocessing';

interface SceneEffectsProps {
  /** MSAA samples of the post-processing buffers (see renderSettings.ts). */
  multisampling: number;
  isXRayActive: boolean;
}

const SceneEffects = memo(function SceneEffects({ multisampling, isXRayActive }: SceneEffectsProps) {
  return (
    <EffectComposer multisampling={multisampling}>
      <Bloom
        intensity={isXRayActive ? 1.9 : 1.55}
        luminanceThreshold={0.18}
        luminanceSmoothing={0.45}
        mipmapBlur
        radius={0.85}
      />
    </EffectComposer>
  );
});

export default SceneEffects;
