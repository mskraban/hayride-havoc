// Gatorbelly Bayou: muddy levees through cypress swamp, gators, stilt shacks, a paddle steamer and an old mill.
import * as THREE from 'three';
import { merge, geo, vtoon, toon, canvasTex } from '../toon.js';
import { box, ball, sph, cyl, cone, bush, deadTree, boat, flock, car } from './kit.js';

const MOSS = '#8a9a6a';

function cypress(r, h) {
  const P = [cone('#5a4a36', [0, 1.2, 0], [2.6, 2.4, 2.6], null, 7), cyl('#5a4a36', [0, h / 2, 0], [0.9, h, 0.9], null, 7)];
  const tops = 3 + Math.floor(r() * 3);
  for (let i = 0; i < tops; i++) {
    const a = r() * 6.28, d = 1 + r() * 2.5, y = h - r() * 3;
    P.push(cyl('#5a4a36', [Math.cos(a) * d / 2, y - 1, Math.sin(a) * d / 2], [0.3, 2.6, 0.3], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], 5));
    P.push(sph(i % 2 ? '#4a6a2e' : '#5a7a34', [Math.cos(a) * d, y + 0.6, Math.sin(a) * d], [4.6, 2.8, 4.6]), sph(i % 2 ? '#5a7a34' : '#4a6a2e', [Math.cos(a) * d + 0.8, y + 1.6, Math.sin(a) * d - 0.5], [3, 2, 3]));
    for (let k = 0; k < 3; k++) P.push(box(MOSS, [Math.cos(a) * d + (r() - 0.5) * 3, y - 1.6, Math.sin(a) * d + (r() - 0.5) * 3], [0.25, 2.6 + r() * 1.6, 0.25]));
  }
  return merge(P);
}

export default function swamp(ctx) {
  const { I, M, S, H, rnd, dens, bounds, roadside, scatter, over, mover, ellipse, add, pointAt, hillAt, anim, th, group, addStrip, strip, shadows } = ctx;
  const { cx, cz, r: R } = bounds;
  const vt = vtoon();

  // murky water everywhere off the levee
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: '#4a5a2c', roughness: 0.14, metalness: 0.12, transparent: true, opacity: 0.9 }));
  water.rotation.x = -Math.PI / 2; water.position.set(cx, th.water, cz); water.receiveShadow = shadows;
  group.add(water);
  anim.water = water.material;

  // log rails and stakes along the levee, lanterns now and then
  const stake = merge([cyl('#5a4028', [0, 0.7, 0], [0.32, 1.4, 0.32], null, 6), cone('#5a4028', [0, 1.5, 0], [0.32, 0.3, 0.32], null, 6)]);
  const log = merge([cyl('#6a4a2c', [0, 0.55, 0], [0.42, 1, 0.42], [Math.PI / 2, 0, 0], 7)]);
  const lantern = merge([cyl('#3a2a1a', [0, 1.6, 0], [0.16, 3.2, 0.16], null, 5), box('#3a2a1a', [0.5, 3.1, 0], [1.1, 0.12, 0.12]), box('#2a2a2a', [0.95, 2.6, 0], [0.5, 0.7, 0.5])]);
  const glow = new THREE.MeshBasicMaterial({ color: '#ffc860' }); glow.userData.noShadow = true;
  const glowG = new THREE.BoxGeometry(0.36, 0.5, 0.36);
  for (let s = 0; s < ctx.T.L - 4; s += 4) for (const sd of [-1, 1]) {
    if (ctx.nearPit(s, 3, 3)) continue;
    const p = pointAt(M, s, sd * (pointAt(M, s).w + M.shoulder + 0.8)), p2 = pointAt(M, s + 4, sd * (pointAt(M, s + 4).w + M.shoulder + 0.8));
    if (ctx.insideOther(p.x, p.z, M)) continue;
    const y = hillAt(M, s), dx = p2.x - p.x, dz = p2.z - p.z;
    I.add(stake, vt, [p.x, y, p.z], s);
    if ((s / 4) % 5 !== 2) I.add(log, vt, [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz)], null, [0, Math.atan2(dx, dz), 0]);
    if (s % 40 < 4 && sd > 0 || s % 40 > 18 && s % 40 < 22 && sd < 0) {
      const yaw = Math.atan2(p.tx, p.tz) + (sd > 0 ? Math.PI / 2 : -Math.PI / 2);
      I.add(lantern, vt, [p.x, y, p.z], yaw);
      I.add(glowG, glow, [p.x + Math.sin(yaw) * 0.95, y + 2.55, p.z + Math.cos(yaw) * 0.95]);
    }
  }

  // cypress trees standing in the water, dead trees and bushes on the islands
  const cyps = [cypress(rnd, 13), cypress(rnd, 16), cypress(rnd, 11), cypress(rnd, 19)];
  scatter(300 * dens, 3, 70, (x, y, z, r) => I.add(cyps[Math.floor(r() * 4)], vt, [x, Math.min(y, th.water) - 0.3, z], r() * 6, 0.8 + r() * 0.6), { wet: true });
  scatter(220 * dens, 70, 220, (x, y, z, r) => I.add(cyps[Math.floor(r() * 4)], vt, [x, Math.min(y, th.water) - 0.3, z], r() * 6, 1 + r() * 0.7), { wet: true });
  const dead = deadTree('#4a4034');
  scatter(70 * dens, 4, 90, (x, y, z, r) => I.add(dead, vt, [x, Math.min(y, th.water) - 0.2, z], r() * 6, 0.9 + r() * 0.8), { wet: true });
  const shrub = bush('#4a6a2e', '#3a5a26');
  scatter(160 * dens, 1, 60, (x, y, z, r) => I.add(shrub, vt, [x, y, z], r() * 6, 0.7 + r() * 0.8));
  // lily pads and reeds in the water
  const pad = merge([cyl('#4f7a2e', [0, 0.02, 0], [1.6, 0.04, 1.6], null, 9), ball('#f4b8d0', [0.3, 0.2, 0.2], [0.4, 0.3, 0.4])]);
  const pad2 = merge([cyl('#5a8a34', [0, 0.02, 0], [1.2, 0.04, 1.2], null, 9)]);
  scatter(260 * dens, 2, 60, (x, y, z, r) => I.add(r() < 0.3 ? pad : pad2, vt, [x, th.water + 0.05, z], r() * 6, 0.8 + r() * 1.2), { wet: true, wetOnly: true });
  const cattail = merge(Array.from({ length: 8 }, (_, i) => ({ ...cyl('#6a8a3a', [Math.cos(i * 2.4) * 0.6, 1.2, Math.sin(i * 2.4) * 0.6], [0.07, 2.4 + (i % 3) * 0.4, 0.07], [Math.sin(i) * 0.12, 0, Math.cos(i) * 0.12], 4) })).concat(Array.from({ length: 4 }, (_, i) => cyl('#6a4428', [Math.cos(i * 2.4) * 0.6, 2.5 + (i % 3) * 0.4, Math.sin(i * 2.4) * 0.6], [0.16, 0.5, 0.16], null, 5))));
  scatter(220 * dens, 0.5, 40, (x, y, z, r) => I.add(cattail, vt, [x, Math.min(y, th.water), z], r() * 6, 0.8 + r() * 0.5), { wet: true });

  // gators lurking: eyes and backs just above the water, bobbing
  const gator = merge([box('#3e4a22', [0, 0.05, 0], [1.4, 0.4, 3.6]), box('#3e4a22', [0, 0.1, 2.4], [0.9, 0.3, 1.6]), ...[-1, 1].map(sd => ball('#c8c020', [sd * 0.3, 0.32, 1.8], [0.26, 0.26, 0.26])), ...[-0.6, 0, 0.6].map(z => box('#2e3a18', [0, 0.3, z], [0.5, 0.2, 0.4])), box('#3e4a22', [0, 0, -2.6], [0.6, 0.25, 2.2])]);
  const gators = [];
  scatter(26, 2, 30, (x, y, z, r) => gators.push([x, z, r() * 6]), { wet: true, wetOnly: true });
  for (const c of H.cuts) for (let i = 0; i < 5; i++) { const l = (rnd() - 0.5) * 40, a = (rnd() - 0.5) * c.half; gators.push([c.x + -c.tz * l + c.tx * a, c.z + c.tx * l + c.tz * a, rnd() * 6, c.bottom + 2.2]); }
  for (const [x, z, yaw, wy] of gators) {
    const m = new THREE.Mesh(gator, vt); m.position.set(x, (wy ?? th.water) - 0.15, z); m.rotation.y = yaw; group.add(m);
    anim.bob.push({ m, y: (wy ?? th.water) - 0.15, ph: rnd() * 6 });
  }
  // a few gators swimming laps
  for (let k = 0; k < 3; k++) {
    let spot = null;
    for (let i = 0; i < 400 && !spot; i++) { const x = cx + (rnd() - 0.5) * R * 1.4, z = cz + (rnd() - 0.5) * R * 1.4, q = ctx.queryTrack(ctx.T, x, z); if (q.dist - q.limit > 28 && H(x, z) < th.water - 0.5) spot = { x, z }; }
    if (spot) mover([new THREE.Mesh(gator, vt), new THREE.Mesh(gator, vt)], ellipse(14, 9, 20, spot.x, spot.z, rnd()), 2, 10, { y: th.water - 0.15 });
  }

  // stilt shacks with porches and smoke, docks and rowboats, an old pickup
  const shack = merge([...[[-2.6, -2], [2.6, -2], [-2.6, 2], [2.6, 2], [0, 3.6], [-2.6, 3.6], [2.6, 3.6]].map(([x, z]) => cyl('#4a3a28', [x, 1.2, z], [0.3, 4.4, 0.3], null, 5)),
    box('#6a5a44', [0, 3.4, 1], [6.4, 0.3, 6.6]), box('#7a6a50', [0, 5.2, -0.2], [6, 3.6, 4.6]), box('#5a4a36', [0, 7.4, -0.2], [6.8, 0.25, 5.4], [0.25, 0, 0]), box('#2a2a20', [-1.4, 4.8, 2.12], [1.2, 2.2, 0.06]), box('#c8a050', [1.5, 5.4, 2.12], [1.2, 0.9, 0.06]),
    box('#4a3a28', [0, 4, 4.2], [6.4, 0.8, 0.12]), box('#8a3a2a', [2.2, 7.8, -1], [0.7, 1.8, 0.7])]);
  scatter(9, 6, 40, (x, y, z, r, q) => { const yaw = Math.atan2(q.px - x, q.pz - z); I.add(shack, vt, [x, Math.min(y, th.water) - 0.4, z], yaw, 1); anim.smoke.push({ x: x + Math.cos(yaw) * 2.2 - Math.sin(yaw) * 1, y: th.water + 9, z: z - Math.sin(yaw) * 2.2 - Math.cos(yaw) * 1, small: true }); }, { wet: true });
  const rowboat = merge([box('#8a5a32', [0, 0.25, 0], [1.3, 0.5, 3.4]), cone('#8a5a32', [0, 0.25, 2], [1.3, 0.8, 0.6], [Math.PI / 2, 0, 0], 4), box('#6a4428', [0, 0.45, 0], [1.2, 0.08, 0.3])]);
  scatter(14, 3, 30, (x, y, z, r) => { const m = new THREE.Mesh(rowboat, vt); m.position.set(x, th.water - 0.1, z); m.rotation.y = r() * 6; group.add(m); anim.bob.push({ m, y: th.water - 0.1, ph: r() * 6 }); }, { wet: true, wetOnly: true });
  const barrel = merge([cyl('#6a4a2c', [0, 0.55, 0], [0.9, 1.1, 0.9], null, 10), cyl('#3a3a3e', [0, 0.25, 0], [0.92, 0.06, 0.92], null, 10), cyl('#3a3a3e', [0, 0.85, 0], [0.92, 0.06, 0.92], null, 10)]);
  scatter(40, 2, 16, (x, y, z, r) => I.add(barrel, vt, [x, y, z], r() * 6, 1));
  const truck = merge([box('#8a4a2a', [0, 1, 0.8], [2.2, 1, 3]), box('#7a4026', [0, 1.9, -0.6], [2, 1.2, 1.8]), box('#9ad0f0', [0, 2, 0.32], [1.8, 0.7, 0.05]), box('#6a5a44', [0, 1.3, -2.2], [2.2, 0.9, 2.4]), ...[[-1, 1.6], [1, 1.6], [-1, -1.8], [1, -1.8]].map(([x, z]) => cyl('#1c1c1c', [x, 0.5, z], [1, 0.4, 1], [0, 0, Math.PI / 2], 10))]);
  scatter(3, 4, 20, (x, y, z, r) => I.add(truck, vt, [x, y, z], r() * 6, 1, null, [0.05, r() * 6, 0.04]));
  // warning signs
  const signTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f2c230'; g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillRect(-80, -80, 160, 160); g.rotate(-Math.PI / 4); g.fillStyle = '#1a1a1a'; g.font = '900 34px Impact, sans-serif'; g.textAlign = 'center'; g.fillText('GATOR', 0, -4); g.fillText('XING', 0, 32); });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const signG = new THREE.PlaneGeometry(2.6, 2.6); signG.translate(0, 3.2, 0);
  const signPost = merge([cyl('#5a4028', [0, 1.4, 0], [0.18, 2.8, 0.18], null, 5)]);
  roadside(M, 140, 1.6, (x, y, z, yaw) => { I.add(signG, signMat, [x, y, z], yaw + Math.PI); I.add(signPost, vt, [x, y, z]); }, { s0: 50 });

  // the old mill on the hill, its wheel turning
  {
    let topS = 0, topH = -Infinity;
    for (let s = 0; s < ctx.T.L; s += 4) { const h = hillAt(M, s); if (h > topH) { topH = h; topS = s; } }
    const p = pointAt(M, topS), side = ctx.turnAt(topS) > 0 ? -1 : 1, q = pointAt(M, topS, side * (p.w + M.shoulder + 14));
    const y = H(q.x, q.z), yaw = Math.atan2(p.tx, p.tz);
    const mill = merge([box('#7a6a50', [0, 4, 0], [10, 8, 8]), { geo: new THREE.CylinderGeometry(6, 6, 10.6, 3, 1).rotateZ(Math.PI / 2), color: '#5a4a36', pos: [0, 10, 0], scale: [1, 0.6, 0.78] }, box('#2a2a20', [0, 2, 4.02], [2, 3.6, 0.1]), box('#c8a050', [-3, 5, 4.02], [1.4, 1.2, 0.1]), box('#c8a050', [3, 5, 4.02], [1.4, 1.2, 0.1]), box('#8a3a2a', [3, 13, 0], [1, 3, 1])]);
    add(new THREE.Mesh(mill, vt), q.x, y, q.z, yaw);
    const wheel = new THREE.Mesh(merge([{ geo: new THREE.TorusGeometry(4, 0.3, 6, 18), color: '#5a4028', scale: [1, 1, 3] }, ...Array.from({ length: 8 }, (_, i) => box('#6a4a2c', [Math.cos(i * Math.PI / 4) * 3.6, Math.sin(i * Math.PI / 4) * 3.6, 0], [0.4, 1.6, 1.6], [0, 0, i * Math.PI / 4])), box('#5a4028', [0, 0, 0], [0.5, 8, 0.4]), box('#5a4028', [0, 0, 0], [8, 0.5, 0.4])]), vt);
    const pivot = new THREE.Group(); pivot.position.set(q.x + Math.cos(yaw) * 6.4, y + 4, q.z - Math.sin(yaw) * 6.4); pivot.rotation.y = yaw + Math.PI / 2; pivot.add(wheel); group.add(pivot); wheel.castShadow = shadows;
    anim.spin.push({ m: wheel, axis: 'z', speed: -0.6 });
    anim.smoke.push({ x: q.x + Math.cos(yaw) * 3, y: y + 15, z: q.z - Math.sin(yaw) * 3, small: true });
  }

  // great mossy trees leaning over the road like a tunnel
  const archS = [ctx.T.L * 0.12, ctx.T.L * 0.36, ctx.T.L * 0.58, ctx.T.L * 0.86];
  for (const s0 of archS) for (let k = 0; k < 3; k++) {
    const s = s0 + k * 9;
    if (ctx.nearPit(s, 30, 10) || ctx.nearRamp(s) || ctx.nearFork(s, 20)) continue;
    over(s, W => {
      const g = new THREE.Group();
      const parts = [];
      for (const sd of [-1, 1]) {
        parts.push(cone('#5a4a36', [sd * (W + 2), 1.2, 0], [3, 2.4, 3], null, 7), cyl('#5a4a36', [sd * (W + 1.4), 6, 0], [1.1, 12, 1.1], [0, 0, sd * 0.35], 7));
        parts.push(sph('#4a6a2e', [sd * W * 0.45, 12.4, 0], [W * 1.2, 2.4, 7]), sph('#5a7a34', [sd * W * 0.2, 13.4, 1.5], [W * 0.9, 2, 5]));
        for (let i = 0; i < 6; i++) parts.push(box(MOSS, [sd * (W * 0.1 + i * W * 0.15), 9.6 - (i % 3) * 0.6, (i % 2 ? 1.5 : -1.5)], [0.3, 3 + (i % 3), 0.3]));
      }
      g.add(new THREE.Mesh(merge(parts), vt));
      return g;
    });
  }

  // the boardwalk shortcut: planks over the water, posts, rope and lanterns
  if (S) {
    const wS = s => pointAt(S, s).w;
    const plank = merge([box('#8a6a44', [0, 0, 0], [1, 0.22, 0.86])]);
    const pile = merge([cyl('#4a3a28', [0, -1.2, 0], [0.42, 3.6, 0.42], null, 8)]);
    const postG = merge([cyl('#5a4028', [0, 0.4, 0], [0.3, 2.6, 0.3], null, 6)]);
    const rope = merge([box('#c8b080', [0, 1.3, 0], [0.08, 0.08, 1])]);
    for (let s = 12; s < S.L - 12; s += 1.0) {
      const p = pointAt(S, s);
      I.add(plank, vt, [p.x, hillAt(S, s) + 0.22, p.z], 0, [p.w * 2 + 1.0, 1, 1], (s * 7) % 3 < 1 ? '#6a5236' : null, [0, Math.atan2(p.tx, p.tz), 0]);
      if (s % 5 < 1) for (const sd of [-1, 1]) { const q2 = pointAt(S, s, sd * (p.w + 0.6)); I.add(pile, vt, [q2.x, hillAt(S, s), q2.z]); }
    }
    for (let s = 12; s < S.L - 16; s += 4) for (const sd of [-1, 1]) {
      const p = pointAt(S, s, sd * (wS(s) + S.shoulder)), p2 = pointAt(S, s + 4, sd * (wS(s + 4) + S.shoulder));
      const y = hillAt(S, s) + 0.2, dx = p2.x - p.x, dz = p2.z - p.z;
      I.add(postG, vt, [p.x, y, p.z]);
      I.add(rope, vt, [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz)], null, [0, Math.atan2(dx, dz), 0]);
      if (Math.round(s / 4) % 4 === 0) I.add(glowG, glow, [p.x, y + 2.2, p.z]);
    }
  }

  // a paddle steamer churning round the bayou, and airboats zipping about
  const steamer = merge([box('#f4efe4', [0, 1.2, 0], [7, 2, 20]), cone('#f4efe4', [0, 1.2, 11], [7, 3, 2], [Math.PI / 2, 0, 0], 4), box('#c8302c', [0, 2.3, 0], [7.1, 0.3, 20.2]), box('#f4efe4', [0, 3.8, -1], [6, 2.6, 14]), box('#c8302c', [0, 5.2, -1], [6.4, 0.3, 14.4]), box('#f4efe4', [0, 6.4, 1], [4, 2, 6]),
    cyl('#2a2a2a', [-1.4, 9.4, 2.6], [0.9, 6, 0.9], null, 8), cyl('#2a2a2a', [1.4, 9.4, 2.6], [0.9, 6, 0.9], null, 8), ...Array.from({ length: 10 }, (_, i) => box('#c8302c', [0, 1.6, -10.8], [6.4, 0.3, 0.8], [i * 0.314, 0, 0]))]);
  const st = new THREE.Mesh(steamer, vt);
  mover([st], ellipse(R * 0.86, R * 0.8, 64), 4, 0, { y: th.water - 0.6 });
  anim.smoke.push({ follow: st, up: 12, small: true });
  const airboat = merge([box('#9aa0aa', [0, 0.3, 0], [2.4, 0.5, 4]), box('#2a2a2a', [0, 1, -1.2], [0.6, 1.2, 0.6]), cyl('#d0302a', [0, 2, -1.8], [2.6, 0.3, 2.6], [Math.PI / 2, 0, 0], 12), ball('#2f7fb0', [0, 1.3, 0.6], [0.6, 1, 0.5]), ball('#f2c8a0', [0, 2, 0.6], [0.4, 0.4, 0.4])]);
  for (let k = 0; k < 2; k++) {
    let spot = null;
    for (let i = 0; i < 400 && !spot; i++) { const x = cx + (rnd() - 0.5) * R * 1.4, z = cz + (rnd() - 0.5) * R * 1.4, q = ctx.queryTrack(ctx.T, x, z); if (q.dist - q.limit > 40 && H(x, z) < th.water - 0.5) spot = { x, z }; }
    if (spot) mover([new THREE.Mesh(airboat, vt)], ellipse(26, 16, 24, spot.x, spot.z, rnd()), 12, 0, { y: th.water - 0.1 });
  }
  // herons and crows circling
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group(); pivot.position.set(cx + (rnd() - 0.5) * R, 22 + rnd() * 10, cz + (rnd() - 0.5) * R);
    const f = new THREE.Mesh(flock(5, i % 2 ? '#f4f4f4' : '#2a2a2a', 12), vt); f.position.x = 16 + rnd() * 12; pivot.add(f); group.add(pivot);
    anim.spin.push({ m: pivot, axis: 'y', speed: 0.3 + rnd() * 0.2 });
  }
}
