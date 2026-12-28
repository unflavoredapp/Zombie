// The people of the city (Microsoft Rocketbox, MIT: folk/CREDITS.md), as folk/*.bin has them: one skeleton of 43 bones for all, so that any of them can
// make any of the moves in moves.bin. A body here is worked out in its own space, bone after bone: a move, faded over the one before; then what the
// arms are really doing (they reach: a wheel, a window, a pistol held in both hands), where the head looks, a jaw that talks, a blow.
import * as THREE from 'three';
import { thing } from './fleet.js';
import g34 from '../render/models/weapons/packed/g34.js';
export const STEEL = new THREE.MeshLambertMaterial({ vertexColors: true });

const FILES = import.meta.glob('./folk/*.bin', { query: '?url', import: 'default', eager: true });
const url = (k) => FILES[`./folk/${k}.bin`];
export const CIVIL = Object.keys(FILES).map((f) => f.slice(7, -4)).filter((k) => !/^(moves|officer|medical)/.test(k));
const WOMEN = CIVIL.filter((k) => k.includes('female')), MEN = CIVIL.filter((k) => !k.includes('female'));
// who somebody is: their number and nothing else says so
export const faceOf = (kind, seed, f) => {
  if (kind === 0) return f ? 'officer_f' : ['officer_m', 'officer_m2'][seed % 2];
  if (kind === 2) return f ? 'medical_female_03' : 'medical_male_02';
  if (seed >= 100000) return CIVIL[(seed - 100000) % CIVIL.length]; // (taken over off the pavement: their own face)
  const l = f ? WOMEN : MEN;
  return l[(Math.imul(seed, 2654435761) >>> 8) % l.length];
};

const FPS = 15;
let moves = null, B = {}, NB = 0, par = null;
const head = (b) => {
  const n = new DataView(b).getUint32(0, true);
  return [JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), 4 + n];
};
const getMoves = (() => {
  let p = null;
  return () => (p ||= fetch(url('moves')).then((r) => r.arrayBuffer()).then((b) => {
    const [H, at] = head(b);
    NB = H.bones.length;
    par = H.par;
    H.bones.forEach((n, i) => (B[n] = i));
    for (const [k, c] of Object.entries(H.clips)) H.clips[k] = { n: c[1], r: new Int16Array(b.slice(at + c[0], at + c[0] + c[1] * 6)), q: new Int16Array(b.slice(at + c[0] + c[1] * 6, at + c[0] + c[1] * 6 + c[1] * NB * 8)), v: c[3] || 0 };
    moves = H.clips;
  }));
})();
const got = {};
const getPerson = (key) => (got[key] ||= Promise.all([fetch(url(key)).then((r) => r.arrayBuffer()), getMoves()]).then(async ([b]) => {
  const [H, at0] = head(b), n = H.n;
  let at = at0;
  const P0 = new Int16Array(b, at, n * 4), P = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = P0[i * 4 + k] / 8000;
  at += n * 8;
  const attr = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(new Int8Array(b, at, n * 4), 4, true) };
  attr.uv = new THREE.BufferAttribute(new Uint16Array(b, at + n * 4, n * 2), 2, true);
  attr.skinIndex = new THREE.BufferAttribute(new Uint8Array(b, at + n * 8, n * 4), 4);
  attr.skinWeight = new THREE.BufferAttribute(new Uint8Array(b, at + n * 12, n * 4), 4, true);
  // (normals of three, as the shaders want them)
  const N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) N[i * 3 + k] = attr.normal.array[i * 4 + k] / 127;
  attr.normal = new THREE.BufferAttribute(N, 3);
  at += n * 16;
  const lod = H.lod.map((l) => {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(attr)) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, at, l), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
    at += l * 2;
    return g;
  });
  at = b.byteLength - H.tex;
  const t = new THREE.Texture(await createImageBitmap(new Blob([new Uint8Array(b, at, H.tex)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  const mat = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.45 }), bind = H.bind.map((m) => new THREE.Matrix4().set(...m, 0, 0, 0, 1)), local = new Float32Array(NB * 3), v = new THREE.Vector3();
  for (let i = 0; i < NB; i++) {
    if (par[i] >= 0) v.setFromMatrixPosition(bind[i]).applyMatrix4(bind[par[i]].clone().invert());
    else v.setFromMatrixPosition(bind[i]);
    v.toArray(local, i * 3);
  }
  // the way each hand's palm looks, in the hand's own axes (the arms are out to the sides, palms down)
  const palm = ['L Hand', 'R Hand'].map((k) => new THREE.Vector3(0, -1, 0).applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(bind[B[k]]).invert()));
  const headInv = new THREE.Quaternion().setFromRotationMatrix(bind[B.Head]).invert();
  return { headInv, key, lod, mat, tex: t, inv: bind.map((m) => m.clone().invert()), local, palm, hip: local[1] };
}));

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _m = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
const dark = new THREE.MeshLambertMaterial({ color: 0x17181a }), white = new THREE.MeshLambertMaterial({ color: 0xe9ecef });
// what is held, in the hand's axes: x along the fingers
export const pistol = (() => {
  let g = null;
  return () => {
    if (g) return g;
    // (the G34 of client/models/guns: its barrel along x here, the grip in the palm)
    const pos = [], col = [], nor = [], raw = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer, tone = { G: 0.055, P: 0.03, S: 0.3, F: 0.7, L: 0.1 };
    for (const [, cell, , p, i] of g34.far) {
      const q = new Int16Array(raw(p)), k = new Uint16Array(raw(i)), t = tone[cell] ?? 0.05;
      for (const n of k) pos.push(-q[n * 3 + 2] / 4e4, q[n * 3 + 1] / 4e4 + 0.008, q[n * 3] / 4e4), col.push(t, t * (cell === 'F' ? 0.2 : 1), t * (cell === 'F' ? 0.1 : 1.04));
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    void nor;
    return g;
  };
})();
const PAD = new THREE.BoxGeometry(0.16, 0.012, 0.11), CARD = new THREE.BoxGeometry(0.086, 0.002, 0.054);

export class Body {
  constructor(scene, key) {
    this.key = key;
    this.object = new THREE.Group();
    this.object.name = 'folk';
    this.scene = scene;
    scene.add(this.object);
    this.ready = false;
    this.move = '';
    this.t = Math.random() * 6;
    this.fade = 1;
    this.reach = [0, 0]; // how far each arm is where it reaches, 0..1
    this.goal = [new THREE.Vector3(), new THREE.Vector3()];
    this.jaw = 0;
    this.look = [0, 0];
    this.fell = 0;
    this.kick = 0;
    this.blow = new THREE.Vector2();
    getPerson(key).then((K) => {
      if (this.dead) return;
      this.K = K;
      this.bones = Array.from({ length: NB }, () => new THREE.Bone());
      const sk = (this.sk = new THREE.Skeleton(this.bones, K.inv));
      this.mesh = K.lod.map((g, i) => {
        const m = new THREE.SkinnedMesh(g, K.mat);
        m.bindMode = THREE.DetachedBindMode;
        m.bind(sk, new THREE.Matrix4());
        m.frustumCulled = false;
        m.castShadow = !i;
        m.receiveShadow = !i;
        this.object.add(m);
        return m;
      });
      this.gp = new Float32Array(NB * 3);
      this.gq = new Float32Array(NB * 4);
      this.lq = new Float32Array(NB * 4);
      this.oq = new Float32Array(NB * 4);
      this.or = [0, 0, 0];
      this.held = {};
      this.ready = true;
    }, (err) => console.warn('patrol: no', key, err));
  }
  // which move, from now on
  play(name, fade = 0.3, rate = 1) {
    this.rate = rate;
    if (this.move === name || !moves?.[name]) return;
    if (this.ready && this.move) this.oq.set(this.lq), (this.or = [...(this.lr || [0, 0, 0])]), (this.fade = 0), (this.fadeT = fade);
    this.move = name;
    this.t = /walk|run/.test(name) ? 0 : ((this.t * 7.3) % 5);
  }
  hold(what) {
    if (this.holds === what || !this.ready) return;
    this.holds = what;
    for (const m of Object.values(this.held)) m.visible = false;
    if (!what) return;
    if (!this.held[what]) {
      const m = (this.held[what] = new THREE.Mesh(what === 'pistol' ? pistol() : what === 'card' ? CARD : PAD, what === 'pistol' ? STEEL : what === 'pad' ? dark : white));
      m.matrixAutoUpdate = false;
      this.object.add(m);
    }
    this.held[what].visible = true;
  }
  // a thing they have on them (props/), or not
  wear(name, on) {
    const w = (this.worn ||= {});
    if (w[name] === undefined && on && this.ready) {
      w[name] = null;
      thing(name).then((l) => {
        if (!l || this.dead) return;
        const m = (w[name] = new THREE.Mesh(l[0].geometry, l[0].material));
        m.matrixAutoUpdate = false;
        m.castShadow = true;
        this.object.add(m);
      });
    }
    if (w[name]) w[name].visible = on;
  }
  sample(dt) {
    const c = moves[this.move], q = this.lq, K = this.K;
    this.t += dt * (this.rate ?? 1);
    let f = (this.t * FPS) % c.n;
    if (f < 0) f += c.n;
    const i = Math.floor(f), j = (i + 1) % c.n, u = f - i, a = i * NB * 4, b = j * NB * 4;
    for (let k = 0; k < NB; k++) {
      const p = k * 4;
      let x0 = c.q[a + p], y0 = c.q[a + p + 1], z0 = c.q[a + p + 2], w0 = c.q[a + p + 3], x1 = c.q[b + p], y1 = c.q[b + p + 1], z1 = c.q[b + p + 2], w1 = c.q[b + p + 3];
      const s = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0 ? -u : u, v = 1 - u;
      (x0 = x0 * v + x1 * s), (y0 = y0 * v + y1 * s), (z0 = z0 * v + z1 * s), (w0 = w0 * v + w1 * s);
      const n = 1 / Math.hypot(x0, y0, z0, w0);
      (q[p] = x0 * n), (q[p + 1] = y0 * n), (q[p + 2] = z0 * n), (q[p + 3] = w0 * n);
    }
    const sc = K.hip / 0.93, r = (this.lr = [0, 1, 2].map((k) => ((c.r[i * 3 + k] * (1 - u) + c.r[j * 3 + k] * u) / 4000) * sc));
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeT);
      const e = this.fade * this.fade * (3 - 2 * this.fade), o = this.oq;
      for (let k = 0; k < NB; k++) {
        const p = k * 4, s = o[p] * q[p] + o[p + 1] * q[p + 1] + o[p + 2] * q[p + 2] + o[p + 3] * q[p + 3] < 0 ? -1 : 1;
        let n = 0;
        for (let m = 0; m < 4; m++) (q[p + m] = o[p + m] * (1 - e) * s + q[p + m] * e), (n += q[p + m] ** 2);
        n = 1 / Math.sqrt(n);
        for (let m = 0; m < 4; m++) q[p + m] *= n;
      }
      for (let k = 0; k < 3; k++) r[k] = this.or[k] * (1 - e) + r[k] * e;
    }
  }
  // from each bone's own turn to where all of them are
  chain() {
    const { gp, gq, lq, K, lr } = this;
    for (let i = 0; i < NB; i++) {
      const p = par[i];
      _q.fromArray(lq, i * 4);
      if (p < 0) gp.set(lr, i * 3), _q.toArray(gq, i * 4);
      else {
        _r.fromArray(gq, p * 4);
        _a.fromArray(K.local, i * 3).applyQuaternion(_r);
        (gp[i * 3] = gp[p * 3] + _a.x), (gp[i * 3 + 1] = gp[p * 3 + 1] + _a.y), (gp[i * 3 + 2] = gp[p * 3 + 2] + _a.z);
        _r.multiply(_q).toArray(gq, i * 4);
      }
    }
  }
  // a bone and all that hangs on it, turned by q about its own joint
  turn(i, q) {
    const { gp, gq } = this;
    _e.fromArray(gp, i * 3);
    const on = this.on || (this.on = new Uint8Array(NB));
    on.fill(0);
    on[i] = 1;
    for (let k = i; k < NB; k++) {
      if (k !== i && !on[par[k]]) continue;
      on[k] = 1;
      _r.fromArray(gq, k * 4).premultiply(q).toArray(gq, k * 4);
      if (k !== i) _a.fromArray(gp, k * 3).sub(_e).applyQuaternion(q).add(_e).toArray(gp, k * 3);
    }
  }
  // the hand on side s (0 left) to (x, y, z) in the body's space; out: which way the elbow goes
  arm(s, x, y, z, w, out = null) {
    if (w < 0.01) return;
    const k = s ? 'R ' : 'L ', U = B[k + 'UpperArm'], F = B[k + 'Forearm'], H = B[k + 'Hand'], { gp } = this, Q = new THREE.Quaternion();
    _b.fromArray(gp, U * 3);
    _c.fromArray(gp, F * 3);
    _d.fromArray(gp, H * 3);
    const T = new THREE.Vector3(x, y, z).lerp(_d.clone(), 1 - w), a = _b.distanceTo(_c), b = _c.distanceTo(_d), dir = T.clone().sub(_b), d = Math.min(a + b - 0.004, Math.max(0.08, dir.length()));
    dir.normalize();
    const along = (a * a + d * d - b * b) / (2 * d), up = Math.sqrt(Math.max(0, a * a - along * along)), pole = (out ? out.clone() : new THREE.Vector3(s ? 0.45 : -0.45, -1, 0.35));
    if (!out || w < 1) pole.lerp(_c.clone().sub(_b).normalize(), out ? 1 - w : 0.25);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const E = _b.clone().addScaledVector(dir, along).addScaledVector(pole, up), W = _b.clone().addScaledVector(dir, d);
    this.turn(U, Q.setFromUnitVectors(_c.clone().sub(_b).normalize(), E.clone().sub(_b).normalize()));
    _c.fromArray(gp, F * 3);
    _d.fromArray(gp, H * 3);
    this.turn(F, Q.setFromUnitVectors(_d.clone().sub(_c).normalize(), W.sub(_c).normalize()));
  }
  // the hand itself: fingers along f, palm looking p
  wrist(s, fx, fy, fz, px, py, pz, w) {
    if (w < 0.01) return;
    const H = B[s ? 'R Hand' : 'L Hand'], x = _a.set(fx, fy, fz).normalize().clone(), p = _b.set(px, py, pz).clone(), own = this.K.palm[s];
    p.addScaledVector(x, -p.dot(x)).normalize();
    const y0 = own.clone().addScaledVector(X, -own.x).normalize(), A = new THREE.Matrix4().makeBasis(X.clone(), y0, X.clone().cross(y0)), C = new THREE.Matrix4().makeBasis(x, p, x.clone().cross(p)), want = new THREE.Quaternion().setFromRotationMatrix(C.multiply(A.transpose())), now = new THREE.Quaternion().fromArray(this.gq, H * 4);
    if (now.dot(want) < 0) want.set(-want.x, -want.y, -want.z, -want.w);
    const to = now.clone().slerp(want, w);
    this.turn(H, to.multiply(now.invert()));
  }
  fist(s, k) {
    // (the fingers closed by k)
    const pre = s ? 'R Finger' : 'L Finger', H = B[s ? 'R Hand' : 'L Hand'], own = this.K.palm[s].clone().applyQuaternion(_q.fromArray(this.gq, H * 4)), x = X.clone().applyQuaternion(_q), ax = x.cross(own).normalize(), Q = new THREE.Quaternion();
    for (let f = 1; f < 5; f++) this.turn(B[pre + f], Q.setFromAxisAngle(ax, 1.05 * k)), this.turn(B[pre + f + '1'], Q.setFromAxisAngle(ax, 1.25 * k));
  }
  bend(name, x, y, z = 0) {
    this.turn(B[name], new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')));
  }
  at(name, v = new THREE.Vector3()) {
    return v.fromArray(this.gp, B[name] * 3);
  }
  put(far, noHead) {
    const { gp, gq, bones } = this;
    for (let i = 0; i < NB; i++) {
      const b = bones[i];
      _q.fromArray(gq, i * 4);
      _a.fromArray(gp, i * 3);
      b.matrixWorld.compose(_a, _q, noHead && (i === B.Head || i === B.MJaw) ? _f.setScalar(0.001) : _f.setScalar(1));
      b.matrixAutoUpdate = false;
    }
    this.sk.update();
    this.mesh[0].visible = !far;
    this.mesh[1].visible = far;
    const M = this.worn?.mask, C = this.worn?.cuffs;
    if (M?.visible) {
      _q.fromArray(gq, B.Head * 4).multiply(this.K.headInv);
      _a.set(0, 0.075, -0.028).applyQuaternion(_q).add(_b.fromArray(gp, B.Head * 3));
      M.matrix.compose(_a, _q.multiply(_r.setFromAxisAngle(UP, Math.PI)), _f.setScalar(1.13));
      M.matrixWorldNeedsUpdate = true;
    }
    if (C?.visible) {
      _a.fromArray(gp, B['L Hand'] * 3);
      _b.fromArray(gp, B['R Hand'] * 3);
      const x = _c.copy(_b).sub(_a).normalize().clone(), z = x.clone().cross(UP).normalize(), y = z.clone().cross(x);
      C.matrix.makeBasis(x, y, z).setPosition(_a.add(_b).multiplyScalar(0.5));
      C.matrixWorldNeedsUpdate = true;
    }
    const m = this.holds && this.held[this.holds];
    if (!m) return;
    // (in the right hand, against the palm: x along the fingers, y up out of the fist)
    const s = this.left ? 0 : 1, H = B[s ? 'R Hand' : 'L Hand'], own = this.K.palm[s];
    _q.fromArray(gq, H * 4);
    const x = X.clone().applyQuaternion(_q), p = own.clone().applyQuaternion(_q), y = x.clone().cross(p).normalize().multiplyScalar(s ? 1 : -1);
    p.copy(x).cross(y);
    _a.fromArray(gp, H * 3).addScaledVector(x, this.holds === 'pistol' ? 0.072 : 0.11).addScaledVector(own.clone().applyQuaternion(_q), this.holds === 'pistol' ? 0.026 : 0.03);
    m.matrix.makeBasis(x, y, p).setPosition(_a);
    m.matrixWorldNeedsUpdate = true;
  }
  // where a shot leaves it, in the world
  muzzle(v = new THREE.Vector3()) {
    if (!this.ready || !this.gp) return v.copy(this.object.position).setY(this.object.position.y + 1.4);
    const H = B['R Hand'];
    return v.fromArray(this.gp, H * 3).add(_a.set(0.26, 0.04, 0).applyQuaternion(_q.fromArray(this.gq, H * 4))).applyMatrix4(this.object.matrixWorld);
  }
  dispose() {
    this.dead = true;
    this.scene.remove(this.object);
    this.sk?.dispose();
  }
}
export const speedOf = (name) => moves?.[name]?.v || 1;
export const warm = (keys) => keys.forEach(getPerson);

// ---- a photograph of somebody, for their licence: once a face
const shots = {};
export async function portrait(renderer, key) {
  if (shots[key]) return shots[key];
  const S = new THREE.Scene(), b = new Body(S, key);
  await getPerson(key);
  await null;
  if (!b.ready) return '';
  S.background = new THREE.Color(0x9db4c8);
  S.add(new THREE.HemisphereLight(0xffffff, 0x9a948c, 3.4));
  const l = new THREE.DirectionalLight(0xffffff, 1.6);
  l.position.set(-1, 2, -3);
  S.add(l);
  b.play('m_idle_neutral_01');
  b.sample(0);
  b.chain();
  b.put(false, false);
  const h = b.at('Head'), cam = new THREE.PerspectiveCamera(20, 0.8, 0.1, 10);
  cam.position.set(h.x, h.y + 0.05, h.z - 1.35);
  cam.lookAt(h.x, h.y + 0.05, h.z);
  const W = 128, T = 160, rt = new THREE.WebGLRenderTarget(W, T, { samples: 4 }), was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, px = new Uint8Array(W * T * 4), c = document.createElement('canvas');
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(rt);
  renderer.render(S, cam);
  renderer.readRenderTargetPixels(rt, 0, 0, W, T, px);
  renderer.setRenderTarget(was);
  renderer.shadowMap.autoUpdate = auto;
  (c.width = W), (c.height = T);
  const x = c.getContext('2d'), im = x.createImageData(W, T);
  for (let y = 0; y < T; y++) im.data.set(px.subarray((T - 1 - y) * W * 4, (T - y) * W * 4), y * W * 4);
  for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
  x.putImageData(im, 0, 0);
  rt.dispose();
  b.dispose();
  return (shots[key] = c.toDataURL('image/jpeg', 0.85));
}
void UP, void _m;
