// What a gun in the player's own hands gives off as it fires: the burst at its muzzle and the spent case it throws out.
//
// The burst rides on the gun (a child of the weapon's root, at the muzzle, down the bore), so it stays on the muzzle while
// the recoil lifts it, and the gun itself hides what is behind it. It is made of a jet down the bore (three crossed
// cards), a ragged ball of flame facing the eye, a soft glow round them, sparks, and a wisp of smoke that hangs after.
// Every gun has its own shape (the `flash` of its file's vm): a pistol's small ball, the four or five petals an M4's
// birdcage cuts it into, the long tongue of a magnum, a shotgun's wide bloom. No two shots are the same: size, turn and
// frame are drawn anew each time. Opacity goes by comfort.flash (Settings > Accessibility: Reduce flashes).
import * as THREE from 'three';
import { getTexture } from '../textures.js';
import { comfort } from '../comfort.js';
import { getViewWeaponMaterial } from './skinning.js';
import { PartSet, finishParts, cylZ, M } from './weapons/parts.js';
import { shotgunShell } from './weapons/shotgun.js';

// len / wide: the jet (m); ball: the ball across (m); petals: how much of the jet the brake throws out sideways;
// time: how long it burns (s); smoke, sparks: how many
const KINDS = {
  pistol: { len: 0.13, wide: 0.06, ball: 0.1, petals: 0, time: 0.05, smoke: 2, sparks: 3 },
  smg: { len: 0.165, wide: 0.083, ball: 0.15, petals: 0, time: 0.045, smoke: 1, sparks: 2 },
  magnum: { len: 0.24, wide: 0.11, ball: 0.17, petals: 0.5, time: 0.065, smoke: 3, sparks: 6 },
  ak: { len: 0.312, wide: 0.13, ball: 0.221, petals: 0.7, time: 0.05, smoke: 2, sparks: 4 },
  birdcage: { len: 0.21, wide: 0.112, ball: 0.182, petals: 1.15, time: 0.045, smoke: 1, sparks: 3 },
  rifle: { len: 0.459, wide: 0.162, ball: 0.23, petals: 0, time: 0.065, smoke: 3, sparks: 4 },
  shotgun: { len: 0.464, wide: 0.275, ball: 0.348, petals: 0, time: 0.075, smoke: 4, sparks: 10 },
  cannon: { len: 0.5, wide: 0.24, ball: 0.34, petals: 1.3, time: 0.085, smoke: 5, sparks: 10 },
};
const SMOKES = 8, SPARKS = 10, CASES = 12;
const rnd = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

let caseGeo = null; // the spent cases, by kind
function caseGeometries() {
  if (caseGeo) return caseGeo;
  const P = new PartSet(true, true);
  const BRASS = { ...M.brass, color: [1.9, 1.35, 0.55] }; // (new brass, bright: it is in the air for half a second)
  cylZ(P.get('pistol'), 0, 0, 0.0095, -0.0095, 0.0049, { ...BRASS, rs: 8 });
  cylZ(P.get('magnum'), 0, 0, 0.0165, -0.0165, 0.0068, { ...BRASS, rs: 8 });
  cylZ(P.get('rifle'), 0, 0, 0.0195, -0.012, 0.0055, { ...BRASS, rs: 8 });
  cylZ(P.get('rifle'), 0, 0, -0.012, -0.0195, 0.0055, { ...BRASS, r1: 0.0036, rs: 8 });
  shotgunShell(P.get('shell'), 0, 0.0095, 0.0105);
  const parts = finishParts(P);
  caseGeo = {};
  for (const k in parts) caseGeo[k] = parts[k].geometry;
  return caseGeo;
}

function tex(name) {
  try {
    return getTexture(name);
  } catch {
    return null; // (no canvas: the tests in Node)
  }
}

export class MuzzleFlash {
  /** gun: what the burst rides on (weapon space); view: where smoke and cases drift (view space) */
  constructor(gun, view) {
    const add = (map) => ({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.root = new THREE.Group();
    this.root.visible = false;
    gun.add(this.root);
    this.jetMat = new THREE.MeshBasicMaterial(add(tex('fx_plume')));
    this.petalMat = new THREE.MeshBasicMaterial(add(tex('fx_plume')));
    // a card a metre long down -Z and a metre across, its root at the muzzle
    const card = new THREE.PlaneGeometry(1, 1);
    card.rotateY(Math.PI / 2); // (its u runs down -Z)
    card.translate(0, 0, -0.5);
    this.jets = [];
    for (let i = 0; i < 3; i++) this.jets.push(this._card(card, this.jetMat));
    this.petals = [];
    for (let i = 0; i < 5; i++) this.petals.push(this._card(card, this.petalMat));
    this.ball = new THREE.Sprite(new THREE.SpriteMaterial(add(tex('fx_muzzle'))));
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ ...add(tex('fx_glow')), color: 0xff9a40, depthTest: false }));
    this.root.add(this.glow, this.ball);
    // sparks: short streaks thrown ahead
    this.sparkPos = new Float32Array(SPARKS * 6);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparkMat = new THREE.LineBasicMaterial({ color: 0xffc070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.sparkMesh = new THREE.LineSegments(sg, this.sparkMat);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.visible = false;
    view.add(this.sparkMesh);
    this.sparks = Array.from({ length: SPARKS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.sparkN = 0;
    this.sparkT = 0;
    this.smokes = Array.from({ length: SMOKES }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('fx_smoke'), color: 0x8a8780, transparent: true, depthWrite: false, fog: false }));
      s.visible = false;
      view.add(s);
      return { s, v: new THREE.Vector3(), t: 0, life: 1, size: 0.1, a: 0 };
    });
    this.nextSmoke = 0;
    this.cases = [];
    this.nextCase = 0;
    this.view = view;
    this.t = 0;
    this.k = KINDS.pistol;
  }

  _card(geo, mat) {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    this.root.add(m);
    return m;
  }

  /** A shot: kind of KINDS, at the muzzle (weapon space); hushed: through a silencer. pos, quat: the gun in the view. */
  fire(kind, muzzle, pos, quat, hushed = false) {
    const k = (this.k = KINDS[kind] || KINDS.pistol);
    const s = (hushed ? 0.3 : 1) * rnd(0.82, 1.2);
    this.root.position.copy(muzzle);
    this.root.rotation.set(0, 0, Math.random() * Math.PI);
    this.root.visible = true;
    this.t = k.time;
    this.bright = comfort.flash * (hushed ? 0.4 : 1);
    const len = k.len * s * rnd(0.8, 1.25);
    this.jets.forEach((j, i) => {
      j.rotation.set(0, 0, (i * Math.PI) / 3 + rnd(-0.2, 0.2));
      j.scale.set(1, k.wide * s * rnd(0.85, 1.2) * (i % 2 ? -1 : 1), len * rnd(0.8, 1.1));
    });
    const n = this.petals.length;
    this.petals.forEach((p, i) => {
      p.visible = k.petals > 0;
      // thrown out to the side, well forward
      p.rotation.set(0, 0, 0);
      p.quaternion.setFromAxisAngle(_v.set(0, 0, 1), (i / n) * Math.PI * 2 + rnd(-0.15, 0.15)).multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), rnd(0.75, 1.0)));
      p.scale.set(1, k.wide * 0.6 * s, k.len * 0.62 * k.petals * s * rnd(0.7, 1.15));
    });
    this.ball.scale.setScalar(k.ball * s * rnd(0.85, 1.15));
    this.ball.position.set(0, 0, -k.ball * 0.12);
    this.ball.material.rotation = Math.random() * 6.283;
    this.glow.scale.setScalar(k.ball * 3.6 * s);
    this._light(1);
    // the muzzle in the view, for what leaves the gun
    const at = this._at || (this._at = new THREE.Vector3());
    at.copy(muzzle).applyQuaternion(quat).add(pos);
    const fwd = this._fwd || (this._fwd = new THREE.Vector3());
    fwd.set(0, 0, -1).applyQuaternion(quat);
    this.sparkN = hushed ? 0 : k.sparks;
    this.sparkT = 0.1;
    for (let i = 0; i < this.sparkN; i++) {
      const p = this.sparks[i];
      p.p.copy(at);
      p.v.copy(fwd).multiplyScalar(rnd(2.5, 6));
      p.v.x += rnd(-1, 1);
      p.v.y += rnd(-0.8, 1.1);
    }
    for (let i = 0; i < k.smoke; i++) {
      const m = this.smokes[this.nextSmoke++ % SMOKES];
      m.s.position.copy(at).addScaledVector(fwd, rnd(0, k.len * 0.5));
      m.v.copy(fwd).multiplyScalar(rnd(0.12, 0.5));
      m.v.y += rnd(0.05, 0.14);
      m.v.x += rnd(-0.05, 0.05);
      m.t = 0;
      m.life = rnd(0.35, 0.75);
      m.size = k.ball * rnd(0.35, 0.6);
      m.a = rnd(0.1, 0.2) * (hushed ? 1.3 : 1);
      m.s.material.rotation = Math.random() * 6.283;
      m.s.visible = true;
    }
  }

  /** A spent case, thrown from the port (weapon space): kind of caseGeometries. */
  eject(kind, port, pos, quat) {
    const geo = caseGeometries()[kind];
    let c = this.cases[this.nextCase % CASES];
    if (!c) {
      c = { m: new THREE.Mesh(geo, getViewWeaponMaterial()), v: new THREE.Vector3(), w: new THREE.Vector3(), t: 9 };
      c.m.frustumCulled = false;
      this.view.add(c.m);
      this.cases.push(c);
    }
    this.nextCase++;
    c.m.geometry = geo;
    c.m.position.copy(port).applyQuaternion(quat).add(pos);
    c.m.quaternion.copy(quat);
    // up, a little out to the right and well forward, so that it turns over in front of the eye before it falls
    c.v.set(rnd(0.22, 0.5), rnd(0.95, 1.35), rnd(-0.95, -0.45)).applyQuaternion(quat);
    c.w.set(rnd(-16, 16), rnd(10, 22), rnd(-16, 16));
    c.t = 0;
    c.m.visible = true;
  }

  _light(f) {
    const b = this.bright * f;
    this.jetMat.opacity = b;
    this.petalMat.opacity = b * 0.85;
    this.ball.material.opacity = b;
    this.glow.material.opacity = b * 0.34;
  }

  /** Put out at once (another item in the hands). */
  clear() {
    this.t = this.sparkT = 0;
    this.root.visible = this.sparkMesh.visible = false;
    for (const m of this.smokes) m.s.visible = false;
    for (const c of this.cases) c.m.visible = false;
  }

  update(dt) {
    if (this.root.visible) {
      this.t -= dt;
      if (this.t <= 0) this.root.visible = false;
      else {
        // full, then gone quickly: the jet shoots out as it thins
        const f = this.t / this.k.time;
        this._light(f * (2 - f));
        const g = 1 + dt * 5;
        for (const j of this.jets) j.scale.z *= g;
      }
    }
    this.sparkMesh.visible = this.sparkT > 0 && this.sparkN > 0;
    if (this.sparkMesh.visible) {
      this.sparkT -= dt;
      this.sparkMat.opacity = comfort.flash * Math.max(0, Math.min(1, this.sparkT / 0.06));
      for (let i = 0; i < SPARKS; i++) {
        const p = this.sparks[i], o = i * 6;
        if (i >= this.sparkN) {
          this.sparkPos.fill(0, o, o + 6);
          continue;
        }
        p.p.addScaledVector(p.v, dt);
        p.v.y -= dt * 6;
        this.sparkPos.set([p.p.x, p.p.y, p.p.z, p.p.x - p.v.x * 0.012, p.p.y - p.v.y * 0.012, p.p.z - p.v.z * 0.012], o);
      }
      this.sparkMesh.geometry.attributes.position.needsUpdate = true;
    }
    for (const m of this.smokes) {
      if (!m.s.visible) continue;
      m.t += dt;
      const f = m.t / m.life;
      if (f >= 1) {
        m.s.visible = false;
        continue;
      }
      m.v.multiplyScalar(Math.exp(-dt * 3));
      m.v.y += dt * 0.12;
      m.s.position.addScaledVector(m.v, dt);
      m.s.scale.setScalar(m.size * (1 + f * 2.4));
      m.s.material.opacity = m.a * Math.min(1, f * 8) * (1 - f);
    }
    for (const c of this.cases) {
      if (!c.m.visible) continue;
      c.t += dt;
      if (c.t > 0.85) {
        c.m.visible = false;
        continue;
      }
      c.v.y -= dt * 5.5;
      c.m.position.addScaledVector(c.v, dt);
      c.m.quaternion.multiply(_q.setFromAxisAngle(_v.copy(c.w).normalize(), c.w.length() * dt));
    }
  }
}
