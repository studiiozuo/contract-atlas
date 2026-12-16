import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { beamMaterial, chromeMaterial, COLORS, gridMaterial, tick } from './materials';

export function GridFloor({ accent, y = -2, size = 120, fade = 0.06 }: { accent: THREE.Color; y?: number; size?: number; fade?: number }) {
  const mat = useMemo(() => gridMaterial(accent, fade), [accent, fade]);
  useFrame(({ clock }) => tick([mat], clock.elapsedTime));
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} material={mat}>
      <planeGeometry args={[size, size, 1, 1]} />
    </mesh>
  );
}

/** Volumetric light shafts from above. */
export function Beams({ accent, positions, height = 14, radius = 2.2, intensity = 0.35 }: { accent: THREE.Color; positions: [number, number, number][]; height?: number; radius?: number; intensity?: number }) {
  const mats = useMemo(() => positions.map((_, i) => beamMaterial(i % 2 ? COLORS.titanium.clone() : accent, intensity * (i % 2 ? 0.6 : 1))), [positions, accent, intensity]);
  useFrame(({ clock }) => tick(mats, clock.elapsedTime));
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  return (
    <group>
      {positions.map((p, i) => (
        <mesh key={i} position={[p[0], p[1] + height / 2, p[2]]} material={mats[i]}>
          <cylinderGeometry args={[0.15, radius, height, 32, 1, true]} />
        </mesh>
      ))}
    </group>
  );
}

/** Slow-drifting dust motes. */
export function Dust({ count = 400, spread = 30, color = '#c3c8d2' }: { count?: number; spread?: number; color?: string }) {
  const ref = useRef<THREE.Points>(null);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * spread;
      p[i * 3 + 1] = Math.random() * spread * 0.4 - 2;
      p[i * 3 + 2] = (Math.random() - 0.5) * spread;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return g;
  }, [count, spread]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.01;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial size={0.035} color={color} transparent opacity={0.55} depthWrite={false} sizeAttenuation />
    </points>
  );
}

/** Rotating metallic geometric structure (nested icosahedral frames). */
export function ChromeStructure({ scale = 1, detail = 1, speed = 0.12 }: { scale?: number; detail?: number; speed?: number }) {
  const g = useRef<THREE.Group>(null);
  const chrome = useMemo(() => chromeMaterial(0.08), []);
  const edges = useMemo(() => {
    const geos = [new THREE.IcosahedronGeometry(2.6, 0), new THREE.OctahedronGeometry(1.9, 0), new THREE.DodecahedronGeometry(3.3, 0)];
    return geos.map((geo) => {
      const e = new THREE.EdgesGeometry(geo);
      geo.dispose();
      return e;
    });
  }, []);
  const tubes = useMemo(() => {
    // Thicken edges into chrome struts.
    const out: THREE.BufferGeometry[] = [];
    edges.forEach((e, idx) => {
      if (idx === 2 && detail < 0.6) return;
      const pos = e.getAttribute('position');
      for (let i = 0; i < pos.count; i += 2) {
        const a = new THREE.Vector3().fromBufferAttribute(pos, i);
        const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
        const len = a.distanceTo(b);
        const geo = new THREE.CylinderGeometry(0.03 + idx * 0.005, 0.03 + idx * 0.005, len, detail > 0.6 ? 8 : 5);
        geo.translate(0, len / 2, 0);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        geo.applyMatrix4(new THREE.Matrix4().compose(a, q, new THREE.Vector3(1, 1, 1)));
        out.push(geo);
      }
    });
    const merged = mergeGeometries(out);
    out.forEach((o) => o.dispose());
    return merged;
  }, [edges, detail]);
  useEffect(() => () => {
    edges.forEach((e) => e.dispose());
    tubes.dispose();
    chrome.dispose();
  }, [edges, tubes, chrome]);
  useFrame((_, dt) => {
    if (!g.current) return;
    g.current.rotation.y += dt * speed;
    g.current.rotation.x += dt * speed * 0.35;
  });
  return (
    <group ref={g} scale={scale}>
      <mesh geometry={tubes} material={chrome} />
    </group>
  );
}

/** Gentle camera parallax following the pointer (disabled for reduced motion). */
export function PointerParallax({ strength = 0.6, target = [0, 0, 0] as [number, number, number], enabled = true }) {
  const { camera, pointer } = useThree();
  const base = useMemo(() => camera.position.clone(), [camera]);
  const [tx, ty, tz] = target;
  const look = useMemo(() => new THREE.Vector3(tx, ty, tz), [tx, ty, tz]);
  useEffect(() => { camera.lookAt(look); }, [camera, look]); // aim even when motion is reduced
  useFrame(() => {
    if (!enabled) return;
    camera.position.x += (base.x + pointer.x * strength - camera.position.x) * 0.04;
    camera.position.y += (base.y + pointer.y * strength * 0.5 - camera.position.y) * 0.04;
    camera.lookAt(look);
  });
  return null;
}

export function KeyLights({ accent }: { accent: THREE.Color }) {
  return (
    <>
      <ambientLight intensity={0.15} />
      <directionalLight position={[6, 10, 6]} intensity={1.4} color="#e9eef7" />
      <pointLight position={[-6, 3, 4]} intensity={30} distance={30} color={accent} />
      <pointLight position={[6, -2, -6]} intensity={14} distance={30} color="#9aa1ae" />
    </>
  );
}
