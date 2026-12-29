// The way about on the second storey of a match's map (shared/arena.js world.arena.up), for the bots. The ground is nav.js's; over it
// lies one more floor, all at one height, as half-metre cells here, and between the two the flights of stairs and the lifts.
import { COL } from '../shared/collision.js';
import { Lifts } from './lifts.js';

const S = 0.5; // m a cell
const FAR = 1e9;
const R = 0.38; // a body, with a little to spare
const KEEP = 24; // ways kept
const COST = { stair: 7, lift: 15 }; // m of walking either is worth
const NEXT = [[1, 0, S], [-1, 0, S], [0, 1, S], [0, -1, S], [1, 1, S * 1.42], [1, -1, S * 1.42], [-1, 1, S * 1.42], [-1, -1, S * 1.42]];
const _q = [], _out = { x: 0, z: 0 };

export class FloorNav {
  constructor(game) {
    this.g = game;
    this.world = null;
  }
  // (false: this map has the one floor)
  ready() {
    const { world } = this.g;
    if (this.world !== world) this.build(world);
    return !!this.up;
  }
  build(world) {
    this.world = world;
    const up = (this.up = world.arena?.up || null);
    if (!up) return;
    const { hx, hz, level } = world.arena;
    [this.hx, this.hz, this.level, this.y] = [hx, hz, level, up.y];
    [this.w, this.h] = [Math.floor((hx * 2) / S), Math.floor((hz * 2) / S)];
    this.open = new Uint8Array(this.w * this.h);
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) this.look(i, j);
    this.ports = [...up.stairs.map((s) => ({ ...s, kind: 'stair' })), ...up.lifts.map((l) => {
      const a = [l.x + l.d[0] * (l.r + 0.95), l.z + l.d[1] * (l.r + 0.95)];
      return { a, b: a, lift: l, kind: 'lift' };
    })];
    this.ways = new Map(); // goal's cell -> { d, ver }
    this.ver = 0;
    this.holes = [];
    this.made = 0;
  }
  // may one stand in the cell? Nothing solid between the knee and the head, and a floor under it
  look(i, j) {
    const { y } = this, x = -this.hx + (i + 0.5) * S, z = -this.hz + (j + 0.5) * S;
    let floor = false, clear = true;
    for (const c of this.world.staticGrid.query(x, z, R + 0.1, _q)) {
      if (c.flags & COL.NOBLOCK) continue;
      const dx = x - c.x, dz = z - c.z;
      const gap = c.hx === undefined || c.type ? Math.hypot(dx, dz) - c.r : Math.hypot(Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz));
      if (gap <= 0 && Math.abs(c.y1 - y) < 0.12) floor = true;
      if (gap < R && c.y1 > y + 0.44 && c.y0 < y + 1.7) clear = false;
    }
    this.open[j * this.w + i] = floor && clear ? 1 : 0;
  }
  cell(x, z, reach = 4) {
    const i0 = Math.floor((x + this.hx) / S), j0 = Math.floor((z + this.hz) / S);
    let best = -1, bd = 1e9;
    for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) {
      const i = i0 + a, j = j0 + b, d = a * a + b * b;
      if (i >= 0 && j >= 0 && i < this.w && j < this.h && d < bd && this.open[j * this.w + i]) [bd, best] = [d, j * this.w + i];
    }
    return best;
  }
  // m from every cell of it to cell `goal`; so many made a tick, by all who ask, and till its turn comes the one from before, or null
  field(goal) {
    const was = this.ways.get(goal);
    if (was && (was.ver === this.ver || this.made >= 2)) return was.d;
    if (this.made >= 3) return null;
    this.made++;
    const { w, h, open } = this, d = new Float32Array(w * h).fill(FAR);
    d[goal] = 0;
    // (in rings of half a metre: near enough to in order)
    let ring = [goal], next = [], after = [];
    for (let r = 0; ring.length || next.length || after.length; r++) {
      const top = (r + 1) * S;
      for (let n = 0; n < ring.length; n++) {
        const p = ring[n], v = d[p], i = p % w, j = (p / w) | 0;
        for (let k = 0; k < 8; k++) {
          const [a, b, c] = NEXT[k], x = i + a, y = j + b;
          if (x < 0 || y < 0 || x >= w || y >= h) continue;
          const q = y * w + x, e = v + c;
          if (!open[q] || e >= d[q] - 1e-4 || (k > 3 && !(open[p + a] && open[p + b * w]))) continue;
          d[q] = e;
          (e < top ? ring : e < top + S ? next : after).push(q);
        }
      }
      [ring, next, after] = [next, after, []];
    }
    if (this.ways.size >= KEEP) this.ways.delete(this.ways.keys().next().value);
    this.ways.delete(goal);
    this.ways.set(goal, { d, ver: this.ver });
    return d;
  }
  isUp(y) {
    return !!this.up && y > this.y - 0.5;
  }
  // (as nav.js's, for whoever is up there)
  isBlocked(x, z) {
    const i = Math.floor((x + this.hx) / S), j = Math.floor((z + this.hz) / S);
    return i < 0 || j < 0 || i >= this.w || j >= this.h || !this.open[j * this.w + i];
  }
  segClear(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3);
    for (let k = 1; k <= n; k++) if (this.isBlocked(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n)) return false;
    return true;
  }
  to(s, x, z) {
    const dx = x - s.x, dz = z - s.z, l = Math.hypot(dx, dz);
    if (l < 0.12) return null;
    _out.x = dx / l;
    _out.z = dz / l;
    return _out;
  }
  // down a field from where s is
  along(s, goal, x, z) {
    const d = this.field(goal), p = this.cell(s.x, s.z, 3);
    if (p < 0 || !d) return p < 0 ? null : this.to(s, x, z);
    if (d[p] >= FAR) return null;
    if (d[p] < 1.2) return this.to(s, x, z);
    let q = p, best = p;
    for (let n = 0; n < 7; n++) {
      const i = q % this.w, j = (q / this.w) | 0;
      let to = -1, bv = d[q];
      for (const [a, b] of NEXT) {
        const u = i + a, v = j + b, e = v * this.w + u;
        if (u < 0 || v < 0 || u >= this.w || v >= this.h || d[e] >= bv || (a && b && !(this.open[q + a] && this.open[q + b * this.w]))) continue;
        [bv, to] = [d[e], e];
      }
      if (to < 0) break;
      q = to;
      if (n < 1 || this.segClear(s.x, s.z, -this.hx + ((q % this.w) + 0.5) * S, -this.hz + (((q / this.w) | 0) + 0.5) * S)) best = q;
      else break;
    }
    return this.to(s, -this.hx + ((best % this.w) + 0.5) * S, -this.hz + (((best / this.w) | 0) + 0.5) * S);
  }
  // which way from p to (tx, ty, tz): undefined where the ground alone answers it (bots.js way), null to stand still
  way(p, tx, tz, ty, bots) {
    if (!this.ready()) return undefined;
    const s = p.state, goalUp = ty !== undefined && ty > this.y - 1.1, up = this.isUp(s.y);
    // on a flight: on up it, or down it
    if (s.y > this.level + 0.3 && s.y < this.y - 0.1) for (const f of this.ports) {
      if (f.lift) continue;
      const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), ux = (f.b[0] - f.a[0]) / L, uz = (f.b[1] - f.a[1]) / L, x = s.x - f.a[0], z = s.z - f.a[1], t = x * ux + z * uz;
      if (t < 0 || t > L || Math.abs(x * uz - z * ux) > f.hw + 0.3) continue;
      const e = goalUp ? f.b : f.a, k = Math.min(1, Math.max(0, (f.hw - 0.5) / f.hw)), off = (x * uz - z * ux) * k; // (not all in the middle of it)
      return this.to(s, e[0] + uz * off, e[1] - ux * off);
    }
    if (up === goalUp) return up ? this.along(s, this.goal(tx, tz), tx, tz) : undefined;
    // to the other floor: by the way that is the shortest in all
    const at = goalUp ? this.goal(tx, tz) : this.cell(s.x, s.z, 3);
    if (at < 0) return goalUp ? undefined : null;
    let best = null, bv = Infinity;
    for (const f of this.ports) {
      const c = (f.c ??= this.cell(f.b[0], f.b[1])), d = c < 0 ? null : this.field(c);
      if (!d || d[at] >= FAR) continue;
      const low = goalUp ? s : { x: tx, z: tz }, v = d[at] + COST[f.kind] + Math.hypot(low.x - f.a[0], low.z - f.a[1]) * 1.3 - (p.bot.port === f ? 5 : 0);
      if (v < bv) [bv, best] = [v, f];
    }
    if (!best) return goalUp ? undefined : null;
    p.bot.port = best;
    const f = best, [sx, sz] = goalUp ? f.a : f.b, near = Math.hypot(sx - s.x, sz - s.z);
    if (f.lift) {
      const l = f.lift;
      if (Lifts.floor(l, s) >= 0) return p.rode !== undefined ? this.to(s, sx, sz) : null; // (in it: it goes by itself)
      const side = Math.abs((s.x - l.x) * l.d[1] - (s.z - l.z) * l.d[0]);
      if (near < 1.6 && side < l.r - 0.45) return this.to(s, l.x, l.z);
    } else {
      const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), k = goalUp ? 1 : -1, ux = ((f.b[0] - f.a[0]) / L) * k, uz = ((f.b[1] - f.a[1]) / L) * k;
      const x = s.x - sx, z = s.z - sz, t = x * ux + z * uz;
      if (Math.abs(x * uz - z * ux) < f.hw - 0.3 && t > -1.2 && t < L) return this.to(s, s.x + ux * 2 - (x * uz - z * ux) * uz * 0.5, s.z + uz * 2 + (x * uz - z * ux) * ux * 0.5);
    }
    return goalUp ? bots.field(p, sx, sz) : this.along(s, f.c, sx, sz);
  }
  goal(x, z) {
    return this.cell(x, z, 5);
  }
  // a wall holed up there: the cells about it looked at again
  patch(cols) {
    if (!this.up || this.world !== this.g.world) return;
    let hit = false;
    for (const c of cols) {
      if (c.y1 < this.y + 0.2 || c.y0 > this.y + 1.8) continue;
      const i0 = Math.floor((c.x + this.hx) / S), j0 = Math.floor((c.z + this.hz) / S), n = Math.ceil((c.r + R) / S) + 1;
      for (let j = Math.max(0, j0 - n); j <= Math.min(this.h - 1, j0 + n); j++) for (let i = Math.max(0, i0 - n); i <= Math.min(this.w - 1, i0 + n); i++) {
        const q = j * this.w + i, was = this.open[q];
        this.look(i, j);
        hit ||= this.open[q] !== was;
      }
    }
    if (hit) this.ver++;
  }
  tick() {
    this.made = 0;
  }
}
