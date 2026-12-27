// The airport: map 3 (act 3, shared/acts.js), Cleveland Hopkins (CLE) from its real plan (airport/layout.js), as big as
// the mainland and played as it is: the parts of a plane hidden round the map, a runway to hold, and out. The whole
// map is the airport - the field, the terminal and its four concourses, what stands round them, and what is under
// them: the Red Line's station, the tunnels, the walkway to the closed concourse (airport/underground.js).
// Built with the mainland's kit, so it is drawn, walked and fought on by the same code. A world made here has every
// field createMainland's has (mainland.js); what only the mainland has is null or empty.
import { WATER_LEVEL } from './constants.js';
import { ZONE } from './defs.js';
import { mulberry32 } from './rng.js';
import { createKit } from './worldkit.js';
import { WORLD, HIDE } from './acts.js';
import { POS_SCALE_WIDE } from './protocol.js';
import { groundQueries } from './worldquery.js';
import { createCityKit } from './mainland/citykit.js';
import { landReach } from './mainland/sites.js';
import { scatterSpawns } from './mainland/spawns.js';
import { hidingPlaces } from './mainland/hiding.js';
import { plantVegetation } from './mainland/vegetation.js';
import { SIZE, HALF, N, LEVEL, START, RUNWAYS, TAXIWAYS, OLD_TOWER } from './airport/layout.js';
import { shapeAirport } from './airport/ground.js';
import { digUnder, dressUnder } from './airport/underground.js';
import { buildTerminal } from './airport/terminal.js';
import { dressRooms, dressRamp, searchables, crowdSpots } from './airport/dress.js';
import { buildAirside } from './airport/airside.js';

// field: Conquest's own version of it (airport/field.js), { dig, build }
export function createAirport(seed, field = null) {
  const rng = mulberry32((seed ^ 0x6c1e5) >>> 0);
  const ground = shapeAirport({ seed });
  const { plan, paved, heights, roadDist, roadKind, roads, heightAt, roadDistAt, roadKindAt } = ground;
  const { zones, zoneById } = plan;

  const kit = createKit({ rng, heightAt, half: HALF });
  const { staticGrid, structGrid, parts, props, lootSpawns, containers, partSpots, openings, lights, roofs, door, win, gap } = kit;
  kit.spawnPoints = [];
  kit.startCrates = [];
  kit.levelRoad = roadDistAt;
  const part = (b, supply, lx, lz, ly = 0.02) => {
    b.partSpot(lx, lz, ly);
    partSpots[partSpots.length - 1].supply = supply;
  };
  const weeds = [];
  const weed = (b, lx, lz, scale = 1, ly = null, variant = null) => weeds.push([b.wx(lx, lz), b.wz(lx, lz), scale, ly === null ? null : b.y0 + ly, variant]);
  let smokes = 0;
  const smoke = (b, lx, ly, lz) => smokes++ < 5 && b.light(lx, ly, lz, 'smoke');
  const ck = createCityKit({ rng, heightAt, kit, smoke });
  const K = {
    rng, door, win, gap, hole: (at, w = 1.2, y0 = 1.05, y1 = 2.0) => ({ at, w, y0, y1 }), afloat: (p) => p,
    block: ck.block, groundRoom: ck.groundRoom, partition: ck.partition, signAt: ck.signAt, heap: ck.heap, extra: ck.extra, jagged: ck.jagged, weed, fits: ck.fits, roadDistAt, heightAt, solid: ck.solid,
  };

  // (what is under it first: nothing built after stands in a way down)
  const mine = digUnder({ heightAt, field: field?.dig });
  dressUnder({ mine, seed, kit });
  const { car, runway } = buildAirside({ rng, plan, ground, kit, ck, K, part });
  buildTerminal({ rng, kit, ck, weed, field });
  // (which place a spot belongs to, for what is found there: the nearest of those it is in)
  const zoneNear = (x, z) => {
    let best = ZONE.ROADSIDE;
    let bd = Infinity;
    for (const zn of zones) {
      const d = Math.hypot(x - zn.x, z - zn.z);
      if (d < zn.flat + 8 && d / zn.flat < bd) {
        bd = d / zn.flat;
        best = zn.id;
      }
    }
    return best;
  };
  kit.zoneOf = zoneNear;
  kit.heightAt = heightAt;
  kit.keep = [[car.x, car.z, 40], [runway.truck.x, runway.truck.z, 16], ...mine.portals.map((p) => [p.x, p.z, 13])];
  // (dice of their own: what is dressed moves nothing that was built)
  const drng = mulberry32((seed ^ 0x3d2e55) >>> 0);
  dressRooms({ rng: drng, kit, ck });
  dressRamp({ rng: drng, plan, kit, ck });
  searchables({ rng: drng, kit, zoneOf: zoneNear });
  field?.build({ kit, seed });
  const crowds = crowdSpots({ rng: drng, kit, ck, zoneOf: zoneNear, start: START });
  const reachAt = landReach({ head: plan.head, heightAt, cliffAt: plan.cliffAt });

  const { occupied, zoneClear, LIM, trees, rocks, bushes, crags } = plantVegetation({ seed, rng, plan, ground, roadKindAt, kit, weeds, walls: [], reachAt });
  const { resourceSpawns, hordeSpawns } = scatterSpawns({ rng, plan, ground, staticGrid, reachAt, occupied, zoneClear, LIM });

  // ---------------------------------------------------------------- the field map
  const landmarks = RUNWAYS.map(([name, a, b]) => ({ x: a[0] + (b[0] - a[0]) * 0.62, z: a[1] + (b[1] - a[1]) * 0.62, name }));
  landmarks.push({ x: OLD_TOWER.x, z: OLD_TOWER.z, name: 'Old Tower' }, { x: 492, z: 43, name: 'C-D Walkway' });
  for (const zn of zones) if (![ZONE.AP_TERMINAL, ZONE.AP_EXPO, ZONE.AP_LAB, ZONE.AP_CARGO].includes(zn.id)) zn.minor = true;
  for (const [id, x, z] of [[ZONE.AP_TERMINAL, 590, -170], [ZONE.AP_CONC_A, 470, -290], [ZONE.AP_CONC_B, 372, -196], [ZONE.AP_CONC_C, 392, -20], [ZONE.AP_CONC_D, 548, 190], [ZONE.AP_GARAGE, 660, -100], [ZONE.AP_LOTS, 770, 0], [ZONE.AP_STATION, 640, -60], [ZONE.AP_ENTRANCE, 838, -226]]) zoneById[id].label = [x, z];
  const marks = [{ kind: 'airport', x: 512, z: -128 }, { kind: 'tower', x: 56, z: 393 }, ...mine.portals.map((p) => ({ kind: 'tunnel', x: p.x, z: p.z }))];

  // ---------------------------------------------------------------- queries
  const { floorAt, rayTerrain } = groundQueries({ heightAt, mine, rail: null, ceiling: LEVEL + 60 });
  const zoneAt = (x, z) => {
    const id = zoneNear(x, z);
    return id === ZONE.ROADSIDE ? ZONE.FOREST : id;
  };
  const openingNear = (x, z, maxD = 1.2) => {
    let best = null;
    let bd = maxD;
    for (const o of openings) {
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  };
  for (const sp of partSpots) sp.supply ??= HIDE.SMALL;
  hidingPlaces({ lootSpawns, partSpots, staticGrid, heightAt, zoneById });

  return {
    seed, kind: WORLD.AIRPORT, size: SIZE, half: HALF, gridN: N, posScale: POS_SCALE_WIDE,
    heights, roadDist, roadKind, heightAt, floorAt, mine,
    clinic: null, darks: [], darkAt: () => 0, fair: null, rail: null,
    roadDistAt, roadKindAt, rayTerrain,
    isDeepWater: (x, z) => heightAt(x, z) < WATER_LEVEL - 0.95,
    zoneAt, zones, zoneById, roads, highway: roads[1],
    lake: null, ponds: [], river: null, creek: null,
    landmarks, marks, sea: null,
    lakeAt: plan.lakeAt, reachAt, cliffAt: plan.cliffAt, forestAt: plan.forestAt,
    strips: [...TAXIWAYS.map(([, pts]) => ({ pts, hw: 7 })), ...RUNWAYS.map(([, a, b, hw]) => ({ pts: [a, b], hw, runway: true }))], // (what the field map draws the field from)
    walls: [], paved, tunnels: [],
    trees: new Float32Array(trees), rocks: new Float32Array(rocks), ships: [], crags: new Float32Array(crags), bushes: new Float32Array(bushes),
    parts, props, lights, roofs, staticGrid, structGrid, colliderGrids: [staticGrid, structGrid],
    lootSpawns, containers, partSpots, openings, openingNear, sites: [], resourceSpawns, hordeSpawns,
    crowds, // where the dead stand packed: [{ x, z, n, r, zone }] (server/zombies.js stockCrowds)
    spawnPoints: kit.spawnPoints, startCrates: kit.startCrates, start: { x: START.x, z: START.z },
    car, cemetery: null, bridge: null, runway,
    city: { x: 520, z: -130, pitch: 0, grid: 0, lots: [], buildings: ck.buildings, rooms: ck.rooms, shells: ck.shells, heaps: ck.heaps, fallen: ck.fallenBits, pancakes: ck.pancakes, signs: ck.signs },
    farms: [], homes: [],
  };
}
