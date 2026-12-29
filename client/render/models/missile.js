// What there is to destroy on Kestrel Depot (shared/kestrel.js MISSILE has its colliders): a missile nine metres long, strapped to its trailer. One mesh
// each, coloured by the corner. Gone up, it is the same trailer burnt out, with the back of the missile hanging off it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
const mats = {};
const mat = () => (mats.body ||= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
const _c = new THREE.Color();
// a piece in one colour: soot (0..1) how burnt, which is not the same all over it
const tint = (g, color, soot = 0) => {
  const out = g.index ? g.toNonIndexed() : g, p = out.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = soot ? Math.min(1, soot * (0.75 + 0.5 * Math.abs(Math.sin(p.getX(i) * 9.1 + p.getY(i) * 7.3 + p.getZ(i) * 3.7)))) : 0;
    _c.set(color).lerp(new THREE.Color(0x0d0b0a), k).toArray(col, i * 3);
  }
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.deleteAttribute('uv');
  return out;
};
// along z: a cylinder from z0 to z1, r0 at its beginning and r1 at its end
const tube = (z0, z1, r0, r1, n = 24) => new THREE.CylinderGeometry(r1, r0, z1 - z0, n).rotateX(PI / 2).translate(0, 0, (z0 + z1) / 2);
const box = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function trailer(soot) {
  const l = [], add = (g, c) => l.push(tint(g, c, soot)), green = 0x4d5a3a, dark = 0x23262a;
  for (const s of [-1, 1]) {
    add(box(s * 0.62, 0.78, 0, 0.2, 0.26, 8.8), green);
    add(box(s * 0.98, 0.84, 0.6, 0.1, 0.1, 7.4), green);
    for (const z of [1.2, 2.35, 3.5]) {
      add(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 18).rotateZ(PI / 2).translate(s * 0.86, 0.46, z), 0x17181a);
      add(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 12).rotateZ(PI / 2).translate(s * 0.87, 0.46, z), 0x6d7170);
    }
    add(box(s * 0.86, 0.98, 2.35, 0.42, 0.05, 3.6), green); // (the guard over them)
    add(box(s * 0.7, 0.42, -3.4, 0.16, 0.84, 0.16), dark); // (the legs it stands on in front)
    add(box(s * 0.7, 0.03, -3.4, 0.42, 0.06, 0.42), dark);
    add(box(s * 0.8, 0.86, 4.42, 0.24, 0.14, 0.06), 0xa8241c);
  }
  for (const z of [-4.2, -2.6, -1, 0.6, 2.2, 3.8]) add(box(0, 0.78, z, 1.3, 0.18, 0.16), green);
  add(box(0, 0.72, -4.55, 0.16, 0.16, 0.5), dark);
  add(box(0, 0.95, -2, 1.9, 0.05, 1.3), green);
  for (const [x, z] of [[-0.75, -2.3], [0.75, -1.7]]) add(box(x, 1.06, z, 0.4, 0.22, 0.6), 0x5a5346);
  return l;
}
// the cradle it lies in, and the straps over it
function cradle(soot, straps) {
  const l = [];
  for (const z of [-2.7, 0, 2.7]) {
    l.push(tint(box(0, 1.06, z, 1.2, 0.36, 0.34), 0x33392b, soot));
    for (const s of [-1, 1]) l.push(tint(box(s * 0.56, 1.34, z, 0.12, 0.6, 0.34), 0x33392b, soot));
    if (straps) l.push(tint(new THREE.TorusGeometry(0.505, 0.022, 6, 28).scale(1, 1, 4).translate(0, 1.84, z), 0xe0a32a, 0));
  }
  return l;
}
// the missile itself, from z0 on: the nose at -4.9
function missile(from, soot) {
  const l = [], add = (g, c) => l.push(tint(g.translate(0, 1.84, 0), c, soot)), white = 0xd9dbd3, red = 0xb3271d, R = 0.47;
  if (from < -3.4) {
    add(new THREE.SphereGeometry(0.13, 16, 10).translate(0, 0, -4.77), 0x2a2c2e);
    add(tube(-4.78, -4.1, 0.12, 0.33), red);
    add(tube(-4.1, -3.4, 0.33, 0.445), red);
    add(tube(-3.4, -3.28, 0.45, 0.47), 0x2a2c2e);
  }
  const band = (a, b, c, r = R) => b > from && add(tube(Math.max(a, from), b, r, r), c);
  band(-3.28, -1.7, white);
  band(-1.7, -1.46, 0xe2b13a, R + 0.004);
  band(-1.46, -1.4, 0x1b1c1e, R + 0.006);
  band(-1.4, 1.1, white);
  band(1.1, 1.18, 0x3a3d3f, R + 0.01);
  band(1.18, 3.5, 0xc9ccc4);
  band(3.5, 3.74, red, R + 0.004);
  band(3.74, 4.5, white);
  add(tube(4.5, 4.86, 0.3, 0.42, 20), 0x2a2c2e);
  // its fins, and the small ones before the middle
  for (let k = 0; k < 4; k++) {
    const fin = (z0, z1, tip, out, t, c) => {
      const s = new THREE.Shape([new THREE.Vector2(z0, R - 0.03), new THREE.Vector2(z1, R - 0.03), new THREE.Vector2(z1, out), new THREE.Vector2(tip, out)]);
      add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2).rotateY(-PI / 2).rotateZ(PI / 4 + (k * PI) / 2), c);
    };
    if (from < 3) fin(3.2, 4.6, 4.05, 0.86, 0.045, red);
    if (from < -1) fin(-0.9, -0.2, -0.5, 0.68, 0.035, 0x2a2c2e);
  }
  // hatches, and a conduit down its side
  if (from < -2) {
    add(box(R - 0.01, 0.06, -2.5, 0.04, 0.3, 0.5), 0x8d9189);
    add(box(-R + 0.01, 0.06, -2.5, 0.04, 0.3, 0.5), 0x8d9189);
  }
  if (from < 1) for (const s of [-1, 1]) add(box(s * (R + 0.01), -0.12, 1.2, 0.05, 0.09, 3.8), 0x70746d);
  return l;
}
let whole = null, wreck = null;
const mesh = (list) => {
  const g = mergeGeometries(list);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
};
/** { root, blow(gone) } */
export function createMissile() {
  whole ||= mesh([...trailer(0), ...cradle(0, true), ...missile(-9, 0)]);
  const root = new THREE.Mesh(whole, mat());
  root.castShadow = root.receiveShadow = true;
  return {
    root,
    blow(gone) {
      if (gone) {
        if (!wreck) {
          // (what is left of it: broken off before the middle, the back of it down on the trailer's edge, and pieces of skin about)
          const tail = missile(0.4, 0.9).map((g) => g.translate(0, -1.84, -2.6).rotateX(0.16).rotateZ(0.1).translate(0.3, 1.66, 2.6));
          const bits = Array.from({ length: 11 }, (_, i) => {
            const a = i * 2.4, r = 1.7 + (i % 4) * 0.7;
            return tint(new THREE.CylinderGeometry(0.47, 0.47, 0.5 + (i % 3) * 0.3, 8, 1, true, 0, 1 + (i % 3) * 0.4).rotateZ(PI / 2 + (i % 2) * 0.4).rotateY(a).translate(Math.cos(a) * r * 0.8, -0.18, Math.sin(a) * r * 1.6 - 1.4), i % 3 ? 0xd9dbd3 : 0xb3271d, 0.75);
          });
          wreck = mesh([...trailer(0.95), ...cradle(0.95, false), ...tail, ...bits]);
        }
        root.geometry = wreck;
      } else root.geometry = whole;
    },
  };
}
