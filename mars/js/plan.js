// A* on a 2 m grid. Both robots plan with it. Scout assumes unknown ground is clear and replans when it learns otherwise;
// the rover only trusts ground that is already on the shared map.
import { ground, slope, CEILING, REACH } from './land.js';

export const CELL = 2, SIDE = 60, HALF = SIDE * CELL / 2;
export const idx = (x, z) => { const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL); return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i; };
export const cx = k => (k % SIDE + .5) * CELL - HALF, cz = k => (Math.floor(k / SIDE) + .5) * CELL - HALF;

export const tooHigh = new Uint8Array(SIDE * SIDE), tooSteep = new Uint8Array(SIDE * SIDE), cost = new Float32Array(SIDE * SIDE);
for (let k = 0; k < SIDE * SIDE; k++) {
  const x = cx(k), z = cz(k); let top = -99, st = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + a * .9, Z = z + b * .9; top = Math.max(top, ground(X, Z)); st = Math.max(st, slope(X, Z)); }
  const out = Math.hypot(x, z) > REACH;
  tooHigh[k] = out || top > CEILING ? 1 : 0;
  tooSteep[k] = out || st > .78 || ground(x, z) < -5 ? 1 : 0;
  cost[k] = st;
}

const g = new Float32Array(SIDE * SIDE), from = new Int32Array(SIDE * SIDE), done = new Uint8Array(SIDE * SIDE);
/** blocked(k) says which cells are off limits. Returns [[x,z],...] or null. */
export function route(ax, az, bx, bz, blocked, weight = 0) {
  const s = idx(ax, az), t = idx(bx, bz); if (s < 0 || t < 0) return null;
  g.fill(1e9); done.fill(0); from.fill(-1); g[s] = 0;
  const heap = [[0, s]], tx = t % SIDE, tz = Math.floor(t / SIDE);
  const push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const a = heap[0], b = heap.pop(); if (heap.length) { heap[0] = b; let i = 0; for (; ;) { let l = 2 * i + 1; if (l >= heap.length) break; if (l + 1 < heap.length && heap[l + 1][0] < heap[l][0]) l++; if (heap[i][0] <= heap[l][0]) break;[heap[l], heap[i]] = [heap[i], heap[l]]; i = l; } } return a; };
  while (heap.length) {
    const k = pop()[1]; if (done[k]) continue; done[k] = 1; if (k === t) break;
    const i = k % SIDE, j = Math.floor(k / SIDE);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue; const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= SIDE || J >= SIDE) continue;
      const n = J * SIDE + I; if (done[n] || (blocked(n) && n !== t && k !== s)) continue;
      if (a && b && (blocked(j * SIDE + I) || blocked(J * SIDE + i))) continue;
      const c = g[k] + Math.hypot(a, b) * (1 + weight * cost[n]);
      if (c < g[n]) { g[n] = c; from[n] = k; push([c + Math.hypot(I - tx, J - tz), n]); }
    }
  }
  if (!done[t]) return null;
  const cells = []; for (let k = t; k !== -1; k = from[k]) cells.push(k); cells.reverse();
  const pts = cells.map(k => [cx(k), cz(k)]); pts[0] = [ax, az]; pts[pts.length - 1] = [bx, bz];
  return tidy(pts, blocked);
}
const clear = (a, b, blocked) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / .7); for (let i = 1; i < n; i++) { const k = idx(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (k < 0 || blocked(k)) return false; } return true; };
/** Pull the string tight, then round the corners. */
function tidy(p, blocked) {
  const q = [p[0]]; let i = 0;
  while (i < p.length - 1) { let j = Math.min(p.length - 1, i + 14); while (j > i + 1 && !clear(p[i], p[j], blocked)) j--; q.push(p[j]); i = j; }
  let out = q;
  for (let n = 0; n < 2; n++) { const r = [out[0]]; for (let k = 0; k < out.length - 1; k++) { const a = out[k], b = out[k + 1]; r.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } r.push(out[out.length - 1]); out = r; }
  return out;
}
