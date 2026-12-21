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
  musicBus.gain.value = settings.music * 0.5 * (on ? 0.3 : 1);
  if (on && engine.on) for (const e of [engine.me.g, engine.other.g, engine.skid.g]) { e.gain.cancelScheduledValues(0); e.gain.value = 0; }
}

export function setVolumes(s) { settings = { ...settings, ...s }; applyVolumes(); }
function applyVolumes() {
  if (!ctx) return;
  master.gain.value = settings.master;
  musicBus.gain.value = settings.music * 0.5;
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

// ---------- engine hum for the player + nearest rival ----------
export function engineStart() {
  if (!ctx || engine.on) return;
  const mk = (vol) => {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; o2.detune.value = -1200 + 7;
    fl.type = 'lowpass'; fl.frequency.value = 500; fl.Q.value = 3;
    o1.connect(fl); o2.connect(fl); fl.connect(g); g.connect(sfxBus);
    g.gain.value = 0;
    o1.start(); o2.start();
    return { o1, o2, fl, g, vol };
  };
  engine.me = mk(0.09);
  engine.other = mk(0.05);
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 2500; fl.Q.value = 1.5;
  const g = ctx.createGain(); g.gain.value = 0;
  s.connect(fl); fl.connect(g); g.connect(sfxBus); s.start();
  engine.skid = { s, fl, g };
  engine.on = true;
}
export function engineStop() {
  if (!engine.on) return;
  for (const e of [engine.me, engine.other]) { e.o1.stop(); e.o2.stop(); e.g.disconnect(); }
  engine.skid.s.stop(); engine.skid.g.disconnect();
  engine.on = false;
}
export function engineUpdate(speed, boost, offroad, drift, dlvl, otherSpeed, otherDist) {
  if (!engine.on) return;
  const t = now();
  const f = 55 + speed * 5.2 + (boost ? 40 : 0);
  const e = engine.me;
  e.o1.frequency.setTargetAtTime(f, t, 0.05); e.o2.frequency.setTargetAtTime(f * 1.01, t, 0.05);
  e.fl.frequency.setTargetAtTime(400 + speed * 40 + (boost ? 900 : 0), t, 0.08);
  e.g.gain.setTargetAtTime(e.vol * (0.55 + Math.min(1, speed / 25) * 0.6), t, 0.08);
  const o = engine.other;
  const near = Math.max(0, 1 - otherDist / 30);
  o.o1.frequency.setTargetAtTime(60 + otherSpeed * 5.5, t, 0.1); o.o2.frequency.setTargetAtTime((60 + otherSpeed * 5.5) * 1.5, t, 0.1);
  o.fl.frequency.setTargetAtTime(500 + otherSpeed * 30, t, 0.1);
  o.g.gain.setTargetAtTime(o.vol * near, t, 0.1);
  const sk = engine.skid;
  sk.g.gain.setTargetAtTime(drift ? 0.06 + dlvl * 0.02 : offroad && speed > 5 ? 0.04 : 0, t, 0.05);
  sk.fl.frequency.setTargetAtTime(drift ? 1800 + dlvl * 700 : 500, t, 0.1);
}

// ---------- music: a tiny step sequencer with a song per track ----------
const SONGS = {
  menu: { bpm: 118, root: 60, scale: [0, 2, 4, 7, 9], prog: [0, 5, 3, 4], lead: 'triangle', bass: 'square', swing: 0.08, seed: 3 },
  farm: { bpm: 136, root: 62, scale: [0, 2, 4, 7, 9], prog: [0, 3, 4, 0, 5, 3, 4, 4], lead: 'square', bass: 'triangle', swing: 0.12, seed: 11 },
  snow: { bpm: 128, root: 64, scale: [0, 2, 3, 5, 7, 10], prog: [0, 5, 3, 6, 0, 5, 6, 4], lead: 'triangle', bass: 'square', swing: 0, seed: 23 },
  beach: { bpm: 124, root: 65, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 4, 5, 3, 0, 4, 3, 4], lead: 'triangle', bass: 'square', swing: 0.18, seed: 57 },
  canyon: { bpm: 140, root: 60, scale: [0, 3, 5, 6, 7, 10], prog: [0, 0, 3, 4, 0, 5, 4, 0], lead: 'square', bass: 'triangle', swing: 0.22, seed: 73 },
  lava: { bpm: 150, root: 57, scale: [0, 1, 4, 5, 7, 8, 10], prog: [0, 0, 5, 4, 0, 0, 6, 4], lead: 'sawtooth', bass: 'sawtooth', swing: 0, seed: 41 },
  results: { bpm: 104, root: 65, scale: [0, 2, 4, 7, 9], prog: [0, 4, 5, 3], lead: 'triangle', bass: 'triangle', swing: 0.1, seed: 5 },
};
const CHORD = { 0: [0, 4, 7], 3: [5, 9, 12], 4: [7, 11, 14], 5: [9, 12, 16], 6: [10, 14, 17] };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function makePattern(song) {
  let s = song.seed;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const motif = [];
  for (let i = 0; i < 16; i++) motif.push(r() < 0.62 ? Math.floor(r() * song.scale.length) + (r() < 0.25 ? song.scale.length : 0) : -1);
  const motif2 = motif.map((n, i) => (i > 7 && r() < 0.5 ? (r() < 0.6 ? Math.floor(r() * song.scale.length) : -1) : n));
  return { motif, motif2 };
}

export function playMusic(name) {
  music.wanted = name;
  if (!ctx) return;
  if (music.playing === name) return;
  stopMusic();
  const song = SONGS[name] || SONGS.menu;
  music.playing = name;
  music.song = song;
  music.pat = makePattern(song);
  music.step = 0;
  music.next = now() + 0.1;
  music.tempo = 1;
  music.timer = setInterval(schedule, 25);
}
export function stopMusic() { if (music.timer) clearInterval(music.timer); music.timer = null; music.playing = null; }
export function musicTempo(m) { music.tempo = m; }

function schedule() {
  if (!ctx || !music.song) return;
  const song = music.song;
  const stepDur = 60 / (song.bpm * music.tempo) / 4;
  while (music.next < now() + 0.15) {
    const st = music.step, t = music.next;
    const bar = Math.floor(st / 16), beat = st % 16;
    const chordRoot = song.prog[bar % song.prog.length];
    const ch = CHORD[chordRoot] || CHORD[0];
    const off = t - now();
    const swing = beat % 2 ? song.swing * stepDur : 0;
    // drums
    if (beat % 4 === 0) { tone({ type: 'sine', f: 150, f2: 40, t: off, d: 0.18, vol: 0.5, bus: musicBus }); }
    if (beat === 4 || beat === 12) noise({ type: 'bandpass', f: 1800, t: off, d: 0.12, vol: 0.3, q: 0.8, bus: musicBus });
    if (beat % 2 === 0 || music.playing === 'lava') noise({ type: 'highpass', f: 7000, t: off + swing, d: 0.03, vol: 0.12, bus: musicBus });
    // bass
    if (beat % 4 === 0 || beat % 4 === 3 && beat > 8) {
      const n = song.root - 24 + ch[0] + (beat % 8 === 6 ? 7 : 0);
      tone({ type: song.bass, f: mtof(n), t: off, d: stepDur * 1.6, vol: 0.22, filter: 700, bus: musicBus });
    }
    // chord stabs
    if (beat === 2 || beat === 10) ch.forEach(c => tone({ type: 'triangle', f: mtof(song.root - 12 + c), t: off + swing, d: stepDur * 1.2, vol: 0.05, bus: musicBus }));
    // lead
    const motif = bar % 2 ? music.pat.motif2 : music.pat.motif;
    const deg = motif[beat];
    if (deg >= 0 && bar % 8 !== 7) {
      const sc = song.scale, oct = Math.floor(deg / sc.length);
      const n = song.root + sc[deg % sc.length] + oct * 12 + (chordRoot >= 5 ? -3 : chordRoot === 4 ? 2 : 0);
      tone({ type: song.lead, f: mtof(n), t: off + swing, d: stepDur * 0.9, vol: 0.075, filter: song.lead === 'sawtooth' ? 2200 : 4000, bus: musicBus });
    }
    music.step++;
    music.next += stepDur;
  }
}
