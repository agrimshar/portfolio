import { lightDelay, spell } from './delay.js';
import { GLYPH } from './glyphs.js';
import { sound } from './sound.js';
import './kit.js';

const $ = s => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)').matches, B = document.body;

// ---- marks and small controls
document.querySelectorAll('.switches button').forEach(b => b.firstElementChild.innerHTML = GLYPH[b.dataset.k]);
$('#map i').innerHTML = GLYPH.vision; $('#drop i').innerHTML = GLYPH.mesh; $('#sound').innerHTML = GLYPH.sound; $('#exit').innerHTML = $('#find button').innerHTML = GLYPH.close;
$('#sound').onclick = e => { const v = !sound.on; sound.set(v); e.currentTarget.setAttribute('aria-pressed', v); if (v) sound.tap(); };
$('#copy').onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText($('#mail').textContent); b.textContent = 'Email copied'; } catch { const r = document.createRange(); r.selectNodeContents($('#mail')); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'Email selected'; } setTimeout(() => b.textContent = 'Copy my email', 2200); };

// ---- the dot that is really travelling at the speed of light
{ const d = lightDelay(), t0 = Date.now(), trip = $('#trip'), p = $('#light'), one = spell(d); let last = '';
  const run = () => { const s = (Date.now() - t0) / 1000, back = s > d, k = back ? Math.min(1, (s - d) / d) : s / d; trip.style.setProperty('--at', k.toFixed(5)); trip.classList.toggle('back', back);
    const say = !back ? `This dot left Earth when you opened the page. It's moving at the speed of light, and it still needs ${spell(d - s)} to get to Mars.` : k < 1 ? `Your dot reached Mars after ${one}. Now you're waiting for the answer to come back.` : `There and back in ${spell(d * 2)}. That's one question.`; if (say !== last) p.textContent = last = say; };
  run(); setInterval(run, 1000); }

// ---- the world
let world, game, studio;
const LINES = { '111': 'Scout looks, Vision maps, Mesh shares. The rover drives somewhere it\'s never been.', '011': 'Without Scout, nobody has seen the other side. The rover stops where its map ends.', '101': 'Without Mesh, Scout has the whole map and nobody else does. The rover sits and waits.', '110': 'Without Vision it\'s all just photos. Scout flew right over the road, but there\'s no map to drive on.' };
document.querySelectorAll('.switches button').forEach(b => b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); sound.start(); on ? sound.fix() : sound.cut(); studio?.view('toy').toggle(b.dataset.k); const k = [...document.querySelectorAll('.switches button')].map(x => +(x.getAttribute('aria-pressed') === 'true')).join(''), n = [...k].filter(c => c === '1').length; $('#verdict').textContent = LINES[k] || (n ? 'One part on its own can\'t get the rover anywhere.' : `Now it has to ask Earth. That's ${spell(lightDelay() * 2)} for every single question.`); });

const hero = () => { const w = innerWidth / innerHeight, wide = w > 1.05, box = $('.intro'), low = (box.offsetTop + box.offsetHeight + 36) / $('#hero').clientHeight - .415; // on tall screens the base slides down until its mast is clear of the text
  world.look({ at: heroAt, yaw: -.93, pitch: .035, dist: wide ? 38 : 34, sx: wide ? .12 : .06, sy: wide ? .15 : Math.min(.3, Math.max(.1, low)), fov: 30, ease: 1.6 }, !game.playing && !hero.done); world.want.fixed = 1; hero.done = true; };
let heroAt;
async function boot() {
  const [{ World }, { Game }, T, { BASE }, { Studio }] = await Promise.all([import('./world.js'), import('./game.js'), import('./vendor/three.module.min.js'), import('./land.js'), import('./studio.js')]);
  world = new World($('#world'), { still }); game = new Game(world); heroAt = new T.Vector3(BASE.x + 3, 5, BASE.z - 1); hero();
  game.onexit = hash => { B.classList.remove('playing'); $('#hud').hidden = true; world.want.fixed = 1; B.classList.toggle('lit', !!game.finished && world.light.name === 'dusk'); hero(); size(); setHash(hash); if (hash) $(hash)?.scrollIntoView(); else scrollTo(0, 0); $('#play').textContent = game.finished ? 'Go back to Mars' : 'Keep going'; if (!hash) $('#play').focus({ preventScroll: true }); };
  world.step(.016); world.render(); B.classList.add('ready'); const b = $('#play'); b.disabled = false; b.textContent = 'Land on Mars';
  const play = () => { B.classList.remove('kitted'); $('#kitview').hidden = true; $('main').hidden = $('header').hidden = false; scrollTo({ top: 0, behavior: 'instant' }); B.classList.add('playing'); $('#hud').hidden = false; world.want.fixed = 0; size(); game.play(); setHash('#play'); };
  b.onclick = $('#again').onclick = play; $('#exit').onclick = () => game.exit(); addEventListener('hashchange', () => { if (location.hash === '#play' && !game.playing) play(); else if (location.hash !== '#play' && game.playing) game.exit(location.hash); });
  studio = new Studio({ still }); let seen = true; new IntersectionObserver(e => seen = e[0].isIntersecting).observe($('#hero'));
  const size = () => { world.size(); if (!game.playing) hero(); }; let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(size, 80); size(); });
  document.fonts?.ready.then(size); let px = 0; addEventListener('pointermove', e => px = e.clientX / innerWidth - .5);
  let last = performance.now(), slow = 0, count = 0;
  const loop = now => { // the first frame can carry a time from before `last`, and stepping backwards throws Scout into the sky
    requestAnimationFrame(loop); const raw = (now - last) / 1000, dt = Math.max(.001, Math.min(.05, raw)); last = now; if (document.hidden) return;
    if (game.playing || seen) { if (!game.playing) { world.want.yaw = -.93 - (still ? 0 : px * .09 + Math.sin(now / 9000) * .03); } world.step(dt); game.tick(dt); world.render();
      if (raw < .25) { slow += raw; if (++count === 50) { const a = slow / 50; if (a > .026 && world.dpr > .75) { world.dpr = Math.max(.75, world.dpr * .82); world.size(); } slow = count = 0; } } }
    if (!game.playing) studio.frame(dt);
  };
  addEventListener('pointerdown', () => game.playing && sound.start()); // a link straight to #play has had no press yet, so sound waits for the first one
  requestAnimationFrame(loop); if (location.hash === '#play') play(); window.mal = { world, game, studio };
}
function setHash(h) { try { history.replaceState(null, '', h || location.pathname + location.search); } catch { } }
boot().catch(e => { console.error(e); const b = $('#play'); b.textContent = 'This device can\'t draw the world'; document.querySelectorAll('canvas').forEach(c => c.hidden = true); });
