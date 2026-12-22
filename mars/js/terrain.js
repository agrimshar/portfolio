// The ground mesh, and the field of dots that is the robots' map of it.
import * as T from './vendor/three.module.min.js';
import { height, ground, slope, DUNES, PIT, ICE, REACH } from './land.js';
import { rng, noise, clamp } from './noise.js';
import { U, skin } from './look.js';

export function makeGround(quality = 1) {
  const N = quality > .8 ? 384 : 260, INNER = 66, k = .78;
  const warp = u => { const s = Math.sign(u), a = Math.abs(u); return a < k ? u / k * INNER : s * (INNER + (a - k) / (1 - k) * (INNER / k * (1 - k)) + Math.pow((a - k) / (1 - k), 2.2) * 330); };
  const X = new Float32Array(N + 1); for (let i = 0; i <= N; i++) X[i] = warp(i / N * 2 - 1);
  const n = (N + 1) ** 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), id = new Uint32Array(N * N * 6);
  for (let j = 0, p = 0; j <= N; j++) for (let i = 0; i <= N; i++, p += 3) { pos[p] = X[i]; pos[p + 1] = height(X[i], X[j]); pos[p + 2] = X[j]; }
  const h = (i, j) => pos[(clamp(j, 0, N) * (N + 1) + clamp(i, 0, N)) * 3 + 1], v = new T.Vector3();
  for (let j = 0, p = 0; j <= N; j++) for (let i = 0; i <= N; i++, p += 3) {
    const a = Math.max(0, i - 1), b = Math.min(N, i + 1), c = Math.max(0, j - 1), d = Math.min(N, j + 1);
    v.set(-(h(b, j) - h(a, j)) / (X[b] - X[a]), 1, -(h(i, d) - h(i, c)) / (X[d] - X[c])).normalize(); nor[p] = v.x; nor[p + 1] = v.y; nor[p + 2] = v.z;
  }
  // how steep each spot is, blurred a little so rock and sand meet on a soft edge
  let st = new Float32Array((N + 1) ** 2), tmp = new Float32Array((N + 1) ** 2); for (let i = 0; i < st.length; i++) st[i] = 1 - nor[i * 3 + 1];
  for (let pass = 0; pass < 2; pass++) { for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { let s = 0, w = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I > N || J > N) continue; const k = (a ? 1 : 2) * (b ? 1 : 2); s += st[J * (N + 1) + I] * k; w += k; } tmp[j * (N + 1) + i] = s / w; } [st, tmp] = [tmp, st]; }
  for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if ((i + j) & 1) id.set([a, c, b, b, c, d], q); else id.set([a, c, d, a, d, b], q); q += 6; }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('steep', new T.BufferAttribute(st, 1)); geo.setIndex(new T.BufferAttribute(id, 1));

  // tiling noise for the sand
  const S = 256, d = new Uint8Array(S * S * 4), r = rng(3);
  for (let y = 0, p = 0; y < S; y++) for (let x = 0; x < S; x++, p += 4) {
    const f = (w, o) => { let s = 0; for (const [a, b] of [[0, 0], [S, 0], [0, S], [S, S]]) { const X = x - a, Y = y - b, wx = 1 - Math.abs(X) / S, wy = 1 - Math.abs(Y) / S; s += noise(X * w + o, Y * w + o) * wx * wy; } return s; };
    d[p] = 128 + f(.03, 5) * 150; d[p + 1] = 128 + f(.11, 40) * 150; d[p + 2] = 90 + r() * 120; d[p + 3] = 255;
  }
  const tex = new T.DataTexture(d, S, S); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;

  const col = h => ({ value: new T.Color(h) });
  const mat = skin(new T.MeshStandardMaterial({ roughness: .95, metalness: 0 }), 0, {
    key: 'ground', uniforms: { tN: { value: tex }, cSand: col('#dba17c'), cPale: col('#efcdae'), cRust: col('#c47d5a'), cRock: col('#ab5a3c'), cDark: col('#793a29'), cIce: col('#bfe4f4'), uPit: { value: new T.Vector3(PIT.x, 0, PIT.z) }, uIce: { value: new T.Vector3(ICE.x, 0, ICE.z) } },
    vHead: 'varying float vS;attribute float steep;', vMain: 'vS=steep;',
    fHead: 'varying float vS;uniform sampler2D tN;uniform vec3 cSand,cPale,cRust,cRock,cDark,cIce,uPit,uIce;float gIce;',
    fColor: `{
      float st=vS;
      vec3 a=texture2D(tN,vW.xz*.0065).rgb,b=texture2D(tN,vW.xz*.041).rgb,g=texture2D(tN,vW.xz*.31).rgb;
      float m=(a.r-.5)*1.6+(b.g-.5)*.3;
      vec3 c=mix(cSand,cPale,smoothstep(-.12,.5,m+.12));
      c=mix(c,cRust,smoothstep(.0,.55,-m+.05)*.62);
      float s1=texture2D(tN,vec2(vW.y*.031+m*.012,.37)).r,s2=texture2D(tN,vec2(vW.y*.12+m*.03,.71)).g,s3=texture2D(tN,vec2(vW.y*.047,.13)).r;
      vec3 k=mix(cDark,cRock,smoothstep(.34,.62,s1+(s2-.5)*.5));k=mix(k,cRust,smoothstep(.52,.72,s3)*.75);k=mix(k,cPale,smoothstep(.66,.74,s2)*.3);
      c=mix(c,k,smoothstep(.1,.36,st+(b.g-.5)*.06));
      c=mix(c,cPale,smoothstep(3.5,9.,vW.y)*(1.-smoothstep(.05,.2,st))*.55);
      c*=.965+(g.b-.5)*.12;
      c*=mix(1.,.05,smoothstep(-.4,-4.5,vW.y)*(1.-smoothstep(4.,5.,distance(vW.xz,uPit.xz))));
      float di=distance(vW.xz,uIce.xz)+(a.g-.5)*3.+(b.g-.5)*4.5;gIce=1.-smoothstep(3.6,5.2,di);c=mix(c,cIce*(.86+.2*b.r),gIce*.93);
      diffuseColor.rgb=c;
    }` });
  const mesh = new T.Mesh(geo, mat); mesh.receiveShadow = true; mesh.castShadow = true; mesh.frustumCulled = false;
  return mesh;
}

// ---- what the robots know
export const G = 128;                             // one cell per metre
const cell = (x, z) => { const i = Math.floor(x + 64), j = Math.floor(z + 64); return i < 0 || j < 0 || i >= G || j >= G ? -1 : j * G + i; };
export class Knowledge {
  constructor() {
    this.seen = new Uint8Array(G * G); this.shared = new Uint8Array(G * G); this.data = new Uint8Array(G * G * 4);
    this.tex = new T.DataTexture(this.data, G, G); this.tex.magFilter = this.tex.minFilter = T.LinearFilter; this.tex.needsUpdate = true;
    this.live = []; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) if (Math.hypot(i - 63.5, j - 63.5) < REACH + 5) this.live.push(j * G + i);
    this.nSeen = this.nShared = 0; this.version = 0; this.sharedVersion = 0;
  }
  look(x, z, r) {
    let n = 0; const R = Math.ceil(r), k0 = cell(x, z); if (k0 < 0) return 0;
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { if (a * a + b * b > r * r) continue; const k = cell(x + a, z + b); if (k >= 0 && !this.seen[k]) { this.seen[k] = 1; n++; } }
    if (n) { this.nSeen += n; this.version++; } return n;
  }
  /** pass on up to n cells across the mesh, nearest to (x,z) first is not needed: order is just the grid */
  share(n) {
    if (this.nShared === this.nSeen) return 0; let c = 0;
    for (let q = 0; q < this.live.length && c < n; q++) { this.ptr = ((this.ptr || 0) + 37) % this.live.length; const k = this.live[this.ptr]; if (this.seen[k] && !this.shared[k]) { this.shared[k] = 1; c++; } }
    if (!c && this.nShared < this.nSeen) for (const k of this.live) if (this.seen[k] && !this.shared[k]) { this.shared[k] = 1; if (++c >= n) break; }
    this.nShared += c; if (c) this.sharedVersion++; return c;
  }
  knows(x, z) { const k = cell(x, z); return k >= 0 && this.seen[k] === 1; }
  told(x, z) { const k = cell(x, z); return k >= 0 && this.shared[k] === 1; }
  get part() { return this.nSeen / this.live.length; }
  update(dt) {
    const d = this.data, up = dt * 420, ds = dt * 300; let dirty = false;
    for (const k of this.live) { const p = k * 4; if (this.seen[k] && d[p] < 255) { d[p] = Math.min(255, d[p] + up + 1); dirty = true; } if (this.shared[k] && d[p + 1] < 255) { d[p + 1] = Math.min(255, d[p + 1] + ds + 1); dirty = true; } }
    if (dirty) this.tex.needsUpdate = true;
  }
}

/** Points on a fixed grid over the ground, plus any extra surface points (rocks). Size says "known", colour says "can I drive on it". */
export function makeDots(know, extra = [], quality = 1) {
  const s = quality > .8 ? .5 : .64, P = [], A = [];
  for (let z = -61; z <= 61; z += s) for (let x = -61; x <= 61; x += s) { if (Math.hypot(x, z) > REACH + 4) continue; P.push(x, ground(x, z) + .06, z); A.push(clamp((slope(x, z) - .62) * 5), 0); }
  for (const e of extra) { P.push(e[0], e[1], e[2]); A.push(.35, 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('kind', new T.Float32BufferAttribute(A, 2));
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...U, tK: { value: know.tex }, uPx: { value: 800 }, uDay: { value: .5 }, uUnit: { value: s } },
    vertexShader: `attribute vec2 kind;uniform sampler2D tK;uniform float uPx,uDay,uUnit,uTime,uMap,uMapR;uniform vec3 uMapAt;varying vec4 vC;
    void main(){
      vec4 k=texture2D(tK,(position.xz+64.)/128.);
      float d=distance(position.xz,uMapAt.xz),m=uMap*(1.-smoothstep(uMapR-1.,uMapR,d));
      float a=clamp(k.r,0.,1.),pop=a+sin(a*3.14159)*.9;
      vec3 p=position;p.y+=sin(a*3.14159)*.55;
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_Position.z-=.0022*gl_Position.w*min(1.,30./-v.z);
      float lit=mix(.44,.62,smoothstep(0.,7.,position.y))*(1.+.12*sin(position.x*.9+position.z*.6+uTime*1.1)*m);
      float open_=(1.-kind.y)*smoothstep(11.,15.,distance(position.xz,vec2(-27.,14.)));float w=mix(.27*uDay*open_,lit,m)*pop*uUnit*(1.-.35*kind.y);
      gl_PointSize=min(w*uPx/-v.z,24.);
      vec3 flat_=mix(vec3(.60,.44,.34),vec3(.98,.86,.74),smoothstep(-1.5,4.,position.y)),steep=vec3(.86,.17,.05);
      vec3 c=mix(flat_,steep,kind.x);
      c=mix(vec3(.34,.62,.78),c,mix(1.,smoothstep(.1,.9,k.g),m));
      float ring=m*(1.-smoothstep(0.,7.,uMapR-d))*step(uMapR,180.);
      c=mix(mix(vec3(1.,.93,.84),vec3(1.,.55,.3),kind.x*.8),c,m)+ring*.5;
      vC=vec4(c,mix(.62*uDay,1.,m)*smoothstep(.02,.25,a)*(1.-smoothstep(90.,150.,-v.z)*.6));
      if(a<.02)gl_Position=vec4(2.,2.,2.,1.);
    }`,
    fragmentShader: `varying vec4 vC;void main(){float d=length(gl_PointCoord-.5);float a=1.-smoothstep(.36,.5,d);if(a<.02)discard;gl_FragColor=vec4(vC.rgb,vC.a*a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 2; return p;
}
