// Kestrel Valley (map 7): the big battlefield, still being tried out. 2 km of it: a city on a shelf over a river with towers one goes up
// by stair or by lift, a metro and a storm drain under it, a works across the river, an airfield, wind turbines along a ridge that can be
// climbed, two bridges, roads, and a power line on its pylons from one side to the other. An invented place.
// What is played on it is Conquest (server/conquest.js): it has every field the terminal's world has (front.js, airport.js), and `front`
// says where the flags, the bases, the lifts and the edge of the fight are. Heights come first (shape), then what stands on them.
import { GRID_STEP, WATER_LEVEL } from './constants.js';
import { ZONE, ZONE_NAMES } from './defs.js';
import { heightSampler } from './heightfield.js';
import { createNoise2D, fbm, clamp, lerp, smoothstep, mulberry32 } from './rng.js';
import { createKit } from './worldkit.js';
import { WORLD } from './acts.js';
import { POS_SCALE_WIDE } from './protocol.js';
import { groundQueries } from './worldquery.js';
import { plantVegetation } from './mainland/vegetation.js';
import { digUnder, dressUnder } from './airport/underground.js';
import { LEVEL, DOWN } from './airport/layout.js';
import { COL, makeBox } from './collision.js';
import { CQ } from './conquest.js';
import { VEH } from './vehicles.js';
import { PROPS } from './props.js';

export const VALLEY_SIZE = 2048;
const HALF = VALLEY_SIZE / 2;
const N = VALLEY_SIZE / GRID_STEP + 1;
const { PI } = Math;
export const AREA = [-620, -600, 640, 700];

// [zone, x, z, how far it is level, the height of it]
const PLACES = [
  [ZONE.VL_TOWN, 20, 0, 170, LEVEL],
  [ZONE.VL_WORKS, -390, 90, 95, LEVEL - 1.5],
  [ZONE.VL_FIELD, 420, 130, 150, LEVEL + 1],
  [ZONE.VL_WIND, 330, -400, 34, LEVEL + 34],
  [ZONE.VL_NORTH, -360, -430, 92, LEVEL + 3],
  [ZONE.VL_SOUTH, 400, 560, 92, LEVEL + 2],
];
const RIVER = [[-60, -1100], [-120, -800], [-230, -560], [-215, -330], [-250, -140], [-235, 40], [-205, 220], [-120, 420], [-60, 640], [-90, 860], [-40, 1100]];
const RIVER_HW = 20;
// [name, points, half its width, kind (1: dirt)]
const ROADS = [
  ['Valley Highway', [[-1000, 160], [-700, 120], [-480, 60], [-330, 20], [-236, 0], [-140, -8], [20, -10], [180, -6], [300, 40], [420, 40], [600, 10], [800, -60], [1010, -40]], 6.5, 0],
  ['Ridge Road', [[-1000, -420], [-700, -470], [-440, -400], [-360, -372], [-280, -345], [-215, -330], [-120, -318], [0, -260], [40, -180], [40, -10]], 4.6, 0],
  ['Turbine Track', [[0, -260], [110, -310], [210, -350], [300, -372], [410, -360], [540, -300], [660, -260]], 3.2, 1],
  ['South Road', [[40, -10], [40, 180], [70, 300], [190, 400], [290, 470], [400, 540], [640, 640], [900, 760]], 4.6, 0],
  ['Airfield Road', [[300, 40], [330, 250], [320, 360], [290, 470]], 4, 0],
];
// where a road crosses the river it goes over on a deck: [road, the crossing]
const BRIDGES = [[0, [-236, 0]], [1, [-215, -330]]];
const SPAN = 52; // m either way of the middle

const segDist = (x, z, ax, az, bx, bz) => {
  const ex = bx - ax, ez = bz - az;
  const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
};
const lineDist = (x, z, pts) => {
  let d = 1e9;
  for (let i = 0; i + 1 < pts.length; i++) d = Math.min(d, segDist(x, z, ...pts[i], ...pts[i + 1]));
  return d;
};

// ---------------------------------------------------------------- the ground
function shape(seed) {
  const nA = createNoise2D(seed + 711), nB = createNoise2D(seed + 712);
  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * GRID_STEP - HALF, z = j * GRID_STEP - HALF;
    const rim = smoothstep(620, 1000, Math.hypot(x * 0.95, z));
    const ridge = Math.exp(-(((z + 400 - x * 0.12) / 105) ** 2)) * smoothstep(40, 260, x) * (1 - smoothstep(620, 860, x));
    let h = LEVEL + 3 + fbm(nA, x / 260, z / 260, 4) * 11 + ridge * 30 + rim * (34 + fbm(nB, x / 170, z / 170, 4) * 46);
    for (const [, px, pz, flat, ph] of PLACES) h = lerp(ph, h, smoothstep(flat, flat + 75, Math.hypot(x - px, z - pz)));
    const d = lineDist(x, z, RIVER);
    if (d < 95) {
      const bank = smoothstep(RIVER_HW, 78, d);
      h = lerp(WATER_LEVEL - 3.2 - (1 - Math.min(1, d / RIVER_HW)) * 2.4, h, bank);
    }
    heights[j * N + i] = h;
  }
  // ---- the roads, laid into it as the airport's are (airport/ground.js)
  const terrain = heightSampler(heights, N, HALF);
  const roadDist = new Float32Array(N * N).fill(99), roadKind = new Uint8Array(N * N), roadH = new Float32Array(N * N);
  const iOf = (v) => clamp((v + HALF) / GRID_STEP, 0, N - 1);
  const over = (x, z) => BRIDGES.some(([, [bx, bz]]) => Math.hypot(x - bx, z - bz) < SPAN - 6);
  const roads = ROADS.map(([name, ctrl, width, kind]) => {
    const pts = [...ctrl[0]];
    let length = 0;
    for (let i = 0; i + 1 < ctrl.length; i++) {
      const [ax, az] = ctrl[i], [bx, bz] = ctrl[i + 1];
      const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 6));
      for (let k = 1; k <= n; k++) pts.push(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      length += l;
    }
    for (let pass = 0; pass < 10; pass++) for (let k = 2; k < pts.length - 2; k++) pts[k] = (pts[k - 2] + pts[k] * 2 + pts[k + 2]) / 4;
    const n = pts.length / 2;
    let hs = Float32Array.from({ length: n }, (_, k) => Math.max(WATER_LEVEL + 7.4, terrain(pts[k * 2], pts[k * 2 + 1])));
    for (let pass = 0; pass < 40; pass++) {
      const q = hs.slice();
      for (let k = 1; k < n - 1; k++) q[k] = (hs[k - 1] + hs[k] * 2 + hs[k + 1]) / 4;
      hs = q;
    }
    return { pts: new Float32Array(pts), hs, kind, width, name, length, spans: [] };
  });
  // (the city's streets are level, and so is each deck)
  for (const r of roads) for (let k = 0; k < r.hs.length; k++) {
    const x = r.pts[k * 2], z = r.pts[k * 2 + 1];
    for (const [, px, pz, flat, ph] of PLACES) r.hs[k] = lerp(ph, r.hs[k], smoothstep(flat - 10, flat + 60, Math.hypot(x - px, z - pz)));
  }
  const decks = BRIDGES.map(([r, [bx, bz]]) => {
    const p = roads[r].pts, hs = roads[r].hs;
    const near = [];
    for (let k = 0; k < hs.length; k++) if (Math.hypot(p[k * 2] - bx, p[k * 2 + 1] - bz) < SPAN) near.push(k);
    const a = near[0], b = near[near.length - 1], y = Math.max(WATER_LEVEL + 8, (hs[a] + hs[b]) / 2);
    for (let k = 0; k < hs.length; k++) {
      const d = Math.hypot(p[k * 2] - bx, p[k * 2 + 1] - bz);
      hs[k] = lerp(y, hs[k], smoothstep(SPAN, SPAN + 60, d));
    }
    return { ax: p[a * 2], az: p[a * 2 + 1], bx: p[b * 2], bz: p[b * 2 + 1], y, w: roads[r].width };
  });
  const BLEND = 9;
  for (const road of roads) {
    const p = road.pts, reach = road.width + BLEND;
    for (let s = 0; s < p.length / 2 - 1; s++) {
      const ax = p[s * 2], az = p[s * 2 + 1], ex = p[s * 2 + 2] - ax, ez = p[s * 2 + 3] - az, el2 = ex * ex + ez * ez || 1;
      if (over(ax + ex / 2, az + ez / 2)) continue;
      for (let j = Math.ceil(iOf(Math.min(az, az + ez) - reach)); j <= iOf(Math.max(az, az + ez) + reach); j++) for (let i = Math.ceil(iOf(Math.min(ax, ax + ex) - reach)); i <= iOf(Math.max(ax, ax + ex) + reach); i++) {
        const x = -HALF + i * GRID_STEP, z = -HALF + j * GRID_STEP;
        const t = clamp(((x - ax) * ex + (z - az) * ez) / el2, 0, 1);
        const d = Math.hypot(x - ax - ex * t, z - az - ez * t) - (road.width - 2.6), k = j * N + i;
        if (d >= roadDist[k]) continue;
        roadDist[k] = d;
        roadKind[k] = road.kind;
        roadH[k] = road.hs[s] + (road.hs[s + 1] - road.hs[s]) * t;
      }
    }
  }
  for (let k = 0; k < N * N; k++) if (roadDist[k] < 2.6 + BLEND) heights[k] = lerp(heights[k], roadH[k], 1 - smoothstep(3, 2.6 + BLEND, roadDist[k]));
  const near = (x, z) => Math.round(iOf(z)) * N + Math.round(iOf(x));
  return { heights, heightAt: heightSampler(heights, N, HALF), roads, decks, roadDist, roadKind, roadDistAt: (x, z) => roadDist[near(x, z)], roadKindAt: (x, z) => roadKind[near(x, z)], nA };
}

// ---------------------------------------------------------------- what stands on it
const STOREY = 3.6, STEPS = 12, RUN = 0.36, T = 0.3, SLAB = 0.24;
const CAR = 1.3; // half a lift's car (front.js)

// A tower: w x d m, n storeys, its front at the builder's -Z. One core at the back - a stair whose flights change sides at each floor, and a
// lift that stops at every one - and before it, floors that are each laid out their own way: offices off a corridor, a floor of desks behind
// low screens, flats, and gutted ones with a hole broken through to the floor under it. A window every few strides, to be shot out of.
export const FLOOR = { LOBBY: 0, OFFICES: 1, DESKS: 2, FLATS: 3, GUTTED: 4 };
function tower(b, { w, d, n, mat = 'concrete', rng, lifts, towers }) {
  const hw = w / 2, hd = d / 2, H = n * STOREY;
  const L = STEPS * RUN, LANE = 1.7, PASS = 1.4;
  const cz = hd - T - 0.1; // the core's back
  const x0 = -hw + 1.2; // the stair's left side
  const lx = x0 + LANE * 2 + PASS + CAR + 0.25, lz = cz - CAR - 0.25; // the lift
  const zA = cz - L - 1.1, zB = cz - 1.1; // the flights' ends: there is a landing at both
  const xr = lx + CAR + 0.45, z1 = zA - 1.7; // the room beside the core; the corridor's other wall
  const kinds = Array.from({ length: n }, (_, k) => (k === 0 ? FLOOR.LOBBY : 1 + ((k + rng.int(0, 1)) % 4)));
  const hole = (k) => (k > 0 && k < n && kinds[k] === FLOOR.GUTTED ? [((k * 37) % 5) - 2 - 1.3, -hd + 2.6] : null);
  const win = (len, off = 0) => {
    const out = [];
    for (let s = 2.1 + off; s < len - 1.6; s += 3.1) out.push({ at: s, w: 2, y0: 0.95, y1: 2.75, glass: true });
    return out;
  };
  const pier = (x) => -hw + 3.65 + 3.1 * Math.max(0, Math.round((x + hw - 3.65) / 3.1)); // (an inner wall meets the front between two windows)
  const door = (len) => [{ at: len / 2, w: 2.8, y0: 0, y1: 2.7 }, ...win(len).filter((o) => Math.abs(o.at - len / 2) > 2.6)];
  b.box(0, -1.2, 0, w + 0.6, 1.32, d + 0.6, 'concrete');
  const IN = 0.14, dr = (at, dw = 1.3) => ({ at, w: dw, y0: 0, y1: 2.3 });
  const put = (type, x, z, ry, y) => PROPS[type] && b.prop(type, x, z, ry, { ly: y, seed: rng.int(0, 99) });
  for (let f = 0; f < n; f++) {
    const y = 0.12 + f * STOREY, h = STOREY - SLAB, kind = kinds[f];
    b.wall(-hw, -hd, hw, -hd, h, T, mat, f ? win(w) : door(w), y);
    b.wall(hw, hd, -hw, hd, h, T, mat, f ? win(w).filter((o) => o.at < hw - xr - 0.8) : [{ at: 3, w: 1.6, y0: 0, y1: 2.4 }], y);
    b.wall(-hw, hd, -hw, -hd, h, T, mat, win(d, 1).filter((o) => o.at > L + 1.6), y);
    b.wall(hw, -hd, hw, hd, h, T, mat, f ? win(d) : door(d), y);
    // its floor and its ceiling
    const [under, wallM] = [['tile_lobby', 'plaster_a'], ['carpet_office', 'plaster_a'], ['carpet_desks', 'plaster_a'], ['parquet', 'plaster_b'], [null, 'brick']][kind];
    if (under) {
      b.box(0, y, (z1 - hd + T) / 2, w - T * 2, 0.012, z1 + hd - T, under, { collide: false });
      b.box((xr + hw - T) / 2, y, (z1 + hd - T) / 2, hw - T - xr, 0.012, hd - T - z1, under, { collide: false });
      b.box((xr - hw + T) / 2, y, (z1 + zA) / 2, xr + hw - T, 0.012, zA - z1, under, { collide: false });
    }
    const roofM = kind === FLOOR.FLATS ? 'ceil_plain' : 'ceil_tile', up = y + STOREY - SLAB - 0.045;
    const lid = (ax, az, bx, bz) => bx - ax > 0.1 && bz - az > 0.1 && b.box((ax + bx) / 2, up, (az + bz) / 2, bx - ax, 0.04, bz - az, roofM, { collide: false });
    {
      const q = hole(f + 1);
      if (q) {
        lid(-hw + T, -hd + T, hw - T, q[1]), lid(-hw + T, q[1], q[0], q[1] + 2.6), lid(q[0] + 2.6, q[1], hw - T, q[1] + 2.6), lid(-hw + T, q[1] + 2.6, hw - T, zA);
      } else lid(-hw + T, -hd + T, hw - T, zA);
      lid(xr, zA, hw - T, hd - T);
    }
    // its lights: some are out, one hangs by its wire
    for (const lz2 of [-hd * 0.66, -hd * 0.22, z1 + 0.85]) for (const lx2 of [-hw * 0.62, 0, hw * 0.62]) {
      const out2 = rng.chance(kind === FLOOR.GUTTED ? 0.75 : 0.25);
      b.box(lx2, up - 0.05, lz2, 1.25, 0.05, 0.22, out2 ? 'dark' : 'tube', { collide: false, rz: out2 && rng.chance(0.3) ? 0.35 : 0 });
    }
    // the floor over it, open above the flight that comes up through it, and where the one above is broken through
    const k = f % 2, ox = x0 + k * LANE; // (that flight's side)
    const top = y + STOREY - SLAB;
    const s = (ax, az, bx, bz) => bx - ax > 0.02 && bz - az > 0.02 && b.box((ax + bx) / 2, top, (az + bz) / 2, bx - ax, SLAB, bz - az, 'concrete');
    const q0 = hole(f + 1);
    if (q0) {
      const [hx, hz] = q0;
      s(-hw, -hd, hw, hz);
      s(-hw, hz, hx, hz + 2.6);
      s(hx + 2.6, hz, hw, hz + 2.6);
      s(-hw, hz + 2.6, hw, zA);
    } else s(-hw, -hd, hw, zA);
    s(-hw, zB, hw, hd);
    s(-hw, zA, ox, zB);
    s(ox + LANE, zA, hw, zB);
    // the flight: up away from the front, or back toward it. A rail along the drop
    for (let q = 0; q < STEPS; q++) b.box(ox + LANE / 2, y, k ? zB - (q + 0.5) * RUN : zA + (q + 0.5) * RUN, LANE - 0.06, ((q + 1) * STOREY) / STEPS, RUN + 0.01, 'concrete');
    b.box(x0 + LANE * 2 + 0.06, y, (zA + zB) / 2, 0.08, 1, L, 'metal');
    // the lift's shaft, open to each floor
    for (const sx of [-1, 1]) b.box(lx + sx * (CAR + 0.125), y, lz, 0.25, h, CAR * 2 + 0.5, 'concrete');
    b.box(lx, y, lz + CAR + 0.125, CAR * 2, h, 0.25, 'concrete');
    b.box(lx, y + 2.45, lz - CAR - 0.1, CAR * 2, h - 2.45, 0.2, 'concrete');
    // the room beside the core
    if (xr < hw - 3) {
      b.wall(xr, z1, xr, hd - T, h, IN, wallM, [dr(1.2)], y);
      put(kind === FLOOR.FLATS ? 'double_bed' : kind === FLOOR.LOBBY ? 'vending_machine' : ['shelf', 'filing_cabinet', 'vending_machine', 'sofa'][rng.int(0, 3)], hw - 2.2, hd - 0.9, PI, y);
    }
    const front = z1 + hd; // (how deep what is before the corridor is)
    const px = [pier(-w / 6), pier(w / 6 + 1)];
    if (kind === FLOOR.LOBBY) {
      for (const sx of [-1, 1]) for (const z of [-hd * 0.62, z1 + 0.4]) b.box(sx * hw * 0.45, y, z, 0.6, h, 0.6, 'plaster');
      put('reception_desk', hw * 0.12, z1 - 1.9, 0, y);
      put('waiting_chairs', -hw * 0.3, -hd * 0.55, 0.2, y);
      put('paper_scatter', 1, -hd * 0.4, 0, y);
      b.box(-hw * 0.55, y, -hd * 0.3, 0.7, 0.55, 2.6, 'olive');
      b.box(hw * 0.7, y, -hd * 0.25, 0.7, 1.15, 2.8, 'concrete');
    } else if (kind === FLOOR.OFFICES) {
      b.wall(-hw, z1, xr, z1, h, IN, wallM, [dr((px[0] + hw) / 2 - 0.4), dr((px[0] + px[1]) / 2 + hw)], y);
      b.wall(px[0], -hd, px[0], z1, h, IN, wallM, [dr(front - 1.4)], y);
      b.wall(px[1], -hd, px[1], z1, h, IN, wallM, [dr(1.6)], y);
      for (const x of [(px[0] - hw) / 2, (px[0] + px[1]) / 2, (px[1] + hw) / 2]) {
        put('office_desk', x, -hd + 2 + rng.range(0, 2.4), rng.int(0, 1) * PI, y);
        put('office_chair', x + 0.3, -hd + 4.4, rng.range(0, 6), y);
        if (rng.chance(0.6)) put(rng.chance(0.5) ? 'filing_cabinet' : 'bookshelf', x + 1.2, z1 - 0.75, PI, y);
        if (rng.chance(0.5)) put('paper_scatter', x, -hd + 5.5, 1, y);
      }
    } else if (kind === FLOOR.DESKS) {
      // low screens in rows: one crouches along them
      for (let q = 0; q < 3; q++) {
        const x = px[0] - 1.6 + q * 5.2;
        if (x > hw - 2) continue;
        b.box(x, y, -hd + front * 0.5, 0.1, 1.3, front - 4.4, 'planks');
        for (const z of [-hd + front * 0.36, -hd + front * 0.66]) {
          b.box(x, y, z, 3.1, 1.3, 0.1, 'planks');
          put('office_desk', x + (q % 2 ? 1 : -1), z + 0.9, q % 2 ? PI / 2 : -PI / 2, y);
        }
      }
      for (const sx of [-1, 1]) b.box(sx * hw * 0.5, y, z1, 0.5, h, 0.5, 'concrete');
    } else if (kind === FLOOR.FLATS) {
      const zm = -hd + front * 0.52;
      b.wall(-hw, z1, xr, z1, h, IN, wallM, [dr(hw - 2.2), dr(hw + 1.6)], y);
      b.wall(-0.4, -hd + 0.1, -0.4, z1, h, IN, wallM, [dr(front * 0.26)], y);
      b.wall(-hw, zm, -0.4, zm, h, IN, wallM, [dr(hw - 2.4)], y);
      b.wall(-0.4, zm, hw, zm, h, IN, wallM, [dr(2.6), dr(hw - 1.4)], y);
      put('double_bed', -hw + 2, -hd + 2, 0, y);
      put('wardrobe', -hw + 4.4, zm - 0.6, PI, y);
      put('sofa', hw * 0.5, -hd + 1.2, 0, y);
      put('rug', hw * 0.5, -hd + 2.8, 0, y);
      put('tv_set', hw * 0.5, zm - 0.6, PI, y);
      put('kitchen_table', hw * 0.45, zm + 2, 0, y);
      put('chair', hw * 0.45 + 1.2, zm + 2.2, 1.2, y);
      put('kitchen_counter', -hw * 0.5, z1 - 0.55, PI, y);
      put('fridge', -hw * 0.5 + 1.6, z1 - 0.6, PI, y);
      put('stove', -hw * 0.5 - 1.5, z1 - 0.6, PI, y);
    } else {
      // gutted: what is left of its walls, heaps, the hole in its floor
      b.wall(-hw, z1, px[0] + 0.6, z1, h, IN, 'brick', [dr(3, 2.2)], y);
      b.wall(px[1], -hd + front * 0.45, px[1], z1, h, IN, 'brick', [], y);
      b.box(-hw * 0.45, y, -hd * 0.1, 2.6, 0.9, 1.1, 'brick', { ry: 0.4 });
      b.box(hw * 0.62, y, -hd * 0.45, 1.6, 1.3, 1.6, 'concrete', { ry: 0.7 });
      b.box(hw * 0.1, y, z1 - 0.6, 2.2, 1.15, 0.5, 'planks');
      put('ceiling_debris', hw * 0.35, -hd * 0.7, 1, y);
      put('debris', -hw * 0.6, z1 - 2, 2, y);
      put('office_chair', hw * 0.7, -1, 2, y);
      const [hx, hz] = hole(f);
      for (const [x, z, sx, sz] of [[hx + 1.3, hz - 0.12, 2.8, 0.2], [hx - 0.12, hz + 1.3, 0.2, 2.6]]) b.box(x, y, z, sx, 0.22, sz, 'concrete');
    }
    for (const sx of [-1, 1]) if (kind !== FLOOR.LOBBY && kind !== FLOOR.DESKS) b.box(sx * hw * 0.42 + 0.3, y, -hd * 0.42, 0.45, h, 0.45, 'concrete');
    b.light(rng.range(-3, 3), y + 2.7, -hd * 0.45, 'lamp');
    if (f % 2) b.light(lx - 2.4, y + 2.8, zA - 0.6, 'lamp');
  }
  // the roof: a parapet to lie behind, the house the lift comes up in
  const y = 0.12 + H;
  for (const [x, z, sx, sz] of [[0, -hd + 0.15, w, 0.3], [0, hd - 0.15, w, 0.3], [-hw + 0.15, 0, 0.3, d], [hw - 0.15, 0, 0.3, d]]) b.box(x, y, z, sx, 1.05, sz, mat);
  for (const sx of [-1, 1]) b.box(lx + sx * (CAR + 0.125), y, lz, 0.25, 3.1, CAR * 2 + 0.5, 'concrete');
  b.box(lx, y, lz + CAR + 0.125, CAR * 2, 3.1, 0.25, 'concrete');
  b.box(lx, y + 3.1, lz, CAR * 2 + 0.5, 0.5, CAR * 2 + 0.5, 'concrete');
  b.box(hw * 0.45, y, -hd * 0.2, 2.4, 1.5, 1.6, 'metal');
  b.box(-hw * 0.2, y, -hd * 0.5, 1.6, 1.1, 1.6, 'metal');
  b.roofSpan(0, 0, hw, hd, 0.12 + STOREY - SLAB, H - STOREY);
  b.clear(0, 0, Math.hypot(hw, hd) + 3);
  const dir = [-b.s, -b.c]; // (its door: toward the front)
  const low = b.y0 + 0.12, stops = Array.from({ length: n + 1 }, (_, k) => low + k * STOREY);
  const lift = { x: b.wx(lx, lz), z: b.wz(lx, lz), d: dir, ry: Math.atan2(dir[0], dir[1]), r: CAR, top: low + H, low, stops };
  // (what the bots find their way through it by: server/towernav.js)
  towers.push({ x: b.ox, z: b.oz, c: b.c, s: b.s, hw, hd, n, y0: low, storey: STOREY, lift, lx, lz, kinds, flights: Array.from({ length: n }, (_, k) => ({ x: x0 + (k % 2) * LANE + LANE / 2, z0: k % 2 ? zB + 0.45 : zA - 0.45, z1: k % 2 ? zA - 0.45 : zB + 0.45 })) });
  lifts.push(lift);
}

// a wind turbine: a tower with a ladder up it, a deck round its top to lie on, the house of its generator. The blades are drawn, and turn (client)
function turbine(b, H, out) {
  b.cyl(0, -1.5, 0, 3.4, 1.9, 'concrete', { sides: 16 });
  for (let k = 0; k < 6; k++) b.cyl(0, 0.3 + (k * H) / 6, 0, 1.95 - k * 0.13, H / 6 + 0.02, 'plaster', { sides: 16 });
  // the deck, a hatch in it over the ladder; rails one can lie down and shoot under
  b.box(0, H, 0.55, 6.2, 0.3, 5.1, 'metal');
  for (const s of [-1, 1]) b.box(s * 1.85, H, -2.55, 2.5, 0.3, 1.1, 'metal');
  for (const [x, z, sx, sz] of [[0, 3.05, 6.2, 0.08], [0, -3.05, 6.2, 0.08], [-3.05, 0, 0.08, 6.2], [3.05, 0, 0.08, 6.2]]) for (const y of [0.55, 1.05]) b.box(x, H + 0.3 + y, z, sx, 0.08, sz, 'metal');
  for (const x of [-3.05, 0, 3.05]) for (const z of [-3.05, 3.05]) b.box(x, H + 0.3, z, 0.08, 1.1, 0.08, 'metal');
  b.box(0, H + 0.3, 0.7, 2.2, 2.6, 3.6, 'plaster');
  // the ladder: up its -Z side, through the gap in the rail
  for (const sx of [-1, 1]) b.box(sx * 0.3, 0.2, -2.35, 0.07, H + 1.1, 0.07, 'metal', { collide: false });
  for (let y = 0.5; y < H + 1; y += 0.42) b.box(0, y, -2.35, 0.6, 0.05, 0.05, 'metal', { collide: false });
  b.light(0, H + 3.2, 0.7, 'lamp');
  b.clear(0, 0, 7);
  const at = (lx, lz) => ({ x: b.wx(lx, lz), z: b.wz(lx, lz) });
  out.ladders.push({ ladder: true, name: 'The turbine', hang: at(0, -2.62), stand: at(0, -1.55), foot: at(0, -3.4), top: b.y0 + H + 0.3, bottom: b.y0 - 0.02 }); // (climbed as the cave's ropes are: ropes.js)
  out.turbines.push({ x: b.wx(0, 0), z: b.wz(0, 0), y: b.y0 + H + 1.9, ry: b.ry });
}

// a pylon of the power line
function mast(b, H, arms) {
  // (a lattice of flat bars: seen through, and as solid as its four corners)
  const half = (y) => 2.6 - 2.05 * Math.min(1, y / (H * 0.78));
  const step = H / 8;
  for (let k = 0; k < 8; k++) {
    const y = k * step, a = half(y), c = half(y + step), m = (a + c) / 2, lean = Math.atan2(a - c, step), L = Math.hypot(step, a - c);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * m, y + step / 2 - L / 2, sz * m, 0.17, L + 0.1, 0.17, 'metal', { rx: -sz * lean, rz: sx * lean, collide: false });
    for (const [ry, off] of [[0, 1], [0, -1], [PI / 2, 1], [PI / 2, -1]]) {
      const D = Math.hypot(m * 2, step), t = Math.atan2(m * 2, step) * (k % 2 ? 1 : -1);
      const s = b.sub(0, 0, ry);
      s.box(0, y + step / 2 - D / 2, off * m, 0.09, D, 0.09, 'metal', { rz: t, collide: false });
      s.box(0, y, off * a, a * 2, 0.09, 0.09, 'metal', { collide: false });
    }
  }
  for (const [y, w] of arms) {
    b.box(0, y, 0, w * 2, 0.26, 0.5, 'metal', { collide: false });
    for (const s of [-1, 1]) b.box(s * w, y - 1.1, 0, 0.16, 1.1, 0.16, 'glass', { collide: false });
  }
}

export function createValley(seed) {
  const G = shape(seed);
  const { heightAt, roads, decks, roadDist, roadKind, roadDistAt, roadKindAt } = G;
  const rng = mulberry32((seed ^ 0x3e57) >>> 0);
  const kit = createKit({ rng, heightAt, half: HALF });
  const { Builder, staticGrid, structGrid, parts, props, lights, roofs, openings } = kit;
  kit.spawnPoints = [];
  kit.startCrates = [];
  kit.levelRoad = roadDistAt;
  const zones = PLACES.map(([id, x, z, flat, h]) => ({ id, x, z, ry: 0, h, flat, clear: flat, blend: 40, dirt: 0.2, name: ZONE_NAMES[id] }));
  const zoneById = Object.fromEntries(zones.map((z) => [z.id, z]));
  const at = (x, z, ry, zone, y = heightAt(x, z)) => {
    const b = new Builder(x, z, ry, y);
    b.zone = zone;
    return b;
  };
  const lifts = [], towers = [], out = { ladders: [], turbines: [] };

  // ---- under the city: the metro, from both ends of the main street to a platform under the square, and a drain to the river's bank
  const M = {
    west: { x: -66, z: 26, d: [1, 0], zone: ZONE.VL_METRO },
    metroE: { x: 118, z: 26, d: [-1, 0], zone: ZONE.VL_METRO },
    metro: { x: 76, z: -82, d: [0, 1], zone: ZONE.VL_METRO },
    drain: { x: -130, z: 74, d: [1, 0], zone: ZONE.VL_METRO, name: 'Storm drain' },
    // three caves outside the city, and a way under its towers from each: two to be crawled, and one wide enough to ride through, once
    // what has come down in it is blown out of the way
    north: { x: 34, z: -152, d: [0, 1], zone: ZONE.VL_METRO, cave: true, name: 'North cave' },
    south: { x: 6, z: 158, d: [0, -1], zone: ZONE.VL_METRO, cave: true, name: 'South cave' },
    east: { x: 178, z: 34, d: [-1, 0], zone: ZONE.VL_METRO, cave: true, name: 'East cave' },
  };
  const plat = { x: 26, z: 34, hw: 9, hl: 26, ry: PI / 2 }, vault = { x: -40, z: 78, hw: 8, hl: 9, ry: 0 }, plant = { x: 76, z: -40, hw: 7, hl: 7, ry: 0 };
  // (a cellar under each of four towers, and the hatch up into it)
  const CAVES = [], LOWS = [[20, -116, 9], [14, -82, 8], [0, 124, 9], [24, 88, 8], [44, 77, 7]];
  const cellars = [[72, 57], [-6, -54], [-10, 92], [126, 66]].map(([x, z]) => ({ x, z, hw: 4.6, hl: 4.6, ry: 0 }));
  const mine = digUnder({
    heightAt,
    field: ({ foot }) => ({
      bare: true,
      mouths: M,
      ways: [
        [[foot(M.west), [-30, 28], [0, 34]], 2.6, 'hall'],
        [[foot(M.metroE), [80, 28], [52, 34]], 2.6, 'hall'],
        [[foot(M.metro), [76, -60], [76, -40], [74, -4], [50, 28]], 2.3, 'baggage'],
        [[foot(M.drain), [-90, 78], [-40, 78]], 2.2, 'culvert'],
        [[[-40, 78], [-14, 62], [6, 40]], 2.2, 'culvert'],
        [[[-40, 78], [-44, 50], [-40, 30]], 2, 'culvert'],
        // (the caves)
        [CAVES[0] = [foot(M.north), [30, -124], [16, -112], [22, -92], [6, -74], [-4, -58]], 1.15, 'cave'],
        [[[-4, -58], [12, -34], [22, 2], [24, 26]], 1.9, 'culvert'],
        [CAVES[1] = [foot(M.south), [12, 132], [-6, 118], [-10, 98]], 1.15, 'cave'],
        [CAVES[2] = [[-10, 98], [14, 92], [34, 82], [52, 72], [66, 62]], 1.3, 'cave'],
        [CAVES[3] = [foot(M.east), [156, 46], [138, 62], [118, 66], [96, 60], [80, 58]], 2.6, 'cave'],
        [[[52, 34], [64, 40], [70, 52]], 2.2, 'baggage'],
      ],
      caveAt: (x, z) => Object.values(M).some((m) => m.cave && segDist(x, z, m.x, m.z, m.x + m.d[0] * 13, m.z + m.d[1] * 13) < 4) || CAVES.some((c, k) => lineDist(x, z, c) < (k === 3 ? 4.2 : 2.9)) && Math.max(Math.abs(x - 72), Math.abs(z - 57)) > 6.4,
      lowAt: (x, z) => LOWS.some(([lx, lz, r]) => Math.hypot(x - lx, z - lz) < r),
      rooms: [[plat, 'station'], [vault, 'plant'], [plant, 'plant'], ...cellars.map((c) => [c, 'plant'])],
    }),
  });
  dressUnder({ mine, seed, kit, bare: true });
  {
    // the platform: columns down it, benches, light
    const b = at(plat.x, plat.z, 0, ZONE.VL_METRO, LEVEL - DOWN);
    for (let x = -21; x <= 21; x += 7) for (const z of [-4.4, 4.4]) b.box(x, 0, z, 0.8, 3.4, 0.8, 'plaster');
    for (const x of [-14, 0, 14]) b.box(x, 0, 0, 2.6, 0.9, 0.7, 'metal');
    for (let x = -20; x <= 20; x += 8) b.light(x, 2.9, 0, 'lamp');
    for (const [q, r] of [[vault, 3], [plant, 3], ...cellars.map((c) => [c, 2.9])]) {
      const v = at(q.x, q.z, 0, ZONE.VL_METRO, LEVEL - DOWN);
      v.box(r, 0, 2, 1.6, 1.5, 1.6, 'rust');
      v.box(-r, 0, -2, 1.2, 1.3, 2.4, 'metal');
      v.light(0, 2.8, 0, 'lamp');
    }
  }

  // ---- the city
  const TOWN = [
    // x, z, turned, w, d, storeys, of
    [-8, -52, 0, 22, 18, 9, 'concrete'], [72, 58, PI, 20, 18, 12, 'concrete_pale'], [-8, 88, PI, 22, 18, 6, 'brick'], [118, -48, 0, 20, 18, 7, 'brick'],
    [-72, -50, 0, 20, 18, 5, 'brick'], [128, 66, PI, 22, 18, 8, 'concrete'], [76, -128, PI, 22, 18, 4, 'brick'], [-14, -124, PI, 20, 18, 7, 'concrete_pale'], [-76, 122, 0, 20, 18, 4, 'brick'], [80, 124, PI, 20, 18, 5, 'concrete'],
  ];
  for (const [x, z, ry, w, d, n, mat] of TOWN) tower(at(x, z, ry, ZONE.VL_TOWN, LEVEL), { w, d, n, mat, rng, lifts, towers });
  // the hatches: in the room by the core of each of those four, a ladder down a shaft into the cellar under it
  for (const [k, c] of [[1, cellars[0]], [0, cellars[1]], [2, cellars[2]], [5, cellars[3]]]) {
    const T = towers[k], at2 = (lx, lz) => ({ x: T.x + lx * T.c + lz * T.s, z: T.z - lx * T.s + lz * T.c });
    const h = [3.2, 3.4], w = at2(...h), top = T.y0, bottom = LEVEL - DOWN, b = at(w.x, w.z, Math.atan2(T.s, T.c), ZONE.VL_TOWN, bottom), H = top - bottom;
    void c;
    out.ladders.push({ ladder: true, tower: k, name: 'Hatch', hang: w, stand: at2(h[0], h[1] - 1.15), foot: at2(h[0], h[1] - 0.7), top, bottom });
    for (const s of [-1, 1]) {
      b.box(s * 0.62, 2.9, 0, 0.08, H - 2.9, 1.3, 'concrete', { collide: false });
      b.box(0, 2.9, s * 0.62, 1.3, H - 2.9, 0.08, 'concrete', { collide: false });
      b.box(s * 0.24, 0, 0.42, 0.05, H + 0.9, 0.05, 'metal', { collide: false });
      b.box(s * 0.66, H, 0, 0.14, 0.09, 1.46, 'rust', { collide: false });
      b.box(0, H, s * 0.66, 1.46, 0.09, 0.14, 'rust', { collide: false });
    }
    b.box(0, H + 0.005, 0, 1.2, 0.012, 1.2, 'dark', { collide: false });
    for (let y = 0.3; y < H + 0.8; y += 0.36) b.box(0, y, 0.42, 0.48, 0.04, 0.04, 'metal', { collide: false });
    b.box(0.1, H + 0.05, 1.2, 1.3, 1.25, 0.06, 'rust', { rx: 0.2, collide: false }); // (its lid, thrown back)
  }
  // what has come down in the wide cave: a grenade or a rocket opens it (shared/breach.js), and what is left is ridden over
  {
    // (across the narrow of its way down: nothing gets round it)
    const q = M.east, d = 10.4, b = at(q.x + q.d[0] * d, q.z + q.d[1] * d, Math.atan2(q.d[0], q.d[1]), ZONE.VL_METRO, LEVEL - d * 0.5);
    b.box(0, -0.2, 0, 4.4, 3.4, 0.42, 'rubble');
    for (let k = 0; k < 16; k++) b.box(rng.range(-1.7, 1.7), -0.12, rng.range(-0.9, 0.9), rng.range(0.4, 0.9), rng.range(0.2, 0.4), rng.range(0.4, 0.8), 'rubble', { ry: rng.range(0, 3), collide: false });
    b.light(0.8, 2.3, -3.4, 'lamp');
  }
  // its streets, and a pavement round every house of it
  const STREETS = [[-42, 0, 5, 150], [40, 0, 6, 150], [98, 0, 5, 150], [28, -90, 118, 5], [28, -10, 130, 6.5], [28, 104, 118, 5]];
  for (const [x, z, w, d] of [...TOWN.map(([x, z, , w, d]) => [x, z, w + 9, d + 9]), [2, 34, 58, 36], [68, 8, 40, 20]]) at(x, z, 0, ZONE.VL_TOWN, LEVEL).box(0, -0.5, 0, w, 0.6, d, 'concrete');
  if (PROPS.streetlight) for (const [x, z, hx, hz] of STREETS) for (let s = -Math.max(hx, hz) + 14; s < Math.max(hx, hz); s += 30) {
    const side = (Math.round(s / 30) & 1 ? 1 : -1) * (Math.min(hx, hz) + 1.2), [px, pz] = hx > hz ? [x + s, z + side] : [x + side, z + s];
    if (STREETS.some(([a, b, c, d]) => Math.abs(px - a) < c + 1 && Math.abs(pz - b) < d + 1) || staticGrid.query(px, pz, 1.4, []).some((c) => c.y1 > LEVEL + 0.5) || Object.values(M).some((m) => Math.hypot(m.x - px, m.z - pz) < 12)) continue;
    at(px, pz, 0, ZONE.VL_TOWN).prop('streetlight', 0, 0, hx > hz ? (side > 0 ? PI : 0) : side > 0 ? -PI / 2 : PI / 2, {});
  }
  // the square over the platform: planters, a broken fountain, cars left where they stopped
  {
    const b = at(20, 26, 0, ZONE.VL_TOWN, LEVEL);
    b.cyl(6, 0, -10, 4, 0.9, 'concrete', { sides: 18 });
    b.cyl(6, 0.9, -10, 0.8, 2.2, 'stone', { sides: 10 });
    for (const [x, z] of [[-14, -14], [-14, 8], [24, -14]]) b.box(x, 0, z, 5, 0.95, 1.4, 'concrete');
  }
  const street = (x, z) => roadDistAt(x, z) < 1.5;
  for (const [type, x, z, ry] of [['car_wreck', -40, -7, 1.7], ['car_wreck', 58, -13, 1.2], ['van_wreck', 96, -8, 1.6], ['school_bus', 44, 88, 0.1], ['box_truck', 37, -88, 3.1], ['car_wreck', 43, 140, 0.4], ['car_open', 150, -10, 1.4], ['ambulance', -100, -4, 1.4]]) if (PROPS[type]) at(x, z, 0, ZONE.VL_TOWN).prop(type, 0, 0, ry, { ground: true });
  for (let k = 0; k < 46; k++) {
    const a = rng.range(0, 6.283), r = rng.range(16, 150), x = 20 + Math.sin(a) * r, z = Math.cos(a) * r;
    const type = ['sandbags', 'sandbags', 'jersey_barrier', 'jersey_barrier', 'dumpster', 'crate_stack', 'pallet_stack', 'barrel'][rng.int(0, 7)];
    if (!PROPS[type] || street(x, z) || staticGrid.query(x, z, 3.2, []).length || Object.values(M).some((m) => Math.hypot(m.x - x, m.z - z) < 13)) continue;
    at(x, z, 0, ZONE.VL_TOWN).prop(type, 0, 0, rng.range(0, 6.28), {});
  }

  // ---- the works across the river: two long sheds one drives into, silos, a stack of containers
  {
    const [, px, pz, , y] = PLACES[1];
    for (const [x, z, ry, w, d, h] of [[-26, -26, 0, 26, 44, 8], [34, 20, PI / 2, 24, 50, 9]]) {
      const b = at(px + x, pz + z, ry, ZONE.VL_WORKS, y);
      b.room(0, 0, w, d, h, 'tin', { n: [{ at: w / 2, w: 7, y0: 0, y1: 4.6 }], s: [{ at: w / 2, w: 7, y0: 0, y1: 4.6 }], e: [{ at: d * 0.3, w: 1.6, y0: 0, y1: 2.3 }, { at: d * 0.7, w: 3, y0: 1, y1: 2.6, glass: true }], w: [{ at: d * 0.6, w: 1.6, y0: 0, y1: 2.3 }, { at: d * 0.25, w: 3, y0: 1, y1: 2.6, glass: true }] }, { roof: 'gable', roofH: 4, roofMat: 'tin_rust', floorMat: 'concrete' });
      // a gantry down one side of it, up a stair
      b.box(-w / 2 + 1.6, 4, 0, 2.4, 0.2, d - 6, 'metal');
      b.box(-w / 2 + 2.75, 4.2, -1.5, 0.08, 1, d - 9, 'metal');
      for (let q = 0; q < 12; q++) b.box(-w / 2 + 1.6, 0.12, d / 2 - 3.2 - 0.36 * (11 - q) + 0.18, 2.2, ((q + 1) * 4.08) / 12, 0.37, 'metal');
      for (let k = 0; k < 7; k++) b.box(rng.range(-w / 2 + 5, w / 2 - 3), 0.12, rng.range(-d / 2 + 6, d / 2 - 6), rng.range(1.2, 3), rng.range(1.1, 2.1), rng.range(1.2, 2.4), ['metal', 'rust', 'planks'][k % 3]);
      b.light(0, 6, 0, 'lamp');
      b.light(0, 6, d * 0.3, 'lamp');
    }
    const b = at(px, pz, 0, ZONE.VL_WORKS, y);
    for (let k = 0; k < 4; k++) b.cyl(-44 + k * 9, 0, 34, 3.8, 15, 'metal', { sides: 18 });
    for (let k = 0; k < 14; k++) b.box(-8 + (k % 5) * 3.1, Math.floor(k / 5) * 2.6, -58 + (Math.floor(k / 5) % 2) * 0.3, 2.45, 2.55, 6.1, ['rust', 'olive', 'metal'][(k * 7) % 3]);
    for (const [x, z] of [[6, -20], [18, -34], [-4, 12], [54, -14], [-50, -8]]) b.box(x, 0, z, 6.1, 2.55, 2.45, (x + z) % 2 ? 'olive' : 'rust');
  }

  // ---- the airfield: a strip, three hangars, a control tower
  const paved = [...STREETS.map(([x, z, hx, hz]) => ({ x, z, hx, hz, ry: 0 })), { x: PLACES[1][1], z: PLACES[1][2], hx: 62, hz: 66, ry: 0 }, ...[PLACES[4], PLACES[5]].map(([, x, z]) => ({ x, z, hx: 26, hz: 26, ry: 0 })), { x: 420, z: 178, hx: 11, hz: 145, ry: PI / 2 }, { x: 420, z: 128, hx: 26, hz: 70, ry: PI / 2 }];
  {
    const [, px, pz, , y] = PLACES[2];
    for (const x of [-52, 0, 52]) {
      const b = at(px + x, pz - 48, PI, ZONE.VL_FIELD, y);
      b.room(0, 0, 30, 26, 8, 'tin', { n: [{ at: 15, w: 20, y0: 0, y1: 6.4 }], s: [{ at: 6, w: 1.6, y0: 0, y1: 2.3 }], e: [{ at: 13, w: 1.6, y0: 0, y1: 2.3 }], w: [{ at: 13, w: 4, y0: 1.1, y1: 2.7, glass: true }] }, { roof: 'gable', roofH: 4.5, roofMat: 'tin', floorMat: 'concrete' });
      for (let k = 0; k < 5; k++) b.box(rng.range(-12, 12), 0.12, rng.range(-6, 10), rng.range(1.2, 2.8), rng.range(1, 1.9), rng.range(1.2, 2.2), ['metal', 'planks', 'olive'][k % 3]);
      b.light(0, 6, 0, 'lamp');
    }
    tower(at(px - 104, pz - 40, 0, ZONE.VL_FIELD, y), { w: 13, d: 14, n: 5, mat: 'concrete_pale', rng, lifts, towers });
    const b = at(px, pz, 0, ZONE.VL_FIELD, y);
    if (PROPS.plane_wreck) b.prop('plane_wreck', 20, 26, 0.5, {});
    if (PROPS.light_plane) b.prop('light_plane', -30, 18, 2.2, {});
    for (const [x, z] of [[-10, 8], [46, 12], [-60, 24], [74, 0]]) b.box(x, 0, z, 4.4, 1.1, 1, 'concrete');
  }

  // ---- the turbines along the ridge
  for (const [x, z, H] of [[190, -418, 44], [262, -408, 48], [330, -400, 52], [404, -388, 48], [480, -376, 44]]) turbine(at(x, z, 0.5, ZONE.VL_WIND), H, out);
  {
    const b = at(330, -376, 0.2, ZONE.VL_WIND);
    b.room(0, 0, 9, 7, 3, 'brick', { n: [{ at: 4.5, w: 1.6, y0: 0, y1: 2.3 }], s: [{ at: 4.5, w: 2.4, y0: 1, y1: 2.3, glass: true }], e: [{ at: 3.5, w: 1.6, y0: 0, y1: 2.3 }], w: [{ at: 3.5, w: 2.4, y0: 1, y1: 2.3, glass: true }] }, { roof: 'flat', floorMat: 'concrete' });
    for (const [x, z] of [[-14, -4], [13, 3], [2, 14], [-8, -20]]) b.box(x, heightAt(b.wx(x, z), b.wz(x, z)) - b.y0 - 0.2, z, 3.2, 1.35, 0.9, 'concrete');
  }

  // ---- the bridges: a deck on piers, girders over the highway's. High enough over the water to be flown under
  for (const [k, q] of decks.entries()) {
    const L = Math.hypot(q.bx - q.ax, q.bz - q.az), b = at((q.ax + q.bx) / 2, (q.az + q.bz) / 2, Math.atan2(q.bx - q.ax, q.bz - q.az), ZONE.ROADSIDE, q.y);
    b.box(0, -0.42, 0, q.w * 2, 0.44, L + 9, 'concrete');
    for (const s of [-1, 1]) {
      b.box(s * (q.w - 0.2), 0.02, 0, 0.3, 1, L + 4, 'concrete');
      b.box(s * (q.w - 0.7), -1.5, 0, 0.5, 1.1, L + 2, 'metal');
      if (k) continue;
      const P = 8, step = (L - 12) / P;
      for (let i = 0; i <= P; i++) b.box(s * (q.w + 0.15), 0, -L / 2 + 6 + i * step, 0.4, 7.2, 0.4, 'rust');
      b.box(s * (q.w + 0.15), 7.2, 0, 0.45, 0.45, L - 11, 'rust');
      for (let i = 0; i < P; i++) b.box(s * (q.w + 0.15), 3.6 - Math.hypot(step, 7.2) / 2, -L / 2 + 6 + (i + 0.5) * step, 0.3, Math.hypot(step, 7.2), 0.3, 'rust', { rx: Math.atan2(step, 7.2) * (i % 2 ? 1 : -1), collide: false });
      if (s > 0) for (let i = 0; i <= P; i += 2) b.box(0, 7.25, -L / 2 + 6 + i * step, q.w * 2, 0.35, 0.35, 'rust');
    }
    for (const z of [-L * 0.27, L * 0.27]) for (const s of [-1, 1]) b.box(s * q.w * 0.6, -14, z, 1.7, 13, 2.2, 'concrete');
    // (cover on it: nobody runs 100 m of bare deck)
    for (const [x, z, sx, sz] of [[-2.6, -26, 3, 1.1], [2.8, -9, 2.2, 4.6], [-2.8, 9, 2.2, 4.6], [2.6, 26, 3, 1.1]]) b.box(x, 0.02, z, sx, k ? 1.15 : 1.5, sz, z % 2 ? 'rust' : 'concrete');
  }

  // ---- the power line: pylons over the valley from the west rim to the airfield, and their wires hanging between
  const LINE = [[-760, 250], [-590, 235], [-420, 225], [-250, 214], [-110, 196], [40, 214], [190, 236], [340, 268], [500, 292], [680, 316]];
  const tops = LINE.map(([x, z], k) => {
    const p = LINE[Math.max(0, k - 1)], q = LINE[Math.min(LINE.length - 1, k + 1)];
    const b = at(x, z, Math.atan2(q[0] - p[0], q[1] - p[1]), ZONE.ROADSIDE);
    mast(b, 34, [[21, 6.4], [26, 5], [31, 3.4]]);
    const c = makeBox(x, z, b.y0, b.y0 + 34, 1.7, 1.7, b.ry);
    c.tag = 'metal';
    staticGrid.add(c);
    b.clear(0, 0, 5);
    return b;
  });
  const wires = [];
  for (let k = 0; k + 1 < tops.length; k++) for (const [y, w] of [[19.9, 6.4], [24.9, 5], [29.9, 3.4]]) for (const s of [-1, 1]) {
    const a = tops[k], c = tops[k + 1];
    wires.push([a.wx(s * w, 0), a.y0 + y, a.wz(s * w, 0), c.wx(s * w, 0), c.y0 + y, c.wz(s * w, 0)]);
  }

  // ---- the bases: a slab for each side's vehicles, tents, a wall of sand toward the fight
  const BASES = [[PLACES[4], [20, 0]], [PLACES[5], [20, 0]]];
  const bases = BASES.map(([[id, x, z, , y], to], team) => {
    const yaw = Math.atan2(-(to[0] - x), -(to[1] - z));
    const b = at(x, z, yaw, id, y);
    b.box(0, -0.3, 0, 46, 0.36, 34, 'concrete');
    for (let k = -2; k <= 2; k++) b.box(k * 8.4, 0.06, -19, 6, 1.3, 1.2, 'olive');
    for (const sx of [-1, 1]) {
      const h = b.sub(sx * 13, 23);
      h.room(0, 0, 12, 7, 3, 'olive', { n: [{ at: 6, w: 3, y0: 0, y1: 2.4 }], s: [], e: [], w: [] }, { roof: 'gable', roofH: 1.4, roofMat: 'olive' });
    }
    b.clear(0, 0, 40);
    // a strip for the jets, off to its right, toward the fight
    b.box(46, -0.3, -10, 15, 0.36, 176, 'concrete');
    for (let k = -4; k <= 4; k++) b.box(46, 0.06, -10 + k * 18, 0.5, 0.012, 7, 'plaster', { collide: false });
    for (let k = -11; k <= 8; k++) b.clear(46, k * 10, 16);
    const cars = [[VEH.CAR, -18, -9], [VEH.CAR, -12, -9], [VEH.ATV, -7, -10], [VEH.ATV, -4, -10], [VEH.DIRT, -1.5, -10], [VEH.DIRT, 0.5, -10], [VEH.DIRT, 2.5, -10], [VEH.HELI, 13, -5], [VEH.GUNSHIP, -14, 6], [VEH.JET, 46, 50], [VEH.JET, 46, 66]].map(([vk, lx, lz]) => ({ vk, x: b.wx(lx, lz), z: b.wz(lx, lz), yaw }));
    const spawns = [];
    for (let k = 0; k < CQ.SIDE; k++) spawns.push({ x: b.wx(((k % 8) - 3.5) * 2.2, 13 + (k >> 3) * 1.6), z: b.wz(((k % 8) - 3.5) * 2.2, 13 + (k >> 3) * 1.6), yaw });
    return { x, z, yaw, cars, spawns, team };
  });

  // ---------------------------------------------------------------- what grows
  const riverAt = (x, z) => lineDist(x, z, RIVER);
  const inWater = (x, z) => heightAt(x, z) < WATER_LEVEL + 0.35;
  const nearZone = (x, z, pad) => zones.find((zn) => Math.hypot(x - zn.x, z - zn.z) < zn.flat + pad) || null;
  const plan = {
    head: { x: 400, z: 560 }, zones, zoneById,
    onField: (x, z, pad) => Math.abs(x - 420) < 160 + pad && Math.abs(z - 150) < 60 + pad,
    forestAt: (x, z) => (nearZone(x, z, 14) || roadDistAt(x, z) < 9 ? 0 : clamp((0.12 + 0.95 * G.nA(x / 120, z / 120)) * smoothstep(34, 90, riverAt(x, z)) * (z < -300 && x > 100 ? 0.25 : 1), 0, 1)),
    seaAt: () => -1e6, lakeAt: () => -1e6, riverAt: () => 1e6, tunnelOf: () => null, cliffAt: () => -1e6, inCity: () => false,
    city: { x: 20, z: 0 }, field: { x: 420, z: 130 },
  };
  const ground = { heightAt, roadDistAt, inWater, nearZone };
  const reachAt = (x, z) => Math.abs(x) < HALF - 20 && Math.abs(z) < HALF - 20 && !inWater(x, z);
  kit.keep = [...mine.portals.map((p) => [p.x, p.z, 13])];
  const { trees, rocks, bushes, crags } = plantVegetation({ seed, rng, plan, ground, roadKindAt, kit, weeds: [], walls: [], reachAt });

  // ---------------------------------------------------------------- the flags, on open ground nearest to where they are asked for
  const _q = [];
  const solid = (c) => !(c.flags & COL.NOBLOCK);
  const gap = (c, x, z) => (c.hx === undefined ? Math.hypot(x - c.x, z - c.z) - c.r : Math.hypot(Math.max(0, Math.abs((x - c.x) * c.c - (z - c.z) * c.s) - c.hx), Math.max(0, Math.abs((x - c.x) * c.s + (z - c.z) * c.c) - c.hz)));
  const room = (x, z, r, y) => !staticGrid.query(x, z, r + 0.3, _q).some((c) => solid(c) && c.y0 < y + 2.2 && c.y1 > y + 0.4 && gap(c, x, z) < r);
  const near = (x, z, r, y) => {
    for (let d = 0; d < 40; d += 1) for (let k = 0; k < Math.max(1, d * 4); k++) {
      const a = (k / Math.max(1, d * 4)) * 6.283, px = Math.round((x + Math.sin(a) * d) * 4) / 4, pz = Math.round((z + Math.cos(a) * d) * 4) / 4;
      if (room(px, pz, r, y ?? heightAt(px, pz))) return { x: px, z: pz };
    }
    return { x, z };
  };
  const Y = LEVEL - DOWN;
  const flags = [
    ['West Works', -356, 110], ['Metro', 26, 34, true], ['The Tower', 72, 60, false, 3], ['Kestrel Field', 420, 82], ['The Turbines', 330, -388],
  ].map(([name, x, z, under, floor]) => {
    // (floor: up in the tower that stands there)
    const T = floor ? towers.find((t) => Math.hypot(t.x - x, t.z - z) < 6) : null, at = T ? T.lift.stops[floor] : under ? Y : undefined;
    const p = near(x, z, T ? 1 : 1.4, at);
    const f = { ...p, y: at ?? heightAt(p.x, p.z), under: !!under, name, spawns: [], tower: T ? towers.indexOf(T) : -1 };
    for (let k = 0; k < 90 && f.spawns.length < 12; k++) {
      const a = k * 2.4, d = 3 + (k % 7) * 1.1, sx = f.x + Math.sin(a) * d, sz = f.z + Math.cos(a) * d;
      const y = at ?? heightAt(sx, sz);
      if (T && (Math.abs((sx - T.x) * T.c - (sz - T.z) * T.s) > T.hw - 0.8 || Math.abs((sx - T.x) * T.s + (sz - T.z) * T.c) > T.hd - 0.8)) continue;
      if ((under && mine.sdf(sx, sz) > -0.9) || !room(sx, sz, 0.5, y) || Math.abs(y - f.y) > 2.2 || f.spawns.some((q) => Math.hypot(q.x - sx, q.z - sz) < 1.2)) continue;
      f.spawns.push({ x: sx, z: sz, y, yaw: Math.atan2(sx - f.x, sz - f.z) });
    }
    return f;
  });

  const { floorAt, rayTerrain } = groundQueries({ heightAt, mine, rail: null, ceiling: LEVEL + 130 });
  const zoneAt = (x, z) => {
    let best = ZONE.FOREST, bd = 1;
    for (const zn of zones) {
      const d = Math.hypot(x - zn.x, z - zn.z) / (zn.flat + 30);
      if (d < bd) [bd, best] = [d, zn.id];
    }
    return best;
  };
  return {
    seed, kind: WORLD.VALLEY, size: VALLEY_SIZE, half: HALF, gridN: N, posScale: POS_SCALE_WIDE,
    heights: G.heights, roadDist, roadKind, heightAt, floorAt, mine,
    arena: { hx: HALF, hz: HALF, map: 0, name: 'Kestrel Valley', spawns: bases.map((b) => b.spawns), posts: flags, level: LEVEL, front: true },
    front: { flags, bases, area: AREA, lifts },
    towers,
    // the ways in that nobody sees from the street: shown on the map and as one comes near
    backways: mine.portals.filter((p) => p.name).map((p) => ({ x: p.x, z: p.z, y: p.y, name: p.name, hint: p.name === 'East cave' ? 'blast the rubble, ride under the towers' : p.name === 'Storm drain' ? 'under the city to the metro' : 'crawl under the towers' })),
    wind: { x: -Math.sin(0.5) * 7, z: -Math.cos(0.5) * 7 }, // m/s (into the turbines' faces)
    ladders: out.ladders, turbines: out.turbines, wires,
    clinic: null, darks: [], darkAt: () => 0, fair: null, rail: null,
    roadDistAt, roadKindAt, rayTerrain, isDeepWater: (x, z) => heightAt(x, z) < WATER_LEVEL - 0.95,
    zoneAt, zones, zoneById, roads, highway: roads[0],
    lake: null, ponds: [], river: null, creek: null, landmarks: [], marks: mine.portals.map((p) => ({ kind: 'tunnel', x: p.x, z: p.z })), sea: null,
    lakeAt: () => -1e6, reachAt, cliffAt: () => -1e6, forestAt: plan.forestAt, strips: [{ pts: [[275, 178], [565, 178]], hw: 11, runway: true }],
    walls: [], paved, tunnels: [],
    trees: new Float32Array(trees), rocks: new Float32Array(rocks), ships: [], crags: new Float32Array(crags), bushes: new Float32Array(bushes),
    parts, props, lights, roofs, staticGrid, structGrid, colliderGrids: [staticGrid, structGrid],
    lootSpawns: [], containers: [], partSpots: [], openings, openingNear: () => null, sites: [], resourceSpawns: [], hordeSpawns: bases.map(({ x, z }) => ({ x, z })), crowds: [],
    spawnPoints: bases.flatMap((b) => b.spawns.map(({ x, z }) => ({ x, z }))), startCrates: [], start: { x: 400, z: 560 },
    car: { x: 700, z: 800, y: heightAt(700, 800), ry: 0, fall: true },
    cemetery: null, bridge: null, runway: null, city: null, farms: [], homes: [],
  };
}
