// Patrol (shared/patrol/patrol.js; map 9): the night of a small city's police. The person playing is dispatch, and on no street: they send the units,
// and what an officer does when they get there is the officer's own (people.js: temper, nerves, how the night has gone). What happens at a
// kerb is written as it goes, a scene at a time (scenes.js); here is who is about, the calls, the orders, the shift and the wire.
import { S2C, Writer } from '../../shared/protocol.js';
import { MODE } from '../../shared/deathmatch.js';
import { mulberry32 } from '../../shared/rng.js';
import { roadNet } from '../../shared/patrol/city.js';
import { nearestLane, placeName, HALF_ROAD } from '../../shared/patrol/roads.js';
import { UNITS, PMSG, ORDER, CAR, CAR_NAME, PAINT, POSE, WHO, SHIFT, DIAL, DEED } from '../../shared/patrol/patrol.js';
import { Deathmatch } from '../deathmatch.js';
import { Traffic } from './traffic.js';
import { createPeople, moodOf, toneOf, feel } from './people.js';
import { line } from './lines.js';
import { scenes } from './scenes.js';
import { gunfight } from './gunfight.js';
import { jail } from './jail.js';
import { gangs } from './gangs.js';
import { hands } from './hands.js';

const CARS = [18, 38, 60, 76, 92]; // on the road at once, by the dial
const PACE = [0, 0.5, 1, 2, 4]; // how fast the night goes
const MOODS = ['polite', 'nervous', 'chatty', 'rude', 'quiet'];
const REST = 28; // s the figures of a shift stand before the next one begins
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class PatrolMatch extends Deathmatch {
  constructor(game) {
    super(game, MODE.PATROL);
    this.rules = { ...this.rules, SIDE: 0, TIME: 36000, RESPAWN: 5 };
    this.net = roadNet();
    this.dials = [2, 2, 2, 2, 2, 2]; // (DIAL)
    this.slow = +(process.env.PATROL_SLOW || 1); // (to be filmed)
    this.cells = [];
    this.ward = []; // in hospital, on their way to a cell
    this.wanted = [];
    this.inmates = 0;
    this.known = new Map(); // a connection -> what it has been told of (ids)
  }
  nextSeed() {
    return this.g.seed;
  }
  begin() {
    super.begin();
    this.shift = (this.shift || 0) + 1;
    this.open();
  }
  // a new shift
  open() {
    const g = this.g, rng = (this.rng = mulberry32((g.seed ^ (this.shift * 7919) ^ Math.floor(g.rng() * 1e9)) >>> 0));
    this.folk = createPeople(rng, (k) => this.dials[k]);
    this.fire = null;
    this.traffic = new Traffic(this.net, rng, () => this.folk.car());
    this.people = new Map();
    this.nextP = 1;
    this.jobs = new Set();
    this.later = [];
    this.mine = null;
    this.jobOn = null;
    this.things = []; // what lies about: { id, k, x, y, z, yaw, t }
    this.calls = [];
    this.callId = 1;
    this.callT = 14;
    this.t = 0;
    this.trust = 70;
    this.safe = 70;
    this.tally_ = { stops: 0, tickets: 0, warnings: 0, arrests: 0, chases: 0, shootings: 0, fallen: 0, dead: 0, saved: 0, calls: 0 };
    this.sum = null;
    this.known.clear();
    this.traffic.fill(CARS[this.dials[DIAL.TRAFFIC]]);
    const P = this.g.world.patrol.places, st = P.station;
    this.units = Array.from({ length: UNITS }, (_, k) => {
      const u = { k, auto: true, state: 'On patrol', job: null, post: null, call: null, cd: 6 + k * 5 + rng() * 10, scene: null };
      const l = this.net.lanes[st.lane];
      // (two at the station's kerb, the others out already)
      const L = this.net.lanes.filter((q) => !q.link && !q.hw && !q.ramp && q.len > 60);
      let at = { lane: st.lane, s: Math.min(l.len - 8, st.s - 12 + k * 12) };
      if (k > 1) for (let n = 0; n < 60; n++) {
        const q = L[Math.floor(rng() * L.length)];
        at = { lane: q.id, s: q.len / 2 };
        if (!this.traffic.cars.some((c) => c.lane === q.id && Math.abs(c.s - at.s) < 14)) break;
      }
      u.car = this.traffic.add({ type: CAR.POLICE, tint: 0, plate: `PAPD ${k + 1}`, driver: null, pace: 0.95, stays: true, unit: k, ...at });
      this.crew(u);
      return u;
    });
    for (const c of this.traffic.cars) if (c.driver) this.seat(c);
  }
  // an officer for a unit
  crew(u) {
    u.o = this.person(WHO.OFFICER, { ...this.folk.officer(u.k), car: u.car, unit: u.k });
    u.o.pose = POSE.DRIVE;
  }
  person(kind, o) {
    const p = { id: this.nextP++, kind, x: 0, y: 0, z: 0, yaw: 0, pose: POSE.STAND, car: null, seat: 0, to: null, hp: 100, ...o };
    this.people.set(p.id, p);
    return p;
  }
  // whoever drives c, as somebody who can get out of it
  seat(c) {
    c.driver = this.person(WHO.DRIVER, { ...c.driver, car: c, pose: POSE.DRIVE });
    c.riders = (c.riders || []).map((r) => this.person(WHO.PERSON, { ...r, car: c, pose: POSE.SIT }));
    return c.driver;
  }
  leave(p) {
    if (p) this.people.delete(p.id);
  }
  scrap(c) {
    for (const p of [...this.people.values()]) if (p.car === c) this.leave(p);
    this.traffic.drop(c);
  }

  // ---------------------------------------------------------------- whoever plays
  enlist(p) {
    p.team = 0;
    p.tdm = { deaths: 0, guard: 0 };
    this.dirty = true;
  }
  want() {
    return [0, 0];
  }
  level() {}
  spawn(p) {
    super.spawn(p);
    p.tdm.sit = true;
  }
  spawnAt() {}
  stage() {}
  holds() {
    return true;
  }
  revivable() {
    return false;
  }
  tally() {}
  leader() {
    return -1;
  }

  // ---------------------------------------------------------------- once a tick
  update(dt) {
    super.update(dt);
    const g = this.g;
    for (const p of g.players.values()) {
      if (!p.tdm?.sit) continue;
      p.tdm.sit = false;
      p.alive = false;
      p.respawnT = 0;
      p.selfSync = true;
      g.playersDirty = true;
    }
    if (!this.traffic || this.over) return;
    if (![...g.players.values()].some((p) => p.session?.conn) && !this.alone) return; // (nobody is looking: the night waits for them)
    const pace = PACE[this.dials[DIAL.PACE]] * (this.slow || 1) * dt, n = Math.ceil(pace / 0.051);
    for (let i = 0; i < n; i++) this.live(pace / n);
    if (g.tick % 2 === 0) this.tellMove();
    if (g.tick % 5 === 0) this.tellState();
  }
  live(dt) {
    this.t += dt;
    this.steered(dt);
    this.traffic.step(dt);
    this.traffic.feed(CARS[this.dials[DIAL.TRAFFIC]], dt);
    this.hold(dt);
    if (this.things.length) this.things = this.things.filter((q) => (q.t -= dt) > 0);
    for (const q of [...this.later]) if ((q.t -= dt) <= 0) this.later.splice(this.later.indexOf(q), 1), q.f();
    for (const c of [...this.traffic.cars]) {
      if (c.driver && !c.driver.id) this.seat(c);
      if (c.left) c.unit === undefined && !c.keep ? this.scrap(c) : ((c.left = false), this.turnBack(c));
      else if (c.tow > 0 && (c.tow -= dt) <= 0) this.scrap(c);
    }
    for (const p of [...this.people.values()]) this.move(p, dt);
    for (const j of [...this.jobs]) this.run(j, dt);
    if (this.t < SHIFT) {
      for (const u of this.units) this.think(u, dt);
      this.ring(dt);
    } else this.close(dt);
  }
  // one of ours, or who they are after, at the edge of the map: round, and in again by the same road
  turnBack(c) {
    const n = this.net.nodes[this.net.lanes[c.lane].to], i = n.out[0] ?? this.traffic.ins.find((k) => Math.abs(this.net.nodes[this.net.lanes[k].from].x - n.x) < 5);
    Object.assign(c, { lane: i ?? this.traffic.ins[0], s: 2, path: [], lat: 0, latTo: 0 });
    this.traffic.put(c);
    c.yaw = c.yawTo;
  }
  // the end of it: what the night came to
  close(dt) {
    if (!this.sum) {
      this.sum = { ...this.tally_, trust: Math.round(this.trust), safe: Math.round(this.safe), t: REST, best: [...this.units].sort((a, b) => b.o.stats.arrests * 3 + b.o.stats.stops - a.o.stats.arrests * 3 - a.o.stats.stops)[0].o.name };
      const n = (this.trust + this.safe) / 2;
      this.sum.grade = n > 88 ? 'A' : n > 76 ? 'B' : n > 62 ? 'C' : n > 46 ? 'D' : 'F';
      for (const p of this.g.players.values()) if (p.session?.conn) this.earn(p, 40 + Math.round(n) * 2 + this.tally_.arrests * 10, 0);
    }
    if ((this.sum.t -= dt) <= 0) (this.shift++, this.open());
  }

  // a scene (scenes.js) is a generator: it yields so many seconds, or what has to be so before it goes on
  play(gen, done = null) {
    const j = { gen, wait: 0, done };
    this.jobs.add(j);
    return j;
  }
  run(j, dt) {
    if (typeof j.wait === 'number') {
      if ((j.wait -= dt) > 0) return;
    } else if (!j.wait(dt)) return;
    for (let n = 0; n < 40; n++) {
      let r;
      try {
        r = j.gen.next();
      } catch (err) {
        // (a scene that has lost its thread ends there, and the night goes on)
        console.error('patrol: a scene failed', err);
        r = { done: true };
      }
      if (r.done) {
        this.jobs.delete(j);
        return void j.done?.(r.value);
      }
      j.wait = r.value ?? 0;
      if (typeof j.wait === 'number' ? j.wait > 0 : !j.wait(0)) return;
    }
  }
  halt(j) {
    if (j) this.jobs.delete(j), j.gen.return();
  }

  move(p, dt) {
    if (p.ctl && !p.car && !p.held && p.pose !== POSE.DOWN) return;
    if (p.car) {
      if (p.car.gone) return this.leave(p);
      const right = p.seat === 1 || p.seat === 3 ? 0.38 : -0.38, q = this.traffic.spot(p.car, (p.seat > 1 ? -0.7 : 0.15) + (p.car.type === CAR.TRUCK ? 2.1 : p.car.type === CAR.VAN ? 1.1 : 0), right);
      (p.x = q.x), (p.z = q.z), (p.y = p.car.y), (p.yaw = p.car.yaw);
      return;
    }
    if (p.pose === POSE.DOWN) return;
    if (p.to) {
      const dx = p.to.x - p.x, dz = p.to.z - p.z, d = Math.hypot(dx, dz), v = p.to.v * dt;
      if (d <= v + 0.02) {
        (p.x = p.to.x), (p.z = p.to.z);
        const next = p.way?.shift();
        p.to = next ? { ...next, v: p.to.v } : null;
        if (!p.to) (p.pose = p.after ?? POSE.STAND), (p.after = undefined);
      } else {
        p.x += (dx / d) * v;
        p.z += (dz / d) * v;
        p.pose = p.held ? POSE.CUFFED : p.to.v > 3 ? POSE.RUN : POSE.WALK;
        p.face = Math.atan2(-dx, -dz);
      }
    }
    if (p.look_) p.face = Math.atan2(-(p.look_.x - p.x), -(p.look_.z - p.z));
    if (p.face !== undefined) p.yaw += Math.atan2(Math.sin(p.face - p.yaw), Math.cos(p.face - p.yaw)) * Math.min(1, dt * 9);
  }
  // p walks by these spots, v m/s; what it then does
  walk(p, spots, v = 1.5, after = POSE.STAND) {
    p.look_ = null;
    p.way = spots.slice(1);
    p.to = { ...spots[0], v };
    p.after = after;
    return () => !p.to;
  }
  out(p, at) {
    (p.x = at.x), (p.z = at.z), (p.y = p.car ? p.car.y : p.y), (p.car = null), (p.pose = POSE.STAND);
  }

  // ---------------------------------------------------------------- what is said, and what is written down
  where(q) {
    return placeName(this.net, q.x, q.z);
  }
  street(q) {
    return this.where(q).split(/ at | near /)[0];
  }
  say(p, text, radio = false) {
    if (!text) return 0;
    this.send(PMSG.SAY, { id: p.id, u: p.unit, n: p.kind === WHO.OFFICER ? `Ofc. ${p.name.split(' ')[1]}` : p.name.split(' ')[0], f: p.f ? 1 : 0, o: p.kind === WHO.OFFICER ? 1 : 0, r: radio ? 1 : 0, text });
    p.talkT = this.t + 0.5 + text.length * 0.05;
    return 0.8 + text.length * 0.052;
  }
  // something to be seen, lying there for t seconds
  lay(k, q, up, yaw, t = 60) {
    this.things.push({ id: this.nextP++, k, x: q.x, y: up, z: q.z, yaw, t });
  }
  // Central on the radio, a moment from now
  central(text, after = 0.6) {
    if (text) this.later.push({ t: after, f: () => this.send(PMSG.SAY, { u: -1, n: 'Central', f: 1, o: 1, r: 1, d: 1, text }) });
  }
  // an officer says something, in the voice of their mood; a driver, as they are
  speak(p, key, v = {}, radio = false) {
    const how = p.kind === WHO.OFFICER ? toneOf(p) : p.drunk ? 'drunk' : p.mood;
    return this.say(p, line(this.rng, p.kind === WHO.OFFICER ? 'O' : 'D', key, how, v), radio);
  }
  log(text, kind = '', q = null) {
    this.send(PMSG.SAY, { log: 1, text, k: kind, x: q ? Math.round(q.x) : undefined, z: q ? Math.round(q.z) : undefined });
  }
  rate(trust, safe) {
    this.trust = Math.max(0, Math.min(100, this.trust + trust));
    this.safe = Math.max(0, Math.min(100, this.safe + safe));
  }
  looks(c) {
    return `${PAINT[c.tint][0]} ${CAR_NAME[c.type]}`;
  }

  // ---------------------------------------------------------------- a unit left to itself
  think(u, dt) {
    const o = u.o;
    feel(o, { energy: -dt / 1500, hurt: -dt / 900, calm: (0.6 - o.calm) * dt * 0.002 });
    if (u.job || !o || o.hp <= 0) return;
    const c = u.car;
    c.siren = c.lit = false;
    u.scene = null;
    if (c.state !== 'drive') c.state = 'drive';
    if (u.post && !c.dest && Math.hypot(c.x - u.post.x, c.z - u.post.z) > 150) {
      const l = nearestLane(this.net, u.post.x, u.post.z, (q) => !q.hw && !q.ramp);
      this.traffic.send(c, l.lane, l.s, null);
      c.dest.through = true;
    }
    u.state = u.post ? `Patrolling ${this.street(u.post)}` : 'On patrol';
    if (!u.auto || (u.cd -= dt) > 0) return;
    u.cd = 0.7;
    // (a car near it, ahead or beside, that is doing something wrong; whether it bothers is up to how it feels)
    for (const q of this.traffic.cars) {
      if (!q.driver?.wrong || q.unit !== undefined || q.hunted || q.state !== 'drive' || q.spared > this.t || this.net.lanes[q.lane].hw !== this.net.lanes[c.lane].hw) continue;
      const dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz);
      if (d > 38 || Math.abs(q.y - c.y) > 2 || (dx * c.dx + dz * c.dz) / (d || 1) < -0.2) continue;
      if (dx * c.dx + dz * c.dz < 2 || q.dx * c.dx + q.dz * c.dz < 0.2 || this.net.nodes[this.net.lanes[q.lane].to].edge) continue;
      q.spared = this.t + 14; // (looked at, for now)
      if (this.rng() > 0.25 + o.eager * 0.5 * (0.4 + o.energy * 0.6) - o.hurt * 0.5) continue;
      return void this.begin_(u, this.stop(u, q, q.driver.wrong));
    }
  }
  // u has something to do now, whatever it was at
  begin_(u, gen) {
    this.halt(u.job);
    u.car.tail = null;
    u.off = false;
    u.car.dest = null;
    u.job = this.play(gen, () => this.free(u));
  }
  free(u) {
    u.job = null;
    if (u.o.hp <= 0) return;
    u.car.tail = null;
    u.cd = 9 + this.rng() * 14;
    u.scene = u.prey = null;
    u.car.siren = u.car.lit = false;
    u.car.state = 'drive';
    u.car.dest = null;
    u.car.lane !== undefined && (u.car.path.length = 0);
    if (u.call) (u.call.units = u.call.units.filter((k) => k !== u.k)), (u.call = null);
    if (u.o.hp > 0 && !u.o.car) this.into(u.o, u.car);
  }
  into(p, c, seat = 0) {
    (p.car = c), (p.seat = seat), (p.pose = seat ? POSE.SIT : POSE.DRIVE), (p.to = p.look_ = null), (p.face = undefined);
  }
  // may it be sent somewhere now? (not out of the middle of a stop, a fight, or with somebody in the back)
  loose(u) {
    return u.o.hp > 0 && (!u.job || u.going);
  }
  nearest(q, ok = () => true, n = 1) {
    return this.units.filter((u) => this.loose(u) && ok(u)).sort((a, b) => far(a.car, q) - far(b.car, q)).slice(0, n);
  }

  // ---------------------------------------------------------------- the telephone
  ring(dt) {
    if ((this.callT -= dt) <= 0 && this.calls.length < 4 && this.t < SHIFT - 60) {
      this.callT = (26 + this.rng() * 26) * [3.4, 1.7, 1, 0.6, 0.34][this.dials[DIAL.CRIME]];
      this.newCall();
    }
    for (const k of [...this.calls]) {
      k.age += dt;
      if (k.car) k.car.gone || k.car.hunted ? 0 : ((k.x = k.car.x), (k.z = k.car.z));
      if (k.p) (k.p.held || k.p.hp <= 0 || !this.people.has(k.p.id) || k.age > 90) && !k.units.length && (k.done = true), (k.x = k.p.x), (k.z = k.p.z);
      if (k.done || (k.car && k.car.gone)) {
        this.calls.splice(this.calls.indexOf(k), 1);
        if (!k.done) this.log(`${k.title}: the car has left the city`, 'bad'), this.rate(-2, -4);
        continue;
      }
      // (nobody has been sent for a while: whoever is near takes it, if they are left to think for themselves)
      if (!k.units.length && k.age > k.wait) {
        const [u] = this.nearest(k, (q) => q.auto && !q.job);
        if (u) this.answer(u, k);
        else k.wait += 6;
      }
      if (k.age > 150 && !k.units.length) (k.done = true), this.rate(-4, -4), this.log(`Nobody came: ${k.title.toLowerCase()}, ${k.place}`, 'bad', k);
    }
  }
  newCall(kind = null, spot = null) {
    const r = this.rng(), T = this.traffic, any = () => {
      const l = T.cars.filter((c) => c.unit === undefined && c.driver?.id && !c.hunted && c.state === 'drive' && !this.net.lanes[c.lane].hw && !this.net.nodes[this.net.lanes[c.lane].to].edge && !c.driver.warrant && c.type !== CAR.AMBULANCE);
      return l[Math.floor(this.rng() * l.length)];
    };
    // (and now and then a crew)
    if (!kind && this.rng() < 0.05 + 0.055 * this.dials[DIAL.CRIME]) {
      const k = this.heist(this.rng() < 0.4 ? DEED.BANK : this.rng() < 0.7 ? DEED.MUG : DEED.CREW);
      if (k) return k;
    }
    kind ||= r < 0.26 ? 'drunk' : r < 0.48 ? 'stolen' : r < 0.64 ? 'robbery' : r < 0.86 ? 'argument' : 'crash';
    const k = { id: this.callId++, kind, units: [], age: 0, wait: 22 + this.rng() * 14, x: 0, z: 0 };
    const lane = (L) => (spot ? [...L].sort((a, b) => far(this.at(a.id, a.len / 2), spot) - far(this.at(b.id, b.len / 2), spot))[0] : L[Math.floor(this.rng() * L.length)]);
    if (kind === 'drunk' || kind === 'stolen') {
      const c = spot ? T.cars.filter((q) => q.unit === undefined && q.driver?.id && !q.hunted && q.state === 'drive').sort((a, b) => far(a, spot) - far(b, spot))[0] : any();
      if (!c) return null;
      k.car = c;
      c.stays = true;
      if (kind === 'drunk') Object.assign(c.driver, { drunk: true, wrong: 'weaving' }), (c.drunk = true), (c.pace = 0.8);
      else Object.assign(c.driver, { stolen: true, armed: this.rng() < 0.15 * this.dials[DIAL.GUNS] });
      k.title = kind === 'drunk' ? 'Drunk driver' : 'Stolen car';
      k.text = kind === 'drunk' ? `Caller behind a ${this.looks(c)} that cannot hold its lane` : `${this.looks(c)}, plate ${c.plate}, taken an hour ago`;
    } else if (kind === 'robbery') {
      const L = this.net.lanes.filter((l) => !l.link && !l.hw && !l.ramp && l.len > 60 && !this.net.nodes[l.to].edge && ['Main St', 'Foundry Ave', 'Birch St', 'Alder St'].includes(l.name) || (spot && !l.link && !l.hw && !l.ramp && l.len > 60 && !this.net.nodes[l.to].edge)), l = lane(L);
      const d = this.folk.driver({ warrant: 'armed robbery', armed: this.rng() < 0.375 * this.dials[DIAL.GUNS], robber: true, mask: true, mood: 'quiet' });
      const c = T.add({ ...this.folk.car(d), type: this.rng() < 0.5 ? CAR.SEDAN : CAR.COUPE, tint: Math.floor(this.rng() * 9), lane: l.id, s: l.len / 2, lat: 3, latTo: 3, state: 'stopped', off: true, stays: true });
      this.seat(c);
      k.car = c;
      k.title = 'Robbery';
      k.text = `Shop held up. They are getting into a ${this.looks(c)}, ${c.plate}`;
      this.play((function* () {
        yield 9;
        if (!c.hunted) (c.state = 'drive'), (c.pace = 1.3), (c.jumps = true);
      })());
    } else {
      const L = this.net.lanes.filter((l) => !l.link && !l.hw && !l.ramp && l.len > 60), l = lane(L);
      const s = 25 + this.rng() * (l.len - 45), q = T.spot(this.at(l.id, s), 0, kind === 'crash' ? 3 : HALF_ROAD + 0.4);
      (k.lane = l.id), (k.s = s), (k.x = q.x), (k.z = q.z), (k.who = []);
      if (kind === 'crash') {
        k.title = 'Crash';
        k.text = 'Two cars, drivers out and arguing';
        if (T.cars.some((c) => c.lane === l.id && Math.abs(c.s - s) < 12)) return null;
        k.cars = [0, 1].map((n) => this.traffic.add({ ...this.folk.car(this.folk.driver({ hp: 100 })), type: n ? CAR.SEDAN : CAR.PICKUP, lane: l.id, s: s - n * 5.1, lat: 2.6 + n * 0.5, latTo: 2.6 + n * 0.5, state: 'crashed', bent: true, keep: true }));
        for (const [n, c] of k.cars.entries()) {
          const d = this.seat(c), at = T.spot(c, n ? 1.6 : -1.4, 1.9 + n * 0.4);
          this.out(d, at);
          k.who.push(d);
        }
      } else {
        k.title = 'Argument';
        k.text = 'Two people shouting on the pavement, it may get physical';
        for (const n of [0, 1]) {
          const at = T.spot(this.at(l.id, s), n ? 0.75 : -0.75, HALF_ROAD + 0.6);
          k.who.push(this.person(WHO.PERSON, { ...this.folk.person(), mood: 'rude', x: at.x, z: at.z }));
        }
      }
      k.who[0].look_ = k.who[1];
      k.who[1].look_ = k.who[0];
    }
    if (k.car) (k.x = k.car.x), (k.z = k.car.z);
    k.place = this.where(k);
    this.calls.push(k);
    this.tally_.calls++;
    this.log(`${k.title}, ${k.place}. ${k.text}`, 'call', k);
    return k;
  }
  at(lane, s) {
    const c = { lane, s, lat: 0 };
    this.traffic.put(c);
    return c;
  }
  answer(u, k) {
    if (k.units.includes(u.k)) return;
    if (k.p && !k.p.car) return void (this.begin_(u, this.approach(u, k.p, k.kind === 'robbery' ? 'shooting' : 'hitting people')), (u.call = k), k.units.push(u.k), this.speak(u.o, 'copy', {}, true));
    this.begin_(u, k.car ? this.stop(u, k.car, k.kind === 'drunk' ? 'weaving' : 'call', k) : this.attend(u, k));
    u.call = k;
    k.units.push(u.k);
    this.speak(u.o, 'copy', {}, true);
  }

  // ---------------------------------------------------------------- what dispatch says (ACT.PATROL)
  order(p, what, mask, id, x, z) {
    if (this.sum || !this.traffic) return;
    const l = this.units.filter((u) => mask & (1 << u.k) && u.o.hp > 0);
    if (what === ORDER.CHECK) {
      const c = this.traffic.get(id);
      if (c && c.driver && !c.known) this.play(this.check(c));
      return;
    }
    if (what === ORDER.TAKE) return mask ? this.take(mask, id, x, z) : this.letGo();
    if (what === ORDER.STEER) return void (this.mine && (this.mine.p.ctl.keys = mask));
    if (what === ORDER.ACT) return this.does(mask, id);
    if (what === ORDER.JAIL) return this.jailer(id, mask);
    if (what === ORDER.SET) return this.set(mask, id);
    if (what === ORDER.DIRECT) return this.direct(mask, id, x, z);
    if (what === ORDER.AUTO) {
      const on = !l.every((u) => u.auto);
      for (const u of l) u.auto = on;
      return;
    }
    if (what === ORDER.FREE) {
      for (const u of l) {
        u.post = null;
        if (u.job && u.going) this.halt(u.job), this.free(u);
        else u.off = true; // (as soon as they can)
      }
      return;
    }
    if (what === ORDER.BACKUP) {
      for (const u of l) {
        if (!u.scene) continue;
        const [b] = this.nearest(u.car, (q) => q !== u && !l.includes(q));
        if (b) this.begin_(b, this.assist(b, u)), this.speak(b.o, 'copy', {}, true);
        else this.log('Nobody is free to back them up', 'bad');
      }
      return;
    }
    const free = l.filter((u) => this.loose(u));
    if (l.length && !free.length) return this.log(`Unit ${l[0].k + 1} is tied up`, 'note');
    if (what === ORDER.STOP) {
      const c = this.traffic.get(id), u = free.sort((a, b) => far(a.car, c || a.car) - far(b.car, c || b.car))[0];
      if (!c || !u || c.unit !== undefined || c.type === CAR.AMBULANCE) return;
      if (c.hunted) return void this.begin_(u, this.assist(u, c.hunted));
      const call = this.calls.find((k) => k.car === c);
      if (call) return this.answer(u, call);
      this.begin_(u, this.stop(u, c, c.known?.stolen ? 'call' : c.driver.wrong || '', null, true));
      this.speak(u.o, 'copy', {}, true);
    } else if (what === ORDER.CALL) {
      const k = this.calls.find((q) => q.id === id);
      if (k) for (const u of free) this.answer(u, k);
    } else if (what === ORDER.GO && Number.isFinite(x) && Number.isFinite(z)) {
      for (const u of free) {
        u.post = { x, z };
        this.begin_(u, this.goTo(u, x, z));
      }
      if (free.length) this.speak(free[0].o, 'copy', {}, true);
    }
  }

  // ---------------------------------------------------------------- the wire
  send(kind, data) {
    let w = null;
    for (const p of this.g.players.values()) {
      const c = p.session?.conn;
      if (!c) continue;
      if (!w) {
        const b = Buffer.from(JSON.stringify(data));
        w = new Uint8Array(2 + b.length);
        w[0] = S2C.PATROL;
        w[1] = kind;
        w.set(b, 2);
      }
      c.send(w.slice());
    }
  }
  tellMove() {
    const cars = this.traffic.cars, folk = [...this.people.values()].filter((p) => !p.car || p.ctl || p.car.state !== 'drive' || p.unit !== undefined || p.car.hunted), conns = [...this.g.players.values()].map((p) => p.session?.conn).filter(Boolean);
    if (!conns.length) return;
    // who somebody is, once
    for (const c of conns) {
      let k = this.known.get(c);
      if (!k) this.known.set(c, (k = new Set()));
      const fresh = { shift: this.shift, cars: cars.filter((q) => !k.has(`c${q.id}`)).map((q) => [q.id, q.type, q.tint, q.plate, q.unit ?? -1]), people: folk.filter((q) => !k.has(`p${q.id}`)).map((q) => [q.id, q.kind, q.look, q.f ? 1 : 0, q.name, q.unit ?? -1, MOODS.indexOf(q.mood), q.mask ? 1 : 0]) };
      if (!fresh.cars.length && !fresh.people.length) continue;
      for (const q of fresh.cars) k.add(`c${q[0]}`);
      for (const q of fresh.people) k.add(`p${q[0]}`);
      const b = Buffer.from(JSON.stringify(fresh)), w = new Uint8Array(2 + b.length);
      (w[0] = S2C.PATROL), (w[1] = PMSG.WHO), w.set(b, 2);
      c.send(w);
    }
    const w = new Writer(16 + cars.length * 11 + folk.length * 15);
    w.u8(S2C.PATROL);
    w.u8(PMSG.MOVE);
    w.f32(this.traffic.t);
    w.u8(cars.length);
    const turn = (a) => Math.round(((a % 6.28318) + 6.28318) * 40.7437) & 255;
    for (const c of cars) {
      w.u16(c.id);
      w.i16(Math.round(c.x * 60));
      w.i16(Math.round(c.z * 60));
      w.u8(Math.round(c.y * 20));
      w.u8(turn(c.yaw));
      w.u8((c.brake ? 1 : 0) | (c.lit || c.siren ? 2 : 0) | (c.siren && c.v > 4 ? 4 : 0) | (c.bent ? 8 : 0) | (c.hunted ? 16 : 0) | (c.known ? 32 : 0) | (c.state === 'stopped' ? 64 : 0));
      w.u8(Math.min(255, Math.round(c.v * 4)));
    }
    w.u8(Math.min(255, folk.length));
    for (const p of folk.slice(0, 255)) {
      w.u16(p.id);
      w.i16(Math.round(p.x * 60));
      w.i16(Math.round(p.z * 60));
      w.u8(Math.round(p.y * 20));
      w.u8(turn(p.yaw));
      w.u8((p.dance && p.pose === POSE.STAND ? POSE.DANCE : p.pose) | (p.gun ? 32 : 0) | (p.talkT > this.t ? 64 : 0));
      w.u16(p.car ? p.car.id : 0);
      w.u8(p.seat);
      w.u8((p.held ? 1 : 0) | ((p.hurt || 0) << 1) | (p.giving ? 8 : 0) | (p.taking ? 16 : 0) | (p.drunk ? 32 : 0) | (p.steady ? 64 : 0) | (p.touch ? 128 : 0));
      // (what does not fit there: dancing goes by the pose of whoever stands)
      w.u8(p.gun && p.look_ ? turn(Math.atan2(-(p.look_.x - p.x), -(p.look_.z - p.z))) : turn(p.yaw));
    }
    for (const c of conns) c.send(w.bytes().slice());
  }
  tellState() {
    const hot = this.traffic.cars.filter((c) => c.known || c.hunted);
    this.send(PMSG.STATE, {
      t: Math.round(this.t), left: Math.max(0, Math.round(SHIFT - this.t)), shift: this.shift, trust: Math.round(this.trust), safe: Math.round(this.safe),
      units: this.units.map((u) => ({ k: u.k, n: u.o.name, y: u.o.years, m: u.o.hp > 0 ? moodOf(u.o) : 'Down', e: Math.round(u.o.energy * 100), hp: Math.round(u.o.hp), s: u.state, c: u.car.id, p: u.o.id, a: u.auto ? 1 : 0, b: this.loose(u) ? 0 : 1, sc: u.scene ? 1 : 0, st: u.o.stats, q: u.prey?.id || 0 })),
      calls: this.calls.map((k) => ({ id: k.id, kind: k.kind, title: k.title, text: k.text, place: k.car ? this.where(k) : k.place, x: Math.round(k.x), z: Math.round(k.z), age: Math.round(k.age), units: k.units, car: k.car?.id || 0 })),
      cars: hot.map((c) => [c.id, c.known || null]),
      mine: this.mine ? { p: this.mine.p.id, c: this.mine.p.car?.id || 0, n: this.mine.p.name, g: this.mine.p.gun ? 1 : 0, am: this.mine.p.mind?.ammo ?? 0, hp: Math.round(this.mine.p.hp), h: this.mine.p.ctl.give || this.mine.p.pose === POSE.HANDS ? 1 : 0, w: this.units.filter((u) => u.scene && (u.scene === this.mine.p.car || u.scene.driver === this.mine.p)).map((u) => u.k), hu: this.mine.p.car?.hunted ? 1 : 0 } : null,
      sum: this.sum, dials: this.dials, pace: PACE[this.dials[DIAL.PACE]] * this.slow, want: this.wanted.length, ward: this.ward.length,
      things: this.things.map((q) => [q.id, q.k, +q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), +q.yaw.toFixed(2)]),
      jail: this.cells.map((q) => ({ id: q.id, n: q.name, l: q.look, f: q.f, m: q.mood, w: q.what, h: q.hurt, c: q.cell, no: q.no, t: Math.round(q.t), b: Math.max(0, Math.round(q.bail - q.t)) })),
    });
  }
}
Object.assign(PatrolMatch.prototype, scenes, gunfight, jail, gangs, hands);
