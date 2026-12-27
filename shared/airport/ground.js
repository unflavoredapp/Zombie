// The airport's ground (airport.js): the field dead level, the hills and the river's gorge round it, and the roads laid
// into it. A zone here has every field a mainland zone has (mainland/plan.js), a road every field of a mainland road.
import { GRID_STEP, WATER_LEVEL } from '../constants.js';
import { ZONE_NAMES } from '../defs.js';
import { heightSampler } from '../heightfield.js';
import { createNoise2D, fbm, clamp, lerp, smoothstep } from '../rng.js';
import { PROPS } from '../props.js';
import { HALF, SIZE, N, LEVEL, RUNWAYS, TAXIWAYS, ROADS, PLACES, PAVED, START } from './layout.js';

const TAXI_HW = 7;
const FAR = 160; // the distance to the paving is kept this far out
const BLEND = 7.5; // a road's bed runs out into the ground over this
const RIVER = [[-1100, -520], [-1040, -590], [-900, -628], [-755, -620], [-600, -575], [-463, -549], [-400, -600], [-340, -690], [-300, -780], [-330, -880], [-300, -1100]];
const RIVER_HW = 7;

const rectOf = ([ax, az], [bx, bz], hw) => ({ x: (ax + bx) / 2, z: (az + bz) / 2, hx: hw, hz: Math.hypot(bx - ax, bz - az) / 2, ry: Math.atan2(bx - ax, bz - az) });
const segDist = (x, z, ax, az, bx, bz) => {
  const ex = bx - ax;
  const ez = bz - az;
  const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
  return Math.hypot(x - ax - ex * t, z - az - ez * t);
};

export function shapeAirport({ seed }) {
  const nA = createNoise2D(seed + 311);
  const nB = createNoise2D(seed + 312);
  // ---------------------------------------------------------------- what is paved, and how far everything is from it
  const paved = [];
  for (const [, a, b, hw] of RUNWAYS) paved.push(rectOf(a, b, hw));
  for (const [, pts] of TAXIWAYS) for (let i = 0; i + 1 < pts.length; i++) {
    const r = rectOf(pts[i], pts[i + 1], TAXI_HW);
    r.hz += TAXI_HW * 0.7; // (the legs meet with no notch at their corners)
    paved.push(r);
  }
  paved.push(...PAVED);
  const fieldD = new Float32Array(N * N).fill(FAR);
  const iOf = (v) => clamp((v + HALF) / GRID_STEP, 0, N - 1);
  for (const p of paved) {
    const c = Math.cos(p.ry);
    const s = Math.sin(p.ry);
    const ex = Math.abs(c) * p.hx + Math.abs(s) * p.hz + FAR;
    const ez = Math.abs(s) * p.hx + Math.abs(c) * p.hz + FAR;
    for (let j = Math.ceil(iOf(p.z - ez)); j <= iOf(p.z + ez); j++) {
      for (let i = Math.ceil(iOf(p.x - ex)); i <= iOf(p.x + ex); i++) {
        const dx = -HALF + i * GRID_STEP - p.x;
        const dz = -HALF + j * GRID_STEP - p.z;
        const qx = Math.max(0, Math.abs(c * dx - s * dz) - p.hx);
        const qz = Math.max(0, Math.abs(s * dx + c * dz) - p.hz);
        const d = Math.sqrt(qx * qx + qz * qz);
        if (d < fieldD[j * N + i]) fieldD[j * N + i] = d;
      }
    }
  }
  const near = (x, z) => Math.round(iOf(z)) * N + Math.round(iOf(x));
  const fieldDist = (x, z) => fieldD[near(x, z)];
  // (what keeps the trees off it asks with a pad: an airfield is mown a long way out)
  const onField = (x, z, pad) => fieldDist(x, z) <= (pad >= 4 ? 40 : pad);

  // ---------------------------------------------------------------- the places
  const zones = PLACES.map(([id, x, z, ry, flat, clear]) => ({ id, x, z, ry, h: LEVEL, flat, clear, blend: 26, dirt: 0.12, name: ZONE_NAMES[id] }));
  const zoneById = {};
  for (const zn of zones) zoneById[zn.id] = zn;

  // ---------------------------------------------------------------- the lie of the land
  const riverAt = (x, z) => {
    let d = 1e9;
    for (let i = 0; i + 1 < RIVER.length; i++) d = Math.min(d, segDist(x, z, ...RIVER[i], ...RIVER[i + 1]));
    return d;
  };
  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = -HALF + i * GRID_STEP;
      const z = -HALF + j * GRID_STEP;
      let wild = smoothstep(26, 120, fieldD[j * N + i]);
      if (wild > 0) for (const zn of zones) {
        const d = Math.hypot(x - zn.x, z - zn.z);
        if (d < zn.flat + 60) wild = Math.min(wild, smoothstep(zn.flat, zn.flat + 60, d));
      }
      let h = LEVEL;
      if (wild > 0) {
        const rim = smoothstep(760, 1000, Math.max(Math.abs(x), Math.abs(z)));
        h += wild * (fbm(nA, x / 210, z / 210, 3) * 3.4 + rim * (6 + fbm(nB, x / 130, z / 130, 3) * 9));
        if (x < -240 && z < -440) {
          const d = riverAt(x, z);
          h = lerp(h, WATER_LEVEL - 1.3, (1 - smoothstep(RIVER_HW, 52, d)) * wild);
        }
      }
      heights[j * N + i] = h;
    }
  }

  // ---------------------------------------------------------------- the roads
  const terrain = heightSampler(heights, N, HALF);
  const roadDist = new Float32Array(N * N).fill(99);
  const roadKind = new Uint8Array(N * N);
  const roadH = new Float32Array(N * N);
  const roads = ROADS.map(([name, ctrl, width, kind]) => {
    const pts = [ctrl[0][0], ctrl[0][1]];
    let length = 0;
    for (let i = 0; i + 1 < ctrl.length; i++) {
      const [ax, az] = ctrl[i];
      const [bx, bz] = ctrl[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(l / 6));
      for (let k = 1; k <= n; k++) pts.push(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      length += l;
    }
    // (a corner is rounded: each point drawn toward the middle of its neighbours a few times)
    for (let pass = 0; pass < 6; pass++) for (let k = 2; k < pts.length - 2; k++) pts[k] = (pts[k - 2] + pts[k] * 2 + pts[k + 2]) / 4;
    const n = pts.length / 2;
    let hs = Float32Array.from({ length: n }, (_, k) => Math.max(WATER_LEVEL + 2.6, terrain(pts[k * 2], pts[k * 2 + 1])));
    for (let pass = 0; pass < 24; pass++) {
      const q = hs.slice();
      for (let k = 1; k < n - 1; k++) q[k] = (hs[k - 1] + hs[k] * 2 + hs[k + 1]) / 4;
      hs = q;
    }
    return { pts: new Float32Array(pts), hs, kind, width, name, length, spans: [] };
  });
  for (const road of roads) {
    const p = road.pts;
    const reach = road.width + BLEND;
    for (let s = 0; s < p.length / 2 - 1; s++) {
      const ax = p[s * 2];
      const az = p[s * 2 + 1];
      const ex = p[s * 2 + 2] - ax;
      const ez = p[s * 2 + 3] - az;
      const el2 = ex * ex + ez * ez || 1;
      for (let j = Math.ceil(iOf(Math.min(az, az + ez) - reach)); j <= iOf(Math.max(az, az + ez) + reach); j++) {
        for (let i = Math.ceil(iOf(Math.min(ax, ax + ex) - reach)); i <= iOf(Math.max(ax, ax + ex) + reach); i++) {
          const x = -HALF + i * GRID_STEP;
          const z = -HALF + j * GRID_STEP;
          const t = clamp(((x - ax) * ex + (z - az) * ez) / el2, 0, 1);
          const d = Math.hypot(x - ax - ex * t, z - az - ez * t) - (road.width - 2.6);
          const k = j * N + i;
          if (d >= roadDist[k]) continue;
          roadDist[k] = d;
          roadKind[k] = road.kind;
          roadH[k] = road.hs[s] + (road.hs[s + 1] - road.hs[s]) * t;
        }
      }
    }
  }
  for (let k = 0; k < N * N; k++) if (roadDist[k] < 2.6 + BLEND) heights[k] = lerp(heights[k], roadH[k], 1 - smoothstep(3, 2.6 + BLEND, roadDist[k]));
  const heightAt = heightSampler(heights, N, HALF);
  const roadDistAt = (x, z) => roadDist[near(x, z)];
  const roadKindAt = (x, z) => roadKind[near(x, z)];
  const inWater = (x, z) => heightAt(x, z) < WATER_LEVEL + 0.35;
  const nearZone = (x, z, pad) => zones.find((zn) => Math.hypot(x - zn.x, z - zn.z) < zn.flat + pad) || null;
  const levelUnder = (type, x, z, ry) => {
    const [sx, , sz] = PROPS[type]?.size || [2, 1, 4];
    const r = Math.hypot(sx, sz) / 2;
    const h = heightAt(x, z);
    void ry;
    return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => Math.abs(heightAt(x + a, z + b) - h) < 0.5);
  };
  // the woods: down the river's gorge, beyond the fence to the west and the south, along the map's rim
  const forestAt = (x, z) => {
    const d = fieldDist(x, z);
    if (d < 34) return 0;
    const edge = Math.max(smoothstep(-300, -520, x) * smoothstep(-120, -420, z), smoothstep(560, 800, z), smoothstep(800, 960, Math.max(Math.abs(x), Math.abs(z))), smoothstep(-640, -860, x));
    return clamp(edge * smoothstep(34, 90, d) * (0.62 + 0.75 * nA(x / 90, z / 90)), 0, 1);
  };
  const none = () => 1e6;
  const plan = {
    head: START, zones, zoneById, onField, forestAt,
    seaAt: () => -1e6, lakeAt: () => -1e6, riverAt: none, tunnelOf: () => null, cliffAt: () => -1e6, inCity: () => false,
    city: { x: 520, z: -120 }, field: { x: -120, z: 60 },
  };
  return { plan, paved, heights, roadDist, roadKind, roads, heightAt, roadDistAt, roadKindAt, inWater, nearZone, levelUnder, size: SIZE };
}
