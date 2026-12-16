import { useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { useEffect, type ReactElement } from 'react';
import * as THREE from 'three';
import type { Quality } from '../lib/types';

/**
 * Cinematic post-processing, rendered in a half-float (HDR) buffer:
 * - ambient occlusion (N8AO, high tier only, passed in from EffectsHigh so its ~300 KB
 *   stays out of the medium-tier download) grounds objects in contact shadow;
 * - physically thresholded bloom: only HDR values above 1.0 (the glow materials,
 *   hot specular highlights) bleed light, so text and UI stay crisp;
 * - AgX filmic tone mapping, a soft vignette and a whisper of film grain.
 * Loaded lazily and only on medium/high tiers; low tier renders straight to screen.
 */
export default function Effects({ tier, ao }: { tier: Quality; ao?: ReactElement }) {
  const gl = useThree((s) => s.gl);
  // Tone mapping moves into the composer (the ToneMapping effect); the renderer must not apply it twice.
  useEffect(() => {
    const prev = gl.toneMapping;
    gl.toneMapping = THREE.NoToneMapping;
    return () => { gl.toneMapping = prev; };
  }, [gl]);
  const high = tier === 'high';
  return (
    <EffectComposer multisampling={high ? 4 : 0}>
      {ao ?? <></>}
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={high ? 1.15 : 0.85} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <Vignette offset={0.28} darkness={0.5} />
      <Noise premultiply opacity={0.05} blendFunction={BlendFunction.SOFT_LIGHT} />
      {high ? <></> : <SMAA />}
    </EffectComposer>
  );
}
