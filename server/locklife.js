// Hit down, got up again, and what the dead see, in Lockdown (laid onto Lockdown, server/lockdown.js). With one of their own still on their feet a
// player who has run out of health only goes down: they crawl, they do not shoot, and they have LOCK.BLEED s, less for every round put into them. A
// mate kneels by them with the HP gun and gets them up (game/interact.js holdBegin, and a bot's own: lockbots.js). When the last one of a squad falls
// nobody is left to do it, and those who were down go with them. The dead look out of the eyes of whoever got them till they drop in again.
import { ITEM, KILLER, SOUND, NOTIFY } from '../shared/defs.js';
import { LOCK } from '../shared/lockdown.js';
import { PVP_XP, WHY } from '../shared/pvp.js';

export const KNOCKED = 16; // of the kill feed's bits: they are down, not dead

export const lockLife = {
  bleeds: LOCK.DOWN_HURT,
  // of a squad: who is on their feet
  up(t, but = null) {
    return this.squad(t).filter((q) => q !== but && q.alive && !q.downed && !q.spectateId);
  },
  // no health left: only down (true), or dead?
  knocks(p, src) {
    if (this.over || p.downed || src?.force || src?.drown || !this.up(p.team, p).length) return false;
    const g = this.g, s = p.state, by = src?.kind === KILLER.PLAYER ? g.players.get(src.id) : null;
    g.putOut(p, false);
    g.vehicles.drop(p);
    g.endUse(p);
    g.releaseHolds(p);
    p.hold = null;
    p.downed = true;
    p.hp = 0;
    p.bleed = LOCK.BLEED;
    p.revivedBy = 0;
    p.plateT = 0;
    p.lastSrc = src;
    p.downT = g.time;
    p.body = 0;
    Object.assign(s, { downed: 1, sprinting: 0, slideT: 0, rope: 0, using: 0, reloadT: 0, crouch: 1 });
    p.selfSync = p.styleDirty = true;
    this.dirty = g.playersDirty = true;
    g.killfeed(src?.kind ?? KILLER.WORLD, by ? by.id : 0, p.id, src?.weapon || 0, KNOCKED | (src?.headshot ? 1 : 0));
    g.sound(SOUND.DOWNED, s.x, s.y + 0.6, s.z, 60);
    g.notify(NOTIFY.DOWNED, p.id, p.id);
    if (by && this.enemies(p, by)) {
      this.reward(by, 100, WHY.KNOCK);
      if (by.bot) by.bot.foe = 0;
    }
    return true;
  },
  // on their feet again. by: whose doing it was
  raise(p, by = null) {
    if (!p.downed || !p.alive) return;
    const g = this.g, s = p.state;
    p.downed = false;
    s.downed = 0;
    s.crouch = 0;
    p.hp = LOCK.REVIVE_HP;
    p.bleed = 0;
    p.revivedBy = 0;
    p.lastDamageT = g.time;
    p.selfSync = p.styleDirty = true;
    this.dirty = g.playersDirty = true;
    if (p.tdm) p.tdm.guard = Math.max(p.tdm.guard || 0, g.time + 0.8);
    g.sound(SOUND.REVIVE, s.x, s.y + 1, s.z, 30);
    g.notify(NOTIFY.REVIVED, p.id, p.id);
    if (!by || by === p) return;
    if (by.tdm) by.tdm.revives = (by.tdm.revives || 0) + 1;
    if (by.bot) by.bot.aid = null;
    this.reward(by, PVP_XP.REVIVE, WHY.REVIVE);
    this.record.revived(by);
  },
  // those of a squad with nobody left on their feet go with the last of them
  bleedOut(t) {
    if (this.up(t).length) return;
    for (const q of this.squad(t)) if (q.alive && q.downed) this.g.killPlayer(q, q.lastSrc || { kind: KILLER.WORLD });
  },
  // the HP gun, fired at a mate who is down (game/equipment.js): they are up at once
  shot(p) {
    const m = this.downedBy(p);
    if (m) this.raise(m, p);
    return !!m;
  },
  downedBy(p) {
    const s = p.state, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    let best = null, bd = 3.4;
    for (const q of this.squad(p.team)) {
      if (q === p || !q.alive || !q.downed) continue;
      const dx = q.state.x - s.x, dz = q.state.z - s.z, d = Math.hypot(dx, dz);
      if (d < bd && Math.abs(q.state.y - s.y) < 1.6 && (d < 0.9 || (dx * fx + dz * fz) / d > 0.55)) (bd = d), (best = q);
    }
    return best;
  },

  // ---------------------------------------------------------------- whose eyes
  // Who the dead are looking out of: whoever got them, while that one is up; else whoever got that one; else a mate; else whoever is nearest to
  // where they fell. 0: nobody. It is kept till that one falls too, or they change it themselves (look)
  eyes(p) {
    const g = this.g, ok = (q) => q && q !== p && q.alive && !q.spectateId;
    if (p.alive && !p.spectateId) return (p.watch = 0);
    let q = g.players.get(p.watch);
    if (ok(q)) return q.id;
    q = g.players.get(p.killer);
    for (let k = 0; k < 6 && q && !ok(q); k++) q = g.players.get(q.killer);
    if (!ok(q)) q = this.squad(p.team).find(ok);
    if (!q) {
      let bd = 1e9;
      for (const o of g.players.values()) {
        const d = ok(o) ? Math.hypot(o.state.x - p.state.x, o.state.z - p.state.z) : 1e9;
        if (d < bd) (bd = d), (q = o);
      }
    }
    return (p.watch = ok(q) ? q.id : 0);
  },
  // the next one round, for somebody who does not want to see that one any longer: their own first, then whoever is left
  look(p, d) {
    if (p.alive) return;
    const mates = this.squad(p.team).filter((q) => q !== p && q.alive), foe = this.g.players.get(p.killer), l = [...(foe?.alive ? [foe] : []), ...mates];
    const all = l.length ? l : [...this.g.players.values()].filter((q) => q.alive && !q.spectateId);
    if (all.length) p.watch = all[(all.findIndex((q) => q.id === p.watch) + d + all.length) % all.length].id;
  },
};
void ITEM;
