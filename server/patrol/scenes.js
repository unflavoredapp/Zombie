// What happens at the kerb (laid onto PatrolMatch): each scene written out in the order it goes, as a generator that yields the seconds it takes or
// what has to have happened first. What the officer does at every turn of it is rolled on who they are and how their night has been; what the
// driver does, on what they have to lose.
import { nearestLane, LANE, HALF_ROAD } from '../../shared/patrol/roads.js';
import { CAR, POSE, WHO, PMSG } from '../../shared/patrol/patrol.js';
import { feel, toneOf, moodOf } from './people.js';
import { line, said } from './lines.js';
import { ASK, ASKBY, DESK, ALONE, PAIR, ROWS, WRECKS } from './stories.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const PAVE = HALF_ROAD - LANE / 2 + 1.4; // m to the right of a lane's middle: along the pavement

export const scenes = {
  // to (x, z), and about there from then on
  *goTo(u, x, z) {
    const l = nearestLane(this.net, x, z, (q) => !q.hw || Math.abs(z + 215) < 12);
    u.going = true;
    u.state = `Heading to ${this.where({ x, z })}`;
    let there = false;
    this.traffic.send(u.car, l.lane, l.s, () => (there = true));
    u.car.dest.through = true;
    yield () => there || !u.car.dest;
    u.going = false;
  },
  *check(c) {
    yield 1.8;
    const d = c.driver;
    if (!d) return;
    this.plate(c);
    c.known = { plate: c.plate, owner: d.stolen ? 'Reported stolen' : d.name, flag: d.stolen ? 'STOLEN' : d.warrant ? `WARRANT: ${d.warrant}` : d.wrong === 'expired plates' ? 'Expired plates' : 'Clean', stolen: d.stolen, bad: d.stolen || !!d.warrant };
  },
  // the registration, on whoever's screen this is
  plate(c) {
    const d = c.driver, R = c.reg;
    if (!R) return;
    d.reg_ = R;
    this.send(PMSG.CARD, { k: 'plate', car: c.id, plate: c.plate, type: c.type, tint: c.tint, owner: R.owner, same: R.owner === d.name, exp: R.exp, insured: R.insured, stolen: d.stolen ? 1 : 0, bad: d.wrong === 'expired plates' ? 1 : 0 });
  },
  // p's licence, as it is handed over (front), and as Records has it (back: status, wants)
  licence(p, u, back = false) {
    const L = p.id_;
    if (L) this.send(PMSG.CARD, { k: 'id', id: p.id, u: u.k, n: p.name, look: p.look, f: p.f ? 1 : 0, no: L.no, born: L.born, addr: L.addr, sex: L.sex, tall: L.tall, eyes: L.eyes, exp: L.exp, ...(back ? { status: L.status, points: L.points, want: p.warrant || '', done: 1 } : {}) });
  },
  // from one hand to the other, through the window
  *papers(p, o, u) {
    p.giving = true;
    yield 0.8;
    o.taking = true;
    yield 0.9;
    p.giving = false;
    yield 0.4;
    o.taking = false;
    if (p.id_?.status === 'NONE') yield this.say(p, ['I do not have it on me.', 'I... do not have a license.', 'It is at home.'][Math.floor(this.rng() * 3)]);
    else this.licence(p, u);
  },
  // drive to beside q and stand there, `back` m short of it on lane (lane, s). True once there
  *pullUp(u, lane, s, secs = 60) {
    const c = u.car;
    c.state = 'drive';
    let there = false;
    this.traffic.send(c, lane, s, () => ((there = true), (c.state = 'stopped')));
    c.dest.close = true;
    let left = secs;
    yield (dt) => there || (left -= dt) < 0;
    c.state = 'stopped';
    c.siren = false;
    c.lit = true;
    return there;
  },
  *getOut(u, side = -1.45) {
    const o = u.o;
    if (!o.car) return;
    yield 1.1 + (1 - o.energy) * 1.2;
    this.out(o, this.traffic.spot(u.car, 0.2, side));
    yield 0.4;
  },
  *getIn(u) {
    const o = u.o;
    if (o.car || o.hp <= 0) return;
    o.gun = false;
    yield this.walk(o, [this.traffic.spot(u.car, 0.3, -1.45)], 1.6);
    yield 0.5;
    this.into(o, u.car);
    yield 1;
  },

  // ---------------------------------------------------------------- a traffic stop
  *stop(u, c, why, call = null, told = false) {
    const T = this.traffic, o = u.o, d = c.driver, rng = this.rng;
    if (!d || !this.people.has(d.id)) return this.over_(call);
    u.going = true;
    u.prey = c;
    u.state = `After a ${this.looks(c)}`;
    c.stays = c.keep = true;
    u.car.siren = !!call || told || c.v > 14;
    u.car.tail = c;
    for (let t = 0; ; t += 0.35) {
      // (it is caught up with: whoever has blue lights somewhere behind them does not hurry)
      if (t > 12 && c.state === 'drive') c.pace = Math.min(c.pace, t > 45 ? 0.45 : 0.72);
      if (c.gone || t > 210) return (c.keep = c.stays = false), this.log(`Unit ${u.k + 1} could not find the ${this.looks(c)}`, 'note');
      if (c.driver !== d || c.bent) return this.over_(call);
      if (this.fire && !this.fire.over && this.fire.c === c && this.fire.u !== u) return yield* this.assist(u, this.fire.u);
      if (c.hunted && c.hunted !== u) return;
      const q = far(u.car, c), near = q < 17 && Math.abs(u.car.y - c.y) < 2 && (c.x - u.car.x) * u.car.dx + (c.z - u.car.z) * u.car.dz > 0 && c.dx * u.car.dx + c.dz * u.car.dz > 0.5 && !this.net.nodes[this.net.lanes[c.lane].to].edge;
      if (near) break;
      if (q < 60) u.car.siren = true;
      // (on the road into the city there is no coming up behind them: it is met at the end of it)
      const l = this.net.lanes[c.lane], in_ = this.net.nodes[l.from].edge && u.car.lane !== c.lane && c.path[0] !== undefined;
      if (in_) T.send(u.car, this.net.lanes[c.path[0]].next[0], 12);
      else T.send(u.car, c.lane, Math.min(l.len - 3, c.s + 2));
      u.car.dest.through = true;
      yield 0.35;
    }
    u.going = false;
    if (this.jobOn === c) {
      // (they are in the bank. Nobody goes in: whoever comes out is met)
      u.car.state = 'stopped';
      u.car.dest = null;
      u.car.siren = false;
      u.car.lit = true;
      u.state = 'Outside the bank';
      yield* this.getOut(u);
      o.gun = true;
      this.say(o, line(rng, 'O', 'outside', '', { u: u.k + 1 }), true);
      const s = this.shelter(o, c, 14);
      if (s) yield this.walk(o, [s], 3.6, POSE.COVER);
      o.look_ = c;
      let left = 80;
      yield (dt) => this.jobOn !== c || (left -= dt) < 0;
      yield 0.5;
      if (this.fire && !this.fire.over && this.fire.c === c) return yield* this.assist(u, this.fire.u);
      if (c.gone || c.driver !== d) return this.over_(call);
      return yield* this.fight(u, c, 'job'), this.over_(call);
    }
    c.hunted = u;
    u.car.siren = u.car.lit = true;
    c.pace = Math.min(c.pace, 0.9);
    const V = { n: d.name.split(' ')[1], s: this.street(c), v: Math.round((this.net.lanes[c.lane].limit * (d.wrong === 'speeding' ? 1.45 + rng() * 0.2 : 1)) / 1), l: this.net.lanes[c.lane].limit, c: this.looks(c), p: c.plate, x: d.warrant };
    u.state = `Pulling over a ${V.c}`;
    this.say(o, line(rng, 'O', 'stopping', '', V), true);
    yield 1.2 + rng() * 2.4;
    // ---- do they stop at all?
    const flee = d.runs ? 1 : (d.robber ? 0.85 : d.stolen ? 0.45 : d.warrant ? 0.28 : d.drunk ? 0.08 : 0.012) * (0.6 + d.nerve * 0.8);
    if (!d.ctl && rng() < (c.crew ? 0.96 : flee)) return yield* this.chase(u, c);
    if (d.ctl) {
      // (theirs to decide: over to the side and stop, or not)
      T.send(u.car, c.lane, c.s);
      u.car.tail = c;
      let left = 26, still = 0;
      yield (dt) => {
        T.send(u.car, c.lane, Math.max(3, c.s - 8));
        u.car.dest.through = true;
        still = c.v < 0.6 ? still + dt : 0;
        return still > 1.6 || (left -= dt) < 0 || !d.ctl || d.car !== c;
      };
      if (d.car !== c) return yield* this.approach(u, d, 'taking a car');
      if (still <= 1.6) return yield* this.chase(u, c);
      c.state = 'stopped';
    }
    let at = d.ctl ? { lane: c.lane, s: c.s } : null;
    for (let n = 0; n < 60 && !at; n++) {
      at = T.kerb(c, 9 + c.v * 1.5);
      if (!at) yield 0.4;
      T.send(u.car, c.lane, c.s);
      u.car.dest.through = true;
    }
    if (!at) return this.let_(c);
    let there = false;
    if (d.ctl) there = true;
    else T.send(c, at.lane, at.s, () => ((there = true), (c.state = 'stopped')));
    let wait = 45, slow = 0, again = 3;
    // (the unit comes up behind: never past where it is to stand)
    u.near = false;
    const stand = Math.max(2.5, at.s - (c.len + u.car.len) / 2 - 4.6);
    T.send(u.car, at.lane, stand, () => ((u.near = true), (u.car.state = 'stopped')));
    u.car.dest.close = true;
    yield (dt) => {
      if (u.car.lane === at.lane && u.car.s > stand - 1 && u.car.s < at.s && !u.near) (u.near = true), (u.car.state = 'stopped'), (u.car.dest = null), (u.car.latTo = Math.max(u.car.latTo, 2.6));
      // (held up a little way back by whoever is between: that will do)
      slow = there && !u.near && far(u.car, c) < 32 && u.car.v < 1 ? slow + dt : 0;
      if (slow > 1.5) (u.near = true), (u.car.state = 'stopped'), (u.car.dest = null), (u.car.lat = u.car.latTo = Math.max(u.car.lat, 2.6));
      if (!u.near && u.car.state !== 'stopped' && (again -= dt) < 0) (again = 3), (u.car.path.length = 0);
      return (there && u.near) || (wait -= dt) < 0;
    };
    if (!there) return this.let_(c);
    c.state = u.car.state = 'stopped';
    c.off = true;
    u.car.siren = false;
    u.scene = c;
    this.tally_.stops++;
    o.stats.stops++;
    V.s = this.street(c);
    u.state = `Traffic stop, ${this.where(c)}`;
    if (call) call.found = true;
    yield 1.5;
    // ---- the plate first: some always do, some do not
    const careful = why === 'call' || rng() < 0.35 + o.years * 0.02 + (o.calm - 0.5) * 0.4;
    if (c.crew) return yield* this.fight(u, c, 'job'), this.over_(call);
    if (careful) {
      u.state = 'Running the plate';
      yield this.say(o, said(rng, DESK.ask.slice(0, 1), '', { p: c.plate, u: u.k + 1 }), true);
      yield* this.check(c);
      if (d.stolen || (d.robber && call)) {
        yield this.desk(u, d, V);
        return yield* this.felony(u, c, V, call);
      }
    }
    // ---- up to the window
    yield* this.getOut(u);
    const T1 = T.spot(c, -c.len / 2 - 0.7, -1.7), tall = c.type === CAR.VAN || c.type === CAR.TRUCK, T2 = tall ? T.spot(c, 0.2, -2.9) : T.spot(c, -0.55, -1.62);
    if (moodOf(o) === 'On edge') o.touch = true;
    yield this.walk(o, [T1, T2], o.energy < 0.35 ? 1.1 : 1.45);
    // (out of a cab that high they climb down to talk)
    if (tall) this.out(d, T.spot(c, 1.5, -1.95)), (d.look_ = o);
    o.look_ = d;
    u.state = `Talking to the driver`;
    yield 0.6;
    yield this.speak(o, 'hello', V);
    if (yield* this.menace(u, c, V, 0.5)) return this.over_(call);
    yield this.speak(d, 'hello', V);
    yield* this.papers(d, o, u);
    // (somebody reaches for their papers, and it looks like something else)
    if (['edge', 'hard'].includes(toneOf(o)) && ['nervous', 'polite'].includes(d.mood) && rng() < 0.34) {
      o.gun = true;
      o.pose = POSE.AIM;
      yield this.speak(o, 'freeze');
      d.pose = POSE.HANDS;
      yield this.speak(d, 'scared');
      yield 1.3;
      yield this.speak(o, 'easy');
      o.gun = false;
      o.pose = POSE.STAND;
      d.pose = POSE.DRIVE;
      feel(o, { calm: -0.05 });
      o.drew = true;
      this.rate(-4, 0);
      this.log(`Ofc. ${o.name.split(' ')[1]} drew on a driver reaching for a wallet`, 'bad', c);
    }
    const reason = why || (d.wrong && !told ? d.wrong : '');
    if (line(rng, 'O', 'why', reason)) yield this.say(o, line(rng, 'O', 'why', reason, V));
    if (told && !reason && !d.warrant && !d.stolen) this.rate(-2.5, 0); // (stopped for nothing)
    yield this.speak(d, 'why', V);
    yield 0.4 + rng() * 0.6;
    // ---- and a few words about where they are going: it is told once, and heard as the officer is tonight
    const S0 = d.story, how = toneOf(o);
    yield this.say(o, said(rng, ASK, how));
    yield 0.3 + (S0.kind === undefined ? 0.9 : 0.2) + rng() * 0.4;
    yield this.say(d, said(rng, S0.a));
    yield 0.4 + rng() * 0.5;
    yield this.say(o, said(rng, S0.r, how));
    yield 0.3 + (S0.kind === undefined ? 0.8 : 0);
    yield this.say(d, said(rng, S0.b, how));
    if (S0.kind > 0.4) feel(o, { warm: 0.03 });
    // (it does not hold: whoever listens hears it)
    if (S0.kind === undefined && !d.drunk) o.doubt = rng() < 0.35 + o.years * 0.03;
    if (yield* this.menace(u, c, V, 0.35)) return this.over_(call);
    if (d.mood === 'rude') feel(o, { warm: -0.04, calm: -0.02 });
    else if (d.mood === 'chatty' || d.mood === 'polite') feel(o, { warm: 0.02 });
    yield this.speak(o, 'sit');
    // ---- back to the car with it
    o.look_ = null;
    yield this.walk(o, [T1, T.spot(u.car, 1, -1.5)], 1.4, POSE.WRITE);
    u.state = 'Checking their name';
    yield 1;
    yield this.say(o, said(rng, DESK.ask, '', { p: c.plate, f: d.name, n: d.name.split(' ')[1], i: d.name.split(' ')[0], u: u.k + 1 }), true);
    yield 2.2 + rng() * 2 + (1 - o.energy) * 2;
    yield* this.check(c);
    this.licence(d, u, true);
    yield this.desk(u, d, V);
    if (u.off && !d.warrant && !d.stolen) return yield* this.verdict(u, c, V, 'warn', call);
    if (d.warrant || d.stolen) {
      // (a cool head waits for somebody)
      if (o.calm - o.hurt * 0.3 > 0.45 && this.nearest(c, (q) => q !== u && q.auto).length) yield* this.waitFor(u);
      yield this.walk(o, [T1, T2], 1.4);
      o.look_ = d;
      if (yield* this.menace(u, c, V, 1)) return this.over_(call);
      return yield* this.arrest(u, c, V, d.stolen ? 'stolen car' : d.warrant, call);
    }
    yield this.walk(o, [T1, T2], 1.4);
    o.look_ = d;
    if (d.drunk) {
      yield this.say(o, line(rng, 'O', 'drinking', '', V));
      yield this.say(d, line(rng, 'D', 'drinks', '', V));
      yield this.speak(o, 'out');
      yield this.speak(d, 'out');
      this.out(d, T.spot(c, 0.2, -1.4));
      yield this.walk(d, [T.spot(c, -c.len / 2 - 1.4, -0.2)], 0.9);
      o.look_ = d;
      yield this.say(o, line(rng, 'O', 'test', '', V));
      yield this.walk(d, [T.spot(c, -c.len / 2 - 1.6, 1.9), T.spot(c, -c.len / 2 - 1.2, -0.3)], 0.7);
      return yield* this.arrest(u, c, V, 'drunk driving', call, true);
    }
    // ---- whoever is beside them, for an officer who asks
    const by = (c.riders || []).find((p) => p.car === c);
    if (by && (by.warrant ? rng() < 0.75 : rng() < 0.12 + (toneOf(o) === 'hard' || toneOf(o) === 'edge' ? 0.3 : 0) + (o.doubt ? 0.2 : 0))) {
      o.look_ = by;
      yield this.say(o, said(rng, ASKBY, toneOf(o)));
      yield 0.5;
      yield* this.papers(by, o, u);
      u.state = 'Checking the passenger';
      yield this.say(o, `Unit ${u.k + 1}, 10-27 and 10-29 on a passenger, ${by.name}.`, true);
      yield 2.4;
      this.licence(by, u, true);
      yield this.desk(u, by, V);
      if (by.warrant) {
        yield this.speak(o, 'out', V);
        this.out(by, T.spot(c, by.seat > 1 ? -0.8 : 0.2, by.seat === 2 ? -1.5 : 1.5));
        by.pose = POSE.HANDS;
        c.riders = c.riders.filter((q) => q !== by);
        yield 1;
        yield this.walk(by, [T.spot(c, -c.len / 2 - 1.1, by.seat === 2 ? -0.6 : 0.8)], 1.1, POSE.HANDS);
        yield this.walk(o, [T1, T.spot(c, -c.len / 2 - 2, 0.2)], 1.5);
        o.look_ = by;
        yield this.speak(o, 'arrest', V);
        by.pose = POSE.CUFFED;
        by.held = true;
        yield 1;
        this.let_(c);
        return yield* this.takeIn(u, { ...c, driver: null, x: c.x, z: c.z, ghost: true }, by.warrant, call, by);
      }
      o.look_ = d;
    }
    // ---- a licence that is no good
    const st = d.id_?.status;
    if (st === 'SUSPENDED' || st === 'NONE') {
      yield this.say(o, st === 'NONE' ? 'You cannot drive without a license.' : 'Your license is suspended. You know that, right?');
      yield this.speak(d, 'why', V);
      if (rng() < 0.35 + (toneOf(o) === 'hard' ? 0.35 : 0) - o.warm * 0.25) return yield* this.arrest(u, c, V, 'driving without a license', call);
      return yield* this.verdict(u, c, V, 'ticket', call);
    }
    // ---- a look inside, for those who want one
    const tone = toneOf(o);
    if (rng() < (tone === 'hard' ? 0.24 : tone === 'edge' ? 0.14 : 0.05) + (o.doubt ? 0.4 : 0) + (d.stash ? 0.1 + o.years * 0.012 : 0)) {
      yield this.say(o, line(rng, 'O', 'search', '', V));
      if (yield* this.menace(u, c, V, 0.8)) return this.over_(call);
      this.out(d, T.spot(c, 0.2, -1.4));
      yield this.walk(d, [T.spot(c, -c.len / 2 - 1.3, 0.4)], 1.2);
      o.look_ = null;
      u.state = 'Searching the car';
      yield this.walk(o, [T.spot(c, 0.1, -1.25)], 1.3, POSE.KNEEL);
      yield 5;
      if (d.stash && !d.armed) {
        // (out on the boot lid with it, and into a bag)
        yield this.say(o, line(rng, 'O', 'drugs', '', V));
        o.pose = POSE.STAND;
        yield this.walk(o, [T.spot(c, -c.len / 2 + 0.4, -1.45)], 1.4);
        const lid = T.spot(c, -c.len / 2 + 0.5, -0.2);
        this.lay(d.stash, lid, 1.06, c.yaw, 40);
        o.look_ = lid;
        yield 2.4;
        this.lay('bag', T.spot(c, -c.len / 2 + 0.5, 0.25), 1.05, c.yaw + 0.3, 38);
        yield this.speak(d, 'why', V);
        yield this.say(o, `Unit ${u.k + 1}, narcotics recovered, ${this.where(c)}. Bagged and tagged.`, true);
        this.rate(1, 3);
        return yield* this.arrest(u, c, V, 'possession', call, true);
      }
      if (d.armed) {
        yield this.say(o, line(rng, 'O', 'found', '', V));
        return yield* this.arrest(u, c, V, 'an unlicensed gun', call, true);
      }
      o.pose = POSE.STAND;
      yield this.say(o, line(rng, 'O', 'clean', '', V));
      this.rate(-1.5, 0);
      yield this.walk(d, [T.spot(c, -c.len / 2 - 1, -1.4), T.spot(c, 0.2, -1.4)], 1.4);
      this.into(d, c);
      yield this.walk(o, [T1, T2], 1.4);
      o.look_ = d;
    }
    // ---- and what they make of it: how bad it was, how it was taken, and how they feel
    const bad = { speeding: 0.62, 'ran a red light': 0.7, 'on the phone': 0.45, 'expired plates': 0.4, 'a tail light out': 0.2, weaving: 0.6 }[reason] ?? 0;
    const mercy = o.warm * 0.55 + (d.mood === 'polite' ? 0.12 : d.mood === 'rude' ? -0.25 : 0.04) + (o.energy < 0.3 ? 0.2 : 0) + (S0.kind || 0) * (0.1 + o.warm * 0.2) + rng() * 0.3;
    if (d.mood === 'rude' && tone === 'hard' && rng() < 0.28) {
      // (nothing one is arrested for, but there it is)
      this.log(`Ofc. ${V.n && o.name.split(' ')[1]} lost patience and arrested a driver for talking back`, 'bad', c);
      this.rate(-7, 0);
      return yield* this.arrest(u, c, V, 'talking back', call);
    }
    yield* this.verdict(u, c, V, bad === 0 ? 'warn' : bad > mercy ? 'ticket' : 'warn', call);
  },
  *verdict(u, c, V, what, call) {
    const o = u.o, d = c.driver;
    yield this.speak(o, what, V);
    yield this.speak(d, what === 'warn' ? 'thanks' : 'ticket', V);
    this.tally_[what === 'warn' ? 'warnings' : 'tickets']++;
    o.stats[what === 'warn' ? 'warnings' : 'tickets']++;
    this.rate(what === 'warn' ? 0.8 : -0.2, what === 'warn' ? 0.2 : 0.9);
    this.log(`Unit ${u.k + 1}: ${what === 'warn' ? 'a warning' : 'a ticket'}${d.wrong ? `, ${d.wrong}` : ''}. ${d.name}`, '', c);
    d.wrong = '';
    if (d.mood === 'rude') feel(o, { warm: -0.03 });
    feel(o, { energy: -0.02 });
    o.look_ = null;
    this.let_(c);
    if (call) call.done = true;
    yield* this.getIn(u);
    yield 1;
    yield this.alone(u, o.drew ? 'drew' : null);
    o.drew = false;
    yield 0.8;
  },
  // Records answers: what they have on whoever it is
  desk(u, d, V) {
    const st = d.id_?.status, own = d.reg_, key = d.stolen ? 'stolen' : d.warrant ? 'warrant' : st === 'SUSPENDED' ? 'suspended' : st === 'NONE' ? 'none' : st === 'EXPIRED' ? 'lapsed' : own && own.owner !== d.name ? 'borrowed' : d.wrong === 'expired plates' ? 'expired' : 'clean', text = said(this.rng, DESK[key], '', { u: u.k + 1, n: d.name.split(' ')[1], x: d.warrant, o: own?.owner });
    this.send(PMSG.SAY, { u: u.k, n: 'Records', f: 1, o: 1, r: 1, d: 1, text });
    return 0.9 + text.length * 0.05;
  },
  // to nobody, in the car
  alone(u, what = null) {
    return this.say(u.o, said(this.rng, ALONE, what || toneOf(u.o)));
  },
  // c is let go
  let_(c) {
    c.hunted = null;
    c.spared = this.t + 400;
    if (c.driver) c.driver.seen_ = this.t + 14;
    c.keep = false;
    c.state = 'drive';
    c.off = false;
    c.dest = null;
    c.pace = 0.9;
    c.stays = false;
    if (c.driver && !c.driver.car && !c.driver.held && c.driver.hp > 0 && this.people.has(c.driver.id)) this.into(c.driver, c);
    if (c.driver?.car === c) c.driver.pose = POSE.DRIVE;
    if (c.driver?.ctl) this.wheel(c);
  },
  over_(call) {
    if (call) call.done = true;
  },
  // somebody else is to come, and does (or does not, for a while)
  *waitFor(u) {
    const [b] = this.nearest(u.car, (q) => q !== u);
    if (!b) return;
    u.state = 'Waiting for backup';
    this.begin_(b, this.assist(b, u));
    let left = 24;
    yield (dt) => (left -= dt) < 0 || (!b.o.car && far(b.o, u.car) < 30);
  },

  // ---------------------------------------------------------------- does it turn? True: it did, and that has been seen to
  *menace(u, c, V, k) {
    const d = c.driver, o = u.o, rng = this.rng, tone = toneOf(o);
    const push = k * (tone === 'hard' || tone === 'edge' ? 1.35 : 1) * (this.units.filter((q) => !q.o.car && far(q.o, c) < 25).length > 1 ? 0.6 : 1) * (0.5 + d.nerve);
    const r = d.turns || d.runs ? 0.999 * rng() : rng(), lost = d.stolen || d.warrant || d.robber;
    if (d.armed && (d.turns || r < (lost ? 0.42 : 0.1) * push)) {
      // (some say something first, some do not)
      if (rng() < 0.55) this.say(d, line(rng, 'D', 'pull', ''));
      yield* this.fight(u, c);
      return true;
    }
    if (d.runs || (lost && r > 1 - 0.14 * push)) {
      this.say(d, line(rng, 'D', 'flee', ''));
      yield 0.4;
      if (rng() < 0.6) yield* this.chase(u, c);
      else yield* this.foot(u, c);
      return true;
    }
    return false;
  },

  // ---------------------------------------------------------------- hands behind the back
  *arrest(u, c, V, what, call, isOut = false) {
    const T = this.traffic, o = u.o, d = c.driver;
    u.state = 'Making an arrest';
    if (!isOut) {
      yield this.speak(o, 'out', V);
      yield this.speak(d, 'out', V);
      if (d.armed && (yield* this.menace(u, c, V, 0.6))) return this.over_(call);
      this.out(d, T.spot(c, 0.2, -1.4));
      d.pose = POSE.HANDS;
      yield 0.6;
    }
    yield this.walk(d, [T.spot(c, -c.len / 2 - 1.1, -0.4)], 1.1, POSE.HANDS);
    d.face = c.yaw;
    yield this.walk(o, [T.spot(c, -c.len / 2 - 2, -0.4)], 1.5);
    o.look_ = d;
    yield this.speak(o, 'arrest', V);
    yield 1.6;
    d.pose = POSE.CUFFED;
    d.held = true;
    yield this.speak(d, 'held', V);
    yield this.say(o, line(this.rng, 'O', 'rights', '', V));
    yield* this.takeIn(u, c, what, call, d);
  },
  // d is in cuffs: into the back, to the station, and out again
  *takeIn(u, c, what, call, d = c.driver) {
    const T = this.traffic, o = u.o;
    this.tally_.arrests++;
    o.stats.arrests++;
    this.rate(what === 'talking back' ? 0 : 1.5, what === 'talking back' ? 0 : 4);
    this.log(`Unit ${u.k + 1}: ${d.name} arrested, ${what}`, 'good', c);
    feel(o, { warm: 0.03, energy: -0.05 });
    if (call) call.done = true;
    o.look_ = null;
    const door = T.spot(u.car, -0.7, 1.5);
    this.walk(o, [T.spot(u.car, 2.9, 1.2), T.spot(u.car, -1.5, 1.7)], 1.25);
    yield this.walk(d, [T.spot(u.car, 2.9, 0.4), T.spot(u.car, 1.2, 1.5), door], 1.15, POSE.CUFFED);
    yield 0.8;
    this.into(d, u.car, 3);
    if (!c.ghost) {
      // (a friend with a licence drives it home; else it is towed, and they walk)
      const mate = (c.riders || []).find((p) => p.car === c && p.id_?.status === 'VALID');
      c.driver = null;
      c.hunted = null;
      if (mate && !d.stolen && !d.robber && c.len) {
        c.riders = c.riders.filter((p) => p !== mate);
        mate.kind = WHO.DRIVER;
        c.driver = mate;
        this.into(mate, c);
        this.let_(c);
      } else {
        c.tow = 26;
        c.off = true;
        for (const p of c.riders || []) if (p.car === c) this.flees(p, c);
      }
    }
    yield () => !o.to;
    yield this.walk(o, [T.spot(u.car, -2.9, 0.6), T.spot(u.car, -2.9, -1.3), T.spot(u.car, 0.3, -1.45)], 1.6);
    this.into(o, u.car);
    yield 1.2;
    u.scene = null;
    u.car.lit = false;
    u.state = `Taking ${d.name} in`;
    const S = this.g.world.patrol.places.station;
    yield* this.pullUp(u, S.lane, S.s, 150);
    u.car.lit = false;
    yield 2.5;
    this.book(d, what, d.hurt);
    this.leave(d);
    yield 2;
    yield this.say(o, `Unit ${u.k + 1}, one 10-15 booked. Show me 10-8.`, true);
  },

  // ---------------------------------------------------------------- a car that is known to be wrong: out of it from a distance
  *felony(u, c, V, call) {
    const T = this.traffic, o = u.o, d = c.driver, rng = this.rng;
    if (o.calm - o.hurt * 0.3 > 0.35) yield* this.waitFor(u);
    u.state = 'High-risk stop';
    yield* this.getOut(u);
    o.gun = true;
    yield this.walk(o, [T.spot(u.car, 1.1, -1.25)], 1.6, POSE.AIM);
    o.look_ = c;
    yield this.say(o, line(rng, 'O', 'felony', '', V));
    yield 1 + rng() * 2;
    if (yield* this.menace(u, c, V, 0.9)) return this.over_(call);
    this.say(d, line(rng, 'D', 'give', ''));
    this.out(d, T.spot(c, 0.2, -1.4));
    d.pose = POSE.HANDS;
    yield 1.2;
    yield this.walk(d, [T.spot(c, -c.len / 2 - 1.6, -1.2)], 1, POSE.HANDS);
    d.pose = POSE.KNEEL;
    yield 0.8;
    yield this.walk(o, [T.spot(c, -c.len / 2 - 2.6, -1.4)], 1.4, POSE.AIM);
    o.gun = false;
    o.pose = POSE.STAND;
    o.look_ = d;
    yield this.speak(o, 'arrest', V);
    d.held = true;
    d.pose = POSE.CUFFED;
    yield 1.4;
    yield* this.takeIn(u, c, d.robber ? 'armed robbery' : d.stolen ? 'stolen car' : d.warrant || 'fleeing', call, d);
  },

  // ---------------------------------------------------------------- after a car that does not stop
  *chase(u, c) {
    // (nobody at the wheel any more: whoever is left of a crew is met where they stand)
    if (!c.driver) {
      if (c.crew) yield* this.fight(u, c, 'chase');
      return this.over_(u.call);
    }
    const T = this.traffic, rng = this.rng, d = c.driver, call = u.call, V = { s: this.street(c), n: d.name.split(' ')[1], c: this.looks(c), p: c.plate, x: d.warrant };
    for (const q of [u.o]) if (!q.car) yield* this.getIn(u);
    this.tally_.chases++;
    c.state = d.ctl ? 'free' : 'flee';
    c.off = false;
    c.dest = null;
    c.stays = true;
    c.path.length = 0;
    c.keep = true;
    c.hunted = u;
    if (d.car !== c) this.into(d, c);
    d.pose = POSE.DRIVE;
    u.scene = c;
    u.car.state = 'drive';
    u.car.siren = u.car.lit = true;
    u.car.tail = c;
    u.state = 'In pursuit';
    d.runs = false;
    this.say(u.o, line(rng, 'O', 'runs', '', V), true);
    this.central(line(rng, 'C', 'chase', '', V), 3);
    this.log(`Pursuit: ${V.c}, ${V.p}, ${this.where(c)}`, 'hot', c);
    for (const b of this.nearest(c, (q) => q !== u && q.auto, 2)) this.begin_(b, this.assist(b, u));
    let lost = 0, held = 0, t = 0;
    const nerve = 45 + d.nerve * 80;
    for (;;) {
      yield 0.25;
      t += 0.25;
      if (c.gone) return this.over_(call);
      const pack = this.units.filter((q) => q.o.hp > 0 && (q === u || q.with === u)), near = Math.min(...pack.map((q) => far(q.car, c)));
      if (u.off) {
        this.rate(1, -3);
        this.log('Pursuit called off', 'note', c);
        this.let_(c);
        c.keep = false;
        return this.over_(call);
      }
      T.send(u.car, c.lane, Math.min(this.net.lanes[c.lane].len - 3, c.s + 2));
      u.car.dest.through = true;
      lost = near > 150 ? lost + 0.25 : 0;
      held = near < 13 && c.v < 4 ? held + 0.25 : 0;
      // (too fast into a corner, or into something)
      const l = this.net.lanes[c.lane];
      this.driveby(c, pack);
      if (c.state === 'crashed') break;
      if (d.car !== c) return yield* this.fight(u, this.afoot(d), d.gun ? '' : 'bare'), this.over_(call);
      if (!d.ctl && l.link && l.turn !== 's' && !l.hw && rng() < 0.018 + d.nerve * 0.012 + pack.length * 0.005) {
        c.state = 'crashed';
        c.bent = true;
        c.latTo = c.lat = 2.4;
        c.v = 0;
        d.hp -= rng() * 55;
        this.send(PMSG.BANG, { crash: 1, x: c.x, z: c.z });
        this.log(`They have crashed, ${this.where(c)}`, 'hot', c);
        break;
      }
      if (lost > 11) {
        this.say(u.o, line(rng, 'O', 'lost', '', V), true);
        this.log(`Lost the ${V.c}`, 'bad', c);
        this.rate(0, -5);
        feel(u.o, { warm: -0.06 });
        this.alone(u, 'lost');
        this.let_(c);
        c.keep = false;
        return this.over_(call);
      }
      if (held > 2 || (!d.ctl && t > nerve * (c.crew ? 1.5 : 1))) {
        c.state = 'stopped';
        break;
      }
    }
    yield () => c.v < 0.5;
    // the unit up behind it
    let left = 14;
    T.send(u.car, c.lane, Math.max(3, c.s - 10), null);
    u.car.dest.close = true;
    yield (dt) => far(u.car, c) < 15 || (left -= dt) < 0;
    u.car.state = 'stopped';
    u.car.dest = null;
    u.car.siren = false;
    u.state = 'Suspect stopped';
    feel(u.o, { calm: -0.06, energy: -0.08 });
    if (c.crew) return yield* this.fight(u, c, 'chase'), this.over_(call);
    if (d.ctl) {
      let left = 7;
      yield (dt) => (left -= dt) < 0 || d.gun || d.ctl?.give || d.car !== c || !d.ctl;
      if (d.car !== c || d.gun) return yield* this.fight(u, d.car === c ? c : this.afoot(d), d.gun ? '' : 'bare'), this.over_(call);
    }
    const r = d.ctl ? 1 : rng();
    if (d.hp > 25 && d.armed && r < 0.62) return yield* this.fight(u, c, 'chase'), this.over_(call);
    if (d.hp > 40 && r < 0.6) return yield* this.foot(u, c), this.over_(call);
    yield* this.felony(u, c, V, call);
  },

  // ...and on foot
  *foot(u, c) {
    const T = this.traffic, o = u.o, d = c.driver, rng = this.rng, V = { s: this.street(c) };
    if (o.car) yield* this.getOut(u);
    o.look_ = null;
    this.out(d, T.spot(c, 0.3, 1.5));
    c.off = true;
    u.state = 'Chasing on foot';
    this.say(o, line(rng, 'O', 'foot', '', V), true);
    this.log(`Running on foot, ${this.where(c)}`, 'hot', c);
    // (along the pavement, round to the right at the corner)
    let lane = this.net.lanes[c.lane], s = c.s + 2, t = 0;
    if (lane.link) (lane = this.net.lanes[lane.next[0]]), (s = 2);
    const quick = 4.9 + d.nerve * 1.1, legs = 4.7 + o.energy * 1.7 - o.hurt, till = 7 + rng() * 9;
    const run = (p, v) => {
      const q = T.spot(this.at(lane.id, Math.min(lane.len, s)), 0, PAVE);
      p.look_ = null;
      p.to = { ...q, v };
    };
    while (t < till + 12) {
      yield 0.1;
      t += 0.1;
      s += quick * 0.1;
      if (s > lane.len) {
        const r = lane.next.map((i) => this.net.lanes[i]).find((l) => l.turn === 'r') || this.net.lanes[lane.next[0]];
        if (!r || !r.link) break;
        (lane = this.net.lanes[r.next[0]]), (s = 0);
      }
      run(d, quick);
      o.look_ = null;
      o.to = { x: d.x, z: d.z, v: legs + (t > till ? 1.2 : 0) };
      if (t > 2 && far(o, d) < 1.3) {
        d.to = o.to = null;
        d.pose = POSE.KNEEL;
        this.say(d, line(rng, 'D', 'give', ''));
        yield 1.2;
        d.held = true;
        d.pose = POSE.CUFFED;
        o.pose = POSE.STAND;
        yield this.say(o, line(rng, 'O', 'caught', '', V), true);
        this.walk(o, [T.spot(u.car, 3, 1.4)], 2.6);
        yield this.walk(d, [T.spot(u.car, 3.4, 1.2)], 2.4, POSE.CUFFED);
        yield () => !o.to;
        return yield* this.takeIn(u, c, 'running from a stop', u.call, d);
      }
      if (far(o, d) > 32) break;
    }
    this.say(o, line(rng, 'O', 'lost', '', V), true);
    this.log('The driver got away on foot', 'bad', o);
    this.rate(0, -4);
    o.to = null;
    yield 1.5;
    this.wanted.push({ ...d, warrant: d.warrant || 'fleeing', car: null, to: null, way: null, look_: null, pose: POSE.STAND });
    this.leave(d);
    c.driver = null;
    c.hunted = null;
    c.tow = 20;
    yield* this.getIn(u);
  },

  // two of them, after it
  *words(w, mate) {
    const [q, a] = PAIR.shot[Math.floor(this.rng() * PAIR.shot.length)];
    yield this.walk(mate.o, [{ x: w.o.x + 1.4, z: w.o.z - 0.9 }], 2);
    mate.o.look_ = w.o;
    yield 1.2;
    yield this.say(mate.o, q);
    yield 0.8;
    yield this.say(w.o, a['']);
  },
  // what is left in those who were there
  after(c, d, up) {
    for (const q of up) feel(q.o, { hurt: 0.35 + this.rng() * 0.3, calm: -0.15, energy: -0.2, warm: -0.08 });
    this.rate(d.hp <= 0 ? -3 : 2, 5);
    void c;
  },
  // an officer who has been in one comes in for a while
  *shaken(u) {
    const o = u.o;
    o.gun = false;
    o.look_ = null;
    u.scene = null;
    yield* this.getIn(u);
    yield 1;
    yield this.alone(u, 'shot');
    yield 2;
    yield this.say(o, line(this.rng, 'O', 'relief', ''), true);
    const S = this.g.world.patrol.places.station;
    u.state = 'Heading in, shaken';
    yield* this.pullUp(u, S.lane, S.s + 10, 120);
    u.car.lit = false;
    u.state = 'Taking a moment';
    yield 25;
    feel(o, { hurt: -0.25, energy: 0.15, calm: 0.05 });
  },
  // an officer is down: somebody has to come
  fallen(u, c) {
    const o = u.o;
    o.fell = true;
    o.gun = false;
    o.to = o.look_ = null;
    o.pose = POSE.DOWN;
    u.state = 'OFFICER DOWN';
    this.say(o, line(this.rng, 'O', 'hit', '', { s: this.where(c) }), true);
    this.log(`OFFICER DOWN: ${o.name}, ${this.where(c)}`, 'hot', o);
    this.rate(-2, -8);
    for (const q of this.units) if (q !== u && q.o.hp > 0) feel(q.o, { hurt: 0.22, calm: -0.1, warm: -0.1 });
    if (this.fire?.u !== u) this.halt(u.job), (u.job = null);
    this.central(line(this.rng, 'C', 'down', '', { s: this.where(c) }), 2.2);
    this.medic(c, o, u);
  },
  // an ambulance for p. u: whose officer it is
  medic(c, p, u = null, done = null) {
    const m = this;
    this.play((function* () {
      const T = m.traffic, H = m.g.world.patrol.places.hospital, t0 = m.t;
      yield 2;
      const near = nearestLane(m.net, p.x, p.z, (q) => !q.hw || Math.abs(p.y) > 3);
      const a = T.add({ type: CAR.AMBULANCE, tint: 0, plate: 'MEDIC 1', driver: null, pace: 1, stays: true, siren: true, lit: true, keep: true, lane: H.lane, s: H.s });
      let there = false, left = 110;
      T.send(a, near.lane, Math.min(m.net.lanes[near.lane].len - 4, near.s + 7), () => (there = true));
      a.dest.close = true;
      yield (dt) => there || far(a, p) < 9 || (left -= dt) < 0;
      a.state = 'stopped';
      a.siren = false;
      const q = m.person(WHO.MEDIC, { ...m.folk.person(), car: a });
      yield 1;
      m.out(q, T.spot(a, 0.2, -1.4));
      if (m.people.has(p.id)) yield m.walk(q, [{ x: p.x + 0.7, z: p.z + 0.3 }], 3.4, POSE.KNEEL);
      q.look_ = p;
      yield 6.5;
      // (the sooner somebody is with them, the better it goes)
      if (!m.people.has(p.id)) return;
      const lives = p.kind !== WHO.OFFICER && p.hp > -20 && !p.out ? true : !p.out && m.rng() < Math.max(0.12, (p.kind === WHO.OFFICER ? 0.9 : 0.66) - Math.max(0, m.t - t0 - 18) * 0.011 + Math.max(-0.3, p.hp * 0.006));
      if (lives) m.tally_.saved++, m.rate(1.5, 1), m.log(`${p.name} is alive, on the way to St. Brigid`, 'good', a);
      else if (p.kind === WHO.OFFICER) m.tally_.fallen++, m.rate(0, -6), m.log(`Officer ${p.name} did not make it`, 'hot', a);
      else m.tally_.dead++, m.log(`${p.name} died at the scene`, 'bad', a);
      if (u) u.gone = !lives;
      if (lives && p.kind !== WHO.OFFICER) m.ward.push({ p: { ...p }, t: 70 + m.rng() * 60, what: 'shooting at an officer' });
      m.leave(p);
      done?.();
      yield m.walk(q, [T.spot(a, 0.2, -1.4)], 2);
      m.leave(q);
      a.state = 'drive';
      a.siren = lives;
      a.lit = lives;
      T.send(a, H.lane, H.s, () => (a.tow = 0.1));
      a.tow = 150;
      if (!u) return;
      // somebody else takes the car out
      yield 25;
      if (m.units[u.k] !== u) return;
      m.traffic.drop(u.car);
      const S = m.g.world.patrol.places.station;
      u.car = T.add({ type: CAR.POLICE, tint: 0, plate: `PAPD ${u.k + 1}`, driver: null, pace: 0.95, stays: true, unit: u.k, lane: S.lane, s: S.s });
      m.crew(u);
      m.free(u);
      m.log(`Ofc. ${u.o.name} takes over as Unit ${u.k + 1}`, 'note');
    })());
  },

  // ---------------------------------------------------------------- to stand by another unit
  *assist(u, v) {
    const T = this.traffic, o = u.o;
    u.going = true;
    u.with = v;
    u.car.siren = u.car.lit = true;
    u.state = `Backing up Unit ${v.k + 1}`;
    if (this.fire && !this.fire.over && this.fire.u === v) this.later.push({ t: 5.5 + this.rng() * 3 + u.k * 0.4, f: () => u.o.hp > 0 && this.say(u.o, line(this.rng, 'O', 'coming', '', { u: u.k + 1 }), true) });
    for (let t = 0; t < 140 && o.car; t += 0.4) {
      const q = v.scene || v.car, hot = this.fire && !this.fire.over;
      if (!v.scene && t > 3) break;
      const d = far(u.car, q);
      if (d < 24 && (!v.scene || v.scene.v < 1)) break;
      const l = q.lane, back = v.scene?.v < 1 ? Math.max(3, v.car.s - 9) : q.s;
      T.send(u.car, v.scene?.v < 1 ? v.car.lane : l, Math.min(this.net.lanes[l].len - 3, back));
      u.car.dest.through = v.scene?.v > 1;
      u.car.dest.close = true;
      void hot;
      yield 0.4;
    }
    u.going = false;
    if (!v.scene) return void (u.with = null);
    u.car.state = 'stopped';
    u.car.dest = null;
    u.car.siren = false;
    u.scene = v.scene;
    if (o.car) yield* this.getOut(u);
    const c = v.scene;
    if (c) {
      const fight = this.fire && !this.fire.over;
      this.say(o, line(this.rng, 'O', 'here', '', { u: u.k + 1 }), true);
      o.gun = fight || v.state === 'High-risk stop';
      yield this.walk(o, [T.spot(v.car, -1.6, fight ? 1.5 : 1.8)], fight ? 4.6 : 1.8, o.gun ? POSE.COVER : POSE.STAND);
      o.look_ = c;
      if (o.gun && !fight) o.pose = POSE.AIM;
      if (!fight && !v.o.car && v.o.hp > 0 && far(v.o, o) < 9) {
        const [q, a] = PAIR.come[Math.floor(this.rng() * PAIR.come.length)];
        yield this.say(o, q);
        yield this.say(v.o, a[toneOf(v.o)] || a.plain);
      }
      let left = 90;
      yield (dt) => ((left -= dt), this.fire && !this.fire.over && !o.gun && (o.gun = true), left < 0 || !v.scene || o.hp <= 0 || (u.off && !(this.fire && !this.fire.over)) || (c.state === 'flee' && (left = -1)));
    }
    u.with = null;
    if (o.hp <= 0) return;
    o.gun = false;
    yield 1;
    yield* this.getIn(u);
  },

  // ---------------------------------------------------------------- a call that is about people, not a car
  *attend(u, k) {
    const T = this.traffic, o = u.o, rng = this.rng, V = { s: k.place };
    u.going = true;
    u.car.siren = u.car.lit = true;
    u.state = `Heading to ${k.title.toLowerCase()}, ${k.place}`;
    yield* this.pullUp(u, k.lane, Math.max(4, k.s - (k.kind === 'crash' ? 13 : 7)), 120);
    u.going = false;
    if (k.done) return;
    if (k.units[0] !== u.k) {
      yield 14;
      return;
    }
    u.scene = u.car;
    u.state = `At ${k.title.toLowerCase()}`;
    yield* this.getOut(u, 1.45);
    const m = { x: (k.who[0].x + k.who[1].x) / 2, z: (k.who[0].z + k.who[1].z) / 2 }, by = { x: m.x + (u.car.x - m.x) * 0.22, z: m.z + (u.car.z - m.z) * 0.22 };
    yield this.walk(o, [by], 1.5);
    o.look_ = m;
    // (what it is about, told in turns)
    const L = k.kind === 'crash' ? WRECKS : ROWS;
    this.row = ((this.row ?? Math.floor(rng() * 9)) + 1) % 90;
    for (const [w, text] of L[this.row % L.length]) {
      const p = w === 'O' ? o : k.who[w];
      if (w !== 'O') o.look_ = p;
      yield this.say(p, typeof text === 'string' ? text : text[toneOf(o)]);
      yield 0.2 + rng() * 0.5;
    }
    // (a warm one talks it down; a short one makes it worse)
    if (k.kind === 'argument' && rng() < 0.3 - o.warm * 0.22 + (toneOf(o) === 'hard' ? 0.12 : 0)) {
      const p = k.who[Math.floor(rng() * 2)];
      yield this.speak(o, 'arrest', V);
      p.held = true;
      p.pose = POSE.CUFFED;
      this.leave(k.who.find((q) => q !== p));
      yield* this.takeIn(u, { driver: p, x: p.x, z: p.z }, 'a street fight', k);
      return;
    }
    yield 0.8;
    feel(o, { warm: 0.03, energy: -0.03 });
    this.rate(2.5, 1.5);
    this.log(`Unit ${u.k + 1}: ${k.kind === 'crash' ? 'crash cleared' : 'argument settled'}, ${k.place}`, 'good', k);
    o.look_ = null;
    k.done = true;
    if (k.cars) for (const c of k.cars) (c.keep = false), (c.tow = 14 + rng() * 6);
    const at = this.at(k.lane, k.s);
    for (const [n, p] of k.who.entries()) {
      if (k.cars) continue;
      this.walk(p, [T.spot(at, n ? 26 : -26, HALF_ROAD + 0.8)], 1.3);
      const me = this;
      this.play((function* () {
        yield 20;
        me.leave(p);
      })());
    }
    yield* this.getIn(u);
    this.say(o, line(rng, 'O', 'clear', '', { s: this.street(k) }), true);
  },
};
