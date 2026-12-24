// Puffs, drifting motes and the dust devil. All soft round sprites.
import * as T from './vendor/three.module.min.js';
import { U } from './look.js';
import { rng } from './noise.js';
const frag = `varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=vC.a*pow(max(0.,1.-d),1.5);if(a<.004)discard;gl_FragColor=vec4(vC.rgb,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export class Puffs {
  constructor(n = 260) {
    this.n = n; this.p = []; const g = this.geo = new T.BufferGeometry(); this.pos = new Float32Array(n * 3); this.dat = new Float32Array(n * 2);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('dat', new T.BufferAttribute(this.dat, 2).setUsage(T.DynamicDrawUsage));
    this.px = { value: 800 };
    this.mesh = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPx: this.px, uHor: U.uHor, uMap: U.uMap }, vertexShader: 'attribute vec2 dat;uniform float uPx,uMap;uniform vec3 uHor;varying vec4 vC;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=dat.x*uPx/-v.z;vC=vec4(mix(vec3(.86,.5,.3),uHor,.45),dat.y*(1.-uMap*.8));}', fragmentShader: frag }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; for (let i = 0; i < n; i++) this.p.push({ t: 9, l: 1 }); this.k = 0;
  }
  puff(x, y, z, o = {}) { const { n = 8, spread = 1.4, up = .8, size = 1.2, life = 1.3, a = .5 } = o; for (let i = 0; i < n; i++) { const q = this.p[this.k = (this.k + 1) % this.n], h = Math.random() * 6.283, s = spread * (.4 + Math.random() * .8); q.x = x; q.y = y + .1; q.z = z; q.vx = Math.cos(h) * s; q.vz = Math.sin(h) * s; q.vy = up * Math.random(); q.t = 0; q.l = life * (.6 + Math.random() * .7); q.s = size * (.6 + Math.random() * .8); q.a = a; } }
  step(dt) { this.p.forEach((q, i) => { q.t += dt; const k = q.t / q.l; if (k >= 1) { this.dat[i * 2 + 1] = 0; return; } const f = Math.exp(-dt * 2.2); q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vx *= f; q.vz *= f; this.pos.set([q.x, q.y, q.z], i * 3); this.dat[i * 2] = q.s * (.6 + k * 1.7); this.dat[i * 2 + 1] = q.a * (1 - k) * Math.min(1, k * 8); }); this.geo.attributes.position.needsUpdate = this.geo.attributes.dat.needsUpdate = true; }
}
/** It thins out close to the camera, or driving past it would fog up the whole picture. */
export function makeDevil() {
  const n = 620, r = rng(21), s = new Float32Array(n * 4), g = new T.BufferGeometry(); for (let i = 0; i < n; i++) s.set([r(), r(), r(), r()], i * 4);
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('s', new T.BufferAttribute(s, 4));
  const u = { uPx: { value: 800 }, uTime: U.uTime, uHor: U.uHor, uMap: U.uMap, uLife: { value: 1 } };
  const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute vec4 s;uniform float uPx,uTime,uMap,uLife;uniform vec3 uHor;varying vec4 vC;
  void main(){float h=pow(s.x,1.35),y=fract(h+uTime*.05*(.5+s.w));float a=s.y*6.283+uTime*(5.2-3.*y)+y*5.;float R=(.28+y*y*2.6)*(.65+.5*s.z)+(1.-uLife)*(3.+9.*s.w);
  vec3 p=vec3(cos(a)*R+sin(y*4.+uTime*.7)*.9*y,y*13.*(1.-(1.-uLife)*.5),sin(a)*R+cos(y*3.+uTime*.6)*.8*y);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=(.7+y*2.3)*uPx/-v.z;
  vC=vec4(mix(vec3(.80,.40,.22),uHor,.25+.45*y),.2*smoothstep(0.,.06,y)*(1.-smoothstep(.7,1.,y))*uLife*(1.-uMap)*smoothstep(8.,24.,-v.z));}`, fragmentShader: frag }));
  m.frustumCulled = false; m.renderOrder = 4; return { m, u };
}
export function makeMotes() {
  const n = 240, r = rng(4), s = new Float32Array(n * 3), g = new T.BufferGeometry(); for (let i = 0; i < n * 3; i++) s[i] = r();
  g.setAttribute('position', new T.BufferAttribute(s, 3)); const u = { uPx: { value: 800 }, uTime: U.uTime, uAt: { value: new T.Vector3() }, uGlow: U.uGlow, uMap: U.uMap };
  const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `uniform float uPx,uTime,uMap;uniform vec3 uAt,uGlow;varying vec4 vC;void main(){vec3 b=vec3(70.,22.,70.);vec3 p=position*b+vec3(uTime*1.3,sin(uTime*.3+position.x*30.)*.6,uTime*.5);p=mod(p-uAt,b)-b*vec3(.5,.1,.5)+uAt;vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=.13*uPx/-v.z;vC=vec4(uGlow,.55*(1.-uMap));}`, fragmentShader: frag }));
  m.frustumCulled = false; m.renderOrder = 4; return { m, u };
}
