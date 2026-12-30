// Lockdown (act 11; the island: shared/pelican.js, the numbers: shared/lockdown.js): squads of four, a pistol each and whatever its chests have for
// them, gas that closes in on them, and the last squad on its feet has it. The match rules it does not name are deathmatch.js's; what is found and
// what the dead leave: lockloot.js; who is hit down, got up, and what the dead see: locklife.js; its bots: lockbots.js.
import { ITEM, WEAPONS, AMMO_ITEMS, SOUND, KILLER } from '../shared/defs.js';
import { SLOT_PRIMARY, SLOT_PISTOL, SLOT_MELEE, PLAYER_MAX_HP, WATER_LEVEL } from '../shared/constants.js';
import { S2C, ACT, ENT, Writer, qpos } from '../shared/protocol.js';
import { MODE, TDM } from '../shared/deathmatch.js';
import { LOCK, RINGS, RING0, LOCK_TIME, BUY, SHOP, JOB, JOBS, ISLEF } from '../shared/lockdown.js';
import { GUNS, SIDEARMS, WHY } from '../shared/pvp.js';
import { VSTATE, VEHICLES, VEH, vehicleGrid } from '../shared/vehicles.js';
import { Deathmatch } from './deathmatch.js';
import { TowerNav } from './towernav.js';
import { IsleNav } from './islenav.js';
import { lockBots } from './lockbots.js';
import { lockLoot } from './lockloot.js';
import { lockLife } from './locklife.js';
import { createInventory, addItem } from './inventory.js';

const TELL = 5; // ticks between two of what everybody is told (ringT)
const FALLS = 26; // s a crate takes to come down

export class Lockdown extends Deathmatch {
  constructor(game) {
    super(game, MODE.ISLE);
    this.rules = { ...TDM, SIDE: LOCK.SQUAD, TIME: LOCK_TIME, RESPAWN: LOCK.RESPAWN };
    this.squads = Array.from({ length: LOCK.SQUADS }, () => ({ cash: 0, job: null, uav: 0, out: false, place: 0 }));
    this.rides = [];
    this.drops = []; // { id, x, y, z, squad, till, t }: loadout crates
    this.cards = []; // { id, kind, x, y, z }: contracts lying about
    this.guns = []; // what lies on the ground, for the bots to know of
    this.packs = []; // what the dead had on them (lockloot.js)
    this.unlocked = new Uint8Array(0); // the chests, a bit each
    this.ring = { ...RING0, n: 0, t: 0, closing: false, from: { ...RING0 }, to: { ...RING0 } };
  }
  nextSeed() {
    return this.g.seed; // (one island: it is used again as it stands)
  }
  get hot() {
    return null;
  }
  may(act) {
    return act === ACT.ROPE || act === ACT.LIFT || act === ACT.HOLD_BEGIN || act === ACT.HOLD_END || super.may(act);
  }

  begin() {
    super.begin();
    const g = this.g, w = g.world;
    if (this.of !== w) {
      this.of = w;
      this.towers = w.towers.map((T) => new TowerNav(w, T));
      this.isle = new IsleNav(g.nav, w.front.area);
      this.survey();
    }
    for (const e of [...g.items]) g.removeItemEnt(e);
    this.squads.forEach((q) => Object.assign(q, { cash: LOCK.START, job: null, uav: 0, out: false, place: 0 }));
    this.drops = [];
    this.nextId = 1;
    this.born = g.time;
    this.left = LOCK.SQUADS;
    this.plan();
    this.stock();
    vehicleGrid(w);
    for (const e of [...g.vehicles.list]) this.take(e);
    this.rides = w.rides.map((at) => ({ at, e: null, t: 0 }));
    for (const r of this.rides) this.park(r);
    for (const p of g.players.values()) if (p.tdm) p.tdm.air = true;
    this.tellChests();
  }
  tell(to = null) {
    super.tell(to);
    if (to) this.tellChests(to);
  }
  // where the gas will leave them: each circle inside the one before it, its middle on the land
  plan() {
    const g = this.g, w = g.world;
    this.plans = [];
    let c = { ...RING0 };
    for (const [, , r] of RINGS) {
      let best = null;
      for (let k = 0; k < 40 && !best; k++) {
        const a = g.rng() * 6.283, d = Math.sqrt(g.rng()) * Math.max(0, c.r - r) * (c === RING0 ? 0.5 : 0.85), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d * (c === RING0 ? 0.25 : 1);
        if (w.heightAt(x, z) > WATER_LEVEL + 3) best = { x, z, r };
      }
      this.plans.push((c = best || { x: c.x, z: c.z, r }));
    }
    this.ring = { ...RING0, n: 0, t: RINGS[0][0], closing: false, from: { ...RING0 }, to: this.plans[0] };
  }
  // the chests shut again, the contracts laid out
  stock() {
    const g = this.g, n = g.world.chests.length;
    this.unlocked = new Uint8Array((n + 7) >> 3);
    this.shut = n;
    this.guns = [];
    this.packs = [];
    g.maxDrops = 900;
    this.cards = [];
    const spots = [...g.world.lootSpawns].filter((s) => !g.world.mine.under(s.x, s.y + 0.3, s.z)).sort(() => g.rng() - 0.5);
    for (const s of spots) {
      if (this.cards.length >= 24) break;
      if (this.cards.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < 70)) continue;
      this.cards.push({ id: this.nextId++, kind: this.cards.length % 3 === 2 ? JOB.RUN : JOB.BOUNTY, x: s.x + 0.9, y: g.onFloor(s.x, s.y, s.z), z: s.z - 0.5 });
    }
  }
  park(r) {
    const P = VEHICLES[r.at.vk];
    r.e = this.g.vehicles.make(r.at.vk, r.at.x, r.at.z, r.at.yaw, { state: VSTATE.OK, need: 0, fuel: P.tank, hp: P.hp, tint: r.at.vk === VEH.CAR ? 8 : P.fly ? 1 : 0 });
    if (r.e) Object.assign(r.e, { side: -1, pod: 0, podT: 0, stoodT: this.g.time });
    r.t = 0;
  }
  take(e) {
    this.g.vehicles.unpark(e);
    this.g.removeEntity(e);
  }
  sideOf(e) {
    for (const id of e.seats) if (id) return this.g.players.get(id)?.team ?? -1;
    return -1;
  }
  mayBoard(p, e) {
    return this.g.vehicles.empty(e) || this.sideOf(e) === p.team;
  }
  mayHurt(e, by) {
    if (this.over || (by && by.team === this.sideOf(e))) return false;
    if (by) [e.by, e.byT] = [by, this.g.time];
    return true;
  }
  blown(e) {
    const g = this.g, by = e.by && g.time - e.byT < 12 && g.players.get(e.by.id) === e.by ? e.by : null;
    const in_ = e.seats.map((id) => (id ? g.players.get(id) : null)).filter(Boolean);
    e.hp = 0;
    e.state = VSTATE.WRECK;
    e.lights = 0;
    const src = by ? { kind: KILLER.PLAYER, id: by.id, weapon: ITEM.RPG, x: e.x, z: e.z } : { kind: KILLER.WORLD, x: e.x, z: e.z };
    for (const p of in_) g.killPlayer(p, src);
    e.air = !!VEHICLES[e.vk].fly;
    g.vehicles.wire(e);
    g.combat.explode(e.x, e.y + 1, e.z, 5.5, { zombies: 110, kind: 0, owner: by, weapon: ITEM.RPG });
  }

  // ---------------------------------------------------------------- the squads
  // Somebody who comes in goes to the squad with people in it that still has room for one
  enlist(p, given = false) {
    if (!given) {
      const people = this.squads.map((q, t) => (q.out ? -1 : this.side(t, true)));
      let best = people.findIndex((n) => n > 0 && n < LOCK.SQUAD);
      if (best < 0) best = people.findIndex((n) => n === 0);
      p.team = Math.max(0, best);
    }
    super.enlist(p, true);
    p.tdm.air = true;
  }
  level() {}
  // (bots are only made up while everybody is on the way down: whoever is lost later is not made good)
  want() {
    const fresh = this.g.time - this.born < 14;
    return this.squads.map((q, t) => {
      const room = Math.max(0, LOCK.SQUAD - this.side(t, true));
      return fresh ? room : Math.min(room, this.side(t) - this.side(t, true));
    });
  }
  squad(t) {
    return [...this.g.players.values()].filter((p) => p.team === t);
  }
  get reborn() {
    return this.ring.n < LOCK.REBIRTHS;
  }
  // down and staying down, till one of theirs is up and it is still allowed
  holds(p) {
    return this.over > 0 || !this.reborn || this.squads[p.team]?.out || !this.up(p.team, p).length;
  }
  watches(p, at) {
    return at !== 255;
  }
  stage() {}

  // ---------------------------------------------------------------- coming down
  spawn(p) {
    super.spawn(p);
    p.bot && Object.assign(p.bot, { goal: null, aimAt: null, tunnel: null, foe: 0, last: null });
  }
  place(p) {
    const g = this.g, mates = this.up(p.team, p).filter((q) => q.state.onGround);
    const start = g.time - this.born < 14 || !mates.length;
    if (start) {
      // the way they come in: over the length of it, a squad beside a squad
      // (a squad of bots: over the place it has picked, near enough to come down on it)
      const q = this.squads[p.team], own = this.squad(p.team);
      if (own.every((o) => o.bot)) {
        if (q.lzOf !== this.born || !q.lz) (this.landing(q), (q.lzOf = this.born), (q.off = g.rng() * 6.283));
        const zn = g.world.zoneById[q.lz], a = q.off, d = 45 + (p.team % 4) * 12, i = own.indexOf(p);
        return { x: zn.x + Math.sin(a) * d + (i % 2) * 7, y: LOCK.HIGH + i * 4 + (p.team % 3) * 9, z: zn.z + Math.cos(a) * d + (i >> 1) * 7, yaw: g.rng() * 6.28 };
      }
      const k = p.team, line = this.line ||= g.rng() * 0.5 - 0.25, x = -420 + ((k * 5) % LOCK.SQUADS + 0.5) * (840 / LOCK.SQUADS), n = this.squad(p.team).indexOf(p);
      return { x: x + (n % 2) * 7, y: LOCK.HIGH + n * 4 + (k % 3) * 9, z: -30 + Math.sin(k * 2.1) * 90 + x * line * 0.2 + (n >> 1) * 7, yaw: g.rng() * 6.28 };
    }
    const m = mates.find((q) => !q.bot) || mates[Math.floor(g.rng() * mates.length)], a = g.rng() * 6.283, r = 20 + g.rng() * 25;
    let x = m.state.x + Math.sin(a) * r, z = m.state.z + Math.cos(a) * r;
    const off = Math.hypot(x - this.ring.x, z - this.ring.z);
    if (off > this.ring.r - 10) [x, z] = [this.ring.x + ((x - this.ring.x) / off) * Math.max(0, this.ring.r - 25), this.ring.z + ((z - this.ring.z) / off) * Math.max(0, this.ring.r - 25)];
    return { x, y: Math.max(m.state.y, g.world.heightAt(x, z)) + LOCK.REDROP, z, yaw: a };
  }
  // a pistol, a few rounds for it, one plate on: the rest is down there. crate: everything they picked in the lobby
  equip(p, crate = false) {
    const s = p.state, was = { weapons: [...s.weapons], mags: [...s.mags], ammo: [...s.ammo], inv: p.inv };
    super.equip(p);
    if (crate) {
      s.ammo = s.ammo.map((n, i) => Math.max(n, was.ammo[i] || 0));
      p.inv = was.inv;
      this.g.syncThrow(p);
      s.slot = SLOT_PRIMARY;
      p.tier = [2, 2]; // (their own guns: as good as an epic find)
      return;
    }
    p.tier = [0, 0];
    p.body = 0;
    const side = SIDEARMS[0].gun;
    s.weapons = [0, side, s.weapons[SLOT_MELEE], 0, 0];
    s.parts = 0;
    s.fit = 0;
    s.mags = [0, WEAPONS[side].mag];
    s.ammo = AMMO_ITEMS.map(() => 0);
    s.ammo[WEAPONS[side].ammo] = 48;
    s.slot = SLOT_PISTOL;
    p.silenced = 0;
    p.rack = [null, null, null, null, null, null, null, null];
    p.home = [0, 1];
    p.inv = createInventory();
    p.paint = [0, 0];
    p.round = p.round2 = 0;
    this.g.syncThrow(p);
    this.vest(p, LOCK.PLATE);
    p.plates = 1;
    // (back from the dead: with a light automatic, so that nobody is sent into a fight with a pistol)
    if (this.g.time - this.born > 20) {
      const gun = GUNS[2].gun, w = WEAPONS[gun];
      s.weapons[0] = gun;
      s.mags[0] = w.mag;
      s.ammo[w.ammo] += w.mag * 3;
      s.slot = SLOT_PRIMARY;
    }
    s.vy = -14;
    if (p.session?.conn && !p.bot) this.rack(p);
  }
  rack(p) {
    const w = new Writer(8);
    w.u8(S2C.RACK);
    w.u8(p.state.weapons[0]);
    w.u8(p.state.weapons[1]);
    for (let k = 0; k < 3; k++) w.u8(0);
    p.session.conn.send(w.bytes());
  }
  arm(p, place) {
    if (place < 2) super.arm(p, place);
  }
  fresh() {}
  vest(p, n) {
    p.armorItem = ITEM.KEVLAR;
    p.armorMax = LOCK.ARMOR;
    p.armor = Math.min(LOCK.ARMOR, n);
  }

  // ---------------------------------------------------------------- what is picked up, put on and bought
  // the hands of somebody at something (ACT.ISLE): SHOP's things at a station, BUY.PLATE anywhere
  deal2(p, what) {
    const g = this.g, s = p.state, q = this.squads[p.team];
    if (!p.alive || p.downed || this.over || p.useItem) return;
    if (what === BUY.PLATE) {
      if (p.plates > 0 && p.armor < LOCK.ARMOR && !(p.plateT > g.time)) {
        p.plateT = g.time + LOCK.PLATE_S;
        g.sound(SOUND.CRAFT, s.x, s.y + 1.2, s.z, 14);
      }
      return;
    }
    const o = SHOP.find((x) => x.id === what);
    if (!o || q.cash < o.price || !this.station(s)) return;
    if (what === BUY.ARMOR) {
      if (p.plates >= LOCK.PLATES) return;
      p.plates = LOCK.PLATES;
    } else if (what === BUY.HEAL) {
      if (addItem(p.inv, ITEM.HP_SHOT, 1, 8)) return;
      p.invDirty = true;
    } else if (what === BUY.STRIKE) {
      addItem(p.inv, ITEM.GRENADE, 3, 8);
      p.invDirty = true;
      g.syncThrow(p);
    } else if (what === BUY.AMMO) for (const slot of [0, 1]) {
      const w = WEAPONS[s.weapons[slot]];
      if (w) s.ammo[w.ammo] = Math.max(s.ammo[w.ammo], Math.max(20, w.mag * 6));
    } else if (what === BUY.UAV) q.uav = g.time + 25;
    else if (what === BUY.DROP) this.crate(p.team, s.x - Math.sin(s.yaw) * 7, s.z - Math.cos(s.yaw) * 7, s.y);
    q.cash -= o.price;
    p.selfSync = true;
    this.lastBuy = { id: p.id, what, t: g.time };
    g.sound(SOUND.PICKUP, s.x, s.y + 1, s.z, 16);
  }
  station(s) {
    return this.g.world.stations.find((k) => Math.hypot(k.x - s.x, k.z - s.z) < LOCK.REACH && Math.abs(k.y - s.y) < 2);
  }
  // y: about how high the floor is there (none: on the open ground, or what is laid on it)
  crate(team, x, z, y0 = this.g.world.heightAt(x, z) + 1.5) {
    const y = this.g.onFloor(x, y0 + 0.4, z);
    this.drops.push({ id: this.nextId++, x, y, z, squad: team, t: this.g.time + FALLS / 4, used: new Set() });
    if (this.drops.length > 24) this.drops.shift();
  }
  // [E]: a crate that is theirs or anybody's, a card, or a gun on the ground (id: the entity looked at)
  interact(p, id) {
    const g = this.g, s = p.state, near = (o, r = LOCK.REACH) => Math.hypot(o.x - s.x, o.z - s.z) < r && Math.abs((o.y ?? s.y) - s.y) < 2.4;
    if (!p.alive || p.downed || this.over) return;
    const e = id && g.ents[id];
    if (e && e.kind === ENT.ITEM) {
      if (near(e, 3.6)) e.body ? this.lookThrough(p, e) : this.grab(p, e);
      return;
    }
    const d = this.drops.find((o) => g.time > o.t && near(o) && !o.used.has(p.id));
    if (d) {
      d.used.add(p.id);
      this.toss(p, SLOT_PRIMARY);
      this.equip(p, true);
      this.vest(p, LOCK.ARMOR);
      p.styleDirty = p.selfSync = true;
      g.sound(SOUND.PICKUP, d.x, d.y + 0.6, d.z, 18);
      return;
    }
    const c = this.cards.find((o) => near(o)), q = this.squads[p.team];
    if (c && !q.job) this.sign(p, c);
  }
  // ---------------------------------------------------------------- the contracts
  sign(p, c) {
    const g = this.g, q = this.squads[p.team];
    this.cards.splice(this.cards.indexOf(c), 1);
    const job = { kind: c.kind, till: g.time + JOBS[c.kind].time, by: p.id };
    if (c.kind === JOB.BOUNTY) {
      const foes = [...g.players.values()].filter((o) => o.alive && o.team !== p.team && !o.spectateId);
      foes.sort((a, b) => Math.hypot(a.state.x - c.x, a.state.z - c.z) - Math.hypot(b.state.x - c.x, b.state.z - c.z));
      const t = foes[Math.min(foes.length - 1, Math.floor(g.rng() * 4))];
      if (!t) return;
      job.mark = t.id;
    } else {
      const far = [...g.world.stations].filter((s) => s.y > 3).sort((a, b) => Math.abs(Math.hypot(a.x - c.x, a.z - c.z) - 190) - Math.abs(Math.hypot(b.x - c.x, b.z - c.z) - 190))[0];
      Object.assign(job, { x: far.x, y: far.y, z: far.z });
    }
    q.job = job;
    g.sound(SOUND.PICKUP, p.state.x, p.state.y + 1, p.state.z, 14);
  }
  jobs() {
    const g = this.g;
    this.squads.forEach((q, t) => {
      const j = q.job;
      if (!j) return;
      if (g.time > j.till) return void ((q.job = null), (q.said = { ok: 0, t: g.time }));
      const o = j.kind === JOB.BOUNTY ? g.players.get(j.mark) : null;
      const done = j.kind === JOB.RUN && this.squad(t).some((p) => p.alive && Math.hypot(p.state.x - j.x, p.state.z - j.z) < 4 && Math.abs(p.state.y - j.y) < 3);
      if (done) this.paid(t);
      else if (j.kind === JOB.BOUNTY && !o) q.job = null;
    });
  }
  paid(t) {
    const q = this.squads[t], j = q.job;
    q.cash += JOBS[j.kind].pay;
    q.job = null;
    q.said = { ok: 1, t: this.g.time };
    for (const p of this.squad(t)) this.reward(p, 150, WHY.TAKE);
  }

  // ---------------------------------------------------------------- the dead
  died(p, by, head, weapon) {
    const g = this.g, s = p.state;
    super.died(p, by, head, weapon);
    if (!p.tdm || this.over) return;
    p.respawnT = LOCK.RESPAWN + LOCK.MORE * this.ring.n;
    p.killer = by && by !== p ? by.id : 0;
    p.watch = 0;
    p.body = 0;
    // (what they had on them, and a share of the squad's money)
    const q = this.squads[p.team], mine = Math.round((q.cash * 0.25) / 50) * 50;
    q.cash -= mine;
    this.packDown(p, [...(p.left || []), { item: ITEM.CASH, count: mine + 200 }]);
    p.left = null;
    if (by && by.team !== p.team) {
      const k = this.squads[by.team];
      k.cash += LOCK.CASH_KILL;
      for (const m of this.squad(by.team)) if (!m.alive && m.respawnT > 1) m.respawnT = Math.max(1, m.respawnT - LOCK.SKIP);
      if (k.job?.mark === p.id) this.paid(by.team);
    }
    this.bleedOut(p.team);
    this.count();
  }
  tally() {}
  // who is out of it, and whether that leaves one
  count() {
    if (this.over || this.g.time - this.born < 16) return;
    this.squads.forEach((q, t) => {
      if (q.out) return;
      const all = this.squad(t);
      if (all.some((p) => p.alive && !p.spectateId)) return;
      q.out = true;
      q.place = this.left--;
      this.dirty = true;
      for (const p of all) p.respawnT = 0.05;
    });
    const up = this.squads.map((q, t) => t).filter((t) => !this.squads[t].out);
    if (up.length <= 1) this.end(up.length ? up[0] : this.squads.findIndex((q) => q.place === 1));
  }
  leader() {
    // (the gas has the last word: the squad with the most up, then the most kills)
    const v = (t) => this.squad(t).reduce((s, p) => s + (p.alive ? (p.downed ? 400 : 1000) : 0) + p.kills, 0);
    return this.squads.map((q, t) => t).reduce((a, t) => (v(t) > v(a) ? t : a), 0);
  }

  // ---------------------------------------------------------------- a tick of it
  update(dt) {
    const g = this.g;
    if (this.of !== g.world) this.begin();
    for (const t of this.towers) t.work();
    this.isle.tick = g.tick;
    super.update(dt);
    if (!this.over) {
      this.gas(dt);
      if (g.tick % 3 === 0) this.sweep();
      if (g.tick % 4 === 1) this.looks();
      if (g.tick % 10 === 4) this.jobs(), this.count();
      this.score = [this.squads.filter((q) => !q.out).length, [...g.players.values()].filter((p) => p.alive && !p.spectateId).length];
    }
    for (const p of g.players.values()) {
      if (p.plateT && g.time >= p.plateT) {
        p.plateT = 0;
        if (p.alive && !p.downed && p.plates > 0) p.plates--, this.vest(p, p.armor + LOCK.PLATE);
      }
      if (!p.alive) p.plateT = 0;
    }
    for (const r of this.rides) {
      const e = r.e;
      if (!e || e.removed) continue;
      if (e.state === VSTATE.WRECK) {
        if ((r.t += dt) > 16) this.take(e), (r.e = null);
        continue;
      }
      e.fuel = VEHICLES[e.vk].tank;
      const p = g.vehicles.driver(e);
      if (p) p.state.dfuel = e.fuel;
    }
    if (g.tick % TELL === 1) this.shout();
  }
  gas(dt) {
    const g = this.g, R = this.ring;
    R.t -= dt;
    if (R.closing) {
      const k = 1 - Math.max(0, R.t) / RINGS[R.n][1];
      for (const v of ['x', 'z', 'r']) R[v] = R.from[v] + (R.to[v] - R.from[v]) * k;
    }
    if (R.t <= 0) {
      if (!R.closing) {
        R.closing = true;
        R.t = RINGS[R.n][1];
        R.from = { x: R.x, z: R.z, r: R.r };
        g.sound(SOUND.DAWN, R.x, 40, R.z, 0);
      } else if (R.n + 1 < RINGS.length) {
        R.n++;
        R.closing = false;
        R.t = RINGS[R.n][0];
        R.to = this.plans[R.n];
        this.dirty = true;
      } else R.t = 1e6;
    }
    if (g.tick % 10) return;
    // (every half a second; and the longer one is in there the more it takes)
    for (const p of g.players.values()) {
      if (!p.alive || p.god || p.spectateId || Math.hypot(p.state.x - R.x, p.state.z - R.z) <= R.r) {
        p.gasS = p.alive ? Math.max(0, (p.gasS || 0) - 1) : 0;
        continue;
      }
      p.gasS = Math.min(36, (p.gasS || 0) + 0.5);
      const hurt = RINGS[R.n][3] * 0.5 * (1 + p.gasS / 12);
      const src = { kind: KILLER.WORLD, gas: true, x: p.state.x, z: p.state.z };
      p.lastDamageT = g.time;
      if (p.downed) {
        if ((p.bleed -= hurt * 0.6) <= 0) g.killPlayer(p, src);
        continue;
      }
      p.hp -= hurt;
      if (p.hp <= 0 && !this.knocks(p, src)) g.killPlayer(p, src);
    }
  }
  mend(dt) {
    for (const p of this.g.players.values()) if (p.alive && !p.downed && p.hp < PLAYER_MAX_HP && this.g.time - p.lastDamageT > 7) p.hp = Math.min(PLAYER_MAX_HP, p.hp + 22 * dt);
  }

  // ---------------------------------------------------------------- what they are told
  // To each person: the gas, how many are left, their squad's money and contract, their plates; and where their squad is, who the contract
  // is on, whoever the radar has found, the crates and the cards
  shout() {
    const g = this.g, R = this.ring;
    for (const p of g.players.values()) {
      if (p.bot || !p.session?.conn || p.team === undefined) continue;
      const w = new Writer(1200), q = this.squads[p.team], eyes = p.alive && !p.spectateId ? 0 : this.eyes(p), look = g.players.get(p.spectateId || eyes) || p, s = look.state;
      p.eyesAt = eyes ? s : null;
      w.u8(S2C.ISLE);
      w.u8((this.reborn ? ISLEF.REBORN : 0) | (R.closing ? ISLEF.CLOSING : 0) | (q.out ? ISLEF.OUT : 0));
      w.u8(R.n);
      w.u16(Math.min(65535, Math.max(0, Math.ceil(R.t))));
      for (const v of [R.x, R.z, R.to.x, R.to.z]) w.i16(qpos(v));
      w.u16(Math.round(R.r * 16));
      w.u16(Math.round(R.to.r * 16));
      w.u8(this.score[0]);
      w.u8(this.score[1]);
      w.u8(q.place);
      w.u16(Math.min(65535, q.cash));
      w.u8(p.plates | 0);
      w.u8(p.plateT ? Math.max(1, Math.round((1 - (p.plateT - g.time) / LOCK.PLATE_S) * 100)) : 0);
      w.u8((look.tier?.[0] || 0) | ((look.tier?.[1] || 0) << 2));
      w.u16(eyes);
      w.u8(p.alive || q.out ? 0 : Math.max(0, Math.min(255, Math.ceil(p.respawnT || 0))));
      const j = q.job;
      w.u8(j ? j.kind : 0);
      if (j) {
        const m = j.kind === JOB.BOUNTY ? g.players.get(j.mark)?.state : j;
        w.u8(Math.max(0, Math.min(255, Math.ceil(j.till - g.time))));
        for (const v of [m?.x || 0, m?.y || 0, m?.z || 0]) w.i16(qpos(v));
      }
      w.u8(q.said && g.time - q.said.t < 3 ? 1 + q.said.ok : 0);
      const mates = this.squad(p.team).filter((o) => o !== p).slice(0, 3);
      w.u8(mates.length);
      for (const o of mates) {
        w.u16(o.id);
        w.u8(o.alive ? (o.downed ? 101 + Math.max(0, Math.min(100, Math.ceil(o.bleed))) : Math.max(1, Math.round((o.hp / o.maxHp) * 100))) : 0); // (over 100: down, so many s of life left)
        w.u8(Math.round(((o.armor || 0) / LOCK.ARMOR) * 100));
        w.u8(o.alive || q.out ? 0 : Math.min(255, Math.ceil(o.respawnT || 0)));
        for (const v of [o.state.x, o.state.y, o.state.z]) w.i16(qpos(v));
      }
      const seen = q.uav > g.time ? [...g.players.values()].filter((o) => o.alive && o.team !== p.team && !o.spectateId && Math.hypot(o.state.x - s.x, o.state.z - s.z) < 180).slice(0, 72) : [];
      w.u8(q.uav > g.time ? Math.ceil(q.uav - g.time) : 0);
      w.u8(seen.length);
      for (const o of seen) w.i16(qpos(o.state.x)), w.i16(qpos(o.state.z));
      const drops = this.drops.filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < 420);
      w.u8(drops.length);
      for (const o of drops) {
        w.u8(o.id & 255);
        w.u8((o.used.has(p.id) ? 1 : 0) | (o.squad === p.team ? 2 : 0));
        w.u8(Math.max(0, Math.min(255, Math.round((o.t - g.time) * 20))));
        for (const v of [o.x, o.y, o.z]) w.i16(qpos(v));
      }
      const cards = this.cards.filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < 260);
      w.u8(cards.length);
      for (const o of cards) {
        w.u8(o.kind);
        for (const v of [o.x, o.y, o.z]) w.i16(qpos(v));
      }
      p.session.conn.send(w.bytes());
    }
  }
}
Object.assign(Lockdown.prototype, lockLoot, lockLife, lockBots);
