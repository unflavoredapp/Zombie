// Frostpeak Station, Kill Confirmed's map (shared/dogtags.js), and one of the two that are team deathmatched on: some 100 m by 72 of a radar station high in the
// mountains, under snow, in a bowl among the rocks (OUTLINE: no side of it is straight). The two sides come in from the west and the east, and what lies on one half lies mirrored on the other: neither has the better end.
//
//   - Three ways across. North, the terrace: the radar under its dome, a laboratory to go through on either side of it. In the middle, the hangar: in by the
//     big doors at its ends or the small ones in its sides, with a gallery along its north wall, a stair at either end and windows over the terrace.
//     South, the glacier: a tunnel cut through the ice from end to end, with a cavern in the middle of it that opens north, to the hangar, and south, to the ledge.
//   - A wall runs before either end with four ways through it, a slab a few strides out from each.
//
// x runs west to east, z north (-) to south (+). The station lies level; the peaks round it are the world's own ground (arena.js).
import { mulberry32 } from './rng.js';
import { CARS } from './cars.js';

// the foot of the rock round it, from the north, clockwise: the east half, the west is its mirror
const HALF = [[0, -32.8], [7, -34.6], [13, -37], [21, -34.4], [28, -35.6], [34, -31.4], [39.4, -30.6], [44.6, -24.4], [45.8, -17], [50.4, -9], [49, 1.4], [50, 9], [45, 17.4], [43.8, 25], [37.6, 27.8], [33, 33.6], [25, 32.6], [17, 36.4], [8, 34.2], [0, 36.8]];
export const OUTLINE = [...HALF, ...HALF.slice(1, -1).reverse().map(([x, z]) => [-x, z])];
// how far out of it a spot is (0: in it)
export function outside(x, z) {
  let inn = false, d = Infinity;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [ax, az] = OUTLINE[i], [bx, bz] = OUTLINE[j], ux = bx - ax, uz = bz - az;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inn = !inn;
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
    d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t));
  }
  return inn ? 0 : d;
}
export const FROSTPEAK = { hx: 51, hz: 38, name: 'Frostpeak Station' };
export const UP = 3.6; // m: the gallery's floor
const { PI, floor, abs, max, min } = Math;
const seen = { collide: false };

export function frostpeak({ B, lights, LEVEL }) {
  const rng = mulberry32(0xf2057), R = (a = 1, b = 0) => b + rng() * (a - b), pick = (l) => l[floor(rng() * l.length)];
  const lamp = (x, z, y = 3) => lights.push({ x, y: LEVEL + y, z, kind: 'lamp' });
  let seed = 900;
  const prop = (type, x, z, ry = 0, o = {}) => B.prop(type, x, z, ry, { seed: seed++, ly: 0, ...o });
  const cars = [];
  const car = (model, x, z, ry, paint) => {
    cars.push({ model, x, y: LEVEL + 0.02, z, ry, paint });
    const b = B.sub(x, z, ry);
    for (const [w, y0, y1, z0, z1] of CARS[model]) b.solid(0, y0, (z0 + z1) / 2, w * 2, y1 - y0, z1 - z0, 'metal');
  };
  // snow lying on what has a top: a little over the edge all round
  const cap = (x, y, z, w, d, h = 0.12, o = {}) => B.box(x, y, z, w + 0.12, h, d + 0.12, 'snow', { ...seen, ...o });
  const both = (f) => (f(-1), f(1));

  // ---------------------------------------------------------------- what is underfoot: snow, the tracks driven through it, bare concrete under roofs
  B.box(0, -0.2, 0, 106, 0.21, 80, 'snow', seen);
  const pad = (x0, z0, x1, z1, mat, y = 0.02) => B.box((x0 + x1) / 2, -0.1, (z0 + z1) / 2, x1 - x0, 0.1 + y, z1 - z0, mat, seen);
  both((s) => {
    pad(min(s * 26, s * 34), -31, max(s * 26, s * 34), 31, 'snow_track', 0.016); // (the road along each end)
    pad(min(s * 15, s * 48), 0.2, max(s * 15, s * 48), 6.2, 'snow_track', 0.018);
    // (between the ruts, and along them, it is not trodden)
    for (const [z, w] of [[3.2, 0.9], [0.3, 0.5], [6.1, 0.5]]) B.box(s * 31.5, 0, z, 33, 0.035, w, 'snow', seen);
    for (const [x, w] of [[30, 1], [26.1, 0.5], [33.9, 0.5]]) B.box(s * x, 0, 0, w, 0.032, 62, 'snow', seen);
  });
  pad(-26, -19, 26, -10.6, 'snow_track', 0.016);
  pad(-24, 10, 24, 13.2, 'snow_track', 0.016);
  for (let i = 0; i < 80; i++) B.box(R(46, -46), 0.01, R(32, -32), R(3.4, 0.8), 0.012 + (i % 7) * 0.002, R(1.6, 0.4), i % 4 ? 'snow' : 'snow_track', { ry: R(PI), collide: false });

  // ---------------------------------------------------------------- how things are built
  const wall = (x0, z0, x1, z1, h, mat, ways = [], t = 0.35, frame = 'hall_dark', ly = 0) => {
    B.wall(x0, z0, x1, z1, h, t, mat, ways.map(([at, w, y0, y1, glass]) => ({ at, w, y0, y1, glass: !!glass })), ly);
    const alongX = z0 === z1;
    for (const [at, w, y0, y1] of ways) {
      const b = (a, y, len, hh, tt, mt = frame) => B.box(alongX ? x0 + at + a : x0, y + ly, alongX ? z0 : z0 + at + a, alongX ? len : tt, hh, alongX ? tt : len, mt, seen);
      for (const s of [-1, 1]) b(s * (w / 2 + 0.06), y0, 0.16, y1 - y0, t + 0.12);
      b(0, y1, w + 0.4, 0.18, t + 0.14);
      if (y0 > 0) b(0, y0 - 0.08, w + 0.3, 0.1, t + 0.24, 'snow');
    }
  };
  // slabs of concrete side by side, n of them, snow along the top
  const slabs = (x, z, alongX, n, h = 2.7) => {
    const L = n * 1.3;
    B.box(x, 0, z, alongX ? L : 0.42, h, alongX ? 0.42 : L, 'concrete_pale');
    B.box(x, 0, z, alongX ? L : 0.9, 0.34, alongX ? 0.9 : L, 'concrete_pale');
    for (let k = 1; k < n; k++) B.box(alongX ? x - L / 2 + k * 1.3 : x, 0, alongX ? z : z - L / 2 + k * 1.3, alongX ? 0.04 : 0.46, h - 0.02, alongX ? 0.46 : 0.04, 'dark', seen);
    cap(x, h, z, alongX ? L : 0.42, alongX ? 0.42 : L, 0.14);
    for (const e of [-1, 1]) B.box(alongX ? x : x + e * 0.225, 1.5, alongX ? z + e * 0.225 : z, alongX ? L : 0.012, 0.24, alongX ? 0.012 : L, 'hazard', seen);
  };
  // something to crouch behind: concrete, or snow packed in a wall
  const low = (x, z, w, d, h = 1.1) => (B.box(x, 0, z, w, h, d, 'concrete_pale'), cap(x, h, z, w, d, 0.1));
  const bank = (x, z, w, d, h = 1.05) => (B.box(x, 0, z, w, h, d, 'snow'), B.box(x, 0, z, w + 0.36, h * 0.45, d + 0.36, 'snow'));
  // a big container and the snow on it
  const crate = (x, z, ry) => (prop('shipping_container', x, z, ry), cap(x, 2.6, z, 2.4, 6, 0.14, { ry }));

  // ---------------------------------------------------------------- round it all: rock, in steps, snow on every one
  // (a crag: two blocks leaning one on the other, snow slid down the lean of them)
  const crag = (x, z, w, h, d) => {
    const lean = { ry: R(PI), rx: R(0.2, -0.2), rz: R(0.2, -0.2), collide: false };
    B.box(x, -1, z, w, h + 1, d, 'frost_rock', lean);
    B.box(x, h - 0.1, z, w * 0.98, 0.34, d * 0.98, 'snow', lean);
    B.box(x + R(1.4, -1.4), -1, z + R(0.8, -0.8), w * 0.7, h * R(0.95, 0.6) + 1, d * 0.9, 'frost_rock', { ry: R(PI), rx: R(0.3, -0.3), rz: R(0.3, -0.3), collide: false });
  };
  OUTLINE.forEach(([ax, az], i) => {
    const [bx, bz] = OUTLINE[(i + 1) % OUTLINE.length], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, ry = Math.atan2(-uz, ux);
    const at = (t, out) => [ax + ux * t + uz * out, az + uz * t - ux * out];
    const [mx, mz] = at(L / 2, 0.75);
    B.box(mx, -0.4, mz, L + 1.3, 5.6, 1.5, 'frost_rock', { ry });
    B.box(mx, 5.2, mz, L + 1.5, 0.3, 1.8, 'snow', { ry, collide: false });
    for (let t = 1.2; t < L; t += 3.4) {
      crag(...at(t + R(0.7, -0.7), R(3.6, 2.7)), R(4.6, 3.4), R(8, 5.4), R(3.2, 2.2));
      if (R() < 0.6) crag(...at(t, R(8, 5.6)), R(6, 4), R(13, 8), R(5, 3.4));
      // (snow heaped against its foot)
      if (R() < 0.7) B.box(...((p) => [p[0], 0, p[1]])(at(t, -0.1)), R(3, 1.6), R(0.36, 0.14), R(1.5, 0.8), 'snow', { ry: ry + R(0.3, -0.3), collide: false });
    }
  });
  // beyond it: masts with a red lamp, tanks, a second dome on its rise
  for (const [x, z, h] of [[-58, -44, 26], [60, 42, 22]]) {
    B.cyl(x, 0, z, 0.45, h, 'metal', { sides: 6, collide: false });
    for (let k = 1; k < 6; k++) B.box(x, (h * k) / 6, z, 2.8 - k * 0.36, 0.12, 0.12, k % 2 ? 'hall_red' : 'hall_white', seen);
    B.box(x, h, z, 0.4, 0.4, 0.4, 'emissive_red', seen);
  }
  const dome = (x, y, z, r, collide) => {
    // (a ball of rings: what a radar turns under)
    const n = 16, from = -0.45;
    for (let k = 0; k < n; k++) {
      const a0 = from + ((PI / 2 - from) * k) / n, a1 = from + ((PI / 2 - from) * (k + 1)) / n, am = (a0 + a1) / 2;
      B.cyl(x, y + r * (Math.sin(a0) - Math.sin(from)), z, r * Math.cos(am), r * (Math.sin(a1) - Math.sin(a0)) + 0.01, k % 4 ? 'radome' : 'hall_white', { sides: 24, collide });
    }
  };
  dome(-70, 6, 30, 7, false);

  // ---------------------------------------------------------------- either end: its wall, four ways through, the huts they came out of
  both((s) => {
    for (const [a, b, X] of [[-32.6, -26.6, 34.6], [-21.2, -6.5, 36.6], [-2, 2, 34.8], [6.5, 20.4, 36.6], [25.6, 31.4, 34.6]]) {
      const x = s * X;
      B.box(x, 0, (a + b) / 2, 0.62, 3.4, b - a, 'concrete_pale'); // (thick enough that nothing opens it)
      cap(x, 3.4, (a + b) / 2, 0.7, b - a, 0.18);
      for (let z = a + 1; z < b - 0.5; z += 2.6) B.box(x, 0, z, 0.74, 3.3, 0.3, 'concrete_pale', seen);
      B.box(x, 2.4, (a + b) / 2, 0.63, 0.5, b - a, s < 0 ? 'hall_teal' : 'hazard', seen); // (whose end it is)
    }
    for (const [X, z] of [[34.6, -26.6], [36.6, -21.2], [36.6, -6.5], [34.8, -2], [34.8, 2], [36.6, 6.5], [36.6, 20.4], [34.6, 25.6]]) B.box(s * X, 0, z, 0.68, 3.42, 0.24, 'hazard', seen);
    slabs(s * 31, -24.2, false, 3); slabs(s * 31, 24.2, false, 3); slabs(s * 30.6, -4.2, false, 3); slabs(s * 26, 3.6, false, 4);
    // the huts, half drifted over, each along the rock behind it
    for (const [hx, hz, ry] of [[48.4, -4, 0.1], [48.3, 5.4, -0.1], [46.4, -13.2, 0.46], [46.2, 13.4, -0.52]]) {
      const b = B.sub(s * hx, hz, s * ry), f = -s;
      b.box(0, 0, 0, 1.9, 2.9, 7.6, 'frost_wall');
      b.box(f * 0.3, 2.9, 0, 2.7, 0.16, 8.2, 'hall_dark', seen);
      b.box(f * 0.2, 3.06, 0, 2.7, 0.3, 8.2, 'snow', seen);
      for (const a of [-2.4, 2.4]) (b.box(f * 0.98, 1.05, a, 0.06, 0.9, 1.3, 'lampglow', seen), b.box(f * 1, 0.95, a, 0.14, 0.1, 1.5, 'snow', seen));
      b.box(f * 0.98, 0, 0, 0.06, 2.1, 1, 'hall_red', seen);
    }
    prop('generator', s * 43.6, -21.6, PI / 2); prop('barrel', s * 43.4, 19.4); prop('barrel', s * 42.8, 20.2); prop('military_crate', s * 40, 25.2, 0.3); prop('pallet', s * 44.4, -8.6, 0.2);
    prop('sandbags', s * 40, -10.6, PI / 2); prop('sandbags', s * 40, 10.6, PI / 2);
    for (const z of [-24, -4, 4, 24]) lamp(s * 40, z, 4);
  });

  // ---------------------------------------------------------------- the hangar
  const W = 15, D = 9.4, H = 7.6;
  both((s) => {
    // its ends: the big doors, slid a part of the way
    wall(s * W, -D + 0.15, s * W, D - 0.15, H, 'frost_wall', [[D - 0.15 + 2.6, 6.4, 0, 4.2]], 0.3, 'hazard');
    for (const z of [-1.7, 7.4]) B.box(s * (W + 0.26), 0.1, z, 0.14, 4.6, 1.7, 'metal', seen);
    B.box(s * (W + 0.3), 4.7, 2.6, 0.2, 0.24, 11, 'hall_dark', seen);
    // its south side: two doors; ribs
    B.box(s * (W + 0.17), 5.9, 0, 0.05, 0.7, D * 2, 'hall_red', seen);
    for (const z of [-D, D]) B.box(s * (W + 0.1), 0, z, 0.4, H, 0.4, 'metal', seen);
  });
  wall(-W, D, W, D, H, 'frost_wall', [[6, 2.6, 0, 2.6], [10.6, 1.8, 1.1, 2.3, 1], [W, 2.6, 1.1, 2.3, 1], [W * 2 - 10.6, 1.8, 1.1, 2.3, 1], [W * 2 - 6, 2.6, 0, 2.6]], 0.3, 'hall_dark');
  wall(-W, -D, W, -D, UP, 'frost_wall', [[9, 2.6, 0, 2.6], [W * 2 - 9, 2.6, 0, 2.6]], 0.3, 'hall_dark');
  wall(-W, -D, W, -D, H - UP, 'frost_wall', [[5.5, 2.8, 0.95, 2.4, 1], [W, 2.8, 0.95, 2.4, 1], [W * 2 - 5.5, 2.8, 0.95, 2.4, 1]], 0.3, 'hall_dark', UP);
  for (const s of [-1, 1]) for (let x = -12; x <= 12; x += 4) if (![-8, 8].includes(x)) B.box(x, 0, s * (D + 0.2), 0.3, H, 0.24, 'metal', seen);
  both((s) => B.box(0, 5.9, s * (D + 0.17), W * 2, 0.7, 0.05, 'hall_red', seen));
  pad(-W, -D, W, D, 'hall_block', 0.03);
  for (let k = 0; k < 9; k++) B.box(-12 + k * 3, 0.02, 2.6, 1.6, 0.014, 0.22, 'hazard', seen);
  // a round roof, in five steps, white
  for (let k = 0; k < 5; k++) {
    const d = D * 2 * Math.cos((k / 5) * 1.35) + 0.7;
    B.box(0, H + k * 0.62, 0, W * 2 + 0.7, 0.62, d, 'frost_wall', k ? seen : {});
    B.box(0, H + k * 0.62 + 0.6, 0, W * 2 + 0.9, 0.16, d + 0.1, 'snow', seen);
  }
  B.roofSpan(0, 0, W, D, H, 0.3);
  for (let x = -W + 3; x < W; x += 4) (B.box(x, H - 0.45, 0, 0.26, 0.45, D * 2 - 0.4, 'metal', seen), B.box(x, H - 0.5, 1, 0.5, 0.06, 1.6, 'hall_lamp', seen));
  // the gallery along its north side, and a stair up to it by either end
  const GZ = -5.8, n = 9, S = 0.5, SW = 1.4, stairs = [];
  B.box(0, UP - 0.3, (-D + GZ) / 2 + 0.07, W * 2 - 0.3, 0.3, GZ + D - 0.15, 'metal');
  B.box(0, UP - 0.005, (-D + GZ) / 2 + 0.07, W * 2 - 0.4, 0.02, GZ + D - 0.25, 'hall_block', seen);
  for (const x of [-10, -3.4, 3.4, 10]) (B.box(x, 0, GZ - 0.3, 0.36, UP - 0.3, 0.36, 'metal'), B.box(x, 0, GZ - 0.3, 0.6, 0.2, 0.6, 'hazard', seen));
  both((s) => {
    const x = s * 12.4;
    for (let k = 0; k < n; k++) B.box(x, 0, GZ + (n - k - 0.5) * S, SW, ((k + 1) * UP) / n, S, k % 2 ? 'metal' : 'hall_dark');
    stairs.push({ a: [x, GZ + n * S + 0.75], b: [x, GZ - 0.8], hw: SW / 2 });
    B.box(s * 11.7, 0.4, GZ + (n * S) / 2, 0.08, UP + 0.2, n * S, 'metal');
    const rail = (a, b) => (B.box((a + b) / 2, UP, GZ - 0.05, b - a, 0.95, 0.08, 'metal'), B.box((a + b) / 2, UP + 0.95, GZ - 0.05, b - a, 0.06, 0.14, 'hazard', seen));
    rail(min(s * 13.1, s * 14.8), max(s * 13.1, s * 14.8));
  });
  B.box(0, UP, GZ - 0.05, 23.4, 0.95, 0.08, 'metal');
  B.box(0, UP + 0.95, GZ - 0.05, 23.4, 0.06, 0.14, 'hazard', seen);
  for (const [t, x, z] of [['crate', -4.6, -8.4], ['crate', 4.6, -8.4], ['crate_small', 0.3, -6.8]]) prop(t, x, z, 0.1, { ly: UP });
  // on its floor: the snowcat in the middle, on its tracks; crates, benches, drums
  {
    const b = B.sub(0, 2.7, 0.06);
    both((s) => {
      b.box(s * 1.05, 0, 0, 0.8, 0.95, 5.2, 'hall_dark');
      for (let k = 0; k < 6; k++) b.box(s * 1.05, 0.2 + (k % 2) * 0.02, -2.2 + k * 0.88, 0.86, 0.5, 0.5, 'metal', seen);
    });
    b.box(0, 0.55, 0, 1.6, 0.6, 5, 'metal');
    b.box(0, 0.95, 0.3, 2.7, 0.55, 4.6, 'hall_red');
    b.box(0, 1.5, 1, 2.5, 1.25, 2.9, 'hall_red');
    b.box(0, 1.75, 1, 2.56, 0.62, 2.3, 'hall_night', seen);
    b.box(0, 2.75, 1, 2.6, 0.1, 3, 'hall_white', seen);
    b.box(0, 0.35, -3, 3.3, 0.9, 0.16, 'hazard'); // (its blade)
    for (const s of [-1, 1]) b.box(s * 0.9, 1.1, -2.04, 0.3, 0.2, 0.06, 'hall_lamp', seen);
  }
  both((s) => {
    low(s * 7.6, 5.4, 0.6, 3); prop('military_crate', s * 6.8, -2.4, 0.1 * s); prop('crate', s * 8.2, -2.2, 0.3); prop('barrel', s * 14.2, 8.4); prop('barrel', s * 13.4, 8.6);
    prop('locker', s * 2.4, -9, 0); prop('toolbox', s * 4, 8.6, 0.3); prop('fuel_tank', s * 11.4, 7.7, 0);
    lamp(s * 8, 2, 5.6); lamp(s * 8, -7.6, 2.6); lamp(s * 6, -7.6, UP + 2.2);
  });
  lamp(0, -2, 5.6);

  // ---------------------------------------------------------------- north, the terrace: the radar under its dome
  B.cyl(0, 0, -22.4, 4.7, 3.4, 'concrete_pale', { sides: 20 });
  B.cyl(0, 3.4, -22.4, 5.1, 0.3, 'hall_dark', { sides: 20, collide: false });
  B.cyl(0, 3.7, -22.4, 5, 0.14, 'snow', { sides: 20, collide: false });
  dome(0, 3.7, -22.4, 5, true);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * PI * 2 + 0.3;
    B.box(Math.cos(a) * 4.72, 1.3, -22.4 + Math.sin(a) * 4.72, 0.12, 0.7, 1.5, k % 2 ? 'hall_dark' : 'lampglow', { ry: -a, collide: false });
  }
  both((s) => {
    low(s * 7.4, -17.2, 3, 0.6); bank(s * 9.6, -24.6, 0.9, 3.4); slabs(s * 6.2, -30.4, false, 3, 2.5);
    prop('satellite_dish', s * 12.6, -31.2, s > 0 ? PI : 0);
    crate(s * 21.6, -14.2, s * 0.2); low(s * 14.4, -13.2, 0.6, 2.6); bank(s * 27.6, -10.6, 3, 0.9);
    prop('sandbags', s * 3.4, -13.4, 0); prop('floodlight_tower', s * 11.4, -17.6, 0);
    lamp(s * 6, -16, 4); lamp(s * 12, -26, 4); lamp(s * 24, -16.5, 4);
    // a laboratory: in by either end or from the terrace, windows north and south
    const x0 = min(s * 17, s * 27.4), x1 = max(s * 17, s * 27.4), z0 = -30, z1 = -20.4, h = 3.1, L = x1 - x0, m = (a) => (s > 0 ? a : L - a), mat = 'lab_white';
    wall(x0, z1, x1, z1, h, mat, [[m(2.4), 1.8, 0, 2.4], [m(6.8), 2.6, 0.95, 2.3, 1]], 0.4, 'hall_teal');
    wall(x0, z0, x1, z0, h, mat, [[m(8), 1.8, 0, 2.4], [m(3.4), 2.6, 0.95, 2.3, 1]], 0.4, 'hall_teal');
    wall(s * 17, z0 + 0.2, s * 17, z1 - 0.2, h, mat, [[2.6, 1.8, 0, 2.4]], 0.4, 'hall_teal');
    wall(s * 27.4, z0 + 0.2, s * 27.4, z1 - 0.2, h, mat, [[2.4, 1.9, 0.95, 2.3, 1], [6.6, 1.8, 0, 2.4]], 0.4, 'hall_teal');
    B.box((x0 + x1) / 2, h, (z0 + z1) / 2, L + 0.8, 0.26, z1 - z0 + 0.8, 'hall_dark');
    B.box((x0 + x1) / 2, h + 0.26, (z0 + z1) / 2, L + 1, 0.3, z1 - z0 + 1, 'snow', seen);
    B.roofSpan((x0 + x1) / 2, (z0 + z1) / 2, L / 2, (z1 - z0) / 2, h, 0.3);
    pad(x0, z0, x1, z1, 'hall_lino', 0.05);
    // (a partition with a way round either end of it, and what they worked at)
    B.box(s * 22.2, 0, -25.6, 0.24, h, 4, mat);
    prop('office_desk', s * 19.6, -22, 0); prop('medicine_cabinet', s * 18, -29.4, 0); prop('locker', s * 26.6, -29.4, 0); prop('table', s * 24.6, -26.2, PI / 2); prop('filing_cabinet', s * 23.4, -29.4, 0); prop('radio_set', s * 24.6, -21.2, 0);
    for (const a of [0.3, 0.7]) B.box(x0 + L * a, h + 0.4, -25, 1.4, 0.8, 1.1, 'metal', seen);
    lamp(s * 19.6, -25.2, 2.6); lamp(s * 24.8, -25.2, 2.6);
  });

  // ---------------------------------------------------------------- south, the glacier, and the tunnel through it
  const T0 = 19.8, T1 = 24.2, CX = 7.2, C0 = 17, C1 = 27, GX = 24, G0 = 13.6, G1 = 30.4, DW = 1.9, TH = 3.1, CH = 4.6, TOP = 5.8;
  const ice = (x0, z0, x1, z1, y0 = 0, y1 = TOP, mat = 'ice') => B.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, mat);
  const mir = (s, a, b) => [min(s * a, s * b), max(s * a, s * b)];
  both((s) => {
    const [a, b] = mir(s, CX, GX), [c, d] = mir(s, DW, CX);
    ice(a, G0, b, T0); ice(a, T1, b, G1); ice(c, G0, d, C0); ice(c, C1, d, G1);
    ice(a, T0, b, T1, TH, TOP); // (over the tunnel)
    B.roofSpan((a + b) / 2, (T0 + T1) / 2, (b - a) / 2, (T1 - T0) / 2, TH, 0.3);
  });
  ice(-CX, C0, CX, C1, CH, TOP); // (over the cavern, and over its two ways out)
  ice(-DW, G0, DW, C0, TH, TOP); ice(-DW, C1, DW, G1, TH, TOP);
  B.roofSpan(0, 22, CX, 5, CH, 0.3);
  B.roofSpan(0, (G0 + C0) / 2, DW, (C0 - G0) / 2, TH, 0.3); B.roofSpan(0, (C1 + G1) / 2, DW, (G1 - C1) / 2, TH, 0.3);
  cap(0, TOP, (G0 + G1) / 2, GX * 2, G1 - G0, 0.35);
  // the lie of it on top, and broken ice standing against its sides
  for (let i = 0; i < 26; i++) B.box(R(GX - 3, -GX + 3), TOP, R(G1 - 2.5, G0 + 2.5), R(7, 3), R(2.4, 0.6), R(5, 2.4), i % 3 ? 'snow' : 'ice', { ry: R(PI), collide: false });
  for (const z of [G0, G1]) for (let x = -GX + 1.5; x < GX; x += 2.6) {
    if (abs(x) < DW + 1.7) continue;
    B.box(x + R(0.5, -0.5), -0.2, z, R(2.4, 1.4), R(5.6, 2), R(1.1, 0.6), pick(['ice', 'ice', 'snow', 'frost_rock']), { ry: R(0.3, -0.3) });
  }
  both((s) => {
    for (const [z0, z1] of [[G0, T0 - 0.5], [T1 + 0.5, G1]]) for (let z = z0 + 0.9; z < z1 - 0.6; z += 2) B.box(s * GX, -0.2, z, R(1.1, 0.6), R(5.4, 2.4), R(1.8, 1.2), pick(['ice', 'snow', 'frost_rock']), { ry: R(0.3, -0.3) });
    // its mouth: timbers, a lamp
    for (const z of [T0 + 0.16, T1 - 0.16]) B.box(s * (GX - 0.1), 0, z, 0.36, TH, 0.32, 'wood');
    B.box(s * (GX - 0.1), TH - 0.3, 22, 0.4, 0.3, T1 - T0, 'wood', seen);
    for (const x of [11.6, 16.2, 20.4]) {
      for (const z of [T0 + 0.13, T1 - 0.13]) B.box(s * x, 0, z, 0.26, TH, 0.26, 'wood', seen);
      B.box(s * x, TH - 0.24, 22, 0.28, 0.24, T1 - T0, 'wood', seen);
      B.box(s * x, TH - 0.34, 22, 0.16, 0.1, 0.5, 'hall_lamp', seen);
    }
    lamp(s * 20.4, 22, 2.5); lamp(s * 13.6, 22, 2.5); lamp(s * 4.6, 24.6, 3.4); lamp(s * 4.6, 19.4, 3.4);
    // what one ducks behind in it
    prop('crate', s * 17.8, 20.6, 0.1); prop('barrel', s * 10.4, 23.5); prop('crate_small', s * 13.4, 23.6, 0.4);
    B.cyl(s * 4, 0, 22 + s * 1.7, 0.85, CH, 'ice', { sides: 9 });
    prop('sandbags', s * 5.4, 25.4, 0.2 * s);
    // the ledge along the south of it
    bank(s * 7.6, 32.6, 0.9, 2.4); prop('crate', s * 14.4, 33, 0.2); low(s * 20.4, 31.9, 0.6, 1.9); lamp(s * 12, 32.6, 3.4);
    // the yard at either end of it, and the lane between it and the hangar
    crate(s * 29.4, 16.2, PI / 2 + s * 0.35); prop('fuel_tank', s * 33.6, 13.4, PI / 2); low(s * 28.4, 29, 3, 0.6); bank(s * 32.6, 19.4, 2.4, 0.9);
    low(s * 18.6, 11, 0.6, 2.2); prop('sandbags', s * 5.6, 10.9, PI / 2); prop('pallet', s * 12.4, 12.4, 0.2); prop('barrel', s * 22.6, 12.6);
    prop('jersey_barrier', s * 20.8, -2.6, PI / 2); prop('dumpster', s * 17, -8.2, PI / 2); prop('jersey_barrier', s * 22, 8.4, 0.1);
    lamp(s * 28, 12, 4); lamp(s * 28, 27, 4); lamp(s * 20, 0, 4.4);
    for (const [x, z] of [[24.6, -8.4], [34.6, 9.4], [25.4, 31]]) prop('streetlight', s * x, z, s > 0 ? PI / 2 : -PI / 2);
  });
  B.box(0, TH + 0.2, G0 - 0.42, 3.2, 0.8, 0.1, 'hall_dark', seen);
  B.box(0, TH + 0.3, G0 - 0.48, 2.9, 0.6, 0.05, 'hazard', seen);
  car('pickup', -33.4, -14.6, 0.06, 'white'); car('pickup', 33.4, -14.6, PI - 0.06, 'white');

  // ---------------------------------------------------------------- what the match needs of it
  const col = (s) => [-22, -17.6, -13.8, -5, 0, 5, 13.8, 17.6, 22, -8, 8].map((z, k) => ({ x: s * (41 + (k % 2) * (abs(z) < 12 ? 2.4 : 0.8)), z, y: LEVEL, yaw: s < 0 ? -PI / 2 : PI / 2 }));
  const two = (l) => l.flatMap(([x, z]) => (x ? [[-x, z], [x, z]] : [[0, z]]));
  return {
    cars, snow: true, outline: OUTLINE,
    // under a roof the feet are not in snow (client game/surroundings.js surfaceAt): [x0, z0, x1, z1]
    dry: [[-W, -D, W, D], [-27.4, -30, -17, -20.4], [17, -30, 27.4, -20.4], [-GX, T0, GX, T1], [-CX, C0, CX, C1], [-DW, G0, DW, G1]],
    up: { y: UP, stairs, lifts: [], spots: [[-9.5, -7.6, -9.5, -12], [9.5, -7.6, 9.5, -12], [0, -7.8, 0, -12], [-6, -6.6, -6, 2], [6, -6.6, 6, 2]] },
    labels: [[0, -22.4, 'Radar'], [-22.2, -25, 'West lab'], [22.2, -25, 'East lab'], [0, 0, 'Hangar'], [0, 22, 'Ice cavern'], [-15.6, 22, 'Ice tunnel'], [15.6, 22, 'Ice tunnel'], [0, 32.4, 'Ledge'], [-41.4, 0, 'West huts', 1], [41.4, 0, 'East huts', 1]],
    hot: [[0, 4.6, 'Hangar'], [0, 22, 'Ice cavern'], [0, -14.6, 'Radar terrace']],
    ends: [col(-1), col(1)],
    posts: two([[0, -14.6], [0, 7.6], [9.6, 0.6], [12, -14.6], [20, -17.6], [19.6, -24.4], [25.2, -23.4], [9.4, -28.6], [0, -29.6], [29, -20], [0, 22], [10, 21.4], [15.6, 22], [0, 32.4], [16, 32.4], [27, 22], [28, 10.4], [15, 11.6], [23, -9.6], [22.6, 3.2]]),
  };
}

// the parts of it, as anybody would call them: [x0, z0, x1, z1, name], the first that holds it
export const PLACES = [
  [-27.4, -30, -17, -20.4, 'in the west lab'], [17, -30, 27.4, -20.4, 'in the east lab'], [-15, -9.4, 15, 9.4, 'in the hangar'], [-7.2, 17, 7.2, 27, 'in the ice cavern'], [-24, 19.8, 24, 24.2, 'in the ice tunnel'],
  [-24, 30.4, 24, 38, 'on the ledge'], [-24, 9.4, 24, 30.4, 'by the glacier'], [-51, -38, -36, 38, 'at the west huts'], [36, -38, 51, 38, 'at the east huts'], [-17, -38, 17, -9.4, 'by the radar'],
  [-36, -38, 0, 38, 'in the west yard'], [0, -38, 36, 38, 'in the east yard'],
];
