// Pelican Rock (map 11): an island prison in a 2 km square of sea, for the last squad standing (server/lockdown.js). It is laid out as Alcatraz is -
// the cell house on the crest with its yard and its lighthouse, the warden's house, the barracks over the dock, the sally port, the officers'
// club, the power house, both the industries buildings, the water tower and the parade ground, each where the real one stands - not quite twice
// its length, and turned so that it lies along X: -X is its north-west end, -Z the side the dock is on. What the real one has no more, or never
// had, fills in between: the officers' row, the batteries, a freight yard, a way through it from shore to shore under the ground (pelican/under.js).
// The ground comes first (shape), then what stands on it (pelican/houses.js).
import { GRID_STEP, WATER_LEVEL } from './constants.js';
import { ZONE, ZONE_NAMES } from './defs.js';
import { heightSampler } from './heightfield.js';
import { createNoise2D, fbm, clamp, lerp, smoothstep, mulberry32 } from './rng.js';
import { createKit } from './worldkit.js';
import { WORLD } from './acts.js';
import { POS_SCALE_WIDE } from './protocol.js';
import { groundQueries } from './worldquery.js';
import { COL, makeCyl, makeTree } from './collision.js';
import { VEH } from './vehicles.js';
import { PROPS } from './props.js';
import { digUnder, dressUnder, footOf } from './pelican/under.js';
import { block, cellhouse, CELLS } from './pelican/houses.js';

export const PELICAN = { name: 'Pelican Rock', hx: 490, hz: 240 };
const SIZE = 2048, HALF = SIZE / 2, N = SIZE / GRID_STEP + 1, { PI } = Math;
export const LEVEL = WATER_LEVEL + 8.2; // the bench round the shore, and every mouth of the tunnels
const DOWN = 5.9;
const CREST = 32, YARD = 29, HILL = 24, ROW = 13, WORKS = 11, QUAY = 1.6;

// the coast (from the park service's map of the real one, not quite twice as long)
const COAST = [[-736, 107], [-766, 40], [-691, -45], [-610, -112], [-526, -196], [-425, -212], [-329, -222], [-226, -230], [-148, -224], [-50, -255], [81, -272], [96, -300], [190, -334], [400, -340], [425, -298], [545, -279], [642, -205], [693, -121], [712, -18], [640, 93], [512, 190], [375, 208], [244, 243], [154, 236], [28, 258], [-68, 260], [-128, 216], [-220, 232], [-289, 272], [-344, 240], [-372, 172], [-473, 178], [-562, 136], [-652, 130]].map(([x, z]) => [x * 0.62, z * 0.62]);
// [x0, z0, x1, z1, height, how steep its sides are]
const TERRACES = [
  [-92, -56, 132, 34, CREST, 1.5], [-98, -14, -26, 52, YARD, 1.4], [-198, -54, -108, 12, HILL, 1.5], [104, -68, 150, -30, 27, 1.3], [-446, -72, -212, 74, WORKS, 1.1],
  [194, -80, 368, 74, ROW, 1.4], [14, 58, 176, 106, 13, 1.2], [-206, 40, -112, 96, 13, 1], [-70, -110, 190, -76, 15, 1.1],
];
// what is levelled for something to stand on: [x0, z0, x1, z1, height]
const PADS = [
  [-84, -40, 126, 20, CREST - 0.3], [-94, -8, -31, 46, YARD - 0.3], [106, -62, 140, -34, 27], [-144, -44, -114, -14, HILL], [-190, -46, -150, 6, HILL], [-350, 32, -214, 62, WORKS - 0.3], [-446, 2, -404, 40, WORKS],
  [-372, -56, -326, -28, WORKS], [-316, -84, -280, -60, WORKS], [-194, -140, -154, -112, LEVEL], [-48, -154, -16, -126, LEVEL], [58, -207, 258, -118, QUAY - 0.3], [204, -72, 364, 68, ROW], [58, 136, 94, 160, 0.2],
  [-332, 92, -232, 132, QUAY - 0.3], [384, -30, 412, 24, LEVEL], [22, 64, 170, 102, 13], [-330, -4, -292, 12, WORKS],
];
const A = 2, TRAIL = 3;
const ROADS = [
  ['Dock Road', [[244, -146], [180, -150], [66, -150], [10, -147], [-32, -140], [-95, -126], [-150, -104], [-215, -94], [-258, -84], [-262, -40], [-256, 8], [-300, 20], [-380, 20], [-396, 10]], 4, A],
  ['The Switchback', [[-32, -140], [10, -122], [60, -100], [120, -92], [168, -86], [186, -58], [178, -24], [156, 4], [132, 4], [112, -8]], 3.8, A],
  ['Row Street', [[186, -58], [208, -66], [240, -34], [290, -30], [334, -30], [342, 6], [334, 40], [280, 44], [226, 40], [204, 70], [184, 104], [186, 122]], 3.6, A],
  ['Point Road', [[244, -146], [270, -140], [330, -150], [382, -112], [412, -64], [420, -8], [380, 50], [306, 99], [240, 113], [186, 124], [120, 120], [60, 124], [-10, 128], [-66, 118], [-110, 116], [-156, 118], [-206, 96], [-236, 76], [-300, 74], [-360, 64], [-394, 46], [-396, 10]], 4, A],
  ['Tower Track', [[-150, -104], [-116, -78], [-104, -54], [-104, -20], [-150, 18], [-196, 14], [-230, 4], [-256, 8]], 2.3, TRAIL],
  ['Garden Path', [[132, 4], [128, 34], [92, 46], [20, 46], [-20, 64], [-50, 92], [-66, 118]], 2, TRAIL],
  ['Cliff Path', [[-104, -54], [-60, -66], [20, -64], [90, -62], [104, -76], [120, -92]], 1.9, TRAIL],
];
const segDist = (x, z, ax, az, bx, bz) => {
  const ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
};
const rectOff = (x, z, [x0, z0, x1, z1]) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1));
// m in from the shore (out in the sea: less than nothing)
export function inland(x, z) {
  let d = 1e9, inside = false;
  for (let i = 0, j = COAST.length - 1; i < COAST.length; j = i++) {
    const [ax, az] = COAST[i], [bx, bz] = COAST[j];
    d = Math.min(d, segDist(x, z, ax, az, bx, bz));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside ? d : -d;
}

// the ways in to what is under it, and what is down there
const Z = (id) => id;
const MOUTHS = [
  { x: -6, z: -126, d: [0, 1], name: 'Sally port tunnel' }, { x: 200, z: -106, d: [0, 1], name: 'Dock tunnel' }, { x: -238, z: -112, d: [0, 1], name: 'North tunnel' }, { x: -20, z: 106, d: [0, -1], name: 'West cliff tunnel' },
  { x: 396, z: -44, d: [-1, 0], name: 'Battery tunnel' }, { x: -160, z: 144, d: [0, -1], name: 'Sea cave', cave: true }, { x: 252, z: 96, d: [0, -1], name: 'South cave', cave: true },
].map((m) => ({ ...m, zone: ZONE.PR_TUNNELS }));
const ROOMS = {
  dungeon: { x: 0, z: -10, hw: 28, hl: 13, ry: 0 }, magazine: { x: -112, z: 20, hw: 8, hl: 8, ry: 0 }, pumps: { x: -232, z: -14, hw: 10, hl: 8, ry: 0 },
  cistern: { x: 120, z: -72, hw: 10, hl: 8, ry: 0 }, bunker: { x: 285, z: 0, hw: 15, hl: 11, ry: 0 }, goods: { x: -35, z: -15, hw: 3.4, hl: 5, ry: 0 },
};
const LIFT = { x: -44, z: -4.2 }; // of the cell house's own frame: the goods lift, in the dining hall's corner

function shape(seed) {
  const nA = createNoise2D(seed + 711), nB = createNoise2D(seed + 712);
  const heights = new Float32Array(N * N);
  const pads = [...PADS, ...MOUTHS.map((m) => {
    const [ax, az, bx, bz] = [m.x - m.d[0] * 6, m.z - m.d[1] * 6, m.x + m.d[0] * 12, m.z + m.d[1] * 12];
    return [Math.min(ax, bx) - 4, Math.min(az, bz) - 4, Math.max(ax, bx) + 4, Math.max(az, bz) + 4, LEVEL];
  })];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * GRID_STEP - HALF, z = j * GRID_STEP - HALF, k = j * N + i;
    if (Math.abs(x) > 560 || Math.abs(z) > 300) {
      heights[k] = WATER_LEVEL - 13;
      continue;
    }
    const d = inland(x, z) + fbm(nB, x / 30, z / 30, 3) * 5;
    if (d < 0) {
      heights[k] = WATER_LEVEL - 0.8 - Math.min(12, -d * 0.22);
      continue;
    }
    let h = LEVEL + fbm(nA, x / 70, z / 70, 3) * 1.1 * smoothstep(18, 60, d);
    for (const [x0, z0, x1, z1, top, steep] of TERRACES) h = Math.max(h, top - rectOff(x, z, [x0, z0, x1, z1]) * steep + fbm(nB, x / 15, z / 15, 3) * 3.4 * smoothstep(1, 9, rectOff(x, z, [x0, z0, x1, z1])));
    heights[k] = lerp(WATER_LEVEL - 0.8, h, smoothstep(0, 9, d));
  }
  const level = (soft) => {
    for (const p of pads) {
      const [x0, z0, x1, z1, y] = p, B = soft;
      for (let j = Math.max(0, Math.floor((z0 - B + HALF) / GRID_STEP)); j <= Math.min(N - 1, Math.ceil((z1 + B + HALF) / GRID_STEP)); j++) for (let i = Math.max(0, Math.floor((x0 - B + HALF) / GRID_STEP)); i <= Math.min(N - 1, Math.ceil((x1 + B + HALF) / GRID_STEP)); i++) {
        const off = rectOff(i * GRID_STEP - HALF, j * GRID_STEP - HALF, p);
        if (off < B) heights[j * N + i] = lerp(y, heights[j * N + i], smoothstep(1.5, B, off));
      }
    }
  };
  level(8);
  const terrain = heightSampler(heights, N, HALF);
  const roadDist = new Float32Array(N * N).fill(99), roadKind = new Uint8Array(N * N), roadH = new Float32Array(N * N);
  const roads = ROADS.map(([name, ctrl, width, kind]) => {
    const pts = [...ctrl[0]];
    let length = 0;
    for (let i = 0; i + 1 < ctrl.length; i++) {
      const [ax, az] = ctrl[i], [bx, bz] = ctrl[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 6));
      for (let k = 1; k <= n; k++) pts.push(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      length += l;
    }
    for (let pass = 0; pass < 7; pass++) for (let k = 2; k < pts.length - 2; k++) pts[k] = (pts[k - 2] + pts[k] * 2 + pts[k + 2]) / 4;
    const n = pts.length / 2;
    let hs = Float32Array.from({ length: n }, (_, k) => Math.max(WATER_LEVEL + 2.2, terrain(pts[k * 2], pts[k * 2 + 1])));
    for (let pass = 0; pass < 60; pass++) {
      const q = hs.slice();
      for (let k = 1; k < n - 1; k++) q[k] = (hs[k - 1] + hs[k] * 2 + hs[k + 1]) / 4;
      hs = q;
    }
    return { pts: new Float32Array(pts), hs, kind, width, name, length, spans: [] };
  });
  const iOf = (v) => clamp((v + HALF) / GRID_STEP, 0, N - 1), BLEND = 5;
  for (const road of roads) {
    const p = road.pts, reach = road.width + BLEND;
    for (let s = 0; s < p.length / 2 - 1; s++) {
      const ax = p[s * 2], az = p[s * 2 + 1], ex = p[s * 2 + 2] - ax, ez = p[s * 2 + 3] - az, el2 = ex * ex + ez * ez || 1;
      for (let j = Math.ceil(iOf(Math.min(az, az + ez) - reach)); j <= iOf(Math.max(az, az + ez) + reach); j++) for (let i = Math.ceil(iOf(Math.min(ax, ax + ex) - reach)); i <= iOf(Math.max(ax, ax + ex) + reach); i++) {
        const x = -HALF + i * GRID_STEP, z = -HALF + j * GRID_STEP, t = clamp(((x - ax) * ex + (z - az) * ez) / el2, 0, 1);
        const d = Math.hypot(x - ax - ex * t, z - az - ez * t) - (road.width - 2.6), k = j * N + i;
        if (d >= roadDist[k]) continue;
        roadDist[k] = d;
        roadKind[k] = road.kind;
        roadH[k] = road.hs[s] + (road.hs[s + 1] - road.hs[s]) * t;
      }
    }
  }
  for (let k = 0; k < N * N; k++) if (roadDist[k] < 2.6 + BLEND) heights[k] = lerp(heights[k], roadH[k], 1 - smoothstep(3, 2.6 + BLEND, roadDist[k]));
  level(3);
  const near = (x, z) => Math.round(iOf(z)) * N + Math.round(iOf(x));
  return { heights, heightAt: heightSampler(heights, N, HALF), roads, roadDist, roadKind, roadDistAt: (x, z) => roadDist[near(x, z)], roadKindAt: (x, z) => roadKind[near(x, z)], nA };
}

// a ladder to somewhere (climbed as the cave's ropes are: ropes.js), its rungs drawn
function ladder(b, out, x, z, H, name, more = {}) {
  for (const s of [-1, 1]) b.box(x + s * 0.3, 0.1, z, 0.07, H + 0.9, 0.07, 'metal', { collide: false });
  for (let y = 0.4; y < H + 0.8; y += 0.42) b.box(x, y, z, 0.6, 0.05, 0.05, 'metal', { collide: false });
  const at = (lx, lz) => ({ x: b.wx(lx, lz), z: b.wz(lx, lz) });
  out.push({ ladder: true, name, hang: at(x, z - 0.3), stand: at(x, z + 1), foot: at(x, z - 1.1), top: b.y0 + H, bottom: b.y0 + 0.02, ...more });
}

export function createPelican(seed) {
  const G = shape(seed), { heightAt, roads, roadDist, roadKind, roadDistAt, roadKindAt } = G;
  const rng = mulberry32((seed ^ 0x3e57) >>> 0);
  const kit = createKit({ rng, heightAt, half: HALF });
  const { Builder, staticGrid, structGrid, parts, props, lights, roofs, openings, lootSpawns } = kit;
  kit.levelRoad = roadDistAt;
  const at = (x, z, ry, zone, y = heightAt(x, z)) => {
    const b = new Builder(x, z, ry, y);
    b.zone = zone;
    return b;
  };
  const lifts = [], towers = [], ladders = [], rides = [], stations = [];
  const ride = (vk, x, z, yaw = 0) => rides.push({ vk, x, z, yaw });

  // ---------------------------------------------------------------- under it
  const M = Object.fromEntries(MOUTHS.map((m) => [m.name.split(' ')[0], m])), foot = (k) => footOf(M[k], DOWN), R = ROOMS;
  const CAVES = [[foot('Sea'), [-156, 98], [-132, 58], [-114, 24]], [foot('South'), [256, 50], [280, 6]]];
  const mine = digUnder({
    heightAt, level: LEVEL, down: DOWN, mouths: MOUTHS,
    ways: [
      [[foot('Sally'), [-10, -72], [0, -18]], 2.5, 'hall'], [[foot('Dock'), [180, -82], [128, -72]], 2.5, 'hall'], [[[120, -72], [70, -42], [24, -14]], 2.2, 'hall'],
      [[foot('North'), [-240, -56], [-232, -16]], 2.5, 'hall'], [[[-232, -14], [-196, 26], [-150, 30], [-112, 20]], 2.1, 'culvert'], [[[-112, 20], [-70, 4], [-46, -17], [-24, -16]], 2.1, 'culvert'],
      [[foot('West'), [-14, 50], [0, 0]], 2.3, 'culvert'], [[foot('Battery'), [330, -20], [290, -2]], 2.5, 'hall'], [[[285, 0], [230, 20], [160, 30], [80, 16], [22, -6]], 2.1, 'culvert'], [[[230, 20], [196, -30], [122, -70]], 1.9, 'culvert'],
      [CAVES[0], 1.9, 'cave'], [CAVES[1], 1.9, 'cave'],
    ],
    rooms: [[R.dungeon, 'station'], [R.magazine, 'plant'], [R.pumps, 'plant'], [R.cistern, 'plant'], [R.bunker, 'station'], [R.goods, 'plant']],
    caveAt: (x, z) => CAVES.some((c) => c.some((p, i) => i && segDist(x, z, ...c[i - 1], ...p) < 3.2)) || MOUTHS.some((m) => m.cave && segDist(x, z, m.x, m.z, m.x + m.d[0] * 13, m.z + m.d[1] * 13) < 4),
  });
  dressUnder({ mine, seed, kit, level: LEVEL, down: DOWN });
  const deep = (r, zone = ZONE.PR_TUNNELS) => at(r.x, r.z, 0, zone, LEVEL - DOWN);
  {
    // the dungeon: the cells of the old fort down both sides, brick columns down the middle
    const b = deep(R.dungeon, ZONE.PR_DUNGEON);
    for (let x = -22; x <= 22; x += 6.3) for (const z of [-3.6, 3.6]) b.box(x, 0, z, 0.9, 3, 0.9, 'brick');
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
      const x = -24.5 + i * 6.4;
      if (Math.abs(x) < 4.5) continue; // (the ways in)
      b.box(x, 0, s * 10.8, 0.4, 3, 4.2, 'brick');
      if (i < 7 && Math.abs(x + 3) > 5) {
        b.box(x + 1.5, 0, s * 8.8, 2.6, 2.4, 0.05, 'jailbars', { flags: COL.STATIC | COL.NOBULLET });
        if (i % 2) b.loot(x + 3, s * 11.4, 0.03);
      }
    }
    for (let x = -20; x <= 20; x += 8) b.light(x, 2.6, 0, 'lamp');
    for (const r of [R.magazine, R.pumps, R.cistern, R.bunker]) {
      const v = deep(r), { hw, hl } = r;
      for (const [x, z, sx, sy, sz, m] of [[-hw + 1.6, -hl + 1.8, 2, 1.5, 2.4, 'planks'], [hw - 1.7, hl - 2, 2.2, 1.3, 1.6, 'olive'], [hw - 1.5, -hl + 2, 1.4, 2, 1.4, 'rust'], [-hw * 0.34, hl * 0.4, 1.8, 1.1, 1, 'concrete']]) v.box(x, 0, z, sx, sy, sz, m);
      for (const s of [-1, 1]) v.light(s * hw * 0.5, 2.6, 0, 'lamp');
      for (const [x, z] of [[-hw * 0.6, 0], [hw * 0.6, hl * 0.3], [0, -hl * 0.65]]) v.loot(x, z, 0.03);
    }
    // pipes along the wet ones
    for (const w of [mine.main, ...mine.galleries]) if (w.name === 'culvert') for (let i = 4; i + 4 < w.n; i += 4) {
      const dx = w.x[i + 4] - w.x[i], dz = w.z[i + 4] - w.z[i], l = Math.hypot(dx, dz) || 1, mx = (w.x[i] + w.x[i + 4]) / 2, mz = (w.z[i] + w.z[i + 4]) / 2, o = w.hw - 0.28;
      const c = at(mx + (dz / l) * o, mz - (dx / l) * o, Math.atan2(dx, dz), ZONE.PR_TUNNELS, LEVEL - DOWN);
      c.cyl(0, 2 - l / 2, 0, 0.16, l + 0.1, 'rust', { rx: PI / 2, sides: 8, collide: false });
    }
  }
  const apron = (x0, z0, x1, z1, y, mat = 'town_road') => at((x0 + x1) / 2, (z0 + z1) / 2, 0, ZONE.FOREST, y).box(0, -1.2, 0, x1 - x0, 1.25, z1 - z0, mat);
  const wallAlong = (pts, h, mat, zone, drop = 3) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az, y] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), b = at((ax + bx) / 2, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax), zone, y);
      b.box(0, -drop, 0, l + 0.5, drop + h, 0.6, mat);
      b.box(0, h, 0, l + 0.7, 0.18, 0.85, 'concrete_pale');
    }
  };
  // steps up a face: from (x, z) at y0 to y1, along d
  const steps = (x, z, d, y0, y1, w = 2.6, zone = ZONE.FOREST) => {
    const n = Math.ceil((y1 - y0) / 0.32), b = at(x, z, Math.atan2(d[0], d[1]), zone, y0), run = 0.42;
    for (let k = 0; k < n; k++) b.box(0, -1.5, (k + 0.5) * run, w, 1.5 + ((k + 1) * (y1 - y0)) / n, run + 0.01, 'concrete');
    for (const s of [-1, 1]) b.box(s * (w / 2 + 0.2), -1.5, (n * run) / 2, 0.3, 1.5 + (y1 - y0) * 0.5, n * run, 'concrete', { collide: false });
    return n * run;
  };
  const lampPost = (x, z, ry, y, zone) => at(x, z, ry, zone, y).prop('streetlight', 0, 0, 0, { ly: 0 });
  const stuff = (b, list) => {
    for (const [t, x, z, ry = 0] of list) if (PROPS[t]) b.prop(t, x, z, ry, { ly: 0.05, seed: Math.abs(Math.round(x * 3 + z)) % 7 });
  };

  // ---------------------------------------------------------------- the crest: the cell house, its yard, the lighthouse, the warden's house
  apron(-84, -40, 126, 20, CREST);
  const CH = at(9, -10, 0, ZONE.PR_CELLS, CREST), goods = [LIFT.x, LIFT.z];
  cellhouse(CH, { rng, towers, lift: goods });
  {
    const x = CH.wx(...goods), z = CH.wz(...goods), low = LEVEL - DOWN, b = at(x, z, 0, ZONE.PR_TUNNELS, low);
    lifts.push({ x, z, d: [0, -1], ry: PI, r: 1.3, top: CREST + 0.12, low });
    for (const s of [-1, 1]) b.box(s * 1.43, 0, 0, 0.25, 2.9, 2.9, 'concrete');
    b.box(0, 0, 1.43, 2.6, 2.9, 0.25, 'concrete');
  }
  // the wall round the crest, in the red band it was painted with; the forecourt
  wallAlong([[-84, -40, CREST], [-20, -40, CREST]], 0.9, 'concrete', ZONE.PR_CELLS, 6);
  wallAlong([[-8, -40, CREST], [88, -40, CREST]], 0.9, 'concrete', ZONE.PR_CELLS, 6);
  wallAlong([[-30, 20, CREST], [84, 20, CREST]], 0.9, 'concrete', ZONE.PR_CELLS, 6);
  {
    const b = at(112, -8, 0, ZONE.PR_CELLS, CREST);
    stuff(b, [['jersey_barrier', -6, 16, 0.2], ['jersey_barrier', 4, 10, 1.4], ['street_bench', -10, -20, 0], ['sandbag_nest', 6, -14, 1.7], ['army_truck', -2, 22, 1.4], ['crate', -9, 6, 0.4], ['crate', -8, 7.4, 0.1]]);
    b.loot(6, -12.6, 0.07);
    b.loot(-7, 9, 0.07);
    const c = at(-60, -39, 0, ZONE.PR_CELLS, CREST); // (the wing's kitchen side: sheds, bins)
    stuff(c, [['dumpster', 0, 1.4, 0], ['crate', 6, 1, 0], ['dumpster', 22, 1.3, 0]]);
    c.loot(12, 1, 0.07);
  }
  {
    const b = at(-62, 19, 0, ZONE.PR_YARD, YARD), W = 31, D = 27;
    b.box(0, -1.2, 0, W * 2, 1.25, D * 2, 'town_earth');
    const gate = (at_, w = 3) => ({ at: at_, w, y0: 0, y1: 3 });
    b.wall(W, D, -W, D, 5.4, 0.6, 'concrete', [gate(18, 4)]);
    b.wall(-W, D, -W, -D, 5.4, 0.6, 'concrete', [gate(30, 4)]);
    b.wall(-W, -D, -19, -D, 5.4, 0.6, 'concrete', []);
    b.wall(W, -1, W, D, 5.4, 0.6, 'concrete', []);
    // the steps up to the dining hall, all along that side: where they sat
    for (let k = 0; k < 9; k++) b.box(4, 0, -D + 0.5 + (8 - k) * 0.85, 46, ((k + 1) * 3.05) / 9, 0.86, 'concrete');
    // the guards' walk round the top of the wall, a tower at the corner; a stair up
    b.box(-W + 1.2, 4.1, 0, 1.9, 0.2, D * 2 - 1, 'planks');
    b.box(0, 4.1, D - 1.2, W * 2 - 1, 0.2, 1.9, 'planks');
    for (let q = 0; q < 13; q++) b.box(-W + 3.4 + q * 0.44, 0.05, D - 3, 0.45, ((13 - q) * 4.25) / 13, 1.7, 'planks');
    b.box(-W + 2.4, 4.1, D - 3, 1.7, 0.2, 2, 'planks');
    for (const [x, z] of [[-W + 1, D - 1], [-W + 1, -D + 3]]) {
      b.cyl(x, -1, z, 3.4, 5.3, 'concrete', { sides: 8 });
      b.box(x, 4.3, z - 3, 5, 0.9, 0.2, 'planks');
      for (const [px, pz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) b.box(x + px, 4.3, z + pz, 0.2, 2.6, 0.2, 'planks', { collide: false });
      b.cone(x, 6.9, z, 4.4, 1.8, 'hall_dark', 8);
      b.loot(x, z, 4.34);
    }
    stuff(b, [['army_truck', -14, -8, 0.7], ['triage_tent', 2, 6, 0.3], ['military_tent', 16, 12, 1.4], ['sandbags', -6, 16, 0.2], ['sandbags', 8, -4, 1.2], ['crate', -20, 10, 0.4], ['military_crate', 12, 2, 1], ['sandbag_nest', -18, 14, 2.4], ['picnic_table', 22, 4, 0], ['barrel', -24, -6, 0]]);
    for (const [x, z] of [[2, 6], [16, 14], [-14, -3], [-18, 15.6], [20, -12]]) b.loot(x, z, 0.07);
    b.clear(0, 0, 44);
  }
  {
    // the lighthouse: brick, a gallery under the lantern
    const b = at(118, 9, 0, ZONE.PR_LIGHT, CREST), H = 27;
    b.cyl(0, -1, 0, 3.6, 2, 'concrete', { sides: 8 });
    for (let k = 0; k < 5; k++) b.cyl(0, 1 + (k * (H - 1)) / 5, 0, 2.5 - k * 0.12, (H - 1) / 5 + 0.02, k % 4 === 0 ? 'concrete_pale' : 'brick', { sides: 8 });
    b.box(0, H, 0.55, 6.4, 0.3, 5.3, 'concrete_pale');
    for (const s of [-1, 1]) b.box(s * 1.95, H, -2.65, 2.5, 0.3, 1.1, 'concrete_pale');
    for (const [x, z, sx, sz] of [[0, 3.1, 6.4, 0.08], [-3.15, 0, 0.08, 6.3], [3.15, 0, 0.08, 6.3]]) for (const y of [0.55, 1.05]) b.box(x, H + 0.3 + y, z, sx, 0.07, sz, 'iron');
    b.cyl(0, H + 0.3, 0.6, 1.5, 2.6, 'glass', { sides: 8 });
    b.cone(0, H + 2.9, 0.6, 1.9, 1.5, 'hall_dark', 8);
    b.cyl(0, H + 4.2, 0.6, 0.06, 5, 'iron', { sides: 5, collide: false });
    b.light(0, H + 2, 0.6, 'lamp');
    ladder(b, ladders, 0, -2.85, H + 0.3, 'The lighthouse', { stand: { x: b.wx(0, -1.55), z: b.wz(0, -1.55) }, foot: { x: b.wx(0, -4.4), z: b.wz(0, -4.4) } });
    b.loot(2, 1.6, H + 0.32);
    b.loot(5, -5, 0.07);
    b.clear(0, 0, 8);
    block(at(123, -48, 0, ZONE.PR_WARDEN, 27), { w: 26, d: 18, n: 3, mat: ['brick', 'lime_sand', 'lime_sand'], themes: ['flat', 'office', 'flat'], rng, lifts, towers, ruin: 0.35 });
  }

  // ---------------------------------------------------------------- the hill with the water tower on it, and the pad
  {
    const b = at(-129, -29, 0, ZONE.PR_WATER, HILL), H = 24;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      for (let k = 0; k < 4; k++) b.box(sx * (7 - k * 0.55), (k * H) / 4, sz * (7 - k * 0.55), 0.8, H / 4 + 0.05, 0.8, 'rust');
      b.box(sx * 7, -0.6, sz * 7, 2.2, 1.1, 2.2, 'concrete');
    }
    b.cyl(0, 0, 0, 1.1, H, 'rust', { sides: 12 });
    for (const [y, r] of [[7, 7.6], [14, 6.6]]) {
      slabRing(b, y, r, r - 2.1, 'rust');
      for (const s of [-1, 1]) for (const u of [0.55, 1.05]) (b.box(0, y + u, s * r, r * 2, 0.06, 0.06, 'iron', { collide: false }), b.box(s * r, y + u, 0, 0.06, 0.06, r * 2, 'iron', { collide: false }));
    }
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) for (const q of [-1, 1]) {
      const y = (k * H) / 4 + 3, r = 7 - k * 0.55, l = Math.hypot(r * 2, H / 4), a_ = Math.atan2(r * 2, H / 4) * q;
      b.box(0, y - l / 2, s * r, 0.14, l, 0.14, 'rust', { rz: a_, collide: false });
      b.box(s * r, y - l / 2, 0, 0.14, l, 0.14, 'rust', { rx: a_, collide: false });
    }
    slabRing(b, H, 7.6, 4.6, 'rust');
    for (const s of [-1, 1]) for (const y of [0.55, 1.05]) (b.box(0, H + y, s * 7.5, 15, 0.07, 0.07, 'iron', { collide: false }), b.box(s * 7.5, H + y, 0, 0.07, 0.07, 15, 'iron', { collide: false }));
    b.cyl(0, H - 0.2, 0, 6, 7.6, 'metal', { sides: 22 });
    for (const y of [1.5, 4.4]) b.cyl(0, H + y, 0, 6.06, 0.18, 'rust', { sides: 22, collide: false });
    b.cone(0, H + 7.4, 0, 6.4, 2, 'rust', 22);
    ladder(b, ladders, 0, -7.9, H, 'The water tower', { stand: { x: b.wx(1.8, -6.6), z: b.wz(1.8, -6.6) } });
    b.loot(6.8, 6.2, H + 0.02);
    b.loot(6.6, 4, 7.02);
    b.loot(-3, 2.6, 0.05);
    b.clear(0, 0, 13);
    const h = at(-170, -20, 0, ZONE.PR_WATER, HILL);
    h.box(0, -0.6, 0, 30, 0.66, 24, 'flag');
    h.box(0, 0.06, -11.6, 30, 0.04, 0.4, 'hazard', { collide: false });
    h.box(0, 0.06, 11.6, 30, 0.04, 0.4, 'hazard', { collide: false });
    for (const s of [-1, 1]) h.box(s * 14.6, 0.06, 0, 0.4, 0.04, 23, 'hazard', { collide: false });
    for (const [x, sx, sz] of [[-2.4, 0.9, 7], [2.4, 0.9, 7], [0, 4.4, 0.9]]) h.box(x, 0.065, 0, sx, 0.012, sz, 'hall_white', { collide: false });
    for (const [x, z, w, d, m] of [[-11, 18, 6, 5, 'tin'], [-2, 18.4, 7, 5, 'planks'], [13, 19, 7, 6, 'concrete'], [11, -18.6, 6, 5, 'concrete']]) {
      h.room(x, z, w, d, 2.7, m, { n: z > 0 ? [{ at: w / 2, w: 1.5, y0: 0, y1: 2.2 }] : [{ at: w / 2, w: 1.8, y0: 1, y1: 2, glass: true }], s: z > 0 ? [] : [{ at: w / 2, w: 1.5, y0: 0, y1: 2.2 }], e: [{ at: d / 2, w: 1.6, y0: 1, y1: 2, glass: true }], w: [] }, { roof: 'flat', t: 0.2, roofMat: m === 'concrete' ? 'concrete' : 'rust', floorMat: 'planks' });
      h.loot(x, z, 0.14);
    }
    stuff(h, [['crate', 11, 8, 0.2], ['barrel', 12.4, 8.4, 0], ['fuel_tank', -18, -4, 0]]);
    h.clear(0, 0, 20);
    steps(-150, 12.6, [0, -1], HILL - 5.4, HILL, 2.4, ZONE.PR_WATER);
  }

  // ---------------------------------------------------------------- the north-west end: both industries buildings, the power house, the stores
  apron(-350, 32, -214, 62, WORKS);
  block(at(-282, 47, PI, ZONE.PR_NEWIND, WORKS), { w: 126, d: 24, n: 2, storey: 4.4, mat: 'concrete_pale', themes: ['works', 'works'], rng, lifts, towers, piers: 'shut_red' });
  stuff(at(-282, 32, 0, ZONE.PR_NEWIND, WORKS), [['shipping_container', -50, -8, 1.5], ['army_truck', -24, -9, 1.6], ['pallet', 10, 1.2, 0], ['crate', 12, 1.4, 0.3], ['shipping_container', 40, -8.4, 1.6], ['dumpster', 56, 1.6, 0], ['jersey_barrier', 24, -9, 0.1]]);
  block(at(-425, 21, -PI / 2, ZONE.PR_MODEL, WORKS), { w: 30, d: 22, n: 4, mat: ['concrete', 'town_clay', 'town_clay', 'town_clay'], themes: ['works', 'store', 'office', 'store'], rng, lifts, towers, ruin: 0.35 });
  block(at(-298, -72, 0, ZONE.PR_STORE, WORKS), { w: 30, d: 18, n: 3, mat: 'lime_cream', themes: ['store', 'store', 'office'], rng, lifts, towers });
  {
    const b = at(-349, -42, 0, ZONE.PR_POWER, WORKS), w = 38, d = 22, h = 8.5;
    const high = (len) => [0.2, 0.4, 0.6, 0.8].map((q) => ({ at: len * q, w: 2.6, y0: 3.4, y1: 7.2, glass: true }));
    b.room(0, 0, w, d, h, 'brick', { n: [{ at: 10, w: 4.4, y0: 0, y1: 3.2 }, ...high(w)], s: [{ at: 28, w: 2.4, y0: 0, y1: 2.6 }, ...high(w)], e: [{ at: 11, w: 2, y0: 0, y1: 2.6 }], w: [{ at: 7, w: 4, y0: 0, y1: 3.4 }] }, { roof: 'gableZ', roofH: 5, t: 0.4, floorMat: 'hall_lino', roofMat: 'tin' });
    for (const x of [-10, 0, 10]) {
      b.box(x, 0.12, 2, 5, 1, 8, 'concrete');
      b.cyl(x, 1.1, 2, 1.7, 2.2, 'shut_green', { sides: 16 });
      b.box(x, 1.1, 5, 2.2, 1.4, 1.6, 'metal');
    }
    b.box(0, 4.4, -d / 2 + 1.6, w - 1, 0.2, 2.6, 'metal'); // (a gantry, up a stair)
    for (let q = 0; q < 13; q++) b.box(w / 2 - 1.6 - q * 0.42, 0.12, -d / 2 + 4, 0.43, ((13 - q) * 4.48) / 13, 1.8, 'metal');
    b.box(w / 2 - 1.4, 4.4, -d / 2 + 3.9, 2.2, 0.2, 2.2, 'metal');
    for (const x of [-12, 0, 12]) b.light(x, 7, 0, 'lamp');
    for (const [x, z, y] of [[-14, -3, 0.14], [5, 7, 0.14], [15, 5, 0.14], [-8, -9.4, 4.62], [6, -9.4, 4.62]]) b.loot(x, z, y);
    // two chimneys
    for (let k = 0; k < 7; k++) b.cyl(-w / 2 - 5, -1 + k * 6, 4, 2.1 - k * 0.16, 6.02, k % 3 === 2 ? 'shut_red' : 'brick', { sides: 14 });
    for (let k = 0; k < 5; k++) b.cyl(-w / 2 - 5, -1 + k * 6, -5, 1.5 - k * 0.1, 6.02, 'metal', { sides: 12 });
    b.clear(0, 0, 27);
    // the transformers and the oil tanks beside it
    const t = at(-311, 4, 0, ZONE.PR_POWER, WORKS);
    for (const x of [-12, -4, 4, 12]) t.prop('power_transformer', x, 0, 0, { ly: 0 });
    for (const [x, z] of [[-400, -42], [-388, -52]]) {
      const o = at(x, z, 0, ZONE.PR_POWER);
      o.cyl(0, -1.5, 0, 4.6, 7.5, 'shut_red', { sides: 22 });
      o.cyl(0, 6, 0, 4.7, 0.3, 'metal', { sides: 22 });
      o.clear(0, 0, 7);
    }
  }
  // the water works on the shore under New Industries: settling tanks in a stepped concrete bank, a pump house on piles
  {
    const b = at(-282, 112, 0, ZONE.PR_PUMPS, QUAY);
    b.box(0, -3.4, 0, 100, 3.45, 40, 'flag');
    for (const x of [-34, -12, 10, 32]) {
      for (let k = 0; k < 3; k++) b.box(x, 0, -18.6 + k * 4.4, 18, 7.6 - k * 2.4, 4.4, 'concrete');
      b.cyl(x - 4, 5.4, -14.2, 1.3, 2.6, 'rust', { sides: 14 });
      b.cyl(x + 4, 5.4, -14.2, 1.3, 2.6, 'rust', { sides: 14 });
      b.loot(x, -10, 2.84);
    }
    for (const x of [-23, -1, 21]) for (let k = 0; k < 24; k++) b.box(x, -0.5, -20 + k * 0.5, 3.6, 0.5 + ((24 - k) * 7.6) / 24, 0.51, 'concrete');
    b.room(-20, 10, 22, 14, 4.4, 'tin', { n: [{ at: 6, w: 2.4, y0: 0, y1: 2.7 }, { at: 16, w: 3, y0: 1, y1: 2.4, glass: true }], s: [{ at: 5, w: 3, y0: 1, y1: 2.4, glass: true }, { at: 17, w: 2, y0: 0, y1: 2.6 }], e: [{ at: 7, w: 2.6, y0: 0, y1: 2.8 }], w: [{ at: 7, w: 3, y0: 1, y1: 2.4, glass: true }] }, { roof: 'flat', roofMat: 'rust', t: 0.25 });
    b.box(-24, 4.7, 10, 12, 3.2, 12, 'tin');
    b.box(-24, 7.9, 10, 13, 0.3, 13, 'rust');
    for (const x of [-28, -14]) b.cyl(x, -2.6, 22, 1.5, 8, 'rust', { rx: PI / 2, sides: 14, collide: false });
    b.box(-20, 0, 19, 24, 0.2, 5, 'planks');
    for (let x = -31; x <= -9; x += 5.5) b.cyl(x, -6, 21, 0.22, 6.2, 'rust', { sides: 7 });
    b.room(28, 10, 14, 10, 3.2, 'concrete', { n: [{ at: 7, w: 1.8, y0: 0, y1: 2.4 }], s: [{ at: 7, w: 3, y0: 1, y1: 2.2, glass: true }], e: [], w: [{ at: 5, w: 1.8, y0: 0, y1: 2.4 }] }, { roof: 'flat', t: 0.4 });
    stuff(b, [['shipping_container', 10, 4, 1.3], ['crate', 2, 12, 0.3], ['crate', 3.4, 12.4, 0.8], ['barrel', 40, 2, 0], ['barrel', 41, 2.6, 0], ['boat', 44, 14, 0.6], ['jersey_barrier', 14, 16, 0]]);
    for (const [x, z] of [[-22, 8], [-14, 14], [28, 10], [3, 10], [42, 12]]) b.loot(x, z, z > 7 && x < 30 && x !== 3 ? 0.14 : 0.07);
    b.clear(0, 0, 40);
  }

  // ---------------------------------------------------------------- the dock side: the club, the sally port, the barracks, the quay, the ship
  block(at(-174, -126, 0, ZONE.PR_CLUB, LEVEL), { w: 32, d: 20, n: 2, storey: 4, mat: 'lime_sand', themes: ['flat', 'office'], rng, lifts, towers, ruin: 0.8 });
  block(at(104, -131, PI, ZONE.PR_BARRACKS, QUAY), { w: 88, d: 20, n: 4, mat: ['concrete', 'lime_cream', 'lime_cream', 'lime_cream'], themes: ['store', 'flat', 'office', 'flat'], rng, lifts, towers, lift: true });
  {
    // the sally port: a gatehouse astride the road, a room either side and one over it
    const b = at(-32, -140, 0, ZONE.PR_GATE, LEVEL);
    for (const s of [-1, 1]) {
      const c = s * 9.6;
      b.room(0, c, 20, 9, 4, 'brick', { [s < 0 ? 's' : 'n']: [{ at: 6, w: 1.8, y0: 0, y1: 2.5 }, { at: 15, w: 1.6, y0: 1, y1: 2.6, glass: true }], [s < 0 ? 'n' : 's']: [{ at: 5, w: 1.4, y0: 1.1, y1: 2.4, glass: true }, { at: 15, w: 1.8, y0: 0, y1: 2.5 }], w: [{ at: 4.5, w: 1.6, y0: 1, y1: 2.5, glass: true }], e: [{ at: 4.5, w: 1.6, y0: 1, y1: 2.5, glass: true }] }, { roof: 'flat', t: 0.6, floorMat: 'concrete' });
      b.loot(-5, c, 0.14);
      b.loot(5, c + s * 1.4, 0.14);
      b.light(0, 3.2, c, 'lamp');
    }
    b.box(0, 4.6, 0, 10, 0.4, 11, 'concrete');
    b.box(0, 5, -5, 10, 1.1, 0.4, 'brick');
    b.box(0, 5, 5, 10, 1.1, 0.4, 'brick');
    for (let q = 0; q < 14; q++) b.box(11 + q * 0.42, 0, 9.6, 0.43, ((14 - q) * 4.3) / 14, 1.8, 'concrete');
    b.loot(0, 0, 5.02);
    b.clear(0, 0, 20);
  }
  {
    const b = at(158, -184, 0, ZONE.PR_DOCK, QUAY);
    b.box(0, -4.6, 0, 200, 4.65, 45, 'flag');
    at(158, -140, 0, ZONE.PR_DOCK, QUAY).box(0, -1.4, 0, 200, 1.45, 44, 'town_road');
    for (let x = -96; x <= 96; x += 12) b.cyl(x, 0.05, -21.6, 0.3, 0.7, 'iron', { sides: 8 });
    // containers, two high here and there
    for (const [x, z, ry, up] of [[-86, -8, 0, 1], [-80, 6, PI / 2, 0], [-60, -10, PI / 2, 1], [-46, 4, 0, 1], [-24, -12, PI / 2, 0], [-6, 8, 0, 1], [2, 8, 0, 0], [34, -10, 0, 1], [48, 6, PI / 2, 1], [92, 8, 0, 1]]) {
      const c = b.sub(x, z, ry, 0.05);
      for (let k = 0; k <= up; k++) c.box(k * 0.15, k * 2.6, k * 0.3, 2.45, 2.6, 6.1, ['shut_red', 'olive', 'shut_blue', 'rust'][(x + 400 + k) % 4]);
      if (up && rng.chance(0.5)) c.loot(0, 0, 5.24);
    }
    // a harbour crane: a turning house on a plinth, its jib out over the ship on two long legs
    const k = b.sub(18, -8);
    k.box(0, 0, 0, 9, 1.4, 9, 'concrete');
    k.cyl(0, 1.4, 0, 2.6, 0.8, 'metal', { sides: 16 });
    k.box(0, 2.2, 0.6, 5, 3.2, 6, 'shut_blue');
    k.box(1.4, 5.4, -1, 2, 1.8, 2.2, 'glass');
    for (const s of [-1, 1]) {
      k.box(s * 0.9, 9.4 - 10, -9, 0.35, 21, 0.35, 'hazard', { rx: -0.95, collide: false });
      k.box(s * 2.4, 5.8 - 7.4, 6.6, 0.35, 14.8, 0.35, 'hazard', { rx: 0.62, collide: false });
      k.box(s * 2.4, 0, 11.4, 1.6, 1.4, 1.6, 'concrete');
    }
    for (let q = 0; q < 8; q++) k.box(0, 5.2 + q * 1.35, -2.4 - q * 1.9, 1.9, 0.14, 0.14, 'hazard', { collide: false });
    // sheds along the back
    b.room(-78, 27, 26, 10, 4, 'lime_sand', { n: [{ at: 6, w: 3.4, y0: 0, y1: 3 }, { at: 19, w: 3.4, y0: 0, y1: 3 }], s: [], e: [{ at: 5, w: 1.6, y0: 0, y1: 2.3 }], w: [{ at: 5, w: 2, y0: 1, y1: 2.3, glass: true }] }, { roof: 'gableZ', roofH: 3, roofMat: 'rooftile' });
    b.room(76, 40, 28, 14, 4.2, 'lime_cream', { n: [{ at: 7, w: 3.6, y0: 0, y1: 3.2 }, { at: 21, w: 3.6, y0: 0, y1: 3.2 }], s: [{ at: 14, w: 3, y0: 1, y1: 2.6, glass: true }], e: [{ at: 7, w: 1.8, y0: 0, y1: 2.4 }], w: [{ at: 7, w: 1.8, y0: 0, y1: 2.4 }] }, { roof: 'gableZ', roofH: 4, roofMat: 'rust' });
    stuff(b, [['crate', -36, -4, 0.2], ['crate', -34.6, -4.4, 0.6], ['pallet', -14, 2, 0], ['barrel', 26, 4, 0], ['barrel', 27, 4.6, 0], ['army_truck', 60, 26, 1.5], ['box_truck', -30, 32, 1.6], ['jersey_barrier', -52, 22, 0.1], ['jersey_barrier', -46, 22.4, 0], ['jersey_barrier', 14, 24, 0.2], ['crate', 70, 14, 0.3], ['crate', 71.4, 14.6, 0], ['fuel_truck', 30, 34, 1.5], ['forklift', 8, 0, 0]]);
    for (const [x, z] of [[-78, 27], [70, 40], [84, 42], [-36, -6], [-14, 4], [26, 6], [56, -14], [-68, 2], [6, -16]]) b.loot(x, z, z > 25 ? 0.14 : 0.07);
    // the dock's guard tower
    const t = b.sub(-20, 20);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) t.box(sx * 1.6, 0, sz * 1.6, 0.3, 11, 0.3, 'rust');
    t.box(0, 11, 0.55, 5, 0.25, 3.9, 'metal');
    for (const s of [-1, 1]) t.box(s * 1.6, 11, -1.9, 1.8, 0.25, 1, 'metal');
    for (const [x, z, sx, sz] of [[0, 2.4, 5, 0.1], [-2.45, 0.4, 0.1, 4.2], [2.45, 0.4, 0.1, 4.2]]) t.box(x, 11.25, z, sx, 1.05, sz, 'lime_cream');
    t.box(0, 13.9, 0.3, 5.6, 0.25, 5.4, 'hall_dark');
    for (const sx of [-1, 1]) t.box(sx * 2.4, 12.3, 2.3, 0.15, 1.6, 0.15, 'metal', { collide: false });
    ladder(t, ladders, 0, -2.2, 11.25, 'The dock tower', { stand: { x: t.wx(0, -0.9), z: t.wz(0, -0.9) } });
    t.loot(1.2, 1.2, 11.27);
    ship(b.sub(24, -33.5, 0, -QUAY + WATER_LEVEL), rng);
    b.clear(0, 20, 60);
    steps(150, -121, [0, 1], QUAY, 13.4, 2.6, ZONE.PR_DOCK);
  }

  // ---------------------------------------------------------------- the row: houses in their colours close together along the streets
  {
    const two = (top) => ['brick', top, top];
    for (const [x, z, ry, w, d, n, m] of [
      [222, 10, PI / 2, 24, 16, 2, two('shut_rose')], [258, -54, 0, 20, 16, 3, two('lime_blue')], [286, -56, 0, 20, 16, 2, two('lime_ochre')], [314, -56, 0, 20, 16, 2, two('lime_rose')], [352, -46, -PI / 2, 24, 15, 3, two('lime_cream')],
      [262, 4, PI, 22, 16, 2, two('lime_cream')], [312, 6, PI, 24, 18, 3, ['brick', 'shut_mint', 'shut_mint']], [256, 60, PI, 20, 14, 2, two('lime_ochre')], [288, 60, PI, 20, 14, 3, two('lime_blue')], [318, 60, PI, 20, 14, 2, two('lime_sand')],
    ]) block(at(x, z, ry, ZONE.PR_PARADE, ROW), { w, d, n, mat: m, themes: ['flat', 'flat', n > 2 ? 'office' : 'flat'], rng, lifts, towers, ruin: 0.15 });
    const b = at(284, 0, 0, ZONE.PR_PARADE, ROW);
    stuff(b, [['street_bench', -6, -14, 0], ['trash_bin', -9, -14, 0], ['car_wreck', 20, -30, 1.6], ['car_open', -28, 40, 1.4], ['van_wreck', 52, 14, 0.1], ['jersey_barrier', -40, -34, 0.6], ['sandbags', 4, 26, 0.2], ['army_truck', -4, 30, 1.6], ['sandbag_nest', 10, 22, 0], ['picnic_table', -44, 34, 0], ['fire_hydrant', 34, -36, 0], ['mail_dropbox', 14, 32, 0], ['crate', 44, -18, 0.4], ['phone_booth', -2, -36, 0]]);
    for (const [x, z] of [[-6, -12], [10, 24], [52, 20], [-44, 32], [44, -20]]) b.loot(x, z, 0.04);
    b.clear(0, 0, 60);
    // walls holding it up, and steps down to the road along the shore
    wallAlong([[204, 68, ROW], [366, 68, ROW]], 0.8, 'concrete', ZONE.PR_PARADE, 5);
    wallAlong([[366, 68, ROW], [366, -14, ROW]], 0.8, 'concrete', ZONE.PR_PARADE, 5);
  }
  // the battery at the point: gun pits of the old fort, a bunker behind them
  {
    const b = at(398, -3, PI / 2, ZONE.PR_BATTERY, LEVEL);
    b.room(0, -1, 18, 8, 3, 'concrete', { n: [{ at: 4, w: 3, y0: 1, y1: 1.9 }, { at: 14, w: 3, y0: 1, y1: 1.9 }, { at: 9, w: 3, y0: 1, y1: 1.9 }], s: [{ at: 5, w: 1.8, y0: 0, y1: 2.4 }, { at: 13, w: 1.8, y0: 0, y1: 2.4 }], e: [], w: [] }, { roof: 'flat', t: 0.7, floorMat: 'concrete' });
    for (const x of [-19, 19]) {
      b.cyl(x, -0.8, 0, 5.6, 1, 'concrete', { sides: 18 });
      for (let q = 0; q < 9; q++) b.box(x + Math.sin(q * 0.5 - 2) * 5.2, 0.2, Math.cos(q * 0.5 - 2) * 5.2, 2.8, 1.1, 0.7, 'concrete', { ry: q * 0.5 - 2 });
      b.cyl(x, 0.2, 0, 1.5, 0.9, 'concrete', { sides: 14 });
      b.box(x, 1.1, 0, 2.2, 1.6, 3, 'olive');
      b.cyl(x, -0.6, 4.6, 0.26, 6.6, 'olive', { rx: PI / 2 - 0.16, collide: false });
      b.loot(x + 2.6, -2, 0.23);
    }
    for (const x of [-5, 5]) (b.loot(x, -1, 0.14), b.light(x, 2.6, -1, 'lamp'));
    b.clear(0, 0, 24);
  }

  // ---------------------------------------------------------------- the west shelf: the garrison's yard, the greenhouses, the boathouse
  block(at(64, 84, 0, ZONE.PR_GARDEN, 13), { w: 44, d: 19, n: 3, mat: ['concrete', 'concrete_pale', 'concrete_pale'], themes: ['store', 'lab', 'office'], rng, lifts, towers, lift: false });
  {
    const b = at(128, 84, 0, ZONE.PR_GARDEN, 13);
    b.room(10, 8, 34, 12, 4.4, 'concrete', { n: [{ at: 6, w: 5, y0: 0, y1: 3.6 }, { at: 17, w: 5, y0: 0, y1: 3.6 }, { at: 28, w: 5, y0: 0, y1: 3.6 }], s: [{ at: 17, w: 2, y0: 0, y1: 2.4 }], e: [{ at: 6, w: 3, y0: 1, y1: 2.6, glass: true }], w: [] }, { roof: 'flat', t: 0.35 });
    // the mast on it, and a dish
    b.cyl(24, 4.7, 8, 0.12, 13, 'shut_red', { sides: 6, collide: false });
    b.prop('satellite_dish', 4, 9, 0.6, { ly: 4.72 });
    stuff(b, [['army_truck', -4, -10, 1.6], ['army_truck', 12, 7, 0], ['jersey_barrier', -14, -14, 0], ['jersey_barrier', -9, -14, 0], ['crate', 22, 6, 0.3], ['sandbag_nest', -20, 6, 0.4], ['floodlight_tower', 26, -12, 0.4], ['generator', 30, -8, 0]]);
    for (const [x, z] of [[0, 8], [11, 10], [22, 9], [-20, 7.4], [27, -10], [8, 10]]) b.loot(x, z, z > 7.5 && x >= 0 ? 0.14 : 0.04);
    b.clear(8, 0, 30);
    const g = at(-160, 70, 0, ZONE.PR_GARDEN, 13);
    for (const x of [-14, 6]) {
      const y = heightAt(-160 + x, 70) - 13, c = g.sub(x, 0, 0, y + 0.2);
      const pane = (len) => Array.from({ length: Math.floor(len / 3) }, (_, q) => ({ at: 1.5 + q * 3, w: 2.6, y0: 0.7, y1: 2.6, glass: true }));
      c.box(0, -1.6, 0, 14.4, 1.65, 20.4, 'concrete');
      c.wall(-7, -10, 7, -10, 2.9, 0.12, 'metal', [{ at: 7, w: 2, y0: 0, y1: 2.4 }]);
      c.wall(7, 10, -7, 10, 2.9, 0.12, 'metal', [{ at: 7, w: 2, y0: 0, y1: 2.4 }]);
      c.wall(-7, 10, -7, -10, 2.9, 0.12, 'metal', pane(20));
      c.wall(7, -10, 7, 10, 2.9, 0.12, 'metal', pane(20));
      for (let z = -8; z <= 8; z += 4) c.box(0, 2.9, z, 14, 0.12, 0.16, 'metal', { collide: false });
      for (const s of [-1, 1]) {
        c.box(s * 3.6, 0, 0, 2, 0.9, 15, 'planks');
        for (let z = -6; z <= 6; z += 1.7) c.box(s * 3.6, 0.9, z, 1.5, rng.range(0.3, 0.8), 1.1, z % 2 > 0 ? 'leaf' : 'bloom', { collide: false });
      }
      c.loot(0, 3, 0.07);
      c.clear(0, 0, 13);
    }
  }
  {
    const b = at(76, 148, PI, ZONE.PR_BOATS, 0.2);
    b.room(0, 1, 20, 14, 4.4, 'barn', { n: [{ at: 10, w: 6, y0: 0, y1: 3.6 }], s: [{ at: 10, w: 7, y0: 0, y1: 3.6 }], e: [{ at: 7, w: 1.6, y0: 0, y1: 2.3 }], w: [{ at: 7, w: 2.2, y0: 1, y1: 2.4, glass: true }] }, { roof: 'gable', roofH: 3.4, roofMat: 'tin' });
    b.box(0, -0.3, -24, 5, 0.3, 32, 'dockwood');
    for (let z = -38; z <= -12; z += 7) for (const s of [-1, 1]) b.cyl(s * 2.4, -6, z, 0.18, 6.8, 'dockwood', { sides: 7 });
    for (const [x, z, ry] of [[-6, 0, 0.2], [5, -1, 2.9]]) b.prop('boat', x, z, ry, { ly: 0.12 });
    for (const [x, z] of [[0, 4], [-8, 6], [0, -34]]) b.loot(x, z, z < -30 ? 0.03 : 0.14);
    b.clear(0, 0, 14);
  }
  // what stands about in the yards: stacks, pallets, barrels, a barrier here and there, never where somebody has to get through
  {
    const L = mulberry32((seed ^ 0x51c7) >>> 0), put = [], q0 = [];
    const KINDS = ['crate', 'crate', 'military_crate', 'pallet', 'barrel', 'jersey_barrier', 'sandbags', 'dumpster', 'fuel_tank', 'generator'].filter((t) => PROPS[t]);
    for (const [x0, z0, x1, z1, y, n] of [[62, -204, 254, -166, QUAY, 46], [150, -160, 250, -122, QUAY, 12], [-346, 16, -216, 31, WORKS, 16], [-330, 98, -236, 130, QUAY, 14], [-84, -39, 90, -33, CREST, 12], [100, -30, 124, 18, CREST, 9], [208, -44, 360, -16, ROW, 12], [210, 24, 360, 48, ROW, 14], [92, 66, 166, 100, 13, 14], [-440, 4, -408, 12, WORKS, 5]]) {
      for (let k = 0, got = 0; k < n * 14 && got < n; k++) {
        const x = L.range(x0, x1), z = L.range(z0, z1), t = KINDS[L.int(0, KINDS.length - 1)], ry = L.range(0, PI);
        if (put.some(([a, c]) => Math.hypot(a - x, c - z) < 5) || staticGrid.query(x, z, 2.6, q0).some((c) => c.y1 > y + 0.4 && c.y0 < y + 2 && (c.hx === undefined || boxReach(c, x, z, 2.6)))) continue;
        if (roadDistAt(x, z) < 4.6 || MOUTHS.some((m) => Math.hypot(m.x - x, m.z - z) < 12) || Math.abs(heightAt(x, z) - y) > 0.6) continue;
        const b = at(x, z, ry, ZONE.FOREST, y);
        b.prop(t, 0, 0, 0, { ly: 0.05, seed: L.int(0, 99) });
        if (t.endsWith('crate') && L() < 0.6) b.prop('crate', 1.25, 0.2, 0.3, { ly: 0.05, seed: L.int(0, 99) }), L() < 0.5 && b.prop('barrel', -1.1, 0.5, 0, { ly: 0.05 });
        put.push([x, z]);
        got++;
        if (L() < 0.16) b.loot(0, 2, 0.07);
      }
    }
  }
  // the sea wall along the road round the point, a lamp every so often
  {
    const r = roads.find((q) => q.name === 'Point Road');
    let last = null;
    for (let k = 3; k < r.hs.length - 2; k += 2) {
      const x = r.pts[k * 2], z = r.pts[k * 2 + 1], dx = r.pts[k * 2 + 2] - r.pts[k * 2 - 2], dz = r.pts[k * 2 + 3] - r.pts[k * 2 - 1], l = Math.hypot(dx, dz) || 1, o = r.width + 1.5;
      const s = inland(x + (dz / l) * 12, z - (dx / l) * 12) < inland(x - (dz / l) * 12, z + (dx / l) * 12) ? 1 : -1, px = x + (dz / l) * s * o, pz = z - (dx / l) * s * o;
      if (roadDistAt(px, pz) < 2.4 || MOUTHS.some((m) => Math.hypot(m.x - px, m.z - pz) < 14) || (px > 50 && px < 104 && pz > 100) || (px < -226 && px > -340 && pz > 60)) {
        last = null;
        continue;
      }
      const at_ = [px, pz, heightAt(px, pz)];
      if (last && Math.hypot(last[0] - px, last[1] - pz) < 24) wallAlong([[last[0], last[1], Math.min(last[2], at_[2])], at_], 0.95, 'concrete', ZONE.FOREST, 4);
      if (k % 8 === 3) lampPost(px, pz, Math.atan2(-(x - px), -(z - pz)), at_[2] + 1, ZONE.FOREST);
      last = at_;
    }
  }
  // the hatches: a ladder from the tunnels up into a house
  for (const [name, x, z, top] of [['Pump house hatch', -238, -17, null], ['Magazine hatch', -114, 17, null], ['Bunker hatch', 291, 5, null], ['Cistern hatch', 126, -75, null]]) {
    const y = top ?? heightAt(x, z), bottom = LEVEL - DOWN, b = at(x, z, 0, ZONE.PR_TUNNELS, bottom), H = y - bottom;
    const hutch = at(x, z, 0, ZONE.PR_TUNNELS, y);
    for (const s of [-1, 1]) {
      b.box(s * 0.62, 2.9, 0, 0.08, H - 2.9, 1.3, 'concrete', { collide: false });
      b.box(0, 2.9, s * 0.62, 1.3, H - 2.9, 0.08, 'concrete', { collide: false });
      b.box(s * 0.24, 0, 0.42, 0.05, H + 0.9, 0.05, 'metal', { collide: false });
      hutch.box(s * 0.8, -0.3, 0, 0.3, 0.5, 1.9, 'concrete', { collide: false });
      hutch.box(0, -0.3, s * 0.8, 1.9, 0.5, 0.3, 'concrete', { collide: false });
    }
    hutch.box(0, 0.06, 0, 1.3, 0.03, 1.3, 'dark', { collide: false });
    hutch.box(0.1, 0.1, 1.5, 1.5, 1.45, 0.07, 'rust', { rx: 0.2, collide: false });
    for (let q = 0.3; q < H + 0.8; q += 0.36) b.box(0, q, 0.42, 0.48, 0.04, 0.04, 'metal', { collide: false });
    ladders.push({ ladder: true, name, hang: { x, z }, stand: { x, z: z - 1.6 }, foot: { x, z: z - 0.7 }, top: y, bottom });
    hutch.clear(0, 0, 4);
  }

  // ---------------------------------------------------------------- along the roads: lamps, wrecks, something to get behind
  const taken = (x, z, r) => staticGrid.query(x, z, r, []).some((c) => c.y1 > heightAt(x, z) + 0.4 && c.y0 < heightAt(x, z) + 2) || MOUTHS.some((m) => Math.hypot(m.x - x, m.z - z) < 13);
  for (const r of roads) if (r.kind === A) for (let k = 6; k < r.hs.length - 6; k += 7) {
    const x = r.pts[k * 2], z = r.pts[k * 2 + 1], dx = r.pts[k * 2 + 2] - x, dz = r.pts[k * 2 + 3] - z, l = Math.hypot(dx, dz) || 1, s = k % 2 ? 1 : -1;
    const px = x + (dz / l) * s * (r.width + 1.4), pz = z - (dx / l) * s * (r.width + 1.4);
    if (roadDistAt(px, pz) < 2.6 || taken(px, pz, 1.2)) continue;
    at(px, pz, 0, ZONE.FOREST).prop('streetlight', 0, 0, Math.atan2(-(x - px), -(z - pz)), {});
  }
  for (const r of roads) for (let k = 9; k < r.hs.length - 9; k += 15) {
    const s = k % 2 ? 1 : -1, x = r.pts[k * 2], z = r.pts[k * 2 + 1], dx = r.pts[k * 2 + 2] - x, dz = r.pts[k * 2 + 3] - z, l = Math.hypot(dx, dz) || 1, o = r.width + rng.range(1.5, 6);
    const px = x + (dz / l) * s * o, pz = z - (dx / l) * s * o, type = ['sandbags', 'jersey_barrier', 'crate', 'barrel', 'pallet', 'sandbag_nest', 'jersey_barrier', 'dumpster'][rng.int(0, 7)];
    if (roadDistAt(px, pz) < 3.4 || taken(px, pz, 3)) continue;
    at(px, pz, 0, ZONE.FOREST).prop(type, 0, 0, Math.atan2(dx, dz) + rng.range(-0.4, 0.4), {});
    if (rng.chance(0.4)) at(px, pz, 0, ZONE.FOREST).loot(0, 1.8, 0.05);
  }

  // ---------------------------------------------------------------- what grows: cypress and eucalyptus on the slopes, brush, boulders along the shore
  const TREE_R = [0.42, 0.4, 0.38, 0.3, 0.3, 0.24, 0.34, 0.36], ROCK_R = [0.9, 1.2, 0.7];
  const trees = [], rocks = [], crags = [], bushes = [], q = [];
  const clear = (x, z, pad) => kit.clears.every(([a, c, r]) => (x - a) ** 2 + (z - c) ** 2 > (r + pad) ** 2) && PADS.every((p) => rectOff(x, z, p) > pad) && roadDistAt(x, z) > 3.2 + pad;
  const bare = (x, z, pad) => PADS.every((p) => rectOff(x, z, p) > pad) && roadDistAt(x, z) > 3.4 + pad && MOUTHS.every((m) => Math.hypot(m.x - x, m.z - z) > 13);
  // (a box is asked by its own sides: the grid only knows the circle round it)
  const free = (x, z, r) => !staticGrid.query(x, z, r, q).some((c) => c.y1 > heightAt(x, z) - 1 && (c.hx === undefined || boxReach(c, x, z, r)));
  const V = mulberry32((seed ^ 0x9177) >>> 0);
  for (let k = 0; k < 22000 && trees.length < 430 * 6; k++) {
    const x = V.range(-470, 440), z = V.range(-205, 165), d = inland(x, z);
    if (d < 13 || G.nA(x / 40, z / 40) < -0.05 + V() * 0.3 || !clear(x, z, 1.4)) continue;
    const v = 7, scale = V.range(0.75, 1.25), r = TREE_R[v] * scale;
    if (!free(x, z, r + 2)) continue;
    const y = heightAt(x, z);
    staticGrid.add(makeTree(x, z, y - 1, y + 14 * scale, r, v, trees.length / 6));
    trees.push(x, y, z, scale, V.range(0, 6.28), v);
  }
  // the steep faces: ledges and buttresses of stone set into them, solid as they look (client/render/models/vegetation.js getCragVariants)
  const BED = [[-2.6, 0.7, 1.9, 1.7], [0, 0.7, 2, 1.7], [2.6, 0.8, 1.9, 1.7], [-2, 3.2, 1.8, 5], [0.6, 3.2, 1.9, 5]]; // [x, z, r, how high] of its own frame
  for (let k = 0; k < 60000 && crags.length < 1300 * 6; k++) {
    const x = V.range(-490, 456), z = V.range(-218, 178), gx = (heightAt(x + 3, z) - heightAt(x - 3, z)) / 6, gz = (heightAt(x, z + 3) - heightAt(x, z - 3)) / 6, steep = Math.hypot(gx, gz);
    if (steep < 0.62 || !bare(x, z, 1.6) || heightAt(x, z) < WATER_LEVEL - 3) continue;
    // (up the bank from here: as tall as what is left of it over this spot)
    const ux = gx / steep, uz = gz / steep, y = heightAt(x, z), up = Math.max(heightAt(x + ux * 5, z + uz * 5), heightAt(x + ux * 9, z + uz * 9)) - y;
    if (up < 2.4) continue;
    const v = V() < 0.6 ? 4 : 5, scale = Math.min(1.5, up / 6) * V.range(0.8, 1.05), ry = Math.atan2(gx, gz) + V.range(-0.25, 0.25), r = 3 * scale;
    if (!free(x + ux * 2 * scale, z + uz * 2 * scale, r * 0.9)) continue;
    crags.push(x, y - 0.5 * scale, z, scale, ry, v);
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const [lx, lz, cr, h] of BED) staticGrid.add(makeCyl(x + (c * lx + sn * lz) * scale, z + (-sn * lx + c * lz) * scale, y - 2, y + (h - 0.5) * scale, cr * scale, COL.STATIC | COL.ROCK));
  }
  for (let k = 0; k < 16000 && rocks.length < 1100 * 6; k++) {
    const x = V.range(-480, 446), z = V.range(-212, 172), d = inland(x, z), steep = Math.hypot(heightAt(x + 2, z) - heightAt(x - 2, z), heightAt(x, z + 2) - heightAt(x, z - 2)) / 4;
    if (d < 1 || (d > 12 && steep < 0.75 && V() > 0.03) || !bare(x, z, 1.5)) continue;
    const v = V.int(0, 2), scale = V.range(0.8, steep > 0.75 ? 3.4 : d > 12 ? 1.3 : 2.6), r = ROCK_R[v] * scale, y = heightAt(x, z) - 0.28 * scale;
    if (y < WATER_LEVEL - 0.6 || !free(x, z, r + 0.4)) continue;
    rocks.push(x, y, z, scale, V.range(0, 6.28), v);
    staticGrid.add(makeCyl(x, z, y - 1, y + r * 0.9, r * 0.85, COL.STATIC | COL.ROCK));
  }
  for (let k = 0; k < 16000 && bushes.length < 2600 * 6; k++) {
    const x = V.range(-470, 440), z = V.range(-205, 165);
    if (inland(x, z) < 9 || G.nA(x / 24 + 9, z / 24) < V() * 0.3 || !clear(x, z, 0.6)) continue;
    bushes.push(x, heightAt(x, z), z, V.range(0.6, 1.4), V.range(0, 6.28), V.int(0, 2));
  }

  // ---------------------------------------------------------------- what stands about to be driven, and where things are bought
  for (const [vk, x, z, yaw] of [
    [VEH.ATV, 232, -156, 0.4], [VEH.DIRT, 236, -156, 0.4], [VEH.CAR, 150, -154, 1.5], [VEH.ATV, 118, 14, 0], [VEH.DIRT, 121, 14, 0], [VEH.CAR, 116, -28, 0], [VEH.ATV, -118, -52, 0], [VEH.DIRT, -212, 70, 2],
    [VEH.CAR, -280, 26, 1.5], [VEH.ATV, -400, 46, 1], [VEH.DIRT, -330, -20, 1], [VEH.CAR, 216, -60, 0], [VEH.ATV, 350, 50, 0], [VEH.DIRT, 246, 50, 2], [VEH.ATV, 404, 30, 0.5], [VEH.DIRT, -40, 122, 1.5], [VEH.CAR, 120, 112, 1.5], [VEH.HELI, -170, -20, PI / 2], [VEH.HELI, 240, -186, 0],
  ]) ride(vk, x, z, yaw);
  for (const [x, z, ry, y] of [[104, 12, 0, CREST + 0.05], [-60, 40, PI, YARD + 0.05], [222, -164, PI, QUAY + 0.05], [-160, -108, 0.4], [-208, 40, PI / 2], [-336, -10, 1], [214, 10, -PI / 2, ROW], [340, 60, PI, ROW], [100, 132, 0], [-54, -124, 0, LEVEL], [285, -6, 0, LEVEL - DOWN], [-232, -8, PI, LEVEL - DOWN], [-146, -30, PI / 2, HILL]]) stations.push({ x, z, ry, y: y ?? heightAt(x, z) });
  for (const s of stations) {
    const b = at(s.x, s.z, s.ry, ZONE.FOREST, s.y);
    b.box(0, 0, 0, 1.5, 1.05, 0.8, 'olive');
    b.box(0, 1.05, 0.12, 1.3, 0.62, 0.42, 'hall_dark', { rx: -0.2, collide: false });
    b.box(0, 1.16, -0.115, 1.1, 0.4, 0.02, 'hall_glow', { rx: -0.2, collide: false });
    b.box(0.62, 1.05, 0.25, 0.05, 1.3, 0.05, 'metal', { collide: false });
    b.box(0, 0.35, -0.41, 1.2, 0.08, 0.02, 'hazard', { collide: false });
  }

  for (const l of kit.lootSpawns || []) if (!mine.under(l.x, l.y + 0.3, l.z)) l.y = Math.max(l.y, heightAt(l.x, l.z) + 0.05);
  const { floorAt, rayTerrain } = groundQueries({ heightAt, mine, rail: null, ceiling: CREST + 60 });
  const zones = PLACES.map(([id, x, z, r]) => ({ id, x, z, ry: 0, h: heightAt(x, z), flat: r, clear: r, blend: 8, dirt: 0.25, name: ZONE_NAMES[id] }));
  const zoneById = Object.fromEntries(zones.map((o) => [o.id, o]));
  const zoneAt = (x, z) => {
    let best = ZONE.FOREST, bd = 1;
    for (const zn of zones) {
      const d = Math.hypot(x - zn.x, z - zn.z) / zn.flat;
      if (d < bd) [bd, best] = [d, zn.id];
    }
    return best;
  };
  const start = [0, 1, 2, 3].map((k) => ({ x: 114 + k * 2, z: 2, y: CREST + 0.05, yaw: 0 }));
  return {
    seed, kind: WORLD.ISLE, size: SIZE, half: HALF, gridN: N, posScale: POS_SCALE_WIDE,
    heights: G.heights, roadDist, roadKind, heightAt, floorAt, mine, ocean: true,
    arena: { hx: HALF, hz: HALF, map: 4, name: PELICAN.name, spawns: [start, start], posts: start, level: LEVEL, front: true, coast: COAST },
    front: { flags: [], bases: [], area: [-500, -240, 470, 190], lifts },
    towers, turbines: [], ladders, rides, stations,
    backways: mine.portals.map((p) => ({ x: p.x, z: p.z, y: p.y, name: p.name, hint: p.cave ? 'a way in from the shore' : 'into the tunnels' })),
    clinic: null, darks: [], darkAt: () => 0, fair: null, rail: null,
    roadDistAt, roadKindAt, rayTerrain, isDeepWater: (x, z) => heightAt(x, z) < WATER_LEVEL - 0.95,
    zoneAt, zones, zoneById, roads, highway: roads[0],
    lake: null, ponds: [], river: null, creek: null, landmarks: [], marks: [], sea: null,
    lakeAt: () => -1e6, reachAt: (x, z) => inland(x, z) > 2, cliffAt: () => -1e6, forestAt: (x, z) => clamp(G.nA(x / 60, z / 60), 0, 1) * 0.6, strips: [],
    walls: [], paved: PAVED.map(([x0, z0, x1, z1]) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, ry: 0 })), tunnels: [],
    trees: new Float32Array(trees), rocks: new Float32Array(rocks), ships: [], crags: new Float32Array(crags), bushes: new Float32Array(bushes),
    parts, props, lights, roofs, staticGrid, structGrid, colliderGrids: [staticGrid, structGrid],
    lootSpawns, containers: [], partSpots: [], openings, openingNear: () => null, sites: [], resourceSpawns: [], hordeSpawns: start, crowds: [],
    spawnPoints: start, startCrates: [], start: { ...start[0] },
    car: { x: 900, z: 900, y: WATER_LEVEL - 13, ry: 0, fall: true },
    cemetery: null, bridge: null, runway: null, city: null, farms: [], homes: [],
  };
}
const PAVED = [[-86, -50, 128, 26], [-352, 14, -212, 80], [-446, 0, -404, 42], [-374, -58, -324, -26], [56, -208, 260, -116], [384, -30, 414, 24]];
const PLACES = [
  [ZONE.PR_CELLS, 14, -10, 72], [ZONE.PR_YARD, -62, 20, 34], [ZONE.PR_LIGHT, 118, 8, 16], [ZONE.PR_WARDEN, 122, -48, 24], [ZONE.PR_WATER, -148, -26, 48], [ZONE.PR_NEWIND, -282, 46, 72], [ZONE.PR_MODEL, -425, 20, 36],
  [ZONE.PR_POWER, -350, -42, 36], [ZONE.PR_STORE, -296, -72, 28], [ZONE.PR_CLUB, -174, -126, 32], [ZONE.PR_GATE, -32, -141, 30], [ZONE.PR_BARRACKS, 104, -131, 46], [ZONE.PR_DOCK, 160, -186, 84], [ZONE.PR_PARADE, 284, 0, 92],
  [ZONE.PR_BATTERY, 402, -4, 34], [ZONE.PR_GARDEN, 96, 82, 74], [ZONE.PR_BOATS, 76, 150, 26], [ZONE.PR_PUMPS, -282, 112, 50],
];
const dr2 = (at) => ({ at, w: 1.5, y0: 0, y1: 2.3 });
const boxReach = (c, x, z, r) => Math.abs((x - c.x) * c.c - (z - c.z) * c.s) < c.hx + r && Math.abs((x - c.x) * c.s + (z - c.z) * c.c) < c.hz + r;
function slabRing(b, top, R, r, mat = 'metal') {
  for (const s of [-1, 1]) {
    b.box(0, top - 0.25, (s * (R + r)) / 2, R * 2, 0.25, R - r, mat);
    b.box((s * (R + r)) / 2, top - 0.25, 0, R - r, 0.25, r * 2, mat);
  }
}
void CELLS;
// A freighter lying at the quay, its bow toward -X: a hold open to the sky fore and aft with cargo in it, the bridge between the after hold and the
// stern, masts with their booms. Its builder stands at the water line
function ship(b, rng) {
  const D = 5.4, L = 100, hull = 'hall_dark', low = 'rust', half = [[-46, 1.2], [-42, 3], [-37, 5], [-31, 6.4], [30, 7], [40, 6.6], [46, 5.4]];
  // the hull in slices, narrowing to the bow; two holds let into it
  const holds = [[-24, -8], [-2, 14]];
  for (let i = 0; i < half.length; i++) {
    const [x, w] = half[i], n = i + 1 < half.length ? half[i + 1][0] : 50;
    for (const [y0, y1, m] of [[-4, 1.2, low], [1.2, 3.1, 'hazard'], [3.1, D, hull]]) {
      if (x === -31) {
        for (const s of [-1, 1]) b.box((x + n) / 2, y0, s * (w - 0.6), n - x, y1 - y0, 1.2, m);
        if (y0 < 0) b.box((x + n) / 2, y0, 0, n - x, 3.6, w * 2, m);
        else if (y0 < 2) for (const [a, c] of [[x, holds[0][0]], [holds[0][1], holds[1][0]], [holds[1][1], n]]) b.box((a + c) / 2, -0.4, 0, c - a, D + 0.4, w * 2 - 2.4, 'metal');
      } else b.box((x + n) / 2, y0, 0, n - x, y1 - y0, w * 2, m);
    }
    for (const s of [-1, 1]) if (!(s > 0 && x === -31)) b.box((x + n) / 2, D, s * (w - 0.1), n - x, 0.95, 0.18, hull);
  }
  // (the rail on the quay's side has a gap at the gangways)
  for (const [a, c] of [[-31, -6], [-3, 18], [21, 30]]) b.box((a + c) / 2, D, 6.3, c - a, 0.95, 0.18, hull);
  b.box(-44, D, 0, 6, 1.6, 4, hull);
  for (const [a, c] of holds) {
    for (const s of [-1, 1]) b.box((a + c) / 2, D, s * 5.3, c - a, 0.8, 0.25, 'metal');
    for (const x of [a, c]) b.box(x, D, 0, 0.25, 0.8, 10.6, 'metal');
    b.box((a + c) / 2, -0.4, 0, c - a, 0.05, 10.6, 'planks');
    b.box((a + c) / 2 - 3, -0.35, -2.6, 6, 2.5, 2.4, 'shut_red');
    b.box((a + c) / 2 + 3, -0.35, 2.6, 6, 2.5, 2.4, 'olive');
    for (let q = 0; q < 18; q++) b.box(c - 0.6 - q * 0.42, -0.35, -4.2, 0.43, ((18 - q) * (D + 0.35)) / 18, 1.7, 'metal');
    b.loot((a + c) / 2, 0, -0.33);
    b.light((a + c) / 2, 3.6, 0, 'lamp');
  }
  // the bridge, two decks and a roof; stairs up its side
  const X = 27;
  b.room.call(b.sub(X, 0, 0, D), 0, 0, 14, 10, 2.9, 'hall_white', { n: [{ at: 7, w: 1.6, y0: 0, y1: 2.2 }], s: [{ at: 4, w: 1.6, y0: 0, y1: 2.2 }, { at: 10, w: 1.6, y0: 1, y1: 2, glass: true }], w: [{ at: 5, w: 1.6, y0: 0, y1: 2.2 }], e: [{ at: 5, w: 1.6, y0: 0, y1: 2.2 }] }, { roof: 'flat', t: 0.2, roofMat: 'planks', floorMat: 'planks' });
  const U = b.sub(X - 1.5, 0, 0, D + 3.2);
  U.room(0, 0, 9, 9, 2.7, 'hall_white', { n: [{ at: 4.5, w: 5, y0: 0.9, y1: 2, glass: true }], s: [{ at: 4.5, w: 5, y0: 0.9, y1: 2, glass: true }], w: [{ at: 4.5, w: 6, y0: 0.9, y1: 2, glass: true }], e: [{ at: 4.5, w: 1.5, y0: 0, y1: 2.2 }] }, { roof: 'flat', t: 0.2, roofMat: 'metal', floorMat: 'planks' });
  U.loot(0, 1, 0.14);
  b.loot(X, 2, D + 0.14);
  for (let q = 0; q < 10; q++) b.box(X + 12 - q * 0.45, D, -4.2, 0.46, ((q + 1) * 3.2) / 10, 1.6, 'metal');
  b.cyl(41, D, 0, 1.7, 9, 'shut_red', { sides: 16 });
  b.cyl(41, D + 9, 0, 1.75, 1, 'hall_dark', { sides: 16 });
  b.loot(45, 1, D + 0.02);
  b.loot(-39, 0, D + 0.02);
  // the masts
  for (const x of [-5, 17]) {
    b.cyl(x, D, 0, 0.55, 16, 'metal', { sides: 10 });
    b.box(x, D + 14.4, 0, 1, 0.5, 9, 'metal', { collide: false });
    for (const s of [-1, 1]) b.cyl(x - 5.2, D + 0.2, s * 3, 0.16, 13.4, 'metal', { rz: -0.86, sides: 6, collide: false });
  }
  // the gangways to the quay
  for (const x of [-4.5, 19.5]) for (let q = 0; q < 12; q++) b.box(x, D - 0.2 - q * 0.16, 7 + q * 0.42, 2.2, 0.2, 0.44, 'planks');
  void L, rng;
}
