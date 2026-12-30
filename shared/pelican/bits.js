// What the places of Pelican Rock (shared/pelican.js) are all put together with: ladders, rails, a stair, a floor with holes in it.
import { COL } from '../collision.js';
import { WATER_LEVEL } from '../constants.js';

const { PI } = Math;
export const STEPS = 12;
export const T = 0.3, SLAB = 0.24, LANE = 1.7, RUN = 0.36, L = STEPS * RUN, CAR = 1.3;

// a floor with holes in it: what is left of the rectangle, in as few boxes as its cuts allow. under: what the ceiling it is to the room below is lined with
export function slab(b, top, [x0, z0, x1, z1], holes = [], mat = 'concrete', th = SLAB, under = null) {
  const cut = holes.map(([a, c, d, e]) => [Math.max(a, x0), Math.max(c, z0), Math.min(d, x1), Math.min(e, z1)]).filter(([a, c, d, e]) => d - a > 0.02 && e - c > 0.02);
  const xs = [...new Set([x0, x1, ...cut.flatMap(([a, , d]) => [a, d])])].sort((p, q) => p - q);
  for (let i = 0; i + 1 < xs.length; i++) {
    const m = (xs[i] + xs[i + 1]) / 2, w = xs[i + 1] - xs[i];
    if (w < 0.02) continue;
    let z = z0;
    for (const [, c, , e] of [...cut.filter(([a, , d]) => m > a && m < d).sort((p, q) => p[1] - q[1]), [0, z1, 0, z1]]) {
      if (c - z > 0.02) {
        b.box(m, top - th, (z + c) / 2, w, th, c - z, mat);
        if (under) b.box(m, top - th - 0.02, (z + c) / 2, w, 0.02, c - z, under, { collide: false });
      }
      z = Math.max(z, e);
    }
  }
}

// a rail along an edge: posts, a bar at the top and one half way. It is leant on and climbed over, and shot through
export function rail(b, x0, z0, x1, z1, y, { h = 1.05, mat = 'iron', gap = 1.6, solid = true } = {}) {
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx), n = Math.max(1, Math.round(l / gap));
  if (l < 0.2) return;
  for (const q of [h - 0.05, h * 0.5]) b.box((x0 + x1) / 2, y + q, (z0 + z1) / 2, l, 0.05, 0.05, mat, { ry, collide: false });
  for (let i = 0; i <= n; i++) b.box(x0 + (dx * i) / n, y, z0 + (dz * i) / n, 0.05, h, 0.05, mat, { ry, collide: false });
  if (solid) b.wallOf((x0 + x1) / 2, y, (z0 + z1) / 2, l, h, 0.08, ry, COL.STATIC | COL.NOBULLET, mat);
}
// ...and along a slope, from one end's height to the other's
export function banister(b, [x0, y0, z0], [x1, y1, z1], { h = 1, mat = 'iron' } = {}) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.3));
  for (const q of [h, h * 0.5]) b.beam([x0, y0 + q, z0], [x1, y1 + q, z1], 0.05, 0.05, mat, { collide: false });
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    b.box(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, z0 + (z1 - z0) * k, 0.045, h, 0.045, mat, { collide: false });
  }
}

// a ladder up a face that looks to the builder's -Z (climbed as the cave's ropes are: ropes.js), its rungs drawn. from: how far down it goes under y0
export function ladder(b, out, x, z, H, name, { from = 0, on = 1.1, mat = 'metal', over = 0.9, stand = null, arm = 0.28 } = {}) {
  for (const s of [-1, 1]) {
    b.box(x + s * 0.26, from + 0.06, z, 0.06, H - from + over - 0.06, 0.06, mat, { collide: false });
    if (over > 0.5) b.box(x + s * 0.26, H + over - 0.06, z + 0.3, 0.06, 0.06, 0.6, mat, { collide: false }), b.box(x + s * 0.26, H, z + 0.58, 0.06, over, 0.06, mat, { collide: false });
    for (let y = from + 0.8; y < H - 0.3; y += 2.4) b.box(x + s * 0.26, y, z + arm / 2, 0.05, 0.05, arm, mat, { collide: false });
  }
  for (let y = from + 0.32; y < H + 0.02; y += 0.32) b.box(x, y, z, 0.5, 0.045, 0.045, mat, { collide: false });
  const at = (lx, lz) => ({ x: b.wx(lx, lz), z: b.wz(lx, lz) });
  out.push({ ladder: true, name, hang: at(x, z - 0.36), stand: stand ? at(...stand) : at(x, z + on), foot: at(x, z - 1.1), top: b.y0 + H, bottom: b.y0 + from + 0.02 });
}
// one out of the sea, up the face of a quay whose top is `top` over the water (b stands on the water line)
export const seaLadder = (b, out, x, z, top, name, more = {}) => ladder(b, out, x, z, top, name, { from: -2.4, over: 0.75, ...more });
export const seaAt = (b, lx, lz, ry = 0) => b.sub(lx, lz, ry, WATER_LEVEL - b.y0);

// a flight of steel or stone from (x, z) at y0 up along the builder's own +Z (turned by ry) to y1
export function stair(b, x, z, ry, y0, y1, w, mat, { run = 0.3, rails = true, solid = true, railMat = 'iron' } = {}) {
  const n = Math.ceil((y1 - y0) / 0.3), rise = (y1 - y0) / n, s = b.sub(x, z, ry, y0), len = n * run;
  for (let k = 0; k < n; k++) {
    if (solid) s.box(0, 0, (k + 0.5) * run, w, (k + 1) * rise, run + 0.01, mat);
    else {
      s.box(0, (k + 1) * rise - 0.06, (k + 0.5) * run, w, 0.06, run + 0.02, mat, { collide: false });
      s.wallOf(0, Math.max(0, (k + 1) * rise - 0.5), (k + 0.5) * run, w, Math.min(0.5, (k + 1) * rise), run + 0.02, 0, COL.STATIC, mat);
    }
  }
  if (!solid) for (const q of [-1, 1]) s.beam([(q * w) / 2, -0.05, 0], [(q * w) / 2, y1 - y0 - 0.12, len], 0.07, 0.22, mat, { collide: false });
  if (rails) for (const q of rails === true ? [-1, 1] : [rails]) banister(s, [(q * w) / 2, 0.1, 0.1], [(q * w) / 2, y1 - y0, len], { mat: railMat });
  return len;
}
void PI;
