// The airport (map 3, shared/airport.js): that every seed makes the same one twice, that all of it can be walked to -
// each place, each of the plane's parts, every way down and every room under the ground - and that a game runs on it.
import assert from 'node:assert';
import { createAirport } from '../shared/airport.js';
import { worldPrint } from '../server/handoff.js';
import { AIRPORT_ZONES, PLANE_PARTS, PLANE_NEED } from '../shared/defs.js';
import { WORLD, AIRPORT_SIZE } from '../shared/acts.js';
import { Nav } from '../server/nav.js';
import { MineNav } from '../server/minenav.js';

let bad = 0;
const say = (ok, what) => {
  if (!ok) bad++;
  if (!ok || process.env.V) console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
for (const seed of (process.env.SEEDS || '5,77').split(',').map(Number)) {
  const w = createAirport(seed);
  assert.equal(w.kind, WORLD.AIRPORT);
  assert.equal(w.size, AIRPORT_SIZE);
  say(JSON.stringify(worldPrint(w)) === JSON.stringify(worldPrint(createAirport(seed))), `seed ${seed}: the same world twice`);
  for (let id = AIRPORT_ZONES[0]; id <= AIRPORT_ZONES[1]; id++) say(!!w.zoneById[id], `seed ${seed}: place ${id}`);
  const nav = new Nav(w);
  const under = new MineNav(w, nav);
  // (everywhere a walker gets to from the start: the grid flooded, a step at a time)
  const S = nav.size;
  const seen = new Uint8Array(S * S);
  const cell = (x, z) => Math.floor(z + w.half) * S + Math.floor(x + w.half);
  const q = [cell(w.start.x, w.start.z)];
  seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop();
    for (const [n, step] of [[0, 1], [1, -1], [2, S], [3, -S]]) {
      const m = c + step;
      if (m < 0 || m >= S * S || seen[m] || nav.blocked[m] || nav.edge[c] & (1 << n)) continue;
      seen[m] = 1;
      q.push(m);
    }
  }
  const reach = (x, z, r = 2) => {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (seen[cell(x + dx, z + dz)]) return true;
    return false;
  };
  for (const zn of w.zones) say(reach(zn.x, zn.z, 12), `seed ${seed}: ${zn.name} can be walked to`);
  const down = (p) => w.mine.under(p.x, p.y + 0.3, p.z);
  const got = [0, 0, 0, 0, 0];
  for (const s of w.partSpots) {
    const ok = down(s) ? under.between(s.x, s.z, w.start.x, w.start.z).d < Infinity : reach(s.x, s.z);
    say(ok, `seed ${seed}: part ${s.supply} at ${s.x.toFixed(0)},${s.z.toFixed(0)} (${s.zone}) can be got to`);
    if (s.supply >= 0) got[s.supply]++;
  }
  PLANE_PARTS.forEach((_, i) => say(got[i] >= PLANE_NEED[i], `seed ${seed}: ${got[i]} set places for part ${i}`));
  say(reach(w.car.x, w.car.z, 8) && reach(w.runway.truck.x, w.runway.truck.z, 6), `seed ${seed}: the plane and its truck`);
  // (the ways down, and each to every other)
  for (const [k, p] of under.portals.entries()) {
    say(reach(p.out.x, p.out.z, 1), `seed ${seed}: mouth ${k} can be walked to`);
    for (const rm of w.mine.rooms) say(under.fromPortal(k, rm.x + rm.dx * 2 + rm.dz * 1.6, rm.z + rm.dz * 2 - rm.dx * 1.6) < Infinity, `seed ${seed}: from mouth ${k} to the ${rm.kind}`);
  }
  let shut = 0;
  for (const c of [...w.containers, ...w.lootSpawns]) if (!(down(c) ? under.between(c.x, c.z, w.start.x, w.start.z).d < Infinity : reach(c.x, c.z))) {
    shut++;
    if (process.env.V) console.log('  shut in', c.ctype ?? 'loot', c.x.toFixed(1), c.z.toFixed(1), c.zone);
  }
  say(shut <= (w.containers.length + w.lootSpawns.length) * 0.02, `seed ${seed}: ${shut} finds nobody can get to of ${w.containers.length + w.lootSpawns.length}`);
  for (const s of w.spawnPoints) say(Math.hypot(s.x - w.start.x, s.z - w.start.z) < 20, `seed ${seed}: a start by the entrance`);
  assert.equal(w.startCrates.length, 6);
}
console.log(bad ? `${bad} failed` : 'the airport: all passed');
process.exit(bad ? 1 : 0);
