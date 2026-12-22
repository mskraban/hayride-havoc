// Pharaoh's Folly: dunes, sandstone walls, rows of obelisks, pyramids, a lion statue, temple gates, camels and boats on the Nile.
import * as THREE from 'three';
import { merge, geo, vtoon, toon, canvasTex, srand } from '../toon.js';
import { box, ball, sph, cyl, cone, palm, bush, rock, flock, balloon, hazeMat, hazy } from './kit.js';

const SAND = '#d8b47c', STONE = '#d2a66a', STONE2 = '#c08a50', DARKST = '#a8763e';

function glyphTex(seed) {
  return canvasTex(128, 512, (g, w, h) => {
    const r = srand(seed);
    g.fillStyle = '#d8ae72'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,235,200' : '120,80,40'},0.12)`; g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6); }
    g.strokeStyle = '#7a4e24'; g.fillStyle = '#7a4e24'; g.lineWidth = 3;
    for (let col = 0; col < 2; col++) for (let y = 30; y < h - 20; y += 34) {
      const x = 32 + col * 64, k = Math.floor(r() * 7);
      g.beginPath();
      if (k === 0) { g.arc(x, y, 10, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
      else if (k === 1) { g.moveTo(x - 12, y + 8); g.lineTo(x, y - 10); g.lineTo(x + 12, y + 8); g.stroke(); }
      else if (k === 2) { g.ellipse(x, y, 13, 6, 0, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
      else if (k === 3) { g.moveTo(x - 12, y); g.lineTo(x + 12, y); g.moveTo(x, y - 12); g.lineTo(x, y + 12); g.stroke(); }
      else if (k === 4) { for (let j = -1; j <= 1; j++) { g.moveTo(x + j * 7, y - 10); g.lineTo(x + j * 7, y + 10); } g.stroke(); }
      else if (k === 5) { g.moveTo(x - 10, y + 10); g.quadraticCurveTo(x - 12, y - 12, x + 10, y - 6); g.stroke(); g.beginPath(); g.arc(x + 8, y - 8, 3, 0, 7); g.fill(); }
      else { g.rect(x - 9, y - 9, 18, 18); g.stroke(); }
    }
    g.fillStyle = '#7a4e24'; g.fillRect(62, 10, 4, h - 20);
  });
}

export default function egypt(ctx) {
  const { I, M, S, H, rnd, dens, bounds, roadside, scatter, over, mover, ellipse, add, pointAt, hillAt, anim, th, group, shadows } = ctx;
  const { cx, cz, r: R } = bounds;
  const vt = vtoon();

  // low sandstone block walls along the road, broken here and there
  const block = merge([box(STONE, [0, 0.55, 0], [0.9, 1.1, 1]), box(DARKST, [0, 1.15, 0], [1.0, 0.16, 1.02])]);
  for (let s = 0; s < ctx.T.L - 4; s += 4) for (const sd of [-1, 1]) {
    if (ctx.nearPit(s, 3, 3) || (Math.floor(s / 36) * 7 + (sd > 0 ? 3 : 0)) % 9 === 0) continue;
    const p = pointAt(M, s, sd * (pointAt(M, s).w + M.shoulder + 0.9)), p2 = pointAt(M, s + 4, sd * (pointAt(M, s + 4).w + M.shoulder + 0.9));
    if (ctx.insideOther(p.x, p.z, M)) continue;
    const y = H(p.x, p.z), dx = p2.x - p.x, dz = p2.z - p.z;
    I.add(block, vt, [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 0.9 + (s % 3) * 0.1, Math.hypot(dx, dz) * 0.97], s % 7 < 1 ? '#e8c898' : null, [0, Math.atan2(dx, dz), 0]);
  }

  // rows of obelisks along the straights, in pairs like a royal avenue
  const obelisk = new THREE.Group();
  const glyphMat = new THREE.MeshStandardMaterial({ map: glyphTex(7), roughness: 0.9 });
  const obG = new THREE.CylinderGeometry(0.62, 1, 1, 4, 1); obG.rotateY(Math.PI / 4);
  const obTop = new THREE.ConeGeometry(0.88, 0.16, 4); obTop.rotateY(Math.PI / 4);
  const baseG = merge([box(DARKST, [0, 0.6, 0], [4.2, 1.2, 4.2]), box(STONE, [0, 1.35, 0], [3.4, 0.3, 3.4])]);
  const goldMat = new THREE.MeshStandardMaterial({ color: '#f2c230', metalness: 0.6, roughness: 0.35 });
  let pairs = 0;
  for (let s = 40; s < ctx.T.L - 20; s += 28) {
    if (Math.abs(ctx.turnAt(s)) > 0.25 || ctx.nearPit(s, 30, 16) || ctx.nearRamp(s)) continue;
    for (const sd of [-1, 1]) {
      const p = pointAt(M, s), q = pointAt(M, s, sd * (p.w + M.shoulder + 4.5));
      if (ctx.insideOther(q.x, q.z, M)) continue;
      const y = H(q.x, q.z), hh = 13 + ((s * 13) % 5);
      I.add(baseG, vt, [q.x, y, q.z], Math.atan2(p.tx, p.tz));
      I.add(obG, glyphMat, [q.x, y + 1.5 + hh / 2, q.z], Math.atan2(p.tx, p.tz), [2.2, hh, 2.2]);
      I.add(obTop, goldMat, [q.x, y + 1.5 + hh + 1.1, q.z], Math.atan2(p.tx, p.tz), [2.2 * 0.68 / 0.88, 14, 2.2 * 0.68 / 0.88]);
    }
    pairs++;
  }

  // date palms: a thick oasis in the low ground, more along the road
  const palms = [palm(0.06, ['#4a8a30', '#5a9a3a']), palm(0.1, ['#3e7a2a', '#4f8a34']), palm(0.03, ['#5a9a3a', '#6aaa44'])];
  scatter(170 * dens, 3, 60, (x, y, z, r) => { if (y < hillAt(M, 0) + 1 || r() < 0.35) I.add(palms[Math.floor(r() * 3)], vt, [x, y, z], r() * 6, 0.9 + r() * 0.6); });
  let lowS = 0, lowH = Infinity;
  for (let s = 0; s < ctx.T.L; s += 4) { const h = hillAt(M, s); if (h < lowH) { lowH = h; lowS = s; } }
  const oasis = pointAt(M, lowS);
  for (let i = 0; i < 160 * dens; i++) {
    const a = rnd() * Math.PI * 2, rr = 8 + rnd() * 70, x = oasis.x + Math.cos(a) * rr, z = oasis.z + Math.sin(a) * rr;
    const q = ctx.queryTrack(ctx.T, x, z); if (q.dist < q.limit + 2) continue;
    I.add(palms[i % 3], vt, [x, H(x, z), z], rnd() * 6, 0.9 + rnd() * 0.7);
  }
  const reeds = merge(Array.from({ length: 7 }, (_, i) => cyl(i % 2 ? '#6a8a3a' : '#8aa04a', [Math.cos(i * 2) * 0.5, 1, Math.sin(i * 2) * 0.5], [0.08, 2 + (i % 3) * 0.5, 0.08], [Math.sin(i) * 0.15, 0, Math.cos(i) * 0.15], 4)));
  const shrub = bush('#7a8a3a', '#6a7a30');
  scatter(120 * dens, 2, 40, (x, y, z, r) => I.add(r() < 0.5 ? reeds : shrub, vt, [x, y, z], r() * 6, 0.6 + r() * 0.6));
  // the pond at the oasis
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshStandardMaterial({ color: '#2f9aa8', roughness: 0.06, metalness: 0.2 }));
  {
    const off = pointAt(M, lowS, (oasis.w + M.shoulder + 26) * (ctx.turnAt(lowS) > 0 ? -1 : 1));
    pond.rotation.x = -Math.PI / 2; pond.scale.set(20, 14, 1); pond.position.set(off.x, H(off.x, off.z) + 0.6, off.z); group.add(pond);
  }

  // ruins: fallen columns, broken statues, column stumps and jars
  const column = merge([cyl(STONE, [0, 4, 0], [1.6, 8, 1.6], null, 12), cyl(STONE2, [0, 8.3, 0], [2.2, 0.6, 2.2], null, 12), box(DARKST, [0, 8.9, 0], [2.4, 0.6, 2.4]), cyl(STONE2, [0, 0.25, 0], [2, 0.5, 2], null, 12), ...[2, 4, 6].map(y => cyl(DARKST, [0, y, 0], [1.64, 0.12, 1.64], null, 12))]);
  const fallen = merge([cyl(STONE, [0, 0.8, 0], [1.6, 3.4, 1.6], [0, 0, Math.PI / 2], 12), cyl(STONE, [3.8, 0.8, 0.6], [1.6, 3.2, 1.6], [0, 0.3, Math.PI / 2], 12), cyl(STONE2, [-2.2, 1.1, 0], [2.2, 0.6, 2.2], [0, 0, Math.PI / 2], 12)]);
  const jar = merge([sph('#b8743e', [0, 0.6, 0], [1, 1.2, 1]), cyl('#a8643a', [0, 1.3, 0], [0.5, 0.4, 0.5], null, 8)]);
  scatter(40 * dens, 4, 60, (x, y, z, r) => I.add(r() < 0.5 ? column : fallen, vt, [x, y, z], r() * 6, 0.7 + r() * 0.5));
  scatter(40, 2, 18, (x, y, z, r) => I.add(jar, vt, [x, y, z], r() * 6, 0.6 + r() * 0.5));
  const sandRock = rock('#c8905a', [5, 3, 4]);
  scatter(60 * dens, 8, 160, (x, y, z, r) => I.add(sandRock, vt, [x, y - 0.5, z], r() * 6, 0.6 + r() * 1.8));
  // market stalls with striped awnings
  const stall = (c) => merge([box('#8a6040', [0, 0.5, 0], [3.2, 1, 1.6]), ...[[-1.5, -0.7], [1.5, -0.7], [-1.5, 0.7], [1.5, 0.7]].map(([x, z]) => cyl('#6a4a2c', [x, 1.4, z], [0.12, 2.8, 0.12], null, 5)), box(c, [0, 2.9, 0.2], [3.6, 0.12, 2.2], [0.2, 0, 0]), box('#f4f4f4', [0, 2.95, 0.2], [3.6, 0.12, 0.6], [0.2, 0, 0]), sph('#e0402c', [-0.8, 1.2, 0], [0.5, 0.4, 0.5]), sph('#f2c230', [0, 1.2, 0], [0.5, 0.4, 0.5]), sph('#3aa86a', [0.8, 1.2, 0], [0.5, 0.4, 0.5])]);
  const stalls = [stall('#e0402c'), stall('#2f7fb0'), stall('#3aa86a')];
  roadside(M, 7, 3.5, (x, y, z, yaw, sd, s) => { if (Math.floor(s / 90) % 5 === 2 && Math.abs(ctx.turnAt(s)) < 0.3) I.add(stalls[Math.floor(s / 7) % 3], vt, [x, y, z], yaw + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)); });

  // pyramids: a big group on the horizon and one close by the dune climb
  const pyr = (c1, c2) => { const g = new THREE.ConeGeometry(0.71, 1, 4, 6); g.rotateY(Math.PI / 4); const out = merge([{ geo: g, color: c1, pos: [0, 0.5, 0] }]); const col = out.attributes.color.array, pos = out.attributes.position.array; const a = new THREE.Color(c1), b = new THREE.Color(c2); for (let i = 0; i < pos.length; i += 3) { const t = Math.floor(pos[i + 1] * 12) % 2; const c = t ? a : b; col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; } return out; };
  const near = pyr('#d8b07a', '#c89c64');
  const hm = hazeMat();
  const farP = pyr(hazy('#d8b07a', th.fog, 0.3), hazy('#c89c64', th.fog, 0.3));
  const capMat = new THREE.MeshStandardMaterial({ color: '#f2c230', metalness: 0.7, roughness: 0.3 });
  let pyrSpot = null;
  for (let i = 0; i < 800 && !pyrSpot; i++) {
    const x = cx + (rnd() - 0.5) * R * 1.2, z = cz + (rnd() - 0.5) * R * 1.2, q = ctx.queryTrack(ctx.T, x, z);
    if (q.dist - q.limit > 45 && q.dist - q.limit < 70) pyrSpot = { x, z };
  }
  if (pyrSpot) {
    const y = H(pyrSpot.x, pyrSpot.z) - 3;
    const m = add(new THREE.Mesh(near, vt), pyrSpot.x, y, pyrSpot.z, rnd()); m.scale.set(80, 52, 80);
    const cap = add(new THREE.Mesh(new THREE.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4), capMat), pyrSpot.x, y + 52 * 0.88, pyrSpot.z, m.rotation.y); cap.scale.set(80 * 0.12, 52 * 0.12, 80 * 0.12); cap.position.y = y + 52 * 0.94;
  }
  const ang0 = rnd() * Math.PI * 2;
  [[1, 150, 110], [0.75, 120, 80], [0.5, 95, 60], [0.3, 140, 90]].forEach(([d, size, hgt], i) => {
    const a = ang0 + i * 0.32, rr = R * 1.15 + i * 40;
    I.add(farP, hm, [cx + Math.cos(a) * rr, -6, cz + Math.sin(a) * rr], a, [size, hgt, size]);
  });
  for (let i = 0; i < 3; i++) { const a = ang0 + Math.PI + i * 0.5, rr = R * 1.25; I.add(farP, hm, [cx + Math.cos(a) * rr, -6, cz + Math.sin(a) * rr], a, [110 - i * 20, 75 - i * 14, 110 - i * 20]); }

  // a great lion statue with a royal headdress, lying by the road
  {
    let spot = null;
    for (let i = 0; i < 800 && !spot; i++) { const x = cx + (rnd() - 0.5) * R * 1.3, z = cz + (rnd() - 0.5) * R * 1.3, q = ctx.queryTrack(ctx.T, x, z); if (q.dist - q.limit > 16 && q.dist - q.limit < 26) spot = { x, z, q }; }
    if (spot) {
      const L = '#d8aa70', D = '#b8864c';
      const lion = merge([
        box(DARKST, [0, 1, -1], [9, 2, 22]),
        ball(L, [0, 4.4, -4], [7, 5.6, 14]), ball(L, [0, 4.6, -10], [6.4, 5, 6]),
        box(L, [-2.4, 2.4, 5], [2.2, 1.8, 8]), box(L, [2.4, 2.4, 5], [2.2, 1.8, 8]), box(D, [-2.4, 2.4, 9.2], [2.4, 1.6, 0.8]), box(D, [2.4, 2.4, 9.2], [2.4, 1.6, 0.8]),
        box(L, [0, 7.4, 1.6], [4.4, 5.4, 4.6]),
        { geo: new THREE.CylinderGeometry(2.2, 4, 5.4, 4, 1), color: '#2f6fa0', pos: [0, 8.6, 0.8], scale: [1.25, 1, 1], rot: [0, Math.PI / 4, 0] },
        ...[-1, 1].map(s => box('#f2c230', [s * 2.6, 6.6, 1.4], [0.6, 5, 2.6])),
        ...[0, 1, 2, 3, 4].map(i => box(i % 2 ? '#f2c230' : '#2f6fa0', [0, 9.6 + 0, -0.6 - i * 0.4], [4.2 - i * 0.3, 0.6, 0.4])),
        box('#6a4422', [-0.9, 8, 3.92], [0.8, 0.4, 0.1]), box('#6a4422', [0.9, 8, 3.92], [0.8, 0.4, 0.1]), box(D, [0, 6.9, 4.1], [0.7, 1.6, 0.6]), box(D, [0, 5.4, 3.9], [1.6, 0.3, 0.2]),
        box('#2f6fa0', [0, 3.6, 3.2], [0.9, 3.2, 1]),
      ]);
      add(new THREE.Mesh(lion, vt), spot.x, H(spot.x, spot.z) - 0.3, spot.z, Math.atan2(spot.q.px - spot.x, spot.q.pz - spot.z));
    }
  }
  // seated pharaoh statues guarding the start straight
  const seated = merge([box(STONE2, [0, 1.5, 0], [4, 3, 4]), box(STONE, [0, 4.5, -0.4], [3, 4, 2.6]), box(STONE, [0, 3.4, 1.4], [3, 1, 2.6]), box(STONE, [-1, 1.6, 2.4], [0.9, 3.2, 0.9]), box(STONE, [1, 1.6, 2.4], [0.9, 3.2, 0.9]), box(STONE, [0, 7.4, -0.3], [1.8, 1.8, 1.8]),
    { geo: new THREE.CylinderGeometry(0.9, 1.4, 1.8, 4), color: '#2f6fa0', pos: [0, 7.6, -0.4], rot: [0, Math.PI / 4, 0] }, box('#f2c230', [0, 5.6, 1], [2.6, 0.5, 0.3])]);
  for (const s of [ctx.T.L - 60, ctx.T.L - 30, 90, 120]) for (const sd of [-1, 1]) {
    const p = pointAt(M, s), q = pointAt(M, s, sd * (p.w + M.shoulder + 10));
    if (ctx.insideOther(q.x, q.z, M)) continue;
    I.add(seated, vt, [q.x, H(q.x, q.z), q.z], Math.atan2(p.tx, p.tz) + sd * Math.PI / 2, 1.2);
  }

  // temple gateways over the road: two sloping towers and a painted lintel
  const pylonTex = canvasTex(256, 64, (g, w, h) => { const c = ['#2f6fa0', '#f2c230', '#c8402c', '#3aa86a']; for (let i = 0; i < 16; i++) { g.fillStyle = c[i % 4]; g.fillRect(i * 16, 0, 16, h); } g.fillStyle = '#d8ae72'; g.fillRect(0, 18, w, 28); g.fillStyle = '#7a4e24'; g.beginPath(); g.ellipse(w / 2, 32, 40, 10, 0, 0, 7); g.fill(); g.fillStyle = '#f2c230'; g.beginPath(); g.arc(w / 2, 32, 8, 0, 7); g.fill(); });
  const gateS = [ctx.T.L * 0.15, ctx.T.L * 0.47, ctx.T.L * 0.8].map(s => {
    for (let d = 0; d < 120; d += 6) { if (!ctx.nearPit(s + d, 40, 20) && !ctx.nearFork(s + d, 40) && !ctx.nearRamp(s + d) && Math.abs(ctx.turnAt(s + d)) < 0.3) return s + d; }
    return -1;
  }).filter(s => s >= 0);
  for (const s of gateS) over(s, W => {
    const g = new THREE.Group();
    const towerG = new THREE.CylinderGeometry(0.72, 1, 1, 4, 1); towerG.rotateY(Math.PI / 4);
    for (const sd of [-1, 1]) {
      const t = new THREE.Mesh(towerG, new THREE.MeshStandardMaterial({ map: glyphTex(11 + sd), roughness: 0.9 })); t.scale.set(9, 16, 6); t.position.set(sd * (W + 4.2), 8, 0); g.add(t);
      const cap = new THREE.Mesh(geo.box(), toon(DARKST)); cap.scale.set(7, 1, 4.6); cap.position.set(sd * (W + 4.2), 16.4, 0); g.add(cap);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 3, 2.6, 3.6), [toon(STONE), toon(STONE), toon(DARKST), toon(STONE), new THREE.MeshStandardMaterial({ map: pylonTex }), new THREE.MeshStandardMaterial({ map: pylonTex })]);
    lintel.position.y = 12.2; g.add(lintel);
    for (const sd of [-1, 1]) { const c = new THREE.Mesh(column, vt); c.position.set(sd * (W + 0.2), 0, 0); c.scale.set(0.6, 1.25, 0.6); g.add(c); }
    return g;
  });

  // the temple passage shortcut: columns both sides with roof slabs across, lamps between
  if (S) {
    const slab = merge([box(STONE, [0, 0, 0], [1, 1.4, 2.6]), box('#2f6fa0', [0, -0.75, 0], [1, 0.1, 2.6])]);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#ffb84a' }); lampMat.userData.noShadow = true;
    const flame = new THREE.IcosahedronGeometry(0.35, 1);
    const bowl = merge([cyl('#6a4422', [0, 0.9, 0], [0.2, 1.8, 0.2], null, 6), cyl('#8a5a32', [0, 1.9, 0], [0.9, 0.4, 0.9], null, 8)]);
    for (let s = 16; s < S.L - 16; s += 5) {
      const p = pointAt(S, s), W = p.w + S.shoulder + 0.6, y = hillAt(S, s), yaw = Math.atan2(p.tx, p.tz), rx = p.tz, rz = -p.tx;
      for (const sd of [-1, 1]) I.add(column, vt, [p.x + rx * sd * W, y, p.z + rz * sd * W], yaw, [0.62, 1.1, 0.62]);
      I.add(slab, vt, [p.x, y + 11, p.z], 0, [W * 2 + 2.4, 1, 1], null, [0, yaw + Math.PI / 2, 0]);
      if (Math.round(s / 5) % 2) for (const sd of [-1, 1]) { const bx = p.x + rx * sd * (W - 1.4), bz = p.z + rz * sd * (W - 1.4); I.add(bowl, vt, [bx, y, bz]); I.add(flame, lampMat, [bx, y + 2.4, bz]); }
    }
  }

  // camel caravans walking through the dunes
  const camelP = [ball('#c89a5a', [0, 2.3, 0], [1.4, 1.2, 2.6]), ball('#b88a4a', [0, 3.1, -0.2], [1, 0.9, 1.2]), cyl('#c89a5a', [0, 2.9, 1.5], [0.45, 1.8, 0.45], [0.7, 0, 0], 6), ball('#c89a5a', [0, 3.6, 2.2], [0.55, 0.5, 1]),
    ...[[-0.45, 0.8], [0.45, 0.8], [-0.45, -0.8], [0.45, -0.8]].map(([x, z]) => cyl('#b88a4a', [x, 0.9, z], [0.25, 1.8, 0.25], null, 5)), box('#c8402c', [0, 2.95, -0.1], [1.5, 0.15, 1.6]), box('#2f6fa0', [0, 3.05, -0.1], [1.2, 0.12, 1.2])];
  const camel = merge(camelP);
  const camelRider = merge([...camelP, ball('#f4f4f4', [0, 4.1, -0.2], [0.6, 1, 0.5]), ball('#a8764e', [0, 4.8, -0.2], [0.42, 0.42, 0.42]), ball('#f4f4f4', [0, 5.0, -0.2], [0.5, 0.25, 0.5])]);
  for (let k = 0; k < 3; k++) {
    const pts = ellipse(R * (0.7 + k * 0.12), R * (0.62 + k * 0.1), 40, cx, cz, k * 1.1);
    const objs = Array.from({ length: 5 }, (_, i) => new THREE.Mesh(i === 0 ? camelRider : camel, vt));
    mover(objs, k % 2 ? pts.reverse() : pts, 2.2, 5, { yOff: 0 });
  }
  // sailing boats on the Nile channels under the jumps
  const felucca = merge([box('#8a5a32', [0, 0.35, 0], [1.6, 0.7, 5]), cone('#8a5a32', [0, 0.35, 3], [1.6, 1, 0.8], [Math.PI / 2, 0, 0], 4), cyl('#6a4422', [0, 4, 0.4], [0.14, 7, 0.14], null, 5),
    { geo: new THREE.ConeGeometry(0.5, 1, 3), color: '#f4ecd8', pos: [0, 4.4, -0.4], scale: [0.08, 7, 4.4], rot: [0.35, Math.PI / 2, 0] }]);
  for (const c of H.cuts) {
    const rx = -c.tz, rz = c.tx, pts = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; pts.push([c.x + rx * Math.cos(a) * 46 + c.tx * Math.sin(a) * 2, c.z + rz * Math.cos(a) * 46 + c.tz * Math.sin(a) * 2]); }
    mover([new THREE.Mesh(felucca, vt)], pts, 3, 0, { y: c.bottom + 2.2 });
  }
  // vultures circling and two balloons over the valley of the kings
  for (let i = 0; i < 3; i++) {
    const pivot = new THREE.Group(); pivot.position.set(cx + (rnd() - 0.5) * R, 40 + rnd() * 20, cz + (rnd() - 0.5) * R);
    const f = new THREE.Mesh(flock(4, '#3a2a22', 18), vt); f.position.x = 26 + rnd() * 16; pivot.add(f); group.add(pivot);
    anim.spin.push({ m: pivot, axis: 'y', speed: 0.18 + rnd() * 0.1 });
  }
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(balloon(['#e0402c', '#2f7fb0', '#f2c230'][i], '#f4ecd8'), vt);
    const x = cx + (rnd() - 0.5) * R * 1.3, z = cz + (rnd() - 0.5) * R * 1.3, y = 55 + rnd() * 30;
    m.position.set(x, y, z); group.add(m); anim.float.push({ m, x, y, z, ph: rnd() * 6, amp: 3, drift: 14 });
  }
}
