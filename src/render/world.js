// Builds the 3D world for a track: sky, terrain, roads, ramps, props.
import * as THREE from 'three';
import { queryTrack, inRange } from '../sim/track.js';
import { pointAt, hillAt } from '../sim/path.js';
import { merge, geo, toon, vtoon, canvasTex, srand, fbm, detailTex } from './toon.js';
import { box, ball, sph, cyl, cone, critterGeo, itemBoxMaterial, DARK, shade } from './models.js';

export const THEMES = {
  farm: {
    skyTop: '#3f7fd0', skyBot: '#d6e6f2', fog: '#c8d9e6', fogNear: 150, fogFar: 560, sun: '#fff1dc', sunI: 3.3, hemiSky: '#d2e3ff', hemiGround: '#55663a', hemiI: 0.8,
    ground: ['#6c9443', '#5a8238', '#83a656'], groundTex: 'grass', shoulder: '#9c8a68', road: '#6f6f70', roadTex: 'asphalt', line: '#f2f0e8', curb: ['#c8302c', '#f2f2f2'],
    short: '#a88a62', shortTex: 'dirt', pit: '#4e3620', ramp: ['#a8794a', '#8a5e36'], amp: 14, clouds: '#ffffff',
  },
  snow: {
    skyTop: '#4d78b8', skyBot: '#e2ebf5', fog: '#d6e2ee', fogNear: 130, fogFar: 500, sun: '#ffffff', sunI: 2.8, hemiSky: '#e0eaff', hemiGround: '#8c9bb5', hemiI: 0.9,
    ground: ['#eef3fa', '#dde6f2', '#f8fbff'], groundTex: 'snow', shoulder: '#cfd9e6', road: '#666b76', roadTex: 'asphalt', line: '#f4f4f4', curb: ['#2a62c0', '#f2f2f2'],
    short: '#b8d8ec', shortTex: 'snow', pit: '#0c1a3c', ramp: ['#b03a3a', '#e8e8e8'], amp: 34, clouds: '#ffffff',
  },
  lava: {
    skyTop: '#2c1a2e', skyBot: '#c8643a', fog: '#6a3426', fogNear: 120, fogFar: 450, sun: '#ffc08a', sunI: 2.7, hemiSky: '#ffb08a', hemiGround: '#2a1418', hemiI: 0.75,
    ground: ['#3a3134', '#2c2528', '#4a3c3a'], groundTex: 'rock', shoulder: '#4e403c', road: '#4a4548', roadTex: 'asphalt', line: '#f0a040', curb: ['#e06a18', '#2a2428'],
    short: '#7a5232', shortTex: 'dirt', pit: '#ff5a14', ramp: ['#5a5560', '#d89a20'], amp: 24, clouds: '#6a4a50',
  },
  beach: {
    skyTop: '#2f86dc', skyBot: '#cdebf6', fog: '#cfe7f0', fogNear: 160, fogFar: 600, sun: '#fff3df', sunI: 3.4, hemiSky: '#d8ecff', hemiGround: '#c8b48a', hemiI: 0.85,
    ground: ['#e2cd98', '#d6bf88', '#ecdcae'], groundTex: 'sand', shoulder: '#e8d8aa', road: '#68686d', roadTex: 'asphalt', line: '#f4f4f4', curb: ['#e0402c', '#f4f4f4'],
    short: '#a07a50', shortTex: 'dirt', pit: '#1f9cc0', ramp: ['#b08250', '#8a6038'], amp: 9, clouds: '#ffffff', water: -1.2, island: true,
  },
  canyon: {
    skyTop: '#4f86d0', skyBot: '#f3dcb4', fog: '#ebcfa6', fogNear: 150, fogFar: 560, sun: '#fff0d0', sunI: 3.4, hemiSky: '#ffe8cc', hemiGround: '#8a4a2a', hemiI: 0.8,
    ground: ['#c8743e', '#b4632f', '#d88c50'], groundTex: 'sand', shoulder: '#c99464', road: '#b8875a', roadTex: 'dirt', line: '#efe0c4', curb: ['#7a4a2a', '#e0c090'],
    short: '#6e5038', shortTex: 'dirt', pit: '#2a140e', ramp: ['#9a6a3a', '#7a5030'], amp: 30, clouds: '#ffffff',
  },
};

const smooth01 = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const C = new THREE.Color();

export function terrainHeight(T, x, z, th) {
  const q = queryTrack(T, x, z);
  const base = hillAt(q.path, q.s);
  const e = q.dist - q.limit;
  if (e <= 0) return base;
  const f = smooth01(e / 28);
  const n = fbm(x * 0.011 + 3.1, z * 0.011 - 1.7);
  const bumps = (n - 0.32) * th.amp * smooth01((e - 6) / 50) * (1 + Math.max(0, e - 90) / 70);
  let h = base * (1 - f) + Math.max(-1.5, bumps);
  if (th.island) h -= smooth01((e - 38) / 70) * 8;
  return h;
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
    for (const { g, mat, items } of this.map.values()) {
      const im = new THREE.InstancedMesh(g, mat, items.length);
      items.forEach((it, i) => {
        if (it.rot) e.set(it.rot[0], it.rot[1], it.rot[2]); else e.set(0, it.rotY, 0);
        q.setFromEuler(e);
        if (typeof it.scale === 'number') s.setScalar(it.scale); else s.set(...it.scale);
        p.set(...it.pos);
        m.compose(p, q, s);
        im.setMatrixAt(i, m);
        if (items.some(t => t.color)) im.setColorAt(i, C.set(it.color || '#ffffff'));
      });
      im.castShadow = shadows; im.receiveShadow = receive;
      im.computeBoundingSphere();
      parent.add(im);
    }
  }
}

// Non-indexed strip along a path between two lateral offsets.
function strip(P, a, b, yOff, colorFn, opts = {}) {
  const pos = [], colr = [], uv = [];
  const step = opts.step || 1;
  const s0 = opts.s0 ?? 0, s1 = opts.s1 ?? (P.closed ? P.L : P.L);
  const pA = {}, pB = {};
  const push = (p, c, u, v) => { pos.push(p.x, p.y, p.z); colr.push(c.r, c.g, c.b); uv.push(u, v); };
  const corner = (s, lat) => { const r = pointAt(P, s, lat, {}); r.y = (opts.yFn ? opts.yFn(s, lat) : hillAt(P, s)) + yOff; return r; };
  let idx = 0;
  for (let s = s0; s < s1 - 0.001; s += P.ds * step, idx++) {
    const sN = Math.min(s1, s + P.ds * step);
    if (opts.skip && opts.skip(s, sN)) continue;
    const la = typeof a === 'function' ? a(s) : a, lb = typeof b === 'function' ? b(s) : b;
    const la2 = typeof a === 'function' ? a(sN) : a, lb2 = typeof b === 'function' ? b(sN) : b;
    const c1 = corner(s, la), c2 = corner(s, lb), c3 = corner(sN, la2), c4 = corner(sN, lb2);
    const col = new THREE.Color(colorFn ? colorFn(idx, s) : '#ffffff');
    const u0 = s / (opts.uLen || 4), u1 = sN / (opts.uLen || 4);
    // wind both triangles so they face up
    const up = (c3.z - c1.z) * (c2.x - c1.x) - (c3.x - c1.x) * (c2.z - c1.z) > 0;
    if (up) { push(c1, col, u0, 0); push(c3, col, u1, 0); push(c2, col, u0, 1); push(c2, col, u0, 1); push(c3, col, u1, 0); push(c4, col, u1, 1); }
    else { push(c1, col, u0, 0); push(c2, col, u0, 1); push(c3, col, u1, 0); push(c2, col, u0, 1); push(c4, col, u1, 1); push(c3, col, u1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // keep normals pointing up even if the strip winds the other way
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
  const anim = { lava: [], pads: [], spin: [], smoke: [], bob: [] };
  const M = T.main, S = T.shortcut;
  const pitSkip = (s, sN) => T.pits.some(p => inRange(s, p.s0 - 0.6, p.s1 + 0.6, T.L) || inRange(sN, p.s0 - 0.6, p.s1 + 0.6, T.L));

  // ---- sky ----
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(th.skyTop) }, bot: { value: new THREE.Color(th.skyBot) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.12,0.0,1.0); gl_FragColor = vec4(mix(bot, top, pow(h,0.8)),1.0); }',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 12), skyMat);
  sky.renderOrder = -10;
  group.add(sky);

  // ---- bounds ----
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < M.n; i++) { minX = Math.min(minX, M.x[i]); maxX = Math.max(maxX, M.x[i]); minZ = Math.min(minZ, M.z[i]); maxZ = Math.max(maxZ, M.z[i]); }
  const PAD = 190;
  minX -= PAD; maxX += PAD; minZ -= PAD; maxZ += PAD;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;

  // ---- terrain ----
  const spacing = quality === 'low' ? 7 : 5;
  const nx = Math.ceil((maxX - minX) / spacing), nz = Math.ceil((maxZ - minZ) / spacing);
  const tg = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, nx, nz);
  tg.rotateX(-Math.PI / 2);
  tg.translate(cx, 0, cz);
  const tp = tg.attributes.position.array;
  const tcol = new Float32Array(tp.length);
  const g0 = new THREE.Color(th.ground[0]), g1 = new THREE.Color(th.ground[1]), g2 = new THREE.Color(th.ground[2]), sh = new THREE.Color(th.shoulder);
  const fields = [new THREE.Color('#c9a64e'), new THREE.Color('#7a5434'), new THREE.Color('#5a8a34')];
  for (let i = 0; i < tp.length; i += 3) {
    const x = tp[i], z = tp[i + 2];
    const q = queryTrack(T, x, z);
    const e = q.dist - q.limit;
    tp[i + 1] = terrainHeight(T, x, z, th) - (e < 0 ? 0.05 : 0);
    const n = fbm(x * 0.05, z * 0.05);
    C.copy(g0).lerp(n > 0.5 ? g2 : g1, Math.abs(n - 0.5) * 2.2);
    if (def.theme === 'farm' && e > 22) {
      const fx = Math.floor((x + 1000) / 46), fz = Math.floor((z + 1000) / 38);
      const h = ((fx * 73856093) ^ (fz * 19349663)) >>> 0;
      if (h % 3 === 0) { const fc = fields[h % 9 % 3]; const row = Math.floor(x / 3.2) % 2 ? 0.82 : 1; C.copy(fc).multiplyScalar(row); }
    }
    if (def.theme === 'lava' && n > 0.62) C.lerp(new THREE.Color('#7a2a18'), (n - 0.62) * 3);
    if (def.theme === 'snow' && e > 60 && tp[i + 1] > 18) C.lerp(new THREE.Color('#ffffff'), 0.6);
    if (def.theme === 'beach') {
      const y = tp[i + 1];
      if (y < th.water + 0.5) C.set('#b89c6a').lerp(new THREE.Color('#8a7650'), smooth01((th.water + 0.5 - y) / 3));
      else if (e > 14 && e < 34 && n > 0.52) C.lerp(new THREE.Color('#7aa04a'), smooth01((n - 0.52) * 6) * 0.8);
    }
    if (def.theme === 'canyon') {
      // red rock bands that follow height
      const band = Math.sin(tp[i + 1] * 0.9 + n * 3) * 0.5 + 0.5;
      if (e > 20) C.lerp(new THREE.Color(band > 0.6 ? '#a24a26' : '#e0a066'), Math.min(1, (e - 20) / 30) * 0.5);
    }
    if (e < 3.5) C.lerp(sh, 1 - smooth01((e + 0.5) / 4));
    tcol[i] = C.r; tcol[i + 1] = C.g; tcol[i + 2] = C.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, map: detailTex(th.groundTex, (maxX - minX) / 9, (maxZ - minZ) / 9) }));
  terrain.receiveShadow = shadows;
  group.add(terrain);
  const H = (x, z) => terrainHeight(T, x, z, th);

  // ---- roads ----
  const roadMat = vtoon({ roughness: 0.92, map: detailTex(th.roadTex, 1, 3), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const paintMat = vtoon({ roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const roadC = new THREE.Color(th.road);
  const addStrip = (g, mat = roadMat) => { mat.side = THREE.DoubleSide; const m = new THREE.Mesh(g, mat);m.receiveShadow = shadows; group.add(m); return m; };
  const wM = s => pointAt(M, s).w;
  addStrip(strip(M, s => -wM(s), s => wM(s), 0.14, () => th.road, { skip: pitSkip }));
  for (const side of [-1, 1]) {
    addStrip(strip(M, s => side * (wM(s) - 0.75), s => side * (wM(s) - 0.4), 0.17, () => th.line, { skip: pitSkip }), paintMat);
    addStrip(strip(M, s => side * wM(s), s => side * (wM(s) + 1.0), 0.16, i => th.curb[i % 2], { skip: pitSkip }), paintMat);
  }
  if (S) {
    const wS = s => pointAt(S, s).w;
    addStrip(strip(S, s => -wS(s), s => wS(s), 0.1, () => th.short, { s0: 12, s1: S.L - 12 }), vtoon({ roughness: 1, map: detailTex(th.shortTex, 1, 2), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }

  // start line + banner
  const checker = canvasTex(64, 16, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 4, y * 4, 4, 4); } });
  checker.magFilter = THREE.NearestFilter;
  const startW = M.w[0];
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(startW * 2, 2.4), new THREE.MeshBasicMaterial({ map: checker, polygonOffset: true, polygonOffsetFactor: -4 }));
  const p0 = pointAt(M, 0);
  sl.rotation.set(-Math.PI / 2, 0, Math.atan2(p0.tx, p0.tz) - Math.PI / 2, 'YXZ');
  sl.rotation.order = 'YXZ'; sl.rotation.y = Math.atan2(p0.tx, p0.tz); sl.rotation.x = -Math.PI / 2; sl.rotation.z = 0;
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
  const rampMat = vtoon({ roughness: 0.85, map: detailTex(def.theme === 'farm' ? 'dirt' : 'asphalt', 1, 1) });
  for (const r of T.ramps) {
    const P = r.path;
    const half = r.pit ? pointAt(P, r.s1).w + P.shoulder : r.half;
    const yFn = (s, lat) => { let d = s - r.s0; if (d < 0) d += P.L; return hillAt(P, s) + r.h * Math.min(1, Math.max(0, d / r.len)); };
    const top = strip(P, r.off - half, r.off + half, 0.18, i => th.ramp[Math.floor(i / 3) % 2], { s0: r.s0, s1: r.s1, step: 0.5, yFn });
    addStrip(top, rampMat);
    // front face at the lip and sides
    const lip = pointAt(P, r.s1, r.off);
    const ang = Math.atan2(lip.tx, lip.tz);
    const face = new THREE.Mesh(geo.box(), toon(shade(th.ramp[1], 0.7)));
    face.scale.set(half * 2, r.h, 0.4);
    face.position.set(lip.x, hillAt(P, r.s1) + r.h / 2 + 0.1, lip.z);
    face.rotation.y = ang;
    group.add(face);
    for (const sd of [-1, 1]) {
      const sideG = strip(P, r.off + sd * half - 0.25 * sd, r.off + sd * half + 0.25 * sd, 0.2, () => shade(th.ramp[1], 0.6), { s0: r.s0, s1: r.s1, step: 0.5, yFn });
      addStrip(sideG, rampMat);
    }
  }

  // ---- pits (mud, crevasse, lava, sea inlet, canyon) ----
  const lipRocks = [];
  for (const p of T.pits) {
    const lim = s => pointAt(M, s).w + M.shoulder + 3;
    const g = strip(M, s => -lim(s), s => lim(s), 0.09, () => th.pit, { s0: p.s0 - 0.8, s1: p.s1 + 0.8, step: 0.5 });
    const mat = def.theme === 'lava' ? new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff }) : def.theme === 'beach' ? vtoon({ roughness: 0.1, metalness: 0.1, unique: true }) : vtoon();
    if (def.theme === 'lava') anim.lava.push(mat);
    addStrip(g, mat);
    if (def.theme === 'canyon') {
      // rocky cliff lips on both sides of the gap
      const lipG = merge([{ geo: geo.dodec(), color: '#8a4a2a', pos: [0, 0, 0], scale: [2.6, 1.4, 2.2] }]);
      for (const e of [p.s0 - 1.5, p.s1 + 1.5]) for (let l = -12; l <= 12; l += 3) {
        const q2 = pointAt(M, e, l);
        lipRocks.push([q2.x, hillAt(M, e) - 0.5, q2.z, l * 1.3 + e]);
      }
      lipRocks.geo = lipG;
    }
    if (def.theme === 'snow') {
      // icy lips on both edges of the crevasse
      for (const e of [p.s0 - 0.8, p.s1 + 0.2]) addStrip(strip(M, s => -lim(s), s => lim(s), 0.12, () => '#bfe8ff', { s0: e, s1: e + 0.6, step: 0.3 }), vtoon());
    }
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
  // ice patches
  for (const z of T.ice) {
    const g = strip(M, s => -wM(s) + 0.5, s => wM(s) - 0.5, 0.19, () => '#bfeaff', { s0: z.s0, s1: z.s1 });
    addStrip(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.75, emissive: 0x204060, polygonOffset: true, polygonOffsetFactor: -3 }));
  }

  // ---- item boxes ----
  const boxMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), itemBoxMaterial(), Math.max(1, T.boxes.length));
  group.add(boxMesh);

  // ---- edges ----
  const I = new Inst();
  const edgeStep = quality === 'low' ? 6 : 4;
  const insideOther = (x, z, P) => {
    const q = queryTrack(T, x, z);
    return q.dist < q.limit - 0.2 || (P === M && S && q.path === S);
  };
  const edges = (P, place) => {
    for (let s = 0; s < P.L - 0.1; s += edgeStep) {
      for (const sd of [-1, 1]) {
        const w = pointAt(P, s).w + P.shoulder + 0.9;
        const p = pointAt(P, s, sd * w);
        if (insideOther(p.x, p.z, P)) continue;
        const p2 = pointAt(P, s + edgeStep, sd * (pointAt(P, s + edgeStep).w + P.shoulder + 0.9));
        place(p, p2, sd, s);
      }
    }
  };
  if (def.theme === 'farm') {
    const post = merge([box('#8a5a32', [0, 0.65, 0], [0.28, 1.3, 0.28])]);
    const rail = merge([box('#f4efe4', [0, 0.55, 0], [0.12, 0.16, 1]), box('#f4efe4', [0, 1.0, 0], [0.12, 0.16, 1])]);
    const bale = merge([cyl('#e8c45a', [0, 0.7, 0], [1.4, 1.6, 1.4], [0, 0, Math.PI / 2], 10), cyl('#c89a35', [0, 0.7, 0], [1.42, 0.15, 1.42], [0, 0, Math.PI / 2], 10)]);
    edges(M, (p, p2) => {
      const y = H(p.x, p.z), dx = p2.x - p.x, dz = p2.z - p.z, len = Math.hypot(dx, dz);
      I.add(post, vtoon(), [p.x, y, p.z]);
      I.add(rail, vtoon(), [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, len], null, [0, Math.atan2(dx, dz), 0]);
    });
    if (S) edges(S, (p, p2, sd, s) => { if (s % 8 < 4) I.add(bale, vtoon(), [p.x, H(p.x, p.z), p.z], Math.atan2(p.tx, p.tz)); });
  } else if (def.theme === 'snow') {
    const bank = merge([sph('#ffffff', [0, 0.3, 0], [3.2, 1.6, 3.2])]);
    const pole = merge([cyl('#e83b3b', [0, 1.2, 0], [0.25, 0.8, 0.25], null, 6), cyl('#ffffff', [0, 2.0, 0], [0.25, 0.8, 0.25], null, 6), cyl('#e83b3b', [0, 2.8, 0], [0.25, 0.8, 0.25], null, 6)]);
    const ice = merge([box('#a7e3ff', [0, 0.9, 0], [1.6, 1.8, 1.6])]);
    edges(M, (p, p2, sd, s) => {
      const y = H(p.x, p.z);
      I.add(bank, vtoon(), [p.x, y, p.z], s, 0.8 + ((s * 7) % 5) / 10);
      if (s % 16 < 4) I.add(pole, vtoon(), [p.x, y, p.z]);
    });
    if (S) edges(S, (p, p2, sd, s) => I.add(ice, vtoon(), [p.x, H(p.x, p.z), p.z], Math.atan2(p.tx, p.tz) + (s % 3) * 0.2));
  } else if (def.theme === 'beach') {
    // red/white plastic barriers on the main road, rope rails along the pier
    const barrier = merge([box('#e0402c', [0, 0.45, 0], [0.5, 0.9, 1]), box('#f4f4f4', [0, 0.62, 0], [0.52, 0.18, 1.02])]);
    const barrierW = merge([box('#f4f4f4', [0, 0.45, 0], [0.5, 0.9, 1]), box('#e0402c', [0, 0.62, 0], [0.52, 0.18, 1.02])]);
    const tyres = merge([0, 1, 2].map(i => ({ geo: geo.torus(), color: '#1b1b1f', pos: [0, 0.18 + i * 0.3, 0], scale: [1.5, 1.5, 2.6], rot: [Math.PI / 2, 0, 0] })));
    edges(M, (p, p2, sd, s) => {
      const y = H(p.x, p.z), dx = p2.x - p.x, dz = p2.z - p.z;
      if (y < th.water + 0.3) return;
      I.add((s / 4) % 2 ? barrier : barrierW, vtoon(), [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz) * 0.98], null, [0, Math.atan2(dx, dz), 0]);
      if (s % 48 < 4) I.add(tyres, vtoon(), [p.x + p.tz * sd * 1.6, y, p.z - p.tx * sd * 1.6]);
    });
    if (S) {
      const postG = merge([cyl('#7a5030', [0, 0.2, 0], [0.32, 3.4, 0.32], null, 8)]);
      const rope = merge([box('#e8d2a0', [0, 1.25, 0], [0.08, 0.08, 1])]);
      edges(S, (p, p2) => {
        const y = hillAt(S, p.s) + 0.1, dx = p2.x - p.x, dz = p2.z - p.z;
        I.add(postG, vtoon(), [p.x, y - 0.4, p.z]);
        I.add(rope, vtoon(), [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz)], null, [0, Math.atan2(dx, dz), 0]);
      });
    }
  } else if (def.theme === 'canyon') {
    // split-rail wooden fence and barrels; the mine gets timber frames, rails and lanterns
    const post = merge([box('#6b4a2c', [0, 0.6, 0], [0.24, 1.2, 0.24])]);
    const railG = merge([box('#8a6440', [0, 0.85, 0], [0.12, 0.14, 1]), box('#7a5636', [0, 0.45, 0], [0.12, 0.14, 1])]);
    const barrel = merge([cyl('#8a5a30', [0, 0.55, 0], [0.9, 1.1, 0.9], null, 12), cyl('#3a3a3e', [0, 0.25, 0], [0.92, 0.06, 0.92], null, 12), cyl('#3a3a3e', [0, 0.85, 0], [0.92, 0.06, 0.92], null, 12)]);
    edges(M, (p, p2, sd, s) => {
      const y = H(p.x, p.z), dx = p2.x - p.x, dz = p2.z - p.z;
      I.add(post, vtoon(), [p.x, y, p.z]);
      I.add(railG, vtoon(), [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz)], null, [0, Math.atan2(dx, dz), 0]);
      if (s % 36 < 4) I.add(barrel, vtoon(), [p.x + p.tz * sd * 1.2, y, p.z - p.tx * sd * 1.2], s);
    });
    if (S) {
      const frameP = merge([box('#5a3c22', [0, 2.6, 0], [0.45, 5.2, 0.45])]);
      const beam = merge([box('#5a3c22', [0, 5.3, 0], [1, 0.5, 0.5])]);
      const lamp = new THREE.MeshBasicMaterial({ color: 0xffc860 });
      const lampG = new THREE.IcosahedronGeometry(0.22, 1);
      const rock = merge([{ geo: geo.dodec(), color: '#9a5a34', pos: [0, 0, 0], scale: [1, 1, 1] }]);
      const railStrip = merge([box('#8a8f98', [0, 0.06, 0], [0.1, 0.1, 1])]);
      const sleeper = merge([box('#5a3c22', [0, 0.03, 0], [2.2, 0.08, 0.3])]);
      for (let s = 14; s < S.L - 14; s += 4) {
        const p = pointAt(S, s), w = p.w + S.shoulder - 0.4, y = hillAt(S, s), ang = Math.atan2(p.tx, p.tz);
        const rx = p.tz, rz = -p.tx;
        for (const sd of [-1, 1]) I.add(frameP, vtoon(), [p.x + rx * sd * w, y, p.z + rz * sd * w], ang);
        I.add(beam, vtoon(), [p.x, y, p.z], 0, [w * 2 + 0.6, 1, 1], null, [0, ang + Math.PI / 2, 0]);
        if (s % 12 < 4) I.add(lampG, lamp, [p.x + rx * (w - 0.5), y + 4.4, p.z + rz * (w - 0.5)]);
        // rock heaped over the tunnel
        for (let j = -2; j <= 2; j++) I.add(rock, vtoon(), [p.x + rx * j * (w * 0.6), y + 6.6 + (2 - Math.abs(j)) * 0.9, p.z + rz * j * (w * 0.6)], s + j, [w * 0.8, 3.2, 5.2]);
        for (const sd of [-1, 1]) I.add(rock, vtoon(), [p.x + rx * sd * (w + 2.6), y + 2.4, p.z + rz * sd * (w + 2.6)], s * 1.7 + sd, [3.4, 6, 5]);
        I.add(sleeper, vtoon(), [p.x, y + 0.12, p.z], ang);
      }
      for (let s = 14; s < S.L - 14; s += 2) {
        const p = pointAt(S, s), p2 = pointAt(S, s + 2), y = hillAt(S, s) + 0.14;
        for (const off of [-0.7, 0.7]) {
          const a = pointAt(S, s, off), b = pointAt(S, s + 2, off);
          I.add(railStrip, vtoon(), [(a.x + b.x) / 2, y, (a.z + b.z) / 2], 0, [1, 1, Math.hypot(b.x - a.x, b.z - a.z)], null, [0, Math.atan2(b.x - a.x, b.z - a.z), 0]);
        }
      }
    }
  } else {
    const rock = merge([{ geo: geo.dodec(), color: '#4a3d42', pos: [0, 0.6, 0], scale: [2.2, 1.6, 2.2] }]);
    const glow = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
    const ember = new THREE.OctahedronGeometry(0.35, 0);
    edges(M, (p, p2, sd, s) => {
      const y = H(p.x, p.z);
      I.add(rock, vtoon(), [p.x, y, p.z], s * 1.7, 0.8 + ((s * 13) % 7) / 10);
      if (s % 20 < 4) I.add(ember, glow, [p.x, y + 1.9, p.z], s);
    });
    if (S) {
      const postG = merge([cyl('#6b4423', [0, 1, 0], [0.3, 2, 0.3], null, 6)]);
      const rope = merge([box('#d9b77a', [0, 1.6, 0], [0.1, 0.1, 1])]);
      edges(S, (p, p2) => {
        const y = hillAt(S, p.s) + 0.1, dx = p2.x - p.x, dz = p2.z - p.z;
        I.add(postG, vtoon(), [p.x, y, p.z]);
        I.add(rope, vtoon(), [(p.x + p2.x) / 2, y, (p.z + p2.z) / 2], 0, [1, 1, Math.hypot(dx, dz)], null, [0, Math.atan2(dx, dz), 0]);
      });
    }
  }

  // ---- scenery ----
  const scatter = (count, minE, maxE, fn) => {
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 30) {
      tries++;
      const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ);
      const q = queryTrack(T, x, z);
      const e = q.dist - q.limit;
      if (e < minE || e > maxE) continue;
      const y = H(x, z);
      if (th.water !== undefined && y < th.water + 0.6) continue;
      fn(x, y, z, rnd, q);
      placed++;
    }
  };
  const faceTrack = q => Math.atan2(q.px - 0, q.pz - 0);

  if (def.theme === 'farm') {
    const tree = merge([cyl('#8a5a32', [0, 1.4, 0], [0.7, 2.8, 0.7], null, 6), sph('#3e7a30', [0, 3.8, 0], [4, 3.6, 4]), sph('#4f8c38', [0.8, 4.6, 0.4], [2.6, 2.4, 2.6]), sph('#356b2a', [-0.9, 3.4, -0.6], [2.4, 2.2, 2.4])]);
    const poplar = merge([cyl('#7a4f2c', [0, 1, 0], [0.5, 2, 0.5], null, 6), { geo: geo.sph(2), color: '#4f8a3a', pos: [0, 5, 0], scale: [2.2, 7, 2.2] }]);
    const stack = merge([cyl('#e8c45a', [0, 1.6, 0], [5, 3.2, 5], null, 10), cone('#d9b04a', [0, 4.2, 0], [5.2, 2.2, 5.2], null, 10)]);
    const turnip = merge([sph('#f6f0ff', [0, 1.6, 0], [3.4, 3, 3.4]), sph('#a24fd0', [0, 2.6, 0], [3.0, 1.8, 3.0]), cone('#4fb83a', [0, 4.6, 0], [0.8, 3, 0.8], [0.3, 0, 0.2]), cone('#3a9a2a', [0.5, 4.4, 0], [0.8, 2.6, 0.8], [0, 0, -0.5]), cone('#5fd04a', [-0.5, 4.3, 0.2], [0.8, 2.4, 0.8], [0.2, 0, 0.6])]);
    const cow = critterGeo('#ffffff', '#2b2b2b'), sheep = critterGeo('#fbf6ea', '#3e3742'), pig = critterGeo('#ffa3b8', '#e07a92');
    const flower = merge([cyl('#3e9a32', [0, 1.1, 0], [0.12, 2.2, 0.12], null, 5), cyl('#ffcf1f', [0, 2.3, 0.05], [0.9, 0.15, 0.9], [Math.PI / 2.4, 0, 0], 10), cyl('#6b3a1a', [0, 2.33, 0.12], [0.4, 0.1, 0.4], [Math.PI / 2.4, 0, 0], 8)]);
    scatter(150 * dens, 8, 170, (x, y, z, r) => I.add(r() < 0.7 ? tree : poplar, vtoon(), [x, y, z], r() * 6, 0.8 + r() * 0.6));
    scatter(26 * dens, 12, 90, (x, y, z, r) => I.add(stack, vtoon(), [x, y, z], r() * 6, 0.7 + r() * 0.5));
    scatter(10, 14, 60, (x, y, z, r) => I.add(turnip, vtoon(), [x, y, z], r() * 6, 0.9 + r() * 0.8));
    scatter(120 * dens, 2, 26, (x, y, z, r) => I.add(flower, vtoon(), [x, y, z], r() * 6, 0.8 + r() * 0.5));
    scatter(26, 3, 18, (x, y, z, r, q) => I.add([cow, sheep, pig][Math.floor(r() * 3)], vtoon(), [x, y, z], Math.atan2(q.px - x, q.pz - z), 0.9 + r() * 0.3));
    // barn over the shortcut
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
      const bm = new THREE.Mesh(barn, vtoon());
      bm.position.set(mid.x, hillAt(S, mid.s) - 0.1, mid.z);
      bm.rotation.y = Math.atan2(mid.tx, mid.tz);
      bm.castShadow = shadows; bm.receiveShadow = shadows;
      group.add(bm);
      const silo = new THREE.Mesh(merge([cyl('#cfd6e0', [0, 7, 0], [6, 14, 6], null, 12), sph('#9aa6b8', [0, 14, 0], [6, 4, 6])]), vtoon());
      const sp = pointAt(S, S.L * 0.5, half + 9);
      silo.position.set(sp.x, H(sp.x, sp.z), sp.z);
      silo.castShadow = shadows;
  group.add(silo);
    }
    // windmill
    const wmP = { x: cx + (maxX - cx) * 0.25, z: cz - (maxZ - cz) * 0.15 };
    let best = null;
    for (let tries = 0; tries < 60; tries++) {
      const x = cx + (rnd() - 0.5) * 300, z = cz + (rnd() - 0.5) * 300, q = queryTrack(T, x, z);
      if (q.dist - q.limit > 30 && q.dist - q.limit < 60) { best = { x, z }; break; }
    }
    const wp = best || wmP;
    const tower = new THREE.Mesh(merge([cyl('#f4efe4', [0, 7, 0], [5, 14, 5], null, 8), cone('#c8322b', [0, 15.5, 0], [6, 3.5, 6], null, 8), box('#6b3a1a', [0, 2, 2.4], [1.6, 3, 0.3])]), vtoon());
    tower.position.set(wp.x, H(wp.x, wp.z), wp.z);
    tower.castShadow = shadows;
  group.add(tower);
    const blades = new THREE.Mesh(merge([0, 1, 2, 3].map(i => box('#fff8e6', [0, 0, 0], [1.4, 7, 0.2], [0, 0, (i * Math.PI) / 2])).map((p, i) => ({ ...p, pos: [Math.sin(i * Math.PI / 2) * 3.5, Math.cos(i * Math.PI / 2) * 3.5, 0], rot: [0, 0, -i * Math.PI / 2] }))), vtoon());
    blades.position.set(wp.x, H(wp.x, wp.z) + 13, wp.z + 2.8);
    blades.castShadow = shadows;
  group.add(blades);
    anim.spin.push({ m: blades, axis: 'z', speed: 0.8 });
  } else if (def.theme === 'snow') {
    const pine = merge([cyl('#6b4423', [0, 0.8, 0], [0.6, 1.6, 0.6], null, 6), cone('#2d7a4f', [0, 3, 0], [4.2, 3.6, 4.2], null, 7), cone('#358a59', [0, 5, 0], [3.2, 3.2, 3.2], null, 7), cone('#3f9a64', [0, 6.8, 0], [2.2, 2.8, 2.2], null, 7),
      cone('#ffffff', [0, 7.9, 0], [1.1, 1.2, 1.1], null, 7), { geo: geo.cone(7), color: '#ffffff', pos: [0, 4.35, 0], scale: [3.6, 0.5, 3.6] }]);
    const snowman = merge([sph('#ffffff', [0, 1.1, 0], [2.4, 2.2, 2.4]), sph('#ffffff', [0, 2.7, 0], [1.7, 1.6, 1.7]), sph('#ffffff', [0, 3.9, 0], [1.2, 1.2, 1.2]),
      cone('#ff7a1a', [0, 3.9, 0.75], [0.25, 0.8, 0.25], [Math.PI / 2, 0, 0], 6), ball(DARK, [-0.22, 4.1, 0.5], [0.15, 0.15, 0.1]), ball(DARK, [0.22, 4.1, 0.5], [0.15, 0.15, 0.1]),
      cyl('#2b2b2b', [0, 4.6, 0], [0.9, 0.8, 0.9], null, 10), cyl('#2b2b2b', [0, 4.25, 0], [1.4, 0.1, 1.4], null, 10), cyl('#e83b3b', [0, 3.35, 0], [1.3, 0.3, 1.3], null, 10)]);
    const rockS = merge([{ geo: geo.dodec(), color: '#7d8aa0', pos: [0, 0.8, 0], scale: [3, 2.2, 3] }, { geo: geo.sph(0), color: '#ffffff', pos: [0, 1.9, 0], scale: [2.4, 0.8, 2.4] }]);
    const mountain = merge([cone('#8a9ab5', [0, 0.5, 0], [1, 1, 1], null, 7), cone('#ffffff', [0, 0.8, 0], [0.42, 0.4, 0.42], null, 7)]);
    scatter(200 * dens, 6, 170, (x, y, z, r) => I.add(pine, vtoon(), [x, y, z], r() * 6, 0.7 + r() * 0.8));
    scatter(14, 3, 20, (x, y, z, r, q) => I.add(snowman, vtoon(), [x, y, z], Math.atan2(q.px - x, q.pz - z), 0.9 + r() * 0.3));
    scatter(40 * dens, 6, 120, (x, y, z, r) => I.add(rockS, vtoon(), [x, y, z], r() * 6, 0.6 + r() * 0.8));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rnd() * 0.3, rr = Math.max(maxX - minX, maxZ - minZ) * 0.55 + rnd() * 80;
      const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      I.add(mountain, vtoon(), [x, -5, z], rnd() * 6, [140 + rnd() * 80, 120 + rnd() * 90, 140 + rnd() * 80]);
    }
    // ice cave over the shortcut
    if (S) {
      const archG = new THREE.TorusGeometry(1, 0.22, 6, 12, Math.PI);
      const archMat = toon('#9fdcff', { transparent: true, opacity: 0.85 });
      for (let s = 20; s < S.L - 20; s += 2.4) {
        const p = pointAt(S, s), w = p.w + S.shoulder + 0.6;
        I.add(archG, archMat, [p.x, hillAt(S, s), p.z], 0, [w, w * 0.75, 6], null, [0, Math.atan2(p.tx, p.tz), 0]);
      }
    }
    // igloo
    const ig = new THREE.Mesh(merge([{ geo: new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), color: '#f0f8ff', scale: [6, 5, 6] }, cyl('#d8eaff', [0, 1.2, 5.5], [3, 2.6, 3], [Math.PI / 2, 0, 0], 10), cyl('#1d2a44', [0, 1.1, 6.9], [2.2, 0.2, 2.2], [Math.PI / 2, 0, 0], 10)]), vtoon());
    scatter(1, 25, 45, (x, y, z, r, q) => { ig.position.set(x, y, z); ig.rotation.y = Math.atan2(q.px - x, q.pz - z); });
    ig.castShadow = shadows;
  group.add(ig);
  } else if (def.theme === 'beach') {
    // palms, huts, umbrellas, surfboards, rocks, a lighthouse and boats out at sea
    const palm = (lean) => {
      const P = [];
      let x = 0, y = 0, a = 0;
      for (let i = 0; i < 7; i++) { a += lean; P.push(cyl(i % 2 ? '#8a6a44' : '#7a5c3a', [x, y + 0.6, 0], [0.55 - i * 0.04, 1.25, 0.55 - i * 0.04], [0, 0, -a], 8)); x += Math.sin(a) * 1.2; y += Math.cos(a) * 1.2; }
      for (let i = 0; i < 8; i++) { const r = (i / 8) * Math.PI * 2; P.push(ball(i % 2 ? '#3e8a34' : '#4f9e3c', [x + Math.cos(r) * 1.6, y - 0.35, Math.sin(r) * 1.6], [0.7, 0.14, 3.6], [0.35 * Math.sin(r), -r + Math.PI / 2, 0.35 * Math.cos(r)])); }
      P.push(ball('#5a3a1a', [x + 0.3, y - 0.3, 0.2], [0.45, 0.45, 0.45]), ball('#5a3a1a', [x - 0.2, y - 0.35, -0.25], [0.45, 0.45, 0.45]));
      return merge(P);
    };
    const palms = [palm(0.07), palm(0.12), palm(0.04)];
    const hut = merge([box('#f2e6c8', [0, 1.4, 0], [4, 2.8, 3.4]), cone('#2f7fb0', [0, 3.6, 0], [6.2, 1.8, 5.2], [0, Math.PI / 4, 0], 4), box('#7a5030', [0, 1.0, 1.72], [1.1, 2, 0.08]), box('#7fc0e0', [1.3, 1.6, 1.72], [0.9, 0.8, 0.06])]);
    const umb = merge([cyl('#f4f4f4', [0, 1.2, 0], [0.08, 2.4, 0.08], null, 6), cone('#ffffff', [0, 2.5, 0], [3.2, 0.8, 3.2], null, 10), box('#ffffff', [0.9, 0.05, 0.3], [1, 0.05, 2])]);
    const board = merge([ball('#ffffff', [0, 1.1, 0], [0.6, 2.3, 0.12])]);
    const rockB = merge([{ geo: geo.dodec(), color: '#8c8478', pos: [0, 0.5, 0], scale: [2.6, 1.6, 2.2] }]);
    const crate = merge([box('#a07040', [0, 0.45, 0], [0.9, 0.9, 0.9]), box('#7a5030', [0, 0.45, 0], [0.94, 0.12, 0.94])]);
    const ballG = merge([ball('#ffffff', [0, 0.4, 0], [0.8, 0.8, 0.8])]);
    const colors = ['#e0402c', '#2f7fb0', '#f2c230', '#3aa86a', '#e070a0', '#ff8a2a'];
    scatter(130 * dens, 4, 60, (x, y, z, r) => I.add(palms[Math.floor(r() * 3)], vtoon(), [x, y, z], r() * 6, 0.8 + r() * 0.5));
    scatter(14, 10, 40, (x, y, z, r, q) => I.add(hut, vtoon(), [x, y, z], Math.atan2(q.px - x, q.pz - z), 0.9 + r() * 0.2));
    scatter(50 * dens, 3, 30, (x, y, z, r) => I.add(umb, vtoon(), [x, y, z], r() * 6, 0.9 + r() * 0.3, colors[Math.floor(r() * colors.length)]));
    scatter(24, 3, 20, (x, y, z, r) => I.add(board, vtoon(), [x, y, z], r() * 6, 1, colors[Math.floor(r() * colors.length)], [0.2 * (r() - 0.5), r() * 6, 0.3 * (r() - 0.5)]));
    scatter(40 * dens, 6, 70, (x, y, z, r) => I.add(rockB, vtoon(), [x, y, z], r() * 6, 0.6 + r() * 1.4));
    scatter(20, 3, 16, (x, y, z, r) => I.add(crate, vtoon(), [x, y, z], r() * 6, 0.8 + r() * 0.4));
    scatter(16, 3, 22, (x, y, z, r) => I.add(ballG, vtoon(), [x, y, z], r() * 6, 1, colors[Math.floor(r() * colors.length)]));
    // the sea
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: '#1f8fba', roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.92 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(cx, th.water, cz); sea.receiveShadow = shadows;
    group.add(sea);
    anim.water = sea.material;
    // boats bobbing out at sea
    const hull = merge([box('#f4f4f4', [0, 0.4, 0], [1.6, 0.8, 4.6]), cone('#f4f4f4', [0, 0.4, 2.8], [1.6, 1.2, 0.8], [Math.PI / 2, 0, 0], 4), box('#2f6fa0', [0, 0.82, 0], [1.62, 0.12, 4.6]), cyl('#d8d8d8', [0, 3.4, 0], [0.12, 5.6, 0.12], null, 6),
      { geo: new THREE.ConeGeometry(0.5, 1, 3), color: '#ffffff', pos: [0, 3.6, -0.8], scale: [0.1, 5, 3], rot: [0, Math.PI / 2, 0] }]);
    for (let i = 0, n = 0; i < 400 && n < 9; i++) {
      const x = cx + (rnd() - 0.5) * (maxX - minX) * 1.3, z = cz + (rnd() - 0.5) * (maxZ - minZ) * 1.3;
      if (H(x, z) > th.water - 2) continue;
      const bm = new THREE.Mesh(hull, vtoon());
      bm.position.set(x, th.water - 0.3, z); bm.rotation.y = rnd() * 6; bm.castShadow = shadows;
      group.add(bm); anim.bob.push({ m: bm, y: th.water - 0.3, ph: rnd() * 6 }); n++;
    }
    // lighthouse on the shore
    let lp = null;
    for (let i = 0; i < 400 && !lp; i++) {
      const x = cx + (rnd() - 0.5) * (maxX - minX), z = cz + (rnd() - 0.5) * (maxZ - minZ), q = queryTrack(T, x, z), e = q.dist - q.limit;
      if (e > 22 && e < 40 && H(x, z) > th.water + 1) lp = { x, z };
    }
    if (lp) {
      const parts = [];
      for (let i = 0; i < 6; i++) parts.push(cyl(i % 2 ? '#f4f4f4' : '#d0302a', [0, 1.5 + i * 3, 0], [4.4 - i * 0.3, 3, 4.4 - i * 0.3], null, 16));
      parts.push(cyl('#3a3f4a', [0, 18.4, 0], [3.4, 0.4, 3.4], null, 16), cyl('#3a3f4a', [0, 21.6, 0], [2.6, 0.3, 2.6], null, 16), cone('#d0302a', [0, 22.6, 0], [2.8, 2, 2.8], null, 16), cyl('#3a3f4a', [0, 0.4, 0], [6, 0.8, 6], null, 16));
      const lh = new THREE.Mesh(merge(parts), vtoon());
      lh.position.set(lp.x, H(lp.x, lp.z), lp.z); lh.castShadow = shadows; group.add(lh);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.6, 12), new THREE.MeshBasicMaterial({ color: 0xfff2b0 }));
      lamp.position.set(lp.x, H(lp.x, lp.z) + 20, lp.z); group.add(lamp);
    }
    // the old pier: planks and pilings over water
    if (S) {
      const wS = s => pointAt(S, s).w;
      const waterMat = vtoon({ roughness: 0.12, metalness: 0.15, unique: true });
      for (const sd of [-1, 1]) addStrip(strip(S, s => sd * (wS(s) + 0.2), s => sd * (wS(s) + 14), 0.1, () => '#1f8fba', { s0: 16, s1: S.L - 16 }), waterMat);
      addStrip(strip(S, s => -wS(s) - 0.2, s => wS(s) + 0.2, 0.08, () => '#1f8fba', { s0: 16, s1: S.L - 16 }), waterMat);
      const plank = merge([box('#a98454', [0, 0, 0], [1, 0.22, 0.86])]);
      const pile = merge([cyl('#6a4a2c', [0, -0.6, 0], [0.42, 2.4, 0.42], null, 8)]);
      for (let s = 14; s < S.L - 14; s += 1.0) {
        const p = pointAt(S, s);
        I.add(plank, vtoon(), [p.x, hillAt(S, s) + 0.2, p.z], 0, [p.w * 2 + 1.0, 1, 1], (s * 7) % 3 < 1 ? '#d8d0c0' : null, [0, Math.atan2(p.tx, p.tz), 0]);
        if (s % 6 < 1) for (const sd of [-1, 1]) { const q2 = pointAt(S, s, sd * (p.w + 0.6)); I.add(pile, vtoon(), [q2.x, hillAt(S, s), q2.z]); }
      }
    }
  } else if (def.theme === 'canyon') {
    const saguaro = merge([cyl('#4f7a3a', [0, 2.6, 0], [0.9, 5.2, 0.9], null, 10), ball('#4f7a3a', [0, 5.2, 0], [0.9, 0.9, 0.9]),
      cyl('#4f7a3a', [0.8, 2.4, 0], [0.55, 1.2, 0.55], [0, 0, Math.PI / 2], 8), cyl('#4f7a3a', [1.3, 3.2, 0], [0.55, 1.8, 0.55], null, 8), ball('#4f7a3a', [1.3, 4.1, 0], [0.55, 0.55, 0.55]),
      cyl('#4f7a3a', [-0.7, 3.2, 0], [0.5, 1.0, 0.5], [0, 0, Math.PI / 2], 8), cyl('#4f7a3a', [-1.1, 3.8, 0], [0.5, 1.4, 0.5], null, 8), ball('#4f7a3a', [-1.1, 4.5, 0], [0.5, 0.5, 0.5])]);
    const pear = merge([ball('#5f8a44', [0, 0.6, 0], [1.2, 1.2, 0.35]), ball('#5f8a44', [0.6, 1.4, 0.1], [0.9, 0.9, 0.3], [0, 0, -0.5]), ball('#5f8a44', [-0.5, 1.3, -0.1], [0.8, 0.8, 0.3], [0, 0, 0.6]), ball('#e05a7a', [0.6, 1.9, 0.1], [0.2, 0.2, 0.2])]);
    const spire = merge([cone('#a8542c', [0, 6, 0], [5, 12, 5], null, 7), cone('#c8743e', [0, 3, 0], [6.5, 6, 6.5], null, 7)]);
    const boulder = merge([{ geo: geo.dodec(), color: '#a45a34', pos: [0, 0.8, 0], scale: [3, 2.2, 2.6] }]);
    const weed = merge([{ geo: new THREE.IcosahedronGeometry(0.5, 1), color: '#a88a58', pos: [0, 0.6, 0], scale: [1.3, 1.1, 1.3] }]);
    const bush = merge([cyl('#6a4a2c', [0, 0.7, 0], [0.18, 1.4, 0.18], null, 5), cyl('#6a4a2c', [0.4, 1.1, 0], [0.12, 1, 0.12], [0, 0, -0.7], 5), cyl('#6a4a2c', [-0.35, 1.2, 0.1], [0.12, 0.9, 0.12], [0.2, 0, 0.8], 5)]);
    const mesa = merge([cyl('#b4562e', [0, 0.5, 0], [1, 1, 1], null, 9), cyl('#d08048', [0, 1.0, 0], [0.92, 0.06, 0.92], null, 9), cyl('#9a4424', [0, 0.25, 0], [1.05, 0.1, 1.05], null, 9)]);
    scatter(110 * dens, 6, 160, (x, y, z, r) => I.add(saguaro, vtoon(), [x, y, z], r() * 6, 0.7 + r() * 0.7));
    scatter(60 * dens, 3, 60, (x, y, z, r) => I.add(pear, vtoon(), [x, y, z], r() * 6, 0.8 + r() * 0.6));
    scatter(26 * dens, 30, 170, (x, y, z, r) => I.add(spire, vtoon(), [x, y - 1, z], r() * 6, [0.6 + r() * 0.8, 0.7 + r() * 1.2, 0.6 + r() * 0.8]));
    scatter(60 * dens, 6, 120, (x, y, z, r) => I.add(boulder, vtoon(), [x, y, z], r() * 6, 0.5 + r() * 1.3));
    scatter(40 * dens, 2, 40, (x, y, z, r) => I.add(weed, vtoon(), [x, y, z], r() * 6, 0.7 + r() * 0.6));
    scatter(50 * dens, 3, 80, (x, y, z, r) => I.add(bush, vtoon(), [x, y, z], r() * 6, 0.8 + r() * 0.6));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rnd() * 0.3, rr = Math.max(maxX - minX, maxZ - minZ) * 0.55 + rnd() * 90;
      I.add(mesa, vtoon(), [cx + Math.cos(a) * rr, -4, cz + Math.sin(a) * rr], rnd() * 6, [60 + rnd() * 70, 40 + rnd() * 50, 60 + rnd() * 70]);
    }
    // western town along the start straight
    const house = (wall, trim) => merge([
      box(wall, [0, 2.2, 0], [7, 4.4, 6]), box(wall, [0, 5.0, 2.9], [7, 2.2, 0.3]), box(trim, [0, 6.15, 2.9], [7.3, 0.2, 0.4]),
      box('#5a3c22', [0, 3.0, 4.2], [7.4, 0.2, 2.8]), ...[-3.4, -1.1, 1.1, 3.4].map(x => box('#5a3c22', [x, 1.5, 5.5], [0.2, 3, 0.2])),
      box('#4a2e1a', [0, 0.15, 4.2], [7.4, 0.3, 2.8]), box('#2a1a10', [-1.6, 1.5, 3.02], [1.4, 2.6, 0.1]), box('#7fb0c8', [1.6, 2.0, 3.02], [1.8, 1.2, 0.1]),
      box('#f0e0c0', [0, 5.0, 3.08], [4.6, 1.1, 0.1]),
    ]);
    const houses = [house('#c89a64', '#7a4a2a'), house('#a8b4b8', '#5a3c22'), house('#d8b07a', '#2f5a7a'), house('#b86a4a', '#f0e0c0')];
    for (let s = 14, i = 0; s < 150; s += 11, i++) {
      for (const sd of [-1, 1]) {
        const p = pointAt(M, s), rx = p.tz, rz = -p.tx, off = p.w + M.shoulder + 8;
        const x = p.x + rx * sd * off, z = p.z + rz * sd * off;
        if (insideOther(x, z, M)) continue;
        I.add(houses[(i + (sd > 0 ? 1 : 0)) % 4], vtoon(), [x, H(x, z), z], Math.atan2(-sd * rx, -sd * rz));
      }
    }
    // water tower and a covered wagon
    const tower = merge([...[[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]].map(([x, z]) => box('#5a3c22', [x, 4, z], [0.35, 8, 0.35])), cyl('#8a5a30', [0, 9.6, 0], [5, 3.4, 5], null, 14), cone('#5a3c22', [0, 12.1, 0], [5.4, 1.6, 5.4], null, 14)]);
    const wagon = merge([box('#8a5a30', [0, 1.1, 0], [2.2, 0.8, 4]), { geo: new THREE.CylinderGeometry(1.2, 1.2, 3.6, 12, 1, true, 0, Math.PI), color: '#f0e6d0', pos: [0, 1.5, 0], rot: [Math.PI / 2, 0, -Math.PI / 2] },
      ...[[-1.15, 1.3], [1.15, 1.3], [-1.15, -1.3], [1.15, -1.3]].map(([x, z]) => ({ geo: geo.torus(), color: '#4a2e1a', pos: [x, 0.7, z], scale: [1.3, 1.3, 1.3], rot: [0, Math.PI / 2, 0] }))]);
    scatter(2, 16, 40, (x, y, z, r) => I.add(tower, vtoon(), [x, y, z], r() * 6));
    scatter(3, 8, 30, (x, y, z, r) => I.add(wagon, vtoon(), [x, y, z], r() * 6));
  } else {
    const rockL = merge([{ geo: geo.dodec(), color: '#3a3036', pos: [0, 1, 0], scale: [3.5, 2.6, 3.5] }]);
    const dead = merge([cyl('#2a2024', [0, 2.5, 0], [0.6, 5, 0.6], null, 5), cyl('#2a2024', [0.9, 4, 0], [0.3, 2.6, 0.3], [0, 0, -0.8], 5), cyl('#2a2024', [-0.7, 4.6, 0], [0.25, 2, 0.25], [0, 0, 0.9], 5)]);
    const crystal = new THREE.OctahedronGeometry(1, 0);
    const crysMats = [new THREE.MeshBasicMaterial({ color: 0xff7a2a }), new THREE.MeshBasicMaterial({ color: 0xb05cff })];
    scatter(130 * dens, 5, 170, (x, y, z, r) => I.add(rockL, vtoon(), [x, y, z], r() * 6, 0.6 + r() * 1.2));
    scatter(50 * dens, 6, 100, (x, y, z, r) => I.add(dead, vtoon(), [x, y, z], r() * 6, 0.8 + r() * 0.6));
    scatter(40 * dens, 4, 60, (x, y, z, r) => I.add(crystal, crysMats[r() < 0.6 ? 0 : 1], [x, y + 1, z], r() * 6, [0.8 + r(), 2 + r() * 2, 0.8 + r()]));
    // volcano
    const vp = { x: cx + (maxX - cx) * 0.95, z: cz - (maxZ - cz) * 0.95 };
    const vol = new THREE.Mesh(merge([
      { geo: new THREE.CylinderGeometry(0.22, 1, 1, 14, 1, true), color: '#3a2a30', scale: [110, 120, 110], pos: [0, 60, 0] },
      ...[0, 1, 2, 3, 4].map(i => ({ geo: new THREE.CylinderGeometry(0.02, 0.06, 1, 4), color: '#ff6a1a', pos: [Math.cos(i * 1.3) * 60, 60, Math.sin(i * 1.3) * 60], scale: [30, 120, 30], rot: [Math.sin(i * 1.3) * 0.75, 0, -Math.cos(i * 1.3) * 0.75] })),
    ]), vtoon());
    vol.position.set(vp.x, -2, vp.z);
    vol.castShadow = shadows;
  group.add(vol);
    const crater = new THREE.Mesh(new THREE.CircleGeometry(23, 16), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
    crater.rotation.x = -Math.PI / 2; crater.position.set(vp.x, 112, vp.z);
    group.add(crater);
    anim.lava.push(crater.material);
    anim.smoke.push({ x: vp.x, y: 118, z: vp.z });
    // lava rivers beside the road
    const riverMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    anim.lava.push(riverMat);
    for (const [a, b, side] of [[0.15, 0.32, 1], [0.55, 0.7, -1], [0.78, 0.9, 1]]) {
      const off = s => side * (pointAt(M, s).w + M.shoulder + 16);
      const g = strip(M, s => off(s) - side * 4, s => off(s) + side * 4, 0.4, () => '#ff6a1a', { s0: a * T.L, s1: b * T.L, yFn: (s, lat) => { const p = pointAt(M, s, lat); return H(p.x, p.z); } });
      addStrip(g, riverMat);
    }
    // lava under the rope bridge + planks
    if (S) {
      const wS = s => pointAt(S, s).w;
      const lavaUnder = new THREE.MeshBasicMaterial({ vertexColors: true });
      anim.lava.push(lavaUnder);
      for (const sd of [-1, 1]) addStrip(strip(S, s => sd * (wS(s) + 0.2), s => sd * (wS(s) + 12), 0.12, () => '#ff6a1a', { s0: 18, s1: S.L - 18 }), lavaUnder);
      const plank = merge([box('#a06a3a', [0, 0, 0], [1, 0.25, 0.9])]);
      for (let s = 14; s < S.L - 14; s += 1.1) {
        const p = pointAt(S, s);
        I.add(plank, vtoon(), [p.x, hillAt(S, s) + 0.18, p.z], 0, [p.w * 2 + 1.2, 1, 1], null, [0, Math.atan2(p.tx, p.tz), 0]);
      }
    }
  }

  if (lipRocks.length) for (const [x, y, z, r] of lipRocks) I.add(lipRocks.geo, vtoon(), [x, y, z], r, 1);
  // grandstand full of fans beside the start straight
  {
    const parts = [];
    for (let i = 0; i < 5; i++) parts.push(box(i % 2 ? '#8a8f98' : '#9aa0aa', [0, 0.5 + i * 0.9, -i * 1.4], [24, 1 + i * 1.8, 1.4]));
    parts.push(box('#3a3f4a', [0, 8.4, -3], [25, 0.3, 8]), ...[-12, -4, 4, 12].map(x => box('#3a3f4a', [x, 4.2, -6.2], [0.3, 8.4, 0.3])));
    const fan = ['#e0402c', '#2f7fb0', '#f2c230', '#3aa86a', '#f4f4f4', '#e070a0', '#7a4ab0'];
    const fr = srand(99);
    for (let i = 0; i < 5; i++) for (let x = -11; x <= 11; x += 1.1) if (fr() < 0.8) parts.push(ball(fan[Math.floor(fr() * fan.length)], [x + (fr() - 0.5) * 0.3, 1.45 + i * 1.8, -i * 1.4], [0.6, 0.9, 0.5]));
    const stand = new THREE.Mesh(merge(parts), vtoon());
    const sS = 40, pS = pointAt(M, sS), off = pS.w + M.shoulder + 6;
    const sx = pS.x - pS.tz * off, sz = pS.z + pS.tx * off;
    if (!insideOther(sx, sz, M) && !(th.water !== undefined && H(sx, sz) < th.water + 1)) {
      stand.position.set(sx, H(sx, sz), sz);
      stand.rotation.y = Math.atan2(pS.tz, -pS.tx);
      stand.castShadow = shadows; stand.receiveShadow = shadows;
      group.add(stand);
    }
  }

  // clouds
  const cloud = merge([sph(th.clouds, [0, 0, 0], [16, 8, 10]), sph(th.clouds, [8, 2, 1], [12, 7, 9]), sph(th.clouds, [-9, -1, 0], [11, 6, 8]), sph(th.clouds, [2, 4, -2], [10, 6, 8])]);
  const cloudMat = vtoon({ fog: false, roughness: 1 });
  const IC = new Inst();
  for (let i = 0; i < 16; i++) IC.add(cloud, cloudMat, [cx + (rnd() - 0.5) * 800, 70 + rnd() * 50, cz + (rnd() - 0.5) * 800], rnd() * 6, 1 + rnd());

  I.build(group, shadows);
  IC.build(group, false, false);
  return { group, boxMesh, anim, theme: th, bounds: { minX, maxX, minZ, maxZ, cx, cz }, height: H };
}
