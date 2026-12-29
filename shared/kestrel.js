// Kestrel Depot, Demolition's map (shared/demolition.js): 92 m by 72 of a missile store in the desert, with a missile on its trailer at either end of the
// yard - the two things there are to blow up.
//
//   - The attackers come in by the main gate, along the south; the defenders from the barracks, along the north. A blast wall runs before either
//     end with four ways through it, so that nobody can stand on one and hold the lot.
//   - A lies in the open in the west yard, B in the east under a shed without walls. Round each the same cover lies the same way, mirrored: neither
//     is the easier.
//   - The assembly hall stands between the two: the quick way from the one to the other. A gallery crosses it at the height of a storey, up a stair at
//     either end, with a window over each yard.
//   - South of each yard a hut to go through (the guardroom, the pump house); along each fence a lane behind blast walls.
//
// x runs west to east, z north (-) to south (+). The yard lies level.
import { mulberry32 } from './rng.js';
import { CARS } from './cars.js';

export const KESTREL = { hx: 46, hz: 36, name: 'Kestrel Depot' };
export const UP = 3.6; // m: the gallery's floor
// a missile on its trailer (drawn by client/render/models/missile.js): half its width, from, to (m up), half its length. Its nose to -z
export const MISSILE = [[1.05, 0.3, 1.24, 4.5], [0.52, 1.24, 2.36, 4.9]];
const { PI, floor, min, max, abs } = Math;
const seen = { collide: false };

export function kestrel({ B, lights, LEVEL }) {
  const rng = mulberry32(0x5e57e1), R = (a = 1, b = 0) => b + rng() * (a - b), pick = (l) => l[floor(rng() * l.length)];
  const lamp = (x, z, y = 3) => lights.push({ x, y: LEVEL + y, z, kind: 'lamp' });
  let seed = 700;
  const prop = (type, x, z, ry = 0) => B.prop(type, x, z, ry, { seed: seed++, ly: 0 });
  const cars = [];
  const car = (model, x, z, ry, paint) => {
    cars.push({ model, x, y: LEVEL + 0.02, z, ry, paint });
    const b = B.sub(x, z, ry);
    for (const [w, y0, y1, z0, z1] of CARS[model]) b.solid(0, y0, (z0 + z1) / 2, w * 2, y1 - y0, z1 - z0, 'metal');
  };

  // ---------------------------------------------------------------- what is underfoot
  B.box(0, -0.2, 0, 96, 0.21, 76, 'town_earth', seen);
  const pad = (x0, z0, x1, z1, mat = 'concrete', y = 0.02) => B.box((x0 + x1) / 2, -0.1, (z0 + z1) / 2, x1 - x0, 0.1 + y, z1 - z0, mat, seen);
  // the two roads: the one from the gate to the barracks round either side of the hall, the one between the yards and the huts
  for (const s of [-1, 1]) pad(min(s * 14.4, s * 20.6), -36, max(s * 14.4, s * 20.6), 36, 'town_road');
  pad(-46, 20, 46, 24.6, 'town_road', 0.024);
  pad(-46, -24.6, 46, -20, 'town_road', 0.024);
  for (const s of [-1, 1]) {
    pad(s * 28 - 8.6, -13, s * 28 + 8.6, 4.6);
    for (const z of [-24.4, -20.2, 20.2, 24.4]) B.box(s * 33, 0, z, 25, 0.03, 0.14, 'town_pale', seen);
    // black and yellow round what may not be touched
    for (let k = 0; k < 13; k++) for (const e of [-1, 1]) B.box(s * 28 + e * 7.4, 0.02, -10.4 + k * 1.05, 0.5, 0.014, 0.62, k % 2 ? 'hazard' : 'hall_dark', seen);
    for (let k = 0; k < 14; k++) for (const z of [-11.2, 3]) B.box(s * 28 - 6.8 + k * 1.05, 0.02, z, 0.62, 0.014, 0.5, k % 2 ? 'hazard' : 'hall_dark', seen);
  }
  // sand blown over all of it
  for (let i = 0; i < 90; i++) B.box(R(45, -45), 0.02, R(35, -35), R(2.6, 0.6), 0.012 + (i % 5) * 0.001, R(1.2, 0.3), i % 3 ? 'town_track' : 'town_earth', { ry: R(PI), collide: false });

  // ---------------------------------------------------------------- how things are built
  const wall = (x0, z0, x1, z1, h, mat, ways = [], t = 0.35, frame = 'hall_dark', ly = 0) => {
    B.wall(x0, z0, x1, z1, h, t, mat, ways.map(([at, w, y0, y1, glass]) => ({ at, w, y0, y1, glass: !!glass })), ly);
    const alongX = z0 === z1;
    for (const [at, w, y0, y1] of ways) {
      const b = (a, y, len, hh, tt) => B.box(alongX ? x0 + at + a : x0, y + ly, alongX ? z0 : z0 + at + a, alongX ? len : tt, hh, alongX ? tt : len, frame, seen);
      for (const s of [-1, 1]) b(s * (w / 2 + 0.06), y0, 0.16, y1 - y0, t + 0.12);
      b(0, y1, w + 0.4, 0.18, t + 0.14);
      if (y0 > 0) b(0, y0 - 0.08, w + 0.3, 0.1, t + 0.24);
    }
  };
  // blast walls: slabs of concrete on their feet, side by side from (x, z) along x, or along z. n of them
  const slabs = (x, z, alongX, n, h = 3) => {
    const L = n * 1.3, cx = alongX ? x + L / 2 : x, cz = alongX ? z : z + L / 2;
    B.box(cx, 0, cz, alongX ? L : 0.42, h, alongX ? 0.42 : L, 'step');
    B.box(cx, 0, cz, alongX ? L : 0.9, 0.34, alongX ? 0.9 : L, 'step');
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) * 1.3 - L / 2, X = alongX ? cx + a : cx, Z = alongX ? cz : cz + a;
      if (k) B.box(alongX ? X - 0.65 : X, 0, alongX ? Z : Z - 0.65, alongX ? 0.04 : 0.46, h - 0.02, alongX ? 0.46 : 0.04, 'dark', seen);
      B.box(X, h, Z, alongX ? 0.4 : 0.1, 0.12, alongX ? 0.1 : 0.4, 'metal', seen); // (what they are lifted by)
      if (R() < 0.3) for (const e of [-1, 1]) B.box(alongX ? X : X + e * 0.225, R(1.7, 1), alongX ? Z + e * 0.225 : Z, alongX ? 0.7 : 0.012, 0.5, alongX ? 0.012 : 0.7, pick(['hazard', 'hall_dark', 'shut_green', 'town_ochre']), seen);
    }
  };
  // a low piece of the same, to crouch behind
  const low = (x, z, w, d, h = 1.1) => (B.box(x, 0, z, w, h, d, 'step'), B.box(x, 0, z, w + 0.24, 0.26, d + 0.24, 'step', seen), B.box(x, h - 0.2, z, w + 0.02, 0.1, d + 0.02, 'hazard', seen));

  // ---------------------------------------------------------------- the fence: a wall round it all, posts and wire on it
  for (const s of [-1, 1]) {
    B.box(0, -0.3, s * 36, 92.6, 4.5, 0.6, 'step');
    B.box(s * 46, -0.3, 0, 0.6, 4.5, 72, 'step');
    for (let x = -44; x <= 44; x += 4) (B.box(x, 0, s * 35.6, 0.4, 4.4, 0.24, 'step', seen), B.box(x, 4.2, s * 36, 0.07, 0.9, 0.07, 'metal', seen));
    for (let z = -34; z <= 34; z += 4) (B.box(s * 45.6, 0, z, 0.24, 4.4, 0.4, 'step', seen), B.box(s * 46, 4.2, z, 0.07, 0.9, 0.07, 'metal', seen));
    for (const y of [4.5, 4.8, 5.05]) (B.box(0, y, s * 36, 92, 0.025, 0.025, 'metal', seen), B.box(s * 46, y, 0, 0.025, 0.025, 72, 'metal', seen));
  }
  // what stands beyond it: hangars half in the sand, tanks, a mast, the watch towers at the corners
  for (const [x, z, w, d, h] of [[-26, -56, 26, 14, 9], [16, -58, 34, 16, 11], [-66, -12, 16, 30, 9], [66, 16, 16, 34, 10], [-20, 58, 30, 14, 8], [30, 60, 22, 16, 11]]) {
    B.box(x, 0, z, w, h, d, 'tin', seen);
    for (let k = 1; k < 4; k++) B.box(x, h, z, w + 0.4 - k * 0.2, k * 0.8, d * (1 - k * 0.24), 'tin_rust', seen);
  }
  for (const [x, z] of [[58, -34], [64, -40], [-60, 36]]) (B.cyl(x, 0, z, 4.6, 9, 'town_pale', { sides: 18, collide: false }), B.cone(x, 9, z, 4.8, 1.4, 'tin_rust', 18));
  B.cyl(-54, 0, -46, 0.5, 30, 'metal', { sides: 6, collide: false });
  for (let k = 0; k < 6; k++) B.box(-54, 4 + k * 4.6, -46, 2.6 - k * 0.3, 0.12, 0.12, k % 2 ? 'hall_red' : 'town_pale', seen);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 49.4, z = sz * 39.4;
    for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) B.box(x + a, 0, z + b, 0.24, 7.4, 0.24, 'wood', seen);
    B.box(x, 7.2, z, 3.6, 0.2, 3.6, 'planks', seen);
    for (const [a, b, w, d] of [[0, 1.7, 3.6, 0.1], [0, -1.7, 3.6, 0.1], [1.7, 0, 0.1, 3.6], [-1.7, 0, 0.1, 3.6]]) B.box(x + a, 7.4, z + b, w, 1, d, 'planks', seen);
    for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) B.box(x + a, 8.4, z + b, 0.12, 1.5, 0.12, 'wood', seen);
    B.box(x, 9.9, z, 4.4, 0.14, 4.4, 'tin_rust', seen);
  }

  // ---------------------------------------------------------------- either end: the blast wall before it, its four ways out, and what stops a look through them
  for (const s of [-1, 1]) {
    const z = s * 25.4;
    for (const [a, b] of [[-46, -37], [-31, -10], [-5, 5], [10, 31], [37, 46]]) {
      B.box((a + b) / 2, 0, z, b - a, 3.5, 0.6, 'step');
      B.box((a + b) / 2, 3.5, z, b - a + 0.1, 0.16, 0.8, 'town_pale', seen);
      for (let x = a + 1; x < b - 0.5; x += 2.6) B.box(x, 0, z, 0.3, 3.4, 0.74, 'step', seen);
      B.box((a + b) / 2, 2.5, z, b - a, 0.5, 0.63, s > 0 ? 'hall_red' : 'hall_blue', seen); // (whose end it is)
    }
    for (const x of [-37, -31, -10, -5, 5, 10, 31, 37]) B.box(x, 0, z, 0.24, 3.52, 0.68, 'hazard', seen);
    // (a slab a few strides out from each)
    for (const e of [-1, 1]) slabs(e * 34 - 1.95, s * 21.4, true, 3), slabs(e * 7.5 - 1.95, s * 20.4, true, 3);
  }
  // the gate the attackers came in by: their lorries; and the barracks
  for (const [x, z, ry] of [[-14, 33.4, PI / 2], [14.5, 33.6, PI / 2]]) prop('semi_truck', x, z, ry);
  B.box(0, 0, 35.5, 9, 4.4, 0.2, 'metal', seen);
  for (let k = 0; k < 9; k++) B.box(-4 + k, 0, 35.36, 0.14, 4.4, 0.1, 'hall_dark', seen);
  for (const x of [-26, -13, 0, 13, 26]) {
    B.box(x, 0, -34.9, 9.4, 3.2, 1.6, 'town_ochre', seen);
    B.solid(x, 0, -34.9, 9.4, 3.2, 1.6, 'town_ochre');
    B.box(x, 3.2, -34.6, 10, 0.14, 2.8, 'tin_rust', seen);
    for (const a of [-3, 3]) (B.box(x + a, 1.1, -34.08, 1.2, 1, 0.05, 'dark', seen), B.box(x + a, 1, -34.06, 1.4, 0.1, 0.1, 'step', seen));
    B.box(x, 0, -34.08, 1.1, 2.2, 0.05, 'shut_green', seen);
  }
  for (const s of [-1, 1]) for (const z of [-29.6, 29.6]) (prop('military_crate', s * 22, z, 0.1), prop('sandbags', s * 40.6, z * 0.96, 0));
  prop('barrel', -44, 30.4); prop('barrel', -43.4, 31.2); prop('crate', 43.8, 31, 0.2); prop('generator', 44, -31, PI / 2); prop('pallet', -43.6, -30.8, 0.2);
  for (const x of [-30, 0, 30]) (lamp(x, 30.5, 4), lamp(x, -30.5, 4));

  // ---------------------------------------------------------------- the assembly hall
  const H = 7.4, W = 13.4, D = 13;
  const doors = [[6, 3.2, 0, 3.1], [W * 2 - 6, 3.2, 0, 3.1]];
  for (const s of [-1, 1]) {
    // its long sides, with the big door in the middle stuck half way up
    wall(-W, s * D, W, s * D, H, 'tin', [doors[0], [W, 4.6, 0, 3.4], doors[1]], 0.3);
    for (let k = 0; k < 6; k++) B.box(0, 3.5 + k * 0.32, s * (D + 0.24), 5, 0.29, 0.1, k % 2 ? 'tin_rust' : 'metal', seen);
    // its ends: two doors below, the window over the yard above
    wall(s * W, -D + 0.15, s * W, D - 0.15, UP, 'tin', [[6, 3.2, 0, 3], [D * 2 - 6.3, 3.2, 0, 3]], 0.3);
    wall(s * W, -D + 0.15, s * W, D - 0.15, H - UP, 'tin', [[D - 0.15, 3.4, 0.95, 2.3, 1]], 0.3, 'hall_dark', UP);
    // ribs, a skirting of concrete, a stripe
    for (let x = -W; x <= W + 0.1; x += W / 4) if (abs(x) > 3 && abs(abs(x) - (W - 6)) > 2) B.box(x, 0, s * (D + 0.2), 0.3, H, 0.24, 'metal', seen);
    for (const z of [-D, -2.6, 2.6, D]) B.box(s * (W + 0.2), 0, z, 0.24, H, 0.3, 'metal', seen);
    B.box(0, 5.9, s * (D + 0.17), W * 2, 0.6, 0.05, 'hall_blue', seen);
    B.box(s * (W + 0.17), 6.5, 0, 0.05, 0.5, D * 2, 'hall_blue', seen);
  }
  pad(-W, -D, W, D, 'hall_grey', 0.03);
  B.box(0, H, 0, W * 2 + 0.6, 0.3, D * 2 + 0.6, 'tin_rust');
  B.roofSpan(0, 0, W, D, H, 0.3);
  for (let k = 1; k < 4; k++) B.box(0, H + k * 0.5 - 0.2, 0, W * 2 + 0.6, 0.5, (D * 2 + 0.6) * (1 - k * 0.27), 'tin_rust', seen);
  for (let x = -W + 2.2; x < W; x += 4.5) B.box(x, H - 0.5, 0, 0.26, 0.5, D * 2 - 0.4, 'metal', seen);
  // the gallery across it, on its columns; the stairs up to it, one from either side
  const G = 3, n = 9, S = 0.5, SW = 1.4, stairs = [];
  B.box(0, UP - 0.3, 0, W * 2 - 0.3, 0.3, G * 2, 'metal');
  B.box(0, UP - 0.005, 0, W * 2 - 0.4, 0.02, G * 2 - 0.1, 'hall_block', seen);
  for (const x of [-9, 0, 9]) for (const z of [-G + 0.3, G - 0.3]) (B.box(x, 0, z, 0.4, UP - 0.3, 0.4, 'metal'), B.box(x, 0, z, 0.7, 0.2, 0.7, 'step', seen));
  for (const s of [-1, 1]) {
    // (s 1: up from the south, at the west end; -1: up from the north, at the east end)
    const x = -s * 11.4;
    for (let k = 0; k < n; k++) B.box(x, 0, s * (G + (n - k - 0.5) * S), SW, ((k + 1) * UP) / n, S, k % 2 ? 'metal' : 'hall_dark');
    stairs.push({ a: [x, s * (G + n * S + 0.75)], b: [x, s * (G - 0.8)], hw: SW / 2 });
    // the rail along that edge, but for the head of the stair; its other half runs through
    const rail = (a, b, z) => (B.box((a + b) / 2, UP, z, b - a, 0.95, 0.08, 'metal'), B.box((a + b) / 2, UP + 0.95, z, b - a, 0.06, 0.14, 'hazard', seen));
    const e = x + (x < 0 ? SW / 2 : -SW / 2);
    x < 0 ? rail(e, W - 0.2, s * (G - 0.05)) : rail(-W + 0.2, e, s * (G - 0.05));
    B.box(e, 0.4, s * (G + (n * S) / 2), 0.08, UP + 0.2, n * S, 'metal');
  }
  B.prop('crate', -4.4, -1.6, 0.2, { seed: seed++, ly: UP });
  B.prop('crate', 4.2, 1.5, 0.1, { seed: seed++, ly: UP });
  B.prop('crate_small', 0.4, -2, 0.5, { seed: seed++, ly: UP });
  // on its floor: a missile in three pieces on their stands, benches, crates
  for (const [x, z] of [[-3.6, 8], [3.6, -8]]) {
    B.box(x, 0, z, 5.4, 0.72, 1.1, 'metal');
    B.cyl(x, 0, z, 0.02, 0.02, 'metal', { sides: 6, collide: false });
    B.box(x, 0.72, z, 4.6, 0.72, 0.72, 'town_pale');
    for (const a of [-1.6, 0, 1.6]) B.box(x + a, 0.7, z, 0.16, 0.8, 0.8, 'hall_dark', seen);
    B.box(x + 2.05, 0.74, z, 0.5, 0.7, 0.74, 'hall_red', seen);
  }
  low(4.4, 6.4, 0.6, 3.2); low(-4.4, -6.4, 0.6, 3.2);
  prop('military_crate', 9.6, 9.8, 0.1); prop('military_crate', -9.6, -9.8, 0.1); prop('crate', 10.8, 9.4, 0.3); prop('crate', -10.8, -9.4, 0.3);
  prop('toolbox', 0.4, 10.4, 0.4); prop('barrel', 12.2, 2.2); prop('barrel', -12.2, -2.2);
  for (const [x, z] of [[-7, -8], [7, -8], [-7, 8], [7, 8], [0, 0]]) lamp(x, z, 5.6);
  lamp(-8, 0, 2.6); lamp(8, 0, 2.6); lamp(0, 0, UP + 2.4);

  // ---------------------------------------------------------------- the two yards, the one the other's mirror
  const missiles = [];
  for (const s of [-1, 1]) {
    const X = (x) => s * x;
    // the thing itself, across the yard, its nose to the hall
    missiles.push({ x: X(28), z: -4, ry: s > 0 ? PI / 2 : -PI / 2 });
    const b = B.sub(X(28), -4, PI / 2);
    for (const [w, y0, y1, l] of MISSILE) b.solid(0, y0, 0, w * 2, y1 - y0, l * 2, 'metal');
    // blast walls on its north side, one on its south; low ones and sandbags nearer in
    slabs(min(X(37), X(33.1)), -13.4, true, 3); slabs(min(X(24.5), X(20.6)), -13.4, true, 3);
    slabs(min(X(30), X(26.1)), 5.6, true, 3);
    low(X(35.4), -7.6, 0.6, 3); low(X(35.4), 1.2, 0.6, 2.6); low(X(21), -8.6, 0.6, 2.6);
    prop('sandbags', X(24.6), 2, 0); prop('sandbags', X(30.4), -10, 0);
    // containers: on the corner toward the hall, and by the lane
    prop('shipping_container', X(20.6), 6.4, PI / 2); prop('shipping_container', X(36.8), 8.4, 0.02);
    prop('shipping_container', X(17.4), -16.4, 0);
    // the lane along the fence
    slabs(X(40.4), -9, false, 4); slabs(X(40.4), 0.4, false, 4);
    low(X(43.4), -14.2, 3, 0.6); low(X(43), 14.6, 2.6, 0.6);
    prop('barrel', X(44.6), -4); prop('barrel', X(44.7), -3); prop('tire_pile', X(44.4), 9, 0.4);
    // the hut to the south of it: in by either end, a way through
    const h = 3.2, x0 = min(X(36), X(23)), x1 = max(X(36), X(23)), z0 = 11, z1 = 18.4, mat = s < 0 ? 'hall_block' : 'town_brick', L = x1 - x0, m = (a) => (s > 0 ? a : L - a);
    wall(x0, z1, x1, z1, h, mat, [[m(3), 1.8, 0, 2.4], [m(8.6), 2, 0.95, 2.3, 1]], 0.4);
    wall(x0, z0, x1, z0, h, mat, [[m(10), 1.8, 0, 2.4], [m(4.4), 2, 0.95, 2.3, 1]], 0.4);
    for (const x of [x0, x1]) wall(x, z0 + 0.2, x, z1 - 0.2, h, mat, [[3.5, 1.7, 0, 2.4]], 0.4);
    B.box((x0 + x1) / 2, h, (z0 + z1) / 2, L + 0.8, 0.28, z1 - z0 + 0.8, 'town_roof');
    B.roofSpan((x0 + x1) / 2, (z0 + z1) / 2, L / 2, (z1 - z0) / 2, h, 0.3);
    pad(x0, z0, x1, z1, 'hall_lino', 0.03);
    lamp(X(26.4), 14.7, 2.6); lamp(X(32.6), 14.7, 2.6);
    if (s < 0) (prop('table', X(29.4), 12.4, 0.1), prop('locker', X(35.2), 17.6, PI), prop('cabinet', X(24), 17.6, PI));
    else (prop('power_transformer', X(29.6), 13, 0), prop('locker', X(35.2), 17.6, PI), prop('barrel', X(24.2), 17.4));
    for (const a of [0.25, 0.75]) B.box(x0 + L * a, h + 0.28, 14.4, 1.5, 0.8, 1.2, 'metal', seen);
    // lights on their masts
    for (const [x, z] of [[41.6, 6.6], [19.6, -20.6 + 1.2]]) prop('streetlight', X(x), z, s > 0 ? PI / 2 : -PI / 2);
    lamp(X(28), -8, 4.4); lamp(X(28), 1, 4.4); lamp(X(42.6), 0, 4); lamp(X(17), 2, 4);
  }
  // B's roof without walls, and the pipes along the fence behind it. A has its crane
  for (const x of [20.4, 28, 35.6]) for (const z of [-12, 4]) (B.box(x, 0, z, 0.3, 5.4, 0.3, 'metal'), B.box(x, 0, z, 0.6, 0.3, 0.6, 'step', seen));
  B.box(28, 5.4, -4, 16.6, 0.2, 17.4, 'tin_rust', seen);
  B.roofSpan(28, -4, 8.2, 8.6, 5.4, 0.3);
  for (const z of [-12, -4, 4]) B.box(28, 5.1, z, 16, 0.3, 0.22, 'metal', seen);
  for (const y of [1.1, 1.6, 2.1]) B.box(45.4, y, 0, 0.26, 0.26, 40, y > 1.5 && y < 2 ? 'hall_red' : 'metal', seen);
  for (const z of [-12, 4]) (B.box(-20.4, 0, z, 0.36, 6, 0.36, 'hazard'), B.box(-35.6, 0, z, 0.36, 6, 0.36, 'hazard'), B.box(-28, 6, z, 15.6, 0.4, 0.4, 'hazard', seen));
  B.box(-28, 6.4, -4, 0.7, 0.5, 17, 'metal', seen);
  B.box(-28, 4.6, -4, 0.05, 1.8, 0.05, 'dark', seen); B.box(-28, 4.3, -4, 0.5, 0.4, 0.3, 'hall_red', seen);

  // ---------------------------------------------------------------- along the roads, and what lies about
  car('pickup', -17.4, -6.2, 0.05, 'sand'); car('pickup', 17.4, 14.6, PI + 0.06, 'green'); car('charger_ev', -17.6, 14.4, 0.04, 'grey'); car('coupe', 17.2, -6.4, PI - 0.05, 'white');
  low(-2.4, 16.6, 3.4, 0.6); low(2.4, -16.6, 3.4, 0.6);
  prop('dumpster', 9.4, 15.4, 0.1); prop('dumpster', -9.4, -15.4, PI + 0.1);
  for (const s of [-1, 1]) for (const z of [-1, 1]) prop('jersey_barrier', s * 12.6, z * 21.8, 0.1 * s);
  const flat = (type, x, z, ry) => B.prop(type, x, z, ry, { seed: seed++, ly: 0.02, nocollide: true });
  for (let i = 0; i < 26; i++) flat(pick(['litter', 'debris', 'paper_scatter']), R(43, -43), R(33, -33), R(PI * 2));

  // ---------------------------------------------------------------- what the match needs of it
  const row = (z, step, yaw) => [-39, -34, -29, -24, -8, -4, 0, 4, 8, 24, 29, 34, 39].map((x, k) => ({ x, z: z + (k % 2 ? step : 0), y: LEVEL, yaw }));
  // a spot as it is for A, or its mirror for B
  const plan = (s) => {
    const m = (l) => l.map(([x, z, lx, lz, up]) => (lx === undefined ? [s * x, z] : [s * x, z, s * lx, lz, up]));
    return {
      hold: m([[33.6, -11.6, 33, 9], [22.6, -11.4, 21, 9], [42.8, -10.4, 42.6, 12], [18.8, -10.4, 17.4, 9], [28.6, -11.8, 28.6, 10], [12, 0.4, 28, 1, 1]]),
      ways: [
        m([[34, 28], [38.6, 20.8], [39, 9.6], [33, 1.4]]),
        m([[7.5, 28], [18.6, 20.6], [15.4, 8.6], [16.4, 1.4], [23.4, -0.6]]),
        m([[7.5, 28], [7.4, 15.4], [9.4, 6.6], [15.4, 6.6], [16.4, 0.2], [22.8, -1]]),
        m([[34, 28], [26, 19.8], [26, 14.6], [26, 9.6], [31.4, 1.6]]),
      ],
      keep: m([[33.6, 2.4, 34, -20], [22.4, 3.2, 20, -20], [42.8, 3.4, 42.6, -20], [16.2, 1.6, 17, -20], [28, 7.6, 28, -20], [12, -0.4, 28, -9, 1]]),
      // where one stands to put a charge on it
      by: m([[25, -1.9], [31, -1.9], [25, -6.1], [31, -6.1]]),
    };
  };
  return {
    cars,
    up: { y: UP, stairs, lifts: [], spots: [[-12, 0.6, -28, -2], [12, -0.6, 28, -2], [-6, 2, -6, 9], [6, -2, 6, -9]] },
    labels: [[-28, 1.2, 'West yard'], [28, 1.2, 'East shed'], [0, 5.4, 'Assembly hall'], [-29.5, 14.6, 'Guardroom'], [29.5, 14.6, 'Pump house'], [0, 30, 'Main gate'], [0, -30, 'Barracks'], [-43.2, 5, 'West lane', 1], [43.2, 5, 'East lane', 1]],
    hot: [[0, 0, 'Assembly hall']],
    ends: [row(29, 2, 0), row(-29, -1.6, PI)],
    sites: [
      { name: 'A', x: -28, z: -4, r: 6.4, place: 'West yard', mark: [-28, 1.4], missile: missiles[0] },
      { name: 'B', x: 28, z: -4, r: 6.4, place: 'East shed', mark: [28, 1.4], missile: missiles[1] },
    ],
    plan: [plan(-1), plan(1)],
    mid: [[-7.4, -10.6, -7.4, 9], [7.4, -10.6, 7.4, 9], [-6, 0.6, -6, 9, 1], [0, -15.4, 0, 9]],
    posts: [[0, 8], [0, -10.6], [-28, 8.6], [28, 8.6], [-17, 18], [17, -18], [-42.8, 0], [42.8, 0], [-28, -17], [28, -17]],
  };
}

// the parts of it, as anybody would call them: [x0, z0, x1, z1, name], the first that holds it
export const PLACES = [
  [-36, 11, -23, 18.4, 'in the guardroom'], [23, 11, 36, 18.4, 'in the pump house'], [-40, -13, -14.4, 9, 'at A'], [14.4, -13, 40, 9, 'at B'], [-13.4, -13, 13.4, 13, 'in the hall'],
  [-46, -20, -40, 20, 'in the west lane'], [40, -20, 46, 20, 'in the east lane'], [-46, -36, 46, -25, 'at the barracks'], [-46, 25, 46, 36, 'at the main gate'],
  [-46, -25, 46, -13, 'north road'], [-46, 9, 46, 25, 'south road'],
];
