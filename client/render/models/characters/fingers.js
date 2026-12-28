// The fingers of a soldier (soldiers.js: three joints each, thumb first): shut on what the hand holds until they touch it. What is held is a box with
// round edges, taken from the gun's own triangles where the hand is (foreShape, gripShape, magShape). Hand space, right: wrist at the origin, fingers
// down -y, palm -x, thumb -z; the left is its mirror.
import * as THREE from 'three';
import { gunApart } from '../weapons.js';
import { fieldAt } from './gunfield.js';

export const PALM = 0.029; // m: how far the skin of the palm is off the hand's bone
const FIRST = [24, 39]; // the first finger bone of the left hand, of the right
// rad: how each finger is bent in the mesh, from straight (measured on it; scripts/soldiers/bake.mjs bends it a little from what it was drawn as)
const REST = [null, [0.58, 0.64, 0.31], [0.66, 0.58, 0.45], [0.74, 0.55, 0.35], [0.92, 0.49, 0.37]];
// joints in the mesh (right hand): x, y, z of each, and how far the tip is past the last
const J = [
  [[-0.014, -0.026, -0.03], [-0.024, -0.045, -0.049], [-0.039, -0.065, -0.066]],
  [[-0.005, -0.094, -0.023], [-0.022, -0.12, -0.022], [-0.044, -0.128, -0.021]],
  [[0, -0.096, 0], [-0.023, -0.126, 0.003], [-0.05, -0.135, 0.004]],
  [[0.001, -0.09, 0.022], [-0.022, -0.115, 0.024], [-0.045, -0.122, 0.025]],
  [[-0.005, -0.081, 0.041], [-0.028, -0.098, 0.042], [-0.043, -0.101, 0.043]],
];
const TIP = [0.031, 0.025, 0.027, 0.024, 0.02];
// how thick each joint of them is, in its glove (m, its radius)
const FAT = [[0.0145, 0.0135, 0.0105], [0.0136, 0.0115, 0.0086], [0.0136, 0.012, 0.009], [0.013, 0.0115, 0.0088], [0.0118, 0.0102, 0.0074]];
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
    if (w0 && w1 && w0[1][1] - w0[0][1] < 0.087) {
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
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
let E = M.elements, SH = null, FD = null, DZ = 0;
const G = M3.elements, M4 = new THREE.Matrix4(), G2 = M4.elements;
let F2 = null;
/** ...and out of a second field as well. */
export function alsoAgainst(f, pos, quat) {
  F2 = f;
  if (f) M4.compose(pos, quat, ONE).invert();
}
/** What the hand is to keep out of from here on: the shape sh and/or the field f, whose space is at pos, quat in the hand's; dz: f moved along z. */
export function against(sh, f, pos, quat, dz = 0) {
  F2 = null;
  SH = sh;
  FD = f;
  DZ = dz;
  M3.compose(pos, quat, ONE).invert();
  if (sh) M.compose(pos, quat, ONE).multiply(M2.compose(sh.c, sh.q, ONE)).invert();
}
const field = (x, y, z) => fieldAt(FD, G[0] * x + G[4] * y + G[8] * z + G[12], G[1] * x + G[5] * y + G[9] * z + G[13], G[2] * x + G[6] * y + G[10] * z + G[14] - DZ);
/** m from the skin of what is held, in the hand's space (a field knows no more than 18 mm). */
const dist = (x, y, z) => {
  const d = FD ? (SH ? Math.min(field(x, y, z), boxed(x, y, z)) : field(x, y, z)) : boxed(x, y, z);
  return F2 ? Math.min(d, fieldAt(F2, G2[0] * x + G2[4] * y + G2[8] * z + G2[12], G2[1] * x + G2[5] * y + G2[9] * z + G2[13], G2[2] * x + G2[6] * y + G2[10] * z + G2[14])) : d;
};
const boxed = (x, y, z) => {
  const px = Math.abs(E[0] * x + E[4] * y + E[8] * z + E[12]) - SH.h.x + SH.r, py = Math.abs(E[1] * x + E[5] * y + E[9] * z + E[13]) - SH.h.y + SH.r, pz = Math.abs(E[2] * x + E[6] * y + E[10] * z + E[14]) - SH.h.z + SH.r;
  const ax = Math.max(px, 0), ay = Math.max(py, 0), az = Math.max(pz, 0);
  return Math.sqrt(ax * ax + ay * ay + az * az) + Math.min(Math.max(px, py, pz), 0) - SH.r;
};
const _a = new THREE.Quaternion(), _b = new THREE.Quaternion(), _c = new THREE.Quaternion(), _d = new THREE.Vector3(), _u = new THREE.Vector3();
const thumbDir = (out, line, q, t) => out.copy(line[0][q]).lerp(line[1][q], t).normalize();

/**
 * Where the fingers of a hand come to rest on what against() has. side 1 right, -1 left; out: the four fingers' three bends (rad, from straight),
 * how far the index is swung out of its plane, and which way the thumb's three joints point (9 numbers). first: the first finger that is shut
 * (2 leaves the index be). warm: from how out has them.
 */
const cu = [0, 0, 0], tr = [0, 0, 0];
/** How badly a finger f bent as cu lies: off the skin of what is held, or (much worse) in it. */
function wrapCost(f, s, give) {
  const j = J[f];
  let x = j[0][0] * s, y = j[0][1], ang = 0, c = 0;
  for (let q = 0; q < 3; q++) {
    const n = j[q + 1], len = n ? Math.hypot(n[0] - j[q][0], n[1] - j[q][1]) : TIP[f], z = j[q][2], dz = n ? n[2] - z : 0, r = FAT[f][q] - give;
    ang += cu[q];
    const dx = -s * Math.sin(ang) * len, dy = -Math.cos(ang) * len;
    let gap = 1;
    for (let t = 0.33; t < 1.1; t += 0.333) {
      const g = dist(x + dx * t, y + dy * t, z + dz * t) - r;
      if (g < gap) gap = g;
      if (g < 0) c += g * g * 14;
    }
    if (gap > 0) c += gap * gap * (q ? 1 : 0.25);
    x += dx;
    y += dy;
  }
  const lim = Math.max(0, -0.2 - cu[0]) + Math.max(0, cu[0] - 1.45) + Math.max(0, 0.05 - cu[1]) + Math.max(0, cu[1] - 1.75) + Math.max(0, 0.03 - cu[2]) + Math.max(0, cu[2] - 1.15);
  return c + lim * lim * 0.01 + (cu[2] - 0.6 * cu[1] - 0.05) ** 2 * 1.2e-5 - (cu[0] + cu[1]) * 0.9e-5;
}
const STARTS = [[0.15, 0.5, 0.35], [0.55, 1.1, 0.6], [1.15, 1.3, 0.75], [0.1, 1.4, 0.8]];
export function closeOn(out, side, thumb, first = 1, give = 0, warm = false) {
  const s = side;
  for (let f = first; f < 5; f++) {
    const o = (f - 1) * 3;
    const search = (st, reps) => {
      let best = wrapCost(f, s, give);
      for (; st > 0.012; st *= 0.5)
        for (let rep = 0; rep < reps; rep++)
          for (let k = 0; k < 3; k++)
            for (const d of [st, -st]) {
              cu[k] += d;
              const c = wrapCost(f, s, give);
              if (c < best) best = c;
              else cu[k] -= d;
            }
      return best;
    };
    let best = 1;
    if (warm) {
      for (let q = 0; q < 3; q++) tr[q] = cu[q] = out[o + q];
      best = search(0.07, 1);
      for (let q = 0; q < 3; q++) tr[q] = cu[q];
    } else
      for (const st of STARTS) {
        for (let q = 0; q < 3; q++) cu[q] = st[q];
        const c = search(0.3, 2);
        if (c < best) (best = c), (tr[0] = cu[0]), (tr[1] = cu[1]), (tr[2] = cu[2]);
      }
    for (let q = 0; q < 3; q++) out[o + q] = tr[q];
  }
  if (first === 1) out[12] = 0;
  const line = THUMB[thumb];
  let t = 0;
  for (let k = 1; k <= 10; k++) {
    let x = J[0][0][0] * s, y = J[0][0][1], z = J[0][0][2], ok = true;
    for (let q = 0; q < 3 && ok; q++) {
      thumbDir(_d, line, q, k / 10);
      const ex = x + _d.x * s * TL[q], ey = y + _d.y * TL[q], ez = z + _d.z * TL[q];
      if (q && (dist((x + ex) / 2, (y + ey) / 2, (z + ez) / 2) < FAT[0][q] - give || dist(ex, ey, ez) < FAT[0][q] - give)) ok = false;
      (x = ex), (y = ey), (z = ez);
    }
    if (!ok) break;
    t = k / 10;
  }
  thumbLine(out, side, thumb, t);
  return thumbTo(out, side, null, 3);
}
/** The thumb t of the way from open to shut along a line of THUMB, into out. */
export function thumbLine(out, side, thumb, t) {
  for (let q = 0; q < 3; q++) {
    thumbDir(_d, THUMB[thumb], q, t);
    out[13 + q * 3] = _d.x * side;
    out[14 + q * 3] = _d.y;
    out[15 + q * 3] = _d.z;
  }
}
const TL = [0, 1].map((q) => Math.hypot(J[0][q + 1][0] - J[0][q][0], J[0][q + 1][1] - J[0][q][1], J[0][q + 1][2] - J[0][q][2])).concat(TIP[0]);
const _m = new THREE.Vector3(), _w = new THREE.Vector3();
/** p moved out to r from the skin of what is held; whether it had to be. */
function push(p, r) {
  const d = dist(p.x, p.y, p.z), e = 0.003;
  if (d >= r) return false;
  _g.set(dist(p.x + e, p.y, p.z) - dist(p.x - e, p.y, p.z), dist(p.x, p.y + e, p.z) - dist(p.x, p.y - e, p.z), dist(p.x, p.y, p.z + e) - dist(p.x, p.y, p.z - e));
  if (_g.lengthSq() < 1e-12) return false;
  p.addScaledVector(_g.normalize(), r - d);
  return true;
}
const pt = [0, 1, 2, 3].map(() => new THREE.Vector3()), _g = new THREE.Vector3();
/** The thumb bent (out has it) so that its tip is at to (hand space; or nowhere in particular), and pushed out of whatever it is in. */
export function thumbTo(out, side, to, n = 8, by = null) {
  pt[0].set(J[0][0][0] * side, J[0][0][1], J[0][0][2]);
  for (let q = 0; q < 3; q++) pt[q + 1].set(out[13 + q * 3], out[14 + q * 3], out[15 + q * 3]).multiplyScalar(TL[q]).add(pt[q]);
  if (by) pt[1].copy(by[0]), pt[2].copy(by[1]); // (which way round it goes)
  for (let it = 0; it < n + 5; it++) {
    if (to && it < n) { // (the last few only to get it clear)
      pt[3].copy(to);
      for (let q = 2; q > 0; q--) pt[q].sub(pt[q + 1]).setLength(TL[q]).add(pt[q + 1]);
    }
    for (let q = 1; q < 4; q++) {
      const a = pt[q - 1], b = pt[q], r = FAT[0][q - 1] - 0.0015;
      push(b, q === 3 && to ? 0.0095 : r);
      if (push(_m.lerpVectors(a, b, 0.5), r)) {
        _m.sub(_w.lerpVectors(a, b, 0.5));
        b.add(_m);
        if (q > 1) a.add(_m);
      }
    }
    for (let q = 0; q < 3; q++) pt[q + 1].sub(pt[q]).setLength(TL[q]).add(pt[q]);
  }
  for (let q = 0; q < 3; q++) {
    _g.copy(pt[q + 1]).sub(pt[q]).normalize();
    out[13 + q * 3] = _g.x;
    out[14 + q * 3] = _g.y;
    out[15 + q * 3] = _g.z;
  }
  return out;
}
// ---------------------------------------------------------------- the index finger, by itself
const ix = [0, 0, 0, 0];
const IL = [0, 1].map((q) => Math.hypot(J[1][q + 1][0] - J[1][q][0], J[1][q + 1][1] - J[1][q][1])).concat(TIP[1]);
function indexCost(side, to, line) {
  let x = 0, y = 0, a = 0, c = 0;
  const cs = Math.cos(ix[3]), sn = Math.sin(ix[3]);
  let px = 0, py = 0, pz = 0;
  for (let q = 0; q < 3; q++) {
    a += ix[q];
    const dx = -side * Math.sin(a) * IL[q], dy = -Math.cos(a) * IL[q];
    for (const f of q === 2 ? [0.55, 1] : [0.5, 1]) {
      // (its plane swung about x at the knuckle)
      px = J[1][0][0] * side + x + dx * f;
      py = J[1][0][1] + (y + dy * f) * cs;
      pz = J[1][0][2] + (y + dy * f) * sn;
      const r = FAT[1][q] - 0.0012, d = dist(px, py, pz);
      if (d < r) c += (r - d) * (r - d) * (q === 2 && f < 1 ? 1 : 3);
      if (q === 2 && f < 1) c += (px - to.x) ** 2 + (py - to.y) ** 2 + (pz - to.z) ** 2;
    }
    x += dx;
    y += dy;
  }
  const lim = Math.max(0, -0.25 - ix[0]) + Math.max(0, ix[0] - 1.2) + Math.max(0, 0.02 - ix[1]) + Math.max(0, ix[1] - 1.7) + Math.max(0, -ix[2]) + Math.max(0, ix[2] - 1.1) + Math.max(0, Math.abs(ix[3]) - 0.6);
  return c + lim * lim * 0.01 + (line ? (ix[1] - 0.12) ** 2 + (ix[2] - 0.08) ** 2 : 0.5 * (ix[2] - 0.55 * ix[1]) ** 2) * 1.2e-5 + ix[3] * ix[3] * 0.4e-5;
}
/** The index finger's pad at to (hand space), its joints clear of what against() has; line: straight along it. In out[0..2], out[12]. warm: from there. */
export function indexTo(out, side, to, line, warm) {
  if (warm) (ix[0] = out[0]), (ix[1] = out[1]), (ix[2] = out[2]), (ix[3] = out[12]);
  else (ix[0] = 0.2), (ix[1] = line ? 0.15 : 0.7), (ix[2] = line ? 0.1 : 0.4), (ix[3] = 0);
  let best = indexCost(side, to, line);
  for (let st = warm ? 0.08 : 0.3; st > 0.008; st *= 0.5)
    for (let rep = 0; rep < (warm ? 1 : 3); rep++)
      for (let k = 0; k < 4; k++)
        for (const s of [st, -st]) {
          ix[k] += s;
          const c = indexCost(side, to, line);
          if (c < best) best = c;
          else ix[k] -= s;
        }
  (out[0] = ix[0]), (out[1] = ix[1]), (out[2] = ix[2]), (out[12] = ix[3]);
  return Math.sqrt(best);
}
// the palm's skin and the knuckles: where a hand meets what it holds
export const SKIN = [];
for (const y of [-0.04, -0.058, -0.076, -0.09]) for (const z of [-0.018, 0.004, 0.026]) SKIN.push([-PALM + (y < -0.08 ? 0.006 : 0), y, z, 0.0015]);
for (let f = 1; f < 5; f++) SKIN.push([J[f][0][0], J[f][0][1], J[f][0][2], FAT[f][0] - 0.001]);
SKIN.push([-0.02, -0.036, -0.036, 0.011]);
/** How much further off (m along the palm's normal; less than none: nearer) the hand has to be for its palm just to touch. from: where to look from. */
export function palmGap(side, from = 0.04) {
  // (the hand drawn off by from, then let in till it touches)
  let last = from;
  for (let o = from; o > -0.02; o -= 0.004) {
    for (const [x, y, z, r] of SKIN) {
      const d = dist((x + o) * side, y, z);
      if (d < r + 0.0005) return last - (last === from ? 0 : 0);
    }
    last = o;
  }
  return last;
}

/** Turns the finger bones of a hand to what is in b (as closeOn has it). */
export function bendFingers(bones, side, b) {
  const at = FIRST[side > 0 ? 1 : 0];
  for (let f = 1; f < 5; f++)
    for (let q = 0; q < 3; q++) {
      const o = bones[at + f * 3 + q].quaternion.setFromAxisAngle(_d.set(0, 0, 1), -side * (b[(f - 1) * 3 + q] - REST[f][q]));
      if (f === 1 && !q && b[12]) o.premultiply(_a.setFromAxisAngle(_d.set(1, 0, 0), b[12]));
    }
  _b.identity();
  for (let q = 0; q < 3; q++) {
    _d.set(b[13 + q * 3], b[14 + q * 3], b[15 + q * 3]).normalize();
    _u.copy(THUMB_REST[q]);
    _u.x *= side;
    _a.setFromUnitVectors(_u, _d);
    bones[at + q].quaternion.copy(_c.copy(_b).invert()).multiply(_a);
    _b.copy(_a);
  }
}
export const indexBase = (side) => new THREE.Vector3(J[1][0][0] * side, J[1][0][1], J[1][0][2]);
