// The G34: a long-slide 9 mm. The model is D_U's
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { unpack } from './packed.js';
import data from './packed/g34.js';
import { PISTOL_HOLD } from './pistol.js';

function build(P) {
  unpack(P, data);
  P.pivot('mag', new THREE.Vector3(0, 0.04, -0.018));
  P.meta.magAxis = new THREE.Vector3(0, -0.925, 0.38);
  P.pivot('trigger', new THREE.Vector3(0, 0.048, -0.042));
  P.meta.muzzle = new THREE.Vector3(0, 0.0665, -0.17);
  P.meta.leftHand = new THREE.Vector3(-0.028, -0.02, -0.012);
  P.meta.sight = new THREE.Vector3(0, 0.0835, 0.028);
  P.meta.eject = new THREE.Vector3(0.012, 0.076, -0.05);
}

export default {
  id: ITEM.G34,
  build,
  vm: { ...PISTOL_HOLD, slideLock: true, flash: 'pistol', casing: 'pistol',
    rPose: 'g34Grip', rGrip: { p: [0, 0, -0.007], q: new THREE.Quaternion(0.5932, -0.1877, 0.1408, 0.7701) }, recoil: { z: 0.026, rx: 0.085, ry: 0.01 } },
  poses: {
    g34Grip: {curl: [[0.9, 0.55, 0.17], [1, 0.97, 0.64], [0.85, 1.15, 0.56], [0.9, 0.6, 0.4]], spreads: [-0.3, -0.041, 0.035, 0.06], thumb: [[-0.61, -0.682, -0.402], [-0.306, -0.665, -0.682]], tmcp: [-0.0494, -0.0352, -0.0267], tback: [-0.808, 0.511, -0.28], thumbL: [0.031, 0.026], center: [-0.0526, -0.0871, -0.0307]},
  },
};
