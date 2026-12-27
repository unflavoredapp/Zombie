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
const ROWS = 11; // rows of a wall, floor to roof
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
  const near = [];
  for (const r of cave.rooms) if (HUES[r.name]) near.push([r.x, r.z, r.r, HUES[r.name]]);
  for (const w of cave.wells) if (HUES[w.name]) near.push([w.x, w.z, w.r, HUES[w.name]]);
  const PLAIN = [1, 1, 1];
  const hueAt = (x, z) => {
    for (const [rx, rz, r, h] of near) {
      const d = Math.hypot(x - rx, z - rz) - r;
      if (d < 0) return h;
      if (d < 9) return h.map((v) => 1 + (v - 1) * (1 - d / 9));
    }
    return PLAIN;
  };
  // limestone: buff, darker in its seams, rust where water ran, white with gypsum in places; black and slick at the river
  const stone = (to, p, shade) => {
    const a = noise3(p[0] * 0.3, p[1] * 0.75, p[2] * 0.3);
    const b = noise3(p[0] * 0.06 + 40, p[1] * 0.12, p[2] * 0.06);
    const bed = 0.88 + 0.12 * Math.sin(p[1] * 2.6 + a * 3); // (the beds of the rock, one on another)
    let k = shade * (0.62 + 0.5 * a) * bed;
    // (every great room has a colour of its own: hueAt)
    const hue = hueAt(p[0], p[2]);
    const wet = Math.max(0, Math.min(1, (WATER_LEVEL + 1.6 - p[1]) / 1.8));
    k *= 1 - 0.45 * wet;
    const rust = Math.max(0, b - 0.55) * 1.6;
    to.pos.push(p[0], p[1], p[2]);
    to.col.push(k * 1.06 * hue[0], k * (0.94 - rust * 0.3) * hue[1], k * (0.78 - rust * 0.45 + wet * 0.12) * hue[2]);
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
      const fine = 0.3 * noise3(q[0] * 1.3, y * 1.5, q[1] * 1.3);
      const o = 0.04 + (1.15 * noise3(q[0] * 0.45, y * 0.6, q[1] * 0.45) + fine) * (0.5 + ledge) * (cave.lowAt(q[0], q[1]) ? 0.4 : 1);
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

  const glow = soup();
  const lights = glows(cave, world, glow);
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
  if (glow.pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(glow.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(glow.col, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2000);
    mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const m = new THREE.Mesh(geo, mats.glow);
    m.name = 'cave-glow';
    group.add(m);
  }
  group.userData = {
    lights, // (what glows, for the light pool: Game.buildWorld)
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

// the colour the rock takes in the rooms that have one
const HUES = {
  star: [0.5, 0.52, 0.6], snowball: [1.35, 1.42, 1.62], grotto: [0.8, 1.02, 1.3], crystal: [1.12, 0.82, 1.3], hades: [1.02, 0.7, 1.05],
  niagara: [1.5, 1.12, 0.78], gorin: [1.12, 1.0, 0.9], maelstrom: [0.72, 1.0, 0.96], roaring: [0.78, 0.96, 1.06], chief: [1.18, 0.98, 0.84], wright: [1.1, 1.04, 0.9],
};

// What glows with nobody's light on it: crystals standing in the rooms that have them, the gypsum stars on the black roof of
// the Star Chamber, and, from the pits down, caps of pale fungus along the foot of the walls. Drawn into `to`; -> the ones that light
// the rock round them: [{ x, y, z, color, intensity }]
function glows(cave, world, to) {
  const lights = [];
  const spike = (x, y, z, dx, dy, dz, r, c) => {
    const l = Math.hypot(dx, dy, dz);
    const ux = Math.abs(dy / l) > 0.9 ? 1 : 0;
    // (two directions square to it)
    let [ax, ay, az] = [dy * 0 - dz * (1 - ux), dz * ux - dx * 0, dx * (1 - ux) - dy * ux];
    const al = Math.hypot(ax, ay, az) || 1;
    [ax, ay, az] = [(ax / al) * r, (ay / al) * r, (az / al) * r];
    const [bx, by, bz] = [(dy * az - dz * ay) / l, (dz * ax - dx * az) / l, (dx * ay - dy * ax) / l];
    for (let k = 0; k < 5; k++) {
      const [s0, c0, s1, c1] = [Math.sin(k * 1.2566), Math.cos(k * 1.2566), Math.sin((k + 1) * 1.2566), Math.cos((k + 1) * 1.2566)];
      const p0 = [x + ax * c0 + bx * s0, y + ay * c0 + by * s0, z + az * c0 + bz * s0];
      const p1 = [x + ax * c1 + bx * s1, y + ay * c1 + by * s1, z + az * c1 + bz * s1];
      const f = 0.55 + 0.45 * ((k * 2) % 5) / 4; // (its faces, each a little brighter or darker)
      const tip = [x + dx, y + dy, z + dz];
      const m = [0.72, 0.72];
      const q0 = p0.map((v, i) => v + [dx, dy, dz][i] * m[0]);
      const q1 = p1.map((v, i) => v + [dx, dy, dz][i] * m[1]);
      for (const [p, w] of [[p0, 0.35], [q1, 1], [p1, 0.35], [p0, 0.35], [q0, 1], [q1, 1], [q0, 1], [tip, 1.5], [q1, 1]]) {
        to.pos.push(...p);
        to.col.push(c[0] * f * w, c[1] * f * w, c[2] * f * w);
      }
    }
  };
  const CRYSTAL = { crystal: [[0.72, 0.22, 1.0], 0xb060ff, 34], grotto: [[0.14, 0.6, 1.0], 0x50b0ff, 24], snowball: [[0.8, 0.9, 1.0], 0xd8ecff, 18], hades: [[0.9, 0.14, 0.5], 0xff5090, 20], maelstrom: [[0.08, 0.72, 0.62], 0x40e0c0, 26] };
  for (const r of cave.rooms) {
    const C = CRYSTAL[r.name];
    if (C) for (let k = 0; k < C[2]; k++) {
      const a = (k / C[2]) * 6.283 + hash2(k, r.r) * 0.2;
      // (at the foot of the wall: in from it till there is floor)
      let d = r.r + 3;
      while (d > 2 && cave.sdf(r.x + Math.cos(a) * d, r.z + Math.sin(a) * d) > -0.55) d -= 0.4;
      const x = r.x + Math.cos(a) * d;
      const z = r.z + Math.sin(a) * d;
      const y = world.heightAt(x, z);
      if (y < WATER_LEVEL) continue;
      for (let n = 0; n < 4; n++) {
        const l = 0.45 + 2.1 * hash2(k * 7 + n, 5) ** 2;
        const b = hash2(k, n * 3) * 6.283;
        const lean = 0.15 + 0.5 * hash2(n, k + 9);
        spike(x + Math.cos(b) * 0.16, y - 0.1, z + Math.sin(b) * 0.16, Math.cos(b) * l * lean - Math.cos(a) * l * 0.25, l, Math.sin(b) * l * lean - Math.sin(a) * l * 0.25, 0.05 + l * 0.075, C[0]);
      }
      if (k % 4 === 0) lights.push({ x, y: y + 0.2, z, color: C[1], intensity: 1.5 });
    }
    if (r.name === 'star') for (let k = 0; k < 420; k++) {
      const a = hash2(k, 1) * 6.283;
      const d = Math.sqrt(hash2(k, 2)) * (r.r + 1);
      const x = r.x + Math.cos(a) * d;
      const z = r.z + Math.sin(a) * d;
      if (cave.sdf(x, z) > -0.4) continue;
      const y = cave.roofAt(x, z) + 0.02;
      const s = 0.02 + 0.05 * hash2(k, 3) ** 3;
      const w = 0.35 + 0.65 * hash2(k, 4);
      for (const q of [[-s, 0], [s, 0], [0, s], [s, 0], [-s, 0], [0, -s]]) {
        to.pos.push(x + q[0], y, z + q[1]);
        to.col.push(0.8 * w, 0.88 * w, w);
      }
    }
  }
  // the fungus: caps by the wall, thicker the deeper
  for (const line of cave.lines) for (let i = 0; i + 3 < line.pts.length; i += 2) {
    const [x0, z0] = [line.pts[i], line.pts[i + 1]];
    const y0 = world.heightAt(x0, z0);
    if (y0 > 26 || y0 < WATER_LEVEL + 0.4 || hash2(i, line.hw * 10 + line.pts.length) > 0.75 - y0 * 0.018) continue;
    const a = Math.atan2(line.pts[i + 3] - z0, line.pts[i + 2] - x0) + (hash2(i, 7) > 0.5 ? 1.57 : -1.57);
    let d = 0;
    while (d < 14 && cave.sdf(x0 + Math.cos(a) * (d + 0.3), z0 + Math.sin(a) * (d + 0.3)) < -0.5) d += 0.3;
    const warm = hash2(i, 11) > 0.8;
    const c = warm ? [0.42, 0.26, 0.05] : [0.05, 0.4, 0.28];
    for (let n = 0; n < 7; n++) {
      const x = x0 + Math.cos(a) * d + (hash2(i, n + 20) - 0.5) * 1.5;
      const z = z0 + Math.sin(a) * d + (hash2(i, n + 40) - 0.5) * 1.5;
      if (cave.sdf(x, z) > -0.2) continue;
      const y = world.heightAt(x, z);
      const h = 0.06 + 0.2 * hash2(i, n + 60);
      const r = h * 0.55;
      spike(x, y, z, 0, h, 0, r * 0.22, c.map((v) => v * 0.45));
      spike(x, y + h * 0.75, z, 0, h * 0.42, 0, r, c);
    }
    if (hash2(i, 13) > 0.45) lights.push({ x: x0 + Math.cos(a) * d, y: y0 - 0.4, z: z0 + Math.sin(a) * d, color: warm ? 0xffb050 : 0x40e0a0, intensity: 0.28 });
  }
  return lights;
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
