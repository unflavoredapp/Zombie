// Draws a plain picture of everything one may have in hand or pick up in a match, for client/ui/art/guns. scripts/bake-guns.mjs keeps them as files.
import * as THREE from 'three';
import { ITEM, WEAPONS, AMMO_ITEMS } from '../../shared/defs.js';
import { ViewModel } from '../render/models/weapons.js';
import { FIT } from '../../shared/defs/mods.js';
import { packParts } from '../../shared/attach.js';
import { GUNS, SIDEARMS, MELEES, EXTRAS, ownParts } from '../../shared/pvp.js';
import { CAN } from '../render/models/fittings.js';
import { gunPic, thingPic, modelPic } from '../ui/gunstage.js';
import { dropModel } from '../render/dropkit.js';
const out = (window.out = {}), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fit = (p) => (p.optic ? FIT.DOT : 0) | (p.muzzle === 1 ? CAN : 0) | (packParts(p) << 8);
const guns = [...GUNS, ...SIDEARMS], had = new Set(guns.map((o) => o.gun));
const things = [...MELEES.map((o) => o.gun), ...EXTRAS.map((o) => o.item), ...AMMO_ITEMS, ITEM.GRENADE, ITEM.HP_SHOT, ITEM.SP_SHOT, ITEM.CASH, ITEM.KEVLAR, ITEM.RPG, ITEM.DECOY].filter((i) => i && !had.has(i) && ![ITEM.FISTS, ITEM.RIOT].includes(i)); // (there is no model of a fist or of that vest)
const plate = dropModel('plate');
gunPic(GUNS[0].gun, 0, 0), thingPic(ITEM.GRENADE);
await wait(2500); // (what their skins are painted from)
for (const o of guns) out[o.gun] = gunPic(o.gun, fit(ownParts(o)), 0, 0) + '';
for (const i of new Set(things)) {
  try {
    out[i] = WEAPONS[i] && !WEAPONS[i].melee && WEAPONS[i].slot < 2 ? gunPic(i, 0, 0) : thingPic(i);
  } catch (e) {
    console.log('no picture of', i, e.message);
  }
}
plate.traverse((o) => o.material?.color.setScalar(2.6)); // (a black one, on a dark screen)
out[ITEM.PLATE] = modelPic('plate', plate, [1.15, 0.35, 0]);
// the fists: our own right one, up before us, cut out of what one sees
{
  const vm = new ViewModel(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(46, 2, 0.01, 10), R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  R.setSize(1200, 600, false), R.setClearColor(0, 0), (R.toneMapping = THREE.ACESFilmicToneMapping), (R.toneMappingExposure = 1.4);
  scene.add(vm.group, new THREE.HemisphereLight(0xe4ecf6, 0x544b40, 2.2));
  for (const [c, k, x, y, z] of [[0xfff2e0, 3, 1, 4, 2.5], [0xa8c4ff, 1.4, -2, 2.5, 2]]) {
    const l = new THREE.DirectionalLight(c, k);
    l.position.set(x, y, z), scene.add(l);
  }
  vm.setItem(ITEM.FISTS);
  for (let i = 0; i < 90; i++) vm.update(1 / 60, { speed: 0, sprint: false, onGround: true, crouch: false, aiming: false, lookDX: 0, lookDY: 0, time: i / 60 });
  cam.lookAt(0, -0.12, -0.45);
  R.render(scene, cam);
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  (cv.width = 1200), (cv.height = 600), g.drawImage(R.domElement, 0, 0);
  const d = g.getImageData(0, 0, 1200, 600).data;
  let [x0, y0, x1, y1] = [1200, 600, 0, 0];
  for (let y = 0; y < 600; y++) for (let x = 600; x < 1200; x++) if (d[(y * 1200 + x) * 4 + 3] > 40) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  y1 = Math.min(y1, y0 + (x1 - x0) * 0.56); // (no further down than the wrists)
  const to = document.createElement('canvas'), k = Math.min(232 / (x1 - x0), 124 / (y1 - y0)), w = (x1 - x0) * k, h = (y1 - y0) * k;
  (to.width = 240), (to.height = 130), to.getContext('2d').drawImage(cv, x0, y0, x1 - x0, y1 - y0, (240 - w) / 2, (130 - h) / 2, w, h);
  out[ITEM.FISTS] = to.toDataURL('image/png');
}
window.done = true;
