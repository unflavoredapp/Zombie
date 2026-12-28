// A shooting (laid onto PatrolMatch). Nothing of it is written beforehand: whoever has the gun has a head of their own - nerve, an aim, legs, so many rounds,
// and a fear that comes and goes - and every few moments does what that head makes of things: shoots from the seat, gets out and runs as far as they feel
// like, turns round and fires, goes down behind a car, comes straight at them, drives off, stands there, gives up, or says so and does not. The officers
// have theirs. Who is hit, where, and what is left of them then, is each bullet's business.
import { raycastWorld } from '../../shared/collision.js';
import { LANE, HALF_ROAD, nearestLane } from '../../shared/patrol/roads.js';
import { POSE, WHO, PMSG } from '../../shared/patrol/patrol.js';
import { feel } from './people.js';
import { line } from './lines.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), PAVE = HALF_ROAD - LANE / 2 + 1.4, _hit = { t: -1, col: null, terrain: false };
const low = (p) => p.pose === POSE.COVER || p.pose === POSE.KNEEL || p.pose === POSE.DOWN;

export const gunfight = {
  // is there anything between a and b: 0 nothing, 1 a car one can be seen over, 2 all of it
  between(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, y = this.g.world.arena.level + 1.35;
    raycastWorld(this.g.world, a.x, y + (a.y > 3 ? a.y : 0), a.z, dx / l, 0, dz / l, l - 0.4, _hit);
    if (_hit.t > 0 && !_hit.terrain) return 2;
    let k = 0;
    for (const c of this.traffic.cars) {
      if (c === a.car || c === b.car || far(c, a) > l + 5 || Math.abs(c.y - b.y) > 2) continue;
      // (the line, in the car's own axes)
      const f = (p) => [(p.x - c.x) * c.dx + (p.z - c.z) * c.dz, -(p.x - c.x) * c.dz + (p.z - c.z) * c.dx], [x0, z0] = f(a), [x1, z1] = f(b), hl = c.len / 2, hw = 0.95;
      let t0 = 0, t1 = 1;
      for (const [p, q, h] of [[x0, x1 - x0, hl], [z0, z1 - z0, hw]]) {
        if (Math.abs(q) < 1e-6) {
          if (Math.abs(p) > h) t0 = 2;
          continue;
        }
        const u = (-h - p) / q, v = (h - p) / q;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 >= t1) continue;
      k = Math.max(k, low(b) && far(c, b) < hl + 1.6 ? 2 : 1);
    }
    return k;
  },
  // a head for it
  mind(d) {
    const r = this.rng;
    if (d.mind && d.mind.grit === undefined) d.mind = null;
    return (d.mind ||= { aim: 0.2 + r() * 0.42, legs: 4.4 + r() * 1.8, mad: r() * r(), grit: r(), ammo: 5 + Math.floor(r() * 12), mags: r() < 0.4 ? 1 : 0, fear: 0.12 + r() * 0.4 - d.nerve * 0.18 });
  },
  // somebody shoots at somebody. What comes of it: null, or where it went in
  shoot(p, at, acc) {
    const n = far(p, at), way = this.between(p, at), moving = at.to ? 0.62 : 1, rng = this.rng;
    const k = way === 2 ? 0 : (way ? 0.45 : 1) * (at.car ? 0.55 : 1) * (low(at) ? 0.7 : 1) * moving * Math.min(1, 9.5 / (n + 2.5)) * (p.to ? 0.35 : 1) * (p.hurt === 2 ? 0.55 : 1);
    const hit = rng() < acc * k * 1.25;
    let part = null;
    if (hit) {
      const r = rng(), vest = at.kind === WHO.OFFICER ? 0.42 : 1;
      part = r < 0.07 ? 'head' : r < 0.55 ? 'body' : r < 0.77 ? 'arm' : 'leg';
      at.hp -= part === 'head' ? 85 + rng() * 50 : part === 'body' ? (30 + rng() * 34) * vest : 10 + rng() * 16;
      if (part === 'leg' && at.hp > 0) at.hurt = 1;
      if (part === 'arm' && at.hp > 0 && at.hurt !== 1) at.hurt = 2;
    }
    this.send(PMSG.BANG, { a: p.id, b: at.id, hit: hit ? 1 : 0, way });
    return part;
  },

  // c: the car they came in (or, for somebody on foot, what stands in for one: afoot()). how: 'chase', 'bare' (nobody has a gun), 'job' (a heist)
  *fight(u, c, how = '') {
    const T = this.traffic, rng = this.rng, V = { s: this.where(c), u: u.k + 1 }, bare = how === 'bare';
    const all = [...new Set([c.driver, ...(c.crew || [])])].filter((p) => p && p.hp > 0 && !p.held && this.people.has(p.id) && !p.fought);
    if (!all.length) return;
    const d = all[0]; // (their driver may be gone already, and the rest of them not)
    const F = (this.fire = { c, d: all[0], u, t: 0, over: false, shots: 0, bare });
    if (!bare) this.tally_.shootings++;
    u.scene = c;
    u.car.lit = true;
    u.state = bare ? 'Chasing on foot' : 'SHOTS FIRED';
    if (bare) this.say(u.o, line(rng, 'O', 'foot', '', { s: this.street(d) }), true), this.log(`Running on foot, ${V.s}`, 'hot', d);
    for (const b of this.nearest(c, (q) => q !== u && q.o.hp > 0, bare ? 1 : all.length > 1 ? 5 : 3)) if (b.auto) this.begin_(b, this.assist(b, u));
    if (u.o.car && far(u.car, d) < 60) yield* this.getOut(u);
    if (!c.afoot) this.bystanders(c);
    const L = all.map((p) => {
      const f = Object.assign(Object.create(F), { root: F, d: p, M: this.mind(p), trail: [], lane: null, s: 0, plan: null, was: null, left: 0, unseen: 0, clean: 0, end: '' });
      if (bare) (f.M.ammo = f.M.mags = 0), (f.M.fear = Math.max(f.M.fear, 0.45));
      p.gun = !bare;
      p.held = false;
      p.fought = true;
      return (f.plans = this.plans(f, c, how)), f;
    });
    F.all = L;
    let told = 0;
    for (;;) {
      yield 0.1;
      F.t += 0.1;
      const open = L.filter((f) => !f.end);
      if (!open.length) break;
      const cops = this.units.filter((q) => q.o.hp > 0 && !q.o.car && open.some((f) => far(q.o, f.d) < (q === u || q.with === u ? 110 : 60)));
      F.up = cops.length;
      for (const f of open) this.suspect(f, cops, u);
      // ---- the officers: each at whoever is nearest that they can see
      if (!bare && F.shots > 0 && !told) {
        told = 1;
        this.log(`SHOTS FIRED, ${V.s}`, 'hot', c);
        this.say(u.o, line(rng, 'O', all.length > 1 ? 'many' : 'shots', '', { ...V, n: ['two', 'three', 'four', 'five'][all.length - 2] || 'several' }), true);
        this.central(line(rng, 'C', 'shots', '', { ...V, b: this.units.filter((q) => q.with === u).map((q) => `Unit ${q.k + 1}`).join(', ') || 'Any unit' }), 2.6);
      }
      if (told === 1 && F.t > 6 && cops.length < 2 && u.o.hp > 0 && rng() < 0.03) (told = 2), this.say(u.o, line(rng, 'O', 'need', '', V), true);
      const left = L.filter((f) => !f.end);
      if (left.length) for (const q of cops) {
        const f = left.reduce((a, b) => (far(q.o, b.d) + (this.between(q.o, b.d) === 2 ? 35 : 0) < far(q.o, a.d) + (this.between(q.o, a.d) === 2 ? 35 : 0) ? b : a));
        this.officer(q, f, u);
      }
      for (const q of this.units) if (q.o.hp <= 0 && !q.o.fell) this.fallen(q, c), left.forEach((f) => (f.M.fear += 0.12));
      if (F.t > 210) for (const f of left) f.end = 'gone', this.vanish(f);
    }
    F.over = true;
    // ---- somebody drove off with it, and it goes on from there
    const off = L.find((f) => f.end === 'drove');
    for (const f of L) f.d.fought = false;
    if (off && u.o.hp > 0) {
      if (u.call) u.call.units.length || 0;
      return yield* this.chase(u, c);
    }
    if (off) return this.away(off);
    if (L.length > 1) return yield* this.crewEnd(F, L, u, V);
    const f = L[0], up = this.units.filter((q) => q.o.hp > 0 && !q.o.car && far(q.o, f.d) < 80), w = up.sort((a, b) => far(a.o, f.d) - far(b.o, f.d))[0];
    if (f.end === 'gone') return yield* this.escaped(f, u);
    if (f.end === 'drop') yield* this.dropped(f, u, w, up, V);
    else yield* this.yields(f, u, w, up, V);
  },
  // what each may do, and how much they would like to
  plans(f, c, how) {
    const T = this.traffic, rng = this.rng, { d, M, root: F } = f;
    return {
      seat: { ok: () => d.car === c && M.ammo > 0, w: () => (F.t < 1.5 ? 1.7 : 1.1 - M.fear), go: () => 1.2 + rng() * 4, tick: () => ((d.look_ = f.mark), this.trigger(d, f, 0.3 + rng() * 0.55)) },
      bail: { ok: () => d.car === c, w: () => 0.9 + M.fear + (d.seat ? 0.8 : 0), go: () => {
        // (out on whichever side the officer is not, mostly)
        const o = f.mark || F.u.o, own = d.seat === 1 || d.seat === 3 ? 1.6 : -1.6, side = d.seat ? own : ((o.x - c.x) * -c.dz + (o.z - c.z) * c.dx > 0) === rng() < 0.82 ? -1.6 : 1.6;
        c.riders = (c.riders || []).filter((q) => q !== d);
        this.out(d, T.spot(c, d.seat > 1 ? -0.8 : 0.25, side));
        return 0.35;
      } },
      drive: { ok: () => d.car === c && !d.seat && !c.bent && c.state !== 'crashed' && !F.all.some((q) => q !== f && !q.end && !q.d.car && far(q.d, c) < 14 && F.t < 14), w: () => 0.55 + M.fear * 1.4 + (how === 'chase' ? -0.35 : 0), go: () => ((f.drove = true), 0) },
      back: { ok: () => !d.car && !c.afoot && !c.bent && F.all.some((q) => q !== f && !q.end && q.d.car === c && !q.d.seat) && far(d, c) < 30 && d.hurt !== 1, w: () => 1.7 + M.fear, go: () => ((d.look_ = null), this.walk(d, [T.spot(c, -0.4, 1.7)], M.legs), 5), tick: () => {
        if (far(d, c) > 2.6) return false;
        c.riders = [...(c.riders || []), d];
        this.into(d, c, 1 + (c.riders.length % 3));
        return true;
      } },
      run: { ok: () => !d.car && d.hurt !== 1, w: () => 0.8 + M.fear * 1.9 + (M.ammo ? 0 : 1.3), go: () => {
        this.route(f, d);
        f.away = 4 + rng() * rng() * 75 + (F.bare ? 25 : 0); // m: as far as they feel like
        f.fires = M.ammo && rng() < 0.3 + M.mad * 0.5; // (over the shoulder, too)
        return 30;
      }, tick: (dt) => {
        f.away -= M.legs * dt;
        const ok = this.along(f, d, M.legs * (d.hurt ? 0.8 : 1), dt);
        if (f.fires && rng() < 0.035) this.trigger(d, f, 0.6);
        return !ok || f.away <= 0;
      } },
      limp: { ok: () => !d.car && d.hurt === 1, w: () => 0.6 + M.fear, go: () => (this.route(f, d), 1.5 + rng() * 5), tick: (dt) => !this.along(f, d, 1.1, dt) },
      turn: { ok: () => !d.car && M.ammo > 0, w: () => 1.5 - M.fear + M.mad, go: () => ((d.to = null), (d.way = null), 0.9 + rng() * 2.8), tick: () => ((d.look_ = f.mark), (d.pose = POSE.AIM), this.trigger(d, f, 0.22 + rng() * 0.5)) },
      cover: { ok: () => !d.car && !!this.shelter(d, f.mark, 16), w: () => 1.5 - M.mad * 0.8, go: () => {
        const s = this.shelter(d, f.mark, 16);
        this.walk(d, [s], M.legs * (d.hurt ? 0.4 : 1), POSE.COVER);
        return 4 + rng() * 11;
      }, tick: () => {
        if (d.to) return;
        d.look_ = f.mark;
        f.peek = (f.peek ?? 0.6) - 0.1;
        if (f.peek < -0.9) f.peek = 0.5 + rng() * 1.6;
        d.pose = f.peek < 0 && M.ammo ? POSE.AIM : POSE.COVER;
        if (f.peek < -0.2) this.trigger(d, f, 0.3 + rng() * 0.4);
      } },
      rush: { ok: () => !d.car && M.ammo > 0 && f.mark && far(f.mark, d) < 24 && d.hurt !== 1, w: () => M.mad * 1.4, go: () => 1 + rng() * 2.2, tick: () => {
        if (!f.mark) return true; // (nobody left to go for)
        d.look_ = null;
        d.to = far(f.mark, d) > 3 ? { x: f.mark.x, z: f.mark.z, v: 3.4 } : null;
        this.trigger(d, f, 0.45);
      } },
      freeze: { ok: () => true, w: () => 0.16, go: () => 0.7 + rng() * 1.6, tick: () => void ((d.to = null), (d.look_ = f.mark)) },
      give: { ok: () => F.t > 1.6 && F.up > 0, w: () => Math.max(0, M.fear - 0.45) * 2.4 * (1.25 - M.grit) * (F.up > 1 ? 1.5 : 1) + (M.ammo ? 0 : F.bare ? 0.15 : 0.7) + (d.hurt === 1 ? 0.8 : 0) + (d.hp < 45 ? 0.6 : 0), go: () => ((f.gives = true), 0) },
    };
  },
  // one of them, for a tenth of a second
  suspect(f, cops, u) {
    const { d, M, root: F } = f, rng = this.rng;
    if (!this.people.has(d.id)) return void (f.end = 'gone');
    const seen = cops.filter((q) => this.between(d, q.o) < 2);
    f.mark = (seen.length ? seen : cops).map((q) => q.o).sort((a, b) => far(a, d) - far(b, d))[0] || null;
    M.fear = Math.max(0, Math.min(1.2, M.fear + 0.0022 * cops.length - 0.002 + (d.hp < 60 ? 0.003 : 0)));
    if (d.hp <= 0 || (d.hp < 26 && rng() < 0.012)) {
      f.end = 'drop';
      d.hp = Math.min(d.hp, 12);
      return this.falls(f, u);
    }
    if (d.ctl) {
      // (somebody else is doing the thinking: hands.js)
      if (d.ctl.give) f.gives = true;
      if (d.ctl.fire && !F.bare) this.trigger(d, f, 0.26);
      if (!F.trail0 || far(F.trail0, d) > 2.5) (F.trail0 = { x: d.x, z: d.z }), f.trail.push(F.trail0);
    } else if (!f.plan || (f.left -= 0.1) <= 0) {
      f.was = f.plan;
      d.look_ = d.to = d.way = null;
      const l = Object.entries(f.plans).filter(([k, p]) => p.ok() && (k !== f.was || k === 'seat')).map(([k, p]) => [k, Math.max(0.02, p.w()) * (0.55 + rng() * 0.9)]);
      let r = rng() * l.reduce((s, q) => s + q[1], 0);
      f.plan = l[0]?.[0] || 'freeze';
      for (const [k, w] of l) if ((r -= w) <= 0) {
        f.plan = k;
        break;
      }
      f.left = f.plans[f.plan].go();
    } else if (f.plans[f.plan].tick?.(0.1) === true) f.left = 0;
    if (f.drove) {
      f.end = 'drove';
      // (whoever is not in it is left to look after themselves)
      return;
    }
    if (f.lying > 0) {
      // (hands up, and not meant)
      if ((f.lying -= 0.1) > 0) return void ((d.pose = POSE.HANDS), (d.to = null), (f.left = 9));
      this.say(d, line(rng, 'D', 'pull', ''));
      (d.gun = true), (M.fear = 0), (f.plan = null);
    }
    if (f.gives) {
      if (!d.ctl && M.ammo && rng() < 0.05 + M.mad * 0.12 && !f.lied) {
        (f.gives = false), (f.lied = true), (f.lying = 1.6 + rng() * 2.4), (d.gun = false);
        this.say(d, line(rng, 'D', 'give', ''));
        if (d.car) this.out(d, this.traffic.spot(d.car, 0.2, -1.6));
        return;
      }
      f.end = 'give';
      d.gun = false;
      d.to = d.way = d.look_ = null;
      if (F.all.length > 1) {
        this.say(d, line(rng, 'D', 'give', ''));
        if (d.car) this.out(d, this.traffic.spot(d.car, d.seat > 1 ? -0.8 : 0.2, d.seat === 1 || d.seat === 3 ? 1.6 : -1.6));
        d.pose = POSE.KNEEL;
        this.lay('gun', { x: d.x + 0.9, z: d.z + 0.6 }, 0.17, rng() * 6, 90);
      }
      return;
    }
    // ---- out of everybody's sight for long enough
    f.unseen = seen.length || (f.mark && far(f.mark, d) < 14) ? 0 : f.unseen + 0.1;
    f.clean = cops.length ? 0 : f.clean + 0.1;
    if (f.unseen > 15 || f.clean > (F.all.length > 1 ? 16 : 9)) (f.end = 'gone'), F.all.length > 1 && this.vanish(f);
  },
  falls(f, u) {
    const { d, root: F } = f, V = { s: this.where(d) };
    if (F.all.length < 2) return; // (dropped() sees to it)
    if (d.car) this.out(d, this.traffic.spot(d.car, d.seat > 1 ? -0.8 : 0.1, d.seat === 1 || d.seat === 3 ? 1.7 : -1.7));
    d.gun = false;
    d.to = d.way = d.look_ = null;
    d.pose = POSE.DOWN;
    d.out = d.hp <= -55 && this.rng() < 0.75;
    this.lay('gun', { x: d.x - 0.6, z: d.z - 0.5 }, 0.17, this.rng() * 6, 120);
    const w = this.units.filter((q) => q.o.hp > 0 && !q.o.car).sort((a, b) => far(a.o, d) - far(b.o, d))[0] || u;
    if (w.o.hp > 0) this.say(w.o, line(this.rng, 'O', 'down', '', V), true);
    this.medic(F.c, d);
  },
  vanish(f) {
    const { d } = f;
    this.log(`${d.name} got away, ${this.where(d)}. Be on the lookout`, 'bad', d);
    this.wanted.push({ ...d, warrant: 'shooting at an officer', armed: true, hp: Math.max(40, d.hp), car: null, to: null, way: null, look_: null, pose: POSE.STAND, fought: false, ctl: null, mind: { ...d.mind, ammo: 8, fear: 0.2 } });
    if (d.car && !d.seat) this.away(f);
    else this.leave(d);
  },
  // several of them, and it is over: who is on their knees is cuffed and taken in, one to a car; who is down has the ambulance coming
  *crewEnd(F, L, u, V) {
    const { c } = F, rng = this.rng, up = () => this.units.filter((q) => q.o.hp > 0 && !q.o.car && L.some((f) => far(q.o, f.d) < 90)), give = L.filter((f) => f.end === 'give'), drop = L.filter((f) => f.end === 'drop');
    this.after(c, { hp: drop.length ? 0 : 1 }, up());
    c.hunted = null;
    c.driver = null;
    c.tow = 90;
    if (u.call) u.call.done = true;
    for (const q of up()) (q.o.to = null), (q.o.pose = POSE.AIM), (q.o.look_ = (give[0] || drop[0] || L[0]).d);
    yield 1.2;
    for (const f of [...give, ...drop]) {
      const w = up().sort((a, b) => far(a.o, f.d) - far(b.o, f.d))[0];
      if (!w || !this.people.has(f.d.id)) continue;
      this.say(w.o, line(rng, 'O', f.end === 'drop' ? 'breathing' : 'kneel', ''));
      yield this.walk(w.o, [{ x: f.d.x + 0.7, z: f.d.z + 0.4 }], 2.6, POSE.AIM);
      w.o.gun = false;
      w.o.look_ = f.d;
      yield 1.3;
      f.d.held = true;
      if (f.end === 'give') f.d.pose = POSE.CUFFED;
    }
    for (const q of up()) (q.o.gun = false), (q.o.pose = POSE.STAND);
    const w = up()[0];
    if (w) this.say(w.o, line(rng, 'O', 'code4', '', V), true), this.central(line(rng, 'C', 'clear', '', V), 2.4);
    let mine = null;
    for (const f of give) {
      if (!this.people.has(f.d.id)) continue;
      const q = up().filter((x) => x !== u && !x.has).sort((a, b) => far(a.o, f.d) - far(b.o, f.d))[0], what = F.what || 'shooting at an officer';
      if (q) (q.has = 1), this.begin_(q, this.takeIn(q, { driver: f.d, x: f.d.x, z: f.d.z, ghost: true }, what, null, f.d));
      else if (!mine && u.o.hp > 0) mine = f;
      else this.later.push({ t: 20, f: () => this.people.has(f.d.id) && (this.book(f.d, what, f.d.hurt), this.leave(f.d)) }); // (the van comes for the rest)
    }
    for (const q of this.units) q.has = 0;
    for (const f of drop) (this.tally_.arrests++), w && w.o.stats.arrests++;
    if (u.o.hp <= 0) return;
    if (mine) return yield* this.takeIn(u, { driver: mine.d, x: mine.d.x, z: mine.d.z, ghost: true }, F.what || 'shooting at an officer', u.call, mine.d);
    const mate = up().find((q) => q !== u && far(q.o, u.o) < 30);
    if (mate) yield* this.words(u, mate);
    yield 6;
    yield* this.shaken(u);
  },
  // a pull of it, no sooner than every so often
  trigger(p, F, every) {
    const d = F.d, M = d.mind;
    if ((p.cd = (p.cd ?? 0.25) - 0.1) > 0) return;
    p.cd = every;
    if (!F.mark || this.between(p, F.mark) === 2) return;
    if (M.ammo <= 0) {
      if (M.mags > 0) (M.mags = 0), (M.ammo = 10), (p.cd = 2.4);
      return;
    }
    M.ammo--;
    F.root.shots++;
    d.shotT = F.root.t;
    p.aimAt = F.mark;
    if (this.shoot(p, F.mark, M.aim) && F.mark.hp > 0 && this.rng() < 0.6) this.say(F.mark, line(this.rng, 'O', 'imhit', ''), true);
  },
  // an officer in it, for a tenth of a second
  officer(q, F, u) {
    const o = q.o, d = F.d, rng = this.rng, n = far(o, d), way = this.between(o, d), M = d.mind;
    if (o.quick === undefined || o.fightOf !== F.root) {
      o.fightOf = F.root;
      o.prey_ = d;
      o.quick = F.t + Math.max(0.2, 1.25 - o.calm * 0.6 - o.years * 0.018 - o.energy * 0.2) * (q === u ? 1 : 0.6);
      o.rounds = 15;
      o.at_ = 0;
      o.moveT = 0;
    }
    if (o.prey_ !== d) (o.prey_ = d), (o.at_ = 0), (o.look_ = null);
    if (F.t < o.quick) return;
    if (!o.gun && !F.bare) {
      o.gun = true;
      if (F.shots) this.say(o, line(rng, 'O', 'gun', '', { s: this.where(o) }));
    }
    o.moveT -= 0.1;
    // (out of sight, or a long way off: after them, by the way they went)
    if (way === 2 || n > 34) {
      if (d.car) {
        if (!o.to) this.walk(o, [this.shelter(o, d, 20, true) || { x: o.x + (d.x - o.x) * 0.3, z: o.z + (d.z - o.z) * 0.3 }], 3.6, POSE.COVER);
        return;
      }
      if (low(d) && n < 30) {
        // (dug in behind something: round the side of it)
        if (!o.to || o.moveT <= 0) {
          const a = Math.atan2(o.x - d.x, o.z - d.z) + (q.k % 2 ? 0.7 : -0.7), r = Math.max(7, n * 0.85);
          o.moveT = 2.5;
          o.look_ = null;
          o.to = { x: d.x + Math.sin(a) * r, z: d.z + Math.cos(a) * r, v: 3 };
        }
        return;
      }
      const L = F.trail;
      if (o.at_ < L.length - 1 && far(o, L[o.at_]) < 1.6) o.at_++;
      while (o.at_ < L.length - 1 && far(o, L[o.at_ + 1]) < far(o, L[o.at_])) o.at_++;
      const g = way < 2 || !L.length ? d : L[Math.min(o.at_, L.length - 1)];
      o.look_ = null;
      o.to = { x: g.x, z: g.z, v: 4.5 + o.energy * 1.4 - o.hurt * 0.8 - (o.hurt ? 0 : 0) };
      return;
    }
    // (in sight. Somebody running with their back turned is not shot at, but by the few who are not themselves)
    const danger = d.gun && (F.t - (d.shotT ?? -9) < 3 || d.pose === POSE.AIM || d.car || low(d) || F.shots === 0) && (F.shots > 0 || o.calm < 0.5);
    if (d.to && !d.car && !danger) {
      o.look_ = null;
      if (n > 5 || d.to) o.to = { x: d.x, z: d.z, v: 4.7 + o.energy * 1.3 - o.hurt };
      // (close enough to bring them down)
      if (n < 1.5 && rng() < 0.12 + (o.calm + o.energy) * 0.08) F.gives = F.caught = true;
      return;
    }
    if (o.moveT <= 0 && !o.to && o.pose !== POSE.COVER && rng() < 0.35) {
      const s = this.shelter(o, d, 9);
      o.moveT = 5 + rng() * 6;
      if (s && far(s, o) > 0.8) return void this.walk(o, [s], 4.2, POSE.COVER);
    }
    if (o.to && o.after === undefined) o.to = null;
    if (o.to) return;
    o.look_ = d;
    o.cd = (o.cd ?? 0.3) - 0.1;
    o.pose = o.cd < 0.4 || way === 0 ? POSE.AIM : POSE.COVER;
    if (o.cd > 0) return;
    if (o.rounds <= 0) {
      (o.rounds = 15), (o.cd = 2.2), (o.pose = POSE.COVER);
      return void (rng() < 0.6 && this.say(o, 'Reloading!'));
    }
    if (!danger) return void (o.cd = 0.3);
    o.rounds--;
    o.cd = 0.24 + rng() * (1.1 - o.calm * 0.4);
    const part = this.shoot(o, d, 0.24 + o.calm * 0.24 + o.years * 0.006 - o.hurt * 0.12);
    M.fear += part ? 0.22 : 0.022;
    if (part && d.hp > 0) {
      if (part === 'arm' && !d.ctl && rng() < 0.4) (M.ammo = 0), (M.mags = 0), (d.gun = false);
      if (part === 'leg') (F.away = 0), (d.to = d.way = null);
      this.say(d, line(rng, 'D', 'hurt', ''));
    }
  },
  // somewhere behind a car, out of `from`'s line, no further than m
  shelter(p, from, m, toward = false) {
    if (!from) return null;
    let best = null, b = 1e9;
    for (const c of this.traffic.cars) {
      if (c.v > 0.5 || c === from.car || Math.abs(c.y - (p.y || 0)) > 2 || far(c, p) > m + 3) continue;
      const dx = c.x - from.x, dz = c.z - from.z, l = Math.hypot(dx, dz) || 1;
      if (l < 3.5) continue;
      // (the side of it that is away from them, at its end rather than its doors)
      for (const [a, r] of [[c.len / 2 + 0.75, 0], [-c.len / 2 - 0.75, 0], [c.len * 0.28, 1.65], [c.len * 0.28, -1.65], [-c.len * 0.3, 1.65], [-c.len * 0.3, -1.65]]) {
        const s = this.traffic.spot(c, a, r);
        if (((s.x - c.x) * dx + (s.z - c.z) * dz) / l < 0.7) continue;
        const n = far(s, p) + (toward ? far(s, from) * 0.5 : 0);
        if (n < b && far(s, p) < m) (b = n), (best = s);
      }
    }
    return best;
  },
  // the way along the pavement from where d is, away from whoever is after them
  route(F, d) {
    const L = this.net.lanes;
    let best = null, b = 1e9;
    for (const l of L) {
      if (l.link || l.hw || l.ramp) continue;
      for (let s = 3; s < l.len; s += 6) {
        const q = this.traffic.spot(this.at(l.id, s), 0, PAVE), n = far(q, d) + (F.mark && far(q, F.mark) < far(d, F.mark) ? 12 : 0) + (F.mark ? Math.max(0, (this.at(l.id, s).dx || 0) * (F.mark.x - d.x) + (this.at(l.id, s).dz || 0) * (F.mark.z - d.z)) * 0.25 : 0);
        if (n < b) (b = n), (best = [l.id, s]);
      }
    }
    [F.lane, F.s] = best || [d.car?.lane ?? 0, 0];
  },
  along(F, d, v, dt) {
    let l = this.net.lanes[F.lane];
    F.s += v * dt;
    if (F.s > l.len) {
      const r = l.next.map((i) => this.net.lanes[i]).find((q) => q.turn === 'r') || this.net.lanes[l.next[0]];
      if (!r) return false;
      l = r.link ? this.net.lanes[r.next[0]] : r;
      if (this.net.nodes[l.to].edge && this.net.nodes[l.from].edge) return false;
      (F.lane = l.id), (F.s = 0);
    }
    const q = this.traffic.spot(this.at(F.lane, F.s), 0, PAVE);
    d.look_ = null;
    d.after = undefined;
    d.to = { ...q, v: Math.max(v, Math.min(v * 1.25, far(d, q) * 2)) };
    if (!F.trail.length || far(F.trail[F.trail.length - 1], d) > 2.5) F.trail.push({ x: d.x, z: d.z });
    return true;
  },
  // whoever else is in the car: down in the footwell, or out of it and away
  bystanders(c) {
    for (const p of c.riders || []) {
      if (p.car !== c || p.held || (c.crew || []).includes(p)) continue;
      if (this.rng() < 0.45) p.pose = POSE.KNEEL;
      else this.flees(p, c);
    }
  },
  flees(p, c) {
    const m = this;
    c.riders = (c.riders || []).filter((q) => q !== p);
    p.kind = WHO.PERSON;
    this.play((function* () {
      yield m.rng() * 1.5;
      if (p.car) m.out(p, m.traffic.spot(c, p.seat > 1 ? -0.7 : 0.2, p.seat === 1 || p.seat === 3 ? 1.6 : -1.6));
      const a = m.traffic.spot(c, -9, 6.5), b = m.traffic.spot(c, -32, 6.5);
      yield m.walk(p, [a, b], 4 + m.rng() * 1.4, POSE.KNEEL);
      yield 14;
      m.leave(p);
    })());
  },

  // ---------------------------------------------------------------- how it ends
  // hands up, or brought down
  *yields(F, u, w, up, V) {
    const T = this.traffic, { c, d } = F, rng = this.rng;
    this.say(d, line(rng, 'D', 'give', ''));
    d.gun = false;
    if (d.car) this.out(d, T.spot(c, 0.2, -1.6));
    d.pose = POSE.HANDS;
    if (!w) return yield* this.escaped(F, u);
    yield 0.8;
    d.pose = POSE.KNEEL;
    if (!F.bare) this.lay('gun', { x: d.x + 0.9, z: d.z + 0.6 }, 0.17, this.rng() * 6, 90);
    for (const q of up) (q.o.to = null), (q.o.look_ = d), (q.o.pose = F.bare ? POSE.STAND : POSE.AIM);
    this.say(w.o, line(rng, 'O', 'kneel', ''));
    yield 1.4;
    w.o.gun = false;
    yield this.walk(w.o, [{ x: d.x + (w.o.x - d.x) * 0.1 + 0.5, z: d.z + (w.o.z - d.z) * 0.1 + 0.3 }], 2.2);
    w.o.look_ = d;
    yield 1.3;
    d.held = true;
    d.pose = POSE.CUFFED;
    for (const q of up) (q.o.gun = false), (q.o.pose = POSE.STAND);
    if (F.bare) this.say(w.o, line(rng, 'O', 'caught', '', V), true);
    else this.say(w.o, line(rng, 'O', 'code4', '', V), true), this.central(line(rng, 'C', 'clear', '', V), 2.4), this.after(c, d, up);
    if (d.hurt || d.hp < 70) {
      // (somebody has to look at that first)
      this.say(w.o, line(rng, 'O', 'medic', '', V), true);
      d.pose = POSE.KNEEL;
      yield* this.tended(F, u, w, V);
      return;
    }
    yield* this.bring(F, u, w, F.what || (F.bare ? 'running from a stop' : 'shooting at an officer'));
  },
  // in cuffs and on their feet: into the car of whoever has them
  *bring(F, u, w, what) {
    const { c, d } = F;
    c.hunted = null;
    const q = c.afoot || c.driver !== d ? { driver: d, x: d.x, z: d.z, ghost: true } : c;
    if (w === u) return yield* this.takeIn(u, q, what, u.call, d);
    if (u.call) u.call.done = true;
    this.begin_(w, this.takeIn(w, q, what, null, d));
    if (u.o.hp > 0) yield* this.shaken(u);
  },
  // shot, and down
  *dropped(F, u, w, up, V) {
    const T = this.traffic, { c, d } = F, rng = this.rng;
    if (d.car) this.out(d, T.spot(c, 0.1, -1.7));
    d.gun = false;
    d.pose = POSE.DOWN;
    // (not everybody who is shot dies of it: how bad it is)
    d.out = d.hp <= -55 && rng() < 0.75;
    this.after(c, d, up);
    if (!w) return yield* this.escaped(F, u);
    this.say(w.o, line(rng, 'O', 'down', '', V), true);
    this.central(line(rng, 'C', 'medic', '', V), 2.8);
    for (const q of up) (q.o.to = null), (q.o.look_ = d), (q.o.pose = POSE.AIM);
    yield 1.6;
    // the gun kicked away, and the cuffs, whatever state they are in
    yield this.walk(w.o, [{ x: d.x + 0.7, z: d.z + 0.4 }], 1.7, POSE.AIM);
    w.o.look_ = d;
    yield 0.8;
    w.o.gun = false;
    w.o.pose = POSE.KNEEL;
    this.lay('gun', { x: d.x - 0.6, z: d.z - 0.5 }, 0.17, this.rng() * 6, 120);
    yield 1.6;
    d.held = true;
    for (const q of up) if (q !== w) (q.o.gun = false), (q.o.pose = POSE.STAND);
    if (!d.out) this.say(w.o, line(rng, 'O', 'breathing', '', V), true);
    yield* this.tended(F, u, w, V);
  },
  // the ambulance comes for them, somebody waits with them
  *tended(F, u, w, V) {
    const { c, d } = F, down = d.pose === POSE.DOWN;
    this.tally_.arrests++;
    w.o.stats.arrests++;
    c.driver = null;
    c.hunted = null;
    c.tow = 80;
    if (u.call) u.call.done = true;
    let gone = false;
    this.medic(c, d, null, () => (gone = true));
    const mate = this.units.find((q) => q !== w && q.o.hp > 0 && !q.o.car && far(q.o, w.o) < 30);
    if (mate) yield* this.words(w, mate);
    let left = 95;
    yield (dt) => gone || (left -= dt) < 0;
    w.o.pose = POSE.STAND;
    w.o.look_ = null;
    void V, void down;
    if (w !== u) return void (u.o.hp > 0 && (yield* this.shaken(u)));
    yield* this.shaken(u);
  },
  *escaped(F, u) {
    const { c, d } = F;
    d.gun = false;
    this.say(u.o.hp > 0 ? u.o : (this.units.find((q) => q.o.hp > 0) || u).o, line(this.rng, 'O', 'lost', '', { s: this.where(d) }), true);
    this.central(line(this.rng, 'C', 'bolo', '', { s: this.where(d), n: d.name }), 2.6);
    this.log(`${d.name} got away, ${this.where(d)}. Be on the lookout`, 'bad', d);
    this.rate(-2, F.bare ? -4 : -8);
    this.wanted.push({ ...d, fought: false, ctl: null, warrant: F.bare ? 'fleeing' : 'shooting at an officer', armed: !F.bare, hp: Math.max(40, d.hp), car: null, to: null, way: null, look_: null, pose: POSE.STAND, mind: { ...d.mind, ammo: 8, fear: 0.2 } });
    if (d.car === c && !c.bent) (c.state = 'drive'), (c.off = false), (c.dest = null), (c.hunted = null), (c.stays = c.keep = false), (c.pace = 1.3), (d.warrant = 'shooting at an officer');
    else {
      this.leave(d);
      (c.driver = null), (c.hunted = null), (c.tow = 35);
    }
    if (u.call) u.call.done = true;
    if (u.o.hp > 0) yield* F.bare ? this.getIn(u) : this.shaken(u);
  },
  // what stands in for a car, for somebody who has none
  afoot(p) {
    const l = nearestLane(this.net, p.x, p.z);
    return { driver: p, x: p.x, y: p.y, z: p.z, dx: 0, dz: -1, len: 0.4, v: 0, lane: l?.lane ?? 0, s: l?.s ?? 0, riders: [], crew: (p.gang || []).filter((q) => q !== p), afoot: true, bent: true, state: 'stopped', plate: '', type: 0, tint: 0, id: 0 };
  },
  away(F) {
    const { c } = F;
    (c.state = 'drive'), (c.off = false), (c.dest = null), (c.hunted = null), (c.stays = c.keep = false), (c.pace = 1.35);
    if (c.driver) c.driver.warrant = 'shooting an officer';
    this.log(`They are driving off, ${this.where(c)}`, 'bad', c);
  },
};
void feel;
