// The G34: a long-slide 9 mm. The model is D_U's
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { unpack } from './packed.js';
import data from './packed/g34.js';
import { PISTOL_HOLD } from './pistol.js';

function build(P) {
  unpack(P, data);
  P.pivot('mag', new THREE.Vector3(0, 0.0, 0.0));
  P.pivot('trigger', new THREE.Vector3(0, 0.048, -0.042));
  P.meta.muzzle = new THREE.Vector3(0, 0.0665, -0.17);
  P.meta.leftHand = new THREE.Vector3(-0.028, -0.02, -0.012);
  P.meta.sight = new THREE.Vector3(0, 0.0835, 0.028);
  P.meta.eject = new THREE.Vector3(0.012, 0.076, -0.05);
}

export default {
  id: ITEM.G34,
  build,
  vm: { ...PISTOL_HOLD, slideLock: true, flash: 'pistol', casing: 'pistol', recoil: { z: 0.026, rx: 0.085, ry: 0.01 } },
};
