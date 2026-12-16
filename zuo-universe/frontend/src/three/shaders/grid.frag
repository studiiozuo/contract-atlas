// Architectural holographic floor: anti-aliased major/minor grid, distance fade,
// and slow accent pulses travelling outward from the origin.
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uAccent;
uniform float uFade;
varying vec3 vWorld;

float gridLine(vec2 p, float scale){
  vec2 g = abs(fract(p / scale - 0.5) - 0.5) / fwidth(p / scale);
  return 1.0 - min(min(g.x, g.y), 1.0);
}

void main(){
  vec2 p = vWorld.xz;
  float minor = gridLine(p, 1.0) * 0.35;
  float major = gridLine(p, 5.0);
  float dist = length(p);
  float fade = exp(-dist * uFade);
  float pulse = smoothstep(0.6, 0.0, abs(fract(dist * 0.08 - uTime * 0.08) - 0.5) * 6.0);
  vec3 col = uColor * (minor + major * 0.8) + uAccent * pulse * (major + minor) * 1.2;
  float a = (minor + major) * fade * 0.55 + pulse * major * fade * 0.4;
  gl_FragColor = vec4(col, a);
}
