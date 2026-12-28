// The battlefield of Conquest (map 6, shared/conquest.js): the terminal of map 3's airport, a jumbo jet at its wall and a level of its
// own under it (airport/field.js, airport/jumbo.js), with two bases and five flags. Everybody goes on foot: no cars, no helicopters. Where they are is asked for in metres here and moved to the nearest open
// ground, so that nothing stands in a wall whatever the seed dressed the place with.
import { createAirport } from './airport.js';
import { WORLD } from './acts.js';
import { ZONE } from './defs.js';
import { CQ, FLAG_NAMES, FRONT_NAME } from './conquest.js';
import { CONC_C, DOWN, LEVEL } from './airport/layout.js';
import { fieldPlan, FIELD_MOUTHS, LIFTS, CAR, JUMBO, JETWAY, FLAG_SPOTS, FIELD_BASES, AREA } from './airport/field.js';
import { buildJumbo, BRIDGE, JET } from './airport/jumbo.js';
import { mulberry32 } from './rng.js';
import { COL, makeBox, raycastWorld } from './collision.js';

const _q = [];
const BAYS = [8, 15.5, 23, 31]; // m from a flag along its concourse to each wall across it
const DOOR = 1.7;
const TALL = 4.58; // the rooms' walls go up to the roof...
const HEAD = 2.45; // ...and close over a doorway from here
const WALL = 0.18;
const _ray = { t: -1, col: null, terrain: false };

// What is Conquest's own up above, put down once the campaign's terminal stands (airport.js): whatever stood there is taken away first
function build({ kit, seed }) {
  const { Builder, staticGrid, parts, props, containers, lootSpawns, lights } = kit;
  const sweep = (x, z, ry, hx, hz, only = () => true) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const inside = (o) => Math.abs((o.x - x) * c - (o.z - z) * s) < hx && Math.abs((o.x - x) * s + (o.z - z) * c) < hz && Math.abs((o.y ?? LEVEL) - LEVEL) < 3;
    const gone = new Set(props.filter(inside));
    const bits = new Set(parts.filter((p) => inside(p) && Math.max(p.sx, p.sz) < 12 && only(p)));
    const at = new Set([...bits].map((p) => `${p.x.toFixed(2)}|${p.z.toFixed(2)}`));
    for (const q of [...staticGrid.query(x, z, Math.hypot(hx, hz) + 8, [])]) if (gone.has(q.tag) || (typeof q.tag === 'string' && at.has(`${q.x.toFixed(2)}|${q.z.toFixed(2)}`))) staticGrid.remove(q);
    for (const [list, out] of [[props, (o) => gone.has(o)], [parts, (o) => bits.has(o)], [containers, inside], [lootSpawns, inside], [lights, inside]]) for (let k = list.length - 1; k >= 0; k--) if (out(list[k])) list.splice(k, 1);
  };
  const rng = mulberry32((seed ^ 0x747) >>> 0);
  // the jet, its hull and its wings
  sweep(JUMBO.x, JUMBO.z, JUMBO.ry, 5.4, 39);
  sweep(JUMBO.x + 2, JUMBO.z, 0, 15, 29);
  sweep(484, JETWAY.z + 2, 0, 17, 9);
  const up = LEVEL + JET.F, was = new Set(staticGrid.query(JUMBO.x, JUMBO.z, 60, []));
  const j = new Builder(JUMBO.x, JUMBO.z, JUMBO.ry, up);
  j.zone = ZONE.AP_TERMINAL;
  buildJumbo(j, { rng, hall: JUMBO.x - JETWAY.x });
  // What of it is walked on, and what stands on that, for the bots' map of the ground (server/nav.js: a cell of it is one floor, and here that is
  // the jet's): deck, a floor up there; lev, the height of the floor a wall stands on; aside, no wall to anybody on that floor
  for (const c of staticGrid.query(JUMBO.x, JUMBO.z, 60, [])) {
    if (was.has(c)) continue;
    const lz = JUMBO.x - c.x, lx = c.z - JUMBO.z; // (the jet's own way of seeing it)
    if (c.tag === 'dark') {
      if (Math.abs(lx) < 4.5) c.aside = true;
    } else if (c.y1 - c.y0 < 0.45 && c.y1 < up + 0.2 && c.tag === 'metal') c.deck = true;
    else if (c.y0 < LEVEL + 0.1 && Math.abs(lx - BRIDGE.x) < 1.7 && lz < -14) c.aside = true; // (what the bridge stands on)
    else c.lev = Math.min(up + 0.12, c.y0);
  }
  // between check-in and the jet's nose, and before the lift: freight to get behind, taller than a man
  for (const [x, z, sx, sz, mat] of [[507.4, -135.4, 2.6, 1.2, 'metal'], [507.6, -121.4, 1.2, 2.6, 'rust'], [512.6, -127.6, 1.2, 3, 'metal'], [503.2, -138.6, 1.2, 2, 'olive'], [504.4, -118.4, 2.2, 1.2, 'olive'], [521, -142.8, 0.5, 2.8, 'metal']]) {
    sweep(x, z, 0, sx / 2 + 0.3, sz / 2 + 0.3, () => false);
    new Builder(x, z, 0, LEVEL).box(0, 0.12, 0, sx, 2.05, sz, mat);
  }
  // the end of the rail tunnel: what came down of it
  {
    const e = new Builder(646, -93, Math.atan2(26, 12), LEVEL - DOWN);
    e.zone = ZONE.AP_STATION;
    for (const [lx, ly, lz, sx, sy, sz, ry, rz] of [[-1.6, -0.4, 0.6, 3.2, 1.5, 1.6, 0.4, 0], [1.4, -0.4, 0.2, 3, 2.1, 1.4, -0.3, 0], [0.1, 0.8, 1.1, 5.4, 1.5, 1.2, 0.1, 0], [-0.4, 1.5, -0.9, 3.8, 0.35, 2, 0.2, 0.35], [1.9, 0.1, -1.6, 1.3, 1, 1.2, 0.9, 0]]) e.box(lx, ly, lz, sx, sy, sz, 'concrete', { ry, rz });
    for (const [lx, lz] of [[-1.8, -1.8], [0.6, -2.6], [2.2, -3.2]]) e.prop('debris', lx, lz, lx, { nocollide: true, ly: -0.4, seed: 1 });
    e.light(0, 1.7, -5, 'lamp');
  }
  // the stairs: nothing stands in front of them or in them (a post of the canopy, a wreck on the drive)
  for (const m of Object.values(FIELD_MOUTHS)) sweep(m.x + m.d[0] * 3, m.z + m.d[1] * 3, Math.atan2(m.d[0], m.d[1]), 2.9, 7.5, (p) => p.shape === 'cyl');
  // the lifts: a shaft of concrete outside the wall, a car of steel in it, its door to the hall
  for (const l of LIFTS) {
    const ry = Math.atan2(l.d[0], l.d[1]); // (its +Z is the way out)
    sweep(l.x + l.d[0], l.z + l.d[1], ry, 2.4, 3.6, (p) => p.shape === 'cyl');
    const b = new Builder(l.x, l.z, ry, LEVEL);
    b.zone = ZONE.AP_TERMINAL;
    const T = 0.25, W = CAR + T;
    b.box(0, 0, 0, W * 2, 0.12, W * 2, 'metal');
    for (const sx of [-1, 1]) b.box(sx * (CAR + T / 2), 0, 0, T, 3.4, W * 2, 'concrete');
    b.box(0, 0, -CAR - T / 2, CAR * 2, 3.4, T, 'concrete');
    b.box(0, 3.1, 0, W * 2, 1.7, W * 2, 'concrete');
    b.roofSpan(0, 0, W, W, 3.1, 1.7);
    b.light(0, 2.7, 0, 'lamp');
  }
}

export function createFront(seed) {
  const w = createAirport(seed, { dig: fieldPlan, build });
  const level = w.heightAt(FLAG_SPOTS[0][0], FLAG_SPOTS[0][1]);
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
  const up = LEVEL + JET.F + 0.12;
  const taken = [];
  // the open spot nearest to (x, z) with r m clear round it, and `apart` m from the ones given out before it
  // (sky: nothing hangs over it either, a wing or a roof: what is put down there would stand on top of that)
  const open = (x, z, r) => !w.staticGrid.query(x, z, r + 0.5, _q).some((c) => !(c.flags & COL.NOBLOCK) && c.y1 > level + 0.6 && Math.hypot(Math.max(0, Math.abs((x - c.x) * c.c - (z - c.z) * c.s) - c.hx), Math.max(0, Math.abs((x - c.x) * c.s + (z - c.z) * c.c) - c.hz)) < r);
  const near = (x, z, r, apart = 0, sky = false) => {
    for (let d = 0; d < 70; d += 1.5) {
      const n = Math.max(1, Math.round((d * 6.283) / 3));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283;
        const px = Math.round((x + Math.sin(a) * d) * 4) / 4, pz = Math.round((z + Math.cos(a) * d) * 4) / 4;
        if (apart && taken.some((t) => Math.hypot(t.x - px, t.z - pz) < apart + (t.r || 0))) continue;
        if (room(px, pz, r) && (!sky || open(px, pz, r))) return { x: px, z: pz };
      }
    }
    return { x, z };
  };
  // ---- the concourses made into rooms, either side of each flag in them: thin walls right across every few strides with two doorways
  // that never line up, a wall down one side of every other bay, and something to get down behind. All of it can be shot through, and
  // blown or driven through (breach.js). The campaign's airport has none of it
  const box = (x, z, ry, sx, sy, sz, mat, ly = 0) => {
    w.parts.push({ shape: 'box', x, y: level + ly + sy / 2, z, sx, sy, sz, rx: 0, ry, rz: 0, mat });
    const col = makeBox(x, z, level + ly, level + ly + sy, sx, sz, ry, COL.STATIC);
    col.tag = mat;
    w.staticGrid.add(col);
  };
  const clear = (x, z, ry, sx, sz) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let a = -sx / 2 + 0.1; a <= sx / 2; a += 0.5) if (!room(x + c * a, z - s * a, sz / 2 + 0.12)) return false;
    return Math.abs(w.heightAt(x, z) - level) < 0.3;
  };
  for (const [K, mid] of [[CONC_C, 37]]) {
    const [dx, dz] = K.dir;
    const across = Math.atan2(dx, dz); // (a wall across it: its own x is over the way it runs)
    const at = (s, o) => [K.at[0] + dx * s + dz * o, K.at[1] + dz * s - dx * o];
    const wall = (s, o, len, ry, mat) => {
      const [x, z] = at(s, o);
      // (nor across the way to a stair or a lift)
      const c = Math.cos(ry), n = Math.sin(ry);
      const barred = [...Object.values(FIELD_MOUTHS), ...LIFTS].some((m) => {
        const k = 3.2 * (LIFTS.includes(m) ? 1 : -1);
        const dx = m.x + m.d[0] * k - x, dz = m.z + m.d[1] * k - z;
        return Math.abs(dx * c - dz * n) < len / 2 + 1.4 && Math.abs(dx * n + dz * c) < 1.5;
      });
      if (!barred && clear(x, z, ry, len, WALL)) box(x, z, ry, len, TALL, WALL, mat);
    };
    // (first whatever stands along the line of a wall, so that it runs from side to side)
    for (const d of BAYS) for (const side of [-1, 1]) {
      const s = mid + d * side;
      if (s < 5 || s > K.len - 5) continue;
      const [x, z] = at(s, 0);
      const c = Math.cos(across), n = Math.sin(across);
      const inWay = new Set(w.props.filter((p) => Math.abs(p.y - level) < 2 && Math.abs((p.x - x) * n + (p.z - z) * c) < 1.1 && Math.abs((p.x - x) * c - (p.z - z) * n) < K.w / 2));
      for (const q of [...w.staticGrid.query(x, z, K.w / 2 + 4, [])]) if (inWay.has(q.tag)) w.staticGrid.remove(q);
      for (let i = w.props.length - 1; i >= 0; i--) if (inWay.has(w.props[i])) w.props.splice(i, 1);
      for (let i = w.containers.length - 1; i >= 0; i--) if (Math.abs((w.containers[i].x - x) * n + (w.containers[i].z - z) * c) < 1.1 && Math.hypot(w.containers[i].x - x, w.containers[i].z - z) < K.w / 2) w.containers.splice(i, 1);
    }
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
        // (over a doorway, only where there is wall either side of it to stand on)
        for (const g of gaps) if ([-1, 1].every((e) => !room(...at(s, g + e * (DOOR / 2 + 0.55)), 0.05))) box(...at(s, g), across, DOOR + 1.3, TALL - HEAD, WALL * 0.9, mat, HEAD);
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
  // (up: the one in the jet, on the floor of its cabin)
  const flags = FLAG_SPOTS.map(([x, z, under], i) => (under === 'up' ? { x, z, y: up, under: false, up: true, name: FLAG_NAMES[i], spawns: [] } : { ...(under ? nearUnder(x, z, 1.1) : near(x, z, 1.4)), y: 0, under: !!under, name: FLAG_NAMES[i], spawns: [] }));
  for (const f of flags) if (!f.up) f.y = floor(f.x, f.z, f.under);
  const bases = FIELD_BASES.map((b) => {
    const yaw = Math.atan2(-(b.to[0] - b.x), -(b.to[1] - b.z));
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const spawns = [];
    for (let k = 0; k < CQ.SIDE; k++) {
      const at = near(b.x + ((k % 8) - 3.5) * 2.4 * c + (9 + (k >> 3) * 3) * s, b.z - ((k % 8) - 3.5) * 2.4 * s + (9 + (k >> 3) * 3) * c, 0.8, 1.3, true);
      taken.push({ ...at, r: 0 });
      spawns.push({ ...at, yaw });
    }
    return { x: b.x, z: b.z, yaw, cars: [], spawns };
  });
  // (who comes back on a flag: about it, on its own floor, with nothing between)
  for (const f of flags) if (f.up) for (let k = 0; k < 14 && f.spawns.length < 10; k++) {
    // (down both aisles)
    const x = f.x + ((k >> 1) - 3) * 1.6, z = f.z + (k % 2 ? 2 : -2);
    if (!w.staticGrid.query(x, z, 0.5, _q).some((c) => c.y0 < up + 1.8 && c.y1 > up + 0.3 && Math.abs(x - c.x) < (Math.abs(c.s) > 0.7 ? c.hz : c.hx) + 0.4 && Math.abs(z - c.z) < (Math.abs(c.s) > 0.7 ? c.hx : c.hz) + 0.4)) f.spawns.push({ x, z, y: up, yaw: Math.atan2(x - f.x, z - f.z) });
  }
  for (const f of flags) if (!f.up) for (let k = 0; k < 60 && f.spawns.length < 10; k++) {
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
  // (lifts: the middle of each car, its door's way, and its floor above and below)
  w.front = { jet: { ...JUMBO, y: LEVEL + JET.F }, flags, bases, area: AREA, lifts: LIFTS.map((l) => ({ x: l.x, z: l.z, d: l.d, ry: Math.atan2(l.d[0], l.d[1]), r: CAR, top: LEVEL + 0.12, low: LEVEL - DOWN })) };
  return w;
}
