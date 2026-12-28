// Conquest (map 6: shared/front.js, shared/conquest.js): the match rules of deathmatch.js with five flags to take, tickets to run
// out of, and the cars and helicopters of each side. What the bots make of it: server/conquestbots.js.
import { WORTH } from './replay.js';
import { Barrage } from './barrage.js';
import { PVP_XP, WHY } from '../shared/pvp.js';
import { SOUND, KILLER, ITEM } from '../shared/defs.js';
import { PHASE } from '../shared/constants.js';
import { PROJ } from '../shared/defs/projectiles.js';
import { S2C, Writer } from '../shared/protocol.js';
import { CQ, NOBODY, AT, LEVEL_GAP } from '../shared/conquest.js';
import { WORLD } from '../shared/acts.js';
import { TEAMS, MODE } from '../shared/deathmatch.js';
import { raycastWorld, groundAt } from '../shared/collision.js';
import { VEH, VSTATE, VEHICLES, vehicleGrid } from '../shared/vehicles.js';
import { Deathmatch } from './deathmatch.js';
import { Routes } from './routes.js';
import { Lifts } from './lifts.js';
import { Spotting } from './spotting.js';
import { TowerNav } from './towernav.js';
import { conquestBots } from './conquestbots.js';

const LOOK = 4; // ticks between two counts of who stands on a flag
const POD = { n: 14, every: 0.22, back: 1.1, radius: 4.2, damage: 150, speed: 62 }; // a helicopter's rockets: how many, s between two, s to load one
const CANNON = { damage: 55, pellets: 1, range: 620, pierce: 1, headMul: 1.5, ammo: 3, auto: true, wind: false };
const CHAIN = { damage: 48, pellets: 1, range: 420, pierce: 1, headMul: 1.5, ammo: 3, auto: true };
// (on the big map a car is the army's: vehicles-war.js TRUCK)
const g_army = (g, r) => (g.world.towers && r.at.vk === VEH.CAR ? 8 + r.team : undefined);
const _sky = { t: -1, col: null, terrain: false };
const WRECK_LIES = 14; // s

export class Conquest extends Deathmatch {
  constructor(game) {
    super(game, game.startAct === WORLD.VALLEY ? MODE.VALLEY : MODE.CONQUEST);
    this.rules = { SIDE: CQ.SIDE, TIME: CQ.TIME, RESPAWN: CQ.RESPAWN };
    this.flags = [];
    this.rides = [];
    this.bleedT = [0, 0];
    this.frontKey = '';
    this.lifts = new Lifts(game);
    this.barrage = new Barrage(this); // (shells on whatever is being fought over)
    this.spotting = game.startAct === WORLD.VALLEY ? new Spotting(this) : null; // (the big map's: glasses, marks)
  }
  nextSeed() {
    return this.g.seed; // (one battlefield: it is used again as it stands - run.js rollWorld)
  }

  begin() {
    super.begin();
    const g = this.g;
    const F = g.world.front;
    this.spotting?.clear();
    this.barrage.clear();
    this.score = [CQ.TICKETS, CQ.TICKETS];
    this.bleedT = [0, 0];
    this.flags = F.flags.map((f) => ({ name: f.name, x: f.x, y: f.y, z: f.z, under: f.under, tower: f.tower ?? -1, up: !!f.up, owner: NOBODY, take: 0, on: [0, 0], held: false }));
    if (this.towersOf !== g.world) {
      this.towersOf = g.world;
      this.towers = (g.world.towers || []).map((T) => new TowerNav(g.world, T));
    }
    if (this.routesOf !== g.world) {
      this.routesOf = g.world;
      this.spots = null;
      this.lay();
    }
    if (!this.spots) this.scout();
    vehicleGrid(g.world);
    this.rides = F.bases.flatMap((b, team) => b.cars.map((at) => ({ at, team, e: null, t: 0, left: 0 })));
    for (const r of this.rides) this.park(r);
    this.frontKey = '';
  }
  // The ways about the battlefield, for the bots. On foot: to each flag above ground, each base, and the mouth of each way down
  // (the tunnels have a map of their own: minenav.js). By road: to where a car or a helicopter lets people off for each flag, the
  // nearest spot to it on foot that a car can get to
  lay() {
    const g = this.g;
    const F = g.world.front;
    const mouths = g.mineNav.portals;
    this.mouth0 = F.flags.length + 2;
    const goals = [...F.flags.map((f) => (f.under ? mouths[0].out : f)), ...F.bases.map((b) => b.spawns[3]), ...mouths.map((m) => m.out)];
    const R = (this.routes = new Routes(g.nav, goals, F.area));
    // (no cars here: nobody is driven anywhere)
    if (!F.bases.every((b) => b.cars.length)) return void (this.drops = F.flags);
    const base = F.bases.map((b) => R.solve(b.cars[0], true));
    this.drops = F.flags.map((f, k) => {
      let best = null;
      let bv = Infinity;
      for (let z = f.z - 90; z < f.z + 90; z += 3) for (let x = f.x - 90; x < f.x + 90; x += 3) {
        const p = R.at(x, z);
        if (p < 0 || base[0][p] === 65535 || base[1][p] === 65535) continue;
        const v = this.trek(k, x, z, false);
        if (v >= bv) continue;
        raycastWorld(g.world, x, g.world.arena.level + 1.5, z, 0, 1, 0, 25, _sky); // (under the open sky: no car goes indoors)
        if (_sky.t < 0) [bv, best] = [v, { x, z }];
      }
      return best || f;
    });
    R.roads(this.drops);
  }
  park(r) {
    const P = VEHICLES[r.at.vk];
    r.t = r.left = 0;
    r.e = this.g.vehicles.make(r.at.vk, r.at.x, r.at.z, r.at.yaw, { state: VSTATE.OK, need: 0, fuel: P.tank, hp: P.hp, tint: g_army(this.g, r) ?? (P.fly && !P.jet && !P.gunner ? (r.team ? 6 : 1) : r.team) });
    if (r.e) Object.assign(r.e, { side: r.team, pod: POD.n, podT: 0, stoodT: this.g.time });
  }

  // ---------------------------------------------------------------- where they come in
  spawn(p) {
    if (p.bot && p.team !== undefined) this.recast(p);
    super.spawn(p);
  }
  // the flags their side holds with nobody of the other's on them
  held(team) {
    return this.flags.map((f, k) => k).filter((k) => this.flags[k].owner === team && !this.flags[k].on[1 - team]);
  }
  place(p) {
    const g = this.g;
    const { flags, bases } = g.world.front;
    const mine = this.held(p.team);
    const base = bases[p.team];
    let from = base;
    let ask = p.at ?? AT.AUTO;
    if (ask === AT.MATE) {
      const by = this.beside(p, g.players.get(p.atMate));
      if (by) return by;
      ask = AT.AUTO;
    }
    if (p.bot && this.squads) ask = this.comeTo(p, mine); // (Commander: near to where their squad is sent)
    else if (p.bot) {
      // (most of them where it is nearest to the battle, conquestbots.js front; the rest anywhere, for the vehicles and the other flags)
      const h = flags[this.front()];
      const far = (k) => Math.hypot(flags[k].x - h.x, flags[k].z - h.z);
      ask = !mine.length || g.rng() < 0.14 ? AT.BASE : g.rng() < 0.8 ? mine.reduce((a, k) => (far(k) < far(a) ? k : a), mine[0]) : mine[Math.floor(g.rng() * mine.length)];
    }
    if (mine.includes(ask)) from = flags[ask];
    else if (ask !== AT.BASE && mine.length) {
      // the one nearest to a flag that is not theirs yet
      const wants = this.flags.filter((f) => f.owner !== p.team);
      let bd = Infinity;
      for (const k of mine) for (const f of wants) {
        const d = Math.hypot(flags[k].x - f.x, flags[k].z - f.z);
        if (d < bd) [bd, from] = [d, flags[k]];
      }
    }
    let best = null;
    let bs = -Infinity;
    for (const at of from.spawns) {
      let near = 40;
      let mates = 0;
      let seen = false;
      for (const q of g.players.values()) {
        if (q === p || !q.alive) continue;
        const d = Math.hypot(q.state.x - at.x, q.state.z - at.z);
        if (this.enemies(p, q)) {
          near = Math.min(near, d);
          // (somebody of theirs with a clear line to it, however far: nobody is put down in front of a gun)
          if (d < 70 && d > 0.1 && !seen && Math.abs(q.state.y - (at.y ?? q.state.y)) < 3) {
            const y = q.state.y + 1.5, dy = (at.y ?? g.world.arena.level) + 1.2 - y, l = Math.hypot(d, dy);
            raycastWorld(g.world, q.state.x, y, q.state.z, (at.x - q.state.x) / l, dy / l, (at.z - q.state.z) / l, l, _sky);
            seen = _sky.t < 0;
          }
        } else if (d < 1.4) mates++;
      }
      const v = near - (seen ? 45 : 0) - mates * 12 + g.rng() * 3;
      if (v > bs) [bs, best] = [v, at];
    }
    return best;
  }
  // a spot beside m, somebody of theirs who is alive and on foot: behind them, on their floor, with nothing between. null: there is none
  beside(p, m) {
    const g = this.g;
    if (!m || m === p || !m.alive || m.team !== p.team || m.state.drive || m.state.pass || m.tdm?.hot) return null;
    const s = m.state;
    const under = g.mineNav.under(m);
    for (let k = 0; k < 14; k++) {
      const a = s.yaw + ((k & 1 ? 1 : -1) * (k >> 1) * Math.PI) / 7;
      const r = 1.6 + (k % 3) * 0.5;
      const x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r;
      if (under ? g.world.mine.sdf(x, z) > -0.6 : g.nav.isBlocked(x, z)) continue;
      const y = under ? g.world.mine.floorOf(x, z) : groundAt(g.world, x, z, s.y + 0.5, 0.25);
      if (Math.abs(y - s.y) > 0.6) continue;
      raycastWorld(g.world, s.x, s.y + 1, s.z, Math.sin(a), 0, Math.cos(a), r + 0.3, _sky);
      if (_sky.t < 0) return { x, z, y, yaw: s.yaw };
    }
    return null;
  }
  // a medic has brought one back: their fall costs nothing
  raised(q) {
    this.score[q.team] = Math.min(CQ.TICKETS, this.score[q.team] + 1);
    this.dirty = true;
  }
  // where a person wants to come back (ACT.SPAWN_AT)
  // (they have clicked it on the deploy screen, client/ui/deploy.js: whoever is dead comes back there, as soon as they may)
  spawnAt(p, k, id = 0) {
    p.at = k;
    p.atMate = id;
    const t = p.tdm;
    if (!t) return;
    t.deploy = true;
    if (t.staged && p.alive) this.g.spawnHuman(p);
    t.staged = false;
  }
  // just come in, and the deploy screen is up in front of them: nothing hurts them till they have picked where to begin
  stage(p) {
    const t = p.tdm;
    if (p.alive && this.g.time - (t.bornT ?? -99) < 12 && !((t.shotT ?? -99) >= t.bornT)) t.staged = true;
  }
  // people are put back where they click, and not before; whoever has gone to make tea, after a while
  holds(p) {
    if (super.holds(p)) return true;
    return !p.bot && !p.away && !this.over && !p.tdm.deploy && this.g.time - (p.tdm.fellT ?? 0) < CQ.IDLE;
  }
  // in a firefight: hit, or firing, a moment ago. Nobody comes back beside them
  heat() {
    const t = this.g.time;
    for (const p of this.g.players.values()) {
      if (!p.tdm) continue;
      const hot = p.alive && t - Math.max(p.lastDamageT ?? -99, p.tdm.shotT ?? -99) < CQ.HOT;
      if (hot !== !!p.tdm.hot) this.dirty = true;
      p.tdm.hot = hot;
    }
  }

  // ---------------------------------------------------------------- what is counted
  fell(p) {
    p.tdm.deploy = false;
    if (this.over) return;
    this.pay(p.team, 1);
  }
  tally() {} // (a kill is a ticket of the other side's: fell)
  pay(team, n) {
    this.score[team] = Math.max(0, this.score[team] - n);
    this.dirty = true;
    if (this.score[team] === 0 && !this.over) this.end(1 - team);
  }
  leader() {
    return this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1;
  }

  update(dt) {
    const g = this.g;
    if (!this.flags.length && g.phase === PHASE.DAY) {
      // (carried over by a deploy: nothing of the flags is in the save, and the match begins again)
      for (const e of [...g.vehicles.list]) this.take(e);
      this.begin();
    }
    super.update(dt);
    if (!this.over && this.flags.length) {
      if (g.tick % LOOK === 0) this.raise(dt * LOOK);
      const n = [0, 1].map((t) => this.flags.filter((f) => f.owner === t).length);
      const ahead = n[0] === n[1] ? -1 : n[0] > n[1] ? 0 : 1;
      if (ahead >= 0) {
        const lose = 1 - ahead;
        this.bleedT[lose] += (dt * Math.abs(n[0] - n[1])) / CQ.BLEED;
        if (this.bleedT[lose] >= 1) {
          this.bleedT[lose] -= 1;
          this.pay(lose, 1);
        }
      }
    }
    this.barrage.update();
    this.vehicles(dt);
    this.lifts.update(dt);
    this.bounds(dt);
    if (g.tick % LOOK === 1) this.tellFront();
    if (g.tick % 20 === 3) this.heat();
  }

  // somebody off the ground the battle is fought on has CQ.AWAY s to come back onto it
  bounds(dt) {
    const g = this.g;
    const [x0, z0, x1, z1] = g.world.front.area;
    for (const p of g.players.values()) {
      const s = p.state;
      const out = p.alive && !p.bot && !p.god && (s.x < x0 || s.z < z0 || s.x > x1 || s.z > z1);
      p.awayT = out ? (p.awayT || 0) + dt : 0;
      if (p.awayT > CQ.AWAY + 0.5) {
        p.awayT = 0;
        g.killPlayer(p, { kind: KILLER.WORLD, x: s.x, z: s.z });
      }
    }
  }

  // Who stands on each flag, and what that does to it. take: -1 the first team's, +1 the second's, 0 the pole bare
  raise(dt) {
    const g = this.g;
    for (const f of this.flags) f.on = [0, 0];
    const at = this.flags.map(() => [[], []]);
    for (const p of g.players.values()) {
      if (!p.alive || p.team === undefined) continue;
      const s = p.state;
      this.flags.forEach((f, k) => {
        if (Math.abs(s.y - f.y) > LEVEL_GAP || Math.hypot(s.x - f.x, s.z - f.z) > CQ.RADIUS) return;
        f.on[p.team]++;
        at[k][p.team].push(p);
      });
    }
    this.flags.forEach((f, k) => {
      f.held = f.on[0] > 0 && f.on[1] > 0;
      if (f.held) return;
      const team = f.on[0] ? 0 : f.on[1] ? 1 : -1;
      if (team < 0) {
        // (left alone, it goes back to whoever has it)
        const home = f.owner === NOBODY ? 0 : f.owner ? 1 : -1;
        const d = home - f.take;
        f.take += Math.max(-dt / CQ.TAKE / 2, Math.min(dt / CQ.TAKE / 2, d));
        return;
      }
      const way = team ? 1 : -1;
      if (f.take * way >= 1) return;
      const was = f.take;
      f.take = Math.max(-1, Math.min(1, f.take + (way * dt * (1 + CQ.MORE * (Math.min(CQ.CROWD, f.on[team]) - 1))) / CQ.TAKE));
      if (f.owner === 1 - team && f.take * way >= 0) {
        f.owner = NOBODY;
        f.take = 0;
        for (const p of at[k][team]) this.reward(p, PVP_XP.HELP, WHY.HELP);
      } else if (f.take * way >= 1 && was * way < 1) {
        f.owner = team;
        g.sound(SOUND.DAWN, f.x, f.y + 3, f.z, 120);
        for (const p of at[k][team]) {
          this.reward(p, PVP_XP.TAKE, WHY.TAKE);
          this.chat.say(p, 'flag', { p: f.name }, 0.5);
          p.tdm.takes = (p.tdm.takes || 0) + 1;
          this.record.took(p);
          this.dirty = true;
          this.replay.did(p, WORTH.TAKE);
        }
        g.log(`match: ${TEAMS[team].name} took ${g.world.front.flags[k].name}`);
      }
    });
  }

  // a hole has been blown or driven through a wall: the bots know the way through it at once, and those who are fighting for what is
  // behind it, near enough to have heard, go for it together
  opened(h, by) {
    const g = this.g;
    if (!this.routes || h.y - h.hh > g.world.arena.level + 0.6) return;
    this.routes.open(h.x, h.z, h.hw + 3);
    if (this.squads) return; // (Commander: they are where they were sent)
    const k = this.flags.findIndex((f) => !f.under && Math.hypot(f.x - h.x, f.z - h.z) < 32);
    if (k < 0 || h.hw < 0.55) return;
    let n = 0;
    for (const p of g.players.values()) {
      const b = p.bot;
      if (!b || !p.alive || p.under || n >= 9 || p.state.drive || p.state.pass || ['sniper', 'camper'].includes(b.role)) continue;
      const mine = this.flags[k].owner === p.team;
      const d = Math.hypot(p.state.x - h.x, p.state.z - h.z);
      if (d > (by && by.team === p.team ? 48 : 26) || (mine && b.flag !== k) || g.rng() > 0.8) continue;
      n++;
      b.flag = k;
      b.flagT = g.time + 35;
      b.rush = { x: h.x, z: h.z, y: g.world.arena.level, t: g.time + 7 + g.rng() * 3, at: g.time + 0.3 + g.rng() * 1.2 };
      b.spot = b.via = null;
    }
  }

  // ---------------------------------------------------------------- the vehicles
  vehicles(dt) {
    const g = this.g;
    for (const r of this.rides) {
      const e = r.e;
      if (!e || e.removed) {
        r.e = null;
        if ((r.t += dt) >= CQ.VEH_BACK && this.roomFor(r)) this.park(r);
        continue;
      }
      if (e.state === VSTATE.WRECK) {
        if ((r.left += dt) > WRECK_LIES) this.take(e);
        continue;
      }
      e.fuel = VEHICLES[e.vk].tank;
      const p = g.vehicles.driver(e);
      if (p) p.state.dfuel = e.fuel;
      e.podT -= dt;
      if (e.pod < POD.n && e.podT < -POD.back) {
        e.pod++;
        e.podT = 0;
      }
      if (!g.vehicles.empty(e)) {
        r.left = 0;
        e.stoodT = g.time;
      } else if (Math.hypot(e.x - r.at.x, e.z - r.at.z) > 12 && (r.left += dt) > CQ.LEFT) this.take(e);
    }
  }
  roomFor(r) {
    const half = VEHICLES[r.at.vk].half + 1.5;
    for (const p of this.g.players.values()) if (p.alive && Math.hypot(p.state.x - r.at.x, p.state.z - r.at.z) < half) return false;
    return !this.g.vehicles.list.some((e) => !e.removed && Math.hypot(e.x - r.at.x, e.z - r.at.z) < half + 2);
  }
  take(e) {
    this.g.vehicles.unpark(e);
    this.g.removeEntity(e);
  }
  // whose it is now: whoever is in it, else the base's it came from
  sideOf(e) {
    for (const id of e.seats) if (id) return this.g.players.get(id)?.team ?? e.side;
    return e.side;
  }
  mayBoard(p, e) {
    return this.g.vehicles.empty(e) || this.sideOf(e) === p.team;
  }
  // by: whoever hits it. Nothing of their own side's is hurt
  mayHurt(e, by) {
    if (this.over || (by && by.team === this.sideOf(e))) return false;
    if (by) [e.by, e.byT] = [by, this.g.time];
    return true;
  }
  // its last blow: it goes up, with everybody in it
  blown(e) {
    const g = this.g;
    const by = e.by && g.time - e.byT < 12 && g.players.get(e.by.id) === e.by ? e.by : null;
    const in_ = e.seats.map((id) => (id ? g.players.get(id) : null)).filter(Boolean);
    this.spotting?.fell(e.id, by);
    e.hp = 0;
    e.state = VSTATE.WRECK;
    e.lights = 0;
    const src = by ? { kind: KILLER.PLAYER, id: by.id, weapon: ITEM.RPG, x: e.x, z: e.z } : { kind: KILLER.WORLD, x: e.x, z: e.z };
    for (const p of in_) g.killPlayer(p, src);
    e.air = !!VEHICLES[e.vk].fly;
    g.vehicles.wire(e);
    g.combat.explode(e.x, e.y + 1, e.z, 5.5, { zombies: 110, kind: 0, owner: by, weapon: ITEM.RPG });
  }
  // the pilot's trigger: a rocket off the rails, where they look (no further round than the nose lets them)
  shootPod(p, e) {
    const g = this.g;
    if (this.over || e.podT > 0 || e.pod <= 0 || e.state !== VSTATE.OK) return;
    e.pod--;
    e.podT = POD.every;
    p.tdm.guard = 0;
    p.tdm.shotT = g.time;
    const s = p.state;
    const off = Math.max(-0.6, Math.min(0.6, Math.atan2(Math.sin(s.yaw - e.yaw), Math.cos(s.yaw - e.yaw))));
    const yaw = e.yaw + off;
    const pitch = Math.max(-1.1, Math.min(0.35, s.pitch));
    const cp = Math.cos(pitch);
    const [dx, dy, dz] = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
    const side = e.pod & 1 ? 1.2 : -1.2;
    const x = e.x + Math.cos(e.yaw) * side + dx * 2, z = e.z - Math.sin(e.yaw) * side + dz * 2, y = e.y + 0.7;
    // (from the rail to where the eye looks, some way out)
    const ex = s.x + dx * 70 - x, ey = e.y + 1.5 + dy * 70 - y, ez = s.z + dz * 70 - z;
    const l = Math.hypot(ex, ey, ez);
    const v = POD.speed;
    const r = g.combat.spawnProjectile(PROJ.ROCKET, p, x, y, z, (ex / l) * v, (ey / l) * v, (ez / l) * v, { grav: 0, range: 220 });
    if (r) r.charge = POD;
    g.sound(SOUND.RPG, x, y, z, 160);
  }

  // a jet's cannon: ten rounds a second straight ahead of it, a little drawn onto what the pilot looks at
  cannon(p, e) {
    const g = this.g;
    if (this.over || g.time < (e.gunT || 0) || e.state !== VSTATE.OK) return;
    e.gunT = g.time + 0.1;
    const s = p.state, sp = Math.hypot(e.vx, e.vy, e.vz);
    if (sp < 20) return;
    const bend = (want, is) => is + Math.max(-0.14, Math.min(0.14, Math.atan2(Math.sin(want - is), Math.cos(want - is))));
    const yaw = bend(s.yaw, e.yaw), pitch = bend(s.pitch, Math.asin(e.vy / sp)), c = Math.cos(pitch);
    g.combat.fire(p, { weapon: ITEM.AT_RIFLE, def: CANNON, x: e.x - Math.sin(yaw) * c * 7, y: e.y + 1.5 + Math.sin(pitch) * 7, z: e.z - Math.cos(yaw) * c * 7, yaw, pitch, recoilPitch: 0, spread: 0.006, seed: (g.rng() * 65536) | 0 });
  }

  // the gun under a gunship's chin, turned to where whoever has it looks: not far behind it, and never up through the rotor
  chainGun(p, e) {
    const g = this.g;
    if (this.over || g.time < (e.gunT || 0) || e.state !== VSTATE.OK) return;
    e.gunT = g.time + 0.12;
    const s = p.state, off = Math.atan2(Math.sin(s.yaw - e.yaw), Math.cos(s.yaw - e.yaw));
    if (Math.abs(off) > 1.9) return;
    const yaw = s.yaw, pitch = Math.max(-1.1, Math.min(0.16, s.pitch)), c = Math.cos(e.yaw), n = Math.sin(e.yaw);
    g.combat.fire(p, { weapon: ITEM.AT_RIFLE, def: CHAIN, x: e.x - n * 2.9 - Math.sin(yaw) * 0.8, y: e.y + 0.55, z: e.z - c * 2.9 - Math.cos(yaw) * 0.8, yaw, pitch, recoilPitch: 0, spread: 0.011, seed: (g.rng() * 65536) | 0 });
  }

  // ---------------------------------------------------------------- the wire
  // the flags (S2C.FRONT), when anything of them has changed, or to one who has just come in
  tellFront(to = null) {
    const bits = this.flags.map((f) => [f.owner | (f.held ? 4 : 0) | (f.on[0] ? 8 : 0) | (f.on[1] ? 16 : 0), Math.round(f.take * 100)]);
    const key = bits.join();
    if (!to && key === this.frontKey) return;
    const w = new Writer(2 + bits.length * 2);
    w.u8(S2C.FRONT);
    w.u8(bits.length);
    for (const [b, t] of bits) {
      w.u8(b);
      w.u8(t + 100);
    }
    if (to) return void to.session.conn.send(w.bytes());
    this.frontKey = key;
    this.g.broadcast(w.bytes());
  }
  tell(to = null) {
    super.tell(to);
    if (to) this.tellFront(to);
  }
}
for (const k of Object.keys(conquestBots)) if (k !== 'think' && k in Conquest.prototype) throw new Error(`Conquest.${k} is defined twice`);
Object.assign(Conquest.prototype, conquestBots); // (think is its own, over the deathmatch's)
