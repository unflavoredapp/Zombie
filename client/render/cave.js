// The cave (shared/cave.js, map 4), drawn: its floor (the world's own heightfield, cell for cell as heightAt has it),
// the walls round the zero line of its distance field and the roof, all pushed about by a noise into the rock and never
// out of it (what is drawn is never inside the line a body is kept to), and what the water has made: stalagmites,
// stalactites, columns, flowstone and breakdown (world.cave.forms). In pieces, so that only what is in sight is drawn.
// The rock takes no sun and no sky (mine.js material): a lamp's pool is baked into it, the rest is what a flashlight finds.
import * as THREE from 'three';
import { GRID_STEP, WATER_LEVEL } from '../../shared/constants.js';
import { FORM } from '../../shared/cave/dress.js';
import { mesh, noise3 } from './mine.js';
import { hash2 } from '../../shared/rng.js';

const PIECE = 48; // m across a piece
const ROWS = 7; // rows of a wall, floor to roof
const REACH = 1.3; // the floor and the roof run this far into the rock behind the walls
const VIEW = 130; // m: past it the dark has everything

// the edges a contour joins, by which corners are inside (as mine.js)
const SEGS = { 1: [3, 0], 2: [0, 1], 3: [3, 1], 4: [1, 2], 6: [0, 2], 7: [3, 2], 8: [2, 3], 9: [0, 2], 11: [1, 2], 12: [3, 1], 13: [0, 1], 14: [3, 0] };

/** -> THREE.Group with userData { update(eye), dispose() }, or null on any other map. A generator: it yields between pieces */
export function* caveSteps(world) {
  const cave = world.cave;
  if (!cave) return null;
  const { n: M, sd, rf } = cave;
  const half = (M - 1) / 2;
  const P = Math.ceil((M - 1) / PIECE);
  const pieces = new Map();
  const at = (x, z) => {
    const k = Math.min(P - 1, Math.max(0, Math.floor((z + half) / PIECE))) * P + Math.min(P - 1, Math.max(0, Math.floor((x + half) / PIECE)));
    let p = pieces.get(k);
    if (!p) pieces.set(k, (p = { rock: soup(), floor: soup() }));
    return p;
  };
  // limestone: buff, darker in its seams, rust where water ran, white with gypsum in places; black and slick at the river
  const stone = (to, p, shade) => {
    const a = noise3(p[0] * 0.3, p[1] * 0.75, p[2] * 0.3);
    const b = noise3(p[0] * 0.06 + 40, p[1] * 0.12, p[2] * 0.06);
    const bed = 0.88 + 0.12 * Math.sin(p[1] * 2.6 + a * 3); // (the beds of the rock, one on another)
    let k = shade * (0.62 + 0.5 * a) * bed;
    const wet = Math.max(0, Math.min(1, (WATER_LEVEL + 1.6 - p[1]) / 1.8));
    k *= 1 - 0.45 * wet;
    const rust = Math.max(0, b - 0.55) * 1.6;
    to.pos.push(p[0], p[1], p[2]);
    to.col.push(k * 1.06, k * (0.94 - rust * 0.3), k * (0.78 - rust * 0.45 + wet * 0.12));
    to.sky.push(0.6); // (how much of Environment's trace of light it takes: there is no sun or sky in that down here)
  };
  const tri = (to, a, b, c, shade) => {
    stone(to, a, shade);
    stone(to, b, shade);
    stone(to, c, shade);
  };
  const roofY = (x, z, i, j) => rf[j * M + i] + 0.1 + 1.1 * noise3(x * 0.42, 5.3, z * 0.42) * (cave.low[j * M + i] ? 0.06 : Math.min(1, Math.max(0.15, (rf[j * M + i] - WATER_LEVEL) / 3)));

  // ---- the floor, in the cells of the heightfield (two triangles, split as heightSampler splits them)
  const H = world.heights;
  const N = world.gridN;
  for (let j = 0; j < N - 1; j++) {
    for (let i = 0; i < N - 1; i++) {
      const x = -half + i * GRID_STEP;
      const z = -half + j * GRID_STEP;
      let s = Infinity;
      for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) s = Math.min(s, sd[Math.min(M - 1, j * 2 + a) * M + Math.min(M - 1, i * 2 + b)]);
      if (s >= REACH) continue;
      const k = j * N + i;
      const p = at(x + 1, z + 1).floor;
      const a = [x, H[k], z];
      const b = [x + GRID_STEP, H[k + 1], z];
      const c = [x, H[k + N], z + GRID_STEP];
      const d = [x + GRID_STEP, H[k + N + 1], z + GRID_STEP];
      tri(p, a, c, b, 0.95);
      tri(p, b, c, d, 0.95);
    }
    if (j % 60 === 59) yield;
  }

  // ---- the roof and the walls, on the field's own metre
  const column = (q) => {
    let gx = cave.sdf(q[0] + 0.4, q[1]) - cave.sdf(q[0] - 0.4, q[1]);
    let gz = cave.sdf(q[0], q[1] + 0.4) - cave.sdf(q[0], q[1] - 0.4);
    const l = Math.hypot(gx, gz) || 1;
    gx /= l;
    gz /= l;
    const y0 = world.heightAt(q[0], q[1]) - 0.7;
    // (up past the roof wherever it rises behind the wall: rf in the rock is the highest there is round it)
    let y1 = 0;
    const i0 = Math.floor(q[0] + half);
    const j0 = Math.floor(q[1] + half);
    for (let a = -1; a <= 2; a++) for (let b = -1; b <= 2; b++) y1 = Math.max(y1, rf[Math.min(M - 1, Math.max(0, j0 + a)) * M + Math.min(M - 1, Math.max(0, i0 + b))]);
    y1 = Math.min(y1, cave.roofAt(q[0], q[1]) + 12) + 1.3;
    const out = [];
    for (let r = 0; r <= ROWS; r++) {
      const y = y0 + ((y1 - y0) * r) / ROWS;
      const ledge = 0.35 * Math.max(0, Math.sin(y * 1.9 + noise3(q[0] * 0.2, 1, q[1] * 0.2) * 4));
      const o = 0.04 + 0.95 * noise3(q[0] * 0.45, y * 0.6, q[1] * 0.45) * (0.5 + ledge);
      out.push([q[0] + gx * o, y, q[1] + gz * o]);
    }
    return out;
  };
  for (let j = 0; j < M - 1; j++) {
    for (let i = 0; i < M - 1; i++) {
      const k = j * M + i;
      const s00 = sd[k];
      const s10 = sd[k + 1];
      const s01 = sd[k + M];
      const s11 = sd[k + M + 1];
      if (Math.min(s00, s10, s01, s11) >= REACH) continue;
      const x0 = i - half;
      const z0 = j - half;
      const p = at(x0 + 0.5, z0 + 0.5).rock;
      const a = [x0, roofY(x0, z0, i, j), z0];
      const b = [x0 + 1, roofY(x0 + 1, z0, i + 1, j), z0];
      const c = [x0, roofY(x0, z0 + 1, i, j + 1), z0 + 1];
      const d = [x0 + 1, roofY(x0 + 1, z0 + 1, i + 1, j + 1), z0 + 1];
      tri(p, a, b, c, 0.8);
      tri(p, b, d, c, 0.8);
      const code = (s00 < 0 ? 1 : 0) | (s10 < 0 ? 2 : 0) | (s11 < 0 ? 4 : 0) | (s01 < 0 ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const cross = (e) => {
        if (e === 0) return [x0 + s00 / (s00 - s10), z0];
        if (e === 1) return [x0 + 1, z0 + s10 / (s10 - s11)];
        if (e === 2) return [x0 + s01 / (s01 - s11), z0 + 1];
        return [x0, z0 + s00 / (s00 - s01)];
      };
      const mid = s00 + s10 + s01 + s11 < 0;
      const segs = code === 5 ? (mid ? [[0, 1], [2, 3]] : [[3, 0], [1, 2]]) : code === 10 ? (mid ? [[3, 0], [1, 2]] : [[0, 1], [2, 3]]) : [SEGS[code]];
      for (const [ea, eb] of segs) {
        const A = cross(ea);
        const B = cross(eb);
        const ex = B[0] - A[0];
        const ez = B[1] - A[1];
        const mx = (A[0] + B[0]) / 2;
        const mz = (A[1] + B[1]) / 2;
        const inward = cave.sdf(mx - ez * 0.5, mz + ex * 0.5) < cave.sdf(mx + ez * 0.5, mz - ex * 0.5);
        const ca = column(inward ? A : B);
        const cb = column(inward ? B : A);
        for (let r = 0; r < ROWS; r++) {
          tri(p, ca[r], cb[r], cb[r + 1], 1);
          tri(p, ca[r], cb[r + 1], ca[r + 1], 1);
        }
      }
    }
    if (j % 60 === 59) yield;
  }

  // ---- what the water left
  for (const [x, y, z, r, h, kind, seed] of cave.forms) {
    const p = at(x, z).rock;
    const sides = kind === FORM.BOULDER ? 7 : r < 0.3 ? 6 : 8;
    const rows = profile(kind, h, r, seed);
    const rings = rows.map(([yy, rr], q) => {
      const ring = [];
      for (let s = 0; s < sides; s++) {
        const a = ((s + (kind === FORM.BOULDER ? 0 : q * 0.3)) / sides) * 6.2832 + seed;
        const w = kind === FORM.BOULDER ? 0.72 + 0.28 * hash2(seed + s * 7, q * 13 + 1) : 0.84 + 0.16 * hash2(seed + s * 3, q * 5);
        ring.push([x + Math.cos(a) * rr * w, y + yy, z + Math.sin(a) * rr * w]);
      }
      return ring;
    });
    const shade = kind === FORM.BOULDER ? 0.95 : 1.25; // (flowstone is paler than the rock it grew on)
    for (let q = 0; q < rings.length - 1; q++) for (let s = 0; s < sides; s++) {
      const t = (s + 1) % sides;
      tri(p, rings[q][s], rings[q + 1][s], rings[q + 1][t], shade);
      tri(p, rings[q][s], rings[q + 1][t], rings[q][t], shade);
    }
    for (const [ring, up] of [[rings[rings.length - 1], true], [rings[0], false]]) {
      for (let s = 1; s < sides - 1; s++) up ? tri(p, ring[0], ring[s + 1], ring[s], shade) : tri(p, ring[0], ring[s], ring[s + 1], shade);
    }
  }
  yield;

  let lamps = null;
  for (const l of world.lights || []) {
    if (l.kind !== 'lamp') continue;
    lamps ||= new Map();
    const key = Math.floor(l.x / 8) * 65536 + Math.floor(l.z / 8);
    if (!lamps.has(key)) lamps.set(key, []);
    lamps.get(key).push([l.x, l.y, l.z]);
  }
  const group = new THREE.Group();
  group.name = 'cave';
  group.matrixAutoUpdate = false;
  const mats = {};
  for (const p of pieces.values()) {
    for (const [name, tex] of [['rock', 'concrete'], ['floor', 'ground_dirt']]) {
      if (!p[name].pos.length) continue;
      const m = mesh(name, p[name], tex, lamps);
      // (one material for all the pieces of a kind)
      if (mats[name]) m.material.dispose();
      m.material = mats[name] ||= m.material;
      m.name = `cave-${name}`;
      group.add(m);
    }
    yield;
  }
  group.userData = {
    setShadows() {},
    update(eye, dist = VIEW) {
      const D = Math.min(dist, VIEW);
      for (const m of group.children) {
        const s = m.geometry.boundingSphere;
        m.visible = Math.hypot(s.center.x - eye.x, s.center.y - eye.y, s.center.z - eye.z) < s.radius + D;
      }
    },
    dispose() {
      for (const m of group.children) m.geometry.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
  };
  return group;
}

const soup = () => ({ pos: [], col: [], sky: [] });

// a form's outline, bottom to top: [height, radius] rows
function profile(kind, h, r, seed) {
  if (kind === FORM.MITE) return [[-0.5, r * 1.25], [0.05, r * 1.05], [h * 0.2, r * 0.72], [h * 0.5, r * 0.5], [h * 0.8, r * 0.33], [h, r * 0.1]];
  if (kind === FORM.TITE) return [[-h, 0.015], [-h * 0.7, r * 0.22], [-h * 0.35, r * 0.48], [-h * 0.08, r * 0.85], [1.4, r * 1.3]];
  if (kind === FORM.COLUMN) return [[-0.5, r * 1.4], [0.1, r * 1.2], [h * 0.12, r * 0.85], [h * 0.35, r * 0.66], [h * 0.62, r * 0.62], [h * 0.86, r * 0.85], [h, r * 1.2], [h + 1.4, r * 1.5]];
  if (kind === FORM.FLOW) return [[-0.5, r * 1.15], [h * 0.1, r], [h * 0.3, r * 0.94], [h * 0.34, r * 0.8], [h * 0.6, r * 0.74], [h * 0.64, r * 0.58], [h * 0.9, r * 0.5], [h, r * 0.24]];
  const t = 0.55 + 0.35 * hash2(seed, 3); // a boulder: broad in the middle, broken off flat
  return [[-0.6, r * 0.85], [h * 0.12, r], [h * 0.5, r * (0.85 + 0.15 * t)], [h * 0.84, r * 0.74 * t + r * 0.12], [h, r * 0.42 * t]];
}

/** Nothing grows down there: what stands where a map's Foliage does. */
export const noFoliage = () => ({
  update() {}, dispose() {}, setQuality() {}, fell() {}, regrow() {}, breakTree: () => null,
  trees: { meshes: [], castDist: 0 }, bushes: { meshes: [], castDist: 0 }, rocks: { meshes: [], castDist: 0 },
  falling: { warmViews: () => [] },
});
