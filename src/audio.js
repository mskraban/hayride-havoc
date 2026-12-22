// All sound is made on the fly with Web Audio: no sound files.
let ctx = null, master, musicBus, sfxBus, noiseBuf, comp;
let settings = { master: 0.8, music: 0.55, sfx: 0.8 };
const engine = { on: false };
const music = { playing: null, timer: null, step: 0, next: 0, tempo: 1 };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master = ctx.createGain();
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus.connect(master); sfxBus.connect(master);
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  if (music.wanted) playMusic(music.wanted);
}

// Quieter music and silent engines while paused.
export function duck(on) {
  if (!ctx) return;
  musicBus.gain.value = settings.music * 0.8 * (on ? 0.3 : 1);
  if (on && engine.on) for (const e of [engine.me.g, engine.other.g, engine.skid.g]) { e.gain.cancelScheduledValues(0); e.gain.value = 0; }
}

export function setVolumes(s) { settings = { ...settings, ...s }; applyVolumes(); }
function applyVolumes() {
  if (!ctx) return;
  master.gain.value = settings.master;
  musicBus.gain.value = settings.music * 0.8;
  sfxBus.gain.value = settings.sfx;
}

const now = () => ctx.currentTime;

function env(g, t, a, peak, d, end = 0.0001) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
  g.gain.exponentialRampToValueAtTime(end, t + a + d);
}

function tone({ type = 'sine', f = 440, f2 = null, t = 0, a = 0.005, d = 0.2, vol = 0.3, bus = sfxBus, filter = null, q = 1, detune = 0 }) {
  if (!ctx) return;
  const t0 = now() + t;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0); o.detune.value = detune;
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + a + d);
  let node = o;
  if (filter) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; fl.Q.value = q; o.connect(fl); node = fl; }
  node.connect(g); g.connect(bus);
  env(g, t0, a, vol, d);
  o.start(t0); o.stop(t0 + a + d + 0.05);
}

function noise({ t = 0, a = 0.005, d = 0.3, vol = 0.3, type = 'bandpass', f = 1200, f2 = null, q = 1, bus = sfxBus }) {
  if (!ctx) return;
  const t0 = now() + t;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + a + d);
  const g = ctx.createGain();
  s.connect(fl); fl.connect(g); g.connect(bus);
  env(g, t0, a, vol, d);
  s.start(t0, Math.random()); s.stop(t0 + a + d + 0.05);
}

// ---------- sound effects ----------
export const sfx = {
  click: () => tone({ type: 'triangle', f: 660, f2: 990, d: 0.06, vol: 0.18 }),
  hover: () => tone({ type: 'sine', f: 1200, d: 0.03, vol: 0.05 }),
  count: () => tone({ type: 'square', f: 523, d: 0.25, vol: 0.18, filter: 2500 }),
  go: () => { tone({ type: 'square', f: 1046, d: 0.5, vol: 0.2, filter: 3000 }); tone({ type: 'square', f: 1568, d: 0.5, vol: 0.12, filter: 3000, t: 0.02 }); },
  box: () => [0, 1, 2, 3].forEach(i => tone({ type: 'triangle', f: 600 + i * 220, t: i * 0.04, d: 0.08, vol: 0.14 })),
  roll: () => tone({ type: 'square', f: 900 + Math.random() * 400, d: 0.03, vol: 0.05, filter: 2000 }),
  gotItem: () => { tone({ type: 'triangle', f: 784, d: 0.1, vol: 0.2 }); tone({ type: 'triangle', f: 1175, t: 0.08, d: 0.2, vol: 0.2 }); },
  throw: () => noise({ f: 600, f2: 2500, d: 0.25, vol: 0.25, q: 2 }),
  drop: () => { tone({ type: 'sine', f: 300, f2: 120, d: 0.15, vol: 0.25 }); },
  splat: () => { noise({ type: 'lowpass', f: 1800, f2: 200, d: 0.35, vol: 0.5 }); tone({ type: 'sine', f: 220, f2: 60, d: 0.3, vol: 0.4 }); },
  whoopee: () => {
    if (!ctx) return;
    const t0 = now();
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(130, t0); o.frequency.exponentialRampToValueAtTime(70, t0 + 0.7);
    lfo.frequency.setValueAtTime(28, t0); lfo.frequency.linearRampToValueAtTime(16, t0 + 0.7); lg.gain.value = 40;
    lfo.connect(lg); lg.connect(o.frequency);
    fl.type = 'lowpass'; fl.frequency.value = 600; fl.Q.value = 6;
    o.connect(fl); fl.connect(g); g.connect(sfxBus);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.55, t0 + 0.03); g.gain.setValueAtTime(0.5, t0 + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.8);
    o.start(t0); lfo.start(t0); o.stop(t0 + 0.85); lfo.stop(t0 + 0.85);
    tone({ type: 'sine', f: 400, f2: 900, t: 0.75, d: 0.25, vol: 0.2 });
  },
  boost: () => { noise({ type: 'highpass', f: 400, f2: 3000, a: 0.02, d: 0.6, vol: 0.35 }); tone({ type: 'sawtooth', f: 200, f2: 700, d: 0.5, vol: 0.12, filter: 1500 }); },
  pad: () => { tone({ type: 'square', f: 440, f2: 880, d: 0.18, vol: 0.12, filter: 2000 }); noise({ type: 'highpass', f: 800, f2: 3000, d: 0.3, vol: 0.2 }); },
  mini: lvl => { tone({ type: 'square', f: 300 + lvl * 120, f2: 900 + lvl * 200, d: 0.25, vol: 0.14, filter: 2500 }); noise({ type: 'highpass', f: 1000, f2: 4000, d: 0.3, vol: 0.18 }); },
  driftLvl: lvl => tone({ type: 'triangle', f: 700 + lvl * 250, d: 0.12, vol: 0.12 }),
  shield: () => [0, 1, 2, 3, 4].forEach(i => tone({ type: 'sine', f: 500 + i * 160, t: i * 0.03, d: 0.3, vol: 0.1 })),
  shieldPop: () => { tone({ type: 'sine', f: 900, f2: 200, d: 0.15, vol: 0.4 }); noise({ f: 3000, d: 0.1, vol: 0.2 }); },
  pop: () => tone({ type: 'sine', f: 700, f2: 150, d: 0.12, vol: 0.3 }),
  hit: () => { tone({ type: 'square', f: 300, f2: 80, d: 0.4, vol: 0.2, filter: 1200 }); [0, 1, 2].forEach(i => tone({ type: 'sine', f: 1200 - i * 200, t: 0.1 + i * 0.08, d: 0.1, vol: 0.1 })); },
  wall: p => { noise({ type: 'lowpass', f: 600, d: 0.15, vol: 0.25 + p * 0.3 }); tone({ type: 'sine', f: 120, f2: 50, d: 0.15, vol: 0.3 * p + 0.1 }); },
  bump: p => { tone({ type: 'square', f: 180, f2: 90, d: 0.1, vol: 0.15 + p * 0.2, filter: 900 }); },
  land: p => { tone({ type: 'sine', f: 150, f2: 50, d: 0.2, vol: 0.25 + p * 0.3 }); tone({ type: 'triangle', f: 300, f2: 600, t: 0.05, d: 0.15, vol: 0.08 }); },
  hop: () => tone({ type: 'triangle', f: 300, f2: 500, d: 0.08, vol: 0.08 }),
  trick: () => { tone({ type: 'triangle', f: 600, f2: 1400, d: 0.2, vol: 0.15 }); },
  fall: () => tone({ type: 'sine', f: 1600, f2: 200, a: 0.02, d: 0.9, vol: 0.25 }),
  respawn: () => [0, 1, 2].forEach(i => tone({ type: 'triangle', f: 400 + i * 200, t: i * 0.07, d: 0.1, vol: 0.12 })),
  lap: () => [0, 1].forEach(i => tone({ type: 'square', f: 880 + i * 440, t: i * 0.1, d: 0.15, vol: 0.12, filter: 3000 })),
  finalLap: () => [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'square', f, t: i * 0.09, d: 0.2, vol: 0.13, filter: 3000 })),
  finish: good => {
    const notes = good ? [523, 659, 784, 1046, 784, 1046, 1318] : [392, 349, 330, 262];
    notes.forEach((f, i) => { tone({ type: 'square', f, t: i * 0.12, d: 0.25, vol: 0.14, filter: 3000 }); tone({ type: 'triangle', f: f / 2, t: i * 0.12, d: 0.25, vol: 0.12 }); });
  },
  stall: () => { noise({ type: 'lowpass', f: 300, d: 0.5, vol: 0.3 }); tone({ type: 'sawtooth', f: 60, f2: 40, d: 0.5, vol: 0.15, filter: 300 }); },
  honk: () => { tone({ type: 'square', f: 392, d: 0.18, vol: 0.12, filter: 1500 }); tone({ type: 'square', f: 494, d: 0.18, vol: 0.1, filter: 1500 }); },
};

// ---------- engines for the player + nearest rival ----------
// A kart engine: a pulse-rich firing tone with a sub-octave thump, soft saturation and a little noise,
// through a low-Q filter that opens with throttle. Pitch rises smoothly with speed: one gear, like a direct-drive kart.
let engineWave = null, shaperCurve = null;
function engineParts() {
  if (engineWave) return;
  const N = 28, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) im[n] = (n === 1 ? 0.7 : 1 / Math.pow(n, 0.5)) * (n % 2 ? 1 : 0.7);
  engineWave = ctx.createPeriodicWave(re, im);
  shaperCurve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; shaperCurve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
}
function engineVoice(vol) {
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), sub = ctx.createOscillator();
  o1.setPeriodicWave(engineWave); o2.setPeriodicWave(engineWave); o2.detune.value = 14; sub.type = 'sine';
  const pre = ctx.createGain(); pre.gain.value = 0.45;
  const sh = ctx.createWaveShaper(); sh.curve = shaperCurve; sh.oversample = '2x';
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7; lp.frequency.value = 400;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 130; hp.Q.value = 0.6;
  const subG = ctx.createGain(); subG.gain.value = 0.12;
  const ns = ctx.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true; ns.playbackRate.value = 0.9 + Math.random() * 0.2;
  const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.Q.value = 0.8; nf.frequency.value = 300;
  const ng = ctx.createGain(); ng.gain.value = 0.08;
  const g = ctx.createGain(); g.gain.value = 0;
  o1.connect(pre); o2.connect(pre); pre.connect(sh); sh.connect(lp);
  ns.connect(nf); nf.connect(ng); ng.connect(lp);
  sub.connect(subG); subG.connect(lp);
  lp.connect(hp); hp.connect(g); g.connect(sfxBus);
  o1.start(); o2.start(); sub.start(); ns.start();
  return { o1, o2, sub, ns, nf, ng, lp, g, vol, gear: 0, prev: 0, load: 0.5, shift: 0 };
}
// one gear: revs rise smoothly with speed, like a direct-drive kart
function rpmOf(speed, boost) {
  const v = Math.abs(speed);
  if (v < 0.4) return { gear: 0, rpm: 0.16 };
  return { gear: 0, rpm: Math.min(1.08, 0.18 + 0.82 * Math.pow(Math.min(1, v / 42), 0.85) + (boost ? 0.06 : 0)) };
}
function driveVoice(e, speed, boost, load, gainMul, t, dt) {
  const { gear, rpm } = rpmOf(speed, boost);
  if (gear > e.gear && Math.abs(speed) > 2) e.shift = t + 0.09;
  e.gear = gear;
  const shifting = t < e.shift;
  const f = 48 + rpm * 170, wob = rpm < 0.2 ? Math.sin(t * 9) * 1.5 : 0;
  e.o1.frequency.setTargetAtTime(f + wob, t, 0.035);
  e.o2.frequency.setTargetAtTime(f + wob, t, 0.035);
  e.sub.frequency.setTargetAtTime((f + wob) / 2, t, 0.035);
  const L = shifting ? 0.15 : load;
  e.lp.frequency.setTargetAtTime(400 + f * (6 + L * 9) + (boost ? 1200 : 0), t, 0.05);
  e.nf.frequency.setTargetAtTime(f * 5, t, 0.05);
  e.ng.gain.setTargetAtTime(0.06 + L * 0.1, t, 0.05);
  e.g.gain.setTargetAtTime(e.vol * gainMul * (0.45 + rpm * 0.35 + L * 0.3) * (shifting ? 0.45 : 1), t, shifting ? 0.015 : 0.06);
}
export function engineStart() {
  engine.wanted = true;
  if (!ctx || engine.on) return;
  engineParts();
  engine.me = engineVoice(0.24);
  engine.other = engineVoice(0.12);
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 2500; fl.Q.value = 1.5;
  const g = ctx.createGain(); g.gain.value = 0;
  s.connect(fl); fl.connect(g); g.connect(sfxBus); s.start();
  engine.skid = { s, fl, g };
  engine.last = now();
  engine.on = true;
}
export function engineStop() {
  engine.wanted = false;
  if (!engine.on) return;
  for (const e of [engine.me, engine.other]) { for (const n of [e.o1, e.o2, e.sub, e.ns]) n.stop(); e.g.disconnect(); }
  engine.skid.s.stop(); engine.skid.g.disconnect();
  engine.on = false;
}
export const _engine = engine; // for debugging in the console
export const _dbg = () => ({ ctx, musicBus, music });
export function engineUpdate(speed, boost, offroad, drift, dlvl, otherSpeed, otherDist) {
  // audio may unlock after the race started (first key press): start the engine then
  if (!engine.on) { if (ctx && ctx.state === 'running' && engine.wanted) engineStart(); if (!engine.on) return; }
  const t = now(), dt = Math.max(0.001, Math.min(0.1, t - engine.last)); engine.last = t;
  const e = engine.me;
  // throttle load from how fast the kart is gaining speed
  const acc = (Math.abs(speed) - e.prev) / dt; e.prev = Math.abs(speed);
  const want = boost ? 1 : Math.max(0.15, Math.min(1, 0.35 + acc / 22));
  e.load += (want - e.load) * Math.min(1, dt * 6);
  driveVoice(e, speed, boost, e.load, offroad ? 0.85 : 1, t, dt);
  const o = engine.other;
  const near = Math.max(0, 1 - otherDist / 30);
  driveVoice(o, otherSpeed, false, 0.6, near * near, t, dt);
  const sk = engine.skid;
  sk.g.gain.setTargetAtTime(drift ? 0.05 + dlvl * 0.015 : offroad && speed > 5 ? 0.035 : 0, t, 0.05);
  sk.fl.frequency.setTargetAtTime(drift ? 1800 + dlvl * 700 : 500, t, 0.1);
}

// ---------- music: old-school keygen / cracktro synth tunes, made live ----------
// Each song: fast 1/32 arpeggios on a thin pulse wave, an octave-bouncing pulse bass, a soft saw pad,
// 909-style drums and a pulse lead with vibrato through a dotted echo. Melodies are generated from a seed
// and follow the chords. Song form: 4-bar intro, then A, B, A (12 bars) looping.
const MIN = [0, 2, 3, 5, 7, 8, 10], MAJ = [0, 2, 4, 5, 7, 9, 11], PHR = [0, 1, 4, 5, 7, 8, 10];
const C = {
  i: [0, 3, 7], iv: [5, 8, 12], V: [7, 11, 14], VI: [8, 12, 15], III: [3, 7, 10], VII: [10, 14, 17],
  I: [0, 4, 7], IV: [5, 9, 12], vi: [9, 12, 16], ii: [2, 5, 9], iii: [4, 7, 11], bII: [1, 5, 8],
};
const SONGS = {
  menu: { bpm: 132, root: 57, scale: MIN, prog: [C.i, C.VI, C.III, C.VII], seed: 3 },
  farm: { bpm: 140, root: 62, scale: MAJ, prog: [C.I, C.V, C.vi, C.IV], seed: 11 },
  snow: { bpm: 136, root: 64, scale: MIN, prog: [C.i, C.iv, C.VII, C.III], seed: 23 },
  beach: { bpm: 128, root: 65, scale: MAJ, prog: [C.I, C.vi, C.IV, C.V], seed: 57 },
  egypt: { bpm: 144, root: 57, scale: PHR, prog: [C.I, C.bII, C.iv, C.I], seed: 41 },
  swamp: { bpm: 126, root: 60, scale: MIN, prog: [C.i, C.VII, C.VI, C.V], seed: 73 },
  city: { bpm: 150, root: 62, scale: MIN, prog: [C.VI, C.VII, C.i, C.i], seed: 91 },
  results: { bpm: 120, root: 65, scale: MAJ, prog: [C.IV, C.V, C.iii, C.vi], seed: 5 },
};
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// 2-bar melodic phrases: notes are scale degrees with start step and length
function phrase(r, lift, from = 0, base = null) {
  const out = base ? base.filter(n => n.st < from) : [];
  let st = from, deg = base && out.length ? out[out.length - 1].deg : 4 + lift;
  while (st < 32) {
    const len = [1, 2, 2, 2, 3, 4][Math.floor(r() * 6)];
    if (r() < 0.14 && st % 4 !== 0) { st += 1; continue; }
    deg += [-2, -1, -1, 0, 1, 1, 2, 3, -3][Math.floor(r() * 9)];
    deg = Math.max(lift, Math.min(9 + lift, deg));
    out.push({ st, len: Math.min(len, 32 - st), deg });
    st += len;
  }
  return out;
}
function makeSong(song) {
  let sd = song.seed;
  const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const A = phrase(r, 0), A2 = phrase(r, 0, 24, A), B = phrase(r, 2), B2 = phrase(r, 2, 16, B);
  const end = A2.filter(n => n.st < 28); end.push({ st: 28, len: 4, deg: 0 });
  // bars 4..15: A A2 | B B2 | A end
  return { parts: [A, A2, B, B2, A, end] };
}

let pulseWaves = null;
function pulse(duty) {
  if (!pulseWaves) pulseWaves = {};
  if (pulseWaves[duty]) return pulseWaves[duty];
  const N = 64, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) re[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
  return (pulseWaves[duty] = ctx.createPeriodicWave(re, im, { disableNormalization: false }));
}
function ensureEcho() {
  if (music.echo) return;
  const inp = ctx.createGain(), dl = ctx.createDelay(1.5), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
  fb.gain.value = 0.38; lp.type = 'lowpass'; lp.frequency.value = 2600; wet.gain.value = 0.55;
  inp.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(musicBus);
  music.echo = { inp, dl };
}
// one synth note at absolute time t
function mnote({ wave = 'square', f, t, a = 0.004, d = 0.2, vol = 0.1, cut = null, cutEnd = null, q = 0.7, vib = 0, det = 0, send = 0, rel = 0.04 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  if (typeof wave === 'number') o.setPeriodicWave(pulse(wave)); else o.type = wave;
  o.frequency.value = f; o.detune.value = det;
  let node = o;
  if (cut) {
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(cut, t);
    if (cutEnd) fl.frequency.exponentialRampToValueAtTime(cutEnd, t + a + d);
    o.connect(fl); node = fl;
  }
  if (vib) {
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + 0.18);
    lfo.connect(lg); lg.connect(o.detune); lfo.start(t); lfo.stop(t + a + d + rel + 0.05);
  }
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.setValueAtTime(vol, t + a + d * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + rel);
  node.connect(g); g.connect(musicBus);
  if (send) { const sg = ctx.createGain(); sg.gain.value = send; g.connect(sg); sg.connect(music.echo.inp); }
  o.start(t); o.stop(t + a + d + rel + 0.05);
}
function mnoise(t, { f = 1500, type = 'bandpass', q = 0.8, d = 0.1, vol = 0.2 }) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(fl); fl.connect(g); g.connect(musicBus);
  s.start(t, Math.random() * 1.5); s.stop(t + d + 0.02);
}
function kick(t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.32);
  mnoise(t, { f: 3000, d: 0.012, vol: 0.12 });
}
function snare(t, vol = 0.24) {
  mnoise(t, { f: 1700, q: 0.6, d: 0.16, vol });
  mnote({ wave: 'triangle', f: 190, t, d: 0.05, vol: vol * 0.6, rel: 0.05 });
}

export function playMusic(name) {
  music.wanted = name;
  if (!ctx) return;
  if (music.playing === name) return;
  stopMusic();
  ensureEcho();
  const song = SONGS[name] || SONGS.menu;
  music.playing = name;
  music.song = song;
  music.pat = makeSong(song);
  music.step = 0;
  music.next = now() + 0.1;
  music.tempo = 1;
  music.echo.dl.delayTime.value = (60 / song.bpm) * 0.75;
  music.timer = setInterval(schedule, 25);
}
export function stopMusic() { if (music.timer) clearInterval(music.timer); music.timer = null; music.playing = null; }
export function musicTempo(m) { music.tempo = m; }

const BASS = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1];
function schedule() {
  if (!ctx || !music.song) return;
  const song = music.song, R = song.root;
  while (music.next < now() + 0.15) {
    const stepDur = 60 / (song.bpm * music.tempo) / 4;
    const t = music.next, gst = music.step;
    const gbar = Math.floor(gst / 16), beat = gst % 16;
    const bar = gbar < 16 ? gbar : 4 + ((gbar - 16) % 12);
    const intro = gbar < 4;
    const ch = song.prog[bar % song.prog.length];
    // pad: soft detuned saws holding the chord
    if (beat === 0) for (const c of ch) for (const dt of [-8, 8]) mnote({ wave: 'sawtooth', f: mtof(R - 12 + c), t, a: 0.25, d: stepDur * 14, vol: 0.026, cut: 1400, det: dt, rel: 0.3 });
    // arpeggio: two notes per step, up through the chord and the octave
    const arp = [ch[0], ch[1], ch[2], ch[0] + 12];
    for (let k = 0; k < 2; k++) {
      const n = R + arp[(beat * 2 + k) % 4];
      mnote({ wave: 0.125, f: mtof(n), t: t + k * stepDur / 2, d: stepDur * 0.35, vol: intro && gbar < 2 ? 0.04 : 0.05, cut: intro ? 900 + gbar * 600 + beat * 40 : 3200, send: 0.35, rel: 0.03 });
    }
    // bass: octave bounce
    if (gbar >= 2 && BASS[beat]) {
      const n = R - 24 + ch[0] + (beat % 2 ? 12 : 0);
      mnote({ wave: 0.25, f: mtof(n), t, d: stepDur * 0.7, vol: 0.16, cut: 1800, cutEnd: 280, q: 2, rel: 0.03 });
    }
    // drums
    if (gbar >= 2) {
      if (beat % 4 === 0) kick(t);
      if (!intro && (beat === 4 || beat === 12)) snare(t);
      if (bar === 15 && beat >= 12) snare(t, 0.12 + (beat - 12) * 0.04);
      if (beat % 4 === 2) mnoise(t, { type: 'highpass', f: 7000, d: 0.09, vol: 0.07 });
      else mnoise(t, { type: 'highpass', f: 9000, d: 0.025, vol: 0.035 });
    }
    // lead melody with vibrato and echo
    if (!intro) {
      const part = music.pat.parts[Math.floor((bar - 4) / 2)], st = ((bar - 4) % 2) * 16 + beat;
      for (const nt of part) if (nt.st === st) {
        const sc = song.scale, o = Math.floor(nt.deg / sc.length);
        let m = R + 12 + sc[((nt.deg % sc.length) + sc.length) % sc.length] + o * 12;
        if (st % 4 === 0) { // land on a chord tone on the beat
          let best = m, bd = 99;
          for (const c of ch) for (const oc of [-12, 0, 12, 24]) { const cm = R + c + oc; if (Math.abs(cm - m) < bd) { bd = Math.abs(cm - m); best = cm; } }
          if (bd <= 2) m = best;
        }
        const d = nt.len * stepDur * 0.92;
        mnote({ wave: 0.5, f: mtof(m), t, a: 0.006, d, vol: 0.085, cut: 3600, vib: nt.len >= 3 ? 22 : 0, send: 0.45, rel: 0.06 });
        mnote({ wave: 'sawtooth', f: mtof(m), t, a: 0.006, d, vol: 0.035, cut: 2800, det: 9, vib: nt.len >= 3 ? 22 : 0, rel: 0.06 });
      }
    }
    music.step++;
    music.next += stepDur;
  }
}
