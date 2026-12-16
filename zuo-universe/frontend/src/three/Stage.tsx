import { Canvas, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Quality } from '../lib/types';
import { tierSettings } from '../lib/device';

/** Procedural studio reflections (no HDR download). */
function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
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
}

/**
 * Shared canvas: adaptive resolution, offscreen suspension, GPU memory release,
 * context-loss fallback. Every scene in the theme renders inside one of these.
 */
export function Stage({ tier, children, camera, observe, fog = [12, 40], label, onContextLost, always }: StageProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const settings = tierSettings(tier);
  const [dpr, setDpr] = useState(settings.dpr[1]);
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
    () => ({ antialias: settings.antialias, alpha: true, powerPreference: 'high-performance' as const, stencil: false }),
    [settings.antialias],
  );

  const frameloop = visible && pageVisible ? 'always' : 'never';

  return (
    <div ref={wrap} className="zuo-scene-canvas" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      {mounted && (
        <Canvas
          dpr={[settings.dpr[0], dpr]}
          gl={gl}
          frameloop={frameloop}
          camera={{ position: camera?.position ?? [0, 1.5, 10], fov: camera?.fov ?? 42, near: 0.1, far: 200 }}
          onCreated={({ gl: renderer, scene }) => {
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.05;
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            scene.fog = new THREE.Fog('#050608', fog[0], fog[1]);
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
            onFallback={() => setDpr(settings.dpr[0])}
          />
          <StudioEnvironment />
          <Suspense fallback={null}>{children}</Suspense>
        </Canvas>
      )}
    </div>
  );
}
