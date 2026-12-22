// Builds the 3D world for a track: sky, terrain, roads, ramps, pits and the parts every track shares.
// Each theme's own scenery lives in ./scenery/<theme>.js.
import * as THREE from 'three';
import { queryTrack, inRange } from '../sim/track.js';
import { pointAt, hillAt } from '../sim/path.js';
import { merge, geo, toon, vtoon, canvasTex, srand, fbm, noise, detailTex } from './toon.js';
import { box, ball, cyl, itemBoxMaterial, shade } from './models.js';
import { crowdGeo, adTextures } from './scenery/kit.js';
import farm from './scenery/farm.js';
import snow from './scenery/snow.js';
import beach from './scenery/beach.js';
import egypt from './scenery/egypt.js';
import swamp from './scenery/swamp.js';
import city from './scenery/city.js';

const BUILDERS = { farm, snow, beach, egypt, swamp, city };

// rise*: how far the land climbs beside the road (inside / outside the loop), so you can't see across the map
export const THEMES = {
  farm: {
    skyTop: '#3a7bd0', skyBot: '#d8e8f4', fog: '#cddcea', fogNear: 90, fogFar: 430, sun: '#fff1dc', sunI: 3.3, hemiSky: '#d2e3ff', hemiGround: '#55663a', hemiI: 0.8,
    ground: ['#6c9443', '#5a8238', '#83a656'], groundTex: 'grass', shoulder: '#9c8a68', cliff: '#8a7a54', road: '#77736d', roadTex: 'asphalt', line: '#f2f0e8', curb: ['#c8302c', '#f2f2f2'],
    short: '#a88a62', shortTex: 'dirt', pit: '#5a3e22', pitKind: 'mud', ramp: ['#a8794a', '#8a5e36'], clouds: '#ffffff',
    riseIn: 10, riseOut: 9, riseLen: 34, amp: 12, nScale: 0.012, ads: ['TURNIP COLA', 'MOO JUICE', 'HONK! OIL', 'PIE-O-MATIC', 'BAA-NANA'],
  },
  snow: {
    skyTop: '#4a74b4', skyBot: '#e2ebf5', fog: '#d4e0ec', fogNear: 80, fogFar: 400, sun: '#ffffff', sunI: 2.9, hemiSky: '#e0eaff', hemiGround: '#8c9bb5', hemiI: 0.9,
    ground: ['#eef3fa', '#dde6f2', '#f8fbff'], groundTex: 'snow', shoulder: '#cfd9e6', cliff: '#6f7d94', road: '#686d78', roadTex: 'asphalt', line: '#f4f4f4', curb: ['#2a62c0', '#f2f2f2'],
    short: '#b8d8ec', shortTex: 'snow', pit: '#0c1a3c', pitKind: 'crevasse', ramp: ['#b03a3a', '#e8e8e8'], clouds: '#ffffff',
    riseIn: 34, riseOut: 26, riseLen: 40, amp: 26, nScale: 0.011, ads: ['FROSTY POPS', 'HONK! OIL', 'YETI SKIS', 'HOT COCOA', 'QUACK TYRES'],
  },
  beach: {
    skyTop: '#2f86dc', skyBot: '#cdebf6', fog: '#cde6f0', fogNear: 110, fogFar: 470, sun: '#fff3df', sunI: 3.4, hemiSky: '#d8ecff', hemiGround: '#c8b48a', hemiI: 0.85,
    ground: ['#e2cd98', '#d6bf88', '#ecdcae'], groundTex: 'sand', shoulder: '#e8d8aa', cliff: '#a08a64', road: '#6a6a6f', roadTex: 'asphalt', line: '#f4f4f4', curb: ['#e0402c', '#f4f4f4'],
    short: '#a07a50', shortTex: 'dirt', pit: '#1f9cc0', pitKind: 'water', ramp: ['#b08250', '#8a6038'], clouds: '#ffffff', water: -1.2,
    riseIn: 24, riseOut: 3, riseLen: 40, amp: 9, nScale: 0.013, sea: 22, ads: ['COCO LOCO', 'SUNNY SODA', 'SURF WAX', 'TURNIP COLA', 'PIE-O-MATIC'],
  },
  egypt: {
    skyTop: '#3d7fd6', skyBot: '#f4e2b8', fog: '#efdab0', fogNear: 100, fogFar: 450, sun: '#fff0d4', sunI: 3.6, hemiSky: '#ffeccc', hemiGround: '#a87a44', hemiI: 0.8,
    ground: ['#e0b878', '#d4a868', '#ecc890'], groundTex: 'sand', shoulder: '#d8b47c', cliff: '#c08a50', road: '#e2cca4', roadTex: 'paving', line: null, curb: ['#9a6a3a', '#e8d0a0'],
    short: '#b88a58', shortTex: 'paving', pit: '#2f9aa8', pitKind: 'water', ramp: ['#b08250', '#8a6038'], clouds: '#ffffff',
    riseIn: 9, riseOut: 13, riseLen: 36, amp: 18, nScale: 0.014, dunes: true, ads: ['SPHINX FIZZ', 'MUMMY WRAPS', 'HONK! OIL', 'CAMEL CARS', 'PIE-O-MATIC'],
  },
  swamp: {
    skyTop: '#62806e', skyBot: '#cbd6ba', fog: '#a9b99a', fogNear: 35, fogFar: 250, sun: '#fff0cc', sunI: 2.6, hemiSky: '#d8e8c8', hemiGround: '#3a4a2a', hemiI: 1.0,
    ground: ['#5a6a32', '#4a5a2a', '#6c7c3a'], groundTex: 'grass', shoulder: '#6a5a3a', cliff: '#4a4030', road: '#72603f', roadTex: 'dirt', line: null, curb: ['#5a4028', '#7a5c38'],
    short: '#8a6a44', shortTex: 'dirt', pit: '#3a4a22', pitKind: 'water', ramp: ['#7a5a36', '#5a4028'], clouds: '#e8efe0', water: -0.7,
    riseIn: 0, riseOut: 0, riseLen: 20, amp: 4, nScale: 0.02, marsh: true, ads: ['GATOR-ADE', 'BAYOU BBQ', 'SWAMP POP', 'HONK! OIL', 'FROG LEGS'],
  },
  city: {
    skyTop: '#4a86d4', skyBot: '#dfe8f0', fog: '#cfd8e2', fogNear: 110, fogFar: 480, sun: '#fff4e4', sunI: 3.2, hemiSky: '#dbe6ff', hemiGround: '#5a5a60', hemiI: 0.85,
    ground: ['#8c8f94', '#82858a', '#96999e'], groundTex: 'paving', shoulder: '#a9abb0', cliff: '#7a7c80', road: '#4c4d52', roadTex: 'asphalt', line: '#f4f4f4', dash: '#f2c230', curb: ['#d0302a', '#f2f2f2'],
    short: '#6e7076', shortTex: 'asphalt', pit: '#2a5a7a', pitKind: 'water', ramp: ['#8a8f98', '#5a5e66'], clouds: '#ffffff',
    riseIn: 0, riseOut: 0, riseLen: 20, amp: 0, nScale: 0.01, flat: true, ads: ['MEGA MART', 'TURNIP COLA', 'HONK! OIL', 'PIE-O-MATIC', 'TAXI TAXI', 'QUACK TYRES'],
  },
};

const smooth01 = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const C = new THREE.Color();

// Ground height everywhere. Near the road it follows the road; further out it blends to a smoothed average of the
// nearby road heights and climbs into banks and ridges, so the land between road sections hides the rest of the lap.
function makeTerrain(T, th, b) {
  const CELL = 8, R = 70, R2 = R * R;
  const gx = Math.ceil((b.maxX - b.minX) / CELL) + 2, gz = Math.ceil((b.maxZ - b.minZ) / CELL) + 2;
  const sw = new Float32Array(gx * gz), sh = new Float32Array(gx * gz), ins = new Float32Array(gx * gz);
  const M = T.main;
  for (const P of [M, T.shortcut].filter(Boolean)) {
    for (let i = 0; i < P.n; i += 2) {
      const x = P.x[i], z = P.z[i], h = P.hy[i];
      const cx = Math.round((x - b.minX) / CELL), cz = Math.round((z - b.minZ) / CELL), rc = Math.ceil(R / CELL);
      for (let j = Math.max(0, cz - rc); j <= Math.min(gz - 1, cz + rc); j++) for (let k = Math.max(0, cx - rc); k <= Math.min(gx - 1, cx + rc); k++) {
        const dx = b.minX + k * CELL - x, dz = b.minZ + j * CELL - z, d2 = dx * dx + dz * dz;
        if (d2 > R2) continue;
        const w = (1 - d2 / R2) ** 2;
        sw[j * gx + k] += w; sh[j * gx + k] += w * h;
      }
    }
  }
  let mean = 0; for (let i = 0; i < M.n; i++) mean += M.hy[i]; mean /= M.n;
  // inside the main loop? (ray cast)
  for (let j = 0; j < gz; j++) for (let k = 0; k < gx; k++) {
    const x = b.minX + k * CELL, z = b.minZ + j * CELL;
    let c = false;
    for (let i = 0, n = M.n; i < n; i += 2) {
      const i2 = (i + 2) % n, z1 = M.z[i], z2 = M.z[i2];
      if ((z1 > z) !== (z2 > z) && x < M.x[i] + ((z - z1) / (z2 - z1)) * (M.x[i2] - M.x[i])) c = !c;
    }
    const id = j * gx + k;
    ins[id] = c ? 1 : 0;
    sh[id] = sw[id] > 0.01 ? (sh[id] + mean * 0.02) / (sw[id] + 0.02) : mean;
  }
  const grid = (A, x, z) => {
    const fx = Math.max(0, Math.min(gx - 1.001, (x - b.minX) / CELL)), fz = Math.max(0, Math.min(gz - 1.001, (z - b.minZ) / CELL));
    const k = Math.floor(fx), j = Math.floor(fz), u = fx - k, v = fz - j, i = j * gx + k;
    return (A[i] * (1 - u) + A[i + 1] * u) * (1 - v) + (A[i + gx] * (1 - u) + A[i + gx + 1] * u) * v;
  };
  // channels across the road at every pit, so a missed jump drops into water, mud or a crevasse
  const cuts = T.pits.map(p => {
    const mid = (p.s0 + p.s1) / 2, q = pointAt(M, mid);
    return { x: q.x, z: q.z, tx: q.tx, tz: q.tz, half: (p.s1 - p.s0) / 2 + 0.5, bottom: hillAt(M, mid) - (th.pitKind === 'crevasse' ? 14 : 4.5), s0: p.s0 - 8, s1: p.s1 + 8 };
  });
  const bridge = !!(T.def.shortcut && T.def.shortcut.bridge);
  const H = (x, z) => {
    const q = queryTrack(T, x, z);
    const base = hillAt(q.path, q.s);
    const e = q.dist - q.limit;
    let h = base;
    let inside = 0;
    // under a bridge shortcut (pier, boardwalk) the ground drops away to the water
    if (bridge && q.path === T.shortcut && e < 6) {
      const t = smooth01((q.s - 10) / 10) * smooth01((T.shortcut.L - 10 - q.s) / 10);
      h -= (h - (th.water !== undefined ? th.water - 2 : h - 4)) * t;
      if (t > 0.5) return h;
    }
    if (e > 0) {
      inside = grid(ins, x, z);
      const f = smooth01(e / 46);
      const rise = (th.riseOut + (th.riseIn - th.riseOut) * inside) * smooth01((e - 1) / th.riseLen);
      let n = fbm(x * th.nScale + 3.1, z * th.nScale - 1.7) - 0.45;
      if (th.dunes) n = (1 - Math.abs(noise(x * 0.018 + z * 0.006, z * 0.02) * 2 - 1)) * 0.8 - 0.3 + n * 0.5;
      h = base * (1 - f) + grid(sh, x, z) * f + rise + n * th.amp * smooth01((e - 4) / 40);
      if (th.sea !== undefined) h += ((th.water - 7) - h) * smooth01((e - th.sea) / 60) * (1 - inside);
      if (th.marsh) {
        const isle = fbm(x * 0.03 + 7, z * 0.03 - 3);
        const wet = th.water - 1.6 + Math.max(0, isle - 0.5) * 9;
        h += (wet - h) * smooth01((e - 1.5) / 10);
      }
    }
    for (const c of cuts) {
      const dx = x - c.x, dz = z - c.z, along = Math.abs(dx * c.tx + dz * c.tz), lat = Math.abs(dx * -c.tz + dz * c.tx);
      if (lat > 75 || along > c.half + 14) continue;
      if (e <= 2 && !(q.path === M && inRange(q.s, c.s0, c.s1, T.L))) continue;
      const ch = c.bottom + Math.max(0, along - c.half) * 1.4 + smooth01((lat - 55) / 20) * 40;
      if (ch < h) h = ch;
    }
    return h;
  };
  H.inside = (x, z) => grid(ins, x, z);
  H.cuts = cuts;
  return H;
}

class Inst {
  constructor() { this.map = new Map(); }
  add(g, mat, pos, rotY = 0, scale = 1, color = null, rot = null) {
    const key = g.uuid + mat.uuid;
    if (!this.map.has(key)) this.map.set(key, { g, mat, items: [] });
    this.map.get(key).items.push({ pos, rotY, scale, color, rot });
  }
  build(parent, shadows, receive = shadows) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    // split big sets into map tiles so off-screen tiles (and tiles outside the shadow area) are skipped
    const TILE = 140, sets = [];
    for (const { g, mat, items } of this.map.values()) {
      if (items.length < 24) { sets.push({ g, mat, items }); continue; }
      const tiles = new Map();
      for (const it of items) { const k = Math.floor(it.pos[0] / TILE) + ':' + Math.floor(it.pos[2] / TILE); if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(it); }
      for (const list of tiles.values()) sets.push({ g, mat, items: list });
    }
    for (const { g, mat, items } of sets) {
      const im = new THREE.InstancedMesh(g, mat, items.length);
      const colored = items.some(t => t.color);
      items.forEach((it, i) => {
        if (it.rot) e.set(it.rot[0], it.rot[1], it.rot[2]); else e.set(0, it.rotY, 0);
        q.setFromEuler(e);
        if (typeof it.scale === 'number') s.setScalar(it.scale); else s.set(...it.scale);
        p.set(...it.pos);
        m.compose(p, q, s);
        im.setMatrixAt(i, m);
        if (colored) im.setColorAt(i, C.set(it.color || '#ffffff'));
      });
      im.castShadow = shadows && !mat.userData.noShadow; im.receiveShadow = receive;
      im.computeBoundingSphere();
      parent.add(im);
    }
    this.map.clear();
  }
}

// Non-indexed strip along a path between two lateral offsets.
function strip(P, a, b, yOff, colorFn, opts = {}) {
  const pos = [], colr = [], uv = [];
  const step = opts.step || 1;
  const s0 = opts.s0 ?? 0, s1 = opts.s1 ?? P.L;
  const push = (p, c, u, v) => { pos.push(p.x, p.y, p.z); colr.push(c.r, c.g, c.b); uv.push(u, v); };
  const corner = (s, lat) => { const r = pointAt(P, s, lat, {}); r.y = (opts.yFn ? opts.yFn(s, lat) : hillAt(P, s)) + yOff; return r; };
  let idx = 0;
  for (let s = s0; s < s1 - 0.001; s += P.ds * step, idx++) {
    const sN = Math.min(s1, s + P.ds * step);
    if (opts.skip && opts.skip(s, sN, idx)) continue;
    const la = typeof a === 'function' ? a(s) : a, lb = typeof b === 'function' ? b(s) : b;
    const la2 = typeof a === 'function' ? a(sN) : a, lb2 = typeof b === 'function' ? b(sN) : b;
    const c1 = corner(s, la), c2 = corner(s, lb), c3 = corner(sN, la2), c4 = corner(sN, lb2);
    const col = new THREE.Color(colorFn ? colorFn(idx, s) : '#ffffff');
    const u0 = s / (opts.uLen || 4), u1 = sN / (opts.uLen || 4);
    const up = (c3.z - c1.z) * (c2.x - c1.x) - (c3.x - c1.x) * (c2.z - c1.z) > 0;
    if (up) { push(c1, col, u0, 0); push(c3, col, u1, 0); push(c2, col, u0, 1); push(c2, col, u0, 1); push(c3, col, u1, 0); push(c4, col, u1, 1); }
    else { push(c1, col, u0, 0); push(c2, col, u0, 1); push(c3, col, u1, 0); push(c2, col, u0, 1); push(c4, col, u1, 1); push(c3, col, u1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const N = g.attributes.normal.array;
  for (let i = 1; i < N.length; i += 3) if (N[i] < 0) { N[i - 1] *= -1; N[i] *= -1; N[i + 1] *= -1; }
  return g;
}

export function buildWorld(T, quality) {
  const def = T.def, th = THEMES[def.theme];
  const group = new THREE.Group();
  const rnd = srand(def.id.length * 7919 + 13);
  const shadows = quality !== 'low';
  const dens = quality === 'low' ? 0.5 : quality === 'medium' ? 0.8 : 1;
  const anim = { lava: [], pads: [], spin: [], smoke: [], bob: [], float: [], movers: [], cheer: [], blink: [], water: null };
  const M = T.main, S = T.shortcut;
  const pitSkip = (s, sN) => T.pits.some(p => inRange(s, p.s0 - 0.6, p.s1 + 0.6, T.L) || inRange(sN, p.s0 - 0.6, p.s1 + 0.6, T.L));

  // ---- sky ----
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(th.skyTop) }, bot: { value: new THREE.Color(th.skyBot) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.08,0.0,1.0); gl_FragColor = vec4(mix(bot, top, pow(h,0.8)),1.0); }',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 12), skyMat);
  sky.renderOrder = -10;
  group.add(sky);

  // ---- bounds ----
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < M.n; i++) { minX = Math.min(minX, M.x[i]); maxX = Math.max(maxX, M.x[i]); minZ = Math.min(minZ, M.z[i]); maxZ = Math.max(maxZ, M.z[i]); }
  const PAD = 200;
  minX -= PAD; maxX += PAD; minZ -= PAD; maxZ += PAD;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const bounds = { minX, maxX, minZ, maxZ, cx, cz, r: Math.max(maxX - minX, maxZ - minZ) / 2 };
  const H = makeTerrain(T, th, bounds);

  // ---- terrain ----
  const spacing = quality === 'low' ? 6 : 4;
  const nx = Math.ceil((maxX - minX) / spacing), nz = Math.ceil((maxZ - minZ) / spacing);
  const tg = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, nx, nz);
  tg.rotateX(-Math.PI / 2);
  tg.translate(cx, 0, cz);
  const tp = tg.attributes.position.array;
  const tcol = new Float32Array(tp.length);
  const eArr = new Float32Array(tp.length / 3);
  for (let i = 0; i < tp.length; i += 3) {
    const x = tp[i], z = tp[i + 2];
    const q = queryTrack(T, x, z);
    const e = q.dist - q.limit;
    eArr[i / 3] = e;
    tp[i + 1] = H(x, z) - (e < 0 ? 0.05 : 0);
  }
  tg.computeVertexNormals();
  const nrm = tg.attributes.normal.array;
  const g0 = new THREE.Color(th.ground[0]), g1 = new THREE.Color(th.ground[1]), g2 = new THREE.Color(th.ground[2]), shC = new THREE.Color(th.shoulder), cliff = new THREE.Color(th.cliff);
  const fields = [new THREE.Color('#c9a64e'), new THREE.Color('#7a5434'), new THREE.Color('#5a8a34'), new THREE.Color('#e8d26a')];
  const tmp = new THREE.Color();
  for (let i = 0; i < tp.length; i += 3) {
    const x = tp[i], y = tp[i + 1], z = tp[i + 2], e = eArr[i / 3], ny = nrm[i + 1];
    const n = fbm(x * 0.05, z * 0.05);
    C.copy(g0).lerp(n > 0.5 ? g2 : g1, Math.abs(n - 0.5) * 2.2);
    switch (def.theme) {
      case 'farm':
        if (e > 18 && ny > 0.9) {
          const fx = Math.floor((x + 1000) / 46), fz = Math.floor((z + 1000) / 38);
          const hsh = ((fx * 73856093) ^ (fz * 19349663)) >>> 0;
          if (hsh % 3 === 0) { const fc = fields[hsh % 12 % 4]; const row = Math.floor(x / 3.2) % 2 ? 0.84 : 1; C.copy(fc).multiplyScalar(row); }
        }
        break;
      case 'snow':
        if (y > 26) C.lerp(tmp.set('#ffffff'), 0.6);
        break;
      case 'beach':
        if (y < th.water + 0.6) C.set('#b89c6a').lerp(tmp.set('#8a7650'), smooth01((th.water + 0.6 - y) / 3));
        else if (e > 14 && y > 4) C.lerp(tmp.set(n > 0.5 ? '#4f8a3a' : '#5f9a44'), smooth01((y - 4) / 6) * 0.9);
        break;
      case 'egypt': {
        const ripple = Math.sin(x * 0.9 + Math.sin(z * 0.2) * 2) * 0.5 + 0.5;
        C.multiplyScalar(0.94 + ripple * 0.08);
        break;
      }
      case 'swamp':
        if (y < th.water + 0.4) C.set('#3e4424').lerp(tmp.set('#2a2e18'), smooth01((th.water + 0.4 - y) / 2));
        else if (n > 0.6) C.lerp(tmp.set('#3e5a24'), 0.5);
        break;
      case 'city': {
        // grass parks between the paved squares
        const fx = Math.floor((x + 1000) / 30), fz = Math.floor((z + 1000) / 30);
        const hsh = ((fx * 73856093) ^ (fz * 19349663)) >>> 0;
        if (e > 14 && hsh % 4 === 0) C.set(n > 0.5 ? '#5f8a3e' : '#6a9644');
        break;
      }
    }
    if (def.theme !== 'city' && def.theme !== 'swamp' && e > 2) C.lerp(cliff, smooth01((0.86 - ny) / 0.16) * 0.9);
    if (e < 3.5) C.lerp(shC, 1 - smooth01((e + 0.5) / 4));
    tcol[i] = C.r; tcol[i + 1] = C.g; tcol[i + 2] = C.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, map: detailTex(th.groundTex, (maxX - minX) / 9, (maxZ - minZ) / 9) }));
  terrain.receiveShadow = shadows;
  group.add(terrain);

  // ---- roads ----
  const roadMat = vtoon({ roughness: 0.92, map: detailTex(th.roadTex, 1, th.roadTex === 'paving' ? 2 : 3), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const paintMat = vtoon({ roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const addStrip = (g, mat = roadMat) => { mat.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mat); m.receiveShadow = shadows; group.add(m); return m; };
  const wM = s => pointAt(M, s).w;
  addStrip(strip(M, s => -wM(s), s => wM(s), 0.14, () => th.road, { skip: pitSkip, uLen: th.roadTex === 'paving' ? 8 : 4 }));
  for (const side of [-1, 1]) {
    if (th.line) addStrip(strip(M, s => side * (wM(s) - 0.75), s => side * (wM(s) - 0.4), 0.17, () => th.line, { skip: pitSkip }), paintMat);
    addStrip(strip(M, s => side * wM(s), s => side * (wM(s) + 1.0), 0.16, i => th.curb[i % 2], { skip: pitSkip }), paintMat);
  }
  if (th.dash) addStrip(strip(M, -0.18, 0.18, 0.17, () => th.dash, { skip: (s, sN, i) => i % 3 !== 0 || pitSkip(s, sN) }), paintMat);
  if (S) {
    const wS = s => pointAt(S, s).w;
    addStrip(strip(S, s => -wS(s), s => wS(s), 0.1, () => th.short, { s0: 12, s1: S.L - 12 }), vtoon({ roughness: 1, map: detailTex(th.shortTex, 1, 2), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }

  // start line + banner
  const checker = canvasTex(64, 16, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 4, y * 4, 4, 4); } });
  checker.magFilter = THREE.NearestFilter;
  const startW = M.w[0];
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(startW * 2, 2.4), new THREE.MeshBasicMaterial({ map: checker, polygonOffset: true, polygonOffsetFactor: -4 }));
  const p0 = pointAt(M, 0);
  sl.rotation.order = 'YXZ'; sl.rotation.y = Math.atan2(p0.tx, p0.tz); sl.rotation.x = -Math.PI / 2;
  sl.position.set(p0.x, hillAt(M, 0) + 0.2, p0.z);
  group.add(sl);
  const banner = canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = th.curb[0]; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23f'; g.fillRect(0, h - 12, w, 12); g.fillRect(0, 0, w, 12);
    g.font = 'italic 52px "Russo One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#2a1840'; g.strokeText('HAYRIDE HAVOC', w / 2, h / 2 + 3);
    g.fillStyle = '#fff'; g.fillText('HAYRIDE HAVOC', w / 2, h / 2 + 3);
  });
  const arch = new THREE.Group();
  const postMat = toon('#ffd23f');
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(geo.cyl(10), postMat); post.scale.set(0.9, 8, 0.9); post.position.set(sx * (startW + 2.5), 4, 0); arch.add(post);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry((startW + 2.5) * 2 + 1, 2.4, 0.6), [toon(th.curb[0]), toon(th.curb[0]), toon('#ffd23f'), toon('#ffd23f'), new THREE.MeshBasicMaterial({ map: banner }), new THREE.MeshBasicMaterial({ map: banner })]);
  bar.position.y = 8.2; arch.add(bar);
  arch.traverse(o => { if (o.isMesh) o.castShadow = shadows; });
  arch.position.set(p0.x, hillAt(M, 0), p0.z);
  arch.rotation.y = Math.atan2(p0.tx, p0.tz) + Math.PI;
  group.add(arch);

  // ---- ramps ----
  const rampMat = vtoon({ roughness: 0.85, map: detailTex(def.theme === 'farm' || def.theme === 'swamp' ? 'dirt' : 'asphalt', 1, 1) });
  for (const r of T.ramps) {
    const P = r.path;
    const half = r.pit ? pointAt(P, r.s1).w + P.shoulder : r.half;
    const yFn = (s) => { let d = s - r.s0; if (d < 0) d += P.L; return hillAt(P, s) + r.h * Math.min(1, Math.max(0, d / r.len)); };
    addStrip(strip(P, r.off - half, r.off + half, 0.18, i => th.ramp[Math.floor(i / 3) % 2], { s0: r.s0, s1: r.s1, step: 0.5, yFn }), rampMat);
    const lip = pointAt(P, r.s1, r.off);
    const face = new THREE.Mesh(geo.box(), toon(shade(th.ramp[1], 0.7)));
    face.scale.set(half * 2, r.h + 4, 0.4);
    face.position.set(lip.x, hillAt(P, r.s1) + r.h / 2 - 1.9, lip.z);
    face.rotation.y = Math.atan2(lip.tx, lip.tz);
    group.add(face);
    for (const sd of [-1, 1]) addStrip(strip(P, r.off + sd * half - 0.25 * sd, r.off + sd * half + 0.25 * sd, 0.2, () => shade(th.ramp[1], 0.6), { s0: r.s0, s1: r.s1, step: 0.5, yFn }), rampMat);
  }

  // ---- pits: a channel across the road with water, mud or a dark crevasse in it ----
  const pitMat = th.pitKind === 'water' ? new THREE.MeshStandardMaterial({ color: th.pit, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.9 })
    : th.pitKind === 'mud' ? new THREE.MeshStandardMaterial({ color: th.pit, roughness: 0.35, metalness: 0.05 }) : new THREE.MeshBasicMaterial({ color: th.pit });
  for (const c of H.cuts) {
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pitMat);
    surf.rotation.order = 'YXZ'; surf.rotation.y = Math.atan2(c.tx, c.tz); surf.rotation.x = -Math.PI / 2;
    surf.scale.set(110, c.half * 2 + 10, 1);
    surf.position.set(c.x, c.bottom + (th.pitKind === 'crevasse' ? 2 : 2.2), c.z);
    surf.receiveShadow = shadows;
    group.add(surf);
  }

  // ---- boost pads ----
  const padTex = canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#ff9a1f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff36b';
    for (let y = 0; y < 2; y++) { g.beginPath(); g.moveTo(8, 60 + y * 64); g.lineTo(32, 20 + y * 64); g.lineTo(56, 60 + y * 64); g.lineTo(56, 44 + y * 64); g.lineTo(32, 6 + y * 64 + 14); g.lineTo(8, 44 + y * 64); g.fill(); }
  }, true);
  padTex.repeat.set(1, 2);
  anim.pads.push(padTex);
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, polygonOffset: true, polygonOffsetFactor: -4 });
  for (const b of T.boosts) {
    const p = pointAt(b.path, b.s, b.off);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b.half * 2, b.len), padMat);
    m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(p.tx, p.tz); m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, hillAt(b.path, b.s) + 0.21, p.z);
    group.add(m);
  }
  for (const z of T.ice) {
    const g = strip(M, s => -wM(s) + 0.5, s => wM(s) - 0.5, 0.19, () => '#bfeaff', { s0: z.s0, s1: z.s1 });
    addStrip(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.75, emissive: 0x204060, polygonOffset: true, polygonOffsetFactor: -3 }));
  }

  // ---- item boxes ----
  const boxMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), itemBoxMaterial(), Math.max(1, T.boxes.length));
  group.add(boxMesh);

  // ---- helpers for the scenery builders ----
  const I = new Inst();
  const insideOther = (x, z, P) => {
    const q = queryTrack(T, x, z);
    return q.dist < q.limit - 0.2 || (P === M && S && q.path === S);
  };
  const nearPit = (s, before = 20, after = 10) => T.pits.some(p => inRange(s, p.s0 - before, p.s1 + after, T.L));
  const nearFork = (s, d = 50) => !!S && (inRange(s, S.fromS - d, S.fromS + d, T.L) || inRange(s, S.toS - d, S.toS + d, T.L));
  // a clear stretch of main road for a tunnel: pick by score (higher is better), away from forks, pits and ramps
  const pickStretch = (len, score) => {
    let best = -1, bs = -Infinity;
    for (let s = 0; s < T.L; s += 4) {
      let ok = true;
      for (let d = -10; d <= len + 10 && ok; d += 4) { const t = (s + d) % T.L; if (nearFork(t, 30) || nearPit(t, 40, 20) || nearRamp(t)) ok = false; }
      if (!ok) continue;
      const v = score(s + len / 2);
      if (v > bs) { bs = v; best = s; }
    }
    return best;
  };
  const nearRamp = s => T.ramps.some(r => r.path === M && inRange(s, r.s0 - 4, r.s1 + 4, T.L));
  const turnAt = (s, P = M) => {
    const a = pointAt(P, s - 10), b = pointAt(P, s + 10);
    const d = Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz);
    return Math.atan2(Math.sin(d), Math.cos(d)); // > 0 turns left
  };
  // place things along a road, beyond the drivable edge: fn(x, y, z, yaw, side, s, extra)
  const roadside = (P, step, extra, fn, opts = {}) => {
    const s0 = opts.s0 ?? 0, s1 = opts.s1 ?? P.L;
    for (let s = s0; s < s1 - 0.1; s += step) {
      if (P === M && opts.pits !== true && nearPit(s, 6, 4)) continue;
      for (const sd of opts.sides || [-1, 1]) {
        const ex = typeof extra === 'function' ? extra(s, sd) : extra;
        const p = pointAt(P, s), q = pointAt(P, s, sd * (p.w + P.shoulder + ex));
        if (insideOther(q.x, q.z, P)) continue;
        const y = opts.roadY ? hillAt(P, s) : H(q.x, q.z);
        if (th.water !== undefined && !opts.wet && y < th.water + 0.3) continue;
        fn(q.x, y, q.z, Math.atan2(p.tx, p.tz), sd, s, ex);
      }
    }
  };
  const scatter = (count, minE, maxE, fn, opts = {}) => {
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 40) {
      tries++;
      const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ);
      const q = queryTrack(T, x, z);
      const e = q.dist - q.limit;
      if (e < minE || e > maxE) continue;
      if (opts.inside !== undefined && Math.round(H.inside(x, z)) !== opts.inside) continue;
      const y = H(x, z);
      if (th.water !== undefined && !opts.wet && y < th.water + 0.5) continue;
      if (opts.wetOnly && y > th.water - 0.2) continue;
      fn(x, y, z, rnd, q);
      placed++;
    }
  };
  // a structure over the main road at s, built in a local frame where x is across the road and z along it
  const over = (s, build, P = M) => {
    const p = pointAt(P, s), W = p.w + P.shoulder;
    const obj = build(W, p);
    obj.position.set(p.x, hillAt(P, s), p.z);
    obj.rotation.y = Math.atan2(p.tx, p.tz);
    obj.traverse(o => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = shadows; } });
    group.add(obj);
    return obj;
  };
  // things that drive around a loop in the background; pts are [x, z] pairs, y follows the ground plus yOff
  const mover = (objs, pts, speed, gap, opts = {}) => {
    const xs = [], ys = [], zs = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
      const l = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(l / 2));
      for (let j = 0; j < m; j++) {
        const x = ax + (bx - ax) * j / m, z = az + (bz - az) * j / m;
        xs.push(x); zs.push(z); ys.push((opts.y !== undefined ? opts.y : H(x, z)) + (opts.yOff || 0));
      }
    }
    // smooth the heights a little so things don't jitter over bumps
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < ys.length; i++) ys[i] = (ys[(i - 1 + ys.length) % ys.length] + ys[i] * 2 + ys[(i + 1) % ys.length]) / 4;
    for (const o of objs) { o.traverse(c => { if (c.isMesh) c.castShadow = shadows && !opts.noShadow; }); group.add(o); }
    anim.movers.push({ objs, x: xs, y: ys, z: zs, n: xs.length, speed: speed / 2, gap: gap / 2, ph: rnd() * xs.length, bank: opts.bank || 0 });
  };
  const ellipse = (rx, rz, n = 48, ox = cx, oz = cz, rot = 0) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, x = Math.cos(a) * rx, z = Math.sin(a) * rz;
    return [ox + x * Math.cos(rot) - z * Math.sin(rot), oz + x * Math.sin(rot) + z * Math.cos(rot)];
  });
  const add = (mesh, x, y, z, yaw = 0) => { mesh.position.set(x, y, z); mesh.rotation.y = yaw; mesh.traverse(o => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = shadows; } }); group.add(mesh); return mesh; };
  const ctx = { T, def, th, group, I, anim, rnd, dens, shadows, quality, H, M, S, bounds, strip, addStrip, roadside, scatter, over, mover, ellipse, add, insideOther, nearPit, nearRamp, nearFork, pickStretch, turnAt, Inst, pointAt, hillAt, queryTrack, inRange };

  // ---- corner signs, tyre walls, ad boards, crowds, flags and jump banners (every track) ----
  {
    const SK = new Inst();
    const chev = dir => canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#d82a22';
      for (let i = 0; i < 3; i++) {
        const x0 = 30 + i * 70;
        g.beginPath();
        if (dir > 0) { g.moveTo(x0 + 40, 14); g.lineTo(x0 + 6, h / 2); g.lineTo(x0 + 40, h - 14); g.lineTo(x0 + 62, h - 14); g.lineTo(x0 + 28, h / 2); g.lineTo(x0 + 62, 14); }
        else { g.moveTo(x0 + 22, 14); g.lineTo(x0 + 56, h / 2); g.lineTo(x0 + 22, h - 14); g.lineTo(x0, h - 14); g.lineTo(x0 + 34, h / 2); g.lineTo(x0, 14); }
        g.fill();
      }
      g.strokeStyle = '#2a2a2a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    });
    const chevMat = [new THREE.MeshBasicMaterial({ map: chev(1), side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ map: chev(-1), side: THREE.DoubleSide })];
    const board = new THREE.PlaneGeometry(3.2, 1.6);
    const post = merge([cyl('#3a3f4a', [-1.2, 0.9, 0], [0.16, 1.8, 0.16], null, 6), cyl('#3a3f4a', [1.2, 0.9, 0], [0.16, 1.8, 0.16], null, 6)]);
    const tyres = merge([0, 1, 2].map(i => cyl(i === 2 ? '#2a2a2a' : '#1c1c1c', [0, 0.25 + i * 0.5, 0], [1.1, 0.48, 1.1], null, 10)).concat([cyl('#f4f4f4', [0, 1.51, 0], [0.9, 0.04, 0.9], null, 10)]));
    const corners = [];
    for (let s = 0; s < T.L; s += 3) {
      const d = turnAt(s);
      if (Math.abs(d) < 0.62 || nearPit(s) || nearRamp(s)) continue;
      const side = d > 0 ? 1 : -1;
      const p = pointAt(M, s), lat = side * (p.w + M.shoulder + 0.6);
      const q = pointAt(M, s, lat);
      if (insideOther(q.x, q.z, M)) continue;
      const y = H(q.x, q.z), yaw = Math.atan2(p.tx, p.tz);
      if (Math.round(s / 3) % 3 === 0) {
        SK.add(board, chevMat[d > 0 ? 0 : 1], [q.x, y + 2.3, q.z], yaw + Math.PI);
        SK.add(post, vtoon(), [q.x, y, q.z], yaw);
      } else {
        const t = pointAt(M, s, lat + side * 0.4);
        SK.add(tyres, vtoon(), [t.x, y, t.z], s);
      }
      if (Math.round(s / 3) % 6 === 0) corners.push({ s, side });
    }
    // advertising boards along the straights
    const ads = adTextures(th.ads || ['HAYRIDE HAVOC']);
    const adMats = ads.map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, side: THREE.DoubleSide }));
    const adGeo = new THREE.BoxGeometry(0.15, 1.1, 5.8);
    adGeo.translate(0, 0.75, 0);
    const legGeo = merge([box('#3a3f4a', [0, 0.25, -2.4], [0.12, 0.5, 0.12]), box('#3a3f4a', [0, 0.25, 2.4], [0.12, 0.5, 0.12])]);
    let run = 0, brand = 0;
    for (let s = 30; s < T.L - 10; s += 6) {
      if (Math.abs(turnAt(s)) > 0.3 || nearPit(s, 24, 12) || nearRamp(s)) { run = 0; continue; }
      if (run === 0) brand = (brand + 1) % adMats.length;
      run = (run + 1) % 9;
      if (run > 6) continue;
      for (const sd of [-1, 1]) {
        if ((Math.floor(s / 54) + (sd > 0 ? 1 : 0)) % 2) continue;
        const p = pointAt(M, s), q = pointAt(M, s, sd * (p.w + M.shoulder + 0.7));
        if (insideOther(q.x, q.z, M)) continue;
        const y = H(q.x, q.z);
        if (th.water !== undefined && y < th.water + 0.3) continue;
        const yaw = Math.atan2(p.tx, p.tz);
        SK.add(adGeo, adMats[(brand + (sd > 0 ? 2 : 0)) % adMats.length], [q.x, y, q.z], yaw);
        SK.add(legGeo, vtoon(), [q.x, y, q.z], yaw);
      }
    }
    // crowds of fans on the outside of some corners and along the start straight
    const crowdG = [crowdGeo(srand(5), 10, 3), crowdGeo(srand(9), 12, 3), crowdGeo(srand(17), 8, 4)];
    const stand = merge([box('#8a8f98', [0, 0.2, -1.2], [10.5, 0.4, 4.4]), box('#9aa0aa', [0, 0.65, -1.6], [10.5, 0.5, 3.6]), box('#8a8f98', [0, 1.05, -2.2], [10.5, 0.5, 2.4])]);
    const cheerMat = vtoon();
    const crowdAt = [...corners.filter((c, i) => i % 3 === 1).slice(0, 7), { s: 24, side: -1 }, { s: 60, side: 1 }];
    crowdAt.forEach((c, i) => {
      const p = pointAt(M, c.s), off = p.w + M.shoulder + 6.5, q = pointAt(M, c.s, c.side * off);
      if (insideOther(q.x, q.z, M)) return;
      const y = H(q.x, q.z);
      if (th.water !== undefined && y < th.water + 0.5) return;
      const yaw = Math.atan2(p.tx, p.tz) + (c.side > 0 ? -Math.PI / 2 : Math.PI / 2);
      SK.add(stand, vtoon(), [q.x, y, q.z], yaw);
      const m = new THREE.Mesh(crowdG[i % 3], cheerMat);
      m.position.set(q.x, y + 0.4, q.z); m.rotation.y = yaw; m.castShadow = shadows;
      group.add(m);
      anim.cheer.push({ m, y: y + 0.4, ph: i * 1.7 });
    });
    // feather flags along the road
    const flagCols = ['#e0402c', '#2f7fb0', '#f2c230', '#3aa86a', '#e070a0', '#ff8a2a', '#7a4ab0'];
    const flag = merge([cyl('#d8d8d8', [0, 2.6, 0], [0.1, 5.2, 0.1], null, 6), { geo: new THREE.PlaneGeometry(1, 1), color: '#ffffff', pos: [0.55, 3.4, 0], scale: [1.1, 3.4, 1] }]);
    const flagMat = vtoon({ side: THREE.DoubleSide });
    for (let s = 20, i = 0; s < T.L; s += 22 + (i * 7) % 11, i++) {
      if (Math.abs(turnAt(s)) >= 0.62 || nearPit(s)) continue;
      const sd = i % 2 ? 1 : -1, p = pointAt(M, s), q = pointAt(M, s, sd * (p.w + M.shoulder + 2));
      if (insideOther(q.x, q.z, M) || (th.water !== undefined && H(q.x, q.z) < th.water + 0.5)) continue;
      SK.add(flag, flagMat, [q.x, H(q.x, q.z), q.z], Math.atan2(p.tx, p.tz) + Math.PI / 2 * sd, 1, flagCols[i % flagCols.length]);
    }
    SK.build(group, shadows);
    // a banner over the road before each big jump
    const jumpTex = canvasTex(512, 128, (g, w, h) => {
      g.fillStyle = '#ffcf1f'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1a1a1a'; for (let x = -40; x < w; x += 60) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 30, h); g.lineTo(x + 60, h - 22); g.lineTo(x + 30, h - 22); g.fill(); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 30, 0); g.lineTo(x + 60, 22); g.lineTo(x + 30, 22); g.fill(); }
      g.font = '900 64px "Russo One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('JUMP!', w / 2, h / 2 + 3);
    });
    const banMat = new THREE.MeshBasicMaterial({ map: jumpTex, side: THREE.DoubleSide });
    for (const r of T.ramps) {
      if (!r.pit) continue;
      over(r.s0 - 26, W => {
        const g = new THREE.Group();
        for (const sd of [-1, 1]) { const leg = new THREE.Mesh(geo.cyl(8), toon('#3a3f4a')); leg.scale.set(0.5, 8, 0.5); leg.position.set(sd * W, 4, 0); g.add(leg); }
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 2, 2.6), banMat); ban.position.y = 7; ban.rotation.y = Math.PI; g.add(ban);
        const bar = new THREE.Mesh(geo.box(), toon('#3a3f4a')); bar.scale.set(W * 2 + 0.6, 0.4, 0.4); bar.position.y = 8.4; g.add(bar);
        return g;
      });
    }
  }

  // ---- the theme's own scenery ----
  BUILDERS[def.theme](ctx);

  // grandstand full of fans beside the start straight
  {
    const parts = [];
    for (let i = 0; i < 5; i++) parts.push(box(i % 2 ? '#8a8f98' : '#9aa0aa', [0, 0.5 + i * 0.9, -i * 1.4], [24, 1 + i * 1.8, 1.4]));
    parts.push(box('#3a3f4a', [0, 8.4, -3], [25, 0.3, 8]), ...[-12, -4, 4, 12].map(x => box('#3a3f4a', [x, 4.2, -6.2], [0.3, 8.4, 0.3])));
    const fan = ['#e0402c', '#2f7fb0', '#f2c230', '#3aa86a', '#f4f4f4', '#e070a0', '#7a4ab0'];
    const fr = srand(99);
    for (let i = 0; i < 5; i++) for (let x = -11; x <= 11; x += 1.1) if (fr() < 0.8) parts.push(ball(fan[Math.floor(fr() * fan.length)], [x + (fr() - 0.5) * 0.3, 1.45 + i * 1.8, -i * 1.4], [0.6, 0.9, 0.5]));
    const standM = new THREE.Mesh(merge(parts), vtoon());
    const sS = 40, pS = pointAt(M, sS), off = pS.w + M.shoulder + 6;
    const sx = pS.x - pS.tz * off, sz = pS.z + pS.tx * off;
    if (!insideOther(sx, sz, M) && !(th.water !== undefined && H(sx, sz) < th.water + 1)) {
      standM.position.set(sx, H(sx, sz), sz);
      standM.rotation.y = Math.atan2(pS.tz, -pS.tx);
      standM.castShadow = shadows; standM.receiveShadow = shadows;
      group.add(standM);
    }
  }

  // clouds
  const cloud = merge([ball(th.clouds, [0, 0, 0], [16, 8, 10]), ball(th.clouds, [8, 2, 1], [12, 7, 9]), ball(th.clouds, [-9, -1, 0], [11, 6, 8]), ball(th.clouds, [2, 4, -2], [10, 6, 8])]);
  const cloudMat = vtoon({ fog: false, roughness: 1 });
  const IC = new Inst();
  for (let i = 0; i < 18; i++) IC.add(cloud, cloudMat, [cx + (rnd() - 0.5) * 900, 80 + rnd() * 60, cz + (rnd() - 0.5) * 900], rnd() * 6, 1 + rnd());

  I.build(group, shadows);
  IC.build(group, false, false);
  return { group, boxMesh, anim, theme: th, bounds, height: H };
}
