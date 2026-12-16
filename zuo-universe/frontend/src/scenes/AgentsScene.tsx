import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { WorkflowEdge, WorkflowNode } from '../lib/types';
import { accentColor, chromeMaterial, richMaterials } from '../three/materials';
import { Dust, GridFloor, KeyLights, PointerParallax } from '../three/common';
import { FONT, textTexture } from '../three/textures';

export const CATEGORY_ORDER = ['orchestration', 'research', 'creative', 'development', 'marketing', 'leadgen', 'qa', 'analytics', 'deployment'];
const REALITY_COLOR: Record<string, string> = { working: '#64d2a6', prototype: '#3d8bff', simulated: '#e7b35a' };

/**
 * Deterministic layout. Each system (Contract Atlas, PixelSpun Workforce...) is its own
 * cluster: orchestrators at the centre, agents on an evenly spaced ring ordered by
 * category, shared services and human review steps on an outer ring.
 */
export function layout(nodes: WorkflowNode[]): Map<string, THREE.Vector3> {
  const pos = new Map<string, THREE.Vector3>();
  const systems = [...new Set(nodes.map((n) => n.system ?? ''))];
  const sizes = systems.map((sys) => nodes.filter((n) => (n.system ?? '') === sys).length);
  const total = sizes.reduce((a, b) => a + b, 0) || 1;
  // Spread cluster centres along x in proportion to their size.
  let cursor = -total * 0.32;
  systems.forEach((sys, si) => {
    const width = sizes[si] * 0.64;
    const cx = cursor + width / 2;
    cursor += width + 1.2;
    const members = nodes.filter((n) => (n.system ?? '') === sys);
    const hubs = members.filter((n) => n.kind === 'agent' && n.category === 'orchestration');
    const ring = members
      .filter((n) => n.kind === 'agent' && n.category !== 'orchestration')
      .sort((a, b) => CATEGORY_ORDER.indexOf(a.category ?? '') - CATEGORY_ORDER.indexOf(b.category ?? ''));
    const outer = members.filter((n) => n.kind !== 'agent');
    const r = Math.max(1.6, ring.length * 0.42);
    hubs.forEach((n, i) => pos.set(n.id, new THREE.Vector3(cx + i * 0.9, 1.3, 0)));
    ring.forEach((n, i) => {
      const a = (i / ring.length) * Math.PI * 2 + (hubs.length ? 0 : Math.PI / ring.length);
      pos.set(n.id, new THREE.Vector3(cx + Math.cos(a) * r, 0.9 + (i % 2) * 0.45, Math.sin(a) * r));
    });
    outer.forEach((n, i) => {
      const a = (i / Math.max(1, outer.length)) * Math.PI * 2 + 0.4;
      pos.set(n.id, new THREE.Vector3(cx + Math.cos(a) * (r + 1.5), -0.5, Math.sin(a) * (r + 1.5)));
    });
  });
  return pos;
}

function Label({ text, dim, hub }: { text: string; dim: boolean; hub: boolean }) {
  const tex = useMemo(() => textTexture({ width: 512, height: 80, padding: 18, frame: false, background: 'transparent', align: 'center', lines: [{ text, font: FONT.mono(hub ? 34 : 28), color: hub ? '#ffffff' : '#c9ced8' }] }), [text, hub]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <sprite position={[0, hub ? 0.72 : 0.48, 0]} scale={[2, 0.31, 1]}>
      <spriteMaterial map={tex} transparent opacity={dim ? 0.12 : 0.95} depthWrite={false} />
    </sprite>
  );
}

export function AgentsScene({ nodes, edges, selected, filter, onSelect, accent, motion, detail }: {
  nodes: WorkflowNode[]; edges: WorkflowEdge[]; selected: string | null; filter: string | null;
  onSelect: (id: string | null) => void; accent: string; motion: boolean; detail: number;
}) {
  const acc = useMemo(() => accentColor(accent), [accent]);
  const pos = useMemo(() => layout(nodes), [nodes]);
  const chrome = useMemo(() => chromeMaterial(0.15), []);
  const g = useRef<THREE.Group>(null);
  const visible = (n: WorkflowNode) => !filter || n.category === filter || n.kind !== 'agent';
  const connected = useMemo(() => {
    if (!selected) return null;
    const s = new Set([selected]);
    edges.forEach((e) => { if (e.from === selected) s.add(e.to); if (e.to === selected) s.add(e.from); });
    return s;
  }, [selected, edges]);

  const lineGeo = useMemo(() => {
    const p: number[] = [];
    const c: number[] = [];
    edges.forEach((e) => {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      if (!a || !b) return;
      const hot = connected ? connected.has(e.from) && connected.has(e.to) && (e.from === selected || e.to === selected) : false;
      const col = hot ? acc : new THREE.Color(connected ? '#2a2f3a' : '#6b7180');
      p.push(a.x, a.y, a.z, b.x, b.y, b.z);
      c.push(col.r, col.g, col.b, col.r, col.g, col.b);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return geo;
  }, [edges, pos, connected, selected, acc]);
  useEffect(() => () => lineGeo.dispose(), [lineGeo]);
  useEffect(() => () => chrome.dispose(), [chrome]);

  useFrame((_, dt) => { if (g.current && motion && !selected) g.current.rotation.y += dt * 0.04; });

  return (
    <>
      <KeyLights accent={acc} />
      <group ref={g} onPointerMissed={() => onSelect(null)}>
        <lineSegments geometry={lineGeo}><lineBasicMaterial vertexColors transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} /></lineSegments>
        {nodes.map((n) => {
          const p = pos.get(n.id)!;
          const dim = (connected && !connected.has(n.id)) || !visible(n);
          const isSel = selected === n.id;
          const color = n.kind === 'agent' ? REALITY_COLOR[n.reality ?? 'simulated'] : n.kind === 'human' ? '#eef1f6' : '#9aa1ae';
          return (
            <group key={n.id} position={p}>
              <mesh
                onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(n.id); }}
                onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
                onPointerOut={() => { document.body.style.cursor = ''; }}
                material={n.kind === 'service' ? chrome : undefined}
                scale={isSel ? 1.5 : 1}
              >
                {n.kind === 'service' ? <boxGeometry args={[0.42, 0.42, 0.42]} /> : <sphereGeometry args={[n.category === 'orchestration' ? 0.3 : 0.17, detail > 0.6 ? 32 : 16, detail > 0.6 ? 24 : 12]} />}
                {n.kind !== 'service' && <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(dim ? 0.25 : isSel ? 5 : 2.2)} toneMapped={false} transparent opacity={dim ? 0.35 : 1} />}
              </mesh>
              {n.kind !== 'service' && richMaterials() && !dim && (
                <mesh scale={isSel ? 1.5 : 1} raycast={() => null}>
                  <sphereGeometry args={[(n.category === 'orchestration' ? 0.42 : 0.24) * 1.55, 32, 24]} />
                  <meshPhysicalMaterial color={color} transparent opacity={0.16} roughness={0.08} metalness={0} clearcoat={1} envMapIntensity={1.6} depthWrite={false} />
                </mesh>
              )}
              <Label text={n.label} dim={!!dim} hub={n.category === 'orchestration' || isSel} />
            </group>
          );
        })}
      </group>
      <GridFloor accent={acc} y={-1.4} fade={0.08} />
      {detail > 0.5 && <Dust count={200} spread={22} />}
      <PointerParallax strength={0.8} enabled={motion} target={[0, 0.5, 0]} />
    </>
  );
}
