// Turnip Valley: fields, orchards, barns, windmills, a steam train and balloons.
import * as THREE from 'three';
import { merge, geo, vtoon, toon, canvasTex } from '../toon.js';
import { critterGeo } from '../models.js';
import { box, ball, sph, cyl, cone, treeRound, poplar, bush, flowers, balloon, flock, train, steamLoco, wagon, hazeMat, hazy, tunnel, car } from './kit.js';

export default function farm(ctx) {
  const { I, M, S, H, rnd, dens, bounds, roadside, scatter, over, mover, ellipse, add, pointAt, hillAt, anim, th, group, shadows } = ctx;
  const { cx, cz, r: R } = bounds;
  const vt = vtoon();

  // white fence along the road, hay bales along the shortcut
  const post = merge([box('#8a5a32', [0, 0.65, 0], [0.28, 1.3, 0.28])]);
  const rail = merge([box('#f4efe4', [0, 0.55, 0], [0.12, 0.16, 1]), box('#f4efe4', [0, 1.0, 0], [0.12, 0.16, 1])]);
  const bale = merge([cyl('#e8c45a', [0, 0.7, 0], [1.4, 1.6, 1.4], [0, 0, Math.PI / 2], 10), cyl('#c89a35', [0, 0.7, 0], [1.42, 0.15, 1.42], [0, 0, Math.PI / 2], 10)]);
  const fence = (P, ex, every) => {
    for (let s = 0; s < P.L - every; s += every) for (const sd of [-1, 1]) {
      if (P === M && ctx.nearPit(s, 4, 4)) continue;
      const p = pointAt(P, s, sd * (pointAt(P, s).w + P.shoulder + ex)), p2 = pointAt(P, s + every, sd * (pointAt(P, s + every).w + P.shoulder + ex));
      if (ctx.insideOther(p.x, p.z, P)) continue;
      const y = H(p.x, p.z), dx = p2.x - p.x, dz = p2.z - p.z;
      I.add(post, vt, [p.x, y, p.z]);
      I.add(rail, vt, [(p.x + p2.x) / 2, (y + H(p2.x, p2.z)) / 2, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz)], null, [0, Math.atan2(dx, dz), 0]);
    }
  };
  fence(M, 2.2, 4);
  if (S) roadside(S, 4, 0.6, (x, y, z, yaw, sd, s) => { if (s > 10 && s < S.L - 10) I.add(bale, vt, [x, y, z], yaw); });

  // lots of trees, orchards and hedges close to the road so you only see the next bit of track
  const trees = [treeRound(), treeRound('#4a8a34', '#5a9a3e', '#3e7a30'), treeRound('#6a9a3a', '#7aaa44', '#5a8a30')];
  const pop = poplar();
  scatter(260 * dens, 6, 60, (x, y, z, r) => I.add(trees[Math.floor(r() * 3)], vt, [x, y, z], r() * 6, 0.8 + r() * 0.7));
  scatter(180 * dens, 60, 200, (x, y, z, r) => I.add(r() < 0.6 ? trees[Math.floor(r() * 3)] : pop, vt, [x, y, z], r() * 6, 0.9 + r() * 0.8));
  // poplar rows along some straights
  roadside(M, 9, 7, (x, y, z, yaw, sd, s) => { if (Math.floor(s / 120) % 3 === 0 && Math.abs(ctx.turnAt(s)) < 0.3) I.add(pop, vt, [x, y, z], s, 0.9 + ((s * 7) % 5) / 10); });
  const hedge = bush('#3e6e2a', '#4a7a30');
  roadside(M, 3.2, 4.2, (x, y, z, yaw, sd, s) => { if (Math.floor(s / 60) % 4 === 1) I.add(hedge, vt, [x, y, z], s, [0.9, 0.8, 0.9]); });
  const stack = merge([cyl('#e8c45a', [0, 1.6, 0], [5, 3.2, 5], null, 10), cone('#d9b04a', [0, 4.2, 0], [5.2, 2.2, 5.2], null, 10)]);
  scatter(40 * dens, 10, 90, (x, y, z, r) => I.add(stack, vt, [x, y, z], r() * 6, 0.7 + r() * 0.5));
  const turnip = merge([sph('#f6f0ff', [0, 1.6, 0], [3.4, 3, 3.4]), sph('#a24fd0', [0, 2.6, 0], [3.0, 1.8, 3.0]), cone('#4fb83a', [0, 4.6, 0], [0.8, 3, 0.8], [0.3, 0, 0.2]), cone('#3a9a2a', [0.5, 4.4, 0], [0.8, 2.6, 0.8], [0, 0, -0.5]), cone('#5fd04a', [-0.5, 4.3, 0.2], [0.8, 2.4, 0.8], [0.2, 0, 0.6])]);
  scatter(16, 6, 50, (x, y, z, r) => I.add(turnip, vt, [x, y, z], r() * 6, 0.9 + r() * 1.2));
  const fl = ['#ffcf1f', '#e0402c', '#f4f4f4', '#e070a0', '#7a4ab0'].map(flowers);
  scatter(260 * dens, 1, 22, (x, y, z, r) => I.add(fl[Math.floor(r() * fl.length)], vt, [x, y, z], r() * 6, 0.9 + r() * 0.6));
  const sunflower = merge([cyl('#3e9a32', [0, 1.4, 0], [0.14, 2.8, 0.14], null, 5), cyl('#ffcf1f', [0, 2.9, 0.05], [1.2, 0.15, 1.2], [Math.PI / 2.4, 0, 0], 12), cyl('#6b3a1a', [0, 2.93, 0.12], [0.55, 0.1, 0.55], [Math.PI / 2.4, 0, 0], 8), ball('#3e9a32', [0.3, 1.2, 0], [0.6, 0.12, 0.3], [0, 0, 0.4])]);
  // sunflower fields: blocks of rows
  for (let f = 0; f < 5; f++) {
    let spot = null;
    for (let t = 0; t < 200 && !spot; t++) { const x = cx + (rnd() - 0.5) * R * 1.4, z = cz + (rnd() - 0.5) * R * 1.4, q = ctx.queryTrack(ctx.T, x, z); if (q.dist - q.limit > 14 && q.dist - q.limit < 40) spot = { x, z, a: Math.atan2(q.tx, q.tz) }; }
    if (!spot) continue;
    for (let i = -5; i <= 5; i++) for (let j = -3; j <= 3; j++) {
      const lx = i * 1.6, lz = j * 2.2, x = spot.x + lx * Math.cos(spot.a) + lz * Math.sin(spot.a), z = spot.z - lx * Math.sin(spot.a) + lz * Math.cos(spot.a);
      const q = ctx.queryTrack(ctx.T, x, z); if (q.dist < q.limit + 2) continue;
      I.add(sunflower, vt, [x, H(x, z), z], spot.a + (rnd() - 0.5) * 0.3, 0.85 + rnd() * 0.3);
    }
  }
  // animals in little herds
  const cow = critterGeo('#ffffff', '#2b2b2b'), brown = critterGeo('#8a5a32', '#f4efe4'), sheep = critterGeo('#fbf6ea', '#3e3742'), pig = critterGeo('#ffa3b8', '#e07a92');
  for (let h = 0; h < 10; h++) scatter(1, 8, 50, (x, y, z, r) => {
    const kind = [cow, brown, sheep, pig][h % 4];
    for (let i = 0; i < 6; i++) { const ax = x + (r() - 0.5) * 16, az = z + (r() - 0.5) * 16, q = ctx.queryTrack(ctx.T, ax, az); if (q.dist - q.limit < 3) continue; I.add(kind, vt, [ax, H(ax, az), az], r() * 6, 0.9 + r() * 0.3); }
  });
  // scarecrows and parked tractors
  const scare = merge([cyl('#7a4f2c', [0, 1.6, 0], [0.18, 3.2, 0.18], null, 5), cyl('#7a4f2c', [0, 2.5, 0], [0.14, 2.6, 0.14], [0, 0, Math.PI / 2], 5), box('#3a6ab0', [0, 2.1, 0], [1.2, 1.2, 0.5]), sph('#e8c45a', [0, 3.2, 0], [0.8, 0.8, 0.8]), cone('#8a5a32', [0, 3.75, 0], [1.4, 0.6, 1.4], null, 10)]);
  scatter(16, 5, 30, (x, y, z, r) => I.add(scare, vt, [x, y, z], r() * 6, 1));
  const tractorG = merge([box('#d0302a', [0, 1.3, 0.4], [1.8, 1.2, 2.6]), box('#d0302a', [0, 2.3, -0.5], [1.6, 1.4, 1.4]), box('#7fc0e0', [0, 2.4, -0.5], [1.65, 0.8, 1.2]), cyl('#2a2a2a', [0, 1.1, -0.9], [2.6, 0.9, 2.6], [0, 0, Math.PI / 2], 12), cyl('#2a2a2a', [0, 0.6, 1.3], [2.2, 0.6, 1.2], [0, 0, Math.PI / 2], 10), cyl('#555', [0.5, 2.6, 1.2], [0.2, 1.4, 0.2], null, 6)]);
  scatter(5, 10, 40, (x, y, z, r) => I.add(tractorG, vt, [x, y, z], r() * 6, 1.3));

  // farmhouses with smoking chimneys
  const house = merge([box('#f2e6c8', [0, 2.2, 0], [8, 4.4, 6]), { geo: new THREE.CylinderGeometry(4.8, 4.8, 8.6, 3, 1).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), color: '#b8402c', pos: [0, 5.6, 0], scale: [1, 0.55, 0.78] },
    box('#7a5030', [0, 1.2, 3.02], [1.4, 2.4, 0.08]), box('#9ad0f0', [-2.6, 2.6, 3.02], [1.4, 1.2, 0.06]), box('#9ad0f0', [2.6, 2.6, 3.02], [1.4, 1.2, 0.06]), box('#8a6a5a', [2.4, 7, 0], [0.9, 2.6, 0.9])]);
  scatter(7, 18, 60, (x, y, z, r, q) => { const yaw = Math.atan2(q.px - x, q.pz - z); I.add(house, vt, [x, y, z], yaw, 1); anim.smoke.push({ x: x + Math.cos(yaw) * 2.4, y: y + 8.6, z: z - Math.sin(yaw) * 2.4, small: true }); });

  // the barn over the shortcut, and its silo
  if (S) {
    const mid = pointAt(S, S.L * 0.5);
    const half = S.w[Math.floor(S.n / 2)] + S.shoulder + 1.2, len = 20, hgt = 7;
    const barn = merge([
      box('#c8322b', [-half - 0.4, hgt / 2, 0], [0.8, hgt, len]), box('#c8322b', [half + 0.4, hgt / 2, 0], [0.8, hgt, len]),
      { geo: new THREE.CylinderGeometry(half + 1.6, half + 1.6, len + 1.5, 3, 1).rotateX(-Math.PI / 2), color: '#6b2d2a', pos: [0, hgt + (half + 1.6) * 0.5, 0], scale: [1, 0.7, 1] },
      box('#ffffff', [-half - 0.4, hgt / 2, len / 2 + 0.05], [1.0, hgt, 0.3]), box('#ffffff', [half + 0.4, hgt / 2, len / 2 + 0.05], [1.0, hgt, 0.3]),
      box('#ffffff', [-half - 0.4, hgt / 2, -len / 2 - 0.05], [1.0, hgt, 0.3]), box('#ffffff', [half + 0.4, hgt / 2, -len / 2 - 0.05], [1.0, hgt, 0.3]),
      box('#ffffff', [0, hgt + 0.2, len / 2], [half * 2 + 1.6, 0.5, 0.3]), box('#ffffff', [0, hgt + 0.2, -len / 2], [half * 2 + 1.6, 0.5, 0.3]),
      box('#c8322b', [0, hgt + 2, len / 2 - 0.2], [half * 2 + 0.8, 3.6, 0.4]), box('#c8322b', [0, hgt + 2, -len / 2 + 0.2], [half * 2 + 0.8, 3.6, 0.4]),
    ]);
    const bm = new THREE.Mesh(barn, vt);
    add(bm, mid.x, hillAt(S, mid.s) - 0.1, mid.z, Math.atan2(mid.tx, mid.tz));
    const sp = pointAt(S, S.L * 0.5, half + 9);
    add(new THREE.Mesh(merge([cyl('#cfd6e0', [0, 7, 0], [6, 14, 6], null, 12), sph('#9aa6b8', [0, 14, 0], [6, 4, 6])]), vt), sp.x, H(sp.x, sp.z), sp.z);
  }

  // windmills on the high ground, sails turning
  const tower = merge([cyl('#f4efe4', [0, 7, 0], [5, 14, 5], null, 8), cone('#c8322b', [0, 15.5, 0], [6, 3.5, 6], null, 8), box('#6b3a1a', [0, 2, 2.4], [1.6, 3, 0.3])]);
  const sails = merge([0, 1, 2, 3].map(i => ({ ...box('#fff8e6', [Math.sin(i * Math.PI / 2) * 3.6, Math.cos(i * Math.PI / 2) * 3.6, 0], [1.5, 7.2, 0.2]), rot: [0, 0, -i * Math.PI / 2] })).concat([box('#6b3a1a', [0, 0, 0], [0.5, 15, 0.3]), box('#6b3a1a', [0, 0, 0], [15, 0.5, 0.3])]));
  let mills = 0;
  for (let t = 0; t < 600 && mills < 3; t++) {
    const x = cx + (rnd() - 0.5) * R * 1.3, z = cz + (rnd() - 0.5) * R * 1.3, q = ctx.queryTrack(ctx.T, x, z), e = q.dist - q.limit;
    if (e < 22 || e > 70 || H(x, z) < 8) continue;
    const y = H(x, z), yaw = Math.atan2(q.px - x, q.pz - z);
    add(new THREE.Mesh(tower, vt), x, y, z, yaw);
    const sm = new THREE.Mesh(sails, vt);
    const pivot = new THREE.Group(); pivot.position.set(x + Math.sin(yaw) * 2.8, y + 13, z + Math.cos(yaw) * 2.8); pivot.rotation.y = yaw; pivot.add(sm); group.add(pivot); sm.castShadow = shadows;
    anim.spin.push({ m: sm, axis: 'z', speed: 0.7 + mills * 0.2 });
    mills++;
  }

  // a tunnel through the bank in the river valley
  const tS = ctx.pickStretch(44, s => -hillAt(M, s));
  if (tS >= 0) tunnel(ctx, M, tS, tS + 44, { color: '#9a8a72', heap: '#5f8a3c', height: 0.72 });

  // gateways over the road: a timber gantry with a turnip sign, and a hay-bale arch
  const signTex = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#7a4f2c'; g.fillRect(0, 0, w, h); g.fillStyle = '#9a6a3c'; for (let y = 8; y < h; y += 28) g.fillRect(0, y, w, 4);
    g.font = '900 60px "Russo One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9a0'; g.fillText('TURNIP VALLEY', w / 2, h / 2 + 4);
  });
  const gateAt = [ctx.T.L * 0.22, ctx.T.L * 0.62];
  gateAt.forEach((s, i) => over(s, W => {
    const g = new THREE.Group();
    if (i === 0) {
      for (const sd of [-1, 1]) { const m = new THREE.Mesh(merge([box('#7a4f2c', [0, 4.5, 0], [0.9, 9, 0.9]), box('#5a3a22', [sd * -0.9, 2, 0], [1.6, 0.3, 0.3], [0, 0, sd * 0.7])]), vt); m.position.x = sd * (W + 0.5); g.add(m); }
      const beam = new THREE.Mesh(geo.box(), toon('#5a3a22')); beam.scale.set(W * 2 + 3, 0.7, 0.7); beam.position.y = 8.6; g.add(beam);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.2, W * 0.3), new THREE.MeshStandardMaterial({ map: signTex, side: THREE.DoubleSide })); sign.position.y = 7; g.add(sign);
    } else {
      for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(bale, vt); m.position.set(sd * (W + 1.2), k * 1.45, 0); m.rotation.y = Math.PI / 2; m.scale.set(1, 1, 1.2); g.add(m); }
      for (let k = -Math.ceil(W); k <= Math.ceil(W); k += 2.2) { const m = new THREE.Mesh(bale, vt); m.position.set(k, 5.8, 0); m.rotation.y = Math.PI / 2; g.add(m); }
    }
    return g;
  }));

  // hot-air balloons drifting over the valley
  const bc = [['#e0402c', '#f2c230'], ['#2f7fb0', '#f4f4f4'], ['#3aa86a', '#f2c230'], ['#e070a0', '#7a4ab0'], ['#ff8a2a', '#2f7fb0']];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(balloon(...bc[i % bc.length]), vt);
    const x = cx + (rnd() - 0.5) * R * 1.4, z = cz + (rnd() - 0.5) * R * 1.4, y = 40 + rnd() * 40;
    m.position.set(x, y, z); group.add(m);
    anim.float.push({ m, x, y, z, ph: rnd() * 6, amp: 3, drift: 12 + rnd() * 14 });
  }
  // birds circling
  for (let i = 0; i < 3; i++) {
    const pivot = new THREE.Group(); pivot.position.set(cx + (rnd() - 0.5) * R, 30 + rnd() * 15, cz + (rnd() - 0.5) * R);
    const f = new THREE.Mesh(flock(9, '#2a2a2a'), vt); f.position.x = 30 + rnd() * 20; pivot.add(f); group.add(pivot);
    anim.spin.push({ m: pivot, axis: 'y', speed: 0.25 + rnd() * 0.15 });
  }

  // a steam train on a loop round the valley, with its rails
  const loop = ellipse(R * 0.82, R * 0.78, 64);
  const tr = train(steamLoco(), wagon(), 5);
  mover(tr, loop, 15, 7, { yOff: 0.3 });
  const tie = merge([box('#5a3c22', [0, 0.1, 0], [3, 0.2, 0.5]), box('#8a8f98', [-0.75, 0.25, 0], [0.12, 0.12, 2.2]), box('#8a8f98', [0.75, 0.25, 0], [0.12, 0.12, 2.2])]);
  for (let i = 0; i < loop.length; i++) {
    const [ax, az] = loop[i], [bx, bz] = loop[(i + 1) % loop.length], l = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < l; d += 2) { const x = ax + (bx - ax) * d / l, z = az + (bz - az) * d / l; I.add(tie, vt, [x, H(x, z) + 0.05, z], Math.atan2(bx - ax, bz - az)); }
  }
  anim.smoke.push({ follow: tr[0], small: true, up: 4 });
  // a farm truck on the country lane round the far fields
  mover([new THREE.Mesh(car('#2f7fb0', '#f4f4f4'), vt), new THREE.Mesh(car('#e8c45a'), vt)], ellipse(R * 0.68, R * 0.64, 48, cx, cz, 0.4), 11, 40, { yOff: 0 });

  // rolling hills on the horizon
  const hm = hazeMat();
  const hillG = merge([sph(hazy('#6a9a44', th.fog, 0.35), [0, 0, 0], [1, 1, 1])]);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rnd() * 0.2, rr = R * 1.05 + rnd() * 80;
    I.add(hillG, hm, [cx + Math.cos(a) * rr, -10, cz + Math.sin(a) * rr], rnd() * 6, [160 + rnd() * 90, 40 + rnd() * 40, 120 + rnd() * 70]);
  }
}
