// The models on the page. One small renderer takes turns drawing whichever sections are on screen.
import * as T from './vendor/three.module.min.js';
import { U, M, makeSky } from './look.js';
import { makeScout, makeRelay, makeRover, shard, stone } from './models.js';
import { Lines } from './lines.js';
import { noise, clamp, damp, smooth, lerp, rng } from './noise.js';
import { sound } from './sound.js';
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), col = h => new T.Color(h);
const spinRotors = (s, dt, k = 34) => s.rotors.forEach(o => o.r.rotation.y += o.dir * dt * k);

class View {
  constructor(st, canvas) {
    this.st = st; this.cv = canvas; this.cx = canvas.getContext('2d'); this.s = new T.Scene(); this.cam = new T.PerspectiveCamera(28, 1, .1, 200); this.t = 0; this.yaw = 0; this.vy = 0; this.drag = null; this.on = false;
    this.s.environment = st.env; this.s.environmentIntensity = .55; this.sun = new T.DirectionalLight('#fff4e4', 3.2); this.sun.position.set(-6, 11, 7); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.radius = 5; this.sun.shadow.bias = -.0008; this.sun.shadow.normalBias = .03; const c = this.sun.shadow.camera; c.left = c.bottom = -10; c.right = c.top = 10; c.far = 50; this.hemi = new T.HemisphereLight('#ffe9da', '#d08a68', 1.5); this.s.add(this.sun, this.hemi);
    let moved = 0; const aim = e => { const r = canvas.getBoundingClientRect(); this.ptr = [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; };
    canvas.addEventListener('pointerdown', e => { aim(e); this.drag = [e.clientX, e.clientY]; this.vy = moved = 0; this.at = performance.now(); this.awake = 3; });
    addEventListener('pointermove', e => { if (this.on && e.target === canvas) aim(e); if (!this.drag) return; const d = e.clientX - this.drag[0], n = performance.now(); moved += Math.abs(d) + Math.abs(e.clientY - this.drag[1]); this.drag = [e.clientX, e.clientY]; this.vy = lerp(this.vy, d * 10 / Math.max(6, n - this.at), .5); this.at = n; this.yaw += d * .01; });
    const up = e => { if (performance.now() - this.at > 90) this.vy = 0; if (this.drag && moved < 7 && e.type === 'pointerup' && e.target === canvas) this.tap?.(); this.drag = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => this.ptr = null);
    if (this.tap) { // the same things without a mouse: arrows turn it, Enter or Space presses it
      canvas.tabIndex = 0; canvas.setAttribute('role', 'button');
      canvas.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) this.vy = k * 1.6; else if (e.key === 'Enter' || e.key === ' ') this.tap(true); else return; e.preventDefault(); this.awake = 3; });
    }
  }
  floor(y, o = .22, c = '#5a1f0c') { const m = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: o, color: c })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; this.s.add(m); }
  step(dt) { this.t += dt; this.w = this.cv.clientWidth; this.h = this.cv.clientHeight; if (!this.drag) { this.yaw += this.vy * dt; this.vy *= Math.exp(-dt * 4); } this.update(dt); this.cam.aspect = this.w / this.h; }
  pick(list) { const r = new T.Raycaster(); r.setFromCamera(new T.Vector2(...this.ptr), this.cam); let b = null, bd = 1e9; for (const [o, p, R] of list) { const d = r.ray.distanceToPoint(p); if (d < R && d < bd) { bd = d; b = o; } } return b; }
}

class ScoutView extends View {
  constructor(...a) { super(...a); const s = this.o = makeScout(); this.s.add(s.g); this.floor(-2.6, .2); this.yaw = .62; this.flip = 0; s.disc.uniforms.uA.value = 1; }
  tap() { if (!this.flip) { this.flip = .001; sound.flip(); } }
  update(dt) {
    const s = this.o, t = this.t, st = this.st.still; if (!this.drag && !st) this.yaw += dt * .13; s.g.rotation.y = this.yaw; s.g.position.y = st ? 0 : Math.sin(t * 1.5) * .12; spinRotors(s, dt, st ? 0 : 26); let z = Math.sin(t * 1.1) * .03; if (this.flip) { this.flip += dt / .8; const f = clamp(this.flip); z += f * f * (3 - 2 * f) * Math.PI * 2; s.g.position.y += Math.sin(f * Math.PI) * 1.1; if (this.flip >= 1) this.flip = 0; } s.body.rotation.z = z; s.body.rotation.x = -.04 - clamp(this.vy * .01, -.4, .4); s.eye.rotation.y = this.ptr ? damp(s.eye.rotation.y, clamp(-this.ptr[0] * .6, -.6, .6), 6, dt) : damp(s.eye.rotation.y, Math.sin(t * .5) * .4, 3, dt);
    const n = Math.max(1, 1.5 / (this.w / this.h || 1.5)); this.cam.position.set(0, 3.1 * n, 10.4 * n); this.cam.lookAt(0, -.2, 0);
  }
}

class MeshView extends View {
  constructor(st, cv) {
    super(st, cv); this.floor(0, .2, '#0d3a4e'); this.hemi.groundColor.set('#8cc3da'); this.hemi.color.set('#f0fbff'); this.lines = new Lines(); this.s.add(this.lines.mesh);
    const r = this.r = makeRover(); r.g.position.set(-5.4, 0, 1.3); r.g.rotation.y = -2.2; r.g.scale.setScalar(.82); this.s.add(r.g); const s = this.o = makeScout(); s.g.scale.setScalar(.85); this.s.add(s.g);
    this.n = [[-2.3, -2], [-1.7, 2.6], [.6, .3], [2.5, -2.6], [2.7, 2.5]].map(([x, z], i) => { const o = makeRelay(); o.g.position.set(x, 0, z); o.g.rotation.y = i * 1.3; this.s.add(o.g); return { o, p: v3(x, 2.68, z), up: true, wob: 0, lean: i === 3 ? -.5 : .5 }; });
    this.a = { p: v3(-5.9, 2.4, .8), up: true }; this.b = { p: v3(5.3, 3.5, -.2), up: true }; this.spots = this.n.map(n => [n, n.p.clone().setY(1.2), 1.35]);
    s.g.position.set(5.3, 3.52, -.2); this.box = [...this.n.map(n => n.o.g), r.g, s.g].map(g => { const b = new T.Box3().setFromObject(g), c = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) c.push(v3(x, y, z)); return c; });
    this.say = document.getElementById('meshState'); this.text = this.say.firstElementChild; this.say.onclick = () => this.press(this.who); this.gone = 0;
  }
  tap(key) { this.press(key ? this.n.find(n => !n.up) || this.who : this.pick(this.spots)); }
  press(k) { if (!k) return; this.used = this.hot.has(k); k.up = !k.up; k.wob = 1; k.o.lamp.emissiveIntensity = k.up ? .9 : 0; k.o.lamp.color.set(k.up ? '#9fdcf5' : '#40464a'); k.up ? sound.fix() : sound.zap(); this.last = k; this.awake = 3; }
  step(dt) { super.step(dt); if (this.w) this.note(dt); }
  /** The message hangs on the relay it's about, like a flag on a pole. It tries above and below, and picks the spot that covers the least. */
  note(dt) {
    const { w, h, cam, say, who, box, L } = this, fade = go => go && this.held && !this.st.still && (this.gone += dt) < .14; if (fade(who !== this.held)) return say.classList.remove('on');
    if (this.text.textContent !== this.msg) this.text.textContent = this.msg; const W = say.offsetWidth, H = say.offsetHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const at = p => { const q = p.clone().project(cam); return [(q.x + 1) / 2 * w, (1 - q.y) / 2 * h]; };
    const B = box.map(c => { const p = c.map(at), X = p.map(q => q[0]), Y = p.map(q => q[1]); return { l: Math.min(...X), r: Math.max(...X), t: Math.min(...Y), b: Math.max(...Y) }; }), S = L.map(([a, b]) => [at(a.p), at(b.p)].sort((a, b) => a[0] - b[0])), on = ([a, b], x) => lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0] || 1)));
    const me = B[this.n.indexOf(who)], tip = at(who.o.tip.getWorldPosition(v3())), foot = at(who.p.clone().setY(0));
    const spot = (up, k) => { // k slides the flag to one side of its pole
      const X = up ? tip[0] : foot[0], x = clamp(X - W / 2 + k * (W / 2 - 18), 12, w - W - 12), l = x - 6, r = x + W + 6, Y = [...B.filter(b => b.r > l && b.l < r).map(b => up ? b.t : b.b), ...S.filter(s => s[1][0] > l && s[0][0] < r).flatMap(s => [on(s, l), on(s, r)])];
      const y = clamp(up ? Math.min(tip[1] - 14, ...Y) - 8 - H : Math.max(foot[1], ...Y) + 10, 0, h - H), hit = B.filter(b => b.r > l && b.l < r && b.b > y - 2 && b.t < y + H + 2).length, past = B.filter(b => b !== me && X > b.l && X < b.r && (up ? b.t < me.t : b.b > me.b)).length, cross = S.filter(s => X > s[0][0] && X < s[1][0] && (up ? on(s, X) < tip[1] - 6 : on(s, X) > foot[1])).length;
      return { up, k, X, x, y, end: up ? tip[1] - 9 : foot[1] + 5, cost: hit * 20 + past * 9 + cross * 3 + Math.abs(k) - (who === this.held && up === this.up && k === this.k) };
    };
    const b = [spot(true, 0), spot(false, 0), spot(true, -1), spot(true, 1), spot(false, -1), spot(false, 1)].reduce((a, b) => b.cost < a.cost ? b : a), moved = who !== this.held || b.up !== this.up || b.k !== this.k; if (fade(moved && who === this.held)) return say.classList.remove('on');
    this.held = who; this.up = b.up; this.k = b.k; this.gone = 0; const y = this.y = moved || this.st.still ? b.y : damp(this.y, b.y, 14, dt), px = v => Math.round(v * 2) / 2 + 'px';
    say.style.transform = `translate(${px(b.x)},${px(y)})`; for (const [k, v] of [['--x', b.X - b.x], ['--y', b.up ? H : b.end - y], ['--h', Math.max(0, b.up ? b.end - y - H : y - b.end)]]) say.style.setProperty(k, px(v)); say.classList.add('on');
  }
  update(dt) {
    const N = [this.a, ...this.n, this.b], on = N.filter(n => n.up), R = 5.6, L = [], from = new Map([[this.a, null]]), q = [this.a]; spinRotors(this.o, dt, this.st.still ? 0 : 26); this.b.p.y = 3.4 + Math.sin(this.t * 1.4) * .12; this.o.g.position.copy(this.b.p); this.o.g.rotation.y = 1.2 + Math.sin(this.t * .4) * .2; this.r.head.rotation.y = Math.sin(this.t * .5) * .6 - .3;
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) if (on[i].p.distanceTo(on[j].p) < R && !(on[i] === this.a && on[j] === this.b)) L.push([on[i], on[j]]); L.sort((x, y) => x[0].p.distanceTo(x[1].p) - y[0].p.distanceTo(y[1].p));
    while (q.length) { const n = q.shift(); for (const [x, y] of L) { const o = x === n ? y : y === n ? x : null; if (o && !from.has(o)) { from.set(o, n); q.push(o); } } } const hot = []; let k = this.b; while (from.get(k)) { hot.push([from.get(k), k]); k = from.get(k); }
    this.lines.view.value.set(this.st.W, this.st.H); this.lines.begin(); for (const [x, y] of L) this.lines.seg(x.p, y.p, { c: col('#ffffff'), a: .55, w: 1.6 * this.st.d }); let at = 0; for (const [x, y] of hot.reverse()) { this.lines.seg(x.p, y.p, { c: col('#e4572e'), a: 1, w: 7 * this.st.d, dash: .62, flow: this.st.still ? 0 : 3, at }); at += x.p.distanceTo(y.p); } this.lines.end();
    for (const n of this.n) { n.wob = Math.max(0, n.wob - dt * 1.4); const w = Math.sin(n.wob * 22) * n.wob * n.wob; n.o.body.scale.set(1 + w * .1, 1 - w * .15, 1 + w * .1); n.o.body.rotation.z = damp(n.o.body.rotation.z, n.up ? 0 : n.lean, 7, dt); }
    this.L = L; this.hot = new Set(hot.flat()); const k1 = this.last, cut = !hot.length; this.who = cut && k1.up ? this.n.find(n => !n.up) : k1 || this.n[0]; if (this.ptr) this.cv.style.cursor = !this.drag && this.pick(this.spots) ? 'pointer' : '';
    this.msg = cut ? 'Cut off. Press to fix it' : !k1 ? 'Press a relay to break it' : k1.up ? 'Working again' : this.used ? 'Went around it' : 'Didn\'t need that one';
    const y = this.yaw = clamp(this.yaw, -.7, .7), n = Math.max(1, 1.64 / (this.w / this.h || 1.64)), d = 21.5 * n, a = Math.sin(y), c = Math.cos(y); this.cam.position.set(a * d * .82 + c * .15, d * .5 + .5, c * d * .82 - a * .15); this.cam.lookAt(c * .15, 1.7, -a * .15);
  }
}

class VisionView extends View {
  constructor(st, cv) {
    super(st, cv); const N = 118, s = .19, P = [], K = this.K = new Float32Array(N * N), h = this.h3 = (x, z) => { let y = noise(x * .22 + 3, z * .22) * 2.1 + noise(x * .8, z * .8) * .22; for (const [a, b, r, k] of [[-4.2, -3, 2.3, 3.4], [4.6, -4.8, 2.8, 4.2], [5.8, 3.4, 1.3, 1.5], [-6.4, 4.2, 1.5, 1.8]]) y += k * smooth(r * 1.25, r * .55, Math.hypot(x - a, z - b)); const c = Math.hypot(x - .6, z - 1.8) / 2.2; if (c < 2) y += c < 1 ? (c * c - 1) * 1.1 + .4 : .4 * Math.exp(-((c - 1) ** 2) * 9); return y; };
    const A = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i - N / 2) * s, z = (j - N / 2) * s, y = h(x, z); P.push(x, y, z); A.push(clamp((Math.hypot(h(x + .15, z) - h(x - .15, z), h(x, z + .15) - h(x, z - .15)) / .3 - .75) * 1.6)); }
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('st', new T.Float32BufferAttribute(A, 1)); g.setAttribute('k', new T.BufferAttribute(K, 1).setUsage(T.DynamicDrawUsage)); this.P = P; this.u = { uPx: { value: 1 } };
    this.pts = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'attribute float st,k;uniform float uPx;varying vec4 c;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float a=min(k,1.),hot=smoothstep(1.,2.,k);float e=smoothstep(11.,8.,length(position.xz));gl_PointSize=(.055+.05*smoothstep(-1.,3.5,position.y)+.06*hot)*(.35+.65*a)*uPx/-v.z;vec3 b=mix(vec3(.55,.38,.28),vec3(1.,.9,.8),smoothstep(-1.2,3.2,position.y));b=mix(b,vec3(.9,.2,.06),st);c=vec4(mix(b,vec3(.75,.93,1.),hot*.85),(.13+.87*a)*e);}', fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5);float a=1.-smoothstep(.36,.5,d);if(a*c.a<.02)discard;gl_FragColor=vec4(c.rgb,c.a*a);\n#include <colorspace_fragment>\n}' })); this.s.add(this.pts);
    this.o = makeScout(); this.o.g.scale.setScalar(.62); this.s.add(this.o.g); this.lines = new Lines(); this.s.add(this.lines.mesh); this.look = v3(-6, 0, 3); this.yaw = .5; this.hemi.color.set('#cfd8e6'); this.hemi.groundColor.set('#5a3a2c'); if (st.still) K.fill(1); this.t = st.still ? 11 : 17; for (let t = 0; t < 17; t += .2) { const x = Math.sin(t * .37) * 6.6, z = Math.cos(t * .53) * 5.4; for (let i = 0; i < K.length; i++) if (Math.max(Math.abs(P[i * 3] - x), Math.abs(P[i * 3 + 2] - z)) < 2.1) K[i] = 1; }
  }
  update(dt) {
    const t = this.t, want = v3(Math.sin(t * .37) * 6.6, 0, Math.cos(t * .53) * 5.4); if (this.ptr && !this.drag) { const r = new T.Raycaster(); r.setFromCamera(new T.Vector2(...this.ptr), this.cam); const q = r.ray.intersectPlane(new T.Plane(v3(0, 1, 0), -.6), v3()); if (q) { this.pts.worldToLocal(q); if (q.length() < 10.5) want.copy(q); } }
    const l = this.look; l.x = damp(l.x, want.x, 2.2, dt); l.z = damp(l.z, want.z, 2.2, dt); const K = this.K, P = this.P, R = 2.1; for (let i = 0; i < K.length; i++) { const d = Math.max(Math.abs(P[i * 3] - l.x), Math.abs(P[i * 3 + 2] - l.z)); if (d < R) K[i] = Math.min(2, K[i] + dt * 5); else if (K[i] > 1) K[i] = Math.max(1, K[i] - dt * .9); } this.g.attributes.k.needsUpdate = true;
    const n = Math.max(1, 1.5 / (this.w / this.h || 1.5)), d = 25 * n, y = this.yaw + (this.st.still ? 0 : Math.sin(t * .1) * .12); this.pts.rotation.y = y; const top = this.h3(l.x, l.z), p = v3(l.x, Math.max(5.6, top + 2.6) + Math.sin(t * 1.5) * .1, l.z); const rot = q => q.applyAxisAngle(v3(0, 1, 0), y); rot(p);
    p.z = Math.max(p.z, d * .8 - (d * .6 - 1.1 - p.y) / Math.tan(Math.atan((d * .6 - 1.7) / (d * .8)) - .235)); // over the tall hill it comes towards you, or it would fly out of the top of the picture
    this.lines.view.value.set(this.st.W, this.st.H); this.lines.begin(); const eye = p.clone().add(v3(0, -.1, 0)), C = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) C.push(rot(v3(l.x + a * R, this.h3(l.x + a * R, l.z + b * R) + .08, l.z + b * R))); C.forEach((c, i) => { this.lines.seg(eye, c, { c: col('#bfe9fb'), a: .5, w: 1.4 * this.st.d }); this.lines.seg(c, C[(i + 1) % 4], { c: col('#bfe9fb'), a: .85, w: 1.8 * this.st.d }); }); this.lines.end();
    const s = this.o; s.g.position.copy(p); s.g.rotation.y = y + Math.atan2(l.x - want.x, l.z - want.z) * .0 + .6; s.body.rotation.x = clamp((want.z - l.z) * .04, -.3, .3); s.body.rotation.z = clamp((l.x - want.x) * .04, -.3, .3); spinRotors(s, dt, this.st.still ? 0 : 26);
    this.cam.position.set(0, d * .6, d * .8); this.cam.lookAt(0, 1.7, 0); this.u.uPx.value = this.st.H / (2 * Math.tan(14 * Math.PI / 180));
  }
}

class ToyView extends View {
  constructor(st, cv) {
    super(st, cv); this.has = { scout: true, mesh: true, vision: true }; const RAD = 9.6, h = this.h3 = (x, z) => { let y = noise(x * .24, z * .24) * .5 + noise(x * .7, z * .7) * .08; const dx = Math.abs(x + .4 - Math.sin(z * .4) * .9 + noise(z * .9, x * .5) * .7), gap = 1 - Math.exp(-(((z - 4.7) / 1.9) ** 4)); y = lerp(y, y * .4 + 2.3 * (smooth(2.3, 1.7, dx) * .22 + smooth(1.65, .75, dx) * .78) * gap * (1 + noise(z * .5, 2) * .3), smooth(2.4, 1.8, dx) * gap); const d = Math.hypot(x - 5.4, z + 2.4) / 1.9; if (d < 2) y += d < 1 ? (d * d - 1) * .55 : 0; y = lerp(y, .1, smooth(3.6, 2.5, Math.hypot(x + 5.4, z + .8))); return y; };
    // the island
    const A = 150, Q = 60, p = [], c = [], id = [], sand = col('#dfa884'), pale = col('#f2cfb0'), rock = col('#9c5238'), dark = col('#6f3424'), k = v3(); const edge = a => RAD * (1 + noise(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7) * .16 + noise(Math.cos(a) * 6, Math.sin(a) * 6) * .03);
    for (let i = 0; i <= Q; i++) for (let j = 0; j <= A; j++) { const a = j / A * Math.PI * 2, r = edge(a) * i / Q, x = Math.cos(a) * r, z = Math.sin(a) * r, y = h(x, z); p.push(x, y, z); const sl = Math.hypot(h(x + .1, z) - h(x - .1, z), h(x, z + .1) - h(x, z - .1)) / .2; const q = sand.clone().lerp(pale, clamp(.4 + noise(x * .5, z * .5) * 1.2)); q.lerp(rock.clone().lerp(dark, .5 + .5 * Math.sin(y * 9)), smooth(.55, 1.1, sl)); const di = Math.hypot(x - 5.4, z + 2.4) + noise(x * 2, z * 2) * .5; q.lerp(col('#cdeaf6'), smooth(1.25, .95, di)); c.push(q.r, q.g, q.b); }
    const top = p.length / 3; for (let i = 1; i <= 16; i++) for (let j = 0; j <= A; j++) { const a = j / A * Math.PI * 2, f = i / 16, r = edge(a) * (1 - f * f * .62 - f * .1) * (1 + noise(a * 5 + i * .2, i * .55) * .06), x = Math.cos(a) * r, z = Math.sin(a) * r; p.push(x, lerp(h(Math.cos(a) * edge(a), Math.sin(a) * edge(a)), -3, f), z); const q = rock.clone().lerp(dark, clamp(.45 + .5 * Math.sin(f * 21 + noise(a * 2, 1) * 2) + f * .3)).lerp(sand, smooth(.14, 0, f) * .7); c.push(q.r, q.g, q.b); }
    const quad = (o, n) => { for (let i = 0; i < n; i++) for (let j = 0; j < A; j++) { const a = o + i * (A + 1) + j, b = a + 1, d = a + A + 1, e = d + 1; id.push(a, b, d, b, e, d); } }; quad(0, Q); { const last = Q * (A + 1); for (let j = 0; j < A; j++) { const a = last + j, b = a + 1, d = top + j, e = d + 1; id.push(a, b, d, b, e, d); } } quad(top, 15); const bot = p.length / 3; p.push(0, -3.4, 0); c.push(dark.r, dark.g, dark.b); for (let j = 0; j < A; j++) { const a = top + 15 * (A + 1) + j; id.push(a, a + 1, bot); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(id); g.computeVertexNormals(); const isle = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); isle.castShadow = isle.receiveShadow = true; const W = this.W3 = new T.Group(); this.s.add(W); W.add(isle);
    const put = (o, x, z, s = 1, y = 0) => { o.position.set(x, h(x, z) + y, z); o.scale.setScalar(s); W.add(o); return o; }, mesh = (geo, m, x, y, z, G) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
    const dome = new T.Group(); mesh(new T.SphereGeometry(1.5, 40, 20, 0, 7, 0, Math.PI / 2), M.bone, 0, .15, 0, dome); mesh(new T.CylinderGeometry(1.56, 1.64, .28, 40), M.shade, 0, .06, 0, dome); const ring = mesh(new T.TorusGeometry(1.51, .045, 8, 48), M.oxide, 0, .3, 0, dome); ring.rotation.x = Math.PI / 2; mesh(new T.CylinderGeometry(.3, .36, .2, 24), M.graphite, 0, 1.66, 0, dome); for (const a of [.2, .9, -.5]) { const f = mesh(new T.SphereGeometry(.24, 20, 14), M.lamp, Math.sin(a) * 1.3, .85, Math.cos(a) * 1.3, dome); f.scale.set(1, 1, .5); f.rotation.y = a; } mesh(new T.CylinderGeometry(.03, .05, 2.8, 10), M.graphite, -1.5, 1.4, -.9, dome); mesh(new T.SphereGeometry(.14, 18, 12), M.signal, -1.5, 2.85, -.9, dome); put(dome, -5.6, -1); this.base = v3(-7.1, h(-7.1, -1.9) + 2.85, -1.9);
    const r = rng(3); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = i ? .3 + r() * .5 : 0, m = new T.Mesh(shard(i + 3, i ? .3 + r() * .3 : .72), M.ice); m.castShadow = true; put(m, 5.4 + Math.cos(a) * d, -2.4 + Math.sin(a) * d, 1, .3); m.rotation.set(Math.sin(a) * .4 * (i ? 1 : 0), r() * 6, -Math.cos(a) * .4 * (i ? 1 : 0)); } for (let i = 0; i < 34; i++) { const a = r() * 6.28, d = 3 + r() * 6, x = Math.cos(a) * d, z = Math.sin(a) * d, s = .08 + r() ** 3 * .5; if (Math.hypot(x + 5.5, z + 1) < 2.6 || Math.hypot(x - 5.4, z + 2.4) < 2 || Math.abs(z - 4.6) < 1.5) continue; const m = new T.Mesh(stone(i % 6, .8), new T.MeshStandardMaterial({ color: col('#a45c40').lerp(col('#cf9474'), r()), roughness: .9, flatShading: true })); m.castShadow = m.receiveShadow = true; put(m, x, z, s); m.rotation.y = r() * 6; }
    this.rel = [[-3.2, 3.9], [2.9, 3.5]].map(([x, z]) => { const o = makeRelay(); put(o.g, x, z, .5); return { o, p: v3(x, h(x, z) + 1.34, z) }; }); this.rover = makeRover(); this.rover.g.scale.setScalar(.42); W.add(this.rover.g); this.o = makeScout(); this.o.g.scale.setScalar(.46); W.add(this.o.g); this.lines = new Lines(); W.add(this.lines.mesh);
    this.road = new T.CatmullRomCurve3([[-4.5, 1.6], [-3.6, 4.6], [-.6, 5.3], [2.2, 4.9], [4.1, 2.2], [5, -.4]].map(([x, z]) => v3(x, 0, z)), false, 'catmullrom', .5); this.len = this.road.getLength(); this.rp = this.road.getSpacedPoints(90).map(q => q.setY(h(q.x, q.z) + .1)); this.u = 0; this.dir = 1; this.wait = 0; this.su = 0;
    // its map
    const D = []; for (let z = -9; z <= 9; z += .27) for (let x = -9; x <= 9; x += .27) if (Math.hypot(x, z) < edge(Math.atan2(z, x) + (z < 0 ? Math.PI * 2 : 0)) - .35) if (Math.hypot(x + 5.6, z + 1) > 1.95) D.push(x, h(x, z) + .03, z); this.D = D; this.K = new Float32Array(D.length / 3); this.S = new Float32Array(D.length / 3); const dg = this.dg = new T.BufferGeometry(); dg.setAttribute('position', new T.Float32BufferAttribute(D, 3)); dg.setAttribute('k', new T.BufferAttribute(this.K, 1)); dg.setAttribute('sh', new T.BufferAttribute(this.S, 1)); this.uu = { uPx: { value: 1 } };
    const dots = new T.Points(dg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.uu, vertexShader: 'attribute float k,sh;uniform float uPx;varying vec4 c;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_Position.z-=.004*gl_Position.w;gl_PointSize=.115*(k+sin(k*3.14159)*.7)*uPx/-v.z;c=vec4(mix(vec3(.12,.45,.65),vec3(1.,.97,.92),sh),k);if(k<.02)gl_Position=vec4(2.);}', fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5);float a=1.-smoothstep(.36,.5,d);if(a*c.a<.02)discard;gl_FragColor=vec4(c.rgb,c.a*a);\n#include <colorspace_fragment>\n}' })); dots.renderOrder = 2; W.add(dots); this.yaw = .15; this.sp = v3(-5, 3, 2); for (let i = 0; i < this.K.length; i++) if (Math.hypot(D[i * 3] + 5, D[i * 3 + 2] - .5) < 4.2) this.K[i] = this.S[i] = 1;
    this.keep = this.K.slice();
  }
  toggle(k) { this.awake = 6; this.has[k] = !this.has[k]; this.wait = Math.min(this.wait, .3); return this.has; }
  update(dt) {
    const H = this.has, t = this.t, D = this.D, K = this.K, S = this.S, h = this.h3, go = H.scout && H.mesh && H.vision; if (!this.has.vision) { for (let i = 0; i < K.length; i++) K[i] = Math.max(0, K[i] - dt * 1.6); } 
    // Scout goes round the road, always a little ahead
    let g; if (H.scout) { this.su += dt * .13; const e = .5 - .5 * Math.cos(this.su * Math.PI * 2 * .5), q = this.road.getPointAt(clamp(e)); g = v3(q.x + Math.sin(t * .9) * .5, 0, q.z + Math.cos(t * .7) * .5); g.y = Math.max(h(g.x, g.z), h(g.x + .6, g.z), h(g.x - .6, g.z)) + 2.1; } else g = v3(-3.6, h(-3.6, -2.6) + .5, -2.6);
    const p = this.sp, ox = p.x, oz = p.z; p.x = damp(p.x, g.x, 1.8, dt); p.y = damp(p.y, g.y, 2.4, dt); p.z = damp(p.z, g.z, 1.8, dt); const s = this.o; s.g.position.copy(p); if (Math.hypot(p.x - ox, p.z - oz) > dt * .4) { let e = Math.atan2(ox - p.x, oz - p.z) - s.g.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); s.g.rotation.y += e * Math.min(1, dt * 3); } s.body.rotation.x = -.1 * (H.scout ? 1 : 0); spinRotors(s, dt, H.scout && !this.st.still ? 26 : 0); s.disc.uniforms.uA.value = H.scout ? 1 : 0;
    if (H.vision) for (let i = 0; i < K.length; i++) { const x = D[i * 3], z = D[i * 3 + 2]; if (H.scout && Math.hypot(x - p.x, z - p.z) < 2.3) K[i] = Math.min(1, K[i] + dt * 3); else if (this.keep[i]) K[i] = Math.min(1, K[i] + dt * 2); else if (!H.scout) K[i] = Math.max(0, K[i] - dt * .9); if (!H.scout) continue; }
    for (let i = 0; i < K.length; i++) S[i] = clamp(S[i] + (H.mesh || this.keep[i] ? dt * 1.6 : -dt * 2)); this.dg.attributes.k.needsUpdate = this.dg.attributes.sh.needsUpdate = true;
    // rover drives only when the road is on its map
    const edge = go ? 1 : H.vision && !H.scout ? .3 : H.vision ? .3 : 0; if (this.wait > 0) this.wait -= dt; else { const v = dt * 2.1 / this.len; let u = this.u + this.dir * v; if (this.dir > 0 && u >= edge) { u = Math.max(Math.min(this.u, 1), Math.min(edge, u)); if (go && u >= 1) { this.dir = -1; this.wait = .9; this.rover.cargo.visible = true; } } if (!H.vision && !go) u = this.u; if (u <= 0) { u = 0; this.dir = 1; this.wait = .9; this.rover.cargo.visible = false; } if (u !== this.u) this.rover.wheels.forEach(w => w.s.rotation.x -= Math.abs(u - this.u) * this.len / .2); this.u = u; }
    const u = clamp(this.u, 0, 1), q = this.road.getPointAt(u), a = this.road.getTangentAt(clamp(u, .001, .999)).multiplyScalar(this.dir), R = this.rover.g; R.position.set(q.x, h(q.x, q.z), q.z); let e = Math.atan2(-a.x, -a.z) - (this.ry ?? 0); e = Math.atan2(Math.sin(e), Math.cos(e)); this.ry = (this.ry ?? 0) + e * Math.min(1, dt * 5); R.rotation.set(0, this.ry, 0); this.rover.head.rotation.y = go ? 0 : Math.sin(t * .8) * .9;
    const L = this.lines, rp = v3(q.x - .25, R.position.y + .98, q.z), sp = p.clone().setY(p.y + .3); L.view.value.set(this.st.W, this.st.H); L.begin(); if (H.mesh) { const c = col('#e8f8ff'), n = [this.base, this.rel[0].p, this.rel[1].p], near = P => this.rel.map(r => r.p).concat(this.base).sort((x, y) => x.distanceTo(P) - y.distanceTo(P))[0]; for (const [x, y] of [[n[0], n[1]], [n[1], n[2]], [near(rp), rp], ...(H.scout ? [[sp, near(sp)]] : [])]) { L.seg(x, y, { c, a: .55, w: 1.6 * this.st.d }); L.seg(x, y, { c, a: 1, w: 5.5 * this.st.d, dash: .55, flow: this.st.still ? 0 : 2.4 }); } } if (go) L.path(this.rp, { c: col('#e4572e'), a: 1, w: 5.5 * this.st.d, dash: .3 }, 0, 91); L.end(); this.rel.forEach(r => { r.o.lamp.emissiveIntensity = H.mesh ? .9 : 0; r.o.lamp.color.set(H.mesh ? '#9fdcf5' : '#4b3a34'); r.o.body.rotation.z = damp(r.o.body.rotation.z, H.mesh ? 0 : .4, 6, dt); });
    const y = this.yaw + (this.st.still ? 0 : Math.sin(t * .16) * .14), n = Math.max(1.08, 1.75 / (this.w / this.h || 2)), d = 31 * n; this.cam.fov = 26; this.cam.position.set(Math.sin(y) * d * .82, d * .54, Math.cos(y) * d * .82); this.cam.lookAt(0, -.6, 0); this.cam.updateProjectionMatrix(); this.uu.uPx.value = this.st.H / (2 * Math.tan(13 * Math.PI / 180));
  }
}

// the toy shelf on the kit page
class PartsView extends View {
  constructor(st, cv) {
    super(st, cv); this.floor(0, .2); const a = makeScout(), b = makeRelay(), c = makeRover(); this.scout = a; this.lamp = b; a.disc.uniforms.uA.value = 1;
    this.it = [[a.g, -4.9, 2.1, .9, 'flip'], [b.g, 0, 0, 1.15, 'land'], [c.g, 4.7, 0, .95, 'honk']].map(([g, x, y, s, snd], i) => { g.position.set(x, y, 0); g.scale.setScalar(s); this.s.add(g); return { g, x, y, snd, hop: 0, r: [.6, .3, -2.3][i], p: v3(x, y + .8, 0) }; }); this.sun.shadow.camera.left = -14; this.sun.shadow.camera.right = 14; this.sun.shadow.camera.updateProjectionMatrix();
  }
  tap(key) { const k = key ? this.it[this.turn = ((this.turn ?? -1) + 1) % 3] : this.pick(this.it.map(i => [i, i.p, 2.3])); if (k && !k.hop) { k.hop = .001; sound[k.snd](); } }
  update(dt) {
    spinRotors(this.scout, dt, this.st.still ? 0 : 26); for (const i of this.it) { let y = i.y, r = i.r + this.yaw; if (i.hop) { i.hop += dt / .75; const f = clamp(i.hop); y += Math.sin(f * Math.PI) * 1.7; r += f * f * (3 - 2 * f) * Math.PI * 2; if (i.hop >= 1) i.hop = 0; } if (i.y) y += this.st.still ? 0 : Math.sin(this.t * 1.5) * .12; i.g.position.y = y; i.g.rotation.y = r; }
    const n = Math.max(1, 2.5 / (this.w / this.h || 2.5)), d = 14.5 * n; this.cam.position.set(0, d * .3, d * .95); this.cam.lookAt(0, 1.55, 0);
  }
}

export class Studio {
  constructor({ still }) {
    this.still = still; const cv = document.createElement('canvas'), r = this.r = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true }); r.toneMapping = T.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.setClearColor(0, 0); r.setPixelRatio(1); r.setScissorTest(true);
    this.d = Math.min(devicePixelRatio || 1, 2); this.bw = this.bh = 0; this.reflect();
    const kinds = { scout: ScoutView, mesh: MeshView, vision: VisionView, toy: ToyView, parts: PartsView }; this.pending = [...document.querySelectorAll('canvas[data-view]')].map(c => ({ c, k: kinds[c.dataset.view], on: false }));
    const io = this.io = new IntersectionObserver(es => es.forEach(e => { const p = this.pending.find(q => q.c === e.target); p.on = e.isIntersecting; if (p.v) p.v.on = p.on; }), { rootMargin: '120px' }); this.pending.forEach(p => io.observe(p.c));
    cv.addEventListener('webglcontextlost', () => this.lost = true); cv.addEventListener('webglcontextrestored', () => { this.lost = false; this.reflect(); this.pending.forEach(p => { if (p.v) p.v.s.environment = this.env; }); });
  }
  reflect() { const p = new T.PMREMGenerator(this.r), s = new T.Scene(); s.add(makeSky()); const g = new T.Mesh(new T.CircleGeometry(600, 32), new T.MeshBasicMaterial({ color: '#d8a07e' })); g.rotation.x = -Math.PI / 2; g.position.y = -4; s.add(g); this.env = p.fromScene(s, .03, .1, 900).texture; p.dispose(); }
  view(name) { const p = this.pending.find(q => q.c.dataset.view === name); return p && (p.v ||= this.make(p)); }
  make(p) { const v = new p.k(this, p.c); v.on = p.on; return v; }
  frame(dt) {
    if (this.lost) return; const keep = [U.uHaze.value, U.uMap.value]; U.uHaze.value = U.uMap.value = 0;
    for (const p of this.pending) {
      if (!p.on) continue; const v = p.v ||= this.make(p), W = this.W = Math.round(p.c.clientWidth * this.d), H = this.H = Math.round(p.c.clientHeight * this.d); if (!W || !H) continue;
      // the shared canvas only ever grows, and each view gets the corner it needs, so two on screen don't resize it back and forth
      if (W > this.bw || H > this.bh) this.r.setSize(this.bw = Math.max(this.bw, W), this.bh = Math.max(this.bh, H), false);
      this.r.setViewport(0, 0, W, H); this.r.setScissor(0, 0, W, H); const same = p.c.width === W && p.c.height === H; if (!same) { p.c.width = W; p.c.height = H; }
      // with reduced motion a view runs ahead out of sight, shows where it got to, and only moves again when someone touches it
      if (this.still) { if (v.awake === undefined) { for (let i = 0; i < 120; i++) v.step(.05); v.awake = 0; } else if (v.awake > 0) v.awake -= dt; else if (same) continue; }
      v.step(dt); v.cam.updateProjectionMatrix(); this.r.render(v.s, v.cam); v.cx.clearRect(0, 0, W, H); v.cx.drawImage(this.r.domElement, 0, this.bh - H, W, H, 0, 0, W, H);
    }
    [U.uHaze.value, U.uMap.value] = keep;
  }
}
