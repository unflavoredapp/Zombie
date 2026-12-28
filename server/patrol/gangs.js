// The crews of the city (laid onto PatrolMatch): three or four at a time in one car and in ski masks. They take a wallet on the pavement or go into the
// bank, and go - and if there is a police car in their mirror they do not stop for it. What each does then is their own (gunfight.js).
import { nearestLane, HALF_ROAD } from '../../shared/patrol/roads.js';
import { CAR, DEED, POSE, WHO, DIAL } from '../../shared/patrol/patrol.js';
import { line } from './lines.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const CREWS = ['the Quarry Rd Nines', 'the Cannery Boys', 'the Dover St Kings', 'the Route 19s'];

export const gangs = {
  // a crew of n and what they drive, at (lane, s)
  posse(n, at) {
    const T = this.traffic, rng = this.rng, name = CREWS[Math.floor(rng() * CREWS.length)], guns = this.dials[DIAL.GUNS];
    const one = (o = {}) => ({ ...this.folk.driver({ warrant: 'armed robbery', armed: guns > 0 && rng() < 0.55 + guns * 0.15, robber: true, mask: true, mood: 'quiet', nerve: 0.45 + rng() * 0.55 }), ...o });
    const c = T.add({ ...this.folk.car(one()), riders: Array.from({ length: n - 1 }, (_, i) => one({ seat: i + 1 })), type: rng() < 0.6 ? CAR.SEDAN : CAR.COUPE, lat: 3, latTo: 3, state: 'stopped', off: true, stays: true, keep: true, ...at });
    this.seat(c);
    c.crew = [...c.riders];
    c.gang = name;
    for (const p of [c.driver, ...c.crew]) p.gang = [c.driver, ...c.crew];
    if (![c.driver, ...c.crew].some((p) => p.armed) && guns > 0) c.crew[0].armed = true;
    return c;
  },
  // off they go
  scatter(c) {
    if (c.hunted || c.gone) return;
    c.state = 'drive';
    c.off = false;
    c.pace = 1.35;
    c.jumps = true;
    this.later.push({ t: 75, f: () => !c.hunted && !c.gone && ((c.stays = c.keep = false), (c.pace = 1.05), (c.jumps = false)) });
  },
  // where there is room at the kerb near (x, z)
  berth(spot) {
    const l = nearestLane(this.net, spot.x, spot.z, (q) => !q.hw && !q.ramp && q.len > 50 && !this.net.nodes[q.to].edge && !this.net.nodes[q.from].edge);
    if (!l) return null;
    const L = this.net.lanes[l.lane], s = Math.max(22, Math.min(L.len - 14, l.s));
    return this.traffic.cars.some((c) => c.lane === l.lane && c.lat > 1.5 && Math.abs(c.s - s) < 8) ? null : { lane: l.lane, s };
  },
  heist(deed, spot = null) {
    const bank = this.g.world.patrol.places.bank, rng = this.rng;
    if (deed === DEED.BANK && !bank) return null;
    if (this.jobOn && deed === DEED.BANK) return null;
    const L = this.net.lanes.filter((l) => !l.link && !l.hw && !l.ramp && l.len > 70 && !this.net.nodes[l.to].edge && !this.net.nodes[l.from].edge), r = L[Math.floor(rng() * L.length)];
    const at = this.berth(deed === DEED.BANK ? bank : spot || this.at(r.id, r.len / 2));
    if (!at) return null;
    const c = this.posse(deed === DEED.BANK ? 3 + (rng() < 0.6) : 2 + (rng() < 0.4), at);
    const k = { id: this.callId++, kind: 'robbery', car: c, units: [], age: 0, wait: 6, x: c.x, z: c.z, title: '', text: '' };
    this.play(deed === DEED.BANK ? this.bank(c, k, bank) : deed === DEED.CREW ? this.rolling(c, k) : this.mugging(c, k));
    return k;
  },
  ring_(k, title, text) {
    (k.title = title), (k.text = text), (k.place = this.where(k.car)), (k.x = k.car.x), (k.z = k.car.z);
    this.calls.push(k);
    this.tally_.calls++;
    this.log(`${title}, ${k.place}. ${text}`, 'call', k);
  },
  // on their feet and up to something: those of them who get out
  *outOf(c, l) {
    const T = this.traffic;
    for (const p of l) {
      c.riders = c.riders.filter((q) => q !== p);
      this.out(p, T.spot(c, p.seat > 1 ? -0.8 : 0.2, p.seat === 1 || p.seat === 3 ? 1.6 : -1.6));
      p.gun = p.armed;
      yield 0.25;
    }
  },
  // and in again. False if something came between
  *into_(c, l) {
    const T = this.traffic;
    l.forEach((p, i) => this.people.has(p.id) && this.walk(p, [T.spot(c, i ? -0.8 : 0.2, 1.7)], 5));
    let left = 9;
    yield (dt) => (left -= dt) < 0 || this.fought(c) || l.every((p) => !p.to);
    if (this.fought(c)) return false;
    l.forEach((p, i) => {
      if (!this.people.has(p.id) || p.held || p.hp <= 0) return;
      p.gun = false;
      c.riders = [...c.riders.filter((q) => q !== p), p];
      this.into(p, c, i + 1);
    });
    return true;
  },
  fought(c) {
    return (this.fire && !this.fire.over && this.fire.c === c) || c.gone || [c.driver, ...(c.crew || [])].some((p) => p && (p.held || p.hp <= 0));
  },
  // somebody on the pavement, who has a phone and a wallet
  *mugging(c, k) {
    const T = this.traffic, rng = this.rng, at = T.spot(c, 5 + rng() * 5, HALF_ROAD - 1.4), v = this.person(WHO.PERSON, { ...this.folk.person(), mood: 'nervous', x: at.x, z: at.z }), l = c.crew.slice(0, 2);
    this.hot_ = c;
    yield 2.5;
    yield* this.outOf(c, l);
    yield l.map((p, i) => this.walk(p, [{ x: at.x + (i ? 1.2 : -0.3), z: at.z + (i ? 0.4 : -1.3) }], 4.2, p.armed ? POSE.AIM : POSE.STAND)).reduce((a, b) => () => a() && b());
    v.look_ = l[0];
    for (const p of l) (p.look_ = v), p.armed && (p.pose = POSE.AIM);
    v.pose = POSE.HANDS;
    yield this.say(l[0], line(rng, 'D', 'mug', ''));
    if (this.fought(c)) return void this.runs_(v);
    yield this.say(v, line(rng, 'D', 'robbed', ''));
    v.pose = POSE.KNEEL;
    yield 1.4;
    this.say(l[0], line(rng, 'D', 'loot', ''));
    const ok = yield* this.into_(c, l);
    this.runs_(v);
    this.ring_(k, 'Street robbery', `${c.crew.length + 1} in ski masks, leaving in a ${this.looks(c)}, ${c.plate}. Word is it was ${c.gang}`);
    this.central(line(rng, 'C', 'mug', '', { s: this.street(c), n: String(c.crew.length + 1), c: `a ${this.looks(c)}`, p: c.plate }), 0.4);
    if (ok) this.scatter(c);
  },
  runs_(p) {
    const m = this;
    this.play((function* () {
      yield 1;
      const a = m.afoot(p), l = m.at(a.lane, Math.min(m.net.lanes[a.lane].len, a.s + 30)), q = m.traffic.spot(l, 0, HALF_ROAD - 0.4);
      yield m.walk(p, [q], 4.4);
      yield 6;
      m.leave(p);
    })());
  },
  // into the bank with them, one at the wheel
  *bank(c, k, B) {
    const rng = this.rng, l = [...c.crew];
    this.jobOn = c;
    this.hot_ = c;
    yield 3;
    yield* this.outOf(c, l);
    yield l.map((p, i) => this.walk(p, [{ x: B.x + (i - 1) * 0.8, z: B.z + (i - 1) * 0.8 }], 4.4)).reduce((a, b) => () => a() && b());
    // (they are in there)
    for (const p of l) this.people.delete(p.id);
    yield 3 + rng() * 5;
    this.ring_(k, 'Bank robbery', `Alder Savings, silent alarm. ${l.length + 1} of them, masked and armed. A ${this.looks(c)} outside, ${c.plate}`);
    this.central(line(rng, 'C', 'bank', '', { s: this.street(c) }), 0.4);
    for (const u of this.nearest(c, (q) => q.auto, 3)) this.answer(u, k);
    yield 14 + rng() * 22;
    if (c.gone) return void (this.jobOn = null);
    for (const [i, p] of l.entries()) Object.assign(p, { x: B.x + (i - 1) * 0.8, z: B.z + (i - 1) * 0.8, car: null, to: null, way: null, pose: POSE.STAND, gun: p.armed, bag: true }), this.people.set(p.id, p);
    this.say(l[0], line(rng, 'D', 'loot', ''));
    this.jobOn = null;
    const seen = this.units.filter((u) => u.o.hp > 0 && far(u.car, c) < 60 && u.car.v < 3).sort((a, b) => !!a.o.car - !!b.o.car || far(a.car, c) - far(b.car, c))[0];
    if (seen) {
      // (somebody is out there waiting)
      c.crew = l;
      this.halt(seen.job);
      seen.job = this.play(this.fight(seen, c, 'job'), () => this.free(seen));
      return;
    }
    if (yield* this.into_(c, l)) this.scatter(c);
  },
  // no more than a car full of them, looking for it: the first blue light behind them starts it
  *rolling(c, k) {
    yield 1;
    this.hot_ = c;
    c.driver.runs = true;
    this.ring_(k, 'Armed crew', `${c.gang[0].toUpperCase() + c.gang.slice(1)}, ${c.crew.length + 1} up in a ${this.looks(c)}, ${c.plate}. Seen with guns`);
    this.scatter(c);
    c.pace = 1.6;
    const [u] = this.nearest(c);
    if (u) this.answer(u, k);
  },
  // out of the windows of a car that is being chased
  driveby(c, pack) {
    const l = [...(c.riders || [])].filter((p) => p.car === c && p.armed && p.hp > 0 && this.mind(p).ammo > 0), rng = this.rng;
    if (!l.length || rng() > 0.09) return;
    const p = l[Math.floor(rng() * l.length)], u = pack.filter((q) => q.o.hp > 0 && far(q.car, c) < 45).sort((a, b) => far(a.car, c) - far(b.car, c))[0];
    if (!u) return;
    p.gun = true;
    p.look_ = u.o;
    p.mind.ammo--;
    const part = this.shoot(p, u.o, p.mind.aim * 0.5);
    if (!c.shotAt) (c.shotAt = true), this.say(u.o, `10-33! They are shooting out of the car! ${this.where(c)}!`, true), this.log('Shots from the car', 'hot', c);
    if (part) this.say(u.o, line(rng, 'O', 'imhit', ''), true);
    if (u.o.hp <= 0 && !u.o.fell) {
      this.halt(u.job);
      u.job = null;
      u.car.state = 'stopped';
      this.out(u.o, this.traffic.spot(u.car, 0.2, -1.6));
      this.fallen(u, c);
    }
  },
};
