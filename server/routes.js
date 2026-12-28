// The ways to a few fixed places over a whole battlefield (Conquest: its flags and bases), worked out once for the match's world
// and shared by every bot: following one is a look at the cells round its feet. Two of each: on foot, and with room for a car.
// (nav.js makes a field for every goal that moves, over the 144 m round it: the dead's, and what a bot fights beside.)
import { WATER_LEVEL } from '../shared/constants.js';

const CELLS = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];
const FAR = 65535;
const shutOr = (v) => v !== 0;

export class Routes {
  // goals: [{ x, z }]; the field: from (x0, z0) to (x1, z1), in metres
  constructor(nav, goals, [x0, z0, x1, z1]) {
    this.nav = nav;
    this.x0 = Math.floor(x0);
    this.z0 = Math.floor(z0);
    this.w = Math.ceil(x1 - x0);
    this.h = Math.ceil(z1 - z0);
    const n = this.w * this.h;
    this.shut = new Uint8Array(n); // 1: nobody walks there. 2: nor is there room for a car
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) if (nav.isBlocked(this.x0 + i + 0.5, this.z0 + j + 0.5)) this.shut[j * this.w + i] = 1;
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      if (this.shut[j * this.w + i] !== 1) continue;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        const q = (j + b) * this.w + i + a;
        if (i + a >= 0 && i + a < this.w && j + b >= 0 && j + b < this.h && a * a + b * b < 6 && !this.shut[q]) this.shut[q] = 2;
      }
    }
    // (over open country: no car goes along the water's edge or up a bank; a bridge's deck is as good as a road)
    const W = nav.world;
    if (W.turbines) for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const q = j * this.w + i;
      if (shutOr(this.shut[q])) continue;
      const x = this.x0 + i + 0.5, z = this.z0 + j + 0.5;
      if (nav.deck.has((Math.floor(z) + nav.half) * nav.size + Math.floor(x) + nav.half)) continue;
      const y = W.heightAt(x, z);
      if (y < WATER_LEVEL + 0.4 || Math.hypot(W.heightAt(x + 1, z) - W.heightAt(x - 1, z), W.heightAt(x, z + 1) - W.heightAt(x, z - 1)) > 1.15) this.shut[q] = 2;
    }
    // the height one walks at, by a bridge: its deck is not to be got onto from the water under it, nor off it over the side
    this.lev = null;
    if (nav.deck.size) {
      this.lev = new Float32Array(n).fill(NaN);
      for (const [c, y] of nav.deck) {
        const i = (c % nav.size) - nav.half - this.x0, j = Math.floor(c / nav.size) - nav.half - this.z0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          if (i + a < 0 || j + b < 0 || i + a >= this.w || j + b >= this.h) continue;
          const q = (j + b) * this.w + i + a, own = nav.deck.get(c + b * nav.size + a);
          if (!a && !b) this.lev[q] = y;
          else if (own === undefined) this.lev[q] = W.heightAt(this.x0 + i + a + 0.5, this.z0 + j + b + 0.5);
        }
      }
    }
    this.goals = goals;
    this.foot = goals.map((g) => this.solve(g, false));
    this.car = [];
    this.todo = []; // (ways being made shorter: open, work)
  }
  // where each of the goals is driven to
  roads(goals) {
    this.car = goals.map((g) => this.solve(g, true));
  }
  // A way has been opened (nav.patch has seen to the grid): the cells round (x, z) looked at again, and from them every field made
  // shorter as far as that goes
  open(x, z, r) {
    const { w, shut, nav } = this;
    const i0 = Math.max(2, Math.floor(x - r) - this.x0), i1 = Math.min(w - 3, Math.ceil(x + r) - this.x0);
    const j0 = Math.max(2, Math.floor(z - r) - this.z0), j1 = Math.min(this.h - 3, Math.ceil(z + r) - this.z0);
    if (i0 > i1 || j0 > j1) return;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) shut[j * w + i] = nav.isBlocked(this.x0 + i + 0.5, this.z0 + j + 0.5) ? 1 : 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const p = j * w + i;
      if (shut[p]) continue;
      for (let b = -2; b <= 2 && !shut[p]; b++) for (let a = -2; a <= 2; a++) if (a * a + b * b < 6 && shut[p + b * w + a] === 1) shut[p] = 2;
    }
    const seeds = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) seeds.push(j * w + i);
    // (a ripple across the whole field can take a while: it is let run on a little each tick, work. What is not reached yet goes the old way)
    for (const d of this.foot) if (d) this.todo.push(this.relax(d, seeds, false));
    for (const d of this.car) this.todo.push(this.relax(d, seeds, true));
  }
  // some of what is left to do, for about ms: whether all of it is done
  work(ms) {
    const t = performance.now();
    while (this.todo.length) {
      if (this.todo[0].next().done) this.todo.shift();
      if (performance.now() - t > ms) break;
    }
    return !this.todo.length;
  }
  * relax(d, seeds, car) {
    let did = 0;
    const { w } = this;
    let list = seeds.filter((p) => d[p] !== FAR);
    // (what stands in the opening's own cells may still be FAR: it is reached from beside it)
    for (let round = 0; list.length && round < 4000; round++) {
      const next = new Set();
      for (const p of list) {
        if (++did % 250 === 0) yield;
        const i = p % w, j = (p / w) | 0;
        if (i < 1 || j < 1 || i >= w - 1 || j >= this.h - 1) continue;
        for (const [a, c, cost] of CELLS) {
          const q = p + c * w + a;
          if (d[p] + cost >= d[q] || !this.step(p, i, j, a, c, car)) continue;
          d[q] = d[p] + cost;
          next.add(q);
        }
      }
      list = [...next];
    }
  }
  // may one go from cell p (i, j) to the one (a, c) beside it?
  step(p, i, j, a, c, car) {
    const { w, shut, nav } = this;
    const q = p + c * w + a;
    if (shut[q] === 1 || (car && shut[q])) return false;
    if (a && c && (shut[p + a] === 1 || shut[p + c * w] === 1)) return false;
    if (this.lev && Math.abs(this.lev[p] - this.lev[q]) > 0.7) return false;
    // (a wall thinner than a cell is no cell of its own: the step is tried where the grid says one is near)
    return !nav.nearWall[Math.floor(this.z0 + j + nav.half) * nav.size + Math.floor(this.x0 + i + nav.half)] || nav.segClear(this.x0 + i + 0.5, this.z0 + j + 0.5, this.x0 + i + a + 0.5, this.z0 + j + c + 0.5);
  }
  at(x, z) {
    const i = Math.floor(x) - this.x0, j = Math.floor(z) - this.z0;
    return i < 1 || j < 1 || i >= this.w - 1 || j >= this.h - 1 ? -1 : j * this.w + i;
  }
  // how far every cell is from the goal, in tenths of a metre: Dijkstra with a ring of buckets
  solve(goal, car) {
    const { w } = this;
    const d = new Uint16Array(w * this.h).fill(FAR);
    const from = this.at(goal.x, goal.z);
    const ring = Array.from({ length: 16 }, () => []);
    d[from] = 0;
    ring[0].push(from);
    let left = 1;
    for (let cur = 0; left > 0 && cur < FAR - 20; cur++) {
      const b = ring[cur & 15];
      if (!b.length) continue;
      ring[cur & 15] = [];
      left -= b.length;
      for (const p of b) {
        if (d[p] !== cur) continue;
        const i = p % w, j = (p / w) | 0;
        if (i < 1 || j < 1 || i >= w - 1 || j >= this.h - 1) continue;
        for (const [a, c, cost] of CELLS) {
          const q = p + c * w + a;
          const nd = cur + cost;
          if (nd >= d[q] || !this.step(p, i, j, a, c, car)) continue;
          d[q] = nd;
          ring[nd & 15].push(q);
          left++;
        }
      }
    }
    return d;
  }
  // The way to a goal of the moment (commandmatch.js), found from it outwards a little at a time - whoever is near has it at once - into
  // d, which is there to be used from the start: a generator, run by whoever asked
  * spread(goal, d) {
    const { w } = this;
    d.fill(FAR);
    const from = this.at(goal.x, goal.z);
    if (from < 0) return;
    const ring = Array.from({ length: 16 }, () => []);
    d[from] = 0;
    ring[0].push(from);
    let left = 1, did = 0;
    for (let cur = 0; left > 0 && cur < FAR - 20; cur++) {
      const b = ring[cur & 15];
      if (!b.length) continue;
      ring[cur & 15] = [];
      left -= b.length;
      for (const p of b) {
        if (d[p] !== cur) continue;
        if (++did % 400 === 0) yield cur;
        const i = p % w, j = (p / w) | 0;
        if (i < 1 || j < 1 || i >= w - 1 || j >= this.h - 1) continue;
        for (const [a, c, cost] of CELLS) {
          const q = p + c * w + a, nd = cur + cost;
          if (nd >= d[q] || !this.step(p, i, j, a, c, false)) continue;
          d[q] = nd;
          ring[nd & 15].push(q);
          left++;
        }
      }
    }
  }
  // m from (x, z) to goal k (Infinity: there is no way)
  dist(k, x, z, car = false) {
    const p = this.at(x, z);
    const v = p < 0 ? FAR : (car ? this.car : this.foot)[k][p];
    return v === FAR ? Infinity : v / 10;
  }
  // the spot `ahead` cells further on along the way from (x, z) to goal k, or null: off the field, or no way from here
  next(k, x, z, ahead, car = false, out = {}) {
    const d = (car ? this.car : this.foot)[k];
    let p = this.at(x, z);
    if (p < 0) return null;
    const { w } = this;
    if (d[p] === FAR) {
      // (in a cell that is shut: the nearest that is not)
      let best = -1;
      for (let c = -4; c <= 4; c++) for (let a = -4; a <= 4; a++) {
        const q = p + c * w + a;
        if (q > 0 && q < d.length && d[q] !== FAR && (best < 0 || a * a + c * c < best)) {
          best = a * a + c * c;
          out.x = (q % w) + this.x0 + 0.5;
          out.z = ((q / w) | 0) + this.z0 + 0.5;
        }
      }
      return best < 0 ? null : out;
    }
    let good = -1;
    for (let n = 0; n < ahead && d[p] > 0; n++) {
      let b = p;
      const i = p % w, j = (p / w) | 0;
      // (never through a wall thinner than a cell, whatever the cell behind it says)
      for (const [a, c] of CELLS) if (d[p + c * w + a] < d[b] && this.step(p, i, j, a, c, car)) b = p + c * w + a;
      if (b === p) break;
      p = b;
      if (n > 0 && !car && !this.nav.bodyClear(x, z, (p % w) + this.x0 + 0.5, ((p / w) | 0) + this.z0 + 0.5)) break;
      good = p;
    }
    if (good < 0) return null;
    out.x = (good % w) + this.x0 + 0.5;
    out.z = ((good / w) | 0) + this.z0 + 0.5;
    return out;
  }
}
