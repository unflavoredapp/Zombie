// How Lockdown's bots play (laid onto Lockdown, server/lockdown.js), and they play as squads: they come down together, open chests side by side, keep
// round whoever leads - a person, when there is one - and tell each other who they see. One of them who is hit down is got up again with the HP gun by
// whoever is nearest while the rest cover it; what the dead had on them is looked through; they stay ahead of the gas. Who they shoot at is
// Deathmatch.hunt's, their hands and feet bothands.js's.
import { ITEM, SOUND, isFirearm } from '../shared/defs.js';
import { SLOT_PRIMARY, WATER_LEVEL } from '../shared/constants.js';
import { LOCK, BUY, SHOP, TAKE_ALL } from '../shared/lockdown.js';
import { WEAPONS } from '../shared/defs.js';
import { hides } from './botsense.js';
import { breachOf } from '../shared/breach.js';
import { raycastWorld } from '../shared/collision.js';
import { countItem, removeItem } from './inventory.js';

const _w = { x: 0, z: 0 }, _ray = { t: -1, col: null, terrain: false };
const unit = (x, z) => {
  const l = Math.hypot(x, z) || 1;
  _w.x = x / l;
  _w.z = z / l;
  return _w;
};
const HIGH = 5; // m over the ground: on the way down
const NEAR = 34; // m: from here on nav.js's own way there will do
const CELL = 48; // m: the squares everybody is sorted into, once a tick (about)
const ROUND = 26; // m from whoever leads that the others stay within
const PRICE = SHOP.find((o) => o.id === BUY.DROP).price;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const lockBots = {
  far: 1.6, // how much further they look about them than in a small match: whoever is not careful is shot at from where they did not look (deathmatch.js hunt)
  botsHit: 0.38, // of what a round of a bot's does to another bot: their fights last, and the island stays full for a while
  // once a world: the chests, where one stands to open each, and which of them can be walked to
  survey() {
    const w = this.g.world, home = this.isle.field(this.isle.cell(110, -30));
    this.spots = w.chests.map((c) => {
      const x = c.x - Math.sin(c.ry) * 0.95, z = c.z - Math.cos(c.ry) * 0.95;
      const T = this.towers.find((t) => t.has(x, z) && c.y > t.T.y0 - 1), cell = this.isle.cell(x, z, 3);
      const under = w.mine.under(c.x, c.y + 0.3, c.z), foot = !T && !under && Math.abs(c.y - w.heightAt(x, z)) < 0.7;
      // (nothing over it: what is come down on)
      const sky = !under && !w.staticGrid.query(c.x, c.z, 0.5, []).some((o) => o.y0 > c.y + 1);
      return { c, x, y: c.y, z, T, under, sky, ok: cell >= 0 && home[cell] < 65535 && (!!T || foot), zone: w.zoneAt(c.x, c.z) };
    });
    this.reach = this.spots.filter((s) => s.ok);
    this.rich = {};
    for (const s of this.reach) if (w.zoneById[s.zone]) (this.rich[s.zone] ||= []).push(s);
    // the windows upstairs that look out over something, and where one stands behind each: { x, y, z, T, face }
    this.nests = [];
    for (const q of breachOf(w).panes) for (const o of [-1, 1]) {
      const dx = -q.nx * o, dz = -q.nz * o, T = this.towers.find((t) => t.has(q.x - dx, q.z - dz) && !t.has(q.x + dx * 1.4, q.z + dz * 1.4));
      if (!T) continue;
      const k = T.floorOf(q.y - q.hh - 0.7), y = T.T.y0 + k * T.T.storey, [lx, lz] = T.local(q.x - dx * 0.95, q.z - dz * 0.95), at = k > 0 && k < T.n - 1 ? T.cell(k, lx, lz, 1) : -1;
      if (at < 0) continue;
      const c = at % T.per, [x, z] = T.world2(-T.T.hw + ((c % T.w) + 0.5) * 0.5, -T.T.hd + (((c / T.w) | 0) + 0.5) * 0.5);
      raycastWorld(w, q.x + dx * 0.4, y + 1.5, q.z + dz * 0.4, dx, -0.06, dz, 40, _ray);
      if (_ray.t < 0 || _ray.t > 26) this.nests.push({ x, y, z, T, face: Math.atan2(-dx, -dz) });
    }
  },
  // everybody who is up, by where they are: who is worth a look at from (x, z)
  sort() {
    const at = (this.cells ||= new Map());
    at.clear();
    for (const p of this.g.players.values()) {
      if (!p.alive || p.spectateId) continue;
      const k = Math.floor(p.state.x / CELL) * 512 + Math.floor(p.state.z / CELL), l = at.get(k);
      l ? l.push(p) : at.set(k, [p]);
    }
    this.sorted = this.g.tick;
  },
  about(x, z, r) {
    if (this.sorted !== this.g.tick) this.sort();
    const out = (this.found ||= []);
    out.length = 0;
    const i1 = Math.floor((x + r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = Math.floor((x - r) / CELL); i <= i1; i++) for (let j = Math.floor((z - r) / CELL); j <= j1; j++) {
      const l = this.cells.get(i * 512 + j);
      if (l) for (const p of l) out.push(p);
    }
    return out;
  },
  // somebody who is down is left where they are, but by the few who like to be sure
  passes(p, q, d) {
    return q.downed && !(p.id % 4 === 0 && d < 16 && this.g.time - q.downT > 1.6);
  },

  // where a squad makes for on the way in: one of the island's places, those with much in them oftener, one with others there already seldom
  landing(q) {
    const g = this.g, l = Object.entries(this.rich).map(([id, s]) => {
      const others = this.squads.filter((o) => o !== q && o.lz === +id && o.lzOf === this.born).length;
      return [+id, s.length / (1 + others * others * 3)];
    });
    q.lz = this.roll(l, 1)[0];
  },
  // whoever the others keep to: a person, else the first of them who is up
  lead(p) {
    let best = null;
    for (const q of this.up(p.team)) if (!best || (!q.bot && best.bot) || (!!q.bot === !!best.bot && q.id < best.id)) best = q;
    return best;
  },
  // seen by one, known to all of them near
  callOut(p, foe) {
    const g = this.g;
    if (!foe || !p.bot.sees) return;
    for (const m of this.up(p.team, p)) {
      const b = m.bot;
      if (!b || b.foe || (b.last && !b.last.heard && g.time - b.last.t < 1.2) || flat(m.state, p.state) > 70) continue;
      b.last = { x: foe.state.x, y: foe.state.y, z: foe.state.z, t: g.time, heard: true };
    }
  },

  think(p, bots) {
    const g = this.g, b = p.bot, s = p.state, R = this.ring;
    b.along = null;
    if (!s.onGround && s.y - g.world.heightAt(s.x, s.z) > HIGH && s.vy < -3) return this.falls2(p);
    b.aimAt = null;
    if (p.downed) return this.crawl(p);
    if (p.hold) {
      // (getting somebody up is seen through, unless there is somebody on top of them)
      const m = g.players.get(p.hold.target), foe = this.hunt(p, bots);
      if (m?.downed && !(foe && b.sees && flat(foe.state, s) < 7 && m.bleed > 5)) {
        b.foe = 0;
        b.go = b.sees = false;
        b.low = true;
        b.last = null;
        b.face = Math.atan2(-(m.state.x - s.x), -(m.state.z - s.z));
        return;
      }
      p.hold = null;
    }
    let foe = this.hunt(p, bots);
    if (this.over) return void (b.go = false);
    this.callOut(p, foe);
    // (with a pistol and nothing else: past whoever is not close, to a chest)
    if (foe && !s.weapons[SLOT_PRIMARY] && flat(foe.state, s) > (g.time - p.lastDamageT < 1.5 ? 26 : 13)) {
      foe = null;
      b.foe = 0;
      b.sees = false;
      b.last = null;
      b.run = true;
    }
    const calm = !b.foe && g.time - p.lastDamageT > 2.5;
    if (calm && p.armor < LOCK.ARMOR - 20 && p.plates > 0) this.deal2(p, BUY.PLATE);
    if (calm && p.hp < 55 && countItem(p.inv, ITEM.HP_SHOT) > 0) {
      removeItem(p.inv, ITEM.HP_SHOT, 1);
      p.hp = p.maxHp;
      g.sound(SOUND.INJECT, s.x, s.y + 1.2, s.z, 14);
    }
    if (s.swim || g.world.heightAt(s.x, s.z) < WATER_LEVEL - 0.3) b.goal = null;
    const out = Math.hypot(s.x - R.x, s.z - R.z) > R.r - 6;
    const late = Math.hypot(s.x - R.to.x, s.z - R.to.z) > Math.max(6, R.to.r * 0.86) && (R.closing || R.t < 38 || out);
    if (this.aids(p, foe)) return;
    if (!late && hides(g, p, foe)) return;
    b.low = false;
    if (b.foe && !(out && late)) return;
    if (late) {
      b.nest = null;
      if (!b.goal?.gas || b.goal.n !== R.n || flat(b.goal, s) < 3) b.goal = this.refuge(p);
      return this.toGoal(p);
    }
    if (b.goal?.gas) b.goal = null;
    // somebody one of them has seen or heard a moment ago: after them, together
    const seen = b.last ? g.time - b.last.t : 99;
    if (s.weapons[SLOT_PRIMARY] && seen < 6 && b.last && flat(b.last, s) < 60 && Math.abs(b.last.y - s.y) < 3) {
      b.go = b.run = true;
      [b.tx, b.ty, b.tz] = [b.last.x, b.last.y, b.last.z];
      if (Math.hypot(b.tx - s.x, b.tz - s.z) < 2) b.last = null;
      return;
    }
    b.last = null;
    const G = b.goal;
    if (G && (g.time > G.till || (G.e && G.e.removed) || (G.spot && this.isOpen(G.spot.c)) || (flat(G, s) < (G.spot ? 1.9 : 1.6) && Math.abs(G.y - s.y) < 1.6))) this.arrives(p, G);
    // (left behind: to the others first)
    const L = this.lead(p);
    if (b.goal && s.weapons[SLOT_PRIMARY] && L && L !== p && !b.goal.with && !b.goal.e && flat(b.goal, L.state) > ROUND * 1.7) b.goal = null;
    if (!b.goal && g.time < (b.holdT || 0)) {
      b.go = false;
      b.low = b.nest ? Math.sin(g.time * 0.3 + p.id) > 0.2 : b.role === 'camper' || b.role === 'support';
      b.face = b.nest ? b.nest.face + Math.sin(g.time * 0.45 + p.id) * 0.7 : s.yaw + Math.sin(g.time * 0.8 + p.id) * 0.05;
      return;
    }
    if (!b.goal) (b.nest = null), this.choose(p, L);
    this.toGoal(p);
  },
  // on the way down: each to a chest of its own, where the squad said it would come down
  falls2(p) {
    const g = this.g, b = p.bot, s = p.state;
    b.foe = 0;
    b.sees = false;
    // (with a person among them: to what lies round where that one is coming down, looked at again and again till they are nearly there)
    const lead = this.squad(p.team).find((m) => !m.bot && m.alive && !m.spectateId), L = lead?.state;
    if (L && (!b.aimAt || (g.time > (b.aimT || 0) && s.y - g.world.heightAt(s.x, s.z) > 50))) {
      b.aimT = g.time + 1.3;
      const at = { x: L.x + L.vx * 1.5, z: L.z + L.vz * 1.5 }, k = this.squad(p.team).filter((m) => m.bot).indexOf(p);
      const l = this.reach.filter((o) => !this.isOpen(o.c) && flat(o, at) < 80).sort((x, z) => flat(x, at) + (x.sky ? 0 : 25) - flat(z, at) - (z.sky ? 0 : 25));
      b.aimAt = l[k] || { x: at.x + Math.sin(k * 2.1) * 9, y: 0, z: at.z + Math.cos(k * 2.1) * 9 };
      b.goal = b.aimAt.c ? this.goalOf(b.aimAt) : null;
    }
    if (!b.aimAt) {
      const q = this.squads[p.team], late = g.time - this.born > 20;
      if (!late && (q.lzOf !== this.born || !q.lz)) (this.landing(q), (q.lzOf = this.born));
      const theirs = new Set([...g.players.values()].map((m) => m.bot?.aimAt).filter(Boolean));
      const zone = g.world.zoneById[q.lz], all = late ? this.reach.filter((o) => flat(o, s) < 45) : this.reach.filter((o) => o.zone === q.lz || (zone && flat(o, zone) < zone.flat + 25));
      const shut = all.filter((o) => !this.isOpen(o.c) && !theirs.has(o)), under = shut.filter((o) => o.sky), l = under.length > 2 ? under : shut;
      // (round about where the first of them is going)
      const mate = this.squad(p.team).find((m) => m !== p && m.bot?.aimAt?.c)?.bot.aimAt;
      if (mate) l.sort((a, c) => flat(a, mate) - flat(c, mate));
      b.aimAt = l[Math.floor(g.rng() * Math.min(l.length, mate ? 5 : l.length))] || { x: s.x + (g.rng() - 0.5) * 20, y: 0, z: s.z + (g.rng() - 0.5) * 20 };
      if (b.aimAt.c) b.goal = this.goalOf(b.aimAt);
    }
    b.go = b.run = true;
    [b.tx, b.ty, b.tz] = [b.aimAt.x, b.aimAt.y, b.aimAt.z];
  },
  // hit down: toward whoever of theirs is nearest
  crawl(p) {
    const g = this.g, b = p.bot, s = p.state;
    b.foe = 0;
    b.sees = b.low = b.run = false;
    b.goal = b.last = b.hide = null;
    let best = null, bd = 30;
    for (const q of this.up(p.team)) if (flat(q.state, s) < bd && Math.abs(q.state.y - s.y) < 2) (bd = flat(q.state, s)), (best = q);
    b.go = !!best && bd > 3 && !p.revivedBy;
    if (best) [b.tx, b.ty, b.tz] = [best.state.x, best.state.y, best.state.z];
    void g;
  },
  // One of theirs is down. The nearest bot goes to them and gets them up; the others stand round, looking outward
  aids(p, foe) {
    const g = this.g, b = p.bot, s = p.state;
    let best = null, bd = 90;
    for (const q of this.squad(p.team)) {
      if (q === p || !q.alive || !q.downed || !q.state.onGround) continue;
      const d = flat(q.state, s) + Math.abs(q.state.y - s.y) * 3;
      if (d < bd) (bd = d), (best = q);
    }
    if (!best) return false;
    const m = best.state, d = flat(m, s);
    const other = best.revivedBy && best.revivedBy !== p.id ? g.players.get(best.revivedBy) : this.up(p.team, p).find((q) => q.bot && !q.hold && flat(q.state, m) + Math.abs(q.state.y - m.y) * 3 < bd - 0.8 && !(q.bot.foe && q.bot.sees));
    if (other) {
      // (cover: a few metres off on a side of its own, its back to them)
      if (foe && b.sees) return false;
      const k = this.squad(p.team).indexOf(p), a = k * 1.9 + best.id, x = m.x + Math.sin(a) * 4, z = m.z + Math.cos(a) * 4, at = g.nav.isBlocked(x, z) ? m : { x, z };
      if (d > 6 || Math.hypot(at.x - s.x, at.z - s.z) > 1.4) {
        b.go = b.run = true;
        [b.tx, b.ty, b.tz] = [at.x, m.y, at.z];
      } else {
        b.go = false;
        b.low = true;
        b.face = Math.atan2(-(s.x - m.x), -(s.z - m.z)) + Math.sin(g.time * 0.9 + p.id) * 0.5;
      }
      b.hide = null;
      return true;
    }
    // (whoever shot them, if they are in plain sight: that one first, while there is time)
    if (foe && b.sees && flat(foe.state, s) < 40 && best.bleed > 7) return false;
    b.hide = null;
    if (d < 1.75 && Math.abs(m.y - s.y) < 1.3) {
      b.go = false;
      b.low = true;
      b.foe = 0;
      b.sees = false;
      b.face = Math.atan2(-(m.x - s.x), -(m.z - s.z));
      if (!p.hold) g.endUse(p), g.holdBegin(p, best.id);
      return !!p.hold || !(foe && b.sees);
    }
    b.go = b.run = true;
    [b.tx, b.ty, b.tz] = [m.x, m.y, m.z];
    return true;
  },
  goalOf(spot, more = {}) {
    return { x: spot.x, y: spot.y, z: spot.z, spot, till: this.g.time + 45, ...more };
  },
  // it has got there: the chest is opened, the gun picked up, the body gone through
  arrives(p, G) {
    const g = this.g, b = p.bot, s = p.state, near = flat(G, s) < 2.6 && Math.abs(G.y - s.y) < 1.8;
    b.goal = null;
    b.holdT = 0;
    b.nest = null;
    if (!near) return;
    if (G.nest) return void ((b.nest = G.nest), (b.holdT = g.time + 14 + g.rng() * 22));
    if (G.spot && !this.isOpen(G.spot.c)) {
      this.unlock(p, G.spot.c.i);
      b.holdT = g.time + 0.75; // (a look at what it is)
      b.mine = { x: G.x, y: G.y, z: G.z, t: g.time };
    } else if (G.e && !G.e.removed) {
      if (G.e.body) {
        p.body = G.e.id;
        this.strip(p, TAKE_ALL);
        const l = G.e.body?.things || [], k = l.findIndex((t) => this.better(p, t));
        if (k >= 0 && !G.e.removed) this.strip(p, k);
        p.body = 0;
        b.holdT = g.time + 0.9;
      } else this.grab(p, G.e);
    } else if (G.shop && this.squads[p.team].cash >= PRICE) this.deal2(p, BUY.DROP);
    else if (G.drop) this.interact(p, 0);
    else b.holdT = g.rng() < 0.4 ? g.time + 1 + g.rng() * 4 : 0;
  },
  // is that gun worth having instead of what is in that hand?
  better(p, t) {
    if (!isFirearm(t.item)) return false;
    const slot = WEAPONS[t.item].slot, has = p.state.weapons[slot];
    return slot === SLOT_PRIMARY && (!has || (t.tier || 0) > (p.tier?.[slot] || 0));
  },
  // somewhere inside where the gas will stop, that can be walked to; the squad to the same place
  refuge(p) {
    const g = this.g, { to, n } = this.ring, s = p.state, q = this.squads[p.team];
    if (!q.safe || q.safeN !== n || q.safeOf !== this.born) {
      let best = null, bv = -1e9;
      for (let k = 0; k < 24; k++) {
        const a = g.rng() * 6.283, d = Math.sqrt(g.rng()) * to.r * 0.78, x = to.x + Math.sin(a) * d, z = to.z + Math.cos(a) * d, c = this.isle.cell(x, z, 3);
        if (c < 0) continue;
        const v = -Math.hypot(x - s.x, z - s.z) * 0.6 + g.rng() * 30;
        if (v > bv) [bv, best] = [v, { x: this.isle.at[c * 2], z: this.isle.at[c * 2 + 1] }];
      }
      q.safe = best || { x: to.x, z: to.z };
      q.safeN = n;
      q.safeOf = this.born;
    }
    const a = g.rng() * 6.283, r = 1 + g.rng() * 6, x = q.safe.x + Math.sin(a) * r, z = q.safe.z + Math.cos(a) * r, at = g.nav.isBlocked(x, z) ? q.safe : { x, z };
    return { x: at.x, z: at.z, y: g.world.heightAt(at.x, at.z), gas: true, n, with: true, till: g.time + 90 };
  },
  // what next, with nobody to shoot at. L: who leads (itself, it may be)
  choose(p, L) {
    const g = this.g, b = p.bot, s = p.state, q = this.squads[p.team], { to } = this.ring, lead = L && L !== p ? L : null, base = lead ? lead.state : s;
    const inside = (o) => Math.hypot(o.x - to.x, o.z - to.z) < Math.max(20, to.r * 0.9) || this.ring.n === 0;
    const wanted = new Set();
    for (const o of g.players.values()) if (o !== p && o.team === p.team && o.bot?.goal) wanted.add(o.bot.goal.spot || o.bot.goal.e || o.bot.goal.nest);
    for (const o of this.up(p.team, p)) if (o.bot?.nest) wanted.add(o.bot.nest);
    const unarmed = !s.weapons[SLOT_PRIMARY], round = unarmed ? 75 : lead ? (lead.bot ? ROUND : ROUND * 0.6) : 110;
    // the gun that has just come out of a chest, or that somebody has let fall; what a body has on it
    let best = null, bv = lead ? 24 : 34;
    for (const e of this.guns) {
      if (e.removed || e.left === p.id || wanted.has(e) || !this.better(p, e)) continue;
      const d = flat(e, s) + Math.abs(e.y - s.y) * 5;
      if (d < bv && (!e.fresh || e.fresh < g.time)) (bv = d), (best = e);
    }
    for (const e of this.packs) {
      if (e.removed || wanted.has(e) || (e.seen ||= new Set()).has(p.team)) continue;
      const d = flat(e, s) + Math.abs(e.y - s.y) * 5 + 4;
      if (d < bv && inside(e)) (bv = d), (best = e);
    }
    if (best) {
      if (best.body) best.seen.add(p.team);
      return void (b.goal = { x: best.x, y: best.y, z: best.z, e: best, till: g.time + 14 });
    }
    // the squad's own crate, once it is down
    const crate = this.drops.find((o) => o.squad === p.team && !o.used.has(p.id) && flat(o, s) < 70 && Math.abs(o.y - s.y) < 4);
    if (crate && g.time > crate.t - 2) return void (b.goal = { x: crate.x, y: crate.y, z: crate.z, drop: crate, till: g.time + 20 });
    // a chest: near whoever leads; the leader's own choice takes the squad with it
    // (with nothing in their hands: the nearest there is, wherever the others are)
    let spot = null, sv = Infinity;
    for (const far of unarmed ? [round, 220] : [round]) {
      for (const o of this.reach) {
        if (flat(o, unarmed ? s : base) > far || wanted.has(o) || this.isOpen(o.c) || !inside(o)) continue;
        const d = flat(o, s) + Math.abs(o.y - s.y) * 4 + (b.skip === o ? 200 : 0);
        if (d < sv) (sv = d), (spot = o);
      }
      if (spot) break;
    }
    if (spot && (unarmed || !lead || lead.bot || g.rng() < 0.75)) return void ((b.goal = this.goalOf(spot, { till: g.time + 12 + sv * 0.7 })), (b.skip = spot));
    // (the squad has what it came for: up into a house, each at a window of it, and whoever comes by is shot at from there)
    const den = lead?.bot ? lead.bot.nest || lead.bot.goal?.nest : null;
    if (!unarmed && (den || (!lead && g.rng() < 0.55 && !(q.denT > g.time)))) {
      const l = this.nests.filter((o) => !wanted.has(o) && (den ? o.T === den.T : flat(o, s) < 150 && inside(o)));
      if (l.length) {
        q.denT = g.time + 70;
        const o = l.sort((x, z) => (den ? Math.abs(x.y - den.y) - Math.abs(z.y - den.y) : 0) || flat(x, s) - flat(z, s))[Math.floor(g.rng() * Math.min(l.length, den ? 9 : 24))];
        return void (b.goal = { x: o.x, y: o.y, z: o.z, nest: o, with: true, till: g.time + 45 });
      }
    }
    if (lead) {
      // round them: a place of its own, on the side it is on
      const d = flat(lead.state, s), k = this.squad(p.team).indexOf(p), a = Math.atan2(lead.state.vx, lead.state.vz) + Math.PI + (k - 1.5) * 0.9 + (g.rng() - 0.5) * 0.7, r = 3 + g.rng() * 5;
      if (d > 11 || g.rng() < 0.4) {
        const x = lead.state.x + Math.sin(a) * r, z = lead.state.z + Math.cos(a) * r, ok = !g.nav.isBlocked(x, z);
        b.goal = { x: ok ? x : lead.state.x, y: lead.state.y, z: ok ? z : lead.state.z, with: true, till: g.time + (d > 60 ? 6 : 3.5) };
      } else b.holdT = g.time + 0.8 + g.rng() * 1.6;
      return;
    }
    // with the money for it, a crate of their own guns
    if (q.cash >= PRICE && !(q.shopT > g.time)) {
      const st = g.world.stations.filter((o) => !g.world.mine.under(o.x, o.y + 0.3, o.z) && flat(o, s) < 90 && inside(o)).sort((x, z) => flat(x, s) - flat(z, s))[0];
      if (st) return void ((q.shopT = g.time + 60), (b.goal = { x: st.x - Math.sin(st.ry) * 1.6, y: st.y, z: st.z - Math.cos(st.ry) * 1.6, shop: true, till: g.time + 40 }));
    }
    // a look round: a spot a good way off, and everybody after it
    const l = this.reach.filter((o) => inside(o) && flat(o, s) < 260 && flat(o, s) > 25), o = l[Math.floor(g.rng() * l.length)];
    b.goal = o ? { x: o.x, y: o.y, z: o.z, till: g.time + 60 } : { ...this.refuge(p), gas: false, till: g.time + 30 };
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
      const n = this.isle.next(s.x, s.z, gx, gz, 7, b.wp || {});
      if (n === false) b.wpT = 0; // (its turn for a new way has not come: on as it was)
      else b.wp = n;
    }
    return b.wp ? unit(b.wp.x - s.x, b.wp.z - s.z) : undefined;
  },
  // (a mate worth going to is found by think; nothing to fetch here)
  seek() {
    return false;
  },
};
