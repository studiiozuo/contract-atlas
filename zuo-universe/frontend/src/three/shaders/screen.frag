// Cinema screen: projected texture with scanlines, gate weave, vignette and flicker.
uniform sampler2D uMap;
uniform float uTime;
uniform float uHover;
varying vec2 vUv;

void main(){
  vec2 uv = vUv;
  uv.y += sin(uTime * 1.3) * 0.0015;
  vec3 col = texture2D(uMap, uv).rgb;
  float scan = 0.92 + 0.08 * sin(uv.y * 600.0 + uTime * 8.0);
  float vig = smoothstep(1.1, 0.35, length(vUv - 0.5) * 1.4);
  float flicker = 0.96 + 0.04 * sin(uTime * 23.0) * sin(uTime * 7.0);
  col *= scan * vig * flicker * (0.85 + uHover * 0.3);
  gl_FragColor = vec4(col, 1.0);
}
