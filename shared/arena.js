// The maps people fight each other on (shared/harrow.js, for Search and Destroy meridian.js by turns, for Demolition kestrel.js, for Kill Confirmed
// and by turns for the deathmatches frostpeak.js), as a world: acts 5, 8, 9 and 10
// (shared/acts.js), 8 and 9 with their two sites.
//
// What is played on it is server/deathmatch.js and bombmatch.js. world.arena is what they need: where each team comes in, and spots to fight over.
import { ZONE } from './defs.js';
import { mulberry32 } from './rng.js';
import { createKit } from './worldkit.js';
import { WORLD } from './acts.js';
import { harrow, HARROW } from './harrow.js';
import { meridian, MERIDIAN } from './meridian.js';
import { kestrel, KESTREL } from './kestrel.js';
import { frostpeak, FROSTPEAK, outside } from './frostpeak.js';
import { modeOn, mapOf } from './deathmatch.js';
import { POS_SCALE_WIDE } from './protocol.js';
import { groundQueries } from './worldquery.js';
import { heightSampler } from './heightfield.js';
import { GRID_STEP } from './constants.js';

export const ARENA_SIZE = 256;
const HALF = ARENA_SIZE / 2;
const N = ARENA_SIZE / GRID_STEP + 1;
const LEVEL = 3;

export function createArena(seed, act = WORLD.ARENA) {
  const bomb = act === WORLD.BOMB || act === WORLD.DEMO; // (Search and Destroy, Demolition: there are sites)
  const map = mapOf(seed, modeOn(act)), indoors = map === 1;
  // (maps the native game has of its own: native/tools/maps.mjs puts them there)
  const own = globalThis.OWN_MAPS?.[map], SIZE = own?.size || [HARROW, MERIDIAN, KESTREL, FROSTPEAK][map], { name } = SIZE;
  const rng = mulberry32((seed ^ 0x51ab7) >>> 0);
  // flat inside the fence, and low dunes past it
  // (Frostpeak: the peaks stand right round it)
  const heights = new Float32Array(N * N), peaks = map === 3;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * GRID_STEP - HALF;
    const z = j * GRID_STEP - HALF;
    const out = Math.max(0, Math.max(Math.abs(x) - SIZE.hx, Math.abs(z) - SIZE.hz) - (SIZE.flat ?? 5));
    if (peaks) {
      const far = Math.max(0, outside(x, z) - 1.6), up = Math.min(1, far / 46), ridge = Math.abs(Math.sin(x * 0.052 + Math.sin(z * 0.031) * 1.7)) * 0.6 + Math.abs(Math.sin(z * 0.047 + x * 0.021 + 2)) * 0.4;
      heights[j * N + i] = LEVEL + Math.min(1, far / 5) * 3.6 + up * (12 + 32 * up * (1 - ridge * 0.75)) + Math.min(1, far / 9) * 1.3 * Math.sin(x * 0.31) * Math.cos(z * 0.27);
    } else heights[j * N + i] = LEVEL + Math.min(1, out / 30) * (2.2 + 2 * Math.sin(x * 0.07 + 1) * Math.cos(z * 0.06));
  }
  const heightAt = heightSampler(heights, N, HALF);
  const kit = createKit({ rng, heightAt, half: HALF, turned: !!own });
  const { staticGrid, structGrid, parts, props, lights, roofs } = kit;
  const B = new kit.Builder(0, 0, 0, LEVEL);
  B.zone = ZONE.YARD;
  const at = (own?.make || [harrow, meridian, kestrel, frostpeak][map])({ B, lights, LEVEL });
  const lowAt = at.lows ? (x, z) => at.lows.some(([a, b, c, d]) => x > a && x < c && z > b && z < d) : null;
  // ---- where they come in, and what they go for
  const ends = bomb && at.keepers ? [at.ends[0], at.keepers] : at.ends;
  const posts = (bomb ? at.plan.flatMap((p) => [...p.hold, ...p.keep]) : at.posts).map(([x, z, , , up]) => ({ x, z, y: up && bomb ? LEVEL + at.up.y : LEVEL }));
  // (and up on the second storey, where there is one)
  if (at.up) for (const [x, z] of at.up.spots) if (!posts.some((p) => p.x === x && p.z === z)) posts.push({ x, z, y: LEVEL + at.up.y });
  const zone = { id: ZONE.YARD, x: 0, z: 0, ry: 0, h: LEVEL, flat: 32, clear: 40, blend: 4, dirt: 1, name };
  const { floorAt, rayTerrain } = groundQueries({ heightAt, mine: null, rail: null, ceiling: LEVEL + 8 });
  const road = { pts: Float32Array.from([-60, 70, 60, 70]), hs: Float32Array.from([heightAt(-60, 70), heightAt(60, 70)]), kind: 1, width: 3, name: 'Beach track', length: 120, spans: [] };
  const flat = new Float32Array(N * N).fill(99);
  return {
    seed, kind: act, size: ARENA_SIZE, half: HALF, gridN: N, posScale: POS_SCALE_WIDE,
    heights, roadDist: flat, roadKind: new Uint8Array(N * N), heightAt, floorAt, mine: null,
    arena: { hx: SIZE.hx, hz: SIZE.hz, map, indoors, snow: !!at.snow, outline: at.outline, dry: at.dry, lowAt, ducts: at.ducts, up: at.up && { ...at.up, y: LEVEL + at.up.y, lifts: (at.up.lifts || []).map((l) => ({ ...l, low: LEVEL, top: LEVEL + at.up.y })) }, blind: at.blind, ...(at.rooms && { rooms: at.rooms }), ...(at.storm && { storm: at.storm }), ...(at.tank && { tank: at.tank }), ...(at.more || {}), labels: at.labels, hot: at.hot, name, spawns: ends, posts, level: LEVEL, sills: at.sills, ...(bomb && { bomb: { sites: at.sites, plan: at.plan, mid: at.mid } }) },
    clinic: null, darks: [], darkAt: () => 0, fair: null, rail: null,
    roadDistAt: () => 99, roadKindAt: () => 0, rayTerrain, isDeepWater: () => false,
    zoneAt: () => ZONE.YARD, zones: [zone], zoneById: { [ZONE.YARD]: zone }, roads: [road], highway: road,
    lake: null, ponds: [], river: null, creek: null, landmarks: [], marks: [], sea: null,
    lakeAt: () => -1e6, reachAt: (x, z) => Math.abs(x) < SIZE.hx && Math.abs(z) < SIZE.hz, cliffAt: () => -1e6, forestAt: () => 0, strips: [],
    walls: [], paved: [], tunnels: [],
    trees: new Float32Array(0), rocks: new Float32Array(0), ships: [], crags: new Float32Array(0), bushes: new Float32Array(0),
    cars: at.cars, parts, props, lights, roofs, staticGrid, structGrid, colliderGrids: [staticGrid, structGrid],
    lootSpawns: [], containers: [], partSpots: [], openings: [], openingNear: () => null,
    sites: [], resourceSpawns: [], hordeSpawns: ends.flat().map(({ x, z }) => ({ x, z })), crowds: [],
    spawnPoints: ends.flat().map(({ x, z }) => ({ x, z })), startCrates: [], start: { ...posts[0] },
    car: { x: 0, z: 100, y: heightAt(0, 100), ry: 0, fall: true },
    cemetery: null, bridge: null, runway: null, city: null, farms: [], homes: [],
  };
}
