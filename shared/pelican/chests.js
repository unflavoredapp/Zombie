// Where Pelican Rock's chests stand (world.chests): one by every spot a place has for loot, its back to the nearest wall when there is one, room to
// kneel before it, clear of doors, ladders, lifts and stairs. Worked out alike at both ends, so that only which of them are open is ever sent.
import { COL, makeBox, groundAt } from '../collision.js';
import { STEP_HEIGHT } from '../constants.js';

export const CHEST = { w: 1.04, d: 0.62, h: 0.66, reach: 2.4 };

const inBox = (c, x, z, r) => (c.hx === undefined ? Math.hypot(c.x - x, c.z - z) < c.r + r : Math.abs((x - c.x) * c.c - (z - c.z) * c.s) < c.hx + r && Math.abs((x - c.x) * c.s + (z - c.z) * c.c) < c.hz + r);
const LID = 1.16, GAP = 0.2; // m: how high the lid goes, and how far off the wall its back stands for it to
const DOWN = 1.35; // m: how far a wall may be from the spot for the chest to be pushed up to it

export function placeChests(world) {
  const { staticGrid: grid, mine } = world, out = [], q = [], near = new Map();
  const key = (x, z) => Math.floor(x / 4) * 4096 + Math.floor(z / 4);
  const taken = (x, z, y) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of near.get(key(x + i * 4, z + j * 4)) || []) if (Math.hypot(c.x - x, c.z - z) < 1.9 && Math.abs(c.y - y) < 1.5) return true;
    return false;
  };
  const off = [...world.openings.map((o) => [o.x, o.y, o.z, 1.15 + o.w / 2]), ...world.ladders.flatMap((d) => [[d.stand.x, d.top, d.stand.z, 1.5], [d.foot.x, d.bottom, d.foot.z, 1.6]]),
    ...world.front.lifts.flatMap((l) => (l.stops || [l.low, l.top]).map((y) => [l.x - (l.d?.[0] || 0) * -1.4, y, l.z - (l.d?.[1] || 0) * -1.4, 2.3])), ...world.stations.map((s) => [s.x, s.y, s.z, 2.6]), ...world.rides.map((r) => [r.x, world.heightAt(r.x, r.z), r.z, 3])];
  const offs = new Map();
  for (const o of off) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const k = key(o[0] + i * 4, o[2] + j * 4);
    (offs.get(k) || offs.set(k, []).get(k)).push(o);
  }
  const barred = (x, y, z) => (offs.get(key(x, z)) || []).some((o) => Math.abs(o[1] - y) < 2 && Math.hypot(o[0] - x, o[2] - z) < o[3]);
  const deep = (x, y, z) => mine.under(x, y + 0.3, z);
  const floor = (x, y, z) => groundAt(world, x, z, y + 0.1 - STEP_HEIGHT, 0.02);
  const body = (x, y, z, r) => !grid.query(x, z, r, q).some((c) => c.y1 > y + 0.42 && c.y0 < y + 1.7 && inBox(c, x, z, r));
  // does it stand well there? fx, fz: the way its front looks
  const fits = (x, y, z, fx, fz) => {
    const dark = deep(x, y, z), rx = -fz, rz = fx;
    for (const [a, c] of [[0, 0], [-0.5, -0.29], [0.5, -0.29], [-0.5, 0.29], [0.5, 0.29]]) {
      const px = x + rx * a + fx * c, pz = z + rz * a + fz * c;
      if (Math.abs(floor(px, y, pz) - y) > 0.07 || deep(px, y, pz) !== dark || (dark && mine.sdf(px, pz) > -0.12)) return false;
    }
    const hits = grid.query(x, z, 0.8, q).filter((c) => c.y1 > y + 0.07 && c.y0 < y + LID); // (the lid's way up as well: nothing over it, and room behind it to lean back)
    if (hits.length) for (let a = -0.46; a < 0.47; a += 0.23) for (const c of [-0.42, -0.24, 0, 0.24]) if (hits.some((h) => inBox(h, x + rx * a + fx * c, z + rz * a + fz * c, 0.06))) return false;
    for (const d of [0.95, 1.35]) {
      const px = x + fx * d, pz = z + fz * d, g = floor(px, y, pz);
      if (Math.abs(g - y) > 0.4 || !body(px, y, pz, 0.32) || (dark && mine.sdf(px, pz) > -0.45)) return false;
    }
    return !barred(x, y, z) && !taken(x, z, y);
  };
  const put = (x, y, z, fx, fz) => {
    const o = { i: out.length, x, y, z, ry: Math.atan2(-fx, -fz) };
    out.push(o);
    (near.get(key(x, z)) || near.set(key(x, z), []).get(key(x, z))).push(o);
    return true;
  };
  // up to a wall by (x, z): the face of it that looks this way
  const backed = (x, y, z) => {
    for (const c of grid.query(x, z, DOWN, []).filter((o) => o.hx !== undefined && !(o.flags & COL.NOBULLET) && o.y1 > y + 0.75 && o.y0 < y + 0.25 && Math.max(o.hx, o.hz) > 0.7)) {
      const u = (x - c.x) * c.c - (z - c.z) * c.s, v = (x - c.x) * c.s + (z - c.z) * c.c;
      for (const [d, along, half, nx, nz] of [[Math.abs(v) - c.hz, u, c.hx, Math.sign(v) * c.s, Math.sign(v) * c.c], [Math.abs(u) - c.hx, v, c.hz, Math.sign(u) * c.c, -Math.sign(u) * c.s]]) {
        if (d < 0 || d > DOWN || half < 0.6 || Math.abs(along) > half - 0.5) continue;
        const k = d - CHEST.d / 2 - GAP, px = x - nx * k, pz = z - nz * k;
        if (fits(px, y, pz, nx, nz)) return put(px, y, pz, nx, nz);
      }
    }
    return false;
  };
  const RING = [[0, 0]];
  for (const r of [0.8, 1.6, 2.4, 3.2]) for (let k = 0; k < 8; k++) RING.push([Math.sin(k * 0.7854 + r) * r, Math.cos(k * 0.7854 + r) * r]);
  for (const s of world.lootSpawns) {
    const at = [], y0 = floor(s.x, s.y, s.z);
    for (const [dx, dz] of RING) {
      const x = s.x + dx, z = s.z + dz, y = floor(x, y0, z);
      if (Math.abs(y - y0) < 0.12 && deep(x, y, z) === deep(s.x, y0, s.z)) at.push([x, y, z]);
    }
    if (at.some((p) => backed(...p))) continue;
    // (nothing to stand it against: on its own, looking wherever there is room before it)
    const turn = Math.abs(Math.sin(s.x * 12.9 + s.z * 78.2)) * 6.283;
    at.some(([x, y, z]) => [0, 1, 2, 3, 4, 5].some((k) => fits(x, y, z, Math.sin(turn + k * 1.047), Math.cos(turn + k * 1.047)) && put(x, y, z, Math.sin(turn + k * 1.047), Math.cos(turn + k * 1.047))));
  }
  for (const o of out) grid.add(makeBox(o.x, o.z, o.y - 0.02, o.y + CHEST.h, CHEST.w, CHEST.d, o.ry, COL.STATIC, 'olive'));
  return out;
}
