// Frostbite Peaks: cliffs, pine forest, a ski lift with moving chairs, a gondola, chalets and a frozen lake.
import * as THREE from 'three';
import { merge, geo, vtoon, toon } from '../toon.js';
import { DARK } from '../models.js';
import { box, ball, sph, cyl, cone, pine, rock, hazeMat, hazy, tunnel } from './kit.js';

export default function snow(ctx) {
  const { I, M, S, H, rnd, dens, bounds, roadside, scatter, over, mover, ellipse, add, pointAt, hillAt, anim, th, group } = ctx;
  const { cx, cz, r: R } = bounds;
  const vt = vtoon();

  // snow banks and marker poles along the road
  const bank = merge([sph('#ffffff', [0, 0.3, 0], [3.2, 1.6, 3.2])]);
  const pole = merge([cyl('#e83b3b', [0, 1.2, 0], [0.25, 0.8, 0.25], null, 6), cyl('#ffffff', [0, 2.0, 0], [0.25, 0.8, 0.25], null, 6), cyl('#e83b3b', [0, 2.8, 0], [0.25, 0.8, 0.25], null, 6)]);
  roadside(M, 4, 0.9, (x, y, z, yaw, sd, s) => {
    I.add(bank, vt, [x, y, z], s, 0.8 + ((s * 7) % 5) / 10);
    if (s % 16 < 4) I.add(pole, vt, [x, y, z]);
  });
  // thick pine forest climbing the slopes
  const pines = [pine(true), pine(true, ['#24684a', '#2d7a4f', '#358a59']), pine(false, ['#2a6a48', '#327a52', '#3a8a5c'])];
  scatter(420 * dens, 4, 70, (x, y, z, r) => I.add(pines[Math.floor(r() * 3)], vt, [x, y, z], r() * 6, 0.7 + r() * 0.9));
  scatter(260 * dens, 70, 220, (x, y, z, r) => I.add(pines[Math.floor(r() * 2)], vt, [x, y, z], r() * 6, 0.9 + r() * 1.1));
  const rk = merge([{ geo: geo.dodec(), color: '#7d8aa0', pos: [0, 0.8, 0], scale: [3, 2.2, 3] }, { geo: geo.sph(0), color: '#ffffff', pos: [0, 1.9, 0], scale: [2.4, 0.8, 2.4] }]);
  scatter(90 * dens, 4, 120, (x, y, z, r) => I.add(rk, vt, [x, y, z], r() * 6, 0.6 + r() * 1.6));
  // big cliff boulders right beside the road on the outside of bends
  const crag = rock('#6f7d94', [7, 9, 6]);
  for (let s = 0; s < ctx.T.L; s += 14) {
    const d = ctx.turnAt(s);
    if (Math.abs(d) < 0.4 || ctx.nearPit(s)) continue;
    const sd = d > 0 ? 1 : -1, p = pointAt(M, s), q = pointAt(M, s, sd * (p.w + M.shoulder + 9));
    if (ctx.insideOther(q.x, q.z, M)) continue;
    I.add(crag, vt, [q.x, H(q.x, q.z) - 1, q.z], s, 0.8 + (s % 5) / 5);
  }
  const snowman = merge([sph('#ffffff', [0, 1.1, 0], [2.4, 2.2, 2.4]), sph('#ffffff', [0, 2.7, 0], [1.7, 1.6, 1.7]), sph('#ffffff', [0, 3.9, 0], [1.2, 1.2, 1.2]),
    cone('#ff7a1a', [0, 3.9, 0.75], [0.25, 0.8, 0.25], [Math.PI / 2, 0, 0], 6), ball(DARK, [-0.22, 4.1, 0.5], [0.15, 0.15, 0.1]), ball(DARK, [0.22, 4.1, 0.5], [0.15, 0.15, 0.1]),
    cyl('#2b2b2b', [0, 4.6, 0], [0.9, 0.8, 0.9], null, 10), cyl('#2b2b2b', [0, 4.25, 0], [1.4, 0.1, 1.4], null, 10), cyl('#e83b3b', [0, 3.35, 0], [1.3, 0.3, 1.3], null, 10)]);
  scatter(20, 3, 20, (x, y, z, r, q) => I.add(snowman, vt, [x, y, z], Math.atan2(q.px - x, q.pz - z), 0.9 + r() * 0.4));

  // the ice cave: a tunnel of blue ice through the mountain
  if (S) tunnel(ctx, S, 16, S.L - 16, { color: '#9fdcff', heap: '#eef4fb', lamps: '#bff4ff', height: 0.8, heapScale: 1.4 });
  // a rock tunnel on the main road near the summit
  const tS = ctx.pickStretch(44, s => hillAt(M, s) - Math.abs(ctx.turnAt(s)) * 20);
  if (tS >= 0) tunnel(ctx, M, tS, tS + 44, { color: '#7d8aa0', heap: '#eef4fb', height: 0.75 });
  // snow sheds with icicles over the switchbacks
  const shedS = [ctx.T.L * 0.33, ctx.T.L * 0.42];
  for (const s0 of shedS) for (let s = s0; s < s0 + 24; s += 4) over(s, W => {
    const g = new THREE.Group();
    for (const sd of [-1, 1]) { const m = new THREE.Mesh(merge([box('#6b4423', [0, 3.5, 0], [0.7, 7, 0.7])]), vt); m.position.x = sd * (W + 0.3); g.add(m); }
    const roof = new THREE.Mesh(merge([box('#5a3a22', [0, 7.2, 0], [W * 2 + 2, 0.6, 4.2]), box('#ffffff', [0, 7.9, 0], [W * 2 + 2.4, 0.9, 4.4]), ...[-0.7, -0.3, 0.2, 0.6].map(f => cone('#d8f0ff', [f * W * 2, 6.3, 2], [0.4, 1.4, 0.4], [Math.PI, 0, 0], 5))]), vt);
    g.add(roof);
    return g;
  });

  // ski lift with chairs that move, from the valley up a slope
  const pylon = merge([box('#5a6070', [0, 8, 0], [0.7, 16, 0.7]), box('#5a6070', [0, 16, 0], [6, 0.5, 0.6])]);
  const chairG = merge([box('#d0302a', [0, -2, 0], [1.6, 0.25, 0.8]), box('#d0302a', [0, -1.5, -0.35], [1.6, 0.8, 0.15]), cyl('#3a3f4a', [0, -1, 0], [0.08, 2, 0.08], null, 4), ball('#2f7fb0', [-0.4, -1.4, 0.1], [0.5, 0.8, 0.5]), ball('#f2c8a0', [-0.4, -0.85, 0.1], [0.36, 0.36, 0.36])]);
  let best = null;
  for (let i = 0; i < 500 && !best; i++) {
    const x = cx + (rnd() - 0.5) * R * 1.3, z = cz + (rnd() - 0.5) * R * 1.3, q = ctx.queryTrack(ctx.T, x, z);
    const ang = rnd() * Math.PI * 2, x2 = x + Math.cos(ang) * 170, z2 = z + Math.sin(ang) * 170;
    let ok = q.dist - q.limit > 16;
    for (let t = 0; t <= 1 && ok; t += 0.05) { const qq = ctx.queryTrack(ctx.T, x + (x2 - x) * t, z + (z2 - z) * t); if (qq.dist - qq.limit < 12) ok = false; }
    if (ok) best = { x, z, x2, z2, ang };
  }
  if (best) {
    const n = 8, yaw = -best.ang + Math.PI / 2;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), x = best.x + (best.x2 - best.x) * t, z = best.z + (best.z2 - best.z) * t; I.add(pylon, vt, [x, H(x, z), z], yaw); }
    const ox = Math.sin(best.ang) * 2.6, oz = -Math.cos(best.ang) * 2.6;
    const pts = [[best.x + ox, best.z + oz], [best.x2 + ox, best.z2 + oz], [best.x2 - ox, best.z2 - oz], [best.x - ox, best.z - oz]];
    const chairs = Array.from({ length: 16 }, () => new THREE.Mesh(chairG, vt));
    // cable height: straight line between the pylon tops
    const ya = H(best.x, best.z) + 16, yb = H(best.x2, best.z2) + 16;
    mover(chairs, pts, 3, 22, { y: 0, yOff: 0 });
    const mv = anim.movers[anim.movers.length - 1];
    for (let i = 0; i < mv.n; i++) {
      const d = Math.hypot(mv.x[i] - best.x, mv.z[i] - best.z) / 170;
      mv.y[i] = ya + (yb - ya) * Math.min(1, d);
    }
    // the cable itself
    const cable = new THREE.Mesh(geo.box(), toon('#2a2a2a'));
    const L = Math.hypot(best.x2 - best.x, best.z2 - best.z, yb - ya);
    for (const sd of [-1, 1]) {
      const c = cable.clone(); c.scale.set(0.08, 0.08, L);
      c.position.set((best.x + best.x2) / 2 + ox * sd, (ya + yb) / 2, (best.z + best.z2) / 2 + oz * sd);
      c.lookAt(best.x2 + ox * sd, yb, best.z2 + oz * sd);
      group.add(c);
    }
    // stations at both ends
    const station = merge([box('#8a5a32', [0, 2, 0], [8, 4, 6]), cone('#f4f8ff', [0, 5.2, 0], [12, 2.6, 9], [0, Math.PI / 4, 0], 4)]);
    I.add(station, vt, [best.x - Math.cos(best.ang) * 6, H(best.x, best.z), best.z - Math.sin(best.ang) * 6], yaw);
    I.add(station, vt, [best.x2 + Math.cos(best.ang) * 6, H(best.x2, best.z2), best.z2 + Math.sin(best.ang) * 6], yaw);
  }
  // skiers zig-zagging down a far slope
  const skier = merge([ball('#e0402c', [0, 1.1, 0], [0.6, 1, 0.5]), ball('#f2c8a0', [0, 1.8, 0], [0.42, 0.42, 0.42]), cone('#2f7fb0', [0, 2.15, 0], [0.45, 0.4, 0.45], null, 6), box('#2a2a2a', [-0.2, 0.08, 0], [0.12, 0.06, 1.8]), box('#2a2a2a', [0.2, 0.08, 0], [0.12, 0.06, 1.8])]);
  for (let k = 0; k < 3; k++) {
    const ox = cx + Math.cos(k * 2.1) * R * 0.85, oz = cz + Math.sin(k * 2.1) * R * 0.85;
    const pts = []; for (let i = 0; i < 24; i++) { const t = i / 24, a = t * Math.PI * 2; pts.push([ox + Math.sin(a * 3) * 18 + Math.cos(a) * 30, oz + Math.sin(a) * 60]); }
    mover(Array.from({ length: 3 }, (_, i) => new THREE.Mesh(skier, vt)), pts, 9, 50, { yOff: 0 });
  }

  // chalets with smoking chimneys and a frozen lake with skaters
  const cabin = merge([box('#8a5a32', [0, 1.8, 0], [6, 3.6, 5]), cone('#f4f8ff', [0, 4.8, 0], [8.6, 2.8, 7], [0, Math.PI / 4, 0], 4), box('#6b4423', [1.6, 5, 0], [0.8, 2.4, 0.8]), box('#ffd98a', [-1.2, 2, 2.52], [1.4, 1.1, 0.05]), box('#ffd98a', [1.4, 2, 2.52], [1.0, 1.1, 0.05]), box('#4a2e1a', [0, 1.2, 2.52], [1, 2.4, 0.05]), box('#6b4423', [0, 0.3, 3.4], [6.4, 0.3, 1.8])]);
  scatter(12, 10, 50, (x, y, z, r, q) => { const yaw = Math.atan2(q.px - x, q.pz - z); I.add(cabin, vt, [x, y, z], yaw, 1); anim.smoke.push({ x: x + Math.cos(yaw) * 1.6, y: y + 6.4, z: z - Math.sin(yaw) * 1.6, small: true }); });
  scatter(1, 40, 90, (x, y, z) => {
    const lake = new THREE.Mesh(new THREE.CircleGeometry(30, 32), new THREE.MeshStandardMaterial({ color: '#bfe8ff', roughness: 0.06, metalness: 0.25 }));
    lake.rotation.x = -Math.PI / 2; lake.position.set(x, y + 1.2, z); lake.receiveShadow = true; group.add(lake);
    const skater = merge([ball('#7a4ab0', [0, 1.1, 0], [0.6, 1, 0.5]), ball('#f2c8a0', [0, 1.8, 0], [0.42, 0.42, 0.42]), cone('#f2c230', [0, 2.15, 0], [0.45, 0.4, 0.45], null, 6)]);
    mover(Array.from({ length: 4 }, () => new THREE.Mesh(skater, vt)), ellipse(18, 12, 24, x, z), 5, 14, { y: y + 1.25 });
  }, {});
  // a gondola cabin gliding to the far peak
  const gond = merge([box('#d0302a', [0, -2.4, 0], [2.6, 2.4, 2.6]), box('#9ad0f0', [0, -2.1, 0], [2.64, 1, 2.2]), cyl('#3a3f4a', [0, -0.6, 0], [0.12, 1.6, 0.12], null, 4)]);
  const gpts = [[cx - R * 0.9, cz - R * 0.2], [cx + R * 0.1, cz - R * 1.1]];
  mover([new THREE.Mesh(gond, vt), new THREE.Mesh(gond, vt)], [gpts[0], gpts[1], [gpts[1][0] + 5, gpts[1][1] + 5], [gpts[0][0] + 5, gpts[0][1] + 5]], 6, 120, { y: 90 });

  // huge mountains on the horizon
  const hm = hazeMat();
  const mountain = merge([cone(hazy('#8a9ab5', th.fog, 0.3), [0, 0.5, 0], [1, 1, 1], null, 7), cone(hazy('#ffffff', th.fog, 0.15), [0, 0.82, 0], [0.38, 0.36, 0.38], null, 7)]);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rnd() * 0.3, rr = R * 1.1 + rnd() * 90;
    I.add(mountain, hm, [cx + Math.cos(a) * rr, -8, cz + Math.sin(a) * rr], rnd() * 6, [180 + rnd() * 100, 170 + rnd() * 120, 180 + rnd() * 100]);
  }
}
