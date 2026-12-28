// The SAK-21: an AK brought up to date, with a sight of its own. The model is TastyTony's
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { unpack } from './packed.js';
import data from './packed/sak21.js';
import ak47 from './ak47.js';
import { magRounds, boxR } from './parts.js';
import { WR } from '../charTextures.js';

function build(P) {
  unpack(P, data);
  P.pivot('mag', new THREE.Vector3(0, 0.035, -0.149));
  magRounds(P, 0.058, -0.121, 0.0056, 0.031, 0.0165, new THREE.Vector3(0, 0.035, -0.149));
  if (P.hi) boxR(P.get('body'), -0.0009, 0.0009, 0.1762, 0.178, -0.189, -0.1892, { region: WR.PLAIN, color: 0xff2a18, glow: 1, ao: false }); // the dot in its glass
  P.meta.muzzle = new THREE.Vector3(0, 0.089, -0.574);
  P.meta.leftHand = new THREE.Vector3(0, 0.082, -0.315);
  P.meta.sight = new THREE.Vector3(0, 0.1771, -0.02);
  P.meta.chargeKnob = new THREE.Vector3(0.045, 0.09, -0.159);
  P.meta.eject = new THREE.Vector3(0.026, 0.09, -0.139);
  P.meta.magGrab = new THREE.Vector3(0, -0.05, -0.179);
}

export default {
  id: ITEM.SAK21,
  build,
  vm: { ...ak47.vm, adsZ: -0.12,
    rPose: 'sakGrip', rGrip: { p: [0, 0, 0], q: new THREE.Quaternion(0.6074, -0.0149, 0.0317, 0.7936) }, lGrip: { q: new THREE.Quaternion(0.0516, 0.1516, 0.6228, 0.7658), pose: 'sakSupport' }, magPose: 'sakMag', recoil: { z: 0.025, rx: 0.038, ry: 0.009 } },
  // (fitted to the modelled hands: scripts/clip/fit-hand.js)
  poses: {
    sakGrip: {curl: [[0.29, 1.05, 0.73], [0.55, 1.76, 0.25], [0.55, 1.45, 0.79], [0.55, 0.73, 0.93]], spreads: [-0.278, 0.022, 0.07, 0.06], thumb: [[-0.057, -0.812, -0.581], [-0.161, -0.987, 0.007]], tmcp: [0.0035, -0.0631, -0.0599], center: [-0.0314, -0.0786, -0.0277]},
    sakSupport: {curl: [[1.15, 0.63, 0.41], [1, 1.6, 1.19], [1.05, 1.1, 0.65], [1.15, 0.7, 0.27]], spreads: [-0.057, -0.024, -0.06, -0.07], thumb: [[-0.488, -0.051, -0.872], [-0.389, -0.516, -0.763]], tmcp: [-0.0192, -0.0653, -0.0355], center: [-0.0628, -0.0824, -0.0466]},
    sakMag: {curl: [[0.33, 1.45, 0.66], [0.47, 1.51, 0.73], [0.55, 1.08, 0.92], [0.55, 0.18, 0.45]], spreads: [-0.06, -0.024, 0.022, 0.07], thumb: [[-0.757, -0.418, -0.503], [-0.926, -0.378, -0.01]], tmcp: [-0.0126, -0.0296, -0.0389], center: [-0.0176, -0.0757, 0.036]},
  },
};
