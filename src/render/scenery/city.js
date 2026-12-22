// Rush Hour Heights: streets lined with buildings, an elevated railway with a train, traffic on the ring road,
// cranes, a helicopter, a blimp, footbridges, a drawbridge over the canal and a car park shortcut.
import * as THREE from 'three';
import { merge, geo, vtoon, toon, canvasTex, srand } from '../toon.js';
import { box, ball, sph, cyl, cone, treeRound, bush, car, bus, train, wagon, hazeMat, hazy, adTextures } from './kit.js';

// window grid textures: one cell is one window
function winTex(wall, glass, frame, style) {
  const t = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = wall; g.fillRect(0, 0, w, h);
    if (style === 'brick') { g.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1); }
    if (style === 'glass') { g.fillStyle = glass; g.fillRect(3, 3, w - 6, h - 6); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(3, 3, w - 6, 10); g.fillStyle = frame; g.fillRect(31, 0, 2, h); }
    else { g.fillStyle = frame; g.fillRect(14, 12, 36, 38); g.fillStyle = glass; g.fillRect(17, 15, 30, 32); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(17, 15, 30, 7); g.fillStyle = frame; g.fillRect(31, 15, 2, 32); }
  }, true);
  return t;
}
// building box with window UVs sized in metres, sunk 6 m into the ground so slopes don't show a gap
function bldGeo(w, h, d, cw = 4, ch = 3.6) {
  const g = new THREE.BoxGeometry(w, h + 6, d);
  g.translate(0, (h + 6) / 2 - 6, 0);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(n.getY(i)) > 0.5) { uv.setXY(i, 0.04, 0.04); continue; }
    const across = Math.abs(n.getX(i)) > 0.5 ? d : w;
    uv.setXY(i, uv.getX(i) * Math.round(across / cw), uv.getY(i) * (h + 6) / ch);
  }
  return g;
}

export default function city(ctx) {
  const { I, M, S, H, T, rnd, dens, bounds, roadside, scatter, over, mover, ellipse, add, pointAt, hillAt, anim, th, group, shadows, queryTrack } = ctx;
  const { cx, cz, r: R } = bounds;
  const vt = vtoon();

  const mats = [
    new THREE.MeshStandardMaterial({ map: winTex('#b8b0a4', '#3a5a7a', '#6a6460'), roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ map: winTex('#a8503a', '#2a3a4a', '#e8e0d0', 'brick'), roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: winTex('#4a6a8a', '#7ab0d8', '#2a3a4a', 'glass'), roughness: 0.25, metalness: 0.4 }),
    new THREE.MeshStandardMaterial({ map: winTex('#e8dcc0', '#4a5a6a', '#8a7a60'), roughness: 0.85 }),
  ];
  const types = [];
  for (const [w, d] of [[14, 12], [18, 14], [11, 11]]) for (const h of [10, 18, 30, 46, 66]) types.push({ w, d, h, g: bldGeo(w, h, d), m: mats[types.length % 4] });
  const cap = merge([box('#5a5c62', [0, 0.4, 0], [1, 0.8, 1])]);
  const roofBits = merge([box('#8a8f98', [2, 1.2, 1], [3, 2.4, 2]), cyl('#9a8a74', [-2.5, 2, -1.5], [2.4, 3.2, 2.4], null, 10), cone('#5a4a3a', [-2.5, 4, -1.5], [2.6, 1, 2.6], null, 10), cyl('#c8c8c8', [0, 4, 2.5], [0.12, 8, 0.12], null, 4)]);
  const ads = adTextures(th.ads).map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
  const adG = new THREE.BoxGeometry(12, 3.2, 0.3);
  const tints = ['#ffffff', '#f4ece0', '#e8f0f8', '#f8e8e0', '#e0e0e0'];

  // the elevated railway: a straight line across the city crossing over the road at its lowest point
  let lowS = 0, lowH = Infinity;
  for (let s = 0; s < T.L; s += 4) { const h = hillAt(M, s); if (h < lowH && !ctx.nearPit(s, 30, 30)) { lowH = h; lowS = s; } }
  const lp = pointAt(M, lowS), ldx = -lp.tz, ldz = lp.tx, LEN = R * 0.95;
  let railY = -Infinity;
  for (let d = -LEN; d <= LEN; d += 8) railY = Math.max(railY, H(lp.x + ldx * d, lp.z + ldz * d) + 7.5);
  railY = Math.max(railY, lowH + 9);
  const nearRail = (x, z, pad) => { const dx = x - lp.x, dz = z - lp.z, along = dx * ldx + dz * ldz, lat = Math.abs(dx * ldz - dz * ldx); return Math.abs(along) < LEN + 20 && lat < pad; };
  // the canal at the drawbridge
  const nearCanal = (x, z, pad) => H.cuts.some(c => { const dx = x - c.x, dz = z - c.z; return Math.abs(dx * c.tx + dz * c.tz) < c.half + pad && Math.abs(dx * -c.tz + dz * c.tx) < 60; });
  // the ring road
  const RX = R * 0.86, RZ = R * 0.8;
  const nearRing = (x, z, pad) => { const u = (x - cx) / RX, v = (z - cz) / RZ, d = Math.hypot(u, v); return Math.abs(d - 1) * Math.min(RX, RZ) < pad; };

  const footprintOk = (x, z, yaw, w, d, gap) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [a, b] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0], [0, -d / 2], [0, d / 2], [-w / 2, 0], [w / 2, 0]]) {
      const px = x + a * c + b * s, pz = z - a * s + b * c;
      const q = queryTrack(T, px, pz);
      if (q.dist - q.limit < gap) return false;
      if (nearRail(px, pz, 9) || nearCanal(px, pz, 8) || nearRing(px, pz, 9)) return false;
    }
    return true;
  };
  const placed = [];
  const putBuilding = (x, z, yaw, t, tint) => {
    const y = H(x, z);
    I.add(t.g, t.m, [x, y, z], yaw, 1, tint);
    I.add(cap, vt, [x, y + t.h, z], yaw, [t.w + 0.4, 1, t.d + 0.4], '#6a6c72');
    if (t.h > 14 && rnd() < 0.6) I.add(roofBits, vt, [x, y + t.h + 0.8, z], yaw + Math.floor(rnd() * 4) * Math.PI / 2, 1);
    if (t.h > 24 && rnd() < 0.35) {
      // a billboard on the roof, facing the street
      I.add(adG, ads[Math.floor(rnd() * ads.length)], [x, y + t.h + 3.4, z], yaw);
      I.add(merge([box('#3a3f4a', [-4, 1.2, 0], [0.3, 2.4, 0.3]), box('#3a3f4a', [4, 1.2, 0], [0.3, 2.4, 0.3])]), vt, [x, y + t.h + 0.8, z], yaw);
    }
    placed.push([x, z]);
  };
  // rows of buildings along both sides of every street
  for (const P of [M]) for (const sd of [-1, 1]) for (const row of [0, 1]) {
    let s = 0;
    while (s < P.L) {
      const t = types[Math.floor(rnd() * types.length)];
      const tall = row ? t : types[Math.floor(rnd() * types.length)];
      const tt = row ? (tall.h < 30 ? types[(types.indexOf(tall) + 2) % types.length] : tall) : (t.h > 46 && rnd() < 0.5 ? types[types.indexOf(t) - 2] : t);
      const p = pointAt(P, s + tt.w / 2), off = p.w + P.shoulder + 4 + tt.d / 2 + (row ? tt.d + 6 : 0);
      const q = pointAt(P, s + tt.w / 2, sd * off), yaw = Math.atan2(p.tx, p.tz) + Math.PI / 2;
      if (Math.abs(ctx.turnAt(s)) < 0.5 && footprintOk(q.x, q.z, yaw, tt.w, tt.d, 2.5)) { putBuilding(q.x, q.z, yaw, tt, tints[Math.floor(rnd() * tints.length)]); s += tt.w + 1 + rnd() * 3; }
      else s += 4;
    }
  }
  // corner blocks and the rest of the city, lined up with the street grid
  for (let i = 0, n = 0; i < 4000 && n < 220 * dens; i++) {
    const x = cx + (rnd() - 0.5) * R * 2, z = cz + (rnd() - 0.5) * R * 2, q = queryTrack(T, x, z), e = q.dist - q.limit;
    if (e < 4 || e > 260) continue;
    const t = types[Math.floor(rnd() * types.length)];
    const tt = e > 60 && t.h < 30 ? types[(types.indexOf(t) + 3) % types.length] : t;
    const yaw = Math.floor(rnd() * 4) * Math.PI / 2;
    if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 15)) continue;
    if (!footprintOk(x, z, yaw, tt.w, tt.d, 2.5)) continue;
    putBuilding(x, z, yaw, tt, tints[Math.floor(rnd() * tints.length)]);
    n++;
  }

  // street furniture: lamps arching over the road, trees in planters, hydrants, bins, parked cars
  const lamp = merge([cyl('#3a3f4a', [0, 4, 0], [0.24, 8, 0.24], null, 6), box('#3a3f4a', [0, 7.9, 1.6], [0.16, 0.16, 3.4]), box('#3a3f4a', [0, 7.75, 3.2], [0.5, 0.22, 1]), box('#fff2c0', [0, 7.6, 3.2], [0.4, 0.06, 0.8])]);
  roadside(M, 26, 1.4, (x, y, z, yaw, sd, s) => { if (Math.round(s / 26) % 2 === (sd > 0 ? 0 : 1)) I.add(lamp, vt, [x, y, z], yaw + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)); });
  const planter = merge([box('#8a8f98', [0, 0.4, 0], [1.8, 0.8, 1.8])]);
  const tree = treeRound('#4a8a34', '#5a9a3e', '#3e7a30');
  roadside(M, 14, 2.6, (x, y, z, yaw, sd, s) => { if (Math.round(s / 14) % 3 === 1 && Math.abs(ctx.turnAt(s)) < 0.4) { I.add(planter, vt, [x, y, z]); I.add(tree, vt, [x, y + 0.6, z], s, 0.55); } });
  const hydrant = merge([cyl('#d0302a', [0, 0.45, 0], [0.4, 0.9, 0.4], null, 8), sph('#d0302a', [0, 0.95, 0], [0.42, 0.3, 0.42]), cyl('#d0302a', [0, 0.6, 0], [0.7, 0.16, 0.16], [0, 0, Math.PI / 2], 6)]);
  const bin = merge([cyl('#3a6a3a', [0, 0.5, 0], [0.7, 1, 0.7], null, 8), cyl('#2a4a2a', [0, 1.05, 0], [0.76, 0.1, 0.76], null, 8)]);
  roadside(M, 17, 1.6, (x, y, z, yaw, sd, s) => I.add(Math.round(s / 17) % 2 ? hydrant : bin, vt, [x, y, z], yaw));
  const carCols = ['#e0402c', '#2f7fb0', '#f2c230', '#f4f4f4', '#2a2a2a', '#3aa86a', '#8a8f98', '#e070a0'];
  const cars = carCols.map(c => car(c, c === '#f4f4f4' ? '#2a2a2a' : c));
  const taxi = car('#f2c230', '#f2c230');
  roadside(M, 9, 2.2, (x, y, z, yaw, sd, s) => { if (Math.floor(s / 45) % 3 === 0 && Math.abs(ctx.turnAt(s)) < 0.3) I.add(cars[Math.floor(s / 9) % cars.length], vt, [x, y, z], yaw); });

  // traffic lights on the inside of each square corner
  const tl = merge([cyl('#3a3f4a', [0, 3, 0], [0.2, 6, 0.2], null, 6), box('#2a2a2a', [0, 5.4, 0.3], [0.7, 1.9, 0.5]), sph('#e0402c', [0, 6, 0.58], [0.4, 0.4, 0.15]), sph('#f2c230', [0, 5.4, 0.58], [0.4, 0.4, 0.15]), sph('#3ad04a', [0, 4.8, 0.58], [0.4, 0.4, 0.15])]);
  for (let s = 0; s < T.L; s += 6) {
    const d = ctx.turnAt(s);
    if (Math.abs(d) < 1.2 || Math.abs(ctx.turnAt(s - 6)) >= Math.abs(d) || Math.abs(ctx.turnAt(s + 6)) > Math.abs(d)) continue;
    const sd = d > 0 ? -1 : 1, p = pointAt(M, s), q = pointAt(M, s, sd * (p.w + M.shoulder + 1.5));
    if (!ctx.insideOther(q.x, q.z, M)) I.add(tl, vt, [q.x, H(q.x, q.z), q.z], Math.atan2(p.tx, p.tz) + Math.PI);
  }

  // footbridges over the street
  for (const f of [0.3, 0.55, 0.78]) {
    let s = T.L * f;
    for (let d = 0; d < 160; d += 6) if (!ctx.nearPit(s + d, 40, 20) && !ctx.nearFork(s + d, 30) && !ctx.nearRamp(s + d) && Math.abs(ctx.turnAt(s + d)) < 0.2) { s += d; break; }
    over(s, W => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(merge([
        box('#5a7a9a', [0, 7.4, 0], [W * 2 + 6, 0.6, 3]), box('#3a5a7a', [0, 8.4, 1.45], [W * 2 + 6, 1.4, 0.12]), box('#3a5a7a', [0, 8.4, -1.45], [W * 2 + 6, 1.4, 0.12]), box('#f2c230', [0, 7.0, 1.52], [W * 2 + 6, 0.5, 0.06]),
        ...[-1, 1].flatMap(sd => [box('#8a8f98', [sd * (W + 3), 3.7, 0], [3.4, 7.4, 3.4]), box('#9aa0aa', [sd * (W + 3), 7.6, 0], [3.8, 0.4, 3.8])]),
      ]), vt));
      return g;
    });
  }
  // drawbridge towers on both banks of the canal
  const btower = merge([box('#8a8478', [0, 6, 0], [4, 12, 4]), cone('#3a5a4a', [0, 14, 0], [5.6, 4, 5.6], [0, Math.PI / 4, 0], 4), box('#2a3a4a', [0, 8, 2.02], [1.4, 2.4, 0.06]), box('#5a5c62', [0, 12.2, 0], [4.4, 0.5, 4.4])]);
  for (const c of H.cuts) for (const a of [-1, 1]) for (const l of [-1, 1]) {
    const p = pointAt(M, (c.s0 + c.s1) / 2), W = p.w + M.shoulder + 3;
    const x = c.x + c.tx * a * (c.half + 3) + -c.tz * l * W, z = c.z + c.tz * a * (c.half + 3) + c.tx * l * W;
    I.add(btower, vt, [x, hillAt(M, (c.s0 + c.s1) / 2), z], Math.atan2(c.tx, c.tz));
  }

  // the car park shortcut: concrete decks on pillars, parked cars, stripes and lights
  if (S) {
    const pillar = merge([box('#a8aab0', [0, 2.8, 0], [0.8, 5.6, 0.8])]);
    const deck = merge([box('#9a9ca2', [0, 5.9, 0], [1, 0.6, 1]), box('#f2c230', [0, 5.5, 0], [1, 0.2, 0.06])]);
    const stripe = merge([box('#f4f4f4', [0, 0.02, 0], [0.15, 0.04, 2.4])]);
    const light = new THREE.MeshBasicMaterial({ color: '#e8f4ff' }); light.userData.noShadow = true;
    const lightG = new THREE.BoxGeometry(1.6, 0.12, 0.3);
    for (let s = 14; s < S.L - 14; s += 5) {
      const p = pointAt(S, s), W = p.w + S.shoulder + 5.5, y = hillAt(S, s), yaw = Math.atan2(p.tx, p.tz), rx = p.tz, rz = -p.tx;
      for (const sd of [-1, 1]) {
        I.add(pillar, vt, [p.x + rx * sd * W, y, p.z + rz * sd * W], yaw);
        I.add(pillar, vt, [p.x + rx * sd * (W - 5), y, p.z + rz * sd * (W - 5)], yaw);
        const k = Math.round(s / 5);
        if (k % 3 !== 0) I.add(cars[(k + (sd > 0 ? 3 : 0)) % cars.length], vt, [p.x + rx * sd * (W - 2.4), y, p.z + rz * sd * (W - 2.4)], yaw + Math.PI / 2 * sd);
        I.add(stripe, vt, [p.x + rx * sd * (W - 2.4) + p.tx * 1.25, y, p.z + rz * sd * (W - 2.4) + p.tz * 1.25], yaw + Math.PI / 2);
      }
      I.add(deck, vt, [p.x, y, p.z], 0, [W * 2 + 1, 1, 5.2], null, [0, yaw, 0]);
      I.add(deck, vt, [p.x, y + 5.8, p.z], 0, [W * 2 + 1, 1, 5.2], null, [0, yaw, 0]);
      I.add(lightG, light, [p.x, y + 5.5, p.z], yaw + Math.PI / 2);
    }
    const sign = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#2f6fa0'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 40px Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P  CAR PARK', w / 2, h / 2); });
    const p = pointAt(S, 14), sm = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshStandardMaterial({ map: sign, side: THREE.DoubleSide }));
    sm.position.set(p.x, hillAt(S, 14) + 5.2, p.z); sm.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI; group.add(sm);
  }

  // elevated railway: pillars, deck, rails, and a train going back and forth on it
  {
    const pil = merge([box('#9a9ca2', [0, -0.5, 0], [1.6, 1, 1.6])]);
    for (let d = -LEN; d <= LEN; d += 22) {
      const x = lp.x + ldx * d, z = lp.z + ldz * d, q = queryTrack(T, x, z);
      if (q.dist - q.limit < 1 || nearRing(x, z, 6)) continue;
      const y = H(x, z);
      I.add(pil, vt, [x, railY, z], Math.atan2(ldx, ldz), [1, railY - y + 1, 1]);
    }
    const deckM = new THREE.Mesh(geo.box(), toon('#8a8c92'));
    deckM.scale.set(7, 1.2, LEN * 2); deckM.position.set(lp.x, railY + 0.6, lp.z); deckM.rotation.y = Math.atan2(ldx, ldz); deckM.castShadow = shadows; deckM.receiveShadow = shadows; group.add(deckM);
    const side = new THREE.Mesh(geo.box(), toon('#c8302c'));
    for (const sd of [-1, 1]) { const m = side.clone(); m.scale.set(0.3, 0.9, LEN * 2); m.position.set(lp.x + ldz * sd * 3.4, railY + 1.6, lp.z - ldx * sd * 3.4); m.rotation.y = deckM.rotation.y; group.add(m); }
    const metro = merge([box('#e8ecf0', [0, 1.9, 0], [2.8, 2.8, 12]), box('#2a3a4a', [0, 2.3, 0], [2.84, 1.1, 11]), box('#2f7fb0', [0, 1.0, 0], [2.86, 0.4, 12]), box('#2a3a4a', [0, 2.2, 6.01], [2.2, 1.4, 0.04])]);
    const ox = ldz * 1.6, oz = -ldx * 1.6;
    const a = [lp.x - ldx * LEN, lp.z - ldz * LEN], b = [lp.x + ldx * LEN, lp.z + ldz * LEN];
    mover(train(metro, metro, 3), [[a[0] + ox, a[1] + oz], [b[0] + ox, b[1] + oz], [b[0] - ox, b[1] - oz], [a[0] - ox, a[1] - oz]], 18, 12.5, { y: railY + 1.2 });
  }

  // the ring road with traffic both ways
  {
    const ring = new THREE.RingGeometry(0.96, 1.04, 96, 1);
    ring.rotateX(-Math.PI / 2);
    const rm = new THREE.Mesh(ring, toon('#4c4d52'));
    const ry = H(cx + RX, cz) + 0.2;
    rm.scale.set(RX, 1, RZ); rm.position.set(cx, ry, cz); rm.receiveShadow = shadows; group.add(rm);
    const loopA = ellipse(RX - 3, RZ - 3, 96), loopB = ellipse(RX + 3, RZ + 3, 96).reverse();
    const pick = i => new THREE.Mesh(i % 7 === 0 ? bus(i % 2 ? '#f2c230' : '#e0402c') : i % 4 === 0 ? taxi : cars[i % cars.length], vt);
    mover(Array.from({ length: 14 }, (_, i) => pick(i)), loopA, 16, 2 * Math.PI * RX / 14, { y: ry });
    mover(Array.from({ length: 14 }, (_, i) => pick(i + 3)), loopB, 14, 2 * Math.PI * RX / 14, { y: ry });
  }

  // tower cranes with turning jibs over building sites
  const mast = merge([box('#f2c230', [0, 22, 0], [2, 44, 2]), box('#3a3f4a', [0, 0.5, 0], [6, 1, 6])]);
  const jib = merge([box('#f2c230', [8, 0, 0], [34, 1.4, 1.4]), box('#f2c230', [-6, 0, 0], [10, 1.4, 1.4]), box('#8a8f98', [-9, -1.4, 0], [4, 2.4, 2.4]), box('#3a3f4a', [0, 1.6, 0], [2.4, 3, 2.4]), cyl('#3a3f4a', [18, -6, 0], [0.08, 12, 0.08], null, 4), box('#8a5a32', [18, -12.4, 0], [2.4, 0.8, 1.2])]);
  const frame = merge([...Array.from({ length: 4 }, (_, k) => box('#a8aab0', [0, 4 + k * 4, 0], [14, 0.5, 12])), ...[[-6.6, -5.6], [6.6, -5.6], [-6.6, 5.6], [6.6, 5.6], [0, -5.6], [0, 5.6]].map(([x, z]) => box('#8a8f98', [x, 8, z], [0.6, 16, 0.6]))]);
  let cranes = 0;
  for (let i = 0; i < 800 && cranes < 4; i++) {
    const x = cx + (rnd() - 0.5) * R * 1.6, z = cz + (rnd() - 0.5) * R * 1.6, q = queryTrack(T, x, z);
    if (q.dist - q.limit < 14 || q.dist - q.limit > 120 || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 16) || !footprintOk(x, z, 0, 14, 12, 3)) continue;
    const y = H(x, z);
    I.add(mast, vt, [x, y, z]); I.add(frame, vt, [x + 10, y, z]);
    const j = new THREE.Mesh(jib, vt); j.position.set(x, y + 45, z); j.rotation.y = rnd() * 6; j.castShadow = shadows; group.add(j);
    anim.spin.push({ m: j, axis: 'y', speed: (rnd() < 0.5 ? -1 : 1) * (0.08 + rnd() * 0.1) });
    placed.push([x, z]); cranes++;
  }
  // a park with trees and a fountain
  scatter(90 * dens, 10, 140, (x, y, z, r) => { if (!placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 12) && !nearRing(x, z, 8) && !nearRail(x, z, 6)) I.add(tree, vt, [x, y, z], r() * 6, 0.7 + r() * 0.5); });
  scatter(3, 14, 90, (x, y, z) => {
    if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 14)) return;
    I.add(merge([cyl('#b8b0a4', [0, 0.4, 0], [8, 0.8, 8], null, 16), cyl('#7ab0d8', [0, 0.82, 0], [7, 0.05, 7], null, 16), cyl('#b8b0a4', [0, 1.8, 0], [1, 2.8, 1], null, 10), cyl('#b8b0a4', [0, 3.2, 0], [3, 0.4, 3], null, 12)]), vt, [x, y, z]);
    anim.smoke.push({ x, y: y + 3.6, z, small: true, color: '#e8f4ff' });
  });

  // a helicopter circling and a blimp with an advert
  const heli = new THREE.Group();
  heli.add(new THREE.Mesh(merge([ball('#d0302a', [0, 0, 0], [2.6, 2.4, 4.6]), box('#d0302a', [0, 0.3, -4.2], [0.5, 0.6, 5]), box('#d0302a', [0, 1.2, -6.4], [0.2, 2, 1]), box('#9ad0f0', [0, 0.4, 1.4], [2.2, 1.2, 1.6]), box('#3a3f4a', [-1, -1.6, 0], [0.2, 0.2, 4]), box('#3a3f4a', [1, -1.6, 0], [0.2, 0.2, 4]), cyl('#3a3f4a', [0, 1.6, 0], [0.3, 0.8, 0.3], null, 6)]), vt));
  const rotor = new THREE.Mesh(merge([box('#2a2a2a', [0, 0, 0], [12, 0.12, 0.6]), box('#2a2a2a', [0, 0, 0], [0.6, 0.12, 12])]), vt); rotor.position.y = 2.1; heli.add(rotor);
  anim.spin.push({ m: rotor, axis: 'y', speed: 18 });
  mover([heli], ellipse(R * 0.55, R * 0.45, 48, cx, cz, 0.6), 22, 0, { y: 70, bank: 0.3 });
  const blimpTex = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#e0402c'; g.font = 'italic 900 72px "Russo One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TURNIP COLA', w / 2, h / 2); });
  const blimp = new THREE.Group();
  blimp.add(new THREE.Mesh(merge([ball('#e8ecf0', [0, 0, 0], [12, 12, 40]), box('#e0402c', [0, 5, -18], [0.4, 8, 6]), box('#e0402c', [0, -5, -18], [0.4, 8, 6]), box('#e0402c', [0, 0, -18], [12, 0.4, 6]), box('#3a3f4a', [0, -6.4, 2], [3, 2, 7])]), vt));
  for (const sd of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(22, 5.5), new THREE.MeshStandardMaterial({ map: blimpTex })); b.position.set(sd * 6.05, 0, 0); b.rotation.y = sd * Math.PI / 2; blimp.add(b); }
  mover([blimp], ellipse(R * 0.75, R * 0.7, 48, cx, cz, -0.3), 5, 0, { y: 95, noShadow: true });

  // a skyline on the horizon
  const hm = hazeMat();
  const sky = [];
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + rnd() * 0.05, rr = R * 1.08 + rnd() * 120, h = 40 + rnd() * 130, w = 18 + rnd() * 24;
    sky.push(box(hazy(['#8a96a8', '#9aa4b4', '#7a869a', '#a8b0bc'][i % 4], th.fog, 0.35), [cx + Math.cos(a) * rr, h / 2 - 4, cz + Math.sin(a) * rr], [w, h, w * (0.7 + rnd() * 0.5)], [0, a, 0]));
  }
  const skyM = new THREE.Mesh(merge(sky), hm); group.add(skyM);
}
