// The cave: map 4 (act 4, shared/acts.js), Mammoth Cave by its real passages (cave/layout.js). There is no sky in it
// anywhere: the run begins behind a fall of rock in the entrance, goes down through the dry cave and the drowned rivers
// under it for what it takes to blast the fall open, and comes back up with it. What is at the bottom is in the way.
// Its floor is the world's heightfield; its walls, its roof and its water are world.cave (cave/shape.js). A world made
// here has every field the other maps' have; what a cave has none of is null or empty.
import { WATER_LEVEL } from './constants.js';
import { ZONE, ZONE_NAMES } from './defs.js';
import { mulberry32 } from './rng.js';
import { createKit } from './worldkit.js';
import { WORLD } from './acts.js';
import { POS_SCALE_WIDE } from './protocol.js';
import { groundQueries } from './worldquery.js';
import { SIZE, HALF, N, ROOMS, WAYS, WELLS, PIT, START, FALL } from './cave/layout.js';
import { shapeCave } from './cave/shape.js';
import { dressCave } from './cave/dress.js';

export function createCave(seed) {
  const rng = mulberry32((seed ^ 0x2c0ffe) >>> 0);
  const shape = shapeCave({ seed });
  const { heights, heightAt } = shape;
  const kit = createKit({ rng, heightAt, half: HALF });
  const { staticGrid, structGrid, parts, props, lootSpawns, containers, partSpots, openings, lights, roofs } = kit;
  const { forms, dens, swimmers, perches, crowds, lair } = dressCave({ seed, kit, shape });

  // ---- the places
  const by = new Map();
  for (const r of ROOMS) if (!by.has(r.zone) || by.get(r.zone).r < r.r) by.set(r.zone, r);
  const zones = [...by].map(([id, r]) => ({ id, x: r.x, z: r.z, ry: 0, h: r.y, flat: r.r, clear: r.r, blend: 4, dirt: 0, name: ZONE_NAMES[id] }));
  const zoneById = {};
  for (const zn of zones) zoneById[zn.id] = zn;
  const segD = (x, z, a, b) => {
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)));
    return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t);
  };
  const zoneAt = (x, z) => {
    let id = ZONE.CV_ROTUNDA;
    let bd = Infinity;
    for (const r of [...ROOMS, ...WELLS]) {
      const d = Math.hypot(x - r.x, z - r.z) - r.r;
      if (d < bd) [bd, id] = [d, r.zone];
    }
    if (bd > 0) for (const w of WAYS) for (let i = 0; i + 1 < w.pts.length; i++) {
      const d = segD(x, z, w.pts[i], w.pts[i + 1]) - w.pts[i][3];
      if (d < bd) [bd, id] = [d, w.zone];
    }
    return id;
  };

  // ---- the passages as lines (what a herd walks, what the map draws, what a bot finds its way by), and how they join
  const roads = [];
  const lines = WAYS.map((w) => {
    const pts = [];
    for (let s = 0; s + 1 < w.pts.length; s++) {
      const [ax, az] = w.pts[s];
      const [bx, bz] = w.pts[s + 1];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 6));
      for (let k = s ? 1 : 0; k <= n; k++) pts.push(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
    }
    return { name: w.name, zone: w.zone, pts: new Float32Array(pts), hw: w.pts[0][3], crawl: w.crawl };
  });
  for (const name of ['broadway', 'maincave', 'audubon']) {
    const l = lines.find((q) => q.name === name);
    const n = l.pts.length / 2;
    roads.push({ pts: l.pts, hs: Float32Array.from({ length: n }, (_, k) => heightAt(l.pts[k * 2], l.pts[k * 2 + 1])), kind: 1, width: 5, name: ZONE_NAMES[l.zone], length: n * 6, spans: [] });
  }

  const cave = {
    ...shape, forms, dens, swimmers, perches, lair, lines, rooms: ROOMS, pit: PIT, wells: WELLS,
    drops: WELLS.map((w, k) => ({ k, name: ZONE_NAMES[w.zone], stand: w.stand, hang: w.hang, foot: w.foot, top: heightAt(w.stand.x, w.stand.z), bottom: heightAt(w.hang.x, w.hang.z), dir: w.dir })),
    route: router(lines),
    // open ground that can be walked to dry: everything but what is under water
    dryAt: (x, z) => shape.sdf(x, z) < -0.6 && heightAt(x, z) > WATER_LEVEL - 0.9 && !shape.sheer(x, z),
  };
  const { floorAt, rayTerrain } = groundQueries({ heightAt, mine: null, rail: null, ceiling: 200, cave });
  const flat = new Float32Array(N * N).fill(99);
  const hordeSpawns = [];
  for (const l of lines) for (let i = 0; i < l.pts.length; i += 6) if (cave.dryAt(l.pts[i], l.pts[i + 1]) && Math.hypot(l.pts[i] - START.x, l.pts[i + 1] - START.z) > 70) hordeSpawns.push({ x: l.pts[i], z: l.pts[i + 1] });
  const spawnPoints = [[-1.6, 0.4], [1.8, 1], [0, 3.6], [-2.4, 5], [2.4, 6], [0.4, 7.4]].map(([x, z]) => ({ x: START.x + x, z: START.z + z }));
  const none = () => 1e6;
  return {
    seed, kind: WORLD.CAVE, size: SIZE, half: HALF, gridN: N, posScale: POS_SCALE_WIDE,
    heights, roadDist: flat, roadKind: new Uint8Array(N * N), heightAt, floorAt, mine: null, cave,
    clinic: null, darks: [], darkAt: () => 1, fair: null, rail: null,
    roadDistAt: () => 99, roadKindAt: () => 0, rayTerrain,
    isDeepWater: (x, z) => heightAt(x, z) < WATER_LEVEL - 0.95,
    zoneAt, zones, zoneById, roads, highway: roads[0],
    lake: null, ponds: [], river: null, creek: null, landmarks: [], marks: [], sea: null,
    lakeAt: () => -1e6, reachAt: (x, z) => shape.sdf(x, z) < 0, cliffAt: () => -1e6, forestAt: () => 0, strips: [],
    walls: [], paved: [], tunnels: [],
    trees: new Float32Array(0), rocks: new Float32Array(0), ships: [], crags: new Float32Array(0), bushes: new Float32Array(0),
    parts, props, lights, roofs, staticGrid, structGrid, colliderGrids: [staticGrid, structGrid],
    lootSpawns, containers, partSpots, openings, openingNear: (x, z, maxD = 1.2) => openings.find((o) => Math.hypot(o.x - x, o.z - z) < maxD) || null,
    sites: [], resourceSpawns: [], hordeSpawns, crowds,
    spawnPoints, startCrates: [[-3.2, -5.4], [3.4, -0.6], [-3.4, 0.6], [3.3, 6.6], [-3.3, 8], [3.2, 9.6]].map(([x, z], k) => ({ x: START.x + x, z: START.z + z, y: heightAt(START.x + x, START.z + z), ry: k })),
    start: { x: START.x, z: START.z },
    car: { x: FALL.x, z: FALL.z + 2.6, y: heightAt(FALL.x, FALL.z + 2.6), ry: FALL.ry, fall: true },
    cemetery: null, bridge: null, runway: null, city: null, farms: [], homes: [],
    none,
  };
}

// The way from one place to another through the passages: route(x, z, tx, tz) -> { x, z }, the next point to make for,
// or null where they are in the same reach of it (go straight). Along the lines' own points, joined where two lie
// close (every passage starts and ends on another or in a room).
function router(lines) {
  const X = [];
  const Z = [];
  const links = [];
  for (const l of lines) for (let i = 0; i < l.pts.length; i += 2) {
    const k = X.length;
    X.push(l.pts[i]);
    Z.push(l.pts[i + 1]);
    links.push([]);
    if (i) {
      const d = Math.hypot(X[k] - X[k - 1], Z[k] - Z[k - 1]);
      links[k].push([k - 1, d]);
      links[k - 1].push([k, d]);
    }
  }
  const ends = [];
  let at = 0;
  for (const l of lines) {
    ends.push(at, at + l.pts.length / 2 - 1);
    at += l.pts.length / 2;
  }
  // the pit's rim joins the way in to the way out, round it
  const P = PIT;
  const ring = [];
  for (let a = Math.atan2(-16 - P.z, 2 - P.x); ring.length < 9; a += 0.36) {
    ring.push(X.length);
    X.push(P.x + Math.cos(a) * 17);
    Z.push(P.z + Math.sin(a) * 17);
    links.push([]);
    ends.push(X.length - 1);
  }
  const tie = (a, b) => {
    const d = Math.hypot(X[a] - X[b], Z[a] - Z[b]);
    links[a].push([b, d]);
    links[b].push([a, d]);
  };
  for (let i = 1; i < ring.length; i++) tie(ring[i - 1], ring[i]);
  for (const e of ends) for (let k = 0; k < X.length; k++) if (k !== e && Math.hypot(X[e] - X[k], Z[e] - Z[k]) < 9 && !ring.includes(k) === !ring.includes(e) ) tie(e, k);
  for (const e of [ring[0], ring[ring.length - 1]]) {
    let b = -1;
    for (let k = 0; k < X.length; k++) if (!ring.includes(k) && (b < 0 || Math.hypot(X[e] - X[k], Z[e] - Z[k]) < Math.hypot(X[e] - X[b], Z[e] - Z[b]))) b = k;
    tie(e, b);
  }
  // (across a room from every way into it to every other)
  for (const r of [...ROOMS, ...WELLS]) {
    const doors = ends.filter((e) => !ring.includes(e) && Math.hypot(X[e] - r.x, Z[e] - r.z) < r.r + 2);
    for (let i = 0; i < doors.length; i++) for (let j = 0; j < i; j++) tie(doors[i], doors[j]);
  }
  // (the way down round the pit's wall, from its rim to the drain)
  const spiral = [];
  for (let k = 0; k <= 16; k++) {
    const a = P.gap + P.half + 0.2 + (k / 16) * (Math.PI * 2 - P.half * 2 - 0.5);
    spiral.push(X.length);
    X.push(P.x + Math.cos(a) * 12.2);
    Z.push(P.z + Math.sin(a) * 12.2);
    links.push([]);
    if (k) tie(X.length - 1, X.length - 2);
  }
  // (its head: the rim nearest it, by the ring the long way round)
  const drain = X.findIndex((x, k) => Math.hypot(x + 14, Z[k] - 21) < 0.5);
  if (drain >= 0) tie(spiral[16], drain);
  tie(spiral[0], ring[0]);
  const nearest = (x, z) => {
    let b = 0;
    let bd = Infinity;
    for (let k = 0; k < X.length; k++) {
      const d = (X[k] - x) ** 2 + (Z[k] - z) ** 2;
      if (d < bd) [bd, b] = [d, k];
    }
    return b;
  };
  const cache = new Map(); // a goal's node -> how far every node is from it
  const solve = (goal) => {
    let D = cache.get(goal);
    if (D) return D;
    D = new Float32Array(X.length).fill(Infinity);
    D[goal] = 0;
    const open = new Set([goal]);
    while (open.size) {
      let u = -1;
      for (const k of open) if (u < 0 || D[k] < D[u]) u = k;
      open.delete(u);
      for (const [v, d] of links[u]) if (D[u] + d < D[v]) {
        D[v] = D[u] + d;
        open.add(v);
      }
    }
    if (cache.size > 64) cache.clear();
    cache.set(goal, D);
    return D;
  };
  const route = (x, z, tx, tz) => {
    const a = nearest(x, z);
    const D = solve(nearest(tx, tz));
    if (!(D[a] < Infinity)) return null;
    if (D[a] < 7) return null;
    let b = a;
    // (two points on: it is walked, not stepped along)
    for (let hop = 0; hop < (Math.hypot(X[a] - x, Z[a] - z) < 4 ? 2 : 1); hop++) for (const [v] of links[b]) if (D[v] < D[b]) b = v;
    return { x: X[b], z: Z[b], left: D[a] };
  };
  route.dist = (x, z, tx, tz) => solve(nearest(tx, tz))[nearest(x, z)];
  return route;
}
