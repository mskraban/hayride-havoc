// Headless check: every track, a full race with computer drivers only.
// Run: node tests/sim-test.mjs
import { createRace, step, snapshot, restore, results } from '../src/sim/race.js';
import { TRACKS } from '../src/sim/tracks.js';
import { getTrack, FLAT_BEFORE, FLAT_AFTER } from '../src/sim/track.js';
import { hillAt } from '../src/sim/path.js';
import { initAi } from '../src/sim/ai.js';

let failed = 0;
const fail = m => { failed++; console.log('  FAIL ' + m); };

for (const def of TRACKS) {
  const T = getTrack(def);
  console.log(`\n${def.name}: lap ${T.L.toFixed(0)} m, shortcut ${T.shortcut ? T.shortcut.L.toFixed(0) + ' m vs ' + T.shortcut.span.toFixed(0) + ' m' : 'none'}`);
  // the road must not come close to itself
  const M = T.main;
  let minGap = Infinity;
  for (let i = 0; i < M.n; i += 2) for (let j = i + 40; j < M.n; j += 2) {
    if (M.n - (j - i) < 40) continue;
    const d = Math.hypot(M.x[i] - M.x[j], M.z[i] - M.z[j]);
    if (d < minGap) minGap = d;
  }
  console.log(`  closest approach of the road to itself: ${minGap.toFixed(1)} m`);
  // start/finish on flat ground: no hills, ramps or pits from FLAT_BEFORE m before the line to FLAT_AFTER m after it
  let flatErr = 0;
  for (let s = -FLAT_BEFORE; s <= FLAT_AFTER; s += 1) flatErr = Math.max(flatErr, Math.abs(hillAt(M, (s + T.L) % T.L)));
  const inFlat = s => s < FLAT_AFTER || s > T.L - FLAT_BEFORE;
  const blocked = T.ramps.filter(r => r.path === M && (inFlat(r.s0) || inFlat(r.s1))).length;
  if (flatErr > 0.01 || blocked) fail(`start/finish not flat (height ${flatErr.toFixed(2)} m, ${blocked} ramps)`);
  // gentle hills
  let grade = 0;
  for (let i = 0; i < M.n; i++) grade = Math.max(grade, Math.abs(M.hy[(i + 1) % M.n] - M.hy[i]) / M.ds);
  console.log(`  steepest slope ${(grade * 100).toFixed(0)}%`);
  if (grade > 0.2) fail('a hill is steeper than 20%');
  if (minGap < 34) fail('road too close to itself');
  if (T.shortcut) {
    const S = T.shortcut; let g = Infinity;
    for (let i = 30; i < S.n - 30; i++) for (let j = 0; j < M.n; j++) {
      const d = Math.hypot(S.x[i] - M.x[j], S.z[i] - M.z[j]) - M.w[j] - M.shoulder - S.w[i] - S.shoulder;
      if (d < g) g = d;
    }
    console.log(`  shortcut clearance from main road (middle part): ${g.toFixed(1)} m`);
    if (g < -2) fail('shortcut overlaps the main road');
    const ang = (ax, az, bx, bz) => Math.acos(Math.max(-1, Math.min(1, ax * bx + az * bz))) * 180 / Math.PI;
    const fi = Math.round(S.fromS / M.ds) % M.n, ti = Math.round(S.toS / M.ds) % M.n, e = S.n - 1;
    const a1 = ang(S.tx[4], S.tz[4], M.tx[fi], M.tz[fi]), a2 = ang(S.tx[e - 4], S.tz[e - 4], M.tx[ti], M.tz[ti]);
    console.log(`  fork angle ${a1.toFixed(0)}°, merge angle ${a2.toFixed(0)}°`);
    if (a1 > 38 || a2 > 38) fail('shortcut forks or merges too sharply');
  }

  for (const diff of ['normal', 'hard']) {
    const R = createRace({ trackId: def.id, humans: [{ char: 'pip', name: 'Bot' }], seed: 7 + def.id.length, difficulty: diff });
    for (const k of R.karts) if (!k.ai) { k.ai = true; k.aiS = initAi(R, k, 0.8); }
    const stats = R.karts.map(() => ({ falls: 0, hits: 0, short: 0, items: 0, mini: 0, walls: 0 }));
    let ticks = 0, shortcutTicks = 0;
    while (R.phase !== 'done' && ticks < 60 * 60 * 6) {
      step(R, []);
      ticks++;
      for (const e of R.events) {
        if (e.k === undefined) continue;
        if (e.t === 'fall') stats[e.k].falls++;
        if (e.t === 'hit') stats[e.k].hits++;
        if (e.t === 'gotItem') stats[e.k].items++;
        if (e.t === 'miniTurbo') stats[e.k].mini++;
        if (e.t === 'wall') stats[e.k].walls++;
      }
      R.events.length = 0;
      if (T.shortcut) for (const k of R.karts) {
        const dx = k.x, dz = k.z; // count ticks spent on the shortcut
        if (ticks % 30 === 0) { const S = T.shortcut; const mid = Math.floor(S.n / 2); if (Math.hypot(dx - S.x[mid], dz - S.z[mid]) < 8) shortcutTicks++; }
      }
      for (const k of R.karts) if (!Number.isFinite(k.x + k.z + k.y + k.vx)) { fail('NaN in kart ' + k.idx); ticks = 1e9; }
    }
    const res = results(R);
    const fin = R.karts.filter(k => k.finished).length;
    const tot = stats.reduce((a, s) => ({ falls: a.falls + s.falls, hits: a.hits + s.hits, items: a.items + s.items, mini: a.mini + s.mini, walls: a.walls + s.walls }), { falls: 0, hits: 0, items: 0, mini: 0, walls: 0 });
    console.log(`  [${diff}] race ${(ticks / 60).toFixed(1)} s, finished ${fin}/8, winner ${res[0].name} ${res[0].time.toFixed(1)} s, last ${res[7].time.toFixed(1)} s (spread ${(res[7].time - res[0].time).toFixed(1)} s)`);
    console.log(`     best lap ${Math.min(...R.karts.map(k => k.bestLap || 999)).toFixed(2)} s | falls ${tot.falls} hits ${tot.hits} items ${tot.items} mini-turbos ${tot.mini} wall bumps ${tot.walls} | shortcut sightings ${shortcutTicks}`);
    if (fin < 6) fail(`only ${fin} karts finished`);
    if (tot.falls > 12) fail('too many falls into pits');
    // state round-trips through JSON
    const copy = restore(snapshot(R));
    if (copy.karts.length !== 8) fail('snapshot broken');
  }
}
// scripted player: rocket start, drift turbo, items, jump + trick
{
  const R = createRace({ trackId: 'farm', seed: 5 });
  const P = R.karts.findIndex(k => k.human), me = R.karts[P];
  const seen = new Set();
  const run = (n, cmd) => { for (let i = 0; i < n; i++) { step(R, [, , , , , typeof cmd === 'function' ? cmd() : cmd]); for (const e of R.events) if (e.k === P) seen.add(e.t + (e.lvl ? e.lvl : '')); R.events.length = 0; } };
  run(Math.round((4.2 - 0.5) * 60), { steer: 0, throttle: 0, brake: 0, drift: false, item: false });
  run(60, { steer: 0, throttle: 1, brake: 0, drift: false, item: false });
  console.log('\nScripted player:');
  console.log('  rocket start:', seen.has('startBoost') ? 'yes' : 'NO');
  if (!seen.has('startBoost')) fail('rocket start did not trigger');
  run(180, { steer: 0, throttle: 1, brake: 0, drift: false, item: false }); // past the first jump
  const TT = getTrack(TRACKS[0]), oldSh = TT.main.shoulder;
  TT.main.shoulder = 400; // no walls for these checks
  for (const o of R.karts) if (o !== me) { o.x += 900; o.z += 900; }
  run(150, { steer: 0.8, throttle: 1, brake: 0, drift: true, item: false });
  run(30, { steer: 0, throttle: 1, brake: 0, drift: false, item: false });
  const turbo = [...seen].filter(t => t.startsWith('miniTurbo'));
  console.log('  drift turbo:', turbo.join(', ') || 'NO');
  if (!turbo.some(t => t === 'miniTurbo2' || t === 'miniTurbo3')) fail('2.5 s drift should give an orange turbo');
  for (const item of ['pie', 'cushion', 'pepper', 'shield']) {
    me.item = item; me.roll = 0;
    const before = { p: R.projectiles.length, h: R.hazards.length };
    run(1, { steer: 0, throttle: 1, brake: 0, drift: false, item: true });
    run(1, { steer: 0, throttle: 1, brake: 0, drift: false, item: false });
    const ok = item === 'pie' ? R.projectiles.length > before.p : item === 'cushion' ? R.hazards.length > before.h : item === 'pepper' ? me.boost > 1 : me.shield > 8;
    console.log(`  ${item}:`, ok ? 'works' : 'BROKEN');
    if (!ok) fail(item + ' did nothing');
  }
  TT.main.shoulder = oldSh;
  // drive with AI steering until a jump, pressing drift in the air for a trick
  const R2 = createRace({ trackId: 'farm', seed: 6 });
  const me2 = R2.karts[P]; me2.aiS = initAi(R2, me2, 0.9);
  seen.clear();
  const run2 = (n, cmd) => { for (let i = 0; i < n; i++) { step(R2, [, , , , , cmd()]); for (const e of R2.events) if (e.k === P) seen.add(e.t); R2.events.length = 0; } };
  const ai = (await import('../src/sim/ai.js')).aiCommand;
  const T2 = getTrack(TRACKS[0]);
  run2(60 * 50, () => { const c = ai(R2, T2, me2); c.drift = !me2.grounded && me2.air > 0.1 && me2.air < 0.15; c.item = false; return c; });
  console.log('  jumps landed:', seen.has('land') ? 'yes' : 'NO', '| trick:', seen.has('trick') ? 'yes' : 'NO', '| trick boost:', seen.has('trickBoost') ? 'yes' : 'NO');
  if (!seen.has('land') || !seen.has('trickBoost')) fail('jump or trick boost missing');
}

// determinism: same seed + same inputs => same state
const a = createRace({ trackId: 'farm', seed: 3 }), b = createRace({ trackId: 'farm', seed: 3 });
const cmd = { steer: 0.2, throttle: 1, brake: 0, drift: false, item: true };
for (let i = 0; i < 1500; i++) { step(a, [, , , , , cmd]); step(b, [, , , , , cmd]); a.events.length = b.events.length = 0; }
if (snapshot(a) !== snapshot(b)) fail('simulation is not deterministic'); else console.log('\nDeterminism check: same inputs give the same race.');
console.log(failed ? `\n${failed} problem(s)` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
