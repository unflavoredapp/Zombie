// Demolition (act 9; shared/demolition.js, the map: shared/kestrel.js): Search and Destroy's bombs (bombmatch.js) in a match nobody is out of. Two
// targets, a charge on each at once if need be; whoever falls is back in a moment. this.charges is what each of the two is at; this.bomb, which the
// rest of the bomb's rules and the bots' chat go by, is whichever of them something has last been done to.
import { ITEM, SOUND, KILLER } from '../shared/defs.js';
import { PHASE } from '../shared/constants.js';
import { MODE } from '../shared/deathmatch.js';
import { PVP_XP, WHY } from '../shared/pvp.js';
import { SND, PH, BOMB, DOING, BY, NONE } from '../shared/bomb.js';
import { DEM, demAttackers, beside } from '../shared/demolition.js';
import { raycastWorld } from '../shared/collision.js';
import { Deathmatch } from './deathmatch.js';
import { BombMatch } from './bombmatch.js';
import { hides } from './botsense.js';

const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const NEAR_FOE = 11; // m: one this near takes a bot's hands off what it is at
const _ray = { t: -1, col: null, terrain: false };

export class Demolition extends BombMatch {
  constructor(game) {
    super(game, MODE.DEMO);
    this.rules = { SIDE: DEM.SIDE, TIME: DEM.PREP, RESPAWN: DEM.RESPAWN };
  }
  get atk() {
    return demAttackers(this.round);
  }
  get need() {
    return DEM.WIN;
  }

  // ---------------------------------------------------------------- the rounds
  start(fresh = false) {
    const g = this.g;
    this.phase = PH.PREP;
    this.waited = false;
    this.behind = NONE;
    this.seen = null;
    this.charges = this.sites.map((s, site) => ({ is: BOMB.CARRIED, by: 0, x: s.x, y: g.world.arena.level, z: s.z, yaw: 0, site, fuse: 0 }));
    this.bomb = this.charges[0];
    this.clock(DEM.PREP);
    if (!fresh) {
      for (const e of [...g.projectiles, ...g.areas]) g.removeEntity(e);
      g.projectiles.length = g.areas.length = 0;
      for (const p of [...g.players.values()]) if (p.team !== undefined) g.spawnHuman(p);
    }
    for (const p of g.players.values()) if (p.bot) this.sendTo(p);
    this.dirty = true;
    this.shout();
  }
  give() {}
  brief() {}
  get left() {
    return this.charges.filter((c) => c.is !== BOMB.BLOWN);
  }

  // ---------------------------------------------------------------- coming in, and falling
  // at one's own end, where there is the most room to the nearest of the others, and not where somebody has just come in
  place(p) {
    const g = this.g, list = g.world.arena.spawns[p.team === this.atk ? 0 : 1], t = g.time;
    this.used = (this.used || []).filter((u) => t - u.t < 3);
    let best = list[0], bv = -1e9;
    for (const at of list) {
      let foe = 40, mate = 5;
      for (const q of g.players.values()) {
        if (q === p || !q.alive || q.spectateId) continue;
        const d = near(q.state, at);
        if (q.team === p.team) mate = Math.min(mate, d);
        else foe = Math.min(foe, d);
      }
      for (const u of this.used) mate = Math.min(mate, near(u, at));
      const v = foe * 1.2 + mate * 3 + g.rng() * 14;
      if (v > bv) [bv, best] = [v, at];
    }
    this.used.push({ x: best.x, z: best.z, t });
    return best;
  }
  spawn(p) {
    Deathmatch.prototype.spawn.call(this, p);
    p.tdm.arm = null;
    if (this.phase === PH.LIVE) p.tdm.guard = this.g.time + DEM.GUARD;
    if (p.bot && this.charges) this.sendTo(p);
  }
  died(p, by, head, weapon) {
    const busy = p.tdm?.arm;
    if (p.tdm) p.tdm.arm = null;
    Deathmatch.prototype.died.call(this, p, by, head, weapon);
    if (busy) this.shout();
  }
  revivable(p) {
    return Deathmatch.prototype.revivable.call(this, p);
  }
  leave(p) {
    Deathmatch.prototype.leave.call(this, p);
    if (p.tdm) p.tdm.arm = null;
  }
  back(p) {
    Deathmatch.prototype.back.call(this, p);
  }
  level() {
    Deathmatch.prototype.level.call(this);
  }

  // ---------------------------------------------------------------- the hands on it
  // the target p could begin on here, and what: { what, k } or null. A target takes one pair of hands of either side
  at(p) {
    const s = p.state;
    if (this.phase !== PH.LIVE || !p.alive || !s.onGround || Math.abs(s.y - this.g.world.arena.level) > 1.6) return null;
    const what = p.team === this.atk ? DOING.ARM : DOING.CUT;
    for (const c of this.charges) {
      if (what === DOING.ARM ? c.is !== BOMB.CARRIED || !beside(this.sites[c.site], s.x, s.z) : c.is !== BOMB.SET || near(c, s) > DEM.REACH) continue;
      if ([...this.g.players.values()].some((q) => q !== p && q.alive && q.tdm?.arm?.k === c.site)) continue;
      return { what, k: c.site };
    }
    return null;
  }
  could(p) {
    return this.at(p)?.what || DOING.NONE;
  }
  hands(p, on) {
    if (!p.tdm) return;
    if (!on) {
      if (p.tdm.arm) (p.tdm.arm = null), this.shout();
      return;
    }
    const at = !p.tdm.arm && this.at(p);
    if (!at) return;
    p.tdm.arm = { ...at, t: 0, x: p.state.x, z: p.state.z };
    this.bomb = this.charges[at.k];
    this.chat.hands(p, at.what === DOING.ARM);
    this.shout();
  }
  work(dt) {
    for (const p of this.g.players.values()) {
      const a = p.tdm?.arm, s = p.state;
      if (!a) continue;
      if (!p.alive || Math.hypot(s.x - a.x, s.z - a.z) > SND.SLACK) {
        p.tdm.arm = null;
        this.shout();
        continue;
      }
      a.t += dt;
      const c = this.charges[a.k], arming = a.what === DOING.ARM;
      if (a.t < (arming ? DEM.ARM : DEM.CUT)) continue;
      p.tdm.arm = null;
      this.bomb = c;
      if (arming) {
        // (at their knees, the way they look: short of what it is put against)
        const dx = -Math.sin(s.yaw), dz = -Math.cos(s.yaw);
        raycastWorld(this.g.world, s.x, s.y + 0.4, s.z, dx, 0, dz, 0.95, _ray);
        const d = Math.max(0, Math.min(0.62, (_ray.t < 0 ? 0.95 : _ray.t) - 0.3));
        Object.assign(c, { is: BOMB.SET, by: p.id, x: s.x + dx * d, y: s.y, z: s.z + dz * d, yaw: s.yaw, fuse: DEM.FUSE });
      } else Object.assign(c, { is: BOMB.CARRIED, fuse: 0 });
      this.reward(p, arming ? PVP_XP.ARM : PVP_XP.CUT, arming ? WHY.ARM : WHY.CUT);
      p.tdm.takes = (p.tdm.takes || 0) + 1;
      this.record.took(p);
      if (arming) this.chat.bomb(BOMB.SET, BOMB.CARRIED);
      this.dirty = true;
      this.shout();
    }
  }
  // one of them goes up
  burst(c) {
    const g = this.g, by = g.players.get(c.by);
    c.is = BOMB.BLOWN;
    this.bomb = c;
    for (const p of g.players.values()) if (p.tdm?.arm?.k === c.site) p.tdm.arm = null;
    if (by && by.team === this.atk) this.reward(by, PVP_XP.BLOWN, WHY.BLOWN);
    const S = this.sites[c.site];
    g.combat.explode(c.x, c.y + 0.4, c.z, SND.BLAST * 0.6, { zombies: 0, kind: 0, owner: null, weapon: 0 });
    g.combat.explode(S.x, c.y + 1.8, S.z, SND.BLAST * 0.6, { zombies: 0, kind: 0, owner: null, weapon: 0 });
    for (const p of g.players.values()) {
      if (!p.alive) continue;
      const d = Math.min(near(p.state, c), near(p.state, S));
      if (d < SND.BLAST) g.damagePlayer(p, 260 * (1 - d / SND.BLAST) + 20, by && by.team !== p.team ? { kind: KILLER.PLAYER, id: by.id, weapon: ITEM.GRENADE, x: c.x, z: c.z } : { kind: KILLER.WORLD, x: c.x, z: c.z });
    }
    g.log(`${S.name} is gone`);
    if (!this.left.length) return this.win(this.atk, BY.BLAST);
    this.clock(Math.max(0, g.timeLeft) + DEM.MORE);
    for (const p of g.players.values()) if (p.bot && p.bot.sd?.site === c.site) this.sendTo(p);
    this.shout();
  }

  // ---------------------------------------------------------------- once a tick
  update(dt) {
    const g = this.g;
    if (g.phase !== PHASE.DAY) return;
    if (this.over > 0) return Deathmatch.prototype.update.call(this, dt);
    this.stages();
    this.tags.update();
    this.chat.update();
    this.replay.record();
    const was = Math.ceil(g.timeLeft);
    const people = [...g.players.values()].some((p) => !p.bot && p.team !== undefined);
    if (people || this.phase !== PH.PREP) g.timeLeft = Math.max(0, g.timeLeft - dt);
    if (people && !this.waited && this.phase === PH.PREP && !this.round && !this.score[0] && !this.score[1]) (this.waited = true), this.clock(DEM.PREP + 2);
    if (Math.ceil(g.timeLeft) !== was && was % 5 === 0) g.globalDirty = true;
    if (this.phase === PH.PREP && g.timeLeft <= 0) {
      this.phase = PH.LIVE;
      this.clock(DEM.TIME);
      this.shout();
    } else if (this.phase === PH.LIVE) {
      this.work(dt);
      for (const c of this.charges) if (this.phase === PH.LIVE && c.is === BOMB.SET && (c.fuse -= dt) <= 0) this.burst(c);
      // (the clock out: whatever is armed, or being armed, is still played out)
      if (this.phase === PH.LIVE && g.timeLeft <= 0 && !this.charges.some((c) => c.is === BOMB.SET) && ![...g.players.values()].some((p) => p.alive && p.tdm?.arm)) this.win(1 - this.atk, BY.TIME);
    } else if (this.phase === PH.END && g.timeLeft <= 0) {
      this.round++;
      return this.start();
    }
    for (const p of g.players.values()) {
      if (p.team === undefined) this.enlist(p);
      this.burn(p);
      if (p.endless && p.alive) this.refill(p);
    }
    this.mend(dt);
    this.medics(dt);
    this.level();
    if ((this.toldT || 0) <= g.time && [...g.players.values()].some((p) => p.tdm?.arm)) this.shout();
    if (this.dirty) this.tell();
  }

  // ---------------------------------------------------------------- what everybody is told (bombmatch.js shout)
  // whose hands p is to see on it: their own, else one of theirs'
  handOf(p) {
    if (p.tdm?.arm) return p;
    let any = null;
    for (const q of this.g.players.values()) if (q.tdm?.arm && q.team === p.team) any = q;
    return any;
  }
  // (the one bomb of a round: there is none)
  told() {
    return { is: BOMB.CARRIED, by: 0, site: NONE, x: 0, y: 0, z: 0, yaw: 0 };
  }

  // ---------------------------------------------------------------- the bots
  // where one is to go as it comes in: to whichever of the two that are left has fewer of its side after it; how, and where it waits there
  sendTo(p) {
    const g = this.g, open = this.left.map((c) => c.site), n = open.map((k) => [...g.players.values()].filter((q) => q !== p && q.bot?.sd?.site === k && q.team === p.team).length);
    const site = open.length ? open[n[1] < n[0] || (n[1] === n[0] && g.rng() < 0.5) ? open.length - 1 : 0] : 0;
    p.bot.sd = { site, way: Math.floor(g.rng() * 4), step: 0, keep: Math.floor(g.rng() * 6), spot: Math.floor(g.rng() * 6), by: Math.floor(g.rng() * 4) };
  }
  think(p, bots) {
    const b = p.bot, a = p.tdm.arm;
    if (!b.sd) this.sendTo(p);
    const foe = this.hunt(p, bots);
    if (a) {
      const c = this.charges[a.k], hurry = a.what === DOING.CUT ? c.fuse < DEM.CUT - a.t + 5 : a.t > DEM.ARM - 1;
      if (foe && !hurry && near(foe.state, p.state) < NEAR_FOE) this.hands(p, false);
      else return this.busy(p, c);
    }
    if (this.early(p)) return this.guard(p, null);
    if (this.phase !== PH.LIVE) return void ((b.go = false), (b.face = p.state.yaw));
    const atk = p.team === this.atk;
    if (hides(this.g, p, foe) && !(!atk && this.charges.some((c) => c.is === BOMB.SET && c.fuse < 16))) return;
    if (atk) this.strike(p, foe);
    else this.guard(p, foe);
  }
  busy(p, c) {
    const b = p.bot, S = this.sites[c.site], at = c.is === BOMB.SET ? c : { x: Math.max(S.x - 4, Math.min(S.x + 4, p.state.x)), z: S.z };
    b.foe = 0;
    b.sees = b.go = b.run = false;
    b.last = null;
    b.low = true;
    b.face = Math.atan2(p.state.x - at.x, p.state.z - at.z);
  }
  // the bot of a side that is nearest to a spot (kept till it falls, or another is a good way nearer)
  first(team, at, key) {
    let best = null, bd = 1e9;
    for (const p of this.g.players.values()) {
      if (!p.bot || !p.alive || p.team !== team) continue;
      const d = near(p.state, at) - (this[key] === p.id ? 6 : 0);
      if (d < bd) [bd, best] = [d, p];
    }
    this[key] = best?.id;
    return best;
  }
  strike(p, foe) {
    const g = this.g, b = p.bot, sd = b.sd, s = p.state;
    if (this.charges[sd.site].is === BOMB.BLOWN) this.sendTo(p);
    // (one is armed and holds: half of them go on to the other)
    const other = this.charges[1 - sd.site];
    if (this.charges[sd.site].is === BOMB.SET && other.is === BOMB.CARRIED && b.sd.keep % 2 && near(this.sites[sd.site], s) > 14) Object.assign(b.sd, { site: other.site, step: 0 });
    const c = this.charges[b.sd.site], S = this.sites[c.site], P = g.world.arena.bomb.plan[c.site];
    if (foe) return void (b.go = false);
    if (c.is === BOMB.SET) return this.chase(p, 8) || void this.hold(p, ...P.keep[b.sd.keep]);
    const mine = this.first(this.atk, S, `arm${c.site}`) === p, inside = near(S, s) < 11;
    if (mine && inside) {
      if (this.at(p)?.k === c.site) {
        b.go = false;
        return this.hands(p, true);
      }
      const [x, z] = [...P.by].sort((l, r) => Math.hypot(l[0] - s.x, l[1] - s.z) - Math.hypot(r[0] - s.x, r[1] - s.z))[0];
      return this.walk(p, x, z);
    }
    if (this.chase(p, inside ? 9 : 7)) return;
    const way = P.ways[b.sd.way];
    if (b.sd.step < way.length) {
      const [x, z] = way[b.sd.step], o = b.sd.step < way.length - 1 ? ((p.id % 5) - 2) * 0.4 : 0;
      if (Math.hypot(x + o - s.x, z - s.z) < 1.8 || (inside && b.sd.step < way.length - 1)) b.sd.step++;
      else return this.walk(p, x + o, z);
    }
    if (mine) return this.walk(p, ...P.by[b.sd.by]);
    this.hold(p, ...P.keep[b.sd.keep]);
  }
  guard(p, foe) {
    const g = this.g, b = p.bot, s = p.state;
    if (this.charges[b.sd.site].is === BOMB.BLOWN) this.sendTo(p);
    const set = this.charges.filter((c) => c.is === BOMB.SET).sort((l, r) => l.fuse - r.fuse);
    for (const c of set) {
      const hand = [...g.players.values()].find((q) => q.alive && q.tdm?.arm?.k === c.site && q.team === p.team);
      if ((hand || this.first(1 - this.atk, c, `cut${c.site}`)) !== p) continue;
      if (foe && c.fuse > DEM.CUT + 5) return void (b.go = false);
      if (near(c, s) < DEM.REACH - 0.4) {
        b.go = false;
        if (c.fuse < DEM.CUT + 5) b.foe = 0;
        if (this.at(p)?.k === c.site) this.hands(p, true);
        return;
      }
      return this.walk(p, c.x, c.z);
    }
    if (foe) return void (b.go = false);
    // to where there is something to be cut: whoever was there anyway, and half of the rest
    const c = set.find((q) => q.site === b.sd.site) || (b.sd.keep % 2 ? set[0] : null);
    if (c && near(c, s) > 12) return this.walk(p, c.x + ((p.id % 3) - 1) * 2, c.z - 3.4);
    if (this.chase(p, b.role === 'rusher' || b.role === 'flanker' ? 16 : 8)) return;
    const k = g.world.arena.bomb.plan[c ? c.site : b.sd.site].hold[b.sd.spot];
    if (this.hold(p, ...k) && g.time > (b.sd.moveT ||= g.time + 9 + g.rng() * 12)) (b.sd.moveT = 0), (b.sd.spot = Math.floor(g.rng() * 6));
  }
}
