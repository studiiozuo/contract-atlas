import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { accentColor, chromeMaterial } from '../three/materials';
import { Beams, Dust, GridFloor, KeyLights, PointerParallax } from '../three/common';
import { FONT, textTexture } from '../three/textures';

export interface DeviceItem { title: string; url: string; image: { url: string } | null; stack: string }

function useScreen(item: DeviceItem, w: number, h: number): THREE.Texture {
  const fallback = useMemo(() => textTexture({
    width: w, height: h, padding: Math.round(w * 0.06), lines: [
      { text: item.url ? item.url.replace(/^https?:\/\//, '').replace(/\/$/, '') : 'PIXELSPUN', font: FONT.mono(Math.round(w * 0.028)), color: '#3d8bff', gap: Math.round(h * 0.06) },
      { text: item.title, font: FONT.display(Math.round(w * 0.06)), color: '#eef1f6', gap: Math.round(h * 0.05) },
      { text: item.stack, font: FONT.body(Math.round(w * 0.028)), color: '#9aa1ae' },
    ],
  }), [item, w, h]);
  const [tex, setTex] = useState<THREE.Texture>(fallback);
  useEffect(() => {
    setTex(fallback);
    if (!item.image?.url) return;
    let alive = true;
    new THREE.TextureLoader().load(item.image.url, (t) => {
      if (!alive) return t.dispose();
      t.colorSpace = THREE.SRGBColorSpace;
      setTex(t);
    });
    return () => { alive = false; };
  }, [item, fallback, setTex]);
  useEffect(() => () => fallback.dispose(), [fallback]);
  return tex;
}

/** Floating desktop and phone showing the selected agency project. */
export function DevicesScene({ item, accent, motion, detail }: { item: DeviceItem; accent: string; motion: boolean; detail: number }) {
  const acc = useMemo(() => accentColor(accent), [accent]);
  const ti = useMemo(() => chromeMaterial(0.28, '#a9afba'), []);
  useEffect(() => () => ti.dispose(), [ti]);
  const desk = useScreen(item, 1280, 800);
  const phone = useScreen(item, 400, 820);
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!g.current || !motion) return;
    g.current.position.y = Math.sin(clock.elapsedTime * 0.6) * 0.12 + 1.6;
    g.current.rotation.y = Math.sin(clock.elapsedTime * 0.25) * 0.15;
  });
  return (
    <>
      <KeyLights accent={acc} />
      <group ref={g} position={[0, 1.6, 0]}>
        <group position={[-0.8, 0, 0]} rotation-y={0.18}>
          <mesh material={ti}><boxGeometry args={[6.2, 3.95, 0.14]} /></mesh>
          <mesh position-z={0.075}><planeGeometry args={[5.95, 3.72]} /><meshBasicMaterial map={desk} toneMapped={false} /></mesh>
          <mesh position={[0, -2.35, -0.3]} material={ti}><boxGeometry args={[1.2, 0.7, 0.12]} /></mesh>
          <mesh position={[0, -2.72, -0.2]} material={ti}><boxGeometry args={[2.4, 0.06, 1]} /></mesh>
        </group>
        <group position={[3.4, -0.5, 1.4]} rotation-y={-0.3}>
          <mesh material={ti}><boxGeometry args={[1.25, 2.55, 0.12]} /></mesh>
          <mesh position-z={0.065}><planeGeometry args={[1.12, 2.38]} /><meshBasicMaterial map={phone} toneMapped={false} /></mesh>
        </group>
      </group>
      <GridFloor accent={acc} y={-1.6} />
      <Beams accent={acc} positions={[[-0.8, -1.6, -1]]} height={14} radius={3} intensity={0.25} />
      {detail > 0.5 && <Dust count={200} />}
      <PointerParallax strength={0.8} enabled={motion} target={[0, 1.2, 0]} />
    </>
  );
}
