const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./Effects-DZ5eieD9.js","./rolldown-runtime-BLXQ4ufn.js","./r3f-BbTwBNtX.js","./react-BVNDMNQo.js","./three-Dt4iN02u.js","./with-selector-DOusLJh3.js","./fx-NYRmyYcj.js","./EffectsHigh-uOCTzSPg.js","./fx-ao-Cmfev6yt.js","./defineProperty-D36W847_.js"])))=>i.map(i=>d[i]);
import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{i as t,t as n}from"./react-BVNDMNQo.js";import{r,t as i}from"./main-CSmMpYzX.js";import{t as a}from"./defineProperty-D36W847_.js";import{$ as o,E as s,Ft as c,Gt as l,L as u,Lt as d,M as f,N as p,Nt as m,O as h,Ot as g,Pt as _,Qt as v,Vt as y,X as b,Xt as x,Y as S,c as C,ct as w,en as T,et as ee,f as E,k as te,l as ne,m as D,n as re,nt as ie,qt as O,rn as k,st as A,u as ae,ut as j,v as oe,vt as se,xt as M}from"./three-Dt4iN02u.js";import{l as N,n as P,r as ce,s as le,t as ue,u as de}from"./r3f-BbTwBNtX.js";var F=e(t(),1);function I(e,t){let n;return(...r)=>{window.clearTimeout(n),n=window.setTimeout(()=>e(...r),t)}}function fe({debounce:e,scroll:t,polyfill:n,offsetSize:r}={debounce:0,scroll:!1,offsetSize:!1}){let i=n||(typeof window>`u`?class{}:window.ResizeObserver);if(!i)throw Error(`This browser does not support ResizeObserver out of the box. See: https://github.com/react-spring/react-use-measure/#resize-observer-polyfills`);let[a,o]=(0,F.useState)({left:0,top:0,width:0,height:0,bottom:0,right:0,x:0,y:0}),s=(0,F.useRef)({element:null,scrollContainers:null,resizeObserver:null,lastBounds:a,orientationHandler:null}),c=e?typeof e==`number`?e:e.scroll:null,l=e?typeof e==`number`?e:e.resize:null,u=(0,F.useRef)(!1);(0,F.useEffect)(()=>(u.current=!0,()=>void(u.current=!1)));let[d,f,p]=(0,F.useMemo)(()=>{let e=()=>{if(!s.current.element)return;let{left:e,top:t,width:n,height:i,bottom:a,right:c,x:l,y:d}=s.current.element.getBoundingClientRect(),f={left:e,top:t,width:n,height:i,bottom:a,right:c,x:l,y:d};s.current.element instanceof HTMLElement&&r&&(f.height=s.current.element.offsetHeight,f.width=s.current.element.offsetWidth),Object.freeze(f),u.current&&!ge(s.current.lastBounds,f)&&o(s.current.lastBounds=f)};return[e,l?I(e,l):e,c?I(e,c):e]},[o,r,c,l]);function m(){s.current.scrollContainers&&(s.current.scrollContainers.forEach(e=>e.removeEventListener(`scroll`,p,!0)),s.current.scrollContainers=null),s.current.resizeObserver&&(s.current.resizeObserver.disconnect(),s.current.resizeObserver=null),s.current.orientationHandler&&(`orientation`in screen&&`removeEventListener`in screen.orientation?screen.orientation.removeEventListener(`change`,s.current.orientationHandler):`onorientationchange`in window&&window.removeEventListener(`orientationchange`,s.current.orientationHandler))}function h(){s.current.element&&(s.current.resizeObserver=new i(p),s.current.resizeObserver.observe(s.current.element),t&&s.current.scrollContainers&&s.current.scrollContainers.forEach(e=>e.addEventListener(`scroll`,p,{capture:!0,passive:!0})),s.current.orientationHandler=()=>{p()},`orientation`in screen&&`addEventListener`in screen.orientation?screen.orientation.addEventListener(`change`,s.current.orientationHandler):`onorientationchange`in window&&window.addEventListener(`orientationchange`,s.current.orientationHandler))}return me(p,!!t),pe(f),(0,F.useEffect)(()=>{m(),h()},[t,p,f]),(0,F.useEffect)(()=>m,[]),[e=>{!e||e===s.current.element||(m(),s.current.element=e,s.current.scrollContainers=L(e),h())},a,d]}function pe(e){(0,F.useEffect)(()=>{let t=e;return window.addEventListener(`resize`,t),()=>void window.removeEventListener(`resize`,t)},[e])}function me(e,t){(0,F.useEffect)(()=>{if(t){let t=e;return window.addEventListener(`scroll`,t,{capture:!0,passive:!0}),()=>void window.removeEventListener(`scroll`,t,!0)}},[e,t])}function L(e){let t=[];if(!e||e===document.body)return t;let{overflow:n,overflowX:r,overflowY:i}=window.getComputedStyle(e);return[n,r,i].some(e=>e===`auto`||e===`scroll`)&&t.push(e),[...t,...L(e.parentElement)]}var he=[`x`,`y`,`top`,`bottom`,`left`,`right`,`width`,`height`],ge=(e,t)=>he.every(n=>e[n]===t[n]);function R(){return R=Object.assign?Object.assign.bind():function(e){for(var t=1;t<arguments.length;t++){var n=arguments[t];for(var r in n)({}).hasOwnProperty.call(n,r)&&(e[r]=n[r])}return e},R.apply(null,arguments)}var z=(e,t,n)=>{let r;switch(e){case x:r=new Uint8ClampedArray(t*n*4);break;case f:r=new Uint16Array(t*n*4);break;case v:r=new Uint32Array(t*n*4);break;case ae:r=new Int8Array(t*n*4);break;case d:r=new Int16Array(t*n*4);break;case u:r=new Int32Array(t*n*4);break;case h:r=new Float32Array(t*n*4);break;default:throw Error(`Unsupported data type`)}return r},B,_e=(e,t,n,r)=>{if(B!==void 0)return B;let i=new k(1,1,r);t.setRenderTarget(i);let a=new A(new M,new w({color:0xffffff}));t.render(a,n),t.setRenderTarget(null);let o=z(e,i.width,i.height);return t.readRenderTargetPixels(i,0,0,i.width,i.height,o),i.dispose(),a.geometry.dispose(),a.material.dispose(),B=o[0]!==0},ve=class e{constructor(t){a(this,`_renderer`,void 0),a(this,`_rendererIsDisposable`,!1),a(this,`_material`,void 0),a(this,`_scene`,void 0),a(this,`_camera`,void 0),a(this,`_quad`,void 0),a(this,`_renderTarget`,void 0),a(this,`_width`,void 0),a(this,`_height`,void 0),a(this,`_type`,void 0),a(this,`_colorSpace`,void 0),a(this,`_supportsReadPixels`,!0),a(this,`render`,()=>{this._renderer.setRenderTarget(this._renderTarget);try{this._renderer.render(this._scene,this._camera)}catch(e){throw this._renderer.setRenderTarget(null),e}this._renderer.setRenderTarget(null)}),this._width=t.width,this._height=t.height,this._type=t.type,this._colorSpace=t.colorSpace;let n={format:g,depthBuffer:!1,stencilBuffer:!1,type:this._type,colorSpace:this._colorSpace,anisotropy:t.renderTargetOptions?.anisotropy===void 0?1:t.renderTargetOptions?.anisotropy,generateMipmaps:t.renderTargetOptions?.generateMipmaps!==void 0&&t.renderTargetOptions?.generateMipmaps,magFilter:t.renderTargetOptions?.magFilter===void 0?S:t.renderTargetOptions?.magFilter,minFilter:t.renderTargetOptions?.minFilter===void 0?S:t.renderTargetOptions?.minFilter,samples:t.renderTargetOptions?.samples===void 0?void 0:t.renderTargetOptions?.samples,wrapS:t.renderTargetOptions?.wrapS===void 0?E:t.renderTargetOptions?.wrapS,wrapT:t.renderTargetOptions?.wrapT===void 0?E:t.renderTargetOptions?.wrapT};if(this._material=t.material,t.renderer?this._renderer=t.renderer:(this._renderer=e.instantiateRenderer(),this._rendererIsDisposable=!0),this._scene=new _,this._camera=new se,this._camera.position.set(0,0,10),this._camera.left=-.5,this._camera.right=.5,this._camera.top=.5,this._camera.bottom=-.5,this._camera.updateProjectionMatrix(),!_e(this._type,this._renderer,this._camera,n)){let e;switch(this._type){case f:e=this._renderer.extensions.has(`EXT_color_buffer_float`)?h:void 0}e===void 0?(this._supportsReadPixels=!1,console.warn(`This browser dos not support toArray or toDataTexture, calls to those methods will result in an error thrown`)):(console.warn(`This browser does not support reading pixels from ${this._type} RenderTargets, switching to ${h}`),this._type=e)}this._quad=new A(new M,this._material),this._quad.geometry.computeBoundingBox(),this._scene.add(this._quad),this._renderTarget=new k(this.width,this.height,n),this._renderTarget.texture.mapping=t.renderTargetOptions?.mapping===void 0?300:t.renderTargetOptions?.mapping}static instantiateRenderer(){let e=new re;return e.setSize(128,128),e}toArray(){if(!this._supportsReadPixels)throw Error(`Can't read pixels in this browser`);let e=z(this._type,this._width,this._height);return this._renderer.readRenderTargetPixels(this._renderTarget,0,0,this._width,this._height,e),e}toDataTexture(e){let t=new oe(this.toArray(),this.width,this.height,g,this._type,e?.mapping||300,e?.wrapS||1001,e?.wrapT||1001,e?.magFilter||1006,e?.minFilter||1006,e?.anisotropy||1,o);return t.generateMipmaps=e?.generateMipmaps!==void 0&&e?.generateMipmaps,t}disposeOnDemandRenderer(){this._renderer.setRenderTarget(null),this._rendererIsDisposable&&(this._renderer.dispose(),this._renderer.forceContextLoss())}dispose(e){this.disposeOnDemandRenderer(),e&&this.renderTarget.dispose(),this.material instanceof c&&Object.values(this.material.uniforms).forEach(e=>{e.value instanceof l&&e.value.dispose()}),Object.values(this.material).forEach(e=>{e instanceof l&&e.dispose()}),this.material.dispose(),this._quad.geometry.dispose()}get width(){return this._width}set width(e){this._width=e,this._renderTarget.setSize(this._width,this._height)}get height(){return this._height}set height(e){this._height=e,this._renderTarget.setSize(this._width,this._height)}get renderer(){return this._renderer}get renderTarget(){return this._renderTarget}set renderTarget(e){this._renderTarget=e,this._width=e.width,this._height=e.height}get material(){return this._material}get type(){return this._type}get colorSpace(){return this._colorSpace}},ye=`urn:iso:std:iso:ts:21496:-1\0`,be=128,xe=8,Se=4,Ce=e=>{let t=new DataView(e.buffer,e.byteOffset,e.byteLength),n=0,r=()=>{let e=t.getUint16(n);return n+=2,e},i=()=>{let e=t.getUint32(n);return n+=4,e},a=()=>{let e=t.getInt32(n);return n+=4,e},o=r();if(o!==0)throw Error(`Unsupported ISO 21496-1 minimum_version ${o}`);r();let s=t.getUint8(n++);if(s&Se)throw Error(`ISO 21496-1 metadata with HDR base image is not supported`);let c=s&be?3:1,l=s&xe?i():void 0,u=e=>{let t=e?a():i(),n=l??i();if(n===0)throw Error(`Invalid ISO 21496-1 fraction with zero denominator`);return t/n},d=u(!1),f=u(!1);if(d>f)throw Error(`ISO 21496-1 metadata with HDR base image is not supported`);let p=[],m=[],h=[],g=[],_=[];for(let e=0;e<c;e++)p.push(u(!0)),m.push(u(!0)),h.push(u(!1)),g.push(u(!0)),_.push(u(!0));let v=e=>c===3?e:[e[0],e[0],e[0]];return{gainMapMin:v(p),gainMapMax:v(m),gamma:v(h),offsetSdr:v(g),offsetHdr:v(_),hdrCapacityMin:d,hdrCapacityMax:f}},V=class extends Error{},H=class extends Error{},U=Array.from(ye,e=>e.charCodeAt(0)),we=e=>{let t=new DataView(e.buffer,e.byteOffset,e.byteLength),n=4+U.length;for(let r=0;r+n<e.length;r++){if(e[r]!==255||e[r+1]!==226||!U.every((t,n)=>e[r+4+n]===t))continue;let i=Math.min(e.length,r+2+t.getUint16(r+2));if(!(i-(r+n)<=4))try{return Ce(e.subarray(r+n,i))}catch{return}}},W=(e,t,n)=>{let r=RegExp(`${t}="([^"]*)"`,`i`).exec(e);if(r)return r[1];let i=RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`,`i`).exec(e);if(i){let e=i[1].match(/<rdf:li>([^<]*)<\/rdf:li>/g);return e&&e.length===3?e.map(e=>e.replace(/<\/?rdf:li>/g,``)):i[1].trim()}if(n!==void 0)return n;throw Error(`Can't find ${t} in gainmap metadata`)},Te=e=>{let t;t=typeof TextDecoder<`u`?new TextDecoder().decode(e):e.toString();let n=t.indexOf(`<x:xmpmeta`);for(;n!==-1;){let e=t.indexOf(`x:xmpmeta>`,n);if(e===-1)break;let r=t.slice(n,e+10);try{let e=W(r,`hdrgm:GainMapMin`,`0`),t=W(r,`hdrgm:GainMapMax`),n=W(r,`hdrgm:Gamma`,`1`),i=W(r,`hdrgm:OffsetSDR`,`0.015625`),a=W(r,`hdrgm:OffsetHDR`,`0.015625`),o=/hdrgm:HDRCapacityMin="([^"]*)"/.exec(r),s=o?o[1]:`0`,c=/hdrgm:HDRCapacityMax="([^"]*)"/.exec(r);if(!c)throw Error(`Incomplete gainmap metadata`);let l=c[1];return{gainMapMin:Array.isArray(e)?e.map(e=>parseFloat(e)):[parseFloat(e),parseFloat(e),parseFloat(e)],gainMapMax:Array.isArray(t)?t.map(e=>parseFloat(e)):[parseFloat(t),parseFloat(t),parseFloat(t)],gamma:Array.isArray(n)?n.map(e=>parseFloat(e)):[parseFloat(n),parseFloat(n),parseFloat(n)],offsetSdr:Array.isArray(i)?i.map(e=>parseFloat(e)):[parseFloat(i),parseFloat(i),parseFloat(i)],offsetHdr:Array.isArray(a)?a.map(e=>parseFloat(e)):[parseFloat(a),parseFloat(a),parseFloat(a)],hdrCapacityMin:parseFloat(s),hdrCapacityMax:parseFloat(l)}}catch{}n=t.indexOf(`<x:xmpmeta`,e)}},Ee=class{constructor(e){a(this,`options`,void 0),this.options={debug:e&&e.debug!==void 0?e.debug:!1,extractFII:e&&e.extractFII!==void 0?e.extractFII:!0,extractNonFII:e&&e.extractNonFII!==void 0?e.extractNonFII:!0}}extract(e){return new Promise((t,n)=>{let r=this.options.debug,i=new DataView(e.buffer);if(i.getUint16(0)!==65496){n(Error(`Not a valid jpeg`));return}let a=i.byteLength,o=2,s=0,c;for(;o<a;){if(++s>250){n(Error(`Found no marker after ${s} loops 😵`));return}if(i.getUint8(o)!==255){n(Error(`Not a valid marker at offset 0x${o.toString(16)}, found: 0x${i.getUint8(o).toString(16)}`));return}if(c=i.getUint8(o+1),r&&console.log(`Marker: ${c.toString(16)}`),c===226){r&&console.log(`Found APP2 marker (0xffe2)`);let e=o+4;if(i.getUint32(e)===0x4d504600){let r=e+4,a;if(i.getUint16(r)===18761)a=!1;else if(i.getUint16(r)===19789)a=!0;else{n(Error(`No valid endianness marker found in TIFF header`));return}if(i.getUint16(r+2,!a)!==42){n(Error(`Not valid TIFF data! (no 0x002A marker)`));return}let o=i.getUint32(r+4,!a);if(o<8){n(Error(`Not valid TIFF data! (First offset less than 8)`));return}let s=r+o,c=i.getUint16(s,!a),l=s+2,u=0;for(let e=l;e<l+12*c;e+=12)i.getUint16(e,!a)===45057&&(u=i.getUint32(e+8,!a));let d=s+2+c*12+4,f=[];for(let e=d;e<d+u*16;e+=16){let t={MPType:i.getUint32(e,!a),size:i.getUint32(e+4,!a),dataOffset:i.getUint32(e+8,!a),dependantImages:i.getUint32(e+12,!a),start:-1,end:-1,isFII:!1};t.dataOffset?(t.start=r+t.dataOffset,t.isFII=!1):(t.start=0,t.isFII=!0),t.end=t.start+t.size,f.push(t)}if(this.options.extractNonFII&&f.length){let e=new Blob([i]),n=[];for(let t of f){if(t.isFII&&!this.options.extractFII)continue;let r=e.slice(t.start,t.end+1,`image/jpeg`);n.push(r)}t(n)}}}o+=2+i.getUint16(o+2)}})}},De=async e=>{let t=we(e)??Te(e);if(!t)throw new H(`Gain map XMP metadata not found`);let n=await new Ee({extractFII:!0,extractNonFII:!0}).extract(e);if(n.length!==2)throw new V(`Gain map recovery image not found`);return{sdr:new Uint8Array(await n[0].arrayBuffer()),gainMap:new Uint8Array(await n[1].arrayBuffer()),metadata:t}},G=e=>new Promise((t,n)=>{let r=document.createElement(`img`);r.onload=()=>{t(r)},r.onerror=e=>{n(e)},r.src=URL.createObjectURL(e)}),Oe=async(e,t,n)=>{let r=t?new Blob([t],{type:`image/jpeg`}):void 0,i=new Blob([e],{type:`image/jpeg`}),a,o,s=!1;if(typeof createImageBitmap>`u`){let e=await Promise.all([r?G(r):Promise.resolve(void 0),G(i)]);o=e[0],a=e[1],s=n===`flipY`}else{let e=await Promise.all([r?createImageBitmap(r,{imageOrientation:n||`flipY`}):Promise.resolve(void 0),createImageBitmap(i,{imageOrientation:n||`flipY`})]);o=e[0],a=e[1]}return{sdrImage:a,gainMapImage:o,needsFlip:s}},ke=(e,t,n)=>{let r=new l(t||new ImageData(2,2),300,E,E,S,b,g,x,1,o);r.flipY=n,r.needsUpdate=!0;let i=new l(e,300,E,E,S,b,g,x,1,m);return i.flipY=n,i.needsUpdate=!0,{gainMap:r,sdr:i}},Ae=class extends ee{constructor(e,t){super(t),a(this,`_renderer`,void 0),a(this,`_renderTargetOptions`,void 0),a(this,`_internalLoadingManager`,void 0),a(this,`_config`,void 0),this._config=e,e.renderer&&(this._renderer=e.renderer),this._internalLoadingManager=new ie}setRenderer(e){return this._renderer=e,this}setRenderTargetOptions(e){return this._renderTargetOptions=e,this}prepareQuadRenderer(){this._renderer||console.warn(`WARNING: A Renderer was not passed to this Loader constructor or in setRenderer, the result of this Loader will need to be converted to a Data Texture with toDataTexture() before you can use it in your renderer.`);let e=this._config.createMaterial({gainMapMax:[1,1,1],gainMapMin:[0,0,0],gamma:[1,1,1],offsetHdr:[1,1,1],offsetSdr:[1,1,1],hdrCapacityMax:1,hdrCapacityMin:0,maxDisplayBoost:1,gainMap:new l,sdr:new l});return this._config.createQuadRenderer({width:16,height:16,type:f,colorSpace:o,material:e,renderer:this._renderer,renderTargetOptions:this._renderTargetOptions})}processImages(e,t,n){return Oe(e,t,n)}createTextures(e,t,n){return ke(e,t,n)}updateQuadRenderer(e,t,n,r,i){e.width=t.width,e.height=t.height,e.material.gainMap=n,e.material.sdr=r,e.material.gainMapMin=i.gainMapMin,e.material.gainMapMax=i.gainMapMax,e.material.offsetHdr=i.offsetHdr,e.material.offsetSdr=i.offsetSdr,e.material.gamma=i.gamma,e.material.hdrCapacityMin=i.hdrCapacityMin,e.material.hdrCapacityMax=i.hdrCapacityMax,e.material.maxDisplayBoost=2**i.hdrCapacityMax,e.material.needsUpdate=!0}},je=`
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,Me=`
// min half float value
#define HALF_FLOAT_MIN vec3( -65504, -65504, -65504 )
// max half float value
#define HALF_FLOAT_MAX vec3( 65504, 65504, 65504 )

uniform sampler2D sdr;
uniform sampler2D gainMap;
uniform vec3 gamma;
uniform vec3 offsetHdr;
uniform vec3 offsetSdr;
uniform vec3 gainMapMin;
uniform vec3 gainMapMax;
uniform float weightFactor;

varying vec2 vUv;

void main() {
  vec3 rgb = texture2D( sdr, vUv ).rgb;
  vec3 recovery = texture2D( gainMap, vUv ).rgb;
  vec3 logRecovery = pow( recovery, gamma );
  vec3 logBoost = gainMapMin * ( 1.0 - logRecovery ) + gainMapMax * logRecovery;
  vec3 hdrColor = (rgb + offsetSdr) * exp2( logBoost * weightFactor ) - offsetHdr;
  vec3 clampedHdrColor = max( HALF_FLOAT_MIN, min( HALF_FLOAT_MAX, hdrColor ));
  gl_FragColor = vec4( clampedHdrColor , 1.0 );
}
`,Ne=class extends c{constructor({gamma:e,offsetHdr:t,offsetSdr:n,gainMapMin:r,gainMapMax:i,maxDisplayBoost:o,hdrCapacityMin:s,hdrCapacityMax:c,sdr:l,gainMap:u}){super({name:`GainMapDecoderMaterial`,vertexShader:je,fragmentShader:Me,uniforms:{sdr:{value:l},gainMap:{value:u},gamma:{value:new T(1/e[0],1/e[1],1/e[2])},offsetHdr:{value:new T().fromArray(t)},offsetSdr:{value:new T().fromArray(n)},gainMapMin:{value:new T().fromArray(r)},gainMapMax:{value:new T().fromArray(i)},weightFactor:{value:(Math.log2(o)-s)/(c-s)}},blending:0,depthTest:!1,depthWrite:!1}),a(this,`_maxDisplayBoost`,void 0),a(this,`_hdrCapacityMin`,void 0),a(this,`_hdrCapacityMax`,void 0),this._maxDisplayBoost=o,this._hdrCapacityMin=s,this._hdrCapacityMax=c,this.needsUpdate=!0,this.uniformsNeedUpdate=!0}get sdr(){return this.uniforms.sdr.value}set sdr(e){this.uniforms.sdr.value=e}get gainMap(){return this.uniforms.gainMap.value}set gainMap(e){this.uniforms.gainMap.value=e}get offsetHdr(){return this.uniforms.offsetHdr.value.toArray()}set offsetHdr(e){this.uniforms.offsetHdr.value.fromArray(e)}get offsetSdr(){return this.uniforms.offsetSdr.value.toArray()}set offsetSdr(e){this.uniforms.offsetSdr.value.fromArray(e)}get gainMapMin(){return this.uniforms.gainMapMin.value.toArray()}set gainMapMin(e){this.uniforms.gainMapMin.value.fromArray(e)}get gainMapMax(){return this.uniforms.gainMapMax.value.toArray()}set gainMapMax(e){this.uniforms.gainMapMax.value.fromArray(e)}get gamma(){let e=this.uniforms.gamma.value;return[1/e.x,1/e.y,1/e.z]}set gamma(e){let t=this.uniforms.gamma.value;t.x=1/e[0],t.y=1/e[1],t.z=1/e[2]}get hdrCapacityMin(){return this._hdrCapacityMin}set hdrCapacityMin(e){this._hdrCapacityMin=e,this.calculateWeight()}get hdrCapacityMax(){return this._hdrCapacityMax}set hdrCapacityMax(e){this._hdrCapacityMax=e,this.calculateWeight()}get maxDisplayBoost(){return this._maxDisplayBoost}set maxDisplayBoost(e){this._maxDisplayBoost=Math.max(1,Math.min(65504,e)),this.calculateWeight()}calculateWeight(){let e=(Math.log2(this._maxDisplayBoost)-this._hdrCapacityMin)/(this._hdrCapacityMax-this._hdrCapacityMin);this.uniforms.weightFactor.value=Math.max(0,Math.min(1,e))}},K=class extends Ae{constructor(e,t){super({renderer:e,createMaterial:e=>new Ne(e),createQuadRenderer:e=>new ve(e)},t)}async render(e,t,n,r){let{sdrImage:i,gainMapImage:a,needsFlip:o}=await this.processImages(n,r,`flipY`),{gainMap:s,sdr:c}=this.createTextures(i,a,o);this.updateQuadRenderer(e,i,s,c,t),e.render()}},Pe=class extends K{load([e,t,n],r,i,a){let o=this.prepareQuadRenderer(),c,l,u,d=async()=>{if(c&&l&&u){try{await this.render(o,u,c,l)}catch(r){this.manager.itemError(e),this.manager.itemError(t),this.manager.itemError(n),typeof a==`function`&&a(r),o.disposeOnDemandRenderer();return}typeof r==`function`&&r(o),this.manager.itemEnd(e),this.manager.itemEnd(t),this.manager.itemEnd(n),o.disposeOnDemandRenderer()}},f=!0,p=0,m=0,h=!0,g=0,_=0,v=!0,y=0,b=0,x=()=>{if(typeof i==`function`){let e=p+g+y,t=m+_+b;i(new ProgressEvent(`progress`,{lengthComputable:f&&h&&v,loaded:t,total:e}))}};this.manager.itemStart(e),this.manager.itemStart(t),this.manager.itemStart(n);let S=new s(this._internalLoadingManager);S.setResponseType(`arraybuffer`),S.setRequestHeader(this.requestHeader),S.setPath(this.path),S.setWithCredentials(this.withCredentials),S.load(e,async e=>{if(typeof e==`string`)throw Error(`Invalid sdr buffer`);c=e,await d()},e=>{f=e.lengthComputable,m=e.loaded,p=e.total,x()},t=>{this.manager.itemError(e),typeof a==`function`&&a(t)});let C=new s(this._internalLoadingManager);C.setResponseType(`arraybuffer`),C.setRequestHeader(this.requestHeader),C.setPath(this.path),C.setWithCredentials(this.withCredentials),C.load(t,async e=>{if(typeof e==`string`)throw Error(`Invalid gainmap buffer`);l=e,await d()},e=>{h=e.lengthComputable,_=e.loaded,g=e.total,x()},e=>{this.manager.itemError(t),typeof a==`function`&&a(e)});let w=new s(this._internalLoadingManager);return w.setRequestHeader(this.requestHeader),w.setPath(this.path),w.setWithCredentials(this.withCredentials),w.load(n,async e=>{if(typeof e!=`string`)throw Error(`Invalid metadata string`);u=JSON.parse(e),await d()},e=>{v=e.lengthComputable,b=e.loaded,y=e.total,x()},e=>{this.manager.itemError(n),typeof a==`function`&&a(e)}),o}},Fe=class extends K{load(e,t,n,r){let i=this.prepareQuadRenderer(),a=new s(this._internalLoadingManager);return a.setResponseType(`arraybuffer`),a.setRequestHeader(this.requestHeader),a.setPath(this.path),a.setWithCredentials(this.withCredentials),this.manager.itemStart(e),a.load(e,async n=>{if(typeof n==`string`)throw Error(`Invalid buffer, received [string], was expecting [ArrayBuffer]`);let a=new Uint8Array(n),o,s,c;try{let e=await De(a);o=e.sdr,s=e.gainMap,c=e.metadata}catch(t){if(t instanceof H||t instanceof V)console.warn(`Failure to reconstruct an HDR image from ${e}: Gain map metadata not found in the file, HDRJPGLoader will render the SDR jpeg`),c={gainMapMin:[0,0,0],gainMapMax:[1,1,1],gamma:[1,1,1],hdrCapacityMin:0,hdrCapacityMax:1,offsetHdr:[0,0,0],offsetSdr:[0,0,0]},o=a;else throw t}try{await this.render(i,c,o.buffer,s?.buffer)}catch(t){this.manager.itemError(e),typeof r==`function`&&r(t),i.disposeOnDemandRenderer();return}typeof t==`function`&&t(i),this.manager.itemEnd(e),i.disposeOnDemandRenderer()},n,t=>{this.manager.itemError(e),typeof r==`function`&&r(t)}),i}},Ie=`// Simplex 3D noise — Ian McEwan, Ashima Arts (MIT). https://github.com/ashima/webgl-noise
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
`,Le=`// Convergence particles: each point travels from a scattered start to a target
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
`,Re=`uniform vec3 uColor;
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
`,ze=`varying vec3 vWorld;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,Be=`// Architectural holographic floor: anti-aliased major/minor grid, distance fade,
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
`,Ve=`varying vec3 vNormalV;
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
`,He=`// Fake volumetric light cone: brightest where the view grazes the cone edge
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
`,Ue=`varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`,We=`// Portal membrane: layered noise flowing toward the centre, edge glow, and a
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
`,Ge=`// Cinema screen: projected texture with scanlines, gate weave, vignette and flicker.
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
`,q=e=>`${Ie}
${e}`,J={noiseLib:Ie,particles:{vertexShader:q(Le),fragmentShader:Re},grid:{vertexShader:ze,fragmentShader:Be},beam:{vertexShader:Ve,fragmentShader:q(He)},portal:{vertexShader:Ue,fragmentShader:q(We)},screen:{vertexShader:Ue,fragmentShader:Ge}},Y={obsidian:new D(`#050608`),titanium:new D(`#c3c8d2`),steel:new D(`#8c93a1`),white:new D(`#eef1f6`)};function Ke(e){return new D(/^#[0-9a-f]{6}$/i.test(e)?e:`#3d8bff`)}function qe(e,t=.06){return new c({...J.grid,uniforms:{uTime:{value:0},uColor:{value:Y.steel.clone()},uAccent:{value:e},uFade:{value:t}},transparent:!0,depthWrite:!1,extensions:{derivatives:!0}})}function Je(e,t=.5){return new c({...J.beam,uniforms:{uTime:{value:0},uColor:{value:e},uIntensity:{value:t}},transparent:!0,depthWrite:!1,side:2,blending:2})}function Ye(e){return new c({...J.portal,uniforms:{uTime:{value:0},uHover:{value:0},uColor:{value:Y.titanium.clone()},uAccent:{value:e}},transparent:!0,side:2,depthWrite:!1})}function Xe(e){return new c({...J.screen,uniforms:{uTime:{value:0},uHover:{value:0},uMap:{value:e}}})}function Ze(e,t,n,r){return new c({...J.particles,uniforms:{uTime:{value:0},uProgress:{value:0},uDisperse:{value:0},uSize:{value:n},uPixelRatio:{value:r},uColor:{value:e},uAccent:{value:t}},transparent:!0,depthWrite:!1,blending:2})}var X=!0;function Qe(e){X=e===`high`||e===`medium`}var $e=()=>X;function et(e=.12,t=`#dfe3ea`){return new j({color:t,metalness:1,roughness:e,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.35,...X?{iridescence:.35,iridescenceIOR:1.45,iridescenceThicknessMinimum:220,iridescenceThicknessMaximum:520}:{}})}function tt(){return new j({color:`#9aa1ae`,metalness:1,roughness:.34,envMapIntensity:1.1,...X?{anisotropy:.85,anisotropyRotation:Math.PI/2,clearcoat:.25,clearcoatRoughness:.2}:{}})}function nt(e=`#9fb6d6`){return X?new j({color:`#ffffff`,metalness:0,roughness:.04,transmission:1,thickness:.35,ior:1.5,dispersion:2.5,attenuationColor:new D(e),attenuationDistance:2.4,clearcoat:1,clearcoatRoughness:.03,specularIntensity:1,envMapIntensity:1.4}):new j({color:e,metalness:.1,roughness:.05,transparent:!0,opacity:.18,clearcoat:1,envMapIntensity:1.5,side:2,depthWrite:!1})}function Z(e,t=3,n=1){let r=new D(e).multiplyScalar(t);return new w({color:r,toneMapped:!1,transparent:n<1,opacity:n,depthWrite:n>=1})}function rt(e=`#e6e9ef`){let t=et(.05,e);return X&&Object.assign(t,{iridescence:.6,iridescenceThicknessMinimum:180,iridescenceThicknessMaximum:640}),t.uniforms={uTime:{value:0},uAmp:{value:.16}},t.onBeforeCompile=e=>{e.uniforms.uTime=t.uniforms.uTime,e.uniforms.uAmp=t.uniforms.uAmp,e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
uniform float uTime; uniform float uAmp;
${J.noiseLib}
float zuoDisp(vec3 p){ return uAmp * (snoise(p * 0.75 + vec3(0.0, uTime * 0.22, uTime * 0.12)) + 0.22 * snoise(p * 1.6 - uTime * 0.15)); }
vec3 zuoMove(vec3 p){ vec3 n = normalize(p); return p + n * zuoDisp(n * 1.3); }`).replace(`#include <beginnormal_vertex>`,`#include <beginnormal_vertex>
{
  vec3 t = normalize(abs(objectNormal.y) < 0.99 ? cross(objectNormal, vec3(0.0, 1.0, 0.0)) : cross(objectNormal, vec3(1.0, 0.0, 0.0)));
  vec3 b = normalize(cross(objectNormal, t));
  float e = 0.012;
  float r = length(position);
  vec3 p0 = zuoMove(position);
  vec3 p1 = zuoMove(position + t * e * r);
  vec3 p2 = zuoMove(position + b * e * r);
  objectNormal = normalize(cross(p1 - p0, p2 - p0));
}`).replace(`#include <begin_vertex>`,`vec3 transformed = zuoMove(position);`)},t.customProgramCacheKey=()=>`zuo-liquid-metal`,t}function Q(e,t){for(let n of e)n&&n.uniforms.uTime&&(n.uniforms.uTime.value=t)}var $=n(),it=(0,F.lazy)(()=>i(()=>import(`./Effects-DZ5eieD9.js`),__vite__mapDeps([0,1,2,3,4,5,6]),import.meta.url)),at=(0,F.lazy)(()=>i(()=>import(`./EffectsHigh-uOCTzSPg.js`),__vite__mapDeps([7,1,6,2,3,4,5,8,9,0]),import.meta.url));function ot({tier:e}){return(0,$.jsxs)(ce,{resolution:e===`high`?512:256,frames:1,background:!1,children:[(0,$.jsx)(`color`,{attach:`background`,args:[`#030406`]}),(0,$.jsx)(P,{form:`rect`,intensity:3.2,color:`#f1f4fa`,position:[0,6,0],"rotation-x":Math.PI/2,scale:[10,4,1]}),(0,$.jsx)(P,{form:`rect`,intensity:2.4,color:`#e8eef8`,position:[-6,1.5,1],"rotation-y":Math.PI/2,scale:[.8,9,1]}),(0,$.jsx)(P,{form:`rect`,intensity:1.8,color:`#e8eef8`,position:[6,1.5,-1],"rotation-y":-Math.PI/2,scale:[.6,9,1]}),(0,$.jsx)(P,{form:`ring`,intensity:4,color:`#4d8dff`,position:[2,1,-7],scale:3.2}),(0,$.jsx)(P,{form:`rect`,intensity:1.2,color:`#ffd9b0`,position:[0,-3,6],"rotation-x":-Math.PI/3,scale:[6,1,1]}),(0,$.jsx)(P,{form:`circle`,intensity:1.5,color:`#9fc0ff`,position:[-3,4,-6],scale:1.6}),[-5,0,5].map(e=>(0,$.jsx)(P,{form:`rect`,intensity:.9,color:`#d3dcec`,position:[e,.5,8],scale:[2.2,5,1]},e)),(0,$.jsx)(P,{form:`rect`,intensity:.4,color:`#7f97c4`,position:[0,.5,-9],"rotation-y":Math.PI,scale:[16,3,1]})]})}function st({tier:e,children:t,camera:n,observe:i,fog:a=[12,40],label:o,onContextLost:s,always:c,background:l=`#050608`}){let u=(0,F.useRef)(null),d=r(e);Qe(e);let[f,p]=(0,F.useState)(d.dpr[1]),[m,h]=(0,F.useState)(e!==`low`),[g,_]=(0,F.useState)(!0),[v,y]=(0,F.useState)(!document.hidden),[b,x]=(0,F.useState)(!0),S=(0,F.useRef)(void 0);(0,F.useEffect)(()=>{let e=i??u.current;if(!e||c)return;let t=new IntersectionObserver(([e])=>{_(e.isIntersecting),window.clearTimeout(S.current),e.isIntersecting?x(!0):S.current=window.setTimeout(()=>x(!1),15e3)},{rootMargin:`120px 0px`});return t.observe(e),()=>{t.disconnect(),window.clearTimeout(S.current)}},[i,c]),(0,F.useEffect)(()=>{let e=()=>y(!document.hidden);return document.addEventListener(`visibilitychange`,e),()=>document.removeEventListener(`visibilitychange`,e)},[]);let C=(0,F.useMemo)(()=>({antialias:d.antialias,alpha:!1,powerPreference:`high-performance`,stencil:!1}),[d.antialias]),w=g&&v?`always`:`never`;return(0,$.jsx)(`div`,{ref:u,className:`zuo-scene-canvas`,"aria-hidden":!o||void 0,role:o?`img`:void 0,"aria-label":o,children:b&&(0,$.jsxs)(le,{dpr:[d.dpr[0],f],gl:C,shadows:!1,frameloop:w,camera:{position:n?.position??[0,1.5,10],fov:n?.fov??42,near:.1,far:200},onCreated:({gl:e,scene:t})=>{e.toneMapping=6,e.toneMappingExposure=1.15,e.outputColorSpace=`srgb`,t.background=new D(l),t.fog=new te(l,a[0],a[1]),e.domElement.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),s?.()})},children:[(0,$.jsx)(ue,{onDecline:()=>p(e=>Math.max(d.dpr[0],e-.25)),onIncline:()=>p(e=>Math.min(d.dpr[1],e+.25)),flipflops:3,onFallback:()=>{p(d.dpr[0]),h(!1)}}),(0,$.jsxs)(F.Suspense,{fallback:null,children:[(0,$.jsx)(ot,{tier:e}),t]}),m&&(0,$.jsx)(F.Suspense,{fallback:null,children:e===`high`?(0,$.jsx)(at,{}):(0,$.jsx)(it,{tier:e})})]})})}function ct(e){let t=document.createElement(`canvas`);t.width=512,t.height=200;let n=t.getContext(`2d`,{willReadFrequently:!0});n.fillStyle=`#fff`,n.textAlign=`center`,n.textBaseline=`middle`,n.font=`700 150px Unbounded, "Arial Black", sans-serif`,n.fillText(`ZUO`,256,106);let r=n.getImageData(0,0,512,200).data,i=[];for(let e=0;e<200;e+=2)for(let t=0;t<512;t+=2)r[(e*512+t)*4+3]>128&&i.push(t,e);let a=new Float32Array(e*3),o=Math.floor(e*.72),s=7.2/512;for(let e=0;e<o;e++){let t=Math.floor(Math.random()*(i.length/2))*2;a[e*3]=(i[t]-256)*s+(Math.random()-.5)*.02,a[e*3+1]=-(i[t+1]-100)*s+(Math.random()-.5)*.02,a[e*3+2]=(Math.random()-.5)*.35}let c=4.6;for(let t=o;t<e;t++){let e=Math.floor(Math.random()*6),n=Math.random(),r=e/6*Math.PI*2+Math.PI/2,i=(e+1)/6*Math.PI*2+Math.PI/2,o=Math.random()<.5?1:.86;a[t*3]=(Math.cos(r)*(1-n)+Math.cos(i)*n)*c*o,a[t*3+1]=(Math.sin(r)*(1-n)+Math.sin(i)*n)*c*o,a[t*3+2]=o===1?-.3:.3}return a}function lt(e,t=14){let n=new Float32Array(e*3);for(let r=0;r<e;r++){let e=Math.random(),i=Math.random(),a=2*Math.PI*e,o=Math.acos(2*i-1),s=t*(.35+Math.cbrt(Math.random())*.65);n[r*3]=s*Math.sin(o)*Math.cos(a),n[r*3+1]=s*Math.sin(o)*Math.sin(a),n[r*3+2]=s*Math.cos(o)}return n}function ut({accent:e,y:t=-2,size:n=120,fade:r=.06}){let i=(0,F.useMemo)(()=>qe(e,r),[e,r]);return N(({clock:e})=>Q([i],e.elapsedTime)),(0,F.useEffect)(()=>()=>i.dispose(),[i]),(0,$.jsx)(`mesh`,{"rotation-x":-Math.PI/2,"position-y":t,material:i,children:(0,$.jsx)(`planeGeometry`,{args:[n,n,1,1]})})}function dt({accent:e,positions:t,height:n=14,radius:r=2.2,intensity:i=.35}){let a=(0,F.useMemo)(()=>t.map((t,n)=>Je(n%2?Y.titanium.clone():e,i*(n%2?.6:1))),[t,e,i]);return N(({clock:e})=>Q(a,e.elapsedTime)),(0,F.useEffect)(()=>()=>a.forEach(e=>e.dispose()),[a]),(0,$.jsx)(`group`,{children:t.map((e,t)=>(0,$.jsx)(`mesh`,{position:[e[0],e[1]+n/2,e[2]],material:a[t],children:(0,$.jsx)(`cylinderGeometry`,{args:[.15,r,n,32,1,!0]})},t))})}function ft({count:e=400,spread:t=30,color:n=`#c3c8d2`}){let r=(0,F.useRef)(null),i=(0,F.useMemo)(()=>{let n=new ne,r=new Float32Array(e*3);for(let n=0;n<e;n++)r[n*3]=(Math.random()-.5)*t,r[n*3+1]=Math.random()*t*.4-2,r[n*3+2]=(Math.random()-.5)*t;return n.setAttribute(`position`,new C(r,3)),n},[e,t]);return(0,F.useEffect)(()=>()=>i.dispose(),[i]),N((e,t)=>{r.current&&(r.current.rotation.y+=t*.01)}),(0,$.jsx)(`points`,{ref:r,geometry:i,children:(0,$.jsx)(`pointsMaterial`,{size:.035,color:n,transparent:!0,opacity:.55,depthWrite:!1,sizeAttenuation:!0})})}function pt({scale:e=1,detail:t=1,speed:n=.12,accent:r}){let i=(0,F.useRef)(null),a=(0,F.useRef)(null),o=(0,F.useRef)(null),s=(0,F.useRef)(null),c=(0,F.useRef)(0),l=(0,F.useMemo)(()=>rt(),[]),u=(0,F.useMemo)(()=>nt(`#7fa6ff`),[]),d=(0,F.useMemo)(()=>Z(r,6),[r]),f=(0,F.useMemo)(()=>Z(`#e4ecff`,2.6),[]),m=(0,F.useMemo)(()=>Z(r,2.2,.55),[r]),h=(0,F.useMemo)(()=>({core:new p(1.25,t>.6?48:t>.5?28:14),ring:new O(2.05,.1,t>.6?32:16,t>.6?180:96),ringThin:new O(2.05,.035,12,t>.6?180:96),orbitA:new O(2.6,.008,6,256),orbitB:new O(2.95,.005,6,256),bead:new y(.045,16,12)}),[t]);(0,F.useEffect)(()=>()=>{Object.values(h).forEach(e=>e.dispose()),[l,u,d,f,m].forEach(e=>e.dispose())},[h,l,u,d,f,m]),N((e,t)=>{c.current+=t*+(n>0),l.uniforms.uTime.value=c.current;let r=n*4;a.current&&(a.current.rotation.x+=t*r*.35,a.current.rotation.y+=t*r*.2),o.current&&(o.current.rotation.y-=t*r*.28,o.current.rotation.z+=t*r*.16),s.current&&(s.current.rotation.y+=t*r*.5),i.current&&(i.current.rotation.y+=t*n*.4)});let g=t>.6?3:2;return(0,$.jsxs)(`group`,{ref:i,scale:e,children:[(0,$.jsx)(`mesh`,{geometry:h.core,material:l}),(0,$.jsx)(`group`,{ref:a,rotation:[.9,.2,0],children:(0,$.jsx)(`mesh`,{geometry:h.ring,material:u})}),(0,$.jsx)(`group`,{ref:o,rotation:[-.4,0,1.1],children:(0,$.jsx)(`mesh`,{geometry:t>.6?h.ring:h.ringThin,material:u,scale:1.14})}),(0,$.jsxs)(`group`,{ref:s,rotation:[.42,0,.18],children:[(0,$.jsx)(`mesh`,{geometry:h.orbitA,material:d,"rotation-x":Math.PI/2}),(0,$.jsx)(`mesh`,{geometry:h.orbitB,material:m,"rotation-x":Math.PI/2}),Array.from({length:g},(e,t)=>{let n=t/g*Math.PI*2;return(0,$.jsx)(`mesh`,{geometry:h.bead,material:t?f:d,position:[Math.cos(n)*2.6,0,Math.sin(n)*2.6],scale:t?.8:1.3},t)})]})]})}function mt({strength:e=.6,target:t=[0,0,0],enabled:n=!0}){let{camera:r,pointer:i}=de(),a=(0,F.useMemo)(()=>r.position.clone(),[r]),[o,s,c]=t,l=(0,F.useMemo)(()=>new T(o,s,c),[o,s,c]);return(0,F.useEffect)(()=>{r.lookAt(l)},[r,l]),N(()=>{n&&(r.position.x+=(a.x+i.x*e-r.position.x)*.04,r.position.y+=(a.y+i.y*e*.5-r.position.y)*.04,r.lookAt(l))}),null}function ht({accent:e}){return(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`ambientLight`,{intensity:.15}),(0,$.jsx)(`directionalLight`,{position:[6,10,6],intensity:1.4,color:`#e9eef7`}),(0,$.jsx)(`pointLight`,{position:[-6,3,4],intensity:30,distance:30,color:e}),(0,$.jsx)(`pointLight`,{position:[6,-2,-6],intensity:14,distance:30,color:`#9aa1ae`}),(0,$.jsx)(`directionalLight`,{position:[-4,6,-10],intensity:1.1,color:`#9cc0ff`})]})}export{R as C,Fe as S,$e as _,pt as a,tt as b,lt as c,Ke as d,et as f,Ye as g,Ze as h,ht as i,st as l,Z as m,ft as n,mt as o,nt as p,ut as r,ct as s,dt as t,Y as u,Xe as v,fe as w,Pe as x,Q as y};