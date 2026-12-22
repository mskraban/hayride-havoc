// The race simulation. Everything here is plain data and plain maths:
// - fixed time step (DT), no rendering, no DOM, no Math.random
// - input arrives as commands { steer, throttle, brake, drift, item }
// - the whole race state is a JSON-friendly object (see snapshot / restore)
// That keeps the door open for online multiplayer later.
import { getTrack, queryTrack, groundAt, pitAt, onIce } from './track.js';
import { pointAt, loopDelta, hillAt } from './path.js';
import { trackById } from './tracks.js';
import { CHARACTERS, charById } from './characters.js';
import { rand } from './rng.js';
import { aiCommand, initAi } from './ai.js';

export const DT = 1 / 60;
export const G = 24;
export const MAX_SPEED = 41;
const ACCEL = 33;
const TURN = 2.85;
const SLOPE = 0.55; // how much hills slow you down going up and speed you up going down
export const ITEMS = ['pie', 'cushion', 'pepper', 'shield'];
export const NEUTRAL = Object.freeze({ steer: 0, throttle: 0, brake: 0, drift: false, item: false });
// base: AI top speed vs. the player; lead: how much AI ahead of you ease off; skill: line, drifting, items
const DIFF = { easy: { base: 0.97, lead: 0.06, skill: 0.7 }, normal: { base: 1.04, lead: 0.02, skill: 0.92 }, hard: { base: 1.09, lead: 0, skill: 1 } };

export function createRace(opts) {
  const def = trackById(opts.trackId);
  const T = getTrack(def);
  const R = {
    v: 1,
    trackId: def.id,
    laps: opts.laps || def.laps,
    difficulty: opts.difficulty || 'normal',
    phase: 'countdown',
    countdown: 4.2,
    time: 0,
    tick: 0,
    rng: { seed: (opts.seed ?? 12345) | 0 },
    karts: [],
    projectiles: [],
    hazards: [],
    boxes: T.boxes.map(() => 0),
    finishOrder: [],
    events: [],
    nextId: 1,
    doneT: 0,
  };
  const humans = opts.humans || [{ char: 'pip', name: 'You' }];
  const used = new Set(humans.map(h => h.char));
  const others = CHARACTERS.filter(c => !used.has(c.id)).map(c => c.id);
  // shuffle AI order deterministically
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(rand(R.rng) * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  const total = Math.min(8, humans.length + (opts.rivals ?? 7));
  const humanSlots = humans.length === 1 ? [5] : humans.map((_, i) => total - 1 - i);
  let ai = 0;
  for (let slot = 0; slot < total; slot++) {
    const hi = humanSlots.indexOf(slot);
    const isHuman = hi >= 0;
    const char = isHuman ? humans[hi].char : others[ai++ % others.length];
    const row = Math.floor(slot / 2), col = slot % 2 ? 1 : -1;
    const s = T.L - 7 - row * 7.5 - (slot % 2) * 2;
    const p = pointAt(T.main, s, col * 3.6);
    const k = {
      idx: slot, char, name: isHuman ? humans[hi].name || charById(char).name : charById(char).name,
      human: isHuman, ai: !isHuman, hid: isHuman ? hi : -1,
      x: p.x, z: p.z, y: hillAt(T.main, s), yaw: Math.atan2(p.tx, p.tz),
      vx: 0, vz: 0, vy: 0, grounded: true, air: 0,
      steer: 0, drift: 0, charge: 0, dlvl: 0,
      boost: 0, boostPow: 1, spin: 0, shield: 0, invuln: 0, stall: 0, padCd: 0,
      item: null, roll: 0, prevItem: false, prevDrift: false, trick: false,
      respawn: 0, respawnS: 0,
      prog: s, dist: s - T.L, lapMax: 0, lapStart: 0, lapTimes: [], bestLap: 0,
      finished: false, finishTime: 0, place: slot + 1,
      offroad: false, wrongT: 0, gasAt: -1, rubber: 1, speed: 0, slope: 0,
    };
    if (k.ai) k.aiS = initAi(R, k, DIFF[R.difficulty].skill);
    R.karts.push(k);
  }
  return R;
}

export const snapshot = R => JSON.stringify(R);
export const restore = json => JSON.parse(json);

function ev(R, e) { R.events.push(e); }

export function step(R, cmds = []) {
  const T = getTrack(trackById(R.trackId));
  R.tick++;
  if (R.phase === 'countdown') {
    const before = R.countdown;
    R.countdown -= DT;
    for (const n of [3, 2, 1]) if (before > n && R.countdown <= n) ev(R, { t: 'count', n });
    if (R.countdown <= 0) {
      R.phase = 'racing';
      ev(R, { t: 'go' });
      for (const k of R.karts) {
        if (k.ai) { if (rand(R.rng) < 0.45) startBoost(R, k); continue; }
        if (k.gasAt > 0 && k.gasAt <= 0.95) startBoost(R, k);
        // pressing early just gives a normal start; only a well-timed press (last 0.95 s) gets the rocket boost
      }
    }
  } else {
    R.time += DT;
  }

  for (const k of R.karts) {
    let c = cmds[k.idx] || NEUTRAL;
    if (k.ai || k.finished) c = aiCommand(R, T, k);
    stepKart(R, T, k, c);
  }
  collideKarts(R);
  stepProjectiles(R, T);
  for (let i = 0; i < R.boxes.length; i++) if (R.boxes[i] > 0) { R.boxes[i] -= DT; if (R.boxes[i] <= 0) R.boxes[i] = 0; }

  // rubber band: AI drift toward the best human so races stay close
  let ref = -Infinity;
  for (const k of R.karts) if (k.human && !k.finished) ref = Math.max(ref, k.dist);
  const base = DIFF[R.difficulty].base, lead = DIFF[R.difficulty].lead;
  for (const k of R.karts) {
    if (!k.ai) continue;
    let target = base;
    if (ref > -Infinity) {
      const d = k.dist - ref;
      target *= d < 0 ? 1 + Math.min(0.16, (-d / 260) * 0.16) : 1 - Math.min(lead, (d / 260) * lead);
    }
    k.rubber += (target - k.rubber) * Math.min(1, DT * 0.8);
  }

  // places
  const order = R.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  order.forEach((k, i) => { k.place = i + 1; });

  if (R.phase === 'racing') {
    const humansDone = R.karts.filter(k => k.human).every(k => k.finished);
    if (humansDone) {
      R.doneT += DT;
      if (R.doneT > 6 || R.karts.every(k => k.finished)) { R.phase = 'done'; ev(R, { t: 'raceOver' }); }
    }
  }
}

function startBoost(R, k) { k.boost = 1.1; k.boostPow = 1.1; ev(R, { t: 'startBoost', k: k.idx }); }

function stepKart(R, T, k, c) {
  const st = charById(k.char).stats;
  if (R.phase === 'countdown') {
    if (c.throttle > 0.5) { if (k.gasAt < 0) k.gasAt = R.countdown; } else k.gasAt = -1;
    k.prevItem = c.item; k.prevDrift = c.drift;
    return;
  }
  if (k.respawn > 0) {
    k.respawn -= DT;
    if (k.respawn <= 0) doRespawn(R, T, k);
    return;
  }
  for (const key of ['boost', 'spin', 'shield', 'invuln', 'stall', 'padCd']) if (k[key] > 0) k[key] = Math.max(0, k[key] - DT);
  if (k.roll > 0) {
    k.roll -= DT;
    if (k.roll <= 0) { k.roll = 0; k.item = pickItem(R, k); ev(R, { t: 'gotItem', k: k.idx, item: k.item }); }
  }

  const q = queryTrack(T, k.x, k.z);
  const offroad = q.dist > q.w + 0.4;
  k.offroad = offroad && k.grounded;
  const ice = onIce(T, q);
  let maxS = MAX_SPEED * st.speed * (k.ai ? k.rubber : 1);
  if (q.path === T.shortcut) maxS *= T.shortcut.rough;
  if (k.offroad) maxS *= k.boost > 0 ? 0.85 : 0.58;
  if (k.boost > 0) maxS *= 1 + 0.34 * k.boostPow;

  const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
  const rx = -fz, rz = fx; // right vector
  let vf = k.vx * fx + k.vz * fz;
  let vl = k.vx * rx + k.vz * rz;
  const ctrl = k.spin <= 0;
  k.steer += ((ctrl ? c.steer : 0) - k.steer) * Math.min(1, DT * 11);

  // slope along the way the kart points: uphill > 0
  const P0 = q.path, grade = (hillAt(P0, q.s + 1.5) - hillAt(P0, q.s - 1.5)) / 3 * (fx * q.tx + fz * q.tz);
  k.slope = grade;
  if (k.grounded) {
    vf -= G * SLOPE * grade * DT;
    if (ctrl) {
      const thr = k.stall > 0 ? 0 : c.throttle;
      if (thr > 0 && vf < maxS) vf += ACCEL * st.accel * thr * Math.max(0.22, 1 - vf / maxS) * DT;
      if (vf > maxS) vf -= (vf - maxS) * 1.6 * DT;
      if (k.boost > 0 && vf < maxS) vf += 46 * DT;
      if (c.brake > 0) {
        if (vf > 1) vf -= 30 * c.brake * DT;
        else vf = Math.max(-9, vf - 14 * c.brake * DT);
      }
      if (thr <= 0 && c.brake <= 0) vf -= vf * 0.7 * DT;
    } else {
      vf -= vf * 2.0 * DT;
    }

    // drifting: hold drift while steering, release for a mini-turbo
    if (!k.drift && ctrl && c.drift && Math.abs(c.steer) > 0.3 && vf > 10) {
      k.drift = Math.sign(c.steer); k.charge = 0; k.dlvl = 0;
      ev(R, { t: 'hop', k: k.idx });
    }
    if (k.drift) {
      if (!c.drift || vf < 7 || !ctrl) {
        if (k.dlvl > 0 && ctrl) {
          k.boost = Math.max(k.boost, [0, 0.6, 1.0, 1.5][k.dlvl]); k.boostPow = 1 + 0.08 * k.dlvl;
          ev(R, { t: 'miniTurbo', k: k.idx, lvl: k.dlvl });
        }
        k.drift = 0; k.charge = 0; k.dlvl = 0;
      } else {
        k.charge += DT * (0.75 + 0.45 * Math.abs(c.steer));
        const lvl = k.charge > 3.2 ? 3 : k.charge > 2.0 ? 2 : k.charge > 1.0 ? 1 : 0;
        if (lvl > k.dlvl) { k.dlvl = lvl; ev(R, { t: 'driftLvl', k: k.idx, lvl }); }
        const tight = 1.35 + 0.9 * (c.steer * k.drift);
        const dy = -k.drift * tight * st.handling * DT;
        k.yaw += dy;
        // carry most of the speed round with the kart so drifting keeps momentum
        const a = dy * 0.9, ca = Math.cos(a), sa = Math.sin(a);
        const wx = fx * vf + rx * vl, wz = fz * vf + rz * vl;
        const nx = wx * ca + wz * sa, nz = wz * ca - wx * sa;
        vf = nx * fx + nz * fz; vl = nx * rx + nz * rz;
        if (c.throttle > 0 && vf < maxS) vf += ACCEL * 0.35 * DT;
        vf -= vf * 0.04 * DT;
      }
    }
    if (!k.drift && ctrl) {
      const sp = Math.abs(vf);
      const sf = Math.min(1, sp / 7) * (1 - 0.28 * Math.min(1, sp / MAX_SPEED));
      k.yaw -= k.steer * TURN * st.handling * sf * Math.sign(vf || 1) * DT;
    }
    let grip = k.drift ? 2.3 : 9;
    if (ice) grip = k.drift ? 1.3 : 1.8;
    else if (k.offroad) grip = Math.min(grip, 6);
    if (!ctrl) grip = 3;
    vl *= Math.exp(-grip * DT);
  } else {
    // in the air: a little steering, press drift for a trick
    k.yaw -= k.steer * 0.7 * DT;
    if (c.drift && !k.prevDrift && !k.trick && k.air > 0.06 && ctrl) { k.trick = true; ev(R, { t: 'trick', k: k.idx }); }
    vf -= vf * 0.05 * DT;
  }

  k.vx = fx * vf + rx * vl;
  k.vz = fz * vf + rz * vl;
  // spin-outs rotate the velocity a bit so it looks chaotic
  k.x += k.vx * DT;
  k.z += k.vz * DT;

  // after moving
  const q2 = queryTrack(T, k.x, k.z);
  if (q2.dist > q2.limit) {
    const nx = (k.x - q2.px) / q2.dist, nz = (k.z - q2.pz) / q2.dist;
    k.x = q2.px + nx * q2.limit; k.z = q2.pz + nz * q2.limit;
    const vn = k.vx * nx + k.vz * nz;
    if (vn > 0) {
      k.vx -= nx * vn * 1.5; k.vz -= nz * vn * 1.5;
      k.vx *= 0.93; k.vz *= 0.93;
      if (vn > 4) ev(R, { t: 'wall', k: k.idx, power: Math.min(1, vn / 20), x: k.x, z: k.z });
    }
  }

  let gh = groundAt(T, q2);
  const pit = pitAt(T, q2);
  if (pit) gh -= 6;
  const pred = k.y + k.vy * DT - 0.5 * G * DT * DT;
  if (pred > gh + 0.02) {
    if (k.grounded) { k.grounded = false; k.air = 0; k.trick = false; }
    k.y = pred;
    k.vy -= G * DT;
    k.air += DT;
  } else {
    if (!k.grounded) land(R, k, c);
    k.vy = Math.max(-30, Math.min(14, (gh - k.y) / DT));
    k.y = gh;
    k.grounded = true;
    if (pit) { fall(R, k, pit.respawnS); return; }
  }
  if (!Number.isFinite(k.x + k.z + k.y) || k.y < -40) { fall(R, k, k.prog); return; }

  // boost pads
  if (k.grounded && k.padCd <= 0) {
    for (const b of T.boosts) {
      if (b.path !== q2.path) continue;
      if (Math.abs(loopDelta(q2.s, b.s, T.L)) < b.len / 2 && Math.abs(q2.lat - b.off) < b.half) {
        k.boost = Math.max(k.boost, 1.1); k.boostPow = 1.1; k.padCd = 0.5;
        ev(R, { t: 'pad', k: k.idx });
      }
    }
  }
  // item boxes
  for (let i = 0; i < T.boxes.length; i++) {
    if (R.boxes[i] > 0) continue;
    const b = T.boxes[i];
    const dx = b.x - k.x, dz = b.z - k.z;
    if (dx * dx + dz * dz < 5.3 && Math.abs(b.y - 1 - k.y) < 2.6) {
      R.boxes[i] = 2.6;
      ev(R, { t: 'box', k: k.idx, i });
      if (!k.item && k.roll <= 0) k.roll = 1.0;
    }
  }
  // use item (on press)
  if (c.item && !k.prevItem && k.item && k.roll <= 0 && ctrl) useItem(R, k, c);
  k.prevItem = c.item;
  k.prevDrift = c.drift;

  // progress and laps
  const d = loopDelta(q2.progress, k.prog, T.L);
  k.prog = q2.progress;
  k.dist += d;
  const lapIdx = Math.floor(k.dist / T.L);
  if (lapIdx > k.lapMax && !k.finished) {
    k.lapMax = lapIdx;
    const lt = R.time - k.lapStart;
    k.lapTimes.push(lt);
    k.lapStart = R.time;
    if (!k.bestLap || lt < k.bestLap) k.bestLap = lt;
    if (lapIdx >= R.laps) {
      k.finished = true; k.finishTime = R.time;
      R.finishOrder.push(k.idx);
      ev(R, { t: 'finish', k: k.idx, place: R.finishOrder.length });
    } else ev(R, { t: 'lap', k: k.idx, lap: lapIdx + 1, final: lapIdx + 1 === R.laps });
  }
  const sp = Math.hypot(k.vx, k.vz);
  k.speed = sp;
  const along = (k.vx * q2.tx + k.vz * q2.tz) * (q2.path === T.main ? 1 : 1);
  if (along < -3 && R.phase === 'racing') k.wrongT += DT; else k.wrongT = Math.max(0, k.wrongT - DT * 2);
}

function land(R, k, c) {
  const air = k.air;
  if (air > 0.28) {
    ev(R, { t: 'land', k: k.idx, power: Math.min(1, air / 0.9) });
    if (k.spin <= 0) {
      if (k.trick) { k.boost = Math.max(k.boost, 0.9); k.boostPow = 1.15; ev(R, { t: 'trickBoost', k: k.idx }); }
      else if (air > 0.45 && Math.abs(c.steer) < 0.6) { k.boost = Math.max(k.boost, 0.4); k.boostPow = 1; ev(R, { t: 'cleanLand', k: k.idx }); }
    }
  }
  k.trick = false;
  k.air = 0;
}

function fall(R, k, respawnS) {
  k.respawn = 1.4;
  k.respawnS = respawnS;
  k.drift = 0; k.boost = 0; k.charge = 0; k.dlvl = 0;
  ev(R, { t: 'fall', k: k.idx, x: k.x, z: k.z });
}

function doRespawn(R, T, k) {
  const p = pointAt(T.main, k.respawnS, 0);
  k.x = p.x; k.z = p.z;
  k.yaw = Math.atan2(p.tx, p.tz);
  k.vx = p.tx * 12; k.vz = p.tz * 12; k.vy = 0;
  k.y = hillAt(T.main, p.s) + 0.5;
  k.grounded = false; k.air = 0;
  k.invuln = 1.6; k.spin = 0;
  const d = loopDelta(p.s, k.prog, T.L);
  k.prog = p.s; k.dist += d;
  ev(R, { t: 'respawn', k: k.idx });
}

function pickItem(R, k) {
  const n = R.karts.length;
  const pf = n > 1 ? (k.place - 1) / (n - 1) : 0;
  const w = { pie: 34, cushion: 42 - 34 * pf, pepper: 4 + 44 * pf, shield: 14 + 6 * pf };
  let total = 0; for (const key in w) total += w[key];
  let r = rand(R.rng) * total;
  for (const key of ITEMS) { r -= w[key]; if (r <= 0) return key; }
  return 'pie';
}

function useItem(R, k, c) {
  const item = k.item;
  k.item = null;
  const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
  if (item === 'pie') {
    const back = c.brake > 0.5;
    const vf = Math.max(0, k.vx * fx + k.vz * fz);
    const dir = back ? -1 : 1;
    const sp = back ? 18 : vf + 30;
    R.projectiles.push({ id: R.nextId++, type: 'pie', owner: k.idx, x: k.x + fx * 2.6 * dir, z: k.z + fz * 2.6 * dir, y: k.y + 1,
      vx: fx * sp * dir, vz: fz * sp * dir, age: 0, life: back ? 2.2 : 3.6 });
    ev(R, { t: 'throw', k: k.idx, back });
  } else if (item === 'cushion') {
    R.hazards.push({ id: R.nextId++, type: 'cushion', owner: k.idx, x: k.x - fx * 2.9, z: k.z - fz * 2.9, y: k.y, age: 0, life: 50 });
    if (R.hazards.length > 24) R.hazards.shift();
    ev(R, { t: 'drop', k: k.idx });
  } else if (item === 'pepper') {
    k.boost = 1.9; k.boostPow = 1.3;
    ev(R, { t: 'pepper', k: k.idx });
  } else if (item === 'shield') {
    k.shield = 9;
    ev(R, { t: 'shield', k: k.idx });
  }
}

export function hitKart(R, k, kind, by) {
  if (k.respawn > 0) return false;
  if (k.invuln > 0) return false;
  if (k.shield > 0) { k.shield = 0; k.invuln = 0.6; ev(R, { t: 'shieldPop', k: k.idx, by }); return true; }
  k.spin = kind === 'cushion' ? 1.05 : 1.25;
  k.invuln = 2.0;
  k.drift = 0; k.charge = 0; k.dlvl = 0; k.boost = 0;
  if (kind === 'cushion') { k.vy = 7.5; k.grounded = false; k.air = 0.001; }
  ev(R, { t: 'hit', k: k.idx, kind, by });
  return true;
}

function stepProjectiles(R, T) {
  const tmp = {};
  for (let i = R.projectiles.length - 1; i >= 0; i--) {
    const p = R.projectiles[i];
    p.age += DT; p.life -= DT;
    let dead = p.life <= 0;
    const q = queryTrack(T, p.x, p.z);
    const sp = Math.hypot(p.vx, p.vz) || 1;
    let dx = p.vx / sp, dz = p.vz / sp;
    const sign = dx * q.tx + dz * q.tz >= 0 ? 1 : -1;
    // follow the road
    const aim = pointAt(q.path, q.s + sign * 14, q.lat * 0.85, tmp);
    let ax = aim.x - p.x, az = aim.z - p.z;
    // home in on a kart close ahead
    for (const k of R.karts) {
      if (k.idx === p.owner && p.age < 0.8) continue;
      const kx = k.x - p.x, kz = k.z - p.z, d = Math.hypot(kx, kz);
      if (d < 16 && d > 0.1 && (kx * dx + kz * dz) / d > 0.7) { ax = kx; az = kz; break; }
    }
    const al = Math.hypot(ax, az) || 1;
    const turn = Math.min(1, DT * 5);
    dx += (ax / al - dx) * turn; dz += (az / al - dz) * turn;
    const dl = Math.hypot(dx, dz) || 1;
    p.vx = (dx / dl) * sp; p.vz = (dz / dl) * sp;
    p.x += p.vx * DT; p.z += p.vz * DT;
    const q2 = queryTrack(T, p.x, p.z);
    p.y += (groundAt(T, q2) + 1.0 - p.y) * Math.min(1, DT * 10);
    if (q2.dist > q2.limit + 0.5) { dead = true; ev(R, { t: 'splatWall', x: p.x, z: p.z, y: p.y }); }
    if (!dead) {
      for (const k of R.karts) {
        if (k.idx === p.owner && p.age < 0.5) continue;
        const ddx = k.x - p.x, ddz = k.z - p.z;
        if (ddx * ddx + ddz * ddz < 3.8 && Math.abs(k.y + 0.6 - p.y) < 2.2 && k.respawn <= 0) {
          if (hitKart(R, k, 'pie', p.owner)) { dead = true; ev(R, { t: 'splat', k: k.idx, x: p.x, z: p.z, y: p.y }); break; }
        }
      }
    }
    if (!dead) {
      for (let j = R.hazards.length - 1; j >= 0; j--) {
        const h = R.hazards[j];
        if ((h.x - p.x) ** 2 + (h.z - p.z) ** 2 < 2.6) { R.hazards.splice(j, 1); dead = true; ev(R, { t: 'pop', x: h.x, z: h.z, y: h.y }); break; }
      }
    }
    if (dead) R.projectiles.splice(i, 1);
  }
  for (let j = R.hazards.length - 1; j >= 0; j--) {
    const h = R.hazards[j];
    h.age += DT; h.life -= DT;
    if (h.life <= 0) { R.hazards.splice(j, 1); continue; }
    for (const k of R.karts) {
      if (k.idx === h.owner && h.age < 0.6) continue;
      if ((k.x - h.x) ** 2 + (k.z - h.z) ** 2 < 3.4 && Math.abs(k.y - h.y) < 1.8 && k.respawn <= 0) {
        R.hazards.splice(j, 1);
        if (!hitKart(R, k, 'cushion', h.owner)) ev(R, { t: 'pop', x: h.x, z: h.z, y: h.y });
        else ev(R, { t: 'whoopee', k: k.idx, x: h.x, z: h.z });
        break;
      }
    }
  }
}

function collideKarts(R) {
  const ks = R.karts, RAD = 2.1;
  for (let i = 0; i < ks.length; i++) {
    const a = ks[i];
    if (a.respawn > 0) continue;
    for (let j = i + 1; j < ks.length; j++) {
      const b = ks[j];
      if (b.respawn > 0) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= RAD * RAD || Math.abs(a.y - b.y) > 1.6) continue;
      const d = Math.sqrt(d2) || 0.01, nx = dx / d, nz = dz / d;
      const ma = charById(a.char).stats.weight * (a.boost > 0 ? 1.4 : 1);
      const mb = charById(b.char).stats.weight * (b.boost > 0 ? 1.4 : 1);
      const over = RAD - d, tot = ma + mb;
      a.x -= nx * over * (mb / tot); a.z -= nz * over * (mb / tot);
      b.x += nx * over * (ma / tot); b.z += nz * over * (ma / tot);
      const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rv < 0) {
        const imp = (-(1.45) * rv) / (1 / ma + 1 / mb);
        a.vx -= (imp / ma) * nx; a.vz -= (imp / ma) * nz;
        b.vx += (imp / mb) * nx; b.vz += (imp / mb) * nz;
        if (rv < -3) R.events.push({ t: 'bump', k: a.idx, k2: b.idx, power: Math.min(1, -rv / 14), x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
      }
    }
  }
}

// Summary used by the finish screen. Unfinished karts get an estimated time.
export function results(R) {
  const T = getTrack(trackById(R.trackId));
  const total = R.laps * T.L;
  return R.karts.slice().sort((a, b) => a.place - b.place).map(k => {
    let time = k.finishTime, est = false;
    if (!k.finished) {
      const avg = Math.max(8, k.dist / Math.max(1, R.time));
      time = R.time + Math.max(0, total - k.dist) / avg; est = true;
    }
    return { idx: k.idx, char: k.char, name: k.name, human: k.human, place: k.place, time, est, bestLap: k.bestLap };
  });
}
