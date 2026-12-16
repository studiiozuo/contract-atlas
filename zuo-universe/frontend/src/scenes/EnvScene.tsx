import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Universe } from '../lib/types';
import { str } from '../lib/data';
import { accentColor, chromeMaterial, glassMaterial, glowMaterial, screenMaterial, tick, titaniumMaterial } from '../three/materials';
import { Beams, Dust, GridFloor, KeyLights, NeoCore, PointerParallax } from '../three/common';
import { facadeTexture, FONT, textTexture } from '../three/textures';

interface P { data: Universe; acc: THREE.Color; detail: number; motion: boolean }

/** Studio: an arc of floating cinema screens showing the series slate. */
function Studio({ data, detail, motion }: P) {
  const items = (data.series.length ? data.series : [{ title: 'Bathtub CEOs', status_label: '' }]).slice(0, detail > 0.6 ? 6 : 4);
  const mats = useMemo(
    () => items.map((s, i) => screenMaterial(textTexture({
      lines: [
        { text: `BATHTUB CEOs · ${String(i + 1).padStart(2, '0')}`, font: FONT.mono(28), color: '#3d8bff', gap: 30 },
        { text: str(s.title), font: FONT.display(64), color: '#eef1f6', gap: 26 },
        { text: str((s as Record<string, unknown>).status_label), font: FONT.mono(26), color: '#9aa1ae' },
      ],
    }))),
    [items],
  );
  useEffect(() => () => mats.forEach((m) => { (m.uniforms.uMap.value as THREE.Texture).dispose(); m.dispose(); }), [mats]);
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    tick(mats, clock.elapsedTime);
    if (g.current && motion) g.current.rotation.y = Math.sin(clock.elapsedTime * 0.1) * 0.12;
  });
  const frame = useMemo(() => titaniumMaterial(), []);
  return (
    <group ref={g} position={[2.5, 2.1, -2.5]}>
      {mats.map((m, i) => {
        const a = (i - (mats.length - 1) / 2) * 0.42;
        return (
          <group key={i} position={[Math.sin(a) * 9, (i % 2) * 0.7 - 0.2, -Math.cos(a) * 9 + 6]} rotation-y={-a}>
            <mesh material={m}><planeGeometry args={[3.2, 1.8]} /></mesh>
            <mesh position-z={-0.04} material={frame}><boxGeometry args={[3.36, 1.96, 0.05]} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Lab: a rotating lattice of agent nodes. */
function Lab({ data, acc, motion }: P) {
  const g = useRef<THREE.Group>(null);
  const nodes = useMemo(() => {
    const n = Math.max(12, data.agents.length);
    return Array.from({ length: n }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / n);
      const th = Math.PI * (1 + Math.sqrt(5)) * i;
      return new THREE.Vector3(Math.cos(th) * Math.sin(phi), Math.cos(phi), Math.sin(th) * Math.sin(phi)).multiplyScalar(3);
    });
  }, [data.agents.length]);
  const lines = useMemo(() => {
    const pts: number[] = [];
    nodes.forEach((a, i) => nodes.forEach((b, j) => { if (j > i && a.distanceTo(b) < 2.4) pts.push(a.x, a.y, a.z, b.x, b.y, b.z); }));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geo;
  }, [nodes]);
  const chrome = useMemo(() => chromeMaterial(0.1), []);
  const glow = useMemo(() => glowMaterial(acc, 5), [acc]);
  useEffect(() => () => { lines.dispose(); chrome.dispose(); glow.dispose(); }, [lines, chrome, glow]);
  useFrame((_, dt) => { if (g.current && motion) { g.current.rotation.y += dt * 0.12; g.current.rotation.x += dt * 0.03; } });
  return (
    <group ref={g} position={[3.5, 1, 0]}>
      {nodes.map((p, i) => (
        <mesh key={i} position={p} material={i % 4 === 0 ? glow : chrome}>
          <sphereGeometry args={[i % 4 === 0 ? 0.16 : 0.14, 32, 24]} />
        </mesh>
      ))}
      <lineSegments geometry={lines}><lineBasicMaterial color={acc} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} /></lineSegments>
    </group>
  );
}

/** Agency: floating desktop + phone frames. */
function Agency({ motion }: P) {
  const g = useRef<THREE.Group>(null);
  const tex = useMemo(() => textTexture({ lines: [
    { text: 'PIXELSPUN', font: FONT.mono(30), color: '#3d8bff', gap: 30 },
    { text: 'Let’s build your next digital business.', font: FONT.display(58), color: '#eef1f6', gap: 26 },
    { text: 'WordPress · 3D · Automation · Lead generation', font: FONT.body(30), color: '#9aa1ae' },
  ] }), []);
  const phoneTex = useMemo(() => textTexture({ width: 400, height: 820, padding: 40, lines: [
    { text: 'PIXELSPUN', font: FONT.mono(24), color: '#3d8bff', gap: 40 },
    { text: 'Starter websites for new businesses', font: FONT.display(40), color: '#eef1f6' },
  ] }), []);
  const ti = useMemo(() => chromeMaterial(0.25, '#aab0bb'), []);
  useEffect(() => () => { tex.dispose(); phoneTex.dispose(); ti.dispose(); }, [tex, phoneTex, ti]);
  useFrame(({ clock }) => {
    if (g.current && motion) { g.current.rotation.y = -0.35 + Math.sin(clock.elapsedTime * 0.3) * 0.08; g.current.position.y = 0.8 + Math.sin(clock.elapsedTime * 0.7) * 0.1; }
  });
  return (
    <group ref={g} position={[3.2, 0.8, 0]} rotation-y={-0.35}>
      <mesh material={ti}><boxGeometry args={[5.4, 3.2, 0.12]} /></mesh>
      <mesh position-z={0.065}><planeGeometry args={[5.1, 2.9]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>
      <group position={[3.3, -0.6, 1.2]} rotation-y={-0.2}>
        <mesh material={ti}><boxGeometry args={[1.05, 2.1, 0.1]} /></mesh>
        <mesh position-z={0.055}><planeGeometry args={[0.92, 1.9]} /><meshBasicMaterial map={phoneTex} toneMapped={false} /></mesh>
      </group>
    </group>
  );
}

/** Gallery: chrome collectibles on bevelled glass plinths with lit chrome bases. */
function Gallery({ acc, detail, motion }: P) {
  const g = useRef<THREE.Group>(null);
  const chrome = useMemo(() => chromeMaterial(0.06), []);
  const glass = useMemo(() => glassMaterial('#a9c4ff'), []);
  const base = useMemo(() => titaniumMaterial(), []);
  const ring = useMemo(() => glowMaterial(acc, 3.5), [acc]);
  useEffect(() => () => { chrome.dispose(); glass.dispose(); base.dispose(); ring.dispose(); }, [chrome, glass, base, ring]);
  // The collectible is the last child of each plinth group.
  useFrame((_, dt) => g.current?.children.forEach((c, i) => { if (motion) c.children[c.children.length - 1].rotation.y += dt * (0.3 + i * 0.1) }));
  // Abstract stand-ins: a knot, a trading card and a vinyl record, tilted to catch the strip lights.
  const shapes = [
    <mesh key="k" material={chrome}><torusKnotGeometry args={[0.5, 0.17, detail > 0.6 ? 160 : 64, 16]} /></mesh>,
    <RoundedBox key="b" args={[0.75, 1.05, 0.05]} radius={0.024} smoothness={3} material={chrome} rotation={[0.18, 0.5, 0.08]} />,
    <group key="c" rotation={[Math.PI / 2 - 0.55, 0, 0.2]}>
      <mesh material={chrome}><cylinderGeometry args={[0.6, 0.6, 0.035, 96]} /></mesh>
      <mesh material={ring} position-y={0.02}><cylinderGeometry args={[0.16, 0.16, 0.01, 48]} /></mesh>
    </group>,
  ];
  return (
    <group ref={g} position={[2.6, -0.4, 0]}>
      {shapes.map((s, i) => (
        <group key={i} position={[(i - 1) * 2.4, 0, -Math.abs(i - 1) * 1.2]}>
          <RoundedBox args={[1.3, 1.6, 1.3]} radius={0.08} smoothness={4} material={glass} position-y={-0.6} />
          <mesh material={base} position-y={-1.47}><cylinderGeometry args={[0.95, 1.0, 0.14, 64]} /></mesh>
          <mesh material={ring} position-y={-1.39} rotation-x={Math.PI / 2}><torusGeometry args={[0.96, 0.008, 8, 128]} /></mesh>
          <group position-y={0.9}>{s}</group>
        </group>
      ))}
    </group>
  );
}

/** Ventures: a small skyline, one lit tower per venture inside a glass curtain wall. */
function Ventures({ data, acc, motion }: P) {
  const g = useRef<THREE.Group>(null);
  const glass = useMemo(() => glassMaterial('#b9c6dc'), []);
  const ti = useMemo(() => titaniumMaterial(), []);
  const facades = useMemo(() => data.ventures.map((x) => {
    const map = facadeTexture(str(x.tower_color) || '#3d8bff');
    return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 1.8, color: '#0d0f14', metalness: 0.7, roughness: 0.3 });
  }), [data.ventures]);
  useEffect(() => () => { glass.dispose(); ti.dispose(); facades.forEach((m) => { m.map?.dispose(); m.dispose(); }); }, [glass, ti, facades]);
  useFrame((_, dt) => { if (g.current && motion) g.current.rotation.y += dt * 0.05; });
  const v = data.ventures.length ? data.ventures : [];
  return (
    <group ref={g} position={[3.4, -2, -1]}>
      {v.map((x, i) => {
        const h = 1 + Number(x.tower_height ?? 6) * 0.55;
        const a = (i / v.length) * Math.PI * 2;
        return (
          <group key={x.id} position={[Math.cos(a) * 2.2, h / 2, Math.sin(a) * 2.2]}>
            <mesh material={facades[i]}><boxGeometry args={[0.9, h, 0.9]} /></mesh>
            <RoundedBox args={[1.02, h + 0.08, 1.02]} radius={0.04} smoothness={3} material={glass} />
            <mesh material={ti} position-y={-h / 2 - 0.05}><boxGeometry args={[1.2, 0.1, 1.2]} /></mesh>
            <mesh position-y={h / 2 + 0.06}><boxGeometry args={[0.92, 0.04, 0.92]} /><meshBasicMaterial color={new THREE.Color(str(x.tower_color) || acc).multiplyScalar(4)} toneMapped={false} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Capabilities: the radar polygon as a slab of refractive glass, outlined in light. */
function Capabilities({ data, acc, motion }: P) {
  const g = useRef<THREE.Group>(null);
  const { geo, outline } = useMemo(() => {
    const s = data.skills.length ? data.skills : [];
    const pts = s.map((sk, i) => {
      const a = (i / s.length) * Math.PI * 2;
      const r = 0.6 + ((Number(sk.score) || 70) / 100) * 2.6;
      return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
    });
    const poly = pts.length > 2 ? pts : [new THREE.Vector2(0, 2), new THREE.Vector2(2, -1), new THREE.Vector2(-2, -1)];
    const shape = new THREE.Shape(poly);
    const slab = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4 });
    const path = new THREE.CurvePath<THREE.Vector3>();
    poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; path.add(new THREE.LineCurve3(new THREE.Vector3(p.x, p.y, 0.3), new THREE.Vector3(q.x, q.y, 0.3))); });
    return { geo: slab, outline: new THREE.TubeGeometry(path, poly.length * 24, 0.018, 8, true) };
  }, [data.skills]);
  // A broad flat face mirrors the key light into one hot spot: soften this slab's highlight.
  const glass = useMemo(() => Object.assign(glassMaterial('#8fb0ff'), { clearcoat: 0, roughness: 0.08, specularIntensity: 0.12, envMapIntensity: 0.7 }), []);
  const edge = useMemo(() => glowMaterial(acc, 4), [acc]);
  const rings = useMemo(() => glowMaterial(acc, 1.6, 0.55), [acc]);
  const node = useMemo(() => glowMaterial('#e4ecff', 3), []);
  useEffect(() => () => { geo.dispose(); outline.dispose(); [glass, edge, rings, node].forEach((m) => m.dispose()); }, [geo, outline, glass, edge, rings, node]);
  useFrame((_, dt) => { if (g.current && motion) g.current.rotation.z += dt * 0.06; });
  const s = data.skills;
  return (
    <group position={[3.4, 0.9, 0]} rotation-x={-0.5}>
      <group ref={g}>
        <mesh geometry={geo} material={glass} />
        <mesh geometry={outline} material={edge} />
        {s.map((sk, i) => {
          const a = (i / s.length) * Math.PI * 2;
          const r = 0.6 + ((Number(sk.score) || 70) / 100) * 2.6;
          return <mesh key={i} material={node} position={[Math.cos(a) * r, Math.sin(a) * r, 0.3]}><sphereGeometry args={[0.055, 16, 12]} /></mesh>;
        })}
        {[1, 2, 3].map((r) => (
          <mesh key={r} material={rings}><ringGeometry args={[r * 1.05, r * 1.05 + 0.012, 128]} /></mesh>
        ))}
      </group>
    </group>
  );
}

/** Generic: the chrome structure (command, timeline, next build). */
function Core({ acc, detail, motion }: P) {
  return (
    <group position={[3.6, 0.9, 0]} scale={0.7}>
      <NeoCore detail={detail} speed={motion ? 0.12 : 0} accent={acc} scale={1.15} />
    </group>
  );
}

const VARIANTS: Record<string, (p: P) => React.JSX.Element> = {
  studio: Studio, lab: Lab, agency: Agency, gallery: Gallery, ventures: Ventures, capabilities: Capabilities,
};

export function EnvScene({ env, data, accent, detail, motion }: { env: string; data: Universe; accent: string; detail: number; motion: boolean }) {
  const acc = useMemo(() => accentColor(accent), [accent]);
  const Variant = VARIANTS[env] ?? Core;
  return (
    <>
      <KeyLights accent={acc} />
      <Variant data={data} acc={acc} detail={detail} motion={motion} />
      <GridFloor accent={acc} y={-2} />
      <Beams accent={acc} positions={[[3.4, -2, -1]]} height={14} radius={2.6} intensity={0.3} />
      {detail > 0.5 && <Dust count={Math.round(300 * detail)} />}
      <PointerParallax strength={0.6} enabled={motion} target={[1.5, 0.5, 0]} />
    </>
  );
}
