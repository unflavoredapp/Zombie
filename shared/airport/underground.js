// Under the airport (airport.js): the Red Line's station and its tunnel out to the freeway, the pedestrian tunnel to the
// car parks, the walkway from Concourse C to the closed Concourse D with its moving walks and its great paper planes,
// the baggage tunnel between them, and the creek's culvert. One level, DOWN under the field, with a way in at each of
// layout.js's MOUTHS. It is what a mine is to the rest of the game (mine.js: the same baked fields, the same queries),
// so what walks, hears, looks and shoots down there needs to know nothing new; style: 'station' has the client
// tile it instead of drawing rock (client/render/mine.js).
import { CONT, ZONE } from '../defs.js';
import { mulberry32, clamp, smoothstep } from '../rng.js';
import { makeBox } from '../collision.js';
import { resample } from '../polyline.js';
import { levelQueries, CELL, FAR, STUB, MINE_R, MINE_H, PORTAL } from '../mine.js';
import { LEVEL, DOWN, MOUTHS, RAIL_DIR } from './layout.js';
import { strokes } from './letters.js';

const PI = Math.PI;
const STAIR = 0.5; // the grade of the ways down
const FOOT = DOWN / STAIR; // ...so they are down this far in
const Y = LEVEL - DOWN;
const BED = 0.42; // the track lies this far under the platform

export const STATION = { x: 578, z: -127, hw: 7.4, hl: 27, ry: Math.atan2(RAIL_DIR[0], RAIL_DIR[1]) };
const HALL = { x: MOUTHS.station.x + RAIL_DIR[0] * 16, z: MOUTHS.station.z + RAIL_DIR[1] * 16, hw: 5, hl: 4.6, ry: STATION.ry };
const at = (r, lx, lz) => [r.x + Math.cos(r.ry) * lx + Math.sin(r.ry) * lz, r.z - Math.sin(r.ry) * lx + Math.cos(r.ry) * lz];
const foot = (m, more = 0) => [m.x + m.d[0] * (FOOT + more), m.z + m.d[1] * (FOOT + more)];

// field: Conquest's level in place of the campaign's (airport/field.js)
export function digUnder({ heightAt, field = null }) {
  const F = field?.({ foot, at, STATION, HALL });
  const portals = Object.values(F?.mouths || MOUTHS).map((m) => ({ x: m.x, z: m.z, y: LEVEL, dx: m.d[0], dz: m.d[1], ry: Math.atan2(m.d[0], m.d[1]), zone: m.zone, cave: !!m.cave, name: m.name }));
  // ---- the ways: [points, half the width, name]. All of them on the level but the stairs at the mouths
  const wc = foot(MOUTHS.walkC);
  const wd = foot(MOUTHS.walkD);
  const mid = { x: (wc[0] + wd[0]) / 2, z: (wc[1] + wd[1]) / 2 };
  mid.ry = Math.atan2(wd[0] - wc[0], wd[1] - wc[1]);
  const bags = { x: 540, z: -92, hw: 8, hl: 11, ry: 0.35 };
  const plant = { x: 512, z: -48, hw: 6, hl: 7, ry: 0.35 };
  const shelter = { x: 428, z: 96, hw: 5, hl: 6, ry: 0.6 };
  const ways = (F?.ways || [
    [[at(STATION, 0, 25), [640, -95], [712, -64], [800, -62], [858, -112], foot(MOUTHS.rail, 6), foot(MOUTHS.rail)], 3.7, 'rail'],
    [[at(HALL, 0, -4), at(HALL, 0, 4), at(STATION, 0, -25)], 2.6, 'hall'],
    [[foot(MOUTHS.lots), foot(MOUTHS.lots, 72), [585, -97], at(STATION, -7, 4)], 2.2, 'lots'],
    [[wc, [mid.x, mid.z], wd], 2.7, 'walk'],
    [[at(HALL, -4, 0), [546, -112], [540, -92], [512, -48], [502, -4], [mid.x, mid.z]], 2.1, 'baggage'],
    [[foot(MOUTHS.drain), [330, 170], [346, 122], [428, 96], [470, 62], [mid.x, mid.z]], 1.9, 'culvert'],
  ]).map(([ctrl, hw, name]) => {
    const { x, z, n } = resample(ctrl);
    return { name, hw, n, x: Array.from(x), z: Array.from(z) };
  });
  const gallery = { ...mid, hw: 6.4, hl: 15 }; // where the walkway widens, for the planes
  const halls = [...(F?.bare ? [] : [[STATION, 'station'], [HALL, 'hall']]), ...(F?.rooms || [[bags, 'bags'], [plant, 'plant'], [shelter, 'shelter'], [gallery, 'gallery']])];
  const boxes = [...halls.map(([b]) => b), ...(F?.cars || [])];

  // ---- the baked fields, as mine.js bakes them
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  const grow = (x, z, r) => {
    x0 = Math.min(x0, x - r);
    x1 = Math.max(x1, x + r);
    z0 = Math.min(z0, z - r);
    z1 = Math.max(z1, z + r);
  };
  for (const w of ways) for (let i = 0; i < w.n; i++) grow(w.x[i], w.z[i], w.hw + FAR + 1);
  for (const b of boxes) grow(b.x, b.z, Math.hypot(b.hw, b.hl) + FAR + 1);
  for (const p of portals) grow(p.x - p.dx * STUB, p.z - p.dz * STUB, MINE_R + FAR + 1);
  const ox = Math.floor(x0);
  const oz = Math.floor(z0);
  const nx = Math.ceil((x1 - ox) / CELL) + 2;
  const nz = Math.ceil((z1 - oz) / CELL) + 2;
  const sd = new Float32Array(nx * nz).fill(FAR);
  const fl = new Float32Array(nx * nz).fill(Y);
  const stamp = (cx, cz, reach, dist, floor) => {
    for (let j = Math.max(0, Math.floor((cz - reach - oz) / CELL)); j <= Math.min(nz - 1, Math.ceil((cz + reach - oz) / CELL)); j++) {
      for (let i = Math.max(0, Math.floor((cx - reach - ox) / CELL)); i <= Math.min(nx - 1, Math.ceil((cx + reach - ox) / CELL)); i++) {
        const [x, z] = [ox + i * CELL, oz + j * CELL];
        const d = dist(x, z);
        const k = j * nx + i;
        if (d >= sd[k]) continue;
        sd[k] = d;
        fl[k] = floor(x, z);
      }
    }
  };
  const leg = (ax, az, ya, bx, bz, yb, r) => {
    const [ex, ez] = [bx - ax, bz - az];
    const el2 = ex * ex + ez * ez || 1;
    const t = (x, z) => clamp(((x - ax) * ex + (z - az) * ez) / el2, 0, 1);
    stamp((ax + bx) / 2, (az + bz) / 2, Math.sqrt(el2) / 2 + r + FAR, (x, z) => Math.hypot(x - ax - ex * t(x, z), z - az - ez * t(x, z)) - r, (x, z) => ya + (yb - ya) * t(x, z));
  };
  // (the stairs first, then what they lead to: where the two meet, the nearer wall wins)
  for (const p of portals) {
    leg(p.x - p.dx * STUB, p.z - p.dz * STUB, LEVEL, p.x, p.z, LEVEL, MINE_R);
    leg(p.x, p.z, LEVEL, p.x + p.dx * FOOT, p.z + p.dz * FOOT, Y, MINE_R);
  }
  if (!F?.bare) leg(...foot(MOUTHS.station), Y, ...at(HALL, 0, 0), Y, MINE_R);
  for (const w of ways) for (let i = 0; i + 1 < w.n; i++) leg(w.x[i], w.z[i], Y, w.x[i + 1], w.z[i + 1], Y, w.hw);
  for (const b of boxes) {
    const [c, s] = [Math.cos(b.ry), Math.sin(b.ry)];
    stamp(b.x, b.z, Math.hypot(b.hw, b.hl) + FAR, (x, z) => {
      const qx = Math.abs(c * (x - b.x) - s * (z - b.z)) - b.hw;
      const qz = Math.abs(s * (x - b.x) + c * (z - b.z)) - b.hl;
      return Math.hypot(Math.max(0, qx), Math.max(0, qz)) + Math.min(0, Math.max(qx, qz));
    }, () => Y);
  }
  // the beds of the two tracks, either side of the island platform; out in the tunnel the whole floor is that low
  const rail = ways[0];
  const inBed = (x, z) => {
    const [c, s] = [Math.cos(STATION.ry), Math.sin(STATION.ry)];
    const lx = Math.abs(c * (x - STATION.x) - s * (z - STATION.z));
    const lz = s * (x - STATION.x) + c * (z - STATION.z);
    return lz < -21 ? 0 : lz < 24 ? smoothstep(3.95, 4.3, lx) : lz < 60 ? smoothstep(24, 27.5, lz) : 1;
  };
  // (bare: a level of somebody else's, with none of the airport's own in it - shared/valley.js)
  if (!F?.bare) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [x, z] = [ox + i * CELL, oz + j * CELL];
    const k = j * nx + i;
    if (Math.abs(fl[k] - Y) > 1e-3 || sd[k] > 1) continue; // (fl is of single floats: never quite Y)
    const inBox = Math.hypot(x - STATION.x, z - STATION.z) < 40;
    let on = inBox;
    if (!on && x > 600) for (let q = 24; q < rail.n && !on; q += 2) on = Math.hypot(x - rail.x[q], z - rail.z[q]) < 5.2;
    if (on && (inBox ? Math.abs(Math.cos(STATION.ry) * (x - STATION.x) - Math.sin(STATION.ry) * (z - STATION.z)) < STATION.hw + 1 : true)) fl[k] = Y - BED * inBed(x, z);
  }

  const queries = levelQueries({ ox, oz, nx, nz, sd, fl, portals, heightAt });
  const depth = (x, z) => portals.reduce((d, p) => Math.min(d, Math.hypot(x - p.x, z - p.z)), Infinity);
  const line = (w) => ({ x: w.x, y: w.x.map((x, i) => queries.floorOf(x, w.z[i])), z: w.z, n: w.n, name: w.name, hw: w.hw });
  const lines = ways.map(line);
  const room = (b, kind) => ({ x: b.x, z: b.z, y: Y, r: Math.min(b.hw, b.hl), kind, dx: Math.sin(b.ry), dz: Math.cos(b.ry), box: b });
  return {
    style: 'station',
    // (a level of the big valley's has caves in it: rough rock, and low enough here and there to go on hands and knees)
    caveAt: F?.caveAt || null,
    lowAt: F?.lowAt || null,
    portals,
    main: lines[0],
    galleries: lines.slice(1),
    rooms: halls.map(([b, kind]) => room(b, kind)),
    jx: 0,
    length: lines.reduce((s, l) => s + l.n, 0),
    grid: { ox, oz, nx, nz, cell: CELL, sd, fl },
    ...queries,
    depth,
    under: (x, y, z) => queries.floorFor(x, z, y) === queries.floorFor(x, z, y),
    frames: [],
    dens: [],
  };
}

// What is down there, and the houses over the ways in. frames: [x, y, z, sx, sy, sz, ry, rz, kind] as minedress.js's,
// drawn with the walls and solid only where a collider is put down beside them. kind (client/render/mine.js FRAME_TINT):
// 1 rail, 2 sleeper, 3 yellow, 4 black tile, 5 white tile, 6 a lamp's tube, 7 sign blue, 8 steel, 9 concrete
// bare: only the houses over the ways in
export function dressUnder({ mine, seed, kit, bare = false }) {
  const { Builder, staticGrid } = kit;
  const rng = mulberry32(seed ^ 0x2b0c5);
  const sd = () => rng.int(0, 9999);
  const frame = (r, lx, ly, lz, sx, sy, sz, kind, ry = 0, rz = 0) => {
    const [x, z] = at(r, lx, lz);
    mine.frames.push([x, Y + ly, z, sx, sy, sz, r.ry + ry, rz, kind]);
  };
  const solid = (r, lx, lz, sx, h, sz, y = Y) => {
    const [x, z] = at(r, lx, lz);
    const c = makeBox(x, z, y, y + h, sx, sz, r.ry);
    c.tag = 'concrete';
    staticGrid.add(c);
  };
  const builder = (r, zone) => {
    const b = new Builder(r.x, r.z, r.ry, Y);
    b.zone = zone;
    return b;
  };
  const lamp = (b, lx, lz) => b.light(lx, 1.75, lz, 'lamp');
  // words on a wall, in letters of tile: from (lx, ly) of a frame r whose x runs along the wall
  const words = (r, text, cx, ly, lz, h, kind, flip = 1) => {
    for (const [a, b, len, ang] of strokes(text, h)) frame(r, cx + a * flip, ly + b, lz, len, h * 0.17, 0.05, kind, 0, ang * flip);
  };

  // ---- the houses over the mouths: a kerb of concrete and glass either side, a roof, a blue sign
  mine.portals.forEach((p, k) => {
    const b = new Builder(p.x, p.z, p.ry, p.y);
    b.zone = p.zone;
    const inner = MINE_R + PORTAL.LINER;
    const L = PORTAL.LEN + 0.6;
    const culvert = p.zone === ZONE.AP_CARGO;
    if (p.cave) {
      // a hole in the ground among boulders: the same walls, of rock
      for (const sx of [-1, 1]) {
        staticGrid.add(makeBox(b.wx(sx * (MINE_R + 0.15), L / 2), b.wz(sx * (MINE_R + 0.15), L / 2), p.y - 4.6, p.y + 1.1, 0.3, L, b.ry));
        for (let q = 0; q < 6; q++) b.box(sx * (inner + 0.55 + rng.range(0, 0.35)), -1.2 - (q > 3 ? 0.4 : 0), 0.2 + q * 1.6, 1.5, 2.2 + rng.range(0, 1), 1.9, 'cave_rock', { ry: rng.range(-0.3, 0.3), collide: false });
        b.box(sx * (inner + 0.4), -4.6, L / 2, 0.7, 4.7, L, 'cave_rock', { collide: false });
        b.box(sx * (inner + 1.7), -0.5, rng.range(0, 2), 1.6, rng.range(0.9, 1.6), 1.4, 'cave_rock', { ry: rng.range(0, 1.5) });
      }
      for (let q = 0; q < 4; q++) b.box(rng.range(-0.4, 0.4), 1.0 + rng.range(0, 0.3), 3.4 + q * 1.7, inner * 2 + 1.9, rng.range(0.7, 1.2), 2, 'cave_rock', { ry: rng.range(-0.12, 0.12), collide: false });
      b.roofSpan(0, L / 2 + 1, inner + 0.8, L / 2, 1.2, 0.3);
      return;
    }
    for (const sx of [-1, 1]) {
      b.box(sx * (inner + 0.3), -4.6, L / 2, 0.6, culvert ? 8 : 5.7, L, 'concrete');
      if (!culvert) b.box(sx * (inner + 0.3), 1.1, L / 2, 0.5, 2.3, L - 0.2, 'glass');
      staticGrid.add(makeBox(b.wx(sx * (MINE_R + 0.15), L / 2), b.wz(sx * (MINE_R + 0.15), L / 2), p.y - 4.6, p.y + 3.3, 0.3, L, b.ry));
    }
    b.box(0, -0.35, L + 0.2, inner * 2 + 1.2, 3.8, 0.5, 'concrete');
    b.box(0, 3.4, L / 2, inner * 2 + 1.6, 0.3, L + 0.9, 'concrete');
    b.roofSpan(0, L / 2, inner + 0.8, L / 2 + 0.4, 3.4, 0.3);
    if (!culvert) {
      b.box(0, 3.7, 0.2, 3.6, 0.8, 0.2, 'metal', { collide: false });
      b.prop('streetlight', 3.6, -2.4, PI, { seed: 0 });
      b.prop('trash_bin', -3.4, -1.2, 0, { seed: k });
      b.prop('paper_scatter', 0.4, -3, k, { nocollide: true, seed: k });
    }
    b.clear(0, 3, 10);
    b.clear(0, -5, 7);
    // (the first lamp, over the foot of the stairs, and one half way)
    const f = new Builder(p.x + p.dx * FOOT, p.z + p.dz * FOOT, p.ry, Y);
    f.light(0, 1.75, 0, 'lamp');
    // the steps: each a slab across the way, level, a line along its edge (what one walks on is the slope through the middle of them)
    const tread = 0.62;
    for (let s = 0.6; s < FOOT; s += tread) {
      const y = p.y - s * STAIR;
      mine.frames.push([p.x + p.dx * s, y - 0.17, p.z + p.dz * s, MINE_R * 2, 0.34, tread, p.ry, 0, culvert ? 8 : 9]);
      const e = s + tread / 2 - 0.03;
      mine.frames.push([p.x + p.dx * e, y + 0.003, p.z + p.dz * e, MINE_R * 2, 0.02, 0.07, p.ry, 0, culvert ? 8 : 3]);
    }
  });
  if (bare) return;

  // ---- the station: an island platform between two tracks, yellow along its edges, square columns down the middle
  {
    const S = STATION;
    const b = builder(S, ZONE.AP_STATION);
    for (const sx of [-1, 1]) {
      frame(S, sx * 3.85, 0.02, 1, 0.5, 0.05, 43, 3);
      for (const dx of [5.05, 6.45]) frame(S, sx * dx, -BED + 0.07, 1, 0.09, 0.14, 45, 1);
      for (let z = -21; z <= 23; z += 1.1) frame(S, sx * 5.75, -BED + 0.02, z, 2.3, 0.07, 0.25, 2);
      // the wall across each track: white tile, a black band down it, AIRPORT in yellow. Only where there is a wall: where a way
      // leaves the station the band stops either side of its mouth (it hung across the openings, halving them)
      const solidAt = (lz) => [-0.3, 0, 0.3].every((o) => mine.sdf(...at(S, sx * (S.hw + 0.45), lz + o)) > 0.2);
      for (let lz = -26, from = null; lz <= 26.01; lz += 0.25) {
        const wallHere = lz < 26 && solidAt(lz);
        if (wallHere) from ??= lz;
        else if (from !== null) {
          if (lz - from > 0.5) frame(S, sx * (S.hw - 0.05), 1.75, (from + lz) / 2, 0.06, 0.75, lz - from, 4);
          from = null;
        }
      }
      const wall = { x: S.x, z: S.z, ry: S.ry + PI / 2 };
      const room = (lz) => [-1.6, -0.8, 0, 0.8, 1.6].every((o) => solidAt(lz + o));
      for (const lz of [-20, -10, 0, 10, 20]) if (room(lz)) words(wall, 'AIRPORT', -lz, 1.5, sx * (S.hw - 0.12), 0.5, 3, sx < 0 ? 1 : -1);
    }
    for (let z = -20; z <= 20; z += 8) {
      frame(S, 0, 1.5, z, 0.7, 3, 0.7, 5);
      frame(S, 0, 1.6, z, 0.74, 0.5, 0.74, 4);
      solid(S, 0, z, 0.7, 3, 0.7);
      for (const sx of [-1, 1]) frame(S, sx * 2.2, 2.93, z + 4, 0.22, 0.08, 3.4, 6);
      if (Math.abs(z) < 21 && rng.chance(0.75)) lamp(b, (z / 8) & 1 ? 2.1 : -2.1, z + 4);
    }
    frame(S, 0, 2.55, -21.6, 3.4, 0.5, 0.1, 7);
    words({ x: S.x, z: S.z, ry: S.ry + PI }, 'EXIT', 0, 2.42, 21.7, 0.26, 5);
    b.prop('street_bench', 1.6, -12, PI / 2, { seed: 0 });
    b.prop('street_bench', -1.6, 4, -PI / 2, { seed: 1 });
    b.prop('street_bench', 1.6, 12, PI / 2, { seed: 2 });
    b.prop('trash_bin', -1.4, -8, 0, { seed: 1 });
    b.cont(CONT.DUFFEL, 2.6, -4, { prop: 'duffel_bag', ry: 1, nocollide: true, seed: sd() });
    b.cont(CONT.DUFFEL, -2.4, 14.4, { prop: 'duffel_bag', ry: 2, nocollide: true, seed: sd() });
    b.cont(CONT.AMMO_BOX, 2.3, 18, { prop: 'military_crate', ry: PI / 2, seed: sd() });
    b.prop('sandbags', -2.2, 20.6, 0.1, { seed: 0 });
    b.prop('sandbags', 2.2, 21.4, -0.1, { seed: 1 });
    for (const [x, z, t] of [[-2.6, -14, 'suitcases'], [2.4, 7, 'suitcases'], [-1.8, 9, 'skeleton'], [2.3, -17, 'corpse'], [0.9, 1.4, 'litter'], [-2.4, 17, 'blood_pool']]) b.prop(t, x, z, x + z, { nocollide: true, seed: sd() });
    for (const [x, z] of [[-2.6, -5], [2.6, 3], [-2.4, 12], [2.4, -9.5]]) b.loot(x, z);
    // the train that never left: two cars of it, dark, along the far track
    for (const lz of [-9, 11]) {
      b.box(5.75, -BED + 0.5, lz, 2.5, 2.35, 18.6, 'metal');
      for (let k = -3; k <= 3; k++) b.box(4.47, 1.15 - BED + 0.2, lz + k * 2.5, 0.05, 0.95, 1.7, 'dark', { collide: false });
      b.box(4.46, 0.9 - BED, lz, 0.05, 0.22, 18.4, 'rust', { collide: false });
      b.box(5.75, -BED, lz - 6, 1.9, 0.5, 2.6, 'rust');
      b.box(5.75, -BED, lz + 6, 1.9, 0.5, 2.6, 'rust');
    }
  }
  {
    // the ticket hall: the machines, the gates
    const b = builder(HALL, ZONE.AP_STATION);
    b.prop('vending_machine', -3.6, 3.9, 0, { seed: 0 });
    b.prop('vending_machine', 3.6, 3.9, 0, { seed: 1 });
    b.prop('turnstiles', 1.5, 1.4, 0, { seed: 0 });
    b.prop('newspaper_box', 4.3, -3, PI / 2, { seed: 0 });
    b.cont(CONT.LOCKER, 4.55, 0.4, { prop: 'locker', ry: PI / 2, seed: sd() });
    b.loot(-3, -3);
    lamp(b, 0, 0);
    frame(HALL, 0, 2.62, 3.4, 4.2, 0.42, 0.1, 7);
  }
  const has = (kind) => mine.rooms.some((r) => r.kind === kind);
  const roomOf = (kind) => mine.rooms.find((r) => r.kind === kind).box;
  {
    // the baggage hall: the belts, what was on them
    const R = roomOf('bags');
    const b = builder(R, ZONE.AP_TERMINAL);
    for (const lx of [-4.8, 4.8]) {
      b.box(lx, 0, 0, 1.3, 0.7, 13, 'metal');
      b.box(lx, 0.7, 0, 1.1, 0.06, 13, 'tire', { collide: false });
      for (let z = -5; z <= 5; z += 2.6) b.prop('suitcases', lx + 1.4 * Math.sign(-lx), z + rng.range(-0.4, 0.4), rng.range(0, 6), { nocollide: true, seed: sd() });
    }
    b.prop('baggage_cart', 0.6, 8.4, 0.2, { seed: 0 });
    b.prop('baggage_cart', -2.6, -8.4, 1.3, { seed: 1 });
    b.cont(CONT.FREIGHT, 6.6, 9.2, { prop: 'crate', ry: 0.2, seed: sd() });
    b.cont(CONT.LOCKER, -7.5, 8.6, { prop: 'locker', ry: -PI / 2, seed: sd() });
    b.cont(CONT.DUFFEL, 6.6, -9, { prop: 'duffel_bag', ry: 2, nocollide: true, seed: sd() });
    b.prop('barrel', 6.8, 6, 0, { seed: 2 });
    b.light(6.8, 1, 6, 'embers');
    for (const z of [-6, 5]) lamp(b, 0, z);
    b.loot(6.9, 0);
    b.loot(-7, -4);
  }
  {
    // the plant room
    const R = roomOf('plant');
    const b = builder(R, ZONE.AP_TERMINAL);
    b.prop('generator', 4.4, 4, PI / 2, { seed: 0 });
    b.prop('power_transformer', 4.3, -4.2, PI / 2, { seed: 0 });
    b.cont(CONT.TOOLBOX, -4.6, 5.4, { prop: 'toolbox', ry: 1, nocollide: true, seed: sd() });
    b.cont(CONT.SHELF, -5.5, -3.6, { prop: 'shelf', ry: -PI / 2, seed: sd() });
    b.prop('barrel', 5, 0.6, 0, { seed: 1 });
    b.loot(-4.2, 3);
    lamp(b, 0, 0);
  }
  if (has('shelter')) {
    // where the last of the staff held out, off the culvert: what they had is still here
    const R = roomOf('shelter');
    const b = builder(R, ZONE.AP_CONC_C);
    b.prop('field_cot', -3.8, -4, 0, { seed: 0 });
    b.prop('field_cot', -3.8, 4, 0, { seed: 1 });
    b.cont(CONT.STRONGBOX, 4.1, 5, { prop: 'strongbox', ry: PI / 2, seed: 0 });
    b.cont(CONT.AMMO_BOX, 3.9, -4.8, { prop: 'military_crate', ry: PI / 2, seed: sd() });
    b.cont(CONT.CRATE, 0, 5.2, { prop: 'crate', ry: 0.1, seed: sd() });
    b.prop('skeleton', 1.6, 3, 2, { nocollide: true, seed: 0 });
    b.prop('barrel', 3.8, -1.6, 0, { seed: 2 });
    b.light(3.8, 1, -1.6, 'embers');
    b.loot(-2.6, 0);
    b.partSpot(-3.6, 0.4);
  }
  if (has('gallery')) {
    // the gallery on the walkway: four planes of folded aluminium over the moving walks, the frieze down its walls
    const R = roomOf('gallery');
    const b = builder(R, ZONE.AP_CONC_D);
    for (const [lx, lz, turn, s] of [[-3.6, -9, 0.5, 1.3], [3.4, -3, -0.4, 1.6], [-3.2, 4, 0.2, 1.7], [3.7, 10, -0.7, 1.2]]) {
      // (each wing in four lengths, narrow at the nose and wide at the tail; the fold hangs under them)
      for (let k = 0; k < 4; k++) {
        const half = (0.1 + k * 0.13) * s;
        const back = (k - 1.5) * 0.46 * s;
        for (const side of [-1, 1]) {
          const [ox, oz] = [side * half, back];
          frame(R, lx + Math.cos(turn) * ox + Math.sin(turn) * oz, 2.42 + half * 0.28, lz - Math.sin(turn) * ox + Math.cos(turn) * oz, half * 2, 0.035, 0.48 * s, 8, turn, side * 0.28);
        }
      }
      frame(R, lx, 2.28, lz, 0.04, 0.3, 1.8 * s, 8, turn);
    }
    for (const sx of [-1, 1]) for (let z = -13; z <= 13; z += 3.7) {
      frame(R, sx * (R.hw - 0.05), 1.9, z, 0.05, 0.16, 2.2, 8);
      frame(R, sx * (R.hw - 0.05), 1.9, z + 0.3, 0.05, 1.1, 0.34, 8, 0, 0);
    }
    b.prop('street_bench', -5.7, 0, -PI / 2, { seed: 0 });
    b.prop('vending_machine', 5.8, 5.4, PI / 2, { seed: 2 });
    b.cont(CONT.DUFFEL, 5, -8, { prop: 'duffel_bag', ry: 1, nocollide: true, seed: sd() });
    b.cont(CONT.CABINET, -5.9, 9, { prop: 'cabinet', ry: -PI / 2, seed: sd() });
    b.loot(5, 0);
    b.loot(-5, -5);
    for (const z of [-9, 1, 11]) lamp(b, 0, z);
  }

  // ---- down the ways: the lamps that still burn, the moving walk, the rails, what was dropped
  for (const l of [mine.main, ...mine.galleries]) {
    const zone = { rail: ZONE.AP_STATION, hall: ZONE.AP_STATION, lots: ZONE.AP_LOTS, walk: ZONE.AP_CONC_C, baggage: ZONE.AP_TERMINAL, culvert: ZONE.AP_CARGO }[l.name];
    const inRoom = (x, z, pad) => mine.rooms.some(({ box: r }) => Math.abs(Math.cos(r.ry) * (x - r.x) - Math.sin(r.ry) * (z - r.z)) < r.hw + pad && Math.abs(Math.sin(r.ry) * (x - r.x) + Math.cos(r.ry) * (z - r.z)) < r.hl + pad);
    const frameAt = (i) => {
      const a = Math.max(0, i - 1);
      const c = Math.min(l.n - 1, i + 1);
      return { x: l.x[i], z: l.z[i], ry: Math.atan2(l.x[c] - l.x[a], l.z[c] - l.z[a]) };
    };
    for (let i = 1; i < l.n - 1; i++) {
      const f = frameAt(i);
      const free = !inRoom(f.x, f.z, 0.5);
      if (l.name === 'rail' && i > 1) {
        const drop = l.y[i] - Y;
        if (drop > -BED + 0.05 && i < 20) continue;
        const one = l.n - i < 14; // (the two tracks draw together under the last of it: one bore to the mouth)
        for (const c of one ? [0] : [-1.85, 1.85]) {
          for (const dx of [-0.7, 0.7]) frame(f, c + dx, drop + 0.1, 0, 0.09, 0.14, 1.08, 1);
          frame(f, c, drop + 0.03, 0, 2.3, 0.07, 0.25, 2);
        }
      }
      if (!free) continue;
      if (l.name === 'walk') for (const c of [-1.35, 1.35]) {
        frame(f, c, 0.02, 0, 1.3, 0.05, 0.96, 4);
        if (c < 0) frame(f, c - 0.7, 0.45, 0, 0.12, 0.9, 1.04, 8);
      }
      if (i % (l.name === 'culvert' ? 26 : 12) === 6 && rng.chance(l.name === 'walk' || l.name === 'lots' ? 0.9 : 0.6)) {
        const b = builder(f, zone);
        b.light(0, 1.75 + (l.y[i] - Y), 0, 'lamp');
        frame(f, 0, 2.93 + (l.y[i] - Y), 0, 0.24, 0.08, 2.4, 6);
      }
      if (i % 17 === 9) {
        const b = builder(f, zone);
        b.y0 = l.y[i];
        const side = rng.chance(0.5) ? 1 : -1;
        const lx = side * (l.hw - 0.75);
        const r = rng();
        if (r < 0.3) b.cont(CONT.DUFFEL, lx, 0, { prop: 'duffel_bag', ry: rng.range(0, 6), nocollide: true, seed: sd() });
        else if (r < 0.55 && l.hw > 2) b.cont(l.name === 'culvert' ? CONT.CRATE : CONT.CABINET, side * (l.hw - 0.5), 0, { prop: l.name === 'culvert' ? 'crate' : 'cabinet', ry: side * PI / 2, seed: sd() });
        else b.loot(lx, 0);
        b.prop(['suitcases', 'skeleton', 'paper_scatter', 'corpse', 'litter'][rng.int(0, 4)], -lx * 0.7, 3, rng.range(0, 6), { nocollide: true, seed: sd() });
      }
    }
  }
  // ---- where the dead stand about down there
  for (const { box: r } of mine.rooms) for (let k = 0; k < Math.min(12, Math.round((r.hw * r.hl) / 14) + 2); k++) {
    const [x, z] = at(r, rng.range(-1, 1) * Math.min(2.6, r.hw - 2), rng.range(-1, 1) * (r.hl - 2));
    mine.dens.push({ x, y: mine.floorOf(x, z), z });
  }
  for (const l of [mine.main, ...mine.galleries]) for (let i = 20 + rng.int(0, 8); i < l.n - 18; i += rng.int(6, 13)) mine.dens.push({ x: l.x[i], y: l.y[i], z: l.z[i] });
}
