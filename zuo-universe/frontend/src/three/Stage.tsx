import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { Quality } from '../lib/types';
import { tierSettings } from '../lib/device';
import { setMaterialQuality } from './materials';

const Effects = lazy(() => import('./Effects'));
const EffectsHigh = lazy(() => import('./EffectsHigh'));

/**
 * Procedural studio light rig (no HDR download): a key softbox overhead, two tall strip
 * lights, a cool ring and a warm kicker, baked once into the environment map. This is what
 * gives the metal and glass their product-photography reflections.
 */
function StudioEnvironment({ tier }: { tier: Quality }) {
  return (
    <Environment resolution={tier === 'high' ? 512 : 256} frames={1} background={false}>
      <color attach="background" args={['#030406']} />
      <Lightformer form="rect" intensity={3.2} color="#f1f4fa" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
      <Lightformer form="rect" intensity={2.4} color="#e8eef8" position={[-6, 1.5, 1]} rotation-y={Math.PI / 2} scale={[0.8, 9, 1]} />
      <Lightformer form="rect" intensity={1.8} color="#e8eef8" position={[6, 1.5, -1]} rotation-y={-Math.PI / 2} scale={[0.6, 9, 1]} />
      <Lightformer form="ring" intensity={4} color="#4d8dff" position={[2, 1, -7]} scale={3.2} />
      <Lightformer form="rect" intensity={1.2} color="#ffd9b0" position={[0, -3, 6]} rotation-x={-Math.PI / 3} scale={[6, 1, 1]} />
      <Lightformer form="circle" intensity={1.5} color="#9fc0ff" position={[-3, 4, -6]} scale={1.6} />
      {/* Broad, dim wrap-around panels: give polished metal a readable body, not just hot spots. */}
      {[-5, 0, 5].map((x) => (
        <Lightformer key={x} form="rect" intensity={0.9} color="#d3dcec" position={[x, 0.5, 8]} scale={[2.2, 5, 1]} />
      ))}
      <Lightformer form="rect" intensity={0.4} color="#7f97c4" position={[0, 0.5, -9]} rotation-y={Math.PI} scale={[16, 3, 1]} />
    </Environment>
  );
}

export interface StageProps {
  tier: Quality;
  children: ReactNode;
  camera?: { position: [number, number, number]; fov?: number };
  /** Root element whose visibility drives rendering. Defaults to the canvas wrapper. */
  observe?: HTMLElement | null;
  fog?: [number, number];
  label?: string;
  onContextLost?: () => void;
  /** Keep rendering even when offscreen (e.g. fixed intro overlay). */
  always?: boolean;
  /** Scene background; matches the page behind it. */
  background?: string;
}

/**
 * Shared canvas: adaptive resolution, offscreen suspension, GPU memory release,
 * context-loss fallback. Every scene in the theme renders inside one of these.
 */
export function Stage({ tier, children, camera, observe, fog = [12, 40], label, onContextLost, always, background = '#050608' }: StageProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const settings = tierSettings(tier);
  setMaterialQuality(tier);
  const [dpr, setDpr] = useState(settings.dpr[1]);
  // Post-processing is the first thing shed if the device can't keep up (see PerformanceMonitor).
  const [effects, setEffects] = useState(tier !== 'low');
  const [visible, setVisible] = useState(true);
  const [pageVisible, setPageVisible] = useState(!document.hidden);
  const [mounted, setMounted] = useState(true);
  const offTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const target = observe ?? wrap.current;
    if (!target || always) return;
    const io = new IntersectionObserver(([e]) => {
      setVisible(e.isIntersecting);
      window.clearTimeout(offTimer.current);
      if (e.isIntersecting) setMounted(true);
      // Far offscreen for a while: drop the WebGL context to free GPU memory.
      else offTimer.current = window.setTimeout(() => setMounted(false), 15000);
    }, { rootMargin: '120px 0px' });
    io.observe(target);
    return () => { io.disconnect(); window.clearTimeout(offTimer.current); };
  }, [observe, always]);

  useEffect(() => {
    const onVis = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const gl = useMemo(
    // Opaque canvas: refraction (transmission) and the HDR composer both need a real
    // background behind the glass; a transparent canvas leaves them sampling nothing.
    () => ({ antialias: settings.antialias, alpha: false, powerPreference: 'high-performance' as const, stencil: false }),
    [settings.antialias],
  );

  const frameloop = visible && pageVisible ? 'always' : 'never';

  return (
    <div ref={wrap} className="zuo-scene-canvas" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      {mounted && (
        <Canvas
          dpr={[settings.dpr[0], dpr]}
          gl={gl}
          shadows={false}
          frameloop={frameloop}
          camera={{ position: camera?.position ?? [0, 1.5, 10], fov: camera?.fov ?? 42, near: 0.1, far: 200 }}
          onCreated={({ gl: renderer, scene }) => {
            renderer.toneMapping = THREE.AgXToneMapping;
            renderer.toneMappingExposure = 1.15;
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            scene.background = new THREE.Color(background);
            scene.fog = new THREE.Fog(background, fog[0], fog[1]);
            renderer.domElement.addEventListener('webglcontextlost', (ev) => {
              ev.preventDefault();
              onContextLost?.();
            });
          }}
        >
          <PerformanceMonitor
            onDecline={() => setDpr((d) => Math.max(settings.dpr[0], d - 0.25))}
            onIncline={() => setDpr((d) => Math.min(settings.dpr[1], d + 0.25))}
            flipflops={3}
            onFallback={() => { setDpr(settings.dpr[0]); setEffects(false); }}
          />
          <Suspense fallback={null}>
            <StudioEnvironment tier={tier} />
            {children}
          </Suspense>
          {effects && <Suspense fallback={null}>{tier === 'high' ? <EffectsHigh /> : <Effects tier={tier} />}</Suspense>}
        </Canvas>
      )}
    </div>
  );
}
