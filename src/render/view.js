// Draws a race. Reads the simulation state; never changes it.
import * as THREE from 'three';
import { getTrack, queryTrack, groundAt } from '../sim/track.js';
import { trackById } from '../sim/tracks.js';
import { charById } from '../sim/characters.js';
import { pointAt, hillAt } from '../sim/path.js';
import { buildWorld } from './world.js';
import { buildKart, pieMesh, cushionMesh } from './models.js';
import { FX } from './fx.js';

// sky particles (snow, embers, dust): a band this wide, from this far to this far above the camera
const AMB_W = 260, AMB_LO = 14, AMB_HI = 60;
// a soft round dot, so the specks aren't hard squares
let dotTex = null;
function dotTexture() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  dotTex = new THREE.CanvasTexture(c); dotTex.colorSpace = THREE.SRGBColorSpace;
  return dotTex;
}

const DRIFT_COL = ['#fff6d6', '#45c2ff', '#ff9a1f', '#d45cff'];
const DUST = { farm: '#c9a46a', snow: '#ffffff', beach: '#e8d8aa', egypt: '#e0c08a', swamp: '#6a5a3a', city: '#a8aab0' };
const FALL = { snow: ['#ffffff', '#bfe8ff'], farm: ['#6e4a28', '#a07040', '#5a8a3a'], beach: ['#ffffff', '#8fd8f0', '#1f8fba'], egypt: ['#ffffff', '#8fd8f0', '#2f9aa8'], swamp: ['#5a6a32', '#8a9a6a', '#3a4a22'], city: ['#ffffff', '#8fc0e0', '#2a5a7a'] };
const lerp = (a, b, t) => a + (b - a) * t;
const angLerp = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

export class View {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2200);
    this.scene = null;
    this.trackId = null;
    this.karts = [];
    this.time = 0;
    this.shake = 0;
    this.cam = { yaw: 0, pos: new THREE.Vector3(), vy: 0, fov: 62, init: false };
    this.mode = 'menu';
    this.playerIdx = 0;
    this.pies = new Map();
    this.cushions = new Map();
    this.prev = [];
    this.onPlayerHit = null;
    this.applyQuality();
  }

  applyQuality() {
    const q = this.settings.quality;
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 1) * 0.85 : q === 'medium' ? Math.min(dpr, 1.5) : Math.min(dpr, 2));
    const sh = q !== 'low';
    if (this.renderer.shadowMap.enabled !== sh) {
      this.renderer.shadowMap.enabled = sh;
      if (this.sun) this.sun.castShadow = sh && this.builtQuality !== 'low';
      this.scene?.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    }
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Build the world for a track and karts for a race (or the menu showroom).
  load(trackId, kartChars, quality) {
    if (this.scene && this.trackId === trackId && this.builtQuality === quality) {
      this.setKarts(kartChars);
      return;
    }
    if (this.scene) this.dispose();
    this.trackId = trackId;
    this.builtQuality = quality;
    const T = getTrack(trackById(trackId));
    this.T = T;
    const scene = new THREE.Scene();
    this.scene = scene;
    this.world = buildWorld(T, quality);
    scene.add(this.world.group);
    const th = this.world.theme;
    scene.fog = new THREE.Fog(th.fog, th.fogNear, th.fogFar);
    scene.add(new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiI));
    const sun = new THREE.DirectionalLight(th.sun, th.sunI);
    sun.position.set(62, 72, 44);
    if (quality !== 'low') {
      sun.castShadow = true;
      const hi = quality === 'high';
      sun.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
      const r = hi ? 55 : 42;
      const c = sun.shadow.camera; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 10; c.far = 320;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.04;
      sun.shadow.radius = 3;
    }
    scene.add(sun, sun.target);
    this.sun = sun;
    this.fx = new FX(scene, quality);
    this.ambient = this.makeAmbient(T.def.theme, quality);
    this.setKarts(kartChars);
  }

  makeAmbient(theme, quality) {
    if (quality === 'low' || theme !== 'snow') return null;
    const n = quality === 'high' ? 1400 : 700;
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3);
    // a wide band high above the track, so the specks read as sky, not as clutter around the karts
    for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * AMB_W; p[i * 3 + 1] = AMB_LO + Math.random() * (AMB_HI - AMB_LO); p[i * 3 + 2] = (Math.random() - 0.5) * AMB_W; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color: theme === 'snow' ? 0xffffff : 0xe8c090, size: theme === 'snow' ? 0.8 : 0.45, map: dotTexture(), transparent: true, opacity: 0.9, depthWrite: false });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    this.scene.add(pts);
    return { pts, theme, speed: theme === 'snow' ? -4 : 0.4 };
  }

  setKarts(chars) {
    for (const k of this.karts) this.scene.remove(k.m.root);
    this.karts = chars.map(id => {
      const m = buildKart(charById(id), this.builtQuality);
      if (this.builtQuality !== 'low') { m.root.traverse(o => { if (o.isMesh && o !== m.shadow && o !== m.shield) o.castShadow = true; }); m.shadow.material.opacity = 0.45; }
      this.scene.add(m.root);
      return { m, char: id, sq: 0, sqV: 0, spinVis: 0, driftVis: 0, hop: 0, lean: 0, pitch: 0, headV: 0, head: 0, wheel: 0, hidden: 0 };
    });
    for (const p of this.pies.values()) this.scene.remove(p);
    for (const c of this.cushions.values()) this.scene.remove(c);
    this.pies.clear(); this.cushions.clear();
    this.fx.clear();
    this.prev = [];
    this.cam.init = false;
  }

  // Name tags over other players' karts in online races.
  setNames(names) {
    this.karts.forEach((v, i) => {
      if (v.tag) { v.m.root.remove(v.tag); v.tag.material.map.dispose(); v.tag.material.dispose(); v.tag = null; }
      const name = names[i];
      if (!name) return;
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(10,14,20,.75)'; g.beginPath(); g.roundRect(8, 8, 240, 48, 12); g.fill();
      g.font = '32px "Russo One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffc21a';
      g.fillText(name, 128, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
      sp.scale.set(3.2, 0.8, 1); sp.position.y = 3.4; sp.renderOrder = 5;
      v.m.root.add(sp); v.tag = sp;
    });
  }

  dispose() {
    this.scene.traverse(o => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose?.();
    });
    this.renderer.renderLists.dispose();
    this.scene = null;
  }

  // Online: the race state jumped to the host's version. Keep karts where they were drawn
  // and let the difference fade out quickly, so corrections glide instead of popping.
  correct(oldR, newR) {
    for (let i = 0; i < newR.karts.length; i++) {
      const a = oldR?.karts[i], b = newR.karts[i], v = this.karts[i];
      if (!a || !v) continue;
      const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
      if (dx * dx + dy * dy + dz * dz > 64) { v.offX = v.offY = v.offZ = 0; continue; } // big jump (respawn): snap
      v.offX = (v.offX || 0) + dx; v.offY = (v.offY || 0) + dy; v.offZ = (v.offZ || 0) + dz;
      v.offYaw = (v.offYaw || 0) + Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw));
    }
  }

  // Remember where karts were before the next simulation step (for smooth motion).
  beforeStep(R) {
    for (let i = 0; i < R.karts.length; i++) {
      const k = R.karts[i];
      const p = this.prev[i] || (this.prev[i] = {});
      p.x = k.x; p.y = k.y; p.z = k.z; p.yaw = k.yaw;
    }
  }

  event(e, R) {
    const v = this.karts[e.k];
    const k = R && e.k !== undefined ? R.karts[e.k] : null;
    const isP = e.k === this.playerIdx;
    const fx = this.fx;
    switch (e.t) {
      case 'land': if (v) { v.sqV -= 5 + e.power * 7; fx.puff(k.x, k.y + 0.2, k.z, DUST[this.T.def.theme], 6, 2, 1.2, 1.2); if (isP) this.shake = Math.max(this.shake, 0.25 * e.power); } break;
      case 'hop': if (v) { v.hop = 1; v.sqV += 3; } break;
      case 'miniTurbo': if (v) { v.sqV -= 3; fx.spark(k.x, k.y + 0.5, k.z, DRIFT_COL[e.lvl], 16, 6); } break;
      case 'hit':
        if (v) { v.sqV -= 6; if (isP) { this.shake = 0.6; this.onPlayerHit?.(e.kind); } }
        if (e.kind === 'pie') fx.burst(k.x, k.y + 1.2, k.z, ['#ffffff', '#fffaf0', '#ffe9b0'], 26, 7, 1.3);
        break;
      case 'whoopee': fx.puff(e.x, k.y + 0.3, e.z, '#b6e36a', 14, 2.5, 2, 1.6, 1.1); fx.burst(e.x, k.y + 0.4, e.z, ['#ff6fae', '#ff9cc8'], 14, 6, 1); break;
      case 'splatWall': fx.burst(e.x, e.y, e.z, ['#ffffff', '#ffe9b0', '#d99a4a'], 18, 5, 1.2); break;
      case 'pop': fx.burst(e.x, e.y + 0.5, e.z, ['#ff6fae', '#ffffff'], 14, 5, 1); break;
      case 'shieldPop': if (k) fx.burst(k.x, k.y + 1, k.z, ['#ff7fd0', '#ffffff', '#ffc2ea'], 24, 8, 1.2); break;
      case 'box': if (k) fx.spark(k.x, k.y + 1.2, k.z, ['#ff4fa3', '#ffd23f', '#3fd2ff', '#8b5bff'][e.i % 4], 14, 6); break;
      case 'wall': if (k) { fx.spark(e.x, k.y + 0.5, e.z, '#ffe27a', 8, 5); if (v) v.sqV -= 2 * e.power; if (isP) this.shake = Math.max(this.shake, 0.3 * e.power); } break;
      case 'bump': fx.spark(e.x, (R.karts[e.k].y + 0.7), e.z, '#ffffff', 6, 4); if (v) v.sqV -= 2.5 * e.power; if (isP || e.k2 === this.playerIdx) this.shake = Math.max(this.shake, 0.25 * e.power); break;
      case 'fall': fx.burst(e.x, (k?.y || 0) + 0.5, e.z, FALL[this.T.def.theme] || FALL.farm, 30, 9, 1.4); break;
      case 'pepper': case 'pad': case 'startBoost': case 'trickBoost': if (v) v.sqV -= 2; if (isP) this.shake = Math.max(this.shake, 0.15); break;
      case 'trick': if (v) v.trick = 1; break;
      case 'finish': if (k) fx.burst(k.x, k.y + 2, k.z, ['#ff4fa3', '#ffd23f', '#3fd2ff', '#8b5bff', '#6fd34a'], 50, 10, 1.4, 6); break;
    }
  }

  update(R, alpha, dt) {
    this.time += dt;
    const T = this.T;
    const theme = T.def.theme;
    // karts
    for (let i = 0; i < this.karts.length; i++) {
      const v = this.karts[i], m = v.m;
      const k = R ? R.karts[i] : null;
      if (!k) continue;
      const pr = this.prev[i] || k;
      let x = lerp(pr.x, k.x, alpha), y = lerp(pr.y, k.y, alpha), z = lerp(pr.z, k.z, alpha);
      let yaw = angLerp(pr.yaw, k.yaw, alpha);
      if (v.offX || v.offY || v.offZ || v.offYaw) {
        const f = Math.exp(-dt * 12);
        v.offX *= f; v.offY *= f; v.offZ *= f; v.offYaw *= f;
        x += v.offX; y += v.offY; z += v.offZ; yaw += v.offYaw;
      }
      const speed = Math.hypot(k.vx, k.vz);
      // spring squash
      v.sqV += (-v.sq * 90 - v.sqV * 9) * dt;
      v.sq += v.sqV * dt;
      v.sq = Math.max(-0.35, Math.min(0.35, v.sq));
      v.hop = Math.max(0, v.hop - dt * 4);
      v.driftVis = lerp(v.driftVis, k.drift * 0.42, 1 - Math.exp(-dt * 8));
      if (k.spin > 0) v.spinVis += dt * 15; else { const tgt = Math.round(v.spinVis / (Math.PI * 2)) * Math.PI * 2; v.spinVis = lerp(v.spinVis, tgt, 1 - Math.exp(-dt * 10)); }
      if (v.trick > 0) v.trick = Math.max(0, v.trick - dt * 2.2);
      const leanT = -k.steer * Math.min(1, speed / 20) * 0.1 - k.drift * 0.1;
      v.lean = lerp(v.lean, leanT, 1 - Math.exp(-dt * 10));
      v.pitch = lerp(v.pitch, k.grounded ? -Math.atan(k.slope || 0) : Math.max(-0.35, Math.min(0.35, -k.vy * 0.03)), 1 - Math.exp(-dt * 6));
      v.headV += (-v.head * 60 - v.headV * 5) * dt + (k.grounded ? 0 : 0) - v.sqV * dt * 2;
      v.head += v.headV * dt;

      const hopY = Math.sin(v.hop * Math.PI) * 0.6;
      const hidden = k.respawn > 0 && k.respawn < 1.25;
      m.root.visible = !hidden && !(k.invuln > 0 && k.spin <= 0 && Math.floor(this.time * 14) % 2 === 0 && k.respawn <= 0 && k.invuln < 1.6);
      m.root.position.set(x, y + hopY, z);
      m.root.rotation.set(0, yaw + v.driftVis + v.spinVis, 0);
      m.body.rotation.set(v.pitch + (v.trick > 0 ? (1 - v.trick) * Math.PI * 2 : 0), 0, v.lean);
      m.body.scale.set(1 + v.sq * 0.6, 1 - v.sq, 1 + v.sq * 0.4);
      m.driver.rotation.z = -v.lean * 1.5 + Math.sin(this.time * 9 + i) * 0.02 * Math.min(1, speed / 10);
      m.head.position.y = 1.15 + v.head * 0.25;
      m.head.rotation.set(v.head * 0.6, -k.steer * 0.25, Math.sin(this.time * 3 + i * 2) * 0.05);
      v.wheel += (speed / 0.42) * dt * Math.sign(k.vx * Math.sin(k.yaw) + k.vz * Math.cos(k.yaw) || 1);
      for (const w of m.wheels) {
        w.mesh.rotation.x = v.wheel;
        if (w.front) w.pivot.rotation.y = -k.steer * 0.45;
      }
      const boosting = k.boost > 0;
      for (const f of m.flames) {
        f.visible = boosting;
        if (boosting) { const s = 0.8 + Math.random() * 0.5 + (k.boostPow - 1); f.scale.set(s, s, s * (1 + k.boostPow * 0.3)); }
      }
      m.flameMat.color.set(k.boostPow > 1.25 ? 0xff3a1a : 0xffa21f);
      m.shield.visible = k.shield > 0;
      if (k.shield > 0) { const s = 1 + Math.sin(this.time * 8) * 0.05; m.shield.scale.set(s, 1 / s, s); m.shield.material.opacity = k.shield < 2 ? 0.15 + 0.2 * (Math.sin(this.time * 20) > 0) : 0.32; }
      // ground shadow
      let gy = y;
      if (!k.grounded) { const q = queryTrack(T, x, z); gy = groundAt(T, q); }
      m.shadow.position.y = gy - y - hopY + 0.12;
      const hs = Math.max(0.3, 1 - (y - gy) * 0.12);
      m.shadow.scale.set(hs, hs, 1);
      m.shadow.visible = y - gy < 12;

      // particles from the wheels
      if (!hidden && R.phase !== 'countdown') {
        const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
        const rx = -fz, rz = fx;
        const rearX = x - fx * 1.2, rearZ = z - fz * 1.2;
        if (k.drift && k.grounded) {
          const col = DRIFT_COL[k.dlvl];
          for (const sd of [-1, 1]) {
            const wx = rearX + rx * sd * 1.0, wz = rearZ + rz * sd * 1.0;
            if (k.dlvl > 0) this.fx.spark(wx, y + 0.2, wz, col, 1, 3 + k.dlvl);
            if (this.fx.chance(0.35)) this.fx.puff(wx, y + 0.2, wz, theme === 'snow' ? '#ffffff' : '#e8e4f0', 1, 0.5, 0.8, 0.9, 0.5);
          }
        }
        if (k.offroad && speed > 6 && this.fx.chance(0.6)) this.fx.puff(rearX, y + 0.3, rearZ, DUST[theme], 1, 1.2, 1.4, 1.1, 0.7);
        if (boosting && this.fx.chance(0.7)) this.fx.puff(x - fx * 2.4, y + 0.85, z - fz * 2.4, Math.random() < 0.5 ? '#ffd23f' : '#ff7a1a', 1, 0.3, 0.6, 0.7, 0.35);
        if (k.spin > 0 && this.fx.chance(0.5)) this.fx.spark(x, y + 1.8, z, '#ffe27a', 1, 2);
      }
    }

    // pies and cushions
    if (R) {
      this.syncMap(this.pies, R.projectiles, pieMesh, (m, p) => {
        m.position.set(p.x, p.y + Math.sin(p.age * 12) * 0.15, p.z);
        m.rotation.set(0.3, p.age * 14, 0.2);
        if (this.fx.chance(0.3)) this.fx.puff(p.x, p.y, p.z, '#ffffff', 1, 0.3, 0.2, 0.5, 0.3);
      });
      this.syncMap(this.cushions, R.hazards, cushionMesh, (m, h) => {
        const s = 1 + Math.sin(this.time * 6 + h.id) * 0.08;
        m.position.set(h.x, h.y + 0.05, h.z);
        m.scale.set(s, 2 - s, s);
        m.rotation.y = h.id;
      });
      // item boxes
      const bm = this.world.boxMesh, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), Sv = new THREE.Vector3(), P = new THREE.Vector3();
      T.boxes.forEach((b, i) => {
        const tleft = R.boxes[i];
        let sc = 1;
        if (tleft > 0) sc = tleft > 0.6 ? 0.001 : Math.min(1, (0.6 - tleft) / 0.6) * 1.1;
        E.set(this.time * 0.9 + i, this.time * 1.3 + i, 0); Q.setFromEuler(E);
        Sv.setScalar(sc); P.set(b.x, b.y + Math.sin(this.time * 2 + i) * 0.25, b.z);
        M4.compose(P, Q, Sv); bm.setMatrixAt(i, M4);
      });
      bm.instanceMatrix.needsUpdate = true;
    }

    // world animation
    const A = this.world.anim;
    for (const mat of A.lava) mat.color.setHSL(0.05 + Math.sin(this.time * 2) * 0.012, 1, 0.55 + Math.sin(this.time * 3.1) * 0.06);
    for (const t of A.pads) t.offset.y = -this.time * 1.6;
    for (const s of A.spin) s.m.rotation[s.axis] += s.speed * dt;
    for (const f of A.float) { f.m.position.set(f.x + Math.sin(this.time * 0.05 + f.ph) * f.drift, f.y + Math.sin(this.time * 0.4 + f.ph) * f.amp, f.z + Math.cos(this.time * 0.04 + f.ph) * f.drift); }
    for (const mv of A.movers) {
      const n = mv.n, base = mv.ph + this.time * mv.speed;
      for (let j = 0; j < mv.objs.length; j++) {
        let d = (base - j * mv.gap) % n; if (d < 0) d += n;
        const i = Math.floor(d), t = d - i, i2 = (i + 1) % n, i3 = (i + 3) % n, o = mv.objs[j];
        o.position.set(lerp(mv.x[i], mv.x[i2], t), lerp(mv.y[i], mv.y[i2], t), lerp(mv.z[i], mv.z[i2], t));
        o.rotation.y = Math.atan2(mv.x[i3] - mv.x[i], mv.z[i3] - mv.z[i]);
        if (mv.bank) o.rotation.z = mv.bank;
      }
    }
    for (const c of A.cheer) c.m.position.y = c.y + Math.max(0, Math.sin(this.time * 7 + c.ph)) * 0.18;
    for (const b of A.bob) { b.m.position.y = b.y + Math.sin(this.time * 1.3 + b.ph) * 0.25; b.m.rotation.z = Math.sin(this.time * 1.1 + b.ph) * 0.06; }
    for (const s of A.smoke) if (s.small) {
      if (s.follow) { s.x = s.follow.position.x; s.y = s.follow.position.y + (s.up || 3); s.z = s.follow.position.z; }
      if (this.fx.chance(s.follow ? 0.2 : 0.06)) this.fx.puffs.spawn(s.x, s.y, s.z, (Math.random() - 0.5) * 0.6, 2 + Math.random(), (Math.random() - 0.5) * 0.6, 4, 1.6 + Math.random() * 1.4, s.color || '#c8ccd4', -0.1, 0.25);
    }
    else if (this.fx.chance(0.25)) this.fx.puffs.spawn(s.x + (Math.random() - 0.5) * 20, s.y, s.z + (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 3, 6 + Math.random() * 4, (Math.random() - 0.5) * 3, 5, 14 + Math.random() * 10, Math.random() < 0.3 ? '#5a4a50' : '#3a3036', -0.4, 0.2);
    this.fx.update(dt);
    this.updateCamera(R, dt, alpha);
    if (this.ambient) {
      const a = this.ambient, p = a.pts.geometry.attributes.position.array, c = this.camera.position;
      // points live in world space: drift them, wrap the band around the camera sideways, keep it above the camera
      const span = AMB_HI - AMB_LO;
      for (let i = 0; i < p.length; i += 3) {
        p[i + 1] += a.speed * dt; p[i] += Math.sin(this.time + i) * dt * 0.6;
        p[i] -= Math.round((p[i] - c.x) / AMB_W) * AMB_W;
        p[i + 2] -= Math.round((p[i + 2] - c.z) / AMB_W) * AMB_W;
        p[i + 1] -= Math.floor((p[i + 1] - c.y - AMB_LO) / span) * span;
      }
      a.pts.geometry.attributes.position.needsUpdate = true;
    }
    if (this.sun && this.sun.castShadow) {
      const t = this.camTarget || this.camera.position;
      // keep the shadow area centred a bit ahead of the camera, snapped to shadow-map texels so edges don't crawl
      const cam = this.camera.position;
      const ax = t.x + (t.x - cam.x) * 1.5, az = t.z + (t.z - cam.z) * 1.5;
      const snap = (this.sun.shadow.camera.right * 2) / this.sun.shadow.mapSize.x;
      const sx = Math.round(ax / snap) * snap, sz = Math.round(az / snap) * snap;
      this.sun.target.position.set(sx, t.y, sz);
      this.sun.position.set(sx + 62, t.y + 72, sz + 44);
    }
    this.renderer.render(this.scene, this.camera);
  }

  syncMap(map, list, make, apply) {
    const seen = new Set();
    for (const item of list) {
      seen.add(item.id);
      let m = map.get(item.id);
      if (!m) { m = make(); this.scene.add(m); map.set(item.id, m); }
      apply(m, item);
    }
    for (const [id, m] of map) if (!seen.has(id)) { this.scene.remove(m); map.delete(id); }
  }

  updateCamera(R, dt, alpha) {
    const cam = this.camera, C = this.cam;
    const k = R?.karts[this.playerIdx];
    const v = this.karts[this.playerIdx];
    if (!k || !v) return;
    const pos = v.m.root.position;
    const speed = Math.hypot(k.vx, k.vz);
    const aspect = cam.aspect;
    // close and low behind the kart; speed only widens the view a little so the kart stays big on screen
    let baseFov = 62;
    if (aspect < 1.2) baseFov = Math.min(96, (2 * Math.atan(Math.tan((58 * Math.PI) / 360) / aspect) * 180) / Math.PI * 0.82 + 10);
    let fovT = baseFov + Math.min(6, speed * 0.15) + (k.boost > 0 ? 5 : 0);
    let yawT = k.yaw + v.driftVis * 0.45;
    let dist = 5.6 + Math.min(0.6, speed * 0.015), height = 2.35;
    if (this.mode === 'menu') {
      yawT = k.yaw + Math.PI * 0.85 + Math.sin(this.time * 0.25) * 0.7;
      dist = aspect < 1 ? 9.5 : 7.5; height = aspect < 1 ? 3.4 : 2.6; fovT = baseFov - 8;
    } else if (R.phase === 'countdown') {
      const t = Math.min(1, Math.max(0, (4.2 - R.countdown) / 2.6));
      const e = 1 - Math.pow(1 - t, 3);
      yawT = k.yaw + Math.PI * (1 - e);
      dist = lerp(8, 5.6, e); height = lerp(2.0, 2.35, e);
    } else if (k.finished) {
      yawT = k.yaw + Math.PI * 0.75 + this.time * 0.25;
      dist = 9; height = 3.4;
    }
    if (!C.init || this.mode === 'menu' || (R.phase === 'countdown' && R.countdown > 4.1)) { C.yaw = yawT; C.init = true; C.snap = true; }
    C.yaw = angLerp(C.yaw, yawT, 1 - Math.exp(-dt * (this.mode === 'menu' || R.phase === 'countdown' ? 6 : 4.5)));
    const tx = pos.x - Math.sin(C.yaw) * dist, tz = pos.z - Math.cos(C.yaw) * dist;
    const ground = this.world.height(tx, tz);
    const ty = Math.max(pos.y + height, ground + 1.4);
    if (C.snap) { C.pos.set(tx, ty, tz); C.snap = false; }
    C.pos.x = lerp(C.pos.x, tx, 1 - Math.exp(-dt * 14));
    C.pos.z = lerp(C.pos.z, tz, 1 - Math.exp(-dt * 14));
    // bouncy vertical follow
    C.vy += ((ty - C.pos.y) * 70 - C.vy * 12) * dt;
    C.pos.y += C.vy * dt;
    cam.position.copy(C.pos);
    if (this.shake > 0 && this.settings.shake !== false) {
      const s = this.shake * 0.6;
      cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s;
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const look = this.camTarget || (this.camTarget = new THREE.Vector3());
    look.set(pos.x + Math.sin(k.yaw) * 5, pos.y + 1.15, pos.z + Math.cos(k.yaw) * 5);
    if (this.mode === 'menu') look.set(pos.x, pos.y + (aspect < 1 ? -1.6 : 1.1), pos.z);
    else if (R.phase === 'countdown') { const t = Math.min(1, Math.max(0, (4.2 - R.countdown) / 2.6)); look.set(pos.x + Math.sin(k.yaw) * 4 * t, pos.y + 1.3, pos.z + Math.cos(k.yaw) * 4 * t); }
    cam.lookAt(look);
    C.fov = lerp(C.fov, fovT, 1 - Math.exp(-dt * 4));
    if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
  }
}
