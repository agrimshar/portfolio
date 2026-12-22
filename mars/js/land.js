// The shape of the basin: one height function that the ground, the robots and the planner all share.
import { noise, fbm, smooth, clamp, lerp } from './noise.js';

export const REACH = 57;                       // how far from the middle anyone can go
export const BASE = { x: -27, z: 15 };
export const ICE = { x: 31, z: -15 };
export const PASS_Z = -7, SADDLE_Z = 35;       // the narrow way over the ridge, and the easy way round
export const CEILING = 8.2;                    // Scout can't climb higher than this, the air is too thin
export const DUNES = { x: -17, z: -33 };
export const PIT = { x: 41, z: 17 };
export const MESAS = [[-41, -12, 5.5, 11], [18, 13, 4.2, 9.5], [44, -36, 6.5, 13], [14, -41, 4.4, 10], [-9, 48, 4.6, 9], [-29, 47, 4.8, 11], [52, 2, 4.6, 12]];
const CRATERS = [[-8, 4, 3.6], [22, -30, 4.2], [30, 40, 5], [-34, -1, 2.6], [36, 4, 2.8], [-14, 31, 3], [17, -2, 2.2], [-3, -46, 3.4]];

export const ridgeX = z => 4 + 6.5 * Math.sin(z * .062 + .5);

const crater = (d, r, depth) => { const q = d / r; if (q > 2.2) return 0; const bowl = q < 1 ? (q * q - 1) * depth : 0; return bowl + depth * .42 * Math.exp(-Math.pow((q - 1.05) / .32, 2)); };
// cliffs stand on a skirt of fallen rock, like real ones do
const cliff = t => { t = clamp(t); return t < .42 ? .17 * smooth(0, 1, t / .42) * (t / .42) : .17 + .83 * smooth(0, 1, (t - .42) / .58); };
const terrace = (h, step) => { const k = h / step, f = Math.floor(k), t = k - f; return (f + smooth(.55, 1, t)) * step; };

export function height(x, z) {
  const r = Math.hypot(x, z);
  let h = fbm(x * .028, z * .028, 3) * 2.6 + noise(x * .13, z * .13) * .42;
  for (const c of CRATERS) h += crater(Math.hypot(x - c[0], z - c[1]), c[2], c[2] * .3);

  // rock: the ridge, the mesas and the basin wall share one stepped profile
  const wob = noise(x * .11, z * .11) * 2.4 + noise(x * .3, z * .3) * .7;
  const dx = x - ridgeX(z) + wob, open = Math.min(1 - .74 * Math.exp(-Math.pow((z - PASS_Z) / 3.2, 2)), 1 - Math.exp(-Math.pow((z - SADDLE_Z) / 8.5, 4)));
  let rock = (13 + 3 * noise(z * .09, 4.2)) * open * cliff((8.9 - Math.abs(dx)) / 7.2);
  for (const m of MESAS) { const d = Math.hypot(x - m[0], z - m[1]) + wob * .55; rock = Math.max(rock, m[3] * cliff((m[2] * 1.62 - d) / (m[2] * .98))); }
  const wall = r + noise(x * .05, z * .05) * 9 + wob * .8;
  rock = Math.max(rock, 15 * cliff((wall - 59) / 15) + 5 * smooth(74, 96, wall));
  if (rock > .05) h = lerp(h, h * .35 + lerp(rock, terrace(rock, 2.5), .72), smooth(0, 1.2, rock));

  // the ice crater, wide and shallow enough to drive into from the south
  const di = Math.hypot(x - ICE.x, z - ICE.z), ci = smooth(16, 11, di);
  if (ci > 0) h = lerp(h, .3 + crater(di, 9.5, 2.5) * (1 - .55 * smooth(5.5, 8.5, di) * smooth(-.2, .7, (z - ICE.z) / (di + .01))), ci);
  // the pit: a hole where a lava tube roof fell in
  const dp = Math.hypot(x - PIT.x, z - PIT.z) + noise(x * .7, z * .7) * .5;
  if (dp < 9) { h = lerp(h, .8, smooth(9, 5, dp)); h -= 9 * smooth(3.5, 2.7, dp); }
  // dunes: smooth sand, nothing for a camera to hold on to
  const dd = smooth(17, 9, Math.hypot((x - DUNES.x) * .8, z - DUNES.z));
  if (dd > 0) { const p = x * .62 + z * .95 + noise(x * .08, z * .08) * 7, s = .5 + .5 * Math.sin(p); h = lerp(h, .7 + Math.pow(s, 1.6) * .75, dd); }
  // level ground for the base
  const db = Math.hypot(x - BASE.x, z - BASE.z);
  if (db < 20) h = lerp(h, 0, smooth(20, 12.5, db));

  // far country
  if (r > 90) h += smooth(90, 150, r) * (-9 + 7 * fbm(x * .012, z * .012, 3)) + smooth(150, 260, r) * Math.max(0, terrace(46 * (fbm(x * .0058 + 3.1, z * .0058, 3) + .16), 9));
  return h;
}

// ---- a cached copy for things that ask often
const N = 257, S = .5, O = -64, H = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = height(O + i * S, O + j * S);
export function ground(x, z) {
  const u = clamp((x - O) / S, 0, N - 1.001), v = clamp((z - O) / S, 0, N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
}
export function normal(x, z, out, e = .6) {
  const a = ground(x + e, z) - ground(x - e, z), b = ground(x, z + e) - ground(x, z - e);
  return out.set(-a, 2 * e, -b).normalize();
}
export const slope = (x, z, e = .7) => Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e);

/** Can these two see each other? `bend` lets a radio graze that many metres of rock. */
export function inSight(ax, ay, az, bx, by, bz, bend = 0) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.1);
  for (let i = 1; i < n; i++) { const t = i / n; if (ground(ax + (bx - ax) * t, az + (bz - az) * t) > ay + (by - ay) * t + bend) return false; }
  return true;
}
