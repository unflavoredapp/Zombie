// How Lockdown's bots play (laid onto Lockdown, server/lockdown.js): where a squad comes down, the gun each goes for first, keeping together and ahead
// of the gas, a look through the houses on the way. Who they shoot at is Deathmatch.hunt's, their hands and feet bothands.js's.
import { ITEM, WEAPONS } from '../shared/defs.js';
import { SLOT_PRIMARY, WATER_LEVEL } from '../shared/constants.js';
import { LOCK, BUY } from '../shared/lockdown.js';
import { hides } from './botsense.js';

const _w = { x: 0, z: 0 };
const unit = (x, z) => {
  const l = Math.hypot(x, z) || 1;
  _w.x = x / l;
  _w.z = z / l;
  return _w;
};
const HIGH = 5; // m over the ground: on the way down
const NEAR = 34; // m: from here on nav.js's own way there will do

export const lockBots = {
  // once a world: the spots worth going to, and which of them can be walked to
  survey() {
    const w = this.g.world, home = this.isle.field(this.isle.cell(110, -30));
    this.spots = w.lootSpawns.map((s) => {
      const T = this.towers.find((t) => t.has(s.x, s.z) && s.y > t.T.y0 - 1), c = this.isle.cell(s.x, s.z, 3);
      const under = w.mine.under(s.x, s.y + 0.3, s.z), foot = !T && !under && Math.abs(s.y - w.heightAt(s.x, s.z)) < 0.7;
      return { x: s.x, y: s.y, z: s.z, T, under, ok: c >= 0 && home[c] < 65535 && (!!T || foot) };
    });
    this.open = this.spots.filter((s) => s.ok);
  },
  // where a squad makes for on the way in: one of the island's places, a different one each
  landing(q, t) {
    const zones = this.g.world.zones, taken = this.squads.map((o) => o.lz);
    const free = zones.filter((z) => !taken.includes(z.id));
    q.lz = (free.length ? free : zones)[Math.floor(this.g.rng() * (free.length || zones.length))].id;
    void t;
  },
  think(p, bots) {
    const g = this.g, b = p.bot, s = p.state, R = this.ring;
    b.along = null;
    if (!s.onGround && s.y - g.world.heightAt(s.x, s.z) > HIGH && s.vy < -3) {
      // on the way down: to a gun by where they said they would come down
      b.foe = 0;
      b.sees = false;
      if (!b.aimAt) {
        const q = this.squads[p.team], late = g.time - this.born > 20;
        if (!late && (q.lzOf !== this.born || !q.lz)) (q.lzOf = this.born), this.landing(q, p.team);
        const z = late ? { x: s.x, z: s.z, flat: 30 } : g.world.zoneById[q.lz];
        const near = this.guns.filter((e) => !e.removed && !g.world.mine.under(e.x, e.y + 0.3, e.z) && Math.hypot(e.x - z.x, e.z - z.z) < z.flat + 30);
        b.aimAt = near.length ? near[Math.floor(g.rng() * near.length)] : { x: z.x + (g.rng() - 0.5) * 30, y: 0, z: z.z + (g.rng() - 0.5) * 30 };
      }
      b.go = b.run = true;
      [b.tx, b.ty, b.tz] = [b.aimAt.x, b.aimAt.y, b.aimAt.z];
      return;
    }
    b.aimAt = null;
    const foe = this.hunt(p, bots);
    if (this.over) return void (b.go = false);
    if (!b.foe && p.armor < LOCK.ARMOR - 20 && p.plates > 0 && g.time - p.lastDamageT > 2.5) this.deal2(p, BUY.PLATE);
    if (s.swim || g.world.heightAt(s.x, s.z) < WATER_LEVEL - 0.3) b.goal = null;
    const out = Math.hypot(s.x - R.x, s.z - R.z) > R.r - 6;
    const late = Math.hypot(s.x - R.to.x, s.z - R.to.z) > Math.max(6, R.to.r * 0.86) && (R.closing || R.t < 38 || out);
    if (!late && hides(g, p, foe)) return;
    b.low = false;
    if (b.foe && !(out && late)) return;
    if (late) {
      if (!b.goal?.gas || b.goal.n !== R.n || Math.hypot(b.goal.x - s.x, b.goal.z - s.z) < 3) b.goal = this.refuge(p);
      return this.toGoal(p);
    }
    if (b.goal?.gas) b.goal = null;
    const seen = b.last ? g.time - b.last.t : 99;
    if (s.weapons[SLOT_PRIMARY] && seen < 5 && b.last && Math.hypot(b.last.x - s.x, b.last.z - s.z) < 60 && Math.abs(b.last.y - s.y) < 3) {
      b.go = b.run = true;
      [b.tx, b.ty, b.tz] = [b.last.x, b.last.y, b.last.z];
      if (Math.hypot(b.tx - s.x, b.tz - s.z) < 2) b.last = null;
      return;
    }
    b.last = null;
    const G = b.goal;
    if (G && (g.time > G.till || (G.e && G.e.removed) || (Math.hypot(G.x - s.x, G.z - s.z) < 1.6 && Math.abs(G.y - s.y) < 1.6))) {
      if (G.e && !G.e.removed && g.time < G.till) this.grab(p, G.e);
      b.goal = null;
      b.holdT = G.e || g.rng() < 0.4 ? 0 : g.time + 1 + g.rng() * 5;
    }
    if (!b.goal && g.time < (b.holdT || 0)) {
      b.go = false;
      b.low = b.role === 'camper' || b.role === 'support';
      b.face = s.yaw + Math.sin(g.time * 0.8 + p.id) * 0.05;
      return;
    }
    if (!b.goal) this.choose(p);
    this.toGoal(p);
  },
  // somewhere inside where the gas will stop, that can be walked to
  refuge(p) {
    const g = this.g, { to, n } = this.ring, s = p.state;
    let best = null, bv = -1e9;
    for (let k = 0; k < 24; k++) {
      const a = g.rng() * 6.283, d = Math.sqrt(g.rng()) * to.r * 0.78, x = to.x + Math.sin(a) * d, z = to.z + Math.cos(a) * d, c = this.isle.cell(x, z, 3);
      if (c < 0) continue;
      const v = -Math.hypot(x - s.x, z - s.z) * 0.6 + g.rng() * 30;
      if (v > bv) [bv, best] = [v, { x: this.isle.at[c * 2], z: this.isle.at[c * 2 + 1] }];
    }
    best ||= { x: to.x, z: to.z };
    return { ...best, y: g.world.heightAt(best.x, best.z), gas: true, n, till: g.time + 90 };
  },
  choose(p) {
    const g = this.g, b = p.bot, s = p.state, { to } = this.ring, mates = this.squad(p.team).filter((q) => q !== p && q.alive && q.state.onGround);
    const inside = (o) => Math.hypot(o.x - to.x, o.z - to.z) < Math.max(20, to.r * 0.9) || this.ring.n === 0;
    if (!s.weapons[SLOT_PRIMARY]) {
      // a gun first, whatever it is
      let best = null, bd = 170;
      const wanted = new Set([...g.players.values()].filter((q) => q !== p && q.bot?.goal?.e).map((q) => q.bot.goal.e));
      for (const e of this.guns) {
        if (e.removed || wanted.has(e) || !inside(e)) continue;
        const d = Math.hypot(e.x - s.x, e.z - s.z) + Math.abs(e.y - s.y) * 4;
        if (d >= bd || (g.world.mine.under(e.x, e.y + 0.3, e.z) && !p.under)) continue;
        const spot = this.spots.find((q) => Math.hypot(q.x - e.x, q.z - e.z) < 0.8 && Math.abs(q.y - e.y) < 1.5);
        if (spot && !spot.ok) continue;
        [bd, best] = [d, e];
      }
      if (best) return void (b.goal = { x: best.x, y: best.y, z: best.z, e: best, till: g.time + 28 });
    }
    // with the others: whoever is played by a person leads, else the first of them
    const lead = mates.find((q) => !q.bot) || (mates.length && mates[0].id < p.id ? mates[0] : null);
    if (lead) {
      const L = lead.state, d = Math.hypot(L.x - s.x, L.z - s.z);
      if (d > 26 || g.rng() < 0.5) {
        const a = g.rng() * 6.283, r = 3 + g.rng() * 8, x = L.x + Math.sin(a) * r, z = L.z + Math.cos(a) * r;
        const ok = !g.nav.isBlocked(x, z);
        b.goal = { x: ok ? x : L.x, y: L.y, z: ok ? z : L.z, till: g.time + (d > 60 ? 8 : 5) };
        return;
      }
    }
    // a look round: a spot near by, now and then one a good way off
    const reach = !lead && g.rng() < 0.45 ? 260 : 55, l = this.open.filter((q) => inside(q) && Math.hypot(q.x - s.x, q.z - s.z) < reach && Math.hypot(q.x - s.x, q.z - s.z) > 6);
    const q = l[Math.floor(g.rng() * l.length)];
    b.goal = q ? { x: q.x, y: q.y, z: q.z, till: g.time + 20 + reach / 5 } : { ...this.refuge(p), gas: false, till: g.time + 30 };
  },
  toGoal(p) {
    const b = p.bot, G = b.goal;
    if (!G) return void (b.go = false);
    b.go = b.run = true;
    [b.tx, b.ty, b.tz] = [G.x, G.y, G.z];
    b.tu = this.g.world.mine.under(G.x, G.y + 0.3, G.z);
  },
  towerAt(x, z, y) {
    for (const t of this.towers) if (t.has(x, z) && y > t.T.y0 - 1.5) return t;
    return null;
  },
  // the way to walk (Bots.way); undefined: as anybody finds theirs
  way(p) {
    const g = this.g, b = p.bot, s = p.state;
    if (!s.onGround && s.y - g.world.heightAt(s.x, s.z) > HIGH) return unit(b.tx - s.x, b.tz - s.z);
    if (p.under) return undefined;
    const ty = b.ty ?? s.y, T = this.towerAt(s.x, s.z, s.y), to = b.tu ? null : this.towerAt(b.tx, b.tz, ty);
    if (T) {
      const there = to === T;
      if (there || s.y > T.T.y0 + 0.4) {
        const w = T.dir(s.x, s.y, s.z, b.tx, ty, b.tz, !there, (b.inW ||= { x: 0, z: 0, m: 0, lift: -1 }));
        if (w && (there || w.m > 0.8)) {
          if (w.lift >= 0 && g.time > (b.liftT || 0)) {
            b.liftT = g.time + 0.4;
            g.lifts.ask(p, w.lift);
          }
          if (w.lift >= 0 && Math.hypot(T.T.lift.x - s.x, T.T.lift.z - s.z) < 0.4) return unit(0, 0);
          return unit(w.x, w.z);
        }
        if (!w && T.late) return unit(b.inW.x, b.inW.z);
      }
    }
    let [gx, gz] = [b.tx, b.tz];
    if (b.tu) {
      const m = g.mineNav.between(b.tx, b.tz, s.x, s.z)?.portal;
      if (!m) return undefined;
      [gx, gz] = [m.out.x, m.out.z];
    } else if (to && to !== T && ty > to.T.y0 + 1) {
      // (into the house by the nearest of its doors)
      let bd = 1e9;
      for (const q of to.doors) {
        const [x, z] = to.world2(-to.T.hw + ((q % to.w) + 0.5) * 0.5, -to.T.hd + (((q / to.w) | 0) + 0.5) * 0.5), d = Math.hypot(x - s.x, z - s.z);
        if (d < bd) [bd, gx, gz] = [d, x, z];
      }
      b.tx = gx;
      b.tz = gz;
    }
    if (Math.hypot(gx - s.x, gz - s.z) < NEAR) return undefined;
    if (!b.wp || g.time > (b.wpT || 0) || Math.hypot(b.wp.x - s.x, b.wp.z - s.z) < 1.2) {
      b.wpT = g.time + 0.5;
      b.wp = this.isle.next(s.x, s.z, gx, gz, 7, b.wp || {});
    }
    return b.wp ? unit(b.wp.x - s.x, b.wp.z - s.z) : undefined;
  },
  // (a mate worth going to is found by think; nothing to fetch here)
  seek() {
    return false;
  },
};
void ITEM, WEAPONS;
