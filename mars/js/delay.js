// How long light takes to get from Earth to Mars right now. The home page imports this file too,
// so it only holds a few pure functions: nothing here runs, stores or draws anything on import.
// JPL approximate orbital elements, good from 1800 to 2050. Off by well under a second.
const EL = {
  earth: [1.00000261, .00000562, .01671123, -.00004392, -.00001531, -.01294668, 100.46457166, 35999.37244981, 102.93768193, .32327364, 0, 0],
  mars: [1.52371034, .00001847, .09339410, .00007882, 1.84969142, -.00813131, -4.55343205, 19140.30268499, -23.94362959, .44441088, 49.55953891, -.29257343],
};
const DEG = Math.PI / 180;

/** Where a planet is around the Sun, in astronomical units. T is centuries since 2000. */
export function position(planet, T) {
  const q = EL[planet], at = i => q[i] + q[i + 1] * T;
  const a = at(0), e = at(2), I = at(4) * DEG, L = at(6), w = at(8), O = at(10) * DEG;
  const M = ((L - w) % 360) * DEG;
  let E = M;
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), o = w * DEG - O;
  const co = Math.cos(o), so = Math.sin(o), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  return [(co * cO - so * sO * cI) * x + (-so * cO - co * sO * cI) * y,
    (co * sO + so * cO * cI) * x + (-so * sO + co * cO * cI) * y, so * sI * x + co * sI * y];
}

/** One-way light time in seconds. */
export function lightDelay(ms = Date.now()) {
  const T = (ms / 864e5 + 2440587.5 - 2451545) / 36525, a = position('earth', T), b = position('mars', T);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 499.004784;
}
/** 497 -> "8:17" */
export const clock = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
/** 497 -> "8 min 17 s", and a number never wraps away from its unit */
export const spell = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60), r = s % 60; return (m ? m + '\u00a0min' : '') + (m && r ? ' ' : '') + (r || !m ? r + '\u00a0s' : ''); };
