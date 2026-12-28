// The streets of Port Alder as they are seen (shared/patrol/roads.js, city.js): asphalt with its lines and crossings, the blocks and their kerbs, the
// highway on its deck and the ramps up to it, the lights at the junctions, the lamps, and the names of the streets, on posts and laid along
// the road for whoever looks from above. All of it is a few merged meshes; what changes is the lights.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { along, lightOf, LANE, PARK, HALF_ROAD, DECK } from '../../shared/patrol/roads.js';
import { roadNet, KERB } from '../../shared/patrol/city.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const LAMP = [[0.1, 1, 0.35], [1, 0.62, 0.08], [1, 0.12, 0.08]];

// a grain for a surface, painted once: base colour, how much it varies, cracks
function grain(base, vary, cracks, joints = 0) {
  const n = 256, cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d'), img = g.createImageData(n, n), d = img.data;
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const soft = Array.from({ length: 17 * 17 }, () => r() - 0.5);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i / n) * 16, v = (j / n) * 16, a = u | 0, b = v | 0, fu = u - a, fv = v - b, S = (x, y) => soft[(y % 16) * 17 + (x % 16)];
    const w = (S(a, b) * (1 - fu) + S(a + 1, b) * fu) * (1 - fv) + (S(a, b + 1) * (1 - fu) + S(a + 1, b + 1) * fu) * fv, k = 1 + (r() - 0.5) * vary + w * vary * 0.9;
    for (let c = 0; c < 3; c++) d[(j * n + i) * 4 + c] = Math.max(0, Math.min(255, base[c] * k));
    d[(j * n + i) * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(0,0,0,0.28)';
  for (let k = 0; k < cracks; k++) {
    let x = r() * n, y = r() * n, a = r() * 6.28;
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i < 14; i++) (a += (r() - 0.5) * 1.1), (x += Math.cos(a) * 9), (y += Math.sin(a) * 9), g.lineTo(x, y);
    g.stroke();
  }
  if (joints) {
    g.strokeStyle = 'rgba(0,0,0,0.32)';
    g.lineWidth = 2;
    for (let k = 0; k <= joints; k++) g.strokeRect(0, (k * n) / joints, n, n / joints), g.strokeRect((k * n) / joints, 0, n / joints, n);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// triangles, as they come
class Soup {
  constructor() {
    this.p = [];
    this.uv = [];
    this.n = [];
    this.c = [];
  }
  quad(a, b, c, d, k = 0.125, n = [0, 1, 0], col = null) {
    for (const q of [a, b, c, a, c, d]) {
      this.p.push(...q);
      this.n.push(...n);
      this.uv.push(...(Math.abs(n[1]) > 0.5 ? [q[0] * k, q[2] * k] : [(q[0] + q[2]) * k, q[1] * k]));
      if (col) this.c.push(...col);
    }
  }
  tri(a, b, c, k = 0.125) {
    for (const q of [a, b, c]) this.p.push(...q), this.n.push(0, 1, 0), this.uv.push(q[0] * k, q[2] * k);
  }
  box(x, y, z, sx, sy, sz, ry = 0, col = null) {
    const c = Math.cos(ry), s = Math.sin(ry), at = (i, j, k) => [x + (i * sx * c + k * sz * s) / 2, y + (j * sy) / 2 + sy / 2, z + (-i * sx * s + k * sz * c) / 2];
    const f = (i, k) => [i * c + k * s, 0, -i * s + k * c];
    this.quad(at(-1, 1, -1), at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), 0.25, [0, 1, 0], col);
    this.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), 0.25, f(0, 1), col);
    this.quad(at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1), 0.25, f(0, -1), col);
    this.quad(at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1), 0.25, f(1, 0), col);
    this.quad(at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1), 0.25, f(-1, 0), col);
  }
  mesh(mat, name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  }
}

export class Streets {
  constructor(scene, world) {
    this.net = roadNet();
    this.world = world;
    this.group = new THREE.Group();
    this.group.name = 'streets';
    scene.add(this.group);
    this.scene = scene;
    this.Y = world.arena.level;
    this.lay();
    this.lights();
    this.names();
    this.boards();
    this.green();
    this.shops();
    this.windows();
  }
  // ---------------------------------------------------------------- what is driven and walked on
  lay() {
    const { net, Y } = this, P = this.world.patrol;
    const road = new Soup(), walk = new Soup(), grass = new Soup(), white = new Soup(), yellow = new Soup(), deck = new Soup(), steel = new Soup(), lot = new Soup(), bay = new Soup();
    const q = {};
    // a strip along a line from l to r of its middle, dy over it
    const strip = (S, L, l, r, s0 = 0, s1 = L.len, dy = 0, step = 6) => {
      const n = Math.max(1, Math.ceil((s1 - s0) / (L.at.length > 3 ? Math.min(step, 4) : 200)));
      let a = null;
      for (let i = 0; i <= n; i++) {
        along(L, s0 + ((s1 - s0) * i) / n, q);
        const b = [[q.x - q.dz * l, Y + q.y + dy, q.z + q.dx * l], [q.x - q.dz * r, Y + q.y + dy, q.z + q.dx * r]];
        if (a) S.quad(a[0], a[1], b[1], b[0]);
        a = b;
      }
    };
    const dash = (S, L, o, w, s0, s1, on, off, dy) => {
      for (let s = s0; s < s1; s += on + off) strip(S, L, o - w / 2, o + w / 2, s, Math.min(s1, s + on), dy);
    };
    for (const r of net.roads) {
      const L = r.mid, up = r.oneway;
      strip(road, L, -r.half, r.half, 0, L.len, up ? 0.012 : 0);
      if (!up) {
        const a = net.nodes[r.a].edge ? 0 : 12.6, b = L.len - (net.nodes[r.b].edge ? 0 : 12.6);
        for (const o of [-0.16, 0.16]) strip(yellow, L, o - 0.06, o + 0.06, a, b, 0.02);
        for (const o of [-1, 1]) dash(white, L, o * LANE, 0.1, a, b, 2.4, 3.2, 0.02);
        // the stop line of each way, and the crossing before it
        for (const [n, s, dir] of [[r.a, 11.6, 1], [r.b, L.len - 11.6, -1]]) {
          if (net.nodes[n].edge) continue;
          strip(white, L, dir > 0 ? -LANE : 0.2, dir > 0 ? -0.2 : LANE, s, s + dir * 0.45, 0.02);
          for (let k = -5; k <= 5; k++) strip(white, L, k * 1.12 - 0.3, k * 1.12 + 0.3, s - dir * 3.4, s - dir * 1, 0.02);
        }
      } else {
        if (r.n === 2) {
          dash(white, L, 0, 0.13, 0, L.len, 3, 7, 0.03);
          strip(yellow, L, -LANE - 0.07, -LANE + 0.07, 0, L.len, 0.03);
        }
        strip(white, L, r.half - PARK - 0.07, r.half - PARK + 0.07, 0, L.len, 0.03);
      }
      if (!up) continue;
      // the deck under it, its sides down to the ground where it is a ramp, and the parapets
      const n = Math.ceil(L.len / (r.ramp ? 5 : 25));
      let a = null;
      for (let i = 0; i <= n; i++) {
        along(L, (L.len * i) / n, q);
        const w = r.half + 0.25, y = Y + q.y, foot = r.ramp && q.y < 6.4 ? Y - 0.35 : y - 1.1;
        const b = { l: [q.x + q.dz * w, y, q.z - q.dx * w], r: [q.x - q.dz * w, y, q.z + q.dx * w], foot, y: q.y, n: [-q.dz, 0, q.dx], x: q.x, z: q.z, dx: q.dx, dz: q.dz };
        if (a && (a.y > 0.3 || b.y > 0.3)) {
          for (const [k, sg] of [['l', -1], ['r', 1]]) {
            const p0 = a[k], p1 = b[k], nn = [b.n[0] * sg, 0, b.n[2] * sg], dn = (p, f) => [p[0], f, p[2]];
            // (no parapet between a ramp and the road it joins)
            const s = (L.len * (i - 0.5)) / n, open = (r.ramp && ((net.nodes[r.a].hw && s < 46) || (net.nodes[r.b].hw && s > L.len - 46)) && k === 'l') || (!r.ramp && k === 'r' && this.joins((a.x + b.x) / 2, (a.z + b.z) / 2, r));
            const top = open ? 0 : 0.85, U = (p) => [p[0], p[1] + top, p[2]];
            const F = [dn(p0, a.foot), dn(p1, b.foot), U(p1), U(p0)];
            sg > 0 ? deck.quad(F[1], F[0], F[3], F[2], 0.2, nn) : deck.quad(F[0], F[1], F[2], F[3], 0.2, nn);
            if (!open) {
              const I = (p) => [p[0] - nn[0] * 0.24, p[1], p[2] - nn[2] * 0.24], bn = nn.map((v) => -v), G = [I(p0), I(p1), U(I(p1)), U(I(p0))];
              sg > 0 ? deck.quad(G[0], G[1], G[2], G[3], 0.2, bn) : deck.quad(G[1], G[0], G[3], G[2], 0.2, bn);
              sg > 0 ? deck.quad(U(p0), U(I(p0)), U(I(p1)), U(p1), 0.2) : deck.quad(U(p1), U(I(p1)), U(I(p0)), U(p0), 0.2);
            }
          }
          if (!r.ramp || a.foot > Y) deck.quad([a.l[0], a.foot, a.l[2]], [b.l[0], b.foot, b.l[2]], [b.r[0], b.foot, b.r[2]], [a.r[0], a.foot, a.r[2]], 0.2, [0, -1, 0]);
        }
        a = b;
      }
      if (!r.ramp) for (let s = 14; s < L.len; s += 27) {
        along(L, s, q);
        if (Math.abs(q.x + 40) < 13) continue;
        deck.box(q.x, Y - 0.4, q.z, 1.3, DECK - 0.7, 1.3);
        deck.box(q.x, Y + DECK - 1.75, q.z, 1.7, 0.7, r.half * 2 - 1, Math.atan2(-q.dz, q.dx));
      }
    }
    // the middle of a junction, square to its corners
    for (const n of Object.values(net.nodes)) if (n.lights) road.quad([n.x - 11, Y + 0.004, n.z - 11], [n.x - 11, Y + 0.004, n.z + 11], [n.x + 11, Y + 0.004, n.z + 11], [n.x + 11, Y + 0.004, n.z - 11]);
    // ---- the blocks: a kerb with its corners rounded
    const slab = (S, b, y, r, side = true) => {
      const pts = [];
      for (const [cx, cz, a0] of [[b.x1 - r, b.z0 + r, -Math.PI / 2], [b.x1 - r, b.z1 - r, 0], [b.x0 + r, b.z1 - r, Math.PI / 2], [b.x0 + r, b.z0 + r, Math.PI]]) for (let k = 0; k <= 6; k++) pts.push([cx + Math.cos(a0 + (k * Math.PI) / 12) * r, cz + Math.sin(a0 + (k * Math.PI) / 12) * r]);
      const m = [(b.x0 + b.x1) / 2, Y + y, (b.z0 + b.z1) / 2];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], c = pts[(i + 1) % pts.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
        S.tri(m, [c[0], Y + y, c[1]], [a[0], Y + y, a[1]], S === walk ? 0.17 : 0.09);
        if (side) S.quad([a[0], Y - 0.4, a[1]], [a[0], Y + y, a[1]], [c[0], Y + y, c[1]], [c[0], Y - 0.4, c[1]], 0.3, [(c[1] - a[1]) / l, 0, -(c[0] - a[0]) / l]);
      }
    };
    for (const b of P.blocks) {
      slab(walk, b, KERB, b.r);
      if (b.kind === 'park' || b.kind === 'lawn') {
        const e = b.kind === 'park' ? 3.4 : 1.6, mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
        if (b.kind === 'lawn') slab(grass, { x0: b.x0 + e, z0: b.z0 + e, x1: b.x1 - e, z1: b.z1 - e }, KERB + 0.03, b.r, false);
        else for (const [x0, x1] of [[b.x0 + e, mx - 2.2], [mx + 2.2, b.x1 - e]]) for (const [z0, z1] of [[b.z0 + e, mz - 2.2], [mz + 2.2, b.z1 - e]]) slab(grass, { x0, x1, z0, z1 }, KERB + 0.03, 7, false);
      }
    }
    for (const l of P.lots) if (l.x1 - l.x0 > 4 && l.z1 - l.z0 > 4) {
      lot.quad([l.x0, Y + KERB + 0.03, l.z0], [l.x0, Y + KERB + 0.03, l.z1], [l.x1, Y + KERB + 0.03, l.z1], [l.x1, Y + KERB + 0.03, l.z0]);
      for (let x = l.x0 + 2; x < l.x1 - 2; x += 2.7) bay.quad([x, Y + KERB + 0.05, l.z0 + 0.4], [x, Y + KERB + 0.05, l.z0 + 5], [x + 0.1, Y + KERB + 0.05, l.z0 + 5], [x + 0.1, Y + KERB + 0.05, l.z0 + 0.4]);
    }
    // ---- lamps along the streets, every other side
    this.lampAt = [];
    for (const r of net.roads) {
      if (r.ramp) continue;
      for (let s = r.oneway ? 20 : 24, k = 0; s < r.mid.len - 16; s += r.oneway ? 46 : 31, k++) {
        along(r.mid, s, q);
        const side = r.oneway ? -1 : k % 2 ? 1 : -1, o = side * (r.half + (r.oneway ? 0.1 : 0.55)), x = q.x - q.dz * o, z = q.z + q.dx * o, y = Y + q.y + (r.oneway ? 0.8 : KERB), ry = Math.atan2(-q.dz, q.dx);
        if (!r.oneway && net.roads.some((w) => w !== r && !w.oneway && this.off(w, x, z) < w.half + 0.3)) continue;
        steel.box(x, y, z, 0.14, 6.6, 0.14, ry);
        const ax = q.dz * side, az = -q.dx * side;
        steel.box(x + ax * 1.1, y + 6.5, z + az * 1.1, 0.1, 0.1, 2.3, Math.atan2(ax, az));
        steel.box(x + ax * 2, y + 6.38, z + az * 2, 0.24, 0.12, 0.8, Math.atan2(ax, az));
        this.lampAt.push([x + ax * 2, y + 6.36, z + az * 2, Y + q.y + 0.05]);
      }
    }
    const L = (o) => new THREE.MeshLambertMaterial(o), over = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 });
    const asphalt = L({ map: grain([66, 68, 72], 0.16, 3) });
    for (const [S, mat, name] of [[road, asphalt, 'asphalt'], [walk, L({ map: grain([150, 147, 140], 0.1, 1, 3), ...over(1) }), 'pavement'], [grass, L({ map: grain([72, 96, 46], 0.34, 0), ...over(2) }), 'lawn'], [lot, L({ map: asphalt.map, ...over(2) }), 'lots'], [bay, L({ color: 0xc9c9c2, ...over(4) }), 'bays'], [white, L({ color: 0xc9c9c2, ...over(3) }), 'lines'], [yellow, L({ color: 0xd19a1c, ...over(3) }), 'yellow lines'], [deck, L({ map: grain([142, 140, 134], 0.12, 2) }), 'deck'], [steel, L({ color: 0x4d5358 }), 'posts']]) {
      const m = S.mesh(mat, name);
      if (name === 'deck' || name === 'posts') m.castShadow = true;
      this.group.add(m);
    }
    // the lamps' light: the bulb, and a pool of it on the road (shown as it gets dark)
    const pool = document.createElement('canvas');
    pool.width = pool.height = 128;
    const g = pool.getContext('2d'), gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.4)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    this.poolTex = new THREE.CanvasTexture(pool);
    const n = this.lampAt.length;
    this.bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.06, 0.66), new THREE.MeshBasicMaterial({ color: 0xffe2b0 }), n);
    this.poolMat = new THREE.MeshBasicMaterial({ map: this.poolTex, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...over(4) });
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(19, 19).rotateX(-Math.PI / 2), this.poolMat, n);
    this.lampAt.forEach(([x, y, z, gy], i) => {
      this.bulbs.setMatrixAt(i, _m.makeTranslation(x, y, z));
      this.pools.setMatrixAt(i, _m.makeTranslation(x, gy, z));
    });
    for (const m of [this.bulbs, this.pools]) (m.frustumCulled = false), this.group.add(m);
    this.pools.renderOrder = 2;
  }
  off(r, x, z) {
    let d = 1e9;
    const { p, at } = r.mid;
    for (let i = 1; i < at.length; i++) {
      const ax = p[i * 3 - 3], az = p[i * 3 - 1], ex = p[i * 3] - ax, ez = p[i * 3 + 2] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
      d = Math.min(d, Math.hypot(ax + ex * t - x, az + ez * t - z));
    }
    return d;
  }
  joins(x, z, r) {
    return this.net.roads.some((w) => w.ramp && (w.a === r.a || w.a === r.b || w.b === r.a || w.b === r.b) && this.off(w, x, z) < 13.5 && Math.abs(z - r.mid.p[2]) < 4);
  }

  // ---------------------------------------------------------------- the lights at the junctions
  lights() {
    const { net, Y } = this, q = {}, S = new Soup();
    this.heads = [];
    for (const l of net.lanes) {
      if (l.link || !net.nodes[l.to].lights) continue;
      along(l, l.len, q);
      // (over the lane, on an arm from the far corner)
      const far = 15.5, x = q.x + q.dx * far, z = q.z + q.dz * far, px = x - q.dz * (LANE / 2 + PARK + 0.9), pz = z + q.dx * (LANE / 2 + PARK + 0.9), ry = Math.atan2(-q.dx, -q.dz);
      S.box(px, Y, pz, 0.18, 6.1, 0.18, ry);
      S.box((x + px) / 2, Y + 5.9, (z + pz) / 2, Math.hypot(px - x, pz - z) + 0.4, 0.13, 0.13, ry);
      S.box(x, Y + 5.0, z, 0.36, 1.05, 0.26, ry);
      this.heads.push({ l, x, y: Y + 5.0, z, ry, bx: -q.dx * 0.15, bz: -q.dz * 0.15 });
    }
    const m = S.mesh(new THREE.MeshLambertMaterial({ color: 0x23272b }), 'signals');
    m.castShadow = true;
    this.group.add(m);
    this.lit = new THREE.InstancedMesh(new THREE.CircleGeometry(0.125, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), this.heads.length * 3);
    this.lit.frustumCulled = false;
    this.heads.forEach((h, i) => {
      _q.setFromEuler(_e.set(0, h.ry, 0));
      for (let k = 0; k < 3; k++) this.lit.setMatrixAt(i * 3 + k, _m.compose(_p.set(h.x + h.bx, h.y + 0.2 + k * 0.32, h.z + h.bz), _q, _s.set(1, 1, 1)));
      h.now = -1;
    });
    this.group.add(this.lit);
  }

  // ---------------------------------------------------------------- the names: on a post at each corner, and along the road from above
  sign(text, { px = 44, ink = '#fff', paper = '#0d5c3a', pad = 0.35, line = true, weight = 600 } = {}) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), font = `${weight} ${px}px Oswald, "Arial Narrow", Arial, sans-serif`;
    g.font = font;
    const w = Math.ceil(g.measureText(text).width + px * pad * 2), h = Math.ceil(px * 1.36);
    cv.width = w;
    cv.height = h;
    if (paper) (g.fillStyle = paper), g.fillRect(0, 0, w, h);
    if (paper && line) (g.strokeStyle = ink), (g.lineWidth = px * 0.05), g.strokeRect(px * 0.09, px * 0.09, w - px * 0.18, h - px * 0.18);
    g.font = font;
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + px * 0.04);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return { t, r: w / h };
  }
  names() {
    const { net, Y } = this, by = new Map(), posts = new Soup();
    const plate = (name, x, y, z, ry) => {
      if (!by.has(name)) by.set(name, []);
      by.get(name).push([x, y, z, ry]);
    };
    for (const n of Object.values(net.nodes)) {
      if (!n.lights) continue;
      const ns = [...new Set([...n.in, ...n.out].map((i) => net.lanes[i]).filter((l) => !l.ramp).map((l) => l.name))];
      for (const [sx, sz] of [[1, 1], [-1, -1]]) {
        const x = n.x + sx * (HALF_ROAD + 1.3), z = n.z + sz * (HALF_ROAD + 1.3);
        posts.box(x, Y + KERB, z, 0.08, 3.1, 0.08);
        ns.forEach((name, k) => {
          const l = net.lanes[[...n.in, ...n.out].find((i) => net.lanes[i].name === name)], q = along(l, l.to === n.id ? l.len : 0, {});
          plate(name, x, Y + 2.85 + k * 0.32, z, Math.atan2(q.dz, -q.dx) + Math.PI);
        });
      }
    }
    this.group.add(posts.mesh(new THREE.MeshLambertMaterial({ color: 0x6d747a }), 'sign posts'));
    for (const [name, l] of by) {
      const { t, r } = this.sign(name), mat = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: 0x222222, emissiveMap: t });
      // (both faces the right way round)
      const g = mergeGeometries([new THREE.PlaneGeometry(0.28 * r, 0.28).translate(0, 0, 0.012), new THREE.PlaneGeometry(0.28 * r, 0.28).rotateY(Math.PI).translate(0, 0, -0.012)]), m = new THREE.InstancedMesh(g, mat, l.length);
      mat.side = THREE.FrontSide;
      l.forEach(([x, y, z, ry], i) => m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1))));
      m.computeBoundingSphere();
      this.group.add(m);
    }
    // from above: laid along the road, big enough to read from where one looks
    this.big = new THREE.Group();
    this.group.add(this.big);
    const done = {};
    for (const r of net.roads) {
      if (r.ramp || r.mid.len < 60) continue;
      const k = (done[r.name] = (done[r.name] || 0) + 1);
      if (k % 2 === 0 && !r.oneway) continue;
      const text = r.oneway ? `${r.name} ${r.dir}` : r.name, { t, r: asp } = this.sign(text, { px: 64, paper: '', ink: '#ffffff' }), h = r.oneway ? 5.2 : 4.4;
      const q = along(r.mid, r.mid.len / 2, {}), a = Math.atan2(-q.dz, q.dx), m = new THREE.Mesh(new THREE.PlaneGeometry(h * asp, h).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
      m.position.set(q.x, Y + q.y + 0.4, q.z);
      m.userData.a = a;
      m.renderOrder = 6;
      this.big.add(m);
    }
  }
  boards() {
    for (const b of this.world.patrol.boards) {
      const { t, r } = this.sign(b.text, { px: 96, paper: b.paper, ink: b.ink, pad: 0.5 }), w = Math.min(b.w, b.h * r), m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / r), new THREE.MeshLambertMaterial({ map: t, emissive: 0x555555, emissiveMap: t }));
      m.position.set(b.x, b.y, b.z);
      m.rotation.y = b.ry + Math.PI;
      this.group.add(m);
    }
  }

  // the trees the city planted: a trunk, and a crown of a few round masses
  green() {
    const L = this.world.patrol.leafy, Y = this.Y, crown = [], trunk = new THREE.CylinderGeometry(0.1, 0.17, 2.6, 7).translate(0, 1.3, 0);
    let s = 3;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (const [x, y, z, k] of [[0, 3.5, 0, 1.5], [0.85, 3.1, 0.3, 1.0], [-0.75, 3.2, -0.45, 1.05], [0.15, 4.4, -0.2, 1.05], [-0.2, 3.0, 0.85, 0.9]]) {
      const g = new THREE.IcosahedronGeometry(k, 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const w = 1 + 0.14 * Math.sin(p.getX(i) * 5.1 + p.getY(i) * 3.7) * Math.cos(p.getZ(i) * 4.3 + k * 9) + 0.07 * Math.sin(p.getY(i) * 11 + p.getX(i) * 9);
        p.setXYZ(i, p.getX(i) * w, p.getY(i) * w * 0.88, p.getZ(i) * w);
      }
      g.computeVertexNormals();
      // (darker under, and in the hollows)
      const c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const u = 0.5 + 0.5 * Math.min(1, Math.max(0, (p.getY(i) + y - 2.4) / 2.4)) + 0.12 * Math.sin(p.getX(i) * 17 + p.getZ(i) * 13 + p.getY(i) * 15);
        c.fill(u, i * 3, i * 3 + 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      crown.push(g.translate(x, y, z));
    }
    const A = new THREE.InstancedMesh(mergeGeometries(crown), new THREE.MeshLambertMaterial({ vertexColors: true }), L.length), B = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: 0x4a3a2c }), L.length);
    L.forEach(([x, z, k, q], i) => {
      _m.compose(_p.set(x, Y + KERB, z), _q.setFromEuler(_e.set(0, q * 6.28, 0)), _s.set(k, k * (0.92 + 0.2 * r()), k));
      A.setMatrixAt(i, _m);
      B.setMatrixAt(i, _m);
      A.setColorAt(i, q > 0.86 ? _c.setRGB(0.62, 0.34, 0.07) : _c.setRGB(0.13 + q * 0.1, 0.3 + q * 0.12, 0.07 + q * 0.03));
    });
    for (const m of [A, B]) (m.castShadow = true), m.computeBoundingSphere(), this.group.add(m);
  }
  // what is at the foot of the buildings on the streets people shop in: a name over the window, an awning
  shops() {
    const NAMES = ['Alder Books', 'Copper Kettle', 'Marlowe & Sons', 'Night Owl Diner', 'Sun Lee Kitchen', 'Harbor Hardware', 'Velvet Records', 'Pilar\'s Bakery', 'Union Barbers', 'Foundry Gym', 'The Anchor', 'Lucky Laundry', 'Corner Pharmacy', 'Okonjo Tailors', 'Blue Door Cafe', 'Pawn & Loan', 'Tidal Coffee', 'Rosetti Pizza', 'Quill Stationers', 'Birch St Market', 'Moto Repair', 'Green Thumb', 'Paper Lantern', 'City Optics'];
    const W = 1024, H = 1536, cv = document.createElement('canvas'), g = cv.getContext('2d'), n = NAMES.length;
    (cv.width = W), (cv.height = H);
    const PAL = [['#1f3d36', '#f2e6c8'], ['#7a1f1f', '#ffe9c2'], ['#17233f', '#ffd36b'], ['#efe7d3', '#2a2a2a'], ['#3a2417', '#ffcf8a'], ['#0f5a6e', '#ffffff'], ['#e0a526', '#23180a'], ['#2b2b30', '#ff8f7a']];
    NAMES.forEach((name, i) => {
      const x = (i % 2) * (W / 2), y = Math.floor(i / 2) * (H / (n / 2)), w = W / 2, h = H / (n / 2), [paper, ink] = PAL[(i * 3) % 8];
      g.fillStyle = paper;
      g.fillRect(x, y, w, h);
      g.strokeStyle = ink;
      g.lineWidth = 4;
      g.strokeRect(x + 9, y + 9, w - 18, h - 18);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let px = 74;
      const face = ['Oswald, "Arial Narrow", sans-serif', 'Georgia, serif', '"Trebuchet MS", sans-serif'][i % 3];
      for (; px > 20; px -= 4) {
        g.font = `600 ${px}px ${face}`;
        if (g.measureText(name).width < w - 60) break;
      }
      g.fillText(name, x + w / 2, y + h / 2 + 3);
    });
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const S = { p: [], uv: [], n: [] }, aw = new Soup(), AW = [[0.45, 0.06, 0.05], [0.05, 0.22, 0.16], [0.06, 0.12, 0.32], [0.55, 0.4, 0.14], [0.5, 0.48, 0.42]];
    let k = 0;
    for (const b of this.world.city.buildings) {
      if (b.style === 'warehouse' || b.w < 8 || b.w > 30 || b.seed % 5 === 0) continue;
      const c = Math.cos(b.ry), s = Math.sin(b.ry), at = (lx, y, lz) => [b.x + c * lx + s * lz, y, b.z - s * lx + c * lz], i = k++ % NAMES.length, w = Math.min(6.4, b.w * 0.62), h = w * 0.2, y = b.y + b.fh - 0.15, z = -b.d / 2 - 0.16;
      const u0 = (i % 2) / 2, v1 = 1 - Math.floor(i / 2) / (n / 2), v0 = v1 - 1 / (n / 2), P = [at(w / 2, y, z), at(-w / 2, y, z), at(-w / 2, y + h, z), at(w / 2, y + h, z)], U = [[u0, v0], [u0 + 0.5, v0], [u0 + 0.5, v1], [u0, v1]];
      for (const j of [0, 1, 2, 0, 2, 3]) S.p.push(...P[j]), S.uv.push(...U[j]), S.n.push(-s, 0, -c);
      // (the awning under it, sloping out over the pavement)
      const col = AW[b.seed % AW.length], y0 = y - 0.12, o = z - 1.25, Q = [at(-w / 2, y0 - 0.55, o), at(w / 2, y0 - 0.55, o), at(w / 2, y0, z), at(-w / 2, y0, z)];
      aw.quad(Q[0], Q[1], Q[2], Q[3], 0.25, [0, 1, 0], col);
      aw.quad(Q[3], Q[2], Q[1], Q[0], 0.25, [0, -0.6, 0], col.map((v) => v * 0.6));
      aw.quad(at(w / 2, y0 - 0.78, o), at(-w / 2, y0 - 0.78, o), Q[0], Q[1], 0.25, [-s, 0, -c], col.map((v) => v * 0.85));
    }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3));
    G.setAttribute('uv', new THREE.Float32BufferAttribute(S.uv, 2));
    G.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3));
    this.signs = new THREE.Mesh(G, new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.1, side: THREE.DoubleSide }));
    this.group.add(this.signs, aw.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'awnings'));
  }
  // the windows somebody is home behind, lit as it gets dark (render/city/facade.js has the same bays)
  windows() {
    const at = [], ST = { walkup: [3.0, 1.1, 1.75, 0.8], shopflat: [3.1, 1.2, 1.6, 0.85], slab: [3.4, 1.7, 1.45, 0.95], office: [3.2, 2.5, 1.75, 0.85], glass: [1.75, 1.5, 2.2, 0.7], warehouse: [4.4, 2.8, 2.2, 1.1], stone: [3.4, 1.2, 2.2, 0.9] };
    const hash = (a, b, c, d) => {
      const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + d * 11.13) * 43758.5453;
      return v - Math.floor(v);
    };
    for (const b of this.world.city.buildings) {
      const [bay, ww, wh, sill] = ST[b.style], late = b.style === 'office' || b.style === 'glass' ? 0.2 : b.style === 'warehouse' ? 0.12 : 0.42;
      for (let f = 0; f < 4; f++) {
        const len = f % 2 ? b.d : b.w, n = Math.max(1, Math.round(len / bay)), bw = len / n, ry = b.ry + (f * Math.PI) / 2, out = (f % 2 ? b.w : b.d) / 2;
        for (let fl = 0; fl < b.floors; fl++) {
          const floorOn = late < 0.3 && hash(b.seed, fl, 5, f) < 0.16; // (an office floor somebody is still on)
          for (let i = 0; i < n; i++) {
            if (!(floorOn ? hash(b.seed, fl, i, f) < 0.8 : hash(b.seed, fl * 3 + 1, i, f) < late)) continue;
            const l = (i + 0.5) * bw - len / 2, y = b.y + fl * b.fh + sill, h = Math.min(wh, b.fh - 0.32 - sill), o = out - (b.style === 'glass' ? -0.02 : 0.1);
            at.push([b.x + Math.cos(ry) * l - Math.sin(ry) * o, y + h / 2, b.z - Math.sin(ry) * l - Math.cos(ry) * o, ry, Math.min(ww, bw - 0.5) - 0.12, h - 0.12, hash(b.seed, fl, i, 9 + f)]);
          }
        }
      }
    }
    const m = (this.panes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateY(Math.PI), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), at.length));
    at.forEach(([x, y, z, ry, w, h, r], i) => {
      m.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(w, h, 1)));
      const k = 0.5 + r * 0.9;
      m.setColorAt(i, r > 0.93 ? _c.setRGB(0.35 * k, 0.55 * k, 1.1 * k) : _c.setRGB(1.25 * k, (0.78 + r * 0.16) * k, (0.34 + r * 0.22) * k));
    });
    m.frustumCulled = false;
    m.renderOrder = 1;
    this.group.add(m);
  }

  // t: the city's clock (Traffic.t). dark: 0 by day .. 1 at night. above: seen from over the city, yaw: which way up
  update(t, dark, above, yaw, h) {
    let any = false;
    this.heads.forEach((H, i) => {
      const s = lightOf(this.net, H.l, t);
      if (s === H.now) return;
      H.now = s;
      any = true;
      // (red over amber over green)
      for (let k = 0; k < 3; k++) {
        const on = s === k, c = LAMP[k];
        this.lit.setColorAt(i * 3 + k, _c.setRGB(...c.map((v) => v * (on ? 2.4 : 0.06))));
      }
    });
    if (any && this.lit.instanceColor) this.lit.instanceColor.needsUpdate = true;
    this.bulbs.material.color.setRGB(0.25 + dark * 3, 0.24 + dark * 2.4, 0.2 + dark * 1.6);
    this.poolMat.color.setRGB(0.5 * dark, 0.38 * dark, 0.22 * dark);
    this.pools.visible = dark > 0.03;
    this.panes.visible = dark > 0.03;
    this.panes.material.opacity = Math.min(1, dark * 1.1);
    this.signs.material.emissiveIntensity = 0.06 + dark * 0.75;
    this.big.visible = above && h > 34;
    if (this.big.visible) for (const m of this.big.children) {
      // (never upside down)
      const a = m.userData.a, d = Math.cos(a - yaw);
      m.rotation.y = d < 0 ? a + Math.PI : a;
      const k = Math.min(2.6, Math.max(1, h / 85));
      m.scale.set(k, 1, k);
    }
  }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) o.material.map?.dispose(), o.material.dispose();
    });
  }
}
