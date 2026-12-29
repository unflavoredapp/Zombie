// The lobby's pictures (client/ui/art front-*): the game's own soldiers and guns, lit red from behind and blue from below, on nothing. What goes behind them
// is painted by scripts/bake-front.mjs, which keeps the files.
import * as THREE from 'three';
import { createSurvivor } from '../render/models/characters.js';
import { gunPic } from '../ui/gunstage.js';
import { ITEM } from '../../shared/defs.js';
import { loadSoldiers } from '../render/models/soldiers.js';
const out = (window.out = {});
const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.setClearColor(0, 0);
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 1.15;
const S = new THREE.Scene();
const light = (c, k, x, y, z) => {
  const l = new THREE.DirectionalLight(c, k);
  l.position.set(x, y, z);
  S.add(l);
};
S.add(new THREE.HemisphereLight(0x8fb4ff, 0x10203a, 0.55));
light(0xffe2c4, 2.1, -3, 4, -5); // (from over the shoulder of whoever looks)
light(0xff4a26, 5.5, 4, 2.4, 4); // (what burns behind them)
light(0x3d86ff, 1.6, -5, -1.5, 2);
await loadSoldiers();
const people = async (list, w, h, cam, at, fov) => {
  const G = new THREE.Group();
  for (const { who, side, gun, x, z, yaw, st = {}, t = 5 } of list) {
    const s = createSurvivor(who, side);
    s.setWeapon(gun);
    s.object.position.set(x, 0, z);
    s.object.rotation.y = yaw;
    G.add(s.object);
    S.add(G);
    for (let i = 0; i < 90; i++) {
      S.updateMatrixWorld(true);
      s._inst._seen = s._inst.now = true;
      if (st.aim && i % 6 === 0) s.fire();
      s.update(1 / 60, { speed: 0, pitch: 0, onGround: true, time: t + i / 60, ...st });
    }
  }
  R.setSize(w, h);
  const C = new THREE.PerspectiveCamera(fov, w / h, 0.05, 60);
  C.position.set(...cam);
  C.lookAt(...at);
  S.updateMatrixWorld(true);
  R.render(S, C);
  const cv = document.createElement('canvas');
  cv.width = w, cv.height = h;
  cv.getContext('2d').drawImage(R.domElement, 0, 0);
  S.remove(G);
  return cv.toDataURL('image/png');
};
out['men.png'] = await people([{ who: 3, side: 0, gun: 61, x: 0.15, z: 0, yaw: 0.28 }, { who: 5, side: 1, gun: 63, x: 0.78, z: 0.75, yaw: 0.1, t: 9 }, { who: 1, side: 0, gun: 62, x: -0.72, z: 0.7, yaw: 0.5, t: 13 }], 1100, 1080, [-0.25, 1.35, -2.5], [0.05, 1.28, 0], 38);
out['one.png'] = await people([{ who: 5, side: 0, gun: 62, x: 0, z: 0, yaw: 0.75, st: { aim: true } }], 560, 440, [-0.3, 1.5, -1.5], [0.08, 1.42, 0], 34);
out['two.png'] = await people([{ who: 2, side: 1, gun: 61, x: 0, z: 0, yaw: -0.5, st: { aim: true } }], 560, 440, [0.35, 1.45, -1.45], [-0.02, 1.45, 0], 32);
out['duel.png'] = await people([{ who: 3, side: 0, gun: 61, x: -0.85, z: 0, yaw: -1.2, st: { aim: true } }, { who: 5, side: 1, gun: 63, x: 0.85, z: 0, yaw: 1.2, st: { aim: true } }], 900, 680, [0, 1.35, -3], [0, 1.3, 0], 34);
for (const [k, g] of [ITEM.M4A1, ITEM.AK47, ITEM.SHOTGUN].entries()) out[`gun${k}.png`] = await Promise.resolve(gunPic(g, 0, 0)).then((x) => x?.src || x);
window.done = true;
