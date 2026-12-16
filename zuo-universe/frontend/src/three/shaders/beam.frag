// Fake volumetric light cone: brightest where the view grazes the cone edge
// (fresnel inverted), fading with height, with drifting dust from 3D noise.
uniform float uTime;
uniform vec3 uColor;
uniform float uIntensity;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying float vY;
varying vec3 vPos;

void main(){
  float facing = abs(dot(vNormalV, vViewDir));
  float body = pow(facing, 2.2);
  float heightFade = smoothstep(0.0, 0.25, vY) * smoothstep(1.0, 0.55, vY);
  float dust = snoise(vPos * 1.6 + vec3(0.0, -uTime * 0.25, uTime * 0.1)) * 0.5 + 0.5;
  float a = body * heightFade * (0.55 + 0.45 * dust) * uIntensity;
  gl_FragColor = vec4(uColor * (0.8 + dust * 0.4), a);
}
