// Kill Confirmed (act 10; the map: shared/frostpeak.js; shared/dogtags.js): the match rules of deathmatch.js, but that a kill scores nothing by itself.
// Whoever is shot down by the other side leaves their tags where they fell; the side that shot them scores when one of theirs walks over them, and
// their own can walk over them first. The first to the goal, or whoever is ahead when the clock runs out.
import { SOUND } from '../shared/defs.js';
import { S2C, Writer, qpos } from '../shared/protocol.js';
import { MODE, TDM } from '../shared/deathmatch.js';
import { TAGS } from '../shared/dogtags.js';
import { PVP_XP, WHY } from '../shared/pvp.js';
import { Deathmatch } from './deathmatch.js';

const REACH = { assault: 17, support: 13, rusher: 26, flanker: 20, sniper: 9, camper: 8 }; // m a bot of each kind goes out of its way for one

export class KillConfirmed extends Deathmatch {
  constructor(game) {
    super(game, MODE.TAGS);
    this.rules = { ...TDM, ...TAGS };
    this.lie = []; // { id, team (whose side it fell from), by (who shot them), x, y, z, till }
    this.nextId = 1;
  }
  begin() {
    super.begin();
    this.lie = [];
    this.shout();
  }
  tally() {} // (a kill by itself is nothing)

  died(p, by, head, weapon) {
    const on = !this.over && p.tdm && by && this.enemies(p, by);
    super.died(p, by, head, weapon);
    if (!on) return;
    const { x, y, z } = p.state, g = this.g;
    // (shot down in mid-air, or off the gallery: they come to lie on whatever is under it)
    if (this.lie.length >= TAGS.MOST) this.lie.shift();
    this.lie.push({ id: this.nextId, team: p.team, by: by.id, x, y: g.world.floorAt(x, z, y + 0.6), z, till: g.time + TAGS.STAY });
    this.nextId = (this.nextId % 255) + 1;
    this.shout();
  }

  update(dt) {
    super.update(dt);
    if (this.over || !this.lie.length) return;
    const g = this.g, was = this.lie.length;
    this.lie = this.lie.filter((t) => t.till > g.time);
    if (this.lie.length !== was) this.shout();
    for (const p of g.players.values()) {
      if (!p.alive || p.spectateId || p.team === undefined || p.tdm?.staged) continue;
      const s = p.state;
      for (const t of this.lie) if (Math.hypot(t.x - s.x, t.z - s.z) < TAGS.R && Math.abs(t.y - s.y) < TAGS.TALL) {
        this.take(p, t);
        if (this.over) return;
        break;
      }
    }
  }
  take(p, t) {
    const good = t.team !== p.team;
    this.lie.splice(this.lie.indexOf(t), 1);
    p.tdm.takes = (p.tdm.takes || 0) + 1;
    this.shout(p, good);
    this.reward(p, good ? PVP_XP.CONFIRM : PVP_XP.DENY, good ? WHY.CONFIRM : WHY.DENY);
    this.dirty = true;
    this.g.sound(SOUND.PICKUP, t.x, t.y + 0.6, t.z, 14, p.id);
    if (!good) return;
    this.score[p.team]++;
    if (this.score[p.team] >= TAGS.GOAL) this.end(p.team);
  }
  end(t) {
    super.end(t);
    this.lie = [];
    this.shout();
  }

  // where they lie (S2C.TAGS), to everyone or to one. by: who has just taken one, good: of the other side's
  shout(by = null, good = false, to = null) {
    const w = new Writer(8 + this.lie.length * 8);
    w.u8(S2C.TAGS);
    w.u16(by ? by.id : 0);
    w.u8(good ? 1 : 0);
    w.u8(this.lie.length);
    for (const t of this.lie) w.u8(t.id), w.u8(t.team), w.i16(qpos(t.x)), w.i16(qpos(t.y)), w.i16(qpos(t.z));
    to ? to.session.conn.send(w.bytes()) : this.g.broadcast(w.bytes());
  }
  tell(to = null) {
    super.tell(to);
    if (to) this.shout(null, false, to);
  }

  // ---------------------------------------------------------------- the bots
  // One with nobody in sight goes for the tags it is nearest to, unless a mate is nearer: their own as well as the others'. Two at the most to one.
  // How far it goes for them is how it plays; one worth a point is worth a far longer way
  seek(p) {
    const b = p.bot, s = p.state;
    if (this.over || !this.lie.length) return false;
    const mates = [...this.g.players.values()].filter((q) => q !== p && q.alive && q.team === p.team);
    let best = null, bv = 1;
    for (const t of this.lie) {
      const d = Math.hypot(t.x - s.x, t.z - s.z) + Math.abs(t.y - s.y) * 3;
      const v = d / ((REACH[b.role] || 15) * (t.team === p.team ? 0.2 : 1.5) * (t.by === p.id ? 1.7 : 1));
      if (v >= bv || mates.some((q) => (q.bot ? q.bot.tag === t.id : true) && Math.hypot(t.x - q.state.x, t.z - q.state.z) < d - 1)) continue;
      [best, bv] = [t, v];
    }
    b.tag = best ? best.id : 0;
    if (!best) return false;
    b.go = true;
    b.holdT = 0;
    [b.tx, b.tz, b.ty] = [best.x, best.z, best.y];
    return true;
  }
}
