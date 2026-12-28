// The gun on show in the loadout (loadout.js): the same model our own hands hold (weapons.js gunOnShow), with its sight, silencer, camo and
// rounds on it, turning a little, and by hand when it is dragged. A small renderer of its own, made the first time the loadout is opened.
import * as THREE from 'three';
import { gunOnShow } from '../render/models/weapons.js';
import { LENSES } from '../../shared/defs.js';
import { partIn } from '../../shared/attach.js';
import { fitView, loose, dotAt, TORCH } from '../render/models/fittings.js';
import { camoTime } from '../render/models/camo.js';

const REST = { yaw: 0.32, pitch: 0.12 };
const _b = new THREE.Box3(), _p = new THREE.Box3();
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// a cone of light out of the torch's glass, gone at its far end
function beamGeo() {
  const g = new THREE.CylinderGeometry(0.012, 0.13, 0.5, 40, 12, true).rotateX(Math.PI / 2).translate(0, 0, -0.25 - 0.042), P = g.attributes.position, c = [];
  for (let i = 0; i < P.count; i++) {
    const k = 0.2 * Math.max(0, 1 + (P.getZ(i) + 0.042) / 0.5) ** 2;
    c.push(k, k, k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}

export class GunStage {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ld-gl';
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.35;
    r.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xdfe8f4, 0x4a4238, 2));
    for (const [c, k, x, y, z] of [[0xfff2e0, 3, 3, 4, -1.5], [0xa8c4ff, 1.8, -2, 2.5, 3], [0xffffff, 1, 3, -0.6, 1.5]]) {
      const l = new THREE.DirectionalLight(c, k);
      l.position.set(x, y, z);
      this.scene.add(l);
    }
    this.turn = new THREE.Group();
    this.scene.add(this.turn);
    this.camera = new THREE.PerspectiveCamera(22, 2, 0.05, 20);
    this.guns = new Map(); // item -> { v, box }
    Object.assign(this, { yaw: REST.yaw, pitch: REST.pitch, near: 1, t: 0, idle: 9, key: '', cur: null, dist: 0 });
    let from = null;
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      from = [e.clientX, e.clientY];
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!from) return;
      this.yaw += (e.clientX - from[0]) * 0.009;
      this.pitch = Math.max(-0.9, Math.min(0.9, this.pitch + (e.clientY - from[1]) * 0.006));
      from = [e.clientX, e.clientY];
      this.idle = 0;
    });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => (from = null));
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.near = Math.max(0.45, Math.min(1.25, this.near * (e.deltaY > 0 ? 1.1 : 0.9)));
      this.idle = 0;
    }, { passive: false });
  }

  // an attachment by itself, as a picture (made once)
  thumb(slot, k = 0) {
    const what = slot + k;
    this.thumbs ||= {};
    if (this.thumbs[what]) return this.thumbs[what];
    const g = loose(slot, k), on = this.turn.visible, r = this.renderer, c = this.camera;
    this.turn.visible = false;
    g.rotation.set(0.28, slot === 'optic' ? 2.45 : 0.75, 0, 'XYZ');
    this.scene.add(g);
    g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    r.setSize(150, 90, false);
    c.aspect = 150 / 90;
    c.updateProjectionMatrix();
    const tan = Math.tan((c.fov * Math.PI) / 360);
    c.position.set(mid.x, mid.y, mid.z + size.z / 2 + Math.max((size.y * 0.56) / tan, (size.x * 0.56) / (tan * c.aspect)));
    c.lookAt(mid);
    r.render(this.scene, c);
    this.thumbs[what] = this.canvas.toDataURL('image/png');
    this.scene.remove(g);
    this.turn.visible = on;
    return this.thumbs[what];
  }

  // where on the picture its sight, muzzle and magazine are, px
  spots(w, h) {
    const v = this.cur;
    if (!v) return null;
    const at = (p) => {
      _v.copy(p).add(v.root.position).applyMatrix4(this.turn.matrixWorld).project(this.camera);
      return [(_v.x * 0.5 + 0.5) * w, (0.5 - _v.y * 0.5) * h];
    };
    const low = this.low;
    const mz = v.meta.muzzle || _w.set(0, 0, low.z);
    return { muzzle: at(mz), optic: at(_w.set(0, this.top, dotAt(v.itemId) ?? -0.04)), grip: at(_w.set(0, mz.y - 0.02, Math.max(mz.z + 0.08, (v.meta.leftHand?.z ?? -0.2) - 0.09))), light: at(_w.set(mz.x - 0.024, mz.y, mz.z + 0.12)), mag: at(low) };
  }

  // what is on show: the gun, FIT bits | CAN, its paint and its rounds
  // (lamp: the light's { lens, paint }, items)
  set(item, fit, skin, round, lamp) {
    const key = [item, fit, skin, round, lamp?.lens, lamp?.paint].join();
    if (key === this.key) return;
    this.land(1);
    const before = this.cur?.itemId === item ? this.fit : fit;
    this.fit = fit;
    this.key = key;
    let v = this.guns.get(item);
    if (!v) {
      v = gunOnShow(item);
      this.guns.set(item, v);
      this.turn.add(v.root);
    }
    if (this.cur && this.cur !== v) {
      this.cur.root.visible = false;
      Object.assign(this, REST, { near: 1, dist: 0 });
    }
    this.cur = v;
    v.root.visible = true;
    fitView(v, fit, skin, round, lamp);
    // (the middle of what is seen of it is what it turns about)
    v.root.position.set(0, 0, 0);
    this.turn.rotation.set(0, 0, 0);
    this.turn.updateMatrixWorld(true);
    _b.makeEmpty();
    this.beamMesh?.removeFromParent();
    v.root.traverseVisible((m) => {
      if (!m.isMesh) return;
      m.geometry.boundingBox || m.geometry.computeBoundingBox();
      _b.union(_p.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
    });
    this.size = _b.getSize(new THREE.Vector3());
    this.top = _b.max.y;
    const mag = v.parts.mag || v.parts.cyl || v.parts.cylinder;
    this.low = new THREE.Vector3(0, _b.min.y + this.size.y * 0.35, _b.min.z + this.size.z * 0.62);
    if (mag) _p.copy(mag.geometry.boundingBox).applyMatrix4(mag.matrixWorld).getCenter(this.low);
    // (one just put on slides into its place: the sight from above, the silencer from in front)
    const f = v.fittings, was = before >> 8, now = fit >> 8, news = (slot) => partIn(now, slot) && partIn(now, slot) !== partIn(was, slot);
    const optic = partIn(now, 'optic'), muzzle = partIn(now, 'muzzle');
    this.slide = [
      news('optic') && [optic === 1 ? f.dot : f.hung[`optic${optic}`], 0, 0.07, 0],
      news('muzzle') && [muzzle === 1 ? f.can : f.hung[`muzzle${muzzle}`], 0, 0, -0.16],
      news('grip') && [f.hung[`grip${partIn(now, 'grip')}`], 0, -0.08, 0],
      news('mag') && [f.hung[`mag${partIn(now, 'mag')}`], 0, -0.08, 0],
      fit & TORCH && !(before & TORCH) && [f.torch, -0.08, 0, 0],
    ].filter((q) => q && q[0]).map(([o, x, y, z]) => ({ o, home: o.position.clone(), by: new THREE.Vector3(x, y, z) }));
    // the light's beam, in its colour
    this.beamMesh ||= new THREE.Mesh(beamGeo(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexColors: true, side: THREE.DoubleSide, toneMapped: false })); // (light on the page behind it, nothing solid)
    this.beamMesh.visible = !!(fit & TORCH && f.torch);
    if (this.beamMesh.visible) {
      this.beamMesh.material.color.setHex(LENSES[lamp?.lens] || 0xfff0cc);
      f.torch.add(this.beamMesh);
    }
    this.slideT = 0;
    v.root.position.copy(_b.getCenter(new THREE.Vector3())).negate();
  }

  // how far on they are, 0..1
  land(k) {
    for (const s of this.slide || []) s.o.position.copy(s.home).addScaledVector(s.by, (1 - k) ** 3);
    if (k >= 1) this.slide = null;
  }

  draw(w, h, dt) {
    if (!this.cur || w < 10 || h < 10) return;
    const pr = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.floor(w * pr) || this.canvas.height !== Math.floor(h * pr)) this.renderer.setSize(w, h, false);
    this.t += dt;
    camoTime.value += dt;
    this.idle += dt;
    if (this.slide) this.land((this.slideT = Math.min(1, this.slideT + dt / 0.45)));
    // (left alone for a while, it goes back to how it lay)
    if (this.idle > 4) {
      const k = Math.min(1, dt * 1.5);
      this.yaw += Math.atan2(Math.sin(REST.yaw - this.yaw), Math.cos(REST.yaw - this.yaw)) * k;
      this.pitch += (REST.pitch - this.pitch) * k;
      this.near += (1 - this.near) * k;
    }
    this.turn.rotation.set(0, this.yaw + Math.sin(this.t * 0.5) * 0.1, this.pitch, 'ZYX');
    const c = this.camera;
    c.aspect = w / h;
    c.updateProjectionMatrix();
    const tan = Math.tan((c.fov * Math.PI) / 360);
    const want = Math.max((this.size.z * 0.6) / (tan * c.aspect), (this.size.y * 0.85) / tan) * this.near + 0.1;
    this.dist = this.dist ? this.dist + (want - this.dist) * Math.min(1, dt * 7) : want;
    c.position.set(this.dist, 0, 0);
    c.lookAt(0, 0, 0);
    this.renderer.render(this.scene, c);
  }

  dispose() {
    this.canvas.remove();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}

let stage = null;
export const gunStage = () => (stage ||= new GunStage());
export function dropGunStage() {
  stage?.dispose();
  stage = null;
}
