// Everything built by hand from simple solids. Faces -Z is "forward" for robots.
import * as T from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { M, U, INK } from './look.js';
import { rng, noise, clamp } from './noise.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const add = (g, geo, mat, x = 0, y = 0, z = 0, o = {}) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (o.r) m.rotation.set(...o.r); if (o.s) m.scale.set(...(Array.isArray(o.s) ? o.s : [o.s, o.s, o.s])); m.castShadow = o.cast !== false; m.receiveShadow = o.recv !== false; g.add(m); return m; };
const box = (w, h, d, r = .08, s = 4) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2, h / 2, d / 2));
const cyl = (a, b, h, n = 28) => new T.CylinderGeometry(a, b, h, n);
const ball = (r, n = 28) => new T.SphereGeometry(r, n, Math.round(n * .7));
const Y = V(0, 1, 0);
/** a rounded rod from a to b */
function rod(g, a, b, r, mat) { const d = b.clone().sub(a), m = add(g, new T.CapsuleGeometry(r, d.length(), 6, 12), mat); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(Y, d.normalize()); return m; }

// ---------------------------------------------------------------- Scout
const bladeShape = (L, w) => { const s = new T.Shape(); s.moveTo(.05, -w * .3); s.quadraticCurveTo(L * .3, -w * .75, L * .55, -w * .5); s.lineTo(L * .96, -w * .22); s.quadraticCurveTo(L, 0, L * .96, w * .22); s.lineTo(L * .4, w * .42); s.quadraticCurveTo(L * .15, w * .42, .05, w * .3); return new T.ExtrudeGeometry(s, { depth: .018, bevelEnabled: false, curveSegments: 10 }); };
const discMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uA: { value: 0 } },
  vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 v;uniform float uA;void main(){float r=length(v);float a=smoothstep(1.,.97,r)*(.10+.12*smoothstep(.5,1.,r)+.35*smoothstep(.93,.97,r));gl_FragColor=vec4(1.,.97,.92,a*uA);}' });

export function makeScout() {
  const g = new T.Group(), b = new T.Group(); g.add(b);
  add(b, box(1.3, .56, 1.5, .24, 6), M.bone, 0, 0, 0);
  add(b, box(1.34, .1, 1.1, .05), M.graphite, 0, -.05, .04);
  add(b, box(.7, .1, .62, .05), M.oxide, 0, .27, .3);
  // the eye
  const eye = new T.Group(); eye.position.set(0, -.08, -.66); b.add(eye);
  add(eye, new T.TorusGeometry(.27, .06, 14, 36), M.oxide, 0, 0, -.07);
  add(eye, ball(.27), M.glass, 0, 0, .02);
  const glint = add(eye, ball(.05, 12), M.lamp, -.09, .11, -.22, { cast: false });
  // arms, pods, rotors
  const rotors = [], blade = bladeShape(1.12, .2);
  for (const [sx, sz, dir] of [[1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]]) {
    const tip = V(sx * 1.34, .24, sz * 1.26);
    rod(b, V(sx * .48, .06, sz * .5), tip.clone().add(V(0, -.05, 0)), .062, M.graphite);
    add(b, cyl(.15, .18, .34), M.bone, tip.x, tip.y + .02, tip.z); add(b, cyl(.155, .155, .07), M.oxide, tip.x, tip.y - .1, tip.z);
    const r = new T.Group(); r.position.set(tip.x, tip.y + .27, tip.z); b.add(r); add(r, cyl(.055, .055, .16, 14), M.graphite, 0, -.04, 0);
    for (let i = 0; i < 2; i++) { const m = add(r, blade, M.graphite, 0, 0, 0); m.rotation.set(-Math.PI / 2 + .12, 0, i * Math.PI, 'ZYX'); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, i * Math.PI, 0); }
    const disc = add(b, new T.CircleGeometry(1.16, 48), discMat, tip.x, tip.y + .27, tip.z, { r: [-Math.PI / 2, 0, 0], cast: false, recv: false }); disc.renderOrder = 4;
    rotors.push({ r, dir });
    // legs
    const foot = V(sx * .92, -1.02, sz * .92); rod(b, V(sx * .42, -.2, sz * .46), foot, .035, M.steel); add(b, ball(.085, 14), M.graphite, foot.x, foot.y, foot.z);
  }
  // solar cap on a short mast
  add(b, cyl(.05, .05, .36, 12), M.graphite, 0, .4, .02); add(b, box(.86, .05, .86, .03), M.panel, 0, .6, .02); add(b, box(.9, .03, .9, .02), M.steel, 0, .575, .02);
  add(b, cyl(.018, .018, .5, 8), M.graphite, .46, .5, .62); const tip = add(b, ball(.065, 14), M.signal, .46, .77, .62, { cast: false });
  return { g, body: b, eye, glint, rotors, tip, disc: discMat };
}

// ---------------------------------------------------------------- Relay, one node of the mesh
export function makeRelay() {
  const g = new T.Group(), b = new T.Group(); g.add(b);
  const lamp = M.signal.clone(); lamp.onBeforeCompile = M.signal.onBeforeCompile; lamp.customProgramCacheKey = M.signal.customProgramCacheKey;
  add(b, new T.CapsuleGeometry(.42, .3, 10, 28), M.bone, 0, 1.02, 0); add(b, cyl(.432, .432, .11, 36), M.oxide, 0, .94, 0); add(b, cyl(.3, .34, .16), M.graphite, 0, .52, 0);
  for (const a of [-.32, 0, .32]) add(b, ball(.045, 10), M.graphite, Math.sin(a) * .41, 1.2, -Math.cos(a) * .39);
  const legs = []; for (let i = 0; i < 3; i++) { const l = new T.Group(); l.rotation.y = i * Math.PI * 2 / 3 + .5; b.add(l); const h = new T.Group(); h.position.set(0, .56, -.22); l.add(h); rod(h, V(0, 0, 0), V(0, -.5, -.62), .05, M.steel); add(h, ball(.1, 14), M.graphite, 0, -.52, -.64, { s: [1, .55, 1] }); legs.push(h); }
  add(b, cyl(.028, .036, 1.15, 10), M.graphite, 0, 2.02, 0); add(b, cyl(.13, .13, .025, 20), M.steel, 0, 2.02, 0);
  const tip = add(b, ball(.17, 20), lamp, 0, 2.68, 0, { cast: false });
  return { g, body: b, legs, tip, lamp };
}

// ---------------------------------------------------------------- Rover
export function makeRover() {
  const g = new T.Group(), b = new T.Group(); g.add(b); b.position.y = 1.12;
  add(b, box(1.75, .62, 2.7, .2, 6), M.bone, 0, 0, 0); add(b, box(1.8, .12, 2.3, .06), M.oxide, 0, -.12, 0); add(b, box(1.5, .3, 2.3, .12), M.graphite, 0, -.36, 0);
  add(b, box(1.45, .05, 1.05, .02), M.panel, 0, .335, -.2);
  for (let i = -1; i < 2; i++) add(b, box(.02, .055, 1.03, .005), M.steel, i * .36, .337, -.2, { cast: false });
  // tray at the back
  const tray = new T.Group(); tray.position.set(0, .34, .86); b.add(tray);
  add(tray, box(1.4, .07, .95, .03), M.graphite, 0, 0, 0); for (const [w, d, x, z] of [[.07, .95, -.68, 0], [.07, .95, .68, 0], [1.4, .07, 0, .45], [1.4, .07, 0, -.45]]) add(tray, box(w, .3, d, .03), M.shade, x, .13, z);
  // head
  const neck = new T.Group(); neck.position.set(.0, .3, -1.02); b.add(neck); add(neck, cyl(.07, .09, .95, 16), M.graphite, 0, .46, 0);
  const head = new T.Group(); head.position.y = 1.1; neck.add(head); add(head, box(.98, .46, .5, .16, 6), M.bone, 0, 0, 0); add(head, box(.8, .32, .06, .03), M.graphite, 0, 0, -.24);
  for (const x of [-.21, .21]) { add(head, cyl(.135, .135, .08, 28), M.steel, x, 0, -.27, { r: [Math.PI / 2, 0, 0] }); add(head, ball(.115), M.glass, x, 0, -.285); add(head, ball(.026, 10), M.lamp, x - .035, .045, -.385, { cast: false }); }
  add(b, cyl(.02, .02, .9, 8), M.graphite, -.62, .78, .3); const tip = add(b, ball(.085, 14), M.signal, -.62, 1.26, .3, { cast: false });
  // six wheels on rocker arms
  const wheels = [], tyre = cyl(.46, .46, .44, 32), lug = box(.09, .07, .47, .02), hub = cyl(.2, .2, .47, 20);
  for (const sx of [-1, 1]) {
    for (const z of [-1.2, 0, 1.2]) {
      const w = new T.Group(); w.position.set(sx * 1.18, 0, z); g.add(w); const s = new T.Group(); w.add(s);
      add(s, tyre, M.graphite, 0, 0, 0, { r: [0, 0, Math.PI / 2] }); add(s, hub, M.oxide, 0, 0, 0, { r: [0, 0, Math.PI / 2], s: [1, 1.0, 1] });
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, l = add(s, lug, M.steel, 0, Math.cos(a) * .465, Math.sin(a) * .465, { cast: false }); l.rotation.set(a, 0, 0); l.rotation.order = 'XYZ'; l.geometry = lug; l.rotateY(Math.PI / 2); }
      wheels.push({ w, s, x: sx * 1.18, z });
    }
    rod(b, V(sx * .93, -.1, .1), V(sx * .98, -.48, -1.1), .06, M.steel); rod(b, V(sx * .93, -.1, .1), V(sx * .98, -.42, .6), .06, M.steel); rod(b, V(sx * .98, -.42, .6), V(sx * .98, -.55, 0), .05, M.steel); rod(b, V(sx * .98, -.42, .6), V(sx * .98, -.55, 1.16), .05, M.steel);
  }
  const cargo = new T.Group(); cargo.position.set(0, .3, 0); tray.add(cargo); const r = rng(5);
  for (let i = 0; i < 7; i++) add(cargo, shard(i + 2, .3 + r() * .12), M.ice, (r() - .5) * .85, r() * .22, (r() - .5) * .5, { r: [r() * 3, r() * 3, r() * 3] });
  cargo.visible = false;
  return { g, body: b, head, neck, wheels, cargo, tip };
}

// ---------------------------------------------------------------- Rocks and ice
/** a chunk of rock: a ball cut by flat planes, so facets read as broken stone */
export function stone(seed, squash = .8) {
  const r = rng(seed * 97 + 11), g = new T.IcosahedronGeometry(1, 3), p = g.attributes.position, v = V(0, 0, 0), cuts = [];
  for (let i = 0; i < 13; i++) cuts.push([V(r() - .5, (r() - .5) * 1.1 + .12, r() - .5).normalize(), .6 + r() * .27]);
  cuts.push([V(0, -1, 0), .35]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const k = v.dot(n) - d; if (k > 0) v.addScaledVector(n, -k * .96); } p.setXYZ(i, v.x, v.y * squash, v.z); }
  g.computeVertexNormals(); return g;
}
export function shard(seed, s = 1) { const r = rng(seed * 31), g = new T.CylinderGeometry(s * .22, s * .5, s * (1.4 + r()), 6, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * .75 + s * .12, p.getY(i) + (p.getX(i) + p.getZ(i)) * .7, p.getZ(i) * .8); g.computeVertexNormals(); return g; }

// ---------------------------------------------------------------- The base
export function makeBase() {
  const g = new T.Group(), glow = [];
  // home dome
  const home = new T.Group(); home.position.set(-3.2, 0, -2.2); g.add(home);
  add(home, new T.SphereGeometry(3.6, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M.bone, 0, .35, 0); add(home, cyl(3.75, 3.95, .7, 56), M.shade, 0, .2, 0); add(home, new T.TorusGeometry(3.61, .07, 10, 64), M.oxide, 0, .62, 0, { r: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .3, s = new T.Mesh(new T.TorusGeometry(3.6, .035, 8, 40, Math.PI / 2), M.shade); s.rotation.y = a; s.position.y = .35; home.add(s); }
  const lampMat = M.lamp.clone(); lampMat.onBeforeCompile = M.lamp.onBeforeCompile; lampMat.customProgramCacheKey = M.lamp.customProgramCacheKey; glow.push(lampMat);
  for (const a of [-1.55, -1.05, -.55, .92]) { const w = new T.Group(); w.rotation.y = a; home.add(w); const f = new T.Group(); f.position.set(0, 1.75, 3.33); f.rotation.x = -.42; w.add(f); add(f, cyl(.46, .46, .14, 32), M.graphite, 0, 0, 0, { r: [Math.PI / 2, 0, 0] }); add(f, cyl(.36, .36, .17, 32), lampMat, 0, 0, 0, { r: [Math.PI / 2, 0, 0], cast: false }); }
  add(home, cyl(.7, .8, .4, 28), M.graphite, 0, 3.95, 0); add(home, ball(.3), M.oxide, 0, 4.2, 0);
  // greenhouse
  const green = new T.Group(); green.position.set(4.2, 0, -3); g.add(green);
  add(green, cyl(2.95, 3.1, .6, 48), M.bone, 0, .2, 0); add(green, cyl(2.7, 2.7, .1, 40), M.soil, 0, .52, 0);
  const plants = new T.Group(); plants.position.y = .55; green.add(plants); const r = rng(12);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, d = .35 + Math.sqrt(i / 26) * 2, p = new T.Group(); p.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); p.rotation.y = r() * 6; const s = .5 + r() * .6 - d * .08; for (let k = 0; k < 5; k++) add(p, ball(.2, 10), M.leaf, Math.cos(k * 1.26) * .2, .3 + (k & 1) * .14, Math.sin(k * 1.26) * .2, { s: [1.1, .5, .7], r: [0, -k * 1.26, .6] }); add(p, cyl(.03, .04, .4, 6), M.leaf, 0, .12, 0); p.userData.s = s; p.scale.setScalar(.001); plants.add(p); }
  const pane = new T.Mesh(new T.IcosahedronGeometry(2.75, 2), new T.MeshPhysicalMaterial({ color: '#f4e8dc', roughness: .06, transparent: true, opacity: .17, side: T.FrontSide, depthWrite: false })); pane.position.y = .5; pane.scale.y = .92;
  const cut = new T.Plane(Y, -.45); void cut; green.add(pane); pane.renderOrder = 5;
  { const e = new T.EdgesGeometry(new T.IcosahedronGeometry(2.76, 1), 1), p = e.attributes.position; for (let i = 0; i < p.count; i += 2) { const a = V(p.getX(i), p.getY(i) * .92, p.getZ(i)), b = V(p.getX(i + 1), p.getY(i + 1) * .92, p.getZ(i + 1)); if (a.y < -.1 && b.y < -.1) continue; a.y = Math.max(a.y, 0); b.y = Math.max(b.y, 0); a.y += .5; b.y += .5; if (a.distanceTo(b) > .1) rod(green, a, b, .045, M.bone); } }
  const growLight = new T.PointLight('#ffd6a0', 0, 14, 1.6); growLight.position.set(0, 2.2, 0); green.add(growLight);
  // walkway and airlock
  const tube = add(g, new T.CapsuleGeometry(.95, 3.4, 10, 28), M.bone, .7, .75, -2.7, { r: [0, 0, Math.PI / 2] }); tube.scale.set(1, 1, 1); for (const x of [-.3, .7, 1.7]) add(g, new T.TorusGeometry(.97, .05, 8, 40), M.oxide, x, .75, -2.7, { r: [0, Math.PI / 2, 0] });
  add(g, box(1.8, 1.9, 1.7, .35, 6), M.bone, -2.2, .85, 1.5, { r: [0, .2, 0] }); const door = new T.Group(); door.position.set(-2.2, .85, 1.5); door.rotation.y = .2; g.add(door); add(door, box(1.05, 1.35, .1, .25, 6), M.graphite, 0, -.1, .84); add(door, box(.5, .3, .06, .1), lampMat, 0, .22, .89, { cast: false });
  // landing pad
  const pad = new T.Group(); pad.position.set(4.6, 0, 4.2); g.add(pad); add(pad, cyl(2.5, 2.62, .24, 56), M.shade, 0, .04, 0); add(pad, new T.TorusGeometry(2.05, .06, 8, 64), M.oxide, 0, .17, 0, { r: [Math.PI / 2, 0, 0], cast: false }); add(pad, cyl(.4, .4, .02, 32), M.oxide, 0, .165, 0, { cast: false }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; add(pad, ball(.09, 12), lampMat, Math.cos(a) * 2.35, .2, Math.sin(a) * 2.35, { cast: false }); }
  // power
  for (const [x, z] of [[-8.6, .6], [-8.6, 4], [-5.4, 5.6]]) { const p = new T.Group(); p.position.set(x, 0, z); p.rotation.y = .55; g.add(p); add(p, cyl(.07, .09, 1.2, 12), M.steel, 0, .55, 0); const t = new T.Group(); t.position.y = 1.2; t.rotation.x = .5; p.add(t); add(t, box(2.6, .07, 1.7, .03), M.steel, 0, 0, 0); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) add(t, box(.57, .04, .74, .02), M.panel, -.93 + i * .62, .035, -.4 + j * .8, { cast: false }); }
  // water, with a level you can read
  const tank = new T.Group(); tank.position.set(1.2, 0, .6); g.add(tank); add(tank, cyl(.98, 1.05, .28, 36), M.graphite, 0, .1, 0); add(tank, cyl(.98, .98, .16, 36), M.bone, 0, 2.52, 0); add(tank, new T.SphereGeometry(.97, 32, 12, 0, 7, 0, Math.PI / 2), M.bone, 0, 2.58, 0, { s: [1, .35, 1] });
  const water = add(tank, cyl(.82, .82, 1, 32), M.signal, 0, .24, 0, { cast: false }); water.geometry = water.geometry.clone().translate(0, .5, 0); water.scale.y = .16;
  const jar = add(tank, new T.CylinderGeometry(.9, .9, 2.24, 36, 1, true), new T.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: .2, roughness: .05, depthWrite: false }), 0, 1.34, 0, { cast: false }); jar.renderOrder = 5; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4; rod(tank, V(Math.cos(a) * .92, .24, Math.sin(a) * .92), V(Math.cos(a) * .92, 2.45, Math.sin(a) * .92), .04, M.graphite); }
  // antenna mast
  const mast = new T.Group(); mast.position.set(-.4, 0, -6.6); g.add(mast); add(mast, cyl(.08, .16, 7.2, 14), M.graphite, 0, 3.6, 0); add(mast, cyl(.6, .75, .3, 24), M.shade, 0, .12, 0); for (let i = 0; i < 3; i++) { const a = i * 2.09; rod(mast, V(0, 3, 0), V(Math.cos(a) * 1.7, 0, Math.sin(a) * 1.7), .03, M.steel); }
  const tip = add(mast, ball(.26), M.signal, 0, 7.4, 0, { cast: false });
  const dish = new T.Group(); dish.position.set(0, 5.4, .1); dish.rotation.set(-.9, .5, 0); mast.add(dish); add(dish, new T.SphereGeometry(1.15, 32, 10, 0, 7, 0, .85), M.bone, 0, -.78, 0, { r: [0, 0, 0] }).material = Object.assign(M.bone, {}); dish.children[0].rotation.x = Math.PI; dish.children[0].position.y = .95; rod(dish, V(0, 0, 0), V(0, .75, 0), .03, M.graphite); add(dish, ball(.08, 12), M.oxide, 0, .78, 0);
  // supplies
  for (const [x, z, s, a] of [[7.6, .6, .9, .3], [8.5, .9, .7, .9], [7.7, .7, .62, 1.2]]) add(g, box(s, s, s, .1), x === 7.7 ? M.oxide : M.bone, x, x === 7.7 ? 1.2 : s / 2, z, { r: [0, a, 0] });
  return { g, lamp: lampMat, plants, water, growLight, tip, mast, dish, pad: V(4.6, 0, 4.2) };
}

// ---------------------------------------------------------------- Things left behind
export function makeHelicopter() { // after Ingenuity: one blade gone, leaning in the sand
  const g = new T.Group(), b = new T.Group(); b.rotation.set(.12, .4, -.2); b.position.y = .85; g.add(b);
  add(b, box(.62, .5, .62, .06), M.relic, 0, 0, 0); add(b, cyl(.05, .05, 1.1, 10), M.relicDark, 0, .75, 0); add(b, box(.66, .04, .72, .02), M.panel, 0, 1.34, 0);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) rod(b, V(x * .2, .1, z * .2), V(x * .85, -.85, z * .85), .022, M.relicDark);
  const bl = bladeShape(1.55, .24); for (const [y, a, s] of [[.62, .3, 1], [.62, .3 + Math.PI, .42], [.95, 1.7, 1], [.95, 1.7 + Math.PI, .7]]) { const m = add(b, bl, M.relic, 0, y, 0); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, a, 0); m.scale.x = s; }
  add(g, bl, M.relic, 2.1, .08, .9, { r: [-1.5, 0, .8], s: [.5, 1, 1] }); return g;
}
export function makeOldRover() { // after Opportunity
  const g = new T.Group(), b = new T.Group(); b.position.y = .95; b.rotation.z = .07; g.add(b);
  add(b, box(1.2, .4, 1.5, .08), M.relicDark, 0, 0, 0);
  for (const [x, z, w, d, a] of [[0, .1, 1.3, 1.6, 0], [-1.05, .2, .9, 1.2, .08], [1.05, .2, .9, 1.2, -.05], [0, 1.25, 1.1, .8, .06]]) { add(b, box(w, .05, d, .02), M.panel, x, .3 + Math.abs(a) * .3, z, { r: [0, 0, a] }); add(b, box(w * .96, .03, d * .96, .01), M.relic, x, .325 + Math.abs(a) * .3, z, { r: [0, 0, a], s: [.97, 1, .92] }); }
  add(b, cyl(.05, .06, 1.1, 10), M.relic, .2, .85, -.5); add(b, box(.5, .16, .2, .05), M.relic, .2, 1.42, -.5, { r: [.35, .3, 0] }); for (const x of [.07, .33]) add(b, ball(.05, 10), M.glass, x, 1.38, -.62);
  for (const x of [-1, 1]) for (const z of [-.75, .05, .85]) { add(g, cyl(.3, .3, .28, 22), M.relicDark, x * .85, .22, z, { r: [0, 0, Math.PI / 2] }); rod(g, V(x * .6, .8, z * .4), V(x * .72, .3, z), .03, M.relic); }
  return g;
}

/** Points spread over a mesh's surface, so rocks and buildings turn up in the robots' map too. */
export function sprinkle(geo, matrix, per, r, out) {
  const p = geo.attributes.position, ix = geo.index, n = (ix ? ix.count : p.count) / 3, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), e = V(0, 0, 0), f = V(0, 0, 0);
  for (let i = 0; i < n; i++) { const q = k => ix ? ix.getX(i * 3 + k) : i * 3 + k; a.fromBufferAttribute(p, q(0)).applyMatrix4(matrix); b.fromBufferAttribute(p, q(1)).applyMatrix4(matrix); c.fromBufferAttribute(p, q(2)).applyMatrix4(matrix);
    const area = e.subVectors(b, a).cross(f.subVectors(c, a)).length() / 2; let k = area * per; k = Math.floor(k) + (r() < k % 1 ? 1 : 0);
    while (k-- > 0) { let s = r(), t = r(); if (s + t > 1) { s = 1 - s; t = 1 - t; } out.push([a.x + (b.x - a.x) * s + (c.x - a.x) * t, a.y + (b.y - a.y) * s + (c.y - a.y) * t, a.z + (b.z - a.z) * s + (c.z - a.z) * t]); } }
}
