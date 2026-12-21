// Karts, critter drivers and item models.
import * as THREE from 'three';
import { merge, geo, vtoon, toon, canvasTex } from './toon.js';

const DARK = '#2a2533', WHITE = '#ffffff', BLACK = '#15121c';
const box = (color, pos, scale, rot) => ({ geo: geo.box(), color, pos, scale, rot });
const ball = (color, pos, scale, rot) => ({ geo: geo.ball(), color, pos, scale, rot });
const sph = (color, pos, scale, rot) => ({ geo: geo.sph(2), color, pos, scale, rot });
const cyl = (color, pos, scale, rot, seg) => ({ geo: geo.cyl(seg), color, pos, scale, rot });
const cone = (color, pos, scale, rot, seg) => ({ geo: geo.cone(seg), color, pos, scale, rot });

function shade(hex, f) { const c = new THREE.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString(); }

function eyes(parts, y, z, spread, r = 0.17, look = 0) {
  for (const sx of [-1, 1]) {
    parts.push(ball(WHITE, [sx * spread, y, z], [r * 2, r * 2.2, r * 1.6]));
    parts.push(ball(BLACK, [sx * spread + look * 0.03, y - 0.01, z + r * 0.7], [r * 0.9, r * 1.1, r * 0.6]));
    parts.push(ball(WHITE, [sx * spread + 0.03, y + 0.05, z + r * 0.95], [r * 0.3, r * 0.3, r * 0.2]));
  }
}

// Head parts per species, head centre at origin, facing +z.
function headParts(c) {
  const f = c.fur, P = [];
  const add = p => P.push(p);
  switch (c.id) {
    case 'pip': // pig
      add(ball(f, [0, 0, 0], [1.15, 1.05, 1.05]));
      add(cyl(shade(f, 0.85), [0, -0.08, 0.55], [0.42, 0.2, 0.32], [Math.PI / 2, 0, 0], 12));
      add(ball(DARK, [-0.08, -0.06, 0.66], [0.07, 0.11, 0.05])); add(ball(DARK, [0.08, -0.06, 0.66], [0.07, 0.11, 0.05]));
      add(cone(shade(f, 0.9), [-0.36, 0.5, 0], [0.26, 0.34, 0.12], [0.2, 0, 0.5]));
      add(cone(shade(f, 0.9), [0.36, 0.5, 0], [0.26, 0.34, 0.12], [0.2, 0, -0.5]));
      eyes(P, 0.17, 0.43, 0.2);
      break;
    case 'gruff': // goat
      add(ball(f, [0, 0, 0.05], [0.95, 1.05, 1.15]));
      add(ball(shade(f, 0.9), [0, -0.18, 0.45], [0.55, 0.45, 0.5]));
      add(cone('#a99a80', [0, -0.55, 0.38], [0.18, 0.4, 0.14], [Math.PI, 0, 0]));
      add(cone('#8a7d66', [-0.22, 0.6, -0.12], [0.16, 0.6, 0.16], [-0.7, 0, 0.25]));
      add(cone('#8a7d66', [0.22, 0.6, -0.12], [0.16, 0.6, 0.16], [-0.7, 0, -0.25]));
      add(box(shade(f, 0.92), [-0.55, 0.12, 0], [0.4, 0.12, 0.2], [0, 0, -0.35]));
      add(box(shade(f, 0.92), [0.55, 0.12, 0], [0.4, 0.12, 0.2], [0, 0, 0.35]));
      eyes(P, 0.17, 0.4, 0.22, 0.15);
      break;
    case 'moolah': // cow
      add(ball(f, [0, 0, 0], [1.2, 1.05, 1.1]));
      add(ball('#ffb3c6', [0, -0.25, 0.42], [0.8, 0.5, 0.45]));
      add(ball(DARK, [-0.12, -0.24, 0.65], [0.07, 0.07, 0.04])); add(ball(DARK, [0.12, -0.24, 0.65], [0.07, 0.07, 0.04]));
      for (const [x, y, z, s] of [[-0.35, 0.25, 0.3, 0.28], [0.4, 0.1, 0.2, 0.22], [0.1, 0.45, -0.1, 0.3], [-0.2, -0.05, -0.45, 0.3]])
        add(ball(BLACK, [x, y, z], [s, s * 0.8, s * 0.5], [0, Math.atan2(x, z), 0]));
      add(cone('#fff3cf', [-0.38, 0.5, 0], [0.12, 0.35, 0.12], [0, 0, 0.7]));
      add(cone('#fff3cf', [0.38, 0.5, 0], [0.12, 0.35, 0.12], [0, 0, -0.7]));
      add(ball(f, [-0.65, 0.15, -0.05], [0.35, 0.14, 0.22])); add(ball(f, [0.65, 0.15, -0.05], [0.35, 0.14, 0.22]));
      eyes(P, 0.2, 0.42, 0.22);
      break;
    case 'fleece': { // sheep
      const face = '#3e3742';
      add(ball(face, [0, -0.05, 0.12], [0.85, 0.95, 0.95]));
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; add(sph(f, [Math.cos(a) * 0.42, 0.35 + Math.sin(a * 2) * 0.06, Math.sin(a) * 0.38 - 0.05], [0.42, 0.42, 0.42])); }
      add(sph(f, [0, 0.5, 0], [0.5, 0.45, 0.5]));
      add(ball(face, [-0.5, 0.05, 0], [0.32, 0.14, 0.2], [0, 0, 0.3])); add(ball(face, [0.5, 0.05, 0], [0.32, 0.14, 0.2], [0, 0, -0.3]));
      eyes(P, 0.08, 0.5, 0.18, 0.15);
      break; }
    case 'ribbit': // frog
      add(ball(f, [0, -0.05, 0], [1.3, 0.85, 1.1]));
      add(ball(shade(f, 1.15), [0, -0.22, 0.25], [1.0, 0.45, 0.7]));
      add(ball(f, [-0.3, 0.38, 0.15], [0.42, 0.42, 0.42])); add(ball(f, [0.3, 0.38, 0.15], [0.42, 0.42, 0.42]));
      eyes(P, 0.42, 0.3, 0.3, 0.17);
      add(box('#7a2e3a', [0, -0.1, 0.5], [0.6, 0.05, 0.08], [0.2, 0, 0]));
      break;
    case 'bandit': // raccoon
      add(ball(f, [0, 0, 0], [1.1, 1.0, 1.05]));
      add(ball('#f2efe8', [0, -0.18, 0.4], [0.55, 0.4, 0.45]));
      add(ball(BLACK, [0, -0.1, 0.63], [0.14, 0.11, 0.1]));
      add(ball(BLACK, [0, 0.14, 0.33], [0.95, 0.24, 0.5]));
      add(cone(f, [-0.33, 0.5, -0.05], [0.24, 0.34, 0.14], [0, 0, 0.45])); add(cone(f, [0.33, 0.5, -0.05], [0.24, 0.34, 0.14], [0, 0, -0.45]));
      eyes(P, 0.15, 0.46, 0.2, 0.14);
      break;
    case 'prickles': // hedgehog
      add(ball('#f0d2a8', [0, -0.05, 0.15], [0.85, 0.85, 0.95]));
      add(ball(f, [0, 0.05, -0.12], [1.05, 1.0, 1.0]));
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, r = 0.42;
        const y = 0.15 + Math.sin(a) * 0.32, x = Math.cos(a) * r;
        add(cone(shade(f, 0.6), [x * 1.05, y, -0.3], [0.16, 0.55, 0.16], [-1.2, 0, -x * 1.4]));
      }
      add(ball(BLACK, [0, -0.08, 0.6], [0.14, 0.12, 0.12]));
      eyes(P, 0.12, 0.45, 0.17, 0.13);
      break;
    case 'digby': // mole
    default:
      add(ball(f, [0, 0, 0], [1.05, 1.0, 1.15]));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; add(ball(c.trim, [Math.cos(a) * 0.1, -0.08 + Math.sin(a) * 0.1, 0.62], [0.13, 0.13, 0.13])); }
      add(cyl('#b8c4cc', [-0.19, 0.18, 0.46], [0.3, 0.12, 0.3], [Math.PI / 2, 0, 0], 12));
      add(cyl('#b8c4cc', [0.19, 0.18, 0.46], [0.3, 0.12, 0.3], [Math.PI / 2, 0, 0], 12));
      add(cyl('#3a6a8a', [-0.19, 0.18, 0.53], [0.22, 0.02, 0.22], [Math.PI / 2, 0, 0], 12));
      add(cyl('#3a6a8a', [0.19, 0.18, 0.53], [0.22, 0.02, 0.22], [Math.PI / 2, 0, 0], 12));
      add(box(DARK, [0, 0.18, 0], [1.08, 0.08, 1.0]));
      break;
  }
  return P;
}

// ---- rounded kart parts ----
// Smooth closed outline through points (x, y) as a Shape.
function smoothShape(pts) {
  const sh = new THREE.Shape();
  const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve([...v, v[0]]);
  const sp = curve.getPoints(pts.length * 8);
  sh.moveTo(sp[0].x, sp[0].y);
  for (let i = 1; i < sp.length; i++) sh.lineTo(sp[i].x, sp[i].y);
  return sh;
}
// Top-view outline [x, z] pushed up into a slab with rounded edges; base at y = 0.
function slab(pts, h, bev) {
  const g = new THREE.ExtrudeGeometry(smoothShape(pts.map(([x, z]) => [x, -z])), { depth: h, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 6 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bev, 0);
  return g;
}
// Side-view profile [z, y] pushed out sideways to a width, centred on x = 0.
function side(pts, w, bev) {
  const g = new THREE.ExtrudeGeometry(smoothShape(pts), { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(w - bev * 2) / 2);
  g.rotateY(Math.PI / 2);
  // after rotation, profile z runs along -x; flip so it runs along +z
  g.scale(1, 1, -1);
  return g;
}

let kartShapes = null;
function kartGeos() {
  if (kartShapes) return kartShapes;
  kartShapes = {
    tub: slab([[-0.5, -1.15], [-0.66, -0.5], [-0.64, 0.45], [-0.46, 1.2], [-0.22, 1.6], [0.22, 1.6], [0.46, 1.2], [0.64, 0.45], [0.66, -0.5], [0.5, -1.15]], 0.18, 0.12),
    floor: slab([[-0.56, -1.3], [-0.66, 0.2], [-0.55, 1.5], [0.55, 1.5], [0.66, 0.2], [0.56, -1.3]], 0.03, 0.04),
    nose: side([[0.3, 0.42], [1.25, 0.44], [1.68, 0.5], [1.55, 0.6], [0.95, 0.74], [0.3, 0.84]], 0.82, 0.1),
    pod: slab([[-0.12, -0.36], [-0.14, 0.05], [-0.09, 0.4], [0.09, 0.4], [0.14, 0.05], [0.12, -0.36]], 0.12, 0.08),
    seat: side([[-0.15, 0.5], [-0.62, 0.5], [-0.82, 0.72], [-0.92, 1.32], [-0.78, 1.38], [-0.62, 0.78], [-0.18, 0.66]], 0.78, 0.06),
    cowl: side([[-0.95, 0.5], [-1.5, 0.52], [-1.6, 0.75], [-1.4, 0.98], [-0.95, 0.95]], 0.95, 0.1),
    wing: side([[-0.28, 0], [0.18, 0.04], [0.26, 0.09], [0.18, 0.13], [-0.28, 0.1]], 1.9, 0.03),
    tube: new THREE.CylinderGeometry(0.075, 0.075, 1, 12),
    bend: new THREE.TorusGeometry(0.25, 0.075, 8, 12, Math.PI / 2),
  };
  return kartShapes;
}

// Slick go-kart tyre: smooth rounded profile spun around the axle (x axis), with a rim and hub.
let tyreGeo = null;
const wheelGeo = () => {
  if (!tyreGeo) {
    const prof = [];
    const R = 0.42, r0 = 0.19, hw = 0.2, rr = 0.1;
    prof.push(new THREE.Vector2(r0, -hw));
    for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + (i / 4) * (Math.PI / 2); prof.push(new THREE.Vector2(R - rr + Math.cos(a) * rr, -hw + rr + Math.sin(a) * rr)); }
    for (let i = 0; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2); prof.push(new THREE.Vector2(R - rr + Math.cos(a) * rr, hw - rr + Math.sin(a) * rr)); }
    prof.push(new THREE.Vector2(r0, hw));
    tyreGeo = new THREE.LatheGeometry(prof, 28);
  }
  const parts = [
    { geo: tyreGeo, color: '#1b1b1f', rot: [0, 0, Math.PI / 2] },
    cyl('#c9ced8', [0, 0, 0], [0.4, 0.3, 0.4], [0, 0, Math.PI / 2], 16),
    cyl('#7c828e', [0.16, 0, 0], [0.12, 0.05, 0.12], [0, 0, Math.PI / 2], 10),
  ];
  // spokes
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; parts.push(box('#e4e7ee', [0.155, Math.cos(a) * 0.1, Math.sin(a) * 0.1], [0.03, 0.14, 0.04], [a, 0, 0])); }
  return merge(parts);
};

let shadowTex = null;
function blobShadow() {
  shadowTex = shadowTex || canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(20,10,30,0.55)'); gr.addColorStop(1, 'rgba(20,10,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}

export function buildKart(c, quality = 'medium') {
  const root = new THREE.Group();
  const body = new THREE.Group(); // leans and squashes
  root.add(body);
  const k = c.kart, t = c.trim;
  const K = kartGeos();
  const tube = (color, from, to) => {
    const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], len = Math.hypot(dx, dy, dz);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
    const e = new THREE.Euler().setFromQuaternion(q);
    return { geo: K.tube, color, pos: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], scale: [1, len, 1], rot: [e.x, e.y, e.z] };
  };
  const chrome = '#c4cad6';
  const chassis = merge([
    { geo: K.floor, color: DARK, pos: [0, 0.24, 0] },
    { geo: K.tub, color: k, pos: [0, 0.3, 0] },
    { geo: K.nose, color: k },
    { geo: K.pod, color: t, pos: [-0.8, 0.3, 0.02] },
    { geo: K.pod, color: t, pos: [0.8, 0.3, 0.02] },
    box(DARK, [-0.8, 0.43, 0.46], [0.18, 0.1, 0.04]), box(DARK, [0.8, 0.43, 0.46], [0.18, 0.1, 0.04]),
    // stripe and number plate on the nose
    { geo: K.nose, color: t, scale: [0.22, 1.02, 1.0], pos: [0, 0.005, 0] },
    ball(WHITE, [0, 0.66, 1.3], [0.34, 0.05, 0.3], [-0.23, 0, 0]),
    // bumpers: tubes front and back, nerf bars at the sides
    tube(DARK, [-0.85, 0.36, 1.78], [0.85, 0.36, 1.78]), tube(DARK, [-0.45, 0.36, 1.78], [-0.4, 0.4, 1.45]), tube(DARK, [0.45, 0.36, 1.78], [0.4, 0.4, 1.45]),
    tube(DARK, [-0.9, 0.38, -1.62], [0.9, 0.38, -1.62]), tube(DARK, [-0.5, 0.38, -1.62], [-0.45, 0.42, -1.25]), tube(DARK, [0.5, 0.38, -1.62], [0.45, 0.42, -1.25]),
    tube(DARK, [-1.02, 0.32, 0.4], [-1.02, 0.32, -0.34]), tube(DARK, [1.02, 0.32, 0.4], [1.02, 0.32, -0.34]),
    tube(DARK, [-1.02, 0.32, 0.4], [-0.62, 0.32, 0.5]), tube(DARK, [1.02, 0.32, 0.4], [0.62, 0.32, 0.5]),
    tube(DARK, [-1.02, 0.32, -0.34], [-0.62, 0.32, -0.42]), tube(DARK, [1.02, 0.32, -0.34], [0.62, 0.32, -0.42]),
    // rear axle through both hubs, with bearing hangers down from the frame
    { geo: K.tube, color: '#9aa0ab', pos: [0, 0.46, -0.9], scale: [0.75, 1.62, 0.75], rot: [0, 0, Math.PI / 2] },
    box('#3a3f4a', [-0.45, 0.4, -0.9], [0.1, 0.22, 0.22]), box('#3a3f4a', [0.45, 0.4, -0.9], [0.1, 0.22, 0.22]),
    cyl('#5a606c', [-0.2, 0.46, -0.9], [0.34, 0.05, 0.34], [0, 0, Math.PI / 2], 14),
    // front stub axles and uprights (kingpins)
    { geo: K.tube, color: '#9aa0ab', pos: [-0.67, 0.42, 0.95], scale: [0.7, 0.34, 0.7], rot: [0, 0, Math.PI / 2] },
    { geo: K.tube, color: '#9aa0ab', pos: [0.67, 0.42, 0.95], scale: [0.7, 0.34, 0.7], rot: [0, 0, Math.PI / 2] },
    box('#3a3f4a', [-0.56, 0.42, 0.95], [0.09, 0.3, 0.14]), box('#3a3f4a', [0.56, 0.42, 0.95], [0.09, 0.3, 0.14]),
    tube(DARK, [-0.5, 0.34, 0.95], [-0.25, 0.34, 0.95]), tube(DARK, [0.5, 0.34, 0.95], [0.25, 0.34, 0.95]),
    // seat and engine cover
    { geo: K.seat, color: '#2b2e36' },
    { geo: K.cowl, color: k },
    box('#3a3f4a', [0, 0.72, -1.1], [0.7, 0.3, 0.5]),
    // exhausts
    cyl(chrome, [-0.3, 0.85, -1.5], [0.18, 0.42, 0.18], [Math.PI / 2, 0, 0], 12), cyl(chrome, [0.3, 0.85, -1.5], [0.18, 0.42, 0.18], [Math.PI / 2, 0, 0], 12),
    cyl('#2a2a2e', [-0.3, 0.85, -1.72], [0.12, 0.04, 0.12], [Math.PI / 2, 0, 0], 12), cyl('#2a2a2e', [0.3, 0.85, -1.72], [0.12, 0.04, 0.12], [Math.PI / 2, 0, 0], 12),
    // rear wing on struts with end plates
    tube(DARK, [-0.42, 0.92, -1.25], [-0.5, 1.42, -1.42]), tube(DARK, [0.42, 0.92, -1.25], [0.5, 1.42, -1.42]),
    { geo: K.wing, color: k, pos: [0, 1.42, -1.42], rot: [0, 0, 0] },
    box(t, [-0.96, 1.42, -1.42], [0.05, 0.36, 0.62]), box(t, [0.96, 1.42, -1.42], [0.05, 0.36, 0.62]),
    // steering column and wheel
    cyl(DARK, [0, 1.0, 0.62], [0.06, 0.62, 0.06], [-0.9, 0, 0], 8),
    { geo: geo.torus(), color: DARK, pos: [0, 1.22, 0.42], scale: [0.7, 0.7, 0.7], rot: [-0.9, 0, 0] },
  ]);
  const mat = vtoon();
  const paint = vtoon({ roughness: 0.32, metalness: 0.15 });
  const chassisMesh = new THREE.Mesh(chassis, paint);
  body.add(chassisMesh);

  // driver
  const driver = new THREE.Group();
  driver.position.set(0, 0.9, -0.25);
  body.add(driver);
  const torsoParts = [
    ball(c.fur, [0, 0.35, 0], [1.0, 1.05, 0.85]),
    ball(t, [0, 0.62, 0.05], [0.95, 0.25, 0.85]),
    cyl(c.fur, [-0.4, 0.42, 0.42], [0.2, 0.7, 0.2], [1.0, 0, 0.3], 6),
    cyl(c.fur, [0.4, 0.42, 0.42], [0.2, 0.7, 0.2], [1.0, 0, -0.3], 6),
    ball(c.fur, [-0.32, 0.38, 0.72], [0.24, 0.24, 0.24]),
    ball(c.fur, [0.32, 0.38, 0.72], [0.24, 0.24, 0.24]),
  ];
  // the raccoon gets a striped tail
  if (c.id === 'bandit') for (let i = 0; i < 5; i++) torsoParts.push(cyl(i % 2 ? BLACK : c.fur, [0, 0.25 + i * 0.13, -0.55 - i * 0.13], [0.32, 0.16, 0.32], [0.8, 0, 0], 8));
  const torsoMesh = new THREE.Mesh(merge(torsoParts), mat);
  driver.add(torsoMesh);
  const head = new THREE.Group();
  head.position.set(0, 1.15, 0.05);
  driver.add(head);
  const headMesh = new THREE.Mesh(merge(headParts(c)), mat);
  headMesh.scale.setScalar(0.62);
  head.add(headMesh);

  const outlines = [];

  // wheels
  const wg = wheelGeo();
  const wheelMat = vtoon({ roughness: 0.55 });
  const wheels = [];
  for (const [x, z] of [[-1.0, 0.95], [1.0, 0.95], [-1.04, -0.9], [1.04, -0.9]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, z < 0 ? 0.46 : 0.42, z);
    const w = new THREE.Mesh(wg, wheelMat);
    if (z < 0) w.scale.set(1.45, 1.1, 1.1);
    pivot.add(w);
    root.add(pivot);
    wheels.push({ pivot, mesh: w, front: z > 0 });
  }

  // boost flames
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa21f, transparent: true, opacity: 0.9 });
  const flameInner = new THREE.MeshBasicMaterial({ color: 0xfff27a });
  const flames = [];
  for (const x of [-0.3, 0.3]) {
    const g = new THREE.Group();
    g.position.set(x, 0.85, -1.75);
    const o = new THREE.Mesh(geo.cone(8), flameMat); o.rotation.x = -Math.PI / 2; o.scale.set(0.38, 1.1, 0.38); o.position.z = -0.45;
    const i = new THREE.Mesh(geo.cone(8), flameInner); i.rotation.x = -Math.PI / 2; i.scale.set(0.2, 0.7, 0.2); i.position.z = -0.3;
    g.add(o, i);
    g.visible = false;
    body.add(g);
    flames.push(g);
  }

  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 2), new THREE.MeshStandardMaterial({ color: 0xff7fd0, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, emissive: 0x551040 }));
  shield.position.y = 1.0;
  shield.visible = false;
  root.add(shield);

  const shadow = blobShadow();
  root.add(shadow);

  return { root, body, driver, head, wheels, flames, shield, shadow, outlines, flameMat };
}

// ---- items ----
export function pieMesh() {
  const g = merge([
    cyl('#d99a4a', [0, 0, 0], [1.1, 0.28, 1.1], null, 12),
    cyl('#b8742c', [0, -0.02, 0], [1.16, 0.18, 1.16], null, 12),
    ball('#fffaf0', [0, 0.18, 0], [1.0, 0.32, 1.0]),
    ...[0, 1, 2, 3, 4, 5].map(i => ball('#ffffff', [Math.cos(i) * 0.35, 0.3, Math.sin(i) * 0.35], [0.3, 0.22, 0.3])),
    ball('#e8203a', [0, 0.42, 0], [0.2, 0.2, 0.2]),
  ]);
  return new THREE.Mesh(g, vtoon());
}

export function cushionMesh() {
  const g = merge([
    ball('#ff6fae', [0, 0.25, 0], [1.6, 0.55, 1.6]),
    ball('#ff9cc8', [0, 0.42, 0], [1.0, 0.2, 1.0]),
    cyl('#e0458c', [0, 0.25, 0.9], [0.26, 0.5, 0.26], [Math.PI / 2.4, 0, 0], 8),
    box('#ffffff', [0, 0.55, 0], [0.5, 0.05, 0.16]),
  ]);
  return new THREE.Mesh(g, vtoon());
}

let boxTex = null;
export function itemBoxMaterial() {
  boxTex = boxTex || canvasTex(128, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#ff4fa3'); gr.addColorStop(0.35, '#ffd23f'); gr.addColorStop(0.7, '#3fd2ff'); gr.addColorStop(1, '#8b5bff');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    g.font = 'bold 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#2a1840'; g.strokeText('?', w / 2, h / 2 + 6);
    g.fillStyle = '#ffffff'; g.fillText('?', w / 2, h / 2 + 6);
  });
  return new THREE.MeshBasicMaterial({ map: boxTex, transparent: true, opacity: 0.95 });
}

// Simple standing cow/sheep spectator.
export function critterGeo(furA, furB) {
  return merge([
    ball(furA, [0, 1.0, 0], [1.4, 0.9, 2.0]),
    ball(furA, [0, 1.5, 1.05], [0.75, 0.7, 0.75]),
    ball(furB, [0, 1.38, 1.38], [0.45, 0.32, 0.25]),
    ball(BLACK, [-0.16, 1.65, 1.33], [0.12, 0.14, 0.08]), ball(BLACK, [0.16, 1.65, 1.33], [0.12, 0.14, 0.08]),
    ...[[-0.4, 0.6], [0.4, 0.6], [-0.4, -0.6], [0.4, -0.6]].map(([x, z]) => cyl(furB, [x, 0.35, z], [0.22, 0.7, 0.22], null, 6)),
    ball(furB, [-0.35, 1.2, 0.2], [0.5, 0.4, 0.5]), ball(furB, [0.4, 0.9, -0.5], [0.6, 0.45, 0.6]),
  ]);
}

export { box, ball, sph, cyl, cone, DARK, WHITE, BLACK, shade };
