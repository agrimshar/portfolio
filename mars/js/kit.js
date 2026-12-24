// The design kit, a second view at #kit. Everything on it can be pressed.
import { GLYPH } from './glyphs.js';
import { sound } from './sound.js';
const $ = s => document.querySelector(s), view = $('#kitview'), main = document.querySelector('main');
const MARKS = [['scout', 'Scout is a point.'], ['mesh', 'Mesh is a line.'], ['vision', 'Vision is a field.']];
const PAINT = [['Oxide', '#e4572e', 1], ['Sky', '#f3d2b4', 1], ['Signal', '#a9dcf0', 1], ['Void', '#0c0b0a', 0], ['Bone', '#f3efe9', 1], ['Sand', '#e9b48c', 1], ['Earth', '#7fa6b8', 1]];
const KEYS = [['send', 'Send'], ['arrive', 'Arrive'], ['drop', 'Drop'], ['land', 'Land'], ['link', 'Link'], ['zap', 'Break'], ['fix', 'Fix'], ['find', 'Find'], ['flip', 'Flip'], ['honk', 'Honk'], ['home', 'Home']];
$('#marks').innerHTML = MARKS.map(([g, t]) => `<button data-g="${g}">${GLYPH[g]}<span>${t}</span></button>`).join('');
$('#paint').innerHTML = PAINT.map(([n, h, d]) => `<button data-h="${h}" style="background:${h};color:${d ? '#2a120a' : '#f3efe9'}"><span>${n}</span><span class="mono">${h}</span></button>`).join('');
$('#keys').innerHTML = KEYS.map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('');
view.querySelectorAll('.tool').forEach(b => b.querySelector('i').innerHTML = GLYPH[b.dataset.g]);
view.querySelectorAll('#marks svg').forEach(s => s.querySelectorAll('circle').forEach((c, i) => c.style.setProperty('--i', i)));
view.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; sound.start();
  if (b.dataset.k) { sound.sample(b.dataset.k); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 220); }
  else if (b.dataset.h) { sound.tap(); const m = b.lastElementChild; try { await navigator.clipboard.writeText(b.dataset.h); m.textContent = 'Copied'; } catch { m.textContent = 'Couldn\'t copy'; } setTimeout(() => m.textContent = b.dataset.h, 1400); }
  else if (b.hasAttribute('aria-pressed')) { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); sound.map(v); }
  else if (b.closest('#marks')) { b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); sound[{ scout: 'arrive', mesh: 'link', vision: 'find' }[b.dataset.g]](); }
  else sound[b.dataset.s || 'tap']();
});
// swap between the site and the kit
const route = () => { const on = location.hash === '#kit', was = !view.hidden; if (on === was) return; view.hidden = !on; main.hidden = on; $('header').hidden = on; document.body.classList.toggle('kitted', on); if (on) scrollTo({ top: 0, behavior: 'instant' }); else if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }); };
addEventListener('hashchange', route); route();
