// The long ways over the island (shared/pelican.js), for the bots: the ground in squares of S metres, made out of nav.js's one-metre map, and on
// demand how far every one of them is from somewhere. A bot goes by this till it is near, then by nav.js's own; through a house by towernav.js,
// under the ground by minenav.js.
import { WATER_LEVEL } from '../shared/constants.js';

const S = 3, FAR = 65535, KEEP = 220;
const HUB = 4; // squares: ways are worked out to one spot in every so many, and from there on nav.js knows better anyway
const A_TICK = 2; // ways worked out in one go of the bots', at the most: the others wait for theirs
const NEXT = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];

export class IsleNav {
  constructor(nav, [x0, z0, x1, z1]) {
    this.nav = nav;
    this.x0 = x0;
    this.z0 = z0;
    this.w = Math.ceil((x1 - x0) / S);
    this.h = Math.ceil((z1 - z0) / S);
    const { w, h } = this, W = nav.world, at = (this.at = new Float32Array(w * h * 2)); // (where one stands in each: its middle, or beside what is in it)
    this.open = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const q = j * w + i;
      for (const [a, b] of [[1.5, 1.5], [0.5, 1.5], [2.5, 1.5], [1.5, 0.5], [1.5, 2.5], [0.5, 0.5], [2.5, 2.5], [0.5, 2.5], [2.5, 0.5]]) {
        const x = x0 + i * S + a, z = z0 + j * S + b;
        if (nav.isBlocked(x, z) || W.heightAt(x, z) < WATER_LEVEL + 0.2) continue;
        this.open[q] = 1;
        at[q * 2] = x;
        at[q * 2 + 1] = z;
        break;
      }
    }
    // (which of its neighbours can be walked to from it)
    this.ways = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const q = j * w + i;
      if (!this.open[q]) continue;
      NEXT.forEach(([a, b], k) => {
        const p = (j + b) * w + i + a;
        if (i + a < 0 || j + b < 0 || i + a >= w || j + b >= h || !this.open[p]) return;
        if (Math.abs(W.heightAt(at[q * 2], at[q * 2 + 1]) - W.heightAt(at[p * 2], at[p * 2 + 1])) < S * 1.5 && nav.segClear(at[q * 2], at[q * 2 + 1], at[p * 2], at[p * 2 + 1])) this.ways[q] |= 1 << k;
      });
    }
    this.fields = new Map();
    this._q = new Int32Array(w * h * 4);
  }
  cell(x, z, reach = 4) {
    const i0 = Math.floor((x - this.x0) / S), j0 = Math.floor((z - this.z0) / S);
    let best = -1, bd = 1e9;
    for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) {
      const i = i0 + a, j = j0 + b, d = a * a + b * b;
      if (d >= bd || i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
      const q = j * this.w + i;
      if (this.ways[q]) [bd, best] = [d, q];
    }
    return best;
  }
  // m x 10 / S from everywhere to the cell
  field(goal) {
    let d = this.fields.get(goal);
    if (d) return d;
    const { w, ways, _q } = this, n = ways.length;
    d = new Uint16Array(n).fill(FAR);
    d[goal] = 0;
    let head = 0, tail = 0;
    _q[tail++] = goal;
    // (a ring that settles: steps cost 10 or 14, so nothing is queued much out of its turn)
    while (head !== tail) {
      const q = _q[head++];
      if (head === _q.length) head = 0;
      for (let k = 0; k < 8; k++) {
        if (!(ways[q] & (1 << k))) continue;
        const p = q + NEXT[k][1] * w + NEXT[k][0], c = d[q] + NEXT[k][2];
        if (c >= d[p]) continue;
        d[p] = c;
        _q[tail++] = p;
        if (tail === _q.length) tail = 0;
      }
    }
    if (this.fields.size >= KEEP) this.fields.delete(this.fields.keys().next().value);
    this.fields.set(goal, d);
    return d;
  }
  // m on foot, Infinity: there is no way
  dist(x, z, gx, gz) {
    const a = this.cell(x, z), b = this.cell(gx, gz);
    if (a < 0 || b < 0) return Infinity;
    const v = this.field(b)[a];
    return v === FAR ? Infinity : (v * S) / 10;
  }
  // the one square a way is worked out to, for all of those round it that can be walked to from it
  hub(q) {
    const { w } = this, i = q % w, j = (q / w) | 0, k = ((j / HUB) | 0) * w + ((i / HUB) | 0), was = (this.hubs ||= new Map()).get(k) || [];
    const own = was.find((h) => this.near(h, q));
    if (own !== undefined) return own;
    was.push(q);
    this.hubs.set(k, was);
    return q;
  }
  // (a few steps from one to the other, and no more)
  near(a, b) {
    let q = [a];
    const seen = new Set(q);
    for (let n = 0; n < HUB + 3 && q.length; n++) {
      if (seen.has(b)) return true;
      const more = [];
      for (const c of q) for (let k = 0; k < 8; k++) if (this.ways[c] & (1 << k)) {
        const p = c + NEXT[k][1] * this.w + NEXT[k][0];
        if (!seen.has(p)) seen.add(p), more.push(p);
      }
      q = more;
    }
    return seen.has(b);
  }
  // a spot `steps` squares on along the way, seen in a straight line: out { x, z }; null: there is no way; false: not yet
  next(x, z, gx, gz, steps, out) {
    let b = this.cell(gx, gz), q = this.cell(x, z, 2);
    if (b < 0 || q < 0) return null;
    b = this.hub(b);
    if (!this.fields.has(b)) {
      if (this.madeAt !== this.tick) (this.madeAt = this.tick), (this.made = 0);
      if (this.made++ >= A_TICK) return false;
    }
    const d = this.field(b);
    if (d[q] === FAR) return null;
    let last = q;
    for (let n = 0; n < steps && d[q]; n++) {
      let best = -1, bv = d[q];
      for (let k = 0; k < 8; k++) if (this.ways[q] & (1 << k)) {
        const p = q + NEXT[k][1] * this.w + NEXT[k][0];
        if (d[p] < bv) [bv, best] = [d[p], p];
      }
      if (best < 0) break;
      q = best;
      if (n > 0 && !this.nav.segClear(x, z, this.at[q * 2], this.at[q * 2 + 1])) break;
      last = q;
    }
    out.x = this.at[last * 2];
    out.z = this.at[last * 2 + 1];
    return out;
  }
}
