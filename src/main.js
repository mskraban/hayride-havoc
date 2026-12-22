// Hayride Havoc: screens, main loop and the glue between simulation, graphics, sound and input.
import { createRace, step, DT, results } from './sim/race.js';
import { TRACKS, trackById } from './sim/tracks.js';
import { CHARACTERS, charById } from './sim/characters.js';
import { getTrack } from './sim/track.js';
import { loopDelta, pointAt } from './sim/path.js';
import { View } from './render/view.js';
import * as audio from './audio.js';
import { initInput, readCommand, clearInput, isTouchDevice, lastDevice } from './input.js';
import * as storage from './storage.js';
import { ICONS, ITEM_INFO, fmtTime, ordinal, initTooltips } from './ui.js';
import { initAi } from './sim/ai.js';
import { Host, Guest, netAvailable, cleanCode, packCmd, unpackCmd, MAX_PLAYERS, inFrame, BLOCKED } from './net.js';

const $ = id => document.getElementById(id);
const data = storage.load();
const S = data.settings;
const params = new URLSearchParams(location.search);
const AUTOPILOT = params.has('autopilot');
const sfx = audio.sfx;

const resolveQuality = () => (S.quality === 'auto' ? (isTouchDevice() ? 'medium' : 'high') : S.quality);
let quality = resolveQuality();

const G = {
  screen: 'loading', R: null, menuR: null, P: 0,
  char: charById(data.lastChar).id, track: trackById(data.lastTrack).id,
  paused: false, acc: 0, last: 0, resultsAt: 0, shown: false,
  tips: {}, lastPlace: 0, rollIcon: 0, rollT: 0, fps: { n: 0, t: 0, value: 60, slow: 0 }, shortcutSeen: -1, modalStack: [],
};
window.__hh = { G, S, get view() { return view; }, tick: ts => tick(ts ?? performance.now()) };

const view = new View($('game'), { get quality() { return quality; }, get shake() { return S.shake; } });
addEventListener('resize', () => { view.resize(); drawMinimapBase(); });

// ---------- screens ----------
const MAIN = ['loading', 'menu', 'setup', 'online', 'hud', 'touch', 'results'];
function setScreen(name) {
  G.screen = name;
  const visible = { loading: ['loading'], menu: ['menu'], setup: ['setup'], online: ['online'], race: ['hud', 'touch'], results: ['hud', 'results'] }[name];
  for (const id of MAIN) $(id).classList.toggle('show', visible.includes(id));
  document.body.classList.toggle('racing', name === 'race');
  updateTouchUi();
  $('tooltip').classList.remove('show');
}
function openModal(id) { $(id).classList.add('show'); G.modalStack.push(id); }
function closeModal(id) { $(id).classList.remove('show'); G.modalStack = G.modalStack.filter(m => m !== id); }

function updateTouchUi() {
  const on = S.touch === 'on' || (S.touch === 'auto' && (isTouchDevice() || lastDevice === 'touch'));
  document.body.classList.toggle('touchUi', on);
  $('touch').classList.toggle('show', on && G.screen === 'race');
  document.body.classList.toggle('manualGas', !S.autoGas);
}

function applySettings() {
  document.documentElement.style.setProperty('--ui', S.ui);
  audio.setVolumes({ master: S.muted ? 0 : S.master, music: S.music, sfx: S.sfx });
  syncSound();
  $('fps').style.display = S.fps ? 'block' : 'none';
  updateTouchUi();
}

// ---------- menu showroom ----------
function showroom() {
  G.menuR = createRace({ trackId: G.track, humans: [{ char: G.char }], seed: 1 });
  view.mode = 'menu';
  view.playerIdx = G.menuR.karts.findIndex(k => k.human);
  view.load(G.track, G.menuR.karts.map(k => k.char), quality);
}

function goMenu() {
  closeAll();
  leaveOnline();
  audio.engineStop();
  audio.playMusic('menu');
  G.R = null;
  showroom();
  const best = Object.values(data.best).filter(b => b.place === 1).length;
  $('menuStats').textContent = data.races ? `${data.races} races · ${data.wins} wins · ${best}/${TRACKS.length} tracks won` : '';
  setScreen('menu');
}

function closeAll() { for (const id of [...G.modalStack]) closeModal(id); G.paused = false; }

// ---------- setup screen ----------
const STAT_NAMES = { speed: 'Top speed', accel: 'Acceleration', handling: 'Handling', weight: 'Weight' };
function buildSetup() {
  $('charGrid').innerHTML = CHARACTERS.map(c => `
    <button class="card" data-char="${c.id}" data-tip="${c.name} the ${c.species}: ${c.tag}">
      <div class="face" style="background:${c.fur};box-shadow: inset 0 -.55rem 0 ${c.kart}">${c.name[0]}</div>
      <div class="nm">${c.name}</div><div class="sp">${c.species}</div>
    </button>`).join('');
  $('charGrid').querySelectorAll('[data-char]').forEach(b => b.addEventListener('click', () => { G.char = b.dataset.char; data.lastChar = G.char; storage.save(); refreshSetup(); showroom(); }));
  refreshSetup();
}
function refreshSetup() {
  $('charGrid').querySelectorAll('[data-char]').forEach(b => b.classList.toggle('sel', b.dataset.char === G.char));
  const c = charById(G.char);
  const pct = v => Math.round(Math.max(0.08, Math.min(1, (v - 0.82) / 0.45)) * 100);
  $('charInfo').innerHTML = `<div class="tag">${c.name} the ${c.species}: ${c.tag}</div>` +
    Object.entries(STAT_NAMES).map(([k, n]) => `<div class="stat"><span>${n}</span><div class="bar"><i style="width:${pct(c.stats[k])}%"></i></div></div>`).join('');
  $('trackGrid').innerHTML = TRACKS.map(t => {
    const b = data.best[t.id] || {};
    const rec = b.lap ? `Best lap ${fmtTime(b.lap)}${b.place ? ' · best ' + ordinal(b.place) : ''}` : 'Not raced yet';
    return `<button class="card trackCard ${t.theme} ${t.id === G.track ? 'sel' : ''}" data-track="${t.id}" data-tip="${t.blurb} Shortcut: ${t.shortcut.label}.">
      <div class="tn">${t.name}</div><p>${t.blurb}</p><span class="rec">${rec}</span></button>`;
  }).join('');
  $('trackGrid').querySelectorAll('[data-track]').forEach(b => b.addEventListener('click', () => {
    if (G.track === b.dataset.track) return;
    G.track = b.dataset.track; data.lastTrack = G.track; storage.save(); refreshSetup(); withLoading(showroom);
  }));
  segSet('segDiff', S.difficulty); segSet('segLaps', String(S.laps));
}
function segSet(id, v) { $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(v))); }
function bindSeg(id, fn) { $(id).querySelectorAll('button').forEach(b => b.addEventListener('click', () => { fn(b.dataset.v); segSet(id, b.dataset.v); })); }

function withLoading(fn) {
  $('loadMsg').textContent = 'Building the track…';
  $('loading').classList.add('show');
  let ran = false;
  const go = () => { if (ran) return; ran = true; fn(); $('loading').classList.remove('show'); };
  requestAnimationFrame(() => setTimeout(go, 30));
  setTimeout(go, 400); // background tabs get no animation frames
}

// ---------- race ----------
function startRace() {
  if (G.net) { if (G.net.role === 'host') hostStart(); return; }
  beginRace({ trackId: G.track, humans: [{ char: G.char, name: 'You' }], difficulty: S.difficulty, laps: +S.laps, seed: (Date.now() & 0x7fffffff) }, 0);
}
// Build a race and switch to it. me = which human (0 = first) this player is.
function beginRace(opts, me, after) {
  closeAll();
  withLoading(() => {
    G.track = opts.trackId;
    G.R = createRace(opts);
    G.P = G.R.karts.findIndex(k => k.hid === me);
    if (AUTOPILOT) G.R.karts[G.P].ai = true;
    view.mode = 'race';
    view.playerIdx = G.P;
    view.load(G.track, G.R.karts.map(k => k.char), quality);
    view.setNames(G.R.karts.map(k => (k.human && k.idx !== G.P ? k.name : null)));
    G.acc = 0; G.shown = false; G.resultsAt = 0; G.tips = {}; G.lastPlace = 0; G.shortcutSeen = -1;
    G.bestLapSaved = (data.best[G.track] || {}).lap || 0;
    $('hudBest').textContent = G.bestLapSaved ? 'Best ' + fmtTime(G.bestLapSaved) : '';
    $('wrongWay').classList.remove('show');
    drawMinimapBase();
    audio.playMusic(trackById(G.track).theme);
    audio.musicTempo(1);
    audio.engineStart();
    clearInput();
    setScreen('race');
    if (params.has('warp')) warpRace(+params.get('warp') || 10);
    after?.();
  });
}

// Test/screenshot helper (?warp=12): run the race forward this many seconds.
function warpRace(sec) {
  const R = G.R;
  for (let i = 0; i < sec / DT; i++) { view.beforeStep(R); step(R, []); R.events.length = 0; }
  for (let j = 0; j < 90; j++) view.update(R, 1, 1 / 60);
}

function togglePause() {
  if (G.modalStack.includes('settings') || G.modalStack.includes('help')) { closeModal(G.modalStack[G.modalStack.length - 1]); return; }
  if (G.screen !== 'race') return;
  $('btnRestart').hidden = !!G.net;
  $('btnQuit').textContent = G.net ? 'Leave the online race' : 'Quit to menu';
  if (G.net) {
    if (G.modalStack.includes('pause')) closeModal('pause');
    else { openModal('pause'); clearInput(); }
    return;
  }
  if (G.paused) { closeModal('pause'); G.paused = false; audio.duck(false); }
  else { G.paused = true; openModal('pause'); clearInput(); audio.duck(true); }
}

const near = (R, e, d = 38) => {
  const p = R.karts[G.P];
  let x = e.x, z = e.z;
  if (e.k !== undefined) { x = R.karts[e.k].x; z = R.karts[e.k].z; }
  return x === undefined || Math.hypot(x - p.x, z - p.z) < d;
};

function handleEvents(R) {
  const P = G.P;
  for (const e of R.events) {
    view.event(e, R);
    const isP = e.k === P;
    const k = e.k !== undefined ? R.karts[e.k] : null;
    switch (e.t) {
      case 'count': sfx.count(); bigMsg(String(e.n)); break;
      case 'go': sfx.go(); bigMsg('GO!'); tip('drive', 0.5); break;
      case 'startBoost': if (isP) { sfx.boost(); toast('Rocket start!'); } break;
      case 'stall': if (isP) { sfx.stall(); toast('Stalled! Too early'); } break;
      case 'hop': if (isP) sfx.hop(); break;
      case 'driftLvl': if (isP) sfx.driftLvl(e.lvl); break;
      case 'miniTurbo': if (isP) { sfx.mini(e.lvl); toast(['', 'Turbo!', 'Super turbo!', 'Ultra turbo!'][e.lvl]); G.tips.drifted = true; } break;
      case 'box': if (near(R, e, 30)) sfx.box(); break;
      case 'gotItem': if (isP) { sfx.gotItem(); tip('item', 0.3); } break;
      case 'throw': if (near(R, e)) sfx.throw(); break;
      case 'drop': if (near(R, e)) sfx.drop(); break;
      case 'pepper': if (near(R, e)) sfx.boost(); if (isP) toast('Hot pepper!'); break;
      case 'shield': if (near(R, e)) sfx.shield(); break;
      case 'shieldPop': if (near(R, e)) sfx.shieldPop(); if (isP) toast('Bubble saved you!'); else if (e.by === P) toast('Blocked by a bubble'); break;
      case 'hit':
        if (near(R, e)) { if (e.kind === 'pie') sfx.splat(); sfx.hit(); }
        if (isP) {
          if (e.kind === 'pie') { const s = $('splat'); s.classList.remove('show'); void s.offsetWidth; s.classList.add('show'); toast('Splat!'); }
          else toast('Pffffrt!');
        } else if (e.by === P) toast(`Got ${k.name}!`);
        break;
      case 'whoopee': if (near(R, e)) sfx.whoopee(); break;
      case 'splatWall': if (near(R, e, 25)) sfx.splat(); break;
      case 'pop': if (near(R, e, 25)) sfx.pop(); break;
      case 'wall': if (isP) sfx.wall(e.power); break;
      case 'bump': if (isP || e.k2 === P) sfx.bump(e.power); break;
      case 'land': if (isP) sfx.land(e.power); break;
      case 'trick': if (isP) { sfx.trick(); toast('Trick!'); } break;
      case 'trickBoost': if (isP) { sfx.boost(); toast('Trick boost!'); } break;
      case 'cleanLand': if (isP) { sfx.pad(); toast('Nice landing!'); } break;
      case 'pad': if (isP) sfx.pad(); break;
      case 'fall': if (isP) { sfx.fall(); toast({ farm: 'Splosh!', snow: 'Brrrr!', beach: 'Splash!', egypt: 'Glug glug!', swamp: 'Gator bait!', city: 'Man overboard!' }[trackById(R.trackId).theme] || 'Splash!'); } break;
      case 'respawn': if (isP) sfx.respawn(); break;
      case 'lap':
        if (isP) {
          if (e.final) { sfx.finalLap(); bigMsg('Final lap!'); audio.musicTempo(1.08); }
          else { sfx.lap(); toast(`Lap ${e.lap}`); }
        }
        break;
      case 'finish':
        if (isP) {
          sfx.finish(e.place <= 3);
          bigMsg(ordinal(e.place) + '!');
          G.resultsAt = R.time + 2.6;
          audio.engineStop();
          const rec = storage.recordRace(R.trackId, R.laps, e.place, k.finishTime, k.bestLap);
          data.tutorialDone = true; storage.save();
          G.records = rec;
        }
        break;
      case 'raceOver': if (!G.resultsAt) G.resultsAt = R.time; break;
    }
  }
  R.events.length = 0;
}

let bigT = null;
function bigMsg(text) {
  const el = $('bigMsg');
  el.textContent = text;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  clearTimeout(bigT); bigT = setTimeout(() => el.classList.remove('pop'), 950);
}
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
}

// guided first steps
const TIPS = {
  drive: { keyboard: 'Hold ↑ or W to drive. Steer with ← → or A D.', touch: 'Your kart drives by itself. Steer with ◀ ▶.', gamepad: 'Hold A or RT to drive. Steer with the left stick.' },
  drift: { keyboard: 'Hold SPACE while turning to drift. Let go for a turbo!', touch: 'Hold Drift while steering into a turn. Let go for a turbo!', gamepad: 'Hold RB while turning to drift. Let go for a turbo!' },
  item: { keyboard: 'Got an item! Press E to use it.', touch: 'Got an item! Tap the Item button to use it.', gamepad: 'Got an item! Press LB to use it.' },
  jump: { keyboard: 'Jump ahead! Tap SPACE in the air for a trick boost.', touch: 'Jump ahead! Tap Drift in the air for a trick boost.', gamepad: 'Jump ahead! Tap RB in the air for a trick boost.' },
  shortcut: { keyboard: 'Psst… there is a shortcut coming up on the SIDE.' },
};
let coachT = null;
function tip(name, delay = 0, extra = '') {
  if (!S.tips || data.races >= 3 || G.tips[name]) return;
  G.tips[name] = true;
  const dev = lastDevice === 'touch' || document.body.classList.contains('touchUi') ? 'touch' : lastDevice;
  let text = (TIPS[name][dev] || TIPS[name].keyboard).replace('SIDE', extra);
  setTimeout(() => {
    const el = $('coach'); el.textContent = text; el.classList.add('show');
    clearTimeout(coachT); coachT = setTimeout(() => el.classList.remove('show'), 4800);
  }, delay * 1000);
}

function raceTips(R) {
  if (!S.tips || data.races >= 3 || R.phase !== 'racing') return;
  const k = R.karts[G.P], T = getTrack(trackById(R.trackId));
  if (R.time > 7 && !G.tips.drifted) tip('drift');
  for (const r of T.ramps) {
    if (r.path !== T.main) continue;
    const d = loopDelta(r.s0, k.prog, T.L);
    if (d > 0 && d < 70 && R.time > 3) tip('jump');
  }
  if (T.shortcut && k.lapMax >= 1) {
    const d = loopDelta(T.shortcut.fromS, k.prog, T.L);
    if (d > 0 && d < 110) {
      const a = pointAt(T.main, T.shortcut.fromS), b = pointAt(T.shortcut, 40);
      const side = (b.x - a.x) * -a.tz + (b.z - a.z) * a.tx > 0 ? 'right' : 'left';
      tip('shortcut', 0, side);
    }
  }
}

// ---------- HUD ----------
let mini = null;
function drawMinimapBase() {
  const T = getTrack(trackById(G.track));
  const cv = $('minimap'), dpr = Math.min(2, devicePixelRatio || 1);
  const size = Math.round(cv.clientWidth * dpr) || 200;
  cv.width = cv.height = size;
  const xs = [...T.main.x], zs = [...T.main.z];
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const sc = (size * 0.84) / Math.max(maxX - minX, maxZ - minZ);
  const ox = size / 2 - ((minX + maxX) / 2) * sc, oz = size / 2 - ((minZ + maxZ) / 2) * sc;
  // mirror x so the map matches the view from above (x to the left when facing +z)
  const tx = x => size - (ox + x * sc), tz = z => size - (oz + z * sc);
  const base = document.createElement('canvas'); base.width = base.height = size;
  const g = base.getContext('2d');
  const path = (P, closed) => { g.beginPath(); for (let i = 0; i < P.n; i++) { const X = tx(P.x[i]), Z = tz(P.z[i]); i ? g.lineTo(X, Z) : g.moveTo(X, Z); } if (closed) g.closePath(); };
  g.lineJoin = 'round'; g.lineCap = 'round';
  path(T.main, true); g.strokeStyle = '#2a1840'; g.lineWidth = size * 0.075; g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = size * 0.045; g.stroke();
  if (T.shortcut) { path(T.shortcut, false); g.strokeStyle = '#2a1840'; g.lineWidth = size * 0.045; g.stroke(); g.setLineDash([size * 0.02, size * 0.02]); g.strokeStyle = '#ffd23f'; g.lineWidth = size * 0.022; g.stroke(); g.setLineDash([]); }
  const s0 = pointAt(T.main, 0);
  g.fillStyle = '#ff4fa3'; g.fillRect(tx(s0.x) - size * 0.03, tz(s0.z) - size * 0.03, size * 0.06, size * 0.06);
  mini = { base, tx, tz, size };
}
function drawMinimap(R) {
  if (!mini) return;
  const cv = $('minimap'), g = cv.getContext('2d');
  g.clearRect(0, 0, mini.size, mini.size);
  g.drawImage(mini.base, 0, 0);
  const order = R.karts.slice().sort((a, b) => (a.human ? 1 : 0) - (b.human ? 1 : 0));
  for (const k of order) {
    const r = mini.size * (k.human ? 0.05 : 0.034);
    g.beginPath(); g.arc(mini.tx(k.x), mini.tz(k.z), r, 0, Math.PI * 2);
    g.fillStyle = charById(k.char).kart; g.fill();
    g.lineWidth = mini.size * (k.human ? 0.02 : 0.012); g.strokeStyle = k.human ? '#fff' : '#2a1840'; g.stroke();
  }
}

const DRIFT_BAR = ['#bfc6d6', '#45c2ff', '#ff9a1f', '#d45cff'];
function updateHud(R, dt) {
  const k = R.karts[G.P];
  if (k.place !== G.lastPlace) {
    const el = $('hudPlace');
    el.innerHTML = `${k.place}<sup>${ordinal(k.place).slice(-2)}</sup>`;
    if (G.lastPlace) { el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 160); }
    G.lastPlace = k.place;
  }
  $('hudLap').textContent = `Lap ${Math.min(R.laps, k.lapMax + 1)}/${R.laps}`;
  $('hudTime').textContent = fmtTime(k.finished ? k.finishTime : R.time) || '0:00.00';
  $('hudLapTime').textContent = 'Lap ' + (R.phase === 'countdown' ? '0:00.00' : fmtTime(k.finished ? k.lapTimes[k.lapTimes.length - 1] : R.time - k.lapStart));
  $('hudSpeed').textContent = Math.round(k.speed * 3.6);
  const bar = $('hudDrift');
  bar.style.width = (k.drift ? Math.min(100, (k.charge / 3.2) * 100) : 0) + '%';
  bar.style.background = DRIFT_BAR[k.dlvl];
  const slot = $('hudItem'), icon = $('hudItemIcon');
  if (k.roll > 0) {
    G.rollT -= dt;
    if (G.rollT <= 0) { G.rollT = 0.09; G.rollIcon = (G.rollIcon + 1) % 4; icon.innerHTML = ICONS[['pie', 'cushion', 'pepper', 'shield'][G.rollIcon]]; sfx.roll(); }
    slot.className = 'itemSlot rolling';
  } else if (k.item) {
    if (slot.dataset.item !== k.item) icon.innerHTML = ICONS[k.item];
    slot.className = 'itemSlot has';
  } else { icon.innerHTML = ''; slot.className = 'itemSlot'; }
  slot.dataset.item = k.roll > 0 ? '' : k.item || '';
  $('wrongWay').classList.toggle('show', k.wrongT > 1.3 && !k.finished);
  drawMinimap(R);
  raceTips(R);
  const near = R.karts.reduce((best, o) => { if (o === k) return best; const d = Math.hypot(o.x - k.x, o.z - k.z); return d < best.d ? { d, o } : best; }, { d: 1e9, o: null });
  if (!k.finished) audio.engineUpdate(k.speed, k.boost > 0, k.offroad, !!k.drift, k.dlvl, near.o ? near.o.speed : 0, near.d);
}

// ---------- results ----------
function showResults() {
  G.shown = true;
  const R = G.R;
  const res = results(R);
  const me = res.find(r => r.idx === G.P);
  $('resTitle').textContent = me.place === 1 ? 'You win!' : me.place <= 3 ? `${ordinal(me.place)} place!` : `${ordinal(me.place)} place`;
  const hasAi = R.karts.some(k => !k.human);
  $('resSub').textContent = `${trackById(R.trackId).name} · ${R.laps} lap${R.laps > 1 ? 's' : ''}${hasAi ? ` · ${R.difficulty} rivals` : ''}`;
  const rec = G.records || {};
  const badges = [];
  if (me.place === 1) badges.push('Winner!');
  if (rec.lap) badges.push('New best lap!');
  if (rec.race && R.laps === 3) badges.push('New record time!');
  $('resBadges').innerHTML = badges.map(b => `<span class="badge">${b}</span>`).join('');
  resultsTable(res);
  const online = !!G.net;
  $('btnAgain').hidden = online; $('btnNext').hidden = online;
  $('btnResMenu').textContent = online ? (G.net.role === 'host' ? 'Back to the lobby' : 'Leave the room') : 'Change racer or track';
  if (online) $('resSub').textContent += G.net.role === 'host' ? ' · online' : ' · online · the host picks the next race';
  audio.playMusic('results');
  setScreen('results');
}

function resultsTable(res = results(G.R)) {
  const html = res.map(r => {
    const c = charById(r.char);
    const who = r.idx === G.P ? 'You (' + c.name + ')' : r.human ? `${r.name} (${c.name})` : c.name;
    const time = r.est ? (G.net && G.R.phase !== 'done' ? 'racing…' : '≈ ' + fmtTime(r.time)) : fmtTime(r.time);
    return `<tr class="${r.idx === G.P ? 'me' : r.human ? 'human' : ''}"><td>${r.place}</td><td><span class="dot" style="background:${c.kart}"></span>${who}</td><td>${time}</td><td>${r.bestLap ? fmtTime(r.bestLap) : '–'}</td></tr>`;
  }).join('');
  if ($('resBody').innerHTML !== html) $('resBody').innerHTML = html;
}

// ---------- quick sound control (top right, on every screen) ----------
function syncSound() {
  const b = $('btnSnd'); if (!b) return;
  const quiet = S.muted || S.master === 0;
  b.textContent = quiet ? '🔇' : S.music + S.sfx < 0.6 ? '🔉' : '🔊';
  b.setAttribute('aria-label', quiet ? 'Sound (muted)' : 'Sound');
  $('btnMute').textContent = S.muted ? 'Unmute' : 'Mute all';
  for (const [id, k] of [['qMusic', 'music'], ['qSfx', 'sfx'], ['setMusic', 'music'], ['setSfx', 'sfx'], ['setMaster', 'master']]) if (+$(id).value !== S[k]) $(id).value = S[k];
}
function toggleMute() { S.muted = !S.muted; applySettings(); storage.save(); }
function bindSound() {
  const pop = $('sndPop'), btn = $('btnSnd');
  const show = v => { pop.classList.toggle('show', v); btn.setAttribute('aria-expanded', String(v)); };
  btn.addEventListener('click', e => { e.stopPropagation(); show(!pop.classList.contains('show')); });
  pop.addEventListener('click', e => e.stopPropagation());
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#sndCtl')) show(false); });
  const rng = (id, key) => $(id).addEventListener('input', e => { S[key] = +e.target.value; if (S[key] > 0) S.muted = false; applySettings(); storage.save(); });
  rng('qMusic', 'music'); rng('qSfx', 'sfx');
  $('btnMute').addEventListener('click', toggleMute);
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !/INPUT|TEXTAREA/.test(e.target.tagName)) toggleMute(); });
  syncSound();
}

// ---------- settings ----------
function bindSettings() {
  bindSound();
  const rng = (id, key) => { const el = $(id); el.value = S[key]; el.addEventListener('input', () => { S[key] = +el.value; applySettings(); storage.save(); }); };
  rng('setMaster', 'master'); rng('setMusic', 'music'); rng('setSfx', 'sfx');
  const chk = (id, key, after) => { const el = $(id); el.checked = !!S[key]; el.addEventListener('change', () => { S[key] = el.checked; applySettings(); storage.save(); after?.(); }); };
  chk('setAutoGas', 'autoGas'); chk('setShake', 'shake'); chk('setTips', 'tips'); chk('setFps', 'fps');
  segSet('segUi', String(S.ui)); bindSeg('segUi', v => { S.ui = +v; applySettings(); storage.save(); setTimeout(drawMinimapBase, 50); });
  segSet('segTouch', S.touch); bindSeg('segTouch', v => { S.touch = v; applySettings(); storage.save(); });
  segSet('segQuality', S.quality); bindSeg('segQuality', v => {
    S.quality = v; storage.save();
    const q = resolveQuality();
    if (q === quality) return;
    quality = q;
    view.applyQuality();
    withLoading(() => {
      if (G.R && (G.screen === 'race' || G.screen === 'results')) { view.load(G.track, G.R.karts.map(k => k.char), quality); }
      else showroom();
    });
  });
  bindSeg('segDiff', v => { S.difficulty = v; storage.save(); });
  bindSeg('segLaps', v => { S.laps = +v; storage.save(); });
  $('btnResetProgress').addEventListener('click', () => {
    const b = $('btnResetProgress');
    if (b.dataset.confirm) { storage.resetProgress(); b.textContent = 'Best times cleared'; delete b.dataset.confirm; refreshSetup(); }
    else { b.dataset.confirm = '1'; b.textContent = 'Tap again to clear best times'; }
  });
}

function itemsHelp() {
  $('itemsHelp').innerHTML = Object.entries(ITEM_INFO).map(([k, v]) => `<div>${ICONS[k]}<span><b>${v.name}</b>${v.text}</span></div>`).join('');
}

// ---------- buttons ----------
function bindButtons() {
  const on = (id, fn) => $(id).addEventListener('click', () => { sfx.click(); fn(); });
  on('btnPlay', () => { buildSetup(); setScreen('setup'); });
  on('btnHelp', () => openModal('help'));
  on('btnSettings', () => openModal('settings'));
  on('btnSetupBack', () => setScreen('menu'));
  on('btnStart', startRace);
  on('btnPause', togglePause);
  on('btnResume', togglePause);
  on('btnRestart', startRace);
  on('btnPauseHelp', () => openModal('help'));
  on('btnPauseSettings', () => openModal('settings'));
  on('btnQuit', goMenu);
  on('btnAgain', startRace);
  on('btnNext', () => { const i = TRACKS.findIndex(t => t.id === G.track); G.track = TRACKS[(i + 1) % TRACKS.length].id; data.lastTrack = G.track; storage.save(); startRace(); });
  on('btnResMenu', () => {
    if (G.net?.role === 'host') { hostBackToLobby(); return; }
    if (G.net) { goMenu(); return; }
    goMenu(); buildSetup(); setScreen('setup');
  });
  on('btnOnline', openOnline);
  on('btnOnlineBack', goMenu);
  on('btnHost', hostCreate);
  on('btnJoin', () => guestJoin($('joinCode').value));
  on('btnOnlineStart', hostStart);
  on('btnCopyCode', () => { const c = G.net?.code || ''; navigator.clipboard?.writeText(c).then(() => toastMenu('Code copied'), () => toastMenu('Copy did not work: the code is ' + c)); });
  $('joinCode').addEventListener('input', e => { e.target.value = cleanCode(e.target.value); });
  $('joinCode').addEventListener('keydown', e => { if (e.code === 'Enter') { e.stopPropagation(); guestJoin(e.target.value); } });
  bindSeg('segOnLaps', v => { if (G.net?.role === 'host') { G.net.laps = +v; hostLobby(); } });
  bindSeg('segOnDiff', v => { if (G.net?.role === 'host') { G.net.difficulty = v; hostLobby(); } });
  on('btnSettingsDone', () => closeModal('settings'));
  on('btnHelpDone', () => closeModal('help'));
  document.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && e.target.closest?.('.btn,.card,.seg button') === e.target) sfx.hover(); }, true);
  addEventListener('keydown', e => {
    if (e.code !== 'Enter' || e.repeat) return;
    if (G.modalStack.length) return;
    if (G.screen === 'online') return;
    if (G.screen === 'setup') startRace();
    else if (G.screen === 'menu') $('btnPlay').click();
    else if (G.screen === 'results') startRace();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !G.net && G.screen === 'race' && !G.paused && G.R?.phase !== 'done') togglePause(); });
}

// gamepad in menus: A = main button, B = back
let padPrev = {};
function menuPad() {
  const p = navigator.getGamepads?.()[0];
  if (!p) return;
  const a = p.buttons[0]?.pressed, b = p.buttons[1]?.pressed;
  if (a && !padPrev.a) {
    const top = G.modalStack[G.modalStack.length - 1];
    const scope = top ? $(top) : G.screen === 'results' ? $('results') : $(G.screen);
    scope?.querySelector('.btn.primary')?.click();
  }
  if (b && !padPrev.b) {
    if (G.modalStack.length) closeModal(G.modalStack[G.modalStack.length - 1]);
    else if (G.screen === 'setup') setScreen('menu');
    else if (G.screen === 'online') goMenu();
  }
  padPrev = { a, b };
}

// ---------- main loop ----------
function frame(ts) {
  requestAnimationFrame(frame);
  tick(ts);
}
function tick(ts) {
  let dt = (ts - G.last) / 1000;
  G.last = ts;
  if (!(dt > 0)) dt = 1 / 60;
  dt = Math.min(dt, 0.1);
  // frame rate
  const F = G.fps; F.n++; F.t += dt;
  if (F.t >= 1) {
    F.value = F.n / F.t; F.n = 0; F.t = 0;
    if (S.fps) $('fps').textContent = `${F.value.toFixed(0)} fps · ${quality}`;
    window.__hh.fps = F.value;
    if (G.screen === 'race' && S.quality === 'auto') {
      F.slow = F.value < 38 ? F.slow + 1 : 0;
      if (F.slow >= 4 && quality !== 'low') { quality = quality === 'high' ? 'medium' : 'low'; view.applyQuality(); toast('Graphics lowered for smoother racing'); F.slow = 0; }
    }
  }
  const R = G.R;
  if (R && (G.screen === 'race' || G.screen === 'results') && !G.paused) {
    G.acc += dt;
    let n = 0;
    while (G.acc >= DT && n < 6) {
      const cmds = [];
      const menuOpen = G.modalStack.includes('pause');
      if (G.screen === 'race' && !AUTOPILOT) cmds[G.P] = menuOpen ? NEUTRAL_CMD : window.__hh.cmd ? window.__hh.cmd(G.R, G.P) : readCommand(S.autoGas);
      if (G.net?.role === 'host') hostCmds(cmds);
      else if (G.net?.role === 'guest') guestCmds(cmds);
      view.beforeStep(G.R);
      step(G.R, cmds);
      handleEvents(G.R);
      if (G.net?.role === 'host') hostAfterStep();
      G.acc -= DT; n++;
    }
    if (n >= 6) G.acc = 0;
    const R2 = G.R;
    view.update(R2, G.acc / DT, dt);
    if (G.screen === 'race') updateHud(R2, dt);
    else if (G.net && G.shown && R2.tick % 20 === 0) resultsTable();
    if (!G.shown && G.resultsAt && R2.time >= G.resultsAt) showResults();
    else if (!G.shown && R2.phase === 'done') showResults();
  } else if (R && G.paused) {
    view.update(R, 1, 0);
  } else if (G.menuR) {
    view.update(G.menuR, 1, dt);
  }
  if (G.screen !== 'race') menuPad();
}

// ---------- online play ----------
// The host runs the race and sends its state; guests predict their own kart and correct to it.
const NEUTRAL_CMD = { steer: 0, throttle: 0, brake: 0, drift: false, item: false };
const SNAP_EVERY = 3; // host sends the race 20 times a second

let menuToastT = null;
function toastMenu(text, err = false) {
  const el = $('onStatus');
  el.textContent = text; el.classList.toggle('err', err);
  clearTimeout(menuToastT);
  if (!err) menuToastT = setTimeout(() => { if (el.textContent === text) el.textContent = ''; }, 4000);
}

function openOnline() {
  $('onChoose').hidden = false; $('onLobby').hidden = true;
  $('onStatus').textContent = '';
  if (!netAvailable()) toastMenu(inFrame ? BLOCKED : 'Online play does not work in this browser.', true);
  setScreen('online');
  setTimeout(() => $('joinCode').focus(), 50);
}

function leaveOnline() {
  if (!G.net) return;
  const n = G.net;
  G.net = null;
  n.host?.close(); n.guest?.close();
}

function lobbyState() {
  const n = G.net;
  return { t: 'lobby', code: n.code, players: n.players.map(p => ({ id: p.id, name: p.name, char: p.char })), track: n.track, laps: n.laps, ai: n.ai, difficulty: n.difficulty };
}

function renderLobby(L) {
  const n = G.net;
  if (!n) return;
  const host = n.role === 'host';
  $('onChoose').hidden = true; $('onLobby').hidden = false;
  $('roomCode').textContent = L.code;
  $('playerCount').textContent = `(${L.players.length}/${MAX_PLAYERS})`;
  const bots = Math.min(L.ai, MAX_PLAYERS - L.players.length);
  const open = MAX_PLAYERS - L.players.length - bots;
  $('playerList').innerHTML = L.players.map(p => {
    const c = charById(p.char);
    const mine = p.id === n.myId;
    return `<li class="${mine ? 'me' : ''}"><span class="dot" style="background:${c.kart}"></span><b>${p.name}</b> ${c.name}<small>${p.id === 'host' ? 'host' : ''}${mine ? (p.id === 'host' ? ' · you' : 'you') : ''}</small></li>`;
  }).join('')
    + `<li class="bot"><span class="dot"></span>Bot</li>`.repeat(bots)
    + `<li class="open"><span class="dot"></span>Waiting for a player…</li>`.repeat(open);
  const maxBots = MAX_PLAYERS - L.players.length;
  $('segOnAiBtns').innerHTML = Array.from({ length: MAX_PLAYERS }, (_, i) => `<button data-v="${i}" ${host && i <= maxBots ? '' : 'disabled'}>${i}</button>`).join('');
  $('segOnAiBtns').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { if (!host) return; sfx.click(); n.ai = +b.dataset.v; hostLobby(); }));
  const taken = new Set(L.players.filter(p => p.id !== n.myId).map(p => p.char));
  $('onChars').innerHTML = CHARACTERS.map(c => `
    <button class="card ${c.id === G.char ? 'sel' : ''} ${taken.has(c.id) ? 'taken' : ''}" data-char="${c.id}" data-tip="${c.name} the ${c.species}: ${c.tag}${taken.has(c.id) ? ' (another player has this racer)' : ''}">
      <div class="face" style="background:${c.fur};box-shadow: inset 0 -.55rem 0 ${c.kart}">${c.name[0]}</div>
      <div class="nm">${c.name}</div><div class="sp">${c.species}</div>
    </button>`).join('');
  $('onChars').querySelectorAll('[data-char]').forEach(b => b.addEventListener('click', () => {
    if (taken.has(b.dataset.char)) { toastMenu('Another player already has that racer.'); return; }
    sfx.click();
    G.char = b.dataset.char; data.lastChar = G.char; storage.save();
    if (host) { n.players[0].char = G.char; hostLobby(); } else { n.guest.send({ t: 'char', char: G.char }); }
  }));
  $('segOnTrack').innerHTML = TRACKS.map(t => `<button data-v="${t.id}" ${host ? '' : 'disabled'} data-tip="${t.blurb}">${t.name}</button>`).join('');
  $('segOnTrack').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { if (!host) return; sfx.click(); n.track = b.dataset.v; hostLobby(); }));
  segSet('segOnTrack', L.track); segSet('segOnLaps', L.laps); segSet('segOnAi', bots); segSet('segOnDiff', L.difficulty);
  for (const id of ['segOnLaps', 'segOnDiff']) $(id).querySelectorAll('button').forEach(b => { b.disabled = !host || (id === 'segOnDiff' && !bots); });
  $('segOnDiff').classList.toggle('off', !bots);
  const alone = L.players.length < 2;
  $('btnOnlineStart').hidden = !host;
  $('btnOnlineStart').disabled = alone;
  $('btnOnlineStart').textContent = alone ? 'Waiting for players…' : 'Start race';
  if (!host) toastMenu('Waiting for the host to start the race…');
  else if (alone) toastMenu('Send the room code to your friends. You can start once someone joins.');
  else $('onStatus').textContent = '';
}

// ----- host -----
async function hostCreate() {
  if (!netAvailable()) return;
  leaveOnline();
  toastMenu('Creating a room…');
  const n = G.net = { role: 'host', myId: 'host', players: [{ id: 'host', name: 'Player 1', char: G.char }], track: G.track, laps: +S.laps, ai: 0, difficulty: S.difficulty, racing: false };
  n.host = new Host({
    onJoin: (id, msg) => {
      if (G.net !== n) return;
      if (n.racing) { n.host.send(id, { t: 'busy' }); n.host.kick(id); return; }
      if (n.players.length >= MAX_PLAYERS) { n.host.send(id, { t: 'full' }); n.host.kick(id); return; }
      let num = 1; while (n.players.some(p => p.name === 'Player ' + num)) num++;
      n.players.push({ id, name: 'Player ' + num, char: freeChar(n, id, msg.char) });
      sfx.click();
      hostLobby();
    },
    onLeave: id => {
      if (G.net !== n) return;
      const p = n.players.find(q => q.id === id);
      n.players = n.players.filter(q => q.id !== id);
      if (n.racing && p && G.R) {
        const k = G.R.karts[n.idxOf[id]];
        if (k) { k.ai = true; k.aiS = initAi(G.R, k, 0.8); }
        toast(`${p.name} left`);
      }
      if (G.screen === 'online') hostLobby();
    },
    onMessage: (id, msg) => {
      if (G.net !== n) return;
      const p = n.players.find(q => q.id === id);
      if (!p) return;
      if (msg.t === 'char' && !n.racing) { p.char = freeChar(n, id, msg.char); hostLobby(); }
      else if (msg.t === 'in' && n.racing) {
        const idx = n.idxOf[id];
        if (idx === undefined) return;
        const q = n.queue[idx] || (n.queue[idx] = []);
        q.push(msg);
        while (q.length > 6) { const old = q.shift(); n.ack[idx] = old.q; n.last[idx] = unpackCmd(old.c); }
      }
    },
    onError: text => toastMenu(text, true),
  });
  try {
    n.code = await n.host.open();
  } catch (err) { if (G.net === n) { G.net = null; toastMenu(err.message, true); } return; }
  if (G.net !== n) { n.host.close(); return; }
  hostLobby();
}

// The racer this player asked for, or the first one nobody else has.
function freeChar(n, id, want) {
  const used = new Set(n.players.filter(p => p.id !== id).map(p => p.char));
  const c = charById(want).id;
  if (!used.has(c)) return c;
  return (CHARACTERS.find(x => !used.has(x.id)) || CHARACTERS[0]).id;
}

function hostLobby() {
  const n = G.net;
  if (!n || n.role !== 'host') return;
  const L = lobbyState();
  n.host.broadcast(L);
  if (G.screen === 'online') renderLobby(L);
}

function hostStart() {
  const n = G.net;
  if (!n || n.role !== 'host' || n.racing || n.players.length < 2) return;
  const opts = { trackId: n.track, humans: n.players.map(p => ({ char: p.char, name: p.name })), difficulty: n.difficulty, laps: n.laps, seed: (Date.now() & 0x7fffffff), rivals: Math.min(n.ai, MAX_PLAYERS - n.players.length) };
  n.racing = true; n.queue = {}; n.ack = {}; n.last = {}; n.idxOf = {}; n.steps = 0;
  beginRace(opts, 0, () => {
    n.players.forEach((p, i) => { n.idxOf[p.id] = G.R.karts.findIndex(k => k.hid === i); });
    for (const p of n.players) if (p.id !== 'host') n.host.send(p.id, { t: 'start', opts, you: n.players.indexOf(p) });
  });
}

function hostCmds(cmds) {
  const n = G.net;
  for (const p of n.players) {
    if (p.id === 'host') continue;
    const idx = n.idxOf[p.id];
    const q = n.queue[idx];
    if (q && q.length) { const m = q.shift(); n.ack[idx] = m.q; n.last[idx] = unpackCmd(m.c); }
    cmds[idx] = n.last[idx] || NEUTRAL_CMD;
  }
}

function hostAfterStep() {
  const n = G.net;
  if (++n.steps % SNAP_EVERY) return;
  const c = {};
  for (const [idx, cmd] of Object.entries(n.last)) c[idx] = packCmd(cmd);
  n.host.broadcast({ t: 'snap', s: G.R, a: n.ack, c });
}

function hostBackToLobby() {
  const n = G.net;
  closeAll();
  audio.engineStop();
  audio.playMusic('menu');
  n.racing = false;
  G.R = null;
  showroom();
  n.host.broadcast({ t: 'back' });
  setScreen('online');
  hostLobby();
}

// ----- guest -----
async function guestJoin(raw) {
  const code = cleanCode(raw);
  if (code.length !== 5) { toastMenu('Room codes have 5 letters and numbers.', true); return; }
  if (!netAvailable()) return;
  leaveOnline();
  toastMenu('Joining room ' + code + '…');
  const n = G.net = { role: 'guest', code, myId: null, players: [], seq: 0, pending: [], others: {}, racing: false };
  n.guest = new Guest({
    onMessage: msg => { if (G.net === n) guestMessage(n, msg); },
    onClose: () => {
      if (G.net !== n) return;
      G.net = null;
      const wasRacing = n.racing;
      goMenu();
      $('menuStats').textContent = wasRacing ? 'The connection to the host was lost.' : 'You left the room, or the host closed it.';
    },
    onError: text => toastMenu(text, true),
  });
  try { await n.guest.join(code, { char: G.char }); }
  catch (err) { if (G.net === n) { G.net = null; toastMenu(err.message, true); } return; }
  n.myId = n.guest.peer?.id;
}

function guestMessage(n, msg) {
  switch (msg.t) {
    case 'lobby': {
      n.lobby = msg; n.code = msg.code;
      const me = msg.players.find(p => p.id === n.myId);
      if (me) G.char = me.char;
      if (!n.racing && G.screen === 'online') renderLobby(msg);
      break;
    }
    case 'busy': toastMenu('That race has already started. Ask the host to go back to the lobby, then join again.', true); leaveOnline(); break;
    case 'full': toastMenu('That room is full (8 players).', true); leaveOnline(); break;
    case 'start':
      n.racing = true; n.seq = 0; n.pending = []; n.others = {}; n.snap = null; n.ready = false;
      beginRace(msg.opts, msg.you, () => { n.ready = true; if (n.snap) guestApply(n, n.snap); });
      break;
    case 'snap':
      if (!n.racing) return;
      if (!n.ready) { n.snap = msg; return; }
      guestApply(n, msg);
      break;
    case 'back':
      n.racing = false;
      closeAll(); audio.engineStop(); audio.playMusic('menu'); G.R = null; showroom();
      setScreen('online');
      if (n.lobby) renderLobby(n.lobby);
      break;
  }
}

function guestCmds(cmds) {
  const n = G.net;
  if (!n.racing || !n.ready) return;
  const mine = cmds[G.P] || NEUTRAL_CMD;
  n.seq++;
  const packed = packCmd(mine);
  n.guest.send({ t: 'in', q: n.seq, c: packed });
  n.pending.push({ q: n.seq, c: unpackCmd(packed) });
  if (n.pending.length > 120) n.pending.shift();
  for (const [idx, c] of Object.entries(n.others)) if (+idx !== G.P) cmds[idx] = c;
  cmds[G.P] = n.pending[n.pending.length - 1].c;
}

// Take the host's race, then replay our own controls the host has not used yet.
function guestApply(n, msg) {
  const R = msg.s;
  R.events = [];
  const ack = msg.a?.[G.P] || 0;
  n.pending = n.pending.filter(p => p.q > ack);
  n.others = {};
  for (const [idx, c] of Object.entries(msg.c || {})) n.others[idx] = unpackCmd(c);
  for (const p of n.pending) {
    const cmds = [];
    for (const [idx, c] of Object.entries(n.others)) cmds[idx] = c;
    cmds[G.P] = p.c;
    step(R, cmds);
    R.events.length = 0;
  }
  view.correct(G.R, R);
  G.R = R;
}

// ---------- boot ----------
async function boot() {
  applySettings();
  initTooltips();
  initInput({ pause: togglePause });
  bindButtons();
  bindSettings();
  itemsHelp();
  const unlock = () => { audio.initAudio(); audio.playMusic(G.R ? trackById(G.track).theme : 'menu'); };
  addEventListener('pointerdown', unlock, { once: true });
  addEventListener('keydown', unlock, { once: true });
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]); } catch { /* fonts optional */ }
  showroom();
  view.resize();
  requestAnimationFrame(t => { G.last = t; frame(t); });
  if (params.has('shot')) S.tips = false;
  if (params.has('lobby')) { openOnline(); hostCreate(); return; }
  const quick = params.get('race');
  if (quick && TRACKS.some(t => t.id === quick)) { G.track = quick; if (params.get('char')) G.char = charById(params.get('char')).id; startRace(); }
  else goMenu();
  if (!data.tutorialDone && !data.races && !quick) setTimeout(() => { if (G.screen === 'menu' && !G.modalStack.length) $('menuStats').textContent = 'New here? Press “How to play” for the controls.'; }, 800);
}
boot().catch(err => { console.error(err); $('loadMsg').textContent = 'Sorry, the game could not start: ' + err.message; });
