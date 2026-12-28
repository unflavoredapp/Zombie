// Somebody who is taken over (laid onto PatrolMatch): whoever plays walks them, or drives them, with the keys, and does with them what they please - and
// the police make of it what they make of anybody. p.ctl: { keys, give, fire }; this.mine: { p } or null.
import { raycastWorld } from '../../shared/collision.js';
import { nearestLane, HALF_ROAD } from '../../shared/patrol/roads.js';
import { ACTS, CAR, KEY, POSE, WHO } from '../../shared/patrol/patrol.js';
import { line } from './lines.js';
import { toneOf, feel } from './people.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), _hit = { t: -1, col: null, terrain: false };

export const hands = {
  take(how, id, x, z) {
    this.letGo();
    let p = null;
    if (how === 1) {
      const c = this.traffic.get(id);
      if (c && c.unit === undefined && c.type !== CAR.AMBULANCE) p = c.driver?.id ? c.driver : null;
    } else if (how === 2) p = this.people.get(id);
    else if (how === 3) {
      // (somebody of the pavement's crowd, who is only the picture's: made real where they stand; id: their face, and which they are)
      p = this.person(WHO.PERSON, { ...this.folk.driver({ f: !!(id & 128) }), warrant: '', armed: false, drunk: false, stolen: false, look: 100000 + (id & 127), f: !!(id & 128), x, z });
    }
    if (!p || p.unit !== undefined || p.kind === WHO.MEDIC || p.held || p.hp <= 0) return;
    p.ctl = { keys: 0, give: false, fire: false };
    p.look_ = p.to = p.way = null;
    this.mine = { p };
    if (p.car && !p.seat) this.wheel(p.car);
  },
  // the car goes where it is steered from here on, not along its lane
  wheel(c) {
    if (c.state === 'stopped' || c.state === 'crashed') return;
    c.state = 'free';
    c.stays = c.keep = true;
    c.dest = null;
    c.path.length = 0;
  },
  letGo() {
    const p = this.mine?.p;
    this.mine = null;
    if (!p) return;
    p.ctl = null;
    p.to = null;
    if (p.kind === WHO.PERSON && !p.car && !p.held && p.hp > 0 && !this.units.some((u) => u.scene?.driver === p)) this.later.push({ t: 25, f: () => !p.ctl && !p.held && !p.car && p.hp > 0 && !p.gang && this.leave(p) });
    const c = p.car;
    if (!c || c.state !== 'free') return;
    const l = nearestLane(this.net, c.x, c.z, (q) => q.next.length || this.net.nodes[q.to].edge);
    if (l) (c.lane = l.lane), (c.s = l.s), (c.lat = 0), (c.latTo = 0);
    c.state = 'drive';
    c.stays = c.keep = !!c.hunted;
  },
  // clear so far that way? m
  room(x, y, z, dx, dz, m) {
    raycastWorld(this.g.world, x, y, z, dx, 0, dz, m, _hit);
    return _hit.t > 0 && !_hit.terrain ? _hit.t : m;
  },
  steered(dt) {
    const p = this.mine?.p;
    if (!p) return;
    if (!this.people.has(p.id) || p.held || p.hp <= 0) return void this.letGo();
    const k = p.ctl.keys, Y = this.g.world.arena.level + 0.7, on = (b) => !!(k & b);
    p.ctl.fire = on(KEY.FIRE);
    const c = p.car;
    if (c && !p.seat) {
      // ---- at the wheel. (Stopped by the police: the pedal is an answer)
      if (c.state === 'stopped' && on(KEY.GO)) {
        const u = this.units.find((q) => q.scene === c && q.o.hp > 0);
        c.state = 'drive';
        c.off = false;
        this.wheel(c);
        if (u) this.halt(u.job), (u.job = this.play(this.chase(u, c), () => this.free(u)));
        else c.hunted = null;
      }
      if (c.state === 'drive' || c.state === 'flee') this.wheel(c);
      if (c.state !== 'free' || c.bent) return;
      const top = 34, v = c.fwd ?? c.v, go = on(KEY.GO) ? (v < 0 ? 14 : 8.5 * (1 - v / top)) : on(KEY.BACK) ? (v > 0.5 ? -15 : -5) : -Math.sign(v) * 1.6;
      let n = v + go * dt;
      if (on(KEY.STOP)) n = Math.abs(v) < 0.5 ? 0 : v - Math.sign(v) * 13 * dt;
      if (!on(KEY.GO) && !on(KEY.BACK) && Math.abs(n) < 0.2) n = 0;
      n = Math.max(-7, Math.min(top, n));
      const turn = ((on(KEY.LEFT) ? 1 : 0) - (on(KEY.RIGHT) ? 1 : 0)) * Math.min(1, Math.abs(n) / 4) * Math.sign(n || 1) * (on(KEY.STOP) ? 2.1 : 1.55) * (1 / (1 + Math.abs(n) / 26));
      c.turn_ = (c.turn_ || 0) + (turn - (c.turn_ || 0)) * Math.min(1, dt * 7);
      c.yaw += c.turn_ * dt;
      c.dx = -Math.sin(c.yaw);
      c.dz = -Math.cos(c.yaw);
      const s = Math.sign(n) || 1, nose = c.len / 2 + 0.15, step = Math.abs(n) * dt;
      let free = Math.min(...[-0.8, 0, 0.8].map((r) => this.room(c.x - c.dz * r, Y, c.z + c.dx * r, c.dx * s, c.dz * s, nose + step + 0.4)));
      for (const o of this.traffic.cars) {
        if (o === c || Math.abs(o.y - c.y) > 2 || far(o, c) > 9) continue;
        const a = (o.x - c.x) * c.dx * s + (o.z - c.z) * c.dz * s, b = Math.abs(-(o.x - c.x) * c.dz + (o.z - c.z) * c.dx);
        if (a > 0 && b < 1.75 && a - (o.len / 2) * Math.abs(o.dx * c.dx + o.dz * c.dz) - 0.9 < free) (free = Math.max(0, a - (o.len / 2) * Math.abs(o.dx * c.dx + o.dz * c.dz) - 0.9)), free < nose + step && (c.into = o);
      }
      if (free < nose + step) {
        const hard = Math.abs(n);
        n = hard > 6 ? -n * 0.22 : 0;
        if (hard > 5) this.send(4, { crash: 1, soft: 1, x: c.x + c.dx * nose, z: c.z + c.dz * nose }), this.noise(p, 'crash');
        if (hard > 21) (c.bent = true), (c.state = 'crashed'), (p.hp -= 10 + this.rng() * 25), this.log(`They have crashed, ${this.where(c)}`, 'hot', c);
        c.into = null;
      } else (c.x += c.dx * n * dt), (c.z += c.dz * n * dt);
      c.x = Math.max(-470, Math.min(470, c.x));
      c.z = Math.max(-470, Math.min(470, c.z));
      c.fwd = n;
      c.v = Math.abs(n);
      c.brake = on(KEY.BACK) || on(KEY.STOP);
      const l = nearestLane(this.net, c.x, c.z, (q) => (c.y > this.g.world.arena.level + 3 ? q.hw || q.ramp : !q.hw));
      if (l) {
        (c.lane = l.lane), (c.s = l.s);
        // (as high as the road there)
        const q = this.at(l.lane, l.s);
        c.y += ((l.d < 6 ? q.y : 0) - c.y) * Math.min(1, dt * 6);
        c.lat = Math.min(6, l.d);
        // how they drive, and whether anybody of ours sees it
        c.over = c.v > this.net.lanes[l.lane].limit * 0.447 * 1.35 ? (c.over || 0) + dt : 0;
        if (c.over > 1.5) this.noise(p, 'speeding');
        if (l.d > 7 && c.v > 7) this.noise(p, 'driving on the pavement');
        else if (c.v > 6 && q.dx * c.dx + q.dz * c.dz < -0.6 && l.d < 1.8) this.noise(p, 'the wrong side of the road');
      }
      return;
    }
    if (c) return;
    // ---- on foot
    const v = p.hurt === 1 ? 0.9 : p.pose === POSE.HANDS ? 0 : on(KEY.FAST) ? 5 : 1.6;
    p.yaw += ((on(KEY.LEFT) ? 1 : 0) - (on(KEY.RIGHT) ? 1 : 0)) * 2.7 * dt;
    p.face = undefined;
    const go = (on(KEY.GO) ? 1 : 0) - (on(KEY.BACK) ? 0.6 : 0), dx = -Math.sin(p.yaw) * Math.sign(go), dz = -Math.cos(p.yaw) * Math.sign(go);
    p.look_ = null;
    if (go && v) {
      const d = Math.min(v * Math.abs(go) * dt, this.room(p.x, Y + 0.3, p.z, dx, dz, 0.9) - 0.45), hit = this.traffic.cars.some((o) => {
        const a = (p.x + dx * 0.4 - o.x) * o.dx + (p.z + dz * 0.4 - o.z) * o.dz, b = -(p.x + dx * 0.4 - o.x) * o.dz + (p.z + dz * 0.4 - o.z) * o.dx;
        return Math.abs(a) < o.len / 2 && Math.abs(b) < 0.95 && Math.abs(o.y - p.y) < 2;
      });
      if (d > 0 && !hit) (p.x += dx * d), (p.z += dz * d);
      if (![POSE.CUFFED].includes(p.pose)) p.pose = p.gun && !on(KEY.FAST) ? POSE.AIM : v > 3 ? POSE.RUN : POSE.WALK;
      p.dance = 0;
    } else if ([POSE.WALK, POSE.RUN, POSE.STAND, POSE.AIM].includes(p.pose)) p.pose = p.gun ? POSE.AIM : POSE.STAND;
    // (a shot, with nobody shooting back yet)
    if (p.ctl.fire && p.gun && !(this.fire && !this.fire.over && this.fire.all?.some((f) => f.d === p)) && (p.cd = (p.cd ?? 0) - dt) <= 0) {
      p.cd = 0.3;
      const M = this.mind(p), at = [...this.units.filter((u) => u.o.hp > 0).map((u) => u.o), ...this.people.values()].filter((q) => q !== p && q.hp > 0 && far(q, p) < 45 && this.ahead_(p, q) > 0.93 && this.between(p, q) < 2).sort((a, b) => far(a, p) - far(b, p))[0];
      if (M.ammo > 0) {
        M.ammo--;
        if (at) {
          const part = this.shoot(p, at, 0.6);
          if (part && at.hp <= 0 && at.unit === undefined && !at.held) (at.to = null), (at.look_ = null), (at.pose = POSE.DOWN), at.car && this.out(at, this.traffic.spot(at.car, 0, -1.7)), this.medic(this.afoot(at), at);
          for (const u of this.units) if (u.o === at && at.hp <= 0 && !at.fell) this.fallen(u, this.afoot(p));
        } else this.send(4, { a: p.id, x: p.x - Math.sin(p.yaw) * 30, z: p.z - Math.cos(p.yaw) * 30 });
        this.noise(p, 'shooting');
      }
    }
    if (p.gun) this.noise(p, 'a gun');
  },
  ahead_(p, q) {
    const l = far(p, q) || 1;
    return (-(Math.sin(p.yaw) * (q.x - p.x)) - Math.cos(p.yaw) * (q.z - p.z)) / l;
  },
  // ---- what else they do (ACTS), theirs or anybody's
  does(what, id = 0) {
    const p = id ? this.people.get(id) || this.traffic.get(id)?.driver : this.mine?.p, rng = this.rng;
    if (!p || p.held || p.hp <= 0 || p.unit !== undefined) return;
    const c = p.car;
    if (what === ACTS.DOOR) {
      if (c) {
        if (c.v > 2.5 || c.state === 'flee') return;
        if (c.state === 'free') c.state = 'stopped';
        c.v = c.fwd = 0;
        c.off = true;
        c.riders = (c.riders || []).filter((q) => q !== p);
        this.out(p, this.traffic.spot(c, p.seat > 1 ? -0.8 : 0.2, p.seat === 1 || p.seat === 3 ? 1.6 : -1.6));
        p.seat = 0;
        if (c.driver === p) (c.left_ = p), !this.units.some((u) => u.scene === c) && ((c.driver = null), (c.keep = false));
        p.kind = WHO.PERSON;
        return;
      }
      // (whichever is nearest: and out with whoever has it)
      const o = this.traffic.cars.filter((q) => q.unit === undefined && q.type !== CAR.AMBULANCE && q.v < 3 && far(q, p) < 4 && !q.bent).sort((a, b) => far(a, p) - far(b, p))[0];
      if (!o) return;
      const was = o.driver?.id ? o.driver : null;
      if (was && was !== p) {
        this.say(p, 'Out! Get out of the car!');
        o.driver = null;
        was.kind = WHO.PERSON;
        this.out(was, this.traffic.spot(o, 0.3, -1.8));
        was.pose = POSE.STAND;
        this.runs_(was);
        this.say(was, 'Hey! That is my car!');
        for (const r of o.riders || []) if (r.car === o) this.flees(r, o);
        this.noise(p, 'taking a car', 1);
        p.stolen = true;
      }
      o.driver = p;
      o.known = null;
      p.kind = WHO.DRIVER;
      this.into(p, o);
      o.state = 'drive';
      o.off = false;
      o.tow = 0;
      this.wheel(o);
      o.fwd = 0;
    } else if (what === ACTS.GUN) {
      (p.gun = !p.gun), (p.armed = true), this.mind(p);
      if (p.mind.ammo < 1) p.mind.ammo = 12;
      if (!p.ctl && !c) p.pose = p.gun ? POSE.AIM : POSE.STAND;
      if (p.gun) this.noise(p, 'a gun');
    } else if (what === ACTS.SHOUT) this.say(p, line(rng, 'D', 'mouth', '')), this.noise(p, 'shouting');
    else if (what === ACTS.PUNCH && !c) {
      const v = [...this.people.values()].filter((q) => q !== p && !q.car && q.hp > 0 && q.pose !== POSE.DOWN && far(p, q) < 2.6).sort((a, b) => far(a, p) - far(b, p))[0];
      p.swing = 1;
      p.look_ = v || null;
      this.send(4, { punch: p.id, b: v?.id || 0 });
      if (v) {
        this.say(v, v.unit !== undefined ? 'Hey!' : 'Ow! What is wrong with you?');
        if (v.unit === undefined && !v.gang) this.runs_(v);
      }
      this.noise(p, 'hitting people', v ? 1 : 0);
      if (v?.unit !== undefined) this.sees(this.units[v.unit], p, 'hitting an officer');
    } else if (what === ACTS.DANCE && !c) (p.dance = p.dance ? 0 : 1), p.dance && this.noise(p, 'dancing in the road');
    else if (what === ACTS.HANDS) {
      if (p.ctl) p.ctl.give = !p.ctl.give;
      p.gun = false;
      if (!c) p.pose = p.pose === POSE.HANDS ? POSE.STAND : POSE.HANDS;
    } else if (what === ACTS.HORN && c) this.send(4, { horn: 1, x: c.x, z: c.z }), this.noise(p, 'the horn');
    else if (what === ACTS.BURN && c) (c.burn = this.t + 2.2), this.send(4, { burn: c.id }), this.noise(p, 'a burnout');
  },

  // ---------------------------------------------------------------- who notices
  // sure: somebody rings about it even if none of ours is near
  noise(p, what, sure = 0) {
    if (p.seen_ > this.t || p.held) return;
    const loud = { shooting: 170, crash: 90, 'taking a car': 60, 'hitting people': 50, 'the horn': 45 }[what] || 55, weak = ['shouting', 'the horn', 'dancing in the road'].includes(what);
    const u = this.units.filter((q) => q.o.hp > 0 && (q.o.car ? this.loose(q) : !q.job || q.going) && far(q.o, p) < loud && this.between(p, q.o) < (loud > 100 ? 3 : 2)).sort((a, b) => far(a.o, p) - far(b.o, p))[0];
    if (u && (!weak || this.rng() < 0.75)) return this.sees(u, p, what);
    if (weak && !u) return void (p.seen_ = this.t + 1.5);
    if (sure || ['shooting', 'a gun', 'crash'].includes(what)) {
      // (nobody of ours: somebody at a window has a telephone)
      p.seen_ = this.t + 25;
      this.later.push({ t: 5 + this.rng() * 6, f: () => {
        if (!this.people.has(p.id) || p.held || p.hp <= 0) return;
        const c = p.car, k = { id: this.callId++, kind: what === 'shooting' || what === 'a gun' ? 'robbery' : 'argument', title: { shooting: 'Shots heard', 'a gun': 'Person with a gun', crash: 'Reckless driver', 'taking a car': 'Car taken' }[what] || 'Somebody attacked', text: c ? `A ${this.looks(c)}, ${c.plate}` : `${p.f ? 'A woman' : 'A man'} on foot`, units: [], age: 0, wait: 7, x: p.x, z: p.z, who: [p, p], p, car: c || undefined };
        k.place = this.where(p);
        this.calls.push(k), this.tally_.calls++, this.log(`${k.title}, ${k.place}. ${k.text}`, 'call', k);
      } });
    }
  },
  sees(u, p, what) {
    p.seen_ = this.t + 12;
    this.later.push({ t: 0.7 + this.rng() * 1.8, f: () => {
      if (!this.people.has(p.id) || p.held || p.hp <= 0 || u.o.hp <= 0 || (u.job && !u.going)) return;
      if (p.car) {
        if (p.car.hunted) return;
        p.wrong = ['speeding', 'weaving'].includes(what) ? what : 'speeding';
        return this.begin_(u, this.stop(u, p.car, p.gun || p.stolen ? 'call' : 'speeding'));
      }
      this.begin_(u, this.approach(u, p, what));
    } });
  },
  // up to somebody on foot, about whatever it was
  *approach(u, p, what) {
    const T = this.traffic, o = u.o, rng = this.rng, V = { n: p.name.split(' ')[1], s: this.street(p), u: u.k + 1 }, arms = () => p.gun || what === 'shooting';
    u.going = true;
    u.car.siren = u.car.lit = arms() || far(u.car, p) > 60;
    u.state = `Heading to somebody, ${this.where(p)}`;
    this.say(o, arms() ? `Unit ${V.u}, 10-32, person with a gun, ${V.s}.` : `Unit ${V.u}, I will be out with one on ${V.s}.`, true);
    if (o.car) {
      for (let t = 0; t < 60 && far(u.car, p) > 17; t += 0.5) {
        const a = this.afoot(p);
        T.send(u.car, a.lane, a.s);
        u.car.dest.close = true;
        yield 0.5;
        if (!this.people.has(p.id) || p.hp <= 0 || p.car) break;
      }
      u.car.state = 'stopped';
      u.car.dest = null;
      u.car.siren = false;
      u.car.lit = true;
    }
    u.going = false;
    if (!this.people.has(p.id) || p.held || p.hp <= 0 || far(u.car, p) > 60) return;
    if (p.car) return yield* this.stop(u, p.car, 'call');
    u.state = arms() ? 'High-risk stop' : 'Talking to somebody';
    if (o.car) yield* this.getOut(u);
    const c = this.afoot(p);
    u.scene = c;
    if (arms()) {
      // (they are told once)
      o.gun = true;
      o.look_ = p;
      o.pose = POSE.AIM;
      this.say(o, line(rng, 'O', 'gun', '', V));
      yield () => true;
      let left = 1.4 + o.calm * 2.6;
      yield (dt) => (left -= dt) < 0 || !p.gun || p.ctl?.fire;
      if (p.gun || what === 'shooting') return yield* this.fight(u, this.afoot(p), '');
      return yield* this.fight(u, this.afoot(p), 'bare');
    }
    this.say(o, line(rng, 'O', what.startsWith('hitting') ? 'punched' : 'street', '', V));
    // (they may walk off, or run)
    let t = 0;
    for (; t < 22; t += 0.2) {
      yield 0.2;
      if (!this.people.has(p.id) || p.car || p.hp <= 0) return yield* this.getIn(u);
      if (p.gun) return yield* this.fight(u, this.afoot(p), '');
      const n = far(o, p);
      if (n < 1.9) break;
      o.look_ = null;
      o.to = { x: p.x, z: p.z, v: n > 9 ? 4.4 : 1.8 };
      if (n > 14 && t > 3) {
        this.say(o, line(rng, 'O', 'halt', ''));
        return yield* this.fight(u, this.afoot(p), 'bare');
      }
    }
    o.to = null;
    o.look_ = p;
    p.dance = 0;
    if (!p.ctl) p.look_ = o;
    yield 0.4;
    if (what.startsWith('hitting') || what === 'taking a car' || rng() < (toneOf(o) === 'hard' ? 0.3 : toneOf(o) === 'edge' ? 0.18 : 0.03)) {
      yield this.speak(o, 'arrest', V);
      if (p.ctl) {
        // (hands up, or stand there: it is the same. Anything else is not)
        let left = 2.2;
        const at = { x: p.x, z: p.z };
        yield (dt) => (left -= dt) < 0 || far(p, at) > 2.4 || p.gun;
        if (p.gun) return yield* this.fight(u, this.afoot(p), '');
        if (far(p, at) > 2.4) return this.say(o, line(rng, 'O', 'halt', '')), yield* this.fight(u, this.afoot(p), 'bare');
      }
      p.held = true;
      p.pose = POSE.CUFFED;
      if (p.ctl) this.letGo();
      yield 1;
      yield this.speak(p, 'held', V);
      return yield* this.takeIn(u, { driver: p, x: p.x, z: p.z, ghost: true }, what.startsWith('hitting') ? 'assault' : what === 'taking a car' ? 'stolen car' : 'talking back', u.call, p);
    }
    yield this.say(p, line(rng, 'D', 'answer', ''));
    // papers, sometimes
    if (rng() < 0.5) {
      yield this.say(o, 'You have ID on you?');
      yield* this.papers(p, o, u);
      yield this.say(o, `Unit ${V.u}, 10-27 and 10-29 on ${p.name}.`, true);
      yield 2.4;
      this.licence(p, u, true);
      yield this.desk(u, p, V);
      if (p.warrant) return this.say(o, line(rng, 'O', 'halt', '')), yield* this.fight(u, this.afoot(p), 'bare');
    }
    yield this.say(o, line(rng, 'O', 'settle', ''));
    feel(o, { warm: -0.03, energy: -0.02 });
    this.rate(0.4, 0.3);
    p.seen_ = this.t + 20;
    if (!p.ctl) p.look_ = null;
    if (u.call) u.call.done = true;
    yield* this.getIn(u);
  },
};
void HALF_ROAD;
