import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{B as t,C as n,D as r,E as i,P as a,V as o,a as s,b as c,d as l,g as u,h as d,i as f,j as p,k as m,m as h,o as g,p as _,s as v,t as y,u as b,y as x,z as S}from"./r3f-BiGsvCwV.js";import{r as C}from"./main-BfZc9nAt.js";import{n as w,t as T}from"./three-DAAVvjfg.js";var E=e(o(),1),D=t();function O(){let{gl:e,scene:t}=g();return(0,E.useEffect)(()=>{let n=new v(e),r=n.fromScene(new w,.04).texture;return t.environment=r,()=>{t.environment=null,r.dispose(),n.dispose()}},[e,t]),null}function ee({tier:e,children:t,camera:n,observe:r,fog:i=[12,40],label:a,onContextLost:o,always:s}){let c=(0,E.useRef)(null),l=C(e),[u,d]=(0,E.useState)(l.dpr[1]),[p,m]=(0,E.useState)(!0),[h,g]=(0,E.useState)(!document.hidden),[_,v]=(0,E.useState)(!0),b=(0,E.useRef)(void 0);(0,E.useEffect)(()=>{let e=r??c.current;if(!e||s)return;let t=new IntersectionObserver(([e])=>{m(e.isIntersecting),window.clearTimeout(b.current),e.isIntersecting?v(!0):b.current=window.setTimeout(()=>v(!1),15e3)},{rootMargin:`120px 0px`});return t.observe(e),()=>{t.disconnect(),window.clearTimeout(b.current)}},[r,s]),(0,E.useEffect)(()=>{let e=()=>g(!document.hidden);return document.addEventListener(`visibilitychange`,e),()=>document.removeEventListener(`visibilitychange`,e)},[]);let S=(0,E.useMemo)(()=>({antialias:l.antialias,alpha:!0,powerPreference:`high-performance`,stencil:!1}),[l.antialias]),w=p&&h?`always`:`never`;return(0,D.jsx)(`div`,{ref:c,className:`zuo-scene-canvas`,"aria-hidden":!a||void 0,role:a?`img`:void 0,"aria-label":a,children:_&&(0,D.jsxs)(f,{dpr:[l.dpr[0],u],gl:S,frameloop:w,camera:{position:n?.position??[0,1.5,10],fov:n?.fov??42,near:.1,far:200},onCreated:({gl:e,scene:t})=>{e.toneMapping=4,e.toneMappingExposure=1.05,e.outputColorSpace=`srgb`,t.fog=new x(`#050608`,i[0],i[1]),e.domElement.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),o?.()})},children:[(0,D.jsx)(y,{onDecline:()=>d(e=>Math.max(l.dpr[0],e-.25)),onIncline:()=>d(e=>Math.min(l.dpr[1],e+.25)),flipflops:3,onFallback:()=>d(l.dpr[0])}),(0,D.jsx)(O,{}),(0,D.jsx)(E.Suspense,{fallback:null,children:t})]})})}function k(e){let t=document.createElement(`canvas`);t.width=512,t.height=200;let n=t.getContext(`2d`,{willReadFrequently:!0});n.fillStyle=`#fff`,n.textAlign=`center`,n.textBaseline=`middle`,n.font=`700 150px Unbounded, "Arial Black", sans-serif`,n.fillText(`ZUO`,256,106);let r=n.getImageData(0,0,512,200).data,i=[];for(let e=0;e<200;e+=2)for(let t=0;t<512;t+=2)r[(e*512+t)*4+3]>128&&i.push(t,e);let a=new Float32Array(e*3),o=Math.floor(e*.72),s=7.2/512;for(let e=0;e<o;e++){let t=Math.floor(Math.random()*(i.length/2))*2;a[e*3]=(i[t]-256)*s+(Math.random()-.5)*.02,a[e*3+1]=-(i[t+1]-100)*s+(Math.random()-.5)*.02,a[e*3+2]=(Math.random()-.5)*.35}let c=4.6;for(let t=o;t<e;t++){let e=Math.floor(Math.random()*6),n=Math.random(),r=e/6*Math.PI*2+Math.PI/2,i=(e+1)/6*Math.PI*2+Math.PI/2,o=Math.random()<.5?1:.86;a[t*3]=(Math.cos(r)*(1-n)+Math.cos(i)*n)*c*o,a[t*3+1]=(Math.sin(r)*(1-n)+Math.sin(i)*n)*c*o,a[t*3+2]=o===1?-.3:.3}return a}function A(e,t=14){let n=new Float32Array(e*3);for(let r=0;r<e;r++){let e=Math.random(),i=Math.random(),a=2*Math.PI*e,o=Math.acos(2*i-1),s=t*(.35+Math.cbrt(Math.random())*.65);n[r*3]=s*Math.sin(o)*Math.cos(a),n[r*3+1]=s*Math.sin(o)*Math.sin(a),n[r*3+2]=s*Math.cos(o)}return n}var j=`// Simplex 3D noise — Ian McEwan, Ashima Arts (MIT). https://github.com/ashima/webgl-noise
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`,M=`// Convergence particles: each point travels from a scattered start to a target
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
`,N=`uniform vec3 uColor;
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
`,P=`varying vec3 vWorld;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,F=`// Architectural holographic floor: anti-aliased major/minor grid, distance fade,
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
`,I=`varying vec3 vNormalV;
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
`,L=`// Fake volumetric light cone: brightest where the view grazes the cone edge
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
`,R=`varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`,z=`// Portal membrane: layered noise flowing toward the centre, edge glow, and a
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
`,B=`// Cinema screen: projected texture with scanlines, gate weave, vignette and flicker.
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
`,V=e=>`${j}
${e}`,H={particles:{vertexShader:V(M),fragmentShader:N},grid:{vertexShader:P,fragmentShader:F},beam:{vertexShader:I,fragmentShader:V(L)},portal:{vertexShader:R,fragmentShader:V(z)},screen:{vertexShader:R,fragmentShader:B}},U={obsidian:new _(`#050608`),titanium:new _(`#c3c8d2`),steel:new _(`#8c93a1`),white:new _(`#eef1f6`)};function W(e){return new _(/^#[0-9a-f]{6}$/i.test(e)?e:`#3d8bff`)}function G(e,t=.06){return new a({...H.grid,uniforms:{uTime:{value:0},uColor:{value:U.steel.clone()},uAccent:{value:e},uFade:{value:t}},transparent:!0,depthWrite:!1,extensions:{derivatives:!0}})}function K(e,t=.5){return new a({...H.beam,uniforms:{uTime:{value:0},uColor:{value:e},uIntensity:{value:t}},transparent:!0,depthWrite:!1,side:2,blending:2})}function q(e){return new a({...H.portal,uniforms:{uTime:{value:0},uHover:{value:0},uColor:{value:U.titanium.clone()},uAccent:{value:e}},transparent:!0,side:2,depthWrite:!1})}function J(e){return new a({...H.screen,uniforms:{uTime:{value:0},uHover:{value:0},uMap:{value:e}}})}function Y(e,t,n,r){return new a({...H.particles,uniforms:{uTime:{value:0},uProgress:{value:0},uDisperse:{value:0},uSize:{value:n},uPixelRatio:{value:r},uColor:{value:e},uAccent:{value:t}},transparent:!0,depthWrite:!1,blending:2})}function X(e=.12,t=`#dfe3ea`){return new i({color:t,metalness:1,roughness:e,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.2})}function Z(){return new r({color:`#9aa1ae`,metalness:.9,roughness:.38,envMapIntensity:.9})}function Q(e=`#9fb6d6`){return new i({color:e,metalness:.1,roughness:.05,transparent:!0,opacity:.18,clearcoat:1,envMapIntensity:1.5,side:2,depthWrite:!1})}function $(e,t){for(let n of e)n&&n.uniforms.uTime&&(n.uniforms.uTime.value=t)}function te({accent:e,y:t=-2,size:n=120,fade:r=.06}){let i=(0,E.useMemo)(()=>G(e,r),[e,r]);return s(({clock:e})=>$([i],e.elapsedTime)),(0,E.useEffect)(()=>()=>i.dispose(),[i]),(0,D.jsx)(`mesh`,{"rotation-x":-Math.PI/2,"position-y":t,material:i,children:(0,D.jsx)(`planeGeometry`,{args:[n,n,1,1]})})}function ne({accent:e,positions:t,height:n=14,radius:r=2.2,intensity:i=.35}){let a=(0,E.useMemo)(()=>t.map((t,n)=>K(n%2?U.titanium.clone():e,i*(n%2?.6:1))),[t,e,i]);return s(({clock:e})=>$(a,e.elapsedTime)),(0,E.useEffect)(()=>()=>a.forEach(e=>e.dispose()),[a]),(0,D.jsx)(`group`,{children:t.map((e,t)=>(0,D.jsx)(`mesh`,{position:[e[0],e[1]+n/2,e[2]],material:a[t],children:(0,D.jsx)(`cylinderGeometry`,{args:[.15,r,n,32,1,!0]})},t))})}function re({count:e=400,spread:t=30,color:n=`#c3c8d2`}){let r=(0,E.useRef)(null),i=(0,E.useMemo)(()=>{let n=new l,r=new Float32Array(e*3);for(let n=0;n<e;n++)r[n*3]=(Math.random()-.5)*t,r[n*3+1]=Math.random()*t*.4-2,r[n*3+2]=(Math.random()-.5)*t;return n.setAttribute(`position`,new b(r,3)),n},[e,t]);return(0,E.useEffect)(()=>()=>i.dispose(),[i]),s((e,t)=>{r.current&&(r.current.rotation.y+=t*.01)}),(0,D.jsx)(`points`,{ref:r,geometry:i,children:(0,D.jsx)(`pointsMaterial`,{size:.035,color:n,transparent:!0,opacity:.55,depthWrite:!1,sizeAttenuation:!0})})}function ie({scale:e=1,detail:t=1,speed:r=.12}){let i=(0,E.useRef)(null),a=(0,E.useMemo)(()=>X(.08),[]),o=(0,E.useMemo)(()=>[new c(2.6,0),new m(1.9,0),new d(3.3,0)].map(e=>{let t=new u(e);return e.dispose(),t}),[]),l=(0,E.useMemo)(()=>{let e=[];o.forEach((r,i)=>{if(i===2&&t<.6)return;let a=r.getAttribute(`position`);for(let r=0;r<a.count;r+=2){let o=new S().fromBufferAttribute(a,r),s=new S().fromBufferAttribute(a,r+1),c=o.distanceTo(s),l=new h(.03+i*.005,.03+i*.005,c,t>.6?8:5);l.translate(0,c/2,0);let u=new p().setFromUnitVectors(new S(0,1,0),s.clone().sub(o).normalize());l.applyMatrix4(new n().compose(o,u,new S(1,1,1))),e.push(l)}});let r=T(e);return e.forEach(e=>e.dispose()),r},[o,t]);return(0,E.useEffect)(()=>()=>{o.forEach(e=>e.dispose()),l.dispose(),a.dispose()},[o,l,a]),s((e,t)=>{i.current&&(i.current.rotation.y+=t*r,i.current.rotation.x+=t*r*.35)}),(0,D.jsx)(`group`,{ref:i,scale:e,children:(0,D.jsx)(`mesh`,{geometry:l,material:a})})}function ae({strength:e=.6,target:t=[0,0,0],enabled:n=!0}){let{camera:r,pointer:i}=g(),a=(0,E.useMemo)(()=>r.position.clone(),[r]),[o,c,l]=t,u=(0,E.useMemo)(()=>new S(o,c,l),[o,c,l]);return(0,E.useEffect)(()=>{r.lookAt(u)},[r,u]),s(()=>{n&&(r.position.x+=(a.x+i.x*e-r.position.x)*.04,r.position.y+=(a.y+i.y*e*.5-r.position.y)*.04,r.lookAt(u))}),null}function oe({accent:e}){return(0,D.jsxs)(D.Fragment,{children:[(0,D.jsx)(`ambientLight`,{intensity:.15}),(0,D.jsx)(`directionalLight`,{position:[6,10,6],intensity:1.4,color:`#e9eef7`}),(0,D.jsx)(`pointLight`,{position:[-6,3,4],intensity:30,distance:30,color:e}),(0,D.jsx)(`pointLight`,{position:[6,-2,-6],intensity:14,distance:30,color:`#9aa1ae`})]})}export{A as _,oe as a,W as c,Y as d,q as f,k as g,Z as h,te as i,X as l,$ as m,ie as n,ae as o,J as p,re as r,U as s,ne as t,Q as u,ee as v};