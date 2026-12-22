// Props shared by several themes. Everything is merged low-poly geometry with vertex colours.
import * as THREE from 'three';
import { merge, geo, canvasTex, srand } from '../toon.js';
import { box, sph, cyl as cylHi, cone, shade } from '../models.js';

// scenery uses low-poly spheres and cylinders: there are thousands of them
const LOWBALL = new THREE.SphereGeometry(0.5, 8, 6);
const ball = (color, pos, scale, rot) => ({ geo: LOWBALL, color, pos, scale, rot });
const cyl = (color, pos, scale, rot, seg = 8) => cylHi(color, pos, scale, rot, Math.min(seg, 10));
export { box, ball, sph, cyl, cone, shade };

const SKIN = ['#f2c8a0', '#d8a47a', '#a8764e', '#7a5232', '#f6d8bc'];
const SHIRT = ['#e0402c', '#2f7fb0', '#f2c230', '#3aa86a', '#f4f4f4', '#e070a0', '#7a4ab0', '#ff8a2a', '#2a2a2a'];

// Rows of cheering fans, facing +z, centred on x.
export function crowdGeo(r, perRow, rows) {
  const P = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < perRow; i++) {
    if (r() < 0.12) continue;
    const x = (i - (perRow - 1) / 2) * 0.95 + (r() - 0.5) * 0.2, z = -j * 1.1 - 0.4, y = j * 0.45;
    const sh = SHIRT[Math.floor(r() * SHIRT.length)], sk = SKIN[Math.floor(r() * SKIN.length)];
    P.push(cyl(sh, [x, y + 0.75, z], [0.55, 0.9, 0.4], null, 6), ball(sk, [x, y + 1.42, z], [0.42, 0.46, 0.42]));
    if (r() < 0.5) P.push(cyl(sh, [x - 0.3, y + 1.55, z], [0.14, 0.7, 0.14], [0, 0, 0.35], 4), cyl(sh, [x + 0.3, y + 1.55, z], [0.14, 0.7, 0.14], [0, 0, -0.35], 4));
    if (r() < 0.15) P.push(box(SHIRT[Math.floor(r() * 7)], [x + 0.4, y + 2.1, z], [0.9, 0.5, 0.05]));
  }
  return merge(P);
}

// Advertising boards with made-up brands.
const AD_COL = [['#e0402c', '#ffffff'], ['#ffd23f', '#1a1a1a'], ['#2f7fb0', '#ffffff'], ['#3aa86a', '#ffffff'], ['#1a1a1a', '#ffd23f'], ['#f4f4f4', '#e0402c'], ['#7a4ab0', '#ffffff']];
export function adTextures(names) {
  return names.map((name, i) => canvasTex(512, 96, (g, w, h) => {
    const [bg, fg] = AD_COL[i % AD_COL.length];
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.globalAlpha = 0.25; g.fillRect(0, h - 14, w, 14); g.globalAlpha = 1;
    g.font = 'italic 900 56px "Russo One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = fg; g.fillText(name, w / 2, h / 2);
  }));
}

// ---- plants ----
export const treeRound = (a = '#3e7a30', b = '#4f8c38', c = '#356b2a') => merge([cyl('#7a4f2c', [0, 1.4, 0], [0.7, 2.8, 0.7], null, 6), sph(a, [0, 3.8, 0], [4, 3.6, 4]), sph(b, [0.8, 4.6, 0.4], [2.6, 2.4, 2.6]), sph(c, [-0.9, 3.4, -0.6], [2.4, 2.2, 2.4])]);
export const poplar = (c = '#4f8a3a') => merge([cyl('#7a4f2c', [0, 1, 0], [0.5, 2, 0.5], null, 6), { geo: geo.sph(2), color: c, pos: [0, 5, 0], scale: [2.2, 7, 2.2] }]);
export const pine = (snowy = false, c = ['#2d7a4f', '#358a59', '#3f9a64']) => merge([
  cyl('#6b4423', [0, 0.8, 0], [0.6, 1.6, 0.6], null, 6), cone(c[0], [0, 3, 0], [4.2, 3.6, 4.2], null, 7), cone(c[1], [0, 5, 0], [3.2, 3.2, 3.2], null, 7), cone(c[2], [0, 6.8, 0], [2.2, 2.8, 2.2], null, 7),
  ...(snowy ? [cone('#ffffff', [0, 7.9, 0], [1.1, 1.2, 1.1], null, 7), { geo: geo.cone(7), color: '#ffffff', pos: [0, 4.35, 0], scale: [3.6, 0.5, 3.6] }, { geo: geo.cone(7), color: '#ffffff', pos: [0, 6.1, 0], scale: [2.7, 0.45, 2.7] }] : []),
]);
export function palm(lean, frond = ['#3e8a34', '#4f9e3c']) {
  const P = [];
  let x = 0, y = 0, a = 0;
  for (let i = 0; i < 7; i++) { a += lean; P.push(cyl(i % 2 ? '#8a6a44' : '#7a5c3a', [x, y + 0.6, 0], [0.55 - i * 0.04, 1.25, 0.55 - i * 0.04], [0, 0, -a], 8)); x += Math.sin(a) * 1.2; y += Math.cos(a) * 1.2; }
  for (let i = 0; i < 9; i++) { const r = (i / 9) * Math.PI * 2; P.push(ball(frond[i % 2], [x + Math.cos(r) * 1.7, y - 0.4, Math.sin(r) * 1.7], [0.75, 0.14, 3.8], [0.4 * Math.sin(r), -r + Math.PI / 2, 0.4 * Math.cos(r)])); }
  P.push(ball('#5a3a1a', [x + 0.3, y - 0.3, 0.2], [0.45, 0.45, 0.45]), ball('#5a3a1a', [x - 0.2, y - 0.35, -0.25], [0.45, 0.45, 0.45]));
  return merge(P);
}
export const bush = (c = '#4a7a30', d = '#3a6a26') => merge([sph(c, [0, 0.7, 0], [2.2, 1.6, 2.2]), sph(d, [0.8, 0.6, 0.3], [1.4, 1.1, 1.4]), sph(c, [-0.7, 0.5, -0.4], [1.3, 1, 1.3])]);
export const rock = (c = '#8c8478', s = [2.6, 1.6, 2.2]) => merge([{ geo: geo.dodec(), color: c, pos: [0, s[1] * 0.3, 0], scale: s }]);
export const deadTree = (c = '#4a3a2c') => merge([cyl(c, [0, 2.5, 0], [0.6, 5, 0.6], null, 5), cyl(c, [0.9, 4, 0], [0.3, 2.6, 0.3], [0, 0, -0.8], 5), cyl(c, [-0.7, 4.6, 0], [0.25, 2, 0.25], [0, 0, 0.9], 5), cyl(c, [0.2, 5.2, 0.5], [0.2, 1.6, 0.2], [0.6, 0, 0], 5)]);
export const flowers = (c) => merge([cyl('#3e9a32', [0, 0.5, 0], [0.08, 1, 0.08], null, 4), ball(c, [0, 1.05, 0], [0.5, 0.35, 0.5]), cyl('#3e9a32', [0.4, 0.4, 0.2], [0.08, 0.8, 0.08], null, 4), ball(c, [0.4, 0.85, 0.2], [0.45, 0.3, 0.45]), cyl('#3e9a32', [-0.3, 0.45, -0.25], [0.08, 0.9, 0.08], null, 4), ball(c, [-0.3, 0.95, -0.25], [0.45, 0.3, 0.45])]);

// ---- vehicles and critters (face +z) ----
export const car = (c, roof = c) => merge([
  box(c, [0, 0.75, 0], [1.9, 0.75, 4.2]), box(roof, [0, 1.45, -0.2], [1.7, 0.7, 2.2]), box('#9ad0f0', [0, 1.45, 0.92], [1.6, 0.55, 0.06]), box('#9ad0f0', [0, 1.45, -1.32], [1.6, 0.55, 0.06]),
  box('#fff6c8', [-0.65, 0.8, 2.11], [0.4, 0.22, 0.04]), box('#fff6c8', [0.65, 0.8, 2.11], [0.4, 0.22, 0.04]), box('#c8302c', [-0.7, 0.85, -2.11], [0.36, 0.2, 0.04]), box('#c8302c', [0.7, 0.85, -2.11], [0.36, 0.2, 0.04]),
  ...[[-0.9, 1.35], [0.9, 1.35], [-0.9, -1.35], [0.9, -1.35]].map(([x, z]) => cyl('#1c1c1c', [x, 0.38, z], [0.76, 0.3, 0.76], [0, 0, Math.PI / 2], 10)),
]);
export const bus = (c = '#f2c230') => merge([
  box(c, [0, 1.8, 0], [2.5, 2.8, 10]), box('#2a3a4a', [0, 2.3, 0], [2.54, 1.0, 9.2]), box('#2a3a4a', [0, 2.2, 5.01], [2.2, 1.4, 0.04]), box('#ffffff', [0, 3.25, 0], [2.52, 0.12, 10]),
  ...[[-1.15, 3.4], [1.15, 3.4], [-1.15, -3.4], [1.15, -3.4]].map(([x, z]) => cyl('#1c1c1c', [x, 0.5, z], [1, 0.4, 1], [0, 0, Math.PI / 2], 10)),
]);
export const boat = (c = '#f4f4f4', stripe = '#2f6fa0', sail = true) => merge([
  box(c, [0, 0.4, 0], [1.6, 0.8, 4.6]), cone(c, [0, 0.4, 2.8], [1.6, 1.2, 0.8], [Math.PI / 2, 0, 0], 4), box(stripe, [0, 0.82, 0], [1.62, 0.12, 4.6]),
  ...(sail ? [cyl('#d8d8d8', [0, 3.4, 0], [0.12, 5.6, 0.12], null, 6), { geo: new THREE.ConeGeometry(0.5, 1, 3), color: '#ffffff', pos: [0, 3.6, -0.8], scale: [0.1, 5, 3], rot: [0, Math.PI / 2, 0] }] : [box('#e8e8e8', [0, 1.3, -0.6], [1.3, 1, 1.6])]),
]);
export const bird = (c = '#f4f4f4') => merge([ball(c, [0, 0, 0], [0.4, 0.35, 1]), ball(c, [0.7, 0.1, 0], [1.4, 0.06, 0.5], [0, 0, 0.25]), ball(c, [-0.7, 0.1, 0], [1.4, 0.06, 0.5], [0, 0, -0.25]), cone('#f2a030', [0, 0, 0.6], [0.12, 0.3, 0.12], [Math.PI / 2, 0, 0], 4)]);
export function flock(n, c, spread = 14, r = srand(3)) {
  const P = [];
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * spread, y = (r() - 0.5) * 4, z = (r() - 0.5) * spread;
    P.push(ball(c, [x, y, z], [0.4, 0.35, 1]), ball(c, [x + 0.7, y + 0.1, z], [1.4, 0.06, 0.5], [0, 0, 0.3]), ball(c, [x - 0.7, y + 0.1, z], [1.4, 0.06, 0.5], [0, 0, -0.3]));
  }
  return merge(P);
}
// a train: locomotive then carriages, as separate meshes so they bend round the loop
export function train(loco, wagon, n) {
  const out = [new THREE.Mesh(loco, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }))];
  for (let i = 0; i < n; i++) out.push(new THREE.Mesh(wagon, out[0].material));
  return out;
}
export const steamLoco = (c = '#2a6a3a') => merge([
  box(c, [0, 1.3, -1.6], [2.2, 2.4, 2.6]), cyl('#2a2a2a', [0, 1.6, 1.2], [1.8, 3.8, 1.8], [Math.PI / 2, 0, 0], 12), cyl('#2a2a2a', [0, 3.0, 2.4], [0.6, 1.4, 0.6], null, 8),
  box('#c8302c', [0, 0.45, 0], [2.3, 0.4, 6.4]), box('#2a2a2a', [0, 2.75, -1.6], [2.4, 0.25, 2.8]), cone('#c8302c', [0, 0.5, 3.4], [2, 0.8, 1], [Math.PI / 2, 0, 0], 4),
  ...[-2.2, -0.6, 1, 2.4].flatMap(z => [cyl('#c8302c', [-1.1, 0.55, z], [1.1, 0.2, 1.1], [0, 0, Math.PI / 2], 12), cyl('#c8302c', [1.1, 0.55, z], [1.1, 0.2, 1.1], [0, 0, Math.PI / 2], 12)]),
]);
export const wagon = (c = '#a8402c', top = '#5a3a22') => merge([
  box(c, [0, 1.5, 0], [2.3, 2.2, 6]), box(top, [0, 2.7, 0], [2.5, 0.25, 6.2]), box('#fff2c0', [-1.16, 1.8, 0], [0.04, 0.8, 4.6]), box('#fff2c0', [1.16, 1.8, 0], [0.04, 0.8, 4.6]),
  box('#2a2a2a', [0, 0.35, 0], [2, 0.4, 5.6]), ...[-2, 2].flatMap(z => [cyl('#2a2a2a', [-1.05, 0.45, z], [0.8, 0.2, 0.8], [0, 0, Math.PI / 2], 10), cyl('#2a2a2a', [1.05, 0.45, z], [0.8, 0.2, 0.8], [0, 0, Math.PI / 2], 10)]),
]);

// a hot-air balloon
export function balloon(a, b) {
  const parts = [];
  for (let k = 0; k < 8; k++) parts.push({ geo: new THREE.SphereGeometry(1, 16, 12, (k / 8) * Math.PI * 2, Math.PI / 4), color: k % 2 ? a : b, pos: [0, 9, 0], scale: [6, 7, 6] });
  parts.push(cone(a, [0, 2.6, 0], [3.4, 3, 3.4], [Math.PI, 0, 0], 8), box('#8a5a32', [0, 0.6, 0], [1.6, 1.2, 1.6]), box('#6b3a1a', [0, 1.25, 0], [1.7, 0.15, 1.7]));
  return merge(parts);
}

// material for far backdrops: no fog, colours already faded toward the haze
export function hazeMat() { return new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }); }
export const hazy = (hex, fog, t) => '#' + new THREE.Color(hex).lerp(new THREE.Color(fog), t).getHexString();

// a stone tunnel / arch run over a stretch of road: arch segments plus a heap on top
export function tunnel(ctx, P, s0, s1, { color = '#8a8478', heap = '#7a7468', lamps = '#ffd98a', height = 0.8, heapScale = 1, step = 2.4 } = {}) {
  const { I, H } = ctx;
  const archG = new THREE.TorusGeometry(1, 0.2, 6, 14, Math.PI);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
  const heapG = merge([{ geo: geo.dodec(), color: heap, scale: [1, 1, 1] }]);
  const lamp = new THREE.MeshBasicMaterial({ color: lamps });
  lamp.userData.noShadow = true;
  const lampG = new THREE.IcosahedronGeometry(0.25, 1);
  const vt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  for (let s = s0; s < s1; s += step) {
    const p = ctx.pointAt(P, s), W = p.w + P.shoulder + 0.8, y = ctx.hillAt(P, s), yaw = Math.atan2(p.tx, p.tz);
    I.add(archG, mat, [p.x, y - 0.4, p.z], 0, [W, W * height, 7], null, [0, yaw, 0]);
    const rx = p.tz, rz = -p.tx;
    if (heapScale > 0) for (let j = -2; j <= 2; j++) I.add(heapG, vt, [p.x + rx * j * W * 0.55, y + W * height + 2 + (2 - Math.abs(j)) * 1.6 * heapScale, p.z + rz * j * W * 0.55], s + j, [W * 0.9, 5 * heapScale, 6]);
    if (Math.round(s / step) % 3 === 0) for (const sd of [-1, 1]) I.add(lampG, lamp, [p.x + rx * sd * (W - 1.2), y + W * height * 0.62, p.z + rz * sd * (W - 1.2)]);
  }
}
