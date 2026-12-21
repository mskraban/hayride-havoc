// Computer drivers. They produce the same commands a player would.
import { queryTrack, onIce } from './track.js';
import { pointAt, loopDelta } from './path.js';
import { rand } from './rng.js';

const DT = 1 / 60;

export function initAi(R, k, skill) {
  return {
    skill: Math.min(1, skill * (0.85 + rand(R.rng) * 0.3)),
    lane: rand(R.rng) * 2 - 1,
    laneT: 0,
    route: 'm',
    routeLap: -1,
    stuck: 0,
    rev: 0,
    itemWait: 0,
    nf: 0.6 + rand(R.rng) * 0.8,
    np: rand(R.rng) * 6.28,
    drifting: false,
    press: false,
  };
}

const wrapAng = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

function headingAt(P, s) { const p = pointAt(P, s); return Math.atan2(p.tx, p.tz); }

export function aiCommand(R, T, k) {
  const A = k.aiS || (k.aiS = initAi(R, k, 0.8));
  const cmd = { steer: 0, throttle: 1, brake: 0, drift: false, item: false };
  if (R.phase === 'countdown') {
    cmd.throttle = R.countdown < 0.8 ? 1 : 0;
    return cmd;
  }
  const q = queryTrack(T, k.x, k.z);
  const M = T.main, L = T.L;
  const speed = Math.hypot(k.vx, k.vz);

  // pick a route at the shortcut fork, once per lap
  let toFork = Infinity;
  if (T.shortcut && q.path === M) {
    toFork = loopDelta(T.shortcut.fromS, q.s, L);
    if (toFork > 0 && toFork < 90 && A.routeLap !== k.lapMax) {
      A.routeLap = k.lapMax;
      let chance = 0.25 + A.skill * 0.3;
      if (k.item === 'pepper' || k.boost > 0) chance += 0.3;
      A.route = rand(R.rng) < chance ? 's' : 'm';
    }
  }

  // drift slowly between lanes so the pack spreads out
  A.laneT -= DT;
  if (A.laneT <= 0) { A.laneT = 2 + rand(R.rng) * 3; A.lane = rand(R.rng) * 2 - 1; }

  const look = 9 + speed * 0.55;
  let tx, tz;
  if (q.path === T.shortcut) {
    const P = T.shortcut, ts = q.s + look;
    const p = ts <= P.L ? pointAt(P, ts, 0) : pointAt(M, P.toS + (ts - P.L), 0);
    tx = p.x; tz = p.z;
  } else if (A.route === 's' && toFork > -40 && toFork < look) {
    const p = pointAt(T.shortcut, Math.max(4, look - toFork), 0);
    tx = p.x; tz = p.z;
  } else {
    const s2 = q.s + look;
    const i = Math.floor((((s2 % L) + L) % L) / M.ds) % M.n;
    const w = M.w[i];
    let lat = M.ideal[i] * (0.4 + 0.6 * A.skill) + A.lane * w * 0.3;
    // line up with jump ramps over pits, and go for item boxes
    for (const r of T.ramps) {
      if (r.path !== M) continue;
      const d = loopDelta(r.s0, q.s, L);
      if (d > -r.len && d < 60) {
        if (r.pit) lat = A.lane * 3; else if (A.skill > 0.6) lat = r.off;
      }
    }
    if (!k.item && k.roll <= 0) {
      let best = null, bd = 40;
      for (let b = 0; b < T.boxes.length; b++) {
        if (R.boxes[b] > 0) continue;
        const d = loopDelta(T.boxes[b].s, q.s, L);
        if (d > 4 && d < bd) { bd = d; best = T.boxes[b]; }
      }
      if (best) { tx = best.x; tz = best.z; }
    }
    if (tx === undefined) {
      // avoid hazards on the line
      const p = pointAt(M, s2, lat);
      for (const h of R.hazards) {
        const dx = h.x - p.x, dz = h.z - p.z;
        if (dx * dx + dz * dz < 9) { p.x += -p.tz * 3.5 * (A.lane >= 0 ? 1 : -1); p.z += p.tx * 3.5 * (A.lane >= 0 ? 1 : -1); }
      }
      tx = p.x; tz = p.z;
    }
  }

  const desired = Math.atan2(tx - k.x, tz - k.z);
  const e = wrapAng(desired - k.yaw);
  let steer = Math.max(-1, Math.min(1, -e * 2.4));
  steer += Math.sin(R.time * A.nf + A.np) * 0.12 * (1 - A.skill);
  cmd.steer = Math.max(-1, Math.min(1, steer));
  if (Math.abs(e) > 0.95 && speed > 15) { cmd.throttle = 0.2; cmd.brake = 0.5; }

  // drift through big corners
  const pathNow = q.path;
  const bend = wrapAng(headingAt(pathNow, q.s + 34) - headingAt(pathNow, q.s + 8));
  if (!onIce(T, q) && A.skill > 0.45) {
    if (!A.drifting && Math.abs(bend) > 0.6 && speed > 21) A.drifting = true;
    if (A.drifting && (Math.abs(bend) < 0.22 || speed < 11)) A.drifting = false;
  } else A.drifting = false;
  // let go if the drift is turning the kart too far into the corner
  if (A.drifting && k.drift && e * k.drift > 0.42) { A.drifting = false; A.cool = 0.35; }
  if (A.cool > 0) { A.cool -= DT; A.drifting = false; }
  // ease off for hairpins
  if (Math.abs(bend) > 1.05 && speed > 24 + A.skill * 4) cmd.throttle = 0.35;
  if (A.drifting) {
    cmd.drift = true;
    const dir = -Math.sign(bend); // bend > 0 means turning left (yaw up) -> steer negative
    if (!k.drift) cmd.steer = dir * Math.max(0.5, Math.abs(cmd.steer));
  }

  // unstick
  if (speed < 1.5 && k.spin <= 0 && k.respawn <= 0) A.stuck += DT; else A.stuck = Math.max(0, A.stuck - DT);
  if (A.stuck > 1.4) { A.rev = 1.1; A.stuck = 0; }
  if (A.rev > 0) { A.rev -= DT; cmd.throttle = 0; cmd.brake = 1; cmd.steer = -cmd.steer; cmd.drift = false; }

  // items
  if (k.item && k.roll <= 0) {
    A.itemWait += DT;
    const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
    let use = false;
    if (A.itemWait > 0.6 + (1 - A.skill) * 1.5) {
      if (k.item === 'pie') {
        for (const o of R.karts) {
          if (o === k) continue;
          const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz);
          if (d < 45 && d > 2 && (dx * fx + dz * fz) / d > 0.93) { use = true; break; }
        }
        if (A.itemWait > 9) use = true;
      } else if (k.item === 'cushion') {
        for (const o of R.karts) {
          if (o === k) continue;
          const dx = o.x - k.x, dz = o.z - k.z, d = Math.hypot(dx, dz);
          if (d < 22 && (dx * fx + dz * fz) / d < -0.6) { use = true; break; }
        }
        if (A.itemWait > 7) use = true;
      } else if (k.item === 'pepper') {
        use = Math.abs(bend) < 0.3 || k.offroad;
      } else use = true;
    }
    if (use && !A.press) { cmd.item = true; A.press = true; A.itemWait = 0; } else A.press = false;
  } else { A.press = false; A.itemWait = 0; }
  return cmd;
}
