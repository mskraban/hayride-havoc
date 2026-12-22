// Turns a track layout into something the simulation can query quickly.
import { buildPath, project, pointAt, hillAt, bumpsAt, ctrlToS, wrapS } from './path.js';

export const SHOULDER_MAIN = 6;
export const SHOULDER_SHORT = 2.4;
const cache = new Map();

export function getTrack(def) {
  if (!cache.has(def.id)) cache.set(def.id, buildTrack(def));
  return cache.get(def.id);
}

// Layouts are drawn in rough units; this scales them so a lap takes about 27-30 seconds.
export const LAYOUT_SCALE = 0.92;
const scalePts = pts => pts.map(([x, z, w]) => [x * LAYOUT_SCALE, z * LAYOUT_SCALE, w]);
// Round off the layout a little: each pass pulls every control point towards the middle of its neighbours,
// which opens up tight corners without moving features (they are placed by control index).
function relax(pts, passes) {
  for (let k = 0; k < passes; k++) {
    const n = pts.length;
    pts = pts.map((p, i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; return [p[0] + 0.3 * ((a[0] + b[0]) / 2 - p[0]), p[1] + 0.3 * ((a[1] + b[1]) / 2 - p[1]), p[2]]; });
  }
  return pts;
}
// Gentle hills: no single bump is steeper than 9%, so even two overlapping ones stay under about 18%.
const HILL_GRADE = 0.09;
const hill = (c, len, h) => ({ c, r: len / 2, h: Math.sign(h) * Math.min(Math.abs(h), HILL_GRADE * len / Math.PI) });
// The start/finish straight is always flat: hills fade out from 80 m before the line to 50 m after it.
export const FLAT_BEFORE = 80, FLAT_AFTER = 50;
function startFlat(s, L) {
  const d = s <= L / 2 ? s - FLAT_AFTER : L - s - FLAT_BEFORE;
  if (d <= 0) return 0;
  const t = Math.min(1, d / 40);
  return t * t * (3 - 2 * t);
}

function buildTrack(def) {
  const main = buildPath(relax(scalePts(def.points), def.relax ?? 2), true, 2);
  main.name = 'main';
  main.shoulder = SHOULDER_MAIN;
  const L = main.L;
  main.hills = (def.hills || []).map(h => hill(ctrlToS(main, h.at), h.len, h.h));
  main.hy = bake(main, s => bumpsAt(main, s) * startFlat(s, L));
  const T = { def, id: def.id, main, L, ramps: [], pits: [], boosts: [], boxes: [], ice: [], shortcut: null };

  for (const r of def.ramps || []) {
    const end = ctrlToS(main, r.at);
    // jump ramps over a pit cover the whole width, shoulders included
    const ramp = { path: main, s0: end - r.len, s1: end, h: r.h, half: r.pit ? 40 : r.half, off: r.pit ? 0 : r.off || 0, len: r.len, pit: !!r.pit };
    T.ramps.push(ramp);
    if (r.pit) T.pits.push({ path: main, s0: end + 0.5, s1: end + r.pit, respawnS: end + r.pit + 6 });
  }
  for (const b of def.boosts || []) T.boosts.push({ path: main, s: ctrlToS(main, b.at), off: b.off || 0, len: 7, half: 2.6 });
  for (const ic of def.ice || []) { const c = ctrlToS(main, ic.at); T.ice.push({ path: main, s0: c - ic.len / 2, s1: c + ic.len / 2 }); }

  if (def.shortcut) {
    const sc = def.shortcut;
    const fromS = ctrlToS(main, sc.from), toS = ctrlToS(main, sc.to);
    const a = pointAt(main, fromS);
    const b = pointAt(main, toS);
    // the ends start as wide as the main road so the fork has no corner to snag on
    // and run straight along the main road for a few metres first, so turning in is a gentle lane change
    const LEAD = 16;
    const pts = [[a.x, a.z, a.w], [a.x + a.tx * LEAD, a.z + a.tz * LEAD, (a.w + sc.w) / 2], ...scalePts(sc.points), [b.x - b.tx * LEAD, b.z - b.tz * LEAD, (b.w + sc.w) / 2], [b.x, b.z, b.w]];
    const P = buildPath(pts, false, 2);
    P.name = 'short';
    P.shoulder = SHOULDER_SHORT;
    P.fromS = fromS;
    P.toS = toS;
    P.span = (P.toS - P.fromS + L) % L;
    P.rough = sc.rough || 1;
    P.icy = !!sc.icy;
    P.def = sc;
    // the shortcut runs from the main road's height at the fork to its height at the merge,
    // plus its own bumps ("at" is a 0..1 fraction of the shortcut)
    P.hills = (sc.hills || []).map(h => hill(h.at * P.L, h.len, h.h));
    const hA = hillAt(main, fromS), hB = hillAt(main, toS);
    P.hy = bake(P, s => { const t = Math.min(1, Math.max(0, s / P.L)), e = t * t * (3 - 2 * t); return hA + (hB - hA) * e + bumpsAt(P, s) * Math.max(0, Math.sin(Math.PI * t)) ** 0.5; });
    T.shortcut = P;
    for (const r of sc.ramps || []) {
      const end = r.at * P.L;
      T.ramps.push({ path: P, s0: end - r.len, s1: end, h: r.h, half: r.half, off: r.off || 0, len: r.len });
    }
  }

  // Item box rows: four boxes across the road.
  for (const at of def.items || []) {
    const s = ctrlToS(main, at);
    const p = pointAt(main, s);
    for (const f of [-0.6, -0.2, 0.2, 0.6]) {
      const q = pointAt(main, s, f * p.w);
      T.boxes.push({ x: q.x, z: q.z, y: hillAt(main, s) + 1.2, s });
    }
  }

  main.ideal = idealLine(main);
  if (T.shortcut) T.shortcut.ideal = new Float64Array(T.shortcut.n);
  return T;
}

function bake(P, fn) {
  const hy = new Float64Array(P.n);
  for (let i = 0; i < P.n; i++) hy[i] = fn(i * P.ds);
  return hy;
}

// A racing line: hug the inside of corners a little, smoothed so it starts early.
function idealLine(P) {
  const n = P.n, out = new Float64Array(n), K = 10;
  for (let i = 0; i < n; i++) {
    const a = (i - K + n) % n, b = (i + K) % n;
    const cross = P.tx[a] * P.tz[b] - P.tz[a] * P.tx[b];
    out[i] = Math.max(-1, Math.min(1, cross * 2.2)) * 0.55;
  }
  let cur = out;
  for (let pass = 0; pass < 6; pass++) {
    const nx = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -6; k <= 6; k++) s += cur[(i + k + n) % n];
      nx[i] = s / 13;
    }
    cur = nx;
  }
  // shift a few samples earlier so karts set up before the corner
  const shifted = new Float64Array(n);
  for (let i = 0; i < n; i++) shifted[i] = cur[(i + 4) % n] * P.w[i];
  return shifted;
}

const qa = {}, qb = {};
// Where is (x,z) on the track? Returns a fresh small object.
export function queryTrack(T, x, z) {
  const m = project(T.main, x, z, qa);
  let path = T.main, q = m;
  if (T.shortcut) {
    const s = project(T.shortcut, x, z, qb);
    const nm = m.dist / (m.w + T.main.shoulder);
    const ns = s.dist / (s.w + T.shortcut.shoulder);
    if (ns < nm) { path = T.shortcut; q = s; }
  }
  const res = { path, s: q.s, lat: q.lat, dist: q.dist, w: q.w, tx: q.tx, tz: q.tz, px: q.px, pz: q.pz };
  res.limit = q.w + path.shoulder;
  res.progress = path === T.main ? q.s : wrapS(T.main, path.fromS + (q.s / path.L) * path.span);
  return res;
}

export function inRange(s, s0, s1, L) {
  if (s0 < 0 || s1 > L) {
    const a = ((s0 % L) + L) % L, b = ((s1 % L) + L) % L;
    return a <= b ? s >= a && s <= b : s >= a || s <= b;
  }
  return s >= s0 && s <= s1;
}

// Ground height at a query point (hills + ramps + pits).
export function groundAt(T, q) {
  const P = q.path;
  let h = hillAt(P, q.s);
  for (const r of T.ramps) {
    if (r.path !== P) continue;
    if (Math.abs(q.lat - r.off) < r.half && inRange(q.s, r.s0, r.s1, P.L)) {
      let d = q.s - r.s0; if (d < 0) d += P.L;
      h += r.h * Math.min(1, d / r.len);
    }
  }
  return h;
}

export function pitAt(T, q) {
  if (q.path !== T.main) return null;
  for (const p of T.pits) if (inRange(q.s, p.s0, p.s1, T.L)) return p;
  return null;
}

export function onIce(T, q) {
  if (q.path === T.shortcut) return T.shortcut.icy;
  for (const z of T.ice) if (inRange(q.s, z.s0, z.s1, T.L)) return true;
  return false;
}
