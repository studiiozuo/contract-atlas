import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { monogramPoints, scatterPoints } from '../three/monogram';
import { accentColor, COLORS, particleMaterial } from '../three/materials';
import { ChromeStructure, Dust, KeyLights } from '../three/common';

export interface IntroState { progress: number; disperse: number; cameraZ: number; structure: number }

/**
 * Opening sequence. A GSAP timeline (in the Intro island) writes into `state`;
 * this scene only reads it each frame, so the sequence stays scrubbable.
 */
export function IntroScene({ state, count, accent }: { state: IntroState; count: number; accent: string }) {
  const { gl, camera } = useThree();
  const acc = useMemo(() => accentColor(accent), [accent]);
  const structure = useRef<THREE.Group>(null);
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const target = monogramPoints(count);
    const start = scatterPoints(count, 16);
    const rand = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      rand[i * 3] = Math.random();
      rand[i * 3 + 1] = Math.random();
      rand[i * 3 + 2] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(target, 3));
    g.setAttribute('aTarget', new THREE.BufferAttribute(target, 3));
    g.setAttribute('aStart', new THREE.BufferAttribute(start, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rand, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 30);
    return { geo: g, mat: particleMaterial(COLORS.white.clone(), acc, 2.6, gl.getPixelRatio()) };
  }, [count, acc, gl]);

  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);

  useFrame(({ clock }) => {
    mat.uniforms.uTime.value = clock.elapsedTime;
    mat.uniforms.uProgress.value = state.progress;
    mat.uniforms.uDisperse.value = state.disperse;
    camera.position.z = state.cameraZ;
    camera.lookAt(0, 0, 0);
    if (structure.current) {
      const s = state.structure;
      structure.current.scale.setScalar(0.001 + s * 0.78);
      structure.current.visible = s > 0.01;
    }
  });

  return (
    <>
      <KeyLights accent={acc} />
      <group ref={structure}>
        <ChromeStructure scale={1} speed={0.45} />
      </group>
      <points geometry={geo} material={mat} frustumCulled={false} />
      <Dust count={200} spread={24} />
    </>
  );
}
