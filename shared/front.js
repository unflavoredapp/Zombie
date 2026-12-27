// The battlefield of Conquest (map 6, shared/conquest.js): the airport of map 3 as it stands, with two bases, five flags and
// the vehicles of each side put down on its ramps. Where they are is asked for in metres here and moved to the nearest open
// ground, so that nothing stands in a wall whatever the seed dressed the place with.
import { createAirport } from './airport.js';
import { WORLD } from './acts.js';
import { CQ, FLAG_NAMES, FRONT_NAME } from './conquest.js';
import { VEH } from './vehicles.js';
import { CONC_A, CONC_C, CONC_D } from './airport/layout.js';
import { COL, makeBox, raycastWorld } from './collision.js';

// [x, z, under the ground]: inside the concourses, and down in the station and the walkway between C and D (airport/underground.js)
const FLAGS = [[509, -240], [578, -127, true], [482, -54], [493, 44, true], [522, 133]];
const BASES = [{ x: 545, z: -310, to: [505, -200] }, { x: 524, z: 222, to: [468, 62] }];
// what a base has: [kind, metres to its right, metres behind its middle]
const PARK = [[VEH.CAR, -14, 0], [VEH.CAR, -7, 0], [VEH.CAR, 7, 0], [VEH.HELI, 24, 6]];
const _q = [];
const BAYS = [8, 15.5, 23, 31]; // m from a flag along its concourse to each wall across it
const DOOR = 1.7;
const WALL = 0.18;
const _ray = { t: -1, col: null, terrain: false };

export function createFront(seed) {
  const w = createAirport(seed);
  const level = w.heightAt(FLAGS[0][0], FLAGS[0][1]);
  const room = (x, z, r) => {
    if (Math.abs(w.heightAt(x, z) - level) > 1.5 || w.mine?.inHole(x, z)) return false;
    for (const c of w.staticGrid.query(x, z, r + 0.2, _q)) {
      if (c.flags & COL.NOBLOCK || c.y1 < level + 0.3 || c.y0 > level + 2.2) continue;
      const dx = x - c.x, dz = z - c.z;
      const lx = Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), lz = Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz);
      if (lx * lx + lz * lz < r * r) return false;
    }
    return true;
  };
  const taken = [];
  // the open spot nearest to (x, z) with r m clear round it, and `apart` m from the ones given out before it
  const near = (x, z, r, apart = 0) => {
    for (let d = 0; d < 70; d += 1.5) {
      const n = Math.max(1, Math.round((d * 6.283) / 3));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283;
        const px = Math.round((x + Math.sin(a) * d) * 4) / 4, pz = Math.round((z + Math.cos(a) * d) * 4) / 4;
        if (apart && taken.some((t) => Math.hypot(t.x - px, t.z - pz) < apart + (t.r || 0))) continue;
        if (room(px, pz, r)) return { x: px, z: pz };
      }
    }
    return { x, z };
  };
  // ---- the concourses made into rooms, either side of each flag in them: thin walls right across every few strides with two doorways
  // that never line up, a wall down one side of every other bay, and something to get down behind. All of it can be shot through, and
  // blown or driven through (breach.js). The campaign's airport has none of it
  const box = (x, z, ry, sx, sy, sz, mat) => {
    w.parts.push({ shape: 'box', x, y: level + sy / 2, z, sx, sy, sz, rx: 0, ry, rz: 0, mat });
    const col = makeBox(x, z, level, level + sy, sx, sz, ry, COL.STATIC);
    col.tag = mat;
    w.staticGrid.add(col);
  };
  const clear = (x, z, ry, sx, sz) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let a = -sx / 2 + 0.1; a <= sx / 2; a += 0.5) if (!room(x + c * a, z - s * a, sz / 2 + 0.12)) return false;
    return Math.abs(w.heightAt(x, z) - level) < 0.3;
  };
  for (const [K, mid] of [[CONC_A, 61], [CONC_C, 37], [CONC_D, 84]]) {
    const [dx, dz] = K.dir;
    const across = Math.atan2(dx, dz); // (a wall across it: its own x is over the way it runs)
    const at = (s, o) => [K.at[0] + dx * s + dz * o, K.at[1] + dz * s - dx * o];
    const wall = (s, o, len, ry, mat) => {
      const [x, z] = at(s, o);
      if (clear(x, z, ry, len, WALL)) box(x, z, ry, len, 3, WALL, mat);
    };
    BAYS.forEach((d, k) => {
      for (const side of [-1, 1]) {
        const s = mid + d * side;
        if (s < 5 || s > K.len - 5) continue;
        const gaps = k % 2 ? [-4.6 * side, 1.9 * side] : [-1.7 * side, 4.8 * side];
        const mat = k % 3 === 2 ? 'brick' : 'plaster';
        // (in lengths of 1.2 m, joined up: what stands in the way of one leaves the rest)
        let from = null;
        const half = K.w / 2 - 0.45;
        for (let o = -half; o <= half + 0.01; o += 0.6) {
          const shut = o < half - 0.3 && !gaps.some((g) => Math.abs(o + 0.3 - g) < DOOR / 2 + 0.3) && room(...at(s, o + 0.3), WALL / 2 + 0.05);
          if (shut) from ??= o;
          else if (from !== null) {
            if (o - from > 0.7) wall(s, (from + o) / 2, o - from, across, mat);
            from = null;
          }
        }
        // a side room off the bay behind it, open at one end
        if (k < BAYS.length - 1 && k % 2 === 0) wall(s + side * 3.4, 2.6 * side, 3.6, across + Math.PI / 2, 'plaster');
        // and low cover in the bay
        const [cx, cz] = at(s - side * 3.1, (k % 2 ? 2.8 : -3) * side);
        if (clear(cx, cz, across, 1.9, 0.5)) box(cx, cz, across, 1.9, 1.05, 0.5, k % 2 ? 'metal' : 'planks');
      }
    });
    for (const [s, o] of [[-3.4, -3.6], [3.4, 3.6], [-3.4, 4.2], [3.4, -4.2]]) {
      const [x, z] = at(mid + s, o);
      if (clear(x, z, across, 1.6, 0.5)) box(x, z, across, 1.6, 1.05, 0.5, 'planks');
    }
  }

  // the same down in the tunnels: r m inside the walls, and clear of what stands there
  const roomUnder = (x, z, r) => {
    if (w.mine.sdf(x, z) > -r - 0.35) return false;
    const y = w.mine.floorOf(x, z);
    if (w.mine.outside(x, z, y + 0.5)) return false;
    return !w.staticGrid.query(x, z, r + 0.3, _q).some((c) => !(c.flags & COL.NOBLOCK) && c.y0 < y + 2 && c.y1 > y + 0.3 && Math.max(0, Math.abs((x - c.x) * c.c - (z - c.z) * c.s) - c.hx) ** 2 + Math.max(0, Math.abs((x - c.x) * c.s + (z - c.z) * c.c) - c.hz) ** 2 < r * r);
  };
  const nearUnder = (x, z, r) => {
    for (let d = 0; d < 20; d += 0.75) for (let k = 0; k < 16; k++) {
      const px = x + Math.sin(k * 0.3927) * d, pz = z + Math.cos(k * 0.3927) * d;
      if (roomUnder(px, pz, r)) return { x: Math.round(px * 4) / 4, z: Math.round(pz * 4) / 4 };
    }
    return { x, z };
  };
  const floor = (x, z, under) => (under ? w.mine.floorOf(x, z) : w.floorAt(x, z, level + 1));
  const flags = FLAGS.map(([x, z, under], i) => ({ ...(under ? nearUnder(x, z, 1.1) : near(x, z, 1.4)), y: 0, under: !!under, name: FLAG_NAMES[i], spawns: [] }));
  for (const f of flags) f.y = floor(f.x, f.z, f.under);
  const bases = BASES.map((b) => {
    const yaw = Math.atan2(-(b.to[0] - b.x), -(b.to[1] - b.z));
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const cars = [];
    for (const [vk, lx, lz] of PARK) {
      const at = near(b.x + lx * c + lz * s, b.z - lx * s + lz * c, vk === VEH.HELI ? 6 : 2.8, vk === VEH.HELI ? 6 : 2.8);
      taken.push({ ...at, r: vk === VEH.HELI ? 6 : 2.5 });
      cars.push({ vk, ...at, yaw });
    }
    const spawns = [];
    for (let k = 0; k < CQ.SIDE; k++) {
      const at = near(b.x + ((k % 8) - 3.5) * 2.4 * c + (9 + (k >> 3) * 3) * s, b.z - ((k % 8) - 3.5) * 2.4 * s + (9 + (k >> 3) * 3) * c, 0.8, 1.3);
      taken.push({ ...at, r: 0 });
      spawns.push({ ...at, yaw });
    }
    return { x: b.x, z: b.z, yaw, cars, spawns };
  });
  // (who comes back on a flag: about it, on its own floor, with nothing between)
  for (const f of flags) for (let k = 0; k < 60 && f.spawns.length < 10; k++) {
    const a = k * 2.4, d = 7.5 - (k % 5) * 1.2;
    const x = Math.round((f.x + Math.sin(a) * d) * 4) / 4, z = Math.round((f.z + Math.cos(a) * d) * 4) / 4;
    if (!(f.under ? roomUnder(x, z, 0.5) : room(x, z, 0.5)) || f.spawns.some((q) => Math.hypot(q.x - x, q.z - z) < 1.2)) continue;
    const y = floor(x, z, f.under);
    if (Math.abs(y - f.y) > 0.9) continue;
    const l = Math.hypot(x - f.x, z - f.z);
    raycastWorld(w, f.x, f.y + 1.2, f.z, (x - f.x) / l, 0, (z - f.z) / l, l, _ray);
    if (_ray.t < 0) f.spawns.push({ x, z, y, yaw: Math.atan2(x - f.x, z - f.z) });
  }
  w.kind = WORLD.FRONT;
  // (what a match's world is asked for: shared/arena.js. front: the client tells the big field from the yards by it)
  w.arena = { hx: w.half, hz: w.half, map: 0, name: FRONT_NAME, spawns: bases.map((b) => b.spawns), posts: flags, level, front: true };
  w.front = { flags, bases };
  return w;
}
