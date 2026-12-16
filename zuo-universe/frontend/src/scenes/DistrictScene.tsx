import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Item } from '../lib/types';
import { str } from '../lib/data';
import { accentColor, glassMaterial, titaniumMaterial } from '../three/materials';
import { Beams, Dust, GridFloor, KeyLights, PointerParallax } from '../three/common';
import { FONT, textTexture } from '../three/textures';

/** Window-grid facade texture (emissive). */
function facadeTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 512);
  for (let y = 8; y < 512; y += 16) for (let x = 8; x < 128; x += 20) {
    if (Math.random() < 0.55) {
      g.fillStyle = Math.random() < 0.25 ? color : `rgba(200,210,225,${0.25 + Math.random() * 0.4})`;
      g.fillRect(x, y, 10, 6);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Tower({ v, x, z, selected, onSelect }: { v: Item; x: number; z: number; selected: boolean; onSelect: (id: number) => void }) {
  const h = 2 + Number(v.tower_height ?? 6) * 0.9;
  const color = str(v.tower_color) || '#3d8bff';
  const facade = useMemo(() => facadeTexture(color), [color]);
  const ti = useMemo(() => titaniumMaterial(), []);
  const glass = useMemo(() => glassMaterial('#aebbd0'), []);
  const sign = useMemo(() => textTexture({ width: 768, height: 160, padding: 28, frame: false, background: '#050608', align: 'center', lines: [{ text: v.title, font: FONT.display(52), color: '#eef1f6' }] }), [v.title]);
  useEffect(() => () => { facade.dispose(); ti.dispose(); glass.dispose(); sign.dispose(); }, [facade, ti, glass, sign]);
  const [hover, setHover] = useState(false);
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.position.y = THREE.MathUtils.damp(ref.current.position.y, selected || hover ? 0.35 : 0, 6, dt);
  });
  return (
    <group position={[x, 0, z]}>
      <group
        ref={ref}
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(v.id); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      >
        <mesh position-y={h / 2}><boxGeometry args={[1.5, h, 1.5]} /><meshStandardMaterial map={facade} emissiveMap={facade} emissive="#ffffff" emissiveIntensity={selected || hover ? 1.4 : 0.8} color="#111318" metalness={0.6} roughness={0.35} /></mesh>
        <mesh position-y={h / 2} material={glass}><boxGeometry args={[1.7, h + 0.2, 1.7]} /></mesh>
        <mesh position-y={h + 0.2} material={ti}><boxGeometry args={[1.2, 0.3, 1.2]} /></mesh>
        <mesh position-y={h + 0.55}><cylinderGeometry args={[0.02, 0.02, 0.6]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
        <sprite position-y={h + 1.4} scale={[3.4, 0.71, 1]}><spriteMaterial map={sign} transparent opacity={selected || hover ? 1 : 0.75} depthWrite={false} /></sprite>
      </group>
      <mesh position-y={0.02} rotation-x={-Math.PI / 2}><ringGeometry args={[1.25, 1.35, 48]} /><meshBasicMaterial color={selected ? color : '#3a404c'} toneMapped={false} /></mesh>
    </group>
  );
}

export function DistrictScene({ ventures, selected, onSelect, accent, motion, detail }: {
  ventures: Item[]; selected: number | null; onSelect: (id: number | null) => void; accent: string; motion: boolean; detail: number;
}) {
  const acc = useMemo(() => accentColor(accent), [accent]);
  const g = useRef<THREE.Group>(null);
  const spots = useMemo(() => ventures.map((_, i) => {
    const a = (i / ventures.length) * Math.PI * 2 + Math.PI / 2;
    return [Math.cos(a) * 4.6, Math.sin(a) * 4.6] as [number, number];
  }), [ventures]);
  useFrame((_, dt) => { if (g.current && motion && selected == null) g.current.rotation.y += dt * 0.03; });
  return (
    <>
      <KeyLights accent={acc} />
      <group ref={g} onPointerMissed={() => onSelect(null)}>
        {ventures.map((v, i) => (
          <Tower key={v.id} v={v} x={spots[i][0]} z={spots[i][1]} selected={selected === v.id} onSelect={onSelect} />
        ))}
        {/* Streets: light trails between towers. */}
        {spots.map((s, i) => {
          const n = spots[(i + 1) % spots.length];
          const len = Math.hypot(n[0] - s[0], n[1] - s[1]);
          return (
            <mesh key={i} position={[(s[0] + n[0]) / 2, 0.01, (s[1] + n[1]) / 2]} rotation={[-Math.PI / 2, 0, -Math.atan2(n[1] - s[1], n[0] - s[0])]}>
              <planeGeometry args={[len, 0.05]} /><meshBasicMaterial color={acc} transparent opacity={0.6} toneMapped={false} />
            </mesh>
          );
        })}
      </group>
      <GridFloor accent={acc} y={0} fade={0.05} />
      <Beams accent={acc} positions={[[0, 0, 0]]} height={16} radius={2} intensity={0.25} />
      {detail > 0.5 && <Dust count={250} spread={26} />}
      <PointerParallax strength={1} enabled={motion} target={[0, 4.6, 0]} />
    </>
  );
}
