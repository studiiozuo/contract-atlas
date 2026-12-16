// Convergence particles: each point travels from a scattered start to a target
// on the monogram/structure, with a staggered delay and a curl-ish noise swirl.
uniform float uTime;
uniform float uProgress;   // 0 = scattered, 1 = assembled
uniform float uDisperse;   // 0..1 blows particles past the camera (fly-through)
uniform float uSize;
uniform float uPixelRatio;
attribute vec3 aStart;
attribute vec3 aTarget;
attribute vec3 aRand;      // x: delay, y: size, z: phase
varying float vAlpha;
varying float vGlow;

float easeInOut(float t){ return t < 0.5 ? 4.0*t*t*t : 1.0 - pow(-2.0*t + 2.0, 3.0) / 2.0; }

void main(){
  float local = clamp((uProgress - aRand.x * 0.45) / 0.55, 0.0, 1.0);
  float e = easeInOut(local);
  vec3 swirl = vec3(
    snoise(aStart * 0.35 + uTime * 0.15),
    snoise(aStart * 0.35 + 17.0 + uTime * 0.15),
    snoise(aStart * 0.35 + 31.0 + uTime * 0.15)
  );
  vec3 pos = mix(aStart + swirl * 1.2, aTarget, e);
  // Idle shimmer once assembled.
  pos += swirl * 0.025 * e;
  // Fly-through: push outward and toward the camera.
  pos += normalize(aTarget + vec3(0.001)) * uDisperse * (4.0 + aRand.z * 6.0);
  pos.z += uDisperse * 8.0;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.6 + aRand.y) * uPixelRatio * (8.0 / -mv.z);
  vAlpha = (0.35 + 0.65 * e) * (1.0 - uDisperse * 0.85);
  vGlow = smoothstep(0.85, 1.0, sin(uTime * 2.0 + aRand.z * 40.0) * 0.5 + 0.5);
}
