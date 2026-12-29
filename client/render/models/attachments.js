// What a gun is given in the loadout besides the red dot and the silencer (shared/attach.js; those two, the laser and the torch are
// fittings.js, which hangs all of it on a gun): the holo sight, the combat scope, the compensator, the long barrel, the hand stop, the bipod
// and what goes under a magazine. Every one is built about where it is fixed: a sight about the point that is looked through, a muzzle about
// the muzzle, what goes under the barrel from y 0 down, a magazine's about the middle of its floor with -Y away from it.
import * as THREE from 'three';

const std = (color, specular, shininess) => new THREE.MeshPhongMaterial({ color, specular, shininess });
let mat = null;
const mats = () =>
  (mat ||= {
    dark: std(0x46494f, 0x7a8088, 46),
    rubber: std(0x26282b, 0x303336, 12),
    metal: std(0x85898f, 0xb0b6be, 60),
    hole: new THREE.MeshBasicMaterial({ color: 0x050505 }),
    glass: new THREE.MeshPhongMaterial({ color: 0x2a3034, specular: 0x1a1512, shininess: 90, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    // (a scope's lens seen from the outside, where nobody looks through it)
    lens: std(0x16283a, 0x9fc4ff, 120),
    lit: new THREE.MeshBasicMaterial({ color: 0xff1206, fog: false, toneMapped: false, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }),
  });
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const tube = (r0, r1, l, x, y, z, seg = 22) => new THREE.CylinderGeometry(r0, r1, l, seg).rotateX(Math.PI / 2).translate(x, y, z); // (r0 its far end)
const pipe = (r, l, z, seg = 26) => new THREE.CylinderGeometry(r, r, l, seg, 1, true).rotateX(Math.PI / 2).translate(0, 0, z);
const knob = (r, l, x, y, z) => new THREE.CylinderGeometry(r, r, l, 14).rotateZ(Math.PI / 2).translate(x, y, z);
const add = (g, m, ...list) => list.forEach((b) => g.add(new THREE.Mesh(b, m)));
// a rounded frame: a w x h opening in a wall t thick, d deep
function frame(w, h, t, d, r) {
  const path = (P, a, b, q) => {
    const p = new P(), x = a / 2, y = b / 2;
    p.moveTo(-x + q, -y);
    p.lineTo(x - q, -y);
    p.quadraticCurveTo(x, -y, x, -y + q);
    p.lineTo(x, y - q);
    p.quadraticCurveTo(x, y, x - q, y);
    p.lineTo(-x + q, y);
    p.quadraticCurveTo(-x, y, -x, y - q);
    p.lineTo(-x, -y + q);
    p.quadraticCurveTo(-x, -y, -x + q, -y);
    return p;
  };
  const s = path(THREE.Shape, w + t * 2, h + t * 2, r + t * 0.6);
  s.holes.push(path(THREE.Path, w, h, r));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -d / 2);
}
const foot = (g) => add(g, mats().dark, box(0.027, 0.012, 0.05, 0, -0.0345, 0.002), box(0.033, 0.007, 0.011, 0, -0.037, -0.014), box(0.033, 0.007, 0.011, 0, -0.037, 0.018));

// view: in our own hands, where what shines on the glass is seen (lit while it is aimed through: ViewModel.update)
function holo(view) {
  const g = new THREE.Group(), m = mats();
  foot(g);
  add(g, m.dark, frame(0.044, 0.033, 0.0021, 0.012, 0.003).translate(0, 0, -0.012), box(0.04, 0.011, 0.044, 0, -0.0242, 0), box(0.034, 0.004, 0.02, 0, -0.0196, 0.01));
  add(g, m.rubber, box(0.009, 0.003, 0.004, -0.009, -0.0205, 0.0215), box(0.009, 0.003, 0.004, 0.009, -0.0205, 0.0215));
  add(g, m.metal, knob(0.0042, 0.054, 0, -0.026, -0.006));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.033), m.glass);
  glass.position.z = -0.012;
  g.add(glass);
  if (view) {
    const o = new THREE.Group();
    o.position.z = -0.0105;
    add(o, m.lit, new THREE.RingGeometry(0.0058, 0.0063, 48), new THREE.CircleGeometry(0.0005, 16), ...[0, 1, 2, 3].map((k) => new THREE.PlaneGeometry(0.0004, 0.0016).translate(0, 0.0069, 0).rotateZ((k * Math.PI) / 2)));
    o.visible = false;
    g.userData.lit = [o];
    g.add(o);
  }
  return g;
}
function scope(view) {
  const g = new THREE.Group(), m = mats();
  foot(g);
  const wall = new THREE.MeshPhongMaterial({ color: 0x1a1c1f, specular: 0x222428, shininess: 10, side: THREE.BackSide });
  add(g, m.dark, pipe(0.0236, 0.03, -0.01), box(0.026, 0.012, 0.05, 0, -0.0265, 0));
  add(g, wall, pipe(0.0222, 0.0298, -0.01));
  for (const [z, r] of [[0.005, 0.0246], [-0.025, 0.0246]]) add(g, m.dark, new THREE.TorusGeometry(r - 0.0015, 0.0016, 8, 40).translate(0, 0, z));
  add(g, m.dark, new THREE.CylinderGeometry(0.006, 0.0068, 0.008, 16).translate(0, 0.0265, -0.01), knob(0.006, 0.008, 0.0265, 0, -0.01));
  add(g, m.metal, new THREE.CylinderGeometry(0.0046, 0.0046, 0.003, 14).translate(0, 0.0315, -0.01), knob(0.0046, 0.003, 0.0315, 0, -0.01));
  if (view) {
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.0222, 36), m.glass);
    glass.position.z = -0.024;
    g.add(glass);
    // (a chevron, and the ticks under it for further off)
    const o = new THREE.Group(), chev = new THREE.Shape([[0, 0], [0.0017, -0.0021], [0.0011, -0.0021], [0, -0.0008], [-0.0011, -0.0021], [-0.0017, -0.0021]].map(([x, y]) => new THREE.Vector2(x, y)));
    o.position.z = -0.0235;
    add(o, m.lit, new THREE.ShapeGeometry(chev), ...[0.0042, 0.0062, 0.0082].map((y, k) => new THREE.PlaneGeometry(0.0034 - k * 0.0008, 0.00028).translate(0, -y, 0)), new THREE.PlaneGeometry(0.00022, 0.0052).translate(0, -0.0058, 0));
    o.visible = false;
    g.userData.lit = [o];
    g.add(o);
  } else for (const [z, back] of [[-0.0245, true], [0.0045, false]]) {
    const l = new THREE.CircleGeometry(0.0222, 28);
    if (back) l.rotateY(Math.PI);
    add(g, m.lens, l.translate(0, 0, z));
  }
  return g;
}
const bore = (r, z) => new THREE.CircleGeometry(r, 16).rotateY(Math.PI).translate(0, 0, z);
function comp(small) {
  const g = new THREE.Group(), m = mats();
  add(g, m.dark, tube(0.0138, 0.0138, 0.046, 0, 0, -0.029, 8), tube(0.0118, 0.0138, 0.007, 0, 0, -0.0555, 8), tube(0.0145, 0.0125, 0.01, 0, 0, -0.003, 8));
  // (its ports: up, and out to both sides)
  add(g, m.hole, ...[-0.018, -0.03, -0.042].flatMap((z) => [box(0.011, 0.0022, 0.0062, 0, 0.0122, z), box(0.0022, 0.012, 0.0062, 0.0122, 0, z), box(0.0022, 0.012, 0.0062, -0.0122, 0, z)]), bore(0.006, -0.0592));
  if (small) g.scale.set(0.84, 0.84, 0.8);
  return g;
}
function long() {
  const g = new THREE.Group(), m = mats();
  add(g, m.dark, tube(0.0098, 0.0098, 0.12, 0, 0, -0.062), tube(0.0135, 0.0135, 0.018, 0, 0, -0.006), tube(0.0125, 0.0125, 0.016, 0, 0, -0.124));
  add(g, m.metal, ...[0, 1, 2, 3, 4, 5].map((k) => box(0.0024, 0.0022, 0.086, 0, 0.0092, -0.066).rotateZ((k * Math.PI) / 3)));
  add(g, m.hole, bore(0.0058, -0.1322));
  return g;
}
function handStop() {
  const g = new THREE.Group(), m = mats();
  const s = new THREE.Shape([[0.03, 0], [-0.022, 0], [-0.017, -0.012], [-0.006, -0.036], [0.003, -0.037], [0.007, -0.02], [0.02, -0.009]].map(([z, y]) => new THREE.Vector2(z, y)));
  add(g, m.rubber, new THREE.ExtrudeGeometry(s, { depth: 0.017, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0022, bevelSegments: 2 }).translate(0, 0, -0.0085).rotateY(-Math.PI / 2));
  add(g, m.dark, box(0.026, 0.006, 0.054, 0, 0.0005, 0.003));
  add(g, m.metal, knob(0.003, 0.0275, 0, 0.0005, 0.02), knob(0.003, 0.0275, 0, 0.0005, -0.014));
  return g;
}
// (folded: its legs forward, along under the barrel)
function bipod() {
  const g = new THREE.Group(), m = mats();
  add(g, m.dark, box(0.03, 0.013, 0.034, 0, -0.004, 0), box(0.04, 0.009, 0.014, 0, -0.012, -0.006));
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    add(leg, m.dark, tube(0.0052, 0.0058, 0.075, 0, 0, -0.04));
    add(leg, m.metal, tube(0.0036, 0.0036, 0.05, 0, 0, -0.1), ...[-0.086, -0.096, -0.106].map((z) => tube(0.0043, 0.0043, 0.003, 0, 0, z)));
    add(leg, m.rubber, tube(0.0066, 0.0062, 0.014, 0, 0, -0.128));
    leg.position.set(s * 0.016, -0.014, -0.006);
    leg.rotation.set(0.05, -s * 0.05, 0);
    g.add(leg);
  }
  add(g, m.metal, knob(0.0042, 0.046, 0, -0.012, -0.006));
  return g;
}
// under a magazine whose floor is w wide and d deep
function extended(w, d) {
  const g = new THREE.Group(), m = mats(), L = Math.max(0.03, d * 0.75);
  add(g, m.dark, box(w * 1.12, L, d * 1.05, 0, -L / 2 + 0.01, 0));
  add(g, m.rubber, box(w * 1.24, 0.008, d * 1.13, 0, -L + 0.008, 0), box(w * 1.2, 0.005, d * 1.1, 0, 0.008, 0));
  add(g, m.dark, ...[-0.25, 0.25].map((k) => box(w * 1.2, L * 0.62, d * 0.09, 0, -L / 2 + 0.008, d * k)));
  return g;
}
function fast(w, d) {
  const g = new THREE.Group(), m = mats(), r = Math.min(0.016, d * 0.3);
  add(g, m.rubber, box(w * 1.18, 0.012, d * 1.08, 0, -0.002, 0), new THREE.TorusGeometry(r, 0.0032, 8, 20, Math.PI).rotateX(Math.PI).rotateY(Math.PI / 2).translate(0, -0.006, 0));
  return g;
}

/** One of them. small: for a pistol; size: [w, d] of a magazine's floor; view: in our own hands */
export function buildPart(slot, k, { small = false, view = false, size = [0.024, 0.055] } = {}) {
  if (slot === 'optic') return k === 2 ? holo(view) : scope(view);
  if (slot === 'muzzle') return k === 2 ? comp(small) : long();
  if (slot === 'grip') return k === 1 ? handStop() : bipod();
  return k === 1 ? fast(...size) : extended(...size);
}
export const MUZZLE_LONG = [0, 0.14, 0.055, 0.13]; // m each puts the muzzle further out

// the underside of a gun at z, of what is near its middle. geos: [{ geometry, base }]
export function underAt(geos, z) {
  let low = 9;
  for (const { geometry, base } of geos) {
    const P = geometry.attributes.position, ix = geometry.index, n = ix ? ix.count : P.count, at = (k) => (ix ? ix.getX(k) : k), z0 = z - base.z;
    for (let k = 0; k < n; k += 3) for (let j = 0; j < 3; j++) {
      const a = at(k + j), b = at(k + ((j + 1) % 3)), za = P.getZ(a), zb = P.getZ(b);
      if (za < z0 === zb < z0) continue;
      const t = (z0 - za) / (zb - za), x = P.getX(a) + (P.getX(b) - P.getX(a)) * t + base.x;
      if (Math.abs(x) < 0.02) low = Math.min(low, P.getY(a) + (P.getY(b) - P.getY(a)) * t + base.y);
    }
  }
  return low;
}
// a magazine's floor: { at, q, size }, at its middle, turned as the magazine leans
export function floorOf(geometry) {
  const P = geometry.attributes.position, ix = geometry.index, n = ix ? ix.count : P.count, at = (k) => (ix ? ix.getX(k) : k);
  let low = 9, top = -9;
  for (let k = 0; k < n; k++) [low, top] = [Math.min(low, P.getY(at(k))), Math.max(top, P.getY(at(k)))];
  // (the middle of a slice of it at a height, by the edges that cross it)
  const slice = (y) => {
    let [x0, x1, z0, z1] = [9, -9, 9, -9];
    for (let k = 0; k < n; k += 3) for (let j = 0; j < 3; j++) {
      const a = at(k + j), b = at(k + ((j + 1) % 3)), ya = P.getY(a), yb = P.getY(b);
      if (ya < y === yb < y) continue;
      const t = (y - ya) / (yb - ya), x = P.getX(a) + (P.getX(b) - P.getX(a)) * t, z = P.getZ(a) + (P.getZ(b) - P.getZ(a)) * t;
      [x0, x1, z0, z1] = [Math.min(x0, x), Math.max(x1, x), Math.min(z0, z), Math.max(z1, z)];
    }
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
  };
  const h = Math.min(0.09, (top - low) * 0.5), a = slice(low + h * 0.35), b = slice(low + h);
  const down = new THREE.Vector3(0, -h * 0.65, a.z - b.z).normalize();
  // (from the lower slice on along its lean, to the lowest there is of it)
  const reach = h * 0.35 / Math.max(0.3, -down.y);
  return { at: new THREE.Vector3(a.x, low + h * 0.35, a.z).addScaledVector(down, reach), q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), down), size: [a.w, a.d * -down.y] };
}
