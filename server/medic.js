// The medic of a match (shared/pvp.js PERKS): somebody of their side who has fallen is shocked back onto their feet where they lie, by
// a medic who gets to them in time and stays by them while the paddles charge. Laid onto Deathmatch (server/deathmatch.js).
import { WORTH } from './replay.js';
import { SOUND, IMPACT } from '../shared/defs.js';
import { PVP_XP, WHY, PERKS, MEDIC } from '../shared/pvp.js';

const WAIT = 2.5; // s longer than usual that somebody lies there for a medic who is on the way: a fight is never far off (docs/design.md)
export const isMedic = (p) => !!PERKS[p.kit?.perk]?.medic;

export const medics = {
  // q can still be brought back
  revivable(q) {
    const t = q.tdm;
    return !q.alive && !!t && t.fellT !== undefined && this.g.time - t.fellT < MEDIC.WINDOW && !this.over && !this.ffa;
  },
  // [E] over somebody (ACT.SHOCK), or a bot's
  shock(p, id) {
    const g = this.g;
    const q = g.players.get(id);
    if (!p.alive || !q || q.team !== p.team || !isMedic(p) || p.shock || g.time < (p.shockT || 0) || !this.revivable(q) || !this.reaches(p, q)) return false;
    p.shock = { id, t: 0 };
    g.sound(SOUND.REVIVE, q.state.x, q.state.y + 0.5, q.state.z, 25);
    return true;
  },
  reaches: (p, q) => Math.hypot(p.state.x - q.state.x, p.state.z - q.state.z) < MEDIC.REACH && Math.abs(p.state.y - q.state.y) < 1.6,
  medics(dt) {
    const g = this.g;
    for (const p of g.players.values()) {
      const h = p.shock;
      if (h) {
        const q = g.players.get(h.id);
        if (!p.alive || !q || !this.revivable(q) || !this.reaches(p, q)) p.shock = null;
        else if ((h.t += dt) >= MEDIC.CHARGE) {
          p.shock = null;
          p.shockT = g.time + MEDIC.AGAIN;
          this.bringBack(q, p);
        }
      }
      // (somebody on their way, or at it: whoever lies there waits for them)
      if (!p.alive && p.tdm && this.revivable(p) && p.respawnT < 0.6 && g.time - (p.tdm.fellT ?? 0) < this.rules.RESPAWN + WAIT && this.medicNear(p)) p.respawnT = 0.6;
    }
  },
  medicNear(q) {
    const g = this.g;
    for (const p of g.players.values()) {
      if (!p.alive || p.team !== q.team || !isMedic(p)) continue;
      if (p.shock?.id === q.id || (p.bot && p.bot.heal === q.id)) return true;
      if (!p.bot && Math.hypot(p.state.x - q.state.x, p.state.z - q.state.z) < 9 && Math.abs(p.state.y - q.state.y) < 2) return true;
    }
    return false;
  },
  bringBack(q, by) {
    const g = this.g;
    const s = q.state;
    const at = { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
    q.tdm.at = at; // (place: there, and nowhere else)
    g.spawnHuman(q);
    q.tdm.at = null;
    q.hp = MEDIC.HP;
    q.armor = Math.round(q.armor / 2);
    q.tdm.guard = g.time + MEDIC.GUARD;
    g.sound(SOUND.REVIVE, at.x, at.y + 0.6, at.z, 40);
    for (let k = 0; k < 3; k++) g.impact(IMPACT.SPARK, at.x, at.y + 0.5, at.z);
    this.raised?.(q); // (Conquest: the ticket they cost is given back)
    this.reward(by, PVP_XP.REVIVE, WHY.REVIVE);
    this.chat.say(q, 'thanks', { n: by.name }, 1);
    if (by.tdm) by.tdm.revives = (by.tdm.revives || 0) + 1;
    this.record.revived(by);
    if (!by.bot && !q.bot) g.ach.stranger(q, by);
    this.replay.did(by, WORTH.REVIVE);
    this.dirty = true;
    g.playersDirty = true;
  },
  // ---- a bot that is a medic: to the nearest of theirs who lies within reach, unless another has gone. Sets where it goes; true: it is at it
  tend(p) {
    const g = this.g;
    const b = p.bot;
    if (!isMedic(p) || p.state.drive || p.state.pass) return false;
    let q = b.heal ? g.players.get(b.heal) : null;
    if (q && !this.revivable(q)) q = null;
    if (!q && !b.foe && g.time > (b.healT || 0)) {
      b.healT = g.time + 0.4;
      let bd = MEDIC.SEEK;
      for (const o of g.players.values()) {
        if (o === p || o.team !== p.team || !this.revivable(o) || Math.abs(o.state.y - p.state.y) > 2) continue;
        const d = Math.hypot(o.state.x - p.state.x, o.state.z - p.state.z) * (o.bot ? 1 : 0.5); // (a person before a bot)
        // (only who can be got to before it is too late)
        if (d > bd || d / 6 + MEDIC.CHARGE > MEDIC.WINDOW - (g.time - o.tdm.fellT)) continue;
        if ([...g.players.values()].some((m) => m !== p && m.alive && m.bot?.heal === o.id)) continue;
        [bd, q] = [d, o];
      }
    }
    b.heal = q ? q.id : 0;
    if (!q) return false;
    b.along = null;
    b.tx = q.state.x;
    b.tz = q.state.z;
    b.ty = q.state.y;
    b.tu = !!p.under;
    const there = this.reaches(p, q) && Math.hypot(b.tx - p.state.x, b.tz - p.state.z) < 1.7;
    b.go = b.run = !there;
    b.low = there;
    if (there) this.shock(p, q.id);
    return true;
  },
};
