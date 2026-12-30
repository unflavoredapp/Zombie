// Pelican Rock's chests (world.chests; what is in them: server/lockloot.js): a steel-cornered box with a lid that comes up as it is opened, a light
// under the lid while it is shut, the colour of the best thing in it once it is open. All of those near enough to be seen in one draw of the body, one
// of the lids, one of the lights. And over what a chest has thrown out: a disc of light under a gun, and a column of it over a good one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TIERS } from '../../shared/lockdown.js';

const NEAR = 95; // m: as far as they are drawn
const MOST = 160;
const OPEN_S = 0.5, WIDE = 1.64; // s a lid takes, and how far it goes (rad): just past upright, clear of the wall behind it (shared/pelican/chests.js GAP)
const GLOW_S = 7; // s what is in one shines at its brightest; it goes down to a glimmer then, so that one can be told from across a hall that it is empty
const HINGE = [0, 0.45, 0.29];
const BEAMS = 90;

const part = (w, h, d, x, y, z, color, rx = 0) => {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  if (rx) g.rotateX(rx);
  return g.translate(x, y, z);
};
const OLIVE = 0x4d5a37, EDGE = 0x24282b, TRIM = 0x6d747a, INSIDE = 0x121416, LATCH = 0xff8a1f, PALE = 0xc9cfb8;

function bodyGeo() {
  const l = [];
  l.push(part(0.98, 0.05, 0.56, 0, 0.065, 0, INSIDE), part(0.98, 0.37, 0.04, 0, 0.265, -0.275, OLIVE), part(0.98, 0.37, 0.04, 0, 0.265, 0.275, OLIVE), part(0.04, 0.37, 0.56, -0.48, 0.265, 0, OLIVE), part(0.04, 0.37, 0.56, 0.48, 0.265, 0, OLIVE));
  l.push(part(0.9, 0.3, 0.012, 0, 0.27, -0.249, INSIDE), part(0.9, 0.3, 0.012, 0, 0.27, 0.249, INSIDE), part(0.012, 0.3, 0.5, -0.454, 0.27, 0, INSIDE), part(0.012, 0.3, 0.5, 0.454, 0.27, 0, INSIDE)); // (lined)
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) l.push(part(0.09, 0.42, 0.09, x * 0.475, 0.24, z * 0.265, EDGE), part(0.11, 0.05, 0.11, x * 0.475, 0.028, z * 0.265, EDGE), part(0.02, 0.02, 0.105, x * 0.475, 0.4, z * 0.265, TRIM));
    l.push(part(0.06, 0.4, 0.05, x * 0.22, 0.25, -0.285, EDGE), part(0.12, 0.13, 0.035, x * 0.22, 0.365, -0.318, LATCH), part(0.07, 0.03, 0.03, x * 0.22, 0.335, -0.338, EDGE)); // (a strap and a latch)
    l.push(part(0.03, 0.05, 0.26, x * 0.525, 0.29, 0, EDGE), part(0.05, 0.05, 0.04, x * 0.505, 0.29, -0.12, EDGE), part(0.05, 0.05, 0.04, x * 0.505, 0.29, 0.12, EDGE)); // (a handle at each end)
  }
  l.push(part(0.98, 0.045, 0.6, 0, 0.09, 0, EDGE), part(0.22, 0.11, 0.012, 0, 0.23, -0.3, PALE), part(0.16, 0.022, 0.016, 0, 0.25, -0.301, EDGE), part(0.16, 0.022, 0.016, 0, 0.21, -0.301, EDGE)); // (a plate on its front)
  return mergeGeometries(l);
}
// (about its hinge: the back edge, at the top of the body)
function lidGeo() {
  const l = [], z0 = -0.29;
  l.push(part(1.0, 0.1, 0.6, 0, 0.055, z0, OLIVE), part(0.94, 0.055, 0.46, 0, 0.13, z0, OLIVE), part(0.9, 0.02, 0.5, 0, 0.0, z0, INSIDE));
  for (const x of [-1, 1]) l.push(part(0.07, 0.115, 0.62, x * 0.475, 0.055, z0, EDGE), part(0.06, 0.02, 0.63, x * 0.22, 0.11, z0, EDGE), part(0.06, 0.03, 0.47, x * 0.22, 0.155, z0, EDGE), part(0.06, 0.11, 0.02, x * 0.22, 0.055, z0 - 0.31, EDGE));
  l.push(part(1.0, 0.03, 0.02, 0, 0.012, z0 - 0.305, EDGE), part(0.26, 0.012, 0.16, 0, 0.162, z0, PALE));
  return mergeGeometries(l);
}
// (what shines: a line under the lid all the way round, and what comes up out of it when it is open)
const lightGeo = () => mergeGeometries([part(0.86, 0.014, 0.006, 0, 0.452, -0.312, 0xffffff), part(0.006, 0.014, 0.42, -0.503, 0.452, 0, 0xffffff), part(0.006, 0.014, 0.42, 0.503, 0.452, 0, 0xffffff)]);
// (what lights up in an open one: its floor, brightest in the middle, and its sides, less and less towards the rim)
function innerGeo() {
  const pos = [], col = [];
  const quad = (a, b, c, d, va, vb, vc, vd) => {
    for (const [p, v] of [[a, va], [b, vb], [c, vc], [a, va], [c, vc], [d, vd]]) pos.push(...p), col.push(v, v, v);
  };
  const N = 8, M = 5, X = 0.44, Z = 0.24, y = 0.118, lit = (i, j) => 0.16 + 0.84 * Math.max(0, 1 - Math.hypot((i / N - 0.5) * 2, (j / M - 0.5) * 2) ** 1.3 * 0.9);
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const x0 = -X + (2 * X * i) / N, x1 = -X + (2 * X * (i + 1)) / N, z0 = -Z + (2 * Z * j) / M, z1 = -Z + (2 * Z * (j + 1)) / M;
    quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], lit(i, j + 1), lit(i + 1, j + 1), lit(i + 1, j), lit(i, j));
  }
  const H = 0.43, lo = 0.42, hi = 0.03;
  quad([-X, y, -Z], [X, y, -Z], [X, H, -Z], [-X, H, -Z], lo, lo, hi, hi), quad([X, y, Z], [-X, y, Z], [-X, H, Z], [X, H, Z], lo, lo, hi, hi);
  quad([-X, y, Z], [-X, y, -Z], [-X, H, -Z], [-X, H, Z], lo, lo, hi, hi), quad([X, y, -Z], [X, y, Z], [X, H, Z], [X, H, -Z], lo, lo, hi, hi);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)), g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  return g;
}

function fade(w, h, paint) {
  const cv = document.createElement('canvas');
  cv.width = w, cv.height = h;
  paint(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowMat = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });

export class Chests {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'chests';
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), shine = new THREE.MeshBasicMaterial({ toneMapped: false }), glows = new THREE.MeshBasicMaterial({ toneMapped: false, vertexColors: true, side: THREE.DoubleSide });
    const many = (geo, m, n, cast = false) => {
      const o = new THREE.InstancedMesh(geo, m, n);
      o.frustumCulled = false;
      o.castShadow = cast;
      o.receiveShadow = cast;
      o.count = 0;
      this.group.add(o);
      return o;
    };
    this.body = many(bodyGeo(), mat, MOST, true);
    this.lid = many(lidGeo(), mat, MOST, true);
    this.line = many(lightGeo(), shine, MOST);
    this.inner = many(innerGeo(), glows, MOST);
    const disc = fade(64, 64, (c, w) => {
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.62)'), g.addColorStop(0.55, 'rgba(255,255,255,0.2)'), g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g, c.fillRect(0, 0, w, w);
    });
    const beam = fade(32, 128, (c, w, h) => {
      const img = c.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = Math.abs(x - w / 2 + 0.5) / (w / 2), v = y / h, k = (y * w + x) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
        img.data[k + 3] = 255 * Math.pow(1 - u, 2.2) * Math.pow(v, 1.6) * 0.8;
      }
      c.putImageData(img, 0, 0);
    });
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), up = mergeGeometries([new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2).translate(0, 0.5, 0)]);
    this.disc = many(flat, glowMat(disc), BEAMS);
    this.beam = many(up, glowMat(beam), BEAMS);
    this.disc.renderOrder = this.beam.renderOrder = 5;
    this.m = new THREE.Matrix4(), this.h = new THREE.Matrix4(), this.c = new THREE.Color(), this.p = new THREE.Vector3(), this.q = new THREE.Quaternion(), this.s = new THREE.Vector3(1, 1, 1), this.y = new THREE.Vector3(0, 1, 0);
    this.list = [];
  }
  setWorld(world) {
    this.world = world;
    this.open = new Map(); // which, when (s on the game's clock), how good
    this.list = [];
    this.at = null;
    this.group.visible = !!world?.chests;
    if (!world?.chests) return void this.group.removeFromParent();
    if (this.group.parent !== this.scene) this.scene.add(this.group);
    this.hinged = world.chests.map((c) => new THREE.Matrix4().compose(new THREE.Vector3(c.x, c.y, c.z), new THREE.Quaternion().setFromAxisAngle(this.y, c.ry), this.s));
  }
  // a bit each: open already as we come, or all of them shut again
  all(bits) {
    this.open?.clear();
    this.world?.chests?.forEach((c, i) => bits[i >> 3] & (1 << (i & 7)) && this.open.set(i, { t: -99, tier: -1 }));
    this.at = null;
  }
  opened(i, tier, t) {
    this.open?.set(i, { t, tier });
    this.at = null;
  }
  isOpen(i) {
    return !!this.open?.has(i);
  }
  // whoever is thrown out of one just now: { x, y, z } of its mouth, or null
  mouthBy(x, z, y, t) {
    for (const [i, o] of this.open || []) {
      if (t - o.t > 0.9) continue;
      const c = this.world.chests[i];
      if (Math.hypot(c.x - x, c.z - z) < 2.2 && Math.abs(c.y - y) < 1.2) return { x: c.x, y: c.y + 0.45, z: c.z };
    }
    return null;
  }
  // eye: the camera; guns: what lies about with a light on it, [{ x, y, z, tier, k (0..1: how much of it is there) }]
  update(eye, t, guns) {
    if (!this.group.visible) return;
    const W = this.world.chests, near = this.at && Math.hypot(this.at.x - eye.x, this.at.z - eye.z) < 5;
    if (!near) {
      this.at = { x: eye.x, z: eye.z };
      const l = [];
      for (const c of W) {
        const d = Math.hypot(c.x - eye.x, c.z - eye.z) + Math.abs(c.y - eye.y) * 1.5;
        if (d < NEAR) l.push([d, c.i]);
      }
      this.list = l.sort((a, b) => a[0] - b[0]).slice(0, MOST).map((o) => o[1]);
      this.moved = true;
    }
    let turning = false, inner = 0;
    for (const i of this.list) if (t - (this.open.get(i)?.t ?? -99) < GLOW_S + 1.6) turning = true;
    if (this.moved || turning) {
      this.moved = turning;
      const pulse = 1;
      this.list.forEach((i, k) => {
        const o = this.open.get(i), M = this.hinged[i], u = o ? Math.min(1, Math.max(0, (t - o.t) / OPEN_S)) : 0;
        // (past where it stops, and back)
        const a = u >= 1 ? WIDE : WIDE * (1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2));
        this.body.setMatrixAt(k, M);
        this.h.makeRotationX(o ? a : 0).setPosition(...HINGE);
        this.lid.setMatrixAt(k, this.m.multiplyMatrices(M, this.h));
        this.line.setMatrixAt(k, M);
        this.line.setColorAt(k, o ? this.c.setRGB(0.03, 0.03, 0.03) : this.c.setRGB(1.25 * pulse, 0.86 * pulse, 0.36 * pulse));
        if (!o) return;
        this.inner.setMatrixAt(inner, M);
        this.inner.setColorAt(inner++, this.c.set(o.tier < 0 ? 0x2a2c2e : TIERS[o.tier].hex).multiplyScalar(o.tier < 0 ? 1 : 0.16 + 1.1 * Math.min(1, Math.max(0, (GLOW_S + 1.5 - (t - o.t)) / 1.5))));
      });
      for (const m of [this.body, this.lid, this.line]) (m.count = this.list.length), (m.instanceMatrix.needsUpdate = true);
      this.inner.count = inner;
      this.inner.instanceMatrix.needsUpdate = true;
      for (const m of [this.line, this.inner]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    let n = 0, b = 0;
    for (const g of guns) {
      if (n >= BEAMS) break;
      const T = TIERS[g.tier] || TIERS[0], k = g.k * (0.86 + 0.14 * Math.sin(t * 2.4 + g.x));
      this.m.makeScale(1.25, 1, 1.25).setPosition(g.x, g.y + 0.025, g.z);
      this.disc.setMatrixAt(n, this.m);
      this.disc.setColorAt(n++, this.c.set(T.hex).multiplyScalar(k * (g.tier ? 1 : 0.5)));
      if (!g.tier) continue;
      const h = [0, 1.1, 1.7, 2.8][g.tier];
      this.m.makeScale(0.3 + g.tier * 0.05, h * g.k, 0.3 + g.tier * 0.05).setPosition(g.x, g.y + 0.02, g.z);
      this.beam.setMatrixAt(b, this.m);
      this.beam.setColorAt(b++, this.c.set(T.hex).multiplyScalar(k));
    }
    this.disc.count = n;
    this.beam.count = b;
    for (const m of [this.disc, this.beam]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
