import noise from './noise.glsl?raw';
import particlesVert from './particles.vert?raw';
import particlesFrag from './particles.frag?raw';
import gridVert from './grid.vert?raw';
import gridFrag from './grid.frag?raw';
import beamVert from './beam.vert?raw';
import beamFrag from './beam.frag?raw';
import portalVert from './portal.vert?raw';
import portalFrag from './portal.frag?raw';
import screenFrag from './screen.frag?raw';

const withNoise = (src: string) => `${noise}\n${src}`;

export const shaders = {
  noiseLib: noise,
  particles: { vertexShader: withNoise(particlesVert), fragmentShader: particlesFrag },
  grid: { vertexShader: gridVert, fragmentShader: gridFrag },
  beam: { vertexShader: beamVert, fragmentShader: withNoise(beamFrag) },
  portal: { vertexShader: portalVert, fragmentShader: withNoise(portalFrag) },
  screen: { vertexShader: portalVert, fragmentShader: screenFrag },
};
