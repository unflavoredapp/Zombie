// The H6: a light precision rifle with a scope, worked by its bolt. The model is TastyTony's
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { unpack } from './packed.js';
import data from './packed/h6.js';
import { cylZ, latheZ, M } from './parts.js';
import { WR } from '../charTextures.js';
import rifle from './hunting-rifle.js';

function build(P) {
  unpack(P, data);
  P.pivot('bolt', new THREE.Vector3(0, 0.066, -0.12));
  if (P.split) {
    const R = P.get('round');
    cylZ(R, 0, 0, 0.0, -0.05, 0.005, { ...M.brass, rs: 8 });
    latheZ(R, [[0, 0.05], [0.004, 0.05], [0.0035, 0.06], [0.0012, 0.07], [0, 0.071]], 0, 0, { region: WR.STEEL, color: [0.95, 0.55, 0.35], rs: 8 });
  }
  P.meta.muzzle = new THREE.Vector3(0, 0.0705, -0.652);
  P.meta.leftHand = new THREE.Vector3(0, 0.058, -0.31);
  P.meta.sight = new THREE.Vector3(0, 0.118, 0.0);
  P.meta.boltKnob = new THREE.Vector3(0.048, 0.038, -0.13);
  P.meta.eject = new THREE.Vector3(0.02, 0.076, -0.1);
  P.pivot('mag', new THREE.Vector3(0, 0.045, -0.145));
  P.meta.magGrab = new THREE.Vector3(0, -0.03, -0.145);
  P.meta.chargeKnob = P.meta.boltKnob.clone();
  P.meta.port = new THREE.Vector3(0.01, 0.085, -0.11);
}

export default {
  id: ITEM.H6,
  build,
  vm: { ...rifle.vm, boxMag: true, rackRight: true, chargeTravel: 0, magPose: 'm4Mag',
    rPose: 'h6Grip', rGrip: { p: [0, 0, 0], q: new THREE.Quaternion(0.5215, -0.0754, -0.0705, 0.8470) }, lGrip: { q: new THREE.Quaternion(0.1543, 0.2520, 0.4990, 0.8147), pose: 'h6Support' }, recoil: { z: 0.04, rx: 0.075, ry: 0.012 } },
  // (fitted to the modelled hands: scripts/clip/fit-hand.js)
  poses: {
    h6Grip: {curl: [[0.3, 0.55, 0.47], [0.25, 1.65, 1.16], [1.11, 1.17, 0.89], [0.76, 1.17, 0.76]], spreads: [-0.3, 0.035, 0.07, 0.03], thumb: [[0.146, -0.835, -0.531], [0.259, -0.604, -0.754]], tmcp: [-0.033, -0.0337, -0.0226], center: [-0.0438, -0.093, -0.0216]},
    h6Support: {curl: [[1, 0.09, 0.06], [1.15, 0.86, 0.56], [1.3, 1.25, 0.81], [1.63, 0.51, 0.33]], spreads: [-0.056, -0.022, 0.02, 0.063], thumb: [[-0.696, -0.335, -0.635], [-0.795, -0.432, -0.425]], tmcp: [-0.0275, -0.0586, -0.0187], center: [-0.0438, -0.0831, -0.0093]},
  },
};
