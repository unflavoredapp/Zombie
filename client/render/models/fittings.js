// What a survivor makes to go on a gun, seen (shared/defs/mods.js): its paint, a red dot sight on top and a laser under
// the barrel, on the gun in our own hands (fitView) and in anyone's (fitWorld); and the colour of a pack on a back.
import * as THREE from 'three';
import { atLevel, wholeOf } from '../lighter.js';
import { FIT, SKINS, DYES, LENSES, ITEM, WEAPONS, isFirearm } from '../../../shared/defs.js';
import { camoMaterial, wear } from './camo.js';
import { ROUNDS } from '../../../shared/rounds.js';
import { partIn } from '../../../shared/attach.js';
import { buildPart, underAt, floorOf } from './attachments.js';

// Where a gun carries its red dot, and which of its own sights come off for it. z: the middle of the optic along the gun, over
// the receiver; view: how far it is from the eye, aimed; cut: [lowest y, z from, z to], up: a riser under it, to see over what is ahead; the iron sights - whatever separate
// piece of the model lies wholly inside goes (the block or rail under it stays). How high it sits is measured off the model
const OPTIC = {
  [ITEM.AK47]: { z: -0.06, view: 0.15, up: 0.011, cut: [[0.108, -0.217, -0.156], [0.076, -0.56, -0.513]] },
  [ITEM.M4A1]: { z: -0.045, view: 0.15, cut: [[0.0989, 0.024, 0.06], [0.0585, -0.376, -0.336]] },
  [ITEM.HONEY_BADGER]: { z: -0.05, view: 0.15, cut: [] },
  [ITEM.MP5]: { z: -0.05, view: 0.15, cut: [[0.0855, -0.346, -0.324], [0.0815, 0.029, 0.061]] },
  [ITEM.SHOTGUN]: { z: -0.15, view: 0.17, cut: [[0.044, -0.768, -0.76]] },
  [ITEM.DB_SHOTGUN]: { z: -0.095, view: 0.17, cut: [[0.032, -0.69, -0.682]] },
  [ITEM.CROSSBOW]: { z: -0.186, view: 0.17, cut: [[0.0185, -0.518, -0.51], [0.0515, -0.173, -0.165]] },
  [ITEM.PISTOL]: { z: -0.012, view: 0.26, small: true, cut: [[0.0785, -0.2, 0.02]] },
  [ITEM.DEAGLE]: { z: -0.012, view: 0.26, small: true, cut: [[0.088, -0.244, -0.226], [0.0885, -0.003, 0.008]] },
  [ITEM.REVOLVER]: { z: -0.045, view: 0.26, small: true, cut: [[0.0795, -0.187, -0.171], [0.0828, -0.009, 0.003]] },
};
const FOOT = 0.0405; // from the dot down to the underside of its clamp

// `geo` without the pieces inside any of the boxes; base: where the part stands on the gun. The same one when nothing goes
function without(geo, boxes, base = { x: 0, y: 0, z: 0 }) {
  const P = geo.attributes.position;
  const ix = geo.index;
  const n = ix ? ix.count : P.count;
  const at = (k) => (ix ? ix.getX(k) : k);
  const ids = new Map();
  const up = [];
  const root = (a) => {
    while (up[a] !== a) a = up[a] = up[up[a]];
    return a;
  };
  // (corners in the same place are one: a piece is all the faces that touch)
  const corner = (k) => {
    const i = at(k);
    const key = `${Math.round(P.getX(i) * 2e5)},${Math.round(P.getY(i) * 2e5)},${Math.round(P.getZ(i) * 2e5)}`;
    let o = ids.get(key);
    if (o === undefined) {
      ids.set(key, (o = up.length));
      up.push(o);
    }
    return o;
  };
  const own = new Uint32Array(n);
  for (let k = 0; k < n; k++) own[k] = corner(k);
  for (let k = 0; k < n; k += 3) {
    up[root(own[k + 1])] = root(own[k]);
    up[root(own[k + 2])] = root(own[k]);
  }
  const span = new Map();
  for (let k = 0; k < n; k++) {
    const q = root(own[k]);
    const y = P.getY(at(k)) + base.y;
    const z = P.getZ(at(k)) + base.z;
    const s = span.get(q);
    if (!s) span.set(q, [y, z, z]);
    else {
      s[0] = Math.min(s[0], y);
      s[1] = Math.min(s[1], z);
      s[2] = Math.max(s[2], z);
    }
  }
  const keep = [];
  for (let k = 0; k < n; k += 3) {
    const [y, z0, z1] = span.get(root(own[k]));
    if (!boxes.some((b) => y >= b[0] && z0 >= b[1] && z1 <= b[2])) keep.push(at(k), at(k + 1), at(k + 2));
  }
  if (keep.length === n) return geo;
  const g = new THREE.BufferGeometry();
  for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name]);
  g.setIndex(keep);
  return g;
}
// the gun's top under the optic
function topAt(geo, z, small, base = { x: 0, y: 0, z: 0 }) {
  const P = geo.attributes.position;
  const ix = geo.index;
  const h = small ? 0.02 : 0.025;
  let top = -1;
  // (by its faces, so that one long flat one that only has corners far off counts)
  const n = ix ? ix.count : P.count;
  for (let k = 0; k < n; k += 3) {
    let [y1, z0, z1, x0, x1] = [-9, 9, -9, 9, -9];
    for (let j = 0; j < 3; j++) {
      const i = ix ? ix.getX(k + j) : k + j;
      y1 = Math.max(y1, P.getY(i) + base.y);
      z0 = Math.min(z0, P.getZ(i) + base.z);
      z1 = Math.max(z1, P.getZ(i) + base.z);
      x0 = Math.min(x0, P.getX(i) + base.x);
      x1 = Math.max(x1, P.getX(i) + base.x);
    }
    if (z0 < z + h && z1 > z - h && x0 < 0.008 && x1 > -0.008) top = Math.max(top, y1);
  }
  return top;
}

const painted = new Map();
// `base` in another colour, its own shader kept; the same one every time it is asked for
export function tinted(base, color, bright = 1) {
  const key = `${base.uuid}|${color}|${bright}`;
  let m = painted.get(key);
  if (!m) {
    m = base.clone();
    m.onBeforeCompile = base.onBeforeCompile;
    m.customProgramCacheKey = base.customProgramCacheKey;
    m.color.setHex(color).multiplyScalar(bright);
    painted.set(key, m);
  }
  return m;
}
// ...and as somebody of the other side is seen: never lost in a dark corner (their own colours, a little lit from within), with a warm edge of
// light round them. It is on their body and nowhere else: a wall between hides it as it hides them
const foes = new Map();
export function foeOf(base) {
  let m = foes.get(base.uuid);
  if (m) return m;
  m = base.clone();
  const own = base.customProgramCacheKey();
  m.customProgramCacheKey = () => `${own}|foe`;
  m.onBeforeCompile = (shader, r) => {
    base.onBeforeCompile(shader, r);
    if (!shader.fragmentShader.includes('#include <opaque_fragment>')) throw new Error('foeOf: no opaque_fragment');
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `{
        float fE = 1.0 - clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 );
        outgoingLight = max( outgoingLight, diffuseColor.rgb * 0.34 + 0.018 ) + vec3( 1.0, 0.36, 0.10 ) * ( 0.05 + 0.75 * fE * fE * fE );
      }
      #include <opaque_fragment>`
    );
  };
  foes.set(base.uuid, m);
  return m;
}
const paintOf = (base, skin) => (SKINS[skin] ? camoMaterial(base, skin) : base);
export const TORCH = 8; // a torch, beside them too (its holder's own choice: controls.js [J])
export const CAN = 4; // a silencer, beside the FIT bits (told with them: tellStyles)

let geo = null;
// a rounded box in outline (w x h, corners r), on a Shape or a hole's Path
function outline(P, w, h, r, y = 0) {
  const p = new P();
  const [x0, x1, y0, y1] = [-w / 2, w / 2, y - h / 2, y + h / 2];
  p.moveTo(x0 + r, y0);
  p.lineTo(x1 - r, y0);
  p.quadraticCurveTo(x1, y0, x1, y0 + r);
  p.lineTo(x1, y1 - r);
  p.quadraticCurveTo(x1, y1, x1 - r, y1);
  p.lineTo(x0 + r, y1);
  p.quadraticCurveTo(x0, y1, x0, y1 - r);
  p.lineTo(x0, y0 + r);
  p.quadraticCurveTo(x0, y0, x0 + r, y0);
  return p;
}
function shared() {
  if (geo) return geo;
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const tube = (r0, r1, l, x, y, z, seg = 18) => new THREE.CylinderGeometry(r0, r1, l, seg).rotateX(Math.PI / 2).translate(x, y, z);
  const knob = (r, l, x, y, z) => new THREE.CylinderGeometry(r, r, l, 12).rotateZ(Math.PI / 2).translate(x, y, z);
  // the reflex sight's hood: a rounded frame, thin at the sides and heavier below, its edges broken
  const hood = outline(THREE.Shape, 0.0452, 0.0402, 0.008, 0.0008);
  hood.holes.push(outline(THREE.Path, 0.0408, 0.0352, 0.0066, 0.0012));
  const frame = new THREE.ExtrudeGeometry(hood, { depth: 0.009, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0009, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -0.0125);
  const lens = new THREE.ShapeGeometry(outline(THREE.Shape, 0.0412, 0.0356, 0.0066, 0.0012), 6);
  const can = [];
  can.push(tube(0.0165, 0.0165, 0.128, 0, 0, -0.074, 22), tube(0.0135, 0.0165, 0.008, 0, 0, -0.142, 22), tube(0.0175, 0.0155, 0.016, 0, 0, -0.004, 22));
  for (let i = 0; i < 5; i++) can.push(tube(0.0174, 0.0174, 0.0045, 0, 0, -0.026 - i * 0.012, 22));
  geo = {
    dot: [frame, box(0.029, 0.006, 0.036, 0, -0.0228, 0), box(0.022, 0.011, 0.034, 0, -0.031, 0.002), box(0.031, 0.006, 0.01, 0, -0.0375, -0.008), box(0.031, 0.006, 0.01, 0, -0.0375, 0.016)],
    trim: [knob(0.0034, 0.004, 0.0165, -0.0225, -0.004), knob(0.0036, 0.036, 0, -0.0375, -0.008), knob(0.0036, 0.036, 0, -0.0375, 0.016), box(0.008, 0.002, 0.006, 0, -0.0192, 0.012)],
    glass: lens,
    point: new THREE.CircleGeometry(0.0006, 18),
    halo: new THREE.CircleGeometry(0.0012, 20),
    // the laser: a box in two halves on a clamp, two windows in front, a switch on top
    laser: [box(0.021, 0.02, 0.054, 0, 0, 0), box(0.0225, 0.0045, 0.044, 0, 0.0015, 0.001), box(0.012, 0.009, 0.026, -0.0125, 0.003, 0.004), tube(0.0056, 0.0056, 0.008, 0.0045, 0.0035, -0.03), tube(0.0044, 0.0044, 0.006, -0.005, -0.0045, -0.029)],
    laserTrim: [box(0.007, 0.0028, 0.012, 0, 0.0112, 0.008), tube(0.0032, 0.0032, 0.004, 0, 0, 0.029), knob(0.003, 0.0235, 0, -0.004, 0.016)],
    lens: new THREE.CircleGeometry(0.0038, 14),
    can,
    bore: new THREE.CircleGeometry(0.0062, 16),
    black: new THREE.MeshBasicMaterial({ color: 0x030303 }),
    dark: new THREE.MeshPhongMaterial({ color: 0x4b4e54, specular: 0x7a8088, shininess: 46 }),
    metal: new THREE.MeshPhongMaterial({ color: 0x85898f, specular: 0xb0b6be, shininess: 60 }),
    // (the coating on the glass: next to nothing, whatever light is on it: clear to look through)
    glassMat: new THREE.MeshPhongMaterial({ color: 0x2a3034, specular: 0x1a1512, shininess: 90, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    red: new THREE.MeshBasicMaterial({ color: 0xff1206, fog: false, toneMapped: false, side: THREE.DoubleSide }),
    haloMat: new THREE.MeshBasicMaterial({ color: 0xff1a08, transparent: true, opacity: 0.28, depthWrite: false, fog: false, toneMapped: false }),
  };
  return geo;
}
const meshes = (g, list, mat) => {
  for (const b of list) g.add(new THREE.Mesh(b, mat));
};
function redDot(view) {
  const s = shared();
  const g = new THREE.Group();
  meshes(g, s.dot, s.dark);
  meshes(g, s.trim, s.metal);
  const glass = new THREE.Mesh(s.glass, s.glassMat);
  glass.position.z = -0.009;
  g.add(glass);
  if (view) {
    // the dot, on the glass, and nothing else: lit only while it is aimed through (ViewWeapon.update)
    g.userData.lit = [];
    for (const [q, m, z] of [[s.halo, s.haloMat, -0.0075], [s.point, s.red, -0.007]]) {
      const p = new THREE.Mesh(q, m);
      p.position.z = z;
      p.visible = false;
      p.userData.z = z;
      g.userData.lit.push(p);
      g.add(p);
    }
  }
  return g;
}
function riser(g, up) {
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.022, up + 0.004, 0.04).translate(0, -FOOT - up / 2, 0.004), shared().dark));
}
function laser() {
  const s = shared();
  const g = new THREE.Group();
  meshes(g, s.laser, s.dark);
  meshes(g, s.laserTrim, s.metal);
  const l = new THREE.Mesh(s.lens, s.red);
  l.position.set(0.0045, 0.0035, -0.0342);
  l.rotation.y = Math.PI;
  g.add(l);
  return g;
}
// the torch: a finned tube in a ring clamp on the left of the barrel, its glass lit while it is on
function torch() {
  const s = shared();
  const tube = (r0, r1, l, z) => new THREE.CylinderGeometry(r0, r1, l, 18).rotateX(Math.PI / 2).translate(0, 0, z);
  const g = new THREE.Group();
  meshes(g, [tube(0.0105, 0.0105, 0.07, 0.02), tube(0.0145, 0.0115, 0.022, -0.024), tube(0.0145, 0.0145, 0.008, -0.038), ...[0, 1, 2].map((k) => tube(0.012, 0.012, 0.003, 0.004 + k * 0.007)), new THREE.BoxGeometry(0.02, 0.012, 0.018).translate(0.013, 0, 0.024)], s.dark);
  meshes(g, [tube(0.0068, 0.0068, 0.006, 0.058)], s.metal);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 18).rotateY(Math.PI).translate(0, 0, -0.0424), new THREE.MeshBasicMaterial({ color: 0xfff6dc }));
  g.add(glass);
  g.userData.glass = glass;
  g.userData.body = s.dark;
  return g;
}
const torchAt = (o, muzzle) => o.position.set(muzzle.x - 0.024, muzzle.y - 0.006, muzzle.z + 0.12);
function silencer(small) {
  const s = shared();
  const g = new THREE.Group();
  meshes(g, s.can, s.dark);
  const b = new THREE.Mesh(s.bore, s.black);
  b.position.z = -0.1462;
  b.rotation.y = Math.PI;
  g.add(b);
  if (small) g.scale.set(0.86, 0.86, 0.8);
  return g;
}
/** An attachment by itself, to be shown (ui/gunstage.js): k of a slot (shared/attach.js), or the torch */
export const loose = (slot, k) => (slot === 'light' ? torch() : slot === 'optic' && k === 1 ? redDot(false) : slot === 'muzzle' && k === 1 ? silencer(false) : buildPart(slot, k));
/** where a red dot goes along this gun, or null for one that takes none */
export const dotAt = (item) => OPTIC[item]?.z ?? null;
export const CAN_LONG = 0.14; // m the muzzle is further out with one on
const LASER_BACK = 0.09; // m behind the muzzle, beside the barrel's right
const laserAt = (o, muzzle) => o.position.set(muzzle.x + 0.021, muzzle.y - 0.004, muzzle.z + LASER_BACK);

// the bullets of each kind of round, in its colour (shared/rounds.js): the gun's own material, so that they are lit as it is, its colour
// over the copper the tips are drawn in (magRounds)
const COPPER = [1.35, 0.72, 0.42];
const _tips = new Map();
function tipMaterial(base, round) {
  const r = ROUNDS[round];
  if (!round || !r) return base;
  if (!_tips.has(round)) {
    const m = base.clone();
    m.onBeforeCompile = base.onBeforeCompile;
    m.customProgramCacheKey = base.customProgramCacheKey;
    const c = new THREE.Color(r.tip);
    m.color.setRGB((c.r * 2.4) / COPPER[0], (c.g * 2.4) / COPPER[1], (c.b * 2.4) / COPPER[2]);
    _tips.set(round, m);
  }
  return _tips.get(round);
}

/**
 * The gun in our own hands. v: the view model's item (ViewWeapon._getItemView), fit: FIT bits and CAN, and over them (<< 8) what else is on it (shared/attach.js), skin: a camo or 0.
 * Returns what the eye is brought to while aiming when that is not the gun's own sights: { y, z, view }, or null.
 */
export function fitView(v, fit, skin, round = 0, lamp = null) {
  if (!v || !isFirearm(v.itemId)) return null;
  const f = (v.fittings ||= { dot: null, laser: null, can: null, base: Object.values(v.parts)[0].material, plain: {}, cut: null, at: null });
  const mat = paintOf(f.base, skin);
  for (const n in v.parts) if (!['shell', 'round', 'rounds', 'tips'].includes(n)) v.parts[n].material = mat;
  if (v.parts.tips && f.round !== round) {
    f.round = round;
    v.parts.tips.material = tipMaterial(f.base, round);
  }
  const { muzzle } = v.meta;
  const o = OPTIC[v.itemId];
  const dot = !!(fit & FIT.DOT && o);
  if (dot && !f.dot) {
    f.cut = {};
    let on = null;
    let top = -1;
    for (const n in v.parts) {
      if (['shell', 'round', 'rounds', 'tips', 'arrow', 'case', 'loader', 'stringL', 'stringR'].includes(n)) continue;
      const m = v.parts[n];
      f.plain[n] = m.geometry;
      f.cut[n] = without(m.geometry, o.cut, m.userData.base);
      const y = topAt(f.cut[n], o.z, o.small, m.userData.base);
      if (y > top && n !== 'hammer' && n !== 'charge') [top, on] = [y, m];
    }
    const k = o.small ? 0.8 : 1;
    f.at = { y: top + (FOOT - 0.001) * k + (o.up || 0), z: o.z, view: o.view };
    f.dot = redDot(true);
    if (o.up) riser(f.dot, o.up);
    f.dot.scale.setScalar(k);
    f.dot.position.set(0, f.at.y, o.z).sub(on.userData.base); // (on the part it is clamped to: it rides back with a pistol's slide)
    on.add(f.dot);
  }
  if (f.dot) for (const n in f.cut) v.parts[n].geometry = dot ? f.cut[n] : f.plain[n];
  if (fit & FIT.LASER && !f.laser && muzzle) laserAt((f.laser = laser()), muzzle), v.root.add(f.laser);
  if (fit & CAN && !f.can && muzzle) (f.can = silencer(v.cfg.kind === 'pistol')).position.copy(muzzle), v.root.add(f.can);
  if (fit & TORCH && !f.torch && muzzle) torchAt((f.torch = torch()), muzzle), v.root.add(f.torch);
  if (f.torch) f.torch.visible = !!(fit & TORCH), dressTorch(f.torch, lamp);
  if (f.can) f.can.visible = !!(fit & CAN);
  // (another optic stands where the dot would)
  const optic = dot ? (fit >> 8) & 3 || 1 : 0;
  f.hung ||= {};
  if (optic > 1 && !f.hung[`optic${optic}`]) {
    const g = (f.hung[`optic${optic}`] = buildPart('optic', optic, { view: true }));
    if (o.up) riser(g, o.up);
    g.position.copy(f.dot.position);
    f.dot.parent.add(g);
  }
  if (f.dot) f.dot.visible = optic === 1;
  for (const k of [2, 3]) if (f.hung[`optic${k}`]) f.hung[`optic${k}`].visible = optic === k;
  f.lit = optic ? (optic === 1 ? f.dot : f.hung[`optic${optic}`]).userData.lit : null;
  hang(f.hung, fit >> 8, v.itemId, v.root, muzzle, v.lGrip?.p || v.meta.leftHand, () => Object.entries(v.parts).filter(([n]) => !['shell', 'round', 'rounds', 'tips', 'loader', 'case', 'mag'].includes(n)).map(([, m]) => ({ geometry: m.geometry, base: m.userData.base })), v.parts.mag);
  if (f.laser) f.laser.visible = !!(fit & FIT.LASER);
  return dot ? f.at : null;
}

// what else is on it (attachments.js), made the first time: at the muzzle, under the barrel ahead of the hand, and on the magazine, which it
// comes out with. bits: attach.js; under(): the gun's own geometry, as underAt takes it
function hang(hung, bits, item, root, muzzle, hand, under, mag) {
  const small = WEAPONS[item].slot === 1;
  for (const slot of ['muzzle', 'grip', 'mag']) {
    const k = slot === 'muzzle' && partIn(bits, slot) === 1 ? 0 : partIn(bits, slot); // (the silencer is not one of these)
    const key = slot + k;
    if (k && !hung[key]) {
      let g = null;
      if (slot === 'muzzle' && muzzle) (g = buildPart(slot, k, { small })).position.copy(muzzle), root.add(g);
      if (slot === 'grip' && muzzle) {
        const z = Math.max(muzzle.z + (k === 2 ? 0.15 : 0.07), (hand?.z ?? -0.25) - (k === 2 ? 0.115 : 0.095));
        g = buildPart(slot, k);
        g.position.set(0, underAt(under(), z), z);
        root.add(g);
      }
      if (slot === 'mag' && mag) {
        const at = floorOf(mag.geometry);
        g = buildPart(slot, k, { size: at.size });
        g.position.copy(at.at);
        g.quaternion.copy(at.q);
        mag.add(g);
      }
      hung[key] = g;
    }
    for (const n of [1, 2, 3]) if (hung[slot + n]) hung[slot + n].visible = n === k;
  }
}

// the torch's glass in its light's colour, and its body in a camo. lamp: { lens, paint }, items or 0
function dressTorch(t, lamp) {
  const { lens = 0, paint = 0 } = lamp || {}, key = `${lens}|${paint}`;
  if (t.userData.key === key) return;
  t.userData.key = key;
  t.userData.glass.material.color.setHex(LENSES[lens] || 0xfff6dc);
  for (const m of t.children) if (m.material === t.userData.body) m.material = paintOf(shared().dark, paint);
  t.userData.body = paintOf(shared().dark, paint);
}

// All that hangs on a gun in the world, as one mesh in one material. A sight, a silencer and a torch are a couple of dozen small pieces: drawn one by
// one on sixteen guns they were more draw calls than the whole map. Its colours are the corners'; what shines by itself is only lighter
let oneMat = null;
const sets = new Map(); // item, fit and lamp -> { gun: the gun's own geometry under it, on: the rest or null }
const GEAR_FAR = 30; // m past which nobody sees a sight on a gun
const _c = new THREE.Color(), _m = new THREE.Matrix4();
function setOf(w, plain, fit, lamp) {
  const u = w.userData, key = `${u.itemId}|${fit}|${fit & TORCH ? lamp?.lens || 0 : 0}`;
  let s = sets.get(key);
  if (s) return s;
  const t = new THREE.Group(), body = new THREE.Mesh(plain), at = w.getObjectByName('muzzle');
  body.name = 'weaponMesh';
  t.userData = { itemId: u.itemId, leftHand: u.leftHand };
  t.add(body);
  if (at) t.add(at.clone(false));
  dressWorld(t, fit, lamp);
  t.updateMatrixWorld(true);
  const pos = [], nor = [], col = [];
  const walk = (o) => {
    if (!o.visible) return;
    if (o.isMesh && o !== body && !(o.material.transparent && o.material.opacity < 0.5)) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      _m.copy(o.matrixWorld);
      g.applyMatrix4(_m);
      _c.copy(o.material.color);
      if (o.material.isMeshBasicMaterial && _c.r > 0.2) _c.multiplyScalar(2.5);
      const n = g.attributes.position.count;
      for (let i = 0; i < n * 3; i++) pos.push(g.attributes.position.array[i]), nor.push(g.attributes.normal.array[i]);
      for (let i = 0; i < n; i++) col.push(_c.r, _c.g, _c.b);
      g.dispose();
    }
    o.children.forEach(walk);
  };
  walk(t);
  let on = null;
  if (pos.length) {
    on = new THREE.BufferGeometry();
    on.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    on.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    on.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  sets.set(key, (s = { gun: body.geometry, on }));
  return s;
}
/** What is on a gun in the world (weapons.js createWorldWeapon) */
export function fitWorld(w, fit, skin, lamp = null) {
  const mesh = w?.getObjectByName('weaponMesh');
  if (!mesh || !isFirearm(w.userData.itemId)) return;
  const u = w.userData;
  u.paintBase ||= mesh.material;
  u.plainGeo ||= wholeOf(mesh.geometry);
  wear(mesh, paintOf(u.paintBase, skin), u.paintBase);
  const s = setOf(w, u.plainGeo, fit, lamp);
  mesh.geometry = s.gun;
  if (s.on && !u.gear) {
    u.gear = new THREE.Mesh(s.on, (oneMat ||= new THREE.MeshLambertMaterial({ vertexColors: true })));
    u.gear.name = 'gear';
    w.add(u.gear);
  }
  if (u.gear) {
    u.gear.visible = !!s.on;
    if (s.on) u.gear.geometry = s.on;
    u.geared = !!s.on;
  }
}
/** d: how far they look to be, m */
export function gearSeen(w, d) {
  const mesh = w && (w.userData.worldMesh ||= w.getObjectByName('weaponMesh'));
  if (mesh) atLevel(mesh, d < 9 ? 0 : d < 24 ? 1 : 2);
  if (w?.userData.geared) w.userData.gear.visible = d < GEAR_FAR;
}

const worldCut = new Map(); // item -> { geometry, y }: the gun in the world with its iron sights off
function dressWorld(w, fit, lamp) {
  const mesh = w.getObjectByName('weaponMesh');
  const u = w.userData;
  u.plainGeo ||= wholeOf(mesh.geometry);
  const muzzle = w.getObjectByName('muzzle');
  const o = OPTIC[u.itemId];
  const dot = !!(fit & FIT.DOT && o);
  if (dot && !worldCut.has(u.itemId)) {
    const geometry = without(u.plainGeo, o.cut);
    worldCut.set(u.itemId, { geometry, y: topAt(geometry, o.z, o.small) + (FOOT - 0.001) * (o.small ? 0.8 : 1) + (o.up || 0) });
  }
  mesh.geometry = dot ? worldCut.get(u.itemId).geometry : u.plainGeo;
  if (dot && !u.dot) {
    u.dot = redDot(false);
    if (o.up) riser(u.dot, o.up);
    if (o.small) u.dot.scale.setScalar(0.8);
    u.dot.position.set(0, worldCut.get(u.itemId).y, o.z);
    w.add(u.dot);
  }
  if (fit & FIT.LASER && !u.laser && muzzle) laserAt((u.laser = laser()), muzzle.position), w.add(u.laser);
  if (fit & CAN && !u.can && muzzle) (u.can = silencer(WEAPONS[u.itemId].slot === 1)).position.copy(muzzle.position), w.add(u.can);
  if (fit & TORCH && !u.torch && muzzle) torchAt((u.torch = torch()), muzzle.position), w.add(u.torch);
  if (u.torch) u.torch.visible = !!(fit & TORCH), dressTorch(u.torch, lamp);
  if (u.can) u.can.visible = !!(fit & CAN);
  const optic = dot ? (fit >> 8) & 3 || 1 : 0;
  u.hung ||= {};
  if (optic > 1 && !u.hung[`optic${optic}`]) {
    const g = (u.hung[`optic${optic}`] = buildPart('optic', optic));
    if (o.up) riser(g, o.up);
    g.position.copy(u.dot.position);
    w.add(g);
  }
  if (u.dot) u.dot.visible = optic === 1;
  for (const k of [2, 3]) if (u.hung[`optic${k}`]) u.hung[`optic${k}`].visible = optic === k;
  // (not the magazine's: it is one with the gun here, and is taken out of it as they reload)
  hang(u.hung, fit >> 8, u.itemId, w, muzzle?.position, u.leftHand, () => [{ geometry: u.plainGeo, base: { x: 0, y: 0, z: 0 } }], null);
  if (u.laser) u.laser.visible = !!(fit & FIT.LASER);
}

// a worn or dropped pack: how much bigger than the plain one, and its tier's cloth
export const PACK_LOOK = {
  [ITEM.PACK_TRAIL]: [1.06, 0x9ad07c],
  [ITEM.PACK_RUCK]: [1.16, 0x86b4e8],
  [ITEM.PACK_EXPEDITION]: [1.28, 0xc79af0],
  [ITEM.PACK_VAULT]: [1.4, 0xf0c068],
  [ITEM.PACK_ABYSS]: [1.5, 0xf06a72],
};
export function dressPack(mesh, item, dye, grow = true) {
  const look = PACK_LOOK[item];
  mesh.userData.plain ||= mesh.material;
  const color = DYES[dye] || look?.[1];
  mesh.material = color ? tinted(mesh.userData.plain, color, DYES[dye] ? 1.25 : 1) : mesh.userData.plain;
  // (worn, only half as much bigger: it is held against the back, and grows away from it)
  const k = look ? look[0] - 1 : 0;
  if (grow) mesh.scale.setScalar(1 + k);
  else mesh.scale.set(1 + k * 0.45, 1 + k * 0.6, 1 + k * 0.8);
}
