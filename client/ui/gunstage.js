// Pictures of the guns, for the shop, the inventory, the cards of a camo (armory.js) and a match's own screen (realpic.js): the same model our own hands
// hold (weapons.js gunOnShow), with what is on it, from the side. Each is drawn once and kept as an image, by a small renderer of its own.
import * as THREE from 'three';
import { gunOnShow, createWorldWeapon, createSetClaymore } from '../render/models/weapons.js';
import { ITEM, WEAPONS } from '../../shared/defs.js';
import { fitView, loose } from '../render/models/fittings.js';
import { createPickup } from '../render/models/pickups.js';

const W = 460, H = 170;
const _b = new THREE.Box3(), _p = new THREE.Box3(), _m = new THREE.Vector3(), _s = new THREE.Vector3();
const kept = new Map(); // key -> image

class Studio {
  constructor() {
    this.canvas = document.createElement('canvas');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true }));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.45;
    r.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xe4ecf6, 0x544b40, 2.2));
    for (const [c, k, x, y, z] of [[0xfff2e0, 3, 3, 4, 1.5], [0xa8c4ff, 1.8, 2, 2.5, -3], [0xffffff, 1.2, 3, -0.6, -1.5]]) {
      const l = new THREE.DirectionalLight(c, k);
      l.position.set(x, y, z);
      this.scene.add(l);
    }
    this.camera = new THREE.PerspectiveCamera(14, W / H, 0.05, 20);
    this.guns = new Map();
  }
  shoot(size, mid, w, h, axis) {
    const c = this.camera, tan = Math.tan((c.fov * Math.PI) / 360);
    this.renderer.setSize(w, h, false);
    c.aspect = w / h;
    c.updateProjectionMatrix();
    const [wide, deep] = axis === 'x' ? [size.z, size.x] : [size.x, size.z];
    const d = Math.max((size.y * 0.56) / tan, (wide * 0.53) / (tan * c.aspect)) + deep / 2;
    c.position.copy(mid)[axis] += d;
    c.lookAt(mid);
    this.renderer.render(this.scene, c);
    // (soon: not waited for here, but packed on the side while a match goes on)
    return this.soon ? new Promise((done) => this.canvas.toBlob((b) => done(b ? URL.createObjectURL(b) : ''), 'image/webp', 0.92)) : this.canvas.toDataURL('image/png');
  }
  gun(item, fit, skin, round) {
    let v = this.guns.get(item);
    if (!v) this.guns.set(item, (v = gunOnShow(item)));
    fitView(v, fit, skin, round);
    const turn = new THREE.Group();
    turn.add(v.root);
    v.root.visible = true;
    v.root.position.set(0, 0, 0);
    turn.rotation.y = Math.PI - 0.12; // (its muzzle to the left)
    this.scene.add(turn);
    turn.updateMatrixWorld(true);
    _b.makeEmpty();
    v.root.traverseVisible((m) => {
      if (!m.isMesh) return;
      m.geometry.boundingBox || m.geometry.computeBoundingBox();
      _b.union(_p.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld));
    });
    const url = this.shoot(_b.getSize(_s), _b.getCenter(_m), W, H, 'x');
    this.scene.remove(turn);
    return url;
  }
  // something to throw or to set down
  thing(item) {
    const shot = item === ITEM.HP_SHOT || item === ITEM.SP_SHOT, own = shot || !!WEAPONS[item];
    const g = new THREE.Group(), m = item === ITEM.CLAYMORE ? createSetClaymore() : own ? createWorldWeapon(item) : createPickup(item);
    g.add(m);
    g.rotation.set(shot ? 0.12 : own ? 0.24 : 0.42, item === ITEM.CLAYMORE ? Math.PI - 0.45 : shot ? 1.75 : 0.5, 0, 'XYZ');
    this.scene.add(g);
    g.updateMatrixWorld(true);
    _b.setFromObject(g);
    const url = this.shoot(_b.getSize(_s), _b.getCenter(_m), 240, 130, 'z');
    this.scene.remove(g);
    return url;
  }
  // any model there is, stood at an angle
  model(o, turn = [0.42, 0.5, 0]) {
    const g = new THREE.Group();
    g.add(o);
    g.rotation.set(...turn, 'XYZ');
    this.scene.add(g);
    g.updateMatrixWorld(true);
    _b.setFromObject(g);
    const url = this.shoot(_b.getSize(_s), _b.getCenter(_m), 240, 130, 'z');
    this.scene.remove(g);
    return url;
  }
  part(slot, k) {
    const g = loose(slot, k);
    g.rotation.set(0.28, slot === 'optic' ? 2.45 : 0.75, 0, 'XYZ');
    this.scene.add(g);
    g.updateMatrixWorld(true);
    _b.setFromObject(g);
    const url = this.shoot(_b.getSize(_s), _b.getCenter(_m), 240, 130, 'z');
    this.scene.remove(g);
    return url;
  }
}

let studio = null;
const once = (key, make) => {
  if (!kept.has(key)) kept.set(key, make((studio ||= new Studio())));
  return kept.get(key);
};
/** gunPic for a match: a promise of its address, drawn now and packed on the side. */
export async function gunSoon(item, fit, skin, round = 0) {
  const key = ['gun', item, fit, skin, round].join();
  if (kept.has(key)) return kept.get(key);
  studio ||= new Studio();
  studio.soon = true;
  let p;
  try {
    p = studio.gun(item, fit, skin, round);
  } finally {
    studio.soon = false;
  }
  const url = await p;
  if (url) kept.set(key, url);
  return url;
}
// fit: FIT bits | CAN | parts << 8; skin: a camo's item, or 0 for its own finish
export const gunPic = (item, fit, skin, round = 0) => once(['gun', item, fit, skin, round].join(), (s) => s.gun(item, fit, skin, round));
export const thingPic = (item) => once(`thing${item}`, (s) => s.thing(item));
export const modelPic = (name, o, turn) => once(`model${name}`, (s) => s.model(o, turn));
export const partPic = (slot, k) => once(slot + k, (s) => s.part(slot, k));
