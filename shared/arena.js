// The maps people fight each other on: act 5 (shared/acts.js), one of two by the world's seed (shared/deathmatch.js mapOf), and the
// same from either end: whatever stands at (x, z) stands at (-x, -z) turned about, so neither team has the better half (put).
//
// Breaker's Yard: a beach where ships are cut up, a yard 54 m by 38 inside a fence of rusted plate, the middle of a freighter lying askew across it with its sides
// cut through, a lane either side of her, and what came off her stacked for cover.
// The Brickworks: 50 m by 38 inside a wall, a chimney in the middle, a round kiln to fight through at two corners and a drying shed at
// the other two.
//
// What is played on it is server/deathmatch.js. world.arena is what that needs: where each team comes in, and spots to fight over.
import { ZONE } from './defs.js';
import { MAPS, mapOf } from './deathmatch.js';
import { mulberry32 } from './rng.js';
import { createKit } from './worldkit.js';
import { WORLD } from './acts.js';
import { oldtown, townGround, TOWN } from './oldtown.js';
import { POS_SCALE_WIDE } from './protocol.js';
import { groundQueries } from './worldquery.js';
import { heightSampler } from './heightfield.js';
import { GRID_STEP } from './constants.js';

export const ARENA_SIZE = 256;
const HALF = ARENA_SIZE / 2;
const N = ARENA_SIZE / GRID_STEP + 1;
const LEVEL = 3;
const SIZES = [{ hx: 27, hz: 19 }, { hx: 25, hz: 19 }]; // half of each, inside its walls
const { PI } = Math;
const HULL = 0.36; // how far askew she lies (rad)

// what is built on each: (kit's builder, put, lists, its size) -> { xs: where along an end they come in, sx: how far out, posts: spots to fight over }
function breakersYard({ B, put, parts, lights, SIZE }) {
  // ---- the fence: plate on posts, too high to see over
  for (const s of [-1, 1]) {
    B.box(0, 0, s * (SIZE.hz + 0.2), SIZE.hx * 2 + 0.8, 5, 0.4, 'rust');
    B.box(s * (SIZE.hx + 0.2), 0, 0, 0.4, 5, SIZE.hz * 2, 'rust');
    for (let x = -24; x <= 24; x += 6) B.box(x, 0, s * (SIZE.hz - 0.08), 0.24, 5.3, 0.16, 'metal');
    for (let z = -16; z <= 16; z += 8) B.box(s * (SIZE.hx - 0.08), 0, z, 0.16, 5.3, 0.24, 'metal');
  }

  // ---- the hull: her sides, cut through on opposite quarters, both ends open, and a bulkhead across the middle
  const h = B.sub(0, 0, HULL);
  const L = 9;
  const W = 4.2;
  const side = (s) => {
    const gap = [s * 2.6, s * 5.2].sort((a, b) => a - b);
    const run = (a, b) => h.box((a + b) / 2, 0, s * W, b - a, 4.6, 0.34, 'rust');
    run(-L, gap[0]);
    run(gap[1], L);
    h.box((gap[0] + gap[1]) / 2, 3, s * W, gap[1] - gap[0], 1.6, 0.34, 'rust'); // (the plate left over the cut)
    for (let x = -8; x <= 8; x += 2) if (x < gap[0] - 0.2 || x > gap[1] + 0.2) h.box(x, 0, s * (W - 0.27), 0.16, 4.6, 0.2, 'metal'); // her frames
    h.box(0, 4.6, s * W, L * 2, 0.16, 0.5, 'metal');
  };
  side(1);
  side(-1);
  for (const s of [-1, 1]) h.box(0, 0, s * 2.65, 0.3, 4.6, 2.8, 'metal');
  h.box(0, 2.3, 0, 0.3, 2.3, 2.5, 'metal'); // over the hatch
  for (const x of [-6, -3, 3, 6]) h.box(x, 4.45, 0, 0.3, 0.3, W * 2, 'metal'); // her deck beams, the deck gone
  // her engine, in two
  for (const s of [-1, 1]) {
    h.box(s * 5.4, 0, -s * 2.3, 2.4, 1.15, 1.3, 'metal');
    h.box(s * 5.4, 1.15, -s * 2.3, 1.5, 0.3, 0.8, 'rust');
  }

  // ---- the lanes
  put(-11, -12.6, 0.2, (b) => {
    // plate off her sides, stacked
    for (let k = 0; k < 4; k++) b.box(0, k * 0.3, 0, 3.4 - (k % 2) * 0.2, 0.26, 1.7 - (k % 3) * 0.12, k % 2 ? 'rust' : 'metal', { collide: false });
  });
  put(-11, -12.6, 0.2, (b) => staticBox(b, 0, 0, 0, 3.4, 1.16, 1.7));
  put(3.5, -13.2, 0, (b) => {
    // the winch house: a block to go round
    b.box(0, 0, 0, 4.4, 3, 3, 'tin');
    b.box(0, 3, 0, 4.8, 0.18, 3.4, 'rust');
    b.box(0, 0.9, 1.53, 1.6, 1.1, 0.06, 'metal', { collide: false });
    b.cyl(-3.1, 0, 0.4, 0.75, 1.3, 'rust', { sides: 16 }); // the drum, and its cheeks
    b.cyl(-3.1, 1.3, 0.4, 0.95, 0.12, 'metal', { sides: 16 });
  });
  put(-16.5, -5.2, 0.5, (b) => {
    // her propeller, laid on its hub: low blades to step over, a hub to crouch behind
    b.cyl(0, 0, 0, 0.8, 1.35, 'metal', { sides: 14 });
    b.cyl(0, 1.35, 0, 0.42, 0.35, 'rust', { sides: 12 });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      b.box(Math.cos(a) * 1.7, 0.12, -Math.sin(a) * 1.7, 2.1, 0.2, 0.95, 'metal', { ry: a });
    }
  });
  put(11.5, -8.6, -0.55, (b) => {
    // a curve of her side stood on end, propped
    b.box(0, 0, 0, 5.2, 3.3, 0.26, 'rust');
    b.box(-1.6, 0, 0.7, 0.2, 2, 1.2, 'metal');
    b.box(1.6, 0, 0.7, 0.2, 2, 1.2, 'metal');
  });
  put(-3.5, -7.4, 0.36, (b) => b.box(0, 0, 0, 2.6, 1.15, 0.9, 'concrete')); // the blocks she was cut down onto
  put(8.2, -16.6, 0, (b) => b.box(0, 0, 0, 2.2, 1.2, 1.2, 'concrete'));
  // ---- the screens each end comes in behind
  put(-20.5, 5.5, 0, (b) => {
    b.box(0, 0, 0, 0.3, 3.2, 7, 'tin');
    b.box(0, 0, -3.6, 0.5, 3.4, 0.3, 'metal');
    b.box(0, 0, 3.6, 0.5, 3.4, 0.3, 'metal');
  });
  put(-20.5, -10.5, 0, (b) => b.box(0, 0, 0, 0.3, 3.2, 5.5, 'tin'));
  put(-20.8, -2.4, 0, (b) => b.box(0, 0, 0, 1, 1.15, 2.2, 'concrete'));

  // ---- what lies about
  const D = [['barrel', -8.5, -17.4, 0], ['barrel', -7.6, -17.9, 1], ['tire_pile', -23.6, 15.6, 0.4], ['pallet', -14.6, -16.4, 0.3], ['crate', 14.8, -16.2, 0.2]];
  for (const [t, x, z, ry] of D) put(x, z, ry, (b) => b.prop(t, 0, 0, 0, { seed: 40 }));
  put(-17.4, -14.8, 0, (b) => {
    b.cyl(0, 0, 0, 0.34, 0.95, 'rust', { sides: 12 });
    lights.push({ x: b.wx(0, 0), y: LEVEL + 1.2, z: b.wz(0, 0), kind: 'embers' });
  });
  for (const [x, z] of [[-23, 0], [23, 0]]) lights.push({ x, y: LEVEL + 4.4, z, kind: 'lamp' });

  // ---- past the fence, to be seen over it: the ships still waiting, and the crane that lifts them
  const far = { collide: false };
  const S = B.sub(-8, -46, 0.12);
  S.box(0, 0, 0, 74, 13, 13, 'rust', far);
  S.box(0, 13, 0, 74.6, 0.8, 13.6, 'metal', far);
  S.box(-25, 13.8, 0, 13, 9, 10, 'concrete', far);
  S.cyl(-25, 22.8, 0, 2.2, 6, 'rust', far);
  const T = B.sub(26, 50, -0.3);
  T.box(0, 0, 0, 52, 11, 12, 'metal', far);
  T.box(16, 11, 0, 11, 8, 9, 'concrete', far);
  const C = B.sub(46, -14, 0.5);
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) C.box(x, 0, z, 0.9, 22, 0.9, 'metal', far);
  C.box(0, 22, 0, 10, 2.6, 10, 'tin', far);
  C.box(-17, 23.4, 0, 40, 1.2, 1.4, 'metal', far);
  C.box(-33, 9, 0, 0.12, 14.4, 0.12, 'metal', far);

  function staticBox(b, lx, ly, lz, sx, sy, sz) {
    // (a stack stands as one thing: its plates are drawn, this is what is walked into)
    b.box(lx, ly, lz, sx, sy, sz, 'metal');
    parts.pop();
  }

  const xs = [-16.5, -12.5, -8.5, -4.5, 4, 8, 12, 16];
  return { xs, sx: 24.4, posts: [[0, -10.6], [-6, -15.4], [-13.4, -9], [15.6, -12.6], [6.8, -9.6], [-17.6, 1], [-14, 8], [-6.5, 1.6], [-4.6, 5.4], [18, -4]] };
}

function brickworks({ B, put, lights, SIZE }) {
  // ---- the wall round the works, and its piers
  for (const s of [-1, 1]) {
    B.box(0, 0, s * (SIZE.hz + 0.25), SIZE.hx * 2 + 1, 4.4, 0.5, 'brick');
    B.box(s * (SIZE.hx + 0.25), 0, 0, 0.5, 4.4, SIZE.hz * 2, 'brick');
    B.box(0, 4.4, s * (SIZE.hz + 0.25), SIZE.hx * 2 + 1.3, 0.16, 0.8, 'concrete');
    B.box(s * (SIZE.hx + 0.25), 4.4, 0, 0.8, 0.16, SIZE.hz * 2, 'concrete');
    for (let x = -20; x <= 20; x += 8) B.box(x, 0, s * (SIZE.hz - 0.1), 0.7, 4.7, 0.3, 'brick');
    for (let z = -12; z <= 12; z += 8) B.box(s * (SIZE.hx - 0.1), 0, z, 0.3, 4.7, 0.7, 'brick');
  }

  // ---- the chimney in the middle of it, and the flues that ran to it from either kiln: low enough to shoot over
  B.box(0, 0, 0, 3.6, 3.4, 3.6, 'brick', { ry: PI / 4 });
  B.box(0, 3.4, 0, 3.9, 0.22, 3.9, 'concrete', { ry: PI / 4 });
  B.cyl(0, 3.6, 0, 1.25, 17, 'brick', { sides: 12 });
  B.cyl(0, 20.6, 0, 1.45, 0.6, 'concrete', { sides: 12 });
  put(-4.3, 3.5, 0.68, (b) => b.box(0, 0, 0, 3.4, 1.1, 1, 'brick'));

  // ---- a round kiln to each end: eight sides, a door toward the chimney and one toward its own end, the fire out in it
  put(-11.5, 8.8, 0, (b) => {
    const R = 4.7;
    const W = 2 * R * Math.tan(PI / 8) + 0.36;
    for (let k = 0; k < 8; k++) {
      const a = (k * PI) / 4 + PI / 8;
      const s = b.sub(Math.cos(a) * R, Math.sin(a) * R, PI / 2 - a);
      // (its doors: the side that looks on the chimney, and the one across from it)
      if (k === 6 || k === 3) {
        for (const e of [-1, 1]) s.box(e * (W / 2 - 0.55), 0, 0, 1.1, 3.1, 0.6, 'brick');
        s.box(0, 2.35, 0, W - 2.2, 0.75, 0.6, 'brick');
      } else s.box(0, 0, 0, W, 3.1, 0.6, 'brick');
      s.box(0, 1.5, 0.36, W, 0.12, 0.14, 'metal', { collide: false }); // (the iron band round it)
    }
    b.cone(0, 3.1, 0, 5.5, 2.6, 'brick', 8, { ry: 0 });
    b.cyl(0, 5.3, 0, 0.9, 1.1, 'brick', { sides: 10, collide: false });
    b.box(0.2, 0, -0.1, 2, 1.15, 1.5, 'brick'); // what was being fired when it stopped
    lights.push({ x: b.wx(1.9, 1.7), y: LEVEL + 1.2, z: b.wz(1.9, 1.7), kind: 'embers' });
    b.cyl(1.9, 0, 1.7, 0.34, 0.95, 'rust', { sides: 12 });
  });

  // ---- a drying shed across from it: a tin roof on posts, open all round but for its back, racks of brick under it
  put(-11.5, -10, 0, (b) => {
    for (const x of [-6, -2, 2, 6]) for (const z of [-3, 3]) b.box(x, 0, z, 0.28, 3, 0.28, 'wood');
    b.box(0, 3, 0, 13.2, 0.16, 7.2, 'tin');
    for (const x of [-6, -2, 2, 6]) b.box(x, 2.78, 0, 0.2, 0.22, 6.6, 'wood', { collide: false });
    b.box(-4, 0, -3, 3.6, 2.7, 0.14, 'tin');
    b.box(4, 0, 3, 3.6, 2.7, 0.14, 'tin');
    b.box(-3.6, 0, 0.7, 3.2, 1.5, 1, 'brick');
    b.box(1.2, 0, -1, 1, 1.5, 2.6, 'brick');
    b.box(5, 0, -0.6, 1.6, 1.1, 1, 'brick');
  });

  // ---- stacks of brick down the lanes, and the walls each end comes in behind
  for (const [x, z, ry, w, h, d] of [[-1.2, 14.6, 0.1, 3, 1.2, 1.3], [2.4, 11.6, -0.25, 1.4, 2.3, 1.4], [-3.4, -7.6, 0.3, 2.4, 1.15, 1.1], [-19, 1.2, 0, 0.6, 2.9, 5], [-18.6, 16.4, 0, 1.2, 1.2, 2.2], [-19, -10.5, 0, 0.6, 2.9, 4.4], [-13.6, -1.2, 0.2, 1.3, 1.2, 2.8]]) put(x, z, ry, (b) => b.box(0, 0, 0, w, h, d, 'brick'));
  for (const [t, x, z, ry] of [['pallet', -2.6, 16.9, 0.3], ['barrel', -20.4, 18, 0], ['crate', -6.2, -17.6, 0.2], ['tire_pile', -23.4, -17.4, 0.5]]) put(x, z, ry, (b) => b.prop(t, 0, 0, 0, { seed: 40 }));
  for (const [x, z] of [[-21, -1], [21, 1], [0, 18.6], [0, -18.6]]) lights.push({ x, y: LEVEL + 4, z, kind: 'lamp' });

  // ---- past the wall: the rest of the works, and its other chimneys
  const far = { collide: false };
  for (const [x, z, w, h, d] of [[-10, -42, 46, 9, 14], [34, -36, 18, 6, 10], [12, 44, 54, 7, 14], [52, 10, 14, 8, 40]]) {
    B.box(x, 0, z, w, h, d, 'brick', far);
    B.box(x, h, z, w + 0.8, 0.5, d + 0.8, 'tin', far);
  }
  for (const [x, z, h] of [[-26, -44, 30], [4, -46, 34], [30, 46, 28], [54, 22, 32]]) {
    B.cyl(x, 0, z, 1.9, h, 'brick', { sides: 12, ...far });
    B.cyl(x, h, z, 2.15, 0.8, 'concrete', { sides: 12, ...far });
  }
  return { xs: [-16, -12, -8, -4, 3.5, 7.5, 11.5, 15.5], sx: 22.6, posts: [[-5.2, 0.2], [-11.5, 6.2], [-16.6, -8], [-9.8, -7.6], [-3.5, 12.6], [3.8, 14.8], [-15.6, 2.2], [-20.6, 8.6], [-6.4, -13.6], [-4.2, -10.8]] };
}

export function createArena(seed, act = WORLD.ARENA) {
  const bomb = act === WORLD.BOMB; // (Search and Destroy's own: oldtown.js)
  const map = bomb ? 0 : mapOf(seed);
  const SIZE = bomb ? TOWN : SIZES[map];
  const name = bomb ? TOWN.name : MAPS[map];
  const rng = mulberry32((seed ^ 0x51ab7) >>> 0);
  // flat inside the fence, and low dunes past it
  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * GRID_STEP - HALF;
    const z = j * GRID_STEP - HALF;
    const out = Math.max(0, Math.max(Math.abs(x) - SIZE.hx, Math.abs(z) - SIZE.hz) - 5);
    heights[j * N + i] = LEVEL + (bomb ? townGround(x, z) : 0) + Math.min(1, out / 30) * (2.2 + 2 * Math.sin(x * 0.07 + 1) * Math.cos(z * 0.06));
  }
  const heightAt = heightSampler(heights, N, HALF);
  const kit = createKit({ rng, heightAt, half: HALF });
  const { staticGrid, structGrid, parts, props, lights, roofs } = kit;
  const B = new kit.Builder(0, 0, 0, LEVEL);
  B.zone = ZONE.YARD;
  // the same thing at both ends
  const put = (x, z, ry, fn) => {
    fn(B.sub(x, z, ry), 0);
    fn(B.sub(-x, -z, ry + Math.PI), 1);
  };

  const at = (bomb ? oldtown : map ? brickworks : breakersYard)({ B, put, parts, lights, SIZE, LEVEL });
  // ---- where they come in, and what they go for
  const ends = at.ends || [[], []];
  for (const z of at.xs || []) {
    ends[0].push({ x: -at.sx, z, yaw: -PI / 2 });
    ends[1].push({ x: at.sx, z: -z, yaw: PI / 2 });
  }
  const posts = at.plan ? at.plan.flatMap((p) => [...p.hold, ...p.keep]).map(([x, z]) => ({ x, z })) : at.posts.flatMap(([x, z]) => [{ x, z }, { x: -x, z: -z }]);
  const zone = { id: ZONE.YARD, x: 0, z: 0, ry: 0, h: LEVEL, flat: 32, clear: 40, blend: 4, dirt: 1, name };
  const { floorAt, rayTerrain } = groundQueries({ heightAt, mine: null, rail: null, ceiling: LEVEL + 8 });
  const road = { pts: Float32Array.from([-60, 70, 60, 70]), hs: Float32Array.from([heightAt(-60, 70), heightAt(60, 70)]), kind: 1, width: 3, name: 'Beach track', length: 120, spans: [] };
  const flat = new Float32Array(N * N).fill(99);
  return {
    seed, kind: act, size: ARENA_SIZE, half: HALF, gridN: N, posScale: POS_SCALE_WIDE,
    heights, roadDist: flat, roadKind: new Uint8Array(N * N), heightAt, floorAt, mine: null,
    arena: { hx: SIZE.hx, hz: SIZE.hz, map, name, spawns: ends, posts, level: LEVEL, sills: at.sills || [], ...(bomb && { bomb: { sites: at.sites, plan: at.plan, mid: at.mid } }) },
    clinic: null, darks: [], darkAt: () => 0, fair: null, rail: null,
    roadDistAt: () => 99, roadKindAt: () => 0, rayTerrain, isDeepWater: () => false,
    zoneAt: () => ZONE.YARD, zones: [zone], zoneById: { [ZONE.YARD]: zone }, roads: [road], highway: road,
    lake: null, ponds: [], river: null, creek: null, landmarks: [], marks: [], sea: null,
    lakeAt: () => -1e6, reachAt: (x, z) => Math.abs(x) < SIZE.hx && Math.abs(z) < SIZE.hz, cliffAt: () => -1e6, forestAt: () => 0, strips: [],
    walls: [], paved: [], tunnels: [],
    trees: new Float32Array(0), rocks: new Float32Array(0), ships: [], crags: new Float32Array(0), bushes: new Float32Array(0),
    parts, props, lights, roofs, staticGrid, structGrid, colliderGrids: [staticGrid, structGrid],
    lootSpawns: [], containers: [], partSpots: [], openings: [], openingNear: () => null,
    sites: [], resourceSpawns: [], hordeSpawns: ends.flat().map(({ x, z }) => ({ x, z })), crowds: [],
    spawnPoints: ends.flat().map(({ x, z }) => ({ x, z })), startCrates: [], start: { ...posts[0] },
    car: { x: 0, z: 100, y: heightAt(0, 100), ry: 0, fall: true },
    cemetery: null, bridge: null, runway: null, city: null, farms: [], homes: [],
  };
}
