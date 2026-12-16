import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { monogramPoints } from '../three/monogram';
import { accentColor, COLORS, particleMaterial } from '../three/materials';
import { Beams, ChromeStructure, Dust, GridFloor, KeyLights, PointerParallax } from '../three/common';

/** Home hero backdrop: the assembled monogram hovering in an architectural void. */
export function HeroScene({ count, accent, detail, motion }: { count: number; accent: string; detail: number; motion: boolean }) {
  const acc = useMemo(() => accentColor(accent), [accent]);
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const t = monogramPoints(count);
    const rand = new Float32Array(count * 3).map(() => Math.random());
    g.setAttribute('position', new THREE.BufferAttribute(t, 3));
    g.setAttribute('aTarget', new THREE.BufferAttribute(t, 3));
    g.setAttribute('aStart', new THREE.BufferAttribute(t, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rand, 3));
    const m = particleMaterial(COLORS.titanium.clone(), acc, 0.7, Math.min(2, window.devicePixelRatio));
    m.uniforms.uProgress.value = 1;
    return { geo: g, mat: m };
  }, [count, acc]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame(({ clock }) => {
    if (motion) mat.uniforms.uTime.value = clock.elapsedTime;
  });
  return (
    <>
      <KeyLights accent={acc} />
      <group position={[4.6, -0.5, -2.6]} rotation={[0, -0.35, 0]} scale={0.6}>
        <ChromeStructure scale={1.05} detail={detail} speed={motion ? 0.08 : 0} />
        <points geometry={geo} material={mat} frustumCulled={false} />
      </group>
      <GridFloor accent={acc} y={-3.2} />
      <Beams accent={acc} positions={[[4.6, -3.2, -2.6], [-6, -3.2, -8]]} height={16} radius={2.6} intensity={0.28} />
      {detail > 0.5 && <Dust count={Math.round(500 * detail)} />}
      <PointerParallax strength={0.8} enabled={motion} />
    </>
  );
}
