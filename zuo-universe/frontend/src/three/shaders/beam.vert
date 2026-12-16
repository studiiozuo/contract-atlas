varying vec3 vNormalV;
varying vec3 vViewDir;
varying float vY;
varying vec3 vPos;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewDir = normalize(-mv.xyz);
  vY = uv.y;
  vPos = position;
  gl_Position = projectionMatrix * mv;
}
