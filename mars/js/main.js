import { lightDelay, position, spell } from './delay.js';
import { GLYPH } from './glyphs.js';
import { sound } from './sound.js';
import './kit.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], still = matchMedia('(prefers-reduced-motion: reduce)').matches, B = document.body;
import('./steps.js').catch(() => {}); // the timeline is finished without it, so a copy saved before this file existed still opens the game

// ---- marks and small controls
$$('.switches button').forEach(b => b.firstElementChild.innerHTML = GLYPH[b.dataset.k]);
$('#map i').innerHTML = GLYPH.vision; $('#drop i').innerHTML = GLYPH.mesh; $('#sound').innerHTML = GLYPH.sound; $('#exit').innerHTML = $('#find button').innerHTML = GLYPH.close;
$('#sound').setAttribute('aria-pressed', sound.on); $('#sound').onclick = e => { const v = !sound.on; sound.set(v); e.currentTarget.setAttribute('aria-pressed', v); if (v) sound.tap(); };
$('#copy').onclick = async e => { const b = e.currentTarget; b.style.minWidth = b.offsetWidth + 'px'; try { await navigator.clipboard.writeText($('#mail').textContent); b.textContent = 'Email copied'; } catch { getSelection().selectAllChildren($('#mail')); b.textContent = 'Email selected'; } setTimeout(() => b.textContent = 'Copy my email', 2200); };

// ---- the dot that is really travelling at the speed of light
{ const d = lightDelay(), t0 = Date.now(), trip = $('#trip'), p = $('#light'), one = spell(d); let last = '';
  const run = () => { const s = (Date.now() - t0) / 1000, back = s > d, k = back ? Math.min(1, (s - d) / d) : s / d; trip.style.setProperty('--at', k.toFixed(5)); trip.classList.toggle('back', back);
    const say = !back ? `This dot left Earth when you opened the page. It's moving at the speed of light, and it still needs ${spell(d - s)} to get to Mars.` : k < 1 ? `Your dot reached Mars after ${one}. Now you're waiting for the answer to come back.` : `There and back in ${spell(d * 2)}. That's one question.`; if (say !== last) p.textContent = last = say; };
  if (trip && p) { run(); setInterval(run, 1000); } }

// ---- the little solar system, with both planets where they are today
if ($('#wait')) { const T = (Date.now() / 864e5 - 10957.5) / 36525, a = -80 * Math.PI / 180, put = n => { const [x, y] = position(n, T), p = [180 + 98 * (x * Math.cos(a) - y * Math.sin(a)), 108 + 49 * (x * Math.sin(a) + y * Math.cos(a))].map(v => v.toFixed(1)), c = $('#now-' + n); c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); return p.join(' '); };
  $('#ray').setAttribute('d', `M${put('earth')} ${put('mars')}`); $('#wait').textContent = `Today it's ${spell(lightDelay()).replace(' ', '\u00a0')} each way.`; }

// ---- take a part away and see what the rover does. The words work even when the picture can't.
let world, game, studio;
const LINES = { '111': 'Scout looks around, Vision makes the map, and Mesh shares it. Now the rover can drive somewhere it\'s never been.', '011': 'Without Scout, nobody has seen the other side. The rover stops where its map ends.', '101': 'Without Mesh, Scout has the whole map and nobody else does. The rover sits and waits.', '110': 'Without Vision it\'s all just photos. Scout flew right over the road, but there\'s no map to drive on.' };
$$('.switches button').forEach(b => b.onclick = () => {
  const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); on ? sound.fix() : sound.cut(); studio?.view('toy')?.toggle(b.dataset.k);
  const k = $$('.switches button').map(x => +(x.getAttribute('aria-pressed') === 'true')).join('');
  $('#verdict').textContent = LINES[k] || (k.includes('1') ? 'One part on its own can\'t get the rover anywhere.' : `Now it has to ask Earth. That's ${spell(lightDelay() * 2)} for every single question.`);
});

// ---- the world
const can3D = () => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } };
/** No 3D. The stills behind the canvases show up instead, and one line says why. */
function flat(why, again) {
  const b = $('#play'), p = document.createElement('p'); for (const e of [...$$('canvas'), $('#again')]) if (e) e.hidden = true;
  p.className = 'need'; p.setAttribute('role', 'status'); p.textContent = why; b.closest('.row').after(p); if (again) { b.disabled = false; b.textContent = 'Try again'; b.onclick = () => location.reload(); } else b.hidden = true;
}

let heroAt;
const hero = () => { // on tall screens the base slides down until its mast is clear of the text, and on phones the camera backs off so Scout is in the picture
  const w = innerWidth / innerHeight, wide = w > 1.05, slim = w < .62, box = $('.intro'), low = Math.min(.3, Math.max(.1, (box.offsetTop + box.offsetHeight + 36) / $('#hero').clientHeight - .415));
  world.look({ at: heroAt, yaw: -.93, pitch: slim ? .065 : .035, dist: wide ? 38 : slim ? 40 : 34, sx: wide ? .12 : slim ? -.04 : .06, sy: wide ? (innerHeight < 480 ? .29 : .15) : slim ? low + .03 : low, fov: 30, ease: 1.6 }, !game.playing && !hero.done); world.want.fixed = 1; hero.done = true; };

/** Slow graphics get fewer pixels. If that doesn't make it any faster, the screen itself is held back (battery savers stop at 30 a second), so put them back. */
function pacer() {
  let t = [], was = 0, back = 1;
  return raw => {
    if (raw > .25 || t.push(raw) < 50) return; const a = t.sort((x, y) => x - y)[25]; t = []; // the middle one, so one hiccup doesn't count
    if (was > 0 && a > was * .93) { world.scale = back; was = -1; world.size(); }
    else if (was >= 0 && a > .026 && world.dpr > .8) { was = a; back = world.scale; world.scale *= .82; world.size(); }
    else if (was > 0) was = 0;
  };
}

async function boot() {
  if (!can3D()) return flat('This browser can\'t draw the 3D world, so here\'s a picture of it. The game needs WebGL to run.');
  // scroll down before the 3D is here and a still fills in. It's only fetched if you do. The first live frame gives the canvas a width, and that hides the still.
  const early = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('early'))); $$('.stage').forEach(s => early.observe(s));
  let mods; try { mods = await Promise.all([import('./world.js'), import('./game.js'), import('./vendor/three.module.min.js'), import('./land.js'), import('./studio.js')]); } catch (e) { console.error(e); return flat('The 3D part of this page didn\'t load. It might just be the connection.', true); }
  const [{ World }, { Game }, T, { BASE }, { Studio }] = mods;
  world = new World($('#world'), { still }); game = new Game(world); heroAt = new T.Vector3(BASE.x + 3, 5, BASE.z - 1); hero();
  // the models further down the page are extra. If they fail, the game still works.
  try { studio = new Studio({ still }); $$('.switches [aria-pressed=false]').forEach(b => studio.view('toy').toggle(b.dataset.k)); } catch (e) { console.error(e); $$('canvas[data-view]').forEach(c => c.hidden = true); }

  early.disconnect();

  // behind the start screen hardly anything moves, so shadows are redrawn a few times a second. With reduced motion it's one still frame.
  const idle = world.quality < 1 ? .14 : .07; let seen = true, stale = true; world.shade = idle;
  const size = () => { world.size(); stale = true; if (!game.playing) hero(); }; let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(size, 80); size(); });
  document.fonts?.ready.then(size); new IntersectionObserver(e => seen = e[0].isIntersecting).observe($('#hero'));
  world.on('gone', () => B.classList.remove('ready')).on('back', () => { stale = true; B.classList.add('ready'); });

  game.onexit = hash => { world.shade = idle; B.classList.remove('playing'); $('#hud').hidden = true; B.classList.toggle('lit', !!game.finished && world.light.name === 'dusk'); size(); setHash(hash); if (hash) $(hash)?.scrollIntoView(); else scrollTo(0, 0); $('#play').textContent = game.finished ? 'Go back to Mars' : 'Keep going'; if (!hash) $('#play').focus({ preventScroll: true }); };
  const play = () => { world.shade = 0; B.classList.remove('kitted'); $('#kitview').hidden = true; $('main').hidden = $('header').hidden = false; scrollTo({ top: 0, behavior: 'instant' }); B.classList.add('playing'); $('#hud').hidden = false; world.want.fixed = 0; world.size(); game.play(); setHash('#play'); };
  $('#play').onclick = play; if ($('#again')) $('#again').onclick = play; $('#exit').onclick = () => game.exit(); addEventListener('hashchange', () => { if (location.hash !== '#play' && game.playing) game.exit(location.hash); });

  let px = 0; addEventListener('pointermove', e => px = e.clientX / innerWidth - .5); const pace = pacer(); let last = performance.now();
  const loop = now => { // the first frame can carry a time from before `last`, and stepping backwards throws Scout into the sky
    requestAnimationFrame(loop); const raw = (now - last) / 1000, dt = Math.max(.001, Math.min(.05, raw)); last = now; if (document.hidden) return;
    if (!game.playing) studio?.frame(dt); if (world.lost) return;
    if (game.playing) { pace(raw); world.step(dt); game.tick(dt); world.render(); }
    else if (seen && still) { if (stale) { stale = false; for (let i = 0; i < 60; i++) world.step(.05); world.shaded = null; world.render(); } }
    else if (seen) { pace(raw); world.want.yaw = -.93 - px * .09 - Math.sin(now / 9000) * .03; world.step(dt); world.render(); }
  };
  world.step(.016); world.render(); B.classList.add('ready'); requestAnimationFrame(loop);
  // the page always opens on the start screen, even from an address copied in the middle of a game
  const b = $('#play'); b.disabled = false; b.textContent = game.before ? 'Go back to Mars' : 'Land on Mars'; if (location.hash === '#play') setHash('');
  game.studio = studio; window.game = game; // to poke at in the console, for example game.w.light.go('night')
}
function setHash(h) { try { history.replaceState(null, '', h || location.pathname + location.search); } catch { } }
boot().catch(e => { console.error(e); flat('This browser can\'t draw the 3D world, so here\'s a picture of it.'); });
