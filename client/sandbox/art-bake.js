// Draws the pictures of the match's panel and map from the models themselves, for client/ui/art: the soldier standing, down on a knee and lying, in the panel's blue. scripts/bake-art.mjs keeps them as files.
import * as THREE from 'three';
import { createSurvivor } from '../render/models/characters.js';
import { loadSoldiers } from '../render/models/soldiers.js';
const out = (window.out = {});
const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.setClearColor(0, 0);
const S = new THREE.Scene(), hemi = new THREE.HemisphereLight(0xffffff, 0x9aa4a8, 2.4), sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(3, 4, 2);
S.add(hemi, sun);
const box = new THREE.Box3(), mid = new THREE.Vector3(), size = new THREE.Vector3();
const shot = (root, w, h, from, pad = 1.06) => {
  R.setSize(w, h);
  root.updateMatrixWorld(true);
  box.setFromObject(root, true), box.getCenter(mid), box.getSize(size);
  const C = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 50);
  C.position.copy(mid).addScaledVector(from, 10);
  C.lookAt(mid);
  C.updateMatrixWorld(true);
  // (what it covers on the screen)
  const inv = C.matrixWorldInverse, b = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse((o) => {
    const P = o.visible && o.isMesh && o.geometry?.attributes.position;
    if (P) for (let i = 0; i < P.count; i += 1) (o.isSkinnedMesh ? o.getVertexPosition(i, v) : v.fromBufferAttribute(P, i)), b.expandByPoint(v.applyMatrix4(o.matrixWorld).applyMatrix4(inv));
  });
  const cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, k = Math.max((b.max.x - b.min.x) / w, (b.max.y - b.min.y) / h) * pad * 0.5;
  Object.assign(C, { left: cx - k * w, right: cx + k * w, top: cy + k * h, bottom: cy - k * h }).updateProjectionMatrix();
  R.render(S, C);
  const cv = document.createElement('canvas');
  cv.width = w, cv.height = h;
  cv.getContext('2d').drawImage(R.domElement, 0, 0);
  return { cv, C };
};
await loadSoldiers();
for (const [name, st, w, h] of [['stand', {}, 150, 240], ['crouch', { crouch: true }, 150, 240], ['prone', { prone: true }, 240, 150]]) {
  const sv = createSurvivor(3, 0);
  sv.setWeapon(61);
  S.add(sv.object);
  for (let i = 0; i < 90; i++) {
    sv.object.updateMatrixWorld(true);
    sv._inst._seen = sv._inst.now = true;
    if (i % 6 === 0) sv.fire();
    if (i > 60) sv._inst.pulseFire = 9;
    sv.update(1 / 60, { speed: 0, pitch: 0, onGround: true, time: 5 + i / 60, ...st });
  }
  const { cv } = shot(sv.object, w, h, new THREE.Vector3(-0.75, 0.12, -1).normalize());
  // in the panel's blue: its light and shade kept, its colours not
  const g = cv.getContext('2d'), im = g.getImageData(0, 0, w, h), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = Math.min(1, ((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255) * 1.5 + 0.16);
    (d[i] = 60 + 175 * l ** 1.5), (d[i + 1] = 110 + 145 * l), (d[i + 2] = 140 + 115 * l);
    if (l < 0.42) (d[i] *= 0.55), (d[i + 1] *= 0.7), (d[i + 2] *= 0.8);
  }
  g.putImageData(im, 0, 0);
  out[`man-${name}.png`] = cv.toDataURL('image/png');
  S.remove(sv.object);
}
window.done = true;
