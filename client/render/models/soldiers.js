// The soldiers people play as against each other: bodies modelled, textured and rigged by hand (Microsoft Rocketbox avatar library, MIT:
// client/models/soldiers/LICENSE.txt), brought to our skeleton's rest pose and bone order by scripts/soldiers/bake.mjs, so that everything
// survivor.js does with a body - gaits, aiming, falls - is done with them as it is. All stand on the same bones (SOLDIER_P): which of them a
// player is can change with their team, and only the mesh does.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshBuilder, makeCharMaterial } from './skinning.js';
import { humanP, addHumanoidBones } from './characters/skeleton.js';

// (their joints: scripts/soldiers/bake.mjs brings the meshes to these)
export const SOLDIER_P = { hipY: 0.925, hipW: 0.1, thighLen: 0.398, shinLen: 0.395, spineLen: 0.13, chestLen: 0.2, neckOff: 0.223, neckLen: 0.105, headR: 0.11, shoulderW: 0.21, uarmLen: 0.286, farmLen: 0.271, handLen: 0.17, depth: 0.14 };
const URLS = [
  new URL('../../models/soldiers/ranger.glb', import.meta.url).href,
  new URL('../../models/soldiers/rifleman.glb', import.meta.url).href,
  new URL('../../models/soldiers/scout.glb', import.meta.url).href,
  new URL('../../models/soldiers/operator.glb', import.meta.url).href,
];
export const SOLDIER = { RANGER: 0, RIFLEMAN: 1, SCOUT: 2, OPERATOR: 3 };
const FAR = 24; // m: the light mesh from here on

const FAR_NODE = 55; // (in each file, beside the scene: the light mesh)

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
  // (the forearm's lower half, going round with the hand: characters/survivor.js armTo)
  for (const [s, n] of [[-1, 'L'], [1, 'R']]) mb.addBone('twist' + n, 'farm' + n, s * P.shoulderW, P.elbowY - P.farmLen * 0.6, 0);
  // (three joints a finger, thumb first: characters/fingers.js closes them)
  const bones = near.skeleton.bones, inv = near.skeleton.boneInverses;
  for (const n of ['L', 'R'])
    for (let f = 0; f < 5; f++)
      for (let q = 0; q < 3; q++) {
        const e = inv[bones.findIndex((b) => b.name === `f${n}${f}${q}`)].elements;
        mb.addBone(`f${n}${f}${q}`, q ? `f${n}${f}${q - 1}` : 'hand' + n, -e[12], -e[13], -e[14]);
      }
  mb.ellip('hips', [0, 0, 0], [0.01, 0.01, 0.01], { ws: 3, hs: 2 });
  const rig = mb.build(); // (for its bones)
  rig.geometry.dispose();
  return Object.assign(rig, { girth: girthOf(g, P), geometry: g, far: f, material: makeCharMaterial(map), P, soldier: k, sphere: g.boundingSphere.clone(), tris: g.index.count / 3, mouth: { y: 0, z: 0 }, packDZ: 0.055, holdDZ: 0, strapFit: null });
}
/**
 * How stout a soldier is with all they wear, for the arms to keep out of (characters/survivor.js armTo): every 4 cm of the height of the trunk, from
 * the chest's joint, the middle and the half width and depth of what is not arm.
 */
function girthOf(g, P) {
  const p = g.attributes.position, j = g.attributes.skinIndex, w = g.attributes.skinWeight, rows = [];
  const arm = (k) => (k >= 8 && k <= 15) || k >= 22, leg = (k) => k >= 16 && k < 22;
  for (let i = 0; i < p.count; i++) {
    let off = 0;
    for (let k = 0; k < 4; k++) if (arm(j.getComponent(i, k)) || leg(j.getComponent(i, k))) off += w.getComponent(i, k);
    const r = Math.round((p.getY(i) - P.chestY + 0.4) / 0.04);
    if (off > 0.2 || r < 0 || r > 18) continue;
    const b = (rows[r] ||= [9, -9, 9, -9]), x = p.getX(i), z = p.getZ(i);
    b[0] = Math.min(b[0], x), b[1] = Math.max(b[1], x), b[2] = Math.min(b[2], z), b[3] = Math.max(b[3], z);
  }
  return Array.from({ length: 19 }, (_, r) => rows[r] && { x: (rows[r][0] + rows[r][1]) / 2, z: (rows[r][2] + rows[r][3]) / 2, a: (rows[r][1] - rows[r][0]) / 2, b: (rows[r][3] - rows[r][2]) / 2 });
}
/** The k-th soldier's rig (survivorrig.js's kind of rig), or null while they are not here. */
export const soldierRig = (k) => ready?.[k] || null;
/** Who somebody is: a look and a side (-1: none). The Salvors are the operators in black, the Cutters the ones in camouflage. */
export const soldierOf = (look, side = -1) => (side === 1 ? SOLDIER.OPERATOR : side === 0 ? look % 3 : look % 4);
/** The mesh of rig to draw at d m. */
export const soldierLod = (rig, d) => (d > FAR ? rig.far : rig.geometry);
