// What the bots make of Search and Destroy (server/bombmatch.js; their hands and feet: bothands.js). Laid onto BombMatch.
//
// Each round the attackers settle on a site: most come at it by its wide way, two through the hall, one hangs back or goes to look at the other. They
// gather outside and go in together, whoever has the bomb a step behind; armed, they spread out and wait for whoever comes for it. If a
// person has it, they go where they go. The defenders split three and three with two in the hall, wait behind the ways in, go over to
// the other site when that is where it is, and one of them cuts it while the others watch.
import { SND, PH, BOMB, DOING } from '../shared/bomb.js';
import { hides } from './botsense.js';

const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const bombBots = {
  // a round is about to begin: who goes where
  brief() {
    const g = this.g, P = g.world.arena.bomb, rng = g.rng;
    // (the site that has worked, rather)
    // and when: straight in, after a while, or late, once those who wait have grown restless - and then maybe at the other site after all
    const how = rng(), go = how < 0.35 ? 8 + rng() * 8 : how < 0.8 ? 20 + rng() * 22 : 48 + rng() * 32;
    this.seenOne = this.seenK = -1;
    this.plan = { site: rng() < 0.5 ? 0 : 1, go, fake: rng() < 0.3, turn: go > 30 && rng() < 0.4 ? go - 17 : 0 };
    const bots = (team) => [...g.players.values()].filter((p) => p.bot && p.team === team).sort(() => rng() - 0.5);
    bots(this.atk).forEach((p, k) => {
      p.bot.sd = { way: k < 4 ? 0 : k < 6 ? 2 : k === 6 ? 1 : 0, lurk: k === 6, step: 0, keep: k };
      if (p.bot.role === 'camper') p.bot.sd.late = 3;
    });
    bots(1 - this.atk).forEach((p, k) => {
      const site = k < 3 ? 0 : k < 6 ? 1 : k === 6 ? 2 : Math.floor(rng() * 2);
      p.bot.sd = { site, spot: site === 2 ? Math.floor(rng() * P.mid.length) : k % 3 === 2 && k < 6 ? 3 + Math.floor(rng() * 3) : k % 3, keep: k };
    });
  },
  think(p, bots) {
    const b = p.bot;
    if (!b.sd) b.sd = { site: p.id & 1, spot: p.id % 3, way: p.id % 3, step: 0, keep: p.id % 6 };
    const foe = this.hunt(p, bots);
    const a = p.tdm.arm;
    // (hands on it: nothing but somebody right there takes them off it - and with seconds left not even that)
    if (a) {
      const hurry = a.what === DOING.CUT && this.g.timeLeft < SND.CUT - a.t + 5;
      if (foe && !hurry && near(foe.state, p.state) < 14) this.hands(p, false);
      else return this.stay(p);
    }
    if (this.early(p)) return this.defend(p, null);
    if (this.phase === PH.PREP || this.phase === PH.END) return void ((b.go = false), (b.face = p.state.yaw));
    if (hides(this.g, p, foe) && !(this.bomb.is === BOMB.SET && p.team !== this.atk && this.g.timeLeft < 18)) return;
    if (p.team === this.atk) this.attack(p, foe);
    else this.defend(p, foe);
  },
  stay(p) {
    const b = p.bot;
    b.foe = 0;
    b.sees = b.go = b.run = false;
    b.last = null;
    b.low = true;
    b.face = Math.atan2(p.state.x - this.bomb.x, p.state.z - this.bomb.z);
    if (this.bomb.is !== BOMB.SET) b.face = p.state.yaw;
  },
  // on to a spot; there: down behind it, looking at [lx, lz]. True once there
  // (up: on the second storey)
  hold(p, x, z, lx, lz, up = 0) {
    const b = p.bot, s = p.state;
    const { level, up: over } = this.g.world.arena;
    b.ty = up && over ? over.y : level;
    if (Math.hypot(x - s.x, z - s.z) > 1.1 || Math.abs(s.y - b.ty) > 1.5) {
      b.go = true;
      b.tx = x;
      b.tz = z;
      b.low = false;
      return false;
    }
    b.go = b.run = false;
    b.low = !up;
    if (!b.foe) b.face = Math.atan2(-(lx - s.x), -(lz - s.z)) + Math.sin(this.g.time * 0.5 + p.id) * 0.16;
    return true;
  },
  walk(p, x, z, run = true, y = this.g.world.arena.level) {
    const b = p.bot;
    b.go = true;
    b.run = run && !b.foe;
    b.low = false;
    b.tx = x;
    b.tz = z;
    b.ty = y;
  },
  // somebody it has just lost sight of, near enough to go after
  chase(p, far) {
    const b = p.bot, l = b.last;
    if (!l || this.g.time - l.t > 3.5 || near(l, p.state) > far) return false;
    if (near(l, p.state) < 1.6 && Math.abs((l.y ?? p.state.y) - p.state.y) < 2) return void (b.last = null), false;
    this.walk(p, l.x, l.z, true, l.y);
    return true;
  },

  attack(p, foe) {
    const g = this.g, b = p.bot, B = this.bomb, P = g.world.arena.bomb, sd = b.sd;
    const t = SND.TIME - g.timeLeft, s = p.state;
    if (foe && B.by !== p.id) return void (b.go = false);
    if (B.is === BOMB.SET) {
      const k = P.plan[B.site].keep[sd.keep % 6];
      if (this.chase(p, 7)) return;
      return void this.hold(p, ...k);
    }
    const mine = B.is === BOMB.CARRIED && B.by === p.id;
    if (B.is === BOMB.DOWN) {
      // the nearest to it goes for it; the others go on with what they were at
      const first = this.closest(this.atk, B);
      if (first === p) return this.walk(p, B.x, B.z);
    }
    // a person has it: to where they are going
    const c = B.is === BOMB.CARRIED ? g.players.get(B.by) : null;
    if (c && !c.bot && t > 6) {
      const d = P.sites.map((q) => near(q, c.state));
      if (Math.min(...d) < 24) this.plan.site = d[0] < d[1] ? 0 : 1;
    }
    if (this.plan.turn && t > this.plan.turn) (this.plan.turn = 0), (this.plan.site = 1 - this.plan.site);
    const site = sd.lurk && this.plan.fake && !mine && t < this.plan.go + 6 ? 1 - this.plan.site : this.plan.site;
    if (sd.to !== site) (sd.to = site), (sd.step = 0);
    const S = P.sites[site], way = P.plan[site].ways[sd.way];
    const inside = near(S, s) < 9;
    if (mine) {
      if (near(S, s) < SND.SITE - 1.2) {
        if (!foe && this.could(p) === DOING.ARM) {
          b.go = false;
          this.hands(p, true);
        }
        return;
      }
      if (inside && !foe) return this.walk(p, S.x + (p.id % 3 - 1) * 0.5, S.z + 0.9);
    }
    if (foe) return void (b.go = false);
    if (this.chase(p, inside ? 10 : 6)) return;
    // up to the last spot outside, there until it is time, and in
    const go = t > this.plan.go + (sd.late || 0) + (mine ? 1.6 : 0) || g.timeLeft < 45;
    const last = way.length - 1;
    if (sd.step >= last && !go) {
      // (each a place of their own about it)
      const [x, z] = way[last - 1], a = sd.keep * 2.4, r = 0.9 + (sd.keep % 3) * 0.5, ox = x + Math.cos(a) * r, oz = z + Math.sin(a) * r;
      const free = !g.nav.isBlocked(ox, oz) && g.nav.segClear(x, z, ox, oz);
      return void this.hold(p, free ? ox : x, free ? oz : z, ...way[last].slice(0, 2));
    }
    if (sd.step <= last) {
      const [x, z] = way[sd.step];
      // (not all of them on the one spot)
      const o = sd.step < last - 1 ? ((p.id % 5) - 2) * 0.5 : 0;
      if (Math.hypot(x + o - s.x, z - s.z) < 1.5 || (inside && sd.step < last)) sd.step++;
      else return this.walk(p, x + o, z, sd.step < last - 1 || go);
    }
    if (mine) return this.walk(p, S.x, S.z + 0.9);
    // in: over it, and then a place to look out from
    const k = P.plan[site].keep[sd.keep % 6];
    this.hold(p, ...k);
  },

  defend(p, foe) {
    const g = this.g, b = p.bot, B = this.bomb, P = g.world.arena.bomb, sd = b.sd, s = p.state;
    if (B.is === BOMB.SET) {
      const left = g.timeLeft, S = P.sites[B.site];
      const hand = [...g.players.values()].find((q) => q.alive && q.tdm?.arm?.what === DOING.CUT);
      const first = hand || this.closest(1 - this.atk, B);
      const alone = this.up(this.atk) === 0;
      if (first === p && (!foe || left < SND.CUT + 4)) {
        if (near(B, s) < SND.REACH - 0.35) {
          b.go = false;
          b.foe = left < SND.CUT + 4 ? 0 : b.foe;
          if (this.could(p) === DOING.CUT && (alone || left < 22 || g.time - (b.quietT || 0) > 1.2)) this.hands(p, true);
          return;
        }
        if (near(B, s) > 5) b.quietT = g.time;
        return this.walk(p, B.x, B.z);
      }
      if (foe) return void ((b.go = false), (b.quietT = g.time));
      if (this.chase(p, 9)) return;
      // (the others: round it, looking out)
      const k = P.plan[B.site].hold[sd.keep % 6];
      if (near(S, s) > 12) return this.walk(p, S.x + ((p.id % 3) - 1) * 2.2, S.z - 3 - (p.id % 2) * 1.5);
      return void this.hold(p, ...k);
    }
    if (foe) return void (b.go = false);
    // it has been seen at the other site (two of them at least, by anybody): over there, all but one
    const at = this.seenAt();
    // (those in the middle go at the first of them)
    if (sd.site === 2 && this.seenOne >= 0) (sd.site = this.seenOne), (sd.spot = sd.keep % 6);
    if (at >= 0 && at !== sd.site && !(sd.keep % 3 === 0 && sd.site !== 2)) (sd.site = at), (sd.spot = sd.keep % 6);
    if (this.chase(p, b.role === 'rusher' || b.role === 'flanker' ? 14 : 6)) return;
    const k = sd.site === 2 ? P.mid[sd.spot % P.mid.length] : P.plan[sd.site].hold[sd.spot % 6];
    // (not in the one spot all round)
    if (this.hold(p, ...k) && g.time > (sd.moveT ||= g.time + 14 + g.rng() * 22) && this.g.timeLeft > 20) {
      sd.moveT = 0;
      sd.spot = Math.floor(g.rng() * 6);
    }
  },
  // the site at which the most of the attackers are in somebody's sight just now, or -1
  seenAt() {
    const g = this.g;
    if ((this.seenT || 0) > g.time) return this.seenK;
    this.seenT = g.time + 0.5;
    const n = [0, 0], S = g.world.arena.bomb.sites;
    const seen = new Set();
    for (const q of g.players.values()) if (q.bot && q.alive && q.team !== this.atk && q.bot.foe) seen.add(q.bot.foe);
    for (const id of seen) {
      const f = g.players.get(id);
      if (f) for (const k of [0, 1]) if (near(S[k], f.state) < 34) n[k]++;
    }
    this.seenOne = n[0] + n[1] ? (n[0] >= n[1] ? 0 : 1) : -1;
    return (this.seenK = Math.max(...n) < 1 ? -1 : n[0] >= n[1] ? 0 : 1);
  },
  // the bot of a side that is nearest to it
  closest(team, at) {
    let best = null, bd = Infinity;
    for (const p of this.g.players.values()) {
      if (!p.bot || !p.alive || p.team !== team) continue;
      const d = near(p.state, at) - (p.bot.first ? 3 : 0);
      if (d < bd) [bd, best] = [d, p];
    }
    for (const p of this.g.players.values()) if (p.bot && p.team === team) p.bot.first = p === best;
    return best;
  },
};
