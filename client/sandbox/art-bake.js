// Draws the pictures of the match's panel and map from the models themselves, for client/ui/art: the two teams' flags (client/models/flags, with
// their own signs on the cloth) and the soldier standing, down on a knee and lying, in the panel's blue. scripts/bake-art.mjs keeps them as files.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSurvivor } from '../render/models/characters.js';
import { loadSoldiers } from '../render/models/soldiers.js';
import { SIGNS, INK } from '../ui/flags.js';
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
const G = new GLTFLoader();
for (const [k, c] of ['green', 'yellow'].entries()) {
  const f = (await G.loadAsync(new URL(`../models/flags/flag_${c}.gltf`, import.meta.url).href)).scene;
  // (a slimmer pole than it comes with, and more cloth)
  f.traverse((o) => {
    const P = o.isMesh && o.geometry.attributes.position;
    if (!P) return;
    for (let i = 0; i < P.count; i++) {
      const z = P.getZ(i), pole = z > -0.03;
      if (pole) P.setXYZ(i, P.getX(i) * 0.42, P.getY(i) * 1.02, z * 0.42);
      else P.setXYZ(i, P.getX(i), 0.27 + (P.getY(i) - 0.262) * 1.3, z);
    }
    if (k) o.material = o.material.clone(), o.material.color.setRGB(1.1, 1.3, 0.35);
    o.geometry.computeVertexNormals();
  });
  S.add(f);
  const { cv, C } = shot(f, 256, 256, new THREE.Vector3(1, 0.08, -0.18).normalize());
  // the sign, on the middle of the cloth
  const p = new THREE.Vector3(0.02, 0.2, -0.083).project(C), g = cv.getContext('2d'), s = 0.72;
  g.save();
  g.translate(((p.x + 1) / 2) * 256, ((1 - p.y) / 2) * 256), g.scale(s, s), g.translate(-50, -50);
  g.fillStyle = INK[k];
  g.fill(new Path2D(SIGNS[k]), 'evenodd');
  g.restore();
  out[`flag-${k}.png`] = cv.toDataURL('image/png');
  S.remove(f);
}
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
