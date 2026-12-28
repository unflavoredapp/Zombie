// The soldiers people play as against each other: bodies modelled, textured and rigged by hand (Microsoft Rocketbox avatar library, MIT:
// client/models/soldiers/LICENSE.txt), brought to our skeleton's rest pose and bone order by scripts/soldiers/bake.mjs, so that everything
// survivor.js does with a body - gaits, aiming, falls - is done with them as it is. All stand on the same bones (SOLDIER_P): which of them a
// player is can change with their team, and only the mesh does.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshBuilder, makeCharMaterial } from './skinning.js';
import { humanP, addHumanoidBones } from './characters/skeleton.js';
import rangerUrl from '../../models/soldiers/ranger.glb?url';
import riflemanUrl from '../../models/soldiers/rifleman.glb?url';
import scoutUrl from '../../models/soldiers/scout.glb?url';
import operatorUrl from '../../models/soldiers/operator.glb?url';

// (their joints: scripts/soldiers/bake.mjs brings the meshes to these)
export const SOLDIER_P = { hipY: 0.925, hipW: 0.1, thighLen: 0.398, shinLen: 0.395, spineLen: 0.13, chestLen: 0.2, neckOff: 0.223, neckLen: 0.105, headR: 0.11, shoulderW: 0.21, uarmLen: 0.286, farmLen: 0.271, handLen: 0.17, depth: 0.14 };
const URLS = [rangerUrl, riflemanUrl, scoutUrl, operatorUrl];
export const SOLDIER = { RANGER: 0, RIFLEMAN: 1, SCOUT: 2, OPERATOR: 3 };
const FAR = 24; // m: the light mesh from here on

const FAR_NODE = 23; // (in each file, beside the scene: the light mesh)

let ready = null, wait = null;
export const soldiersReady = () => !!ready;
/** Their meshes, fetched once. Resolves to whether they came (without them the survivors of looks.js are drawn). */
export function loadSoldiers() {
  return (wait ||= Promise.all(URLS.map((u) => new GLTFLoader().loadAsync(u).then(async (g) => [g, await g.parser.getDependency('node', FAR_NODE)]))).then(
    (all) => {
      ready = all.map(([g, far], k) => build(g, far, k));
      return true;
    },
    (err) => {
      console.warn('soldiers: not loaded', err);
      wait = null;
      return false;
    }
  ));
}

function build(gltf, far, k) {
  const near = gltf.scene.getObjectByProperty('isSkinnedMesh', true);
  const g = near.geometry, n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1));
  const f = new THREE.BufferGeometry();
  for (const a in g.attributes) f.setAttribute(a, g.attributes[a]);
  f.setIndex(far.geometry.index);
  for (const q of [g, f]) q.computeBoundingBox(), q.computeBoundingSphere();
  const map = near.material.map;
  map.anisotropy = 4;
  const P = humanP({ ...SOLDIER_P });
  const mb = new MeshBuilder();
  addHumanoidBones(mb, P);
  mb.ellip('hips', [0, 0, 0], [0.01, 0.01, 0.01], { ws: 3, hs: 2 });
  const rig = mb.build(); // (for its bones)
  rig.geometry.dispose();
  return Object.assign(rig, { geometry: g, far: f, material: makeCharMaterial(map), P, soldier: k, sphere: g.boundingSphere.clone(), tris: g.index.count / 3, mouth: { y: 0, z: 0 }, packDZ: 0.055, holdDZ: 0, strapFit: null });
}
/** The k-th soldier's rig (survivorrig.js's kind of rig), or null while they are not here. */
export const soldierRig = (k) => ready?.[k] || null;
/** Who somebody is: a look and a side (-1: none). The Salvors are the operators in black, the Cutters the ones in camouflage. */
export const soldierOf = (look, side = -1) => (side === 1 ? SOLDIER.OPERATOR : side === 0 ? look % 3 : look % 4);
/** The mesh of rig to draw at d m. */
export const soldierLod = (rig, d) => (d > FAR ? rig.far : rig.geometry);
