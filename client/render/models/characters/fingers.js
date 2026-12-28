// The fingers of a soldier (soldiers.js: three joints each, thumb first): shut on what the hand holds until they touch it. What is held is a box with
// round edges, taken from the gun's own triangles where the hand is (foreShape, gripShape, magShape). Hand space, right: wrist at the origin, fingers
// down -y, palm -x, thumb -z; the left is its mirror.
import * as THREE from 'three';
import { gunApart } from '../weapons.js';

export const PALM = 0.029; // m: how far the skin of the palm is off the hand's bone
const FIRST = [24, 39]; // the first finger bone of the left hand, of the right
const REST = [0.35, 0.45, 0.3]; // rad: how the fingers are bent in the mesh (scripts/soldiers/bake.mjs)
// joints in the mesh (right hand): x, y, z of each, and how far the tip is past the last
const J = [
  [[-0.014, -0.026, -0.03], [-0.024, -0.045, -0.049], [-0.039, -0.065, -0.066]],
  [[-0.005, -0.094, -0.023], [-0.022, -0.12, -0.022], [-0.044, -0.128, -0.021]],
  [[0, -0.096, 0], [-0.023, -0.126, 0.003], [-0.05, -0.135, 0.004]],
  [[0.001, -0.09, 0.022], [-0.022, -0.115, 0.024], [-0.045, -0.122, 0.025]],
  [[-0.005, -0.081, 0.041], [-0.028, -0.098, 0.042], [-0.043, -0.101, 0.043]],
];
const TIP = [0.024, 0.019, 0.02, 0.019, 0.016], FAT = [0.0115, 0.0102, 0.0102, 0.0098, 0.0088];
const OPEN = [-0.1, 0.12, 0.08], SHUT = [1.3, 1.6, 1.0];
const V = (a) => new THREE.Vector3(...a);
const THUMB_REST = [[-0.35, -0.66, -0.66], [-0.5, -0.66, -0.55], [-0.5, -0.7, -0.5]].map((a) => V(a).normalize());
// the thumb, from out of the way to shut: over a grip, up the side of a fore-end, round a magazine or a shell
export const THUMB = {
  grip: [[[-0.1, -0.72, -0.68], [-0.4, -0.85, -0.35], [-0.35, -0.93, -0.1]], [[-0.7, -0.7, 0.1], [-0.6, -0.76, 0.26], [-0.35, -0.93, 0.1]]],
  fore: [[[-0.2, -0.5, -0.84], [-0.3, -0.5, -0.8], [-0.3, -0.6, -0.74]], [[-0.45, -0.5, -0.74], [-0.35, -0.68, -0.64], [-0.2, -0.76, -0.62]]],
  mag: [[[-0.25, -0.6, -0.76], [-0.55, -0.6, -0.58], [-0.65, -0.65, -0.4]], [[-0.8, -0.55, -0.22], [-0.78, -0.62, 0.1], [-0.5, -0.84, 0.2]]],
  flat: [[[-0.05, -0.75, -0.66], [-0.1, -0.85, -0.52], [-0.12, -0.9, -0.42]], [[-0.15, -0.85, -0.5], [-0.2, -0.9, -0.38], [-0.25, -0.92, -0.3]]],
};
for (const k in THUMB) THUMB[k] = THUMB[k].map((l) => l.map((a) => V(a).normalize()));

// ---------------------------------------------------------------- what is held
const _p = [], _q = [];
const cut = (axis, at, s) => {
  // the polygon in _p, kept where s * (v[axis] - at) >= 0
  _q.length = 0;
  for (let i = 0; i < _p.length; i++) {
    const a = _p[i], b = _p[(i + 1) % _p.length], da = s * (a[axis] - at), db = s * (b[axis] - at);
    if (da >= 0) _q.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      _q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  _p.length = 0;
  _p.push(..._q);
};
/** What of the geometries (each [geometry, x, y, z of where it is]) is inside lo..hi: its own bounds, or null. */
function within(gs, lo, hi, each) {
  const a = [9, 9, 9], b = [-9, -9, -9];
  for (const [g, ox, oy, oz] of gs) {
    const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count;
    for (let t = 0; t < n; t += 3) {
      _p.length = 0;
      for (let k = 0; k < 3; k++) {
        const i = ix ? ix.getX(t + k) : t + k;
        _p.push([p.getX(i) + ox, p.getY(i) + oy, p.getZ(i) + oz]);
      }
      for (let k = 0; k < 3 && _p.length; k++) cut(k, lo[k], 1), cut(k, hi[k], -1);
      if (each) for (const v of _p) each(v);
      for (const v of _p) for (let k = 0; k < 3; k++) (a[k] = Math.min(a[k], v[k])), (b[k] = Math.max(b[k], v[k]));
    }
  }
  return a[0] < 9 ? [a, b] : null;
}
const box = (c, h, r, lean = 0) => ({ c: V(c), h: V(h), r: Math.min(r, ...h.map((x) => x * 0.95)), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lean) });
const clampN = (x, a, b) => Math.min(b, Math.max(a, x));
const cache = new Map();
const kept = (key, make) => (cache.has(key) ? cache.get(key) : (cache.set(key, make()), cache.get(key)));
const placed = (d) => [d.geometry, d.pivot.x, d.pivot.y, d.pivot.z];
/** The fore-end of a gun around z, near the height y. */
export function foreShape(item, y, z) {
  const k = Math.round(z / 0.02);
  return kept(`${item} f ${k}`, () => {
    const a = gunApart(item), gs = a ? [[a.body, 0, 0, 0], ...(a.parts.pump ? [placed(a.parts.pump)] : []), ...(a.parts.barrels ? [placed(a.parts.barrels)] : [])] : [];
    const b = within(gs, [-0.05, y - 0.05, k * 0.02 - 0.03], [0.05, y + 0.045, k * 0.02 + 0.03]);
    if (!b) return box([0, y, z], [0.02, 0.02, 0.3], 0.012);
    const [lo, hi] = b, hx = clampN((hi[0] - lo[0]) / 2, 0.012, 0.036), top = Math.min(hi[1], lo[1] + 0.075);
    // how round its lower edges are, by how far out it goes there
    const hy = clampN((top - lo[1]) / 2, 0.012, 0.038), cx = (lo[0] + hi[0]) / 2, cy = lo[1] + hy;
    let d = 1;
    within(gs, [-0.05, y - 0.05, k * 0.02 - 0.03], [0.05, y + 0.045, k * 0.02 + 0.03], (v) => (d = Math.max(d, Math.abs(v[0] - cx) / hx - (v[1] - cy) / hy)));
    return box([cx, cy, z], [hx, hy, 0.3], clampN((2 - d) / 0.586, 0.12, 0.95) * Math.min(hx, hy));
  });
}
/** A standing thing (a pistol grip, a magazine) by two cuts across it at y0 and y1. */
function standing(gs, y0, y1, zr, xr, r) {
  const c0 = within(gs, [-xr, y0 - 0.006, zr[0]], [xr, y0 + 0.006, zr[1]]), c1 = within(gs, [-xr, y1 - 0.006, zr[0]], [xr, y1 + 0.006, zr[1]]);
  if (!c0 && !c1) return null;
  const a = c0 || c1, b = c1 || c0, z0 = (a[0][2] + a[1][2]) / 2, z1 = (b[0][2] + b[1][2]) / 2, lean = Math.atan2(z0 - z1, y0 - y1);
  const hx = ((a[1][0] - a[0][0]) / 2 + (b[1][0] - b[0][0]) / 2) / 2, hz = (((a[1][2] - a[0][2]) / 2 + (b[1][2] - b[0][2]) / 2) / 2) * Math.cos(lean);
  return box([(a[0][0] + a[1][0]) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [Math.max(0.008, hx), 0.09, Math.max(0.01, hz)], r, lean);
}
export const gripShape = (item) =>
  kept(`${item} g`, () => {
    const a = gunApart(item);
    if (!a) return box([0, -0.016, 0.004], [0.014, 0.09, 0.024], 0.012, -0.25);
    // (no pistol grip: the wrist of a straight stock, a bar the hand goes over)
    const g = [[a.body, 0, 0, 0]], w0 = within(g, [-0.03, -0.09, 0.0], [0.03, 0.09, 0.012]), w1 = within(g, [-0.03, -0.09, 0.05], [0.03, 0.09, 0.062]);
    if (w0 && w1 && w0[1][1] - w0[0][1] < 0.062) {
      const y0 = (w0[0][1] + w0[1][1]) / 2, y1 = (w1[0][1] + w1[1][1]) / 2;
      return Object.assign(box([0, y0, 0.006], [(w0[1][0] - w0[0][0]) / 2, (w0[1][1] - w0[0][1]) / 2, 0.3], 0.013, Math.atan2(y0 - y1, 0.05)), { bar: true });
    }
    return (a && standing([[a.body, 0, 0, 0]], 0.004, -0.036, [-0.035, 0.055], 0.03, 0.013)) || box([0, -0.016, 0.004], [0.014, 0.09, 0.024], 0.012, 0.25);
  });
/** The magazine, in the gun's own space, where a hand takes it (at: magGrab). */
export const magShape = (item, at) =>
  kept(`${item} m`, () => {
    const m = gunApart(item)?.parts.mag;
    return (m && standing([placed(m)], at.y + 0.02, at.y - 0.02, [-0.6, 0.3], 0.06, 0.006)) || box([at.x, at.y, at.z], [0.012, 0.09, 0.03], 0.006);
  });
/** The other hand's fist round a pistol, in that hand's own space (right). */
export const FIST = box([-0.034, -0.082, 0.006], [0.036, 0.034, 0.042], 0.022);
export const SHELL = box([0, 0, 0], [0.01, 0.01, 0.034], 0.0095);
export const KNOB = box([0, 0, 0], [0.01, 0.008, 0.008], 0.0075);

const _v = new THREE.Vector3(), _iq = new THREE.Quaternion();
/** How far from the middle of a shape its surface is along d (the shape's own space's parent). */
export function reachOf(sh, d) {
  _v.copy(d).applyQuaternion(_iq.copy(sh.q).invert());
  const x = Math.abs(_v.x), y = Math.abs(_v.y), z = Math.abs(_v.z);
  const c = sh.r; // (the box shrunk by its round edge, and the edge)
  return Math.min(0.06, x * (sh.h.x - c) + y * (sh.h.y - c) + z * (sh.h.z < 0.1 ? sh.h.z - c : 0) + c);
}

// ---------------------------------------------------------------- shutting them
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
let E = M.elements, SH = null;
const dist = (x, y, z) => {
  const px = Math.abs(E[0] * x + E[4] * y + E[8] * z + E[12]) - SH.h.x + SH.r, py = Math.abs(E[1] * x + E[5] * y + E[9] * z + E[13]) - SH.h.y + SH.r, pz = Math.abs(E[2] * x + E[6] * y + E[10] * z + E[14]) - SH.h.z + SH.r;
  const ax = Math.max(px, 0), ay = Math.max(py, 0), az = Math.max(pz, 0);
  return Math.sqrt(ax * ax + ay * ay + az * az) + Math.min(Math.max(px, py, pz), 0) - SH.r;
};
const _a = new THREE.Quaternion(), _b = new THREE.Quaternion(), _c = new THREE.Quaternion(), _d = new THREE.Vector3(), _u = new THREE.Vector3();
const thumbDir = (out, line, q, t) => out.copy(line[0][q]).lerp(line[1][q], t).normalize();

/**
 * Where the fingers of a hand come to rest. side 1 right, -1 left; pos, quat: the shape's parent (the gun, say) in the hand's space; out: 13 numbers,
 * the four fingers' three bends (rad, from straight) and how far the thumb is shut. first: the first finger that is shut (2 leaves the index be).
 */
export function closeOn(out, side, sh, pos, quat, thumb, first = 1, give = 0) {
  M.compose(pos, quat, ONE).multiply(M2.compose(sh.c, sh.q, ONE)).invert();
  E = M.elements;
  SH = sh;
  const s = side;
  for (let f = first; f < 5; f++) {
    const j = J[f], r = FAT[f] - give, o = (f - 1) * 3;
    let x = j[0][0] * s, y = j[0][1], ang = 0;
    const z = j[0][2];
    for (let q = 0; q < 3; q++) {
      const next = j[q + 1], len = next ? Math.hypot(next[0] - j[q][0], next[1] - j[q][1]) : TIP[f], dz = next ? next[2] - j[q][2] : 0;
      let a = OPEN[q], max = q === 2 ? Math.min(SHUT[2], out[o + 1] * 0.7 + 0.15) : SHUT[q];
      const free = (b) => {
        // (bent toward the palm: -x on the right hand)
        const t = ang + b, dx = -s * Math.sin(t) * len, dy = -Math.cos(t) * len;
        return Math.min(dist(x + dx * 0.55, y + dy * 0.55, z + dz * 0.5), dist(x + dx, y + dy, z + dz)) - r;
      };
      if (free(a) > 0) {
        let lo = a;
        for (a += 0.14; a < max && free(a) > 0; a += 0.14) lo = a;
        let hi = Math.min(a, max);
        if (free(hi) > 0) lo = hi;
        else for (let i = 0; i < 4; i++) free((lo + hi) / 2) > 0 ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
        a = lo;
      }
      out[o + q] = a;
      ang += a;
      x -= s * Math.sin(ang) * len;
      y -= Math.cos(ang) * len;
    }
  }
  const line = THUMB[thumb];
  let t = 0;
  for (let k = 1; k <= 10; k++) {
    let x = J[0][0][0] * s, y = J[0][0][1], z = J[0][0][2], ok = true;
    for (let q = 0; q < 3 && ok; q++) {
      const len = q < 2 ? Math.hypot(J[0][q + 1][0] - J[0][q][0], J[0][q + 1][1] - J[0][q][1], J[0][q + 1][2] - J[0][q][2]) : TIP[0];
      thumbDir(_d, line, q, k / 10);
      const ex = x + _d.x * s * len, ey = y + _d.y * len, ez = z + _d.z * len;
      if (q && (dist((x + ex) / 2, (y + ey) / 2, (z + ez) / 2) < FAT[0] - give || dist(ex, ey, ez) < FAT[0] - give)) ok = false;
      (x = ex), (y = ey), (z = ez);
    }
    if (!ok) break;
    t = k / 10;
  }
  out[12] = t;
  return out;
}

/** Turns the finger bones of a hand to the bends in b (as closeOn gives them). */
export function bendFingers(bones, side, b, thumb) {
  const at = FIRST[side > 0 ? 1 : 0];
  for (let f = 1; f < 5; f++) for (let q = 0; q < 3; q++) bones[at + f * 3 + q].quaternion.setFromAxisAngle(_d.set(0, 0, 1), -side * (b[(f - 1) * 3 + q] - REST[q]));
  _b.identity();
  for (let q = 0; q < 3; q++) {
    thumbDir(_d, THUMB[thumb], q, b[12]);
    _u.copy(THUMB_REST[q]);
    _d.x *= side;
    _u.x *= side;
    _a.setFromUnitVectors(_u, _d);
    bones[at + q].quaternion.copy(_c.copy(_b).invert()).multiply(_a);
    _b.copy(_a);
  }
}
