// Path maths for tracks: a smooth centre line sampled every few metres,
// with nearest-point queries. Pure JS, no rendering, so it can run on a server too.

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}

const smooth = t => t * t * (3 - 2 * t);

// pts: [[x, z, halfWidth], ...]
export function buildPath(pts, closed, spacing = 2) {
  const n = pts.length;
  const get = i => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const dense = [];
  const segs = closed ? n : n - 1;
  const SUB = 32;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let j = 0; j < SUB; j++) {
      const t = j / SUB;
      const [x, z] = catmull(p0, p1, p2, p3, t);
      const w = p1[2] + (p2[2] - p1[2]) * smooth(t);
      dense.push(x, z, w);
    }
  }
  if (!closed) dense.push(pts[n - 1][0], pts[n - 1][1], pts[n - 1][2]);
  if (closed) dense.push(dense[0], dense[1], dense[2]);
  // cumulative length
  const dn = dense.length / 3;
  const cum = new Float64Array(dn);
  for (let i = 1; i < dn; i++) {
    const dx = dense[i * 3] - dense[i * 3 - 3], dz = dense[i * 3 + 1] - dense[i * 3 - 2];
    cum[i] = cum[i - 1] + Math.hypot(dx, dz);
  }
  const L = cum[dn - 1];
  const ctrlS = [];
  for (let i = 0; i < n; i++) ctrlS.push(cum[Math.min(i * SUB, dn - 1)]);
  const m =Math.max(4, Math.round(L / spacing));
  const count = closed ? m : m + 1;
  const ds = L / m;
  const X = new Float64Array(count), Z = new Float64Array(count), W = new Float64Array(count);
  let k = 0;
  for (let i = 0; i < count; i++) {
    const s = i * ds;
    while (k < dn - 2 && cum[k + 1] < s) k++;
    const seg = cum[k + 1] - cum[k] || 1;
    const t = Math.min(1, Math.max(0, (s - cum[k]) / seg));
    X[i] = dense[k * 3] + (dense[k * 3 + 3] - dense[k * 3]) * t;
    Z[i] = dense[k * 3 + 1] + (dense[k * 3 + 4] - dense[k * 3 + 1]) * t;
    W[i] = dense[k * 3 + 2] + (dense[k * 3 + 5] - dense[k * 3 + 2]) * t;
  }
  const TX = new Float64Array(count), TZ = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    let a = i - 1, b = i + 1;
    if (closed) { a = (a + count) % count; b = b % count; } else { a = Math.max(0, a); b = Math.min(count - 1, b); }
    const dx = X[b] - X[a], dz = Z[b] - Z[a];
    const l = Math.hypot(dx, dz) || 1;
    TX[i] = dx / l; TZ[i] = dz / l;
  }
  return { closed, n: count, ds, L, x: X, z: Z, w: W, tx: TX, tz: TZ, hills: [], ideal: null, ctrlS };
}

// "at" values in track files are control-point positions: 3.5 = halfway from point 3 to point 4.
export function ctrlToS(P, at) {
  const n = P.ctrlS.length;
  const i = Math.floor(at), t = at - i;
  const a = P.ctrlS[((i % n) + n) % n];
  const bIdx = i + 1;
  const b = bIdx >= n ? (P.closed ? P.L : P.ctrlS[n - 1]) : P.ctrlS[bIdx];
  return wrapS(P, a + (b - a) * t);
}

export function wrapS(P, s) {
  if (!P.closed) return Math.max(0, Math.min(P.L, s));
  return ((s % P.L) + P.L) % P.L;
}

// Point on the path at distance s, plus lateral offset lat (positive = right side).
export function pointAt(P, s, lat = 0, out = {}) {
  s = wrapS(P, s);
  const f = s / P.ds;
  let i = Math.floor(f), t = f - i;
  let j = i + 1;
  if (P.closed) { i %= P.n; j %= P.n; } else if (j >= P.n) { i = P.n - 2; j = P.n - 1; t = 1; }
  const x = P.x[i] + (P.x[j] - P.x[i]) * t;
  const z = P.z[i] + (P.z[j] - P.z[i]) * t;
  let tx = P.tx[i] + (P.tx[j] - P.tx[i]) * t;
  let tz = P.tz[i] + (P.tz[j] - P.tz[i]) * t;
  const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
  // right vector for a heading (tx,tz) is (-tz, tx)
  out.x = x + -tz * lat; out.z = z + tx * lat;
  out.tx = tx; out.tz = tz;
  out.w = P.w[i] + (P.w[j] - P.w[i]) * t;
  out.s = s;
  return out;
}

// Nearest point on the path. Fills out: s, lat, dist, w, tx, tz, px, pz, i
export function project(P, x, z, out = {}) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < P.n; i += 3) {
    const dx = P.x[i] - x, dz = P.z[i] - z;
    const d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  let bi = 0, bt = 0, bpx = 0, bpz = 0;
  bd = Infinity;
  const last = P.closed ? P.n : P.n - 1;
  for (let k = best - 5; k <= best + 5; k++) {
    let i = k;
    if (P.closed) i = ((k % P.n) + P.n) % P.n;
    else if (i < 0 || i >= last) continue;
    const j = P.closed ? (i + 1) % P.n : i + 1;
    const ax = P.x[i], az = P.z[i], bx = P.x[j] - ax, bz = P.z[j] - az;
    let t = ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + bx * t, pz = az + bz * t;
    const d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d < bd) { bd = d; bi = i; bt = t; bpx = px; bpz = pz; }
  }
  const j = P.closed ? (bi + 1) % P.n : Math.min(P.n - 1, bi + 1);
  let tx = P.tx[bi] + (P.tx[j] - P.tx[bi]) * bt;
  let tz = P.tz[bi] + (P.tz[j] - P.tz[bi]) * bt;
  const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
  out.i = bi;
  out.s = (bi + bt) * P.ds;
  out.px = bpx; out.pz = bpz;
  out.tx = tx; out.tz = tz;
  out.lat = (x - bpx) * -tz + (z - bpz) * tx;
  out.dist = Math.sqrt(bd);
  out.w = P.w[bi] + (P.w[j] - P.w[bi]) * bt;
  return out;
}

// Road height at distance s. Paths with a baked height profile (P.hy) read it;
// otherwise the hill bumps are summed.
export function hillAt(P, s) {
  const hy = P.hy;
  if (hy) {
    s = wrapS(P, s);
    const f = s / P.ds;
    let i = Math.floor(f), j = i + 1;
    const t = f - i;
    if (P.closed) { i %= P.n; j %= P.n; } else { if (i >= P.n - 1) return hy[P.n - 1]; }
    return hy[i] + (hy[j] - hy[i]) * t;
  }
  return bumpsAt(P, s);
}

// Smooth hill bumps (h < 0 makes a valley).
export function bumpsAt(P, s) {
  let h = 0;
  for (const hl of P.hills) {
    let d = s - hl.c;
    if (P.closed) { if (d > P.L / 2) d -= P.L; if (d < -P.L / 2) d += P.L; }
    if (d > -hl.r && d < hl.r) h += hl.h * 0.5 * (1 + Math.cos(Math.PI * d / hl.r));
  }
  return h;
}

// Signed difference a-b along a closed loop of length L.
export function loopDelta(a, b, L) {
  let d = a - b;
  if (d > L / 2) d -= L;
  if (d < -L / 2) d += L;
  return d;
}
