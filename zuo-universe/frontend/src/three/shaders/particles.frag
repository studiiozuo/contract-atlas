uniform vec3 uColor;
uniform vec3 uAccent;
varying float vAlpha;
varying float vGlow;

void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float core = smoothstep(0.5, 0.0, d);
  float hot = smoothstep(0.18, 0.0, d);
  vec3 col = mix(uColor, uAccent, vGlow * 0.8) + hot * 0.35;
  gl_FragColor = vec4(col, core * vAlpha);
}
