// Commander (shared/command.js): Conquest on the big valley, with every bot in one of its side's four squads and each squad where it has been sent. A
// person in it is nobody on the field: they send, and see what their own see. What a squad without orders does is worked out here (plan); how
// its men get there and fight is Conquest's own (conquestbots.js).
import { S2C, VACT, Writer } from '../shared/protocol.js';
import { SOUND, KILLER, ITEM } from '../shared/defs.js';
import { PHASE } from '../shared/constants.js';
import { MODE } from '../shared/deathmatch.js';
import { CQ, NOBODY, AT } from '../shared/conquest.js';
import { CMD, DO } from '../shared/command.js';
import { VEHICLES } from '../shared/vehicles.js';
import { groundAt } from '../shared/collision.js';
import { PVP_XP, WHY } from '../shared/pvp.js';
import { Conquest } from './conquest.js';
import { hides, nests } from './botsense.js';

const THINK_S = 5; // s between two thoughts for the squads that nobody commands
const EYES = 130; // m
const ON_FLAG = 26; // m from a flag that an order given there means the flag
const WAY_MS = 1.5; // of a tick, for finding the ways to open ground
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class CommandMatch extends Conquest {
  constructor(game) {
    super(game);
    this.mode = MODE.COMMAND;
    this.fresh_();
  }
  fresh_() {
    this.shells = []; // { x, z, at, team }
    this.gunT = [0, 0]; // when each side's guns are ready again
    this.planT = [0, 0];
    this.big = [null, null]; // the flag a side wants most, for a while
    this.ways = []; // ways being found: { k, run }
    this.goals = {}; // a squad's spot on open ground, by the number its way has in routes.foot
    // squad -> { what, k: the flag it is sent to, or -1: open ground, x, z, auto }
    this.squads = [0, 1].map((t) => Array.from({ length: CMD.SQUADS }, () => {
      const b = this.g.world?.front?.bases[t] || { x: 0, z: 0 };
      return { what: DO.GO, k: -1, x: b.x, z: b.z, auto: true };
    }));
  }
  begin() {
    super.begin();
    this.fresh_();
    this.slot = this.g.world.front.flags.length + 2 + this.g.mineNav.portals.length; // (after the ways lay() has made)
    for (const t of [0, 1]) this.plan(t);
  }

  // ---------------------------------------------------------------- who is in it
  enlist(p) {
    if (p.bot) return super.enlist(p);
    const n = [0, 1].map((t) => [...this.g.players.values()].filter((q) => q !== p && !q.bot && q.team === t).length);
    p.team = n[1] < n[0] ? 1 : 0;
    p.tdm = { deaths: 0, guard: 0 };
    this.dirty = true;
  }
  want() {
    return [CQ.SIDE, CQ.SIDE];
  }
  level() {}
  spawn(p) {
    if (p.bot && p.team !== undefined) this.squadOf(p);
    super.spawn(p);
    p.tdm.sit = !p.bot;
  }
  spawnAt() {} // (nobody of flesh and blood is put down)
  stage() {}
  holds(p) {
    return !p.bot || super.holds(p);
  }
  // the squad a bot is of, for good: the one of its side that is shortest of men
  squadOf(p) {
    const b = p.bot;
    if (b.squadTeam === p.team && b.squad >= 0) return b.squad;
    const n = Array(CMD.SQUADS).fill(0);
    for (const q of this.g.players.values()) if (q !== p && q.bot && q.team === p.team && q.bot.squadTeam === p.team) n[q.bot.squad]++;
    b.squadTeam = p.team;
    return (b.squad = n.indexOf(Math.min(...n)));
  }
  men(t, k) {
    return [...this.g.players.values()].filter((p) => p.bot && p.team === t && p.bot.squadTeam === t && p.bot.squad === k);
  }
  orderOf(p) {
    return this.squads[p.team][this.squadOf(p)];
  }
  // where one of them comes back: the flag of theirs (mine) or the base that is nearest to where the squad is wanted
  comeTo(p, mine) {
    const F = this.g.world.front, o = this.orderOf(p);
    if (['pilot', 'driver'].includes(p.bot.role)) return AT.BASE; // (where the vehicles are)
    let best = AT.BASE, bd = near(F.bases[p.team], o);
    for (const k of mine) if (near(F.flags[k], o) < bd) [bd, best] = [near(F.flags[k], o), k];
    return best;
  }
  end(t) {
    for (const p of this.g.players.values()) if (!p.bot && p.tdm) this.earn(p, PVP_XP.MATCH + (p.team === t ? PVP_XP.WIN : 0), p.team === t ? WHY.WIN : WHY.MATCH);
    super.end(t);
  }

  // ---------------------------------------------------------------- orders
  // from a person (ACT.COMMAND)
  command(p, what, mask, x, z) {
    if (p.bot || p.team === undefined || this.over || !this.flags.length || !(what <= DO.AUTO)) return;
    const [x0, z0, x1, z1] = this.g.world.front.area;
    x = Math.max(x0 + 4, Math.min(x1 - 4, x));
    z = Math.max(z0 + 4, Math.min(z1 - 4, z));
    if (what === DO.SHELLS) return void (this.fire(p.team, x, z), this.told());
    for (let k = 0; k < CMD.SQUADS; k++) {
      if (!(mask & (1 << k))) continue;
      if (what === DO.AUTO) this.squads[p.team][k].auto = true;
      else {
        this.squads[p.team][k].auto = false;
        this.send(p.team, k, what, x, z);
      }
    }
    if (what === DO.AUTO) this.planT[p.team] = 0;
    this.told();
  }
  send(t, k, what, x, z) {
    const F = this.g.world.front, o = this.squads[t][k], l = this.men(t, k).filter((p) => p.alive);
    let at = -1;
    if (what === DO.HOLD) {
      // (at the flag they are at, or where the middlemost of them stands)
      if (!l.length) return;
      const mid = { x: l.reduce((n, p) => n + p.state.x, 0) / l.length, z: l.reduce((n, p) => n + p.state.z, 0) / l.length };
      const m = l.reduce((a, p) => (near(p.state, mid) < near(a.state, mid) ? p : a)).state;
      ({ x, z } = m);
    } else if (what === DO.BACK) {
      // (to the nearest flag that is safely theirs, not the one they are at; or home)
      const c = l[0]?.state || F.bases[t], safe = this.held(t).filter((i) => near(F.flags[i], c) > ON_FLAG * 1.5);
      at = safe.length ? safe.reduce((a, i) => (near(F.flags[i], c) < near(F.flags[a], c) ? i : a)) : -1;
      ({ x, z } = at >= 0 ? F.flags[at] : F.bases[t].spawns[3]);
    }
    // (two flags may lie over one another: the nearer by the ground)
    if (at < 0 && what !== DO.BACK) F.flags.forEach((f, i) => near(f, { x, z }) < (at < 0 ? ON_FLAG : near(F.flags[at], { x, z })) && (at = i));
    if (at >= 0) ({ x, z } = F.flags[at]);
    else {
      ({ x, z } = this.open(x, z));
      const n = this.slot + t * CMD.SQUADS + k;
      const d = (this.routes.foot[n] ||= new Uint16Array(this.routes.w * this.routes.h));
      this.goals[n] = { x, z, y: this.g.world.heightAt(x, z), under: false };
      this.ways = this.ways.filter((q) => q.k !== n);
      this.ways.push({ k: n, run: this.routes.spread({ x, z }, d) });
      this.ways[this.ways.length - 1].run.next();
    }
    this.squads[t][k] = { what, k: at, x, z, auto: o.auto };
    for (const p of this.men(t, k)) {
      const b = p.bot;
      b.post2 = b.rush = b.sneak = b.via = b.spot = null;
      b.mateId = 0;
      if (b.flag !== at || at < 0) b.flag = -1;
    }
  }
  // (two of every squad are medics: whoever falls is gone and fetched)
  casts(p, role) {
    super.casts(p, role);
    if (this.squads && this.men(p.team, this.squadOf(p)).indexOf(p) % 3 === 0) p.wish.perk = 1;
  }
  // the nearest spot to it that a body can stand on and walk away from
  open(x, z) {
    const nav = this.g.nav, base = this.routes.foot[this.flags.length];
    const ok = (a, b) => !nav.isBlocked(a, b) && base[this.routes.at(a, b)] < 65535;
    if (ok(x, z)) return { x, z };
    let best = { x, z }, bd = 1e9;
    for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) {
      const d = Math.hypot(i, j);
      if (d < bd && ok(x + i, z + j)) [bd, best] = [d, { x: x + i, z: z + j }];
    }
    return best;
  }
  // which flag p goes for (conquestbots.js aim), or -1: as it likes
  told_(p) {
    return this.nearFlag(this.orderOf(p));
  }
  nearFlag(o) {
    if (o.k >= 0) return o.k;
    let best = 0;
    this.flags.forEach((f, i) => near(f, o) < near(this.flags[best], o) && (best = i));
    return best;
  }
  fire(t, x, z) {
    const g = this.g, S = CMD.SHELLS;
    if (g.time < this.gunT[t]) return false;
    this.gunT[t] = g.time + S.again;
    for (let i = 0; i < S.n; i++) {
      const a = g.rng() * 6.283, r = Math.sqrt(g.rng()) * S.spread;
      this.shells.push({ x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, at: g.time + S.wait + i * S.every, team: t });
    }
    this.shells.sort((a, b) => a.at - b.at);
    return true;
  }

  // ---------------------------------------------------------------- once a tick
  update(dt) {
    const g = this.g;
    super.update(dt);
    if (g.phase !== PHASE.DAY) return;
    for (const p of g.players.values()) {
      if (!p.tdm?.sit) continue;
      p.tdm.sit = false;
      p.alive = false;
      p.respawnT = 0;
      p.selfSync = true;
      g.playersDirty = true;
    }
    if (this.over || !this.flags.length) return;
    while (this.shells.length && this.shells[0].at <= g.time) this.land(this.shells.shift());
    // the ways being found, the one begun last first
    const until = performance.now() + WAY_MS;
    while (this.ways.length && performance.now() < until) if (this.ways[this.ways.length - 1].run.next().done) this.ways.pop();
    for (const t of [0, 1]) if (g.time > this.planT[t]) this.plan(t);
    if (g.tick % 4 === 2) this.told();
  }
  land(s) {
    const g = this.g, y = groundAt(g.world, s.x, s.z, g.world.heightAt(s.x, s.z) + 90, 0.2);
    const by = [...g.players.values()].find((p) => p.team === s.team && !p.bot) || [...g.players.values()].find((p) => p.team === s.team);
    g.combat.explode(s.x, y + 0.3, s.z, 6, { zombies: 0, kind: 0, owner: null, weapon: 0 });
    for (const q of [...g.players.values()]) {
      if (!q.alive || Math.abs(q.state.y - y) > 4) continue;
      const d = near(q.state, s);
      if (d < 6) g.damagePlayer(q, 175 * (1 - d / 6) + 15, by && by.team !== q.team ? { kind: KILLER.PLAYER, id: by.id, weapon: ITEM.GRENADE, x: s.x, z: s.z } : { kind: KILLER.WORLD, x: s.x, z: s.z });
    }
  }

  // ---------------------------------------------------------------- the squads nobody commands
  // Every few seconds: what each flag is worth now - one that is being lost, one that is nobody's, one that is near - against how many
  // of the others have been seen there and which squads are bound for it already. Now and then a side wants one flag above all, with everything.
  plan(t) {
    const g = this.g, S = this.squads[t], P = this.flags;
    this.planT[t] = g.time + THINK_S * (0.8 + g.rng() * 0.5);
    const free = new Set([...S.keys()].filter((k) => S[k].auto));
    const base = g.world.front.bases[t];
    const seen = this.seenBy(t).map((id) => g.players.get(id));
    if (free.size) {
      const at = S.map((_, k) => {
        const l = this.men(t, k).filter((p) => p.alive);
        return l.length ? { n: l.length, x: l.reduce((n, p) => n + p.state.x, 0) / l.length, z: l.reduce((n, p) => n + p.state.z, 0) / l.length } : { n: 0, x: base.x, z: base.z };
      });
      const foes = P.map((f) => seen.filter((q) => near(q.state, f) < 45).length);
      if (!this.big[t] || g.time > this.big[t].t) this.big[t] = { t: g.time + 50 + g.rng() * 60, k: g.rng() < 0.35 ? Math.floor(g.rng() * P.length) : -1 };
      const big = this.big[t].k, got = P.map(() => 0);
      for (const o of S) if (!o.auto && o.k >= 0) got[o.k]++; // (sent there by hand)
      const jobs = [];
      for (const k of free) P.forEach((f, i) => {
        const mine = f.owner === t, lost = mine && f.on[1 - t] > 0;
        let v = 46 - near(at[k], f) * 0.055;
        v += mine ? (lost ? 34 : -26) : f.owner === NOBODY ? 30 : 22;
        v -= Math.max(0, foes[i] - at[k].n) * 4;
        if (S[k].k === i) v += 14; // (it does not change its mind for nothing)
        if (big === i) v += 24;
        jobs.push([v + g.rng() * 8, k, i]);
      });
      const worth = (j) => j[0] - got[j[2]] * (big === j[2] ? 9 : 24);
      while (free.size && jobs.length) {
        const [, k, i] = jobs.reduce((a, j) => (worth(j) > worth(a) ? j : a));
        got[i]++;
        free.delete(k);
        for (let n = jobs.length - 1; n >= 0; n--) if (jobs[n][1] === k) jobs.splice(n, 1);
        if (S[k].k !== i) this.send(t, k, DO.GO, P[i].x, P[i].z);
        // (two flags may lie over one another: it is this one)
        if (S[k].k !== i) Object.assign(S[k], { k: i, x: P[i].x, z: P[i].z });
      }
    }
    // the guns, where nobody of flesh and blood has the ordering of them
    if (g.time > this.gunT[t] + 6 && seen.length > 2 && ![...g.players.values()].some((p) => !p.bot && p.team === t)) {
      let best = null, bn = 2;
      for (const q of seen) {
        if (q.under) continue;
        const n = seen.filter((o) => near(o.state, q.state) < 11).length - 3 * [...g.players.values()].filter((o) => o.alive && o.bot && o.team === t && near(o.state, q.state) < 16).length;
        if (n > bn) [bn, best] = [n, q];
      }
      if (best) this.fire(t, best.state.x, best.state.z);
    }
  }
  // whom of the others side t has in sight
  seenBy(t) {
    const out = new Set();
    for (const p of this.g.players.values()) {
      if (!p.bot || !p.alive || p.team !== t) continue;
      if (p.bot.foe && p.bot.sees) out.add(p.bot.foe);
      if (p.bot.eyes) for (const id of p.bot.eyes) out.add(id);
    }
    return [...out].filter((id) => this.g.players.get(id)?.alive);
  }

  // ---------------------------------------------------------------- what one of them makes of it
  think(p, bots) {
    const g = this.g, b = p.bot, s = p.state;
    // (what is before its eyes, for whoever commands it)
    if ((g.tick + p.id) % 12 === 0) {
      b.eyes = [];
      const [fx, fz] = [-Math.sin(s.yaw), -Math.cos(s.yaw)];
      for (const q of g.players.values()) {
        if (!q.alive || !q.bot || q.team === p.team || !!q.under !== !!p.under) continue;
        const dx = q.state.x - s.x, dz = q.state.z - s.z, d = Math.hypot(dx, dz);
        if (d < EYES && (d < 6 || (fx * dx + fz * dz) / d > 0.3) && bots.clear(s.x, s.y + 1.5, s.z, q.state.x, q.state.y + 1.2, q.state.z)) b.eyes.push(q.id);
      }
    }
    const o = this.orderOf(p), wheels = s.drive || s.pass;
    if (o.k >= 0 || wheels || this.over || b.life !== p.tdm.bornT) {
      super.think(p, bots);
      if (wheels && o.k < 0 && !this.over) this.alight(p, o);
      if (o.k < 0 || s.drive || s.pass || this.over) return void (b.nest = null);
      if (b.sneak || b.hide || b.heal) return void (b.nest = null);
      // (at a run: it shoots as it goes, till it is there. Otherwise from behind something)
      if (o.what === DO.CHARGE && near(o, s) > CQ.RADIUS) {
        b.nest = null;
        if (b.foe) this.walk(p, o.k, this.flags[o.k]);
      } else nests(g, p, b.foe ? g.players.get(b.foe) : null);
      return;
    }
    // to open ground, and there: a spot each about the middle, looking outwards
    const foe = this.hunt(p, bots), d0 = near(o, s), charge = o.what === DO.CHARGE, home = o.what === DO.BACK;
    b.along = b.lob = null;
    b.flag = -1;
    const bold = (charge || home) && d0 > 14;
    if (bold) b.nest = null;
    else if (hides(g, p, foe)) return void (b.nest = null);
    b.low = false;
    if (this.tend(p)) return void (b.nest = null);
    if (!bold && nests(g, p, foe)) return;
    if (foe && !bold) return void (b.go = false);
    const n = this.slot + p.team * CMD.SQUADS + b.squad;
    if (d0 > 14 || p.under || Math.abs(s.y - this.goals[n].y) > 6) {
      b.post2 = null;
      return this.walk(p, n, this.goals[n]);
    }
    if (!b.post2) {
      const k = this.men(p.team, b.squad).indexOf(p);
      for (let i = 0; i < 14 && !b.post2; i++) {
        const a = k * (6.283 / CMD.MEN) + 0.6 + (g.rng() - 0.5) * (0.4 + i * 0.2), r = 3 + g.rng() * 5, x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r;
        if (!g.nav.isBlocked(x, z) && g.nav.segClear(o.x, o.z, x, z)) b.post2 = { x, z, face: Math.atan2(-Math.sin(a), -Math.cos(a)), t: g.time + 14 + g.rng() * 16 };
      }
      b.post2 ||= { x: o.x, z: o.z, face: k, t: g.time + 8 };
    }
    const at = b.post2;
    if (near(at, s) > 1.3) {
      b.go = true;
      b.run = near(at, s) > 6;
      b.wp = null;
      [b.tx, b.ty, b.tz, b.tu] = [at.x, s.y, at.z, false];
      return;
    }
    b.go = b.run = false;
    b.low = true;
    b.face = at.face + Math.sin(g.time * 0.4 + p.id) * 0.5;
    if (g.time > at.t) b.post2 = null;
  }
  // in something with an engine when the order is for open ground: out of it, on the ground; whoever flies stays up, over the nearest flag
  alight(p, o) {
    const e = this.g.vehicles.of(p);
    if (!e || VEHICLES[e.vk].fly || Math.hypot(e.vx, e.vz) > 9 || p.bot.role === 'driver' && near(o, p.state) > 60) return;
    p.bot.noRide = this.g.time + 20;
    this.g.vehicles.act(p, VACT.EXIT, 0);
  }

  // ---------------------------------------------------------------- the wire (the flags are Conquest's S2C.FRONT)
  told() {
    const g = this.g;
    for (const p of g.players.values()) {
      if (p.bot || !p.session?.conn || p.team === undefined) continue;
      const t = p.team, seen = this.seenBy(t), w = new Writer(160 + seen.length * 2);
      w.u8(S2C.COMMAND);
      w.u8(t);
      w.u8(Math.max(0, Math.min(255, Math.ceil(this.gunT[t] - g.time))));
      w.u8(CMD.SQUADS);
      for (let k = 0; k < CMD.SQUADS; k++) {
        const o = this.squads[t][k], l = this.men(t, k);
        w.u8(o.what | (o.auto ? 128 : 0));
        w.u8(o.k < 0 ? 255 : o.k);
        w.i16(Math.round(o.x * 32));
        w.i16(Math.round(o.z * 32));
        w.u8(l.some((q) => q.alive && q.bot.foe && q.bot.sees) ? 1 : 0);
        w.u8(l.length);
        for (const q of l) w.u16(q.id);
      }
      w.u8(seen.length);
      for (const id of seen) w.u16(id);
      p.session.conn.send(w.bytes().slice());
    }
  }
}
