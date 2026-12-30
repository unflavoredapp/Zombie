// Meridian Hall, Search and Destroy's second map: an exhibition centre by night, 80 m by 64, with a motor show in it that never opened. All of it
// is indoors and lies level.
//
//   - The show floor is in the middle, eight-sided and high, with a car turning on a stage; everything else lies round it.
//   - The attackers come in by the doors of the concourse, the long hall along the south side with its escalators.
//   - The defenders come in at the goods dock in the north, behind the corridor.
//   - A is the picture gallery in the west: from the show floor, through the cloakroom off the concourse, or from the stores behind it.
//   - B is the loading bay in the east: from the show floor, through the offices, or from the plant room.
//   - There is a second storey round three sides of the show floor, over all the rooms: up the escalators from the concourse to a gallery along its
//     glass, by the two lifts at the dock, or by the stair in the stores. Balconies hang over the show floor on three sides of it.
//   - Between the rooms run the air ducts, a metre and a half high: whoever crouches gets from the cloakroom, the offices and the corridor
//     onto the show floor and into both sites without being seen in a doorway.
//
// x runs west to east, z north (-) to south (+). The floor is y 0.
import { mulberry32 } from './rng.js';
import { CARS } from './cars.js';

export const MERIDIAN = { hx: 40, hz: 32, name: 'Meridian Hall' };
const { PI, SQRT1_2, hypot, atan2, max, min, abs } = Math;
const seen = { collide: false };
const LOW = 3.6, MID = 5, HIGH = 7.2; // m: the ceiling of the rooms, where the panelling of the concourse ends, the ceiling over everything else
export const UP = 3.9; // m: the floor of the second storey
export const DUCT = { W: 1.24, H: 1.5 };
const OZ = -3, OA = 16, OV = OA * Math.tan(PI / 8); // the show floor: its middle, from there to a side, and half a side

// the lifts: x, z, which way out, half the car
const LIFTS = [{ x: -18.5, z: -25.6, d: [1, 0], ry: Math.PI / 2, r: 1.1 }, { x: 18.5, z: -25.6, d: [-1, 0], ry: -Math.PI / 2, r: 1.1 }];

// (fine: laid out for the native game, native/tools/maps.mjs, which has pictures for the screens and the walls, spotlights, and floors that mirror)
const fine = globalThis.FINE_MAPS === true;
const M = (a, b) => (fine ? b : a);

export function meridian({ B, lights, LEVEL }) {
  const rng = mulberry32(0x3e71d1), R = (a = 1, b = 0) => b + rng() * (a - b), pick = (l) => l[Math.floor(rng() * l.length)];
  const lamp = (x, z, y) => lights.push({ x, y: LEVEL + y, z, kind: 'lamp' });
  // a picture on a thin board, seen from both its sides; and a spotlight at (x, y, z) that throws its light at (tx, ty, tz): full within `full` degrees of
  // that, gone at `ends`
  const print = (s, x, y, z, w, h, d, name, o = {}) => fine && s.box(x, y, z, w, h, d, 'hall_blue', { collide: false, print: name, ...o });
  const spot = (x, y, z, tx, ty, tz, power, tint = [1, 0.9, 0.76], full = 14, ends = 26, fixture = true) => {
    if (!fine) return;
    const L = hypot(tx - x, ty - y, tz - z), way = [(tx - x) / L, (ty - y) / L, (tz - z) / L];
    lights.push({ x, y: LEVEL + y - 0.12, z, kind: 'spot', color: tint.map((c) => c * power), way, full: Math.cos((full * PI) / 180), ends: Math.cos((ends * PI) / 180) });
    if (!fixture) return;
    const s = B.sub(x, z, atan2(way[0], way[2]), y), tilt = -Math.asin(way[1]);
    s.box(0, 0.02, -0.02, 0.14, 0.14, 0.26, 'hall_dark', { collide: false, rx: tilt });
    s.box(0, 0.04 - Math.sin(tilt) * 0.14, Math.cos(tilt) * 0.14 - 0.02, 0.1, 0.1, 0.02, 'hall_warm', { collide: false, rx: tilt });
    s.box(0, 0.12, 0, 0.03, 0.12, 0.03, 'hall_dark', seen);
  };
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
  // (left: south of a wall that runs east, west of one that runs south), dado: panelling to that height on both, h, t, y: what it stands on
  const wall = (x0, z0, x1, z1, ways = [], o = {}) => {
    const L = hypot(x1 - x0, z1 - z0), h = o.h || LOW, t = o.t || 0.3, mat = o.mat || 'hall_white', s = B.sub((x0 + x1) / 2, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0), o.y || 0);
    s.wall(-L / 2, 0, L / 2, 0, h, t, mat, ways.map(([at, w, y0, y1, k]) => ({ at, w, y0, y1, glass: k === GLASS })));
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
      if (m === 'hall_panel') face(side, 0, 0.16, 0.05, M('hall_brown', 'hall_dark')), fine || (face(side, 1.1, 1.18, 0.05, 'hall_brown'), face(side, 2.9, 3.02, 0.06, 'hall_brown'));
      else face(side, 0, 0.14, 0.04, 'hall_dark');
    }
    for (const [at, w, y0, y1, kind] of ways) {
      const vent = kind === true;
      const x = at - L / 2, f = (a, y, ww, hh, d, m) => s.box(x + a, y, 0, ww, hh, d, m, seen), m = vent ? 'duct' : M(o.frame || 'hall_dark', 'hall_dark'), k = vent ? 0.09 : 0.13;
      // (a finger's breadth into the way, or its inner side and the wall's own would lie in one another)
      const lap = M(0, 0.012);
      for (const q of [-1, 1]) f(q * (w / 2 + k / 2 - lap), y0, k, y1 - y0, t + 0.12, m);
      f(0, y1 - lap, w + k * 2 - lap * 2, k, t + 0.12, m);
      if (y0 > 0) f(0, y0 - 0.06, w + k * 2, 0.08, t + 0.3, m);
      // (the grille, off its hinges, against the wall beside it)
      if (vent) for (const q of [-1, 1]) {
        const g = s.sub(x + q * (w / 2 + 0.75), q * (t / 2 + 0.05));
        g.box(0, 0.02, 0, 1.1, 1.1, 0.04, 'duct', seen);
        for (let i = 0; i < 6; i++) g.box(0, 0.14 + i * 0.16, q * 0.03, 0.96, 0.05, 0.03, 'dark', seen);
      }
    }
  };
  const GLASS = 'glass'; // (a pane in it, that a round takes out)
  // a room's floor and what is over it: panels of light in a grid
  const over = (x0, z0, x1, z1, h, step = 5, o = {}) => {
    // (hole: where a stair comes up through it)
    for (const q of o.hole ? round([x0, z0, x1, z1], o.hole) : [[x0, z0, x1, z1]]) slab(...q, h, 0.3, 'hall_ceil', {});
    B.roofSpan((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, h, 0.3);
    const nx = max(1, Math.round((x1 - x0) / step)), nz = max(1, Math.round((z1 - z0) / step));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + ((i + 0.5) * (x1 - x0)) / nx, z = z0 + ((j + 0.5) * (z1 - z0)) / nz;
      if (o.none?.(x, z)) continue;
      B.box(x, h - 0.05, z, 1.8, 0.06, 0.6, fine ? o.lamp || 'hall_lamp' : 'hall_lamp', seen);
      B.box(x, h - 0.03, z, 1.94, 0.04, 0.74, 'hall_ceil', seen);
      if ((i + j) % 2 === 0) lamp(x, z, h - 0.5);
    }
  };
  // what is left of a rect round a hole in it
  function round([x0, z0, x1, z1], [a, b, c, d]) {
    return [[x0, z0, x1, b], [x0, d, x1, z1], [x0, b, a, d], [c, b, x1, d]].filter(([p, q, r, s]) => r - p > 0.02 && s - q > 0.02);
  }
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
  slab(-41, -33, 41, 33, -0.3, 0.312, M('concrete', 'hall_floor'), {});
  slab(-40, 13, 40, 32, 0, 0.024, 'hall_tile');
  slab(-16, -19, 16, 13, 0, 0.02, M('hall_grey', 'hall_gloss'));
  slab(-20, -6, -16, 0, 0, 0.024, M('hall_grey', 'hall_gloss'));
  slab(16, -6, 20, 0, 0, 0.024, M('hall_grey', 'hall_gloss'));
  slab(-40, -12, -20, 6, 0, 0.024, 'hall_parquet');
  slab(-40, 6, -20, 17, 0, 0.026, 'hall_green');
  slab(20, 4, 40, 17, 0, 0.026, 'hall_grey');
  slab(-20, -24, 20, -19, 0, 0.024, 'hall_lino');
  slab(-40, -32, -20, -12, 0, 0.024, M('hall_lino', 'hall_floor'));

  // ---------------------------------------------------------------- the walls
  const T = 0.5;
  wall(-40, -32, 40, -32, [], { h: HIGH, t: T, left: 'hall_block' });
  wall(-40, 32, 40, 32, [], { h: HIGH, t: T, right: 'hall_white' });
  wall(-40, -32, -40, 32, [], { h: HIGH, t: T });
  wall(40, -32, 40, 32, [], { h: HIGH, t: T });
  const V = (at) => [at, DUCT.W, 0, DUCT.H, true], door = (at, w = 2.4, y = 2.5) => [at, w, 0, y];
  // west: the stores, the gallery, the cloakroom
  wall(-20, -32, -20, 17, [door(10.5, 2.6), door(29, 2.8), V(34), V(43)], {});
  wall(-40, -12, -20, -12, [door(4, 2.2), door(15, 2.2)], { left: 'hall_rose' });
  wall(-40, 6, -20, 6, [door(4), [13, 3.2, 1.05, 2.4, GLASS]], { right: 'hall_rose', left: 'hall_panel' });
  wall(-40, 17, -20, 17, [door(10, 3.4, 2.8), [16.4, 2.6, 1.05, 2.5, GLASS]], { h: UP, left: 'hall_panel', right: 'hall_panel', frame: 'hall_brown' });
  // east: the plant room, the loading bay, the offices
  wall(20, -32, 20, 17, [door(10.5, 2.6), V(18), door(29, 2.8), V(43)], {});
  wall(20, -18, 40, -18, [door(5, 2.2), door(16, 2.2)], { left: 'hall_block', right: 'hall_block' });
  wall(20, 4, 40, 4, [door(16), door(4, 1.7), [10, 3, 1.05, 2.4, GLASS]], { right: 'hall_block' });
  wall(20, 17, 40, 17, [door(10, 3.4, 2.8), [3.6, 2.6, 1.05, 2.5, GLASS]], { h: UP, left: 'hall_panel', frame: 'hall_brown' });
  // (the gallery is rose all round)
  for (const [x, z0, z1] of [[-39.73, -11.8, 5.8], [-20.17, -11.8, -4.45], [-20.17, -1.55, 1.34], [-20.17, 2.66, 5.8]]) slab(x - 0.015, z0, x + 0.015, z1, 0.14, LOW - 0.14, 'hall_rose');
  // north: the dock and the corridor before it
  wall(-20, -24, 20, -24, [door(7, 3, 2.8), door(33, 3, 2.8), [20, 4, 1.05, 2.4, GLASS]], { right: 'hall_block' });
  wall(-20, -19, -OV, -19, [], {});
  wall(OV, -19, 20, -19, [V(18 - OV)], {});
  // the show floor, from its north side round by the east
  const P = Array.from({ length: 8 }, (_, k) => [OA * [-OV / OA, OV / OA, 1, 1, OV / OA, -OV / OA, -1, -1][k], OZ + OA * [-1, -1, -OV / OA, OV / OA, 1, 1, OV / OA, -OV / OA][k]]);
  const W = { 0: [door(OV, 3.2, 3)], 2: [V(OV - 5.5), door(OV, 3.2, 3), V(OV + 5)], 4: [door(OV - 3.6, 2.6, 3), door(OV + 3.6, 2.6, 3)], 6: [V(OV - 5), door(OV, 3.2, 3)] };
  // ...and upstairs: out onto the balconies, and glass either side of the way (south: over the concourse)
  const pane = (at, w = 2.6) => [at, w, 1, 2.6, GLASS];
  const W2 = { 0: [door(OV, 3.4, 2.7), pane(OV - 4.4), pane(OV + 4.4)], 2: [door(OV, 3.4, 2.7)], 4: [pane(OV - 4), pane(OV), pane(OV + 4)], 6: [door(OV, 3.4, 2.7)] };
  P.forEach(([x, z], k) => {
    const [x1, z1] = P[(k + 1) % 8];
    wall(x, z, x1, z1, W[k] || [], { h: UP, t: 0.4, mat: 'hall_white' });
    wall(x, z, x1, z1, W2[k] || [], { h: HIGH - UP, t: 0.4, mat: 'hall_white', y: UP });
    B.cyl(x, 0, z, 0.42, HIGH, 'hall_dark', { sides: 12 });
    // a band of colour under the roof, and between the doors a banner
    const s = B.sub((x + x1) / 2, (z + z1) / 2, atan2(-(z1 - z), x1 - x));
    if (!W2[k]) s.box(0, 5.2, 0.23, OV * 2 - 0.5, 0.9, 0.05, 'hall_blue', seen);
    if (fine) for (const y of [5.17, 6.1]) if (!W2[k]) s.box(0, y, 0.25, OV * 2 - 0.5, 0.025, 0.04, 'hall_edge', seen);
    if (!W[k] && fine) for (const [a, name] of [[-3.9, 'b_show'], [0, { 1: 'b_ostra', 3: 'b_tarn', 5: 'b_vespera', 7: 'b_korrin' }[k]], [3.9, 'b_night']]) {
      s.box(a, 0.92, 0.215, 1.96, 3.98, 0.03, 'hall_dark', seen);
      print(s, a, 1, 0.245, 1.85, 3.76, 0.03, name);
      spot(s.wx(a, 2.6), 6, s.wz(a, 2.6), s.wx(a, 0), 2.4, s.wz(a, 0), 34, [1, 0.95, 0.86], 16, 30);
    }
    if (!W[k] && !fine) for (const a of [-3.6, 0, 3.6]) {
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
  wall(-20, 17, -OV, 13, [], { h: HIGH - MID, y: MID });
  wall(OV, 13, 20, 17, [], { h: HIGH - MID, y: MID });
  slab(-OV + 0.3, 13.21, -4.95, 13.23, 0.02, UP - 0.04, 'hall_panel');
  slab(-2.25, 13.21, 2.25, 13.23, 0.02, UP - 0.04, 'hall_panel');
  slab(4.95, 13.21, OV - 0.3, 13.23, 0.02, UP - 0.04, 'hall_panel');
  slab(-4.95, 13.21, 4.95, 13.23, 3.02, UP - 3.02, 'hall_panel');

  // ---------------------------------------------------------------- the ducts
  const w = DUCT.W / 2;
  // cloakroom - gallery - show floor
  duct([[-19.85, 11 - w, -18 + w, 11 + w], [-18 - w, 2 - w, -18 + w, 11 + w], [-19.85, 2 - w, -16.2, 2 + w]], [[-19.85, 11], [-19.85, 2], [-16.2, 2]]);
  // offices - show floor
  duct([[18 - w, 11 - w, 19.85, 11 + w], [18 - w, 2 - w, 18 + w, 11 + w], [16.2, 2 - w, 18 + w, 2 + w]], [[19.85, 11], [16.2, 2]]);
  // the corridor - the loading bay - show floor
  duct([[18 - w, -18.85, 18 + w, -8.5 + w], [18 - w, -14 - w, 19.85, -14 + w], [16.2, -8.5 - w, 18 + w, -8.5 + w]], [[18, -18.85], [19.85, -14], [16.2, -8.5]]);

  // ---------------------------------------------------------------- ceilings
  const STAIR = [-32.1, -31.75, -26.4, -30.1]; // (the well of the stair in the stores)
  over(-40, -32, -20, -12, LOW, 5, { hole: STAIR, none: (x, z) => x > -33.5 && x < -25 && z < -29 }); over(20, -32, 40, -18, LOW, 5, { lamp: 'tube' });
  over(-20, -32, 20, -24, LOW, 5, { lamp: 'tube' }); over(-20, -24, 20, -19, LOW);
  over(-40, -12, -20, 6, LOW, M(5, 7)); over(20, -18, 40, 4, LOW, 5, { lamp: 'tube' });
  over(-40, 6, -20, 17, LOW); over(20, 4, 40, 17, LOW);
  over(-20, -6, -16, 0, LOW); over(16, -6, 20, 0, LOW);
  over(-40, 13, 40, 32, HIGH, 6.4, { none: (x, z) => z < 17.6 && abs(x) > 7 });
  over(-40, -32, -20, 17, HIGH, 6); over(20, -32, 40, 17, HIGH, 6); over(-20, -32, 20, -19, HIGH, 6);
  for (const s of [-1, 1]) over(min(s * 16, s * 20), -6, max(s * 16, s * 20), 0, HIGH);
  slab(-41, -33, 41, 33, HIGH + 0.32, 0.1, 'hall_night');
  slab(-16.2, -19.2, 16.2, 13.2, HIGH, 0.3, M('hall_ceil', 'hall_black'), {});
  B.roofSpan(0, OZ, 16, 16, HIGH, 0.3);
  // over the show floor: girders, with lamps hung from them, and a ring of light over the stage
  const girder = (x0, z0, x1, z1, y) => {
    const L = hypot(x1 - x0, z1 - z0), s = B.sub((x0 + x1) / 2, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0), y);
    for (const [dy, dz] of [[0, -0.2], [0, 0.2], [0.42, -0.2], [0.42, 0.2]]) s.box(0, dy, dz, L, 0.06, 0.06, 'metal', seen);
    for (let a = -L / 2 + 0.4, k = 0; a < L / 2 - 0.2; a += 0.8, k++) {
      for (const dz of [-0.2, 0.2]) s.box(a, -0.02, dz, 0.9, 0.04, 0.04, 'metal', { collide: false, rz: k % 2 ? 0.48 : -0.48 });
      if (k % 4 === 1 && !fine) (s.box(a, -0.42, 0, 0.3, 0.36, 0.3, 'hall_dark', seen), s.box(a, -0.45, 0, 0.24, 0.04, 0.24, 'hall_lamp', seen));
    }
  };
  for (const s of [-1, 1]) (girder(-14.4, OZ + s * 5.4, 14.4, OZ + s * 5.4, 5.9), girder(s * 5.4, OZ - 14.4, s * 5.4, OZ + 14.4, 6.4));
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * PI * 2;
    B.box(Math.sin(a) * 3.6, 5.1, OZ + Math.cos(a) * 3.6, 1.16, 0.14, 0.26, 'hall_lamp', { collide: false, ry: a });
    B.box(Math.sin(a) * 3.6, 5.24, OZ + Math.cos(a) * 3.6, 1.2, 0.1, 0.34, 'hall_dark', { collide: false, ry: a });
  }
  for (const [x, z] of [[-9, -12], [9, -12], [-9, 6], [9, 6], [0, -3], [0, 9], [0, -15]]) lamp(x, z, 5.4);
  upstairs();

  // ---------------------------------------------------------------- the show floor
  B.cyl(0, 0, OZ, 11.6, 0.028, M('hall_lawn', 'hall_navy'), { sides: 40, collide: false });
  B.cyl(0, 0, OZ, 7.4, 0.036, M('hall_block', 'hall_tile'), { sides: 40, collide: false });
  // the stage, and what turns on it
  B.cyl(0, 0, OZ, 4.4, 0.34, 'hall_dark', { sides: 36 });
  B.cyl(0, 0.34, OZ, 4.1, 0.02, 'hall_white', { sides: 36, collide: false });
  B.cyl(0, 0.36, OZ, 3.5, 0.012, M('hall_teal', 'hall_gloss'), { sides: 36, collide: false });
  car(M('charger_ev', 'coupe'), 0, OZ, 0.7, 'red', 0.36);
  if (fine) for (let k = 0; k < 36; k++) {
    // (light under the stage's rim, and where the carpet ends)
    const a = (k / 36) * PI * 2;
    B.box(Math.sin(a) * 4.41, 0.24, OZ + Math.cos(a) * 4.41, 0.77, 0.03, 0.03, 'hall_edge', { collide: false, ry: a });
    B.box(Math.sin(a) * 7.42, 0.01, OZ + Math.cos(a) * 7.42, 1.3, 0.036, 0.04, 'hall_edge', { collide: false, ry: a });
  }
  for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2 + 0.3; spot(Math.sin(a) * 5.2, 6.1, OZ + Math.cos(a) * 5.2, Math.sin(a) * 0.6, 0.9, OZ + Math.cos(a) * 0.6, 74, [1, 0.96, 0.9], 15, 27); }
  // the big screens behind it and before it
  const screen = (x, z, ry, ww = 4.2, m = 'hall_blue', name = 's_show', back = name) => {
    const s = B.sub(x, z, ry);
    s.box(0, 0, 0, ww, 3.3, 0.36, 'hall_dark');
    if (fine) {
      const w = ww - 0.14, h = w / 2.03;
      for (const [q, n] of [[1, name], [-1, back]]) (print(s, 0, 3.22 - h, q * 0.187, w, h, 0.02, n), s.box(0, 0.3, q * 0.187, w, 0.03, 0.02, 'hall_edge', seen));
      return;
    }
    for (const q of [-1, 1]) {
      s.box(0, 0.7, q * 0.19, ww - 0.3, 2.4, 0.03, m, seen);
      s.box(-ww * 0.14, 1.2, q * 0.21, ww * 0.44, 0.24, 0.02, 'hall_white', seen);
      s.box(-ww * 0.2, 0.95, q * 0.21, ww * 0.3, 0.1, 0.02, 'hall_white', seen);
      s.box(ww * 0.22, 1.7, q * 0.21, ww * 0.3, 0.9, 0.02, 'hall_glow', seen);
    }
  };
  screen(0, OZ - 8.4, 0, 5, undefined, 's_show', 's_gt');
  screen(-0.2, OZ + 8.8, 0, 4.4, 'hall_teal', 's_show', 's_tarn');
  screen(-8.8, OZ + 0.6, PI / 2 + 0.2, 4, 'hall_red', 's_ev', 's_gt');
  screen(8.8, OZ - 0.6, PI / 2 + 0.2, 4, 'hall_red', 's_tarn', 's_ev');
  // four stands on the slanting sides, each with a car, a lit edge and a desk by it
  for (const [sx, sz, model, paint, make] of fine ? [[-1, -1, 'charger_ev', 'white', 'korrin'], [1, -1, 'coupe', 'black', 'ostra'], [1, 1, 'pickup', 'green', 'tarn'], [-1, 1, 'coupe', 'blue', 'vespera']] : [[-1, -1, 'saloon', 'black'], [1, -1, 'coupe', 'blue'], [1, 1, 'pickup', 'red'], [-1, 1, 'coupe', 'white']]) {
    const x = sx * 13 * SQRT1_2, z = OZ + sz * 13 * SQRT1_2, ry = atan2(sx, sz), s = B.sub(x, z, ry);
    s.box(0, 0, 0, 6.8, 0.2, 3.6, 'hall_white');
    s.box(0, 0.06, 0, 6.88, 0.07, 3.68, 'hall_glow', seen);
    s.box(0, 0.2, 0, 6.4, 0.012, 3.2, M('hall_dark', 'hall_gloss'), seen);
    if (fine) {
      // what it is, on a post at the corner, and the light on it: from before it, from either side and from behind
      s.box(2.95, 0.2, -1.45, 0.05, 1.2, 0.05, 'hall_dark', seen);
      s.box(2.95, 0.72, -1.48, 0.56, 1.06, 0.03, 'hall_dark', { collide: false, rx: 0.12 });
      print(s, 2.95, 0.74, -1.505, 0.5, 1, 0.012, `n_${make}`, { rx: 0.12 });
      for (const [a, b, y, p] of [[-2.6, -3.4, 6.1, 78], [2.6, -3.4, 6.1, 78], [0, 1.7, 6.3, 60], [0, -4.4, 5.9, 52]]) spot(s.wx(a, b), y, s.wz(a, b), s.wx(a * 0.35, 0), 0.8, s.wz(a * 0.35, 0), p, [1, 0.95, 0.88], 15, 28);
    }
    car(model, x, z, ry + PI / 2 + (sx * sz > 0 ? 0.14 : -0.14), paint, 0.2);
  }
  const low = (x, z, ww, d, h = 1.12, m = 'hall_white') => (B.box(x, 0, z, ww, h, d, m), B.box(x, h, z, ww + 0.1, 0.07, d + 0.1, 'hall_dark', seen), B.box(x, 0, z, ww + 0.04, 0.12, d + 0.04, 'hall_dark', seen));
  low(-5.6, OZ + 6, 2.2, 0.6); low(5.8, OZ - 6.2, 2.2, 0.6); low(-12.6, -7.6, 0.6, 2); low(12.8, 1.4, 0.6, 1.8);
  low(-3.6, -14.8, 0.6, 2.2); low(5, 8.6, 0.6, 2);
  prop('reception_desk', 6.6, OZ + 5.8, -0.7);
  prop('reception_desk', -6.8, OZ - 6.4, 2.4);
  prop('sofa', -12.6, 0.4, PI / 2); prop('sofa', 3.6, -16.6, 0.1);

  // ---------------------------------------------------------------- the concourse
  // two banks of escalators, stopped, up to the gallery along the glass
  for (const x of [-14, 14]) {
    const s = B.sub(x, 22, 0), n = 10, D = 0.69, H = UP / n;
    for (let k = 0; k < n; k++) {
      s.solid(0, 0, (k + 0.5) * D, 4.1, (k + 1) * H, D, 'duct');
      for (const q of [-0.95, 0.95]) s.box(q, k * H, (k + 0.5) * D, M(1.3, 1.24), H, D, k % 2 ? 'duct' : 'steel', seen);
      // (its sides: what one cannot walk through is there in both, but the finer one draws them as one slanting piece)
      if (!fine) { for (const q of [-1, 1]) s.box(q * 2.02, 0, (k + 0.5) * D, 0.1, (k + 1) * H + 0.95, D, 'hall_white'); continue; }
      for (const q of [-1, 1]) { s.solid(q * 2.02, 0, (k + 0.5) * D, 0.1, (k + 1) * H + 0.95, D, 'steel'); s.box(q * 2.02, 0, (k + 0.5) * D, 0.1, (k + 1) * H + 0.02, D, 'hall_dark', seen); }
      for (const q of [-0.95, 0.95]) { s.box(q, (k + 1) * H - 0.03, k * D + 0.02, 1.24, 0.034, 0.05, 'hazard', seen); for (let i = 0; i < 6; i++) s.box(q - 0.52 + i * 0.208, k * H + 0.02, k * D - 0.006, 0.09, H - 0.06, 0.02, 'hall_dark', seen); }
    }
    if (fine) for (const q of [-1.86, -0.14, 0.14, 1.86]) {
      // a skirt of steel, dark glass on it, a black rail with a thread of light under it
      const lean = (y, sx, sy, m, o = {}) => s.box(q + (o.dx || 0), UP / 2 + y, (n * D) / 2, sx, sy, 7.95, m, { collide: false, rx: -0.5146 });
      lean(-0.06, 0.2, 0.42, 'steel'); lean(0.34, 0.03, 0.62, 'hall_night'); lean(0.96, 0.085, 0.07, 'rubber'); lean(0.935, 0.035, 0.022, 'hall_edge');
      s.box(q, 0, -0.32, 0.2, 0.34, 0.62, 'steel', seen); s.box(q, 0.34, -0.3, 0.03, 0.56, 0.6, 'hall_night', seen); s.box(q, 0.9, -0.28, 0.085, 0.07, 0.68, 'rubber', seen); s.cyl(q, 0.62, -0.62, 0.31, 0.085, 'rubber', { sides: 18, rz: PI / 2, collide: false });
    }
    else for (const q of [-1.8, 0, 1.8]) {
      s.box(q, UP / 2 - 0.1, (n * D) / 2, 0.42, 1, 8, 'hall_dark', { collide: false, rx: -0.5146 });
      s.box(q, UP / 2 + 0.56, (n * D) / 2, 0.2, 0.08, 8, 'hall_red', { collide: false, rx: -0.5146 });
    }
    for (const q of [-0.95, 0.95]) s.box(q, 0.02, -0.5, 1.4, 0.012, 0.8, 'steel', seen);
  }
  // beds of green, as black stone bows round the stairs' feet
  const bed = (x, z, ww, d, ry = 0) => {
    const s = B.sub(x, z, ry);
    s.box(0, 0, 0, ww, 0.62, d, 'hall_dark');
    s.box(0, 0.62, 0, ww - 0.24, 0.04, d - 0.24, 'dirt', seen);
    if (fine) { for (let a = 0.45 - ww / 2; a < ww / 2 - 0.3; a += 0.62) leafy(s, a, 0.58, R(0.12, -0.12), 0.8, R(0.85, 0.5)); s.box(0, 0.6, d / 2 - 0.06, ww - 0.1, 0.025, 0.03, 'hall_edge', seen); s.box(0, 0.6, 0.06 - d / 2, ww - 0.1, 0.025, 0.03, 'hall_edge', seen); return; }
    for (let i = 0; i < ww * d * 2.4; i++) {
      const a = R(ww / 2 - 0.3, 0.3 - ww / 2), b = R(d / 2 - 0.25, 0.25 - d / 2), k = R(0.62, 0.28);
      s.box(a, 0.6, b, k, R(0.55, 0.2), k, 'leaf', { collide: false, ry: R(3) });
    }
  };
  bed(-18, 21, 4.4, 1.1, 0.5); bed(-10.2, 21, 4, 1.1, -0.5); bed(10.2, 21, 4, 1.1, 0.5); bed(18, 21, 4.4, 1.1, -0.5);
  for (const x of [-35, -26, 26, 35]) (B.cyl(x, 0, 24.6, 0.55, HIGH, 'hall_white', { sides: 16 }), B.cyl(x, 0, 24.6, 0.66, 0.3, 'hall_dark', { sides: 16, collide: false }), B.cyl(x, 1.1, 24.6, 0.57, 0.1, M('hall_brown', 'steel'), { sides: 16, collide: false }));
  // the ticket desk, in the way of whoever looks in from the doors
  low(0, 20.6, 5.4, 0.9, 1.1, 'hall_panel');
  B.box(0, 2.9, 20.6, 5.6, 0.8, 0.3, 'hall_blue', seen);
  for (const x of [-2.5, 2.5]) B.box(x, 1.1, 20.6, 0.12, 1.8, 0.12, 'hall_dark', seen);
  for (const s of [-1, 1]) (fine ? print(B, 0, 2.92, 20.6 + s * 0.16, 5.5, 0.77, 0.02, 'g_tickets') : B.box(-0.6, 3.16, 20.6 + s * 0.16, 3, 0.26, 0.02, 'hall_white', seen));
  if (fine) { for (const x of [-2, 0, 2]) spot(x, 5.4, 24.4, x * 0.7, 1.1, 20.6, 46, [1, 0.88, 0.7], 16, 30); print(B, 0, 1.28, 13.262, 2.3, 1.45, 0.03, 's_plan'); B.box(0, 1.22, 13.245, 2.42, 1.57, 0.03, 'hall_dark', seen); }
  // the south side: the glass it is closed by, black with the night, and the doors
  for (let x = -37; x <= 37; x += 4.1) {
    for (const [y, h] of [[0.3, 3.1], [UP + 0.5, 2.4]]) {
      B.box(x, y, 31.72, 3.5, h, 0.05, 'hall_night', seen);
      for (const q of [-1.78, 0, 1.78]) B.box(x + q, y - 0.15, 31.68, 0.1, h + 0.3, 0.1, 'hall_dark', seen);
      B.box(x, y + h * 0.66, 31.68, 3.6, 0.1, 0.1, 'hall_dark', seen);
    }
  }
  // the ends of it: seats, machines, a kiosk each
  screen(-22.6, 24.4, PI / 2 - 0.15, 3.6, 'hall_teal', 's_ostra', 's_show'); screen(22.6, 24.4, PI / 2 + 0.15, 3.6, 'hall_red', 's_show', 's_ev');
  low(-30.6, 26.6, 3.4, 0.7, 1.12, 'hall_panel'); low(30.6, 26.6, 3.4, 0.7, 1.12, 'hall_panel');
  low(-24, 19.6, 0.7, 2.2, 1.12, 'hall_panel'); low(24, 19.8, 0.7, 2.2, 1.12, 'hall_panel');
  prop('waiting_chairs', -37.4, 21, PI / 2); prop('waiting_chairs', -37.4, 23.4, PI / 2); prop('waiting_chairs', 37.4, 21, -PI / 2); prop('waiting_chairs', 37.4, 23.4, -PI / 2);
  prop('vending_machine', -38.9, 28.6, PI / 2); prop('vending_machine', -38.9, 29.7, PI / 2); prop('vending_machine', 38.9, 28.6, -PI / 2);
  prop('sofa', -32.8, 30.6, PI); prop('sofa', 32.8, 30.6, PI); prop('trash_bin', -21.4, 18.2); prop('trash_bin', 21.4, 18.2); prop('trash_bin', 6.2, 14.4);
  prop('sofa', -8.4, 16.4, 0.3); prop('sofa', 8.4, 16.4, -0.3);

  // ---------------------------------------------------------------- A: the gallery
  const ART = [['p_road', 1.5, 0.99], ['p_coppa', 0.8, 1.21], ['p_lines', 1.5, 0.99], ['p_discs', 1.1, 0.88], ['p_moon', 0.8, 1.21], ['p_hills', 1.7, 0.81], ['p_sketch', 1.2, 0.84], ['p_grid', 1.7, 0.79], ['p_wheel', 1.7, 0.79]];
  let artAt = 0;
  site(-30, -4, 'A');
  const plinth = (x, z, m) => {
    B.box(x, 0, z, 0.95, 1.08, 0.95, 'hall_white');
    B.box(x, 0, z, 1, 0.1, 1, 'hall_dark', seen);
    if (fine) {
      // (bent plates stood in one another, and a ball of steel on a rod)
      B.box(x, 1.08, z, 0.6, 0.03, 0.6, 'hall_black', seen);
      for (let k = 0; k < 5; k++) B.box(x, 1.11, z, 0.52 - k * 0.07, 0.16 + k * 0.13, 0.025, m, { collide: false, ry: k * 0.62 + x });
      B.cyl(x, 1.11, z, 0.012, 0.86, 'steel', { sides: 8, collide: false }); B.cyl(x, 1.9, z, 0.07, 0.14, 'chrome', { sides: 14, collide: false });
      return;
    }
    B.box(x, 1.08, z, 0.5, 0.42, 0.5, m, { collide: false, ry: 0.5 });
    B.box(x, 1.5, z, 0.3, 0.34, 0.3, m, { collide: false, ry: 1 });
  };
  plinth(-33.4, -6.8, 'hall_teal'); plinth(-26.6, -1.4, 'hall_red'); plinth(-33.6, -0.6, M('hall_blue', 'hall_white')); plinth(-26.4, -7.2, M('steel', 'hall_red'));
  if (fine) for (const [x, z] of [[-33.4, -6.8], [-26.6, -1.4], [-33.6, -0.6], [-26.4, -7.2]]) spot(x + 0.5, LOW - 0.12, z + 0.9, x, 1.2, z, 16, [1, 0.9, 0.74], 16, 32);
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
    const f = (o, a, b, d, m, name) => B.box(alongX ? x : x + s * o, y - b / 2, alongX ? z + s * o : z, alongX ? a : d, b, alongX ? d : a, m, name ? { collide: false, print: name } : seen);
    if (fine) {
      // (a real one: black frame, a white mount, a little light of its own from the ceiling)
      const [name, w, t] = ART[artAt++ % ART.length];
      f(0.025, w + 0.24, t + 0.24, 0.05, 'hall_dark'); f(0.054, w + 0.19, t + 0.19, 0.012, 'hall_white'); f(0.066, w, t, 0.014, 'hall_white', name);
      const d = 1.25;
      spot(alongX ? x : x + s * d, LOW - 0.1, alongX ? z + s * d : z, x, y, z, 15, [1, 0.9, 0.74], 17, 31);
      return;
    }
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
  prop('military_crate', -24.6, -17, 0.2); prop('pallet', -34, -26, 0.1);
  low(-28, -19.6, 0.5, 3.4, 1.2, 'hall_block'); low(-24.6, -24.8, 3, 0.5, 1.2, 'hall_block');
  B.box(-33.4, 0, -20.4, 4.4, LOW, 0.3, 'hall_block');

  // the cloakroom
  low(-26, 13.4, 5.4, 0.7, 1.1, 'hall_panel');
  for (const x of [-28, -26, -24]) prop('locker', x, 7, 0);
  for (const [x, z] of [[-33.6, 9.4], [-33.6, 11.6]]) prop('sofa', x, z, PI / 2);
  B.box(-31, 0, 9.4, 0.3, 2.6, 3.2, 'hall_panel');
  prop('armchair', -38.6, 14.6, PI / 2); prop('table', -38, 12.2, 0); prop('vending_machine', -39, 9.6, PI / 2); prop('trash_bin', -22, 15.8);

  // ---------------------------------------------------------------- B: the loading bay
  site(30, -6, 'B');
  for (const z of [-12, -5, 1]) {
    B.box(39.66, 0, z, 0.1, 3.2, 4.4, 'tin', seen);
    for (const s of [-1, 1]) B.box(39.64, 0, z + s * 2.3, 0.16, 3.3, 0.2, 'hazard', seen);
  }
  prop('shipping_container', 36, -9.6, 0.04);
  car(M('suv_a', 'pickup'), 25.4, -11.4, 0.5, M('black', 'white'));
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
  prop('crate', -17, -31, 0.1); prop('crate', -15.9, -31, 0.3); prop('crate', 17, -30.8, 0.2); prop('pallet', 14.6, -29.6, 0.2); prop('locker', -19.2, -30.2, PI / 2); prop('locker', -19.2, -29.2, PI / 2);
  for (const x of [-7, 0, 7]) (B.box(x, 0, -31.66, 4.6, 3.2, 0.1, 'tin', seen), B.box(x, 3.2, -31.62, 5, 0.2, 0.2, 'hazard', seen));

  // the ground a site is painted on: a square in yellow, its corners open
  function site(x, z, name) {
    if (fine) {
      // (its letter in the middle, as large as a man lies)
      const s = B.sub(x, z, 0, 0.024), bar = (a, b, w, d, ry = 0) => s.box(a, 0, b, w, 0.014, d, 'hazard', { collide: false, ry });
      if (name === 'A') bar(-0.42, 0, 0.26, 2.15, -0.375), bar(0.42, 0, 0.26, 2.15, 0.375), bar(0, 0.36, 0.9, 0.24);
      else { bar(-0.55, 0, 0.26, 2); for (const q of [-0.87, 0, 0.87]) bar(-0.05, q, 0.95, 0.26); for (const q of [-0.44, 0.44]) bar(0.5, q, 0.26, 0.72); }
    }
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      B.box(x + s * 1.75, 0.024, z + e * 2.6, 1.7, 0.014, 0.14, 'hazard', seen);
      B.box(x + s * 2.6, 0.024, z + e * 1.75, 0.14, 0.014, 1.7, 'hazard', seen);
    }
  }

  // ---------------------------------------------------------------- the second storey
  function upstairs() {
    const F = HIGH - UP, w2 = (x0, z0, x1, z1, ways, o = {}) => wall(x0, z0, x1, z1, ways, { h: F, y: UP, ...o });
    const fl = (x0, z0, x1, z1, m) => slab(x0, z0, x1, z1, UP - 0.005, 0.02, m);
    const pr = (type, x, z, ry = 0) => B.prop(type, x, z, ry, { seed: seed++, ly: UP });
    const lo = (x, z, ww, d, h = 1.1, m = 'hall_white') => (B.box(x, UP, z, ww, h, d, m), B.box(x, UP + h, z, ww + 0.1, 0.07, d + 0.1, 'hall_dark', seen));
    // a rail to look over, and to get down behind
    const rail = (x0, z0, x1, z1, h = 1.02) => {
      const ax = abs(x1 - x0) > abs(z1 - z0), L = ax ? abs(x1 - x0) : abs(z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      B.box(x, UP - 0.34, z, ax ? L : 0.12, h + 0.34, ax ? 0.12 : L, 'hall_white');
      B.box(x, UP + h, z, ax ? L : 0.2, 0.06, ax ? 0.2 : L, 'hall_brown', seen);
      B.box(x, UP - 0.34, z, ax ? L : 0.15, 0.16, ax ? 0.15 : L, 'hall_blue', seen);
    };
    // floors
    fl(-40, 4, -20, 17, 'hall_green'); fl(-40, -12, -20, 4, 'hall_parquet');
    for (const q of round([-40, -32, -20, -12], [-32.1, -31.75, -26.4, -30.1])) fl(...q, 'hall_lino');
    fl(-20, -32, 20, -19, 'hall_grey'); fl(20, -32, 40, -14, 'hall_lino'); fl(20, -14, 40, 4, 'hall_grey'); fl(20, 4, 40, 17, 'hall_parquet');
    for (const s of [-1, 1]) fl(min(s * 16, s * 20), -6, max(s * 16, s * 20), 0, 'hall_grey');
    // walls: the two wings and the hall between them
    for (const s of [-1, 1]) {
      const X = s * 20;
      w2(X, -19, X, 17, [door(16, 3.4, 2.7)]);
      w2(X, -32, X, -19, [door(2.6, 2.6)]);
      for (const z of [-6, 0]) w2(min(s * 16.1, X), z, max(s * 16.1, X), z, []);
    }
    w2(-20, -19, -OV, -19, []); w2(OV, -19, 20, -19, []);
    w2(-40, 17, -20, 17, [door(1.7, 2.2), pane(6.6, 3), pane(11, 3), pane(15.4, 3)], { right: 'hall_panel' });
    w2(20, 17, 40, 17, [pane(4.6, 3), pane(9, 3), pane(13.4, 3), door(18.3, 2.2)], { right: 'hall_panel' });
    w2(-40, -12, -20, -12, [door(4.4), door(15.4)], { mat: 'hall_block' });
    w2(-40, 4, -20, 4, [door(16), pane(8, 3), door(3, 2)], { left: 'hall_panel', right: 'hall_rose' });
    w2(20, -14, 40, -14, [door(5), door(16)], { mat: 'hall_block' });
    w2(20, 4, 40, 4, [door(4), pane(11, 3), door(17, 2)], { left: 'hall_panel', right: 'hall_teal' });
    // the balconies over the show floor
    for (const s of [-1, 1]) {
      const a = s * 15.85, b = s * 13.2;
      slab(min(a, b), OZ - 6.3, max(a, b), OZ + 6.3, LOW, UP - LOW, 'hall_ceil', {});
      fl(min(a, b), OZ - 6.3, max(a, b), OZ + 6.3, 'hall_red');
      rail(b, OZ - 6.3, b, OZ + 6.3);
      for (const q of [-1, 1]) (rail(min(a, b), OZ + q * 6.3, max(a, b), OZ + q * 6.3), B.cyl(b - s * -0.2, 0, OZ + q * 5.9, 0.14, LOW, 'steel', { sides: 10 }));
    }
    slab(-6.3, OZ - 15.85, 6.3, OZ - 13.2, LOW, UP - LOW, 'hall_ceil', {});
    fl(-6.3, OZ - 15.85, 6.3, OZ - 13.2, 'hall_red');
    rail(-6.3, OZ - 13.2, 6.3, OZ - 13.2);
    for (const q of [-1, 1]) (rail(q * 6.3, OZ - 15.85, q * 6.3, OZ - 13.2), B.cyl(q * 5.9, 0, OZ - 13.4, 0.14, LOW, 'steel', { sides: 10 }));
    // the gallery along the concourse's glass, and on round its ends to the wings
    slab(-39.75, 28.9, 39.75, 31.75, LOW, UP - LOW, 'hall_ceil', {});
    fl(-39.75, 28.9, 39.75, 31.75, 'hall_tile');
    for (const s of [-1, 1]) {
      const a = s * 39.75, b = s * 37.1;
      slab(min(a, b), 17.15, max(a, b), 28.9, LOW, UP - LOW, 'hall_ceil', {});
      fl(min(a, b), 17.15, max(a, b), 28.9, 'hall_tile');
      rail(b, 17.2, b, 28.9);
      rail(min(b, s * 16.1), 28.95, max(b, s * 16.1), 28.95);
      for (const x of [31, 21]) B.cyl(s * x, 0, 29.3, 0.2, LOW, 'hall_white', { sides: 12 });
    }
    rail(-11.9, 28.95, 11.9, 28.95);
    for (const x of [-7, 7]) B.cyl(x, 0, 29.3, 0.2, LOW, 'hall_white', { sides: 12 });
    for (const x of [-28, -5, 5, 28]) lo(x, 31.2, 0.5, 1.1);
    for (const x of [-22, 22]) pr('sofa', x, 31.1, PI);
    // the stair in the stores, and the rail round its well
    for (let k = 0; k < 10; k++) B.box(-26.4 - (k + 0.5) * 0.57, 0, -30.93, 0.57, (k + 1) * 0.39, 1.62, k % 2 ? 'steel' : 'duct');
    rail(-32.1, -30.04, -26.4, -30.04); rail(-26.34, -31.75, -26.34, -30.04);
    // the lifts at the dock: a car on both floors (server/lifts.js, client/game/lifts.js)
    for (const l of LIFTS) for (const y of [0, UP]) {
      const s = B.sub(l.x, l.z, l.ry, y);
      s.solid(0, 0, -l.r - 0.06, l.r * 2 + 0.24, 3, 0.12, 'metal');
      for (const q of [-1, 1]) (s.solid(q * (l.r + 0.06), 0, 0, 0.12, 3, l.r * 2, 'metal'), s.solid(q * (l.r - 0.12), 0, l.r + 0.08, 0.26, 2.4, 0.14, 'metal'));
      if (y) s.box(0, 3, 0, l.r * 2 + 0.24, F - 3, l.r * 2 + 0.24, 'hall_dark', seen);
    }

    // over the cloakroom, a cafe
    lo(-30.6, 13.6, 4.6, 0.7, 1.1, 'hall_panel');
    for (const [x, z] of [[-35.4, 8.2], [-30.4, 7.6], [-25, 9.4], [-23.4, 14]]) (pr('table', x, z, R(1)), pr('armchair', x + 1.3, z + 0.2, -PI / 2), pr('armchair', x - 1.3, z, PI / 2));
    pr('vending_machine', -33.6, 16.2, PI); pr('vending_machine', -32.5, 16.2, PI); pr('trash_bin', -21, 6); pr('sofa', -39, 10, PI / 2);
    lo(-27.8, 10.8, 0.5, 2.6);
    // over the gallery, the press room
    for (const x of [-36.4, -33, -29.6]) for (const z of [-8.6, -5.4]) (pr('office_desk', x, z, 0), pr('office_chair', x + 0.2, z + 0.9, PI));
    lo(-24, -2.6, 0.5, 3.4); lo(-31, 0.6, 4.4, 0.5); lo(-37.4, -1.4, 0.5, 2.4);
    B.box(-24.4, UP, -8.6, 0.3, 2.7, 3.4, 'hall_white'); B.box(-34.6, UP, 1.6, 0.3, 2.7, 3, 'hall_white');
    screenUp(-39.4, -6.6, PI / 2, 'hall_blue', 's_press');
    // over the stores: more of them
    for (const [x, z] of [[-36.6, -22], [-31.6, -22], [-26.6, -17.4]]) pr('shelf', x, z, PI / 2);
    for (const [x, z] of [[-34, -17], [-33, -17.2], [-23, -27], [-23.2, -25.8], [-38.6, -14], [-29, -26.4]]) pr('crate', x, z, R(0.4));
    lo(-24, -20.6, 3, 0.5); lo(-36, -27.4, 0.5, 2.6); pr('military_crate', -29.4, -15, 0.2);
    // the hall at the head of the lifts
    lo(-10, -26, 0.5, 3.2); lo(10, -26, 0.5, 3.2); lo(0, -28.6, 5, 0.5); lo(-4.4, -21.6, 2.6, 0.5); lo(4.4, -21.6, 2.6, 0.5);
    for (const [x, a] of [[-13.4, 0.2], [13.4, -0.2]]) screenUp(x, -22.6, a + PI / 2, 'hall_teal', 's_times', 's_plan');
    pr('sofa', -6, -31, 0); pr('sofa', 6, -31, 0); pr('reception_desk', 0, -24.6, 0); pr('trash_bin', -15.6, -31.2); pr('vending_machine', 14, -31.3, 0); pr('vending_machine', 15.2, -31.3, 0);
    // over the plant room and the loading bay: the control room and its store
    for (const [x, z] of [[24, -29.6], [25.2, -29.8], [38.6, -30.6], [31, -16.4], [36.8, -17]]) pr('crate', x, z, R(0.4));
    for (const x of [28, 32.6]) pr('locker', x, -31.2, 0);
    lo(27, -23, 0.5, 4); lo(34, -24.6, 4, 0.5); lo(37, -20, 0.5, 2.4); pr('generator', 31.4, -27.6, 0.1);
    for (const x of [26, 29.4, 32.8]) (pr('office_desk', x, -10.6, 0), pr('office_chair', x + 0.2, -9.7, PI));
    B.box(30.6, UP, -5.6, 3.6, 2.7, 0.3, 'hall_white'); B.box(35.6, UP, -8, 0.3, 2.7, 3.6, 'hall_white');
    lo(24.4, -3.4, 0.5, 3.4); lo(30, 0.4, 4, 0.5); lo(37.4, -1.6, 0.5, 2.6); pr('filing_cabinet', 39, -11, -PI / 2); pr('filing_cabinet', 39, -10.2, -PI / 2);
    screenUp(39.4, -5, PI / 2, 'hall_red');
    // over the offices, a lounge
    for (const [x, z] of [[25, 8.4], [31, 8], [36.4, 9]]) (pr('sofa', x, z, 0), pr('table', x, z + 1.7, 0));
    lo(28.2, 12.8, 0.5, 2.8); lo(33.8, 13.4, 3.4, 0.5, 1.1, 'hall_panel'); pr('bookshelf', 39.3, 11.4, -PI / 2); pr('bookshelf', 39.3, 6.6, -PI / 2); pr('trash_bin', 21, 16);
    dress();
    exits();
  }
  // what makes rooms of them: pillars, pictures, plants, the pipes under the ceiling, rugs, signs over the ways
  function dress() {
    const F = HIGH - UP;
    let artAt2 = 0;
    const pillar = (x, z) => (B.cyl(x, UP, z, 0.27, F, 'hall_white', { sides: 14 }), B.cyl(x, UP, z, 0.34, 0.22, 'hall_dark', { sides: 14, collide: false }), B.cyl(x, UP + F - 0.3, z, 0.36, 0.3, 'hall_dark', { sides: 14, collide: false }));
    for (const [x, z] of [[-34, 11], [-26.6, 12.6], [-33.4, -10.6], [-27, -1.2], [-34, -18.4], [26, 11.4], [34, 8.2], [27.8, -2], [34, -3.4], [26, -18.4], [33.6, -20.4], [-15, -28.6], [15, -28.6]]) pillar(x, z);
    // a picture in its frame on a wall: at (x, z), looking the way (nx, nz)
    const picture = (x, z, nx, nz, w = 1.7, h = 1.15, y = UP + 1.25) => {
      if (fine) {
        const s = B.sub(x, z, atan2(nx, nz)), [name, pw, ph] = (h > w ? [['p_coppa', 1.1, 1.66], ['p_moon', 1.1, 1.66]] : [['p_road', 1.7, 1.12], ['p_hills', 1.9, 0.9], ['p_lines', 1.7, 1.12], ['p_grid', 1.9, 0.88], ['p_sketch', 1.5, 1.05], ['p_wheel', 1.9, 0.88], ['p_discs', 1.35, 1.08]])[(artAt2++ * 3) % (h > w ? 2 : 7)], b = UP + 1.72 - ph / 2;
        s.box(0, b - 0.11, 0.025, pw + 0.22, ph + 0.22, 0.05, 'hall_dark', seen); s.box(0, b - 0.085, 0.055, pw + 0.17, ph + 0.17, 0.012, 'hall_white', seen); print(s, 0, b, 0.068, pw, ph, 0.014, name);
        s.box(0, b + ph + 0.16, 0.13, 0.62, 0.035, 0.05, 'hall_dark', seen); s.box(0, b + ph + 0.148, 0.13, 0.56, 0.012, 0.035, 'hall_warm', seen);
        return;
      }
      const s = B.sub(x, z, atan2(nx, nz)), [a, b] = pick([['hall_blue', 'hall_white'], ['hall_teal', 'hall_red'], ['hall_rose', 'hall_dark'], ['hall_red', 'hall_white'], ['hall_night', 'hall_glow'], ['hall_green', 'hall_blue']]);
      s.box(0, y, 0.03, w + 0.14, h + 0.14, 0.05, 'hall_brown', seen);
      s.box(0, y + 0.07, 0.06, w, h, 0.02, a, seen);
      s.box(-w * 0.18, y + 0.07 + h * 0.18, 0.075, w * R(0.5, 0.25), h * R(0.6, 0.3), 0.01, b, seen);
      s.box(w * 0.26, y + 0.07 + h * 0.1, 0.075, w * R(0.3, 0.15), h * 0.7, 0.01, pick(['hall_brown', 'hall_dark', 'hall_ceil']), seen);
      s.box(0, y + h + 0.3, 0.12, 0.5, 0.06, 0.12, 'hall_dark', seen);
    };
    for (const z of [-10, -7, -1.6, 1.4, 7, 13.4]) (picture(-39.74, z, 1, 0), picture(39.74, z, -1, 0));
    for (const z of [-28, -24.6, -17]) (picture(-39.74, z, 1, 0), picture(39.74, z, -1, 0));
    for (const x of [-11, -3, 3, 11]) picture(x, -31.74, 0, 1, 2.2, 1.3);
    for (const s of [-1, 1]) for (const z of [-15.6, -9, 7.6, 12.4]) picture(s * 20.16, z, s, 0);
    for (const s of [-1, 1]) for (const z of [19.4, 22.8, 26.2]) picture(s * 39.74, z, -s, 0, 1.3, 1.6, UP + 1);
    // plants in their boxes
    const plant = (x, z, w = 1.2) => {
      B.box(x, UP, z, w, 0.5, 0.5, 'hall_dark');
      if (fine) { for (let a = 0.3 - w / 2; a < w / 2 - 0.1; a += 0.42) leafy(B, x + a, UP + 0.46, z, 0.62, R(0.95, 0.6), 6); return; }
      for (let k = 0; k < w * 5; k++) B.box(x + R(w / 2 - 0.1, 0.1 - w / 2), UP + 0.42, z + R(0.16, -0.16), R(0.34, 0.16), R(0.75, 0.25), R(0.34, 0.16), pick(['hall_lawn', 'hall_green', 'leaves']), { collide: false, ry: R(PI) });
    };
    for (const [x, z] of [[-38.6, 3.4], [-21, 3.4], [21, 3.4], [21, -13.2], [-21.2, 16.4], [38.6, 16.4], [-12, -19.8], [12, -19.8], [-31, 31.3], [31, 31.3], [-9.6, 31.3], [9.6, 31.3], [-17.6, -31.3], [17.4, -31.3]]) plant(x, z);
    // the air for the rooms, under the ceiling, and its grilles
    const pipe = (x0, z0, x1, z1) => {
      const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0;
      B.box((x0 + x1) / 2, HIGH - 0.52, (z0 + z1) / 2, ax ? L : 0.7, 0.42, ax ? 0.7 : L, 'duct', seen);
      for (let a = 1.2; a < L; a += 2.4) {
        const x = ax ? x0 + a : x0, z = ax ? z0 : z0 + a;
        B.box(x, HIGH - 0.54, z, ax ? 0.06 : 0.76, 0.48, ax ? 0.76 : 0.06, 'metal', seen);
        B.box(x + (ax ? 0.9 : 0), HIGH - 0.55, z + (ax ? 0 : 0.9), 0.5, 0.03, 0.5, 'hall_dark', seen);
      }
    };
    pipe(-23.4, -31, -23.4, 16); pipe(23.4, -31, 23.4, 16); pipe(-39, -14.4, -21, -14.4); pipe(21, -16.4, 39, -16.4); pipe(-16, -29.4, 16, -29.4); pipe(-39, 18.4, -21, 18.4); pipe(21, 18.4, 39, 18.4);
    // rugs under what one sits on
    for (const [x, z, w, d, m] of [[-33, 10.8, 9, 5, 'hall_red'], [-33, -7, 10, 5.4, 'hall_blue'], [31, 9.4, 14, 4, 'hall_blue'], [29.4, -10, 9.4, 3.4, 'hall_teal'], [0, -24, 7.4, 4, 'hall_red'], [-6, -30.4, 3.4, 2.2, 'hall_teal'], [6, -30.4, 3.4, 2.2, 'hall_teal']])
      (B.box(x, UP + 0.014, z, w, 0.012, d, 'hall_dark', seen), B.box(x, UP + 0.018, z, w - 0.3, 0.014, d - 0.3, m, seen));
    // the cafe's board, its lamps over the bar, and cups on it
    B.box(-30.6, UP + 2.1, 16.72, 4.4, 0.95, 0.06, 'hall_dark', seen);
    if (fine) print(B, -30.6, UP + 2.12, 16.68, 4.3, 0.92, 0.02, 'g_cafe');
    else for (let k = 0; k < 9; k++) B.box(-32.2 + (k % 3) * 1.6, UP + 2.25 + floor3(k) * 0.24, 16.68, 1.1, 0.07, 0.02, k % 4 ? 'hall_white' : 'hall_glow', seen);
    for (const x of [-32.2, -30.6, -29]) (B.box(x, UP + 2.2, 13.6, 0.03, F - 2.2, 0.03, 'hall_dark', seen), B.cyl(x, UP + 2, 13.6, 0.24, 0.2, 'hall_red', { sides: 12, collide: false }), B.cyl(x, UP + 1.97, 13.6, 0.18, 0.04, 'hall_glow', { sides: 12, collide: false }));
    for (let k = 0; k < 6; k++) B.cyl(-32.4 + k * 0.7, UP + 1.17, 13.5 + (k % 2) * 0.2, 0.05, 0.1, k % 3 ? 'hall_white' : 'hall_teal', { sides: 8, collide: false });
    // the press room's row of clocks, and its screens
    if (fine) for (let k = 0; k < 4; k++) (B.box(-35 + k * 1.6, UP + 2.17, -11.8, 0.66, 0.66, 0.05, 'hall_dark', seen), print(B, -35 + k * 1.6, UP + 2.21, -11.765, 0.58, 0.58, 0.02, ['c_10', 'c_7', 'c_1', 'c_10'][k]));
    else for (let k = 0; k < 4; k++) B.sub(-35 + k * 1.6, -11.8, 0).box(0, UP + 2.2, 0, 0.62, 0.62, 0.05, 'hall_dark', seen), B.box(-35 + k * 1.6, UP + 2.26, -11.76, 0.5, 0.5, 0.03, 'hall_glow', seen), B.box(-35 + k * 1.6, UP + 2.5, -11.73, 0.04, 0.2, 0.02, 'hall_dark', seen);
    // the control room's wall of screens over the loading bay
    if (fine) for (let k = 0; k < 8; k++) (B.box(26 + (k % 4) * 1.5, UP + 1 + (k > 3 ? 0.95 : 0), -13.78, 1.42, 0.89, 0.06, 'hall_dark', seen), print(B, 26 + (k % 4) * 1.5, UP + 1.03 + (k > 3 ? 0.95 : 0), -13.735, 1.35, 0.83, 0.02, `s_cam${((k * 3) % 4) + 1}`));
    else for (let k = 0; k < 8; k++) (B.box(26 + (k % 4) * 1.5, UP + 1 + (k > 3 ? 0.95 : 0), -13.78, 1.4, 0.85, 0.06, 'hall_dark', seen), B.box(26 + (k % 4) * 1.5, UP + 1.06 + (k > 3 ? 0.95 : 0), -13.73, 1.26, 0.72, 0.02, k % 3 ? 'hall_blue' : 'hall_teal', seen), B.box(25.8 + (k % 4) * 1.5, UP + 1.2 + (k > 3 ? 0.95 : 0), -13.715, 0.5, 0.1, 0.01, 'hall_glow', seen));
    // which way to what, hung over the heads: a board in blue with an arrow
    const sign = (x, y, z, ry, dir, name) => {
      const s = B.sub(x, z, ry);
      for (const q of [-1, 1]) s.box(q * 1.1, y + 0.5, 0, 0.03, 0.9, 0.03, 'hall_dark', seen);
      s.box(0, y, 0, 2.8, 0.52, 0.08, 'hall_blue', seen);
      if (fine) { print(s, 0, y + 0.005, 0.047, 2.76, 0.51, 0.014, name); return; }
      for (const q of [-1, 1]) (s.box(-dir * 0.25, y + 0.2, q * 0.05, 1.5, 0.12, 0.02, 'hall_white', seen), s.box(dir * 0.95, y + 0.14, q * 0.05, 0.34, 0.08, 0.02, 'hall_white', { collide: false, rz: 0 }), s.box(dir * 1.08, y + 0.1, q * 0.05, 0.1, 0.32, 0.02, 'hall_glow', seen));
    };
    sign(-18, 3.4, 20.6, 0, -1, 'g_gallery'); sign(18, 3.4, 20.6, 0, 1, 'g_bay'); sign(-30, UP + 2.55, 29.9, PI / 2, 1, 'g_hall'); sign(30, UP + 2.55, 29.9, PI / 2, -1, 'g_stairs'); sign(-6, UP + 2.4, -23.4, 0, -1, 'g_stairs'); sign(6, UP + 2.4, -23.4, 0, 1, 'g_hall');
    // banners down the height of the concourse
    for (const [x, m, name] of [[-27, 'hall_red', 'b_korrin'], [-9.4, 'hall_teal', 'b_show'], [9.4, 'hall_blue', 'b_vespera'], [27, 'hall_red', 'b_night']]) {
      B.box(x, HIGH - 0.12, 23.4, 1.8, 0.06, 0.06, 'hall_dark', seen);
      if (fine) { print(B, x, 3.75, 23.4, 1.65, HIGH - 3.88, 0.03, name); spot(x - 0.6, HIGH - 0.2, 26, x, 5, 23.4, 26, [1, 0.95, 0.86], 17, 32, false); spot(x + 0.6, HIGH - 0.2, 20.8, x, 5, 23.4, 20, [1, 0.95, 0.86], 17, 32, false); continue; }
      B.box(x, 3.7, 23.4, 1.6, HIGH - 3.8, 0.03, m, seen);
      for (const q of [-1, 1]) (B.box(x, 5.6, 23.4 + q * 0.025, 1.1, 0.5, 0.01, 'hall_white', seen), B.box(x, 4.5, 23.4 + q * 0.025, 0.8, 0.1, 0.01, 'hall_white', seen), B.box(x, 4.25, 23.4 + q * 0.025, 0.8, 0.1, 0.01, 'hall_white', seen));
    }
  }
  // something with leaves: sheets of them through one another, every way
  function leafy(s, x, y, z, w, h, n = 7) {
    for (let k = 0; k < n; k++) s.box(x + R(0.1, -0.1) * w, y + R(0.12, -0.02) * h, z + R(0.1, -0.1) * w, w * R(1.15, 0.8), h * R(1.1, 0.75), 0.012, 'leaves', { collide: false, ry: (k / n) * PI + R(0.3), rx: R(0.5, -0.5) });
    for (let k = 0; k < 3; k++) s.box(x + R(0.1, -0.1) * w, y + h * R(0.75, 0.4), z + R(0.1, -0.1) * w, w * R(0.95, 0.7), 0.012, w * R(0.95, 0.7), 'leaves', { collide: false, ry: R(3), rx: R(0.35, -0.35), rz: R(0.35, -0.35) });
  }
  // over the ways out: a green box with a man who runs; and what a door says of itself
  function exits() {
    if (!fine) return;
    const at = (x, y, z, ry, name) => { const s = B.sub(x, z, ry); s.box(0, y, 0, 0.78, 0.29, 0.09, 'hall_dark', seen); for (const q of [-1, 1]) print(s, 0, y + 0.015, q * 0.052, 0.75, 0.257, 0.014, name); s.box(0, y + 0.29, 0, 0.04, 0.14, 0.04, 'hall_dark', seen); };
    at(0, 3.0, 30.6, 0, 'x_exit'); at(-12, 3.0, 30.6, 0, 'x_exit'); at(12, 3.0, 30.6, 0, 'x_exitl');
    at(-30, 2.95, 17.6, 0, 'x_exit'); at(30, 2.95, 17.6, 0, 'x_exitl'); at(-3.6, 3.08, 12.5, 0, 'x_exit'); at(3.6, 3.08, 12.5, 0, 'x_exitl');
    at(-15.4, 3.1, -3, PI / 2, 'x_exit'); at(15.4, 3.1, -3, PI / 2, 'x_exitl'); at(0, 3.1, -18.4, 0, 'x_exit');
    at(-13, 2.9, -24.4, 0, 'x_exit'); at(13, 2.9, -24.4, 0, 'x_exitl'); at(-20.5, 2.62, -21.5, PI / 2, 'x_exit'); at(20.5, 2.62, -21.5, PI / 2, 'x_exitl'); at(-20.5, 2.62, -3, PI / 2, 'x_exit'); at(20.5, 2.62, -3, PI / 2, 'x_exitl');
    at(-19.5, UP + 2.8, -1, PI / 2, 'x_exit'); at(19.5, UP + 2.8, -1, PI / 2, 'x_exitl'); at(-38.3, UP + 2.6, 16.5, 0, 'x_exit'); at(38.3, UP + 2.6, 16.5, 0, 'x_exitl');
    const door = (x, z, ry, name, y = 1.45) => print(B.sub(x, z, ry), 0, y, 0, 0.26, 0.26, 0.016, name);
    door(-34.6, -12.2, 0, 'd_staff'); door(-23.6, -12.2, 0, 'd_staff'); door(23.4, -17.82, 0, 'd_volt'); door(34.4, -17.82, 0, 'd_volt'); door(34.4, -18.18, PI, 'd_volt'); door(-14.6, -23.82, 0, 'd_staff'); door(14.6, -23.82, 0, 'd_staff'); door(-25.6, -29.4, 0, 'd_stairs', 1.6);
  }
  function floor3(k) {
    return Math.floor(k / 3);
  }
  function screenUp(x, z, ry, m, name = 's_times', back = name) {
    const s = B.sub(x, z, ry, UP);
    s.box(0, 0, 0, 3, 2.4, 0.3, 'hall_dark');
    if (fine) { for (const [q, n] of [[1, name], [-1, back]]) print(s, 0, 0.52, q * 0.157, 2.86, 1.8, 0.02, n); return; }
    for (const q of [-1, 1]) (s.box(0, 0.5, q * 0.16, 2.7, 1.7, 0.03, m, seen), s.box(0.4, 1.1, q * 0.18, 1.2, 0.7, 0.02, 'hall_glow', seen));
  }

  const row = (x0, step, z, yaw, d) => Array.from({ length: 8 }, (_, k) => ({ x: x0 + k * step, z: z + (k % 2 ? d : 0), y: LEVEL, yaw }));
  return {
    cars, sills: [],
    // (the rooms, for what is polished in them to mirror: x, z, x, z, from, to; native/tools/cook.cpp)
    ...(fine && { rooms: [
      [-40, 13, 40, 32, 0, HIGH], [-16, -19, 16, 13, 0, HIGH], [-20, -6, -16, 0, 0, LOW + 0.15], [16, -6, 20, 0, 0, LOW + 0.15], [-40, -12, -20, 6, 0, LOW + 0.15], [-40, 6, -20, 17, 0, LOW + 0.15], [-40, -32, -20, -12, 0, LOW + 0.15],
      [20, -18, 40, 4, 0, LOW + 0.15], [20, 4, 40, 17, 0, LOW + 0.15], [20, -32, 40, -18, 0, LOW + 0.15], [-20, -32, 20, -24, 0, LOW + 0.15], [-20, -24, 20, -19, 0, LOW + 0.15],
      [-40, 4, -20, 17, UP - 0.15, HIGH], [-40, -12, -20, 4, UP - 0.15, HIGH], [-40, -32, -20, -12, UP - 0.15, HIGH], [-20, -32, 20, -19, UP - 0.15, HIGH], [20, -14, 40, 4, UP - 0.15, HIGH], [20, -32, 40, -14, UP - 0.15, HIGH], [20, 4, 40, 17, UP - 0.15, HIGH],
      [-20, -6, -16, 0, UP - 0.15, HIGH], [16, -6, 20, 0, UP - 0.15, HIGH],
    ] }),
    ducts, blind: [[-20, -19, -16, -6], [-20, 0, -16, 13], [16, -19, 20, -6], [16, 0, 20, 13]], // (the plan of it: client/ui/plan2d.js)
    labels: [[-30, -10.6, 'Gallery'], [30, -16.4, 'Loading bay'], [0, -12.6, 'Show floor'], [0, 24.4, 'Concourse'], [-30, 15, 'Cloakroom'], [30, 13, 'Offices'], [-30, -26, 'Stores'], [30, -26.6, 'Plant room'], [0, -26.4, 'Dock'], [0, -21.6, 'Corridor'], [-18, 6.6, 'Vent', 1], [18, 6.6, 'Vent', 1], [18, -12.6, 'Vent', 1]],
    // the second storey: its floor over the ground's, the flights (a: where one steps onto it, b: off it, hw: half its width), the lifts, and spots to hold up
    // there: x, z, and what they look at (server/floornav.js, server/bombbots.js)
    up: {
      y: UP, stairs: [{ a: [-14, 21.2], b: [-14, 29.9], hw: 1.9 }, { a: [14, 21.2], b: [14, 29.9], hw: 1.9 }, { a: [-25.6, -30.9], b: [-33, -30.9], hw: 0.8 }], lifts: LIFTS,
      spots: [[-14.4, -6.6, 0, -3], [-14.4, 0.8, 4, -3], [14.4, -6.6, 0, -3], [14.4, 0.8, -4, -3], [-3.6, -17.2, 0, 0], [3.6, -17.2, 0, 0], [-24.8, 15.6, -20, 26], [24.8, 15.6, 20, 26], [-20, 30.4, 0, 20], [20, 30.4, 0, 20], [0, 30.6, 0, 18], [-28, -4, -20, -3], [28, -4, 20, -3]],
    },
    lows, // where a duct is overhead: nobody stands up in it (shared/playersim.js)
    ends: [row(-5.6, 1.6, 29.4, 0, -1.2), row(-5.6, 1.6, -29.4, PI, 1.2)],
    sites: [{ name: 'A', x: -30, z: -4, place: 'Gallery' }, { name: 'B', x: 30, z: -6, place: 'Loading bay' }],
    // (as harrow.js's)
    plan: [
      {
        hold: [[-34.8, -9.6, -36, 6], [-22, -9.8, -20, -3], [-25.2, 2.2, -20, -3], [-38.4, -4, -36, 6], [-14.4, 0.8, 4, -3, 1], [-24.8, 15.6, -20, 26, 1]],
        ways: [[[-19, 27.8], [-29.8, 21], [-35.6, 13.4], [-36, 4.4]], [[-3.6, 17], [-3.7, 10.6], [-11.6, 3.2], [-18, -3]], [[3.6, 17], [3.7, 10.6], [-7.4, 5.8], [-18, -3]]],
        keep: [[-37.8, 1.6, -30, -4], [-22, -1, -30, -4], [-25, -13.8, -30, -4], [-36, 8.6, -30, -4], [-38, -8.8, -30, -4], [-14.4, -6.6, 0, -3, 1]],
      },
      {
        hold: [[27, -14.6, 20, -3], [37.6, -4.6, 36, 4], [23.8, -5.2, 20, -3], [31.8, -8.6, 20, -3], [14.4, 0.8, -4, -3, 1], [24.8, 15.6, 20, 26, 1]],
        ways: [[[19, 27.8], [29.8, 21], [35.8, 12], [36, 5.4]], [[3.6, 17], [3.7, 10.6], [11.4, 0], [18, -3]], [[19, 27.8], [29.8, 21], [22, 10], [24, 5]]],
        keep: [[37.8, 0.4, 30, -6], [22, -1.6, 30, -6], [25, -19.8, 30, -6], [36, 6, 30, -6], [28, -15.4, 30, -6], [14.4, -6.6, 0, -3, 1]],
      },
    ],
    mid: [[-3.6, -17.2, 0, 0, 1], [3.6, -17.2, 3.6, 13, 1], [-3.4, -17.4, -3.6, 13], [4, -10.6, 3.6, 13], [-11.2, -9.6, -3.6, 13]],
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
