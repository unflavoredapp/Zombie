// Meridian Hall, Search and Destroy's second map: an exhibition centre by night, 80 m by 64, with a motor show in it that never opened. All of it
// is indoors and lies level.
//
//   - The show floor is in the middle, eight-sided and high, with a car turning on a stage; everything else lies round it.
//   - The attackers come in by the doors of the concourse, the long hall along the south side with its escalators.
//   - The defenders come in at the goods dock in the north, behind the corridor.
//   - A is the picture gallery in the west: from the show floor, through the cloakroom off the concourse, or from the stores behind it.
//   - B is the loading bay in the east: from the show floor, through the offices, or from the plant room.
//   - Between the rooms run the air ducts, a metre and a third high: whoever crouches gets from the cloakroom, the offices and the corridor
//     onto the show floor and into both sites without being seen in a doorway.
//
// x runs west to east, z north (-) to south (+). The floor is y 0.
import { mulberry32 } from './rng.js';
import { CARS } from './cars.js';

export const MERIDIAN = { hx: 40, hz: 32, name: 'Meridian Hall' };
const { PI, SQRT1_2, hypot, atan2, max, min, abs } = Math;
const seen = { collide: false };
const LOW = 3.6, MID = 5, HIGH = 7.2; // m: the ceilings of the rooms, the concourse, the show floor
export const DUCT = { W: 1.24, H: 1.34 };
const OZ = -3, OA = 16, OV = OA * Math.tan(PI / 8); // the show floor: its middle, from there to a side, and half a side

export function meridian({ B, lights, LEVEL }) {
  const rng = mulberry32(0x3e71d1), R = (a = 1, b = 0) => b + rng() * (a - b), pick = (l) => l[Math.floor(rng() * l.length)];
  const lamp = (x, z, y) => lights.push({ x, y: LEVEL + y, z, kind: 'lamp' });
  let seed = 400;
  const prop = (type, x, z, ry = 0) => B.prop(type, x, z, ry, { seed: seed++, ly: 0 });
  const slab = (x0, z0, x1, z1, y, h, mat, o = seen) => B.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, h, z1 - z0, mat, o);
  const cars = [];
  const car = (model, x, z, ry, paint, y = 0) => {
    cars.push({ model, x, y: LEVEL + y + 0.02, z, ry, paint });
    const b = B.sub(x, z, ry);
    for (const [w, y0, y1, z0, z1] of CARS[model]) b.solid(0, y + y0, (z0 + z1) / 2, w * 2, y1 - y0, z1 - z0, 'metal');
  };

  // ---------------------------------------------------------------- how it is built
  // a wall from (x0, z0) to (x1, z1), with ways through it: [m along, width, sill, top, 'vent']. o: left / right: what it is faced with on either side
  // (left: south of a wall that runs east, west of one that runs south), dado: panelling to that height on both, h, t
  const wall = (x0, z0, x1, z1, ways = [], o = {}) => {
    const L = hypot(x1 - x0, z1 - z0), h = o.h || LOW, t = o.t || 0.3, mat = o.mat || 'hall_white', s = B.sub((x0 + x1) / 2, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0));
    s.wall(-L / 2, 0, L / 2, 0, h, t, mat, ways.map(([at, w, y0, y1]) => ({ at, w, y0, y1 })));
    // what is laid on its faces, round the ways: from y0 to y1
    const face = (side, y0, y1, d, m) => {
      const put = (a, b, lo, hi) => b - a > 0.02 && hi - lo > 0.02 && s.box((a + b) / 2 - L / 2, lo, side * (t / 2 + d / 2), b - a, hi - lo, d, m, seen);
      let at = 0;
      for (const [c, w, lo, hi] of [...ways].sort((p, q) => p[0] - q[0])) {
        put(at, c - w / 2, y0, y1);
        put(c - w / 2, c + w / 2, y0, min(y1, lo));
        put(c - w / 2, c + w / 2, max(y0, hi), y1);
        at = c + w / 2;
      }
      put(at, L, y0, y1);
    };
    for (const [side, m] of [[1, o.left], [-1, o.right]]) {
      if (m) face(side, 0, h, 0.02, m);
      if (m === 'hall_panel') face(side, 0, 0.16, 0.05, 'hall_brown'), face(side, 1.1, 1.18, 0.05, 'hall_brown'), face(side, 2.9, 3.02, 0.06, 'hall_brown');
      else face(side, 0, 0.14, 0.04, 'hall_dark');
    }
    for (const [at, w, y0, y1, vent] of ways) {
      const x = at - L / 2, f = (a, y, ww, hh, d, m) => s.box(x + a, y, 0, ww, hh, d, m, seen), m = vent ? 'duct' : o.frame || 'hall_dark', k = vent ? 0.09 : 0.13;
      for (const q of [-1, 1]) f(q * (w / 2 + k / 2), y0, k, y1 - y0, t + 0.12, m);
      f(0, y1, w + k * 2, k, t + 0.12, m);
      if (y0 > 0) f(0, y0 - 0.06, w + k * 2, 0.08, t + 0.3, m);
      // (the grille, off its hinges, against the wall beside it)
      if (vent) for (const q of [-1, 1]) {
        const g = s.sub(x + q * (w / 2 + 0.75), q * (t / 2 + 0.05));
        g.box(0, 0.02, 0, 1.1, 1.1, 0.04, 'duct', seen);
        for (let i = 0; i < 6; i++) g.box(0, 0.14 + i * 0.16, q * 0.03, 0.96, 0.05, 0.03, 'dark', seen);
      }
    }
  };
  // a room's floor and what is over it: panels of light in a grid
  const over = (x0, z0, x1, z1, h, step = 5, o = {}) => {
    slab(x0, z0, x1, z1, h, 0.3, 'hall_ceil', {});
    B.roofSpan((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, h, 0.3);
    const nx = max(1, Math.round((x1 - x0) / step)), nz = max(1, Math.round((z1 - z0) / step));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + ((i + 0.5) * (x1 - x0)) / nx, z = z0 + ((j + 0.5) * (z1 - z0)) / nz;
      if (o.none?.(x, z)) continue;
      B.box(x, h - 0.05, z, 1.8, 0.06, 0.6, 'hall_lamp', seen);
      B.box(x, h - 0.03, z, 1.94, 0.04, 0.74, 'hall_ceil', seen);
      if ((i + j) % 2 === 0) lamp(x, z, h - 0.5);
    }
  };
  // the air duct: rects of it, laid end to end; ends: where it is open, [x, z] on its rim. Sheet metal on the inside, a body of it round that
  const lows = [], ducts = [];
  const duct = (rects, ends) => {
    const inside = (x, z) => rects.some(([a, b, c, d]) => x > a && x < c && z > b && z < d), open = (x, z) => ends.some(([a, b]) => abs(x - a) < DUCT.W / 2 && abs(z - b) < DUCT.W / 2);
    for (const [x0, z0, x1, z1] of rects) {
      ducts.push([x0, z0, x1, z1]);
      lows.push([x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5]);
      slab(x0, z0, x1, z1, 0, 0.02, 'duct');
      slab(x0 - 0.12, z0 - 0.12, x1 + 0.12, z1 + 0.12, DUCT.H, 0.62, 'duct', {});
      for (const [ax, az, bx, bz, nx, nz] of [[x0, z0, x1, z0, 0, -1], [x0, z1, x1, z1, 0, 1], [x0, z0, x0, z1, -1, 0], [x1, z0, x1, z1, 1, 0]]) {
        const L = hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, N = Math.round(L / 0.02);
        let from = -1;
        for (let i = 0; i <= N; i++) {
          const a = ((i + 0.5) / N) * L, x = ax + ux * a, z = az + uz * a, shut = i < N && !inside(x + nx * 0.03, z + nz * 0.03) && !open(x, z);
          if (shut && from < 0) from = (i / N) * L;
          else if (!shut && from >= 0) {
            const to = (i / N) * L, m = (from + to) / 2;
            if (to - from > 0.03) B.box(ax + ux * m + nx * 0.06, 0, az + uz * m + nz * 0.06, nx ? 0.12 : to - from, DUCT.H, nx ? to - from : 0.12, 'duct');
            from = -1;
          }
        }
        // its seams
        for (let a = 1; a < L; a += 1.2) {
          const x = ax + ux * a, z = az + uz * a;
          if (!inside(x + nx * 0.03, z + nz * 0.03) && !open(x, z)) B.box(x - nx * 0.012, 0, z - nz * 0.012, nx ? 0.024 : 0.05, DUCT.H, nx ? 0.05 : 0.024, 'metal', seen);
        }
      }
      if (x1 - x0 + z1 - z0 > 3) lamp((x0 + x1) / 2, (z0 + z1) / 2, 1.1);
    }
  };

  // ---------------------------------------------------------------- what is underfoot
  slab(-75, -70, 75, 70, -0.3, 0.306, 'hall_night');
  slab(-41, -33, 41, 33, -0.3, 0.312, 'concrete', {});
  slab(-40, 13, 40, 32, 0, 0.024, 'hall_tile');
  slab(-16, -19, 16, 13, 0, 0.02, 'hall_grey');
  slab(-20, -6, -16, 0, 0, 0.024, 'hall_grey');
  slab(16, -6, 20, 0, 0, 0.024, 'hall_grey');
  slab(-40, -12, -20, 6, 0, 0.024, 'hall_parquet');
  slab(-40, 6, -20, 17, 0, 0.026, 'hall_green');
  slab(20, 4, 40, 17, 0, 0.026, 'hall_grey');
  slab(-20, -24, 20, -19, 0, 0.024, 'hall_lino');
  slab(-40, -32, -20, -12, 0, 0.024, 'hall_lino');

  // ---------------------------------------------------------------- the walls
  const T = 0.5;
  wall(-40, -32, 40, -32, [], { h: MID, t: T, left: 'hall_block' });
  wall(-40, 32, 40, 32, [], { h: MID, t: T, right: 'hall_white' });
  wall(-40, -32, -40, 32, [], { h: MID, t: T });
  wall(40, -32, 40, 32, [], { h: MID, t: T });
  const V = (at) => [at, DUCT.W, 0, DUCT.H, true], door = (at, w = 2.4, y = 2.5) => [at, w, 0, y];
  // west: the stores, the gallery, the cloakroom
  wall(-20, -32, -20, 17, [door(10.5, 2.6), door(29, 2.8), V(34), V(43)], {});
  wall(-40, -12, -20, -12, [door(4, 2.2), door(15, 2.2)], { left: 'hall_rose' });
  wall(-40, 6, -20, 6, [door(4), [13, 3.2, 1.05, 2.4]], { right: 'hall_rose', left: 'hall_panel' });
  wall(-40, 17, -20, 17, [door(10, 3.4, 2.8), [16.4, 2.6, 1.05, 2.5]], { h: MID, left: 'hall_panel', right: 'hall_panel', frame: 'hall_brown' });
  // east: the plant room, the loading bay, the offices
  wall(20, -32, 20, 17, [door(10.5, 2.6), V(18), door(29, 2.8), V(43)], {});
  wall(20, -18, 40, -18, [door(5, 2.2), door(16, 2.2)], { left: 'hall_block', right: 'hall_block' });
  wall(20, 4, 40, 4, [door(16), door(4, 1.7), [10, 3, 1.05, 2.4]], { right: 'hall_block' });
  wall(20, 17, 40, 17, [door(10, 3.4, 2.8), [3.6, 2.6, 1.05, 2.5]], { h: MID, left: 'hall_panel', frame: 'hall_brown' });
  // (the gallery is rose all round)
  for (const [x, z0, z1] of [[-39.73, -11.8, 5.8], [-20.17, -11.8, -4.45], [-20.17, -1.55, 1.34], [-20.17, 2.66, 5.8]]) slab(x - 0.015, z0, x + 0.015, z1, 0.14, LOW - 0.14, 'hall_rose');
  // north: the dock and the corridor before it
  wall(-20, -24, 20, -24, [door(7, 3, 2.8), door(33, 3, 2.8), [20, 4, 1.05, 2.4]], { right: 'hall_block' });
  wall(-20, -19, -OV, -19, [], {});
  wall(OV, -19, 20, -19, [V(18 - OV)], {});
  // the show floor, from its north side round by the east
  const P = Array.from({ length: 8 }, (_, k) => [OA * [-OV / OA, OV / OA, 1, 1, OV / OA, -OV / OA, -1, -1][k], OZ + OA * [-1, -1, -OV / OA, OV / OA, 1, 1, OV / OA, -OV / OA][k]]);
  const W = { 0: [door(OV, 3.2, 3)], 2: [V(OV - 5.5), door(OV, 3.2, 3), V(OV + 5)], 4: [door(OV - 3.6, 2.6, 3), door(OV + 3.6, 2.6, 3)], 6: [V(OV - 5), door(OV, 3.2, 3)] };
  P.forEach(([x, z], k) => {
    const [x1, z1] = P[(k + 1) % 8];
    wall(x, z, x1, z1, W[k] || [], { h: HIGH, t: 0.4, mat: 'hall_white' });
    B.cyl(x, 0, z, 0.42, HIGH, 'hall_dark', { sides: 12 });
    // a band of colour under the roof, and between the doors a banner
    const s = B.sub((x + x1) / 2, (z + z1) / 2, atan2(-(z1 - z), x1 - x));
    s.box(0, 5.2, 0.23, OV * 2 - 0.5, 0.9, 0.05, 'hall_blue', seen);
    if (!W[k]) for (const a of [-3.6, 0, 3.6]) {
      const m = pick(['hall_red', 'hall_blue', 'hall_teal']);
      s.box(a, 1, 0.23, 1.8, 3.8, 0.04, m, seen);
      s.box(a, 3.7, 0.26, 1.3, 0.16, 0.02, 'hall_white', seen);
      s.box(a, 3.4, 0.26, 0.9, 0.08, 0.02, 'hall_white', seen);
      s.box(a, 1.4, 0.26, 1.3, 0.5, 0.02, 'hall_white', seen);
    }
  });
  // the two short ways from it, west and east
  for (const s of [-1, 1]) for (const z of [-6, 0]) wall(min(s * 16.1, s * 20), z, max(s * 16.1, s * 20), z, [], { left: 'hall_teal', right: 'hall_teal' });
  // the concourse's long wall, bent round it
  wall(-20, 17, -OV, 13, [], { h: MID, left: 'hall_panel' });
  wall(OV, 13, 20, 17, [], { h: MID, left: 'hall_panel' });
  slab(-OV + 0.3, 13.21, -4.95, 13.23, 0.02, MID, 'hall_panel');
  slab(-2.25, 13.21, 2.25, 13.23, 0.02, MID, 'hall_panel');
  slab(4.95, 13.21, OV - 0.3, 13.23, 0.02, MID, 'hall_panel');
  slab(-4.95, 13.21, 4.95, 13.23, 3.02, MID - 3, 'hall_panel');

  // ---------------------------------------------------------------- the ducts
  const w = DUCT.W / 2;
  // cloakroom - gallery - show floor
  duct([[-19.85, 11 - w, -18 + w, 11 + w], [-18 - w, 2 - w, -18 + w, 11 + w], [-19.85, 2 - w, -16.2, 2 + w]], [[-19.85, 11], [-19.85, 2], [-16.2, 2]]);
  // offices - show floor
  duct([[18 - w, 11 - w, 19.85, 11 + w], [18 - w, 2 - w, 18 + w, 11 + w], [16.2, 2 - w, 18 + w, 2 + w]], [[19.85, 11], [16.2, 2]]);
  // the corridor - the loading bay - show floor
  duct([[18 - w, -18.85, 18 + w, -8.5 + w], [18 - w, -14 - w, 19.85, -14 + w], [16.2, -8.5 - w, 18 + w, -8.5 + w]], [[18, -18.85], [19.85, -14], [16.2, -8.5]]);

  // ---------------------------------------------------------------- ceilings
  over(-40, -32, -20, -12, LOW); over(20, -32, 40, -18, LOW);
  over(-20, -32, 20, -24, LOW); over(-20, -24, 20, -19, LOW);
  over(-40, -12, -20, 6, LOW); over(20, -18, 40, 4, LOW);
  over(-40, 6, -20, 17, LOW); over(20, 4, 40, 17, LOW);
  over(-20, -6, -16, 0, LOW); over(16, -6, 20, 0, LOW);
  over(-40, 13, 40, 32, MID, 6.4, { none: (x, z) => z < 17.6 && abs(x) > 7 });
  slab(-16.2, -19.2, 16.2, 13.2, HIGH, 0.3, 'hall_ceil', {});
  B.roofSpan(0, OZ, 16, 16, HIGH, 0.3);
  // over the show floor: girders, with lamps hung from them, and a ring of light over the stage
  const girder = (x0, z0, x1, z1, y) => {
    const L = hypot(x1 - x0, z1 - z0), s = B.sub((x0 + x1) / 2, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0), y);
    for (const [dy, dz] of [[0, -0.2], [0, 0.2], [0.42, -0.2], [0.42, 0.2]]) s.box(0, dy, dz, L, 0.06, 0.06, 'metal', seen);
    for (let a = -L / 2 + 0.4, k = 0; a < L / 2 - 0.2; a += 0.8, k++) {
      for (const dz of [-0.2, 0.2]) s.box(a, -0.02, dz, 0.9, 0.04, 0.04, 'metal', { collide: false, rz: k % 2 ? 0.48 : -0.48 });
      if (k % 4 === 1) (s.box(a, -0.42, 0, 0.3, 0.36, 0.3, 'hall_dark', seen), s.box(a, -0.45, 0, 0.24, 0.04, 0.24, 'hall_lamp', seen));
    }
  };
  for (const s of [-1, 1]) (girder(-14.4, OZ + s * 5.4, 14.4, OZ + s * 5.4, 5.9), girder(s * 5.4, OZ - 14.4, s * 5.4, OZ + 14.4, 6.4));
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * PI * 2;
    B.box(Math.sin(a) * 3.6, 5.1, OZ + Math.cos(a) * 3.6, 1.16, 0.14, 0.26, 'hall_lamp', { collide: false, ry: a });
    B.box(Math.sin(a) * 3.6, 5.24, OZ + Math.cos(a) * 3.6, 1.2, 0.1, 0.34, 'hall_dark', { collide: false, ry: a });
  }
  for (const [x, z] of [[-9, -12], [9, -12], [-9, 6], [9, 6], [0, -3], [0, 9], [0, -15]]) lamp(x, z, 5.4);

  // ---------------------------------------------------------------- the show floor
  B.cyl(0, 0, OZ, 11.6, 0.028, 'hall_lawn', { sides: 40, collide: false });
  B.cyl(0, 0, OZ, 7.4, 0.036, 'hall_block', { sides: 40, collide: false });
  // the stage, and what turns on it
  B.cyl(0, 0, OZ, 4.4, 0.34, 'hall_dark', { sides: 36 });
  B.cyl(0, 0.34, OZ, 4.1, 0.02, 'hall_white', { sides: 36, collide: false });
  B.cyl(0, 0.36, OZ, 3.5, 0.012, 'hall_teal', { sides: 36, collide: false });
  car('charger_ev', 0, OZ, 0.7, 'red', 0.36);
  // the big screens behind it and before it
  const screen = (x, z, ry, ww = 4.2, m = 'hall_blue') => {
    const s = B.sub(x, z, ry);
    s.box(0, 0, 0, ww, 3.3, 0.36, 'hall_dark');
    for (const q of [-1, 1]) {
      s.box(0, 0.7, q * 0.19, ww - 0.3, 2.4, 0.03, m, seen);
      s.box(-ww * 0.14, 1.2, q * 0.21, ww * 0.44, 0.24, 0.02, 'hall_white', seen);
      s.box(-ww * 0.2, 0.95, q * 0.21, ww * 0.3, 0.1, 0.02, 'hall_white', seen);
      s.box(ww * 0.22, 1.7, q * 0.21, ww * 0.3, 0.9, 0.02, 'hall_glow', seen);
    }
  };
  screen(0, OZ - 8.4, 0, 5);
  screen(-0.2, OZ + 8.8, 0, 4.4, 'hall_teal');
  screen(-8.8, OZ + 0.6, PI / 2 + 0.2, 4, 'hall_red');
  screen(8.8, OZ - 0.6, PI / 2 + 0.2, 4, 'hall_red');
  // four stands on the slanting sides, each with a car, a lit edge and a desk by it
  for (const [sx, sz, model, paint] of [[-1, -1, 'saloon', 'black'], [1, -1, 'coupe', 'blue'], [1, 1, 'pickup', 'red'], [-1, 1, 'coupe', 'white']]) {
    const x = sx * 13 * SQRT1_2, z = OZ + sz * 13 * SQRT1_2, ry = atan2(sx, sz), s = B.sub(x, z, ry);
    s.box(0, 0, 0, 6.8, 0.2, 3.6, 'hall_white');
    s.box(0, 0.06, 0, 6.88, 0.07, 3.68, 'hall_glow', seen);
    s.box(0, 0.2, 0, 6.4, 0.012, 3.2, 'hall_dark', seen);
    car(model, x, z, ry + PI / 2 + (sx * sz > 0 ? 0.14 : -0.14), paint, 0.2);
  }
  const low = (x, z, ww, d, h = 1.12, m = 'hall_white') => (B.box(x, 0, z, ww, h, d, m), B.box(x, h, z, ww + 0.1, 0.07, d + 0.1, 'hall_dark', seen), B.box(x, 0, z, ww + 0.04, 0.12, d + 0.04, 'hall_dark', seen));
  low(-5.6, OZ + 6, 2.2, 0.6); low(5.8, OZ - 6.2, 2.2, 0.6); low(-12.6, -7.6, 0.6, 2); low(12.8, 1.4, 0.6, 1.8);
  low(-3.6, -14.8, 0.6, 2.2); low(5, 8.6, 0.6, 2);
  prop('reception_desk', 6.6, OZ + 5.8, -0.7);
  prop('reception_desk', -6.8, OZ - 6.4, 2.4);
  prop('sofa', -12.6, 0.4, PI / 2); prop('sofa', 3.6, -16.6, 0.1);

  // ---------------------------------------------------------------- the concourse
  // two banks of escalators, stopped, up to shutters that are down
  for (const x of [-14, 14]) {
    const s = B.sub(x, 26.2, 0), n = 12;
    for (let k = 0; k < n; k++) for (const q of [-0.95, 0.95]) s.box(q, k * 0.36, -4.2 + k * 0.62, 1.3, 0.36, 0.62, k % 2 ? 'metal' : 'steel', seen);
    for (let k = 0; k < 6; k++) s.solid(0, 0, -3.9 + k * 1.24, 4.2, 0.9 + k * 0.72, 1.24, 'metal');
    s.box(0, 0, 3.7, 4.2, MID, 0.4, 'hall_dark');
    s.box(0, 3.4, 3.45, 3.6, 1.5, 0.1, 'tin', seen);
    for (const q of [-1.85, 0, 1.85]) {
      s.box(q, 1.9, -0.3, 0.42, 1.2, 9.2, 'hall_dark', { collide: false, rx: -0.526 });
      s.box(q, 2.62, -0.3, 0.2, 0.08, 9.3, 'hall_red', { collide: false, rx: -0.526 });
      s.box(q, 0, -4.4, 0.42, 1.05, 0.6, 'hall_dark', seen);
    }
    for (const q of [-1, 1]) for (let k = 0; k < 6; k++) s.box(q * 2, 0, -3.9 + k * 1.24, 0.1, 0.8 + k * 0.72, 1.24, 'hall_white', seen);
    for (const q of [-0.95, 0.95]) s.box(q, 0.75, -4.5, 1.4, 0.06, 0.06, 'hazard', seen);
    s.solid(0, 0, -4.55, 4.3, 1, 0.24, 'metal');
  }
  // beds of green, as black stone bows round the stairs' feet
  const bed = (x, z, ww, d, ry = 0) => {
    const s = B.sub(x, z, ry);
    s.box(0, 0, 0, ww, 0.62, d, 'hall_dark');
    s.box(0, 0.62, 0, ww - 0.24, 0.04, d - 0.24, 'dirt', seen);
    for (let i = 0; i < ww * d * 2.4; i++) {
      const a = R(ww / 2 - 0.3, 0.3 - ww / 2), b = R(d / 2 - 0.25, 0.25 - d / 2), k = R(0.62, 0.28);
      s.box(a, 0.6, b, k, R(0.55, 0.2), k, 'leaf', { collide: false, ry: R(3) });
    }
  };
  bed(-18, 21, 4.4, 1.1, 0.5); bed(-10.2, 21, 4, 1.1, -0.5); bed(10.2, 21, 4, 1.1, 0.5); bed(18, 21, 4.4, 1.1, -0.5);
  for (const x of [-35, -26, 26, 35]) (B.cyl(x, 0, 24.6, 0.55, MID, 'hall_white', { sides: 16 }), B.cyl(x, 0, 24.6, 0.66, 0.3, 'hall_dark', { sides: 16, collide: false }), B.cyl(x, 1.1, 24.6, 0.57, 0.1, 'hall_brown', { sides: 16, collide: false }));
  // the ticket desk, in the way of whoever looks in from the doors
  low(0, 20.6, 5.4, 0.9, 1.1, 'hall_panel');
  B.box(0, 2.9, 20.6, 5.6, 0.8, 0.3, 'hall_blue', seen);
  for (const x of [-2.5, 2.5]) B.box(x, 1.1, 20.6, 0.12, 1.8, 0.12, 'hall_dark', seen);
  for (const s of [-1, 1]) B.box(-0.6, 3.16, 20.6 + s * 0.16, 3, 0.26, 0.02, 'hall_white', seen);
  // the south side: the glass it is closed by, black with the night, and the doors
  for (let x = -37; x <= 37; x += 4.1) {
    if (abs(abs(x) - 14) < 3) continue;
    B.box(x, 0.3, 31.72, 3.5, 3.9, 0.05, 'hall_night', seen);
    for (const q of [-1.78, 0, 1.78]) B.box(x + q, 0.1, 31.68, 0.1, 4.2, 0.1, 'hall_dark', seen);
    B.box(x, 2.6, 31.68, 3.6, 0.1, 0.1, 'hall_dark', seen);
  }
  // the ends of it: seats, machines, a kiosk each
  screen(-22.6, 24.4, PI / 2 - 0.15, 3.6, 'hall_teal'); screen(22.6, 24.4, PI / 2 + 0.15, 3.6, 'hall_red');
  low(-30.6, 26.6, 3.4, 0.7, 1.12, 'hall_panel'); low(30.6, 26.6, 3.4, 0.7, 1.12, 'hall_panel');
  low(-24, 19.6, 0.7, 2.2, 1.12, 'hall_panel'); low(24, 19.8, 0.7, 2.2, 1.12, 'hall_panel');
  prop('waiting_chairs', -37.4, 21, PI / 2); prop('waiting_chairs', -37.4, 23.4, PI / 2); prop('waiting_chairs', 37.4, 21, -PI / 2); prop('waiting_chairs', 37.4, 23.4, -PI / 2);
  prop('vending_machine', -38.9, 28.6, PI / 2); prop('vending_machine', -38.9, 29.7, PI / 2); prop('vending_machine', 38.9, 28.6, -PI / 2);
  prop('sofa', -32.8, 30.6, PI); prop('sofa', 32.8, 30.6, PI); prop('trash_bin', -21.4, 18.2); prop('trash_bin', 21.4, 18.2); prop('trash_bin', 6.2, 14.4);
  prop('sofa', -8.4, 16.4, 0.3); prop('sofa', 8.4, 16.4, -0.3);

  // ---------------------------------------------------------------- A: the gallery
  site(-30, -4);
  const plinth = (x, z, m) => {
    B.box(x, 0, z, 0.95, 1.08, 0.95, 'hall_white');
    B.box(x, 0, z, 1, 0.1, 1, 'hall_dark', seen);
    B.box(x, 1.08, z, 0.5, 0.42, 0.5, m, { collide: false, ry: 0.5 });
    B.box(x, 1.5, z, 0.3, 0.34, 0.3, m, { collide: false, ry: 1 });
  };
  plinth(-33.4, -6.8, 'hall_teal'); plinth(-26.6, -1.4, 'hall_red'); plinth(-33.6, -0.6, 'hall_blue'); plinth(-26.4, -7.2, 'steel');
  const part = (x, z, ww, d) => {
    B.box(x, 0, z, ww, 2.8, d, 'hall_white');
    B.box(x, 0, z, ww + 0.04, 0.12, d + 0.04, 'hall_dark', seen);
    for (const s of [-1, 1]) {
      const alongX = ww > d, L = max(ww, d), k = max(1, Math.floor(L / 1.9));
      for (let i = 0; i < k; i++) {
        const a = ((i + 0.5) / k - 0.5) * L;
        picture(alongX ? x + a : x + s * (ww / 2), 1.6, alongX ? z + s * (d / 2) : z + a, alongX, s);
      }
    }
  };
  // a picture in its frame, on a wall that faces s along z (alongX) or along x
  function picture(x, y, z, alongX, s, ww = R(1.5, 0.9), h = R(1.1, 0.7)) {
    const f = (o, a, b, d, m) => B.box(alongX ? x : x + s * o, y - b / 2, alongX ? z + s * o : z, alongX ? a : d, b, alongX ? d : a, m, seen);
    f(0.03, ww, h, 0.06, 'hall_brown');
    f(0.065, ww - 0.16, h - 0.16, 0.02, pick(['hall_teal', 'hall_blue', 'hall_red', 'town_ochre', 'hall_green', 'town_pale']));
    f(0.078, (ww - 0.16) * R(0.7, 0.3), (h - 0.16) * R(0.6, 0.3), 0.014, pick(['hall_white', 'hall_dark', 'town_ochre', 'hall_teal']));
  }
  part(-36.4, -4.4, 0.3, 3.8); part(-23.6, -7.6, 0.3, 3.6); part(-29.6, -9.6, 3.4, 0.3); part(-30.4, 2.4, 3.6, 0.3);
  for (const z of [-9.6, -6.4, -0.6, 3]) picture(-39.7, 1.7, z, false, 1);
  for (const x of [-32.6, -29.6, -27.6]) picture(x, 1.7, -11.83, true, 1);
  for (const x of [-33, -31]) picture(x, 1.7, 5.83, true, -1);
  prop('street_bench', -24.8, 3.8, PI / 2); prop('street_bench', -38, 3.4, 0);
  prop('crate', -22, 4.6, 0.2); prop('crate', -38.6, -10.6, 0.1);

  // the stores behind it
  for (const [x, z] of [[-36.4, -28], [-36.4, -23.6], [-29.6, -28], [-29.6, -23.6]]) prop('shelf', x, z, PI / 2);
  for (const [x, z] of [[-33, -17.4], [-32, -17.2], [-22.2, -27], [-22.4, -28.2], [-38.8, -15.4]]) prop('crate', x, z, R(0.4));
  prop('military_crate', -24.6, -17, 0.2); prop('pallet', -34, -30, 0.1);
  low(-28, -19.6, 0.5, 3.4, 1.2, 'hall_block'); low(-24.6, -24.8, 3, 0.5, 1.2, 'hall_block');
  B.box(-33.4, 0, -20.4, 4.4, LOW, 0.3, 'hall_block');

  // the cloakroom
  low(-26, 13.4, 5.4, 0.7, 1.1, 'hall_panel');
  for (const x of [-28, -26, -24]) prop('locker', x, 7, 0);
  for (const [x, z] of [[-33.6, 9.4], [-33.6, 11.6]]) prop('sofa', x, z, PI / 2);
  B.box(-31, 0, 9.4, 0.3, 2.6, 3.2, 'hall_panel');
  prop('armchair', -38.6, 14.6, PI / 2); prop('table', -38, 12.2, 0); prop('vending_machine', -39, 9.6, PI / 2); prop('trash_bin', -22, 15.8);

  // ---------------------------------------------------------------- B: the loading bay
  site(30, -6);
  for (const z of [-12, -5, 1]) {
    B.box(39.66, 0, z, 0.1, 3.2, 4.4, 'tin', seen);
    for (const s of [-1, 1]) B.box(39.64, 0, z + s * 2.3, 0.16, 3.3, 0.2, 'hazard', seen);
  }
  prop('shipping_container', 36, -9.6, 0.04);
  car('suv_a', 25.4, -11.4, 0.5, 'black');
  for (const [x, z, a] of [[33.6, -3.6, 0.1], [33.7, -2.4, 0.2], [26.6, -3.8, 0.2], [26.4, -8.2, 0.05], [22, 2.6, 0.1], [23.2, 2.7, 0.2]]) prop('crate', x, z, a);
  prop('military_crate', 29.4, -1.6, 0); prop('military_crate', 30.4, -11.2, 0.2); prop('pallet', 38, 2, 0.1); prop('barrel', 21.2, -16.6); prop('barrel', 21.9, -17); prop('jersey_barrier', 24.4, -0.4, 0.1);
  low(32.6, 1.2, 2.6, 0.5, 1.2, 'hall_block');
  B.box(22.8, 0, -7.6, 0.3, 2.8, 2.6, 'hall_block');
  // the plant room
  prop('power_transformer', 37, -28.6, 0); prop('generator', 30.4, -30, 0.1); prop('generator', 27.4, -30, 0);
  for (const [x, z] of [[33.4, -22.6], [32.2, -22.4], [24, -29.6]]) prop('crate', x, z, R(0.3));
  B.box(29, 0, -24.4, 0.4, LOW, 5, 'hall_block'); low(24.6, -24.6, 2.6, 0.5, 1.2, 'hall_block'); low(36.6, -21.4, 0.5, 2.6, 1.2, 'hall_block');
  for (const [z, r, m] of [[-31.2, 0.2, 'hall_red'], [-31.2, 0.14, 'steel'], [-30.8, 0.1, 'metal']].map((q, i) => [q[0], q[1], q[2], i])) B.cyl(30, 3 - r * 2, z + r, r, 19, m, { rz: PI / 2, collide: false });
  // the offices
  for (const [x, z, a] of [[25, 8.4, 0], [25, 9.8, PI], [31, 8.4, 0], [31, 9.8, PI], [37.6, 11.6, PI / 2]]) (prop('office_desk', x, z, a), prop('office_chair', x + 0.2, z + (a ? 0.85 : -0.85), a));
  B.box(28, 0, 9.2, 0.16, 1.7, 3.4, 'hall_teal'); B.box(33.9, 0, 9.4, 0.16, 1.7, 3.6, 'hall_teal'); B.box(23.2, 0, 13, 3, 1.7, 0.16, 'hall_teal');
  B.box(30, 0, 11.6, 4.4, 2.6, 0.16, 'hall_teal'); // (nobody looks through from the concourse to the bay)
  for (const x of [26.4, 27, 33]) prop('filing_cabinet', x, 5, 0);
  low(34.6, 14, 2.4, 0.6, 1.1, 'hall_panel'); prop('trash_bin', 21, 15.8); prop('bookshelf', 39.4, 7.4, -PI / 2);

  // ---------------------------------------------------------------- the corridor and the dock
  low(-8, -20.4, 0.6, 2.4); low(8.4, -22.7, 0.6, 2.2);
  prop('trash_bin', -18.8, -19.7); prop('gurney', -15.4, -23.3, PI / 2); prop('crate', 15, -19.8, 0.1);
  prop('crate', -17, -31, 0.1); prop('crate', -15.9, -31, 0.3); prop('crate', 17, -30.8, 0.2); prop('pallet', 17.6, -26.4, 0.2); prop('locker', -19.2, -28, PI / 2); prop('locker', -19.2, -27, PI / 2);
  for (const x of [-7, 0, 7]) (B.box(x, 0, -31.66, 4.6, 3.2, 0.1, 'tin', seen), B.box(x, 3.2, -31.62, 5, 0.2, 0.2, 'hazard', seen));

  // the ground a site is painted on: a square in yellow, its corners open
  function site(x, z) {
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      B.box(x + s * 1.75, 0.024, z + e * 2.6, 1.7, 0.014, 0.14, 'hazard', seen);
      B.box(x + s * 2.6, 0.024, z + e * 1.75, 0.14, 0.014, 1.7, 'hazard', seen);
    }
  }

  const row = (x0, step, z, yaw, d) => Array.from({ length: 8 }, (_, k) => ({ x: x0 + k * step, z: z + (k % 2 ? d : 0), y: LEVEL, yaw }));
  return {
    cars, sills: [],
    ducts, blind: [[-20, -19, -16, -6], [-20, 0, -16, 13], [16, -19, 20, -6], [16, 0, 20, 13]], // (the plan of it: client/ui/plan2d.js)
    labels: [[-30, -10.6, 'Gallery'], [30, -16.4, 'Loading bay'], [0, -12.6, 'Show floor'], [0, 24.4, 'Concourse'], [-30, 15, 'Cloakroom'], [30, 13, 'Offices'], [-30, -26, 'Stores'], [30, -26.6, 'Plant room'], [0, -26.4, 'Dock'], [0, -21.6, 'Corridor'], [-18, 6.6, 'Vent', 1], [18, 6.6, 'Vent', 1], [18, -12.6, 'Vent', 1]],
    lows, // where a duct is overhead: nobody stands up in it (shared/playersim.js)
    ends: [row(-5.6, 1.6, 29.4, 0, -1.2), row(-5.6, 1.6, -29.4, PI, 1.2)],
    sites: [{ name: 'A', x: -30, z: -4, place: 'Gallery' }, { name: 'B', x: 30, z: -6, place: 'Loading bay' }],
    // (as harrow.js's)
    plan: [
      {
        hold: [[-34.8, -9.6, -36, 6], [-22, -9.8, -20, -3], [-25.2, 2.2, -20, -3], [-38.4, -4, -36, 6], [-28.4, -6.4, -20, -3], [-33, 0.8, -36, 6]],
        ways: [[[-19, 27.8], [-29.8, 21], [-35.6, 13.4], [-36, 4.4]], [[-3.6, 17], [-3.7, 10.6], [-11.6, 3.2], [-18, -3]], [[3.6, 17], [3.7, 10.6], [-7.4, 5.8], [-18, -3]]],
        keep: [[-37.8, 1.6, -30, -4], [-22, -1, -30, -4], [-25, -13.8, -30, -4], [-36, 8.6, -30, -4], [-38, -8.8, -30, -4], [-18, -3, -30, -4]],
      },
      {
        hold: [[27, -14.6, 20, -3], [37.6, -4.6, 36, 4], [23.8, -5.2, 20, -3], [31.8, -8.6, 20, -3], [34.8, 2.6, 36, 4], [28.8, -13.6, 24, 4]],
        ways: [[[19, 27.8], [29.8, 21], [35.8, 12], [36, 5.4]], [[3.6, 17], [3.7, 10.6], [11.4, 0], [18, -3]], [[19, 27.8], [29.8, 21], [22, 10], [24, 5]]],
        keep: [[37.8, 0.4, 30, -6], [22, -1.6, 30, -6], [25, -19.8, 30, -6], [36, 6, 30, -6], [28, -15.4, 30, -6], [18, -3, 30, -6]],
      },
    ],
    mid: [[-3.4, -17.4, -3.6, 13], [4, -10.6, 3.6, 13], [-11.2, -9.6, -3.6, 13]],
  };
}

// the parts of it, as anybody would call them: [x0, z0, x1, z1, name], the first that holds it
export const PLACES = [
  [-20, 0.8, -16, 12, 'in the west vent'], [16, 0.8, 20, 12, 'in the office vent'], [16, -19, 20, -7.2, 'in the back vent'],
  [-20, -6, -16, 0, 'by the west doors'], [16, -6, 20, 0, 'by the east doors'],
  [-40, -12, -20, 6, 'at A'], [20, -18, 40, 4, 'at B'], [-40, -32, -20, -12, 'in the stores behind A'], [20, -32, 40, -18, 'in the plant room'],
  [-40, 6, -20, 17, 'in the cloakroom'], [20, 4, 40, 17, 'in the offices'], [-20, -24, 20, -19, 'in the corridor'], [-20, -32, 20, -24, 'at the dock'],
  [-5, -8, 5, 2, 'on the stage'], [-16, -19, 16, 13, 'on the show floor'], [-8, 13, 8, 32, 'at the ticket desk'], [-40, 13, -8, 32, 'on the concourse, west'], [8, 13, 40, 32, 'on the concourse, east'],
];
