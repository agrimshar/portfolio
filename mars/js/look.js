// Light, air and colour. Every material in the world is passed through skin(), which adds two things:
// dusty Martian air, and the switch between what you see and what the robots know.
import * as T from './vendor/three.module.min.js';
import { lerp } from './noise.js';

const C = h => new T.Color(h);
export const INK = { void: '#0c0b0a', bone: '#f3efe9', oxide: '#e4572e', oxideBright: '#ff7a4d', earth: '#7fa6b8', signal: '#a5e3fb', graphite: '#2b2421' };

// one Martian day. Real sunsets there are blue, because fine dust scatters red light away from the sun.
//            sun height, sun bearing, sun colour, sun power, sky light, ground light, ambient, zenith, horizon, glow, glow size, haze, stars
const DAY = {
  morning: { el: 27, az: 122, sun: '#ffe9cf', pow: 3.3, sky: '#e9b9ae', gnd: '#a8543a', amb: 1.75, top: '#e2a583', hor: '#fdebd3', glow: '#fffaf0', size: 4, haze: .9, star: 0, env: .5 },
  noon: { el: 50, az: 150, sun: '#fff3e2', pow: 3.5, sky: '#eec0b0', gnd: '#a8543a', amb: 1.75, top: '#e6ae8c', hor: '#fce6cd', glow: '#fff8ec', size: 6, haze: .85, star: 0, env: .55 },
  late: { el: 21, az: 232, sun: '#ffd3a6', pow: 3.4, sky: '#cf9a9c', gnd: '#8e4230', amb: 1.45, top: '#c98364', hor: '#fbd0a6', glow: '#fff3e0', size: 4, haze: 1, star: 0, env: .42 },
  dusk: { el: 6, az: 258, sun: '#d9edf8', pow: 1.7, sky: '#8a7d98', gnd: '#6a2f28', amb: 1.45, top: '#3b2c3a', hor: '#b18a88', glow: '#c4ecfb', size: 7, haze: 1.2, star: .4, env: .28 },
  night: { el: 14, az: 258, sun: '#8fb8dc', pow: .9, sky: '#4a5678', gnd: '#3a1d20', amb: 1.7, top: '#0f0c14', hor: '#46343f', glow: '#5f87a0', size: 12, haze: 1, star: 1, env: .22 },
};

export const U = {
  uTime: { value: 0 },
  uSun: { value: new T.Vector3(0, 1, 0) }, uTop: { value: C('#fff') }, uHor: { value: C('#fff') }, uGlow: { value: C('#fff') }, uSize: { value: 5 }, uHaze: { value: 1 }, uStar: { value: 0 },
  uVoid: { value: C(INK.void) }, uMap: { value: 0 }, uMapAt: { value: new T.Vector3() }, uMapR: { value: 0 },
};

const AIR = /* glsl */`
uniform vec3 uSun,uTop,uHor,uGlow,uVoid,uMapAt;uniform float uSize,uHaze,uMap,uMapR,uTime;
vec3 skyAt(vec3 d){
  float h=max(d.y,0.),s=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uTop,1.-exp(-h*3.4));
  c=mix(c,uGlow,clamp(pow(s,uSize*9.)*.55+pow(s,uSize*2.2)*.3*exp(-h*2.2),0.,1.));
  return c;
}
float mapMask(vec3 p){float d=distance(p.xz,uMapAt.xz)+sin(atan(p.z-uMapAt.z,p.x-uMapAt.x)*9.)*.35;return uMap*(1.-smoothstep(uMapR-1.2,uMapR,d));}
vec3 breathe(vec3 c,vec3 p,float keep){
  vec3 v=p-cameraPosition;float d=length(v);v/=d;
  float f=1.-exp(-pow(d*.0052*uHaze,1.55));
  f*=mix(1.,.72,smoothstep(0.,14.,p.y)*(1.-smoothstep(120.,240.,d)));
  vec3 a=skyAt(normalize(vec3(v.x,max(v.y,.015),v.z)));
  c=mix(c,a,f);
  float m=mapMask(p);
  c=mix(c,mix(uVoid,c,keep),m);
  float edge=uMap*(1.-smoothstep(0.,1.6,abs(distance(p.xz,uMapAt.xz)-uMapR)))*step(uMapR,190.);
  return c+vec3(1.,.62,.4)*edge*.9;
}`;

/** keep: how much of a thing stays visible in the map view. Robots know where they are, so they stay. */
export function skin(m, keep = 0, extra) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, extra?.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + (extra?.vHead || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        w=instanceMatrix*w;
        #endif
        vW=(modelMatrix*w).xyz; }` + (extra?.vMain || ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + AIR + (extra?.fHead || ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (extra?.fColor || ''))
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.rgb=breathe(gl_FragColor.rgb,vW,${keep.toFixed(2)});` + (extra?.fOut || ''));
  };
  m.customProgramCacheKey = () => 'skin' + keep + (extra?.key || '');
  return m;
}

const std = (o, keep, extra) => skin(new T.MeshStandardMaterial({ roughness: .62, metalness: 0, ...o }), keep, extra);
export const M = {
  bone: std({ color: '#f1ebe2', roughness: .5 }, .92),
  shade: std({ color: '#d5cabd', roughness: .6 }, .92),
  graphite: std({ color: INK.graphite, roughness: .55 }, .8),
  oxide: std({ color: INK.oxide, roughness: .5 }, .95),
  glass: std({ color: '#15110f', roughness: .08, metalness: .3 }, .9),
  panel: std({ color: '#1d2a3c', roughness: .22, metalness: .35 }, .8),
  steel: std({ color: '#a79c92', roughness: .35, metalness: .6 }, .85),
  signal: std({ color: '#9fdcf5', emissive: '#7fd0f0', emissiveIntensity: .9, roughness: .4 }, 1),
  lamp: std({ color: '#fff3dc', emissive: '#ffcf8a', emissiveIntensity: .25, roughness: .5 }, 1),
  relic: std({ color: '#e0b99e', roughness: .85 }, 0),
  relicDark: std({ color: '#7d4b38', roughness: .9 }, 0),
  berry: std({ color: '#4a3a42', roughness: .35, metalness: .25 }, 0),
  leaf: std({ color: '#5f9a58', roughness: .7 }, .6),
  soil: std({ color: '#5b3322', roughness: .9 }, .5),
  ice: std({ color: '#bfe6f8', roughness: .12, metalness: .05, emissive: '#6fc4ee', emissiveIntensity: .3, flatShading: true }, .9),
  rock: std({ color: '#fff', roughness: .92, flatShading: true }, 0),
};

export function makeSky() {
  const star = new T.Mesh(new T.SphereGeometry(700, 48, 32), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vD;uniform float uStar;${AIR}
    float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    void main(){
      vec3 d=normalize(vD);vec3 c=skyAt(d);float s=dot(d,uSun);
      c=mix(c,vec3(1.),smoothstep(.99965,.99978,s)*.96);
      if(uStar>0.&&d.y>0.){vec3 q=d*150.;vec3 i=floor(q);float r=h31(i);if(r>.9945){float g=length(fract(q)-.5);c+=vec3(1.,.95,.9)*smoothstep(.34,.0,g)*uStar*smoothstep(.02,.35,d.y)*(.35+.65*h31(i+7.));}}
      c=mix(c,uVoid,uMap*smoothstep(0.,60.,uMapR-60.));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  star.renderOrder = -10; star.frustumCulled = false;
  return star;
}

export class Light {
  constructor(scene) {
    this.sun = new T.DirectionalLight('#fff', 3); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.camera.near = 10; s.camera.far = 220; s.bias = -.0006; s.normalBias = .12; s.radius = 3.5;
    this.hemi = new T.HemisphereLight('#fff', '#fff', 1); this.scene = scene;
    scene.add(this.sun, this.sun.target, this.hemi);
    this.now = { ...this.mix('morning', 'morning', 0) }; this.apply(this.now);
  }
  mix(a, b, t) {
    const A = DAY[a], B = DAY[b], o = {};
    for (const k in A) o[k] = typeof A[k] === 'number' ? lerp(A[k], B[k], t) : C(A[k]).lerp(C(B[k]), t);
    return o;
  }
  /** slide from wherever the light is to a named time of day */
  go(name, seconds = 6) { this.a = this.now; const t = DAY[name]; this.b = {}; for (const k in t) this.b[k] = typeof t[k] === 'number' ? t[k] : C(t[k]); this.t = 0; this.len = seconds; this.name = name; }
  update(dt) {
    if (!this.b) return;
    this.t = Math.min(1, this.t + dt / Math.max(.001, this.len)); const e = this.t * this.t * (3 - 2 * this.t), o = {};
    for (const k in this.a) o[k] = typeof this.a[k] === 'number' ? lerp(this.a[k], this.b[k], e) : this.a[k].clone().lerp(this.b[k], e);
    this.now = o; this.apply(o); if (this.t === 1) this.b = null;
  }
  apply(o) {
    const e = o.el * Math.PI / 180, a = o.az * Math.PI / 180;
    U.uSun.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    this.sun.color.copy(o.sun); this.sun.intensity = o.pow; this.hemi.color.copy(o.sky); this.hemi.groundColor.copy(o.gnd); this.hemi.intensity = o.amb;
    U.uTop.value.copy(o.top); U.uHor.value.copy(o.hor); U.uGlow.value.copy(o.glow); U.uSize.value = o.size; U.uHaze.value = o.haze; U.uStar.value = o.star;
    this.scene.environmentIntensity = o.env;
  }
  follow(p, r) {
    const c = this.sun.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); }
    const k = r / 512; const x = Math.round(p.x / k) * k, z = Math.round(p.z / k) * k;
    this.sun.target.position.set(x, 0, z); this.sun.position.copy(U.uSun.value).multiplyScalar(110).add(this.sun.target.position); this.sun.target.updateMatrixWorld();
  }
}
