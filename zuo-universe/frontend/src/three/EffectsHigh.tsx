import { EffectComposerContext, groupPasses } from '@react-three/postprocessing';
import { N8AOPostPass } from 'n8ao';
import { use, useEffect, useLayoutEffect, useMemo } from 'react';
import Effects from './Effects';

/**
 * Screen-space ambient occlusion (N8AO), wired straight to the `n8ao` pass rather than
 * through @react-three/postprocessing's re-export. That keeps the dependency one-way
 * (this chunk → post-processing core), so n8ao (~200 KB) can live in its own chunk
 * that only high-tier devices download.
 */
function AmbientOcclusion() {
  const { scene, camera } = use(EffectComposerContext);
  const pass = useMemo(() => {
    const p = new N8AOPostPass(scene, camera);
    groupPasses.add(p);
    return p;
  }, [scene, camera]);
  useLayoutEffect(() => {
    Object.assign(pass.configuration, { halfRes: true, aoRadius: 1.4, distanceFalloff: 0.6, intensity: 1.8, depthAwareUpsampling: true });
    pass.setQualityMode('Performance');
  }, [pass]);
  useEffect(() => () => pass.dispose(), [pass]);
  return <primitive object={pass} />;
}

/** High tier: the shared chain plus ambient occlusion. */
export default function EffectsHigh() {
  return <Effects tier="high" ao={<AmbientOcclusion />} />;
}
