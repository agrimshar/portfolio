// Lines drawn at a constant width on screen. Solid, or as a run of dots that flow along the line.
import * as T from './vendor/three.module.min.js';
import { U } from './look.js';
const MAX = 900;
export class Lines {
  constructor() {
    const g = this.geo = new T.BufferGeometry(), n = MAX * 4, id = new Uint32Array(MAX * 6), side = new Float32Array(n * 2);
    for (let i = 0; i < MAX; i++) { id.set([0, 1, 2, 2, 1, 3].map(k => i * 4 + k), i * 6); side.set([0, -1, 0, 1, 1, -1, 1, 1], i * 8); }
    this.a = new Float32Array(n * 3); this.b = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n * 4);
    g.setIndex(new T.BufferAttribute(id, 1)); g.setAttribute('side', new T.BufferAttribute(side, 2));
    for (const [k, w] of [['a', 3], ['b', 3], ['c', 4], ['s', 4]]) { const t = new T.BufferAttribute(this[k], w); t.setUsage(T.DynamicDrawUsage); g.setAttribute(k, t); }
    g.setAttribute('position', g.attributes.a);
    this.view = { value: new T.Vector2(1, 1) };
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uView: this.view, uTime: U.uTime },
      vertexShader: `attribute vec3 a,b;attribute vec4 c,s;attribute vec2 side;uniform vec2 uView;varying vec4 vC;varying vec3 vL;varying vec2 vS;
      void main(){vec4 A=projectionMatrix*modelViewMatrix*vec4(a,1.),B=projectionMatrix*modelViewMatrix*vec4(b,1.);
        float n=.12;if(A.w<n&&B.w<n){gl_Position=vec4(2.,2.,2.,1.);return;}if(A.w<n)A=mix(A,B,(n-A.w)/(B.w-A.w));if(B.w<n)B=mix(B,A,(n-B.w)/(A.w-B.w));
        vec2 p=A.xy/A.w*uView,q=B.xy/B.w*uView,d=q-p;d=length(d)>.001?normalize(d):vec2(1.,0.);float w=s.x*.5+1.5;
        vec4 P=side.x<.5?A:B;P.xy+=vec2(-d.y,d.x)*side.y*w*2./uView*P.w*.5*2.;P.z-=.003*P.w*min(1.,30./P.w);gl_Position=P;
        vC=c;vS=vec2(side.y*w,s.x);vL=vec3(mix(s.w,s.w+distance(a,b),side.x),s.y,s.z);}`,
      fragmentShader: `uniform float uTime;varying vec4 vC;varying vec3 vL;varying vec2 vS;
      void main(){float a=1.;float e=abs(vS.x);
        if(vL.y>0.){float k=max(length(vec2(dFdx(vL.x),dFdy(vL.x))),1e-5);float t=(fract(vL.x/vL.y-vL.z*uTime)-.5)*vL.y/k;a=1.-smoothstep(vS.y*.5-.7,vS.y*.5+.7,length(vec2(t,e)));}
        else a=1.-smoothstep(vS.y*.5-.6,vS.y*.5+.6,e);
        if(a*vC.a<.01)discard;gl_FragColor=vec4(vC.rgb,vC.a*a);
        #include <colorspace_fragment>
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.n = 0;
  }
  begin() { this.n = 0; }
  /** style: {c: Color, a: alpha, w: px, dash: metres between dots, flow: dots per second, at: distance along a longer line} */
  seg(p, q, o) {
    if (this.n >= MAX) return; const i = this.n++; const { c, a = 1, w = 2, dash = 0, flow = 0, at = 0 } = o;
    for (let k = 0; k < 4; k++) { const v = i * 4 + k; this.a.set([p.x, p.y, p.z], v * 3); this.b.set([q.x, q.y, q.z], v * 3); this.c.set([c.r, c.g, c.b, a], v * 4); this.s.set([w * (this.k || 1), dash, flow, at], v * 4); }
  }
  path(pts, o, from = 0, to = pts.length) { let at = o.at || 0; for (let i = from; i < to - 1; i++) { const p = pts[i], q = pts[i + 1]; this.seg(p, q, { ...o, at }); at += p.distanceTo(q); } }
  end() { this.geo.setDrawRange(0, this.n * 6); for (const k of ['a', 'b', 'c', 's']) { const t = this.geo.attributes[k]; t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4 * t.itemSize); t.needsUpdate = true; } }
}
