// Under Pelican Rock (shared/pelican.js): the old fort's tunnels, blasted through the island from shore to shore, the dungeon under the cell
// house, the magazine, the cistern and the bunker under the parade ground. One level, DOWN under the bench round the shore, with a way in at
// each mouth. It is what a mine is to the rest of the game (mine.js: the same baked fields, the same queries), so what walks, hears, looks
// and shoots down there needs to know nothing new; style: 'station' has the client line it instead of drawing rock (client/render/mine.js).
import { mulberry32, clamp } from '../rng.js';
import { makeBox } from '../collision.js';
import { resample } from '../polyline.js';
import { levelQueries, CELL, FAR, STUB, MINE_R, PORTAL } from '../mine.js';

const STAIR = 0.5; // the grade of the ways down
export const footOf = (m, down) => [m.x + (m.d[0] * down) / STAIR, m.z + (m.d[1] * down) / STAIR];

// mouths: { x, z, d, zone, name, cave }; ways: [[points], half the width, name]; rooms: [{ x, z, hw, hl, ry }, kind]
export function digUnder({ heightAt, level, down, mouths, ways: W, rooms, caveAt }) {
  const Y = level - down, FOOT = down / STAIR;
  const portals = mouths.map((m) => ({ x: m.x, z: m.z, y: level, dx: m.d[0], dz: m.d[1], ry: Math.atan2(m.d[0], m.d[1]), zone: m.zone, cave: !!m.cave, name: m.name }));
  const ways = W.map(([ctrl, hw, name]) => {
    const { x, z, n } = resample(ctrl);
    return { name, hw, n, x: Array.from(x), z: Array.from(z) };
  });
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  const grow = (x, z, r) => {
    x0 = Math.min(x0, x - r);
    x1 = Math.max(x1, x + r);
    z0 = Math.min(z0, z - r);
    z1 = Math.max(z1, z + r);
  };
  for (const w of ways) for (let i = 0; i < w.n; i++) grow(w.x[i], w.z[i], w.hw + FAR + 1);
  for (const [b] of rooms) grow(b.x, b.z, Math.hypot(b.hw, b.hl) + FAR + 1);
  for (const p of portals) grow(p.x - p.dx * STUB, p.z - p.dz * STUB, MINE_R + FAR + 1);
  const ox = Math.floor(x0), oz = Math.floor(z0);
  const nx = Math.ceil((x1 - ox) / CELL) + 2, nz = Math.ceil((z1 - oz) / CELL) + 2;
  const sd = new Float32Array(nx * nz).fill(FAR), fl = new Float32Array(nx * nz).fill(Y);
  const stamp = (cx, cz, reach, dist, floor) => {
    for (let j = Math.max(0, Math.floor((cz - reach - oz) / CELL)); j <= Math.min(nz - 1, Math.ceil((cz + reach - oz) / CELL)); j++) for (let i = Math.max(0, Math.floor((cx - reach - ox) / CELL)); i <= Math.min(nx - 1, Math.ceil((cx + reach - ox) / CELL)); i++) {
      const x = ox + i * CELL, z = oz + j * CELL, d = dist(x, z), k = j * nx + i;
      if (d >= sd[k]) continue;
      sd[k] = d;
      fl[k] = floor(x, z);
    }
  };
  const leg = (ax, az, ya, bx, bz, yb, r) => {
    const ex = bx - ax, ez = bz - az, el2 = ex * ex + ez * ez || 1;
    const t = (x, z) => clamp(((x - ax) * ex + (z - az) * ez) / el2, 0, 1);
    stamp((ax + bx) / 2, (az + bz) / 2, Math.sqrt(el2) / 2 + r + FAR, (x, z) => Math.hypot(x - ax - ex * t(x, z), z - az - ez * t(x, z)) - r, (x, z) => ya + (yb - ya) * t(x, z));
  };
  // (the stairs first, then what they lead to: where the two meet, the nearer wall wins)
  for (const p of portals) {
    leg(p.x - p.dx * STUB, p.z - p.dz * STUB, level, p.x, p.z, level, MINE_R);
    leg(p.x, p.z, level, p.x + p.dx * FOOT, p.z + p.dz * FOOT, Y, MINE_R);
  }
  for (const w of ways) for (let i = 0; i + 1 < w.n; i++) leg(w.x[i], w.z[i], Y, w.x[i + 1], w.z[i + 1], Y, w.hw);
  for (const [b] of rooms) {
    const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0);
    stamp(b.x, b.z, Math.hypot(b.hw, b.hl) + FAR, (x, z) => {
      const qx = Math.abs(c * (x - b.x) - s * (z - b.z)) - b.hw, qz = Math.abs(s * (x - b.x) + c * (z - b.z)) - b.hl;
      return Math.hypot(Math.max(0, qx), Math.max(0, qz)) + Math.min(0, Math.max(qx, qz));
    }, () => Y);
  }
  const queries = levelQueries({ ox, oz, nx, nz, sd, fl, portals, heightAt });
  const line = (w) => ({ x: w.x, y: w.x.map((x, i) => queries.floorOf(x, w.z[i])), z: w.z, n: w.n, name: w.name, hw: w.hw });
  const lines = ways.map(line);
  return {
    style: 'station', caveAt, lowAt: null, portals, main: lines[0], galleries: lines.slice(1),
    rooms: rooms.map(([b, kind]) => ({ x: b.x, z: b.z, y: Y, r: Math.min(b.hw, b.hl), kind, dx: Math.sin(b.ry || 0), dz: Math.cos(b.ry || 0), box: { ry: 0, ...b } })),
    jx: 0, length: lines.reduce((s, l) => s + l.n, 0), grid: { ox, oz, nx, nz, cell: CELL, sd, fl },
    ...queries,
    depth: (x, z) => portals.reduce((d, p) => Math.min(d, Math.hypot(x - p.x, z - p.z)), Infinity),
    under: (x, y, z) => queries.floorFor(x, z, y) === queries.floorFor(x, z, y),
    frames: [], dens: [],
  };
}

// The houses over the ways in, the steps down, the lamps along the ways. frames: [x, y, z, sx, sy, sz, ry, rz, kind] (client/render/mine.js FRAME_TINT)
export function dressUnder({ mine, seed, kit, level, down }) {
  const { Builder, staticGrid } = kit, rng = mulberry32(seed ^ 0x2b0c5), FOOT = down / STAIR, Y = level - down;
  mine.portals.forEach((p, k) => {
    const b = new Builder(p.x, p.z, p.ry, p.y);
    b.zone = p.zone;
    const inner = MINE_R + PORTAL.LINER, L = PORTAL.LEN + 0.6;
    for (const sx of [-1, 1]) staticGrid.add(makeBox(b.wx(sx * (MINE_R + 0.15), L / 2), b.wz(sx * (MINE_R + 0.15), L / 2), p.y - 4.6, p.y + (p.cave ? 1.1 : 3.3), 0.3, L, b.ry));
    if (p.cave) {
      for (const sx of [-1, 1]) {
        for (let q = 0; q < 6; q++) b.box(sx * (inner + 0.55 + rng.range(0, 0.35)), -1.2 - (q > 3 ? 0.4 : 0), 0.2 + q * 1.6, 1.5, 2.2 + rng.range(0, 1), 1.9, 'cave_rock', { ry: rng.range(-0.3, 0.3), collide: false });
        b.box(sx * (inner + 0.4), -4.6, L / 2, 0.7, 4.7, L, 'cave_rock', { collide: false });
        b.box(sx * (inner + 1.7), -0.5, rng.range(0, 2), 1.6, rng.range(0.9, 1.6), 1.4, 'cave_rock', { ry: rng.range(0, 1.5) });
      }
      for (let q = 0; q < 4; q++) b.box(rng.range(-0.4, 0.4), 1.0 + rng.range(0, 0.3), 3.4 + q * 1.7, inner * 2 + 1.9, rng.range(0.7, 1.2), 2, 'cave_rock', { ry: rng.range(-0.12, 0.12), collide: false });
      b.roofSpan(0, L / 2 + 1, inner + 0.8, L / 2, 1.2, 0.3);
    } else {
      // a blockhouse of the old fort: brick, a concrete lintel, an iron gate thrown back
      for (const sx of [-1, 1]) {
        b.box(sx * (inner + 0.35), -4.6, L / 2, 0.7, 8, L, 'brick', { collide: false });
        b.box(sx * (inner + 0.35), -0.3, -0.05, 1, 3.7, 0.5, 'concrete', { collide: false });
        b.box(sx * (inner - 0.1), 0.05, -1.1, 0.08, 2.7, 1.8, 'jailbars', { collide: false });
      }
      b.box(0, -0.35, L + 0.2, inner * 2 + 1.4, 3.8, 0.6, 'brick');
      b.box(0, 3.4, L / 2, inner * 2 + 1.9, 0.35, L + 1, 'concrete');
      b.roofSpan(0, L / 2, inner + 0.8, L / 2 + 0.4, 3.4, 0.3);
      b.box(0, 3.75, 0, 3.2, 0.7, 0.25, 'concrete', { collide: false });
    }
    b.clear(0, 3, 10);
    b.clear(0, -5, 7);
    const f = new Builder(p.x + p.dx * FOOT, p.z + p.dz * FOOT, p.ry, Y);
    f.light(0, 1.9, 0, 'lamp');
    if (!p.cave) for (let s = 0.6; s < FOOT; s += 0.62) mine.frames.push([p.x + p.dx * s, p.y - s * STAIR - 0.17, p.z + p.dz * s, MINE_R * 2, 0.34, 0.62, p.ry, 0, 9]);
    void k;
  });
  // a lamp every so often, and something to get behind on the straights
  const lamp = new Builder(0, 0, 0, Y);
  for (const w of [mine.main, ...mine.galleries]) for (let i = 10; i < w.n - 6; i += 12) {
    lamp.light(w.x[i], 2.3, w.z[i], 'lamp');
    if (w.hw < 2.1 || i % 48 !== 10) continue;
    const dx = w.x[i + 1] - w.x[i], dz = w.z[i + 1] - w.z[i], side = i % 96 > 48 ? 1 : -1, l = Math.hypot(dx, dz) || 1;
    const b = new Builder(w.x[i + 5] + (dz / l) * side * (w.hw - 0.75), w.z[i + 5] - (dx / l) * side * (w.hw - 0.75), Math.atan2(dx, dz), Y);
    b.box(0, 0, 0, 0.9, 1.15, 1.5, ['planks', 'rust', 'olive'][i % 3]);
  }
}
