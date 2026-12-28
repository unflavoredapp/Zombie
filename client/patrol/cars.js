// The cars of Patrol (server/patrol/traffic.js), all of a kind drawn at once: a body in its paint, glass, wheels, its lamps, and on the police's the bar.
// Near by a sedan is the game's own (render/models/props-vehicles.js), with a cabin one can see into; further off, and the other kinds, are
// built here of few faces.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBuilder, makeRng } from '../render/materials.js';
import { sedan, SEDAN_WHEELS, CAR_Z } from '../render/models/props-vehicles.js';
import { wheel } from '../render/models/propkit.js';
import { CAR, PAINT } from '../../shared/patrol/patrol.js';
import { fleet, FLEET, FIT, modelOf } from './fleet.js';

const MAX = 90, NEAR = 62; // m the good model is drawn to
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _c = new THREE.Color();

// a body from the side: [z, y] round it, so wide, drawn in to the top by `tuck`
function side(pts, w, tuck = 0, top = 9) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, steps: 1 }).toNonIndexed();
  g.translate(0, 0, -w / 2);
  g.rotateY(-Math.PI / 2); // (z of the shape along z, the width along x)
  const p = g.attributes.position;
  if (tuck) for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = Math.max(0, Math.min(1, (y - top) / 0.5));
    p.setX(i, p.getX(i) * (1 - tuck * k));
  }
  g.computeVertexNormals();
  return g;
}
const box = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).toNonIndexed().translate(x, y, z);
const tint = (g, c) => {
  const a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) (a[i] = c[0]), (a[i + 1] = c[1]), (a[i + 2] = c[2]);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
};
// front to -z. body: painted; dark: glass, tyres, trim, in their own colours; head, tail: where the lamps are; h: how tall
function shape(type) {
  const GL = [0.018, 0.024, 0.03], BK = [0.02, 0.02, 0.022], GR = [0.2, 0.21, 0.22];
  const wheels = (w, a, b, r = 0.34) => [-1, 1].flatMap((s) => [a, b].map((z) => tint(new THREE.CylinderGeometry(r, r, 0.22, 12).toNonIndexed().rotateZ(Math.PI / 2).translate((s * w) / 2 - s * 0.1, r, z), BK))).concat([-1, 1].flatMap((s) => [a, b].map((z) => tint(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.02, 10).toNonIndexed().rotateZ(Math.PI / 2).translate((s * w) / 2 + s * 0.012, r, z), GR))));
  const car = (L, w, hood, roof, z0, z1, z2, z3, sill = 0.27) => ({
    body: [side([[-L / 2, sill], [L / 2, sill], [L / 2, hood], [z3, hood + 0.05], [z0, hood + 0.03], [-L / 2 + 0.1, hood - 0.1]], w), side([[z1, roof], [z2, roof], [z2 + 0.06, roof - 0.07], [z1 - 0.08, roof - 0.07]], w - 0.3)],
    dark: [tint(side([[z0, hood], [z3, hood], [z2, roof - 0.05], [z1, roof - 0.05]], w - 0.06, 0.16, hood), GL), ...wheels(w, -L * 0.31, L * 0.3), tint(box(w - 0.3, 0.16, 0.04, 0, hood - 0.42, -L / 2 - 0.01), BK), tint(box(w + 0.02, 0.14, 0.1, 0, sill + 0.1, L / 2), BK), tint(box(w + 0.02, 0.14, 0.1, 0, sill + 0.1, -L / 2), BK)],
    L, w, hy: hood - 0.22, ty: hood - 0.18, h: roof,
  });
  const T = CAR;
  if (type === T.SUV) return car(4.7, 1.92, 1.02, 1.74, -1.05, -0.4, 1.95, 2.25, 0.34);
  if (type === T.PICKUP) {
    const c = car(5.1, 1.92, 1.02, 1.72, -1.15, -0.6, 0.55, 0.75, 0.38);
    c.dark.push(tint(box(1.6, 0.03, 1.62, 0, 1.075, 1.68), BK));
    return c;
  }
  if (type === T.VAN) return { body: [side([[-2.55, 0.32], [2.55, 0.32], [2.55, 2.15], [-1.35, 2.15], [-1.95, 1.25], [-2.5, 1.1]], 1.95)], dark: [tint(side([[-1.98, 1.25], [-1.42, 2.08], [-1.32, 2.08], [-1.86, 1.25]], 1.78), GL), tint(box(1.97, 0.55, 0.85, 0, 1.6, -0.95), GL), ...wheels(1.95, -1.65, 1.55, 0.36), tint(box(1.2, 0.5, 0.02, 0, 1.65, 2.55), GL), tint(box(1.98, 0.16, 0.1, 0, 0.42, 2.55), BK), tint(box(1.98, 0.2, 0.1, 0, 0.44, -2.55), BK)], L: 5.1, w: 1.95, hy: 0.86, ty: 1.0, h: 2.15 };
  if (type === T.TRUCK) return { body: [side([[-3.5, 0.5], [-1.75, 0.5], [-1.75, 2.35], [-2.9, 2.35], [-3.42, 1.4], [-3.5, 1.3]], 2.15)], dark: [tint(box(2.3, 2.5, 5.05, 0, 2.05, 0.95), [0.5, 0.5, 0.48]), tint(side([[-3.42, 1.42], [-2.95, 2.26], [-2.85, 2.26], [-3.3, 1.42]], 1.95), GL), tint(box(2.17, 0.6, 0.7, 0, 1.75, -2.35), GL), ...wheels(2.2, -2.6, 2.1, 0.44), tint(box(2.0, 0.22, 6.6, 0, 0.66, 0), BK)], L: 7, w: 2.3, hy: 0.95, ty: 0.75, h: 3.3 };
  if (type === T.AMBULANCE) return { body: [side([[-2.9, 0.4], [-1.05, 0.4], [-1.05, 2.05], [-1.75, 2.05], [-2.25, 1.3], [-2.85, 1.15]], 1.98), box(2.16, 2.05, 3.9, 0, 1.6, 0.93)], dark: [tint(side([[-2.28, 1.3], [-1.8, 1.98], [-1.7, 1.98], [-2.16, 1.3]], 1.8), GL), tint(box(2.0, 0.5, 0.6, 0, 1.6, -1.45), GL), ...wheels(2.05, -1.95, 1.7, 0.38), tint(box(2.18, 0.26, 3.92, 0, 1.25, 0.93), [0.62, 0.05, 0.03]), tint(box(2.02, 0.2, 1.8, 0, 0.98, -1.98), [0.62, 0.05, 0.03]), ...[-1, 1].flatMap((s) => [tint(box(0.02, 0.7, 0.22, s * 1.09, 2.05, 1.2), [0.05, 0.16, 0.5]), tint(box(0.02, 0.22, 0.7, s * 1.09, 2.05, 1.2), [0.05, 0.16, 0.5])])], L: 5.8, w: 2.1, hy: 0.85, ty: 0.9, h: 2.65 };
  if (type === T.COUPE) return car(4.6, 1.8, 0.86, 1.36, -0.85, -0.15, 0.85, 1.6);
  const c = car(4.5, 1.8, 0.9, 1.45, -0.95, -0.3, 1.0, 1.45);
  if (type === T.TAXI) c.dark.push(tint(box(0.6, 0.16, 0.22, 0, 1.55, 0.3), [0.9, 0.78, 0.3]), ...[-1, 1].map((s) => tint(box(0.01, 0.1, 3.6, s * 0.905, 0.66, 0), BK)));
  if (type === T.POLICE) c.dark.push(...[-1, 1].map((s) => tint(box(0.012, 0.58, 2.0, s * 0.905, 0.58, 0.18), [0.62, 0.62, 0.62])), tint(box(1.3, 0.05, 1.1, 0, 1.46, 0.4), [0.62, 0.62, 0.62]), tint(box(1.15, 0.05, 0.3, 0, 1.51, 0.3), BK), tint(box(0.9, 0.34, 0.06, 0, 0.6, -2.32), BK));
  return c;
}
// the good sedan: parts by material, its paint white where it is to be painted
function fine(type) {
  const b = new MeshBuilder(77 + type), r = makeRng(9), police = type === CAR.POLICE;
  b.push([0, 0, 0], [0, 0, 0], [1, 1, CAR_Z]);
  sedan(b, r, { color: police ? [0.02, 0.02, 0.024] : [1, 1, 1], slim: true, dirt: 0.06, cabin: -1, wheels: { fl: 'gone', fr: 'gone', rl: 'gone', rr: 'gone' }, noWheels: true, glass: ['ok', 'ok', 'ok', 'ok', 'gone', 'ok'] });
  for (const [x, z] of SEDAN_WHEELS) b.group({ p: [x, 0.32, z] }, () => wheel(b, 0.32, 0.2));
  const white = [0.7, 0.7, 0.7];
  if (police) {
    for (const sx of [-1, 1]) for (const [za, zb] of [[-0.84, 0.44], [0.48, 1.2]]) b.box('carpaint', 0.008, 0.56, zb - za, { p: [sx * 0.903, 0.6, (za + zb) / 2], c: white });
    b.box('carpaint', 1.48, 0.012, 1.16, { p: [0, 1.471, 0.41], c: white });
    b.box('dark', 1.16, 0.03, 0.26, { p: [0, 1.49, 0.3] });
    for (const sx of [-1, 1]) b.box('dark', 0.06, 0.5, 0.05, { p: [sx * 0.4, 0.56, -2.44] });
    for (const y of [0.42, 0.74]) b.box('dark', 1.0, 0.05, 0.04, { p: [0, y, -2.45] });
  }
  if (type === CAR.TAXI) {
    b.box('paint', 0.6, 0.16, 0.22, { p: [0, 1.55, 0.3], c: [0.9, 0.78, 0.3] });
    for (const sx of [-1, 1]) for (let k = 0; k < 10; k++) b.box('dark', 0.008, 0.07, 0.14, { p: [sx * 0.904, 0.72 + (k % 2) * 0.07, -1.8 + k * 0.4] });
  }
  b.pop();
  return b.build();
}

export class Cars {
  constructor(scene, poolTex) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'cars';
    scene.add(this.group);
    this.kinds = [];
    const paint = new THREE.MeshLambertMaterial({ color: 0xffffff }), dark = new THREE.MeshLambertMaterial({ vertexColors: true });
    const add = (g, mat, n, cast = false) => {
      const m = new THREE.InstancedMesh(g, mat, n);
      m.frustumCulled = false;
      m.castShadow = cast;
      m.count = 0;
      this.group.add(m);
      return m;
    };
    this.add = add;
    for (let t = 0; t < 9; t++) {
      const s = shape(t), strip = (g) => (g.deleteAttribute('uv'), g);
      const K = (this.kinds[t] = { s, body: add(mergeGeometries(s.body.map((g) => strip(g.index ? g.toNonIndexed() : g))), paint, t === CAR.POLICE || t === CAR.AMBULANCE ? 10 : MAX, true), dark: add(mergeGeometries(s.dark), dark, t === CAR.POLICE || t === CAR.AMBULANCE ? 10 : MAX), fine: null });
      void K;
    }
    this.models = {};
    for (const name of FLEET) fleet(name).then((l) => l && !this.gone && (this.models[name] = l.map((g) => Object.assign(add(g.geometry, g.material, /saloon|suv|police|ambulance/.test(name) ? 8 : 60, !g.glass), { paint: g.paint, when: g.when, lod: g.lod, renderOrder: g.glass ? 1 : 0 }))));
    const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
    this.head = add(new THREE.BoxGeometry(0.34, 0.15, 0.05), glow(0xffffff), MAX * 2);
    this.tail = add(new THREE.BoxGeometry(0.34, 0.14, 0.05), glow(0xffffff), MAX * 2);
    this.bar = add(new THREE.BoxGeometry(0.5, 0.11, 0.24), glow(0xffffff), 40);
    const ground = (c, w, l) => add(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -20 }), MAX);
    this.beam = ground(0xffffff, 7, 17);
    this.flash = ground(0xffffff, 26, 26);
    this.beam.renderOrder = this.flash.renderOrder = 3;
  }
  fineOf(t) {
    const base = t === CAR.TAXI ? CAR.TAXI : t === CAR.POLICE ? CAR.POLICE : CAR.SEDAN, K = this.kinds[base];
    if (!K.fine) K.fine = fine(base).map((p) => {
      // (washed: the wrecks' own paint has their rust in it)
      const own = p.name === 'carpaint', m = this.add(p.geometry, own ? (this.clean ||= new THREE.MeshLambertMaterial({ vertexColors: true })) : p.material, 12, own);
      m.paint = own;
      m.receiveShadow = true;
      return m;
    });
    return K;
  }
  // l: { type, tint, x, y, z, yaw, pitch, brake, lit, siren, known, bent }; eye: where it is seen from; dark: 0..1
  draw(l, eye, dark, t) {
    for (const K of this.kinds) (K.body.count = K.dark.count = 0), K.fine?.forEach((m) => (m.count = 0));
    for (const l of Object.values(this.models)) for (const m of l) m.count = 0;
    for (const m of [this.head, this.tail, this.bar, this.beam, this.flash]) m.count = 0;
    const put = (m, mat, r, g, b) => {
      if (m.count >= m.instanceMatrix.count) return;
      m.setMatrixAt(m.count, mat);
      if (r !== undefined) m.setColorAt(m.count, _c.setRGB(r, g, b));
      m.count++;
    };
    for (const c of l) {
      const K0 = this.kinds[c.type], P = c.type === CAR.POLICE ? [0, 0.02, 0.02, 0.024] : c.type === CAR.AMBULANCE ? [0, 0.7, 0.7, 0.68] : PAINT[c.tint], d = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z);
      _q.setFromEuler(_e.set(c.pitch || 0, c.yaw, c.bent ? 0.02 : 0));
      _m.compose(_p.set(c.x, c.y, c.z), _q, _one);
      const own = d > 420 ? '' : modelOf(c, CAR), M = this.models[own];
      const light = M?.some((m) => m.lod) && d > (c.type === CAR.POLICE ? 60 : 42) ? 1 : 0;
      if (M) for (const m of M) if (m.lod !== light) continue;
      else if (m.when && (m.when === 'open') !== !!(c.stopped && c.lit)) continue;
      else m.paint ? put(m, _m, P[1] * 1.45, P[2] * 1.45, P[3] * 1.45) : put(m, _m);
      const good = !M && d < NEAR && (c.type === CAR.SEDAN || c.type === CAR.TAXI || c.type === CAR.POLICE) && !this.plain;
      if (good) {
        const K = this.fineOf(c.type);
        for (const m of K.fine) m.paint && c.type !== CAR.POLICE ? put(m, _m, P[1], P[2], P[3]) : put(m, _m, 1, 1, 1);
      } else if (!M) {
        put(K0.body, _m, P[1], P[2], P[3]);
        put(K0.dark, _m);
      }
      // ---- the lamps
      const s = M ? FIT[own] : K0.s, lamp = (m, x, y, z, r, g, b) => {
        _p.set(x, y, z).applyMatrix4(_m);
        put(m, new THREE.Matrix4().compose(_p, _q, _one), r, g, b);
      }, on = 0.35 + dark * 2.4;
      for (const sx of [-1, 1]) {
        if (M && dark < 0.08 && !c.brake) continue;
        if (!M || dark >= 0.08) lamp(this.head, sx * (s.w / 2 - 0.27), s.hy, -s.L / 2 - (good ? 0.0 : 0.02), on, on * 0.95, on * 0.8);
        const out = c.wrong === 1 && sx < 0, k = out ? 0.02 : c.brake ? 2.6 : 0.12 + dark * 0.55;
        lamp(this.tail, sx * (s.w / 2 - 0.27), s.ty, s.L / 2 - (good ? 0.03 : -0.02), k, k * 0.06, k * 0.03);
      }
      if (dark > 0.05 && d < 260) {
        _p.set(0, 0.06, -s.L / 2 - 7.4).applyMatrix4(_m);
        put(this.beam, new THREE.Matrix4().compose(_p, _q, _one), 0.34 * dark, 0.32 * dark, 0.25 * dark);
      }
      if (c.type === CAR.POLICE || c.type === CAR.AMBULANCE) {
        const a = c.lit ? (t * 3.1) % 1 : 2, A = c.lit && (a < 0.13 || (a > 0.2 && a < 0.33)), B = c.lit && ((a > 0.5 && a < 0.63) || (a > 0.7 && a < 0.83)), y = M ? s.by : c.type === CAR.POLICE ? 1.56 : 2.72, z = M ? s.bz : c.type === CAR.POLICE ? 0.3 : -0.7;
        lamp(this.bar, -0.3, y, z, A ? 6 : 0.12, 0.02, 0.02);
        lamp(this.bar, 0.3, y, z, 0.02, B ? 0.5 : 0.03, B ? 7 : 0.18);
        if ((A || B) && d < 320) {
          _p.set(A ? -2.5 : 2.5, 0.07, 0).applyMatrix4(_m);
          const k = 0.05 + dark * 0.6;
          put(this.flash, new THREE.Matrix4().compose(_p, _q, _one), A ? k : 0, 0, B ? k * 1.3 : 0);
        }
      }
    }
    const done = (m) => {
      m.visible = m.count > 0;
      if (!m.count) return;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    };
    for (const K of this.kinds) done(K.body), done(K.dark), K.fine?.forEach(done);
    for (const l of Object.values(this.models)) l.forEach(done);
    for (const m of [this.head, this.tail, this.bar, this.beam, this.flash]) done(m);
  }
  dispose() {
    this.gone = true;
    this.scene.remove(this.group);
    for (const m of this.group.children) m.dispose?.();
  }
}
