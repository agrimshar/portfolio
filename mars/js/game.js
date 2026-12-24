// The mission. A short list of steps, each with one line to read and one thing to do.
import * as T from './vendor/three.module.min.js';
import { M } from './look.js';
import { BASE, ICE, SADDLE_Z, PASS_Z, ground, ridgeX } from './land.js';
import { lightDelay, clock, spell } from './delay.js';
import { FACTS, LABEL } from './facts.js';
import { GLYPH } from './glyphs.js';
import { sound } from './sound.js';
import { hears } from './world.js';

const $ = s => document.querySelector(s), touch = matchMedia('(pointer:coarse)').matches, tap = touch ? 'Tap' : 'Click';
const CHAPTERS = [['scout', 'Scout'], ['mesh', 'Mesh'], ['vision', 'Vision'], ['all', 'Together']];
const BUSY = ['ask', 'wait', 'drive', 'load', 'back', 'home'];   // steps where Scout waits
const BREAK = ['linked', 'break', 'survive', 'free'];            // steps where a press on a relay knocks it out
const at = (x, z, y = 1) => new T.Vector3(x, ground(x, z) + y, z), top = r => new T.Vector3(r.x, r.floor + 3.2, r.z);
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), nearIce = r => apart(r, ICE) < 17;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } } };
for (const old of ['mal-done', 'kryares-done']) if (store.get(old)) { store.set('enyo-done', '1'); store.set(old, null); } // the key had other names before

export class Game {
  constructor(world) {
    this.w = world; this.step = null; this.playing = false; this.started = 0; this.asked = 0; this.found = 0; this.keys = {}; this.mine = {}; this.eyes = () => world.scout.p; this.before = !!store.get('enyo-done'); // finished it on an earlier visit
    this.el = { say: $('#say'), act: $('#act'), alt: $('#alt'), skip: $('#skip'), mark: $('#mark'), tag: $('#tag'), card: $('#find'), timer: $('#timer'), clock: $('#clock'), drop: $('#drop'), map: $('#map'), count: $('#count'), glyph: $('#glyph'), dock: $('#dock'), bar: $('.bar'), foot: $('.foot') };
    $('#chapters').innerHTML = CHAPTERS.map(([g, n], i) => `<button data-i="${i}" aria-label="Go to ${n}">${GLYPH[g]}<span>${n}</span></button>`).join('');
    $('#chapters').onclick = e => { const b = e.target.closest('button'); if (b) { sound.tap(); this.jump(+b.dataset.i); } };
    this.el.act.onclick = () => { sound.tap(); this.now?.act?.call(this); }; this.el.alt.onclick = () => { sound.tap(); this.now?.alt?.call(this); }; this.el.skip.onclick = () => { sound.tap(); this.skip(); };
    const mouse = f => e => { f(); if (e.detail) e.currentTarget.blur(); }; // after a click or tap, Space goes back to the story
    this.el.drop.onclick = mouse(() => this.dropRelay()); this.el.map.onclick = mouse(() => this.w.map(!this.w.mapOn));
    this.el.mark.onclick = () => { const m = this.now?.mark?.call(this); if (!m) return; if (m[2]) return m[2](); this.chase(); this.w.send(m[0].x, m[0].z); };
    this.sign();
    this.el.card.querySelector('button').onclick = () => this.card(null);
    this.listen(); this.input(); this.makeBeam();
  }

  // ------------------------------------------------------------ the script
  steps = {
    ask: { ch: 0, say: 'You just landed. The base is low on water, and there\'s ice somewhere past that ridge.', btn: 'Ask Earth for help', other() { return this.before ? 'Just look around' : sound.on ? '' : 'Turn the sound on'; }, pose() { const f = this.flat(); this.w.look({ at: at(BASE.x + 2, BASE.z, 4), yaw: -.98, pitch: .13, dist: f ? 48 : 37, sx: 0, sy: f || -.06, ease: 1.5 }); }, act() { this.ask(); this.go('wait'); }, alt() { if (this.before) this.go('free'); else { $('#sound').click(); this.el.alt.hidden = true; this.here(); } } },
    wait: { ch: 0, say() { return `Your question takes ${spell(this.delay)} to reach Earth, and the answer takes just as long to come back. Let's not wait.`; }, btn: 'Start without Earth', pose() { const f = this.flat(), t = f || this.tall(); this.w.look({ at: at(BASE.x + 2, BASE.z, f ? 5 : 8), yaw: -.98, pitch: t ? .12 : .02, dist: f ? 58 : 40, sy: f || (t ? -.1 : -.04), ease: 1.3 }); }, act() { this.go('fly'); } },
    fly: { ch: 0, say: `This is Scout. ${tap} where you want it to go${touch ? '' : ', or use the arrow keys'}. Drag to look around, and ${touch ? 'pinch' : 'scroll'} to zoom.`, enter() { this.behind(-1.05, .5, 38); this.sent = 0; }, tick(dt) { if (this.arrived || (this.sent += this.flown ? dt : 0) > 5) this.go('ice'); } },
    ice: { ch: 0, say: 'There\'s no GPS on Mars. Scout knows where it is by watching the rocks go by. Now go and find the ice.', enter() { this.behind(null, .5, 42); this.idle = 0; }, mark: () => [at(ICE.x, ICE.z, 2), 'Ice, somewhere here'], tick(dt) { if (this.has('ice')) return this.go('found');
      this.idle = this.w.scout.path ? 0 : this.idle + dt; if (this.idle > 7) { this.idle = -12; this.note(`There's a gap in the ridge. ${tap} the label that says ice, and Scout finds the way through.`); } } },
    found: { ch: 1, say: 'You found it. But now the ridge is in the way, so the base can\'t hear Scout.', btn: 'Bring in Mesh', enter() { this.w.look({ at: this.eyes, pitch: .42, dist: 30, sy: this.tall() ? this.space().sy - .04 : this.flat(), ease: 1.8 }); }, act() { const w = this.w; if (!w.relays.some(nearIce)) { this.room(); w.drop(apart(w.scout.p, ICE) < 12 ? null : { x: ICE.x - 2, z: ICE.z + 3 }); } this.go('link'); } },
    link: { ch: 1, say: 'This is Mesh, a line of small radio relays. Scout left one at the ice. Fly back to the base and drop more until they connect.', enter() { this.tools('drop'); this.behind(1.7, .62, 50); this.good = null; this.alone = 0; }, mark() { return this.linked() ? null : this.good && this.alone > .3 ? [at(this.good.x, this.good.z, 6), 'Drop one here'] : [at(BASE.x, BASE.z, 8), 'Base']; }, tick(dt) {
      if (this.linked()) return this.go('linked');
      // past the last spot where a relay would still reach the chain, Scout turns back to it, so there's no way to get stuck
      const w = this.w, p = w.scout.p, here = at(p.x, p.z, 2.68), r = this.chain().find(r => hears(here, r.at)); if (r) { const x = p.x + (r.x - p.x) * .1, z = p.z + (r.z - p.z) * .1; this.good = hears(at(x, z, 2.68), r.at) ? { x, z } : { x: p.x, z: p.z }; this.alone = 0; this.back = false; } else if (w.relays.every(r => r.down)) this.alone += dt;
      if (r && this.bridging()) return this.note('It works while Scout stays here. Drop one more so Scout can leave.');
      if (this.alone > .3 && this.good && !this.back && !this.steering) { this.back = true; w.send(this.good.x, this.good.z); this.note('That\'s as far as the last relay reaches, so Scout came back a bit. Drop one here.'); } } },
    linked: { ch: 1, say: 'Connected. There\'s no tower and no server. Each robot just passes the message to the next one it can see.', btn: 'Try to break it', enter() { sound.link(); this.above(); }, act() { this.go('break'); } },
    break: { ch: 1, say: `${tap} any relay to knock it out.`, enter() { this.tools('drop'); this.above(); this.hurt = 0; this.healed = false; }, mark() { const w = this.w, d = this.broken(); if (d) return this.linked() ? null : [top(d).setY(d.floor + 6), 'This one\'s out']; if (this.cut) return null; const r = this.carrier(); return r ? [top(r), 'Knock this one out', () => w.toggle(r, false)] : null; }, tick(dt) {
      if (this.cut) { if (this.linked()) { this.healed = true; this.go('survive'); } return; } if (!this.broken()) { this.hurt = 0; return; } this.hurt += dt;
      if (this.linked()) { if (this.hurt > 1.4) this.go('survive'); } else if (this.hurt > .5) { this.cut = true; sound.cut(); this.text('That cut the line. Send Scout to the broken relay and drop a new one there.'); } } },
    survive: { ch: 1, say() { return this.healed ? 'One new relay, and the line is back. There was no server to restart.' : 'One went down, and the messages just went around it. Nothing stopped.'; }, btn: 'See what they know', enter() { sound.link(); this.above(); }, act() { this.heal(); this.go('dots'); } },
    dots: { ch: 2, say: 'This is Vision. Every dot is a spot Scout has looked at. The dark parts are what nobody has seen yet.', btn: 'Find a road', enter() { this.tools('drop', 'map'); this.w.map(true); this.wide(); }, act() { this.go('road'); } },
    road: { ch: 2, say: 'The rover has to drive to the ice, but the orange parts are too steep. The dotted line is its best guess. Fly along it and have a look.', enter() { this.tools('drop', 'map'); this.w.map(true); this.wide(); this.roadT = 0; }, mark() { const w = this.w, k = w.know, gap = this.gap(); if (!gap) return null;
      if (!w.heard && k.nSeen > k.nShared + 150 && k.knows(gap.x, gap.z)) { const p = w.scout.p, n = w.nodes.filter(n => n.up && (n.relay || n.id === 'base')).sort((a, b) => a.at.distanceTo(p) - b.at.distanceTo(p))[0]; return [n.at.clone(), 'Get back in range']; }
      return this.roadT > 8 ? [gap, 'Nobody\'s looked here yet'] : null; }, tick(dt) { this.roadT += dt; if (this.road?.ok) this.go('ready'); else if (this.w.know.nSeen > this.w.know.nShared + 60 && !this.w.heard && this.roadT > 6) this.note('Scout is out of range. It\'ll share what it saw when it gets back.', true); } },
    ready: { ch: 3, say: 'That\'s a road. Scout saw it, Vision mapped it, and Mesh already told the rover.', btn: 'Send the rover', enter() { sound.link(); this.tools('drop', 'map'); this.w.map(true); this.wide(); }, act() { this.go('drive'); } },
    drive: { ch: 3, say: 'The rover has never been here. It\'s using the map the others made.', enter() { const w = this.w, r = w.road(); w.map(false); w.light.go('late', 9); this.tools('drop', 'map'); this.legs = r.pts; this.leg = 0; w.drive(r.pts, () => this.go('load'), 7.4); this.ride(.55); }, tick(dt) { this.leg += dt; if (this.leg > 6.5 && this.leg < 7) this.text('Nobody is steering, and nobody had to ask Earth.'); } },
    load: { ch: 3, say: 'The ice is on board.', enter() { const w = this.w; w.rover.cargo.visible = true; w.iceGroup.children.slice(0, 7).forEach(m => m.visible = false); w.puffs.puff(ICE.x - 1, ground(ICE.x, ICE.z), ICE.z + 1, { n: 16 }); sound.find(); w.look({ at: () => w.rover.p.clone().setY(w.rover.p.y + 1.5), yaw: .7, pitch: .3, dist: 17, ease: 2 }); this.wait = 0; }, tick(dt) { if ((this.wait += dt) > 2.6) this.go('back'); } },
    back: { ch: 3, say: 'It already knows the way home.', enter() { const w = this.w; w.light.go('dusk', 13); w.know.look(ICE.x, ICE.z, 9); const r = w.road(w.rover.p.x, w.rover.p.z, BASE.x + 8, BASE.z + 7); w.drive(r.ok ? r.pts : [...this.legs].reverse(), () => this.go('home'), 9.6); this.ride(-.6); } },
    home: { ch: 3, say() { const t = (performance.now() - this.started) / 1000, left = this.left(), won = this.skipped ? 'The ice is home' : `You did that in ${spell(t)}`; return left > 0 ? `${won}. Earth's answer is still ${spell(left)} away.` : `${won}, and it all worked without Earth.`; }, btn: 'Keep exploring', other: 'How it works', enter() { const w = this.w; w.map(false); w.base.want = 1; w.base.levelWant = .95; w.light.go('dusk', 3); sound.home(); w.rover.cargo.visible = false; this.tools(); this.finished = true; store.set('enyo-done', '1'); }, pose() { const f = this.flat(); this.w.look({ at: at(BASE.x + 1, BASE.z, 5), yaw: 1.02, pitch: .085, dist: f ? 54 : 42, sy: f ? f - .04 : this.tall() ? this.space().sy - .02 : -.09, ease: 1.1 }); }, act() { this.go('free'); }, alt() { this.exit('#scout'); } },
    free: { ch: -1, say() { const n = 6 - this.found; return n > 0 ? `Go anywhere you like. There ${n === 1 ? 'is 1 thing' : `are ${n} things`} left to find.` : 'You found everything. The place is yours.'; }, enter() { this.w.light.go('morning', 8); this.tools('drop', 'map'); this.behind(-1, .6, 44); } },
  };

  go(id) {
    const f = document.activeElement, held = !f || f === document.body || f === this.el.mark || this.el.dock.contains(f); if (id !== 'found' && id !== 'free') this.card(null); this.step = id; const s = this.now = this.steps[id]; this.noteT = 0; this.cut = false; this.w.xray = BREAK.includes(id); this.arrived = this.flown = false; this.frame = null; this.text(typeof s.say === 'function' ? s.say.call(this) : s.say, true);
    this.el.act.hidden = !s.btn; this.el.act.textContent = s.btn || ''; const other = typeof s.other === 'function' ? s.other.call(this) : s.other; this.el.alt.hidden = !other; this.el.alt.textContent = other || ''; this.el.skip.hidden = id === 'free' || id === 'home' || !!s.btn; this.el.glyph.innerHTML = GLYPH[s.ch < 0 ? 'all' : CHAPTERS[s.ch][0]];
    document.querySelectorAll('#chapters button').forEach((b, i) => { b.classList.toggle('on', i === s.ch); b.setAttribute('aria-current', i === s.ch ? 'step' : 'false'); }); this.el.act.className = id === 'home' ? 'plain' : 'btn'; this.el.by.hidden = this.el.more.hidden = id !== 'home';
    s.enter?.call(this); s.pose?.call(this); if (held && this.playing) this.here();
  }
  /** keep keyboard focus where the story is */
  here() { const a = this.el.act; (a.hidden ? this.el.say : a).focus({ preventScroll: true }); }
  text(t, fresh) { const e = this.el.say; if (fresh) this.base = t; if (e.textContent === t) return; e.textContent = t; if (!this.w.still) { this.el.dock.animate([{ transform: 'translateY(6px)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); } if (!fresh) this.base = t; }
  /** a passing remark, then back to the main line. A soft one waits for the last one to finish. */
  note(t, soft) { if (this.noteT > 0) { if (this.el.say.textContent === t) { this.noteT = Math.max(this.noteT, .6); return; } if (soft) return; } const b = this.base; this.text(t); this.base = b; this.noteT = 5; }

  // ------------------------------------------------------------ helpers the steps use
  has(id) { return this.w.finds.find(f => f.id === id).found; }
  /** Do the relays reach from the ice to the base by themselves? Scout doesn't count, because it has to be free to leave. */
  linked() { return this.reach(['base']).some(nearIce); }
  /** the relays that can hear the ice, directly or through each other */
  chain() { const ice = this.w.relays.filter(r => r.up && nearIce(r)); return [...ice, ...this.reach(ice.map(r => r.id))]; }
  /** every relay you can get to from these, going only through other relays */
  reach(from) { const w = this.w, got = new Set(from), q = [...from], out = []; while (q.length) { const n = q.shift(); for (const [a, b] of w.links) for (const [x, y] of [[a, b], [b, a]]) if (x.id === n && y.relay && y.up && !got.has(y.id)) { got.add(y.id); q.push(y.id); out.push(y); } } return out; }
  bridging() { return this.w.heard && this.w.relays.some(r => r.up && nearIce(r) && r.id in this.w.hop); }
  broken() { return this.w.relays.find(r => r.down && !r.up); }
  /** a relay that's carrying the messages right now, away from the ice and from Scout, so you can see it go */
  carrier() { const w = this.w, line = []; for (let n = w.relays.find(r => r.up && nearIce(r) && r.id in w.hop); n; n = w.hop[n.id]) if (n.relay) line.push(n); const far = r => (nearIce(r) ? 0 : 100) + Math.min(12, apart(r, w.scout.p)); return line.sort((a, b) => far(b) - far(a))[0]; }
  /** the first spot on the rover's best guess that isn't on its map, and a few metres on */
  gap() { const r = this.road; if (!r || r.ok) return null; const i = r.known.indexOf(false); return i < 0 ? null : r.pts[Math.min(r.pts.length - 1, i + 3)].clone().add(new T.Vector3(0, 5.6, 0)); }
  heal() { this.w.relays.forEach(r => r.down && !r.up && this.w.toggle(r, true)); }
  tall() { return this.w.w / this.w.h < .8; }
  /** what hangs from the top of the screen: the bar, or on a phone the card with a fact */
  over() { const c = this.el.card; return !c.hidden && c.offsetWidth > this.w.w * .6 ? c : this.el.bar; }
  /** how much of a tall screen is free between the bar and the card (k), and how far its middle is from the screen's */
  space() { const h = this.w.h, o = this.over(), a = o.offsetTop + o.offsetHeight, b = this.el.foot.offsetHeight + 16; return { k: (h - a - b) / h, sy: (a - b) / 2 / h }; }
  /** on a phone held sideways the card takes a third of the picture, so views have to move up by this much. 0 anywhere else. */
  flat() { const r = this.space(); return this.tall() || r.k > .6 ? 0 : r.sy; }
  /** the whole line of relays from above. On a tall screen it runs up the picture, or half of it would be off the sides. */
  above() { const t = this.tall(), r = this.space(), f = this.flat(); this.overview('above', { at: at(t ? 2 : 0, 0, 0), yaw: t ? -1.09 : .44, pitch: .72, dist: t ? Math.min(98, Math.max(88, 57 / r.k)) : f ? 132 : 104, sx: 0, sy: t ? r.sy - .04 : f || -.05, ease: 1.5 }); }
  /** the whole map, with the long way round in it */
  wide() { const t = this.tall(), r = this.space(), f = this.flat(); this.overview('wide', { at: t ? at(7, 13.5, 0) : at(-1, 8, 0), yaw: t ? -1.09 : -.22, pitch: t ? .72 : .68, dist: t ? Math.min(150, Math.max(112, 57 / r.k)) : f ? 178 : 126, sx: 0, sy: t ? r.sy - .04 : f || -.04, ease: 1.3 }); }
  /** With an arrow key held down the player is busy flying, so the camera stays with Scout. */
  overview(name, view) { if (this.steering && this.w.follow) return; this.frame = name; this.w.look(view); }
  /** Back to Scout from anything that stands still, as soon as the player flies, drags or zooms. The camera keeps facing the way it does. */
  chase() { const w = this.w; if (!w.follow && !BUSY.includes(this.step)) { w.want.yaw = w.facing; this.behind(null, .6, 54); } }
  /** The everyday view of Scout. A distance or a tilt the player picked stays, and so does their angle until the story shows them something else. */
  behind(yaw, pitch, dist) { const w = this.w, m = this.mine; if (w.follow === this.eyes && w.want.hand) { if (!m.dist) w.want.dist = dist; return; } const o = { at: this.eyes, pitch: m.pitch || pitch, dist: m.dist || dist, ...this.mid(), ease: 2.2 }; if (yaw !== null) o.yaw = yaw; w.look(o); }
  /** When Scout flies toward the camera on its own, swing round far enough to see where it's going. */
  swing(dt) { const w = this.w, s = w.scout, v = Math.hypot(s.v.x, s.v.z); if (w.still || w.follow !== this.eyes || w.want.hand || this.steering || !s.path || v < 3) return; let d = Math.atan2(-s.v.x, -s.v.z) - w.want.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const far = Math.abs(d) - 1.3; if (far > 0) w.want.yaw += Math.sign(d) * Math.min(1, far * 1.5) * Math.min(1, v / 9) * .6 * dt; }
  /** beside the rover, turning with the road ahead and not with every wiggle */
  ride(side) { const r = this.w.rover; let y = r.yaw; this.w.look({ at: () => r.p.clone().setY(r.p.y + 1.4), yawOf: () => { const q = r.path?.[Math.min(r.path.length - 1, r.i + 8)]; if (q && Math.hypot(q.x - r.p.x, q.z - r.p.z) > 4) y = Math.atan2(r.p.x - q.x, r.p.z - q.z); return y + side; }, pitch: .42, dist: 25, sx: 0, sy: -.05, ease: 1.7 }); }
  tools(...t) { this.el.drop.hidden = !t.includes('drop'); this.el.map.hidden = !t.includes('map'); }
  left() { return this.asked ? this.delay * 2 - (Date.now() - this.asked) / 1000 : this.delay * 2; }
  ask() { if (this.asked) return; this.delay = lightDelay(); this.asked = Date.now(); this.started ||= performance.now(); this.el.timer.hidden = false; this.beamT = .001; sound.beam(); }
  /** A new relay replaces a dead one it lands on, or one that's too far out to hear the others. Next to a working one there's no need for it. */
  dropRelay() {
    const w = this.w, p = w.scout.p, link = this.step === 'link', near = w.relays.filter(r => r.down && apart(r, p) < 3.4), dead = near.find(r => !r.up); if (this.el.drop.hidden) return;
    const line = link && this.chain(), lost = link && near.find(r => !line.includes(r)), edge = link && this.good && apart(this.good, p) < 5 && !line.some(r => hears(at(p.x, p.z, 2.68), r.at)) ? this.good : null;
    if (dead) { w.clear(dead); w.drop({ x: dead.x, z: dead.z }); } else if (lost) { w.clear(lost); w.drop(edge); }
    else if (w.relays.some(r => apart(r, edge || p) < 3.4)) return this.note(this.broken() ? 'This one still works. Fly to the broken one first.' : 'There\'s already one here. Fly a bit further first.');
    else { this.room(); w.drop(edge); }
    if (this.noteT > 0) this.noteT = .01;
  }
  /** Scout carries 8. After that it picks one back up: one the line can do without, a broken or spare one first, and the one at the ice last. */
  room() {
    const w = this.w, R = [...w.relays.slice(1), w.relays[0]], used = new Set(Object.values(w.hop)), dead = r => r.down && !r.up; if (R.length < 8) return;
    // does the line still get from the ice to p without n? A relay you're about to replace counts too.
    const holds = (p, n) => { const L = R.filter(r => r !== n && (this.cut || !dead(r))), q = L.filter(nearIce); for (const a of q) { if (hears(a.at, p)) return true; for (const b of L) if (!q.includes(b) && hears(a.at, b.at)) q.push(b); } return false; };
    const p = [w.nodes[0].at, this.good && at(this.good.x, this.good.z, 2.68)].find(p => p && holds(p)), ok = p ? r => holds(p, r) : r => dead(r) || !nearIce(r);
    w.clear(R.find(r => ok(r) && dead(r)) || R.find(r => ok(r) && !used.has(r)) || R.find(ok) || R.find(r => !nearIce(r)) || R[0]);
  }

  // get the world into the state a chapter expects, for people who skip ahead
  ready(n) {
    const w = this.w, s = w.scout, K = w.know, line = (a, b, r = 10) => { const k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let i = 0; i <= k; i++) K.look(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k, r); };
    if (n >= 1) { this.delay ||= lightDelay(); if (!this.asked) this.ask(); const f = w.finds[0]; if (!f.found) { this.skipped = f.found = true; this.count(); s.path = s.goal = null; s.p.set(ICE.x - 2, 4, ICE.z + 3); s.v.set(0, 0, 0); line([BASE.x, BASE.z], [ridgeX(PASS_Z), PASS_Z]); line([ridgeX(PASS_Z), PASS_Z], [ICE.x, ICE.z]); } }
    if (n >= 2) { this.heal(); if (!this.linked()) { this.skipped = true; for (const [x, z] of CHAIN) if (!w.relays.some(r => r.up && Math.hypot(r.x - x, r.z - z) < 5)) { const p = s.p.clone(); s.p.set(x, ground(x, z) + 3, z); w.drop(); s.p.copy(p); } } }
    if (n >= 3 && !w.road().ok) { this.skipped = true; line([BASE.x, BASE.z], [-6, 32], 11); line([-6, 32], [16, 33], 11); line([16, 33], [27, 14], 11); line([27, 14], [ICE.x, ICE.z], 11); K.share(1e6); }
  }
  skip() { this.skipped = true; const s = this.step, n = { fly: 'ice', ice: 1, link: 2, break: 2, road: 3, drive: 'home', load: 'home', back: 'home' }[s]; if (typeof n === 'number') { this.ready(n); this.go({ 1: 'found', 2: s === 'link' ? 'linked' : 'dots', 3: 'ready' }[n]); } else if (n === 'home') { const r = this.w.rover; r.path = null; r.p.set(BASE.x + 9, 0, BASE.z + 6.5); r.yaw = 2.2; r.p.y = ground(r.p.x, r.p.z); this.w.iceGroup.children.slice(0, 7).forEach(m => m.visible = false); this.go('home'); } else if (n) this.go(n); }
  jump(i) { this.halt(); this.ready(i); this.w.map(false); if (i < 3) this.w.light.go('morning', 2); if (i === 0) { this.delay ||= lightDelay(); if (!this.asked) this.ask(); } this.go(['fly', 'found', 'dots', 'ready'][i]); }

  // ------------------------------------------------------------ things the world tells us
  listen() {
    const w = this.w; w.on('arrive', () => { if (this.playing) { this.arrived = true; sound.arrive(); } }).on('send', () => { if (!this.steering) sound.send(); this.flown = true; }).on('see', n => this.playing && sound.see(n))
      .on('reroute', () => { if (this.step === 'ice' && !this.rerouted) { this.rerouted = true; this.note('That\'s too high. Scout has to stay low enough to see the ground, so it\'s finding a way around.'); } })
      .on('lost', () => this.playing && this.note('It\'s all smooth sand here. With no rocks to look at, Scout isn\'t sure where it is.'))
      .on('find', f => { this.count(); if (this.playing) { sound.find(); w.scout.flip ||= .001; if (f.id !== 'ice' || true) this.card(f.id); if (this.step === 'free') this.text(this.steps.free.say.call(this), true); } })
      .on('drop', () => { this.el.count.textContent = Math.max(0, 8 - w.relays.length); if (this.playing) sound.drop(); }).on('land', () => this.playing && sound.land()).on('break', () => this.playing && sound.zap()).on('fix', () => this.playing && sound.fix())
      .on('map', v => { document.body.classList.toggle('mapping', v); this.el.map.setAttribute('aria-pressed', v); this.playing && sound.map(v); })
      .on('size', () => { if (!this.playing) return; if (w.follow) this.aside(); else if (!w.want.hand && !w.want.zoomed) this.frame ? this[this.frame]() : this.now.pose?.call(this); }) // the phone was turned round
      .on('gone', () => this.dark(true)).on('back', () => this.dark(false))
      .on('touch', (k, f) => { if (!this.playing) return; if (k === 'scout') sound.flip(); if (k === 'rover') sound.honk(); if (k === 'base') sound.fix(); if (k === 'find') { if (f.found) { this.card(f.id); if (f.id === 'devil' && !w.devil.pop) { w.devil.pop = 1; sound.hiss({ len: .9, f: 500, to: 3000 }); } } else { sound.send(); w.send(f.x, f.z); } } });
  }
  count() { this.found = this.w.finds.filter(f => f.found).length; const e = $('#tally'); e.hidden = false; e.textContent = `Found ${this.found} of 6`; }
  card(id) { const c = this.el.card; clearTimeout(this.cardT); if (!id) { c.hidden = true; return this.aside(); } const [h, p] = FACTS[id]; c.querySelector('h3').textContent = h; c.querySelector('p').textContent = p; c.hidden = false; if (!this.w.still) c.animate([{ opacity: 0, transform: 'translateY(-10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.4,1)' }); this.cardT = setTimeout(() => this.card(null), 16000); this.aside(); }
  /** where Scout sits: in the middle of what the cards leave free on a phone's screen, and in the middle of any other */
  mid() { const c = this.el.card, f = this.flat(); return { sx: f && !c.hidden ? c.offsetLeft / 2 / this.w.w - .5 : 0, sy: this.tall() ? Math.max(0, this.space().sy) : f }; }
  aside() { const w = this.w; if (w.follow === this.eyes) for (const v of w.still ? [w.want, w.view] : [w.want]) Object.assign(v, this.mid()); }

  /** the graphics went away. Usually they're back in a moment, so say so and hold still. */
  dark(v) { clearTimeout(this.darkT); if (!this.playing) return; const say = t => { this.el.say.textContent = t; }; if (!v) return say(this.base); say('The picture dropped out. It should be back in a second.'); this.darkT = setTimeout(() => this.w.lost && say('Your browser stopped drawing the 3D. Reloading the page usually fixes it.'), 6000); }
  /** the last word: who made this, and where to go next */
  sign() {
    const d = this.el.dock, by = this.el.by = document.createElement('p'), a = this.el.more = document.createElement('a'); by.textContent = 'I\'m Agrim. I made this.'; a.textContent = 'See my other projects'; a.href = '/#projects'; a.className = 'btn';
    Object.assign(a.style, { display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }); by.hidden = a.hidden = true; this.el.say.after(by); d.querySelector('.row').prepend(a); this.el.say.tabIndex = -1; this.el.say.style.outline = 'none';
  }

  // the question on its way to Earth
  makeBeam() { this.beam = new T.Mesh(new T.SphereGeometry(.42, 20, 14), M.signal); this.beam.visible = false; this.w.scene.add(this.beam); this.beamDir = new T.Vector3(.62, .5, -.62).normalize(); }

  // ------------------------------------------------------------ hands
  input() {
    const c = this.w.r.domElement, P = new Map(); let moved = 0, pinch = 0; this.hover = null;
    c.addEventListener('pointerdown', e => { if (!this.playing) return; c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; else { moved = 99; const [a, b] = [...P.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    c.addEventListener('pointermove', e => {
      if (!this.playing) return; const p = P.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.hover = [e.clientX, e.clientY]; return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom(pinch / d); pinch = d; return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved > 7) { this.chase(); this.w.turn(dx, dy); if (this.w.follow === this.eyes) this.mine.pitch = Math.max(.3, Math.min(.75, this.w.want.pitch)); this.hover = null; }
    });
    const up = e => { if (!P.has(e.pointerId)) return; P.delete(e.pointerId); if (e.type === 'pointerup' && moved <= 7 && this.playing) this.press(e.clientX, e.clientY); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => this.hover = null);
    c.addEventListener('wheel', e => { if (!this.playing) return; e.preventDefault(); this.zoom(Math.exp(e.deltaY * .0011)); }, { passive: false });
    addEventListener('keydown', e => { if (!this.playing || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(), b = document.activeElement?.closest?.('button,a'); if (/^(arrow|[wasd]$)/.test(k)) { this.keys[k] = 1; e.preventDefault(); } else if (k === 'e' && !e.repeat) this.dropRelay(); else if (k === 'm' && !e.repeat && !this.el.map.hidden) this.w.map(!this.w.mapOn); else if (k === 'escape') { if (this.el.card.hidden) this.exit(); else this.card(null); } else if (k === ' ' && !b) { e.preventDefault(); if (!this.el.act.hidden) this.el.act.click(); else this.dropRelay(); } });
    addEventListener('keyup', e => delete this.keys[e.key.toLowerCase()]); addEventListener('blur', () => this.keys = {});
  }
  zoom(k) { this.chase(); this.w.zoom(k); if (this.w.follow === this.eyes) this.mine.dist = this.w.want.dist; }
  press(x, y) {
    const w = this.w, h = w.under(x, y); if (BUSY.includes(this.step) && !h.thing) { if (h.rock) this.hop(h.rock); return; }
    const r = h.thing?.relay; if (r && this.leaves(r)) { if (!BUSY.includes(this.step)) w.send(r.x, r.z); return; }
    if (h.thing) { const near = h.thing.name === 'Base' && this.step !== 'free' && h.ground; h.thing.hit(); if (!near) return; }
    if (h.rock) this.hop(h.rock); if (h.ground) { this.chase(); w.send(h.ground.x, h.ground.z); }
  }
  /** A press on a relay breaks or fixes it, but only once that's what this is about. Otherwise it's just a place to fly to, and in the break step a dead one has to be replaced. */
  leaves(r) { return r.up ? !BREAK.includes(this.step) : this.step === 'break' || !r.down; }
  hop(r) { if (!r.hop) { r.hop = 1; sound.note(240 / Math.sqrt(r.s.x), { len: .16, to: 420 / Math.sqrt(r.s.x), v: .08, echo: false }); } }
  steer(dt) {
    const k = this.keys, x = (k.arrowright || k.d ? 1 : 0) - (k.arrowleft || k.a ? 1 : 0), y = (k.arrowup || k.w ? 1 : 0) - (k.arrowdown || k.s ? 1 : 0); this.steering = !!(x || y); if (!this.steering || BUSY.includes(this.step)) return; if ((this.keyT = (this.keyT || 0) - dt) > 0) return; this.keyT = .14; this.chase();
    const a = this.w.facing, fx = -Math.sin(a), fz = -Math.cos(a), l = Math.hypot(x, y), p = this.w.scout.p; this.w.send(p.x + (fx * y - fz * x) / l * 8, p.z + (fz * y + fx * x) / l * 8);
  }

  // ------------------------------------------------------------ every frame
  tick(dt) {
    const w = this.w; if (!this.playing) return; this.steer(dt); this.swing(dt); this.now?.tick?.call(this, dt);
    if (this.noteT > 0 && (this.noteT -= dt) <= 0 && this.el.say.textContent !== this.base) this.text(this.base);
    if (this.asked && !this.replied) { const l = this.left(); this.el.clock.textContent = clock(l); if (l <= 0) { this.replied = true; $('#timer span').textContent = 'Earth answered'; this.el.clock.textContent = ''; this.note('Earth\'s answer just arrived. It says "Try looking past the ridge."'); } }
    // the rover's road is worked out from the shared map only
    if (['dots', 'road', 'ready'].includes(this.step)) { if (this.roadV !== w.know.sharedVersion && (this.roadC = (this.roadC || 0) - dt) < 0) { this.roadV = w.know.sharedVersion; this.roadC = .35; this.road = w.road(); } w.roadShown = this.road; } else w.roadShown = this.step === 'drive' && this.leg < 4 ? this.road : null;
    sound.hum(Math.hypot(w.scout.v.x, w.scout.v.z), Math.min(1, w.rover.speed / 6), w.mapOn);
    if (this.beamT) { this.beamT += dt; const t = this.beamT, b = this.beam; if (t > 5) { this.beamT = 0; b.visible = false; } else { b.visible = true; b.position.copy(w.base.antenna).addScaledVector(this.beamDir, Math.pow(t, 2.3) * 9); b.scale.setScalar(1 + Math.sin(Math.min(1, t * 3) * Math.PI) * 1.2 + t * .5); const tail = b.position.clone().addScaledVector(this.beamDir, -Math.min(t * t * 7, 60)); w.lines.seg(tail, b.position, { c: M.signal.color, a: .75, w: 3, dash: 1.6 }); w.lines.end(); } }
    this.point();
  }
  point() { // hover ring, name tag and the objective marker
    const w = this.w, m = this.now?.mark?.call(this), e = this.el.mark, t = this.el.tag; let name = '';
    if (this.hover) { const h = w.under(...this.hover); if (h.thing) { const f = h.thing.find; name = f ? (f.found ? FACTS[f.id][0] : LABEL[f.id]) : h.thing.relay ? 'Relay' + (this.leaves(h.thing.relay) ? '' : h.thing.relay.up ? ', click to break' : ', click to fix') : h.thing.name; w.cursor.visible = false; } else { w.cursor.visible = !!h.ground && !BUSY.includes(this.step); if (h.ground) w.lay(w.cursor, h.ground.x, h.ground.z); } w.r.domElement.style.cursor = h.thing || h.rock ? 'pointer' : 'default'; if (name) t.style.transform = `translate(${this.hover[0] + 14}px,${this.hover[1] + 16}px)`; } else w.cursor.visible = false;
    if (t.textContent !== name) t.textContent = name; t.hidden = !name;
    e.hidden = !m; if (m) { const s = w.screen(m[0]), pad = 46, over = this.over(), top = over.offsetTop + over.offsetHeight + 68, bottom = this.el.foot.offsetHeight + (w.h < 520 ? 22 : 60), mid = w.h * (.5 + w.view.sy); let { x, y } = s; const out = !s.front || x < pad || x > w.w - pad || y < top || y > w.h - bottom; if (out) { let dx = x - w.w / 2, dy = y - mid; if (!s.front) { dx = -dx; dy = -dy; } const k = Math.min((w.w / 2 - pad) / (Math.abs(dx) || 1), Math.max(1, dy < 0 ? mid - top - 2 : w.h - bottom - mid) / (Math.abs(dy) || 1)); x = w.w / 2 + dx * k; y = mid + dy * k; e.style.setProperty('--turn', Math.atan2(dy, dx) - Math.PI / 2 + 'rad'); } else e.style.setProperty('--turn', '0rad'); e.style.transform = `translate(${x}px,${y}px)`; const l = e.firstElementChild; if (l.textContent !== m[1]) l.textContent = m[1]; l.style.transform = `translateX(${Math.max(Math.min(0, w.w - 12 - x - l.offsetWidth / 2), 12 + l.offsetWidth / 2 - x)}px)`; }
  }

  // ------------------------------------------------------------ in and out
  play() { this.playing = true; this.delay ||= lightDelay(); sound.start(); if (!this.step) this.go('ask'); else { this.go(this.step === 'home' ? 'free' : this.step); if (this.w.follow) this.w.look({ yawOf: this.w.want.yawOf }, true); } this.here(); } // coming back: straight to where you were, not through the ridge
  /** stop the rover where it is. The step it was in sends it off again. */
  halt() { const r = this.w.rover; r.path = r.done = null; }
  exit(hash = '') { this.playing = false; this.halt(); this.w.map(false, true); sound.hush(); this.hover = null; this.w.cursor.visible = false; this.onexit?.(hash); }
}
export const CHAIN = [[22, -8], [2, -6], [-12, 6]]; // checked: each hop is under 21 m with a clear line of sight
