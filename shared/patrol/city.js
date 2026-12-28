// Port Alder (map 9, shared/acts.js WORLD.PATROL): a small invented city for Patrol (server/patrol): five avenues, four streets, two lanes that wander
// off and come back, and Route 19 going by on its deck. The roads are roads.js; here are the blocks and what stands on them. Nobody walks into
// anything: the houses are to be seen, and driven past.
import { ZONE } from '../defs.js';
import { mulberry32 } from '../rng.js';
import { createKit } from '../worldkit.js';
import { WORLD } from '../acts.js';
import { POS_SCALE_WIDE } from '../protocol.js';
import { groundQueries } from '../worldquery.js';
import { heightSampler } from '../heightfield.js';
import { GRID_STEP } from '../constants.js';
import { buildRoads, HALF_ROAD, WALK, nearestLane } from './roads.js';

export const CITY = { name: 'Port Alder', size: 1024, hx: 330, hz: 260 };
export const KERB = 0.15;
const HALF = CITY.size / 2, N = CITY.size / GRID_STEP + 1, LEVEL = 3, PI = Math.PI;
const AX = [-250, -140, -40, 70, 180], SZ = [-110, -20, 70, 170];

// how light each wall is painted, over its own grain
const PAINTS = {
  brick: [[1.7, 1.25, 1.05], [1.35, 0.95, 0.8], [1.9, 1.6, 1.35], [1.5, 1.15, 1.0]], concrete: [[2.3, 2.25, 2.15], [2.0, 2.05, 2.1], [2.4, 2.2, 1.95]], stone: [[1.9, 1.8, 1.6], [1.7, 1.7, 1.7]],
  metal: [[1.5, 1.6, 1.7], [1.2, 1.35, 1.5]], tin: [[1.6, 1.6, 1.6], [1.1, 1.35, 1.6]],
};
let net = null;
export const roadNet = () => (net ||= buildRoads());

export function createCity(seed) {
  const R = roadNet();
  const rng = mulberry32(0x90a7c ^ 0x51); // (the one city, whatever the shift)
  const pick = (l) => l[Math.floor(rng() * l.length)];
  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * GRID_STEP - HALF, z = j * GRID_STEP - HALF;
    // (flat where anything is; hills round it, and none over a road that goes out)
    const out = Math.max(0, Math.max(Math.abs(x + 10) - 372, Math.abs(z) - 300)), road = Math.min(Math.abs(x + 40) + (z > 0 ? 999 : 0), Math.abs(z - 170), Math.abs(x - 70) + (z < 0 ? 999 : 0), Math.abs(z + 215) - 10);
    const k = Math.min(1, out / 90) * Math.min(1, Math.max(0, road - 14) / 50);
    heights[j * N + i] = LEVEL - 0.3 * (1 - k) + k * (7 + 6 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.017) + 3 * Math.sin(x * 0.05 + z * 0.04));
  }
  const heightAt = heightSampler(heights, N, HALF);
  const kit = createKit({ rng, heightAt, half: HALF });
  const { staticGrid, structGrid, parts, props, lights, roofs } = kit;
  const B = new kit.Builder(0, 0, 0, LEVEL);
  B.zone = ZONE.YARD;
  const buildings = [], blocks = [], trees = [], leafy = [], lots = [], places = {}, boards = [];
  const tree = (x, z, v, s = 0.6) => trees.push(x, heightAt(x, z) + (Math.abs(x) < 330 && Math.abs(z) < 215 ? 0.4 : -0.1), z, s, rng() * 6.283, v);
  // one that a city looks after: round, in leaf (client/patrol/streets.js)
  const planted = (x, z, s) => leafy.push([x, z, s, rng()]);
  // a building with its front (-z of its own) at (x, z) turned ry, and so deep behind that
  const build = (x, z, ry, w, d, floors, style, mat, fh = 3.3, o = {}) => {
    const cx = x + Math.sin(ry) * (d / 2), cz = z + Math.cos(ry) * (d / 2);
    buildings.push({ x: cx, z: cz, ry, y: LEVEL + KERB, w, d, floors, fh, style, mat, seed: 1 + Math.floor(rng() * 99998), wear: -1, paint: PAINTS[mat] ? pick(PAINTS[mat]) : null, burnt: 0, blank: 0, ground: 0, top: 'roof', ...o });
    B.sub(cx, cz, ry).solid(0, KERB, 0, w, floors * fh, d, mat);
    return { x: cx, z: cz, h: floors * fh };
  };
  // a house: its walls, a roof with a ridge, a door, windows, a porch
  const house = (x, z, ry, mat) => {
    const b = B.sub(x, z, ry), w = 9 + rng() * 3, d = 8 + rng() * 2, h = rng() < 0.4 ? 5.6 : 3.1, up = KERB;
    b.box(0, up, 0, w, h, d, mat);
    b.prism(0, up + h, 0, d + 1, 2.3, w + 0.9, 'rooftile', { ry: PI / 2 });
    const no = { collide: false };
    for (let f = 0; f < (h > 4 ? 2 : 1); f++) for (const s of [-1, 1]) for (const fx of [-0.3, 0.3]) {
      b.box(fx * w, up + 1 + f * 2.7, s * (d / 2 + 0.02), 1.5, 1.35, 0.08, 'trim', no);
      b.box(fx * w, up + 1.1 + f * 2.7, s * (d / 2 + 0.05), 1.25, 1.15, 0.06, 'glass', no);
    }
    b.box(0, up, -d / 2 - 0.03, 1.05, 2.1, 0.08, pick(['shut_green', 'shut_red', 'shut_blue', 'shut_brown']), no);
    b.box(0, up, -d / 2 - 1, 3, 0.16, 1.9, 'concrete', no);
    b.box(0, up + 2.5, -d / 2 - 1, 3.3, 0.12, 2.1, 'rooftile', no);
    for (const s of [-1, 1]) b.box(s * 1.45, up, -d / 2 - 1.8, 0.14, 2.5, 0.14, 'planks', no);
    b.box(w / 2 - 2, up + h + 0.8, 1, 0.8, 1.9, 0.8, 'brick', no);
  };

  // ---------------------------------------------------------------- the blocks
  const E = HALF_ROAD, IN = E + WALK;
  const MATS = { walkup: ['brick', 'brick', 'lime_cream', 'lime_sand'], shopflat: ['lime_rose', 'brick', 'lime_blue', 'lime_ochre'], slab: ['concrete_pale', 'lime_cream'], office: ['concrete_pale', 'lime_sand', 'concrete_pale'], glass: ['metal'], stone: ['lime_cream', 'lime_sand'], warehouse: ['brick', 'tin', 'lime_blue'] };
  // a row of buildings along one side of a rectangle, fronts to the street
  const row = (x0, z0, x1, z1, face, depth, kind) => {
    // face: the way the fronts look, as the turn of a front (0: to -z)
    const alongX = Math.abs(Math.sin(face)) < 0.5, a0 = alongX ? x0 : z0, a1 = alongX ? x1 : z1;
    let a = a0;
    while (a1 - a > 9) {
      const style = pick(kind.style), tall = kind.floors[0] + Math.floor(rng() * (kind.floors[1] - kind.floors[0] + 1));
      let w = style === 'warehouse' ? 22 + rng() * 10 : 11 + rng() * 9;
      if (a1 - a - w < 10) w = a1 - a;
      if (w > 34) w /= 2;
      const m = a + w / 2, gap = rng() < kind.gap ? 3.5 : 0.05, bw = Math.max(7, w - gap);
      const front = alongX ? [m, Math.cos(face) > 0 ? z0 : z1] : [Math.sin(face) > 0 ? x0 : x1, m];
      build(front[0], front[1], face, bw, Math.min(depth, 11 + rng() * (depth - 11)), tall, style, pick(MATS[style]), style === 'warehouse' ? 4.6 : style === 'office' || style === 'glass' ? 3.6 : 3.3);
      a += w;
    }
  };
  const KIND = {
    core: { style: ['office', 'glass', 'stone', 'slab', 'office'], floors: [5, 12], gap: 0.1 },
    town: { style: ['shopflat', 'walkup', 'stone', 'slab'], floors: [3, 6], gap: 0.2 },
    edge: { style: ['walkup', 'shopflat'], floors: [2, 4], gap: 0.5 },
    works: { style: ['warehouse'], floors: [1, 2], gap: 0.9 },
  };
  const ring = (x0, z0, x1, z1, kind, depth = 24, sides = 'nesw') => {
    // (fronts look out: north side turns 0, south PI, west PI/2.. a front at -z turned ry looks (-sin ry, -cos ry))
    if (sides.includes('n')) row(x0, z0, x1, z1, 0, depth, kind);
    if (sides.includes('s')) row(x0, z0, x1, z1, PI, depth, kind);
    const zz = [z0 + (sides.includes('n') ? depth + 2 : 0), z1 - (sides.includes('s') ? depth + 2 : 0)];
    if (sides.includes('w')) row(x0, zz[0], x1, zz[1], PI / 2, depth, kind);
    if (sides.includes('e')) row(x0, zz[0], x1, zz[1], -PI / 2, depth, kind);
  };
  const board = (x, z, y, ry, w, h, text, ink = '#fff', paper = '#1b3f73') => boards.push({ x, y: LEVEL + y, z, ry, w, h, text, ink, paper });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x0 = AX[i] + E, x1 = AX[i + 1] - E, z0 = SZ[j] + E, z1 = SZ[j + 1] - E;
    const b = { x0, z0, x1, z1, r: 5, kind: 'block' };
    blocks.push(b);
    const [a0, c0, a1, c1] = [x0 + WALK, z0 + WALK, x1 - WALK, z1 - WALK];
    if (i === 2 && j === 1) {
      // the park
      b.kind = 'park';
      for (let k = 0; k < 46; k++) {
        const x = a0 + rng() * (a1 - a0), z = c0 + rng() * (c1 - c0);
        if (Math.abs(x - (a0 + a1) / 2) > 5 && Math.abs(z - (c0 + c1) / 2) > 5) planted(x, z, 1.1 + rng() * 0.6);
      }
      for (const [dx, dz, ry] of [[-14, -4, 0], [14, -4, 0], [-14, 4, PI], [14, 4, PI], [-4, -14, PI / 2], [4, 14, -PI / 2]]) B.sub((a0 + a1) / 2 + dx, (c0 + c1) / 2 + dz, ry).prop('bench', 0, 0, 0, { nocollide: true, ly: KERB });
      places.park = { x: (a0 + a1) / 2, z: (c0 + c1) / 2, name: 'Founders Park' };
      continue;
    }
    if (i === 1 && j === 1) {
      // the police station: its front on Linden, a yard for the cars behind
      const s = build(a0 + 4, (c0 + c1) / 2, PI / 2, 44, 24, 3, 'stone', 'lime_cream', 4);
      board(a0 + 3.75, (c0 + c1) / 2, 9.4, PI / 2, 22, 2, 'PORT ALDER POLICE');
      places.station = { ...s, name: 'Police station', lane: null };
      lots.push({ x0: a0 + 31, z0: c0 + 4, x1: a1 - 26, z1: c1 - 4 });
      ring(a1 - 24, c0, a1, c1, KIND.core, 22, 'e');
      continue;
    }
    if (i === 3 && j === 2) {
      const s = build(a0 + 18, c0 + 3, 0, 32, 30, 5, 'slab', 'concrete_pale', 3.8);
      board(a0 + 18, c0 + 2.75, 17.2, 0, 17, 2, 'ST. BRIGID HOSPITAL', '#fff', '#a3202a');
      places.hospital = { ...s, name: 'St. Brigid Hospital' };
      lots.push({ x0: a0 + 38, z0: c0 + 3, x1: a1 - 2, z1: c0 + 36 });
      ring(a0, c1 - 26, a1, c1, KIND.town, 22, 's');
      continue;
    }
    const kind = i === 1 || (i === 2 && j !== 1) ? KIND.core : i === 0 ? KIND.town : j === 0 ? KIND.town : KIND.edge;
    ring(a0, c0, a1, c1, kind);
    lots.push({ x0: a0 + 27, z0: c0 + 27, x1: a1 - 27, z1: c1 - 27 });
  }
  // round the outside
  for (let i = 0; i < 4; i++) {
    const x0 = AX[i] + E, x1 = AX[i + 1] - E;
    blocks.push({ x0, x1, z0: SZ[0] - E - 34, z1: SZ[0] - E, r: 5, kind: 'block' }, { x0, x1, z0: SZ[3] + E, z1: SZ[3] + E + 36, r: 5, kind: 'block' });
    row(x0 + WALK, SZ[0] - E - WALK - 24, x1 - WALK, SZ[0] - E - WALK, PI, 22, i === 1 || i === 2 ? KIND.town : KIND.edge);
    row(x0 + WALK, SZ[3] + E + WALK, x1 - WALK, SZ[3] + E + WALK + 24, 0, 22, KIND.edge);
  }
  for (const [z0, z1] of [[70, 170]]) {
    blocks.push({ x0: AX[0] - E - 34, x1: AX[0] - E, z0: z0 + E, z1: z1 - E, r: 5, kind: 'block' });
    row(AX[0] - E - WALK - 26, z0 + IN, AX[0] - E - WALK, z1 - IN, -PI / 2, 22, KIND.works);
  }
  // Mill Lane: works and sheds
  blocks.push({ x0: -320, z0: -88, x1: AX[0] - E, z1: 48, r: 8, kind: 'yard' });
  row(-318 + 2, -84, AX[0] - E - WALK, 44, -PI / 2, 24, KIND.works);
  row(-316, -84, -290, 44, PI / 2, 20, KIND.works);
  for (const [x, z, ry] of [[-366, -70, -PI / 2], [-367, -34, -PI / 2], [-366, 4, -PI / 2], [-358, 44, -PI / 2]]) build(x, z, ry, 26, 20, 1, 'warehouse', pick(['brick', 'tin']), 6);
  // Orchard Lane: houses, their fronts to it, inside the bend and out
  blocks.push({ x0: AX[4] + E, z0: -4, x1: 292, z1: 54, r: 10, kind: 'lawn' });
  const lane = R.roads.find((r) => r.name === 'Orchard Ln'), q = {};
  const paint = ['lime_cream', 'lime_blue', 'lime_sand', 'clapboard', 'lime_rose', 'clapboard'];
  let hk = 0;
  for (const [s0, side] of [[34, 1], [54, 1], [74, 1], [94, 1], [116, 1], [138, 1], [160, 1], [182, 1], [206, 1], [228, 1], [44, -1], [66, -1], [88, -1], [112, -1], [150, -1], [176, -1], [200, -1], [222, -1]]) {
    const L = lane.mid;
    if (s0 > L.len - 24) continue;
    let i = 1;
    while (i < L.at.length - 1 && L.at[i] < s0) i++;
    const [ax, az, bx, bz] = [L.p[i * 3 - 3], L.p[i * 3 - 1], L.p[i * 3], L.p[i * 3 + 2]], l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l;
    // (side 1: outside the bend, on the left as it is laid)
    const o = side * 18.5, x = bx + dz * o, z = bz - dx * o;
    if (nearestLane(R, x, z).d < 12) continue;
    house(x, z, Math.atan2(dz * side, -dx * side), paint[hk++ % paint.length]);
    q.n = hk;
    planted(x + dz * side * 9 + dx * 7, z - dx * side * 9 + dz * 7, 0.9 + rng() * 0.6);
  }
  // east of Quarry, above and below the lane
  for (const [z0, z1] of [[-110, -20], [70, 170]]) {
    const a = z0 === 70 ? 86 : z0 + E, b = z0 === 70 ? z1 - E : -40;
    blocks.push({ x0: AX[4] + E, x1: AX[4] + E + 34, z0: a, z1: b, r: 5, kind: 'block' });
    row(AX[4] + E + WALK, a + WALK, AX[4] + E + WALK + 26, b - WALK, PI / 2, 22, KIND.edge);
  }

  // ---------------------------------------------------------------- what grows: along the kerbs, and the woods round about
  for (const b of blocks) {
    if (b.kind === 'yard') continue;
    const per = b.kind === 'park' ? 12 : 17;
    for (let x = b.x0 + 9; x < b.x1 - 8; x += per) for (const z of [b.z0 + 1.1, b.z1 - 1.1]) if (nearestLane(R, x, z).d < 9 && rng() < 0.62) planted(x + rng() * 3, z, 0.7 + rng() * 0.25);
    for (let z = b.z0 + 9; z < b.z1 - 8; z += per) for (const x of [b.x0 + 1.1, b.x1 - 1.1]) if (nearestLane(R, x, z).d < 9 && rng() < 0.62) planted(x, z + rng() * 3, 0.7 + rng() * 0.25);
  }
  for (let k = 0; k < 5200; k++) {
    const x = (rng() - 0.5) * 980, z = (rng() - 0.5) * 980;
    if (Math.abs(x + 10) < 385 && Math.abs(z) < 285) {
      if (!(Math.abs(z + 215) > 50 && (Math.abs(x + 10) > 340 || Math.abs(z) > 222)) || rng() < 0.5) continue;
    }
    if (nearestLane(R, x, z).d < 17 || (Math.sin(x * 0.016) + Math.cos(z * 0.019 + 1)) * 0.5 + rng() * 0.9 < 0.35) continue;
    tree(x, z, Math.floor(rng() * 3), 0.55 + rng() * 0.4);
  }

  const zone = { id: ZONE.YARD, x: 0, z: 0, ry: 0, h: LEVEL, flat: 330, clear: 340, blend: 40, dirt: 0, name: CITY.name };
  const { floorAt, rayTerrain } = groundQueries({ heightAt, mine: null, rail: null, ceiling: LEVEL + 60 });
  const road = { pts: Float32Array.from([-60, 480, 60, 480]), hs: Float32Array.from([heightAt(-60, 480), heightAt(60, 480)]), kind: 1, width: 3, name: '', length: 120, spans: [] };
  const st = nearestLane(R, places.station.x - 20, places.station.z, (l) => l.name === 'Linden Ave');
  places.station.lane = st.lane;
  places.station.s = st.s;
  const ho = nearestLane(R, places.hospital.x, places.hospital.z - 22, (l) => l.name === 'Cannery St');
  Object.assign(places.hospital, { lane: ho.lane, s: ho.s });
  // the bank: a house on Main St, near the middle of town, with its name over the door
  let bank = null, bb = 1e9;
  for (const b of buildings) {
    const l = nearestLane(R, b.x, b.z, (k) => k.name === 'Main St'), m = Math.hypot(b.x, b.z);
    if (l && l.d < 26 && b.floors > 1 && b.w > 9 && m < bb) (bb = m), (bank = { b, l });
  }
  if (bank) {
    const { b, l } = bank, L = R.lanes[l.lane], i = Math.max(1, L.at.findIndex((a) => a >= l.s)), px = L.p[i * 3 - 3], pz = L.p[i * 3 - 1], ex = L.p[i * 3] - px, ez = L.p[i * 3 + 2] - pz, n = Math.hypot(ex, ez) || 1;
    // (square to the street)
    let nx = -ez / n, nz = ex / n;
    if ((px - b.x) * nx + (pz - b.z) * nz < 0) (nx = -nx), (nz = -nz);
    const c = Math.cos(b.ry), k = Math.sin(b.ry), out = Math.abs(nx * k + nz * c) > 0.7 ? b.d / 2 : b.w / 2;
    board(b.x + nx * (out + 0.42), b.z + nz * (out + 0.42), 4.7, Math.atan2(nx, nz), 8.4, 1.25, 'ALDER SAVINGS BANK', '#f4e7bf', '#173a2c');
    places.bank = { x: b.x + nx * (out + 0.7), z: b.z + nz * (out + 0.7), lane: l.lane, s: l.s, name: 'Alder Savings Bank' };
  }
  const start = { x: places.station.x, z: places.station.z - 40, yaw: 0 };
  return {
    seed, kind: WORLD.PATROL, size: CITY.size, half: HALF, gridN: N, posScale: POS_SCALE_WIDE,
    heights, roadDist: new Float32Array(N * N).fill(99), roadKind: new Uint8Array(N * N), heightAt, floorAt, mine: null,
    arena: { hx: HALF - 20, hz: HALF - 20, map: 0, name: CITY.name, spawns: [[start], [start]], posts: [start], level: LEVEL, sills: [] },
    patrol: { blocks, lots, places, boards, leafy },
    clinic: null, darks: [], darkAt: () => 0, fair: null, rail: null,
    roadDistAt: () => 99, roadKindAt: () => 0, rayTerrain, isDeepWater: () => false,
    zoneAt: () => ZONE.YARD, zones: [zone], zoneById: { [ZONE.YARD]: zone }, roads: [road], highway: road,
    lake: null, ponds: [], river: null, creek: null, landmarks: [], marks: [], sea: null,
    lakeAt: () => -1e6, reachAt: () => true, cliffAt: () => -1e6, forestAt: () => 0, strips: [], walls: [], paved: [], tunnels: [],
    trees: Float32Array.from(trees), rocks: new Float32Array(0), ships: [], crags: new Float32Array(0), bushes: new Float32Array(0),
    parts, props, lights, roofs, staticGrid, structGrid, colliderGrids: [staticGrid, structGrid],
    lootSpawns: [], containers: [], partSpots: [], openings: [], openingNear: () => null, sites: [], resourceSpawns: [], hordeSpawns: [{ ...start }], crowds: [],
    spawnPoints: [{ ...start }], startCrates: [], start: { ...start }, car: { x: 0, z: 480, y: heightAt(0, 480), ry: 0, fall: true },
    cemetery: null, bridge: null, runway: null, farms: [], homes: [],
    city: { x: 0, z: 0, grid: 1, pitch: 1, buildings, rooms: [], shells: [], heaps: [], ships: [], fallen: [], pancakes: [], signs: [] },
  };
}
