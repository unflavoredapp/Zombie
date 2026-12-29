// What comes down over Pelican Rock, each from a model of its own (client/models/drop, CREDITS.md there): the crate, the parachute, the armour plates,
// the aircraft. Fetched when the first is asked for; until then its place is empty, or holds what stood in for it.
import * as THREE from 'three';
import { loadBin } from './parked.js';

const URLS = import.meta.glob('../models/drop/*.bin', { query: '?url', import: 'default', eager: true });
const got = {};
/** Puts the model (plate, plates, crate, chute, plane) into a group, in place of what is there. */
export function dropModel(name, into = new THREE.Group()) {
  (got[name] ||= loadBin(URLS[`../models/drop/${name}.bin`], false).then((parts) => {
    for (const p of parts) {
      p.material.color.setRGB(1, 1, 1);
      if (name === 'plates') p.material.color.setRGB(0.07, 0.085, 0.06);
      if (name === 'chute') p.material.side = THREE.DoubleSide;
    }
    return parts;
  }).catch((err) => (console.warn('no model', name, err), null))).then((parts) => {
    if (!parts) return;
    into.clear();
    for (const p of parts) {
      const m = new THREE.Mesh(p.geometry, p.material);
      m.castShadow = name !== 'plate';
      m.receiveShadow = true;
      into.add(m);
    }
  });
  return into;
}
