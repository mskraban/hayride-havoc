// Cheap cartoon particles: one instanced mesh per shape, puffs grow then shrink.
import * as THREE from 'three';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3(), COL = new THREE.Color();

export class Particles {
  constructor(parent, geometry, material, max) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, COL.set('#fff'));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    parent.add(this.mesh);
    this.d = new Float32Array(max * 13);
    this.n = 0;
  }
  spawn(x, y, z, vx, vy, vz, life, size, color, grav = 0, drag = 1.5) {
    if (this.n >= this.max) return;
    const i = this.n++, o = i * 13, d = this.d;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    d[o + 6] = life; d[o + 7] = life; d[o + 8] = size; d[o + 9] = grav; d[o + 10] = drag;
    d[o + 11] = Math.random() * 6; d[o + 12] = (Math.random() - 0.5) * 8;
    this.mesh.setColorAt(i, COL.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    const d = this.d;
    for (let i = 0; i < this.n; i++) {
      const o = i * 13;
      d[o + 6] -= dt;
      if (d[o + 6] <= 0) {
        // swap with last
        const last = (this.n - 1) * 13;
        for (let k = 0; k < 13; k++) d[o + k] = d[last + k];
        this.mesh.getColorAt(this.n - 1, COL); this.mesh.setColorAt(i, COL);
        this.n--; i--;
        continue;
      }
      const drag = Math.exp(-d[o + 10] * dt);
      d[o + 3] *= drag; d[o + 5] *= drag; d[o + 4] = d[o + 4] * drag - d[o + 9] * dt;
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      d[o + 11] += d[o + 12] * dt;
      const t = 1 - d[o + 6] / d[o + 7];
      const sc = d[o + 8] * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85 * 0.95);
      E.set(d[o + 11], d[o + 11] * 0.7, 0); Q.setFromEuler(E);
      S.setScalar(Math.max(0.001, sc)); P.set(d[o], d[o + 1], d[o + 2]);
      M4.compose(P, Q, S);
      this.mesh.setMatrixAt(i, M4);
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; }
}

export class FX {
  constructor(parent, quality) {
    const mul = quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1;
    this.mul = mul;
    this.puffs = new Particles(parent, new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.floor(900 * mul));
    this.sparks = new Particles(parent, new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.floor(700 * mul));
    this.bits = new Particles(parent, new THREE.BoxGeometry(0.5, 0.08, 0.32), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), Math.floor(500 * mul));
  }
  chance(p) { return Math.random() < p * this.mul; }
  puff(x, y, z, color, n = 1, spread = 1, up = 1.5, size = 1, life = 0.7) {
    for (let i = 0; i < n; i++) {
      if (!this.chance(1)) continue;
      this.puffs.spawn(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * 3 * spread, up + Math.random() * up, (Math.random() - 0.5) * 3 * spread,
        life * (0.7 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), color, -0.5, 2.2);
    }
  }
  spark(x, y, z, color, n = 1, power = 4) {
    for (let i = 0; i < n; i++) {
      if (!this.chance(1)) continue;
      this.sparks.spawn(x, y, z, (Math.random() - 0.5) * power * 2, Math.random() * power * 1.3, (Math.random() - 0.5) * power * 2,
        0.35 + Math.random() * 0.3, 0.8 + Math.random() * 0.8, color, 14, 1.2);
    }
  }
  burst(x, y, z, colors, n = 20, power = 8, size = 1.4, grav = 12) {
    for (let i = 0; i < n; i++) {
      const c = colors[i % colors.length];
      this.bits.spawn(x, y, z, (Math.random() - 0.5) * power * 2, Math.random() * power * 1.4, (Math.random() - 0.5) * power * 2,
        0.8 + Math.random() * 0.8, size * (0.6 + Math.random() * 0.8), c, grav, 0.8);
    }
  }
  update(dt) { this.puffs.update(dt); this.sparks.update(dt); this.bits.update(dt); }
  clear() { this.puffs.clear(); this.sparks.clear(); this.bits.clear(); }
}
