// Meridian Hall as the native game has it (tools/maps.mjs builds it): an exhibition centre on the night of a storm, 80 m by 64, with a motor show in it
// that never opened. Its plan is the one it was first played on (shared/meridian.js); all that has come since is only here.
//
//   - Both sides come in from outside, and each has a front before it. In the south a wide wet square: a globe of rings of light in a round pool, two more
//     pools with a row of jets, an avenue of banners, and behind it the concourse, a hall of glass from end to end: its front, its ends and its whole
//     roof are panes on white steel. An aquarium as long as a bus stands in the middle of it.
//   - In the north the drivers' way in: a gantry over a painted grid, floodlights, tents with cars under them, and over the shutters of the dock a wall of
//     screens. Behind it the dock, and the corridor.
//   - The show floor is in the middle, eight-sided and high, with a car on a stage under a great skylight; everything else lies round it.
//   - A is that stage: as near to the one side as to the other, open to four doors, two ducts and the balconies.
//   - B is the far corner of the loading bay in the east, behind a container: further for either side, and with six ways in.
//   - There is a second storey round three sides of the show floor: up the escalators, by the two lifts at the dock, by the stair in the stores, or up the
//     steel steps outside, which go on to the roof.
//   - Between the rooms run the air ducts, a metre and a half high.
//   - A storm goes over all of it. Down either side of the house runs a yard from the one square to the other. Nothing of the house is safe: outer walls,
//     roofs and pillars break like the rest.
//
// x runs west to east, z north (-) to south (+). The floor is y 0.
import { mulberry32 } from '../../shared/rng.js';
import { CARS } from '../../shared/cars.js';
import { COL } from '../../shared/collision.js';

// (as far as the railings; flat: how much further the ground lies level)
export const MERIDIAN = { hx: 46.6, hz: 60, name: 'Meridian Hall', flat: 40 };
const { PI, SQRT1_2, hypot, atan2, max, min, abs, round, floor, ceil, sin, cos, sqrt } = Math;
const HX = 40, HZ = 32; // the house itself
const seen = { collide: false };
const pane = { pane: true, flags: COL.STATIC | COL.NOBULLET }; // glass: it holds a body and not a round (src/phys: a pane)
const wires = { flags: COL.STATIC | COL.NOBULLET };
const LOW = 3.6, MID = 5, HIGH = 7.2, TOP = 9.4; // m: the ceiling of the rooms, where the panelling of the concourse ends, the ceiling upstairs, the glass roof
export const UP = 3.9; // m: the floor of the second storey
export const DUCT = { W: 1.24, H: 1.5 };
const OZ = -3, OA = 16, OV = OA * Math.tan(PI / 8); // the show floor: its middle, from there to a side, and half a side
const BAY = 6.4; // m: from one of the glass hall's frames to the next

// the lifts: x, z, which way out, half the car
// the steel steps outside, west and east: x, where they begin, which way they go (z), where the door into the upper storey is, where they end on the roof
const STAIRS = [{ x: -41.15, z: -5, d: 1, door: 1.6, top: 8.1 }, { x: 41.15, z: 13.2, d: -1, door: 6.6, top: 0.1 }];
const LIFTS = [{ x: -18.5, z: -25.6, d: [1, 0], ry: PI / 2, r: 1.1 }, { x: 18.5, z: -25.6, d: [-1, 0], ry: -PI / 2, r: 1.1 }];

// letters as bars from corner to corner of a square: how wide each is, and [x, y, x, y] of its strokes
const GLYPHS = {
  M: [1, [0, 0, 0, 1], [1, 0, 1, 1], [0, 1, 0.5, 0.3], [0.5, 0.3, 1, 1]], E: [0.86, [0, 0, 0, 1], [0, 1, 1, 1], [0, 0.5, 0.8, 0.5], [0, 0, 1, 0]], I: [0, [0, 0, 0, 1]],
  R: [0.92, [0, 0, 0, 1], [0, 1, 0.92, 1], [0.96, 0.5, 0.96, 1], [0, 0.5, 0.92, 0.5], [0.42, 0.5, 1, 0]], D: [0.95, [0, 0, 0, 1], [0, 1, 0.66, 1], [0, 0, 0.66, 0], [0.66, 1, 1, 0.7], [1, 0.3, 1, 0.7], [0.66, 0, 1, 0.3]],
  A: [1.02, [0, 0, 0.5, 1], [0.5, 1, 1, 0], [0.2, 0.32, 0.8, 0.32]], N: [0.95, [0, 0, 0, 1], [0, 1, 1, 0], [1, 0, 1, 1]], O: [0.95, [0, 0, 0, 1], [1, 0, 1, 1], [0, 1, 1, 1], [0, 0, 1, 0]], T: [0.9, [0.5, 0, 0.5, 1], [0, 1, 1, 1]],
  S: [0.86, [0, 1, 1, 1], [0, 0.5, 0, 1], [0, 0.5, 1, 0.5], [1, 0, 1, 0.5], [0, 0, 1, 0]], H: [0.92, [0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]], W: [1.2, [0, 1, 0.25, 0], [0.25, 0, 0.5, 0.8], [0.5, 0.8, 0.75, 0], [0.75, 0, 1, 1]],
};

export function meridian({ B, lights, LEVEL }) {
  const rng = mulberry32(0x3e71d1), R = (a = 1, b = 0) => b + rng() * (a - b), pick = (l) => l[floor(rng() * l.length)];
  // (id: the lamp it is the light of. None: whatever shines right there gives the light itself, this only tells where it is)
  const lamp = (x, z, y, id = 0) => lights.push({ x, y: LEVEL + y, z, kind: 'lamp', fix: id });
  // a picture on a thin board, seen from both its sides
  const print = (s, x, y, z, w, h, d, name, o = {}) => s.box(x, y, z, w, h, d, 'hall_blue', { collide: false, print: name, ...o });
  // what is over (x, z) from y up: the ceiling, a girder, the underside of a floor. Whatever hangs there hangs from that
  const overAt = (x, z, y) => {
    const a = abs(x), n = abs(z - OZ), k = round(x / 3.2);
    if (a > HX || abs(z) > HZ) return y;
    const down = y < UP - 0.05; // (on the ground's storey)
    if (z > 17) return down && (z > 28.9 || a > 37.1) ? LOW : abs(x - k * 3.2) < 0.08 ? TOP - (k % 2 ? 0.28 : 0.52) : TOP - 0.17;
    if (a < 16.2 && n < 16.2 && a + n < 16.2 * Math.SQRT2) {
      if (down && ((a > 13.2 && n < 6.3) || (z < OZ - 13.2 && a < 6.3))) return LOW;
      if (y < 5.9 && abs(n - 5.4) < 0.26 && a < 14.4) return 5.88;
      if (y < 6.4 && abs(a - 5.4) < 0.26 && n < 14.4) return 6.38;
      return a < 5 && n < 5 ? HIGH + 1 : HIGH;
    }
    return z > 13 && a < 20 ? HIGH : down ? LOW : HIGH;
  };
  // a pipe from there up to it, with a plate where it is screwed on
  const drop = (x, y, z, r = 0.014, m = 'hall_dark') => {
    const top = overAt(x, z, y);
    if (top - y < 0.012) return;
    B.cyl(x, y - 0.01, z, r, top - y + 0.015, m, { sides: 6, collide: false });
    // (under a girder: a plate across its two lower bars)
    if (abs(top - 5.88) < 0.001 && z > OZ - 14) B.box(x, top - 0.01, z, 0.1, 0.035, 0.46, m, seen); else if (abs(top - 6.38) < 0.001) B.box(x, top - 0.01, z, 0.46, 0.035, 0.1, m, seen);
    if (top - y > 0.25) B.box(x, top - 0.025, z, 0.11, 0.025, 0.11, m, seen);
  };
  // (each lamp has a number of its own: shoot its lens out, and its light is gone from the room)
  let fixtures = 0, tankLamp = 0;
  const fix = () => ++fixtures;
  // a spotlight at (x, y, z) that throws its light at (tx, ty, tz): full within `full` degrees of that, gone at `ends`. fixture: true, it hangs there in
  // its fork; a number, its lens is told elsewhere; false, nothing is to be seen of it
  const spot = (x, y, z, tx, ty, tz, power, tint = [1, 0.9, 0.76], full = 14, ends = 26, fixture = true) => {
    const L = hypot(tx - x, ty - y, tz - z), way = [(tx - x) / L, (ty - y) / L, (tz - z) / L], id = typeof fixture === 'number' ? fixture : fix();
    lights.push({ x, y: LEVEL + y - 0.12, z, kind: 'spot', color: tint.map((c) => c * power), way, full: cos((full * PI) / 180), ends: cos((ends * PI) / 180), fix: id });
    if (fixture !== true) return id;
    const s = B.sub(x, z, atan2(way[0], way[2]), y), tilt = -Math.asin(way[1]);
    s.box(0, 0.02, -0.02, 0.14, 0.14, 0.26, 'hall_dark', { collide: false, rx: tilt });
    s.box(0, 0.04 - sin(tilt) * 0.14, cos(tilt) * 0.14 - 0.02, 0.1, 0.1, 0.02, 'hall_warm', { collide: false, rx: tilt, fix: id });
    for (const q of [-1, 1]) s.box(q * 0.082, 0.05, 0, 0.018, 0.15, 0.05, 'hall_dark', seen);
    s.box(0, 0.19, 0, 0.182, 0.02, 0.05, 'hall_dark', seen);
    drop(x, y + 0.205, z);
    return id;
  };
  // ...one that stands on the floor and throws its light up a wall: a black box with a lit slot, w wide, turned by ry
  const uplight = (x, z, ry, w, tx, ty, tz, power, tint, full, ends, m = 'hall_warm') => {
    const s = B.sub(x, z, ry), id = spot(x, 0.16, z, tx, ty, tz, power, tint, full, ends, fix());
    s.box(0, 0.02, 0, w, 0.09, 0.15, 'hall_dark', seen); s.box(0, 0.108, 0, w - 0.06, 0.012, 0.09, m, { collide: false, fix: id });
  };
  const side_ = (q) => (q < 0 ? -1 : 1), jets = []; // (which side; where water is thrown up: x, y, z, and how: src/game/reef.cpp)
  let seed = 400;
  const prop = (type, x, z, ry = 0) => B.prop(type, x, z, ry, { seed: seed++, ly: 0 });
  const slab = (x0, z0, x1, z1, y, h, mat, o = seen) => B.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, h, z1 - z0, mat, o);
  const cars = [];
  const car = (model, x, z, ry, paint, y = 0) => {
    cars.push({ model, x, y: LEVEL + y + 0.02, z, ry, paint });
    const b = B.sub(x, z, ry);
    for (const [w, y0, y1, z0, z1] of CARS[model]) b.solid(0, y + y0, (z0 + z1) / 2, w * 2, y1 - y0, z1 - z0, 'metal');
  };
  // what is left of a rect round a hole in it, and round several
  const around = ([x0, z0, x1, z1], [a, b, c, d]) => {
    [a, b, c, d] = [max(a, x0), max(b, z0), min(c, x1), min(d, z1)];
    if (c - a < 0.02 || d - b < 0.02) return [[x0, z0, x1, z1]];
    return [[x0, z0, x1, b], [x0, d, x1, z1], [x0, b, a, d], [c, b, x1, d]].filter(([p, q, r, s]) => r - p > 0.02 && s - q > 0.02);
  };
  const left = (rect, holes = []) => holes.reduce((l, h) => l.flatMap((q) => around(q, h)), [rect]);

  // ---------------------------------------------------------------- how it is built
  // panes in an opening w wide from y0 to y1 (its middle at x along s), with slim bars of dark metal between them
  const panes = (s, x, w, y0, y1, most = 1.7, bar = 0.06) => {
    const n = max(1, round(w / most));
    for (let i = 0; i < n; i++) {
      const a = x - w / 2 + (i * w) / n + (i ? bar / 2 : 0), b = x - w / 2 + ((i + 1) * w) / n - (i < n - 1 ? bar / 2 : 0);
      s.box((a + b) / 2, y0, 0, b - a, y1 - y0, 0.03, 'glass', pane);
      if (i) s.box(x - w / 2 + (i * w) / n, y0, 0, bar, y1 - y0, 0.09, 'hall_dark', seen);
    }
  };
  const GLASS = 'glass', VENT = 'vent', SHUTTER = 'shutter', DUCK = 'duck', ROLLED = 'rolled', LEAF = 'leaf', LEAF2 = 'leaf2'; // (a shutter that is down, that stopped half way, that is up; a steel door that stands open to the one side or the other)
  // a wall from (x0, z0) to (x1, z1), with ways through it: [m along, width, sill, top, what is in it]. o: left / right: what it is faced with on either
  // side (left: south of a wall that runs east, west of one that runs south), h, t, y: what it stands on
  const wall = (x0, z0, x1, z1, ways = [], o = {}) => {
    const L = hypot(x1 - x0, z1 - z0), h = o.h || LOW, t = o.t || 0.3, mat = o.mat || 'hall_white', s = B.sub((x0 + x1) / 2, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0), o.y || 0);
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
      if (m === null) continue;
      if (m) face(side, 0, h, 0.02, m);
      if (m === 'hall_panel') face(side, 0, 0.16, 0.05, 'hall_dark');
      else face(side, 0, 0.14, 0.04, 'hall_dark');
    }
    for (const [at, w, y0, y1, kind] of ways) {
      const vent = kind === VENT;
      const x = at - L / 2, f = (a, y, ww, hh, d, m) => s.box(x + a, y, 0, ww, hh, d, m, seen), m = vent ? 'duct' : 'hall_dark', k = vent ? 0.09 : 0.13;
      // (a finger's breadth into the way, or its inner side and the wall's own would lie in one another)
      const lap = 0.012;
      for (const q of [-1, 1]) f(q * (w / 2 + k / 2 - lap), y0, k, y1 - y0, t + 0.12, m);
      f(0, y1 - lap, w + k * 2 - lap * 2, k, t + 0.12, m);
      if (y0 > 0) f(0, y0 - 0.06, w + k * 2, 0.072, t + 0.3, m);
      if (kind === GLASS) panes(s, x, w - lap * 2, y0 + (y0 > 0 ? lap : 0.02), y1 - lap);
      // (a roller shutter: slats of sheet metal, a bar along its foot, yellow and black either side)
      if (kind === SHUTTER || kind === DUCK || kind === ROLLED) {
        const foot = kind === SHUTTER ? 0.03 : kind === DUCK ? 1.36 : y1 - y0 - 0.34;
        s.box(x, y0 + foot, 0, w - lap * 2, y1 - y0 - foot - lap, 0.06, 'tin');
        f(0, y0 + foot - 0.02, w - 0.1, 0.12, 0.1, 'hall_dark');
        for (const e of [-1, 1]) f(0, y1 - 0.02, w + 0.3, 0.42, t + 0.36, 'tin');
        for (const q of [-1, 1]) for (const e of [-1, 1]) s.box(x + q * (w / 2 + 0.24), y0, e * (t / 2 + 0.03), 0.16, y1 - y0, 0.05, 'hazard', seen);
      }
      // (a door of steel, back against the wall outside)
      if (kind === LEAF || kind === LEAF2) {
        const e = kind === LEAF ? 1 : -1, d = s.sub(x + w / 2, e * (t / 2 + 0.05), e * -1.25);
        d.box(w / 2 - 0.02, y0 + 0.02, 0, w - 0.06, y1 - y0 - 0.05, 0.05, 'hall_dark'); d.box(w - 0.2, y0 + 1.02, e * 0.05, 0.16, 0.03, 0.05, 'steel', seen); d.box(w / 2, y0 + 1, e * 0.03, w - 0.3, 0.16, 0.02, 'hazard', seen);
      }
      // (the grille, off its hinges, against the wall beside it)
      if (vent) for (const q of [-1, 1]) {
        const g = s.sub(x + q * (w / 2 + 0.75), q * (t / 2 + 0.05));
        g.box(0, 0.02, 0, 1.1, 1.1, 0.04, 'duct', seen);
        for (let i = 0; i < 6; i++) g.box(0, 0.14 + i * 0.16, q * 0.03, 0.96, 0.05, 0.03, 'dark', seen);
      }
    }
  };
  // a wall of glass from (x0, z0) to (x1, z1), standing on y: a post of white steel every `bay` metres (every other one the stouter), and between them
  // rows [y0, y1, what of] with a rail over each
  const glazed = (x0, z0, x1, z1, bay, rows, o = {}) => {
    const L = hypot(x1 - x0, z1 - z0), n = round(L / bay), s = B.sub((x0 + x1) / 2, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0), o.y || 0), top = rows.at(-1)[1], at = (i) => -L / 2 + (i * L) / n;
    const wide = (i) => (o.stout && i % 2 === 0 ? 0.2 : 0.1);
    for (let i = 0; i <= n - (o.short || 0); i++) s.box(at(i), 0, 0, wide(i), top, wide(i) + 0.08, 'hall_steel');
    for (let i = 0; i < n; i++) {
      const a = at(i) + wide(i) / 2, b = at(i + 1) - wide(i + 1) / 2, c = (a + b) / 2, w = b - a;
      rows.forEach(([lo, hi, m], k) => {
        if (k < 2 && o.doors?.includes(i)) return; // (a way through)
        const foot = lo + (k ? 0.04 : 0), head = hi - 0.04;
        if (m === GLASS) s.box(c, foot, 0, w, head - foot, 0.04, 'glass', pane); else s.box(c, foot, 0, w, head - foot, 0.12, m);
        s.box(c, head, 0, w, 0.08, 0.12, 'hall_steel', seen);
      });
    }
  };
  // glass that lies flat, on bars: a grid of nx by nz panes over (x0, z0, x1, z1), its bars from y up; the panes on top of them
  const panel = (x0, z0, x1, z1, y, nx, nz, d = 0.16, bar = 0.07) => {
    const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let i = 0; i <= nx; i++) B.box(x0 + i * dx, y, (z0 + z1) / 2, bar, d, z1 - z0 + bar, 'hall_steel');
    for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) B.box(x0 + (i + 0.5) * dx, y + 0.02, z0 + j * dz, dx - bar, d - 0.04, bar * 0.8, 'hall_steel', seen);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) B.box(x0 + (i + 0.5) * dx, y + d, z0 + (j + 0.5) * dz, dx - 0.03, 0.04, dz - 0.03, 'glass', pane);
  };
  // a skylight over a hole in a roof that lies at y: a kerb round it, the glass on that
  const skylight = ([x0, z0, x1, z1], y, nx, nz, kerb = 0.42) => {
    const k = 0.14;
    for (const z of [z0 - k / 2, z1 + k / 2]) B.box((x0 + x1) / 2, y + 0.3, z, x1 - x0 + k * 2, kerb, k, 'hall_white');
    for (const x of [x0 - k / 2, x1 + k / 2]) B.box(x, y + 0.3, (z0 + z1) / 2, k, kerb, z1 - z0, 'hall_white');
    panel(x0, z0, x1, z1, y + 0.3 + kerb, nx, nz);
  };
  // what is over a room: panels of light in a grid. holes: where a stair comes up through it, or a skylight lets the sky in
  const over = (x0, z0, x1, z1, h, step = 5, o = {}) => {
    const holes = o.holes || [];
    for (const q of left([x0, z0, x1, z1], holes)) slab(...q, h, 0.3, 'hall_ceil', {});
    B.roofSpan((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, h, 0.3);
    const nx = max(1, round((x1 - x0) / step)), nz = max(1, round((z1 - z0) / step));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + ((i + 0.5) * (x1 - x0)) / nx, z = z0 + ((j + 0.5) * (z1 - z0)) / nz;
      if (o.none?.(x, z) || holes.some(([a, b, c, d]) => x > a - 1.1 && x < c + 1.1 && z > b - 0.5 && z < d + 0.5)) continue;
      B.box(x, h - 0.05, z, 1.8, 0.06, 0.6, o.lamp || 'hall_lamp', seen);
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
        const L = hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, N = round(L / 0.02);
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
      // (a caged lamp on its ceiling)
      if (x1 - x0 + z1 - z0 > 3) {
        const x = (x0 + x1) / 2, z = (z0 + z1) / 2, id = fix(), ax = x1 - x0 > z1 - z0;
        B.box(x, DUCT.H - 0.02, z, ax ? 0.44 : 0.2, 0.02, ax ? 0.2 : 0.44, 'hall_dark', seen); B.box(x, DUCT.H - 0.075, z, ax ? 0.34 : 0.11, 0.055, ax ? 0.11 : 0.34, 'hall_warm', { collide: false, fix: id });
        for (const q of [-0.13, 0, 0.13]) B.box(x + (ax ? q : 0), DUCT.H - 0.085, z + (ax ? 0 : q), ax ? 0.012 : 0.14, 0.066, ax ? 0.14 : 0.012, 'hall_dark', seen);
        lamp(x, z, DUCT.H - 0.14, id);
      }
    }
  };

  // ---------------------------------------------------------------- what is underfoot
  slab(-41, -33, 41, 33, -0.3, 0.312, 'concrete', {});
  slab(-HX, 13, HX, HZ, 0, 0.024, 'hall_tile');
  slab(-16, -19, 16, 13, 0, 0.02, 'hall_gloss');
  slab(-20, -6, -16, 0, 0, 0.024, 'hall_gloss');
  slab(16, -6, 20, 0, 0, 0.024, 'hall_gloss');
  slab(-HX, -12, -20, 6, 0, 0.024, 'hall_parquet');
  slab(-HX, 6, -20, 17, 0, 0.026, 'hall_green');
  slab(20, 4, HX, 17, 0, 0.026, 'hall_grey');
  slab(-20, -24, 20, -19, 0, 0.024, 'hall_lino');
  slab(-HX, -HZ, -20, -12, 0, 0.024, 'hall_floor');
  slab(20, -HZ, HX, 4, 0, 0.02, 'hall_floor');
  slab(-20, -HZ, 20, -24, 0, 0.02, 'hall_floor');

  // ---------------------------------------------------------------- the walls
  const T = 0.5, F = HIGH - UP;
  const V = (at) => [at, DUCT.W, 0, DUCT.H, VENT], door = (at, w = 2.4, y = 2.5) => [at, w, 0, y];
  const window_ = (at, w = 2.6) => [at, w, 0.95, 2.75, GLASS];
  // the outer ones: two storeys of them, with windows in the upper one, shutters where goods come in, and steel doors into the yards
  wall(-HX, -HZ, HX, -HZ, [[-7, ROLLED], [0, SHUTTER], [7, ROLLED]].map(([x, k]) => [x + HX, 4.6, 0, 3.2, k]).concat([[-30.4 + HX, 1.5, 0, 2.3, LEAF2], [24.4 + HX, 1.5, 0, 2.3, LEAF2]]), { h: UP, t: T, left: 'hall_block' });
  wall(-HX, -HZ, HX, -HZ, [-37, -29.2, -17, 17.3, 25.4, 30.4, 35.4].map((x) => window_(x + HX, x === -29.2 ? 3.4 : 2.6)), { h: F, t: T, y: UP });
  wall(-HX, -HZ, -HX, 17, [[-22.6 + HZ, 1.5, 0, 2.3, LEAF], [11.2 + HZ, 1.5, 0, 2.3, LEAF]], { h: UP, t: T });
  wall(HX, -HZ, HX, 17, [[-12, SHUTTER], [-5, DUCK], [1, SHUTTER]].map(([z, k]) => [z + HZ, 4.4, 0, 3.2, k]).concat([[-24.6 + HZ, 1.5, 0, 2.3, LEAF2], [15.2 + HZ, 1.5, 0, 2.3, LEAF2]]), { h: UP, t: T });
  wall(-HX, -HZ, -HX, 17, [-26.4, -19.6, -2.4, 7.2, 10.6, 14].map((z) => window_(z + HZ, z > 6 ? 2.8 : 2.4)).concat([[STAIRS[0].door + HZ, 1.3, 0, 2.2]]), { h: F, t: T, y: UP });
  wall(HX, -HZ, HX, 17, [-26.4, -19.6, -1.4, 9.4, 14.2].map((z) => window_(z + HZ, 2.4)).concat([[STAIRS[1].door + HZ, 1.3, 0, 2.2]]), { h: F, t: T, y: UP });
  // west: the stores, the gallery, the cloakroom
  wall(-20, -HZ, -20, 17, [door(10.5, 2.6), door(29, 2.8), V(34), V(43)], {});
  wall(-HX, -12, -20, -12, [door(4, 2.2), door(15, 2.2)], { left: 'hall_rose' });
  wall(-HX, 6, -20, 6, [door(4), [13, 3.2, 1.05, 2.4, GLASS]], { right: 'hall_rose', left: 'hall_panel' });
  wall(-HX, 17, -20, 17, [door(10, 3.4, 2.8), [16.4, 2.6, 1.05, 2.5, GLASS]], { h: UP, left: 'hall_panel', right: 'hall_panel' });
  // east: the plant room, the loading bay, the offices
  wall(20, -HZ, 20, 17, [door(10.5, 2.6), V(18), door(29, 2.8), V(43)], {});
  wall(20, -18, HX, -18, [door(5, 2.2), door(16, 2.2)], { left: 'hall_block', right: 'hall_block' });
  wall(20, 4, HX, 4, [door(16), door(4, 1.7), [10, 3, 1.05, 2.4, GLASS]], { right: 'hall_block' });
  wall(20, 17, HX, 17, [door(10, 3.4, 2.8), [3.6, 2.6, 1.05, 2.5, GLASS]], { h: UP, left: 'hall_panel' });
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
  const look = (at, w = 2.6) => [at, w, 1, 2.6, GLASS];
  const W2 = { 0: [door(OV, 3.4, 2.7), look(OV - 4.4), look(OV + 4.4)], 2: [door(OV, 3.4, 2.7)], 4: [look(OV - 4), look(OV), look(OV + 4)], 6: [door(OV, 3.4, 2.7)] };
  // (each slanting side washed with a colour of its own from below)
  const WASH = { 1: [1, 0.55, 0.16], 3: [0.16, 0.5, 1], 5: [0.75, 0.12, 0.95], 7: [0.1, 0.8, 0.95] };
  P.forEach(([x, z], k) => {
    const [x1, z1] = P[(k + 1) % 8];
    wall(x, z, x1, z1, W[k] || [], { h: UP, t: 0.4, mat: 'hall_white' });
    wall(x, z, x1, z1, W2[k] || [], { h: F, t: 0.4, mat: 'hall_white', y: UP });
    B.cyl(x, 0, z, 0.42, HIGH, 'hall_dark', { sides: 12 });
    const s = B.sub((x + x1) / 2, (z + z1) / 2, atan2(-(z1 - z), x1 - x));
    // a band of colour under the roof with a thread of light over and under it, and between the doors three banners
    if (!W2[k]) {
      s.box(0, 5.2, 0.23, OV * 2 - 0.5, 0.9, 0.05, 'hall_blue', seen);
      for (const y of [5.17, 6.1]) s.box(0, y, 0.25, OV * 2 - 0.5, 0.025, 0.04, 'hall_run', seen);
      for (const a of [-5.4, -1.95, 1.95, 5.4]) uplight(s.wx(a, 0.65), s.wz(a, 0.65), s.ry, 0.34, s.wx(a, 0.25), 6.6, s.wz(a, 0.25), 34, WASH[k], 20, 46, k === 1 ? 'hall_warm' : k === 5 ? 'hall_violet' : 'hall_edge');
    }
    if (!W[k]) for (const [a, name] of [[-3.9, 'b_show'], [0, { 1: 'b_ostra', 3: 'b_tarn', 5: 'b_vespera', 7: 'b_korrin' }[k]], [3.9, 'b_night']]) {
      s.box(a, 0.92, 0.215, 1.96, 3.98, 0.03, 'hall_dark', seen);
      print(s, a, 1, 0.245, 1.85, 3.76, 0.03, name);
      spot(s.wx(a, 2.6), 6, s.wz(a, 2.6), s.wx(a, 0), 2.4, s.wz(a, 0), 34, [1, 0.95, 0.86], 16, 30);
      if (!a) s.box(0, 6.22, 2.6, 9.6, 0.05, 0.05, 'hall_dark', seen);
    }
  });
  // the two short ways from it, west and east
  for (const s of [-1, 1]) for (const z of [-6, 0]) wall(min(s * 16.1, s * 20), z, max(s * 16.1, s * 20), z, [], { left: 'hall_teal', right: 'hall_teal' });
  // (what lies between it and the rooms, where the ducts run: a roof over that as well)
  for (const s of [-1, 1]) for (const [z0, z1] of [[-19, -6], [0, 13]]) slab(min(s * 16.2, s * 20), z0, max(s * 16.2, s * 20), z1, HIGH, 0.3, 'hall_ceil', {});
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

  // ---------------------------------------------------------------- ceilings, and the skylights in them
  const STAIR = [-32.1, -31.75, -26.4, -30.1]; // (the well of the stair in the stores)
  over(-HX, -HZ, -20, -12, LOW, 5, { holes: [STAIR], none: (x, z) => x > -33.5 && x < -25 && z < -29 }); over(20, -HZ, HX, -18, LOW, 5, { lamp: 'tube' });
  over(-20, -HZ, 20, -24, LOW, 5, { lamp: 'tube' }); over(-20, -24, 20, -19, LOW);
  over(-HX, -12, -20, 6, LOW, 7); over(20, -18, HX, 4, LOW, 5, { lamp: 'tube' });
  over(-HX, 6, -20, 17, LOW); over(20, 4, HX, 17, LOW);
  over(-20, -6, -16, 0, LOW); over(16, -6, 20, 0, LOW);
  const SKY = {
    west: [[-31.8, 8.4, -27.8, 11.6], [-32, -6.8, -28, -2.8], [-32, -21.6, -28, -17.6]],
    east: [[28, 7.6, 32, 11.6], [27.6, -9.8, 31.6, -7], [27.6, -25.6, 31.6, -21.6]],
    north: [[-6.4, -27.9, 6.4, -25.3]],
    show: [-5, OZ - 5, 5, OZ + 5],
  };
  over(-20, 13, 20, 17, HIGH, 6.4, { none: (x) => abs(x) > 7 });
  over(-HX, -HZ, -20, 17, HIGH, 6, { holes: SKY.west }); over(20, -HZ, HX, 17, HIGH, 6, { holes: SKY.east }); over(-20, -HZ, 20, -19, HIGH, 6, { holes: SKY.north });
  for (const q of [...SKY.west, ...SKY.east]) skylight(q, HIGH, 2, q[3] - q[1] > 3 ? 2 : 1);
  skylight(SKY.north[0], HIGH, 4, 1);
  for (const s of [-1, 1]) over(min(s * 16, s * 20), -6, max(s * 16, s * 20), 0, HIGH);
  for (const q of left([-16.2, -19.2, 16.2, 13.2], [SKY.show])) slab(...q, HIGH, 0.3, 'hall_black', {});
  skylight(SKY.show, HIGH, 4, 4, 0.7);
  B.roofSpan(0, OZ, 16, 16, HIGH, 0.3);
  // over the show floor: girders, with lamps hung from them, and a ring of light over the stage
  const girder = (x0, z0, x1, z1, y) => {
    const L = hypot(x1 - x0, z1 - z0), s = B.sub((x0 + x1) / 2, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0), y);
    for (const [dy, dz] of [[0, -0.2], [0, 0.2], [0.42, -0.2], [0.42, 0.2]]) s.box(0, dy, dz, L, 0.06, 0.06, 'metal', seen);
    for (let a = -L / 2 + 0.4, k = 0; a < L / 2 - 0.2; a += 0.8, k++) for (const dz of [-0.2, 0.2]) s.box(a, -0.02, dz, 0.9, 0.04, 0.04, 'metal', { collide: false, rz: k % 2 ? 0.48 : -0.48 });
    s.box(0, 0.07, 0, L - 1, 0.03, 0.06, 'hall_run', seen);
    for (let a = -L / 2 + 0.6; a < L / 2; a += 2.3) s.box(a, 0.03, 0, 0.05, 0.045, 0.42, 'metal', seen);
    for (const a of [-12.6, -7.4, 7.4, 12.6]) for (const q of [-0.2, 0.2]) { const X = s.wx(a, q), Z = s.wz(a, q); B.cyl(X, y + 0.46, Z, 0.013, HIGH - y - 0.45, 'steel', { sides: 6, collide: false }); }
  };
  for (const s of [-1, 1]) (girder(-14.4, OZ + s * 5.4, 14.4, OZ + s * 5.4, 5.9), girder(s * 5.4, OZ - 14.4, s * 5.4, OZ + 14.4, 6.4));
  for (let k = 0; k < 24; k++) {
    // (a rim of black metal with its light under it, and eight ropes up to the bars of the skylight)
    const a = (k / 24) * PI * 2, X = sin(a) * 3.54, Z = OZ + cos(a) * 3.54;
    B.box(X, 5.1, Z, 0.95, 0.12, 0.2, 'hall_lamp', { collide: false, ry: a });
    B.box(X, 5.2, Z, 0.97, 0.12, 0.3, 'hall_dark', { collide: false, ry: a });
    for (const q of [-1, 1]) B.box(X + sin(a) * q * 0.135, 5.06, Z + cos(a) * q * 0.135, 0.97, 0.16, 0.03, 'hall_dark', { collide: false, ry: a });
  }
  for (const [x, z] of [[0, 3.54], [0, -3.54], [3.54, 0], [-3.54, 0], [2.5, 2.5], [2.5, -2.5], [-2.5, 2.5], [-2.5, -2.5]]) B.cyl(x, 5.3, OZ + z, 0.011, HIGH + 1.02 - 5.3, 'steel', { sides: 6, collide: false });
  // what the show is run with (src/game/show.cpp turns it and lights it): eight lamps that swing in their forks, their feet screwed under the girders;
  // loudspeakers in a bow at the girders' ends; four pots by the stage's rim that throw sparks
  const heads = [], speakers = [], pots = [];
  for (const s of [-1, 1]) {
    const z = OZ + s * 5.4;
    for (const x of [-8.6, -3.3, 3.3, 8.6]) {
      const id = fix();
      B.box(x, 5.75, z, 0.3, 0.15, 0.46, 'hall_dark', seen); for (const q of [-1, 1]) B.box(x + q * 0.1, 5.88, z, 0.05, 0.03, 0.46, 'hall_steel', seen);
      B.cyl(x, 5.735, z, 0.11, 0.016, 'hall_edge', { sides: 14, collide: false, fix: id });
      heads.push([x, 5.735, z, id]);
    }
    for (const x of [-11.4, 11.4]) {
      const e = side_(-x), id = fix();
      B.box(x, 5.8, z, 0.7, 0.08, 0.5, 'hall_dark', seen);
      for (let k = 0, y = 5.8, X = x; k < 5; k++) { const t = 0.05 + k * 0.09; y -= 0.245; X -= e * 0.245 * sin(t) * 0.8; B.box(X, y, z, 0.44, 0.235, 0.72, 'hall_dark', { collide: false, rz: e * -t }); B.box(X + e * 0.222 * cos(t), y + 0.02 - 0.222 * sin(t), z, 0.012, 0.19, 0.66, 'rubber', { collide: false, rz: e * -t }); if (!k) B.box(X + e * 0.235, y + 0.1, z, 0.01, 0.02, 0.1, 'hall_edge', { collide: false, fix: id }); }
      speakers.push([x, 5.1, z]);
    }
  }
  for (const a of [0.25, 0.75, 1.25, 1.75]) { const X = sin(a * PI) * 4.86, Z = OZ + cos(a * PI) * 4.86; B.box(X, 0, Z, 0.3, 0.24, 0.3, 'hall_dark', { ry: a * PI }); B.cyl(X, 0.24, Z, 0.07, 0.05, 'hall_steel', { sides: 10, collide: false }); pots.push([X, 0.3, Z]); }
  // six round lamps over the floor between the girders, each on its rod
  for (const [x, z] of [[-9, -12], [9, -12], [-9, 6], [9, 6], [0, 9], [0, -15]]) {
    const id = fix(), y = 5.6;
    B.cyl(x, y, z, 0.62, 0.2, 'hall_dark', { sides: 20, collide: false }); B.cyl(x, y - 0.012, z, 0.56, 0.02, 'hall_lamp', { sides: 20, collide: false, fix: id }); B.cyl(x, y + 0.2, z, 0.16, 0.12, 'hall_dark', { sides: 10, collide: false });
    drop(x, y + 0.31, z, 0.02); lamp(x, z, y - 0.2, id);
  }
  glassHall();
  upstairs();
  roof();
  outside();

  // ---------------------------------------------------------------- the show floor
  B.cyl(0, 0, OZ, 11.6, 0.028, 'hall_navy', { sides: 40, collide: false });
  B.cyl(0, 0, OZ, 7.4, 0.036, 'hall_tile', { sides: 40, collide: false });
  // the stage, and what stands on it
  B.cyl(0, 0, OZ, 4.4, 0.34, 'hall_dark', { sides: 36 });
  B.cyl(0, 0.34, OZ, 4.1, 0.02, 'hall_white', { sides: 36, collide: false });
  B.cyl(0, 0.36, OZ, 3.5, 0.012, 'hall_gloss', { sides: 36, collide: false });
  car('coupe', 0, OZ, 0.7, 'red', 0.36);
  site(0, OZ, 'A', 0.374, 2.72, 0.66);
  for (let k = 0; k < 36; k++) {
    // (light under the stage's rim, and where the carpet ends)
    const a = (k / 36) * PI * 2;
    B.box(sin(a) * 4.41, 0.24, OZ + cos(a) * 4.41, 0.77, 0.03, 0.03, 'hall_ring', { collide: false, ry: a });
    B.box(sin(a) * 7.42, 0.01, OZ + cos(a) * 7.42, 1.3, 0.036, 0.04, 'hall_ring', { collide: false, ry: a });
  }
  for (const s of [-1, 1]) for (const q of [-2.1, 2.1]) (spot(s * 5.4, 6.12, OZ + q, s * 0.8, 0.9, OZ + q * 0.4, 32, [1, 0.96, 0.9], 15, 28), spot(q, 5.62, OZ + s * 5.4, q * 0.4, 0.9, OZ + s * 0.8, 32, [1, 0.96, 0.9], 15, 28));
  // the big screens behind it and before it
  const screen = (x, z, ry, ww, name, back = name) => {
    const s = B.sub(x, z, ry), w = ww - 0.14, h = w / 2.03;
    s.box(0, 0, 0, ww, 3.3, 0.36, 'hall_dark');
    for (const [q, n] of [[1, name], [-1, back]]) (print(s, 0, 3.22 - h, q * 0.187, w, h, 0.02, n), s.box(0, 0.3, q * 0.187, w, 0.03, 0.02, 'hall_edge', seen));
  };
  screen(0, OZ - 8.4, 0, 5, 's_show', 's_gt');
  screen(-0.2, OZ + 8.8, 0, 4.4, 's_show', 's_tarn');
  screen(-8.8, OZ + 0.6, PI / 2 + 0.2, 4, 's_ev', 's_gt');
  screen(8.8, OZ - 0.6, PI / 2 + 0.2, 4, 's_tarn', 's_ev');
  // four stands on the slanting sides, each with a car, a lit edge and what it is on a post at the corner; the light on it from before it, either side, behind
  for (const [sx, sz, model, paint, make] of [[-1, -1, 'charger_ev', 'white', 'korrin'], [1, -1, 'coupe', 'black', 'ostra'], [1, 1, 'pickup', 'green', 'tarn'], [-1, 1, 'coupe', 'blue', 'vespera']]) {
    const x = sx * 13 * SQRT1_2, z = OZ + sz * 13 * SQRT1_2, ry = atan2(sx, sz), s = B.sub(x, z, ry);
    s.box(0, 0, 0, 6.8, 0.2, 3.6, 'hall_white');
    s.box(0, 0.06, 0, 6.88, 0.07, 3.68, 'hall_glow', seen);
    s.box(0, 0.2, 0, 6.4, 0.012, 3.2, 'hall_gloss', seen);
    s.box(2.95, 0.2, -1.45, 0.05, 1.2, 0.05, 'hall_dark', seen);
    s.box(2.95, 0.72, -1.48, 0.56, 1.06, 0.03, 'hall_dark', { collide: false, rx: 0.12 });
    print(s, 2.95, 0.74, -1.505, 0.5, 1, 0.012, `n_${make}`, { rx: 0.12 });
    s.box(0, 6.3, -3.4, 6.4, 0.05, 0.05, 'hall_dark', seen);
    for (const [a, b, y, p] of [[-2.6, -3.4, 6.08, 78], [2.6, -3.4, 6.08, 78], [0, 1.7, 6.3, 60], [0, -3.4, 6.08, 52]]) spot(s.wx(a, b), y, s.wz(a, b), s.wx(a * 0.35, 0), 0.8, s.wz(a * 0.35, 0), p, [1, 0.95, 0.88], 15, 28);
    car(model, x, z, ry + PI / 2 + (sx * sz > 0 ? 0.14 : -0.14), paint, 0.2);
  }
  const low = (x, z, ww, d, h = 1.12, m = 'hall_white') => (B.box(x, 0, z, ww, h, d, m), B.box(x, h, z, ww + 0.1, 0.07, d + 0.1, 'hall_dark', seen), B.box(x, 0, z, ww + 0.04, 0.12, d + 0.04, 'hall_dark', seen), B.box(x, h - 0.05, z, ww + 0.05, 0.03, d + 0.05, 'hall_edge', seen));
  low(-5.6, OZ + 6, 2.2, 0.6); low(5.8, OZ - 6.2, 2.2, 0.6); low(-12.6, -7.6, 0.6, 2); low(12.8, 1.4, 0.6, 1.8);
  low(-3.6, -14.8, 0.6, 2.2); low(5, 8.6, 0.6, 2);
  prop('reception_desk', 6.6, OZ + 5.8, -0.7);
  prop('reception_desk', -6.8, OZ - 6.4, 2.4);
  prop('sofa', -12.6, 0.4, PI / 2); prop('sofa', 3.6, -16.6, 0.1);

  // ---------------------------------------------------------------- the concourse
  // two banks of escalators up to the gallery along the glass. What is here is what they run in: the steps themselves, and how they go, are the game's
  // (src/phys/belts.h, the same way they take: level, a bow, up at thirty degrees, a bow, level)
  const belts = [];
  const PATH = (() => {
    const F = 0.5, Rb = 1, t = PI / 6, rise = UP, run = (rise - 2 * Rb * (1 - cos(t))) / sin(t), len = 2 * F + 2 * Rb * sin(t) + run * cos(t);
    const high = (x) => { const e = len - F - x; return x <= F ? 0 : e <= 0 ? rise : x < F + Rb * sin(t) ? Rb - sqrt(Rb * Rb - (x - F) ** 2) : e < Rb * sin(t) ? rise - Rb + sqrt(Rb * Rb - e * e) : Rb * (1 - cos(t)) + ((x - F - Rb * sin(t)) * sin(t)) / cos(t); };
    const at = [0, F, F + 0.17, F + 0.34, F + 0.5], up = at.map((x) => len - x).reverse(), a = at[4], b = up[0];
    return { len, high, xs: [...at, a + (b - a) / 3, a + ((b - a) * 2) / 3, ...up] };
  })();
  const escalators = (x) => {
    const FLOOR = 0.06, z0 = 29.25 - PATH.len, s = B.sub(x, z0, 0), { len, high, xs } = PATH;
    // a strip that follows the steps, `lo` to `hi` over them
    const strip = (q, w, lo, hi, mat, o = {}) => {
      const lean = (k) => (k < 0 || k + 1 >= xs.length ? 0 : atan2(high(xs[k + 1]) - high(xs[k]), xs[k + 1] - xs[k]));
      for (let k = 0; k + 1 < xs.length; k++) {
        const [a, b] = [xs[k], xs[k + 1]], [ya, yb] = [high(a), high(b)], L = hypot(b - a, yb - ya), t = lean(k), m = (lo + hi) / 2, h = hi - lo;
        // (over a bend the outer edge has further to go: that much longer at either end)
        const more = 2 * max(abs(lo), abs(hi)) * Math.tan(max(abs(t - lean(k - 1)), abs(lean(k + 1) - t)) / 2);
        s.box(q, FLOOR + (ya + yb) / 2 + m * cos(t) - h / 2, (a + b) / 2 - m * sin(t), w, h, L + more + 0.004, mat, { collide: false, rx: -t, ...o });
      }
    };
    // the body: closed down to the floor, nothing to see through under it
    const N = 12, D = 7.94 / N;
    for (let k = 0; k < N; k++) for (const q of [-1, 1]) { const top = FLOOR + high(k * D) - 0.24; if (top > 0.04) s.box(q * 0.99, 0, (k + 0.5) * D, 1.98, top, D, 'hall_panel'); else s.box(q * 0.99, 0, (k + 0.5) * D, 1.98, 0.03, D, 'hall_dark'); }
    // its sides: a skirt of brushed steel, a panel of black glass on that with light along its foot, the rail
    for (const q of [-1.96, -0.12, 0.12, 1.96]) {
      const outer = abs(q) > 1, e = q < 0 ? 1 : -1, c = outer ? e : -e; // (which side of it the steps are)
      strip(q, 0.16, -0.62, 0.12, 'hall_steel');
      strip(q, 0.05, 0.12, 0.86, 'hall_night');
      strip(q + c * 0.04, 0.03, 0.12, 0.145, 'hall_edge');
      strip(q, 0.1, 0.86, 0.9, 'hall_steel'); strip(q, 0.088, 0.9, 0.95, 'rubber');
      if (outer) strip(q + (q < 0 ? -0.09 : 0.09), 0.03, -0.2, -0.17, 'hall_run');
      // the ends of it, where the rail turns back under itself
      for (const [z, y, d] of [[0, 0, -1], [len, UP, 1]]) {
        const r = 0.44, cy = FLOOR + y + 0.905 - r, zc = z + d * 0.42;
        s.box(q, FLOOR + y - 0.05, z + d * 0.21, 0.16, 0.17, 0.44, 'hall_steel', seen); s.box(q, FLOOR + y + 0.12, z + d * 0.2, 0.05, 0.74, 0.42, 'hall_night', seen);
        s.box(q, FLOOR + y + 0.86, z + d * 0.21, 0.1, 0.04, 0.44, 'hall_steel', seen); s.box(q, FLOOR + y + 0.9, z + d * 0.21, 0.088, 0.05, 0.44, 'rubber', seen);
        s.cyl(q, cy - 0.025, zc, r - 0.03, 0.05, 'hall_night', { sides: 22, rz: PI / 2, collide: false });
        for (let k = 0; k < 9; k++) { const a = ((k + 0.5) / 9) * PI, L = (PI * (r + 0.02)) / 9 + 0.012; s.box(q, cy + cos(a) * (r + 0.02) - L / 2, zc + d * sin(a) * (r + 0.02), 0.088, L, 0.05, 'rubber', { collide: false, rx: d * (a - PI / 2) }); }
        s.box(q, FLOOR + y - 0.05, zc + d * 0.1, 0.12, 0.24, 0.5, 'hall_steel', seen);
        s.solid(q, y, z + d * 0.44, 0.14, 1, 0.88, 'steel');
      }
      for (let k = 0; k < N; k++) s.solid(q, 0, (k + 0.5) * (len / N), 0.14, FLOOR + high((k + 0.5) * (len / N)) + 0.95, len / N, 'steel');
    }
    strip(0, 0.2, 0.06, 0.1, 'hall_steel');
    // plates of ribbed steel before either end, and the yellow comb the steps go in under
    for (const q of [-1.04, 1.04]) {
      for (const [z, y, d] of [[0, 0.02, -1], [len, UP + 0.012, 1]]) {
        const top = (y > 1 ? UP : 0) + FLOOR + 0.008;
        s.box(q, y, z + d * 0.42, 1.62, top - y, 0.84, 'belt_step'); s.box(q, top - 0.004, z + d * 0.86, 1.62, 0.006, 0.05, 'belt_yellow', seen);
        s.box(q, top - 0.02, z + d * 0.0, 1.58, 0.024, 0.09, 'belt_yellow', seen);
        for (let k = 0; k < 16; k++) s.box(q - 0.74 + k * 0.0985, top - 0.024, z - d * 0.06, 0.03, 0.02, 0.05, 'belt_yellow', seen);
      }
      belts.push({ x: x + q, y: LEVEL + FLOOR, z: z0, ry: 0, wide: 1.6, rise: UP });
    }
    // (the edge of the gallery between them)
    s.box(0, UP - 0.3, 7.98, 4.08, 0.28, 0.06, 'hall_steel', seen);
  };
  for (const x of [-14, 14]) escalators(x);
  // beds of green, as black stone bows round the stairs' feet
  const bed = (x, z, ww, d, ry = 0) => {
    const s = B.sub(x, z, ry);
    s.box(0, 0, 0, ww, 0.62, d, 'hall_dark');
    s.box(0, 0.62, 0, ww - 0.24, 0.04, d - 0.24, 'dirt', seen);
    for (let a = 0.45 - ww / 2; a < ww / 2 - 0.3; a += 0.62) leafy(s, a, 0.58, R(0.12, -0.12), 0.8, R(0.85, 0.5));
    for (const q of [-1, 1]) s.box(0, 0.6, q * (d / 2 - 0.06), ww - 0.1, 0.025, 0.03, 'hall_edge', seen);
  };
  bed(-18.7, 21.4, 4.4, 1.1, 0.5); bed(-9.4, 21.4, 4, 1.1, -0.5); bed(9.4, 21.4, 4, 1.1, 0.5); bed(18.7, 21.4, 4.4, 1.1, -0.5);
  // the ticket desk, in the way of whoever looks in from the doors
  low(0, 20.6, 5.4, 0.9, 1.1, 'hall_panel');
  for (const x of [-3.2, 0, 3.2]) spot(x, TOP - (x ? 0.52 : 0.76), 24.5, x * 0.42, 1.1, 20.6, 74, [1, 0.88, 0.7], 13, 26);
  print(B, 0, 1.28, 13.262, 2.3, 1.45, 0.03, 's_plan'); B.box(0, 1.22, 13.245, 2.42, 1.57, 0.03, 'hall_dark', seen);
  aquarium();
  // the ends of it: seats, machines, a kiosk each
  screen(-22.6, 24.4, PI / 2 - 0.15, 3.6, 's_ostra', 's_show'); screen(22.6, 24.4, PI / 2 + 0.15, 3.6, 's_show', 's_ev');
  low(-30.6, 26.6, 3.4, 0.7, 1.12, 'hall_panel'); low(30.6, 26.6, 3.4, 0.7, 1.12, 'hall_panel');
  low(-24, 19.6, 0.7, 2.2, 1.12, 'hall_panel'); low(24, 19.8, 0.7, 2.2, 1.12, 'hall_panel');
  prop('waiting_chairs', -37.4, 21, PI / 2); prop('waiting_chairs', -37.4, 23.4, PI / 2); prop('waiting_chairs', 37.4, 21, -PI / 2); prop('waiting_chairs', 37.4, 23.4, -PI / 2);
  prop('vending_machine', -38.9, 28.6, PI / 2); prop('vending_machine', -38.9, 29.7, PI / 2); prop('vending_machine', 38.9, 28.6, -PI / 2);
  prop('sofa', -32.8, 30.6, PI); prop('sofa', 32.8, 30.6, PI); prop('trash_bin', -21.4, 18.2); prop('trash_bin', 21.4, 18.2); prop('trash_bin', 7.6, 14.2);
  prop('sofa', -9.6, 16.2, 0.3); prop('sofa', 9.6, 16.2, -0.3);

  // ---------------------------------------------------------------- A: the gallery
  const ART = [['p_road', 1.5, 0.99], ['p_coppa', 0.8, 1.21], ['p_lines', 1.5, 0.99], ['p_discs', 1.1, 0.88], ['p_moon', 0.8, 1.21], ['p_hills', 1.7, 0.81], ['p_sketch', 1.2, 0.84], ['p_grid', 1.7, 0.79], ['p_wheel', 1.7, 0.79]];
  let artAt = 0;
  // bent plates stood in one another on a plinth, and a ball of steel on a rod
  const plinth = (x, z, m) => {
    B.box(x, 0, z, 0.95, 1.08, 0.95, 'hall_white');
    B.box(x, 0, z, 1, 0.1, 1, 'hall_dark', seen);
    B.box(x, 1.08, z, 0.6, 0.03, 0.6, 'hall_black', seen);
    for (let k = 0; k < 5; k++) B.box(x, 1.11, z, 0.52 - k * 0.07, 0.16 + k * 0.13, 0.025, m, { collide: false, ry: k * 0.62 + x });
    B.cyl(x, 1.11, z, 0.012, 0.86, 'steel', { sides: 8, collide: false }); B.cyl(x, 1.9, z, 0.07, 0.14, 'chrome', { sides: 14, collide: false });
    spot(x + 0.5, LOW - 0.12, z + 0.9, x, 1.2, z, 16, [1, 0.9, 0.74], 16, 32);
  };
  plinth(-33.4, -6.8, 'hall_teal'); plinth(-26.6, -1.4, 'hall_red'); plinth(-33.6, -0.6, 'hall_white'); plinth(-26.4, -7.2, 'hall_red');
  const part = (x, z, ww, d) => {
    B.box(x, 0, z, ww, 2.8, d, 'hall_white');
    B.box(x, 0, z, ww + 0.04, 0.12, d + 0.04, 'hall_dark', seen);
    for (const s of [-1, 1]) {
      const alongX = ww > d, L = max(ww, d), k = max(1, floor(L / 1.9));
      for (let i = 0; i < k; i++) {
        const a = ((i + 0.5) / k - 0.5) * L;
        picture(alongX ? x + a : x + s * (ww / 2), 1.6, alongX ? z + s * (d / 2) : z + a, alongX, s);
      }
    }
  };
  // a picture in its black frame with a white mount, on a wall that faces s along z (alongX) or along x, and a little light of its own from the ceiling
  function picture(x, y, z, alongX, s) {
    const f = (o, a, b, d, m, name) => B.box(alongX ? x : x + s * o, y - b / 2, alongX ? z + s * o : z, alongX ? a : d, b, alongX ? d : a, m, name ? { collide: false, print: name } : seen);
    const [name, w, t] = ART[artAt++ % ART.length], d = 1.25;
    f(0.025, w + 0.24, t + 0.24, 0.05, 'hall_dark'); f(0.054, w + 0.19, t + 0.19, 0.012, 'hall_white'); f(0.066, w, t, 0.014, 'hall_white', name);
    spot(alongX ? x : x + s * d, LOW - 0.1, alongX ? z + s * d : z, x, y, z, 15, [1, 0.9, 0.74], 17, 31);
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
  prop('armchair', -38.6, 14.6, PI / 2); prop('table', -37.4, 13.4, 0); prop('vending_machine', -39, 8.4, PI / 2); prop('trash_bin', -22, 15.8);

  // ---------------------------------------------------------------- B: the loading bay
  // (its far corner: a container and what stands on pallets between it and the doors)
  site(33.4, -13.6, 'B');
  prop('shipping_container', 29.2, -8.4, PI / 2 + 0.05);
  car('pickup', 25, -13.4, 0.5, 'white');
  for (const [x, z, a] of [[36.6, -8.2, 0.1], [36.7, -7, 0.2], [26.6, -3.8, 0.2], [22, 2.6, 0.1], [23.2, 2.7, 0.2], [38.6, -16.6, 0.1], [29.6, -16.9, 0.1]]) prop('crate', x, z, a);
  prop('military_crate', 31.4, -2.2, 0); prop('military_crate', 37.8, -2.2, 0.2); prop('pallet', 38, 2.6, 0.1); prop('barrel', 21.2, -16.6); prop('barrel', 21.9, -17); prop('jersey_barrier', 24.4, -0.4, 0.1);
  low(32.6, 1.2, 2.6, 0.5, 1.2, 'hall_block');
  B.box(22.8, 0, -7.6, 0.3, 2.8, 2.6, 'hall_block');
  // the plant room, and on its wall the main switch of the whole house
  { const s = B.sub(39.84, -22.6, -PI / 2, 0); s.box(0, 0.75, 0.13, 1.3, 1.5, 0.26, 'hall_grey'); for (const q of [-0.32, 0.32]) (s.box(q, 0.8, 0.265, 0.6, 1.4, 0.015, 'hall_steel', seen), s.box(q + (q < 0 ? 0.2 : -0.2), 1.42, 0.285, 0.03, 0.16, 0.03, 'dark', seen)); s.box(0, 2.27, 0.16, 1.3, 0.05, 0.36, 'hazard', seen); print(s, -0.32, 1.72, 0.276, 0.3, 0.3, 0.012, 'd_volt'); s.box(0.95, 1.05, 0.05, 0.34, 0.62, 0.1, 'hall_dark', seen); s.box(0.95, 1.32, 0.13, 0.09, 0.3, 0.07, 'hall_red', seen); for (const e of [-0.4, 0.4]) s.cyl(e, 2.25, 0.12, 0.05, LOW - 2.25, 'hall_dark', { sides: 8, collide: false }); }
  prop('power_transformer', 37, -28.6, 0); prop('generator', 30.4, -30, 0.1); prop('generator', 27.4, -30, 0);
  for (const [x, z] of [[33.4, -22.6], [32.2, -22.4], [24, -29.6]]) prop('crate', x, z, R(0.3));
  B.box(29, 0, -24.4, 0.4, LOW, 5, 'hall_block'); low(24.6, -24.6, 2.6, 0.5, 1.2, 'hall_block'); low(36.6, -21.4, 0.5, 2.6, 1.2, 'hall_block');
  for (const [z, r, m] of [[-31, 0.16, 'hall_red'], [-30.5, 0.12, 'steel'], [-30.14, 0.08, 'metal']]) { B.cyl(30, 2.9 - 9.5, z, r, 19, m, { rz: PI / 2, collide: false }); for (let x = 21.6; x < 39.5; x += 3.6) { B.box(x, 2.9 - r - 0.03, z, 0.05, r * 2 + 0.06, r * 2 + 0.06, 'hall_dark', seen); drop(x, 2.9 + r, z); } }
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

  // the ground a site is painted on: a square in yellow, its corners open, and its letter in the middle as large as a man lies
  // (A, where a car stands on it: the letter smaller, before the car and behind it)
  function site(x, z, name, y = 0.024, at = 0, k = 1) {
    for (const ry of at ? [0, PI] : [0]) {
      const s = B.sub(x, z, ry, y), bar = (a, b, w, d, r = 0) => s.box(a * k, 0, at + b * k, w * k, 0.014, d * k, 'hazard', { collide: false, ry: r });
      if (name === 'A') bar(-0.42, 0, 0.26, 2.15, -0.375), bar(0.42, 0, 0.26, 2.15, 0.375), bar(0, 0.36, 0.9, 0.24);
      else { bar(-0.55, 0, 0.26, 2); for (const q of [-0.87, 0, 0.87]) bar(-0.05, q, 0.95, 0.26); for (const q of [-0.44, 0.44]) bar(0.5, q, 0.26, 0.72); }
    }
    if (!at) for (const a of [-1, 1]) for (const e of [-1, 1]) {
      B.box(x + a * 1.75, y, z + e * 2.6, 1.7, 0.014, 0.14, 'hazard', seen);
      B.box(x + a * 2.6, y, z + e * 1.75, 0.14, 0.014, 1.7, 'hazard', seen);
    }
  }

  // ---------------------------------------------------------------- the glass hall: the concourse's front, ends and roof
  function glassHall() {
    const EDGE = 0.36;
    // the front, and the two ends over a wall as high as the gallery
    glazed(-HX, HZ, HX, HZ, BAY / 2, [[0, 0.3, 'hall_dark'], [0.3, 3.5, GLASS], [3.5, 3.94, 'hall_dark'], [3.94, 6.6, GLASS], [6.6, TOP - EDGE, GLASS]], { stout: true, doors: [8, 12, 16] });
    for (const s of [-1, 1]) {
      wall(s * HX, 17, s * HX, HZ, [], { h: 3.6, t: T, ...(s < 0 ? { right: 'hall_panel' } : { left: 'hall_panel' }) });
      glazed(s * HX, 17, s * HX, HZ, 3, [[0, 0.34, 'hall_dark'], [0.34, 3, GLASS], [3, TOP - EDGE - 3.6, GLASS]], { y: 3.6, short: 1 });
      B.box(s * HX, TOP - EDGE, (17 + HZ) / 2, 0.26, EDGE, HZ - 17 + 0.26, 'hall_steel');
    }
    // what carries the glass over the rooms behind it: a girder from pillar to pillar, a strip of panes on that
    B.box(0, HIGH - 0.45, 17, 39.6, 0.45, 0.3, 'hall_steel');
    for (const x of [-12.8, -BAY, BAY, 12.8]) (B.cyl(x, 0, 17, 0.24, HIGH - 0.45, 'hall_steel', { sides: 16 }), B.cyl(x, 0, 17, 0.34, 0.16, 'hall_dark', { sides: 16, collide: false }));
    glazed(-HX, 17, HX, 17, BAY / 2, [[0, 0.36, 'hall_white'], [0.36, TOP - EDGE - HIGH, GLASS]], { y: HIGH });
    for (const z of [17, HZ]) B.box(0, TOP - EDGE, z, 2 * HX + 0.26, EDGE, 0.26, 'hall_steel');
    // the roof: a frame every bay, a lighter one between, bars across, and panes laid on all of it
    const xs = [];
    for (let k = -12; k <= 12; k++) xs.push(k * (BAY / 2));
    for (const [i, x] of xs.entries()) { const main = i % 2 === 0; B.box(x, TOP - (main ? 0.52 : 0.28), (17 + HZ) / 2, main ? 0.2 : 0.09, main ? 0.52 : 0.28, HZ - 17 - 0.26, 'hall_steel'); }
    const edges = [-HX + 0.13, ...xs, HX - 0.13], zs = Array.from({ length: 7 }, (_, k) => 17 + k * 2.5);
    for (let i = 0; i + 1 < edges.length; i++) {
      const half = (k) => (k === 0 || k === edges.length - 1 ? 0 : (k - 1) % 2 === 0 ? 0.1 : 0.045), a = edges[i] + half(i), b = edges[i + 1] - half(i + 1);
      for (const z of zs.slice(1, -1)) B.box((a + b) / 2, TOP - 0.17, z, b - a, 0.17, 0.07, 'hall_steel');
      for (let j = 0; j < 6; j++) B.box((edges[i] + edges[i + 1]) / 2, TOP, zs[j] + 1.25, edges[i + 1] - edges[i] - 0.03, 0.04, 2.47, 'glass', pane);
    }
    // two long lines of light down the length of it, hung from the frames, and the banners between them
    for (let k = -6; k < 6; k++) for (const z of [20.4, 26.6]) {
      const x = (k + 0.5) * BAY;
      B.box(x, 7.62, z, BAY, 0.1, 0.2, 'hall_dark', seen); B.box(x, 7.6, z, BAY - 0.5, 0.025, 0.15, 'hall_lamp', seen);
      for (const e of [x, x + BAY / 2]) drop(e, 7.72, z, 0.012);
      if (k % 2 === 0) lamp(x, z, 7.2);
    }
    for (const [x, name] of [[-32, 'b_ostra'], [-19.2, 'b_korrin'], [-BAY, 'b_show'], [BAY, 'b_vespera'], [19.2, 'b_night'], [32, 'b_tarn']]) {
      B.box(x, 8.7, 23.4, 1.9, 0.06, 0.06, 'hall_dark', seen); drop(x, 8.76, 23.4, 0.02);
      print(B, x, 5.08, 23.4, 1.78, 3.62, 0.03, name);
      for (const q of [-1, 1]) spot(x, 8.62, 23.4 + q * 2.9, x, 6.6, 23.4, 30, [1, 0.95, 0.86], 17, 34);
    }
    // the pillars of its two ends
    for (const x of [-32, -25.6, 25.6, 32]) (B.cyl(x, 0, 24.6, 0.42, TOP - 0.52, 'hall_white', { sides: 18 }), B.cyl(x, 0, 24.6, 0.54, 0.3, 'hall_dark', { sides: 18, collide: false }), B.cyl(x, 2.4, 24.6, 0.435, 0.05, 'hall_ring', { sides: 18, collide: false }), B.cyl(x, 6.2, 24.6, 0.435, 0.05, 'hall_ring', { sides: 18, collide: false }));
    // light in the floor, from the doors to the desk and on round the tank; and small lamps under the gallery
    for (const s of [-1, 1]) {
      slab(s * 3.3 - 0.03, 19.6, s * 3.3 + 0.03, 31.4, 0.012, 0.018, 'hall_run');
      B.box(s * 5.35, 0.012, 18.9, 4.3, 0.018, 0.06, 'hall_run', { collide: false, ry: s * -0.33 });
    }
    const under = (x, z, tx, tz) => { const id = spot(x, LOW, z, tx, 0, tz, 13, [1, 0.8, 0.56], 30, 60, fix()); B.box(x, LOW - 0.03, z, 0.42, 0.03, 0.42, 'hall_dark', seen); B.box(x, LOW - 0.04, z, 0.34, 0.03, 0.34, 'hall_warm', { collide: false, fix: id }); };
    for (let k = -6; k < 6; k++) under((k + 0.5) * BAY, 30.4, (k + 0.5) * BAY, 30.6);
    for (const s of [-1, 1]) for (const z of [19.4, 22.4, 25.4]) under(s * 38.4, z, s * 38.6, z);
    // and up the wood of the long wall
    for (const s of [-1, 1]) for (const [x, z] of [[9, 14.4], [12, 15.3], [15, 16.2], [18, 17.1]]) uplight(s * x, z + 0.46, s * 0.3, 0.3, s * x, 5, z - 0.35, 20, [1, 0.7, 0.4], 22, 48);
    for (const s of [-1, 1]) for (const x of [22.5, 26, 34, 37]) uplight(s * x, 17.74, 0, 0.3, s * x, 3.6, 17.1, 15, [1, 0.7, 0.4], 22, 48);
    // the doors: two leaves in a frame of black, under a roof of their own outside
    for (const x of [-12.8, 0, 12.8]) {
      B.box(x, 3.02, HZ, 3, 0.14, 0.2, 'hall_dark', seen);
      for (const q of [-1.48, 1.48]) B.box(x + q, 0.02, HZ, 0.09, 3, 0.14, 'hall_dark', seen);
      // (glass over them, and the leaves slid back before the panes either side)
      B.box(x, 3.18, HZ, 2.86, 0.3, 0.04, 'glass', pane);
      B.box(x, 3.06, HZ + 0.13, 6.2, 0.12, 0.09, 'hall_dark', seen);
      for (const q of [-1, 1]) {
        const c = x + q * 2.28;
        B.box(c, 0.06, HZ + 0.15, 1.3, 2.96, 0.035, 'glass', pane);
        for (const e of [-0.67, 0.67]) B.box(c + e, 0.03, HZ + 0.15, 0.05, 3.04, 0.05, 'hall_dark', seen); B.box(c, 0.03, HZ + 0.15, 1.34, 0.07, 0.05, 'hall_dark', seen);
        B.box(c - q * 0.5, 0.8, HZ + 0.2, 0.03, 0.9, 0.03, 'steel', seen);
      }
      slab(x - 1.5, 30.2, x + 1.5, 31.8, 0.02, 0.014, 'rubber'); slab(x - 1.5, 32.4, x + 1.5, 34.2, 0.02, 0.014, 'rubber');
    }
  }

  // ---------------------------------------------------------------- the aquarium
  // (what is in it - water, fish, weed that moves - is the game's: src/game/reef.cpp, told where it stands by `tank`. Its front and back are of a glass
  // that stops a round, up to a point)
  function aquarium() {
    const z = 16.9, X = 5.9, z0 = z - 0.8, z1 = z + 0.8, y0 = 0.55, y1 = 4.95;
    B.box(0, 0, z, X * 2 + 0.5, 0.5, 2, 'hall_dark');
    B.box(0, 0.5, z, X * 2 + 0.3, 0.05, 1.8, 'steel', seen);
    for (const q of [-1, 1]) (B.box(0, 0.42, z + q * 1.01, X * 2 + 0.4, 0.03, 0.03, 'hall_run', seen), B.box(0, 0, z + q * 1.005, X * 2 + 0.52, 0.1, 0.03, 'rubber', seen));
    for (const s of [-1, 1]) (B.box(s * (X + 0.12), 0.5, z, 0.26, y1 - 0.5, 1.8, 'hall_dark'), B.box(s * (X + 0.27), 0.5, z, 0.02, y1 - 0.5, 1.5, 'hall_steel', seen));
    // its lid, with lamps under it that shine down into the water, and what it says to either side
    B.box(0, y1, z, X * 2 + 0.5, 0.72, 2, 'hall_dark');
    // (one lamp, all of it: it goes out when the water has gone, src/phys/flood.cpp)
    tankLamp = fix();
    for (const q of [-0.5, 0, 0.5]) for (const x of [-3.9, 0, 3.9]) B.box(x, y1 - 0.03, z + q, 3.3, 0.03, 0.12, 'tank_lamp', { collide: false, fix: tankLamp });
    for (const q of [-1, 1]) {
      const s = B.sub(0, z + q * 1.012, q > 0 ? 0 : PI);
      print(s, 0, y1 + 0.05, 0.01, 4.3, 0.614, 0.02, 'g_tickets');
      for (const e of [-1, 1]) print(s, e * 4.15, y1 + 0.05, 0.01, 1.24, 0.62, 0.02, 'l_reef');
      s.box(0, y1 + 0.7, 0, X * 2 + 0.4, 0.03, 0.03, 'hall_run', seen); s.box(0, y1 - 0.01, 0, X * 2 + 0.4, 0.03, 0.03, 'hall_edge', seen);
    }
    for (const s of [-1, 1]) print(B.sub(s * (X + 0.29), z, (s * PI) / 2), 0, 1.25, 0.005, 1.4, 0.7, 0.02, 'l_fish');
    for (const q of [z0, z1]) for (let k = 0; k < 3; k++) B.box((k - 1) * (X * 2 / 3), y0, q, X * 2 / 3 - 0.01, y1 - y0, 0.07, 'tank_glass', { pane: true });
    // sand, rocks that climb out of it, and what grows on them
    slab(-X, z0 + 0.04, X, z1 - 0.04, y0, 0.2, 'tank_sand', {});
    const coral = ['coral_pink', 'coral_gold', 'coral_violet', 'coral_white', 'coral_teal'];
    for (const [x, n, h] of [[-4.6, 9, 1.7], [-0.9, 12, 2.3], [3.4, 11, 1.9], [5.2, 5, 0.9], [-2.9, 4, 0.6], [1.5, 5, 0.7]]) for (let k = 0; k < n; k++) {
      const u = k / n, a = R(PI), r = (1 - u) * 1.05, s = R(0.62, 0.34) * (1.15 - 0.5 * u), px = x + sin(a * 5) * r, pz = z + cos(a * 3) * 0.28 * (1 - u * 0.5), py = y0 + 0.05 + u * h;
      B.box(px, py, pz, s * R(1.5, 0.9), s * R(1, 0.7), min(1.1, s * R(1.3, 0.8)), 'stone_rough', { collide: false, ry: a, rx: R(0.5, -0.5), rz: R(0.5, -0.5) });
      const m = pick(coral), cx = px + R(0.4, -0.4), cz = z + R(0.5, -0.5), top = py + s * 0.6;
      if (k % 3 === 0) for (let i = 0; i < 7; i++) B.cyl(cx + R(0.16, -0.16), top, cz + R(0.12, -0.12), R(0.035, 0.018), R(0.5, 0.2), m, { sides: 6, collide: false, rx: R(0.5, -0.5), rz: R(0.5, -0.5) });
      else if (k % 3 === 1) for (let i = 0; i < 5; i++) B.box(cx + R(0.1, -0.1), top + i * 0.05, cz, R(0.42, 0.2), 0.03, R(0.36, 0.2), m, { collide: false, ry: R(PI), rx: R(0.25, -0.25), rz: R(0.25, -0.25) });
      else B.cyl(cx, top - 0.05, cz, R(0.2, 0.1), R(0.2, 0.1), m, { sides: 9, collide: false, rx: R(0.4, -0.4), rz: R(0.4, -0.4) });
    }
    // the light it throws on the floor either side
    for (const q of [-1, 1]) for (const x of [-4.4, -1.5, 1.5, 4.4]) lights.push({ x, y: LEVEL + 3, z: z + q * 0.9, kind: 'spot', color: [2.6, 13, 19], way: [0, -0.62, q * 0.785], full: cos(0.6), ends: cos(1.25), fix: tankLamp });
  }

  // ---------------------------------------------------------------- the second storey
  function upstairs() {
    const w2 = (x0, z0, x1, z1, ways, o = {}) => wall(x0, z0, x1, z1, ways, { h: F, y: UP, ...o });
    const fl = (x0, z0, x1, z1, m) => slab(x0, z0, x1, z1, UP - 0.005, 0.02, m);
    const pr = (type, x, z, ry = 0) => B.prop(type, x, z, ry, { seed: seed++, ly: UP });
    const lo = (x, z, ww, d, h = 1.1, m = 'hall_white') => (B.box(x, UP, z, ww, h, d, m), B.box(x, UP + h, z, ww + 0.1, 0.07, d + 0.1, 'hall_dark', seen));
    // a rail to look over, and to get down behind
    const rail = (x0, z0, x1, z1, h = 1.02) => {
      const ax = abs(x1 - x0) > abs(z1 - z0), L = ax ? abs(x1 - x0) : abs(z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      B.box(x, UP - 0.34, z, ax ? L : 0.12, h + 0.34, ax ? 0.12 : L, 'hall_white');
      B.box(x, UP + h, z, ax ? L : 0.2, 0.06, ax ? 0.2 : L, 'hall_brown', seen);
      B.box(x, UP - 0.34, z, ax ? L : 0.15, 0.16, ax ? 0.15 : L, 'hall_blue', seen);
      B.box(x, UP - 0.37, z, ax ? L : 0.1, 0.03, ax ? 0.1 : L, 'hall_run', seen);
    };
    // floors
    fl(-HX, 4, -20, 17, 'hall_green'); fl(-HX, -12, -20, 4, 'hall_parquet');
    for (const q of left([-HX, -HZ, -20, -12], [STAIR])) fl(...q, 'hall_lino');
    fl(-20, -HZ, 20, -19, 'hall_grey'); fl(20, -HZ, HX, -14, 'hall_lino'); fl(20, -14, HX, 4, 'hall_grey'); fl(20, 4, HX, 17, 'hall_parquet');
    for (const s of [-1, 1]) fl(min(s * 16, s * 20), -6, max(s * 16, s * 20), 0, 'hall_grey');
    // walls: the two wings and the hall between them
    for (const s of [-1, 1]) {
      const X = s * 20;
      w2(X, -19, X, 17, [door(16, 3.4, 2.7)]);
      w2(X, -HZ, X, -19, [door(2.6, 2.6)]);
      for (const z of [-6, 0]) w2(min(s * 16.1, X), z, max(s * 16.1, X), z, []);
    }
    w2(-20, -19, -OV, -19, []); w2(OV, -19, 20, -19, []);
    w2(-HX, 17, -20, 17, [door(1.7, 2.2), look(6.6, 3), look(11, 3), look(15.4, 3)], { right: 'hall_panel' });
    w2(20, 17, HX, 17, [look(4.6, 3), look(9, 3), look(13.4, 3), door(18.3, 2.2)], { right: 'hall_panel' });
    w2(-HX, -12, -20, -12, [door(4.4), door(15.4)], { mat: 'hall_block' });
    w2(-HX, 4, -20, 4, [door(16), look(8, 3), door(3, 2)], { left: 'hall_panel', right: 'hall_rose' });
    w2(20, -14, HX, -14, [door(5), door(16)], { mat: 'hall_block' });
    w2(20, 4, HX, 4, [door(4), look(11, 3), door(17, 2)], { left: 'hall_panel', right: 'hall_teal' });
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
    // the gallery along the concourse's glass, and on round its ends to the wings: on pillars that have the whole of it to carry
    slab(-39.75, 28.9, 39.75, 31.9, LOW, UP - LOW, 'hall_ceil', {});
    fl(-39.75, 28.9, 39.75, 31.88, 'hall_tile');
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
    // the lifts at the dock: a car on both floors
    for (const l of LIFTS) for (const y of [0, UP]) {
      const s = B.sub(l.x, l.z, l.ry, y);
      s.solid(0, 0, -l.r - 0.06, l.r * 2 + 0.24, 3, 0.12, 'metal');
      for (const q of [-1, 1]) (s.solid(q * (l.r + 0.06), 0, 0, 0.12, 3, l.r * 2, 'metal'), s.solid(q * (l.r - 0.12), 0, l.r + 0.08, 0.26, 2.4, 0.14, 'metal'));
      if (y) s.box(0, 3, 0, l.r * 2 + 0.24, F - 3, l.r * 2 + 0.24, 'hall_dark', seen);
    }

    // over the cloakroom, a cafe
    lo(-30.6, 13.6, 4.6, 0.7, 1.1, 'hall_panel');
    for (const [x, z] of [[-35.4, 8.2], [-30.4, 7.6], [-25, 9.4], [-23.4, 14]]) (pr('table', x, z, R(1)), pr('armchair', x + 1.3, z + 0.2, -PI / 2), pr('armchair', x - 1.3, z, PI / 2));
    pr('vending_machine', -33.6, 16.2, PI); pr('vending_machine', -32.5, 16.2, PI); pr('trash_bin', -21, 6); pr('sofa', -39, 9, PI / 2);
    lo(-27.4, 10.8, 0.5, 2.6);
    // over the gallery, the press room
    for (const x of [-36.4, -33, -29.6]) for (const z of [-8.6, -5.4]) (pr('office_desk', x, z, 0), pr('office_chair', x + 0.2, z + 0.9, PI));
    lo(-24, -2.6, 0.5, 3.4); lo(-31, 0.6, 4.4, 0.5); lo(-37.4, -1.4, 0.5, 2.4);
    B.box(-24.4, UP, -8.6, 0.3, 2.7, 3.4, 'hall_white'); B.box(-34.6, UP, 1.6, 0.3, 2.7, 3, 'hall_white');
    screenUp(-39.4, -6.6, PI / 2, 's_press');
    // over the stores: more of them
    for (const [x, z] of [[-36.6, -22], [-31.6, -24], [-26.6, -17.4]]) pr('shelf', x, z, PI / 2);
    for (const [x, z] of [[-34, -17], [-33, -17.2], [-23, -27], [-23.2, -25.8], [-38.6, -14], [-29, -26.4]]) pr('crate', x, z, R(0.4));
    lo(-24, -20.6, 3, 0.5); lo(-36, -27.4, 0.5, 2.6); pr('military_crate', -29.4, -15, 0.2);
    // the hall at the head of the lifts
    lo(-10, -26, 0.5, 3.2); lo(10, -26, 0.5, 3.2); lo(0, -28.6, 5, 0.5); lo(-4.4, -21.6, 2.6, 0.5); lo(4.4, -21.6, 2.6, 0.5);
    for (const [x, a] of [[-13.4, 0.2], [13.4, -0.2]]) screenUp(x, -22.6, a + PI / 2, 's_times', 's_plan');
    pr('sofa', -11, -31, 0); pr('sofa', 11, -31, 0); pr('reception_desk', 0, -24.6, 0); pr('trash_bin', -14.4, -31.2); pr('vending_machine', 14, -31.3, 0); pr('vending_machine', 15.1, -31.3, 0);
    // over the plant room and the loading bay: the control room and its store
    for (const [x, z] of [[24, -29.6], [25.2, -29.8], [38.6, -30.6], [31, -16.4], [36.8, -17]]) pr('crate', x, z, R(0.4));
    for (const x of [28, 32.9]) pr('locker', x, -31.2, 0);
    lo(27, -23, 0.5, 4); lo(34, -24.6, 4, 0.5); lo(37, -20, 0.5, 2.4); pr('generator', 31.4, -27.6, 0.1);
    for (const x of [26, 29.4, 32.8]) (pr('office_desk', x, -10.6, 0), pr('office_chair', x + 0.2, -9.7, PI));
    B.box(30.6, UP, -5.6, 3.6, 2.7, 0.3, 'hall_white'); B.box(35.6, UP, -8, 0.3, 2.7, 3.6, 'hall_white');
    lo(24.4, -3.4, 0.5, 3.4); lo(30, 0.4, 4, 0.5); lo(37.4, -1.6, 0.5, 2.6); pr('filing_cabinet', 39, -11, -PI / 2); pr('filing_cabinet', 39, -10.2, -PI / 2);
    screenUp(39.4, -5, PI / 2, 's_times');
    // over the offices, a lounge
    for (const [x, z] of [[25, 8.4], [31, 8], [36.4, 9]]) (pr('sofa', x, z, 0), pr('table', x, z + 1.7, 0));
    lo(28.2, 12.8, 0.5, 2.8); lo(33.8, 13.4, 3.4, 0.5, 1.1, 'hall_panel'); pr('bookshelf', 39.3, 11.6, -PI / 2); pr('trash_bin', 21, 16);
    dress();
    exits();
  }
  // what makes rooms of them: pillars, pictures, plants, the pipes under the ceiling, rugs, signs over the ways
  function dress() {
    let artAt2 = 0;
    const pillar = (x, z) => (B.cyl(x, UP, z, 0.27, F, 'hall_white', { sides: 14 }), B.cyl(x, UP, z, 0.34, 0.22, 'hall_dark', { sides: 14, collide: false }), B.cyl(x, UP + F - 0.3, z, 0.36, 0.3, 'hall_dark', { sides: 14, collide: false }), B.cyl(x, UP + F - 0.34, z, 0.29, 0.04, 'hall_warm', { sides: 14, collide: false }));
    for (const [x, z] of [[-34, 11], [-26.6, 12.6], [-33.4, -10.6], [-27, -1.2], [-34, -18.4], [26, 11.4], [34, 8.2], [27, -2], [34, -3.4], [26, -18.4], [33.6, -20.4], [-15, -28.6], [15, -28.6]]) pillar(x, z);
    // a picture in its frame on a wall: at (x, z), looking the way (nx, nz)
    const picture2 = (x, z, nx, nz) => {
      const s = B.sub(x, z, atan2(nx, nz)), l = [['p_road', 1.7, 1.12], ['p_hills', 1.9, 0.9], ['p_lines', 1.7, 1.12], ['p_grid', 1.9, 0.88], ['p_sketch', 1.5, 1.05], ['p_wheel', 1.9, 0.88], ['p_discs', 1.35, 1.08]], [name, pw, ph] = l[(artAt2++ * 3) % l.length], b = UP + 1.72 - ph / 2;
      s.box(0, b - 0.11, 0.025, pw + 0.22, ph + 0.22, 0.05, 'hall_dark', seen); s.box(0, b - 0.085, 0.055, pw + 0.17, ph + 0.17, 0.012, 'hall_white', seen); print(s, 0, b, 0.068, pw, ph, 0.014, name);
      for (const q of [-0.2, 0.2]) s.box(q, b + ph + 0.165, 0.055, 0.02, 0.02, 0.13, 'hall_dark', seen);
      s.box(0, b + ph + 0.16, 0.13, 0.62, 0.035, 0.05, 'hall_dark', seen); s.box(0, b + ph + 0.148, 0.13, 0.56, 0.012, 0.035, 'hall_warm', seen);
    };
    for (const z of [-29.4, -23, -16, -10.4]) picture2(-39.74, z, 1, 0);
    for (const z of [-29.4, -23, -16, 1.8]) picture2(39.74, z, -1, 0);
    for (const x of [-12, -3.5, 3.5, 12.2]) picture2(x, -31.74, 0, 1);
    for (const s of [-1, 1]) for (const z of [-15.6, -9, 7.6, 12.4]) picture2(s * 20.16, z, s, 0);
    // plants in their boxes
    const plant = (x, z, w = 1.2) => {
      B.box(x, UP, z, w, 0.5, 0.5, 'hall_dark');
      for (let a = 0.3 - w / 2; a < w / 2 - 0.1; a += 0.42) leafy(B, x + a, UP + 0.46, z, 0.62, R(0.95, 0.6), 6);
    };
    for (const [x, z] of [[-36.2, 3.4], [-21, 3.4], [21, 3.4], [21, -13.2], [-21.2, 16.4], [38.6, 16.4], [-12, -19.8], [12, -19.8], [-31, 31.3], [31, 31.3], [-9.6, 31.3], [9.6, 31.3], [-17.6, -31.3], [17.4, -31.3]]) plant(x, z);
    // the air for the rooms, under the ceiling, and its grilles
    const pipe = (x0, z0, x1, z1, y = HIGH) => {
      const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0;
      B.box((x0 + x1) / 2, y - 0.52, (z0 + z1) / 2, ax ? L : 0.7, 0.42, ax ? 0.7 : L, 'duct', seen);
      for (let a = 1.2; a < L; a += 2.4) {
        const x = ax ? x0 + a : x0, z = ax ? z0 : z0 + a;
        B.box(x, y - 0.54, z, ax ? 0.06 : 0.76, 0.545, ax ? 0.76 : 0.06, 'metal', seen);
        B.box(x + (ax ? 0.9 : 0), y - 0.55, z + (ax ? 0 : 0.9), 0.5, 0.03, 0.5, 'hall_dark', seen);
      }
    };
    pipe(-23.4, -31, -23.4, 16); pipe(23.4, -31, 23.4, 16); pipe(-39, -14.4, -21, -14.4); pipe(21, -16.4, 39, -16.4); pipe(-16, -29.4, 16, -29.4);
    // rugs under what one sits on
    for (const [x, z, w, d, m] of [[-33, 10.8, 9, 5, 'hall_red'], [-33, -7, 10, 5.4, 'hall_blue'], [31, 9.4, 14, 4, 'hall_blue'], [29.4, -10, 9.4, 3.4, 'hall_teal'], [0, -24, 7.4, 4, 'hall_red'], [-11, -30.4, 3.4, 2.2, 'hall_teal'], [11, -30.4, 3.4, 2.2, 'hall_teal']])
      (B.box(x, UP + 0.014, z, w, 0.012, d, 'hall_dark', seen), B.box(x, UP + 0.018, z, w - 0.3, 0.014, d - 0.3, m, seen));
    // the cafe's board, its lamps over the bar, and cups on it
    B.box(-30.6, UP + 2.1, 16.72, 4.4, 0.95, 0.06, 'hall_dark', seen);
    print(B, -30.6, UP + 2.12, 16.68, 4.3, 0.92, 0.02, 'g_cafe');
    print(B, -27.4, UP + 1.75, 16.78, 1.1, 1.1, 0.03, 'l_cup'); print(B, -35.2, UP + 1.85, 16.78, 1, 1, 0.03, 'l_open');
    for (const x of [-32.2, -30.6, -29]) (B.box(x, UP + 2.2, 13.6, 0.03, F - 2.2, 0.03, 'hall_dark', seen), B.cyl(x, UP + 2, 13.6, 0.24, 0.2, 'hall_red', { sides: 12, collide: false }), B.cyl(x, UP + 1.97, 13.6, 0.18, 0.04, 'hall_glow', { sides: 12, collide: false }));
    for (let k = 0; k < 6; k++) B.cyl(-32.4 + k * 0.7, UP + 1.17, 13.5 + (k % 2) * 0.2, 0.05, 0.1, k % 3 ? 'hall_white' : 'hall_teal', { sides: 8, collide: false });
    // the press room's row of clocks
    for (let k = 0; k < 4; k++) (B.box(-35 + k * 1.6, UP + 2.17, -11.8, 0.66, 0.66, 0.05, 'hall_dark', seen), print(B, -35 + k * 1.6, UP + 2.21, -11.765, 0.58, 0.58, 0.02, ['c_10', 'c_7', 'c_1', 'c_10'][k]));
    // the control room's wall of screens over the loading bay
    for (let k = 0; k < 8; k++) (B.box(26 + (k % 4) * 1.5, UP + 1 + (k > 3 ? 0.95 : 0), -13.78, 1.42, 0.89, 0.06, 'hall_dark', seen), print(B, 26 + (k % 4) * 1.5, UP + 1.03 + (k > 3 ? 0.95 : 0), -13.735, 1.35, 0.83, 0.02, `s_cam${((k * 3) % 4) + 1}`));
    // which way to what, hung over the heads: a board in blue with an arrow
    const sign = (x, y, z, ry, name) => {
      const s = B.sub(x, z, ry);
      for (const q of [-1, 1]) drop(s.wx(q * 1.1, 0), y + 0.5, s.wz(q * 1.1, 0), 0.014);
      s.box(0, y, 0, 2.8, 0.52, 0.08, 'hall_blue', seen);
      print(s, 0, y + 0.005, 0.047, 2.76, 0.51, 0.014, name);
    };
    sign(-18.1, 3.6, 19.5, 0, 'g_gallery'); sign(18.1, 3.6, 19.5, 0, 'g_bay'); sign(-28.8, UP + 2.55, 29.9, PI / 2, 'g_hall'); sign(28.8, UP + 2.55, 29.9, PI / 2, 'g_stairs'); sign(-6, UP + 2.4, -23.4, 0, 'g_stairs'); sign(6, UP + 2.4, -23.4, 0, 'g_hall');
    // what the weather does tonight, on the screens that say when what is on
    for (const s of [-1, 1]) { const q = B.sub(s * 20.3, 18.6, s * -0.29); q.box(0, 2.2, 0, 2.1, 1.36, 0.1, 'hall_dark', seen); print(q, 0, 2.23, 0.055, 2.04, 1.3, 0.02, 'l_storm'); print(q, 0, 2.23, -0.055, 2.04, 1.3, 0.02, 'l_soon'); for (const e of [-0.9, 0.9]) q.box(e, 0, 0, 0.07, 2.3, 0.07, 'hall_dark'); q.box(0, 0, 0, 2.2, 0.05, 0.5, 'hall_dark', seen); }
  }
  // something with leaves: sheets of them through one another, every way
  function leafy(s, x, y, z, w, h, n = 7) {
    for (let k = 0; k < n; k++) s.box(x + R(0.1, -0.1) * w, y + R(0.12, -0.02) * h, z + R(0.1, -0.1) * w, w * R(1.15, 0.8), h * R(1.1, 0.75), 0.012, 'leaves', { collide: false, ry: (k / n) * PI + R(0.3), rx: R(0.5, -0.5) });
    for (let k = 0; k < 3; k++) s.box(x + R(0.1, -0.1) * w, y + h * R(0.75, 0.4), z + R(0.1, -0.1) * w, w * R(0.95, 0.7), 0.012, w * R(0.95, 0.7), 'leaves', { collide: false, ry: R(3), rx: R(0.35, -0.35), rz: R(0.35, -0.35) });
  }
  // over the ways out: a green box with a man who runs; and what a door says of itself
  function exits() {
    const at = (x, y, z, ry, name, wall_) => { const s = B.sub(x, z, ry); s.box(0, y, 0, 0.78, 0.29, 0.09, 'hall_dark', seen); for (const q of [-1, 1]) print(s, 0, y + 0.015, q * 0.052, 0.75, 0.257, 0.014, name); if (!wall_) drop(x, y + 0.29, z, 0.016); };
    at(0, 3.16, 31.6, 0, 'x_exit'); at(-12.8, 3.16, 31.6, 0, 'x_exit'); at(12.8, 3.16, 31.6, 0, 'x_exitl');
    at(-30, 2.95, 17.17, 0, 'x_exit', true); at(30, 2.95, 17.17, 0, 'x_exitl', true); at(-3.6, 3.16, 12.752, 0, 'x_exit', true); at(3.6, 3.16, 12.752, 0, 'x_exitl', true);
    at(-15.4, 3.1, -3, PI / 2, 'x_exit'); at(15.4, 3.1, -3, PI / 2, 'x_exitl'); at(0, 3.1, -18.4, 0, 'x_exit');
    at(-13, 2.9, -24.4, 0, 'x_exit'); at(13, 2.9, -24.4, 0, 'x_exitl'); at(-20.5, 2.62, -21.5, PI / 2, 'x_exit'); at(20.5, 2.62, -21.5, PI / 2, 'x_exitl'); at(-20.5, 2.62, -3, PI / 2, 'x_exit'); at(20.5, 2.62, -3, PI / 2, 'x_exitl');
    at(-19.5, UP + 2.8, -1, PI / 2, 'x_exit'); at(19.5, UP + 2.8, -1, PI / 2, 'x_exitl'); at(-38.3, UP + 2.6, 16.5, 0, 'x_exit'); at(38.3, UP + 2.6, 16.5, 0, 'x_exitl');
    const mark = (x, z, ry, name, y = 1.45) => print(B.sub(x, z, ry), 0, y, 0, 0.26, 0.26, 0.016, name);
    mark(-34.6, -12.165, 0, 'd_staff'); mark(-23.6, -12.165, 0, 'd_staff'); mark(23.4, -17.82, 0, 'd_volt'); mark(34.4, -17.82, 0, 'd_volt'); mark(34.4, -18.18, PI, 'd_volt'); mark(-14.6, -23.82, 0, 'd_staff'); mark(14.6, -23.82, 0, 'd_staff');
  }
  function screenUp(x, z, ry, name, back = name) {
    const s = B.sub(x, z, ry, UP);
    s.box(0, 0, 0, 3, 2.4, 0.3, 'hall_dark');
    for (const [q, n] of [[1, name], [-1, back]]) print(s, 0, 0.52, q * 0.157, 2.86, 1.8, 0.02, n);
  }

  // ---------------------------------------------------------------- what is outside: steps, roof, squares, street
  // the air's machine: a box of louvres with two fans on it
  function unit(x, z, ry, y = 0) {
    const s = B.sub(x, z, ry, y);
    s.box(0, 0.1, 0, 2.4, 1.5, 1.3, 'duct'); s.box(0, 0, 0, 2.5, 0.12, 1.4, 'concrete', seen);
    for (const q of [-1, 1]) for (let i = 0; i < 7; i++) s.box(0, 0.32 + i * 0.16, q * 0.66, 2.1, 0.05, 0.03, 'dark', seen);
    for (const q of [-0.6, 0.6]) s.cyl(q, 1.6, 0, 0.42, 0.14, 'hall_dark', { sides: 14, collide: false });
  }
  // open steel steps from (x, z) on, along z the way d goes, from y0 up to y1: gives where they end
  function flight(x, z, d, y0, y1) {
    const n = ceil((y1 - y0) / 0.4), H = (y1 - y0) / n, D = 0.56, L = n * D, m = hypot(L, y1 - y0), a = atan2(y1 - y0, L), W = 1.4;
    for (let k = 0; k < n; k++) B.box(x, y0 + (k + 1) * H - 0.05, z + d * (k + 0.5) * D, W, 0.05, D + 0.03, 'duct');
    for (const q of [-1, 1]) {
      const X = x + q * (W / 2 + 0.03), lay = (up, h, t, mat, o) => B.box(X, (y0 + y1) / 2 + up, z + (d * L) / 2, t, h, m, mat, { rx: -d * a, ...o });
      lay(-0.34, 0.3, 0.06, 'hall_dark', { tilt: true }); lay(0.92, 0.05, 0.05, 'hall_dark', seen); lay(0.14, 0.72, 0.03, 'chainlink', { tilt: true });
      for (let k = 0; k <= n; k += 2) B.box(X, y0 + k * H - 0.1, z + d * k * D, 0.045, 1.06, 0.045, 'hall_dark', seen);
    }
    return z + d * L;
  }
  function stairs() {
    for (const q of STAIRS) {
      const e = side_(q.x), R = HIGH + 0.33, z1 = flight(q.x, q.z, q.d, 0, UP), z2 = z1 + q.d * 1.9, a = min(z1, z2), b = max(z1, z2), out = q.x + e * 0.73;
      // the landing before the door, on two posts; its rail
      B.box(q.x - e * 0.06, UP - 0.09, (a + b) / 2, 1.5, 0.09, 1.9, 'duct');
      for (const z of [a + 0.06, b - 0.06]) B.box(out, 0, z, 0.09, UP + 0.96, 0.09, 'hall_dark');
      B.box(out, UP + 0.92, (a + b) / 2, 0.05, 0.05, 1.9, 'hall_dark', seen); B.box(out, UP + 0.1, (a + b) / 2, 0.03, 0.78, 1.8, 'chainlink', wires);
      const z3 = flight(q.x, z2, q.d, UP, R), c = z3 + (q.d * 1.6) / 2;
      // up on the roof's edge: a last piece of floor, held from the wall
      B.box(q.x - e * 0.2, R - 0.09, c, 1.85, 0.09, 1.6, 'duct');
      B.box(out, R + 0.92, c, 0.05, 0.05, 1.6, 'hall_dark', seen); B.box(out, R + 0.1, c, 0.03, 0.78, 1.5, 'chainlink', wires);
      B.box(q.x, R + 0.1, z3 + q.d * 1.6, 1.4, 0.8, 0.03, 'chainlink', wires); B.box(q.x, R + 0.92, z3 + q.d * 1.6, 1.4, 0.05, 0.05, 'hall_dark', seen);
      for (const z of [c - 0.7, c + 0.7]) { B.box(out, R - 0.1, z, 0.06, 1.04, 0.06, 'hall_dark', seen); B.beam([e * 40.2, R - 1.7, z], [q.x + e * 0.6, R - 0.1, z], 0.07, 0.07, 'hall_dark', seen); }
      for (const [y, z] of [[2.6, (a + b) / 2 + q.d * 1.35], [R - 1.2, c - q.d * 2.9]]) bulkhead(e * 40.2, y, z, e, 0);
    }
  }
  // a small lamp on a wall that looks the way (nx, nz)
  function bulkhead(x, y, z, nx, nz) {
    const id = spot(x + nx * 0.2, y, z + nz * 0.2, x + nx * 1.6, y - 2.4, z + nz * 1.6, 15, [1, 0.82, 0.58], 34, 70, fix());
    B.box(x + nx * 0.05, y, z + nz * 0.05, nx ? 0.1 : 0.3, 0.16, nx ? 0.3 : 0.1, 'hall_dark', seen); B.box(x + nx * 0.105, y + 0.02, z + nz * 0.105, nx ? 0.02 : 0.24, 0.11, nx ? 0.24 : 0.02, 'hall_warm', { collide: false, fix: id });
  }
  // letters of light h high on black backs, on a rail that stands on y0: s has their middle, they look along its z
  function letters(s, text, y, h, m, y0 = y, deep = 0.18) {
    const t = h * 0.15, W = h * 0.66, gap = h * 0.42, wide = (c) => (c === ' ' ? W * 0.5 : W * GLYPHS[c][0]), all = [...text].reduce((a, c) => a + wide(c) + gap, -gap);
    let x = -all / 2;
    for (const c of text) {
      const id = fix();
      for (const [x0, y0_, x1, y1] of c === ' ' ? [] : GLYPHS[c].slice(1)) {
        const w = wide(c), dx = (x1 - x0) * w, dy = (y1 - y0_) * h, l = hypot(dx, dy) + t, cx = x + ((x0 + x1) / 2) * w, cy = y + ((y0_ + y1) / 2) * h, a = atan2(dy, dx);
        const bar = (L, T, z, d, mat, o) => (abs(dx) < 1e-6 ? s.box(cx, cy - L / 2, z, T, L, d, mat, o) : s.box(cx, cy - T / 2, z, L, T, d, mat, { ...o, ...(abs(dy) > 1e-6 && { rz: a }) }));
        bar(l, t, 0, deep, 'hall_dark', abs(dx) < 1e-6 || abs(dy) < 1e-6 ? {} : { tilt: true });
        bar(l - t * 0.3, t * 0.7, deep / 2 + 0.012, 0.025, m, { collide: false, fix: id });
      }
      x += wide(c) + gap;
    }
    const back = -deep / 2 - 0.04;
    for (const q of [y + h * 0.2, y + h * 0.78]) s.box(0, q, back, all + h * 0.2, 0.07, 0.08, 'hall_dark', seen);
    if (y0 < y) for (let k = 0, n = max(2, round(all / 2.2)); k <= n; k++) s.box(-all / 2 + (k * all) / n, y0, back - 0.05, 0.07, y + h * 0.82 - y0, 0.07, 'hall_dark', seen);
    return all;
  }

  // ---------------------------------------------------------------- the roof: a parapet, what keeps the house's air, and a way down through the glass
  function roof() {
    const R = HIGH + 0.3, k = 0.15;
    const holes = [...SKY.west, ...SKY.east, ...SKY.north, SKY.show].map(([a, b, c, d]) => [a - k, b - k, c + k, d + k]);
    for (const q of left([-HX, -HZ, HX, 16.82], holes)) slab(...q, R, 0.03, 'roofing');
    // (open where the steps come up)
    const gap = STAIRS.map((q) => [min(q.top, q.top + q.d * 1.6) - 0.02, max(q.top, q.top + q.d * 1.6) + 0.02]);
    const wallTop = (x0, z0, x1, z1) => { const ax = abs(x1 - x0) > abs(z1 - z0), L = ax ? abs(x1 - x0) : abs(z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2; B.box(x, R, z, ax ? L : 0.24, 1, ax ? 0.24 : L, 'hall_white'); B.box(x, R + 1, z, ax ? L : 0.34, 0.05, ax ? 0.34 : L, 'hall_steel', seen); };
    wallTop(-HX, -HZ + 0.12, HX, -HZ + 0.12);
    STAIRS.forEach((q, i) => { const X = side_(q.x) * (HX - 0.12); wallTop(X, -HZ + 0.24, X, gap[i][0]); wallTop(X, gap[i][1], X, 16.8); });
    for (const [x, z, a] of [[-25, -26, 0], [-25, -14.6, PI / 2], [-36.4, 0.6, PI / 2], [-24.6, 10.6, 0], [25, -17, 0], [36.2, -14, PI / 2], [24.6, 3.4, PI / 2], [36, 13.6, 0], [-13, -26.4, PI / 2], [13, -24, 0]]) unit(x, z, a, R + 0.03);
    // ducts on feet, from one to the next
    for (const [x0, z0, x1, z1] of [[-25, -24.8, -25, -16.2], [-36.4, 2.2, -36.4, 13], [25, -15.8, 25, -2], [27, -26.6, 38, -26.6], [-11, -22.4, 10, -22.4], [-14.6, 14.9, 14.6, 14.9]]) {
      const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      B.box(x, R + 0.4, z, ax ? L : 0.8, 0.62, ax ? 0.8 : L, 'duct');
      for (let a = 0.5; a < L; a += 2) { const X = ax ? x0 + a : x, Z = ax ? z : z0 + a; B.box(X, R + 0.03, Z, ax ? 0.08 : 0.9, 0.38, ax ? 0.9 : 0.08, 'hall_dark', seen); B.box(X, R + 0.38, Z, ax ? 0.05 : 0.86, 0.68, ax ? 0.86 : 0.05, 'metal', seen); }
    }
    for (const [x, z] of [[-21.4, -29], [-22.6, -29.4], [-34, -13], [-22.4, 5], [22, -29.4], [23.2, -28.6], [33, 3], [22.4, 13], [-7, 14], [9, -29]]) (B.cyl(x, R, z, 0.2, 0.9, 'duct', { sides: 12 }), B.cyl(x, R + 0.98, z, 0.32, 0.1, 'hall_dark', { sides: 12, collide: false }), B.cyl(x, R + 0.88, z, 0.05, 0.12, 'hall_dark', { sides: 6, collide: false }));
    // the head of a shaft, a mast
    B.box(-1.6, R, -29.2, 3.4, 2.5, 2.6, 'hall_block'); B.box(-1.6, R + 2.5, -29.2, 3.7, 0.12, 2.9, 'hall_dark', seen); B.box(-1.6, R + 0.03, -27.87, 1, 2.05, 0.06, 'hall_dark', seen); print(B.sub(-0.8, -27.86, 0), 0, R + 1.4, 0, 0.26, 0.26, 0.016, 'd_volt'); bulkhead(-1.6, R + 2.26, -27.9, 0, 1);
    B.cyl(34.4, R, -29, 0.09, 6.4, 'hall_steel', { sides: 8 }); for (const y of [2.4, 3.6, 4.8]) B.box(34.4, R + y, -29, 1.5 - y * 0.16, 0.05, 0.05, 'hall_steel', seen); B.box(34.4, R + 6.4, -29, 0.16, 0.2, 0.16, 'emissive_red', seen);
    for (const [x, z] of [[-39.7, -20], [-39.7, -4], [39.7, -20], [39.7, 10]]) bulkhead(side_(x) * 39.96, R + 0.66, z, side_(-x), 0);
    for (const x of [-30, -12, 12, 30]) bulkhead(x, R + 0.66, -HZ + 0.26, 0, 1);
    // the house's name, to either side
    letters(B.sub(0, HZ + 0.03, 0), 'MERIDIAN', TOP + 0.5, 2.6, 'sign_white', TOP - 0.02);
    letters(B.sub(0, -HZ + 0.06, PI), 'MERIDIAN', R + 1.35, 2.1, 'sign_white', R + 1.03);
  }

  function outside() {
    const { hx, hz } = MERIDIAN, fx = hx - 0.3, fz = hz - 0.3;
    // ---- underfoot: stone before the glass, tarmac on the other sides and in the street beyond
    for (const q of left([-88, -106, 88, 106], [[-41, -33, 41, 33], [-hx, 33, hx, hz + 6]])) slab(...q, -0.3, 0.304, 'tarmac');
    slab(-hx, 32.9, hx, hz + 6, -0.3, 0.306, 'terrace');
    for (const [x0, z0, x1, z1] of [[-41, 32.2, 41, 33], [-41, -33, 41, -32.2], [-41, -32.2, -40.2, 32.2], [40.2, -32.2, 41, 32.2]]) slab(x0, z0, x1, z1, 0, 0.02, z0 > 30 ? 'terrace' : 'concrete');
    for (const s of [-1, 1]) B.box(0, -0.2, s * (hz + 6.1), 2 * hx, 0.32, 0.24, 'concrete');
    // ---- the railings
    const railing = (x0, z0, x1, z1) => {
      const L = hypot(x1 - x0, z1 - z0), s = B.sub((x0 + x1) / 2, (z0 + z1) / 2, atan2(-(z1 - z0), x1 - x0)), n = round(L / 3.2);
      s.box(0, 0, 0, L, 0.34, 0.3, 'concrete');
      s.box(0, 0.34, 0, L, 1.7, 0.05, 'jailbars', wires);
      s.box(0, 2.04, 0, L, 0.07, 0.1, 'hall_dark', seen);
      for (let i = 0; i <= n; i++) s.box(-L / 2 + (i * L) / n, 0.34, 0, 0.1, 1.86, 0.1, 'hall_dark', seen);
    };
    railing(-fx, -fz, fx, -fz); railing(-fx, fz, fx, fz); railing(-fx, -fz, -fx, fz); railing(fx, -fz, fx, fz);
    stairs();
    square();
    paddock();
    yards();
    street();
  }
  // the south square
  function square() {
    // the roofs over its three doors
    for (const x of [-12.8, 0, 12.8]) {
      B.box(x, 3.62, 33.95, 5.6, 0.22, 3.4, 'hall_dark');
      for (const q of [-1.4, 1.4]) { const id = spot(x + q, 3.6, 34, x + q, 0, 34, 30, [1, 0.82, 0.58], 30, 62, fix()); B.box(x + q, 3.6, 34, 0.3, 0.03, 0.3, 'hall_warm', { collide: false, fix: id }); }
      for (const q of [-2.6, 2.6]) B.cyl(x + q, 0, 35.3, 0.09, 3.62, 'hall_steel', { sides: 10 });
      B.box(x, 3.7, 35.66, 5.5, 0.05, 0.03, 'hall_edge', seen);
    }
    B.box(0, 3.84, 35.36, 5.1, 0.08, 0.1, 'hall_dark', seen); print(B, 0, 3.92, 35.36, 5, 0.8, 0.12, 'l_meridian');
    // ---- the globe: rings of steel about an axis that leans as the earth's does, a thread of light in each, held in a larger ring that stands
    const Z = 43.2, r = 3.6, big = 4.12, cy = 0.8 + big + 0.1, t = 0.409, P = [sin(t), cos(t), 0], E = [cos(t), -sin(t), 0], F = [0, 0, 1];
    const mix3 = (a, p, b, q) => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q], off = (u, k) => [u[0] * k, cy + u[1] * k, Z + u[2] * k];
    const ring = (U, V, N, rad, deep, wide, n, light) => {
      const len = (2 * PI * rad) / n + deep * 0.24, id = light && [fix(), fix(), fix(), fix()];
      for (let k = 0; k < n; k++) {
        const a = ((k + 0.5) / n) * 2 * PI, u = mix3(U, cos(a), V, sin(a)), v = mix3(U, -sin(a), V, cos(a));
        B.piece(...off(u, rad), deep, len, wide, [u, v, N], 'hall_steel');
        if (light) for (const e of [-1, 1]) B.piece(...off(u, rad + e * (deep / 2 + 0.008)), 0.02, len, wide * 0.34, [u, v, N], 'globe_ring', { collide: false, fix: id[floor((k * 4) / n)] });
      }
    };
    for (const l of [0, PI / 3, (2 * PI) / 3]) { const H = mix3(E, cos(l), F, sin(l)), N = mix3(E, -sin(l), F, cos(l)); ring(H, P, N, r, 0.16, 0.26, 30, true); }
    ring(E, F, P.map((q) => -q), r + 0.02, 0.17, 0.3, 30, true);
    ring([1, 0, 0], [0, 1, 0], F, big, 0.3, 0.5, 36, false);
    B.piece(...off(P, 0), 0.12, big * 2 - 0.1, 0.12, [E, P, F], 'hall_steel');
    // (what shines in the middle of it, on the axis)
    for (const [q, w, h] of [[-0.62, 0.36, 0.24], [-0.4, 0.62, 0.24], [-0.16, 0.76, 0.32], [0.16, 0.76, 0.32], [0.4, 0.62, 0.24], [0.62, 0.36, 0.24]]) for (const a of [0, PI / 4]) { const u = mix3(E, cos(a), F, sin(a)), n = mix3(E, -sin(a), F, cos(a)); B.piece(...off(P, q), w * 1.3, h, w * 1.3, [u, P, n], 'sign_white', { collide: false }); }
    B.cyl(0, 0, Z, 1.5, 0.8, 'hall_dark', { sides: 20 }); B.box(0, 0.8, Z, 1.6, 0.3, 0.9, 'hall_dark');
    // its pool: a rim to sit on and to crouch behind
    const rim = 5.1, N = 26;
    for (let k = 0; k < N; k++) { const a = (k / N) * 2 * PI, X = sin(a) * rim, ZZ = Z + cos(a) * rim, W = (2 * PI * rim) / N + 0.06; B.box(X, 0, ZZ, W, 0.46, 0.46, 'hall_gloss', { ry: a }); B.box(sin(a) * (rim - 0.24), 0.28, Z + cos(a) * (rim - 0.24), W - 0.05, 0.05, 0.03, 'hall_edge', { collide: false, ry: a }); }
    B.cyl(0, 0, Z, rim - 0.2, 0.2, 'pool_water', { sides: 30 });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * PI + 0.26, X = sin(a) * 2.6, ZZ = Z + cos(a) * 2.6; spot(X, 0.4, ZZ, sin(a) * 1.2, cy, Z + cos(a) * 1.2, 46, [0.72, 0.88, 1], 26, 56, fix()); B.box(X, 0.2, ZZ, 0.3, 0.1, 0.3, 'hall_dark', { collide: false, ry: a }); B.box(X, 0.3, ZZ, 0.22, 0.015, 0.22, 'hall_edge', { collide: false, ry: a }); }
    for (let k = 0; k < 12; k++) { const a = ((k + 0.5) / 12) * 2 * PI; jets.push([sin(a) * 4.3, 0.2, Z + cos(a) * 4.3, -sin(a) * 1.15, 4.3, -cos(a) * 1.15]); }
    // ---- a pool either side, a row of jets in each
    for (const s of [-1, 1]) {
      const [x0, z0, x1, z1] = [min(s * 13.4, s * 30), 42.4, max(s * 13.4, s * 30), 50.8], x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
      for (const q of [z0, z1]) (B.box(x, 0, q, w + 0.4, 0.4, 0.4, 'hall_gloss'), B.box(x, 0.24, q + side_(z - q) * 0.215, w - 0.5, 0.05, 0.03, 'hall_edge', seen));
      for (const q of [x0, x1]) (B.box(q, 0, z, 0.4, 0.4, d - 0.4, 'hall_gloss'), B.box(q + side_(x - q) * 0.215, 0.24, z, 0.03, 0.05, d - 0.5, 'hall_edge', seen));
      B.box(x, 0, z, w - 0.4, 0.18, d - 0.4, 'pool_water');
      for (let k = 0; k < 6; k++) { const X = x0 + ((k + 0.5) * w) / 6; jets.push([X, 0.18, z, 0, 5.4 - abs(k - 2.5) * 0.5, 0]); spot(X, 0.36, z + 0.24, X, 3, z, 16, [0.6, 0.85, 1], 14, 34, fix()); B.box(X, 0.18, z + 0.2, 0.3, 0.05, 0.3, 'hall_dark', seen); }
    }
    // ---- light laid in the stone, from the street up to the pool, round it, on to the doors
    for (const s of [-1, 1]) {
      slab(s * 6.6 - 0.035, 52.2, s * 6.6 + 0.035, MERIDIAN.hz - 0.6, 0.012, 0.012, 'hall_run');
      for (const [x, z, l, a] of [[6.15, 48.6, 7.3, 0.13], [4.6, 38.7, 6.2, -0.22]]) B.box(s * x, 0.012, z, 0.07, 0.012, l, 'hall_run', { collide: false, ry: s * a });
    }
    // ---- the avenue: banners on masts, each with a lamp over it
    for (const s of [-1, 1]) for (const [k, z] of [40.4, 46.6, 52.8].entries()) {
      const x = s * 9.6, id = fix(), name = [['b_vespera', 'b_show', 'b_korrin'], ['b_ostra', 'b_night', 'b_tarn']][s < 0 ? 0 : 1][k];
      B.cyl(x, 0, z, 0.075, 6.7, 'hall_dark', { sides: 10 }); B.cyl(x, 0, z, 0.2, 0.3, 'hall_dark', { sides: 12, collide: false });
      for (const y of [3.3, 6.3]) B.box(x + s * 0.75, y, z, 1.5, 0.05, 0.05, 'hall_dark', seen);
      print(B, x + s * 0.78, 3.42, z, 1.34, 2.72, 0.025, name); for (const e of [-0.6, 0, 0.6]) (B.box(x + s * 0.78 + e, 6.13, z, 0.014, 0.18, 0.014, 'hall_dark', seen), B.box(x + s * 0.78 + e, 3.34, z, 0.014, 0.1, 0.014, 'hall_dark', seen));
      for (const e of [-1, 1]) (B.box(x, 6.62, z + e * 0.55, 0.05, 0.05, 1.1, 'hall_dark', seen), B.box(x, 6.58, z + e * 1.12, 0.16, 0.07, 0.34, 'hall_dark', seen), B.box(x, 6.565, z + e * 1.12, 0.12, 0.02, 0.28, 'hall_warm', { collide: false, fix: id }));
      spot(x, 6.5, z, x, 0, z, 62, [1, 0.8, 0.54], 38, 74, id);
    }
    // ---- two great screens before the glass, to walk round
    for (const s of [-1, 1]) {
      const q = B.sub(s * 20.4, 37.4, s * -0.1), W = 6.4, H = (W - 0.16) / 2.03;
      q.box(0, 0.85, 0, W, H + 0.16, 0.34, 'hall_dark'); for (const e of [-2.4, 2.4]) q.box(e, 0, 0, 0.36, 0.86, 0.3, 'hall_dark'); q.box(0, 0, 0, W - 0.6, 0.16, 0.9, 'hall_dark');
      print(q, 0, 0.93, 0.18, W - 0.16, H, 0.02, s < 0 ? 's_gt' : 's_ev'); print(q, 0, 0.93, -0.18, W - 0.16, H, 0.02, 's_show'); q.box(0, 0.86, 0.18, W, 0.03, 0.02, 'hall_edge', seen);
    }
    // ---- trees in boxes of stone, lit from under; benches; hedges along the glass
    for (const s of [-1, 1]) for (const [x, z] of [[35.4, 41.4], [35.4, 48.4], [35.4, 55.4], [42.4, 45], [42.4, 52]]) {
      const X = s * x; B.box(X, 0, z, 2, 0.5, 2, 'hall_gloss'); B.box(X, 0.5, z, 1.8, 0.04, 1.8, 'dirt', seen); tree(X, z, 1.15, 0.5);
      spot(X + 0.7, 0.62, z + 0.7, X, 4.4, z, 30, [0.86, 1, 0.72], 26, 56, fix()); B.box(X + 0.7, 0.54, z + 0.7, 0.2, 0.09, 0.2, 'hall_dark', seen); B.box(X + 0.7, 0.63, z + 0.7, 0.15, 0.012, 0.15, 'hall_warm', seen);
    }
    for (const x of [-36.4, 36.4, -7.4, 7.4]) {
      const s = B.sub(x, 36.6, 0); s.box(0, 0, 0, 4.4, 0.55, 1, 'hall_gloss'); s.box(0, 0.55, 0, 4.2, 0.04, 0.8, 'dirt', seen);
      for (let a = -1.8; a < 2; a += 0.6) leafy(s, a, 0.5, R(0.1, -0.1), 0.85, R(0.8, 0.55), 6);
    }
    for (const [x, z, a] of [[-32, 54.6, 0.4], [32, 54.6, -0.4], [-16.4, 53.4, PI], [16.4, 53.4, PI], [-23, 53.4, PI], [23, 53.4, PI]]) prop('street_bench', x, z, a);
    for (const x of [-41, -30.6, -26, -16.6, 16.6, 26, 30.6, 41]) lowLamp(x, 35);
    for (const s of [-1, 1]) for (const z of [54.4, 57.4]) lowLamp(s * 12.6, z);
    car('saloon', -41.6, 57.4, PI / 2, 'black'); car('coupe', 24.4, 56.8, PI / 2 + 0.2, 'red');
  }
  // a lamp as high as a knee
  function lowLamp(x, z) { const id = fix(); B.box(x, 0, z, 0.16, 0.86, 0.16, 'hall_dark'); B.box(x, 0.86, z, 0.16, 0.1, 0.16, 'hall_warm', { collide: false, fix: id }); B.box(x, 0.96, z, 0.2, 0.04, 0.2, 'hall_dark', seen); spot(x, 1.17, z, x, 0, z, 5, [1, 0.74, 0.44], 52, 86, id); }
  function tree(x, z, k = 1, y = 0) { B.cyl(x, y, z, 0.13 * k, 2.6 * k, 'bark', { sides: 8 }); for (const [a, h, b] of [[0, 3, 0], [0.8, 2.7, 0.3], [-0.7, 2.9, -0.4], [0.2, 3.7, 0.6], [-0.2, 3.5, -0.6]]) leafy(B, x + a * k, y + (h - 0.6) * k, z + b * k, 2 * k, 1.7 * k, 5); }

  // the north: where the drivers come in
  function paddock() {
    const face = -HZ - 0.25;
    // ---- a wall of screens over the dock, and a roof before its shutters
    B.box(0, 3.98, face - 0.14, 23.7, 3.9, 0.28, 'hall_dark');
    for (const x of [-7.8, 0, 7.8]) { const w = 7.6, h = w / 2.03; print(B, x, 4.06, face - 0.292, w, h, 0.02, x < 0 ? 's_gt' : x ? 's_ev' : 's_show'); }
    for (const y of [3.95, 7.87]) B.box(0, y, face - 0.29, 23.7, 0.03, 0.03, 'hall_edge', seen);
    B.box(0, 3.56, face - 1.75, 24.4, 0.24, 3.5, 'hall_dark'); B.box(0, 3.64, face - 3.52, 24.3, 0.05, 0.03, 'hall_run', seen);
    for (const x of [-11.8, -3.5, 3.5, 11.8]) B.cyl(x, 0, face - 3.2, 0.1, 3.56, 'hall_steel', { sides: 10 });
    for (const x of [-10, -7, -4, 0, 4, 7, 10]) { const id = spot(x, 3.55, face - 1.8, x, 0, face - 1.8, 26, [0.9, 0.95, 1], 32, 64, fix()); B.box(x, 3.54, face - 1.8, 1.3, 0.03, 0.16, 'hall_lamp', { collide: false, fix: id }); }
    // ---- fins of steel up its two wings, washed with light from between them
    for (const s of [-1, 1]) for (let k = 0, x = 13.6; x < 39.8; k++, x += 1.75) {
      const X = s * x, way = [-30.4, 24.4].some((d) => abs(X - d) < 1.15), pane_ = [-37, -29.2, -17, 17.3, 25.4, 30.4, 35.4].some((d) => abs(X - d) < (d === -29.2 ? 1.95 : 1.5));
      if (!way) B.box(X, 0, face - 0.24, 0.1, pane_ ? UP + 0.7 : HIGH + 0.3, 0.46, 'hall_steel'); else B.box(X, 2.5, face - 0.24, 0.1, pane_ ? UP - 1.8 : HIGH - 2.2, 0.46, 'hall_steel');
      if (k % 2 && !way) uplight(X + 0.875, face - 0.5, 0, 0.5, X + 0.875, 6, face, 40, s < 0 ? [0.14, 0.42, 1] : [0.72, 0.14, 1], 24, 58, s < 0 ? 'hall_edge' : 'hall_violet');
    }
    // ---- the gantry over the start: its lights, its name
    const Z = -43.4, chord = (y, h, d) => { for (const [a, b] of [[0, -d], [0, d], [h, -d], [h, d]]) B.box(0, y + a, Z + b, 20.4, 0.09, 0.09, 'hall_steel', seen); for (let x = -9.9, k = 0; x < 10; x += 0.9, k++) for (const b of [-d, d]) B.box(x, y + h / 2, Z + b, 1.2, 0.05, 0.05, 'hall_steel', { collide: false, rz: k % 2 ? 0.72 : -0.72 }); };
    chord(5.7, 0.8, 0.4); B.box(0, 5.66, Z, 20.4, 0.9, 0.7, 'hall_dark');
    for (const s of [-1, 1]) { const x = s * 9.8; for (const a of [-0.35, 0.35]) for (const b of [-0.4, 0.4]) B.box(x + a, 0, Z + b, 0.1, 5.7, 0.1, 'hall_steel'); for (let y = 0.3, k = 0; y < 5.4; y += 0.7, k++) for (const b of [-0.4, 0.4]) B.box(x, y, Z + b, 0.9, 0.05, 0.05, 'hall_steel', { collide: false, rz: k % 2 ? 0.72 : -0.72 }); B.box(x, 0, Z, 1.2, 0.3, 1.3, 'concrete'); }
    for (const [q, ry] of [[-1, PI], [1, 0]]) {
      letters(B.sub(0, Z + q * 0.52, ry), 'MOTOR SHOW', 5.8, 0.62, 'sign_white', 5.8, 0.1);
      const s = B.sub(0, Z + q * 0.12, ry); // five pairs of red, hung under it
      s.box(0, 4.55, 0.1, 3.9, 0.95, 0.24, 'hall_dark'); for (const e of [-1.5, 1.5]) s.box(e, 5.45, 0.06, 0.07, 0.25, 0.07, 'hall_dark', seen);
      for (let k = 0; k < 5; k++) { const id = fix(); for (const y of [4.66, 5.08]) s.box((k - 2) * 0.72, y, 0.225, 0.3, 0.3, 0.03, 'sign_red', { collide: false, fix: id }); }
    }
    for (const x of [-6.6, -2.4, 2.4, 6.6]) { const id = spot(x, 5.64, Z, x, 0, Z - 3, 70, [0.92, 0.96, 1], 30, 60, fix()); B.box(x, 5.62, Z, 0.5, 0.05, 0.24, 'hall_lamp', { collide: false, fix: id }); }
    // ---- what is painted there: the line, the places behind it, red and white along the edges
    for (let k = 0; k < 40; k++) for (const e of [0, 1]) if ((k + e) % 2) slab(-8 + k * 0.4, Z - 0.4 + e * 0.4, -7.6 + k * 0.4, Z + e * 0.4, 0.003, 0.01, 'line_white');
    for (let k = 0; k < 6; k++) { const x = k % 2 ? 3.4 : -3.4, z = Z - 2.4 - k * 2.3; slab(x - 1.4, z, x + 1.4, z + 0.14, 0.003, 0.01, 'line_white'); for (const e of [-1, 1]) slab(x + e * 1.33 - 0.07, z - 1.4, x + e * 1.33 + 0.07, z, 0.003, 0.01, 'line_white'); }
    for (const s of [-1, 1]) for (let k = 0; k < 20; k++) { const z = -34.6 - k * 1.2; if (abs(z - Z) > 1.2) B.box(s * 11.6, 0, z, 0.5, 0.09, 1.18, k % 2 ? 'kerb_red' : 'line_white', seen); }
    // ---- four masts of floodlights, tents with a car under each, what the lorries left, a stand
    for (const [x, z] of [[-31, -57.8], [-14.4, -58.2], [14.4, -58.2], [31, -57.8]]) {
      B.cyl(x, 0, z, 0.13, 10.6, 'hall_steel', { sides: 10 }); B.cyl(x, 0, z, 0.32, 0.5, 'concrete', { sides: 12 }); B.box(x, 10.4, z, 2.6, 0.1, 0.1, 'hall_steel', seen);
      const tx = x * 0.3, tz = -38;
      for (const q of [-0.9, 0.9]) { const id = spot(x + q, 10.5, z + 0.2, tx + q * 3, 1, tz, 800, [0.86, 0.94, 1.08], 17, 34, fix()), s = B.sub(x + q, z + 0.1, atan2(tx - x, tz - z), 10.2); s.box(0, 0, 0, 0.8, 0.56, 0.18, 'hall_dark', { collide: false, rx: 0.4 }); s.box(0, 0, 0.1, 0.7, 0.46, 0.03, 'flood_lamp', { collide: false, rx: 0.4, fix: id }); }
    }
    const tent = (x, z, ry, model, paint, m) => {
      const s = B.sub(x, z, ry);
      for (const a of [-3, 3]) for (const b of [-2.4, 2.4]) s.box(a, 0, b, 0.09, 2.8, 0.09, 'hall_steel');
      s.box(0, 2.78, 0, 6.3, 0.1, 5.1, m); for (const b of [-2.53, 2.53]) s.box(0, 2.5, b, 6.3, 0.3, 0.03, m, seen); for (const a of [-3.13, 3.13]) s.box(a, 2.5, 0, 0.03, 0.3, 5.1, m, seen);
      s.box(0, 2.7, 0, 5.8, 0.07, 0.07, 'hall_steel', seen); const id = spot(s.wx(0, 0), 2.7, s.wz(0, 0), s.wx(0, 0), 0, s.wz(0, 0), 40, [1, 0.94, 0.84], 40, 78, fix()); s.box(0, 2.68, 0, 3.4, 0.03, 0.12, 'hall_lamp', { collide: false, fix: id });
      s.box(0, 0, 0, 6, 0.02, 4.8, 'hall_navy', seen); car(model, x, z, ry + PI / 2, paint); s.box(-2.5, 0, 1.7, 0.9, 1, 0.6, 'hall_red'); s.box(2.6, 0, -1.8, 0.7, 0.7, 0.7, 'hall_dark');
    };
    tent(-19.6, -44.4, 0.12, 'coupe', 'white', 'hall_white'); tent(-28.4, -45.6, 0.12, 'charger_ev', 'red', 'hall_red'); tent(20.4, -45, -0.1, 'coupe', 'blue', 'hall_blue');
    prop('shipping_container', -38.6, -50.4, 0.08); prop('shipping_container', -35.4, -39.2, PI / 2 + 0.04); prop('shipping_container', 30.6, -37.6, PI / 2 - 0.05);
    for (const [x, z, a] of [[-33.6, -52.4, 0.2], [-32.4, -52.2, 0.5], [-25.4, -36.2, 0.1], [27.4, -47.4, 0.3], [15.4, -36.4, 0.2], [-14.6, -36.8, 0.4], [-14.4, -38, 0.1]]) prop('crate', x, z, a);
    for (const [x, z, a] of [[-6.4, -48.6, 0.1], [6.6, -48.8, -0.1], [-14.2, -51.6, 0.5], [14.2, -51.6, -0.5], [-3.4, -37.6, PI / 2], [3.6, -37.8, PI / 2]]) prop('jersey_barrier', x, z, a);
    // (tyres, in stacks)
    for (const [x, z, n] of [[-12.9, -41, 4], [-13.5, -41.9, 3], [12.9, -41, 4], [13.6, -41.8, 2], [-12.8, -47, 3], [12.8, -46.6, 4], [13.2, -47.6, 3]]) for (let k = 0; k < n; k++) B.cyl(x + (k % 2) * 0.03, k * 0.25, z, 0.36, 0.24, 'rubber', { sides: 16 });
    for (let k = 0; k < 4; k++) { B.box(37.4, 0, -46.4 - k * 1.1, 11, 0.42 * (k + 1), 1.1, 'concrete_pale'); for (let i = 0; i < 9; i++) B.box(32.8 + i * 1.15, 0.42 * (k + 1), -46.5 - k * 1.1, 0.5, 0.06, 0.46, k % 2 ? 'hall_red' : 'hall_blue', seen); }
    B.box(37.4, 0, -51, 11, 2.7, 0.2, 'hall_white'); for (const x of [32.2, 42.6]) B.box(x, 1.7, -50.86, 0.1, 1, 0.1, 'hall_steel', seen);
    car('pickup', 41.4, -39.8, 0.3, 'black'); car('saloon', -24, -54.6, PI / 2 + 0.1, 'grey'); prop('dumpster', -21.4, -33.8, 0); unit(33.6, -33.8, 0);
  }
  // the yards down either side: what stands about behind a hall, lamps on the walls
  function yards() {
    unit(-41.8, -28, PI / 2); unit(-41.8, -18, PI / 2); unit(-41.7, 14.8, PI / 2); prop('dumpster', 41.7, 8.6, PI / 2); prop('dumpster', -41.7, -11.4, PI / 2);
    prop('shipping_container', 44.6, -23, 0.03); prop('shipping_container', -44.7, 4.4, 0.02);
    for (const [x, z, a] of [[43.2, -8.4, 0.3], [-43.8, -8, 0.2], [-43.4, 21.4, 0.7], [44.6, 22, 0.2], [44.4, 23.3, 0.4], [41.4, -17.6, 0.1]]) prop('crate', x, z, a);
    prop('pallet', 42, 4, 0.1); prop('barrel', 41.3, -9.4); prop('barrel', -41.2, 11.6); prop('jersey_barrier', -44.4, -14, PI / 2); prop('jersey_barrier', 44.4, 16.6, PI / 2); prop('jersey_barrier', -43.6, 25.6, 0.2); prop('jersey_barrier', 43.2, -29.4, 0.1);
    car('saloon', 43.9, -3.6, 0.06, 'grey'); car('pickup', -43.9, 14.4, PI + 0.05, 'blue');
    const wallLamp = (x, z, nx, nz) => { const id = spot(x + nx * 0.3, 3.5, z + nz * 0.3, x + nx * 1.9, 0, z + nz * 1.9, 42, [1, 0.86, 0.66], 30, 62, fix()); B.box(x + nx * 0.14, 3.5, z + nz * 0.14, nx ? 0.28 : 0.5, 0.12, nx ? 0.5 : 0.28, 'hall_dark', seen); B.box(x + nx * 0.15, 3.48, z + nz * 0.15, nx ? 0.18 : 0.42, 0.025, nx ? 0.42 : 0.18, 'hall_lamp', { collide: false, fix: id }); };
    for (const z of [-29, -20.4, -8, 10, 21]) wallLamp(-40.25, z, -1, 0);
    for (const z of [-28, -20, -8.5, 3.9, 16.8, 26]) wallLamp(40.25, z, 1, 0);
    for (const z of [-12, -5, 1]) for (const q of [-2, 2]) B.box(43.2, 0, z + q, 5.2, 0.012, 0.14, 'hazard', seen);
  }
  // beyond the railings: the street, its lamps and trees, what is parked there, the houses across it
  function street() {
    const post = (x, z, ry) => { const s = B.sub(x, z, ry), id = fix(); s.cyl(0, 0, 0, 0.09, 6.6, 'hall_dark', { sides: 10 }); s.box(0, 6.5, 0.7, 0.08, 0.08, 1.5, 'hall_dark', seen); s.box(0, 6.42, 1.5, 0.34, 0.1, 0.8, 'hall_dark', seen); s.box(0, 6.4, 1.5, 0.26, 0.03, 0.66, 'street_lamp', { collide: false, fix: id }); spot(s.wx(0, 1.5), 6.42, s.wz(0, 1.5), s.wx(0, 1.5), 0, s.wz(0, 1.5), 190, [1, 0.62, 0.3], 40, 75, id); };
    for (const s of [-1, 1]) {
      for (const x of [-37, -18.5, 0, 18.5, 37]) post(x, s * 67.6, s > 0 ? 0 : PI);
      for (const x of [-46, -26, -6, 14, 34]) post(x, s * 80.6, s > 0 ? PI : 0);
      for (const z of [-42, -20, 2, 24, 46]) post(s * 52, z, (s * PI) / 2);
      for (let x = -80; x < 84; x += 8) slab(x, s * 74 - 0.1, x + 3.6, s * 74 + 0.1, 0, 0.012, 'line_white');
    }
    for (const x of [-32, -12, 12, 32]) (tree(x, 63.6, R(1.3, 1)), tree(x, -63.6, R(1.3, 1)));
    for (const [x, z] of [[-50, 30], [-50, 6], [-50, -30], [50, 30], [50, 6], [50, -32], [-40, 83], [-14, 83.4], [22, 83], [44, 83.6], [-30, -83], [6, -83.4], [36, -83]]) tree(x, z, R(1.4, 1));
    for (const [m, x, z, a, p] of [['saloon', -31, 69.4, PI / 2, 'black'], ['coupe', -24, 69.3, PI / 2, 'grey'], ['suv_a', 9.4, 69.4, PI / 2, 'white'], ['pickup', 27, 69.4, PI / 2, 'red'], ['saloon', -10, 78.8, -PI / 2, 'white'], ['suv_a', 40, 78.8, -PI / 2, 'black'], ['coupe', 55.4, 12, 0, 'blue'], ['saloon', -55.4, -14, PI, 'red'], ['suv_a', -18, -69.4, PI / 2, 'grey'], ['saloon', 24, -78.8, -PI / 2, 'blue']]) car(m, x, z, a, p);
    // (houses: seen across the street in the rain, their windows the shader's work)
    for (const [x, z, w, d, h] of [[-70, 93, 26, 14, 17], [-44, 94, 20, 14, 26], [-21, 93, 20, 12, 15], [2, 95, 22, 16, 33], [27, 93, 22, 12, 21], [52, 94, 22, 14, 28], [76, 93, 20, 12, 16], [-74, 44, 14, 34, 21], [-75, 4, 14, 38, 15], [-74, -42, 14, 38, 27], [75, 44, 14, 34, 17], [76, 4, 14, 38, 25], [75, -42, 14, 38, 19], [-72, -92, 24, 12, 24], [-46, -93, 22, 14, 16], [-20, -94, 24, 14, 29], [8, -93, 26, 12, 19], [36, -94, 24, 14, 34], [64, -93, 24, 12, 18]]) {
      B.box(x, 0, z, w, h, d, 'city'); B.box(x, h, z, w + 0.3, 0.5, d + 0.3, 'hall_dark', seen); if (h > 24) B.box(x + w * 0.2, h + 0.5, z, 0.12, 5, 0.12, 'hall_dark', seen), B.box(x + w * 0.2, h + 5.5, z, 0.3, 0.3, 0.3, 'emissive_red', seen);
    }
  }

  const row = (x0, step, z, yaw, d) => Array.from({ length: 8 }, (_, k) => ({ x: x0 + k * step, z: z + (k % 2 ? d : 0), y: LEVEL, yaw }));
  return {
    cars, sills: [],
    // the storm: which way the wind blows the rain (m sideways for each it falls, x and z)
    storm: { wind: [0.16, -0.1] },
    // the aquarium: its water (x, z, x, z, from, to)
    tank: { box: [-5.9, 16.1, 5.9, 17.7, 0.55, 4.95], lamp: tankLamp },
    // (the rooms, for what is polished in them to mirror: x, z, x, z, from, to; tools/cook.cpp. The last four are what lies outside)
    rooms: [
      [-HX, 13, HX, HZ, 0, TOP], [-16, -19, 16, 13, 0, HIGH], [-20, -6, -16, 0, 0, LOW + 0.15], [16, -6, 20, 0, 0, LOW + 0.15], [-HX, -12, -20, 6, 0, LOW + 0.15], [-HX, 6, -20, 17, 0, LOW + 0.15], [-HX, -HZ, -20, -12, 0, LOW + 0.15],
      [20, -18, HX, 4, 0, LOW + 0.15], [20, 4, HX, 17, 0, LOW + 0.15], [20, -HZ, HX, -18, 0, LOW + 0.15], [-20, -HZ, 20, -24, 0, LOW + 0.15], [-20, -24, 20, -19, 0, LOW + 0.15],
      [-HX, 4, -20, 17, UP - 0.15, HIGH], [-HX, -12, -20, 4, UP - 0.15, HIGH], [-HX, -HZ, -20, -12, UP - 0.15, HIGH], [-20, -HZ, 20, -19, UP - 0.15, HIGH], [20, -14, HX, 4, UP - 0.15, HIGH], [20, -HZ, HX, -14, UP - 0.15, HIGH], [20, 4, HX, 17, UP - 0.15, HIGH],
      [-20, -6, -16, 0, UP - 0.15, HIGH], [16, -6, 20, 0, UP - 0.15, HIGH],
      [-60, HZ + 0.3, 60, 86, 0, 18], [-60, -86, 60, -HZ - 0.3, 0, 18], [-67, -HZ - 0.3, -HX - 0.3, HZ + 0.3, 0, 18], [HX + 0.3, -HZ - 0.3, 67, HZ + 0.3, 0, 18],
    ],
    ducts, blind: [[-20, -19, -16, -6], [-20, 0, -16, 13], [16, -19, 20, -6], [16, 0, 20, 13]],
    labels: [[-30, -10.6, 'Gallery'], [30, -16.4, 'Loading bay'], [0, -12.6, 'Show floor'], [0, 24.4, 'Concourse'], [-30, 15, 'Cloakroom'], [30, 13, 'Offices'], [-30, -26, 'Stores'], [30, -26.6, 'Plant room'], [0, -26.4, 'Dock'], [0, -21.6, 'Corridor'], [0, 47, 'South square'], [0, -46, 'Paddock'], [-43.6, -2, 'West yard'], [43.6, -14, 'East yard'], [-18, 6.6, 'Vent', 1], [18, 6.6, 'Vent', 1], [18, -12.6, 'Vent', 1]],
    // the second storey: its floor over the ground's, the flights (a: where one steps onto it, b: off it, hw: half its width), the lifts, and spots to hold up
    // there: x, z, and what they look at
    up: {
      y: UP, stairs: [{ a: [-14, 20.2], b: [-14, 30], hw: 1.9 }, { a: [14, 20.2], b: [14, 30], hw: 1.9 }, { a: [-25.6, -30.9], b: [-33, -30.9], hw: 0.8 }], lifts: LIFTS,
      spots: [[-14.4, -6.6, 0, -3], [-14.4, 0.8, 4, -3], [14.4, -6.6, 0, -3], [14.4, 0.8, -4, -3], [-3.6, -17.2, 0, 0], [3.6, -17.2, 0, 0], [-24.8, 15.6, -20, 26], [24.8, 15.6, 20, 26], [-20, 30.4, 0, 20], [20, 30.4, 0, 20], [0, 30.6, 0, 18], [-28, -4, -20, -3], [28, -4, 20, -3]],
    },
    lows, // where a duct is overhead: nobody stands up in it
    ends: [row(-6.3, 1.8, 57.4, 0, -1.5), row(-6.3, 1.8, -57.4, PI, 1.5)],
    sites: [{ name: 'A', x: 0, z: OZ, place: 'Stage' }, { name: 'B', x: 33.4, z: -13.6, place: 'Loading bay' }],
    more: {
      // whoever comes in comes in out here, on their own side
      squares: [[[-24, 51.6, 24, 58.6], [-24, 51.6, 24, 58.6], [-43.6, 41, -33, 58], [33, 41, 43.6, 58]], [[-24, -58.6, 24, -50.4], [-24, -58.6, 24, -50.4], [-43.6, -58, -33, -42], [33, -45, 43.6, -36]]],
      top: { y: LEVEL + HIGH + 0.33, spots: [[-29.8, 13, -29.8, 10], [30, -11.6, 29.6, -8.4], [-5.4, -23.4, -2, -26.6], [6.8, 1.4, 0, -3], [-6.8, -7, 0, -3], [-26.4, -5, -30, -5], [33.2, 9.6, 30, 9.6]] },
      belts, jets, heads, speakers, pots, beams: [[-36, TOP + 0.3, 30.6], [36, TOP + 0.3, 30.6], [-37, HIGH + 0.4, -30], [37, HIGH + 0.4, -30]],
      weather: 'Thunderstorm', breaker: [38.9, LEVEL, -21.65, 39.7, LEVEL + 1.35, -21.65],
    },
    // (as shared/harrow.js's)
    plan: [
      {
        // (the stage: held from the balconies and the four ways in; kept from behind what stands round it)
        hold: [[-14.4, -6.6, 3.6, 13, 1], [3.6, -17.2, 0, 10, 1], [14.4, 0.8, -3.6, 13, 1], [-3.4, -17.4, -3.6, 13], [11.4, -8.4, 3.6, 13], [-11.2, -9.6, -3.6, 13], [-17.4, -3, 0, 6], [17.4, -3, 0, 6]],
        ways: [[[-12.8, 33], [-8.8, 18.6], [-3.7, 11.4]], [[12.8, 33], [8.8, 18.6], [3.7, 11.4]], [[-21, 24], [-37, 27], [-30, 10], [-15, 0.6]], [[-30, 21], [-30, -2], [-17.6, -3]]],
        keep: [[-9.6, 6.6, 0, -3], [9.8, 5.4, 0, -3], [-12.4, -6, 0, -3], [12.6, 0.6, 0, -3], [-14.4, 0.8, 0, -3, 1], [14.4, -6.6, 0, -3, 1]],
      },
      {
        hold: [[37.6, -15.8, 36, 4], [30.8, -15.6, 20, -3], [36.2, -20.4, 34, -10], [24.8, -20.6, 25, -10], [38.2, -4.4, 40, -5], [27.6, -11.4, 20, -3], [22.4, -4.6, 20, -3]],
        ways: [[[12.8, 33], [29.8, 21], [35.8, 12], [36, 5.4]], [[43.6, 33], [43.6, 6], [42.4, -5]], [[12.8, 33], [30, 21], [22, 10], [24, 5]], [[3.7, 10.6], [11.4, 0], [18.4, -3]]],
        keep: [[37.8, 0.4, 33, -13], [24.4, -15.8, 33, -13], [25, -20, 33, -13], [36, 6, 33, -10], [37.8, -21, 33, -13], [43.4, -6.6, 38, -8]],
      },
    ],
    mid: [[-3.6, -17.2, 0, 0, 1], [3.6, -17.2, 3.6, 13, 1], [-3.4, -17.4, -3.6, 13], [4, -10.6, 3.6, 13], [-11.2, -9.6, -3.6, 13]],
  };
}
