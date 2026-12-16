// Portal membrane: layered noise flowing toward the centre, edge glow, and a
// hover state that brightens and accelerates the field.
uniform float uTime;
uniform float uHover;
uniform vec3 uColor;
uniform vec3 uAccent;
varying vec2 vUv;

void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float speed = 0.25 + uHover * 0.6;
  float n = snoise(vec3(a * 1.5, r * 3.0 - uTime * speed, uTime * 0.1));
  n += 0.5 * snoise(vec3(p * 4.0, uTime * speed));
  float rings = smoothstep(0.0, 1.0, sin(r * 22.0 - uTime * (2.0 + uHover * 4.0)) * 0.5 + 0.5) * 0.25;
  float edge = smoothstep(0.75, 1.0, max(abs(p.x), abs(p.y)));
  vec3 col = mix(uColor * 0.15, uAccent, clamp(n * 0.5 + 0.5, 0.0, 1.0) * (0.35 + uHover * 0.5));
  col += uAccent * rings * (0.4 + uHover);
  col += vec3(0.85, 0.9, 1.0) * edge * (0.25 + uHover * 0.6);
  float alpha = 0.55 + uHover * 0.3 + edge * 0.3;
  gl_FragColor = vec4(col, alpha);
}
