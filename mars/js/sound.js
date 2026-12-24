// All sound is made here from oscillators and noise. It's off until someone presses the sound button.
let ac, out, wet, rotor, wheels, wind, on = false, quiet = 0;
const now = () => ac.currentTime;
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : on && ac.resume(); });
export const sound = {
  get on() { return on; },
  /** wakes the audio up, but only if sound is on */
  start() {
    if (!on) return; if (ac) { ac.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = .55; const c = ac.createDynamicsCompressor(); out.connect(c).connect(ac.destination);
    wet = ac.createDelay(1); wet.delayTime.value = .29; const fb = ac.createGain(), lp = ac.createBiquadFilter(), w = ac.createGain(); fb.gain.value = .34; lp.frequency.value = 1900; w.gain.value = .32; wet.connect(lp).connect(fb).connect(wet); lp.connect(w).connect(out);
    const n = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .97 + (Math.random() * 2 - 1) * .1; d[i] = b; } this.noise = n;
    wind = this.loop(420, .5, 0); wheels = this.loop(210, 1.2, 0); rotor = { o: ac.createOscillator(), o2: ac.createOscillator(), g: ac.createGain(), f: ac.createBiquadFilter() }; rotor.o.type = 'triangle'; rotor.o2.type = 'sawtooth'; rotor.o.frequency.value = 92; rotor.o2.frequency.value = 184.6; rotor.f.type = 'lowpass'; rotor.f.frequency.value = 420; rotor.g.gain.value = 0; rotor.o.connect(rotor.f); const q = ac.createGain(); q.gain.value = .16; rotor.o2.connect(q).connect(rotor.f); rotor.f.connect(rotor.g).connect(out); rotor.o.start(); rotor.o2.start();
  },
  loop(f, q, g) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.value = g; s.connect(b).connect(v).connect(out); s.start(); return { b, g: v }; },
  set(v) { on = v; clearTimeout(quiet); this.start(); if (!ac) return; out.gain.setTargetAtTime(v ? .55 : 0, now(), .06); if (!v) quiet = setTimeout(() => ac.suspend(), 500); },
  /** play one sound because someone asked for that one, then go back to being quiet */
  sample(k) { const was = on; if (!was) this.set(true); this[k](true); if (!was) { on = false; quiet = setTimeout(() => this.set(false), 3000); } },
  hush() { if (ac) { rotor.g.gain.setTargetAtTime(0, now(), .2); wheels.g.gain.setTargetAtTime(0, now(), .2); wind.g.gain.setTargetAtTime(0, now(), .4); } },
  hum(speed, drive, map) { if (!ac || !on) return; const t = now(); rotor.g.gain.setTargetAtTime((map ? .02 : .045) + speed * .0022, t, .12); rotor.o.frequency.setTargetAtTime(88 + speed * 2.6, t, .12); rotor.o2.frequency.setTargetAtTime(177 + speed * 5.1, t, .12); wheels.g.gain.setTargetAtTime(drive * .11, t, .15); wind.g.gain.setTargetAtTime(map ? .02 : .1, t, .4); wind.b.frequency.setTargetAtTime(380 + Math.sin(t * .23) * 120, t, .5); },
  note(f, o = {}) { if (!ac || !on) return; const { at = 0, len = .5, type = 'sine', v = .16, to, echo = true } = o, t = now() + at, s = ac.createOscillator(), g = ac.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (to) s.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(g).connect(out); if (echo) g.connect(wet); s.start(t); s.stop(t + len + .05); },
  hiss(o = {}) { if (!ac || !on) return; const { at = 0, len = .3, f = 700, to = 200, v = .3, q = .8 } = o, t = now() + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + len); },
  tap() { this.note(520, { len: .09, v: .07, to: 700, echo: false }); },
  send() { this.note(392, { len: .16, v: .09 }); this.note(587, { at: .07, len: .22, v: .08 }); },
  arrive() { this.note(784, { len: .3, v: .05 }); },
  drop() { this.note(330, { len: .25, to: 190, v: .1, type: 'triangle' }); },
  land() { this.hiss({ len: .22, f: 340, to: 90, v: .7 }); this.note(98, { len: .2, to: 60, v: .3, echo: false }); this.note(1174, { at: .16, len: .35, v: .06 }); },
  link() { [523, 659, 784, 1046].forEach((f, i) => this.note(f, { at: i * .09, len: .6, v: .09 })); },
  cut() { this.note(440, { len: .35, to: 150, v: .1, type: 'triangle' }); },
  zap() { this.hiss({ len: .28, f: 2600, to: 300, v: .5 }); this.note(190, { len: .3, to: 58, v: .22, type: 'square' }); },
  fix() { this.note(330, { len: .12, v: .08 }); this.note(660, { at: .09, len: .3, v: .09 }); },
  map(v) { this.hiss({ len: 1.1, f: v ? 240 : 2400, to: v ? 3400 : 200, v: .3, q: 1.4 }); (v ? [220, 330, 495] : [495, 330, 220]).forEach((f, i) => this.note(f, { at: i * .1, len: 1.3, v: .07 })); },
  see(n) { const s = [659, 784, 880, 1046, 1174, 1318]; this.note(s[Math.floor(Math.random() * 6)], { len: .12, v: Math.min(.022, .004 + n * .0006) }); },
  find() { [587, 740, 880, 1174].forEach((f, i) => this.note(f, { at: i * .075, len: .8, v: .09 })); },
  flip() { this.note(300, { len: .4, to: 900, v: .08 }); this.note(900, { at: .36, len: .25, to: 620, v: .06 }); },
  honk() { this.note(233, { len: .14, v: .09, type: 'square', echo: false }); this.note(311, { at: .16, len: .2, v: .09, type: 'square', echo: false }); },
  beam() { this.note(180, { len: 1.5, to: 1500, v: .1 }); this.hiss({ len: 1.2, f: 500, to: 5000, v: .2 }); },
  home() { [262, 330, 392, 523, 659, 784].forEach((f, i) => this.note(f, { at: i * .14, len: 2.2, v: .09 })); },
};
