// What Lockdown's players find (laid onto Lockdown, server/lockdown.js). Nothing lies about when a match begins: it is in the chests (world.chests),
// and what a chest has is only made up as somebody opens it - how good a find (shared/lockdown.js TIERS), a gun of that kind, rounds for it, a thing or
// two besides, thrown out in front of it. The dead leave what they had on them in a pack where they fell, to be looked through and taken from.
import { ITEM, WEAPONS, AMMO_ITEMS, SOUND, isFirearm } from '../shared/defs.js';
import { SLOT_PRIMARY, SLOT_PISTOL, SLOT_MELEE } from '../shared/constants.js';
import { S2C, Writer } from '../shared/protocol.js';
import { LOCK, TIERS, CHESTS, TAKE_ALL, gunWire } from '../shared/lockdown.js';
import { GUNS, SIDEARMS, CAMOS } from '../shared/pvp.js';
import { FIT } from '../shared/defs/mods.js';
import { PART_SLOTS, PARTS, goesOn, packParts, unpackParts, magOf } from '../shared/attach.js';
import { CHEST } from '../shared/pelican/chests.js';
import { addItem, countItem } from './inventory.js';

// how likely each gun is in a common, a rare, an epic and a legendary find
const FINDS = [
  [ITEM.AK47, 10, 9, 8, 8], [ITEM.M4A1, 10, 9, 8, 8], [ITEM.MP5, 11, 8, 6, 5], [ITEM.SHOTGUN, 8, 5, 3, 2], [ITEM.DB_SHOTGUN, 6, 4, 2, 1], [ITEM.HUNTING_RIFLE, 4, 6, 5, 4],
  [ITEM.CROSSBOW, 2, 4, 4, 3], [ITEM.AA12, 0, 4, 6, 6], [ITEM.SAK21, 1, 6, 8, 9], [ITEM.HONEY_BADGER, 1, 5, 7, 8], [ITEM.H6, 0, 4, 6, 7], [ITEM.REVOLVER, 5, 2, 1, 0], [ITEM.DEAGLE, 2, 4, 4, 4], [ITEM.G34, 5, 3, 2, 1],
];
const COATS = [[0], [1, 2, 3, 4, 10, 11], [5, 9, 12, 13, 15, 16], [6, 7, 8, 14, 17]]; // pvp.js CAMOS, by how good it is
// what else there may be: [what, how likely, how many of it at the least and the most, how many more for each step better]
const MORE = [[ITEM.PLATE, 28, 1, 2, 0.7], [ITEM.CASH, 24, 200, 800, 450], [ITEM.GRENADE, 12, 1, 1, 0.4], [ITEM.HP_SHOT, 11, 1, 1, 0.35], [ITEM.SP_SHOT, 8, 1, 1, 0.35], [ITEM.AMMO_556, 7, 30, 60, 15], [ITEM.AMMO_762, 6, 30, 60, 15], [ITEM.AMMO_SHELLS, 4, 8, 14, 4]];
const LIES = 220; // s what came out of a chest lies there
const PACK_S = 170; // s a body keeps what it had
const KEPT = [ITEM.GRENADE, ITEM.HP_SHOT, ITEM.SP_SHOT, ITEM.CLAYMORE, ITEM.BETTY].filter(Boolean);
const POP = 0.55; // s till what has just come out of a chest is picked up by walking over it: it is still in the air

export const lockLoot = {
  roll(list, k) {
    const total = list.reduce((n, o) => n + o[k], 0);
    let r = this.g.rng() * total;
    for (const o of list) if ((r -= o[k]) < 0) return o;
    return list[0];
  },
  // a gun of that kind, with as many things on it as such a one has
  gunFind(tier) {
    const g = this.g, item = this.roll(FINDS, tier + 1)[0], on = {};
    const places = PART_SLOTS.filter((slot) => PARTS[slot].some((_, k) => k && goesOn(item, slot, k))).sort(() => g.rng() - 0.5);
    for (const slot of places.slice(0, TIERS[tier].parts)) {
      const l = PARTS[slot].map((_, k) => k).filter((k) => k && goesOn(item, slot, k));
      on[slot] = l[Math.floor(g.rng() * l.length)];
    }
    const parts = packParts({ optic: 0, muzzle: 0, grip: 0, mag: 0, ...on }), l = COATS[tier];
    return { item, count: 1, parts, tier, camo: l[Math.floor(g.rng() * l.length)], round: tier === 3 || (tier === 2 && g.rng() < 0.5) ? 1 + Math.floor(g.rng() * 4) : 0, mag: magOf(WEAPONS[item], parts) };
  },
  find(tier) {
    const g = this.g, out = [], more = (n) => {
      for (let k = 0; k < n; k++) {
        const [item, , a, b, up] = this.roll(MORE.filter((o) => !out.some((t) => t.item === o[0])), 1);
        const c = a + g.rng() * (b - a + (item === ITEM.CASH ? 0 : 0.999)) + up * tier;
        out.push({ item, count: item === ITEM.CASH ? Math.round(c / 50) * 50 : Math.floor(c) });
      }
    };
    if (g.rng() < 0.9 || tier > 1) {
      const gun = this.gunFind(tier), w = WEAPONS[gun.item];
      out.push(gun, { item: AMMO_ITEMS[w.ammo], count: Math.max(6, Math.round(w.mag * TIERS[tier].mags)) });
      more(tier > 1 ? 2 : 1);
    } else more(3);
    return out;
  },
  // onto the ground. t: { item, count } and, of a gun, what it is like
  lay(t, x, y, z, life = LIES) {
    const e = this.g.spawnItem(t.item, t.count, x, y, z, { life, mag: t.mag || 0, drop: true });
    if (e && isFirearm(t.item)) this.mark(e, t);
    return e;
  },
  mark(e, t) {
    Object.assign(e, { parts: t.parts || 0, tier: t.tier || 0, camo: t.camo || 0, round: t.round || 0 });
    e.wire = gunWire(e.parts, e.tier, e.camo);
    if (this.guns.length > 500) this.guns = this.guns.filter((o) => !o.removed);
    this.guns.push(e);
  },

  // ---------------------------------------------------------------- the chests
  isOpen(c) {
    return !!(this.unlocked[c.i >> 3] & (1 << (c.i & 7)));
  },
  // [E] at one
  unlock(p, i) {
    const g = this.g, s = p.state, c = g.world.chests[i];
    if (!c || !p.alive || p.downed || this.over || this.isOpen(c) || s.drive || s.pass || Math.hypot(c.x - s.x, c.z - s.z) > CHEST.reach + 0.7 || Math.abs(c.y - s.y) > 1.7) return false;
    this.unlocked[i >> 3] |= 1 << (i & 7);
    this.shut--;
    const tier = this.roll(TIERS.map((t, k) => [k, t.odds]), 1)[0], things = this.find(tier), fx = -Math.sin(c.ry), fz = -Math.cos(c.ry);
    things.forEach((t, k) => {
      // (side by side before it; what would lie in a wall, or over an edge, closer in)
      const side = (k - (things.length - 1) / 2) * 0.52;
      let at = null;
      for (const far of [1.05, 0.8, 0.62]) {
        const x = c.x + fx * far - fz * side, z = c.z + fz * far + fx * side, y = g.dropRest(x, c.y, z);
        if (y !== null && Math.abs(y - c.y) < 0.6) {
          at = [x, y + 0.02, z];
          break;
        }
      }
      const e = this.lay(t, ...(at || [c.x + fx * 0.7, c.y + 0.02, c.z + fz * 0.7]));
      if (e) e.fresh = g.time + POP;
    });
    const w = new Writer(8);
    w.u8(S2C.CHESTS), w.u8(CHESTS.ONE), w.u16(i), w.u8(tier), w.u16(p.id);
    g.broadcast(w.bytes());
    g.sound(tier > 1 ? SOUND.CRAFT : SOUND.PICKUP, c.x, c.y + 0.5, c.z, 20);
    if (!p.bot) p.found = (p.found || 0) + 1;
    return true;
  },
  tellChests(to = null) {
    const n = this.g.world.chests.length, w = new Writer(8 + this.unlocked.length);
    w.u8(S2C.CHESTS), w.u8(CHESTS.ALL), w.u16(n);
    for (const b of this.unlocked) w.u8(b);
    to ? to.session?.conn?.send(w.bytes()) : this.g.broadcast(w.bytes());
  },

  // ---------------------------------------------------------------- what somebody carries, as a thing
  gunOf(p, slot) {
    const s = p.state;
    return { item: s.weapons[slot], count: 1, mag: s.mags[slot], parts: (s.parts >> (slot * 8)) & 255, tier: p.tier?.[slot] || 0, camo: Math.max(0, CAMOS.findIndex((o) => o.item && o.item === p.paint?.[slot])), round: (slot ? p.round2 : p.round) || 0 };
  },
  plain(slot, item) {
    return slot === SLOT_PISTOL && item === SIDEARMS[0].gun;
  },
  // what is in that hand goes on the ground
  toss(p, slot, any = false) {
    const s = p.state, item = s.weapons[slot];
    if (!item) return;
    if (any || !this.plain(slot, item) || p.tier?.[slot]) {
      const t = this.gunOf(p, slot), e = this.g.dropItem(item, 1, s.x, s.y + 0.3, s.z, { spread: 0.9, mag: t.mag, life: LIES });
      if (e) this.mark(e, t), (e.left = p.id), (e.fresh = this.g.time + 2.5);
    }
    s.weapons[slot] = 0;
  },
  // the gun in their hands let go of (ACT.DROP_WEAPON): it lies where they stand, as it was, and the other one comes up, or their fists
  discard(p, slot) {
    const s = p.state;
    if (slot > SLOT_PISTOL || !s.weapons[slot] || !p.alive || p.downed || p.useItem || s.drive || s.pass || this.over) return;
    this.toss(p, slot, true);
    const other = slot ? SLOT_PRIMARY : SLOT_PISTOL;
    s.mags[slot] = 0;
    s.parts &= ~(255 << (slot * 8));
    s.fit &= ~(3 << (slot * 2));
    if (p.tier) p.tier[slot] = 0;
    p.paint[slot] = 0;
    s.slot = s.weapons[other] ? other : SLOT_MELEE;
    s.reloadT = 0;
    s.switchT = 0.35;
    p.styleDirty = p.selfSync = true;
    if (!p.bot) this.rack(p);
    this.g.sound(SOUND.PICKUP, s.x, s.y + 0.6, s.z, 14);
  },
  // a gun into the hands, with all that is on it
  wield(p, slot, t) {
    const s = p.state, w = WEAPONS[t.item], sh = slot * 8, bit = 1 << slot, on = unpackParts(t.parts || 0), key = slot ? 'round2' : 'round';
    s.weapons[slot] = t.item;
    s.mags[slot] = Math.min(t.mag || w.mag, magOf(w, t.parts || 0));
    s.parts = (s.parts & ~(255 << sh)) | ((t.parts || 0) << sh);
    s.fit = (s.fit & ~(3 << (slot * 2))) | (on.optic ? FIT.DOT << (slot * 2) : 0);
    p.silenced = (p.silenced & ~bit) | (on.muzzle === 1 ? bit : 0);
    p.paint[slot] = CAMOS[t.camo]?.item || 0;
    (p.tier ||= [0, 0])[slot] = t.tier || 0;
    if ((p[key] || 0) !== (t.round || 0)) (p[key] = t.round || 0), (this.dirty = true);
    p.klass = Math.max(0, GUNS.findIndex((o) => o.gun === s.weapons[0]));
    s.slot = slot;
    s.reloadT = 0;
    s.switchT = 0.35;
    p.styleDirty = p.selfSync = true;
    if (!p.bot) this.rack(p);
  },
  // -> how many of it they have taken: a gun for the one in that hand, which goes on the ground; the rest as far as there is room for it
  take(p, t) {
    const g = this.g, s = p.state, item = t.item, w = WEAPONS[item];
    let took = t.count;
    if (w && isFirearm(item)) {
      const slot = w.slot;
      if (slot > SLOT_PISTOL) return 0;
      if (s.weapons[slot] === item && (t.tier || 0) <= (p.tier?.[slot] || 0)) s.ammo[w.ammo] += w.mag; // (no better than theirs: the rounds out of it)
      else {
        this.toss(p, slot);
        this.wield(p, slot, t);
        if (s.ammo[w.ammo] < w.mag) s.ammo[w.ammo] = w.mag;
      }
    } else if (item === ITEM.CASH) this.squads[p.team].cash += t.count;
    else if (item === ITEM.PLATE) {
      took = Math.min(t.count, LOCK.PLATES - p.plates);
      p.plates += took;
    } else if (AMMO_ITEMS.includes(item)) {
      const a = AMMO_ITEMS.indexOf(item);
      took = Math.min(t.count, 300 - s.ammo[a]);
      if (took > 0) s.ammo[a] += took;
    } else {
      const room = (item === ITEM.GRENADE ? 4 : 3) - countItem(p.inv, item);
      if (room <= 0) return 0;
      const n = Math.min(room, t.count);
      took = n - addItem(p.inv, item, n, 8);
      p.invDirty = true;
      g.syncThrow(p);
    }
    if (took <= 0) return 0;
    if (!p.bot) g.pickupEvent(p, item, took);
    p.selfSync = true;
    return took;
  },
  // off the ground -> whether anything was taken
  grab(p, e) {
    if (e.removed || e.body) return false;
    const n = this.take(p, e);
    if (!n) return false;
    if (n < e.count) e.count -= n;
    else this.g.removeItemEnt(e);
    return true;
  },
  // walked over: everything but a gun, which is looked at and taken ([E]) - or is no better than the one they have, and is rounds for it
  sweep() {
    const g = this.g;
    for (const p of g.players.values()) {
      if (!p.alive || p.downed || !p.state.onGround || p.spectateId || p.state.drive || p.state.pass) continue;
      const s = p.state;
      for (let i = g.items.length - 1; i >= 0; i--) {
        const e = g.items[i], dx = e.x - s.x;
        if (dx > 1.4 || dx < -1.4 || e.body) continue;
        const dz = e.z - s.z;
        if (dx * dx + dz * dz > 1.9 || Math.abs(e.y - s.y) > 1.4 || (e.fresh > g.time && (!e.left || e.left === p.id))) continue;
        const w = isFirearm(e.item) ? WEAPONS[e.item] : null;
        if (!w || (w.slot <= SLOT_PISTOL && s.weapons[w.slot] === e.item && (e.tier || 0) <= (p.tier?.[w.slot] || 0))) this.grab(p, e);
      }
    }
  },

  // ---------------------------------------------------------------- the dead
  // (before anything of theirs is taken from them: game/harm.js killPlayer)
  leaves(p) {
    const s = p.state, l = [];
    for (const slot of [SLOT_PRIMARY, SLOT_PISTOL]) if (s.weapons[slot] && (!this.plain(slot, s.weapons[slot]) || p.tier?.[slot])) l.push(this.gunOf(p, slot));
    if (p.plates > 0) l.push({ item: ITEM.PLATE, count: p.plates });
    for (const item of KEPT) {
      const n = countItem(p.inv, item);
      if (n > 0) l.push({ item, count: n });
    }
    s.ammo.forEach((n, i) => n > 0 && l.push({ item: AMMO_ITEMS[i], count: Math.min(n, 150) }));
    p.left = l;
  },
  // a pack where they fell, with all of it in it
  packDown(p, things) {
    const g = this.g, s = p.state, l = things.filter((t) => t.count > 0).slice(0, 14);
    if (!l.length) return null;
    const e = g.dropItem(ITEM.BACKPACK, 1, s.x, s.y + 0.3, s.z, { spread: 0.55, life: PACK_S });
    if (!e) return null;
    e.body = { who: p.id, things: l };
    e.wire = p.id;
    this.packs.push(e);
    return e;
  },
  // [E] at it: what is in there, on their screen, till they are done or gone from it
  lookThrough(p, e) {
    p.body = e.id;
    this.tellBody(p);
    this.g.sound(SOUND.SEARCH, e.x, e.y + 0.3, e.z, 10);
  },
  bodyOf(p) {
    const e = p.body ? this.g.ents[p.body] : null, s = p.state;
    return e && e.body && !e.removed && p.alive && !p.downed && Math.hypot(e.x - s.x, e.z - s.z) < LOCK.SEARCH + 0.6 && Math.abs(e.y - s.y) < 2 ? e : null;
  },
  tellBody(p) {
    const e = this.bodyOf(p), w = new Writer(80);
    if (!e) p.body = 0;
    w.u8(S2C.BODY);
    w.u16(e ? e.id : 0);
    w.u16(e ? e.body.who : 0);
    w.u8(e ? e.body.things.length : 0);
    for (const t of e ? e.body.things : []) {
      w.u8(t.item);
      w.u16(isFirearm(t.item) ? gunWire(t.parts || 0, t.tier || 0, t.camo || 0) : Math.min(65535, t.count));
    }
    p.session?.conn?.send(w.bytes());
  },
  // which: that thing; TAKE_ALL: all there is room for, and a gun only for an empty hand
  strip(p, which) {
    const g = this.g, e = this.bodyOf(p);
    if (!e || which === 254) return void ((p.body = 0), this.tellBody(p));
    const all = which === TAKE_ALL, l = e.body.things;
    for (const t of all ? [...l] : [l[which]]) {
      if (!t || (all && isFirearm(t.item) && p.state.weapons[WEAPONS[t.item].slot])) continue;
      const n = this.take(p, t);
      if (!n) continue;
      if (n < t.count) t.count -= n;
      else l.splice(l.indexOf(t), 1);
    }
    if (!l.length) g.removeItemEnt(e);
    for (const q of g.players.values()) if (q.body === e.id && !q.bot) this.tellBody(q);
  },
  // (whoever has walked away from one, or whose body has gone)
  looks() {
    for (const p of this.g.players.values()) if (p.body && !p.bot && !this.bodyOf(p)) (p.body = 0), this.tellBody(p);
    if (this.packs.length > 60 || this.g.tick % 100 === 0) this.packs = this.packs.filter((e) => !e.removed);
  },
};
