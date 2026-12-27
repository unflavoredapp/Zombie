// The cave's shape, baked: how far any point is from the rock (sd: negative in the open), the floor and the roof, a
// metre apart, and what is asked of them. The floor is the world's heightfield too (cave.js), so everything that
// stands, walks and is built stands on it as it does on the ground anywhere; what is only the cave's - its walls, its
// roof, the water under it - is world.cave: confine (a wall), roofAt, solidAt (for rays), submerged.
import { WATER_LEVEL, GRID_STEP } from '../constants.js';
import { createNoise2D, fbm, clamp, lerp, smoothstep } from '../rng.js';
import { heightSampler } from '../heightfield.js';
import { ROOMS, WAYS, WELLS, LEDGE, PIT, SIZE, HALF, N } from './layout.js';

const M = SIZE + 1; // the baked fields' points a side, a metre apart
const FAR = 6; // how far into the rock sd is kept
const PAD = 0.1;
const STAND = 1.85;
const CRAWL_ROOF = 1.36; // over the floor of a crawl: nobody stands up in one (lowAt)
const ROCK_UP = 26; // the heightfield in the rock stands this far over the floor beside it: nothing is stood on there

export function shapeCave({ seed }) {
  const n1 = createNoise2D(seed + 911);
  const n2 = createNoise2D(seed + 912);
  const sd = new Float32Array(M * M).fill(FAR);
  const fl = new Float32Array(M * M);
  const rf = new Float32Array(M * M);
  const best = new Float32Array(M * M).fill(1e9); // (what the floor and the roof were taken from: see stamp)
  // dist(x, z) -> metres to the wall; the nearest thing's floor and roof are what a point has, blended where two meet
  const stamp = (x0, x1, z0, z1, at) => {
    for (let j = Math.max(1, Math.floor(z0 + HALF)); j <= Math.min(M - 2, Math.ceil(z1 + HALF)); j++) {
      for (let i = Math.max(1, Math.floor(x0 + HALF)); i <= Math.min(M - 2, Math.ceil(x1 + HALF)); i++) {
        const x = i - HALF;
        const z = j - HALF;
        const r = at(x, z);
        if (!r) continue;
        const [d, y, h, wild] = r;
        // the walls are not ruled: they wander by a metre or so (less where it is tight)
        const w = d + (fbm(n1, x / 9, z / 9, 2) * 1.5 + n2(x / 3.1, z / 3.1) * 0.35) * wild;
        const k = j * M + i;
        if (w < sd[k]) sd[k] = w;
        if (d < best[k]) {
          best[k] = d;
          fl[k] = y;
          rf[k] = y + h;
        }
      }
    }
  };
  for (const w of WAYS) {
    for (let s = 0; s + 1 < w.pts.length; s++) {
      const [ax, az, ay, aw, ah] = w.pts[s];
      const [bx, bz, by, bw, bh] = w.pts[s + 1];
      const ex = bx - ax;
      const ez = bz - az;
      const el2 = ex * ex + ez * ez;
      const R = Math.max(aw, bw) + FAR + 2;
      stamp(Math.min(ax, bx) - R, Math.max(ax, bx) + R, Math.min(az, bz) - R, Math.max(az, bz) + R, (x, z) => {
        const t = clamp(((x - ax) * ex + (z - az) * ez) / el2, 0, 1);
        const hw = lerp(aw, bw, t);
        const d = Math.hypot(x - ax - ex * t, z - az - ez * t) - hw;
        return d > FAR + 1 ? null : [d, lerp(ay, by, t), lerp(ah, bh, t), Math.min(1, (hw - 1) / 4)];
      });
    }
  }
  for (const r of ROOMS) stamp(r.x - r.r - FAR - 2, r.x + r.r + FAR + 2, r.z - r.r - FAR - 2, r.z + r.r + FAR + 2, (x, z) => [Math.hypot(x - r.x, z - r.z) - r.r, r.y, r.h, 1]);
  // where a passage comes into a room, or meets another, the floor and the roof run into each other
  const open = (k) => sd[k] < 3;
  for (const f of [fl, rf]) for (let pass = 0; pass < 14; pass++) {
    const q = f.slice();
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) {
      const k = j * M + i;
      if (!open(k)) continue;
      let s = q[k] * 2;
      let n = 2;
      for (const o of [k - 1, k + 1, k - M, k + M]) if (open(o)) {
        s += q[o];
        n++;
      }
      f[k] = s / n;
    }
  }
  // the pit, cut after: its walls are sheer
  const turn = (a) => (((a - PIT.gap) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); // from the middle of the gap, round
  for (let j = Math.floor(PIT.z - PIT.r - 7 + HALF); j <= PIT.z + PIT.r + 7 + HALF; j++) {
    for (let i = Math.floor(PIT.x - PIT.r - 7 + HALF); i <= PIT.x + PIT.r + 7 + HALF; i++) {
      const x = i - HALF - PIT.x;
      const z = j - HALF - PIT.z;
      const k = j * M + i;
      const r = Math.hypot(x, z);
      const a = turn(Math.atan2(z, x));
      const inGap = a < PIT.half || a > Math.PI * 2 - PIT.half;
      // (how far round from the edge of the gap, in metres: there the ledges end against the rock)
      const edge = Math.abs(inGap ? PIT.half - Math.min(a, Math.PI * 2 - a) : Math.min(a, Math.PI * 2 - a) - PIT.half) * r;
      const inner = PIT.ramp - 2.5;
      const d = inGap ? Math.min(edge, r - inner) : Math.max(r - PIT.r + n1((x + 90) / 7, z / 7) * 0.8, r > inner ? -edge : -99);
      if (r < PIT.r + 4) {
        {
          sd[k] = Math.min(sd[k], d);
          rf[k] = PIT.y + PIT.h * (1 - 0.4 * (r / PIT.r) ** 2);
        }
        if (r < PIT.pool || inGap) fl[k] = r < PIT.pool || sd[k] < 3 ? -9 : fl[k];
        else if (r < PIT.ramp) fl[k] = lerp(PIT.y, -5, clamp((a - PIT.half - 0.12) / (Math.PI * 2 - PIT.half * 2 - 0.3), 0, 1));
        else if (r < PIT.r + 1 || fl[k] === 0) fl[k] = PIT.y;
      }
    }
  }
  // the shafts, cut the same way: sheer from the ledge to the bottom
  const inWell = new Uint8Array(M * M);
  for (const w of WELLS) {
    const R = w.r + 7;
    for (let j = Math.floor(w.z - R + HALF); j <= w.z + R + HALF; j++) for (let i = Math.floor(w.x - R + HALF); i <= w.x + R + HALF; i++) {
      const x = i - HALF - w.x;
      const z = j - HALF - w.z;
      const k = j * M + i;
      const r = Math.hypot(x, z);
      const a = Math.abs(((Math.atan2(z, x) - w.dir + Math.PI * 5) % (Math.PI * 2)) - Math.PI);
      const ledge = a < w.half && r > w.r - LEDGE;
      if (r < w.r + 1.5) {
        sd[k] = Math.min(sd[k], r - w.r + n1((x + 60) / 6, z / 6) * 0.6);
        // (over the mouth of a way in or out the roof is the way's own from the wall on)
        if (r < w.r) rf[k] = w.top + w.h * (1 - 0.45 * (r / w.r) ** 2);
        fl[k] = ledge ? w.top : r < w.r || !fl[k] ? w.floor : fl[k];
        if (r < w.r) inWell[k] = 1;
      }
    }
  }
  // a floor is not swept: breakdown, silt, the ledges of old water
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const k = j * M + i;
    if (!open(k) || inWell[k]) continue;
    const x = i - HALF;
    const z = j - HALF;
    const wide = clamp((-sd[k] - 1.5) / 6, 0, 1);
    if (Math.hypot(x - PIT.x, z - PIT.z) > PIT.r + 2) fl[k] += fbm(n2, x / 13, z / 13, 3) * 0.55 * wide + smoothstep(2.4, 0.2, -sd[k]) * 0.35 * Math.min(1, wide + 0.3);
    // the roof comes down to the walls, but never on to anybody's head where there is not water to it
    const h = rf[k] - fl[k];
    if (fl[k] < WATER_LEVEL - 0.4 && rf[k] > WATER_LEVEL) rf[k] = Math.max(WATER_LEVEL + 1.3, rf[k] - (1 - smoothstep(0, 4, -sd[k])) * (rf[k] - WATER_LEVEL) * 0.45); // (over a river: air to the walls)
    else if (rf[k] > WATER_LEVEL) rf[k] = fl[k] + Math.max(Math.min(h, 2.6), h * (0.5 + 0.5 * smoothstep(0, Math.max(2, h * 0.45), -sd[k])) + fbm(n1, x / 6, z / 6, 2) * Math.min(1.2, h * 0.1));
    else rf[k] += n1(x / 5, z / 5) * 0.25;
  }

  // the crawls: once a passage is down to a body's width and a half, its roof is down to a body's back
  const low = new Uint8Array(M * M);
  for (const w of WAYS) if (w.crawl) for (let s = 0; s + 1 < w.pts.length; s++) {
    const [ax, az, , aw] = w.pts[s];
    const [bx, bz, , bw] = w.pts[s + 1];
    if (Math.min(aw, bw) > 1.6) continue;
    const ex = bx - ax;
    const ez = bz - az;
    const el2 = ex * ex + ez * ez;
    for (let j = Math.floor(Math.min(az, bz) - 5 + HALF); j <= Math.max(az, bz) + 5 + HALF; j++) for (let i = Math.floor(Math.min(ax, bx) - 5 + HALF); i <= Math.max(ax, bx) + 5 + HALF; i++) {
      const x = i - HALF;
      const z = j - HALF;
      const k = j * M + i;
      const t = clamp(((x - ax) * ex + (z - az) * ez) / el2, 0, 1);
      const hw = lerp(aw, bw, t);
      if (hw > 1.75 || inWell[k] || Math.hypot(x - ax - ex * t, z - az - ez * t) > hw + 2.4) continue;
      rf[k] = fl[k] + CRAWL_ROOF + (hw > 1.5 ? (hw - 1.5) * 3 : 0);
      low[k] = 1;
    }
  }

  const heights = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = Math.min(M - 1, j * GRID_STEP) * M + Math.min(M - 1, i * GRID_STEP);
    heights[j * N + i] = sd[k] < 3 ? fl[k] : 60; // (settled below)
  }
  for (let k = 0; k < N * N; k++) if (heights[k] === 60) heights[k] = 34 + ROCK_UP;
  const heightAt = heightSampler(heights, N, HALF);

  const read = (f, x, z, out) => {
    const fx = x + HALF;
    const fz = z + HALF;
    if (!(fx >= 0 && fz >= 0 && fx < M - 1 && fz < M - 1)) return out;
    const i = fx | 0;
    const j = fz | 0;
    const u = fx - i;
    const v = fz - j;
    const k = j * M + i;
    const a = f[k] + (f[k + 1] - f[k]) * u;
    const b = f[k + M] + (f[k + M + 1] - f[k + M]) * u;
    return a + (b - a) * v;
  };
  const sdf = (x, z) => read(sd, x, z, FAR);
  const roofAt = (x, z) => read(rf, x, z, 0);
  const confine = (pos, r) => {
    let d = sdf(pos.x, pos.z);
    const lim = -(Math.min(r, 0.62) + PAD);
    if (d <= lim) return false;
    for (let it = 0; it < 6 && d > lim + 1e-3; it++) {
      const gx = sdf(pos.x + 0.6, pos.z) - sdf(pos.x - 0.6, pos.z);
      const gz = sdf(pos.x, pos.z + 0.6) - sdf(pos.x, pos.z - 0.6);
      const gl = Math.hypot(gx, gz);
      if (gl < 1e-6) break;
      pos.x -= (gx / gl) * (d - lim);
      pos.z -= (gz / gl) * (d - lim);
      d = sdf(pos.x, pos.z);
    }
    return true;
  };
  // sheer: a step nobody takes on foot (the edge of the pit)
  const sheer = (x, z) => Math.max(Math.abs(heightAt(x + 0.7, z) - heightAt(x - 0.7, z)), Math.abs(heightAt(x, z + 0.7) - heightAt(x, z - 0.7))) > 1.9;
  return {
    lowAt: (x, z) => sdf(x, z) < 0 && roofAt(x, z) - heightAt(x, z) < STAND,
    n: M, sd, fl, rf, low, heights, heightAt, sdf, roofAt, confine, sheer,
    solidAt: (x, y, z) => sdf(x, z) >= 0 || y > roofAt(x, z),
    // where the water reaches the roof, or near enough that nobody gets a breath
    sumpAt: (x, z) => sdf(x, z) < 0.5 && heightAt(x, z) < WATER_LEVEL - 1 && roofAt(x, z) < WATER_LEVEL + 0.35,
  };
}
