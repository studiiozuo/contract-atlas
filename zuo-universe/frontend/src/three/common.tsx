import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { beamMaterial, COLORS, glassMaterial, glowMaterial, gridMaterial, liquidMetalMaterial, tick } from './materials';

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

/**
 * The centrepiece: a morphing liquid-metal core inside a gimbal of refractive glass rings,
 * traced by thin HDR light orbits and satellites that the bloom pass turns into glow.
 * `speed` 0 freezes everything (reduced motion).
 */
export function NeoCore({ scale = 1, detail = 1, speed = 0.12, accent }: { scale?: number; detail?: number; speed?: number; accent: THREE.Color }) {
  const root = useRef<THREE.Group>(null);
  const gimbalA = useRef<THREE.Group>(null);
  const gimbalB = useRef<THREE.Group>(null);
  const orbit = useRef<THREE.Group>(null);
  const time = useRef(0);
  const metal = useMemo(() => liquidMetalMaterial(), []);
  const glass = useMemo(() => glassMaterial('#7fa6ff'), []);
  const glowAccent = useMemo(() => glowMaterial(accent, 6), [accent]);
  const glowWhite = useMemo(() => glowMaterial('#e4ecff', 2.6), []);
  const glowFaint = useMemo(() => glowMaterial(accent, 2.2, 0.55), [accent]);
  const geos = useMemo(() => ({
    core: new THREE.IcosahedronGeometry(1.25, detail > 0.6 ? 48 : detail > 0.5 ? 28 : 14),
    ring: new THREE.TorusGeometry(2.05, 0.1, detail > 0.6 ? 32 : 16, detail > 0.6 ? 180 : 96),
    ringThin: new THREE.TorusGeometry(2.05, 0.035, 12, detail > 0.6 ? 180 : 96),
    orbitA: new THREE.TorusGeometry(2.6, 0.008, 6, 256),
    orbitB: new THREE.TorusGeometry(2.95, 0.005, 6, 256),
    bead: new THREE.SphereGeometry(0.045, 16, 12),
  }), [detail]);
  useEffect(() => () => {
    Object.values(geos).forEach((g) => g.dispose());
    [metal, glass, glowAccent, glowWhite, glowFaint].forEach((m) => m.dispose());
  }, [geos, metal, glass, glowAccent, glowWhite, glowFaint]);
  useFrame((_, dt) => {
    const k = speed > 0 ? 1 : 0;
    time.current += dt * k;
    metal.uniforms.uTime.value = time.current;
    const s = speed * 4;
    if (gimbalA.current) { gimbalA.current.rotation.x += dt * s * 0.35; gimbalA.current.rotation.y += dt * s * 0.2; }
    if (gimbalB.current) { gimbalB.current.rotation.y -= dt * s * 0.28; gimbalB.current.rotation.z += dt * s * 0.16; }
    if (orbit.current) orbit.current.rotation.y += dt * s * 0.5;
    if (root.current) root.current.rotation.y += dt * speed * 0.4;
  });
  const beads = detail > 0.6 ? 3 : 2;
  return (
    <group ref={root} scale={scale}>
      <mesh geometry={geos.core} material={metal} />
      <group ref={gimbalA} rotation={[0.9, 0.2, 0]}>
        <mesh geometry={geos.ring} material={glass} />
      </group>
      <group ref={gimbalB} rotation={[-0.4, 0, 1.1]}>
        <mesh geometry={detail > 0.6 ? geos.ring : geos.ringThin} material={glass} scale={1.14} />
      </group>
      <group ref={orbit} rotation={[0.42, 0, 0.18]}>
        <mesh geometry={geos.orbitA} material={glowAccent} rotation-x={Math.PI / 2} />
        <mesh geometry={geos.orbitB} material={glowFaint} rotation-x={Math.PI / 2} />
        {Array.from({ length: beads }, (_, i) => {
          const a = (i / beads) * Math.PI * 2;
          return <mesh key={i} geometry={geos.bead} material={i ? glowWhite : glowAccent} position={[Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6]} scale={i ? 0.8 : 1.3} />;
        })}
      </group>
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
      <directionalLight position={[-4, 6, -10]} intensity={1.1} color="#9cc0ff" />
    </>
  );
}
