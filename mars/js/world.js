// The simulation. Scout flies, the mesh links up, the map fills in and the rover drives.
// Nothing in here knows about missions or menus: it just reports what happened through on().
import * as T from './vendor/three.module.min.js';
import { U, M, Light, makeSky } from './look.js';
import { BASE, ICE, REACH, DUNES, PIT, MESAS, SADDLE_Z, ground, height, normal, slope, inSight } from './land.js';
import { route, idx, cx, cz, tooHigh, tooSteep, SIDE } from './plan.js';
import { makeGround, makeDots, Knowledge } from './terrain.js';
import { makeScout, makeRelay, makeRover, makeBase, makeHelicopter, makeOldRover, stone, shard, sprinkle } from './models.js';
import { Lines } from './lines.js';
import { Puffs, makeDevil, makeMotes } from './dust.js';
import { rng, noise, clamp, lerp, damp, smooth } from './noise.js';

const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), UP = v3(0, 1, 0), col = h => new T.Color(h);
export const RANGE = 27, SIGHT = 10.5;
/** Two radios hear each other if they're close enough and no rock is in the way. */
export const hears = (a, b) => a.distanceTo(b) < RANGE && inSight(a.x, a.y, a.z, b.x, b.y, b.z, 2);
// The camera. A spring that never overshoots, and the ways it may get round rock: to the side, closer in, or up to STEEP radians above.
const spring = (o, v, k, to, w, dt) => { const e = Math.exp(-w * dt), d = o[k] - to, n = (v[k] + w * d) * dt; v[k] = (v[k] - w * n) * e; o[k] = to + (d + n) * e; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rock = (x, z) => Math.abs(x) < 63 && Math.abs(z) < 63 ? ground(x, z) : height(x, z);
const SIDES = [0, .22, -.22, .45, -.45, .7, -.7, 1, -1, 1.4, -1.4], CLOSER = [.46, .62, .8, 1], STEEP = .74;
const C = { signal: col('#bdeaff'), casing: col('#7a2f16'), bone: col('#fff6ea'), oxide: col('#ff6a3c'), road: col('#fff1dc'), dim: col('#e9b592'), ink: col('#4a1d0e') };

export class World {
  constructor(canvas, { still = false } = {}) {
    this.still = still; this.hooks = {}; this.t = 0; this.quality = Math.min(innerWidth, innerHeight) < 560 ? .7 : 1; this.scale = 1; this.shade = 0;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    const s = this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(30, 1, .5, 900);
    this.light = new Light(s); if (this.quality < 1) this.light.sun.shadow.mapSize.set(1024, 1024); this.sky = makeSky(); s.add(this.sky); this.reflect();
    s.add(this.land = makeGround(this.quality));
    this.know = new Knowledge(); this.lines = new Lines(); this.puffs = new Puffs(); this.motes = makeMotes(); this.devil = makeDevil(); s.add(this.lines.mesh, this.puffs.mesh, this.motes.m, this.devil.m);
    this.pick = []; this.placeRocks(); this.placeBase(); this.placeRobots(); this.placeFinds();
    this.dots = makeDots(this.know, this.surface, this.quality); s.add(this.dots);
    this.makeCursor();
    this.view = { at: v3(BASE.x, 2, BASE.z), yaw: .6, pitch: .4, dist: 40, sx: 0, sy: 0, fov: 30 }; this.want = { ...this.view, at: this.view.at.clone() }; this.follow = null; this.pace = 3.6; this.facing = .6;
    this.vel = { at: v3(), yaw: 0, pitch: 0, zoom: 0, sx: 0, sy: 0, fov: 0, slim: 0 }; this.off = { yaw: 0, pitch: 0, zoom: 0 }; this.offV = { ...this.off }; this.offTo = { ...this.off }; this.since = 0; this.plan = { a: 0, z: 1, p: 0, to: 0, wait: 0, calm: 0, held: 0 }; this.run = v3();
    this.know.look(BASE.x, BASE.z, 16); this.know.share(1e6); this.size(); this.watch(canvas);
  }
  /** The browser can take the graphics context away. three.js puts its own things back, but the reflections were drawn by hand. */
  watch(canvas) {
    canvas.addEventListener('webglcontextlost', () => { this.lost = true; this.say('gone'); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.reflect(); this.shaded = null; this.say('back'); });
  }
  on(k, f) { (this.hooks[k] ||= []).push(f); return this; }
  say(k, ...a) { this.hooks[k]?.forEach(f => f(...a)); }
  reflect() { const p = new T.PMREMGenerator(this.r), s = new T.Scene(), sky = makeSky(); s.add(sky); const g = new T.Mesh(new T.CircleGeometry(600, 32), new T.MeshBasicMaterial({ color: '#c0623a' })); g.rotation.x = -Math.PI / 2; g.position.y = -4; s.add(g); this.scene.environment = p.fromScene(s, .03, .1, 900).texture; p.dispose(); }

  // ------------------------------------------------------------ building the place
  placeRocks() {
    const r = rng(41), kinds = [1, 2, 3, 4, 5].map(i => stone(i)), lists = kinds.map(() => []), surf = this.surface = [], m4 = new T.Matrix4(), q = new T.Quaternion(), n = v3(); this.rocks = []; this.features = [];
    const clearOf = (x, z, R) => Math.hypot(x - BASE.x, z - BASE.z) > 14 + R && Math.hypot(x - ICE.x, z - ICE.z) > 7 + R * 2 && Math.hypot((x - DUNES.x) * .8, z - DUNES.z) > 15 && Math.hypot(x - PIT.x, z - PIT.z) > 5 + R;
    const put = (x, z, s) => { const k = Math.floor(r() * 5), y = ground(x, z); normal(x, z, n); q.setFromUnitVectors(UP, n.lerp(UP, .5).normalize()).multiply(new T.Quaternion().setFromAxisAngle(UP, r() * 6.28)); const rock = { k, i: lists[k].length, x, y: y - s * .16, z, s: v3(s * (.85 + r() * .4), s * (.75 + r() * .4), s * (.85 + r() * .4)), q: q.clone(), hop: 0 }; lists[k].push(rock); this.rocks.push(rock); return rock; };
    let guard = 0;
    for (let n = 0; n < 66 && guard++ < 3000;) { const a = r() * 6.28, d = Math.sqrt(r()) * 62, x = Math.cos(a) * d, z = Math.sin(a) * d, s = .75 + Math.pow(r(), 2.2) * 1.9; if (!clearOf(x, z, s) || slope(x, z) > .5 || ground(x, z) > 6 || Math.abs(z - SADDLE_Z) < 7 && x > -25 && x < 35) continue; const o = put(x, z, s); n++; this.features.push(v3(x, o.y + s * .7, z)); m4.compose(v3(x, o.y, z), o.q, o.s); sprinkle(kinds[o.k], m4, 5, r, surf);
      if (s > .8) for (let k = 0; k < SIDE * SIDE; k++) if (Math.hypot(cx(k) - x, cz(k) - z) < s + .8) tooSteep[k] = 1;
      for (let i = 0; i < 4; i++) { const b = r() * 6.28, e = s * (1.1 + r() * 1.3), X = x + Math.cos(b) * e, Z = z + Math.sin(b) * e; if (slope(X, Z) < .6) put(X, Z, .12 + r() * .26); } }
    guard = 0; for (let n = 0; n < 420 && guard++ < 5000;) { const a = r() * 6.28, d = Math.sqrt(r()) * 72, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!clearOf(x, z, 0) || slope(x, z) > .55 || noise(x * .09, z * .09) < -.05) continue; put(x, z, .1 + Math.pow(r(), 2.6) * .42); n++; }
    this.rockMeshes = kinds.map((g, k) => { const im = new T.InstancedMesh(g, M.rock, lists[k].length); im.castShadow = im.receiveShadow = true; lists[k].forEach((o, i) => { m4.compose(v3(o.x, o.y, o.z), o.q, o.s); im.setMatrixAt(i, m4); im.setColorAt(i, col('#a2583d').lerp(col('#d39a78'), r() * .85)); }); im.frustumCulled = false; this.scene.add(im); return im; });
  }
  placeBase() {
    const b = this.base = makeBase(); b.g.position.set(BASE.x, 0, BASE.z); this.scene.add(b.g); b.g.updateMatrixWorld(true);
    b.antenna = b.tip.getWorldPosition(v3()); b.power = 0; b.want = 0; b.level = .16; b.levelWant = .16; b.grow = 0; const r = rng(8);
    b.g.traverse(o => { if (o.isMesh && o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere(); if (o.isMesh && o.castShadow && o.geometry.boundingSphere.radius > .8 && !o.material.transparent) sprinkle(o.geometry, o.matrixWorld, 3.2, r, this.surface); });
    this.pick.push({ name: 'Base', at: () => v3(BASE.x - 1, 2, BASE.z - 2), r: 5.5, hit: () => { b.blink = 1; this.say('touch', 'base'); } });
  }
  placeRobots() {
    const s = this.scout = { ...makeScout(), p: v3(BASE.x + 4.6, 4, BASE.z + 4.2), v: v3(), a: v3(), yaw: -2.2, path: null, i: 0, goal: null, spin: 0, power: 1, on: true, sure: 1, flip: 0, seen: 0 }; this.scene.add(s.g);
    this.pick.push({ name: 'Scout', at: () => s.p, r: 1.9, hit: () => { if (!s.flip) { s.flip = .001; this.say('touch', 'scout'); } } });
    const o = this.rover = { ...makeRover(), p: v3(BASE.x + 9.5, 0, BASE.z + 5.6), yaw: -2.1, path: null, i: 0, speed: 0, roll: 0, look: 0, tracks: [] }; o.p.y = ground(o.p.x, o.p.z); this.scene.add(o.g); this.poseRover(0);
    this.pick.push({ name: 'Rover', at: () => o.p.clone().add(v3(0, 1.3, 0)), r: 2, hit: () => { o.honk = 1; this.say('touch', 'rover'); } });
    this.relays = []; this.nodes = [{ id: 'base', at: this.base.antenna, up: true }, { id: 'scout', at: v3(), up: true }, { id: 'rover', at: v3(), up: true }]; this.links = []; this.hop = {};
  }
  placeFinds() {
    const s = this.scene, F = this.finds = [], put = (id, x, z, g, yaw = 0, r = 3) => { if (g) { g.position.set(x, ground(x, z), z); g.rotation.y = yaw; s.add(g); } const f = { id, x, z, r, g, found: false }; F.push(f); this.pick.push({ name: id, find: f, at: () => v3(f.x, ground(f.x, f.z) + 1, f.z), r, hit: () => this.say('touch', 'find', f) }); return f; };
    const ice = new T.Group(), r = rng(9); for (const [cx0, cz0, n, big] of [[-.6, -.8, 7, 1.25], [2.1, .9, 5, .85], [-2.4, 1.7, 4, .7], [.8, -3, 4, .6]]) for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r(), d = i ? .35 + r() * .55 * big : 0, X = cx0 + Math.cos(a) * d * big, Z = cz0 + Math.sin(a) * d * big, k = big * (i ? .45 + r() * .4 : 1), m = new T.Mesh(shard(i + 40 + n * 9, k), M.ice); m.position.set(X, ground(ICE.x + X, ICE.z + Z) - ground(ICE.x, ICE.z) + k * .5, Z); m.rotation.set(i ? Math.sin(a) * .5 : 0, r() * 6, i ? -Math.cos(a) * .5 : .08); m.castShadow = true; ice.add(m); } this.iceGroup = ice; put('ice', ICE.x, ICE.z, ice, 0, 3.5);
    put('helicopter', DUNES.x - 1, DUNES.z + 1, makeHelicopter(), .8, 2.4);
    put('oldrover', 27, 44, makeOldRover(), 2.2, 2.6);
    const berries = new T.Group(), bg = new T.SphereGeometry(1, 14, 10), im = new T.InstancedMesh(bg, M.berry, 150), m4 = new T.Matrix4(), bx = 24, bz = -45; for (let i = 0; i < 150; i++) { const a = r() * 6.28, d = Math.pow(r(), .7) * 3.6, k = .07 + r() * .1, x = Math.cos(a) * d, z = Math.sin(a) * d; m4.makeScale(k, k, k).setPosition(x, ground(bx + x, bz + z) - ground(bx, bz) + k * .6, z); im.setMatrixAt(i, m4); } im.castShadow = true; berries.add(im); put('berries', bx, bz, berries, 0, 3);
    put('pit', PIT.x, PIT.z, null, 0, 3.6);
    const d = put('devil', 36, 28, null, 0, 3); d.moving = true; this.pick[this.pick.length - 1].at = () => v3(d.x, ground(d.x, d.z) + 3.5, d.z); this.devilFind = d; this.devil.life = 1;
  }
  makeCursor() {
    const ring = (a, b, o) => { const m = new T.Mesh(new T.RingGeometry(a, b, 48), new T.MeshBasicMaterial({ color: '#fff6ea', transparent: true, opacity: o, depthWrite: false, depthTest: false })); m.renderOrder = 6; m.visible = false; this.scene.add(m); return m; };
    this.cursor = ring(.62, .78, .85); this.target = ring(.5, .7, 1); this.pulse = ring(.9, 1, .8); this.doubt = ring(.94, 1, .7);
  }
  lay(m, x, z, s = 1) { m.position.set(x, ground(x, z) + .12, z); m.quaternion.setFromUnitVectors(v3(0, 0, 1), normal(x, z, v3())); m.scale.setScalar(s); }

  // ------------------------------------------------------------ Scout
  send(x, z) {
    const d = Math.hypot(x, z), k = Math.min(1, (REACH - 1) / (d || 1)); x *= k; z *= k; const s = this.scout; s.goal = { x, z }; s.on = true; s.landing = false; this.planScout(true); this.say('send'); return s.goal;
  }
  planScout(fresh) {
    const s = this.scout, bad = k => tooHigh[k] === 1 && (this.know.knows(cx(k), cz(k)) || Math.hypot(cx(k), cz(k)) > REACH); let { x, z } = s.goal, g = idx(x, z);
    if (bad(g)) { let best = 1e9, b = g; for (let k = 0; k < SIDE * SIDE; k++) if (!bad(k)) { const d = Math.hypot(cx(k) - x, cz(k) - z) + Math.hypot(cx(k) - s.p.x, cz(k) - s.p.z) * .25; if (d < best) { best = d; b = k; } } s.goal = { x: cx(b), z: cz(b) }; }
    const p = route(s.p.x, s.p.z, s.goal.x, s.goal.z, bad); if (!p) { s.goal = null; s.path = null; return; }
    s.path = p.map(q => v3(q[0], ground(q[0], q[1]) + .5, q[1])); s.i = 0; if (!fresh) this.say('reroute');
  }
  flyScout(dt) {
    const s = this.scout, p = s.p, want = v3(); let left = 0;
    if (s.path) {
      while (s.i < s.path.length - 1 && Math.hypot(s.path[s.i].x - p.x, s.path[s.i].z - p.z) < 2.2) s.i++;
      const q = s.path[s.i]; want.set(q.x - p.x, 0, q.z - p.z); const d = want.length(); left = d; for (let k = s.i; k < s.path.length - 1; k++) left += s.path[k].distanceTo(s.path[k + 1]);
      if (left < .5) { s.path = null; s.goal = null; want.set(0, 0, 0); this.say('arrive'); } else want.multiplyScalar(Math.min(12.5, Math.sqrt(left) * 3.1) / (d || 1));
      if (s.path && s.known !== this.know.version && (s.wait = (s.wait || 0) - dt) < 0) { s.known = this.know.version; s.wait = .12; for (let k = s.i; k < s.path.length; k++) { const a = k === s.i ? p : s.path[k - 1], b = s.path[k], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)); let hit = false; for (let e = 0; e <= n; e++) { const c = idx(a.x + (b.x - a.x) * e / n, a.z + (b.z - a.z) * e / n); if (c < 0 || tooHigh[c] && this.know.knows(cx(c), cz(c))) { hit = true; break; } } if (hit) { this.planScout(false); break; } } }
    }
    const vx = s.v.x, vz = s.v.z; s.v.x = damp(s.v.x, want.x, 2.7, dt); s.v.z = damp(s.v.z, want.z, 2.7, dt); s.a.x = damp(s.a.x, (s.v.x - vx) / dt, 7, dt); s.a.z = damp(s.a.z, (s.v.z - vz) / dt, 7, dt);
    p.x += s.v.x * dt; p.z += s.v.z * dt; const sp = Math.hypot(s.v.x, s.v.z);
    let top = ground(p.x, p.z); for (const k of [.35, .75, 1.15]) top = Math.max(top, ground(p.x + s.v.x * k, p.z + s.v.z * k)); p.y = damp(p.y, top + (s.low ?? 3.7) + Math.sin(this.t * 1.7) * .12, 2.6, dt); p.y = Math.max(p.y, ground(p.x, p.z) + 1.5);
    if (sp > .8) { let d = Math.atan2(-s.v.x, -s.v.z) - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); s.yaw += d * (1 - Math.exp(-4 * dt)); }
    // how sure is Scout about where it is? it needs rocks to look at
    let near = 0; s.marks = []; for (const f of this.features) { const d = Math.hypot(f.x - p.x, f.z - p.z); if (d < 13) s.marks.push([d, f]); } s.marks.sort((a, b) => a[0] - b[0]); s.marks.length = Math.min(5, s.marks.length); near = s.marks.length;
    const sandy = Math.hypot((p.x - DUNES.x) * .8, p.z - DUNES.z) < 15; s.sure = damp(s.sure, sandy ? 0 : near > 1 || Math.hypot(p.x - BASE.x, p.z - BASE.z) < 18 ? 1 : .7, sandy ? .9 : 2.5, dt); if (sandy && s.sure < .4 && !s.lost) { s.lost = true; this.say('lost'); } if (!sandy) s.lost = false;
    // pose
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), fwd = -(s.a.x * n + s.a.z * c), side = s.a.x * c - s.a.z * n, w = (1 - s.sure) * .16;
    s.g.position.copy(p); s.g.rotation.y = s.yaw; s.body.rotation.x = damp(s.body.rotation.x, clamp(-fwd * .032 - sp * .014, -.5, .5) + Math.sin(this.t * 6.1) * w, 9, dt); let rz = clamp(-side * .036, -.55, .55) + Math.sin(this.t * 5.3) * w;
    if (s.flip) { s.flip += dt / .75; const f = clamp(s.flip); rz += (f * f * (3 - 2 * f)) * Math.PI * 2; s.g.position.y += Math.sin(f * Math.PI) * 1.4; if (s.flip >= 1) { s.flip = 0; } s.body.rotation.z = rz; } else s.body.rotation.z = Math.abs(s.body.rotation.z) > 3 ? rz : damp(s.body.rotation.z, rz, 9, dt);
    for (const o of s.rotors) o.r.rotation.y += o.dir * dt * (this.still ? 0 : 34); s.disc.uniforms.uA.value = 1;
    s.eye.rotation.set(-.32 + Math.sin(this.t * .7) * .12, Math.sin(this.t * .43) * .35 * (sp < 1 ? 1 : .2), 0);
    if (Math.abs(p.x - (s.lx ?? 99)) + Math.abs(p.z - (s.lz ?? 99)) > .6) { s.lx = p.x; s.lz = p.z; const got = this.know.look(p.x, p.z, SIGHT); if (got) this.say('see', got); }
    const low = p.y - ground(p.x, p.z); if (low < 4.4 && Math.random() < dt * (3 + sp)) this.puffs.puff(p.x, ground(p.x, p.z), p.z, { n: 1, spread: 3, size: 1.5, a: .22, life: 1.1 });
    for (const f of this.finds) if (!f.found && Math.hypot(f.x - p.x, f.z - p.z) < (f.id === 'ice' ? 8.5 : 6.5)) { f.found = true; this.say('find', f); }
  }

  // ------------------------------------------------------------ Mesh
  /** Scout lets go of a relay. `spot` is where it should land, if that isn't straight down. */
  drop(spot) {
    const s = this.scout, { x, z } = spot || s.p, o = makeRelay(), near = Math.hypot(x - s.p.x, z - s.p.z) < 5; const n = { id: 'relay' + (this.made = (this.made || 0) + 1), relay: true, at: v3(), up: false, o, x, z, y: s.p.y - 1, top: s.p.y - 1, dx: near ? s.p.x - x : 0, dz: near ? s.p.z - z : 0, vy: -1, floor: ground(x, z), wob: 0, tilt: 0 };
    o.g.position.set(x + n.dx, n.y, z + n.dz); o.g.rotation.y = Math.random() * 6; o.legs.forEach(l => l.rotation.x = 1.7); this.scene.add(o.g); this.relays.push(n); this.nodes.push(n);
    this.pick.unshift({ name: 'Relay', relay: n, at: () => v3(n.x, n.floor + 1.4, n.z), r: 1.7, hit: () => { if (n.down) this.toggle(n); } }); this.say('drop', n); return n;
  }
  /** take one away for good */
  clear(n) { for (const l of [this.relays, this.nodes]) l.splice(l.indexOf(n), 1); this.pick = this.pick.filter(p => p.relay !== n); this.links = this.links.filter(l => !l.includes(n)); this.netClock = 0; this.scene.remove(n.o.g); n.o.g.traverse(m => m.geometry?.dispose()); n.o.lamp.dispose(); }
  toggle(n, up = !n.up) { if (n.up === up) return; n.up = up; n.wob = 1; n.o.lamp.emissiveIntensity = up ? .9 : 0; n.o.lamp.color.set(up ? '#9fdcf5' : '#4b3a34'); if (!up) this.puffs.puff(n.x, n.floor + 1, n.z, { n: 14, spread: 1.6, up: 1.8, size: 1.1 }); this.netClock = 0; this.say(up ? 'fix' : 'break', n); }
  stepRelays(dt) {
    for (const n of this.relays) {
      const o = n.o; if (!n.down) { n.vy -= 3.71 * dt; /* Mars */ n.y += n.vy * dt; o.legs.forEach(l => l.rotation.x = damp(l.rotation.x, 0, 5, dt)); if (n.y <= n.floor) { n.y = n.floor; if (n.vy < -2.4) { n.vy *= -.28; } else { n.down = true; n.up = true; this.say('land', n); } n.wob = 1; this.puffs.puff(n.x, n.floor, n.z, { n: 10, spread: 2.4 }); } }
      n.wob = Math.max(0, n.wob - dt * 1.3); n.tilt = damp(n.tilt, n.down && !n.up ? .42 : 0, 6, dt); const w = Math.sin(n.wob * 22) * n.wob * n.wob; const f = n.down ? 0 : clamp((n.y - n.floor) / (n.top - n.floor || 1)); o.g.position.set(n.x + n.dx * f, n.y, n.z + n.dz * f); o.body.scale.set(1 + w * .12, 1 - w * .18, 1 + w * .12); o.body.rotation.z = n.tilt; n.at.set(n.x, n.y + 2.68, n.z);
    }
  }
  net(dt) {
    const [b, s, r] = this.nodes; s.at.copy(this.scout.p); r.at.copy(this.rover.p).y += 2.5; if ((this.netClock = (this.netClock || 0) - dt) > 0) return; this.netClock = .12;
    const L = [], N = this.nodes.filter(n => n.up); for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) { const a = N[i], c = N[j]; if (hears(a.at, c.at)) L.push([a, c]); }
    const hop = { base: null }, q = [b]; while (q.length) { const n = q.shift(); for (const [a, c] of L) { const o = a === n ? c : c === n ? a : null; if (o && !(o.id in hop)) { hop[o.id] = n; q.push(o); } } }
    const was = this.heard; this.links = L; this.hop = hop; this.heard = 'scout' in hop; this.route = new Set(); for (const { id } of N) { let n = this.nodes.find(k => k.id === id); while (n && hop[n.id]) { this.route.add(n.id + hop[n.id].id); this.route.add(hop[n.id].id + n.id); n = hop[n.id]; } }
    if (was !== undefined && was !== this.heard) this.say(this.heard ? 'online' : 'offline');
  }
  hops() { let n = this.nodes[1], c = 0; while (n && this.hop[n.id]) { n = this.hop[n.id]; c++; } return c; }

  // ------------------------------------------------------------ Rover
  road(ax = this.rover.p.x, az = this.rover.p.z, bx = ICE.x - 1.5, bz = ICE.z + 5) {
    const far = (x, z) => Math.hypot(x - BASE.x, z - BASE.z) < 13; const known = k => this.know.told(cx(k), cz(k)) || far(cx(k), cz(k)); const bad = k => tooSteep[k] === 1;
    const sure = route(ax, az, bx, bz, k => bad(k) || !known(k), 1.4); const pts = p => p.map(q => v3(q[0], ground(q[0], q[1]) + .35, q[1])); if (sure) return { ok: true, pts: dense(pts(sure)) };
    const guess = route(ax, az, bx, bz, k => bad(k) && known(k), 1.0); return { ok: false, pts: guess ? dense(pts(guess)) : [], known: guess ? dense(pts(guess)).map(q => known(idx(q.x, q.z))) : [] };
  }
  drive(pts, done, speed = 6.2) { const o = this.rover; o.path = pts; o.i = 0; o.done = done; o.top = speed; }
  driveRover(dt) {
    const o = this.rover; if (o.path) {
      while (o.i < o.path.length - 1 && Math.hypot(o.path[o.i].x - o.p.x, o.path[o.i].z - o.p.z) < 1.5) o.i++; const q = o.path[o.i], dx = q.x - o.p.x, dz = q.z - o.p.z, d = Math.hypot(dx, dz); const last = o.i === o.path.length - 1;
      if (last && d < 1) { o.path = null; const f = o.done; o.done = null; f?.(); } else { let e = Math.atan2(-dx, -dz) - o.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); o.yaw += clamp(e, -1, 1) * Math.min(1, dt * 3); const v = o.top * (Math.abs(e) > .8 ? .35 : 1) * (last ? Math.min(1, d / 4 + .15) : 1); o.speed = damp(o.speed, v, 2.4, dt); }
    } else o.speed = damp(o.speed, 0, 5, dt);
    o.p.x -= Math.sin(o.yaw) * o.speed * dt; o.p.z -= Math.cos(o.yaw) * o.speed * dt; o.roll += o.speed * dt / .46; this.poseRover(dt);
    if (o.speed > 1) { o.dist = (o.dist || 0) + o.speed * dt; if (o.dist > .55) { o.dist = 0; this.track(); } if (Math.random() < dt * 9) { const s = Math.random() < .5 ? -1 : 1; this.puffs.puff(o.p.x + Math.sin(o.yaw) * 1.4 + Math.cos(o.yaw) * s, o.p.y, o.p.z + Math.cos(o.yaw) * 1.4 - Math.sin(o.yaw) * s, { n: 1, spread: .8, size: 1.3, a: .4 }); } }
  }
  poseRover(dt) {
    const o = this.rover, c = Math.cos(o.yaw), s = Math.sin(o.yaw), hs = []; for (const w of o.wheels) { const x = o.p.x + w.x * c + w.z * s, z = o.p.z - w.x * s + w.z * c, h = ground(x, z); w.h = h; hs.push(h); w.s.rotation.x = -o.roll; }
    const mean = hs.reduce((a, b) => a + b) / 6; o.p.y = dt ? damp(o.p.y, mean, 14, dt) : mean; o.g.position.copy(o.p); o.g.rotation.y = o.yaw; for (const w of o.wheels) w.w.position.y = w.h - o.p.y + .46;
    const f = (o.wheels[0].h + o.wheels[3].h - o.wheels[2].h - o.wheels[5].h) / 2 / 2.4, r = (o.wheels[3].h + o.wheels[4].h + o.wheels[5].h - hs[0] - hs[1] - hs[2]) / 3 / 2.36; const k = dt ? 1 - Math.exp(-9 * dt) : 1; o.body.rotation.x += (Math.atan(f) * .9 - o.body.rotation.x) * k; o.body.rotation.z += (Math.atan(r) * .9 - o.body.rotation.z) * k;
    o.honk = Math.max(0, (o.honk || 0) - (dt || 0) * 1.6); const want = o.path ? 0 : Math.sin(this.t * .35) * .9 + Math.sin(this.t * .9) * .2; o.head.rotation.y = dt ? damp(o.head.rotation.y, want, 3, dt) : 0; o.head.rotation.x = Math.sin(o.honk * 14) * o.honk * .35 + .08; o.body.position.y = 1.12 + Math.abs(Math.sin(o.honk * 9)) * o.honk * .3;
  }
  track() { // two ribbons pressed into the sand
    const o = this.rover; if (!this.trk) { const n = 700; this.trk = { n, i: 0, pos: new Float32Array(n * 12 * 2) }; const g = this.trk.geo = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.trk.pos, 3)); const id = []; for (let i = 0; i < n * 2; i++) id.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); g.setIndex(id); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#7d3519', transparent: true, opacity: .3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: T.DoubleSide })); m.frustumCulled = false; m.renderOrder = 1; this.scene.add(m); this.trk.m = m; }
    const k = this.trk, c = Math.cos(o.yaw), s = Math.sin(o.yaw), edge = [-1.38, -1.0, 1.0, 1.38].map(x => { const X = o.p.x + x * c, Z = o.p.z - x * s; return [X, ground(X, Z) + .05, Z]; });
    if (k.last && k.i < k.n) { const p = k.last, v = k.i * 24; k.pos.set([...p[0], ...p[1], ...edge[0], ...edge[1], ...p[2], ...p[3], ...edge[2], ...edge[3]], v); k.i++; k.geo.attributes.position.needsUpdate = true; k.geo.setDrawRange(0, k.i * 12); } k.last = edge;
  }

  // ------------------------------------------------------------ the map view
  /** `now` takes it away at once, for the start screen, whose dark words can't be read on it */
  map(on, now) { if (now) U.uMap.value = U.uMapR.value = this.mapK = 0; if (!!this.mapOn === on) return; this.mapOn = on; const p = this.scout.p; if (on) { U.uMapAt.value.copy(p); U.uMapR.value = 0; U.uMap.value = 1; } this.say('map', on); }
  stepMap(dt) { const r = U.uMapR.value; if (this.mapOn) U.uMapR.value = this.still ? 2400 : Math.min(2400, r + dt * (26 + r * 1.5)); else if (U.uMap.value) { if (r > 190) U.uMapR.value = 130; U.uMapAt.value.copy(this.scout.p); U.uMapR.value = this.still ? 0 : Math.max(0, U.uMapR.value - dt * (30 + U.uMapR.value * 1.9)); if (U.uMapR.value <= 0) U.uMap.value = 0; } this.mapK = damp(this.mapK || 0, this.mapOn ? 1 : 0, 5, dt); }

  // ------------------------------------------------------------ one tick
  step(dt) {
    dt = Math.min(dt, .05); this.t += dt; U.uTime.value = this.t; this.light.update(dt);
    this.flyScout(dt); this.stepRelays(dt); this.net(dt); this.driveRover(dt); this.stepMap(dt); this.puffs.step(dt);
    if (this.heard && this.know.nShared < this.know.nSeen) this.know.share(Math.ceil(dt * 1500)); this.know.update(dt);
    const d = this.devilFind, a = this.t * .055 + 1; d.x = 34 + Math.cos(a) * 11; d.z = 27 + Math.sin(a * 1.3) * 9; this.devil.m.position.set(d.x, ground(d.x, d.z), d.z); this.devil.life = Math.min(1, this.devil.life + dt * (this.devil.life < 0 ? .3 : .25)); if (this.devil.pop) { this.devil.pop -= dt; this.devil.life = Math.max(0, this.devil.pop); if (this.devil.pop <= 0) { this.devil.pop = 0; this.devil.life = 0; } } this.devil.u.uLife.value = clamp(this.devil.life);
    const b = this.base; b.power = damp(b.power, b.want, 1.1, dt); b.level = damp(b.level, b.levelWant, .8, dt); b.water.scale.y = b.level * 2.2; b.blink = Math.max(0, (b.blink || 0) - dt * .9); const fl = b.blink ? .5 + .5 * Math.sin(b.blink * 26) : 0; b.lamp.emissiveIntensity = .25 + b.power * 2.1 + fl * 1.2; b.growLight.intensity = b.power * 42; if (b.want) b.grow = Math.min(1, b.grow + dt * .3); b.plants.visible = b.grow > 0; if (b.plants.visible) b.plants.children.forEach((p, i) => { const k = smooth(i / 40, i / 40 + .35, b.grow); p.scale.setScalar(Math.max(.001, p.userData.s * (k + Math.sin(k * Math.PI) * .18))); }); b.dish.rotation.y = this.t * .12;
    for (const o of this.rocks) if (o.hop) { o.hop = Math.max(0, o.hop - dt * 1.7); const k = 1 - o.hop; this._m ||= new T.Matrix4(); this._m.compose(v3(o.x, o.y + Math.sin(k * Math.PI) * 1.5 * (o.s.x < .7 ? 1 : .5), o.z), o.q.clone().multiply(new T.Quaternion().setFromAxisAngle(v3(1, 0, 0), k * 6.283)), o.s); this.rockMeshes[o.k].setMatrixAt(o.i, this._m); this.rockMeshes[o.k].instanceMatrix.needsUpdate = true; if (!o.hop) this.puffs.puff(o.x, o.y, o.z, { n: 6 }); }
    this.draw(dt); this.moveCam(dt);
  }
  draw(dt) {
    const L = this.lines, s = this.scout, m = this.mapK || 0; L.begin();
    const far = 1 + .45 * smooth(48, 92, this.view.dist); if (this.showNet !== false) for (const [a, b] of this.links) { const hot = this.route?.has(a.id + b.id), away = this.hop[b.id] === a, p = away ? b.at : a.at, q = away ? a.at : b.at; if (hot) { L.seg(p, q, { c: C.casing, a: .34 * (1 - m), w: 5.2 * far }); L.seg(p, q, { c: C.signal, a: .75, w: 2 * far }); L.seg(p, q, { c: C.signal, a: 1, w: 7 * far, dash: 2.6 * far, flow: this.still ? 0 : 1.5 }); } else L.seg(p, q, { c: C.signal, a: .26, w: 1.5 }); }
    if (this.showMarks !== false) for (const [d, f] of s.marks || []) { const k = smooth(13, 9.5, d); L.seg(s.p, f, { c: C.bone, a: k * (.34 + .3 * m), w: 1.3 }); L.seg(f, v3(f.x, f.y + .001, f.z + .001), { c: C.bone, a: k * .95, w: 7, dash: 0 }); }
    if (s.path) { const p = [s.p.clone().setY(ground(s.p.x, s.p.z) + .4), ...s.path.slice(s.i)]; L.path(dense(p, 1.4), { c: C.bone, a: .95, w: 5, dash: 1.15 }); }
    if (this.roadShown) { const R = this.roadShown, k = R.ok ? 1 : 0; if (R.pts.length > 1) { if (k) L.path(R.pts, { c: C.oxide, a: 1, w: 7.5, dash: 1.3, flow: this.still ? 0 : .8 }); else for (let i = 0, at = 0; i < R.pts.length - 1; i++) { L.seg(R.pts[i], R.pts[i + 1], { c: R.known[i] ? C.oxide : C.dim, a: R.known[i] ? 1 : .8, w: R.known[i] ? 6 : 4, dash: 1.3, at }); at += R.pts[i].distanceTo(R.pts[i + 1]); } } }
    L.end();
    if (s.goal) { this.target.visible = this.pulse.visible = true; const k = this.t * 1.1 % 1; this.lay(this.target, s.goal.x, s.goal.z, .8); this.lay(this.pulse, s.goal.x, s.goal.z, .8 + k * 1.7); this.pulse.material.opacity = .7 * (1 - k); } else this.target.visible = this.pulse.visible = false;
    const u = 1 - s.sure; this.doubt.visible = u > .15; if (this.doubt.visible) { this.lay(this.doubt, s.p.x, s.p.z, 1.2 + u * 5); this.doubt.material.opacity = u * .8; }
  }

  // ------------------------------------------------------------ camera
  // `want` is the view somebody asked for and `view` is where the springs have got to. `off` is the little extra that keeps rock out of the way.
  look(o, snap) {
    const w = this.want; w.yawOf = o.yawOf || null; w.hand = w.zoomed = false; if ('at' in o) { this.follow = typeof o.at === 'function' ? o.at : null; if (!this.follow) w.at.copy(o.at); } for (const k of ['yaw', 'pitch', 'dist', 'sx', 'sy', 'fov']) if (k in o) w[k] = o[k]; w.far = this.follow ? 110 : w.dist * 1.25; if (w.yawOf) w.yaw = w.yawOf(); // a view that stands still keeps what it shows in the picture
    const v = this.view, to = this.follow ? this.follow() : w.at, far = Math.hypot(to.x - v.at.x, to.z - v.at.z) + Math.abs(w.dist - v.dist); this.pace = Math.min(1.5 * (o.ease ?? 2.4), 5 / Math.abs(wrap(w.yaw - v.yaw)), 230 / far); this.since = 0; // a long way round takes longer
    this.was = null; this.run.set(0, 0, 0); Object.assign(this.plan, { a: 0, p: 0, wait: 0, held: 0 }); if (snap || this.still) { this.last = null; this.cut(); } // less motion: cut to the next view, don't fly there
  }
  /** be there now */
  cut() { const v = this.view, w = this.want, u = this.vel, f = this.off; if (this.follow) w.at.copy(this.follow()); if (w.yawOf) w.yaw = w.yawOf(); this.dodge(0); if (!w.yawOf) { w.yaw += this.plan.a; this.plan.a = 0; } v.at.copy(w.at); for (const k of ['yaw', 'pitch', 'dist', 'sx', 'sy', 'fov']) v[k] = w[k]; v.slim = this.slim(); v.free = this.follow ? 1 : 0; u.at.set(0, 0, 0); for (const k of ['yaw', 'pitch', 'zoom', 'sx', 'sy', 'fov', 'slim']) u[k] = 0; for (const k in f) { f[k] = this.offTo[k]; this.offV[k] = 0; } }
  /** The player turns the camera. It starts from exactly what's on the screen, and from then on the angle is theirs, unless rock hides the robot there after they let go. */
  turn(dx, dy) { const v = this.view, w = this.want, f = this.off, u = this.vel; if (!w.hand) { w.hand = true; w.yawOf = null; w.yaw = v.yaw += f.yaw; w.pitch = v.pitch = this.tilt(); f.yaw = f.pitch = u.yaw = u.pitch = this.offV.yaw = this.offV.pitch = this.plan.a = 0; } w.yaw -= dx * .0052; w.pitch = clamp(w.pitch + dy * .004, Math.min(.1, w.pitch), Math.max(1, w.pitch)); this.plan.p = this.plan.wait = this.plan.a = this.idle = 0; }
  zoom(k) { const w = this.want; if (!w.zoomed) { w.zoomed = true; w.dist = this.view.dist; } w.dist = clamp(w.dist * k, 16, w.far); }
  /** narrow screens stand further back */
  slim() { return clamp((1.15 - this.cam.aspect) / .7); }
  tilt() { const p = this.view.pitch; return Math.min(p + this.off.pitch, Math.max(p, STEEP)); }
  /** Rock between the camera and what it follows? Find the smallest change that sees past it, now and for the next second of the trip. */
  dodge(dt) {
    const w = this.want, g = this.plan, to = this.offTo; if (w.fixed || !this.follow && !w.hand) { to.yaw = to.pitch = to.zoom = g.a = 0; g.z = 1; return; }
    g.held += dt; if ((g.wait -= dt) <= 0) {
      g.wait = .1; const at = w.at, up = clamp(at.y - rock(at.x, at.z), 1.2, 5), far = w.dist * (1 + this.slim() * .72) * Math.cos(w.pitch), cap = Math.max(STEEP, w.pitch), spots = [0, .5, 1].map(t => { const x = at.x + this.run.x * t, z = at.z + this.run.z * t; return v3(x, t ? rock(x, z) + up : at.y, z); }); let best = null, now = null;
      for (const a of !this.follow || w.hand && this.idle < .8 ? [0] : g.a ? [g.a, ...SIDES] : SIDES) {
        const x = Math.sin(w.yaw + a), z = Math.cos(w.yaw + a); let top = -1, i = 0;
        for (let d = 1.5; i < CLOSER.length; d += .9 + d * .05) {
          for (const p of spots) top = Math.max(top, (rock(p.x + x * d, p.z + z * d) + Math.min(1.5, d * .3) - p.y) / d);
          for (; i < CLOSER.length && d >= far * CLOSER[i]; i++) { const need = Math.atan(top) + .03, p = clamp(need, w.pitch, cap), o = { a, z: CLOSER[i], p, cost: Math.abs(a) + (w.hand && a ? 1 : 0) + (1 - CLOSER[i]) * .9 + p - w.pitch + Math.max(0, need - cap) * 8 }; if (!best || o.cost < best.cost) best = o; if (a === g.a && o.z === g.z) now = o; }
        }
      }
      if (now && (best.cost > now.cost - .12 || g.held < .7 && now.cost < 1)) best = now; else g.held = 0; // stay put unless it's clearly better, so nothing flickers
      g.z = best.z; g.to = best.p; g.a = best.a;
    }
    if (!w.yawOf && g.a) { const a = Math.sign(g.a) * Math.min(Math.abs(g.a), .7 * dt); w.yaw += a; g.a -= a; if (Math.abs(g.a) < .001) g.a = 0; } // there's no need to swing back afterwards
    if (g.to >= g.p) { g.p = g.to; g.calm = 2.5; } else if ((g.calm -= dt) < 0) g.p = Math.max(g.to, g.p - .05 * dt); // up when it has to, down slowly
    to.yaw = w.yawOf ? g.a : 0; to.pitch = Math.max(0, g.p - w.pitch); to.zoom = Math.log(g.z);
  }
  moveCam(dt) {
    const v = this.view, w = this.want, u = this.vel, f = this.off, c = this.cam, go = v3();
    if (this.follow) { w.at.copy(this.follow()); if (this.was && dt) { go.subVectors(w.at, this.was).divideScalar(dt); if (go.length() > 40) go.set(0, 0, 0); this.run.lerp(go, 1 - Math.exp(-5 * dt)); } (this.was ||= v3()).copy(w.at); } if (w.yawOf) w.yaw = w.yawOf();
    // a new view starts gently. Once it's there the camera keeps up with the robot more closely, but lets it bob. Zoomed in, it has to follow a climb faster.
    this.since += dt; this.idle = (this.idle || 0) + dt; const on = this.follow ? smooth(0, 1.6, this.since) : 0, P = this.pace, k = lerp(P, 4.4, on), lead = .27 * on;
    spring(v.at, u.at, 'x', w.at.x + this.run.x * lead, k, dt); spring(v.at, u.at, 'z', w.at.z + this.run.z * lead, k, dt); spring(v.at, u.at, 'y', w.at.y, lerp(P, 2.4 + 25 * clamp(Math.abs(w.at.y - v.at.y) / w.dist - .06, 0, .24), on), dt);
    spring(v, u, 'yaw', w.hand ? w.yaw : v.yaw + wrap(w.yaw - v.yaw), w.hand ? lerp(18, 2.2, smooth(.4, .8, this.idle)) : lerp(P, 2.2, on), dt); spring(v, u, 'pitch', w.pitch, w.hand ? 18 : P, dt); v.zoom = Math.log(v.dist); spring(v, u, 'zoom', Math.log(w.dist), w.zoomed ? 9 : P, dt); v.dist = Math.exp(v.zoom);
    for (const n of ['sx', 'sy', 'fov']) spring(v, u, n, w[n], P, dt); v.slim ??= this.slim(); spring(v, u, 'slim', this.slim(), 6, dt); v.free = damp(v.free || 0, this.follow || w.hand ? 1 : 0, 2, dt);
    this.dodge(dt); for (const n in f) spring(f, this.offV, n, this.offTo[n], n === 'yaw' ? 2.2 : 3, dt);
    const yaw = this.facing = v.yaw + f.yaw, pitch = this.tilt(), dist = v.dist * Math.exp(f.zoom) * (1 + v.slim * .72), h = Math.cos(pitch) * dist; c.position.set(v.at.x + Math.sin(yaw) * h, v.at.y + Math.sin(pitch) * dist, v.at.z + Math.cos(yaw) * h);
    // never under the ground. It looks half a second ahead and starts to rise early, or a ledge would throw it up in one frame.
    // The still views were set up by hand, and may stand in the crater's rim, which can't be seen from behind.
    const { x, y, z } = c.position, l = this.last, vx = l && dt ? (x - l.x) / dt : 0, vz = l && dt ? (z - l.z) / dt : 0, floor = (X, Z) => { const r = rock(X, Z) + 2.2; return lerp(Math.hypot(X, Z) < 62 ? r : 3, r, v.free); }; this.last = { x, z };
    let up = 0; for (const t of [0, .15, .3, .45]) { const d = y - floor(x + vx * t, z + vz * t); if (d < 1.5) up = Math.max(up, (d > -1.5 ? (d + 1.5) ** 2 / 6 : 0) - d); }
    if (l) spring(v, u, 'lift', up, 12, dt); else { v.lift = up; u.lift = 0; } c.position.y = Math.max(y + v.lift, floor(x, z) - 1.4); c.lookAt(v.at);
    if (c.fov !== v.fov) c.fov = v.fov; if (v.sx || v.sy) c.setViewOffset(this.w, this.h, -v.sx * this.w, -v.sy * this.h, this.w, this.h); else c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.sky.position.copy(c.position); this.motes.u.uAt.value.copy(v.at); this.light.follow(v.at, clamp(v.dist * 1.05, 30, 78));
    const px = this.h * this.dpr / (2 * Math.tan(c.fov * Math.PI / 360)); this.dots.material.uniforms.uPx.value = this.puffs.px.value = this.motes.u.uPx.value = this.devil.u.uPx.value = px;
  }
  /** Never more pixels than anyone would notice. `scale` is what main.js turns down on slow graphics. */
  size() { const e = this.r.domElement, w = e.clientWidth || innerWidth, h = e.clientHeight || innerHeight, small = this.quality < 1, mem = navigator.deviceMemory, weak = small && mem && (mem < 4 || navigator.hardwareConcurrency <= 4); this.w = w; this.h = h;
    this.dpr = Math.max(.7, Math.min(devicePixelRatio || 1, weak ? 1.4 : small ? 1.75 : 2, Math.sqrt(7e6 / (w * h))) * this.scale); this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.lines.view.value.set(w * this.dpr, h * this.dpr); this.lines.k = this.dpr; this.say('size'); }
  /** `shade` is how many seconds a shadow map may be reused for. 0 in the game, a little more behind the start screen. */
  render() { if (this.lost) return; if (this.shaded == null || this.t - this.shaded >= this.shade) { this.shaded = this.t; this.r.shadowMap.needsUpdate = true; } this.r.render(this.scene, this.cam); }

  // ------------------------------------------------------------ pointing at things
  ray(px, py) { const r = this._ray ||= new T.Raycaster(); r.setFromCamera({ x: px / this.w * 2 - 1, y: 1 - py / this.h * 2 }, this.cam); return r.ray; }
  under(px, py) { // nearest robot or thing under the pointer, else a rock, else the ground
    const ray = this.ray(px, py), g = this.hitGround(ray), lim = g ? g.distanceTo(ray.origin) + 3 : 1e9; let best = null, bd = 1e9; const c = v3();
    for (const p of this.pick) { const at = p.at(), d = ray.closestPointToPoint(at, c).distanceTo(at), l = c.distanceTo(ray.origin); if (d < p.r && (l < lim + p.r || this.xray && p.relay) && l < bd) { bd = l; best = p; } }
    let rock = null; if (!best && g) { let m = 1.1; for (const o of this.rocks) if (o.s.x > .3) { const d = Math.hypot(o.x - g.x, o.z - g.z) / o.s.x; if (d < m) { m = d; rock = o; } } }
    return { thing: best, rock, ground: g };
  }
  hitGround(ray) { let t = 1, h = 0; const o = ray.origin, d = ray.direction; for (let i = 0; i < 400; i++) { const x = o.x + d.x * t, z = o.z + d.z * t; h = o.y + d.y * t - ground(x, z); if (h < .02) { for (let k = 0; k < 8; k++) { t -= .25; if (o.y + d.y * t > ground(o.x + d.x * t, o.z + d.z * t)) break; } return Math.hypot(x, z) < 63 ? v3(x, 0, z).setY(ground(x, z)) : v3(x, 0, z).multiplyScalar(56 / Math.hypot(x, z)); } t += Math.max(.18, h * .5); if (t > 320) break; } return null; }
  screen(p) { const q = p.clone().project(this.cam); return { x: (q.x + 1) / 2 * this.w, y: (1 - q.y) / 2 * this.h, front: q.z < 1 }; }
}
/** resample a polyline and lay it on the ground */
function dense(p, step = 1.2) { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / step)); for (let k = 0; k < n; k++) { const x = lerp(a.x, b.x, k / n), z = lerp(a.z, b.z, k / n); o.push(v3(x, ground(x, z) + .35, z)); } } o.push(p[p.length - 1].clone()); return o; }
