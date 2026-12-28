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

export default {
  id: ITEM.HONEY_BADGER,
  build,
  vm: { ...m4a1.vm, flash: 'smg',
    rPose: 'badgerGrip', rGrip: { p: [0, 0, 0], q: new THREE.Quaternion(0.6786, -0.0710, 0.0435, 0.7297) }, lGrip: { q: new THREE.Quaternion(0.0744, 0.2099, 0.6081, 0.7620), pose: 'badgerSupport' }, recoil: { z: 0.02, rx: 0.03, ry: 0.008 } },
  // (fitted to the modelled hands: scripts/clip/fit-hand.js)
  poses: {
    badgerGrip: {curl: [[0.22, 1.16, 1.02], [0.9, 1.66, 0.69], [0.9, 1.6, 0.69], [1.6, 1.68, 1.09]], spreads: [-0.3, -0.01, 0.02, -0.049], thumb: [[0.257, -0.959, -0.119], [-0.15, -0.978, -0.146]], tmcp: [-0.0212, -0.0463, -0.0509], center: [-0.0323, -0.0773, -0.0308]},
    badgerSupport: {curl: [[1.15, 0.72, 0.46], [0.86, 1.77, 0.81], [1.3, 1.52, 0.99], [1.6, 1.2, 0.78]], spreads: [-0.063, -0.017, 0.017, 0.064], thumb: [[-0.468, -0.496, -0.731], [-0.748, -0.251, -0.614]], tmcp: [-0.0193, -0.0482, -0.0266], center: [-0.0332, -0.0838, -0.0379]},
  },
};
