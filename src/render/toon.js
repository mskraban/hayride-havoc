// Shared materials and small geometry helpers.
import * as THREE from 'three';

let gradient = null;
export function toonGradient() {
  if (gradient) return gradient;
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

const matCache = new Map();
// Lit, shaded material (name kept from the first, cartoon version).
export function toon(color = 0xffffff, opts = {}) {
  const unique = opts.unique || opts.map;
  const key = unique ? '' : color + JSON.stringify(opts);
  if (!unique && matCache.has(key)) return matCache.get(key);
  const o = { roughness: 0.82, metalness: 0, ...opts };
  delete o.unique;
  const m = new THREE.MeshStandardMaterial({ color, ...o });
  if (!unique) matCache.set(key, m);
  return m;
}
export const vtoon = (opts = {}) => toon(0xffffff, { vertexColors: true, ...opts });

// Tileable detail textures drawn once on a canvas: grass, asphalt, dirt, snow, rock.
const texCache = new Map();
export function detailTex(kind, rx = 1, ry = 1) {
  const key = kind + rx + ':' + ry;
  if (texCache.has(key)) return texCache.get(key);
  let base = texCache.get(kind);
  if (!base) {
    const N = 256, c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d');
    const r = srand(kind.length * 977 + kind.charCodeAt(0));
    const img = g.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      // tileable noise: blend the four wrapped copies
      const fx = x / N, fy = y / N;
      const n = (f) => {
        const a = noise(x / f, y / f), b = noise((x - N) / f, y / f), c2 = noise(x / f, (y - N) / f), e = noise((x - N) / f, (y - N) / f);
        return (a * (1 - fx) + b * fx) * (1 - fy) + (c2 * (1 - fx) + e * fx) * fy;
      };
      let v;
      if (kind === 'grass') v = 0.78 + n(32) * 0.14 + n(6) * 0.1 + (r() - 0.5) * 0.14;
      else if (kind === 'asphalt') v = 0.74 + n(36) * 0.16 + n(4) * 0.08 + (r() - 0.5) * 0.22 + (r() < 0.015 ? 0.25 : 0);
      else if (kind === 'dirt') v = 0.74 + n(40) * 0.16 + n(8) * 0.1 + (r() - 0.5) * 0.12 + (r() < 0.01 ? -0.25 : 0);
      else if (kind === 'sand') v = 0.86 + n(30) * 0.08 + n(5) * 0.05 + (r() - 0.5) * 0.1;
      else if (kind === 'paving') v = 0.8 + n(30) * 0.14 + n(5) * 0.08 + (r() - 0.5) * 0.1;
      else if (kind === 'snow') v = 0.9 + n(40) * 0.06 + n(6) * 0.04 + (r() - 0.5) * 0.04;
      else v = 0.7 + n(28) * 0.2 + n(5) * 0.1 + (r() - 0.5) * 0.1;
      const i = (y * N + x) * 4, b = Math.max(0, Math.min(255, v * 255));
      let rr = b, gg = b, bb = b;
      if (kind === 'grass') { rr *= 0.96; bb *= 0.9; }
      if (kind === 'paving') {
      // big stone slabs with dark joints and the odd crack
      const rows = 4;
      for (let y = 0; y < rows; y++) {
        const off = (y % 2) * 0.5;
        for (let x = -1; x < 3; x++) {
          const x0 = ((x + off) / 2) * N, y0 = (y / rows) * N;
          g.fillStyle = `rgba(${r() < 0.5 ? '255,240,210' : '60,40,20'},${0.05 + r() * 0.1})`;
          g.fillRect(x0 + 2, y0 + 2, N / 2 - 4, N / rows - 4);
        }
      }
      g.strokeStyle = 'rgba(70,46,22,0.8)'; g.lineWidth = 5;
      for (let y = 0; y <= rows; y++) { g.beginPath(); g.moveTo(0, (y / rows) * N); g.lineTo(N, (y / rows) * N); g.stroke(); }
      for (let y = 0; y < rows; y++) for (let x = 0; x <= 2; x++) { const xx = ((x + (y % 2) * 0.5) / 2) * N; g.beginPath(); g.moveTo(xx, (y / rows) * N); g.lineTo(xx, ((y + 1) / rows) * N); g.stroke(); }
      g.strokeStyle = 'rgba(50,32,16,0.35)'; g.lineWidth = 1.2;
      for (let i = 0; i < 26; i++) { let x = r() * N, y = r() * N; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
    }
    if (kind === 'dirt') { gg *= 0.97; bb *= 0.92; }
      d[i] = rr; d[i + 1] = gg; d[i + 2] = bb; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    if (kind === 'grass') {
      // little blades for close-up detail
      for (let i = 0; i < 2600; i++) {
        const x = r() * N, y = r() * N, l = 2 + r() * 4, a = -Math.PI / 2 + (r() - 0.5) * 0.9;
        g.strokeStyle = r() < 0.5 ? 'rgba(255,255,230,0.16)' : 'rgba(20,40,0,0.16)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    }
    if (kind === 'dirt') {
      for (let i = 0; i < 500; i++) { const x = r() * N, y = r() * N; g.fillStyle = r() < 0.5 ? 'rgba(255,240,210,0.35)' : 'rgba(40,25,10,0.3)'; g.beginPath(); g.arc(x, y, 0.6 + r() * 1.6, 0, 7); g.fill(); }
    }
    base = new THREE.CanvasTexture(c);
    base.colorSpace = THREE.SRGBColorSpace;
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.anisotropy = 8;
    texCache.set(kind, base);
  }
  if (rx === 1 && ry === 1) return base;
  const t = base.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  texCache.set(key, t);
  return t;
}

// Black outline drawn by pushing back faces out along their normals.
const outlineCache = new Map();
export function outlineMat(thick = 0.045, color = 0x231a33) {
  const key = thick + ':' + color;
  if (outlineCache.has(key)) return outlineCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(normal) * ${thick.toFixed(4)};`);
  };
  outlineCache.set(key, m);
  return m;
}

const col = new THREE.Color();
// Merge simple pieces into one geometry with vertex colours.
// parts: [{ geo, color, pos:[x,y,z], rot:[x,y,z], scale:[x,y,z] }]
export function merge(parts) {
  const pos = [], nor = [], colr = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const part of parts) {
    let g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    e.set(...(part.rot || [0, 0, 0]));
    q.setFromEuler(e);
    s.set(...(part.scale || [1, 1, 1]));
    p.set(...(part.pos || [0, 0, 0]));
    m.compose(p, q, s);
    g.applyMatrix4(m);
    if (part.matrix) g.applyMatrix4(part.matrix);
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    col.set(part.color ?? 0xffffff);
    for (let i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
    for (let i = 0; i < P.length / 3; i++) colr.push(col.r, col.g, col.b);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  out.computeBoundingSphere();
  return out;
}

// cached primitive shapes (low poly on purpose)
const G = {};
export const geo = {
  box: () => G.box || (G.box = new THREE.BoxGeometry(1, 1, 1)),
  sph: (d = 2) => G['s' + d] || (G['s' + d] = new THREE.IcosahedronGeometry(0.5, d)),
  ball: () => G.ball || (G.ball = new THREE.SphereGeometry(0.5, 18, 12)),
  cyl: (seg = 14) => G['c' + seg] || (G['c' + seg] = new THREE.CylinderGeometry(0.5, 0.5, 1, seg)),
  cone: (seg = 8) => G['k' + seg] || (G['k' + seg] = new THREE.ConeGeometry(0.5, 1, seg)),
  dodec: () => G.dd || (G.dd = new THREE.DodecahedronGeometry(0.5, 0)),
  torus: () => G.tor || (G.tor = new THREE.TorusGeometry(0.5, 0.12, 6, 12)),
};

export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

// Seeded random for scenery placement.
export function srand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Value noise for terrain.
function hash(x, z) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3) * 0.15;
