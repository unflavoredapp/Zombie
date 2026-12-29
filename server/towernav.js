// The way about inside a house of the island (shared/pelican.js towers), for the bots: every floor of it as half-metre cells, the flights
// of its stair and its lift between them. nav.js knows the ground alone; from the door of a tower on, this does.
import { COL } from '../shared/collision.js';

const S = 0.5; // m a cell
const FAR = 1e9;
const R = 0.36; // a body, with a little to spare
const LIFT_COST = 26; // m of walking a ride is worth
const KEEP = 20; // ways kept
const NEXT = [[1, 0, S], [-1, 0, S], [0, 1, S], [0, -1, S], [1, 1, S * 1.42], [1, -1, S * 1.42], [-1, 1, S * 1.42], [-1, -1, S * 1.42]];
const DX = NEXT.map((q) => q[0]), DZ = NEXT.map((q) => q[1]), COST = NEXT.map((q) => q[2]);
const RINGS = 256; // (of a quarter metre: more than the dearest step, a ride)
let _cells = new Int32Array(1 << 17), _next = new Int32Array(1 << 17);
const _q = [];

export class TowerNav {
  constructor(world, T) {
    this.world = world;
    this.T = T;
    this.w = Math.floor((T.hw * 2) / S);
    this.h = Math.floor((T.hd * 2) / S);
    this.n = T.n + 1; // (and the roof)
    this.per = this.w * this.h;
    this.ways = new Map(); // goal -> { d, ver }
    this.ver = 0; // (goes up when a wall is holed: the ways are made again, one at a time)
    this.holes = []; // floors to look at again: [k, i0, j0]
    this.made = 0;
    this.scan();
  }
  local(x, z) {
    const { T } = this, dx = x - T.x, dz = z - T.z;
    return [dx * T.c - dz * T.s, dx * T.s + dz * T.c];
  }
  world2(lx, lz) {
    const { T } = this;
    return [T.x + lx * T.c + lz * T.s, T.z - lx * T.s + lz * T.c];
  }
  has(x, z, pad = 0) {
    const [lx, lz] = this.local(x, z);
    return Math.abs(lx) < this.T.hw + pad && Math.abs(lz) < this.T.hd + pad;
  }
  scan() {
    const { world, T } = this;
    this.open = new Uint8Array(this.per * this.n);
    for (let k = 0; k < this.n; k++) for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) this.look(world, T, k, i, j);
    this.link();
    this.ways.clear();
  }
  // may one stand in the cell? Nothing solid between the knee and the head, and a floor under it
  look(world, T, k, i, j) {
    const y = T.y0 + k * T.storey;
    const [x, z] = this.world2(-T.hw + (i + 0.5) * S, -T.hd + (j + 0.5) * S);
    let floor = false, clear = true;
    for (const c of world.staticGrid.query(x, z, R + 0.1, _q)) {
      if (c.flags & COL.NOBLOCK) continue;
      const dx = x - c.x, dz = z - c.z;
      const gap = c.hx === undefined ? Math.hypot(dx, dz) - c.r : Math.hypot(Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz));
      if (gap <= 0 && Math.abs(c.y1 - y) < 0.12) floor = true;
      if (gap < R && c.y1 > y + 0.44 && c.y0 < y + 1.7) clear = false;
    }
    this.open[k * this.per + j * this.w + i] = floor && clear ? 1 : 0;
  }
  // the cell nearest to local (lx, lz) on floor k one may stand in, -1: none
  cell(k, lx, lz, reach = 4) {
    const i0 = Math.floor((lx + this.T.hw) / S), j0 = Math.floor((lz + this.T.hd) / S);
    let best = -1, bd = 1e9;
    for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) {
      const i = i0 + a, j = j0 + b, d = a * a + b * b;
      if (i < 0 || j < 0 || i >= this.w || j >= this.h || d >= bd) continue;
      const q = k * this.per + j * this.w + i;
      if (this.open[q]) [bd, best] = [d, q];
    }
    return best;
  }
  link() {
    const { T } = this;
    this.stairs = T.flights.map((f) => [this.cell(f.k, f.x, f.z0), this.cell(f.k + 1, f.x, f.z1)]);
    this.cars = Array.from({ length: this.n }, (_, k) => (T.lift ? this.cell(k, T.lx, T.lz, 1) : -1));
    this.up = new Map(); // cell -> [[cell, cost]]
    const join = (a, b, cost) => {
      if (a < 0 || b < 0) return;
      for (const [p, q] of [[a, b], [b, a]]) (this.up.get(p) || this.up.set(p, []).get(p)).push([q, cost]);
    };
    for (const [a, b] of this.stairs) join(a, b, 6.5);
    for (let a = 0; a < this.n; a++) for (let b = a + 1; b < this.n; b++) join(this.cars[a], this.cars[b], LIFT_COST);
    this.joins = new Uint8Array(this.per * this.n); // (the cells a flight or the car goes on from)
    for (const q of this.up.keys()) this.joins[q] = 1;
    // (the ways out of it on the ground: open cells on its rim)
    this.doors = [];
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) if ((i === 0 || j === 0 || i === this.w - 1 || j === this.h - 1) && this.open[j * this.w + i]) this.doors.push(j * this.w + i);
  }
  // m from every cell to the nearest of `goals`
  field(key, goals) {
    // (only so many made in a tick, by all who ask: until its turn comes the way from before the hole does, or none: null)
    const was = this.ways.get(key);
    if (was && (was.ver === this.ver || this.made >= 1)) return was.d;
    this.late = this.made >= 2;
    if (this.late) return null;
    this.made++;
    const { per, w, h, open, up } = this;
    const d = new Float32Array(per * this.n).fill(FAR);
    // (rings of a quarter metre, each a chain of cells: near enough to in order)
    const head = new Int32Array(RINGS).fill(-1);
    let cells = _cells, next = _next, left = 0, n = 0;
    const add = (q, v) => {
      if (n === cells.length) {
        const c = new Int32Array(n * 2), x = new Int32Array(n * 2);
        c.set(cells);
        x.set(next);
        _cells = cells = c;
        _next = next = x;
      }
      const r = ((v * 4) | 0) & (RINGS - 1);
      cells[n] = q;
      next[n] = head[r];
      head[r] = n++;
      d[q] = v;
      left++;
    };
    for (const q of goals) if (q >= 0) add(q, 0);
    for (let r = 0; left > 0; r++) for (let e; (e = head[r & (RINGS - 1)]) >= 0; ) {
      head[r & (RINGS - 1)] = next[e];
      left--;
      const p = cells[e], v = d[p];
      if (((v * 4) | 0) !== r) continue;
      const o = p % per, i = o % w, j = (o / w) | 0;
      for (let k = 0; k < 8; k++) {
        const a = DX[k], b = DZ[k], x = i + a, y = j + b;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const q = p + b * w + a, c = v + COST[k];
        if (!open[q] || c >= d[q] || (k > 3 && !(open[p + a] && open[p + b * w]))) continue;
        add(q, c);
      }
      if (this.joins[p]) for (const [q, c] of up.get(p)) if (v + c < d[q]) add(q, v + c);
    }
    if (this.ways.size >= KEEP) this.ways.delete(this.ways.keys().next().value);
    this.ways.delete(key);
    this.ways.set(key, { d, ver: this.ver });
    return d;
  }
  // (late: null only because it is not this one's turn yet)
  floorOf(y) {
    return Math.max(0, Math.min(this.n - 1, Math.round((y - this.T.y0) / this.T.storey)));
  }
  // Which way from (x, y, z) to (gx, gy, gz), or out of the door (out: true): out {x, z, m (how far it is), lift (the stop to ask for, -1)}, or null
  dir(x, y, z, gx, gy, gz, leave, out) {
    const { T } = this;
    let d;
    this.late = false;
    if (leave) d = this.field('out', this.doors);
    else {
      const [lx, lz] = this.local(gx, gz);
      const g = this.cell(this.floorOf(gy), lx, lz, 5);
      if (g < 0) return null;
      d = this.field(g, [g]);
    }
    if (!d) return null;
    const [lx, lz] = this.local(x, z);
    out.lift = -1;
    const to = (ax, az, m) => {
      const [wx, wz] = this.world2(ax, az), l = Math.hypot(wx - x, wz - z) || 1;
      out.x = (wx - x) / l;
      out.z = (wz - z) / l;
      out.m = m;
      return out;
    };
    // on a flight: on up it or down it, whichever way is the shorter
    const k0 = Math.floor((y - T.y0 + 0.2) / T.storey), h0 = y - T.y0 - k0 * T.storey;
    for (let i = 0; i < T.flights.length; i++) {
      const f = T.flights[i], n = f.k;
      if ((n !== k0 && n !== k0 - 1) || Math.abs(lx - f.x) > 0.95 || lz < Math.min(f.z0, f.z1) + 0.3 || lz > Math.max(f.z0, f.z1) - 0.3) continue;
      // (its first tread, or its last, is as high as the floor it leads from: one is on it all the same, once off the landing)
      const end = n === k0 ? f.z0 : f.z1, off = Math.abs(lz - end);
      if (!(n === k0 && h0 > 0.15) && !(h0 < 0.2 && off > 0.5 && off < 1.3)) continue;
      const [a, b] = this.stairs[i], up = d[b] < d[a];
      return to(f.x, (up ? f.z1 : f.z0) + Math.sign(up ? f.z1 - f.z0 : f.z0 - f.z1) * 0.2, Math.min(d[a], d[b]));
    }
    const k = this.floorOf(y);
    let p = this.cell(k, lx, lz, 3);
    if (p < 0 || d[p] >= FAR) return null;
    const m = d[p];
    // in the car, and the way goes by it: the stop to ask for
    if (T.lift && (p === this.cars[k] || (Math.abs(lx - T.lx) < 1 && Math.abs(lz - T.lz) < 1))) {
      const c = this.cars[k];
      for (let a = 0; a < this.n; a++) if (a !== k && this.cars[a] >= 0 && Math.abs(d[this.cars[a]] + LIFT_COST - d[c]) < 0.3) {
        out.lift = a;
        return to(T.lx, T.lz, m);
      }
    }
    // a few cells on down the field, as far as it is straight
    let q = p;
    for (let n = 0; n < 3; n++) {
      const kk = (q / this.per) | 0, o = q - kk * this.per, i = o % this.w, j = (o / this.w) | 0;
      let best = -1, bv = d[q];
      for (const [a, b] of NEXT) {
        const u = i + a, v = j + b;
        if (u < 0 || v < 0 || u >= this.w || v >= this.h) continue;
        const e = q + b * this.w + a;
        if (d[e] < bv && !(a && b && !(this.open[q + a] && this.open[q + b * this.w]))) [bv, best] = [d[e], e];
      }
      // (the next thing is a flight, or the car)
      for (const [e] of this.up.get(q) || []) if (d[e] + 0.01 < bv && ((e / this.per) | 0) !== k) {
        const s = this.stairs.findIndex(([a, b]) => (a === q && b === e) || (b === q && a === e));
        if (s >= 0 && n === 0) {
          const fl = T.flights[s];
          return to(fl.x, (fl.z0 + fl.z1) / 2, m);
        }
        best = -1;
      }
      if (best < 0) break;
      q = best;
    }
    const o = q % this.per;
    return to(-T.hw + ((o % this.w) + 0.5) * S, -T.hd + (((o / this.w) | 0) + 0.5) * S, m);
  }
  // A wall of it has been holed at a height between y0 and y1: the cells round there are looked at again, a floor at a time (work)
  patch(x, z, y0 = -1e9, y1 = 1e9) {
    if (!this.has(x, z, 1.5)) return;
    const [lx, lz] = this.local(x, z), i0 = Math.floor((lx + this.T.hw) / S), j0 = Math.floor((lz + this.T.hd) / S);
    for (let k = 0; k < this.n; k++) {
      const y = this.T.y0 + k * this.T.storey;
      if (y1 < y - 0.3 || y0 > y + 1.8 || this.holes.some(([a, b, c]) => a === k && Math.abs(b - i0) < 3 && Math.abs(c - j0) < 3)) continue;
      this.holes.push([k, i0, j0]);
    }
  }
  // once a tick
  work() {
    this.made = 0;
    const h = this.holes.shift();
    if (!h) return;
    const [k, i0, j0] = h;
    let changed = false;
    for (let j = Math.max(0, j0 - 6); j <= Math.min(this.h - 1, j0 + 6); j++) for (let i = Math.max(0, i0 - 6); i <= Math.min(this.w - 1, i0 + 6); i++) {
      const q = k * this.per + j * this.w + i, was = this.open[q];
      this.look(this.world, this.T, k, i, j);
      if (this.open[q] !== was) changed = true;
    }
    if (!changed) return;
    this.link();
    this.ver++;
  }
}
