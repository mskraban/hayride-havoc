// Coconut Cove: palm jungle on the hill inside the loop, beach and sea outside, boats, a seaplane and a pier.
import * as THREE from 'three';
import { merge, geo, vtoon, toon } from '../toon.js';
import { box, ball, sph, cyl, cone, palm, bush, rock, boat, bird, flock, hazeMat, hazy } from './kit.js';

export default function beach(ctx) {
  const { I, M, S, H, rnd, dens, bounds, roadside, scatter, over, mover, ellipse, add, pointAt, hillAt, anim, th, group, addStrip, strip } = ctx;
  const { cx, cz, r: R } = bounds;
  const vt = vtoon();
  const colors = ['#e0402c', '#2f7fb0', '#f2c230', '#3aa86a', '#e070a0', '#ff8a2a'];

  // red/white barriers on the road edge, tyre stacks now and then
  const barrier = merge([box('#e0402c', [0, 0.45, 0], [0.5, 0.9, 1]), box('#f4f4f4', [0, 0.62, 0], [0.52, 0.18, 1.02])]);
  const barrierW = merge([box('#f4f4f4', [0, 0.45, 0], [0.5, 0.9, 1]), box('#e0402c', [0, 0.62, 0], [0.52, 0.18, 1.02])]);
  for (let s = 0; s < ctx.T.L - 4; s += 4) for (const sd of [-1, 1]) {
    if (ctx.nearPit(s, 4, 4)) continue;
    const p = pointAt(M, s, sd * (pointAt(M, s).w + M.shoulder + 0.9)), p2 = pointAt(M, s + 4, sd * (pointAt(M, s + 4).w + M.shoulder + 0.9));
    if (ctx.insideOther(p.x, p.z, M)) continue;
    const y = H(p.x, p.z), dx = p2.x - p.x, dz = p2.z - p.z;
    if (y < th.water + 0.3) continue;
    I.add((s / 4) % 2 ? barrier : barrierW, vt, [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz) * 0.98], null, [0, Math.atan2(dx, dz), 0]);
  }

  // jungle on the hill: dense palms and bushes inside the loop, lighter palms on the beach
  const palms = [palm(0.07), palm(0.12), palm(0.04), palm(0.1, ['#2e7a2a', '#3e8a34'])];
  scatter(360 * dens, 3, 120, (x, y, z, r) => I.add(palms[Math.floor(r() * 4)], vt, [x, y, z], r() * 6, 0.8 + r() * 0.6), { inside: 1 });
  scatter(110 * dens, 3, 50, (x, y, z, r) => I.add(palms[Math.floor(r() * 3)], vt, [x, y, z], r() * 6, 0.8 + r() * 0.5), { inside: 0 });
  const jungle = [bush('#3e8a34', '#2e7a2a'), bush('#4f9e3c', '#3e8a34'), bush('#5aa040', '#3a7a2a')];
  scatter(300 * dens, 2, 90, (x, y, z, r) => I.add(jungle[Math.floor(r() * 3)], vt, [x, y, z], r() * 6, 0.8 + r() * 1.4), { inside: 1 });
  const fern = merge(Array.from({ length: 7 }, (_, i) => ball(i % 2 ? '#3e8a34' : '#5aa040', [Math.cos(i) * 0.8, 0.5, Math.sin(i) * 0.8], [0.4, 0.12, 2.2], [0.5 * Math.sin(i), -i + Math.PI / 2, 0.5 * Math.cos(i)])));
  scatter(200 * dens, 1, 30, (x, y, z, r) => I.add(fern, vt, [x, y, z], r() * 6, 0.8 + r() * 0.8), { inside: 1 });
  const rockB = rock('#8c8478');
  scatter(70 * dens, 4, 90, (x, y, z, r) => I.add(rockB, vt, [x, y, z], r() * 6, 0.6 + r() * 1.8));
  // sea stacks just off the shore
  const stack = rock('#9a8a74', [10, 18, 9]);
  scatter(14, 40, 140, (x, y, z, r) => I.add(stack, vt, [x, th.water - 3, z], r() * 6, 0.6 + r() * 1.2), { wet: true, wetOnly: true });

  // beach life
  const hut = merge([box('#f2e6c8', [0, 1.4, 0], [4, 2.8, 3.4]), cone('#2f7fb0', [0, 3.6, 0], [6.2, 1.8, 5.2], [0, Math.PI / 4, 0], 4), box('#7a5030', [0, 1.0, 1.72], [1.1, 2, 0.08]), box('#7fc0e0', [1.3, 1.6, 1.72], [0.9, 0.8, 0.06])]);
  const tiki = merge([box('#a07a50', [0, 1.2, 0], [5, 2.4, 3]), cone('#c8a060', [0, 3.4, 0], [7.4, 2, 5.4], [0, Math.PI / 4, 0], 4), box('#e0402c', [0, 2.5, 1.55], [4.6, 0.5, 0.06]), ...[-1.6, 0, 1.6].map(x => cyl('#7a5030', [x, 0.5, 2.4], [0.5, 1, 0.5], null, 6))]);
  const umb = merge([cyl('#f4f4f4', [0, 1.2, 0], [0.08, 2.4, 0.08], null, 6), cone('#ffffff', [0, 2.5, 0], [3.2, 0.8, 3.2], null, 10), box('#ffffff', [0.9, 0.05, 0.3], [1, 0.05, 2])]);
  const towel = merge([box('#ffffff', [0, 0.04, 0], [1, 0.05, 2])]);
  const board = merge([ball('#ffffff', [0, 1.1, 0], [0.6, 2.3, 0.12])]);
  const castle = merge([box('#d8c08a', [0, 0.4, 0], [2, 0.8, 2]), cyl('#d8c08a', [0, 1.1, 0], [0.9, 1, 0.9], null, 8), cone('#d8c08a', [0, 1.9, 0], [0.9, 0.7, 0.9], null, 8), ...[[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].map(([x, z]) => cyl('#d8c08a', [x, 0.7, z], [0.5, 1.4, 0.5], null, 6)), box('#e0402c', [0, 2.5, 0], [0.4, 0.3, 0.03])]);
  const net = merge([cyl('#f4f4f4', [-4, 1.2, 0], [0.12, 2.4, 0.12], null, 6), cyl('#f4f4f4', [4, 1.2, 0], [0.12, 2.4, 0.12], null, 6), box('#2a2a2a', [0, 2.1, 0], [8, 0.8, 0.04])]);
  const guard = merge([...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box('#f4f4f4', [a * 0.9, 1.5, b * 0.9], [0.2, 3, 0.2])), box('#e0402c', [0, 3.6, 0], [2.6, 1.6, 2.4]), cone('#f4f4f4', [0, 5, 0], [3.4, 1.2, 3.4], [0, Math.PI / 4, 0], 4), box('#f2c230', [0, 4.6, 1.3], [0.6, 0.6, 0.1])]);
  scatter(16, 8, 40, (x, y, z, r, q) => I.add(r() < 0.5 ? hut : tiki, vt, [x, y, z], Math.atan2(q.px - x, q.pz - z), 0.9 + r() * 0.2), { inside: 0 });
  scatter(90 * dens, 3, 40, (x, y, z, r) => { const c = colors[Math.floor(r() * colors.length)]; I.add(umb, vt, [x, y, z], r() * 6, 0.9 + r() * 0.3, c); I.add(towel, vt, [x + 1.4, y, z + 0.4], r() * 6, 1, colors[Math.floor(r() * colors.length)]); }, { inside: 0 });
  scatter(40, 3, 30, (x, y, z, r) => I.add(board, vt, [x, y, z], r() * 6, 1, colors[Math.floor(r() * colors.length)], [0.2 * (r() - 0.5), r() * 6, 0.3 * (r() - 0.5)]), { inside: 0 });
  scatter(14, 4, 30, (x, y, z, r) => I.add(castle, vt, [x, y, z], r() * 6, 0.9 + r() * 0.6), { inside: 0 });
  scatter(4, 10, 30, (x, y, z, r, q) => I.add(net, vt, [x, y, z], Math.atan2(q.tx, q.tz), 1), { inside: 0 });
  scatter(8, 6, 26, (x, y, z, r, q) => I.add(guard, vt, [x, y, z], Math.atan2(q.px - x, q.pz - z), 1), { inside: 0 });

  // the sea, with boats and jet skis going round, and little islands
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: '#1f8fba', roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.92 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(cx, th.water, cz); sea.receiveShadow = true;
  group.add(sea);
  anim.water = sea.material;
  const seaLoop = (rr, n) => { const out = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr * 0.9]); } return out; };
  const boats = [boat('#f4f4f4', '#2f6fa0'), boat('#f2c230', '#e0402c'), boat('#e0402c', '#f4f4f4'), boat('#f4f4f4', '#3aa86a', false)];
  mover(boats.map(b => new THREE.Mesh(b, vt)), seaLoop(R * 0.95, 64), 5, 160, { y: th.water - 0.3 });
  mover([0, 1, 2].map(i => new THREE.Mesh(boats[(i + 1) % 4], vt)), seaLoop(R * 1.2, 64).reverse(), 4, 300, { y: th.water - 0.3 });
  const jet = merge([box('#f2c230', [0, 0.3, 0], [0.9, 0.5, 2.4]), box('#2a2a2a', [0, 0.75, -0.2], [0.5, 0.5, 0.8]), ball('#e0402c', [0, 1.4, -0.3], [0.6, 0.9, 0.5]), ball('#f2c8a0', [0, 2.0, -0.3], [0.4, 0.4, 0.4])]);
  mover([new THREE.Mesh(jet, vt), new THREE.Mesh(jet, vt)], seaLoop(R * 0.82, 40), 14, 25, { y: th.water - 0.1 });
  // a seaplane looping over the bay
  const plane = merge([cyl('#f4f4f4', [0, 0, 0], [1.3, 7, 1.3], [Math.PI / 2, 0, 0], 10), box('#e0402c', [0, 0.6, 0.4], [12, 0.25, 1.8]), box('#e0402c', [0, 0.8, -3.2], [4, 0.2, 1]), box('#e0402c', [0, 1.6, -3.2], [0.2, 1.8, 1]), cone('#2a2a2a', [0, 0, 3.8], [0.6, 0.8, 0.6], [Math.PI / 2, 0, 0], 8), box('#f4f4f4', [-1.6, -1.6, 0.4], [0.5, 0.5, 5]), box('#f4f4f4', [1.6, -1.6, 0.4], [0.5, 0.5, 5])]);
  mover([new THREE.Mesh(plane, vt)], seaLoop(R * 0.7, 48), 30, 0, { y: 55, bank: 0.35 });
  const isle = merge([sph('#d9c48e', [0, 0, 0], [1, 0.25, 1]), sph('#4f9e3c', [0, 0.18, 0], [0.6, 0.35, 0.6])]);
  for (let i = 0, n = 0; i < 400 && n < 8; i++) {
    const x = cx + (rnd() - 0.5) * R * 2.6, z = cz + (rnd() - 0.5) * R * 2.6;
    if (H(x, z) > th.water - 3) continue;
    I.add(isle, vt, [x, th.water - 0.5, z], rnd() * 6, [30 + rnd() * 30, 18 + rnd() * 10, 30 + rnd() * 30]); n++;
    for (let k = 0; k < 4; k++) I.add(palms[k], vt, [x + (rnd() - 0.5) * 16, th.water + 2.5, z + (rnd() - 0.5) * 16], rnd() * 6, 1);
  }
  // seagulls circling
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group(); pivot.position.set(cx + (rnd() - 0.5) * R * 1.4, 22 + rnd() * 12, cz + (rnd() - 0.5) * R * 1.4);
    const f = new THREE.Mesh(flock(6, '#f4f4f4'), vt); f.position.x = 20 + rnd() * 20; pivot.add(f); group.add(pivot);
    anim.spin.push({ m: pivot, axis: 'y', speed: 0.3 + rnd() * 0.2 });
  }

  // lighthouse on a headland
  let lp = null;
  for (let i = 0; i < 600 && !lp; i++) {
    const x = cx + (rnd() - 0.5) * R * 1.6, z = cz + (rnd() - 0.5) * R * 1.6, q = ctx.queryTrack(ctx.T, x, z), e = q.dist - q.limit;
    if (e > 18 && e < 40 && H(x, z) > th.water + 2 && H.inside(x, z) < 0.5) lp = { x, z };
  }
  if (lp) {
    const parts = [];
    for (let i = 0; i < 6; i++) parts.push(cyl(i % 2 ? '#f4f4f4' : '#d0302a', [0, 1.5 + i * 3, 0], [4.4 - i * 0.3, 3, 4.4 - i * 0.3], null, 16));
    parts.push(cyl('#3a3f4a', [0, 18.4, 0], [3.4, 0.4, 3.4], null, 16), cyl('#3a3f4a', [0, 21.6, 0], [2.6, 0.3, 2.6], null, 16), cone('#d0302a', [0, 22.6, 0], [2.8, 2, 2.8], null, 16), cyl('#3a3f4a', [0, 0.4, 0], [6, 0.8, 6], null, 16));
    add(new THREE.Mesh(merge(parts), vt), lp.x, H(lp.x, lp.z), lp.z);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.6, 12), new THREE.MeshBasicMaterial({ color: 0xfff2b0 }));
    lamp.position.set(lp.x, H(lp.x, lp.z) + 20, lp.z); group.add(lamp);
  }

  // a natural rock arch over the cliff road, and a surf-shack gantry over the start straight
  const archS = ctx.pickStretch(10, s => hillAt(M, s) - Math.abs(ctx.turnAt(s)) * 10);
  if (archS >= 0) over(archS + 5, W => {
    const g = new THREE.Group(), m = toon('#a08a64');
    for (const sd of [-1, 1]) { const leg = new THREE.Mesh(geo.dodec(), m); leg.scale.set(8, 18, 10); leg.position.set(sd * (W + 3), 7, 0); g.add(leg); }
    const top = new THREE.Mesh(new THREE.TorusGeometry(W + 3, 3.4, 6, 18, Math.PI), m); top.position.y = 10; top.scale.set(1, 0.6, 1.7); g.add(top);
    [palms[0], palms[1]].forEach((pg, i) => { const t = new THREE.Mesh(pg, vt); t.position.set(i ? 4 : -5, 15, 0); t.scale.setScalar(0.8); g.add(t); });
    return g;
  });
  over(ctx.T.L - 70, W => {
    const g = new THREE.Group();
    for (const sd of [-1, 1]) { const m = new THREE.Mesh(merge([cyl('#8a6a44', [0, 4.5, 0], [0.8, 9, 0.8], null, 8)]), vt); m.position.x = sd * (W + 0.5); g.add(m); }
    const roof = new THREE.Mesh(merge([box('#c8a060', [0, 9.2, 0], [W * 2 + 3, 0.5, 3]), ...Array.from({ length: Math.ceil(W) }, (_, i) => ball(colors[i % 6], [-W + i * 2 + 1, 7.6, 0.2], [0.7, 2.6, 0.14]))]), vt);
    g.add(roof);
    return g;
  });

  // the old pier: planks and pilings over water
  if (S) {
    const wS = s => pointAt(S, s).w;
    const plank = merge([box('#a98454', [0, 0, 0], [1, 0.22, 0.86])]);
    const pile = merge([cyl('#6a4a2c', [0, -0.6, 0], [0.42, 2.4, 0.42], null, 8)]);
    const postG = merge([cyl('#7a5030', [0, 0.2, 0], [0.32, 3.4, 0.32], null, 8)]);
    const rope = merge([box('#e8d2a0', [0, 1.25, 0], [0.08, 0.08, 1])]);
    for (let s = 14; s < S.L - 14; s += 1.0) {
      const p = pointAt(S, s);
      I.add(plank, vt, [p.x, hillAt(S, s) + 0.2, p.z], 0, [p.w * 2 + 1.0, 1, 1], (s * 7) % 3 < 1 ? '#d8d0c0' : null, [0, Math.atan2(p.tx, p.tz), 0]);
      if (s % 6 < 1) for (const sd of [-1, 1]) { const q2 = pointAt(S, s, sd * (p.w + 0.6)); I.add(pile, vt, [q2.x, hillAt(S, s), q2.z]); }
    }
    for (let s = 14; s < S.L - 18; s += 4) for (const sd of [-1, 1]) {
      const p = pointAt(S, s, sd * (pointAt(S, s).w + S.shoulder)), p2 = pointAt(S, s + 4, sd * (pointAt(S, s + 4).w + S.shoulder));
      const y = hillAt(S, s) + 0.1, dx = p2.x - p.x, dz = p2.z - p.z;
      I.add(postG, vt, [p.x, y - 0.4, p.z]);
      I.add(rope, vt, [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz)], null, [0, Math.atan2(dx, dz), 0]);
    }
  }

  // far islands on the horizon
  const hm = hazeMat();
  const far = merge([sph(hazy('#4f8a3a', th.fog, 0.45), [0, 0, 0], [1, 1, 1])]);
  for (let i = 0; i < 10; i++) { const a = rnd() * Math.PI * 2, rr = R * 1.5 + rnd() * 200; I.add(far, hm, [cx + Math.cos(a) * rr, th.water - 4, cz + Math.sin(a) * rr], rnd() * 6, [120 + rnd() * 100, 30 + rnd() * 30, 90 + rnd() * 60]); }
}
