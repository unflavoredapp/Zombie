// How Conquest's bots play (laid onto Conquest, server/conquest.js): which flag each goes for, the walk or the drive to it, what
// they do on it, and how one flies. The shooting is the deathmatch's (Deathmatch.think finds who to shoot at); hands and feet:
// server/bots.js play.
import { hides } from './botsense.js';
import { BTN } from '../shared/constants.js';
import { VACT } from '../shared/protocol.js';
import { CQ, LEVEL_GAP, NOBODY } from '../shared/conquest.js';
import { VSTATE, VEHICLES } from '../shared/vehicles.js';
import { raycastWorld } from '../shared/collision.js';
import { wrapAngle } from '../shared/rng.js';

const RIDE_FROM = 120; // m to the flag: nearer than this it is walked
const SEE_RIDE = 34; // m
const CRUISE = 34; // m over the field: what a helicopter flies at from flag to flag (the terminal's roofs and the tower)
const ORBIT = 30; // m round a flag, while who is with it shoots
const LOW = 21;
const LIFT_WAIT = 10; // m of walking a lift's doors are worth

const _w = { x: 0, z: 0 };
const _ray = { t: -1, col: null, terrain: false };
// how many of a team of twenty-four play each way (bothands.js STYLES), and what they are after
const CAST = { assault: 5, rusher: 4, support: 3, sniper: 3, camper: 3, flanker: 3, driver: 2, pilot: 1 };
const BIG = { ...CAST, assault: 5, rusher: 4, support: 2, sniper: 3, camper: 2, flanker: 2, driver: 3, pilot: 3 }; // (on the big map there is more to drive and to fly)
const FOOT = { assault: 6, rusher: 5, support: 4, sniper: 3, camper: 3, flanker: 3 }; // (where there is nothing to drive)
const PERCH = [17, 62]; // m from a flag: where a sniper looks onto it from
const NOOK = [4, 15]; // ...and where somebody lies in wait by it

const HOT = 17; // of a side of twenty-four at the flag the battle is about

const KEEP = 8;

const unit = (x, z) => {
  const l = Math.hypot(x, z) || 1;
  _w.x = x / l;
  _w.z = z / l;
  return _w;
};

export const conquestBots = {
  // m on foot from (x, z) to flag k, by the stairs that make the shortest of it where one is above ground and the other under it.
  // Leaves the mouth to go by in this.by
  trek(k, x, z, under) {
    const f = this.flags[k] || this.g.world.front.flags[k] || this.goals?.[k]; // (goals: Commander's, on open ground)
    const mn = this.g.mineNav;
    this.by = -1;
    if (!under && !f.under) return this.routes.dist(k, x, z);
    if (under && f.under) return mn.dist(x, z, f.x, f.z);
    let best = Infinity;
    for (let m = 0; m < mn.portals.length; m++) {
      const o = mn.portals[m].out;
      const d = under ? mn.fromPortal(m, x, z) + this.routes.dist(k, o.x, o.z) : this.routes.dist(this.mouth0 + m, x, z) + mn.fromPortal(m, f.x, f.z);
      if (d + (mn.portals[m].p.lift ? LIFT_WAIT : 0) < best) [best, this.by] = [d + (mn.portals[m].p.lift ? LIFT_WAIT : 0), m];
    }
    return best;
  },
  // on the same floor as flag f
  sameFloor(p, f) {
    return !!p.under === !!f.under && (!(f.tower >= 0 || f.up) || Math.abs((p.state ? p.state.y : p.y) - f.y) < LEVEL_GAP);
  },

  // Spots to shoot from, for every flag, found once for the battlefield: with something solid at their back or side, and the
  // foot of the pole in sight. far: a sniper's; near: for lying in wait
  scout() {
    const g = this.g;
    const { nav, mineNav } = g;
    this.spots = this.flags.map((f, i) => {
      const out = { far: [], near: [] };
      const open = (x, z) => (f.under ? mineNav.cellOf(x, z) >= 0 && g.world.mine.sdf(x, z) < -0.5 : !nav.isBlocked(x, z));
      for (let n = 0; n < 2600 && (out.far.length < 14 || out.near.length < 12); n++) {
        const far = n % 3 > 0;
        const [r0, r1] = far ? PERCH : NOOK;
        const list = far ? out.far : out.near;
        if (list.length >= (far ? 14 : 12)) continue;
        const a = g.rng() * 6.283, r = r0 + g.rng() * (r1 - r0);
        const x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r;
        if (!open(x, z) || list.some((q) => Math.hypot(q.x - x, q.z - z) < (far ? 5 : 3))) continue;
        let cover = 0;
        for (let k = 0; k < 8; k++) if (!open(x + Math.sin(k * 0.785) * 1.6, z + Math.cos(k * 0.785) * 1.6)) cover++;
        if (!cover || cover > 6 || this.trek(i, x, z, f.under) > r * 2.5 + 15) continue;
        const dx = (f.x - x) / r, dz = (f.z - z) / r;
        raycastWorld(g.world, x, f.y + 1.15, z, dx, 0, dz, r - 1.2, _ray);
        if (_ray.t >= 0) continue;
        list.push({ x, z, y: f.y, under: f.under, face: Math.atan2(-dx, -dz) });
      }
      if (this.towers?.length) this.perches(f, i, out);
      return out;
    });
  },
  // On the big map: a flag up in a tower is fought for from its own floor, and one outside is looked down on from the windows and the
  // roofs of the towers about it
  perches(f, i, out) {
    const g = this.g;
    if (f.tower >= 0) {
      const at = g.world.front.flags[i].spawns;
      out.near = at.map((q) => ({ x: q.x, z: q.z, y: f.y, under: false, face: Math.atan2(q.x - f.x, q.z - f.z) + (g.rng() - 0.5) }));
      out.far = out.near.filter((_, k) => k % 2);
      return;
    }
    if (f.under) return;
    let n = 0;
    for (const t of this.towers) {
      const d = Math.hypot(t.T.x - f.x, t.T.z - f.z);
      if (d > 230 || d < 20) continue;
      for (let k = t.n - 1; k > 0 && n < 12; k -= 2) for (let q = 0; q < 40 && n < 12; q++) {
        const c = Math.floor(g.rng() * t.per), a = c % t.w, b = Math.floor(c / t.w);
        if (!t.open[k * t.per + c] || Math.min(a, b, t.w - 1 - a, t.h - 1 - b) > 3) continue;
        const [x, z] = t.world2(-t.T.hw + (a + 0.5) * 0.5, -t.T.hd + (b + 0.5) * 0.5);
        const y = t.T.lift.stops[k], dx = f.x - x, dy = f.y + 1.2 - y - 1.2, dz = f.z - z, l = Math.hypot(dx, dy, dz);
        raycastWorld(g.world, x, y + 1.2, z, dx / l, dy / l, dz / l, l - 1, _ray);
        if (_ray.t >= 0) continue;
        out.far.push({ x, z, y, under: false, face: Math.atan2(-dx, -dz) });
        n++;
        break;
      }
    }
  },
  // which way one plays from now on: whatever the team is shortest of (three in ten go on as they were)
  recast(p) {
    const g = this.g;
    if (p.bot.role && g.rng() < 0.3) return;
    const have = {};
    for (const q of g.players.values()) if (q !== p && q.bot && q.team === p.team) have[q.bot.role] = (have[q.bot.role] || 0) + 1;
    let best = 'assault';
    let bv = -Infinity;
    for (const [role, n] of Object.entries(this.towers?.length ? BIG : this.rides?.length ? CAST : FOOT)) {
      const v = (n - (have[role] || 0)) / n + g.rng() * 0.5;
      if (v > bv) [bv, best] = [v, role];
    }
    this.casts(p, best);
  },
  // The flag the battle is about, the same for both sides: where they already are at each other, or else the one nearest half way
  // between what each holds. It stays that one for a while, so that both have time to come to it in numbers
  front() {
    const g = this.g;
    if (this.hot !== undefined && g.time < this.hotT) return this.hot;
    const near = this.flags.map(() => [0, 0]);
    for (const q of g.players.values()) {
      if (!q.alive || q.team > 1) continue;
      this.flags.forEach((f, k) => {
        if (Math.hypot(q.state.x - f.x, q.state.z - f.z) < 40 && this.sameFloor(q, f)) near[k][q.team]++;
      });
    }
    const { bases } = g.world.front;
    let best = 0, bv = -Infinity;
    this.flags.forEach((f, k) => {
      const [a, b] = near[k];
      const mid = Math.abs(Math.hypot(f.x - bases[0].x, f.z - bases[0].z) - Math.hypot(f.x - bases[1].x, f.z - bases[1].z));
      const v = Math.min(a, b, 6) * 1.2 + (f.owner === NOBODY ? 1.5 : 0) + g.rng() * 2.5 - mid / 240 - (k === this.hot ? 5 : 0) + Math.min(4, (g.time - (this.heat?.[k] ?? -300)) / 70); // (and the one longest left alone)
      if (v > bv) [bv, best] = [v, k];
    });
    this.hot = best;
    (this.heat ||= [])[best] = g.time;
    this.hotT = g.time + 90 + g.rng() * 40;
    return best;
  },
  // the flag bot p goes for. Everybody has their own idea of it: the nearest that is not theirs, one that is being lost, the one
  // furthest behind the others' lines (a flanker), one of their own to sit on (a camper, a supporter); but most of them to where the
  // battle is (front), up to HOT of a side
  aim(p) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    const going = this.flags.map(() => 0);
    for (const q of g.players.values()) if (q !== p && q.bot && q.alive && q.team === p.team && q.bot.flag >= 0) going[q.bot.flag]++;
    const stay = b.role === 'camper' ? 1 : b.role === 'support' ? 0.5 : b.role === 'sniper' ? 0.45 : 0;
    const them = g.world.front.bases[1 - p.team]; // (the others' base)
    const hot = this.front();
    let best = 0;
    let bv = Infinity;
    const told = this.squads ? this.told_(p) : -1; // (Commander: a flag they have been sent to)
    this.flags.forEach((f, k) => {
      if (told >= 0 && k !== told) return;
      const d = Math.min(900, this.trek(k, s.x, s.z, p.under));
      const ours = f.owner === p.team;
      const lost = ours && f.on[1 - p.team] > 0;
      let v = d * (b.role === 'driver' || b.role === 'pilot' ? 0.3 : 1) + going[k] * 26 + g.rng() * 150;
      if (ours) v += lost ? -110 : 340 * (1 - stay) - 60 * stay;
      else if (b.role === 'flanker') v += Math.hypot(them.x - f.x, them.z - f.z) * 0.8 - d;
      // (two always stay by one of theirs; and once the one they fight over is theirs and quiet, KEEP of them are enough on it)
      if (ours && k !== hot && going[k] < 2 && d < 130) v -= 900;
      if (k === hot && going[k] < (ours && !lost ? KEEP : HOT) && b.role !== 'camper') v -= (b.role === 'flanker' ? 120 : 660) + (ours ? 340 * (1 - stay) : 0) + going[k] * 26;
      if (v < bv) [bv, best] = [v, k];
    });
    b.flag = best;
    if (this.towers?.length) this.sneaks(p, best);
    b.flagT = g.time + 45 + g.rng() * 30;
    b.ride = 0;
    b.spot = null;
    b.via = null;
    // (a flanker goes round: by a spot off to one side of the straight way)
    if (b.role === 'flanker' && this.spots) {
      const f = this.flags[best];
      const far = this.spots[best].far;
      const dx = f.x - s.x, dz = f.z - s.z;
      const l = Math.hypot(dx, dz) || 1;
      let vv = 0.45;
      for (const q of far) {
        const off = Math.abs((q.x - f.x) * dz - (q.z - f.z) * dx) / l / (Math.hypot(q.x - f.x, q.z - f.z) || 1);
        if (off * (0.7 + g.rng() * 0.3) > vv) [vv, b.via] = [off, q];
      }
    }
  },

  think(p, bots) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    if (b.life !== p.tdm.bornT) {
      // (back on their feet: a new mind)
      b.life = p.tdm.bornT;
      b.flag = -1;
      b.ride = 0;
      b.wedge = 0;
      b.lift = undefined;
      b.spot = b.via = b.rush = b.sneak = b.hide = b.out = b.shore = null;
      b.ram = undefined;
      b.low = false;
    }
    const foe = this.hunt(p, bots); // who is in sight, and the dance while shooting (deathmatch.js)
    b.along = null;
    if (this.over || !this.flags.length) return void (b.go = false);
    if (b.flag === undefined || b.flag < 0 || g.time > b.flagT) this.aim(p);
    if (!s.drive && !s.pass && hides(g, p, foe)) return;
    const f = this.flags[b.flag];
    if (s.drive || s.pass) return this.riding(p, f);
    const d = Math.hypot(f.x - s.x, f.z - s.z) + (this.sameFloor(p, f) ? 0 : 60); // (another floor is a way off, however near)
    // one of the vehicles standing by, for a long way (left to people first, if any are near it)
    const wheels = b.role === 'driver' || b.role === 'pilot';
    if (!b.ride && !b.foe && !p.under && d > RIDE_FROM && g.time > (b.noRide || 0)) {
      // (who drives and who flies has made up their mind to. The others get in with somebody who is at the wheel already, or don't)
      if (!wheels && b.lift === undefined) b.lift = b.role !== 'sniper' && b.role !== 'flanker' && g.rng() < 0.45;
      let bd = SEE_RIDE;
      for (const r of this.rides) {
        const e = r.e;
        if (!e || e.removed || e.state !== VSTATE.OK || g.time < (e.badT || 0) || g.vehicles.freeSeat(e) < 0 || !this.mayBoard(p, e) || Math.hypot(e.vx, e.vz) > 1.5) continue;
        const taken = g.vehicles.driver(e);
        if (taken ? !b.lift && !wheels : (VEHICLES[e.vk].fly ? 'pilot' : 'driver') !== b.role) continue;
        if (VEHICLES[e.vk].fly && taken && e.y > g.world.arena.level + 1) continue;
        if (g.vehicles.empty(e) && [...g.players.values()].some((q) => !q.bot && q.alive && q.team === p.team && Math.hypot(q.state.x - e.x, q.state.z - e.z) < 30) && g.time - e.stoodT < 15) continue;
        const q = Math.hypot(e.x - s.x, e.z - s.z);
        if (q < bd) [bd, b.ride] = [q, e.id];
      }
      if (b.ride) b.rideT = g.time + 9;
    }
    if (b.ride) {
      const e = g.ents[b.ride];
      if (!e || e.removed || g.time > b.rideT || g.vehicles.freeSeat(e) < 0 || !this.mayBoard(p, e)) {
        b.ride = 0;
        b.noRide = g.time + 6;
      } else if (g.vehicles.near(p, e)) {
        g.vehicles.act(p, VACT.ENTER, e.id);
        b.ride = 0;
        b.boardT = g.time;
        return;
      } else {
        b.go = b.run = true;
        b.tx = e.x;
        b.tz = e.z;
        return;
      }
    }
    b.low = false;
    if (this.tend(p)) return; // (a medic: to whoever has fallen by them)
    // through a wall that has just come down, all at once
    if (b.rush && !b.foe) {
      const r = b.rush;
      if (g.time > r.t || p.under || Math.hypot(r.x - s.x, r.z - s.z) < 1.8) b.rush = null;
      else if (g.time > r.at) {
        b.go = b.run = true;
        b.tx = r.x;
        b.tz = r.z;
        b.ty = r.y;
        return;
      }
    }
    b.lob = f.on[1 - p.team] > 1 ? f : null; // (worth a grenade)
    if (b.foe) return;
    if (b.sneak) {
      b.go = b.run = true;
      b.along = b.flag;
      b.tx = f.x, b.ty = f.y, b.tz = f.z;
      return;
    }
    // after somebody who has just gone: who likes to
    const seen = b.last ? g.time - b.last.t : 99;
    const chase = b.role === 'rusher' ? 6 : b.role === 'assault' || b.role === 'flanker' ? 2.6 : 0;
    if (seen < chase && d < 70) {
      b.go = b.run = true;
      b.tx = b.last.x;
      b.tz = b.last.z;
      b.ty = b.last.y;
      b.tu = b.last.y < g.world.arena.level - LEVEL_GAP;
      if (Math.hypot(b.tx - s.x, b.tz - s.z) < 2) b.last = null;
      return;
    }
    // hurt, and nobody in sight: down behind something till it is better
    if (p.hp < 45 && seen < 8 && !b.last.heard && b.role !== 'rusher') {
      b.go = false;
      b.low = true;
      b.face ??= s.yaw;
      return;
    }
    if (b.role === 'sniper' || b.role === 'camper') return this.lurk(p, b.flag, f, d);
    if (b.role === 'support' && this.tag(p)) return;
    if (b.via) {
      if (Math.hypot(b.via.x - s.x, b.via.z - s.z) < 5 || g.time > b.flagT - 15) b.via = null;
      else return this.goTo(p, b.via, b.flag);
    }
    if (d > CQ.RADIUS * 0.8) return this.walk(p, b.flag, f);
    // on it: about it from spot to spot until it is theirs, and then on to the next
    const done = f.owner === p.team && Math.abs(f.take) >= 1 && !f.on[1 - p.team];
    if (done && g.time > (b.restT || 0)) {
      if (b.restT && g.time - b.restT < 1) {
        b.restT = 0;
        return this.aim(p);
      }
      b.restT = g.time + (b.role === 'support' ? 9 : 1.5) * (0.4 + g.rng());
    }
    if (!b.stand || g.time > (b.spotT || 0)) {
      const near = this.spots?.[b.flag].near.filter((q) => Math.hypot(q.x - f.x, q.z - f.z) < CQ.RADIUS - 1) || [];
      const at = near.length && g.rng() < 0.7 ? near : g.world.front.flags[b.flag].spawns;
      b.spotT = g.time + 2.5 + g.rng() * 6;
      b.stand = at[Math.floor(g.rng() * at.length)] || f;
      b.watch = Math.atan2(b.stand.x - f.x, b.stand.z - f.z) + Math.PI + (g.rng() - 0.5) * 2.4;
      b.sit = g.rng() < 0.4;
    }
    b.run = false;
    b.face = b.watch;
    b.low = b.sit;
    b.tx = b.stand.x;
    b.tz = b.stand.z;
    b.ty = f.y;
    b.tu = f.under;
    b.go = Math.hypot(b.tx - s.x, b.tz - s.z) > 1.3;
  },
  // along the way everybody knows to flag k, down the stairs or up them where it takes that
  walk(p, k, f) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    b.go = b.run = true;
    b.tx = f.x;
    b.tz = f.z;
    b.ty = f.y;
    b.tu = f.under;
    b.along = k;
    if (g.time < (b.wpT || 0) && b.wp) return;
    b.wpT = g.time + 0.2;
    if (p.under && f.under) return void (b.wp = null); // (the tunnels' own map: Bots.way)
    this.trek(k, s.x, s.z, p.under);
    b.by = this.by;
    b.wp = p.under ? null : this.routes.next(this.by < 0 ? k : this.mouth0 + this.by, s.x, s.z, 9, false, b.wp || {});
  },
  // ...or to a spot off it: by that way till it is near and on the same floor, then as the ground goes
  goTo(p, at, k) {
    const b = p.bot;
    const s = p.state;
    if (!this.sameFloor(p, { under: at.under }) || (Math.hypot(at.x - s.x, at.z - s.z) > 52 && this.trek(k, s.x, s.z, p.under) > 45)) return this.walk(p, k, this.flags[k]);
    b.go = b.run = true;
    b.tx = at.x;
    b.tz = at.z;
    b.ty = at.y;
    b.tu = !!at.under;
  },
  // a sniper or somebody lying in wait: to a spot of their own over a flag, down, and still. A while there, or once they have been
  // found out, and it is another
  lurk(p, k, f, d) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    const far = b.role === 'sniper';
    if (!b.spot || g.time > b.leaveT || (g.time - p.lastDamageT < 1 && b.settled)) {
      const list = this.spots?.[k][far ? 'far' : 'near'] || [];
      const free = list.filter((q) => q !== b.spot && ![...g.players.values()].some((o) => o !== p && o.bot && o.alive && o.bot.spot === q));
      if (b.spot && g.rng() < 0.4) return this.aim(p);
      if (!free.length) return this.walk(p, k, f);
      // (the nearest few)
      free.sort((a, c) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(c.x - s.x, c.z - s.z));
      b.spot = free[Math.floor(g.rng() * Math.min(5, free.length))];
      b.settled = false;
      b.leaveT = Infinity;
    }
    if (Math.hypot(b.spot.x - s.x, b.spot.z - s.z) > 1.3) {
      b.settled = false;
      if (b.leaveT === Infinity && g.time > b.flagT) return this.aim(p);
      return this.goTo(p, b.spot, k);
    }
    if (!b.settled) {
      b.settled = true;
      b.leaveT = g.time + (far ? 25 : 18) + g.rng() * 35;
    }
    b.go = false;
    b.low = true;
    b.face = b.spot.face + Math.sin(g.time * 0.35 + (b.phase || 0)) * (far ? 0.16 : 0.5);
  },
  // support: a few strides behind somebody who is going somewhere. True when there is somebody to go with
  tag(p) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    let m = g.players.get(b.mateId);
    if (!m?.alive || m.team !== p.team || m.state.drive || m.state.pass || g.time > (b.mateT || 0)) {
      m = null;
      let bd = 45;
      for (const q of g.players.values()) {
        if (q === p || !q.alive || q.team !== p.team || q.state.drive || q.state.pass || (this.squads && q.bot?.squad !== b.squad) || (q.bot && !['assault', 'rusher'].includes(q.bot.role))) continue;
        const d = Math.hypot(q.state.x - s.x, q.state.z - s.z) - (q.bot ? 0 : 15);
        if (d < bd) [bd, m] = [d, q];
      }
      b.mateId = m ? m.id : 0;
      b.mateT = g.time + 12 + g.rng() * 14;
      if (!m) return false;
    }
    const d = Math.hypot(m.state.x - s.x, m.state.z - s.z);
    if (d < 5) {
      b.go = false;
      b.low = Math.hypot(m.state.vx, m.state.vz) < 1;
      b.face = m.state.yaw + (b.lane > 0 ? 0.9 : -0.9); // (covering the side they do not look to)
      return true;
    }
    b.go = true;
    b.run = d > 9;
    b.tx = m.state.x - (b.lane || 0);
    b.tz = m.state.z + (b.lane || 0);
    return true;
  },
  // By a cave under the towers and up a hatch into one of them, for some of those who go for a flag in it: { m (the mouth), lad (the ladder) }
  sneaks(p, k) {
    const g = this.g, f = this.flags[k], b = p.bot;
    b.sneak = null;
    if (!(f?.tower >= 0) || p.under || g.rng() > ({ flanker: 0.85, rusher: 0.35, assault: 0.2 }[b.role] || 0)) return;
    const lad = (g.world.ladders || []).findIndex((l) => l.tower === f.tower);
    if (lad < 0) return;
    const s = p.state, L = g.world.ladders[lad], mn = g.mineNav;
    let best = -1, bd = 420;
    mn.portals.forEach((q, m) => {
      const d = this.routes.dist(this.mouth0 + m, s.x, s.z) + mn.fromPortal(m, L.foot.x, L.foot.z) * (q.p.cave ? 0.6 : 1);
      if (q.p.name !== 'East cave' && d < bd) [bd, best] = [d, m];
    });
    if (best >= 0) b.sneak = { m: best, lad, down: false, till: g.time + 150 };
  },
  sneakWay(p) {
    const g = this.g, b = p.bot, s = p.state, S = b.sneak, L = g.world.ladders[S.lad], mn = g.mineNav;
    if (g.time > S.till) b.sneak = null;
    if (s.rope) return unit(0, 0);
    if (p.under) {
      S.down = true;
      if (Math.hypot(L.foot.x - s.x, L.foot.z - s.z) < 1.5) {
        b.ropeUp = true;
        g.roping.board(p, S.lad, false);
        return unit(0, 0);
      }
      return mn.dir(s.x, s.z, L.foot.x, L.foot.z, _w) ? _w : unit(L.foot.x - s.x, L.foot.z - s.z);
    }
    if (S.down) {
      b.sneak = null; // (up in it)
      return undefined;
    }
    const m = mn.portals[S.m], q = m.p, at = (s.x - q.x) * q.dx + (s.z - q.z) * q.dz, off = Math.abs((s.z - q.z) * q.dx - (s.x - q.x) * q.dz);
    if ((at > -3.8 && off < 2) || Math.hypot(m.out.x - s.x, m.out.z - s.z) < 2.5) return unit(m.in.x - s.x, m.in.z - s.z);
    const n = this.routes.next(this.mouth0 + S.m, s.x, s.z, 9, false, (S.wp ||= {}));
    return n ? unit(n.x - s.x, n.z - s.z) : unit(m.out.x - s.x, m.out.z - s.z);
  },
  // the tower (x, z) is in, or null
  towerAt(x, z, pad = 0) {
    for (const t of this.towers || []) if (t.has(x, z, pad)) return t;
    return null;
  },
  // The way in a tower of the big map (towernav.js): through its rooms to where it is wanted, up or down by stair or lift, or out of it.
  // undefined: it is in none, or this is no matter of a tower's
  wayInside(p) {
    const b = p.bot, s = p.state;
    const T = this.towerAt(s.x, s.z);
    if (!T || s.y < T.T.y0 - 1.5) return undefined;
    // (a flag comes before the last step on the way to it)
    const f = b.along === null || b.along === undefined ? null : this.flags[b.along] || this.goals?.[b.along];
    const [x, y, z] = f ? [f.x, f.y, f.z] : [b.tx, b.ty ?? s.y, b.tz];
    const there = T.has(x, z) && !(f && f.under) && y > T.T.y0 - 1.5;
    if (!there && s.y < T.T.y0 + 0.4) return undefined; // (on its ground floor the ground's own map has it)
    const w = T.dir(s.x, s.y, s.z, x, y, z, !there, (b.inW ||= { x: 0, z: 0, m: 0, lift: -1 }));
    if (!w) return T.late ? unit(b.inW.x, b.inW.z) : undefined;
    if (!there && w.m < 0.8) return undefined; // (at the door: the ground's own map has it from here)
    if (w.lift >= 0 && this.g.time > (b.liftT || 0)) {
      b.liftT = this.g.time + 0.4;
      this.lifts.ask(p, w.lift);
    }
    if (w.lift >= 0 && Math.hypot(T.T.lift.x - s.x, T.T.lift.z - s.z) < 0.4) return unit(0, 0);
    _w.x = w.x;
    _w.z = w.z;
    return _w;
  },
  // the way to walk, for one that is on its way to a flag (Bots.way); undefined: as anybody finds theirs
  way(p) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    if (b.sneak) return this.sneakWay(p);
    if (this.towers?.length) {
      const w = this.wayInside(p);
      if (w) return w;
    }
    if (b.along === null || b.along === undefined) return undefined;
    const f = this.flags[b.along] || this.goals?.[b.along];
    if (!this.sameFloor(p, f) && b.by >= 0) {
      // the stairs: to the spot at this end of them, and straight through the mouth
      const m = g.mineNav.portals[b.by];
      const q = m.p;
      if (q.lift) {
        // (into the car, and still in it till it has gone)
        const dx = q.x - s.x, dz = q.z - s.z, d = Math.hypot(dx, dz);
        if (d < 0.45) return unit(0, 0);
        if (d < 3.2 && Math.abs(dx * q.dz - dz * q.dx) < 0.7) return unit(dx, dz);
        if (p.under) return g.mineNav.dir(s.x, s.z, q.x, q.z, _w) ? _w : unit(dx, dz);
        if (d < 3.2) return unit(q.x + q.dx * 2.4 - s.x, q.z + q.dz * 2.4 - s.z); // (round to its door)
      }
      const at = (s.x - q.x) * q.dx + (s.z - q.z) * q.dz;
      const off = Math.abs((s.z - q.z) * q.dx - (s.x - q.x) * q.dz);
      const [here, there] = p.under ? [m.in, m.out] : [m.out, m.in];
      if (at > -3.8 && at < 3.2 && off < 2) return unit(there.x - s.x, there.z - s.z);
      if (p.under) return g.mineNav.dir(s.x, s.z, here.x, here.z, _w) ? _w : unit(here.x - s.x, here.z - s.z);
      if (Math.hypot(here.x - s.x, here.z - s.z) < 2.5) return unit(here.x - s.x, here.z - s.z);
    }
    if (!b.wp || p.under) return undefined;
    const dx = b.wp.x - s.x, dz = b.wp.z - s.z;
    if (Math.hypot(dx, dz) < 0.5) {
      b.wpT = 0;
      return undefined;
    }
    return unit(dx, dz);
  },

  // in a seat: out of it once there is a flag to take, or when it is going nowhere
  riding(p, f) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    b.go = false;
    const e = g.vehicles.of(p);
    if (!e) return;
    const drop = this.drops[b.flag];
    const d = Math.hypot(drop.x - e.x, drop.z - e.z);
    const fly = VEHICLES[e.vk].fly;
    if (s.drive) {
      if (!fly && !(b.ram > g.time) && ((d < 11 && Math.hypot(e.vx, e.vz) < 3) || b.wedge > 2)) {
        b.noRide = g.time + 15;
        if (b.wedge > 2) e.badT = g.time + 40; // (no bot gets into that one again for a while)
        b.wedge = 0;
        return g.vehicles.act(p, VACT.EXIT, 0);
      }
      if (fly && f.owner === p.team && !f.on[1 - p.team] && d < ORBIT + 15 && g.time > (b.moveT || 0)) {
        b.moveT = g.time + 8;
        this.aim(p);
      }
      return;
    }
    const pilot = g.vehicles.driver(e);
    if (pilot?.bot) b.flag = pilot.bot.flag;
    // (carried by nobody, or set down)
    if (!fly && ((!pilot && Math.hypot(e.vx, e.vz) < 2 && g.time - b.boardT > 6) || (Math.hypot(e.vx, e.vz) < 2 && g.time - b.boardT > 6 && d < 25))) g.vehicles.act(p, VACT.EXIT, 0);
    // (over where they are going: out of the door, and down by parachute)
    if (fly && pilot && d < 16 && f.owner !== p.team && e.y - g.world.arena.level > 9 && b.role !== 'sniper') return g.vehicles.act(p, VACT.EXIT, 0);
    if (fly && !pilot && g.time - b.boardT > 5) g.vehicles.act(p, VACT.EXIT, 0);
  },

  // the buttons of a bot at the controls, and where it looks: { btn, yaw, pitch }
  steer(p) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    const e = g.vehicles.of(p);
    const out = (b.hands ||= { btn: 0, yaw: 0, pitch: 0 });
    out.btn = 0;
    out.yaw = s.dyaw;
    out.pitch = 0;
    if (!e || this.over || !this.flags.length || b.flag < 0 || b.flag === undefined) return out;
    const f = this.drops[b.flag];
    if (VEHICLES[e.vk].jet) return this.flyJet(p, e, f, out);
    // (a moment for whoever else is coming)
    if (g.time - b.boardT < 3.5 && g.vehicles.freeSeat(e) > 0) return VEHICLES[e.vk].fly && e.y > g.world.arena.level + 3 ? this.fly(p, e, f, out) : out;
    return VEHICLES[e.vk].fly ? this.fly(p, e, f, out) : this.driveTo(p, e, f, out);
  },
  driveTo(p, e, f, out) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    const vf = -s.vx * Math.sin(s.dyaw) - s.vz * Math.cos(s.dyaw);
    if (g.time < (b.backT || 0)) {
      out.btn = BTN.BACK | (b.backTurn > 0 ? BTN.RIGHT : BTN.LEFT);
      return out;
    }
    if (Math.abs(vf) > 1) b.rollT = g.time;
    else if (g.time - (b.rollT || g.time) > 1.6) {
      // nose against something: back, turning, and at it again
      b.backT = g.time + 1.3;
      b.rollT = g.time + 1.3;
      b.backTurn = g.rng() < 0.5 ? 1 : -1;
      b.wedge = (b.wedge || 0) + 1;
      return out;
    }
    if (!b.rollT) b.rollT = g.time;
    const d = Math.hypot(f.x - s.x, f.z - s.z);
    // (some do not stop at the door: foot down, at the flag, through whatever is in between)
    const F = this.flags[b.flag];
    if (b.ram === undefined && !F.under && d < 34 && vf > 6) b.ram = F.owner !== p.team && g.rng() < 0.65 ? g.time + 5 : 0;
    if (b.ram > g.time) {
      const to = Math.hypot(F.x - s.x, F.z - s.z);
      const off = wrapAngle(Math.atan2(-(F.x - s.x), -(F.z - s.z)) - s.dyaw);
      if (to > 5 && (vf > 1.5 || b.ram - g.time > 4.2)) {
        out.btn = (Math.abs(off) < 1.1 || vf < 5 ? BTN.FWD : 0) | (off > 0.05 ? BTN.LEFT : off < -0.05 ? BTN.RIGHT : 0);
        b.rollT = g.time;
        return out;
      }
      b.ram = 0;
      b.wedge = 9; // (out, wherever it has got to)
      out.btn = BTN.JUMP;
      return out;
    }
    if (d < 8) {
      out.btn = vf > 1 ? BTN.BACK : BTN.JUMP;
      return out;
    }
    if (g.time > (b.wpT || 0) || !b.wp) {
      b.wp = this.routes.next(b.flag, s.x, s.z, 7 + Math.round(Math.max(0, vf) * 0.55), true, b.wp || {});
      b.wpT = g.time + 0.1;
    }
    if (!b.wp) {
      b.wedge = 9;
      return out;
    }
    let turn = wrapAngle(Math.atan2(-(b.wp.x - s.x), -(b.wp.z - s.z)) - s.dyaw);
    // (somebody of theirs in front of the bonnet)
    const foe = b.foe ? g.ents[b.foe] : null;
    if (foe?.alive && !foe.state.drive && !foe.state.pass && Math.abs(foe.state.y - s.y) < 1.5) {
      const off = wrapAngle(Math.atan2(-(foe.state.x - s.x), -(foe.state.z - s.z)) - s.dyaw);
      if (Math.abs(off) < 0.6 && Math.hypot(foe.state.x - s.x, foe.state.z - s.z) < 32 && g.nav.segClear(s.x, s.z, foe.state.x, foe.state.z)) turn = off;
    }
    if (turn > 0.06) out.btn |= BTN.LEFT;
    else if (turn < -0.06) out.btn |= BTN.RIGHT;
    // (a corner further on: slow for it, over open country)
    if (g.world.turbines && g.time > (b.farT || 0)) {
      b.farT = g.time + 0.3;
      const q = this.routes.next(b.flag, s.x, s.z, 34, true, (b.farWp ||= {}));
      b.bend = q ? Math.abs(wrapAngle(Math.atan2(-(q.x - s.x), -(q.z - s.z)) - Math.atan2(-(b.wp.x - s.x), -(b.wp.z - s.z)))) : 0;
    }
    const most = Math.abs(turn) > 0.9 ? 4 : Math.abs(turn) > 0.35 ? 8 : d < 35 ? 9 : b.bend > 0.45 ? 8 : 16;
    if (vf < most) out.btn |= BTN.FWD;
    else if (vf > most + 2.5) out.btn |= BTN.BACK;
    return out;
  },
  // a jet: off the strip, then runs at whatever of theirs is in the air, else at who holds the flag, and away and round again
  flyJet(p, e, f, out) {
    const g = this.g, b = p.bot, s = p.state;
    const over = s.y - g.world.heightAt(s.x, s.z), sp = Math.hypot(s.vx, s.vy, s.vz);
    out.btn = BTN.FWD;
    if (over < 14) {
      out.pitch = 0.32;
      return out;
    }
    let to = null, bd = 900;
    for (const q of g.vehicles.list) {
      if (q === e || q.removed || q.state !== VSTATE.OK || !VEHICLES[q.vk].fly || g.vehicles.empty(q) || this.sideOf(q) === p.team) continue;
      const d = Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z);
      if (d < bd && q.y > g.world.arena.level + 5) [bd, to] = [d, { x: q.x + (q.vx * d) / 900, y: q.y, z: q.z + (q.vz * d) / 900, sky: true }];
    }
    if (!to) {
      const foe = b.foe ? g.ents[b.foe] : null;
      to = foe?.alive ? { x: foe.state.x, y: foe.state.y, z: foe.state.z } : { x: f.x, y: g.world.heightAt(f.x, f.z), z: f.z };
    }
    const dx = to.x - s.x, dy = to.y - s.y - 1.5, dz = to.z - s.z, flat = Math.hypot(dx, dz), d = Math.hypot(flat, dy);
    if (g.time < (b.outT || 0) || over < 48 || (!to.sky && flat < 170)) {
      // away from it, and up
      if (g.time > (b.outT || 0)) {
        b.outT = g.time + 5 + g.rng() * 4;
        b.outYaw = s.dyaw + (g.rng() - 0.5) * 1.2;
      }
      out.yaw = b.outYaw;
      out.pitch = over < 90 ? 0.55 : 0.1;
      return out;
    }
    out.yaw = Math.atan2(-dx, -dz);
    out.pitch = Math.atan2(dy, flat);
    const off = Math.abs(wrapAngle(out.yaw - s.dyaw)), climb = Math.asin(Math.max(-1, Math.min(1, s.vy / Math.max(1, sp))));
    if (d < 520 && off < 0.14 && Math.abs(out.pitch - climb) < 0.16) {
      out.btn |= BTN.HORN;
      if (!to.sky && d < 380 && g.rng() < 0.2) out.btn |= BTN.ALT;
    }
    // (with a hand's shake)
    out.yaw += Math.sin(g.time * 2.3 + p.id) * 0.02;
    out.pitch += Math.sin(g.time * 1.7 + p.id) * 0.015;
    return out;
  },
  // up, over to the flag above every roof, and round it low enough for who is with it to shoot. Its rockets go at who it sees
  fly(p, e, f, out) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    const over = s.y - g.world.arena.level;
    let tx = f.x, tz = f.z, tall = CRUISE;
    const d = Math.hypot(tx - s.x, tz - s.z);
    const vf = -s.vx * Math.sin(s.dyaw) - s.vz * Math.cos(s.dyaw);
    if (d < ORBIT * 2) {
      const a = Math.atan2(s.x - tx, s.z - tz) + 0.7;
      tx += Math.sin(a) * ORBIT;
      tz += Math.cos(a) * ORBIT;
      tall = CRUISE - (CRUISE - LOW) * (g.world.staticGrid.query(s.x + s.vx * 1.6, s.z + s.vz * 1.6, 8, []).some((c) => c.y1 > g.world.arena.level + LOW - 4) ? 0 : 1);
    }
    if (over < tall - 1.5) out.btn |= BTN.JUMP;
    else if (over > tall + 2.5) out.btn |= BTN.CROUCH;
    const foe = b.foe ? g.ents[b.foe] : null;
    const to = foe?.alive ? foe.state : null;
    // (somebody ahead and below: a run at them)
    if (to && over > 12) {
      const aim = wrapAngle(Math.atan2(-(to.x - s.x), -(to.z - s.z)) - s.dyaw);
      const flat = Math.hypot(to.x - s.x, to.z - s.z);
      out.yaw = s.dyaw + aim;
      out.pitch = Math.atan2(to.y + 0.6 - e.y - 1.5, flat);
      if (aim > 0.08) out.btn |= BTN.LEFT;
      else if (aim < -0.08) out.btn |= BTN.RIGHT;
      if (flat > 28 && Math.abs(aim) < 0.8) out.btn |= BTN.FWD;
      if (Math.abs(aim) < 0.3 && b.sees && g.time > (b.podT || 0)) {
        out.btn |= BTN.HORN;
        b.podT = g.time + 0.5 + g.rng() * 0.9;
      }
      return out;
    }
    // (nobody to shoot at: a wall in front of whoever holds the flag inside, when a rocket would open it)
    const F = this.flags[b.flag];
    if (!F.under && F.owner !== p.team && d < 75 && over > 10 && g.time > (b.podT || 0)) {
      b.podT = g.time + 0.6;
      const wx = F.x - s.x, wy = F.y + 1.4 - e.y - 0.7, wz = F.z - s.z;
      const l = Math.hypot(wx, wy, wz);
      raycastWorld(g.world, s.x, e.y + 0.7, s.z, wx / l, wy / l, wz / l, l, _ray);
      const aim = wrapAngle(Math.atan2(-wx, -wz) - s.dyaw);
      if (_ray.col && g.world.breach?.indexOf.has(_ray.col)) {
        if (Math.abs(aim) < 0.5) {
          out.yaw = s.dyaw + aim;
          out.pitch = Math.atan2(wy, Math.hypot(wx, wz));
          out.btn |= BTN.HORN;
          b.podT = g.time + 3 + g.rng() * 5;
          return out;
        }
        out.btn |= aim > 0 ? BTN.LEFT : BTN.RIGHT;
        return out;
      }
    }
    const turn = wrapAngle(Math.atan2(-(tx - s.x), -(tz - s.z)) - s.dyaw);
    if (turn > 0.07) out.btn |= BTN.LEFT;
    else if (turn < -0.07) out.btn |= BTN.RIGHT;
    if (over > 16 || (over > 4 && vf < 3)) if (Math.abs(turn) < 1 && vf < (d < ORBIT * 2 ? 10 : 25)) out.btn |= BTN.FWD;
    return out;
  },
};
