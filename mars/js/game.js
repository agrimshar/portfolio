// The mission. A short list of steps, each with one line to read and one thing to do.
import * as T from './vendor/three.module.min.js';
import { M, U } from './look.js';
import { BASE, ICE, SADDLE_Z, PASS_Z, ground, ridgeX } from './land.js';
import { lightDelay, clock, spell } from './delay.js';
import { FACTS, LABEL } from './facts.js';
import { GLYPH } from './glyphs.js';
import { sound } from './sound.js';
import { World } from './world.js';

const $ = s => document.querySelector(s), touch = matchMedia('(pointer:coarse)').matches, tap = touch ? 'Tap' : 'Click';
const CHAPTERS = [['scout', 'Scout'], ['mesh', 'Mesh'], ['vision', 'Vision'], ['all', 'Together']];
const at = (x, z, y = 1) => new T.Vector3(x, ground(x, z) + y, z);

export class Game {
  constructor(world) {
    this.w = world; this.step = null; this.playing = false; this.started = 0; this.asked = 0; this.found = 0; this.keys = {}; this.done = new Set();
    this.el = { say: $('#say'), act: $('#act'), alt: $('#alt'), skip: $('#skip'), mark: $('#mark'), tag: $('#tag'), card: $('#find'), timer: $('#timer'), clock: $('#clock'), drop: $('#drop'), map: $('#map'), count: $('#count'), glyph: $('#glyph'), dock: $('#dock') };
    $('#chapters').innerHTML = CHAPTERS.map(([g, n], i) => `<button data-i="${i}" aria-label="Go to ${n}">${GLYPH[g]}<span>${n}</span></button>`).join('');
    $('#chapters').onclick = e => { const b = e.target.closest('button'); if (b) { sound.tap(); this.jump(+b.dataset.i); } };
    this.el.act.onclick = () => { sound.tap(); this.now?.act?.call(this); }; this.el.alt.onclick = () => { sound.tap(); this.now?.alt?.call(this); }; this.el.skip.onclick = () => { sound.tap(); this.skip(); };
    this.el.drop.onclick = () => this.dropRelay(); this.el.map.onclick = () => { this.w.map(!this.w.mapOn); this.el.map.blur(); };
    this.el.mark.onclick = () => { const m = this.now?.mark?.call(this); if (m) this.w.send(m[0].x, m[0].z); };
    this.el.card.querySelector('button').onclick = () => this.card(null);
    this.listen(); this.input(); this.makeBeam();
  }

  // ------------------------------------------------------------ the script
  steps = {
    ask: { ch: 0, say: 'You just landed. The base is low on water, and there\'s ice somewhere past that ridge.', btn: 'Ask Earth for help', enter() { this.w.look({ at: at(BASE.x + 2, BASE.z, 4), yaw: -.98, pitch: .13, dist: 37, sx: 0, sy: -.06, ease: 1.5 }); }, act() { this.ask(); this.go('wait'); } },
    wait: { ch: 0, say() { return `Your question takes ${spell(this.delay)} to get there, and the answer takes just as long to come back. Let's not wait.`; }, btn: 'Start without Earth', enter() { this.w.look({ at: at(BASE.x + 2, BASE.z, 8), yaw: -.98, pitch: .02, dist: 40, sy: -.04, ease: 1.3 }); }, act() { this.go('fly'); } },
    fly: { ch: 0, say: `This is Scout. ${tap} the ground and it'll find its own way there. Drag to look around.`, enter() { this.behind(-1.05, .5, 38); this.sent = 0; }, tick(dt) { if (this.arrived || (this.sent += this.flown ? dt : 0) > 5) this.go('ice'); } },
    ice: { ch: 0, say: 'There\'s no GPS up here. Scout knows where it is by watching the rocks go past. Now go and find the ice.', enter() { this.behind(null, .5, 42); }, mark: () => [at(ICE.x, ICE.z, 2), 'Ice, somewhere here'], tick() { if (this.has('ice')) this.go('found'); } },
    found: { ch: 1, say: 'You found it. But there\'s a ridge in the way now, so the base can\'t hear Scout at all.', btn: 'Bring in Mesh', enter() { this.w.look({ at: () => this.w.scout.p, pitch: .42, dist: 30, ease: 1.8 }); }, act() { if (!this.w.relays.length) this.w.drop(); this.go('link'); } },
    link: { ch: 1, say: 'Scout left a relay at the ice. Fly back toward the base and drop more on the way, until the two can hear each other.', enter() { this.tools('drop'); this.behind(1.7, .62, 50); }, mark() { return this.linked() ? null : [at(BASE.x, BASE.z, 8), 'Base']; }, tick(dt) { if (this.linked()) this.go('linked'); else { const s = this.w.nodes[1], alone = this.w.relays.every(r => r.down) && !this.w.links.some(l => l.includes(s)); this.alone = alone ? (this.alone || 0) + dt : 0; if (this.bridging()) this.note('It works while Scout stays here. Drop one more so Scout can leave.'); else if (this.alone > .9) this.note('Too far. Scout can\'t hear the last relay any more, so go back a little and drop one.'); } } },
    linked: { ch: 1, say: 'Connected. There\'s no tower and no server. Each robot just passes the message to the next one it can see.', btn: 'Try to break it', enter() { sound.link(); this.w.look({ at: at(2, 0, 0), yaw: .25, pitch: .78, dist: 92, ease: 1.5 }); }, act() { this.go('break'); } },
    break: { ch: 1, say: `${tap} any relay to knock it out.`, enter() { this.tools('drop'); this.w.look({ at: at(2, 0, 0), yaw: .25, pitch: .78, dist: 88, ease: 1.5 }); this.hurt = 0; }, mark() { const d = this.w.relays.find(r => r.down && !r.up); return d && !this.linked() ? [new T.Vector3(d.x, d.floor + 3, d.z), 'This one\'s out'] : null; }, tick(dt) { const d = this.w.relays.find(r => r.down && !r.up); if (!d) { this.hurt = 0; if (this.cut) { this.cut = false; this.text(this.steps.break.say, true); } return; } this.hurt += dt; if (this.linked()) { if (this.hurt > 1.4) this.go('survive'); } else if (this.hurt > .5 && !this.cut) { this.cut = true; sound.cut(); this.behind(null, .68, 58); this.text(`That cut the line. Send Scout to the broken relay and drop a new one right beside it.`); } } },
    survive: { ch: 1, say: 'One went down and the messages went around it. Nothing was in charge, so nothing stopped.', btn: 'See what they\'re saying', enter() { sound.link(); this.w.look({ at: at(2, 0, 0), yaw: .25, pitch: .78, dist: 92, ease: 1.5 }); }, act() { this.heal(); this.go('dots'); } },
    dots: { ch: 2, say: 'This is Vision. Every dot is a spot Scout has looked at. The dark is everything they haven\'t seen yet.', btn: 'Find a road', enter() { this.tools('drop', 'map'); this.w.map(true); this.w.look({ at: at(3, 6, 0), yaw: -.25, pitch: .82, dist: 104, ease: 1.2 }); }, act() { this.go('road'); } },
    road: { ch: 2, say: 'The rover has to drive to that ice, and orange is too steep for wheels. Fly into the dark and find a flatter way round.', enter() { this.tools('drop', 'map'); this.w.map(true); this.behind(-.35, .8, 74); this.roadT = 0; }, mark() { const w = this.w, k = w.know; if (!w.heard && k.nSeen > k.nShared + 150 && k.knows(4, SADDLE_Z - 4)) { const p = w.scout.p, d = n => n.at.distanceTo(p), n = w.nodes.filter(n => n.up && (n.relay || n.id === 'base')).sort((a, b) => d(a) - d(b))[0]; return [n.at.clone(), 'Get back in range']; } return this.roadT > 26 && !k.knows(4, SADDLE_Z - 4) ? [at(4, SADDLE_Z - 4, 1), 'Try this end'] : null; }, tick(dt) { this.roadT += dt; if (this.road?.ok) this.go('ready'); else if (this.w.know.nSeen > this.w.know.nShared + 60 && !this.w.heard && this.roadT > 6) this.note('Scout can\'t reach the others from here. It\'ll hold on to the map and share it when it\'s back in range.'); } },
    ready: { ch: 3, say: 'That\'s a road. Scout saw it, Vision mapped it, and Mesh already told the rover.', btn: 'Send the rover', enter() { sound.link(); this.tools('drop', 'map'); this.w.map(true); this.w.look({ at: at(3, 10, 0), yaw: -.2, pitch: .85, dist: 104, ease: 1.3 }); }, act() { this.go('drive'); } },
    drive: { ch: 3, say: 'The rover has never been here. It\'s driving on a map the others gave it.', enter() { const w = this.w, r = w.road(); w.map(false); w.light.go('late', 9); this.tools('drop', 'map'); this.legs = r.pts; this.leg = 0; this.ride(.55); w.drive(r.pts, () => this.go('load'), 7.4); }, tick(dt) { this.leg += dt; if (this.leg > 6.5 && this.leg < 7) this.text('Nobody is steering, and nobody had to ask Earth. If something changes, they sort it out between them.'); } },
    load: { ch: 3, say: 'Ice, on board.', enter() { const w = this.w; w.rover.cargo.visible = true; w.iceGroup.children.slice(0, 7).forEach(m => m.visible = false); w.puffs.puff(ICE.x - 1, ground(ICE.x, ICE.z), ICE.z + 1, { n: 16 }); sound.find(); w.look({ at: () => w.rover.p.clone().setY(w.rover.p.y + 1.5), yaw: .7, pitch: .3, dist: 17, ease: 2 }); this.wait = 0; }, tick(dt) { if ((this.wait += dt) > 2.6) this.go('back'); } },
    back: { ch: 3, say: 'It already knows the way home.', enter() { const w = this.w; w.light.go('dusk', 13); this.ride(-.6); w.know.look(ICE.x, ICE.z, 9); const r = w.road(w.rover.p.x, w.rover.p.z, BASE.x + 8, BASE.z + 7); w.drive(r.ok ? r.pts : [...this.legs].reverse(), () => this.go('home'), 9.6); } },
    home: { ch: 3, say() { const t = (performance.now() - this.started) / 1000, left = this.left(); this.time = t; return left > 0 ? `You did that in ${spell(t)}. Earth's answer is still ${spell(left)} away.` : `You did that in ${spell(t)}, and it all worked without Earth.`; }, btn: 'Keep exploring', other: 'How it works', enter() { const w = this.w; w.map(false); w.base.want = 1; w.base.levelWant = .95; w.light.go('dusk', 3); sound.home(); w.rover.cargo.visible = false; this.tools(); w.look({ at: at(BASE.x + 1, BASE.z, 5), yaw: 1.02, pitch: .085, dist: 42, sy: -.09, ease: 1.1 }); this.finished = true; this.save(); }, act() { this.go('free'); }, alt() { this.exit('#scout'); } },
    free: { ch: -1, say() { const n = 6 - this.found; return n > 0 ? `Go anywhere you like. There ${n === 1 ? 'is 1 thing' : `are ${n} things`} left to find.` : 'You found everything there is to find. The place is yours.'; }, enter() { this.w.light.go('morning', 8); this.tools('drop', 'map'); this.behind(-1, .5, 42); } },
  };
  order = ['ask', 'wait', 'fly', 'ice', 'found', 'link', 'linked', 'break', 'survive', 'dots', 'road', 'ready', 'drive', 'load', 'back', 'home', 'free'];

  go(id) {
    if (id !== 'found' && id !== 'free') this.card(null); this.step = id; const s = this.now = this.steps[id]; this.noteT = 0; this.cut = false; this.arrived = this.flown = false; this.text(typeof s.say === 'function' ? s.say.call(this) : s.say, true);
    this.el.act.hidden = !s.btn; this.el.act.textContent = s.btn || ''; this.el.alt.hidden = !s.other; this.el.alt.textContent = s.other || ''; this.el.skip.hidden = id === 'free' || id === 'home' || !!s.btn; this.el.glyph.innerHTML = GLYPH[s.ch < 0 ? 'all' : CHAPTERS[s.ch][0]];
    document.querySelectorAll('#chapters button').forEach((b, i) => { b.classList.toggle('on', i === s.ch); b.setAttribute('aria-current', i === s.ch ? 'step' : 'false'); }); s.enter?.call(this);
  }
  text(t, fresh) { const e = this.el.say; if (fresh) this.base = t; if (e.textContent === t) return; e.textContent = t; if (!this.w.still) { this.el.dock.animate([{ transform: 'translateY(6px)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); } if (!fresh) this.base = t; }
  /** a passing remark, then back to the main line */
  note(t) { if (this.noteT > 0 && this.el.say.textContent === t) { this.noteT = Math.max(this.noteT, .6); return; } const b = this.base; this.text(t); this.base = b; this.noteT = 5; }

  // ------------------------------------------------------------ helpers the steps use
  has(id) { return this.w.finds.find(f => f.id === id).found; }
  /** Do the relays reach from the ice to the base by themselves? Scout doesn't count, because it has to be free to leave. */
  linked() { const w = this.w, got = new Set(['base']), q = ['base']; while (q.length) { const n = q.shift(); for (const [a, b] of w.links) for (const [x, y] of [[a, b], [b, a]]) if (x.id === n && y.relay && y.up && !got.has(y.id)) { got.add(y.id); q.push(y.id); } } return w.relays.some(r => got.has(r.id) && Math.hypot(r.x - ICE.x, r.z - ICE.z) < 17); }
  bridging() { return this.w.heard && this.w.relays.some(r => r.up && Math.hypot(r.x - ICE.x, r.z - ICE.z) < 17 && r.id in this.w.hop); }
  heal() { this.w.relays.forEach(r => r.down && !r.up && this.w.toggle(r, true)); }
  behind(yaw, pitch, dist) { const o = { at: () => this._p ||= new T.Vector3(), pitch, dist, sx: 0, sy: 0, ease: 2.6 }; o.at = () => this.w.scout.p; if (yaw !== null) o.yaw = this.near(yaw); this.w.look(o); }
  near(y) { const c = this.w.view.yaw; return c + Math.atan2(Math.sin(y - c), Math.cos(y - c)); }
  ride(side) { const r = this.w.rover; this.w.look({ at: () => r.p.clone().setY(r.p.y + 1.4), yawOf: () => r.yaw + side, pitch: .42, dist: 25, sx: 0, sy: -.05, ease: 1.7 }); }
  tools(...t) { this.el.drop.hidden = !t.includes('drop'); this.el.map.hidden = !t.includes('map'); }
  left() { return this.asked ? this.delay * 2 - (Date.now() - this.asked) / 1000 : this.delay * 2; }
  ask() { if (this.asked) return; this.delay = lightDelay(); this.asked = Date.now(); this.started ||= performance.now(); this.el.timer.hidden = false; this.beamT = .001; sound.beam(); }
  dropRelay() {
    const w = this.w; if (this.el.drop.hidden) return; if (w.relays.length >= 8) { const far = w.relays.shift(); w.scene.remove(far.o.g); w.nodes.splice(w.nodes.indexOf(far), 1); w.pick = w.pick.filter(p => p.relay !== far); }
    if (w.relays.some(r => Math.hypot(r.x - w.scout.p.x, r.z - w.scout.p.z) < (r.down && !r.up ? 1.6 : 3))) { this.note('There\'s already one here. Fly a bit further first.'); return; } w.drop(); this.el.drop.blur();
  }
  save() { try { localStorage.setItem('mal-done', '1'); } catch { } }

  // get the world into the state a chapter expects, for people who skip ahead
  ready(n) {
    const w = this.w, s = w.scout, K = w.know, line = (a, b, r = 10) => { const k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let i = 0; i <= k; i++) K.look(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k, r); };
    if (n >= 1) { this.delay ||= lightDelay(); if (!this.asked) this.ask(); const f = w.finds[0]; if (!f.found) { f.found = true; this.count(); s.path = s.goal = null; s.p.set(ICE.x - 2, 4, ICE.z + 3); s.v.set(0, 0, 0); line([BASE.x, BASE.z], [ridgeX(PASS_Z), PASS_Z]); line([ridgeX(PASS_Z), PASS_Z], [ICE.x, ICE.z]); } }
    if (n >= 2) { this.heal(); if (!this.linked()) for (const [x, z] of CHAIN) if (!w.relays.some(r => r.up && Math.hypot(r.x - x, r.z - z) < 5)) { const p = s.p.clone(); s.p.set(x, ground(x, z) + 3, z); w.drop(); s.p.copy(p); } }
    if (n >= 3 && !w.road().ok) { line([BASE.x, BASE.z], [-6, 32], 11); line([-6, 32], [16, 33], 11); line([16, 33], [27, 14], 11); line([27, 14], [ICE.x, ICE.z], 11); K.share(1e6); }
  }
  skip() { const s = this.step, n = { fly: 'ice', ice: 1, link: 2, break: 2, road: 3, drive: 'home', load: 'home', back: 'home' }[s]; if (typeof n === 'number') { this.ready(n); this.go({ 1: 'found', 2: s === 'link' ? 'linked' : 'dots', 3: 'ready' }[n]); } else if (n === 'home') { const r = this.w.rover; r.path = null; r.p.set(BASE.x + 9, 0, BASE.z + 6.5); r.yaw = 2.2; r.p.y = ground(r.p.x, r.p.z); this.w.iceGroup.children.slice(0, 7).forEach(m => m.visible = false); this.go('home'); } else if (n) this.go(n); }
  jump(i) { this.ready(i); this.w.map(false); if (i < 3) this.w.light.go('morning', 2); if (i === 0) { this.delay ||= lightDelay(); if (!this.asked) this.ask(); } this.go(['fly', 'found', 'dots', 'ready'][i]); }

  // ------------------------------------------------------------ things the world tells us
  listen() {
    const w = this.w; w.on('arrive', () => { if (this.playing) { this.arrived = true; sound.arrive(); } }).on('send', () => { if (!this.steering) sound.send(); this.flown = true; }).on('see', n => this.playing && sound.see(n))
      .on('reroute', () => { if (this.step === 'ice' && !this.rerouted) { this.rerouted = true; this.note('That\'s too high to fly over in air this thin, so Scout is working out a way around.'); } })
      .on('lost', () => this.playing && this.note('Smooth sand. There\'s nothing here for Scout to look at, so it isn\'t sure where it is.'))
      .on('find', f => { this.count(); if (this.playing) { sound.find(); w.scout.flip ||= .001; if (f.id !== 'ice' || true) this.card(f.id); if (this.step === 'free') this.text(this.steps.free.say.call(this), true); } })
      .on('drop', () => { this.el.count.textContent = Math.max(0, 8 - w.relays.length); this.playing && sound.drop(); }).on('land', () => this.playing && sound.land()).on('break', () => this.playing && sound.zap()).on('fix', () => this.playing && sound.fix())
      .on('map', v => { document.body.classList.toggle('mapping', v); this.el.map.setAttribute('aria-pressed', v); this.playing && sound.map(v); })
      .on('touch', (k, f) => { if (!this.playing) return; if (k === 'scout') sound.flip(); if (k === 'rover') sound.honk(); if (k === 'base') sound.fix(); if (k === 'find') { if (f.found) { this.card(f.id); if (f.id === 'devil' && !w.devil.pop) { w.devil.pop = 1; sound.hiss({ len: .9, f: 500, to: 3000 }); } } else { sound.send(); w.send(f.x, f.z); } } });
  }
  count() { this.found = this.w.finds.filter(f => f.found).length; const e = $('#tally'); e.hidden = false; e.textContent = `Found ${this.found} of 6`; }
  card(id) { const c = this.el.card; clearTimeout(this.cardT); if (!id) { c.hidden = true; return; } const [h, p] = FACTS[id]; c.querySelector('h3').textContent = h; c.querySelector('p').textContent = p; c.hidden = false; if (!this.w.still) c.animate([{ opacity: 0, transform: 'translateY(-10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.4,1)' }); this.cardT = setTimeout(() => c.hidden = true, 16000); }

  // the question on its way to Earth
  makeBeam() { this.beam = new T.Mesh(new T.SphereGeometry(.42, 20, 14), M.signal); this.beam.visible = false; this.w.scene.add(this.beam); this.beamDir = new T.Vector3(.62, .5, -.62).normalize(); }

  // ------------------------------------------------------------ hands
  input() {
    const c = this.w.r.domElement, P = new Map(); let moved = 0, pinch = 0; this.hover = null;
    c.addEventListener('pointerdown', e => { if (!this.playing) return; c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; else { moved = 99; const [a, b] = [...P.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    c.addEventListener('pointermove', e => {
      if (!this.playing) return; const p = P.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.hover = [e.clientX, e.clientY]; return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; P.set(e.pointerId, [e.clientX, e.clientY]); const v = this.w.want;
      if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) v.dist = Math.max(16, Math.min(110, v.dist * pinch / d)); pinch = d; return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved > 7) { v.yawOf = null; v.yaw -= dx * .0052; v.pitch = Math.max(.08, Math.min(1.3, v.pitch + dy * .004)); this.w.ease = 9; this.hover = null; }
    });
    const up = e => { if (!P.has(e.pointerId)) return; P.delete(e.pointerId); if (e.type === 'pointerup' && moved <= 7 && this.playing) this.press(e.clientX, e.clientY); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => this.hover = null);
    c.addEventListener('wheel', e => { if (!this.playing) return; e.preventDefault(); const v = this.w.want; v.dist = Math.max(16, Math.min(110, v.dist * Math.exp(e.deltaY * .0011))); }, { passive: false });
    addEventListener('keydown', e => { if (!this.playing || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(), b = document.activeElement?.closest?.('button'); if (/^(arrow|[wasd]$)/.test(k)) { this.keys[k] = 1; e.preventDefault(); } else if (k === 'e' && !e.repeat) this.dropRelay(); else if (k === 'm' && !e.repeat && !this.el.map.hidden) this.w.map(!this.w.mapOn); else if (k === 'escape') this.exit(); else if (k === ' ' && !b) { e.preventDefault(); if (!this.el.act.hidden) this.el.act.click(); else this.dropRelay(); } });
    addEventListener('keyup', e => delete this.keys[e.key.toLowerCase()]); addEventListener('blur', () => this.keys = {});
  }
  press(x, y) {
    const w = this.w, h = w.under(x, y); if (['ask', 'wait', 'drive', 'load', 'back', 'home'].includes(this.step) && !h.thing) { if (h.rock) this.hop(h.rock); return; }
    if (h.thing) { const near = h.thing.name === 'Base' && this.step !== 'free' && h.ground; h.thing.hit(); if (!near) return; }
    if (h.rock) this.hop(h.rock); if (h.ground) { if (w.follow === null && this.step !== 'break' && this.step !== 'linked') this.behind(null, w.want.pitch, Math.min(w.want.dist, 74)); w.send(h.ground.x, h.ground.z); }
  }
  hop(r) { if (!r.hop) { r.hop = 1; sound.note(240 / Math.sqrt(r.s.x), { len: .16, to: 420 / Math.sqrt(r.s.x), v: .08, echo: false }); } }
  steer(dt) {
    const k = this.keys, x = (k.arrowright || k.d ? 1 : 0) - (k.arrowleft || k.a ? 1 : 0), y = (k.arrowup || k.w ? 1 : 0) - (k.arrowdown || k.s ? 1 : 0); this.steering = !!(x || y); if (!this.steering || ['ask', 'wait', 'drive', 'load', 'back', 'home'].includes(this.step)) return; if ((this.keyT = (this.keyT || 0) - dt) > 0) return; this.keyT = .14;
    const a = this.w.view.yaw, fx = -Math.sin(a), fz = -Math.cos(a), l = Math.hypot(x, y), p = this.w.scout.p; this.w.send(p.x + (fx * y - fz * x) / l * 8, p.z + (fz * y + fx * x) / l * 8);
  }

  // ------------------------------------------------------------ every frame
  tick(dt) {
    const w = this.w; if (!this.playing) return; this.steer(dt); this.now?.tick?.call(this, dt);
    if (this.noteT > 0 && (this.noteT -= dt) <= 0 && this.el.say.textContent !== this.base) this.text(this.base);
    if (this.asked) { const l = this.left(); this.el.clock.textContent = l > 0 ? clock(l) : 'now'; if (l <= 0 && !this.replied) { this.replied = true; $('#timer span').textContent = 'Earth answered'; this.el.clock.textContent = ''; this.note('Earth\'s answer just arrived. It says "Try looking past the ridge."'); } }
    // the rover's road is worked out from the shared map only
    if (['dots', 'road', 'ready'].includes(this.step)) { if (this.roadV !== w.know.sharedVersion && (this.roadC = (this.roadC || 0) - dt) < 0) { this.roadV = w.know.sharedVersion; this.roadC = .35; this.road = w.road(); } w.roadShown = this.road; } else w.roadShown = this.step === 'drive' && this.leg < 4 ? this.road : null;
    sound.hum(Math.hypot(w.scout.v.x, w.scout.v.z), Math.min(1, w.rover.speed / 6), w.mapOn);
    if (this.beamT) { this.beamT += dt; const t = this.beamT, b = this.beam; if (t > 5) { this.beamT = 0; b.visible = false; } else { b.visible = true; b.position.copy(w.base.antenna).addScaledVector(this.beamDir, Math.pow(t, 2.3) * 9); b.scale.setScalar(1 + Math.sin(Math.min(1, t * 3) * Math.PI) * 1.2 + t * .5); const tail = b.position.clone().addScaledVector(this.beamDir, -Math.min(t * t * 7, 60)); w.lines.seg(tail, b.position, { c: M.signal.color, a: .75, w: 3, dash: 1.6 }); w.lines.end(); } }
    this.point();
  }
  point() { // hover ring, name tag and the objective marker
    const w = this.w, m = this.now?.mark?.call(this), e = this.el.mark, t = this.el.tag; let name = '';
    if (this.hover) { const h = w.under(...this.hover); if (h.thing) { const f = h.thing.find; name = f ? (f.found ? FACTS[f.id][0] : LABEL[f.id]) : h.thing.relay ? (h.thing.relay.up ? 'Relay, click to break' : 'Relay, click to fix') : h.thing.name; w.cursor.visible = false; } else { w.cursor.visible = !!h.ground && !['ask', 'wait', 'drive', 'load', 'back', 'home'].includes(this.step); if (h.ground) w.lay(w.cursor, h.ground.x, h.ground.z); } w.r.domElement.style.cursor = h.thing || h.rock ? 'pointer' : 'default'; if (name) t.style.transform = `translate(${this.hover[0] + 14}px,${this.hover[1] + 16}px)`; } else w.cursor.visible = false;
    if (t.textContent !== name) t.textContent = name; t.hidden = !name;
    e.hidden = !m; if (m) { const s = w.screen(m[0]), pad = 46, bottom = this.el.dock.offsetHeight + 60; let { x, y } = s; const out = !s.front || x < pad || x > w.w - pad || y < 126 || y > w.h - bottom; if (out) { let dx = x - w.w / 2, dy = y - w.h / 2; if (!s.front) { dx = -dx; dy = -dy; } const k = Math.min((w.w / 2 - pad) / (Math.abs(dx) || 1), (dy < 0 ? w.h / 2 - 128 : w.h / 2 - bottom) / (Math.abs(dy) || 1)); x = w.w / 2 + dx * k; y = w.h / 2 + dy * k; e.style.setProperty('--turn', Math.atan2(dy, dx) - Math.PI / 2 + 'rad'); } else e.style.setProperty('--turn', '0rad'); e.style.transform = `translate(${x}px,${y}px)`; const l = e.firstElementChild; if (l.textContent !== m[1]) l.textContent = m[1]; l.style.transform = `translateX(${Math.max(Math.min(0, w.w - 12 - x - l.offsetWidth / 2), 12 + l.offsetWidth / 2 - x)}px)`; }
  }

  // ------------------------------------------------------------ in and out
  play() { this.playing = true; this.delay ||= lightDelay(); sound.start(); if (!this.step) this.go('ask'); else this.go(this.step === 'home' ? 'free' : this.step); }
  exit(hash = '') { this.playing = false; this.w.map(false); sound.hush(); this.hover = null; this.w.cursor.visible = false; this.onexit?.(hash); }
}
export const CHAIN = [[22, -8], [2, -6], [-12, 6]]; // checked: each hop is under 21 m with a clear line of sight
