// The Honey Badger: a short, suppressed carbine. The model is D_U's
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { unpack } from './packed.js';
import data from './packed/badger.js';
import m4a1 from './m4a1.js';
import { magRounds } from './parts.js';

function build(P) {
  unpack(P, data);
  P.pivot('mag', new THREE.Vector3(0, 0.02, -0.115));
  magRounds(P, 0.055, -0.093, 0.0048, 0.036, 0.014, new THREE.Vector3(0, 0.02, -0.115));
  P.meta.muzzle = new THREE.Vector3(0, 0.073, -0.492);
  P.meta.leftHand = new THREE.Vector3(0, 0.066, -0.27);
  P.meta.sight = new THREE.Vector3(0, 0.127, 0.02);
  P.meta.chargeKnob = new THREE.Vector3(-0.026, 0.04, -0.112);
  P.meta.eject = new THREE.Vector3(0.024, 0.072, -0.075);
  P.meta.magGrab = new THREE.Vector3(0, -0.05, -0.12);
}

export default { id: ITEM.HONEY_BADGER, build, vm: { ...m4a1.vm, flash: 'smg', recoil: { z: 0.02, rx: 0.03, ry: 0.008 } } };
