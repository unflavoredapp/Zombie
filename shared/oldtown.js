// Lantern Steps, the map of Search and Destroy (shared/bomb.js): 92 m by 80 of an old town on the side of a hill, nothing but alleys, stairs,
// arches and two small squares. It is drawn as its streets: STREETS below says where one can walk, on squares of 2 m, and how high it lies; every
// square that is not one is built over with houses, so an alley is always between house fronts and there is nowhere that leads out of it.
//
//   - Three ways up from the attackers' end: Weavers' Row (west), the Steps (middle), Potters' Row (east), with two alleys across between them.
//   - A is a courtyard under the open sky, B a market hall. Each is come at four ways: the lane from below, an alley round the side, the stair
//     down from the houses in the middle, and the defenders' own two from behind.
//   - The middle lies 2.4 m over both sites. From the square a room looks down on either, with a balcony to drop from: the one quick way in,
//     and there is no way back up it.
//   - The defenders are in place about two seconds before anybody could be there. Nobody sees further than about 30 m down any alley.
//
// The ground itself is raised (groundAt), and stairs are drawn on its slopes: so one floor is all there is anywhere, for feet and for the bots
// alike, and "upstairs" is the house next door on the hill.
//
// x runs from A to B, z from the defenders' end (-) to the attackers' (+).
import { mulberry32 } from './rng.js';

export const TOWN = { hx: 46, hz: 40, name: 'Lantern Steps' };
const C = 2, W = TOWN.hx, D = TOWN.hz; // a square's side; half the map
const NX = W, NZ = D; // squares along each side
const UP = 2.4; // what the middle lies over the rest
const RING = 2; // rows of houses past the edge
const { PI, abs, min, max, floor, round, hypot } = Math;

// [first column, first row, last column, last row, height, kind]. height: one number, or [from, to, 'x' | 'z'] for a slope that goes that way.
// kind: 'room' (indoors), 'arch' (a house goes over it)
const STREETS = [
  // the defenders' end, and the street behind it all
  [15, 1, 30, 3, UP], [6, 2, 14, 3, UP], [31, 2, 39, 3, UP],
  // down to A: the long stair, and the bent one
  [6, 4, 7, 6, UP], [6, 7, 7, 10, [UP, 0, 'z']], [6, 11, 7, 11, 0],
  [15, 4, 16, 7, UP], [11, 6, 14, 7, UP], [11, 8, 12, 11, [UP, 0, 'z']],
  // ...and to B
  [38, 4, 39, 6, UP], [38, 7, 39, 10, [UP, 0, 'z']], [38, 11, 39, 11, 0],
  [29, 4, 30, 7, UP], [31, 6, 35, 7, UP], [34, 8, 35, 11, [UP, 0, 'z']],
  // the middle: a way in from behind, the house, the square before it
  [22, 4, 23, 8, UP], [18, 9, 27, 13, UP, 'room'], [18, 14, 27, 20, UP],
  [14, 12, 17, 13, [0, UP, 'x']], [28, 12, 31, 13, [UP, 0, 'x']],
  [15, 15, 17, 17, UP, 'room'], [28, 15, 30, 17, UP, 'room'],
  [17, 19, 17, 20, UP], [13, 19, 16, 20, [0, UP, 'x']], [28, 19, 28, 20, UP], [29, 19, 32, 20, [UP, 0, 'x']],
  // the sites
  [5, 12, 13, 17, 0], [32, 12, 40, 17, 0, 'hall'],
  // the Steps
  [24, 21, 25, 24, [UP, 0, 'z']], [24, 25, 25, 26, 0], [20, 27, 25, 28, 0], [20, 29, 21, 34, 0],
  // Weavers' Row, the yard on it, the alley round the side, the way across
  [9, 36, 14, 37, 0], [9, 31, 10, 35, 0], [6, 26, 12, 30, 0], [11, 18, 12, 25, 0], [2, 27, 5, 28, 0], [2, 15, 3, 26, 0], [4, 15, 4, 16, 0], [13, 30, 19, 31, 0],
  // Potters' Row, its yard, the alley round and the back shop it ends in, the way across
  [31, 36, 36, 37, 0], [35, 30, 36, 35, 0], [33, 25, 39, 29, 0], [33, 18, 34, 24, 0], [40, 26, 42, 27, 0], [41, 18, 42, 25, 0], [41, 13, 43, 17, 0, 'room'], [26, 27, 32, 28, 0],
  // the attackers' end
  [15, 35, 30, 38, 0],
];
// where a house goes over the alley, by squares
const ARCHES = [[11, 21, 12, 22], [2, 20, 3, 22], [20, 31, 21, 32], [33, 21, 34, 22], [41, 21, 42, 22], [15, 30, 16, 31], [28, 27, 29, 28], [22, 6, 23, 7], [6, 4, 7, 5], [38, 4, 39, 5]];
// the balconies over the sites: squares left open, a slab in them at the middle's height
const DECKS = [[14, 15, 14, 16, 1], [31, 15, 31, 16, -1]];

const X = (i) => i * C - W, Z = (j) => j * C - D; // the near edge of a column, of a row
const heightIn = (r, x, z) => {
  const h = r[4];
  if (!Array.isArray(h)) return h;
  const a = h[2] === 'x' ? (x - X(r[0])) / ((r[2] + 1 - r[0]) * C) : (z - Z(r[1])) / ((r[3] + 1 - r[1]) * C);
  return h[0] + (h[1] - h[0]) * max(0, min(1, a));
};
// what each square is: { r: its street, room, hall, arch, deck } or undefined, a house
const GRID = [];
const at = (i, j) => (i < 0 || j < 0 || i >= NX || j >= NZ ? undefined : GRID[j * NX + i]);
for (const r of STREETS) for (let j = r[1]; j <= r[3]; j++) for (let i = r[0]; i <= r[2]; i++) GRID[j * NX + i] = { r, room: r[5] === 'room', hall: r[5] === 'hall' };
for (const a of ARCHES) for (let j = a[1]; j <= a[3]; j++) for (let i = a[0]; i <= a[2]; i++) at(i, j).arch = true;
for (const a of DECKS) for (let j = a[1]; j <= a[3]; j++) for (let i = a[0]; i <= a[2]; i++) GRID[j * NX + i] = { deck: a[4] };

// the ground at each corner of the squares (they are the height map's own points): the streets' that meet there, and under the houses what is nearest
const CORNERS = (() => {
  const n = NX + 1, out = new Float32Array(n * (NZ + 1)).fill(NaN);
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    let s = 0, k = 0;
    for (const [a, b] of [[i, j], [i - 1, j], [i, j - 1], [i - 1, j - 1]]) {
      const c = at(a, b);
      if (c?.r) (s += heightIn(c.r, X(i), Z(j))), k++;
    }
    if (k) out[j * n + i] = s / k;
  }
  for (let pass = 0; pass < 60 && out.some(Number.isNaN); pass++) {
    const was = out.slice();
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      if (!Number.isNaN(was[j * n + i])) continue;
      let s = 0, k = 0;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j - 1], [i, j + 1]]) {
        const v = a < 0 || b < 0 || a > NX || b > NZ ? NaN : was[b * n + a];
        if (!Number.isNaN(v)) (s += v), k++;
      }
      if (k) out[j * n + i] = s / k;
    }
  }
  return out;
})();
// what the ground stands over the lower town at (x, z); past the edge, as at the edge
export function townGround(x, z) {
  const u = max(0, min(NX - 1e-6, (x + W) / C)), v = max(0, min(NZ - 1e-6, (z + D) / C)), i = floor(u), j = floor(v), n = NX + 1;
  const p = u - i, q = v - j, g = (a, b) => CORNERS[b * n + a];
  return (g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q;
}

// ways through the walls of the rooms, on the wall's own line: [x, z, width, top, sill, 'door' | 'win']
const WAYS = [
  // the house in the middle: from behind, out onto the square, down to either site
  [0, -22, 2.6, 2.5, 0, 'door'], [-4.6, -12, 2.2, 2.4, 0, 'door'], [5.6, -12, 2.2, 2.4, 0, 'door'], [-0.4, -12, 2, 2.35, 0.92, 'win'], [8.8, -12, 1.5, 2.35, 0.92, 'win'], [-8.4, -12, 1.5, 2.35, 0.92, 'win'],
  [-10, -14, 2.3, 2.4, 0, 'door'], [10, -14, 2.3, 2.4, 0, 'door'],
  // the rooms over the sites: a door on the square, one onto the balcony, a window beside it
  [-10, -7.2, 1.9, 2.3, 0, 'door'], [10, -6.8, 1.9, 2.3, 0, 'door'],
  [-16, -9, 1.7, 2.3, 0, 'door'], [16, -7, 1.7, 2.3, 0, 'door'], [-16, -7, 1.3, 2.3, 0.92, 'win'], [16, -9, 1.3, 2.3, 0.92, 'win'],
  // the back shop
  [36, -11.4, 2, 2.4, 0, 'door'], [36, -7.4, 1.6, 2.35, 0.92, 'win'], [38, -4, 2.2, 2.4, 0, 'door'],
];

const LIME = ['lime_cream', 'lime_ochre', 'lime_rose', 'lime_cream', 'lime_sand', 'lime_blue', 'lime_ochre', 'lime_sand'];
const SHUT = ['shut_green', 'shut_blue', 'shut_red', 'shut_green', 'shut_brown'];

export function oldtown({ B, lights, LEVEL }) {
  const rng = mulberry32(0x1a27e5), R = (a = 1, b = 0) => b + rng() * (a - b), pick = (l) => l[floor(rng() * l.length)];
  const seen = { collide: false };
  const G = townGround;
  const lamp = (x, z, y = 2.9) => {
    lights.push({ x, y: LEVEL + G(x, z) + y, z, kind: 'lamp' });
  };
  const prop = (type, x, z, ry = 0, seed = 7) => B.prop(type, x, z, ry, { seed, ly: G(x, z) });

  // ---- what is underfoot: paving on the flat, steps on the slopes
  for (const r of STREETS) {
    const x0 = X(r[0]), x1 = X(r[2] + 1), z0 = Z(r[1]), z1 = Z(r[3] + 1), h = r[4];
    if (!Array.isArray(h)) {
      B.box((x0 + x1) / 2, h - 0.17, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, r[5] === 'room' ? 'planks' : r[5] === 'hall' ? 'flag' : 'cobble', seen);
      continue;
    }
    const X_ = h[2] === 'x', L = X_ ? x1 - x0 : z1 - z0, n = round(L / 0.5);
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) / n, y = max(h[0] + ((h[1] - h[0]) * k) / n, h[0] + ((h[1] - h[0]) * (k + 1)) / n) + 0.02;
      if (X_) B.box(x0 + a * L, y - 0.4, (z0 + z1) / 2, L / n, 0.4, z1 - z0, k % 2 ? 'flag' : 'step', seen);
      else B.box((x0 + x1) / 2, y - 0.4, z0 + a * L, x1 - x0, 0.4, L / n, k % 2 ? 'flag' : 'step', seen);
    }
  }

  // ---- the houses. Squares of one sort are gathered into blocks no longer than 10 m, each a house of its own height and colour
  const taken = new Set();
  const key = (i, j) => (j + RING) * 1000 + i + RING;
  const inside = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ;
  // 'h': a house from the ground; 'o': one over a room, an arch
  const sort = (i, j) => {
    const c = at(i, j);
    if (!c) return 'h';
    if (c.deck) return '';
    return c.room ? `o${c.r[0]},${c.r[1]}` : c.arch ? `a${round(heightIn(c.r, X(i) + 1, Z(j) + 1) * 10)}` : '';
  };
  const near = (i0, j0, i1, j1) => {
    let lo = 99, hi = -99;
    for (let j = j0; j <= j1 + 1; j++) for (let i = i0; i <= i1 + 1; i++) {
      const v = G(X(i), Z(j));
      lo = min(lo, v), hi = max(hi, v);
    }
    return [lo, hi];
  };
  const houseAt = new Map();
  let count = 0;
  for (let j = -RING; j < NZ + RING; j++) for (let i = -RING; i < NX + RING; i++) {
    const s = sort(i, j);
    if (!s || taken.has(key(i, j))) continue;
    const free = (a, b) => a < NX + RING && b < NZ + RING && !taken.has(key(a, b)) && sort(a, b) === s && (s !== 'h' || inside(a, b) === inside(i, j));
    const most = s[0] === 'o' ? 9 : 3 + floor(R(3)), deep = s[0] === 'o' ? 9 : 3 + floor(R(3));
    let i1 = i, j1 = j;
    while (i1 - i < most - 1 && free(i1 + 1, j)) i1++;
    grow: while (j1 - j < deep - 1) {
      for (let a = i; a <= i1; a++) if (!free(a, j1 + 1)) break grow;
      j1++;
    }
    const out = !inside(i, j), id = count++;
    const [lo, hi] = near(i, j, i1, j1);
    const w = (i1 - i + 1) * C, d = (j1 - j + 1) * C, cx = X(i) + w / 2, cz = Z(j) + d / 2;
    const y0 = s === 'h' ? lo - 0.6 : hi + (s[0] === 'o' ? 3.1 : 2.75);
    const top = hi + (out ? R(11, 7.5) : s[0] === 'o' ? R(7.2, 6.4) : s[0] === 'a' ? R(6.4, 5.4) : R(9, 5.8));
    const mat = LIME[(id * 5 + floor(R(3))) % LIME.length], shut = pick(SHUT);
    for (let b = j; b <= j1; b++) for (let a = i; a <= i1; a++) (taken.add(key(a, b)), houseAt.set(key(a, b), { id, mat, shut, y0, top, over: s !== 'h' }));
    B.box(cx, y0, cz, w, top - y0, d, mat);
    if (s !== 'h') B.box(cx, y0 - 0.02, cz, w - 0.05, 0.1, d - 0.05, 'planks', seen); // (its ceiling)
    // its roof: tiles, the ridge along the longer side
    const long = w >= d, half = (long ? d : w) / 2, rise = half * R(0.5, 0.38), run = hypot(half, rise) + 0.34, tilt = Math.atan2(rise, half);
    if (long) B.prism(cx, top, cz, d, rise, w, mat, { ry: PI / 2 });
    else B.prism(cx, top, cz, w, rise, d, mat);
    for (const e of [-1, 1]) {
      const o = (run / 2 - 0.34 / 2) , off = half / 2 + 0.14, y = top + rise / 2 - 0.02;
      if (long) B.box(cx, y, cz + e * off, w + 0.3, 0.16, run, 'rooftile', { rx: e * tilt, collide: false });
      else B.box(cx + e * off, y, cz, run, 0.16, d + 0.3, 'rooftile', { rz: -e * tilt, collide: false });
      void o;
    }
    if (R() < 0.45) B.box(cx + R(0.6, -0.6) * half, top, cz + R(0.6, -0.6) * half, 0.7, rise + 1, 0.7, 'brick', seen); // (a chimney)
  }

  // ---- the fronts. Each square's edge between a house and the open gets something, or is left bare
  const front = (x, z, nx, nz, h, gy, j) => {
    // a frame that looks out of the wall: along it, up, out of it
    const f = (a, y, o, w, hh, t, mat) => B.box(x + nx * (o + t / 2) + abs(nz) * a, y, z + nz * (o + t / 2) + abs(nx) * a, abs(nz) * w + abs(nx) * t, hh, abs(nx) * w + abs(nz) * t, mat, seen);
    if (!h.over) f(0, gy - 0.5, 0, 2, 1.1 + (h.id % 3) * 0.12, 0.05, 'flag'); // (the stone foot of it)
    const pane = (y, w, hh) => {
      f(0, y, 0, w, hh, 0.03, 'dark');
      f(0, y - 0.1, 0, w + 0.24, 0.1, 0.12, 'step');
      f(0, y + hh, 0, w + 0.2, 0.12, 0.07, 'step');
      const open = R() < 0.6;
      for (const s of [-1, 1]) f(open ? s * (w / 2 + w / 4 + 0.02) : (s * w) / 4, y, open ? 0 : 0.03, w / 2 - 0.02, hh, 0.05, h.shut);
      return open;
    };
    const k = (j * 7 + h.id * 3 + floor(R(2))) % 7;
    if (!h.over) {
      if (k === 1) {
        // a door in its stone frame, up a step
        f(0, gy, 0, 1.36, 2.36, 0.07, 'step');
        f(0, gy, 0.05, 1.04, 2.18, 0.04, h.shut);
        f(0.34, gy + 1, 0.09, 0.07, 0.07, 0.05, 'metal');
      } else if (k === 3 || (k === 5 && h.id % 2)) pane(gy + 1.15, 0.86, 1.05);
    }
    for (const y of [gy + 3.55, gy + 6.1]) {
      if (y < h.y0 + 0.4 || y + 1.5 > h.top || (k + (y > gy + 5)) % 2 === 0) continue;
      const open = pane(y, 0.84, 1.25);
      if (open && R() < 0.3) {
        // a pot of flowers on an iron rail under it
        f(0, y - 0.32, 0.02, 0.9, 0.2, 0.24, 'pot');
        f(0, y - 0.14, 0.04, 0.84, 0.16, 0.2, pick(['bloom', 'leaf', 'leaf']));
      } else if (R() < 0.2) {
        f(0, y - 0.32, 0, 1.7, 0.1, 0.72, 'step');
        for (let a = -0.8; a <= 0.81; a += 0.2) f(a, y - 0.22, 0.66, 0.03, 0.85, 0.03, 'dark');
        f(0, y + 0.62, 0.65, 1.7, 0.04, 0.05, 'dark');
      }
    }
    if (R() < 0.12) f(0.94, gy + 0.2, 0.02, 0.09, h.top - gy - 0.2, 0.09, 'metal'); // (a rainpipe)
  };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const c = at(i, j);
    if (!c || c.room) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const h = houseAt.get(key(i + a, j + b)), o = at(i + a, j + b);
      if (!h || (o && !o.arch && !o.room) || (c.arch && o)) continue;
      const x = X(i) + 1 + a, z = Z(j) + 1 + b;
      front(x, z, -a, -b, h, G(x, z), i + j);
    }
  }
  // the arches: a round of stone at each mouth
  for (const [i0, j0, i1, j1] of ARCHES) {
    const c = at(i0, j0).r, along = j1 - j0 >= i1 - i0 ? !(at(i0 - 1, j0)?.r) : false;
    const y = G(X(i0) + 1, Z(j0) + 1), wide = 4;
    for (const e of [0, 1]) for (let k = 0; k < 7; k++) {
      const t = ((k + 0.5) / 7) * 2 - 1, drop = 0.75 * (1 - Math.sqrt(1 - t * t * 0.96));
      const px = along ? X(i0) + wide / 2 + (t * wide) / 2 : X(e ? i1 + 1 : i0), pz = along ? Z(e ? j1 + 1 : j0) : Z(j0) + wide / 2 + (t * wide) / 2;
      B.box(px, y + 2.75 - drop, pz, along ? wide / 7 + 0.01 : 0.4, drop + 0.06, along ? 0.4 : wide / 7 + 0.01, 'step', seen);
    }
    lamp(X(i0) + (along ? 2 : (i1 - i0 + 1) * 1), Z(j0) + (along ? j1 - j0 + 1 : 2), 2.4);
    void c;
  }

  // ---- the rooms' own walls, with the ways through them
  const T = 0.36;
  const wall = (x0, z0, x1, z1, y, h) => {
    const alongX = z0 === z1;
    const list = WAYS.filter(([x, z]) => (alongX ? abs(z - z0) < 0.1 && x > x0 && x < x1 : abs(x - x0) < 0.1 && z > z0 && z < z1));
    B.wall(x0, z0, x1, z1, h, T, 'plaster', list.map(([x, z, w, y1, sill]) => ({ at: alongX ? x - x0 : z - z0, w, y0: sill, y1 })), y);
    for (const [x, z, w, y1, sill, kind] of list) {
      const b = (a, yy, len, hh, t) => B.box(x + (alongX ? a : 0), y + yy, z + (alongX ? 0 : a), alongX ? len : t, hh, alongX ? t : len, kind === 'door' ? 'wood' : 'step', seen);
      for (const s of [-1, 1]) b(s * (w / 2 + 0.05), sill, 0.15, y1 - sill, T + 0.12);
      b(0, y1, w + 0.36, 0.17, T + 0.14);
      if (kind === 'win') b(0, sill - 0.08, w + 0.3, 0.1, T + 0.24);
    }
  };
  for (const r of STREETS.filter((q) => q[5] === 'room')) {
    const y = r[4], h = 3.12;
    const side = (i, j, a, b) => {
      const o = at(i + a, j + b);
      return !!o && !(o.room && o.r === r);
    };
    for (const [b, j, line] of [[-1, r[1], Z(r[1])], [1, r[3], Z(r[3] + 1)]]) {
      for (let i = r[0], s = -1; i <= r[2] + 1; i++) {
        const on = i <= r[2] && side(i, j, 0, b);
        if (on && s < 0) s = i;
        if (!on && s >= 0) (wall(X(s), line, X(i), line, y, h), (s = -1));
      }
    }
    for (const [a, i, line] of [[-1, r[0], X(r[0])], [1, r[2], X(r[2] + 1)]]) {
      for (let j = r[1], s = -1; j <= r[3] + 1; j++) {
        const on = j <= r[3] && side(i, j, a, 0);
        if (on && s < 0) s = j;
        if (!on && s >= 0) (wall(line, Z(s), line, Z(j), y, h), (s = -1));
      }
    }
    B.roofSpan(X(r[0]) + (r[2] + 1 - r[0]), Z(r[1]) + (r[3] + 1 - r[1]), r[2] + 1 - r[0], r[3] + 1 - r[1], y + h, 0.3);
  }
  // (what shows of the ground under a room that stands over the street beside it is the house's stone foot)

  // ---- the balconies: a slab on the house's stone, a rail with a gap at the end to drop from
  for (const [i0, j0, i1, j1, e] of DECKS) {
    const x0 = X(i0), x1 = X(i1 + 1), z0 = Z(j0), z1 = Z(j1 + 1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, out = e > 0 ? x0 : x1;
    B.box(cx, -0.5, cz, x1 - x0, UP + 0.38, z1 - z0, 'flag');
    B.box(cx, UP - 0.12, cz, x1 - x0 + 0.3, 0.14, z1 - z0, 'step');
    B.box(out + e * 0.08, UP, cz + 0.7 * e, 0.12, 0.92, z1 - z0 - 1.4, 'wood');
    B.box(out + e * 0.08, UP + 0.92, cz + 0.7 * e, 0.2, 0.08, z1 - z0 - 1.3, 'wood', seen);
  }

  // ---- the house in the middle: a passage behind, the long room before it
  wall(-9.9, -17, 9.9, -17, UP, 3.12);
  B.box(0.6, UP, -14.6, 0.36, 3.12, 1.5, 'wood');
  prop('table', -5.6, -14.6, 0.2, 2);
  prop('shelf', 9.3, -20.6, -PI / 2, 3);
  prop('cabinet', -9.4, -20.4, PI / 2, 4);
  prop('crate', 4.4, -15.9, 0.1, 5);
  prop('crate_small', 5.4, -16.1, 0.6, 6);
  prop('barrel', -9.2, -16.2, 0, 7);
  lamp(-5, -14.5, 2.7);
  lamp(5, -14.5, 2.7);
  lamp(0, -19.5, 2.7);
  // the rooms over the sites
  prop('crate', -10.9, -9.3, 0.1, 11);
  prop('shelf', -13.6, -4.6, PI, 12);
  prop('crate', 14.9, -4.8, 0.2, 13);
  prop('table', 11.4, -9.2, 0, 14);
  lamp(-13, -7, 2.6);
  lamp(13, -7, 2.6);

  // ---- the square: a fountain in the middle of it, a café's tables, trees in tubs
  const fy = UP;
  B.cyl(0, fy, -5, 2.1, 0.62, 'flag', { sides: 8 });
  B.cyl(0, fy + 0.62, -5, 2.2, 0.12, 'step', { sides: 8, collide: false });
  B.cyl(0, fy + 0.6, -5, 1.8, 0.16, 'dark', { sides: 16, collide: false });
  B.cyl(0, fy, -5, 0.62, 2.1, 'flag', { sides: 8 });
  B.cyl(0, fy + 1.5, -5, 1, 0.2, 'step', { sides: 12, collide: false });
  B.cyl(0, fy + 2.1, -5, 0.34, 0.6, 'step', { sides: 8, collide: false });
  const tub = (x, z, big = 1) => {
    const y = G(x, z);
    B.box(x, y, z, 1.05 * big, 0.72, 1.05 * big, 'pot');
    // a clipped bush: rounds of leaf, each smaller than the one under it
    B.box(x, y + 0.66, z, 0.94 * big, 0.08, 0.94 * big, 'shut_brown', seen);
    for (const [a, r, t] of [[0.74, 0.4, 0.22], [0.92, 0.5, 0.3], [1.2, 0.42, 0.26], [1.42, 0.26, 0.18]]) B.cyl(x, y + a, z, r * big, t, 'leaf', { sides: 9, ry: a * 3, collide: false });
    for (let q = 0; q < 6; q++) B.box(x + Math.cos(q * 1.05 + x) * 0.42 * big, y + 0.98 + (q % 3) * 0.12, z + Math.sin(q * 1.05 + x) * 0.42 * big, 0.12, 0.12, 0.12, 'bloom', { ry: q, collide: false });
  };
  const wallet = (x, z, w, d, h = 1.12) => {
    // a low wall with a stone top: to crouch behind
    const y = G(x, z);
    B.box(x, y - 0.3, z, w, h + 0.3, d, 'flag');
    B.box(x, y + h, z, w + 0.14, 0.1, d + 0.14, 'step', seen);
  };
  const screen = (x, z, w, d, mat = 'lime_sand', h = 3.1) => {
    // a garden wall over the height of a head, tiled along the top
    const y = G(x, z);
    B.box(x, y - 0.3, z, w, h + 0.3, d, mat);
    B.box(x, y + h, z, w + 0.24, 0.14, d + 0.24, 'rooftile', seen);
  };
  const cafe = (x, z, r) => {
    const y = G(x, z);
    B.cyl(x, y, z, 0.05, 2.9, 'metal', { sides: 6, collide: false });
    B.cyl(x, y + 0.74, z, 0.55, 0.06, 'wood', { sides: 12 });
    B.cone(x, y + 2.5, z, 1.5, 0.5, r, 8);
    for (const [a, b] of [[-0.95, 0.1], [0.9, -0.3]]) B.box(x + a, y, z + b, 0.42, 0.46, 0.42, 'wood', seen);
  };
  cafe(-7.6, -9.6, 'shut_red');
  cafe(7.4, -0.4, 'shut_blue');
  tub(-5.4, 0.6);
  tub(5.2, -9.6);
  tub(-9, -1.6);
  tub(3.2, -0.6, 0.9);
  wallet(-3.4, -1.2, 3.2, 0.5);
  wallet(6.6, -5.4, 0.5, 3);
  lamp(-8.8, -4, 3.2);
  lamp(8.8, -3, 3.2);

  // ---- A, the courtyard: a well, an arcade along the far side, garden walls to come round
  site(-27, -10);
  prop('well', -31.6, -13.2, 0.3, 2);
  prop('crate', -25.2, -8.4, 0.15, 21);
  prop('crate', -25.1, -11.6, 0.3, 22);
  prop('barrel', -28.9, -8.2, 0, 23);
  prop('cart', -33.4, -6.3, 0.5, 1);
  screen(-23.4, -5.4, 0.45, 2.7, 'lime_rose');
  screen(-27.6, -14.7, 4.2, 0.45, 'lime_rose');
  wallet(-20.4, -12.6, 0.55, 3);
  wallet(-31.9, -9.6, 0.55, 2.6);
  tub(-19.2, -5);
  tub(-35, -15, 1);
  for (let k = 0; k < 4; k++) {
    // the arcade: posts, a tiled lean-to over them
    B.box(-33.9, 0, -15.2 + k * 3.5, 0.42, 2.7, 0.42, 'step');
  }
  B.box(-34.9, 2.86, -10, 2.7, 0.14, 11.8, 'rooftile', { rz: 0.16, collide: false });
  B.box(-33.9, 2.5, -10, 0.3, 0.22, 11.6, 'wood', seen);
  lamp(-34.6, -12, 2.4);
  lamp(-22, -15, 3.2);
  lamp(-24, -4.8, 3.2);

  // ---- B, the market hall: a tiled roof on posts over the whole of it, stalls in rows
  site(27, -10);
  for (const x of [21.5, 27, 32.5]) for (const z of [-14.8, -5.2]) B.box(x, 0, z, 0.44, 4, 0.44, 'step');
  B.box(27, 4, -10, 18, 0.18, 12, 'planks', seen);
  for (let x = 20; x <= 34; x += 3.5) B.box(x, 3.74, -10, 0.24, 0.28, 11.8, 'wood', seen);
  B.roofSpan(27, -10, 9, 6, 4, 0.3);
  const stall = (x, z, ry, cloth) => {
    const b = B.sub(x, z, ry, G(x, z));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 1.35, 0, sz * 0.8, 0.1, 2.3, 0.1, 'wood', seen);
    b.box(0, 2.3, 0, 3.1, 0.07, 2.1, cloth, seen);
    for (const s of [-1, 1]) b.box(0, 2.08, s * 1.05, 3.1, 0.24, 0.03, cloth, seen);
    b.box(0, 0, 0, 2.7, 0.98, 0.9, 'planks');
    for (let k = 0; k < 4; k++) b.box(-1 + k * 0.66, 0.98, 0, 0.56, 0.16, 0.7, 'wood', seen);
    for (let k = 0; k < 4; k++) b.box(-1 + k * 0.66, 1.12, 0, 0.48, 0.08, 0.6, ['bloom', 'leaf', 'pot', 'shut_brown'][k], seen);
  };
  stall(22.6, -7.2, 0, 'shut_red');
  stall(33, -12.6, PI / 2, 'shut_green');
  prop('crate', 25.2, -8.2, 0.2, 32);
  prop('crate', 28.9, -11.8, 0, 33);
  prop('crate', 28.8, -8.3, 0.3, 34);
  prop('barrel', 25.1, -11.9, 0, 35);
  prop('barrel', 35.1, -4.9, 0, 36);
  screen(22, -13.9, 2.6, 0.45);
  screen(24.6, -5.4, 0.45, 2.6);
  screen(30.6, -14.6, 0.45, 2.6);
  wallet(31.8, -7, 2.4, 0.5);
  for (const [x, z] of [[21.5, -10], [27, -13.4], [32.5, -9], [27, -6]]) lamp(x, z, 3.4);
  // the back shop
  prop('shelf', 41.4, -12.6, -PI / 2, 37);
  prop('shelf', 41.4, -10.4, -PI / 2, 38);
  prop('table', 38.6, -13, 0.1, 39);
  lamp(39, -9, 2.7);

  // ---- the attackers' end, and what stands about in the lanes
  prop('cart', -13.6, 32.6, 1.2, 2);
  prop('crate', 12.8, 31.4, 0.2, 41);
  prop('crate', 13.9, 31.2, 0.1, 42);
  prop('barrel', -9.2, 37.2, 0, 43);
  tub(3.4, 30.8);
  tub(9, 36.8);
  // Weavers' Row
  prop('cart', -30.8, 14.2, 0.3, 3);
  prop('crate', -23.2, 19.4, 0.1, 44);
  prop('crate', -24.3, 19.6, 0.3, 45);
  prop('barrel', -33, 19.6, 0, 46);
  prop('barrel', -32.2, 20.3, 0, 47);
  wallet(-27.4, 17, 2.8, 0.5);
  stall(-22.3, 14.1, PI / 2, 'shut_blue');
  tub(-23.3, 10.6, 0.9);
  tub(-20.8, 5.2, 0.9);
  prop('crate', -23.3, 0.4, 0.1, 48);
  prop('crate_small', -23.4, 1.4, 0.6, 49);
  screen(-40.8, 7.6, 2.4, 0.42);
  prop('barrel', -41.4, -1, 0, 50);
  prop('crate', -38.8, 12.6, 0.1, 51);
  screen(-27.4, 26.4, 2, 0.42);
  // Potters' Row
  prop('crate', 21.4, 18.6, 0.2, 52);
  prop('crate', 33.3, 10.7, 0, 53);
  prop('crate', 32.2, 10.7, 0.1, 54);
  stall(27, 17.6, 0, 'shut_red');
  wallet(29.4, 14.2, 0.5, 2.6);
  for (const [x, z] of [[21, 11], [21.8, 10.8], [32.9, 18.9], [38.9, 0.6]]) prop('barrel', x, z, 0, 55);
  tub(23.3, 6.4, 0.9);
  tub(20.8, 0.4, 0.9);
  screen(38.6, 6.6, 1.9, 0.42);
  screen(27.4, 26, 2, 0.42);
  // the Steps and the ways across
  prop('crate', -5.2, 16.8, 0.15, 56);
  prop('crate', 4.6, 14.9, 0.1, 57);
  prop('barrel', -2.7, 24.8, 0, 58);
  prop('cart', -10.4, 21.2, 1.4, 4);
  tub(12.4, 17.1, 0.8);
  // the defenders' end: garden walls across the long street, a car left where it stood
  screen(-16.4, -34.7, 0.45, 2.8);
  screen(-20.6, -33.2, 0.45, 2.6);
  screen(16.4, -33.3, 0.45, 2.8);
  screen(21, -34.7, 0.45, 2.6);
  wallet(-3.4, -32.6, 3, 0.5);
  prop('car_wreck', 9.2, -37, PI / 2 - 0.08, 2);
  prop('crate', -12.6, -37, 0.2, 61);
  tub(-7, -37.2);
  tub(-12.9, -26, 0.8);
  tub(13, -31, 0.8);
  prop('crate', 23, -26.9, 0.1, 62);
  prop('barrel', -22.8, -27.2, 0, 63);
  for (const [x, z] of [[-8, -33], [8, -33], [-31, -34.6], [31, -34.6], [-29.8, -24], [31.8, -24], [-18, -26], [18, -26], [-6, 34], [8, 34], [-26, 22], [-22, 9], [-41, 10], [-27, 32], [28, 14], [22, 6], [38, 8], [27, 32], [3.6, 6], [4, 13], [12, 15.5]]) lamp(x, z, 3);

  // ---- over the alleys: washing on its lines, bunting over the square, lanterns
  const cloth = ['lime_cream', 'shut_blue', 'shut_red', 'lime_ochre', 'lime_cream'];
  const line = (x0, z0, x1, z1, y, kind) => {
    const L = hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), b = B.sub((x0 + x1) / 2, (z0 + z1) / 2, ry, G((x0 + x1) / 2, (z0 + z1) / 2) + y);
    b.box(0, 0, 0, L, 0.02, 0.02, 'dark', seen);
    if (kind === 'wash') for (let a = -L / 2 + 0.5; a < L / 2 - 0.4; a += R(0.95, 0.7)) b.box(a, -R(0.95, 0.55), 0, R(0.62, 0.4), 0.95, 0.02, pick(cloth), seen);
    else for (let a = -L / 2 + 0.5; a < L / 2 - 0.3; a += 0.8) b.box(a, -0.3, 0, 0.26, 0.3, 0.02, pick(['shut_red', 'lime_ochre', 'shut_blue', 'lime_cream']), { rz: PI / 4, collide: false });
  };
  for (const [x0, z0, x1, z1] of [[-24, 7.5, -20, 6.4], [-24, -1, -20, -0.4], [-42, 3, -38, 3.6], [20, 5.5, 24, 6.4], [36, 3, 40, 2.4], [-6, 26, -2, 25.4], [2, 5, 6, 5.6], [-28, 27, -24, 28], [24, 27, 28, 26.2], [-34, -21, -30, -20.4], [30, -21, 34, -21.6], [8, 14, 8.6, 18], [-13, 20, -13.4, 24]]) line(x0, z0, x1, z1, 4.3, 'wash');
  for (const [x0, z0, x1, z1] of [[-10, -11.6, 10, 1.4], [-10, 1.6, 10, -11.8], [-34, 12.4, -20, 21], [20, 18, 34, 10.6]]) line(x0, z0, x1, z1, 4.8, 'flags');

  // the ground a site is painted on: a square in yellow, its corners open
  function site(x, z) {
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      B.box(x + s * 1.75, 0.03, z + e * 2.6, 1.7, 0.012, 0.14, 'hazard', seen);
      B.box(x + s * 2.6, 0.03, z + e * 1.75, 0.14, 0.012, 1.7, 'hazard', seen);
    }
  }

  // windows one can go out of: where, and which way they look
  const sills = WAYS.filter((q) => q[5] === 'win').map(([x, z]) => (z === -12 ? [x, z, 0, 1] : [x, z, 1, 0]));
  const row = (z, yaw) => [-7, -5, -3, -1, 1, 3, 5, 7].map((x) => ({ x, z: z + (abs(x) % 4 === 1 ? 0.9 : 0), y: LEVEL + G(x, z), yaw }));
  return {
    sills,
    ends: [row(33.6, 0), row(-35.4, PI)],
    sites: [{ name: 'A', x: -27, z: -10, place: 'Courtyard' }, { name: 'B', x: 27, z: -10, place: 'Market hall' }],
    // for the bots. hold: where a defender waits, and what he watches. ways: how the attackers come at a site, spot by spot, the last just inside.
    // keep: where to wait for them to come back for it, once it is armed
    plan: [
      {
        hold: [[-32.8, -11.2, -22, -2], [-19.4, -14.6, -14, -14], [-28.6, -13.4, -22, -3], [-29.6, -8.6, -38, -8], [-13.4, -5.6, -10, -7.2], [-21.4, -14.8, -22, -2]],
        ways: [[[-26, 26], [-24.8, 15], [-22, 8], [-22, -2]], [[-26, 26], [-36, 16], [-40.4, 3.4], [-37, -8]], [[-4, 22], [4, 10], [-5, -3], [-17, -14]]],
        keep: [[-22, 2, -27, -10], [-19.4, -14, -27, -10], [-35, -8, -27, -10], [-32.8, -14.8, -27, -10], [-13.4, -5.6, -27, -10], [-22, -19, -27, -10]],
      },
      {
        hold: [[31, -11.2, 22, -2], [19.6, -12, 14, -14], [26.4, -13.8, 22, -3], [33.8, -8.8, 36, -11.4], [13.6, -9.4, 10, -6.8], [22.8, -9.2, 22, -2]],
        ways: [[[26, 26], [26, 12], [22, 7], [22, -2.4]], [[26, 26], [36, 14.2], [37.6, 9.4], [38, -6]], [[-4, 22], [4, 10], [5, -3], [17, -14]]],
        keep: [[22, 2, 27, -10], [19.6, -12, 27, -10], [38, -11.4, 27, -10], [32, -19, 27, -10], [13.6, -9.4, 27, -10], [34.6, -15, 27, -10]],
      },
    ],
    // ...and the middle, for whoever is sent to hold it
    mid: [[-4.6, -13.4, -3, -1], [5.6, -13.4, 4, 2], [7.6, -4, 4, 6]],
  };
}
