// The matches people play against each other (map 5: shared/arena.js, shared/deathmatch.js). Team deathmatch: two teams of six, a
// kill is a point for yours. Free-for-all: everybody against everybody. Bots are in every place no one has taken, the dead are back in
// three seconds, and the first to the mode's kills - or whoever is ahead when the clock runs out - has it. Then a short break, and
// the next match on the other map.
// It is a game of its own beside the campaign and takes nothing from it: no dead walk here, nothing is found, built or kept, the
// campaign's perks do nothing, and the backpack a survivor keeps (packs.js) stays where it was. What it earns is a level of its own (shared/pvp.js).
import { hotZone, inHot, HOT } from '../shared/hotzone.js';
import { BotChat } from './botchat.js';
import { STYLES } from './bothands.js';
import { ACHIEVEMENTS } from '../shared/achievements.js';
import { ITEM, WEAPONS, isFirearm, FIT, AMMO_ITEMS, SOUND, KILLER } from '../shared/defs.js';
import { PHASE, SLOT_PRIMARY, SLOT_PISTOL, SLOT_MELEE, PLAYER_MAX_HP } from '../shared/constants.js';
import { isMatchAct } from '../shared/acts.js';
import { S2C, ACT, Writer } from '../shared/protocol.js';
import { AT, HOLD_MAX } from '../shared/comeback.js';
import { TDM, TEAMS, CAMO_OF, MODE } from '../shared/deathmatch.js';
import { LIGHTS, GUNS, SIDEARMS, CAMOS, PERKS, CARDS, PICS, PVP_XP, WHY, MULTI_S, ASSIST_S, multiXp, allowed, pvpInfo, dashesOf, playedXp, MELEES, EVERYTHING, SLOTS, EXTRAS, extraIn, MEDIC } from '../shared/pvp.js';
import { hides, listens } from './botsense.js';
import { Replay, WORTH } from './replay.js';
import { raycastWorld } from '../shared/collision.js';
import { PvpRecord } from './pvprecord.js';
import { Tagged } from './tagged.js';
import { roundOf, biteOf, loadedIn } from '../shared/rounds.js';
import { magOf, unpackParts, packParts, goesOn, PARTS, PART_SLOTS } from '../shared/attach.js';
import { medics, isMedic } from './medic.js';
import { randomSeed } from './game/run.js';
import { eyeHeight, DRAW_TIME } from '../shared/playersim.js';
import { createInventory } from './inventory.js';

// what may be done here with the hands: everything else belongs to the campaign
const MAY = new Set([ACT.ARM, ACT.USE_ITEM, ACT.SELECT_THROWABLE, ACT.FLASHLIGHT, ACT.PING, ACT.HOLD_END]);

// which vest a bot of each kind wears (none: 0), and how much each stops before it is in rags
const VEST_OF = { sniper: 0, camper: 0, flanker: ITEM.JACKET, rusher: ITEM.JACKET, support: ITEM.RIOT };
const VEST_LASTS = { [ITEM.JACKET]: 30, [ITEM.KEVLAR]: 50, [ITEM.RIOT]: 75 };

// the guns each kind of player goes for (indexes into GUNS)
const GUNS_OF = { assault: [0, 1, 2, 8, 9], support: [0, 1, 7, 8], rusher: [2, 3, 4, 7, 9], flanker: [1, 2, 6, 9], sniper: [5, 10], camper: [0, 3, 6, 8, 10] };
const HAND = ['assault', 'support', 'rusher', 'flanker', 'assault', 'support', 'camper', 'assault'];
const AT_ONCE = 2; // bots that shoot straight at the same person
const BURN_STEP = 0.5; // s between two bites of a red tip's fire

const HOLD = 1.3; // s after the last kill before its replay goes out: the end of it is in it
const LOOK_AT_IT = 11; // s of the board, after them

// the achievements somebody has, which open what a level does not (shared/pvp.js isOpen)
// (all: an admin has asked for all of it, /unlock)
const ALL = new Set(ACHIEVEMENTS.map((a) => a.id));
const EVERY = { ids: ALL, own: { has: () => true } };
const doneOf = (p) => (p.allOpen && p.admin ? EVERY : { ids: (p.account ? p.achDone : p.achPaid) || null, own: p.own });
// (a bot carries whatever it was dealt: deal)
const kitFor = (p) => (p.bot ? allowed(p.wish, EVERYTHING, EVERY) : allowed(p.wish, pvpInfo(p.pvp).level, doneOf(p)));

const STAGE_MAX = 40; // s

const _look = { t: -1, col: null, terrain: false };

export class Deathmatch {
  constructor(game, mode = MODE.TDM) {
    this.g = game;
    this.mode = mode;
    this.rules = TDM; // (Conquest has its own: conquest.js)
    this.ffa = mode === MODE.FFA; // (then everybody's team is 0, and means nothing: enemies)
    this.score = [0, 0];
    this.over = 0; // s of the break left (0: a match is on)
    this.won = -1; // the team that won, or in a free-for-all who did (their id); -1: nobody
    this.dirty = true;
    this.replay = new Replay(game); // (what the match's end is shown from)
    this.record = new PvpRecord(this);
    this.tags = new Tagged(this); // (who wears an ankle monitor)
    this.chat = new BotChat(this); // (what the bots write)
  }
  // the next match's world
  nextSeed() {
    const { seed, fixedSeed } = this.g;
    return fixedSeed ? seed ^ 1 : ((randomSeed() & ~1) | (~seed & 1)) >>> 0;
  }
  static on(game) {
    return isMatchAct(game.act);
  }
  may(act) {
    return MAY.has(act);
  }

  begin() {
    this.g.breaches?.tell();
    this.score = [0, 0];
    this.over = 0;
    this.record.clear();
    this.won = -1;
    this.dirty = true;
    for (const p of this.g.players.values()) if (p.bot?.role) this.deal(p);
    this.g.timeLeft = this.rules.TIME;
    this.g.globalDirty = true;
  }

  side(t, people = false) {
    let n = 0;
    for (const p of this.g.players.values()) if (p.team === t && !(people && p.bot)) n++;
    return n;
  }
  // the team with fewer people on it; for a bot, the one with fewer of anybody
  // (given: it has been told which)
  enlist(p, given = false) {
    const n = [this.side(0, !p.bot), this.side(1, !p.bot)];
    if (!given) p.team = !this.ffa && n[1] < n[0] ? 1 : 0;
    if (p.bot) this.cast(p);
    else p.wish = p.wish || null; // (what they asked for: pick)
    p.tdm = { deaths: 0, guard: 0 };
    this.dirty = true;
  }
  // what kind of player a bot is from now on, and the gun that goes with it (bothands.js STYLES)
  cast(p) {
    // (every side is dealt the same hand)
    const have = {};
    for (const q of this.g.players.values()) if (q !== p && q.bot && q.team === p.team) have[q.bot.role] = (have[q.bot.role] || 0) + 1;
    this.casts(p, HAND.find((r) => (have[r] = (have[r] || 0) - 1) < 0) || HAND[Math.floor(this.g.rng() * HAND.length)]);
  }
  casts(p, role) {
    p.bot.role = role;
    this.deal(p);
  }
  // what a bot carries: a gun that suits how it plays, and the rest by chance - camo, what is on it, sidearm, what it swings. What the fewest others
  // have comes first, so that no two on the field look alike
  deal(p) {
    const g = this.g, role = p.bot.role, any = (l) => l[Math.floor(g.rng() * l.length)], all = (l, from = 0) => l.map((_, k) => k).slice(from);
    const others = [...g.players.values()].filter((q) => q !== p && q.bot && q.wish);
    const rare = (key, l) => {
      const n = l.map((k) => others.filter((q) => q.wish[key] === k).length), least = Math.min(...n);
      return any(l.filter((_, i) => n[i] === least));
    };
    const parts = (o) => packParts(Object.fromEntries(PART_SLOTS.map((slot) => {
      const l = PARTS[slot].map((_, k) => k).filter((k) => k && goesOn(o.gun, slot, k));
      return [slot, l.length && g.rng() < 0.75 ? any(l) : 0];
    })));
    const gun = rare('gun', GUNS_OF[role] || GUNS_OF.assault), side = rare('side', all(SIDEARMS));
    p.wish = {
      gun, side, melee: rare('melee', all(MELEES)), camo: rare('camo', all(CAMOS, 1)), camo2: rare('camo2', all(CAMOS, 1)), round: any([0, 0, 0, 1, 2]), round2: any([0, 0, 0, 1, 2]),
      parts: parts(GUNS[gun]), parts2: parts(SIDEARMS[side]), light: any(all(LIGHTS)), perk: role === 'support' || (role === 'assault' && g.rng() < 0.35) ? 1 : 0,
    };
  }
  // who somebody may look out of the eyes of: their own side, up and playing (alone: anybody)
  mates(p) {
    return [...this.g.players.values()].filter((q) => q !== p && q.alive && !q.spectateId && q.team !== undefined && (this.ffa || q.team === p.team));
  }
  // out of the fight to look on, and back into it (commands.js lookOn)
  leave(p) {
    if (p.tdm) p.tdm.staged = 0;
    this.dirty = true;
  }
  back(p) {
    p.alive = false;
    p.respawnT = 0.05;
    this.dirty = true;
  }
  enemies(p, q) {
    return p !== q && !p.spectateId && !q.spectateId && p.team !== undefined && q.team !== undefined && (this.ffa || p.team !== q.team);
  }
  safe(p) {
    return this.over > 0 || !!p.spectateId || (p.tdm && (this.g.time < p.tdm.guard || p.tdm.staged));
  }

  // a body, kitted out, at its own end - or away from it when the other team is standing there
  spawn(p) {
    const g = this.g;
    if (p.team === undefined) this.enlist(p);
    const s = p.state;
    p.maxHp = p.hp = PLAYER_MAX_HP;
    p.armor = p.armorMax = p.armorItem = p.backpackItem = 0;
    // a vest to start with: a person's is Kevlar; a bot's by how it plays - the ones up front the heaviest, whoever lies in wait none
    const vest = p.bot ? VEST_OF[p.bot.role] ?? ITEM.KEVLAR : ITEM.KEVLAR;
    if (vest) [p.armorItem, p.armor, p.armorMax] = [vest, VEST_LASTS[vest], VEST_LASTS[vest]];
    p.inv = createInventory();
    p.inv[0] = { item: ITEM.GRENADE, count: 2 };
    // (now and then one comes back with something else)
    if (p.bot && p.tdm.deaths && g.rng() < 0.25) this.deal(p);
    this.equip(p);
    p.tdm.guard = g.time + TDM.GUARD;
    p.tdm.bornT = g.time;
    p.tdm.hurtBy?.clear();
    if (p.bot) Object.assign(p.bot, { foe: 0, sees: false, fireT: 0, seenT: 0, trId: 0, nades: 2, mines: { camper: 2, sniper: 1, support: 1 }[p.bot.role] || 0, peek: null, hide: null, out: null, shore: null, last: null, via: null, post: null, wk: null, flatT: 0 });
    p.tdm.fellT = undefined;
    p.lit = null;
    const at = p.tdm.at || this.place(p); // (at: shocked back up, where they lay)
    const loose = p.tdm.at ? 0 : 0.8;
    s.x = at.x + (g.rng() - 0.5) * loose;
    s.z = at.z + (g.rng() - 0.5) * loose;
    s.y = at.y ?? g.world.arena.level;
    s.yaw = at.yaw;
    p.selfSync = p.invDirty = p.styleDirty = true;
    g.fillHistory(p);
    g.syncThrow(p);
  }
  // what is in their hands: what they asked for, as far as their level goes
  equip(p) {
    const s = p.state;
    const kit = (p.kit = kitFor(p));
    const c = GUNS[kit.gun];
    const side = SIDEARMS[kit.side].gun;
    p.klass = kit.gun;
    if (p.round !== kit.round || p.round2 !== kit.round2) this.dirty = true;
    p.round = kit.round;
    p.round2 = kit.round2;
    const extras = SLOTS.map((_, i) => EXTRAS[extraIn(kit.extra, i)] || EXTRAS[0]);
    this.pockets(p, extras);
    const more = extras.reduce((n, o) => n * (o.ammo || 1), PERKS[kit.perk].ammo || 1);
    s.weapons = [c.gun, side, MELEES[kit.melee].gun, 0, 0];
    s.parts = kit.parts | (kit.parts2 << 8);
    s.mags = [magOf(WEAPONS[c.gun], kit.parts), magOf(WEAPONS[side], kit.parts2)];
    s.ammo = AMMO_ITEMS.map(() => 0);
    for (const w of [c.gun, side, ...kit.arms.filter(Boolean).map((q) => q.o.gun)]) s.ammo[WEAPONS[w].ammo] += Math.round(Math.max(15, WEAPONS[w].mag * 5) * more);
    const on = [unpackParts(kit.parts), unpackParts(kit.parts2)];
    s.fit = (on[0].optic ? FIT.DOT : 0) | (on[1].optic ? FIT.DOT << 2 : 0);
    s.slot = p.bot ? SLOT_PRIMARY : SLOT_MELEE; // (a person comes in with their fists up, and draws from there)
    p.silenced = (on[0].muzzle === 1 ? 1 : 0) | (on[1].muzzle === 1 ? 2 : 0);
    p.lens = LIGHTS[kit.light].lens;
    p.lampPaint = CAMOS[kit.lcamo].item;
    const own = CAMOS[kit.camo].item, team = CAMO_OF[this.ffa ? 1 : p.team];
    p.paint = [own || (c.plain ? 0 : team), CAMOS[kit.camo2].item || team];
    // the weapons in the places that are bought, as they hang there; the two in the hands' slots have their own places empty (arm)
    const hung = kit.arms.map((q) => q && { item: q.o.gun, mag: magOf(WEAPONS[q.o.gun], q.parts), parts: q.parts, round: q.round, paint: CAMOS[q.camo].item || (q.o.plain ? 0 : team) });
    p.rack = [null, null, null, null, null, ...hung];
    p.home = [0, 1]; // (which place the weapon in the gun's slot, and the one in the sidearm's, are from)
    if (!p.bot) {
      const w = new Writer(8);
      w.u8(S2C.RACK);
      for (const item of [c.gun, side, ...hung.map((q) => q?.item)]) w.u8(item || 0);
      p.session?.conn?.send(w.bytes());
    }
    p.selfSync = p.invDirty = p.styleDirty = true;
  }
  // the weapon that is at home in this place into the hands (ACT.ARM): what was in that slot goes back to its own place as it is, rounds and all
  arm(p, place) {
    const s = p.state;
    if (!p.alive || !p.rack || s.zombie) return;
    let slot = p.home.indexOf(place);
    if (slot < 0) {
      const w = p.rack[place];
      if (!w) return;
      slot = WEAPONS[w.item].slot;
      const sh = slot * 8, bit = 1 << slot, fit = slot * 2, key = slot ? 'round2' : 'round';
      p.rack[p.home[slot]] = { item: s.weapons[slot], mag: s.mags[slot], parts: (s.parts >> sh) & 255, round: p[key], paint: p.paint[slot] };
      p.rack[place] = null;
      p.home[slot] = place;
      const on = unpackParts(w.parts);
      s.weapons[slot] = w.item;
      s.mags[slot] = w.mag;
      s.parts = (s.parts & ~(255 << sh)) | (w.parts << sh);
      s.fit = (s.fit & ~(FIT.DOT << fit)) | (on.optic ? FIT.DOT << fit : 0);
      p.silenced = (p.silenced & ~bit) | (on.muzzle === 1 ? bit : 0);
      p.paint[slot] = w.paint;
      if (p[key] !== w.round) (p[key] = w.round), (this.dirty = true);
      p.styleDirty = true;
    } else if (s.slot === slot) return;
    if (p.useItem) this.g.endUse(p);
    s.slot = slot;
    s.switchT = DRAW_TIME;
    s.reloadT = 0;
    s.recoil = 0;
    p.selfSync = true;
  }
  // what is in the places somebody has bought (shared/pvp.js EXTRAS), over the two grenades everybody has. Made anew, for a kit may be changed
  // before anything is done with it
  pockets(p, extras) {
    if (p.bot) return void (p.bot.shots = isMedic(p) ? MEDIC.SHOTS : 0);
    p.inv = createInventory();
    p.inv[0] = { item: ITEM.GRENADE, count: 2 };
    extras.filter((o) => o.n).forEach((o, i) => (p.inv[i + 1] = { item: o.item, count: o.n }));
    if (isMedic(p)) p.inv[p.inv.findIndex((q) => !q)] = { item: ITEM.HP_SHOT, count: MEDIC.SHOTS };
    const vest = extras.find((o) => o.vest)?.item || ITEM.KEVLAR;
    if (p.armor >= p.armorMax) [p.armorItem, p.armor, p.armorMax] = [vest, VEST_LASTS[vest], VEST_LASTS[vest]];
    this.g.syncThrow(p);
  }
  // their record has been read: the level it makes may open what they asked for as they came in
  ready(p) {
    this.dirty = true;
    this.fresh(p);
  }
  // just in, and nothing done with it yet: they may still change their mind
  // (first: the first they ask for as they come in, however long their map took to load)
  fresh(p, first = false) {
    if (p.alive && p.tdm && (first || this.g.time - (p.tdm.bornT ?? -99) < 6) && !((p.tdm.shotT ?? -99) >= p.tdm.bornT)) this.equip(p);
  }
  // everywhere that can be walked to from either end, a point every few strides: { x, y, z, yaw (the longest way to look), shut: how closed in it is, 0..1 }
  ground() {
    const g = this.g, { spawns, level } = g.world.arena, STEP = 3, out = [], seen = new Set(), todo = [spawns[0][3], spawns[1][3]].map((s) => [s.x, s.z]);
    const key = (x, z) => `${Math.round(x / STEP)},${Math.round(z / STEP)}`;
    while (todo.length && out.length < 1200) {
      const [x, z] = todo.pop();
      if (seen.has(key(x, z))) continue;
      seen.add(key(x, z));
      const y = g.world.floorAt(x, z, level + 1);
      if (Math.abs(y - level) < 0.6) {
        let shut = 0, far = 0, yaw = 0;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          raycastWorld(g.world, x, y + 1.4, z, -Math.sin(a), 0, -Math.cos(a), 40, _look);
          const d = _look.t < 0 ? 40 : _look.t;
          if (d < 9) shut += 1 / 12;
          if (d > far) [far, yaw] = [d, a];
        }
        out.push({ x, y, z, yaw, shut });
      }
      for (const [a, b] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) if (!seen.has(key(x + a, z + b)) && !g.nav.isBlocked(x + a, z + b) && g.nav.segClear(x, z, x + a, z + b)) todo.push([x + a, z + b]);
    }
    return out;
  }
  // where to come back in: out of everybody's sight, and of where they will be able to see from in a stride or two; far from them; not where somebody
  // has just been killed, nor where the last ones came in. A side's own end first, but any corner of its own half rather than one that is watched
  place(p) {
    const g = this.g, { spawns, level } = g.world.arena, t = g.time;
    const mid = (l) => l.reduce((a, q) => [a[0] + q.x / l.length, a[1] + q.z / l.length], [0, 0]);
    const [ox, oz] = mid(spawns[p.team ? 1 : 0]), [fx, fz] = mid(spawns[p.team ? 0 : 1]);
    const open = (this.backs ||= this.ground());
    const own = this.ffa ? open : open.filter((q) => Math.hypot(q.x - ox, q.z - oz) < Math.hypot(q.x - fx, q.z - fz) * 0.8);
    const foes = [...g.players.values()].filter((q) => q !== p && q.alive && this.enemies(p, q)), mates = [...g.players.values()].filter((q) => q !== p && q.alive && !this.enemies(p, q));
    this.falls = (this.falls || []).filter((f) => t - f.t < 12);
    this.used = (this.used || []).filter((f) => t - f.t < 8);
    const sees = (q, x, z, y) => g.bots.clear(q.state.x, q.state.y + 1.6, q.state.z, x, y + 1.2, z);
    const all = [];
    const first = (at, bonus) => {
      let v = bonus + g.rng() * 3, near = 60;
      for (const q of foes) near = Math.min(near, Math.hypot(q.state.x - at.x, q.state.z - at.z));
      v += Math.min(near, 40) * 0.7;
      for (const q of mates) if (Math.hypot(q.state.x - at.x, q.state.z - at.z) < 1.6) v -= 8;
      for (const f of this.falls) if (Math.hypot(f.x - at.x, f.z - at.z) < 12) v -= 3;
      for (const f of this.used) if (Math.hypot(f.x - at.x, f.z - at.z) < 3) v -= this.ffa ? 8 : 2;
      all.push({ at, v });
    };
    for (const [end, list] of spawns.entries()) if (this.ffa || end === p.team) for (const at of list) first(at, this.ffa ? 0 : 14);
    for (const at of own) first(at, at.shut * (this.ffa ? 12 : 7));
    // (the looking is dear: only at the best of them, and no more once one is good)
    all.sort((l, r) => r.v - l.v);
    let best = all[0];
    let bv = -Infinity;
    for (const c of all) {
      if (c.v <= bv) break;
      const { x, z } = c.at, y = c.at.y ?? level;
      for (const q of foes) {
        const dx = q.state.x - x, dz = q.state.z - z, d = Math.hypot(dx, dz) || 1;
        if (d > 65) continue;
        if (sees(q, x, z, y)) c.v -= d < 40 ? 40 : 24;
        // (a stride or two to either side of them)
        else if (d < 45) for (const k of [-3.5, 3.5]) if (g.bots.clear(q.state.x - (dz / d) * k, q.state.y + 1.6, q.state.z + (dx / d) * k, x, y + 1.2, z)) c.v -= 7;
      }
      if (c.v > bv) [bv, best] = [c.v, c];
    }
    this.used.push({ x: best.at.x, z: best.at.z, t });
    return best.at;
  }

  // q has been hurt by the player with this id: an assist, if one of theirs finishes it
  hurt(q, id) {
    if (q.tdm && id !== q.id) (q.tdm.hurtBy ||= new Map()).set(id, this.g.time);
  }
  assists(q, by) {
    const list = q.tdm.hurtBy;
    if (!list) return;
    for (const [id, t] of list) {
      const p = this.g.players.get(id);
      if (!p?.tdm || p === by || this.g.time - t > ASSIST_S || !this.enemies(q, p)) continue;
      p.tdm.assists = (p.tdm.assists || 0) + 1;
      this.reward(p, PVP_XP.ASSIST, WHY.ASSIST);
    }
    list.clear();
  }
  // a round of p's has struck q, who is still up: what else it does (shared/rounds.js)
  struck(q, p, weapon) {
    const r = roundOf(loadedIn(p, weapon)), b = biteOf(weapon);
    if (r.burn) q.lit = { by: p.id, weapon, till: this.g.time + b.s, next: Math.min(q.lit?.next ?? 1e9, this.g.time + BURN_STEP), dps: b.dps };
    if (r.wind) {
      const s = q.state;
      s.stamina = Math.max(0, s.stamina - b.wind);
      s.sprinting = 0;
      if (!s.stamina) s.exhausted = 1;
      q.selfSync = true;
    }
  }
  // an admin who never runs dry: topped up well before the magazine is out, so that nothing they see of it jumps
  refill(p) {
    const s = p.state;
    for (const slot of [SLOT_PRIMARY, SLOT_PISTOL]) {
      const w = WEAPONS[s.weapons[slot]];
      if (!w) continue;
      const full = magOf(w, (s.parts >> (slot * 8)) & 255);
      s.ammo[w.ammo] = Math.max(s.ammo[w.ammo], w.mag * 5);
      if (s.mags[slot] <= Math.max(w.mag > 2 ? 1 : 0, w.mag * 0.3)) {
        s.mags[slot] = full;
        p.selfSync = true;
      }
    }
  }
  // whoever is partly on fire: it takes from them until it is out, whatever they wear
  burn(p) {
    const f = p.lit, t = this.g.time;
    if (!f) return;
    if (!p.alive || t >= f.till + 0.01) return void (p.lit = null);
    if (t < f.next) return;
    f.next += BURN_STEP;
    this.g.damagePlayer(p, f.dps * BURN_STEP, { kind: KILLER.PLAYER, id: f.by, weapon: f.weapon, fire: true, x: p.state.x, z: p.state.z });
  }

  stages() {
    for (const p of this.g.players.values()) if (p.tdm?.staged && this.g.time > p.tdm.staged) this.unstage(p);
  }
  // p is dead. by: whoever did it, if anybody
  died(p, by, head = false, weapon = 0) {
    if (!p.tdm) return;
    p.tdm.deaths++;
    p.tdm.multi = 0;
    p.respawnT = this.rules.RESPAWN;
    p.tdm.fellT = this.g.time;
    p.tdm.holdT = 0;
    if (p.bot) p.bot.heal = 0;
    (this.falls ||= []).push({ x: p.state.x, z: p.state.z, t: this.g.time });
    this.fell(p);
    if (this.over) return;
    this.dirty = true;
    this.record.fell(p, by);
    if (!by || !this.enemies(p, by)) return void this.chat.fell(p, by, false);
    this.assists(p, by);
    this.spotting?.fell(p.id, by);
    this.replay.kill(by, p, weapon, head);
    const k = by.tdm;
    k.multi = this.g.time - (k.killT ?? -99) < MULTI_S ? (k.multi || 0) + 1 : 1;
    k.killT = this.g.time;
    this.reward(by, PVP_XP.KILL + (head ? PVP_XP.HEAD : 0), head ? WHY.HEAD : WHY.KILL);
    if (k.multi > 1) this.reward(by, multiXp(k.multi), WHY.MULTI);
    this.record.kill(by, p, weapon, head, k.multi);
    if (isFirearm(weapon)) this.tags.shot(by, head);
    this.lastKill = by;
    this.chat.fell(p, by, head);
    this.tally(by);
    this.lastKill = null;
  }
  // XP for something done in the match: a person's record gets it; everybody's, a bot's too, counts towards who the MVP is
  reward(p, n, why) {
    if (p.tdm) p.tdm.pts = (p.tdm.pts || 0) + n;
    this.earn(p, n, why);
  }
  // onto their record: a bot's is kept as well (botranks.js)
  earn(p, n, why) {
    if (!p.bot) return this.g.creditPvp(p, n, why);
    const at = () => pvpInfo(p.pvp).level * 10 + dashesOf(p.pvp), was = at();
    p.pvp += n;
    p.bot.earned = (p.bot.earned || 0) + n;
    if (at() !== was) this.dirty = true;
  }
  // who has done most: the most XP earned in it, and of two the same whoever died less
  mvp() {
    let best = null;
    for (const p of this.g.players.values()) if (p.tdm?.pts > 0 && (!best || p.tdm.pts > best.tdm.pts || (p.tdm.pts === best.tdm.pts && p.tdm.deaths < best.tdm.deaths))) best = p;
    return best;
  }
  fell() {} // (somebody is dead, whoever did it: Conquest counts those)
  seek() {
    return false;
  } // (a bot with something to fetch: killconfirmed.js)
  get hot() {
    return this.mode === MODE.TDM && !this.over ? hotZone(this.g.world, this.g.seed, this.g.timeLeft) : null;
  }
  tally(by) {
    if (this.ffa) {
      this.score[0] = Math.max(this.score[0], by.kills); // (the leader's)
      if (by.kills >= TDM.FFA_KILLS) this.end(by.id);
      return;
    }
    // (made from inside the hot zone: it counts for two)
    const hot = inHot(this.hot, by.state.x, by.state.z);
    if (hot) this.reward(by, PVP_XP.HOT, WHY.HOT);
    this.score[by.team] = Math.min(TDM.KILLS, this.score[by.team] + (hot ? HOT.POINTS : 1));
    if (this.score[by.team] >= TDM.KILLS) this.end(by.team);
  }
  end(t) {
    this.chat.over();
    this.won = t;
    this.record.end(t, this.lastKill);
    const by = [...this.g.players.values()].filter((p) => p.tdm?.pts > 0).sort((a, b) => b.tdm.pts - a.tdm.pts);
    for (const p of this.g.players.values()) {
      // (whoever only just came in has not played it)
      if (!(p.kills + p.tdm?.deaths > 2)) continue;
      this.earn(p, PVP_XP.MATCH, WHY.MATCH);
      if ((this.ffa ? p.id : p.team) === t) this.earn(p, PVP_XP.WIN, WHY.WIN);
      const played = playedXp({ place: by.indexOf(p), kills: p.kills, deaths: p.tdm.deaths, assists: p.tdm.assists, revives: p.tdm.revives, takes: p.tdm.takes });
      if (played) this.earn(p, played, WHY.PLAYED);
    }
    this.over = TDM.BREAK;
    this.showT = HOLD;
    this.dirty = true;
    this.g.sound(SOUND.DAWN, 0, 0, 0, 0);
    this.g.log(`match: ${t < 0 ? 'a draw' : this.ffa ? this.g.players.get(t)?.name : TEAMS[t]?.name ?? `squad ${t + 1}`} ${this.score.join('-')}`);
  }

  update(dt) {
    const g = this.g;
    if (g.phase !== PHASE.DAY) return;
    this.stages();
    this.tags.update();
    this.chat.update();
    if (this.over > 0) {
      this.over -= dt;
      if (this.showT > 0) {
        this.replay.record();
        if ((this.showT -= dt) <= 0) {
          const best = this.mvp();
          if (best) this.earn(best, PVP_XP.MVP, WHY.MVP);
          g.bots.bank();
          const s = this.replay.send(best);
          if (s > 0) this.over = s + LOOK_AT_IT;
        }
      }
      if (this.over <= 0) {
        for (const p of g.players.values()) p.tdm = { deaths: 0, guard: 0 };
        this.replay.clear();
        this.backs = null;
        g.startGame(); // (on the other map: nextSeed. It begins this, and everybody is back on their feet)
        return;
      }
    } else {
      this.replay.record();
      const was = Math.ceil(g.timeLeft);
      g.timeLeft -= dt;
      if (Math.ceil(g.timeLeft) !== was && was % 5 === 0) g.globalDirty = true;
      if (g.timeLeft <= 0) {
        g.timeLeft = 0;
        this.end(this.leader());
      }
    }
    for (const p of g.players.values()) {
      if (p.team === undefined) this.enlist(p);
      this.burn(p);
      if (p.endless && p.alive) this.refill(p);
    }
    this.mend(dt);
    this.level();
    if (this.dirty) this.tell();
  }
  // whoever has not been hurt for a while
  mend(dt) {
    const t = this.g.time;
    for (const p of this.g.players.values()) if (p.alive && p.hp < p.maxHp && t - p.lastDamageT > TDM.REGEN_AFTER) p.hp = Math.min(p.maxHp, p.hp + TDM.REGEN * dt);
  }
  // who is ahead: the team, or whoever has the most kills; -1 when that is nobody
  leader() {
    if (!this.ffa) return this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
    const top = [...this.g.players.values()].sort((a, b) => b.kills - a.kills);
    return top.length && top[0].kills > (top[1]?.kills ?? 0) ? top[0].id : -1;
  }
  // people changing the count: one crosses over when a team is two up on the other (the last to come, once they are dead)
  level() {
    if (this.ffa) return;
    const n = [this.side(0, true), this.side(1, true)];
    if (Math.abs(n[0] - n[1]) < 2) return;
    const from = n[0] > n[1] ? 0 : 1;
    const p = [...this.g.players.values()].reverse().find((q) => !q.bot && q.team === from && !q.alive);
    if (p) {
      p.team = 1 - from;
      this.dirty = true;
    }
  }
  // how many bots each team is short of its six
  want() {
    // (one that is always on, with nobody in it yet: a place left on either side, as in any room one looks at)
    const gap = this.g.standing && !this.g.humanSeats() ? 1 : 0;
    if (this.ffa) return [Math.max(0, TDM.FFA_SIDE - gap - this.side(0, true)), 0];
    return [0, 1].map((t) => Math.max(0, this.rules.SIDE - gap - this.side(t, true)));
  }

  // watching the kill cam again (ACT.SPAWN_AT with AT.HOLD), and done with it. True: that is what it was
  watches(p, at) {
    if (at !== AT.HOLD && at !== AT.GO) return false;
    if (!p.alive && p.tdm) p.tdm.holdT = at === AT.HOLD ? (p.tdm.fellT ?? 0) + HOLD_MAX : 0;
    else if (p.tdm) at === AT.HOLD ? this.stage(p) : this.unstage(p);
    return true;
  }
  // just come in, and still picking what to carry (client/ui/deploy.js): nothing hurts them and they stay where they are, STAGE_MAX s at the most
  stage(p) {
    if (p.tdm.staged || p.tdm.stagedOnce || (p.tdm.shotT ?? -99) >= (p.tdm.bornT ?? 0)) return;
    p.tdm.stagedOnce = true;
    p.tdm.staged = this.g.time + STAGE_MAX;
  }
  unstage(p) {
    if (!p.tdm.staged) return;
    p.tdm.staged = 0;
    p.tdm.bornT = this.g.time;
    p.tdm.guard = this.g.time + TDM.GUARD;
    this.equip(p);
  }
  // what of somebody's keys counts (game/input.js)
  shape(p, buttons) {
    if (p.spectateId) return 0;
    return p.tdm?.staged ? 0 : buttons;
  }
  holds(p) {
    return !p.alive && !this.over && (p.tdm?.holdT || 0) > this.g.time;
  }

  // what to come back with. (Just in: at once)
  pick(p, kit) {
    const first = !p.wish;
    p.wish = kit;
    if (!p.alive && p.tdm) p.klass = allowed(kit, pvpInfo(p.pvp).level, doneOf(p)).gun;
    this.fresh(p, first);
    this.tell(p);
  }

  // the score and who is on which side (S2C.MATCH), to everyone or to one
  tell(to = null) {
    const g = this.g;
    const list = [...g.players.values()].filter((p) => p.team !== undefined);
    const w = new Writer(20 + list.length * 16);
    w.u8(S2C.MATCH);
    w.u8(this.mode);
    w.u16(this.score[0]);
    w.u16(this.score[1]);
    w.u8(this.over > 0 ? 1 : 0);
    w.u16(this.won < 0 ? 65535 : this.won);
    w.u8(list.length);
    for (const p of list) {
      w.u16(p.id);
      w.u8((p.team & 1) | (p.klass << 1) | (p.tdm.hot ? 64 : 0) | (isMedic(p) ? 128 : 0));
      const at = { level: pvpInfo(p.pvp).level, dashes: dashesOf(p.pvp) };
      w.u8(at.level);
      w.u8(at.dashes);
      w.u16(Math.min(65535, p.tdm.deaths));
      for (const n of [p.tdm.assists, p.tdm.revives, p.tdm.takes]) w.u8(Math.min(255, n || 0));
      const has = allowed(p.bot ? { card: p.id % CARDS.length, pic: (p.id * 5) % PICS.length, border: Math.floor(at.level / 4) } : p.wish, p.bot ? Math.max(9, at.level) : at.level, p.bot ? null : doneOf(p));
      w.u8(has.card | ((p.round | 0) << 4));
      w.u8(has.pic | ((p.bot ? allowed({ border: has.border }, at.level).border : has.border) << 4));
      w.u8(p.round2 | 0);
      w.u8(this.tags.hours(p));
      if (this.mode === MODE.ISLE) w.u8(p.team);
    }
    if (to) {
      to.session.conn.send(w.bytes());
      return void this.g.breaches?.tell(to);
    }
    this.dirty = false;
    g.broadcast(w.bytes());
  }

  // ---------------------------------------------------------------- the bots (server/bots.js play moves their hands and feet)
  // Looks round and makes up its mind: the nearest enemy in sight, else where one was last, else a spot to go and look from
  think(p, bots) {
    const foe = this.hunt(p, bots);
    if (hides(this.g, p, foe)) return;
    this.dose(p, foe);
    this.roam(p);
  }
  hunt(p, bots) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    const eye = s.y + eyeHeight(s);
    let foe = null;
    const style = STYLES[b.role] || STYLES.assault, sight = style.sight * (this.far || 1);
    let fd = 0, fv = Infinity;
    const dark = !!g.world.towers && p.under;
    if (g.world.towers) {
      // (its own on down there, clamped to the gun; some go without, and are harder to see)
      p.torch = true;
      p.flashlight = p.under && p.battery > 5 && p.id % 3 !== 0;
    }
    if (!this.over) for (const q of this.about(s.x, s.z, sight)) {
      if (!q.alive || !this.enemies(p, q) || this.safe(q)) continue;
      const dx = q.state.x - s.x;
      const dz = q.state.z - s.z;
      const d = Math.hypot(dx, dz);
      if (d >= sight || this.passes?.(p, q, d)) continue;
      // (the nearest, by and large: rather whoever it is at already, has just hurt it, or is nearly done for)
      const v = d * (b.foe === q.id ? 0.7 : 1) * (p.lastSrc?.kind === KILLER.PLAYER && p.lastSrc.id === q.id && g.time - p.lastDamageT < 1.5 ? 0.6 : 1) * (q.hp < 40 ? 0.85 : 1);
      if (v * (this.crowded(p, q, d) ? 2.4 : 1) >= fv) continue;
      // (down in the dark one is seen by the light that is on them, or that they carry themselves)
      if (dark && q.under && !q.flashlight && d > (p.flashlight && (-Math.sin(s.yaw) * dx - Math.cos(s.yaw) * dz) / (d || 1) > 0.9 ? 30 : 9) && g.time - (q.tdm.shotT ?? -9) > 0.6) continue;
      // (it has no eyes in its back: past a few strides it sees what is ahead of it, or who is shooting)
      const ahead = (-Math.sin(s.yaw) * dx - Math.cos(s.yaw) * dz) / (d || 1);
      const known = b.foe === q.id;
      const loud = g.time - (q.tdm.shotT ?? -9) < 0.6;
      if (d > 5 && ahead < 0.35 && !(loud && d < 40) && !known) continue;
      // (far off, or low and still, they are not always noticed: a look at a time)
      if (!known && !loud && d > 14 && g.rng() < (d / sight) * (q.state.crouch ? 1.15 : 0.8) * (Math.hypot(q.state.vx, q.state.vz) > 3 ? 0.7 : 1)) continue;
      if (!bots.clear(s.x, eye, s.z, q.state.x, q.state.y + (q.state.crouch === 2 ? 0.35 : q.state.crouch ? 0.8 : 1.3), q.state.z)) continue;
      if (this.barrage?.hides(s.x, eye, s.z, q.state.x, q.state.y + 1.2, q.state.z)) continue;
      foe = q;
      fd = d;
      fv = v * (this.crowded(p, q, d) ? 2.4 : 1);
    }
    // (a moment to see them before the first shot)
    if (foe && b.foe !== foe.id) b.seenT = g.time + (b.foe || (b.last && g.time - b.last.t < 0.8) ? 0.45 : 1) * (b.react ?? 0.4) * (0.7 + g.rng() * 0.8) + fd * 0.0022;
    b.foe = foe ? foe.id : 0;
    b.wild = !!foe && this.crowded(p, foe, fd);
    b.sees = !!foe && g.time > (b.seenT || 0);
    b.pack = 0;
    b.face = b.swing = null;
    b.slot = 255;
    b.job = null;
    b.tu = false;
    b.run = !foe;
    if (foe) {
      b.last = { x: foe.state.x, y: foe.state.y, z: foe.state.z, t: g.time };
      b.go = false; // (how it moves while it shoots: bothands.js)
    } else if (g.time - p.lastDamageT < 0.4 && p.lastSrc?.kind === KILLER.PLAYER && !(b.last && g.time - b.last.t < 1)) {
      // hit by somebody it has not seen: round to where it came from
      b.last = { x: p.lastSrc.x ?? s.x, y: s.y, z: p.lastSrc.z ?? s.z, t: g.time };
    } else if (!this.over) listens(g, this, p);
    return foe;
  }
  // who there is to be seen from there: everybody (Lockdown knows who is anywhere near)
  about() {
    return this.g.players.values();
  }
  // A person is shot at in earnest by a few at a time, from any distance: the others there find somebody else, or fire past them
  crowded(p, q, d) {
    if (q.bot || d < 16) return false;
    let n = 0;
    for (const o of this.g.players.values()) if (o.bot && o !== p && o.alive && o.bot.foe === q.id && !o.bot.wild) n++;
    return n >= AT_ONCE;
  }
  roam(p) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    if (b.foe) return;
    // (some hold a spot a while before they move on, down behind it)
    b.low = b.role === 'camper' || b.role === 'support';
    if (b.last && g.time - b.last.t >= 5) b.last = null; // (long gone from there)
    if (b.holdT > g.time && !b.last) return void (b.go = false);
    if (this.seek(p)) return;
    if (b.via) {
      // (the long way round to somebody it knows of: out of the side)
      if (g.time > b.viaT || Math.hypot(b.via.x - s.x, b.via.z - s.z) < 2.4) b.via = null;
      else {
        b.go = true;
        b.tx = b.via.x;
        b.tz = b.via.z;
        b.ty = b.via.y ?? s.y;
        return;
      }
    }
    if (b.last && b.role !== 'camper') {
      b.go = true;
      b.tx = b.last.x;
      b.tz = b.last.z;
      b.ty = b.last.y ?? s.y;
      const d = Math.hypot(b.tx - s.x, b.tz - s.z);
      if (d < 2 && Math.abs(b.ty - s.y) < 2) b.last = null;
      else if (d > 9 && !b.last.seenBy && g.rng() < ({ flanker: 0.8, rusher: 0.3, assault: 0.3, support: 0.15 }[b.role] || 0) * (b.wits ?? 0.5)) {
        const ux = (b.tx - s.x) / d, uz = (b.tz - s.z) / d;
        let bv = 0.45;
        for (const q of g.world.arena.posts) {
          const l = Math.hypot(q.x - b.tx, q.z - b.tz), off = Math.abs((q.x - b.tx) * uz - (q.z - b.tz) * ux) / (l || 1);
          if (l > 4 && l < 16 && Math.hypot(q.x - s.x, q.z - s.z) < d * 1.3 && off * (0.7 + g.rng() * 0.3) > bv) [bv, b.via] = [off, q];
        }
        b.viaT = g.time + 6;
      }
      if (b.last) b.last.seenBy = true;
    } else if (!b.post || (Math.hypot(b.post.x - s.x, b.post.z - s.z) < 2.2 && Math.abs((b.post.y ?? s.y) - s.y) < 2) || g.time > b.postT) {
      // the next spot: rather toward the other end than back to its own, and not the one it came from
      const { posts, spawns } = g.world.arena, [own, far] = p.team ? [spawns[1][3], spawns[0][3]] : [spawns[0][3], spawns[1][3]], way = Math.hypot(far.x - own.x, far.z - own.z);
      let bv = -Infinity;
      let next = posts[0];
      const hot = this.hot;
      const taken = new Set([...g.players.values()].filter((q) => q !== p && q.bot && q.alive && (this.ffa || q.team === p.team)).map((q) => q.bot.post));
      for (const q of posts) {
        const d = Math.hypot(q.x - s.x, q.z - s.z);
        const v = (taken.has(q) ? -9 : 0) + g.rng() * 14 + (((q.x - own.x) * (far.x - own.x) + (q.z - own.z) * (far.z - own.z)) / (way * way) - 0.5) * 12 - Math.abs(d - 13) * 0.4 - (q === b.post ? 30 : 0) + (hot ? Math.max(0, 9 - Math.hypot(q.x - hot.x, q.z - hot.z) * 0.45) : 0); // (the hot zone draws them)
        if (v > bv) [bv, next] = [v, q];
      }
      if (b.post && b.low) b.holdT = g.time + 3 + g.rng() * (b.role === 'camper' ? 14 : 5);
      b.post = next;
      b.postT = (b.holdT > g.time ? b.holdT : g.time) + 12;
    }
    if (!b.last && b.post) {
      b.go = true;
      b.tx = b.post.x;
      b.tz = b.post.z;
      b.ty = b.post.y ?? s.y;
    }
  }
}
Object.assign(Deathmatch.prototype, medics);
