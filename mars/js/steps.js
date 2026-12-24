// The timeline. The land is only dots until the rover has driven over it, and it can only drive as far as I've built.
// The page already holds the finished picture. This plays how it got there, once, when you reach it.
const sec = document.querySelector('#progress'), $ = (s, e = sec) => e.querySelector(s), $$ = (s, e = sec) => [...e.querySelectorAll(s)];
const R = 21.5, AXLES = [-54, 0, 54], clamp = v => Math.max(0, Math.min(1, v)), set = (e, k, v) => e.setAttribute(k, v);
const seen = new Set(), off = new Set(), acts = []; let now = null, last = 0, asked = 0;

/** The rover crosses one picture, and the ground behind it turns solid. */
function drive(svg) {
  const rover = $('.rover', svg), { x, k: K, f } = rover.dataset, k = +K, solid = $('.solid', svg), melt = $('.melt', svg), road = $('.was .road', svg), full = solid.getAttribute('width');
  const top = $('.top', rover), arm = $('.arm', rover), wheels = $$('.wheel', rover), things = [...$$('[data-at]', svg), ...($('.pole', svg) ? [$('.flag')] : [])];
  let P, from, to, v, t, lean, spin;
  // how high the ground is, read off the road
  const high = X => { let a = 0, b = P.length - 1; while (b - a > 1) { const m = a + b >> 1; P[m].x <= X ? a = m : b = m; } return P[a].y + (P[b].y - P[a].y) * clamp((X - P[a].x) / (P[b].x - P[a].x)); };
  const put = X => {
    const y = high(X), h = AXLES.map(a => (high(X + a * k) - y) / k), w = h.map(d => (d - R).toFixed(1)), a = ((h[0] + h[1]) / 2 - 52).toFixed(1), b = ((h[0] + h[2]) / 2 - 72).toFixed(1), F = +f + Math.round((X - (x || +f - 68 * k)) / 10) * 10;
    set(solid, 'width', F + 2000); set(melt, 'transform', `translate(${F})`); set(rover, 'transform', `translate(${X.toFixed(1)} ${y.toFixed(1)}) scale(${k})`);
    set(top, 'transform', `translate(0 ${((h[0] + h[2]) / 2).toFixed(1)}) rotate(${lean.toFixed(2)} 0 -50)`); set(arm, 'd', `M-54 ${w[0]}L-28 ${a} 0 ${w[1]}M-28 ${a}L-4 ${b} 54 ${w[2]}`);
    wheels.forEach((e, i) => set(e, 'transform', `translate(${AXLES[i]} ${w[i]}) rotate(${(X / k / R * 57.3 % 360).toFixed(1)})`));
    return Math.atan2(h[2] - h[0], 108) * 57.3;
  };
  return {
    see: svg,
    wait() { svg.classList.add('play'); things.forEach(e => e.classList.add('wait')); if (!P) { const n = road.getTotalLength(); P = Array.from({ length: 241 }, (_, i) => road.getPointAtLength(n * i / 240)); } lean = spin = 0; put(-1400); },
    start() { const b = svg.getBoundingClientRect(), s = svg.viewBox.baseVal?.width ? b.width / svg.viewBox.baseVal.width : 1; from = -b.left / s - 90 * k; to = x ? +x : (innerWidth - b.left) / s + 90 * k; v = Math.max(x ? 215 : 240, (to - from) / 3.3); t = 0; },
    step(dt) {
      const stop = x ? 1 : 0, cruise = (to - from) / v - stop / 2; t += dt; const u = clamp((t - cruise) / (stop || 1)), X = t < cruise ? from + v * t : to - v * stop / 2 * (1 - u) ** 2;
      // the body hangs on springs. It leans with the ground, dips when it brakes, then settles.
      const tilt = put(X) + (x && u > 0 && u < .92 ? 4 : 0); for (let i = 0; i < 4; i++) { spin += ((tilt - lean) * 150 - spin * 9) * dt / 4; lean += spin * dt / 4; }
      for (const e of things) if (X > (e.dataset.at || -30)) e.classList.remove('wait');
      road.style.opacity = x ? 1 - u : ''; return t > cruise + stop + (x ? .7 : 0);
    },
    end() { if (!P) return; lean = 0; put(x ? +x : 900); things.forEach(e => e.classList.remove('wait')); if (!x) set(solid, 'width', full); svg.classList.remove('play'); }
  };
}
/** What comes next appears one thing at a time. The dots grow in place. */
const appear = e => { let t; return { see: e.closest('svg'), wait() { e.classList.add('wait'); }, start() { t = 0; sec.classList.add('look'); e.classList.remove('wait'); }, step: dt => (t += dt) > .42, end() { e.classList.remove('wait'); sec.classList.remove('look'); } }; };

function loop(time) {
  asked = 0; const dt = Math.min(.05, Math.max(.001, (time - last) / 1000)); last = time;
  if (now && (off.has(now.see) || now.step(dt))) { now.end(); now = null; } // once you've scrolled past, it's done, so the next picture never waits for one you can't see
  if (!now) { const i = acts.findIndex(a => seen.has(a.see)); sec.classList.toggle('idle', i < 0); if (i < 0) return; now = acts.splice(i, 1)[0]; now.start(); }
  asked = requestAnimationFrame(loop);
}
const wake = () => { if (!asked) { last = performance.now(); asked = requestAnimationFrame(loop); } };
const finish = () => { cancelAnimationFrame(asked); asked = 0; for (const a of [now, ...acts.splice(0)]) a?.end(); now = null; };

if (sec && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const pics = $$('.land, .strip');
  for (const p of pics) { if ($('.rover', p)) acts.push(drive(p)); $$('.art', p).forEach(e => acts.push(appear(e))); }
  // set the scene just before it comes into view, so the finished picture is there until then
  let ready = false; new IntersectionObserver(([e]) => { sec.classList.toggle('near', e.isIntersecting); if (e.isIntersecting && !ready) { ready = true; acts.forEach(a => a.wait()); } }, { rootMargin: '160px' }).observe(sec);
  const eye = new IntersectionObserver(es => { for (const { target: p, intersectionRatio: r } of es) { r < .6 ? seen.delete(p) : seen.add(p); r ? off.delete(p) : off.add(p); } if (seen.size) wake(); }, { threshold: [0, .6] }); pics.forEach(p => eye.observe(p));
  matchMedia('print').addEventListener('change', e => e.matches && finish()); addEventListener('beforeprint', finish);
}
