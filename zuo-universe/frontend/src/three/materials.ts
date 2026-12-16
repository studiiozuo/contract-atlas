import * as THREE from 'three';
import { shaders } from './shaders';

export const COLORS = {
  obsidian: new THREE.Color('#050608'),
  titanium: new THREE.Color('#c3c8d2'),
  steel: new THREE.Color('#8c93a1'),
  white: new THREE.Color('#eef1f6'),
};

export function accentColor(hex: string): THREE.Color {
  return new THREE.Color(/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#3d8bff');
}

export function gridMaterial(accent: THREE.Color, fade = 0.06): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...shaders.grid,
    uniforms: { uTime: { value: 0 }, uColor: { value: COLORS.steel.clone() }, uAccent: { value: accent }, uFade: { value: fade } },
    transparent: true,
    depthWrite: false,
    extensions: { derivatives: true } as never,
  });
}

export function beamMaterial(color: THREE.Color, intensity = 0.5): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...shaders.beam,
    uniforms: { uTime: { value: 0 }, uColor: { value: color }, uIntensity: { value: intensity } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

export function portalMaterial(accent: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...shaders.portal,
    uniforms: { uTime: { value: 0 }, uHover: { value: 0 }, uColor: { value: COLORS.titanium.clone() }, uAccent: { value: accent } },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

export function screenMaterial(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...shaders.screen,
    uniforms: { uTime: { value: 0 }, uHover: { value: 0 }, uMap: { value: map } },
  });
}

export function particleMaterial(color: THREE.Color, accent: THREE.Color, size: number, pixelRatio: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    ...shaders.particles,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uDisperse: { value: 0 },
      uSize: { value: size },
      uPixelRatio: { value: pixelRatio },
      uColor: { value: color },
      uAccent: { value: accent },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Liquid chrome / brushed titanium via physically based metal + room environment. */
export function chromeMaterial(roughness = 0.12, color = '#dfe3ea'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 });
}

export function titaniumMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: '#9aa1ae', metalness: 0.9, roughness: 0.38, envMapIntensity: 0.9 });
}

/** Architectural glass (no transmission pass, so it stays cheap on phones). */
export function glassMaterial(tint = '#9fb6d6'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.18, clearcoat: 1, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false });
}

/** Advance `uTime` on any number of shader materials. */
export function tick(materials: (THREE.ShaderMaterial | null | undefined)[], t: number): void {
  for (const m of materials) if (m && m.uniforms.uTime) m.uniforms.uTime.value = t;
}
