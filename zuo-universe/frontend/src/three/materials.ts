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

/*
 * Material quality. Stage sets this from the device tier before any scene mounts, so
 * phones get cheap approximations and capable GPUs get the full physical model
 * (thin-film iridescence, anisotropic metal, refractive glass with dispersion).
 */
let rich = true;
export function setMaterialQuality(tier: string): void {
  rich = tier === 'high' || tier === 'medium';
}
export const richMaterials = (): boolean => rich;

/** Polished liquid chrome with a faint thin-film (oil-slick) sheen at grazing angles. */
export function chromeMaterial(roughness = 0.12, color = '#dfe3ea'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color, metalness: 1, roughness, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.35,
    ...(rich ? { iridescence: 0.35, iridescenceIOR: 1.45, iridescenceThicknessMinimum: 220, iridescenceThicknessMaximum: 520 } : {}),
  });
}

/** Brushed (anisotropic) titanium: highlights stretch along the grain like machined metal. */
export function titaniumMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#9aa1ae', metalness: 1, roughness: 0.34, envMapIntensity: 1.1,
    ...(rich ? { anisotropy: 0.85, anisotropyRotation: Math.PI / 2, clearcoat: 0.25, clearcoatRoughness: 0.2 } : {}),
  });
}

/**
 * Architectural glass. Rich tier: real refraction (transmission pass) with chromatic
 * dispersion and tinted absorption. Low tier: the old cheap translucent sheet.
 */
export function glassMaterial(tint = '#9fb6d6'): THREE.MeshPhysicalMaterial {
  if (!rich) {
    return new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.18, clearcoat: 1, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false });
  }
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff', metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.35, ior: 1.5,
    dispersion: 2.5, attenuationColor: new THREE.Color(tint), attenuationDistance: 2.4,
    clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1, envMapIntensity: 1.4,
  });
}

/**
 * Self-lit HDR colour. Values above 1.0 survive into the half-float buffer and are what
 * the bloom pass picks up, so only things that are meant to glow do.
 */
export function glowMaterial(color: THREE.ColorRepresentation, intensity = 3, opacity = 1): THREE.MeshBasicMaterial {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
}

/**
 * Liquid metal (for sphere geometry): a physical chrome surface whose vertices are pushed along their normals by
 * animated 3D simplex noise on the GPU. Normals are rebuilt per vertex from two displaced
 * tangent neighbours, so reflections ripple correctly with the surface.
 */
export function liquidMetalMaterial(color = '#e6e9ef'): THREE.MeshPhysicalMaterial & { uniforms: { uTime: { value: number }; uAmp: { value: number } } } {
  const m = chromeMaterial(0.05, color) as THREE.MeshPhysicalMaterial & { uniforms: { uTime: { value: number }; uAmp: { value: number } } };
  if (rich) Object.assign(m, { iridescence: 0.6, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 640 });
  m.uniforms = { uTime: { value: 0 }, uAmp: { value: 0.16 } };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = m.uniforms.uTime;
    shader.uniforms.uAmp = m.uniforms.uAmp;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uTime; uniform float uAmp;
${shaders.noiseLib}
float zuoDisp(vec3 p){ return uAmp * (snoise(p * 0.75 + vec3(0.0, uTime * 0.22, uTime * 0.12)) + 0.22 * snoise(p * 1.6 - uTime * 0.15)); }
vec3 zuoMove(vec3 p){ vec3 n = normalize(p); return p + n * zuoDisp(n * 1.3); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
{
  vec3 t = normalize(abs(objectNormal.y) < 0.99 ? cross(objectNormal, vec3(0.0, 1.0, 0.0)) : cross(objectNormal, vec3(1.0, 0.0, 0.0)));
  vec3 b = normalize(cross(objectNormal, t));
  float e = 0.012;
  float r = length(position);
  vec3 p0 = zuoMove(position);
  vec3 p1 = zuoMove(position + t * e * r);
  vec3 p2 = zuoMove(position + b * e * r);
  objectNormal = normalize(cross(p1 - p0, p2 - p0));
}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = zuoMove(position);');
  };
  m.customProgramCacheKey = () => 'zuo-liquid-metal';
  return m;
}

/** Advance `uTime` on any number of shader materials. */
export function tick(materials: (THREE.ShaderMaterial | null | undefined)[], t: number): void {
  for (const m of materials) if (m && m.uniforms.uTime) m.uniforms.uTime.value = t;
}
