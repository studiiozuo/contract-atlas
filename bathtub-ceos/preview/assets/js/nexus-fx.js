import*as s from"three";var h=class{constructor(t,o={}){this.canvas=t;this.scene=new s.Scene;this.components=[];this.pointer=new s.Vector2;this.ease=new s.Vector2;this.raf=0;this.visible=!1;this.last=0;this.time=0;this.onVis=()=>this.loop();this.onMove=t=>{this.pointer.set(t.clientX/innerWidth*2-1,-(t.clientY/innerHeight)*2+1)};this.frame=t=>{let o=Math.min(.05,(t-this.last)/1e3);this.last=t,this.time+=o,this.ease.lerp(this.pointer,.04),this.camera.position.x=this.ease.x*.35,this.camera.position.y=this.ease.y*.2,this.camera.lookAt(0,0,0);for(let n of this.components)n.update(this.time,o,this.ease);this.renderer.render(this.scene,this.camera),this.raf=requestAnimationFrame(this.frame)};this.renderer=new s.WebGLRenderer({canvas:t,alpha:!0,antialias:!1,powerPreference:"high-performance"}),this.renderer.setPixelRatio(Math.min(o.maxDpr??1.5,window.devicePixelRatio||1)),this.renderer.setClearColor(0,0),this.camera=new s.PerspectiveCamera(o.fov??45,1,.1,100),this.camera.position.set(0,0,10),this.resize(),this.ro=new ResizeObserver(()=>this.resize()),this.ro.observe(t),this.io=new IntersectionObserver(([n])=>{this.visible=n.isIntersecting,this.loop()},{rootMargin:"80px"}),this.io.observe(t),document.addEventListener("visibilitychange",this.onVis),window.addEventListener("pointermove",this.onMove,{passive:!0})}add(t){return this.components.push(t),this.scene.add(t.object),this}resize(){let t=this.canvas.clientWidth||1,o=this.canvas.clientHeight||1;this.renderer.setSize(t,o,!1),this.camera.aspect=t/o,this.camera.updateProjectionMatrix()}loop(){let t=this.visible&&!document.hidden;t&&!this.raf&&(this.last=performance.now(),this.raf=requestAnimationFrame(this.frame)),!t&&this.raf&&(cancelAnimationFrame(this.raf),this.raf=0)}dispose(){cancelAnimationFrame(this.raf),this.raf=0,this.io?.disconnect(),this.ro?.disconnect(),document.removeEventListener("visibilitychange",this.onVis),window.removeEventListener("pointermove",this.onMove);for(let t of this.components)t.dispose();this.renderer.dispose()}},R=`
vec3 hash3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0; }
float noise(vec3 p){ vec3 i = floor(p), f = fract(p); vec3 u = f*f*(3.0-2.0*f);
  return mix(mix(mix(dot(hash3(i), f), dot(hash3(i+vec3(1,0,0)), f-vec3(1,0,0)), u.x),
                 mix(dot(hash3(i+vec3(0,1,0)), f-vec3(0,1,0)), dot(hash3(i+vec3(1,1,0)), f-vec3(1,1,0)), u.x), u.y),
             mix(mix(dot(hash3(i+vec3(0,0,1)), f-vec3(0,0,1)), dot(hash3(i+vec3(1,0,1)), f-vec3(1,0,1)), u.x),
                 mix(dot(hash3(i+vec3(0,1,1)), f-vec3(0,1,1)), dot(hash3(i+vec3(1,1,1)), f-vec3(1,1,1)), u.x), u.y), u.z); }
vec3 curl(vec3 p){ float e = .1;
  vec3 dx = vec3(e,0,0), dy = vec3(0,e,0), dz = vec3(0,0,e);
  float x = noise(p+dy) - noise(p-dy) - noise(p+dz) + noise(p-dz);
  float y = noise(p+dz) - noise(p-dz) - noise(p+dx) + noise(p-dx);
  float z = noise(p+dx) - noise(p-dx) - noise(p+dy) + noise(p-dy);
  return vec3(x, y, z) / (2.0 * e); }
`;import*as e from"three";var b=new e.Color("#FF7A45"),H=new e.Color("#E7B65E"),C=new e.Color("#4FE0BD"),E=class{constructor(t,o={}){this.name=t;let n=o.count??2600,a=new Float32Array(n*4);for(let d=0;d<n;d++)a.set([Math.random(),Math.random(),Math.random(),Math.random()],d*4);let r=new e.BufferGeometry;r.setAttribute("position",new e.BufferAttribute(new Float32Array(n*3),3)),r.setAttribute("seed",new e.BufferAttribute(a,4)),r.boundingSphere=new e.Sphere(new e.Vector3,50),this.mat=new e.ShaderMaterial({transparent:!0,depthWrite:!1,blending:e.AdditiveBlending,uniforms:{uTime:{value:0},uColor:{value:o.color??b},uCyan:{value:C},uCenter:{value:o.center??new e.Vector3},uSpread:{value:o.spread??new e.Vector3(3,4,2)},uSpeed:{value:o.speed??.12},uSize:{value:(o.size??2.2)*Math.min(2,devicePixelRatio||1)}},vertexShader:`
        ${R}
        attribute vec4 seed; uniform float uTime, uSpeed, uSize; uniform vec3 uCenter, uSpread;
        varying float vA; varying float vHot;
        void main(){
          float life = fract(seed.w + uTime * uSpeed * (.6 + seed.z * .8));
          vec3 p = (seed.xyz * 2.0 - 1.0) * uSpread;
          p += curl(p * .35 + vec3(0.0, uTime * .05, seed.w * 4.0)) * life * 1.6;
          p.y += life * uSpread.y * .6;
          vec4 mv = modelViewMatrix * vec4(p + uCenter, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = smoothstep(0.0, .15, life) * (1.0 - smoothstep(.7, 1.0, life));
          vHot = step(.985, seed.x);
          gl_PointSize = uSize * (1.0 + vHot * 1.5) * (10.0 / -mv.z);
        }`,fragmentShader:`
        uniform vec3 uColor, uCyan; varying float vA; varying float vHot;
        void main(){
          vec2 c = gl_PointCoord - .5; float d = dot(c, c); if (d > .25) discard;
          float k = smoothstep(.25, .0, d);
          gl_FragColor = vec4(mix(uColor, uCyan, vHot * .7), k * vA * .55);
        }`}),this.object=new e.Points(r,this.mat)}update(t){this.mat.uniforms.uTime.value=t}dispose(){this.object.geometry.dispose(),this.mat.dispose()}},M=(i={})=>new E("CrimsonEnergyField",{color:b,center:new e.Vector3(-4.2,-.6,0),...i}),A=(i={})=>new E("BlueEnergyField",{color:H,center:new e.Vector3(4.2,-.6,0),...i}),x=class{constructor(t=26,o=new e.Vector3(9,6,3)){this.name="QuantumBubbles";let n=new e.IcosahedronGeometry(1,3),a=new Float32Array(t*4);for(let r=0;r<t;r++)a.set([Math.random(),Math.random(),Math.random(),Math.random()],r*4);n.setAttribute("seed",new e.InstancedBufferAttribute(a,4)),this.mat=new e.ShaderMaterial({transparent:!0,depthWrite:!1,uniforms:{uTime:{value:0},uArea:{value:o},uL:{value:b},uR:{value:H},uC:{value:C}},vertexShader:`
        attribute vec4 seed; uniform float uTime; uniform vec3 uArea;
        varying vec3 vN; varying vec3 vV; varying float vX; varying float vA;
        void main(){
          float r = mix(.08, .32, seed.z * seed.z);
          float life = fract(seed.w + uTime * (.025 + seed.y * .02));
          vec3 c = vec3((seed.x - .5) * uArea.x, (life - .5) * uArea.y, (seed.y - .5) * uArea.z);
          c.x += sin(uTime * .4 + seed.w * 6.28) * .25;
          vec4 wp = modelMatrix * vec4(position * r + c, 1.0);
          vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
          vX = clamp(c.x / uArea.x + .5, 0.0, 1.0);
          vA = smoothstep(0.0, .12, life) * (1.0 - smoothstep(.85, 1.0, life));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,fragmentShader:`
        uniform vec3 uL, uR, uC; varying vec3 vN; varying vec3 vV; varying float vX; varying float vA;
        void main(){
          float f = pow(1.0 - abs(dot(vN, vV)), 2.4);
          vec3 rim = mix(uL, uR, vX);
          vec3 film = mix(rim, uC, smoothstep(.4, 1.0, f) * .5);   // thin-film hint, not rainbow
          float spec = pow(max(dot(reflect(-vV, vN), normalize(vec3(-.3, .8, .5))), 0.0), 40.0);
          gl_FragColor = vec4(film * f + spec * .8, (f * .55 + spec * .6) * vA);
        }`}),this.object=new e.InstancedMesh(n,this.mat,t);for(let r=0;r<t;r++)this.object.setMatrixAt(r,new e.Matrix4);this.object.frustumCulled=!1}update(t){this.mat.uniforms.uTime.value=t}dispose(){this.object.geometry.dispose(),this.mat.dispose()}},y=class{constructor(t,o){this.name="EnergyNetwork";this.object=new e.Group;let n=[],a=[],r=[],d=new Map(t.map(c=>[c.id,c]));for(let[c,u]of o){let l=d.get(c),p=d.get(u);if(!l||!p)continue;let T=new e.Color(p.color??"#E7B65E");for(let v=0;v<32;v++)for(let f of[v/32,(v+1)/32])n.push(l.x+(p.x-l.x)*f,l.y+(p.y-l.y)*f+Math.sin(f*Math.PI)*.25,0),a.push(f),r.push(T.r,T.g,T.b)}let m=new e.BufferGeometry;m.setAttribute("position",new e.Float32BufferAttribute(n,3)),m.setAttribute("prog",new e.Float32BufferAttribute(a,1)),m.setAttribute("col",new e.Float32BufferAttribute(r,3)),this.mat=new e.ShaderMaterial({transparent:!0,depthWrite:!1,blending:e.AdditiveBlending,uniforms:{uTime:{value:0}},vertexShader:`attribute float prog; attribute vec3 col; varying float vP; varying vec3 vC;
        void main(){ vP = prog; vC = col; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`uniform float uTime; varying float vP; varying vec3 vC;
        void main(){ float pulse = smoothstep(.12, 0.0, abs(fract(uTime * .18) - vP));
          gl_FragColor = vec4(vC, .16 + pulse * .6); }`}),this.object.add(new e.LineSegments(m,this.mat));let z=new e.CircleGeometry(.09,24);for(let c of t){let u=new e.Mesh(z,new e.MeshBasicMaterial({color:c.color??"#F7EEE4",transparent:!0,opacity:.9}));u.position.set(c.x,c.y,0),this.object.add(u)}}update(t){this.mat.uniforms.uTime.value=t}dispose(){this.object.traverse(t=>{let o=t;o.geometry?.dispose(),o.material?.dispose?.()})}};var L=document.documentElement,S=matchMedia("(prefers-reduced-motion: reduce)"),g=new Map,F={nodes:[{id:"founder",x:0,y:0,color:"#F7EEE4"},{id:"design",x:-3.4,y:1.7,color:"#FF7A45"},{id:"marketing",x:-1.2,y:2.4,color:"#E7B65E"},{id:"sales",x:1.2,y:2.4,color:"#E7B65E"},{id:"media",x:3.4,y:1.7,color:"#FF7A45"},{id:"finance",x:-3.4,y:-1.7,color:"#E7B65E"},{id:"fulfillment",x:-1.2,y:-2.4,color:"#FF7A45"},{id:"operations",x:1.2,y:-2.4,color:"#E7B65E"}],links:["design","marketing","sales","media","finance","fulfillment","operations"].map(i=>["founder",i])};function B(i){if(g.has(i))return;let t=new h(i);i.dataset.nxFx==="hero"?t.add(M()).add(A()).add(new x):i.dataset.nxFx==="network"&&t.add(new y(F.nodes,F.links)),g.set(i,t),i.classList.add("is-on")}function N(){g.forEach((i,t)=>{i.dispose(),t.classList.remove("is-on")}),g.clear()}function w(){if(!(L.dataset.tier==="ultra"&&!S.matches))return N();document.querySelectorAll("canvas[data-nx-fx]").forEach(B)}document.addEventListener("bc:tier",w);S.addEventListener?.("change",w);document.readyState==="complete"?w():addEventListener("load",w,{once:!0});
