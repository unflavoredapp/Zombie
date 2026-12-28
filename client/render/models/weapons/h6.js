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
  P.meta.port = new THREE.Vector3(0.01, 0.085, -0.11);
}

export default { id: ITEM.H6, build, vm: { ...rifle.vm, recoil: { z: 0.04, rx: 0.075, ry: 0.012 } } };
