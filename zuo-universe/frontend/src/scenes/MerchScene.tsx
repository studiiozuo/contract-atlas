import { OrbitControls, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { accentColor, chromeMaterial, glassMaterial } from '../three/materials';
import { Beams, GridFloor, KeyLights } from '../three/common';

/** Loads a GLB and recolours its meshes with a premium material in the item's colour. */
function Model({ src, color, spin }: { src: string; color: string; spin: { current: number } }) {
  const { scene } = useGLTF(src, false); // no Draco: keeps the decoder off third-party CDNs
  const clone = useMemo(() => {
    const c = scene.clone(true);
    const box = new THREE.Box3().setFromObject(c);
    const size = box.getSize(new THREE.Vector3()).length() || 1;
    const center = box.getCenter(new THREE.Vector3());
    c.position.sub(center.multiplyScalar(3.3 / size));
    c.scale.setScalar(3.3 / size);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        const base = m.material as THREE.MeshStandardMaterial;
        const physical = new THREE.MeshPhysicalMaterial({
          color: base.color?.getHexString() === 'ffffff' ? color : base.color,
          metalness: base.metalness ?? 0.6,
          roughness: base.roughness ?? 0.3,
          clearcoat: 0.6,
          envMapIntensity: 1.3,
        });
        m.material = physical;
      }
    });
    return c;
  }, [scene, color]);
  useEffect(() => () => clone.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose?.()), [clone]);
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!ref.current) return;
    ref.current.rotation.y += spin.current * dt;
  });
  return <group ref={ref} position-y={1.4}><primitive object={clone} /></group>;
}

export function MerchScene({ src, color, accent, motion, keyRotate }: { src: string; color: string; accent: string; motion: boolean; keyRotate: { current: number } }) {
  const acc = useMemo(() => accentColor(accent), [accent]);
  const glass = useMemo(() => glassMaterial('#1a2333'), []);
  const chrome = useMemo(() => chromeMaterial(0.2), []);
  useEffect(() => () => { glass.dispose(); chrome.dispose(); }, [glass, chrome]);
  const spin = useRef(motion ? 0.35 : 0);
  useFrame(() => {
    spin.current = (motion ? 0.35 : 0) + keyRotate.current;
  });
  return (
    <>
      <KeyLights accent={acc} />
      <spotLight position={[0, 8, 3]} angle={0.35} penumbra={0.9} intensity={28} color="#f3f6fb" />
      {src ? <Model src={src} color={color || '#c9ccd3'} spin={spin} /> : null}
      <mesh position-y={-0.42} material={glass}><cylinderGeometry args={[1.45, 1.5, 0.36, 64]} /></mesh>
      <mesh position-y={-0.24} rotation-x={-Math.PI / 2} material={chrome}><torusGeometry args={[1.46, 0.022, 12, 96]} /></mesh>
      <GridFloor accent={acc} y={-0.66} fade={0.09} />
      <Beams accent={acc} positions={[[0, -0.6, 0]]} height={12} radius={2} intensity={0.3} />
      <OrbitControls enablePan={false} enableZoom={false} minPolarAngle={Math.PI / 4} maxPolarAngle={Math.PI / 1.9} target={[0, 1.1, 0]} />
    </>
  );
}
