// The traffic of Patrol (server/patrol/patrolmatch.js): every car on a lane (shared/patrol/roads.js), so many metres along it and so many to the
// side, looking to whoever is ahead of it, the light, and the bend after. Who sits in one, and what they have to hide, is people.js's.
import { along, lightOf, LANE } from '../../shared/patrol/roads.js';
import { CAR, LENGTH } from '../../shared/patrol/patrol.js';

const MPH = 0.44704;
const BACK = 4; // m kept to whoever is ahead, standing
const KERBSIDE = LANE / 2 + 1.15; // m to the right of a lane's middle that a car stands at the kerb

export class Traffic {
  constructor(net, rng, make) {
    this.net = net;
    this.rng = rng;
    this.make = make; // (what a new car is: people.js)
    this.cars = [];
    this.t = 0;
    this.nextId = 1;
    this.occ = net.lanes.map(() => []);
    this.ways = new Map(); // a lane -> how far every other is from it, in seconds
    this.ins = Object.values(net.nodes).filter((n) => n.edge && n.out.length).flatMap((n) => n.out);
    this.spawnT = 0;
  }
  add(o) {
    const c = { id: this.nextId, lane: 0, s: 0, v: 0, lat: 0, latTo: 0, path: [], state: 'drive', x: 0, y: 0, z: 0, yaw: 0, brake: false, pace: 1, len: LENGTH[o.type] || 4.5, dist: null, dest: null, yieldT: 0, still: 0, ...o };
    this.nextId = (this.nextId % 60000) + 1;
    this.cars.push(c);
    this.put(c);
    c.yaw = c.yawTo;
    return c;
  }
  drop(c) {
    c.gone = true;
    const i = this.cars.indexOf(c);
    if (i >= 0) this.cars.splice(i, 1);
  }
  get(id) {
    return this.cars.find((c) => c.id === id) || null;
  }
  // so many on the road to begin with, and as many again as leave it
  fill(n) {
    const L = this.net.lanes.filter((l) => !l.link && l.len > 30);
    for (let k = 0; this.cars.length < n && k < n * 6; k++) {
      const l = L[Math.floor(this.rng() * L.length)], s = 6 + this.rng() * (l.len - 14);
      if (this.cars.some((c) => c.lane === l.id && Math.abs(c.s - s) < 11)) continue;
      this.add({ ...this.make(), lane: l.id, s, v: l.v * 0.7 });
    }
  }
  feed(n, dt) {
    if ((this.spawnT -= dt) > 0 || this.cars.length >= n) return;
    this.spawnT = 0.6;
    const l = this.net.lanes[this.ins[Math.floor(this.rng() * this.ins.length)]];
    if (this.cars.some((c) => c.lane === l.id && c.s < 22)) return;
    this.add({ ...this.make(), lane: l.id, s: 1, v: l.v * 0.8 });
  }
  // seconds from every lane to the beginning of lane `to`
  way(to) {
    let d = this.ways.get(to);
    if (d) return d;
    const { lanes } = this.net, left = [to];
    d = new Float32Array(lanes.length).fill(1e6);
    d[to] = 0;
    while (left.length) {
      const i = left.shift();
      for (const p of lanes[i].prev) {
        const v = d[i] + lanes[p].len / lanes[p].v + (lanes[p].link && lanes[p].turn === 'l' ? 2 : 0);
        if (v < d[p] - 1e-3) (d[p] = v), left.push(p);
      }
    }
    this.ways.set(to, d);
    return d;
  }
  // c is to drive to spot s of lane `to`; done(c) when it is there
  send(c, to, s, done = null) {
    c.dest = { lane: to, s: Math.max(3, Math.min(this.net.lanes[to].len - 3, s)), done };
    c.path.length = 0;
  }
  // the lane or link after l, as c would have it
  after(c, l) {
    if (!l.next.length) return null;
    if (l.link) return l.next[0];
    const { lanes } = this.net;
    if (c.dest) {
      const d = this.way(c.dest.lane);
      return l.next.reduce((a, b) => (d[lanes[b].next[0]] + lanes[b].len * 0.05 < d[lanes[a].next[0]] + lanes[a].len * 0.05 ? b : a));
    }
    // (left to itself: straight on, more often than not; whoever runs, any way at all)
    const w = l.next.map((n) => {
      const k = lanes[n], to = lanes[k.next[0]];
      return (k.turn === 's' ? 1.6 : 0.7) * (to.ramp ? 0.7 : 1) * (this.net.nodes[to.to].edge ? (c.stays ? 0.0001 : 0.5) : 1) * (c.state === 'flee' ? 0.5 + this.rng() : 1);
    });
    let r = this.rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) if ((r -= w[i]) <= 0) return l.next[i];
    return l.next[0];
  }
  ahead(c) {
    while (c.path.length < 4) {
      const l = this.net.lanes[c.path.length ? c.path[c.path.length - 1] : c.lane], n = this.after(c, l);
      if (n === null) break;
      c.path.push(n);
    }
    return c.path;
  }
  put(c) {
    const l = this.net.lanes[c.lane], q = along(l, c.s, (c.q ||= {}));
    c.x = q.x - q.dz * c.lat;
    c.y = q.y;
    c.z = q.z + q.dx * c.lat;
    c.dx = q.dx;
    c.dz = q.dz;
    c.slope = q.slope;
    c.yawTo = Math.atan2(-q.dx, -q.dz);
  }
  // a spot in a car's own frame: so far ahead of its middle, so far to its right
  spot(c, ahead, right) {
    return { x: c.x + c.dx * ahead - c.dz * right, z: c.z + c.dz * ahead + c.dx * right };
  }

  step(dt) {
    this.t += dt;
    const { lanes } = this.net, occ = this.occ;
    for (const o of occ) o.length = 0;
    for (const c of this.cars) occ[c.lane].push(c);
    for (const o of occ) if (o.length > 1) o.sort((a, b) => a.s - b.s);
    // way for the blue lights
    for (const e of this.cars) {
      if (!e.siren || e.v < 3) continue;
      for (const c of this.cars) {
        if (c === e || c.siren || c.state !== 'drive') continue;
        const x = c.x - e.x, z = c.z - e.z, f = x * e.dx + z * e.dz;
        if (f > -4 && f < 55 && Math.abs(-x * e.dz + z * e.dx) < 9 && c.dx * e.dx + c.dz * e.dz > 0.4 && Math.abs(c.y - e.y) < 2) c.yieldT = 1.4;
      }
    }
    for (const c of [...this.cars]) this.drive(c, dt);
  }

  drive(c, dt) {
    const { lanes } = this.net;
    if (c.state === 'free') return; // (steered by somebody: hands.js)
    if (c.state === 'stopped' || c.state === 'crashed') {
      c.v = Math.max(0, c.v - 7 * dt);
      c.brake = c.state === 'stopped' && !c.off;
      if (c.v > 0) this.move(c, dt);
      return;
    }
    let l = lanes[c.lane];
    const hot = !!c.siren, runs = c.state === 'flee', bold = hot || runs, path = this.ahead(c);
    c.yieldT = Math.max(0, c.yieldT - dt);
    // ---- how fast it would go
    let want = l.v * c.pace * (hot ? 1.55 : runs ? 1.75 : 1);
    if (l.link && !l.hw) want = l.v * (bold ? 1.45 : 1);
    if (c.yieldT > 0) want = Math.min(want, 5);
    if (c.slow !== undefined) want = Math.min(want, c.slow);
    const acc = bold ? 5 : c.type === CAR.TRUCK ? 1.4 : 2.3, dec = bold ? 7 : 3.4;
    let room = l.len - c.s, gap = 1e9, gv = 0;
    const block = (d, v = 0) => {
      if (d < gap) (gap = d), (gv = v);
    };
    // whoever is ahead of it in lane i, from s on; far: m to the lane's beginning
    let tailed = false; // (who it is after is right ahead: it stays behind them)
    const lead = (i, s, far) => {
      for (const o of this.occ[i]) {
        if (o === c || o.gone || o.s <= s || (o !== c.tail && Math.abs(o.lat - c.lat) > 1.75)) continue;
        if (o === c.tail) tailed = true;
        else if (hot && c.tail && !c.dest?.close) continue;
        block(far + o.s - (o.len + c.len) / 2, o.v);
        return true;
      }
      return false;
    };
    let found = lead(c.lane, c.s, -c.s);
    // ---- the light, the junction kept clear, the bend
    if (!l.link && c.path.length) {
      const k = lanes[path[0]], after = lanes[k.next[0]], shows = lightOf(this.net, l, this.t), stop = room - 1.2 - c.len / 2;
      // (told to pull over with a red in front of them: through it, if nobody is crossing)
      const waved = c.hunted && stop < 6 && this.net.nodes[l.to].in.every((i) => lanes[i].next.every((n) => !this.occ[n].length));
      if (shows && !waved && !(bold && room < 14 && (want = Math.min(want, 9))) && !(c.jumps && shows === 2 && this.rng() < 0.4)) {
        if (stop > -1 && (shows === 2 ? !bold : (c.v * c.v) / (2 * dec) < stop)) block(stop + BACK, 0);
      }
      if (!bold && !k.hw && stop > -1) {
        const last = this.occ[after.id][0];
        if (last && last.s < last.len / 2 + c.len + 3 && last.v < 2 && Math.abs(last.lat) < 1.7) block(stop + BACK, 0);
      }
    }
    let far = room;
    for (let i = 0; i < path.length && far < 90; i++) {
      const k = lanes[path[i]], v = k.v * (bold ? 1.45 : 1) * (k.link && !k.hw ? 1 : c.pace * (runs ? 1.75 : hot ? 1.55 : 1));
      if (v < want) want = Math.min(want, Math.sqrt(v * v + 2 * dec * 0.75 * Math.max(0, far - 1)));
      if (!found) found = lead(k.id, -1, far);
      far += k.len;
    }
    // ---- joining the highway: in behind whoever gets there first
    const j = l.link ? l : lanes[path[0]];
    if (j && this.net.nodes[j.node]?.hw) {
      const mine = (l.link ? 0 : room) + j.len - (l.link ? c.s : 0);
      if (mine < 45) for (const p of lanes[j.next[0]].prev) {
        if (p === j.id) continue;
        for (const [i, off] of [[p, 0], [lanes[p].prev[0], lanes[p].len]]) for (const o of this.occ[i]) {
          const his = off + lanes[i].len - o.s, d = mine - his;
          if (his > 45 || (o.path[0] !== undefined && i !== p && o.path[0] !== p)) continue;
          if (d > 0 || (d === 0 && o.id < c.id)) block(d - (o.len + c.len) / 2 + 1, o.v);
        }
      }
    }
    // ---- where it is bound
    if (c.dest) {
      const D = c.dest;
      if (c.lane === D.lane && c.s < D.s + 1) {
        const d = D.s - c.s;
        want = Math.min(want, Math.sqrt(2 * dec * 0.6 * Math.max(0, d)) + 0.6);
        if (d < 26 && !D.through) c.latTo = KERBSIDE;
        if (d < 1.2) {
          c.dest = null;
          if (!D.through) c.v = Math.min(c.v, 1);
          D.done?.(c);
          return;
        }
      }
    }
    // past somebody who has made way
    if (hot && gap < 40 && !c.dest?.close && !tailed) (c.latTo = -1.3), (gap = 1e9);
    else if (hot && !c.dest) c.latTo = -0.6;
    // ---- the pedals (the intelligent driver's)
    const T = bold ? 0.7 : 1.3, dv = c.v - gv, s1 = BACK * (bold ? 0.6 : 1) + Math.max(0, c.v * T + (c.v * dv) / (2 * Math.sqrt(acc * dec)));
    let a = acc * (1 - Math.pow(c.v / Math.max(0.5, want), 4) - (gap < 200 ? Math.pow(s1 / Math.max(0.6, gap), 2) : 0));
    a = Math.max(-9, Math.min(acc, a));
    c.brake = a < -0.7 || (c.v < 0.4 && gap < 12);
    c.v = Math.max(0, c.v + a * dt);
    c.still = c.v < 0.3 ? c.still + dt : 0;
    this.move(c, dt);
    void l;
  }
  move(c, dt) {
    const { lanes } = this.net;
    if (c.dest === null && c.state === 'drive') c.latTo = c.yieldT > 0 ? 2.1 : c.siren ? c.latTo : c.drunk ? Math.sin(this.t * 0.9 + c.id) * 0.85 + Math.sin(this.t * 0.37) * 0.5 : 0;
    const d = c.latTo - c.lat, side = Math.max(-1, Math.min(1, d)) * Math.min(1.9, c.v * 0.28) * dt;
    c.lat += Math.abs(side) > Math.abs(d) ? d : side;
    c.s += c.v * dt;
    for (let l = lanes[c.lane]; c.s >= l.len; l = lanes[c.lane]) {
      const n = c.path.shift() ?? this.after(c, l);
      if (n === null || n === undefined) {
        c.s = l.len;
        c.left = true; // (out of the city)
        break;
      }
      c.s -= l.len;
      c.lane = n;
    }
    this.put(c);
    // (the nose goes with it as it moves over)
    const lean = c.v > 0.5 ? Math.max(-0.3, Math.min(0.3, (side / dt / Math.max(2, c.v)) * 1.1)) : 0, to = c.yawTo - lean;
    c.yaw += Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)) * Math.min(1, dt * (c.v < 0.3 ? 0 : 7));
  }
  mph(c) {
    return Math.round(c.v / MPH);
  }
  // m of kerb ahead of c that nothing stands on, as { lane, s }: where it can be pulled over
  kerb(c, from = 14) {
    const { lanes } = this.net;
    let far = lanes[c.lane].len - c.s;
    const ok = (l, s) => !l.link && s > 14 && s < l.len - 6 && !this.cars.some((o) => o !== c && o.lane === l.id && o.lat > 1.5 && Math.abs(o.s - s) < 16);
    for (let s = c.s + from; s < lanes[c.lane].len; s += 4) if (ok(lanes[c.lane], s)) return { lane: c.lane, s };
    for (const i of this.ahead(c)) {
      for (let s = Math.max(14, from - far); s < lanes[i].len; s += 4) if (ok(lanes[i], s)) return { lane: i, s };
      far += lanes[i].len;
    }
    return null;
  }
}
