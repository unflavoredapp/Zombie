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

export default { id: ITEM.SAK21, build, vm: { ...ak47.vm, adsZ: -0.12, recoil: { z: 0.025, rx: 0.038, ry: 0.009 } } };
