import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Environment } from '../lib/types';
import { accentColor, chromeMaterial, glowMaterial, portalMaterial, tick, titaniumMaterial } from '../three/materials';
import { Beams, Dust, GridFloor, KeyLights, NeoCore } from '../three/common';
import { FONT, textTexture } from '../three/textures';
import { chime } from '../lib/audio';

const RADIUS = 9;
const STEP = (Math.PI * 2) / 6;

/** One architectural portal: chrome frame, energy membrane, plinth and label. */
function Portal({ env, angle, active, onHover, onSelect, detail }: {
  env: Environment; angle: number; active: boolean; detail: number;
  onHover: (key: string | null) => void; onSelect: (env: Environment, world: THREE.Vector3) => void;
}) {
  const acc = useMemo(() => accentColor('#3d8bff'), []);
  const membrane = useMemo(() => portalMaterial(acc), [acc]);
  const frame = useMemo(() => titaniumMaterial(), []);
  const plinth = useMemo(() => chromeMaterial(0.22, '#8d94a2'), []);
  const strip = useMemo(() => glowMaterial(acc, 1.6), [acc]);
  const label = useMemo(
    () => textTexture({
      width: 768, height: 256, padding: 36, frame: false, background: '#07090d',
      lines: [
        { text: env.index, font: FONT.mono(30), color: '#3d8bff', gap: 8 },
        { text: env.title.replace(/^The /, ''), font: FONT.display(54), color: '#eef1f6' },
      ],
    }),
    [env],
  );
  useEffect(() => () => { membrane.dispose(); frame.dispose(); plinth.dispose(); strip.dispose(); label.dispose(); }, [membrane, frame, plinth, strip, label]);
  const hover = useRef(0);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    hover.current = THREE.MathUtils.damp(hover.current, active ? 1 : 0, 6, dt);
    membrane.uniforms.uHover.value = hover.current;
    strip.color.copy(acc).multiplyScalar(1.4 + hover.current * 5); // light strips flare when the portal is active
    tick([membrane], clock.elapsedTime);
    if (group.current) group.current.position.y = Math.sin(clock.elapsedTime * 0.6 + angle) * 0.08 + hover.current * 0.25;
  });
  const x = Math.sin(angle) * RADIUS;
  const z = Math.cos(angle) * RADIUS;
  const W = 2.6;
  const H = 3.8;
  const T = 0.12;
  return (
    <group position={[x, 0, z]} rotation-y={angle}>
      <group
        ref={group}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(env.key); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = ''; }}
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta < 6) onSelect(env, e.object.getWorldPosition(new THREE.Vector3())); }}
      >
        <mesh position-y={H / 2} material={membrane}>
          <planeGeometry args={[W, H]} />
        </mesh>
        {/* Frame: four chrome beams + a crown. */}
        <mesh position={[0, H + T / 2, 0]} material={frame}><boxGeometry args={[W + T * 2, T, T * 2]} /></mesh>
        <mesh position={[0, -T / 2, 0]} material={frame}><boxGeometry args={[W + T * 2, T, T * 2]} /></mesh>
        <mesh position={[-W / 2 - T / 2, H / 2, 0]} material={frame}><boxGeometry args={[T, H, T * 2]} /></mesh>
        <mesh position={[W / 2 + T / 2, H / 2, 0]} material={frame}><boxGeometry args={[T, H, T * 2]} /></mesh>
        {/* Inner light strips, set just inside the frame. */}
        <mesh position={[0, H - 0.03, 0.13]} material={strip}><boxGeometry args={[W - 0.06, 0.025, 0.02]} /></mesh>
        <mesh position={[-W / 2 + 0.03, H / 2, 0.13]} material={strip}><boxGeometry args={[0.025, H - 0.06, 0.02]} /></mesh>
        <mesh position={[W / 2 - 0.03, H / 2, 0.13]} material={strip}><boxGeometry args={[0.025, H - 0.06, 0.02]} /></mesh>
        {detail > 0.6 && <mesh position={[0, H + 0.45, 0]} material={strip} rotation-z={Math.PI / 4}><octahedronGeometry args={[0.16, 0]} /></mesh>}
      </group>
      <mesh position={[0, -0.35, 0]} material={plinth}><boxGeometry args={[W + 1, 0.5, 1.6]} /></mesh>
      <mesh position={[0, -0.34, 0.81]}>
        <planeGeometry args={[W + 0.9, (W + 0.9) / 3]} />
        <meshBasicMaterial map={label} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * THE NEXUS: six portals in a ring around a central monolith. The ring turns to
 * whichever portal is hovered or keyboard-focused in the HTML list below, so
 * mouse, touch and keyboard all drive the same scene.
 */
export function NexusScene({ portals, accent, detail, motion, focusKey, onSelect }: {
  portals: Environment[]; accent: string; detail: number; motion: boolean; focusKey: string | null;
  onSelect: (env: Environment) => void;
}) {
  const acc = useMemo(() => accentColor(accent), [accent]);
  const ring = useRef<THREE.Group>(null);
  const { camera, size, gl } = useThree();
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const active = hoverKey ?? focusKey;
  const targetRot = useRef(0);
  const dragging = useRef<{ x: number; r: number } | null>(null);
  const flying = useRef<THREE.Vector3 | null>(null);
  const mobile = size.width < 700;

  // Bring the active portal to the front.
  useEffect(() => {
    const i = portals.findIndex((p) => p.key === active);
    if (i >= 0) {
      const desired = -i * STEP;
      const cur = targetRot.current;
      targetRot.current = cur + Math.atan2(Math.sin(desired - cur), Math.cos(desired - cur));
    }
  }, [active, portals]);

  // Horizontal drag rotates the ring; vertical scrolling still works (touch-action: pan-y).
  useEffect(() => {
    const el = gl.domElement;
    const down = (e: PointerEvent) => { dragging.current = { x: e.clientX, r: targetRot.current }; };
    const move = (e: PointerEvent) => {
      if (!dragging.current) return;
      targetRot.current = dragging.current.r + ((e.clientX - dragging.current.x) / size.width) * Math.PI * 1.4;
    };
    const up = () => {
      if (!dragging.current) return;
      dragging.current = null;
      targetRot.current = Math.round(targetRot.current / STEP) * STEP;
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [gl, size.width]);

  const camBase = useMemo(() => new THREE.Vector3(0, mobile ? 3.2 : 2.6, mobile ? 21 : 17), [mobile]);

  useFrame((_, dt) => {
    if (ring.current) {
      if (motion && !active && !dragging.current && !flying.current) targetRot.current += dt * 0.05;
      ring.current.rotation.y = THREE.MathUtils.damp(ring.current.rotation.y, targetRot.current, motion ? 3 : 20, dt);
    }
    if (flying.current) {
      camera.position.lerp(flying.current, 1 - Math.exp(-dt * 3.5));
      camera.lookAt(flying.current.x, 1.8, flying.current.z - 4);
    } else {
      camera.position.lerp(camBase, 1 - Math.exp(-dt * 2));
      camera.lookAt(0, 1.4, 0);
    }
  });

  const select = (env: Environment) => {
    chime();
    const i = portals.indexOf(env);
    const desired = -i * STEP;
    targetRot.current += Math.atan2(Math.sin(desired - targetRot.current), Math.cos(desired - targetRot.current));
    if (!motion) {
      onSelect(env);
      return;
    }
    flying.current = new THREE.Vector3(0, 1.9, RADIUS + 1.2);
    window.setTimeout(() => onSelect(env), 750);
  };

  return (
    <>
      <KeyLights accent={acc} />
      <group ref={ring}>
        {portals.map((p, i) => (
          <Portal key={p.key} env={p} angle={i * STEP} active={active === p.key} detail={detail} onHover={setHoverKey} onSelect={(env) => select(env)} />
        ))}
      </group>
      <group position={[0, 1.8, 0]}>
        <NeoCore scale={0.62} detail={detail} speed={motion ? 0.15 : 0} accent={acc} />
      </group>
      <GridFloor accent={acc} y={-0.6} />
      <Beams accent={acc} positions={[[0, -0.6, 0]]} height={18} radius={3.2} intensity={0.32} />
      {detail > 0.5 && <Dust count={Math.round(400 * detail)} />}
    </>
  );
}
