// Search and Destroy (act 8; the maps: shared/harrow.js, meridian.js; shared/bomb.js): the match rules of deathmatch.js played in rounds. One side carries a bomb to one of
// two sites and arms it, the other keeps it from them or cuts it in time. Whoever falls is out until the next round, and watches (client
// game/killcam.js watch). The score is rounds won. What the bots make of it: server/bombbots.js.
import { ITEM, SOUND, KILLER } from '../shared/defs.js';
import { BTN, PHASE } from '../shared/constants.js';
import { S2C, Writer, qpos } from '../shared/protocol.js';
import { MODE, TEAMS } from '../shared/deathmatch.js';
import { PVP_XP, WHY } from '../shared/pvp.js';
import { SND, PH, BOMB, DOING, BY, NONE, attackers } from '../shared/bomb.js';
import { Deathmatch } from './deathmatch.js';
import { bombBots } from './bombbots.js';

const TELL = 0.25; // s between two tellings while hands are on it
const HELD = BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT | BTN.JUMP | BTN.ATTACK | BTN.SPRINT; // (what a hand on it, or the wait before a round, leaves nobody)

export class BombMatch extends Deathmatch {
  constructor(game, mode = MODE.BOMB) {
    super(game, mode);
    this.rules = { SIDE: SND.SIDE, TIME: SND.PREP, RESPAWN: 0 };
    this.round = 0;
    this.phase = PH.PREP;
    this.bomb = { is: BOMB.CARRIED, by: 0, x: 0, y: 0, z: 0, site: NONE, fuse: 0 };
    this.last = { won: NONE, by: 0 };
    this.behind = NONE;
    this.seen = null;
  }
  get atk() {
    return attackers(this.round);
  }
  // rounds to win it
  get need() {
    return SND.WIN;
  }
  get sites() {
    return this.g.world.arena.bomb.sites;
  }

  begin() {
    super.begin();
    this.round = 0;
    this.last = { won: NONE, by: 0 };
    this.start(true);
  }

  // ---------------------------------------------------------------- the rounds
  // everybody back on their feet at their own end, and the bomb in one of the attackers' hands. fresh: the first (run.js puts them there itself)
  start(fresh = false) {
    const g = this.g;
    this.phase = PH.PREP;
    this.waited = false;
    // (a side two rounds behind gets one look at where the others are: look)
    this.behind = this.score[0] + SND.BEHIND <= this.score[1] ? 0 : this.score[1] + SND.BEHIND <= this.score[0] ? 1 : NONE;
    this.seen = null;
    this.bomb = { is: BOMB.CARRIED, by: 0, x: 0, y: 0, z: 0, site: NONE, fuse: 0 };
    this.clock(SND.PREP);
    if (!fresh) {
      for (const e of [...g.projectiles, ...g.areas]) g.removeEntity(e); // (nothing thrown in the last one lands in this)
      g.projectiles.length = g.areas.length = 0;
      for (const p of [...g.players.values()]) if (p.team !== undefined) g.spawnHuman(p);
    }
    this.give();
    this.brief();
    this.dirty = true;
    this.shout();
  }
  clock(s) {
    this.g.timeLeft = s;
    this.g.globalDirty = true;
  }
  // the bomb to one of the attackers: a person before a bot
  give() {
    const all = [...this.g.players.values()].filter((p) => p.team === this.atk && !p.spectateId && (p.alive || this.phase === PH.PREP));
    const them = all.some((p) => !p.bot) ? all.filter((p) => !p.bot) : all;
    this.bomb.by = them.length ? them[Math.floor(this.g.rng() * them.length)].id : 0;
  }
  // how many of a side are up
  up(team) {
    let n = 0;
    for (const p of this.g.players.values()) if (p.team === team && p.alive && !p.spectateId) n++;
    return n;
  }
  win(team, by) {
    if (this.phase !== PH.LIVE) return;
    this.phase = PH.END;
    this.last = { won: team, by };
    this.score[team]++;
    for (const p of this.g.players.values()) {
      if (p.tdm) p.tdm.arm = null;
      if (p.team === team && p.tdm && !p.tdm.sat) this.reward(p, PVP_XP.ROUND, WHY.ROUND);
    }
    this.dirty = true;
    this.clock(SND.END);
    this.shout();
    this.g.log(`round ${this.round + 1}: ${TEAMS[team].name}, ${this.score.join('-')}`);
    if (this.score[team] >= this.need) this.end(team);
    else this.chat.round(team);
  }

  // ---------------------------------------------------------------- the match's own rules
  place(p) {
    const list = this.g.world.arena.spawns[p.team === this.atk ? 0 : 1];
    let best = list[0], bv = -1;
    for (const at of list) {
      let d = 9;
      for (const q of this.g.players.values()) if (q !== p && q.alive && q.team === p.team) d = Math.min(d, Math.hypot(q.state.x - at.x, q.state.z - at.z));
      const v = d + this.g.rng() * 0.1;
      if (v > bv) [bv, best] = [v, at];
    }
    return best;
  }
  spawn(p) {
    super.spawn(p);
    p.tdm.arm = p.tdm.from = p.tdm.out = null;
    // (in the middle of a round: they sit it out - but for its first seconds)
    p.tdm.sat = this.phase === PH.END || (this.phase === PH.LIVE && SND.TIME - this.g.timeLeft > 8) || this.bomb.is >= BOMB.SET;
    p.tdm.sit = p.tdm.sat;
    if (this.bomb.is === BOMB.CARRIED && !this.g.players.get(this.bomb.by) && this.phase === PH.PREP) this.give(), this.shout();
  }
  safe(p) {
    return super.safe(p) || this.phase !== PH.LIVE;
  }
  revivable() {
    return false; // (one life)
  }
  tally() {}
  // (one life: whoever looks on has given theirs up for this round, and what they carried)
  leave(p) {
    super.leave(p);
    if (!p.alive || this.phase !== PH.LIVE) return;
    if (this.bomb.is === BOMB.CARRIED && this.bomb.by === p.id) this.drop(p.state);
    if (p.tdm) p.tdm.arm = null;
    this.shout();
  }
  back(p) {
    if (this.phase === PH.PREP) return super.back(p);
    p.alive = false;
    p.respawnT = 0;
    p.tdm.fellT = undefined;
    p.selfSync = this.g.playersDirty = true;
  }
  leader() {
    return this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
  }
  died(p, by, head, weapon) {
    if (this.bomb.is === BOMB.CARRIED && this.bomb.by === p.id) this.drop(p.state);
    if (p.tdm) p.tdm.arm = null;
    super.died(p, by, head, weapon);
    if (this.phase === PH.LIVE && this.up(p.team) === 1 && this.up(1 - p.team) > 1) this.chat.alone(p.team, this.up(1 - p.team));
    p.respawnT = 0; // (nobody is put back on their feet but by the next round)
    this.shout();
  }
  drop(at) {
    Object.assign(this.bomb, { is: BOMB.DOWN, by: 0, x: at.x, y: at.y, z: at.z });
    this.g.sound(SOUND.METAL_HIT, at.x, at.y + 0.2, at.z, 25);
  }
  // people changing the count: only between two rounds
  level() {
    if (this.phase === PH.PREP) super.level();
  }
  // a defender on the way to their place, before it begins
  early(p) {
    return this.phase === PH.PREP && p.team !== this.atk && this.g.timeLeft < SND.EARLY;
  }
  // the bomb is a job for both hands, and nobody leaves before the round is on. (Client: game/bomb.js shape says the same)
  shape(p, buttons) {
    if (p.tdm?.staged || p.spectateId) return 0;
    if (this.over) return buttons;
    if (this.phase === PH.PREP) return this.early(p) ? buttons & ~BTN.ATTACK : buttons & ~HELD;
    return p.tdm?.arm ? (buttons & ~HELD) | BTN.CROUCH : buttons;
  }

  // ---------------------------------------------------------------- the hands on it
  // which of the two p could begin here: DOING
  could(p) {
    const b = this.bomb, s = p.state;
    if (this.phase !== PH.LIVE || !p.alive || !s.onGround) return DOING.NONE;
    if (b.is === BOMB.CARRIED && b.by === p.id) return this.sites.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < SND.SITE) && s.y < this.g.world.arena.level + 1.6 ? DOING.ARM : DOING.NONE;
    if (b.is === BOMB.SET && p.team !== this.atk) return Math.hypot(b.x - s.x, b.z - s.z) < SND.REACH && Math.abs(b.y - s.y) < 1.8 && ![...this.g.players.values()].some((q) => q !== p && q.alive && q.tdm?.arm?.what === DOING.CUT) ? DOING.CUT : DOING.NONE;
    return DOING.NONE;
  }
  // [E] down on it, or let go of (ACT.BOMB)
  hands(p, on) {
    if (!p.tdm) return;
    if (!on) {
      if (p.tdm.arm) (p.tdm.arm = null), this.shout();
      return;
    }
    if (p.tdm.arm) return;
    const what = this.could(p);
    if (!what) return;
    p.tdm.arm = { what, t: 0, x: p.state.x, z: p.state.z };
    this.chat.hands(p, what === DOING.ARM);
    this.shout();
  }
  work(dt) {
    const g = this.g;
    for (const p of g.players.values()) {
      const a = p.tdm?.arm;
      if (!a) continue;
      if (!p.alive || Math.hypot(p.state.x - a.x, p.state.z - a.z) > SND.SLACK) {
        p.tdm.arm = null;
        this.shout();
        continue;
      }
      a.t += dt;
      const s = p.state;
      if (a.what === DOING.ARM && a.t >= SND.ARM) {
        p.tdm.arm = null;
        const k = this.sites.findIndex((q) => Math.hypot(q.x - s.x, q.z - s.z) < SND.SITE + SND.SLACK);
        // (at their knees, the way they look)
        Object.assign(this.bomb, { is: BOMB.SET, by: p.id, site: Math.max(0, k), x: s.x - Math.sin(s.yaw) * 0.62, y: s.y, z: s.z - Math.cos(s.yaw) * 0.62, fuse: SND.FUSE, yaw: s.yaw });
        this.clock(SND.FUSE);
        this.reward(p, PVP_XP.ARM, WHY.ARM);
        p.tdm.takes = (p.tdm.takes || 0) + 1;
        this.record.took(p);
        this.dirty = true;
        this.shout();
      } else if (a.what === DOING.CUT && a.t >= SND.CUT) {
        p.tdm.arm = null;
        this.bomb.is = BOMB.SAFE;
        this.reward(p, PVP_XP.CUT, WHY.CUT);
        p.tdm.takes = (p.tdm.takes || 0) + 1;
        this.record.took(p);
        this.win(p.team, BY.CUT);
      }
    }
  }
  // the look a side that is behind gets: where each of the others stands at that moment, on their maps. Nothing of it is kept for the next round
  look() {
    const g = this.g;
    this.seen = { t: g.time, at: [...g.players.values()].filter((p) => p.alive && !p.spectateId && p.team === 1 - this.behind).map((p) => ({ x: p.state.x, y: p.state.y, z: p.state.z })) };
    // (its bots make of it what a person would: to where most of them are, or where they are not)
    const n = this.sites.map((s) => this.seen.at.filter((q) => Math.hypot(q.x - s.x, q.z - s.z) < 34).length);
    if (n[0] !== n[1]) {
      const most = n[0] > n[1] ? 0 : 1;
      if (this.behind === this.atk) this.plan.site = 1 - most;
      else for (const p of g.players.values()) if (p.bot?.sd?.site === 2 && p.team === this.behind) p.bot.sd.site = most;
    }
    this.shout();
  }
  blow() {
    const g = this.g, b = this.bomb;
    b.is = BOMB.BLOWN;
    const by = g.players.get(b.by);
    this.win(this.atk, BY.BLAST);
    g.combat.explode(b.x, b.y + 0.4, b.z, SND.BLAST * 0.6, { zombies: 0, kind: 0, owner: null, weapon: 0 });
    for (const p of g.players.values()) {
      if (!p.alive) continue;
      const d = Math.hypot(p.state.x - b.x, p.state.z - b.z);
      if (d < SND.BLAST) g.damagePlayer(p, 260 * (1 - d / SND.BLAST) + 20, by && by.team !== p.team ? { kind: KILLER.PLAYER, id: by.id, weapon: ITEM.GRENADE, x: b.x, z: b.z } : { kind: KILLER.WORLD, x: b.x, z: b.z });
    }
  }

  // ---------------------------------------------------------------- once a tick
  update(dt) {
    const g = this.g;
    if (g.phase !== PHASE.DAY) return;
    if (this.over > 0) return super.update(dt);
    this.stages();
    this.tags.update();
    this.chat.update();
    if (this.bomb.is !== this.wasIs) this.chat.bomb(this.bomb.is, this.wasIs), (this.wasIs = this.bomb.is);
    this.replay.record();
    const was = Math.ceil(g.timeLeft);
    const people = [...g.players.values()].some((p) => !p.bot && p.team !== undefined);
    // (the first round waits for somebody to play it)
    if (people || this.phase !== PH.PREP) g.timeLeft = Math.max(0, g.timeLeft - dt);
    if (people && !this.waited && this.phase === PH.PREP && !this.round && !this.score[0] && !this.score[1]) (this.waited = true), this.clock(SND.PREP + 2);
    if (Math.ceil(g.timeLeft) !== was && was % 5 === 0) g.globalDirty = true;
    const b = this.bomb;
    if (this.phase === PH.PREP) {
      if (b.is === BOMB.CARRIED && g.players.get(b.by)?.team !== this.atk) this.give(), this.shout();
      if (g.timeLeft <= 0) {
        this.phase = PH.LIVE;
        this.clock(SND.TIME);
        this.shout();
      }
    } else if (this.phase === PH.LIVE) {
      const c = b.is === BOMB.CARRIED ? g.players.get(b.by) : null;
      // (whoever had it has gone, or changed sides)
      if (b.is === BOMB.CARRIED && (!c || c.team !== this.atk || !c.alive)) (c ? this.drop(c.state) : this.drop(this.lastAt || this.sites[0])), this.shout();
      // (a person who stands where they came in, away from it: to one who plays)
      if (c?.alive && !c.bot && !c.tdm.out) {
        c.tdm.from ||= { x: c.state.x, z: c.state.z };
        if (Math.hypot(c.state.x - c.tdm.from.x, c.state.z - c.tdm.from.z) > 2) c.tdm.out = true;
        else if (SND.TIME - g.timeLeft > 14) {
          const q = [...g.players.values()].filter((o) => o.bot && o.alive && o.team === this.atk).sort((l, r) => Math.hypot(l.state.x - c.state.x, l.state.z - c.state.z) - Math.hypot(r.state.x - c.state.x, r.state.z - c.state.z))[0];
          if (q) (b.by = q.id), this.shout();
        }
      }
      if (c?.alive) this.lastAt = { x: c.state.x, y: c.state.y, z: c.state.z };
      if (b.is === BOMB.DOWN) for (const p of g.players.values()) {
        if (!p.alive || p.team !== this.atk || Math.hypot(p.state.x - b.x, p.state.z - b.z) > SND.PICK || Math.abs(p.state.y - b.y) > 1.6) continue;
        Object.assign(b, { is: BOMB.CARRIED, by: p.id });
        g.sound(SOUND.PICKUP, p.state.x, p.state.y + 0.5, p.state.z, 12);
        this.shout();
        break;
      }
      this.work(dt);
      if (this.behind !== NONE && !this.seen && this.phase === PH.LIVE && b.is < BOMB.SET && SND.TIME - g.timeLeft >= SND.LOOK) this.look();
      if (this.phase === PH.LIVE) {
        const [a, d] = [this.up(this.atk), this.up(1 - this.atk)];
        // (nobody left to cut it: it goes off all the same, and soon)
        if (!d && b.is === BOMB.SET) g.timeLeft > 5 ? this.clock(5) : g.timeLeft <= 0 && this.blow();
        else if (!d) this.win(this.atk, BY.KILLS);
        else if (!a && b.is !== BOMB.SET) this.win(1 - this.atk, BY.KILLS);
        else if (g.timeLeft <= 0) b.is === BOMB.SET ? this.blow() : this.win(1 - this.atk, BY.TIME);
      }
    } else if (g.timeLeft <= 0) {
      this.round++;
      return this.start();
    }
    for (const p of g.players.values()) {
      if (p.team === undefined) this.enlist(p);
      if (p.tdm?.sit) {
        // (come in the middle of it)
        p.tdm.sit = false;
        p.alive = false;
        p.respawnT = 0;
        p.tdm.fellT = undefined;
        p.selfSync = true;
        g.playersDirty = true;
      }
      this.burn(p);
      if (p.endless && p.alive) this.refill(p);
    }
    this.level();
    const busy = [...g.players.values()].some((p) => p.tdm?.arm);
    if (busy && (this.toldT || 0) <= g.time) this.shout();
    if (this.dirty) this.tell();
  }

  // ---------------------------------------------------------------- what everybody is told (S2C.BOMB)
  // to: one of them, or everybody. The other side is not told who has it, nor where it lies until it is armed
  // whose hands p is told of: one of theirs' (the other side has to hear it)
  handOf(p) {
    const at = [...this.g.players.values()].find((q) => q.tdm?.arm);
    return at?.team === p.team ? at : null;
  }
  told() {
    return this.bomb;
  }
  shout(to = null) {
    const g = this.g, b = this.told();
    this.toldT = g.time + TELL;
    for (const p of to ? [to] : g.players.values()) {
      if (p.bot || !p.session?.conn) continue;
      const ours = p.team === this.atk || b.is >= BOMB.SET;
      const hand = this.handOf(p);
      const w = new Writer(96);
      w.u8(S2C.BOMB);
      w.u8(this.phase);
      w.u8(this.round);
      w.u8(this.atk);
      w.u8(ours ? b.is : BOMB.CARRIED);
      w.u8(b.site);
      w.u16(ours ? b.by : 0);
      for (const v of ours && b.is !== BOMB.CARRIED ? [b.x, b.y, b.z] : [0, 0, 0]) w.i16(qpos(v));
      w.u8(Math.round((((b.yaw || 0) / (Math.PI * 2)) % 1) * 255) & 255);
      w.u16(Math.max(0, Math.round(g.timeLeft * 20)));
      w.u16(hand ? hand.id : 0);
      w.u8(hand ? hand.tdm.arm.what : 0);
      w.u8(hand ? Math.min(255, Math.round((hand.tdm.arm.t / (hand.tdm.arm.what === DOING.ARM ? SND.ARM : SND.CUT)) * 255)) : 0);
      w.u8(this.last.won);
      w.u8(this.last.by);
      w.u8(this.behind);
      const seen = this.seen && g.time - this.seen.t < SND.SEEN ? this.seen.at : [];
      w.u8(p.team === this.behind ? seen.length : 0);
      for (const q of p.team === this.behind ? seen : []) w.i16(qpos(q.x)), w.i16(qpos(q.z));
      w.u8(this.seen ? 1 : 0);
      // (Demolition's two: server/demolition.js)
      w.u8(this.charges?.length || 0);
      for (const c of this.charges || []) {
        w.u8(c.is);
        for (const v of [c.x, c.y, c.z]) w.i16(qpos(v));
        w.u8(Math.round((((c.yaw || 0) / (Math.PI * 2)) % 1) * 255) & 255);
        w.u16(Math.max(0, Math.round(c.fuse * 20)));
      }
      p.session.conn.send(w.bytes());
    }
  }
  tell(to = null) {
    super.tell(to);
    this.shout(to);
  }
}
Object.assign(BombMatch.prototype, bombBots);
