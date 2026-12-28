// What a match is remembered by (Deathmatch.record): what each person in it did, counted as it happens. It goes three ways:
//   - to what they unlock (achievements.js): a count for every kill by its kind, a medal for what was seen to happen
//   - to the ranking (stats.js BOARD_STATS: pkills, pheads, pwins, previves)
//   - as the match ends, to the database as one record (matchstore.js 'pvp'), which the stats page is made from (publicstats.js)
// Bots are counted by nobody. An admin with a power on (commands.js POWERS) unlocks and is remembered as anybody is; only the ranking against
// the other players leaves it out.
import { ITEM, ITEM_DEFS } from '../shared/defs.js';
import { KILL_FEATS, KILL_COUNT, GUN_COUNT, LONG_SHOT } from '../shared/achievements.js';
import { MODE } from '../shared/deathmatch.js';
import { POWERS } from './game/commands.js';

const NAME = Object.fromEntries(Object.entries(ITEM).map(([k, v]) => [v, k.toLowerCase()]));
const MODES = { [MODE.TDM]: 'tdm', [MODE.FFA]: 'ffa', [MODE.CONQUEST]: 'areas', [MODE.VALLEY]: 'conquest', [MODE.BOMB]: 'snd', [MODE.COMMAND]: 'command', [MODE.PATROL]: 'patrol' };
const FAR = 80; // m: the postcard
const weaponName = (w) => (ITEM_DEFS[w] ? NAME[w] : 'other');

export class PvpRecord {
  constructor(match) {
    this.m = match;
    this.g = match.g;
    this.clear();
  }
  clear() {
    this.t0 = this.g.time;
    this.rows = new Map(); // player id -> what they have done (kept when they leave)
  }
  // theirs, or null for somebody who is not counted
  of(p) {
    if (!p || p.bot || !p.tdm || this.m.over > 0) return null;
    let r = this.rows.get(p.id);
    if (!r) {
      r = { userId: p.account || null, guestKey: p.account ? null : p.guestKey || null, name: p.name, from: this.g.time, kills: 0, deaths: 0, heads: 0, revives: 0, flags: 0, shots: 0, hits: 0, streak: 0, bestStreak: 0, bestMulti: 0, longest: 0, w: {} };
      this.rows.set(p.id, r);
    }
    r.to = this.g.time;
    r.points = p.tdm.pts || 0;
    return r;
  }
  gun(r, weapon) {
    const k = weaponName(weapon);
    return (r.w[k] ||= { kills: 0, heads: 0, shots: 0, hits: 0 });
  }
  count(p, stat, n = 1) {
    this.g.ach.bump(p, stat, n);
  }
  board(p, stat, n = 1) {
    if (POWERS.some((k) => p[k])) return;
    this.g.records.bump(p.rec, stat, n);
  }

  shot(p, weapon) {
    const r = this.of(p);
    if (!r) return;
    r.shots++;
    this.gun(r, weapon).shots++;
  }
  hit(p, weapon) {
    const r = this.of(p);
    if (!r) return;
    r.hits++;
    this.gun(r, weapon).hits++;
  }
  // q is dead, whoever did it (by: null for nobody of the other side)
  fell(q, by) {
    const r = this.of(q);
    if (!r) return;
    r.deaths++;
    r.streak = 0;
    r.by = by ? by.id : 0;
  }
  // by has put q down: before it is counted for the score, since that may end the match
  kill(by, q, weapon, head, multi) {
    const r = this.of(by);
    if (!r) return;
    const g = this.g, ach = g.ach, a = by.state, b = q.state;
    r.kills++;
    this.count(by, 'pkills');
    this.board(by, 'pkills');
    const w = this.gun(r, weapon);
    w.kills++;
    if (head) {
      r.heads++;
      w.heads++;
      this.count(by, 'pheads');
      this.board(by, 'pheads');
    }
    if (GUN_COUNT[weapon]) this.count(by, GUN_COUNT[weapon]);
    if (KILL_COUNT[weapon]) this.count(by, KILL_COUNT[weapon]);
    if (KILL_FEATS[weapon]) ach.feat(by, KILL_FEATS[weapon]);
    const far = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (by.alive) {
      if (far > r.longest) r.longest = far;
      if (far >= LONG_SHOT) this.count(by, 'klong');
      if (far >= FAR) ach.feat(by, 'long_80');
      if (++r.streak > r.bestStreak) r.bestStreak = r.streak;
      if (r.streak === 5) ach.feat(by, 'streak_5');
      if (r.streak === 10) ach.feat(by, 'streak_10');
    } else ach.feat(by, 'nailed_it');
    if (multi > r.bestMulti) r.bestMulti = multi;
    if (multi === 2) this.count(by, 'pmulti');
    if (multi === 3) ach.feat(by, 'triple');
    if (multi === 4) ach.feat(by, 'quadra');
    if (multi === 5) ach.feat(by, 'penta');
    if (r.by === q.id) {
      r.by = 0;
      ach.feat(by, 'payback');
    }
    // (one blast is one tick)
    if (weapon === ITEM.GRENADE) {
      r.fragN = r.fragT === g.tick ? r.fragN + 1 : 1;
      r.fragT = g.tick;
      if (r.fragN === 3) ach.feat(by, 'frag_3');
    }
    if (r.kills === 20) ach.feat(by, 'match_20');
  }
  revived(by) {
    const r = this.of(by);
    if (!r) return;
    this.count(by, 'previves');
    this.board(by, 'previves');
    if (++r.revives === 3) this.g.ach.feat(by, 'revive_3');
  }
  took(p) {
    const r = this.of(p);
    if (!r) return;
    r.flags++;
    this.count(p, 'pflags');
  }

  // The match is over (called before m.over says so). won: a team, or whoever won a free-for-all; last: who got the kill that ended it
  end(won, last) {
    const g = this.g, m = this.m, best = m.mvp();
    if (last && this.of(last)) g.ach.feat(last, 'last_word');
    const players = [];
    for (const p of g.players.values()) {
      const r = this.of(p);
      if (!r || !(r.kills + r.deaths > 2)) continue; // (whoever only just came in has not played it)
      r.won = (m.ffa ? p.id : p.team) === won;
      r.mvp = best === p;
      this.count(p, 'pmatch');
      if (r.won) {
        this.count(p, 'pwins');
        this.board(p, 'pwins');
      }
      if (r.mvp) this.count(p, 'pmvp');
    }
    for (const r of this.rows.values()) {
      if (!(r.kills + r.deaths + r.shots)) continue;
      const { from, to, w, by, streak, fragN, fragT, ...rest } = r;
      players.push({ won: false, mvp: false, ...rest, seconds: Math.round(to - from), longest: Math.round(r.longest), weapons: w });
    }
    const sink = g.track.sink;
    if (!sink || !players.length) return;
    sink({
      k: 'pvp',
      endedAt: Date.now(),
      mode: MODES[m.mode] || 'tdm',
      seconds: Math.round(this.g.time - this.t0),
      people: players.length,
      bots: [...g.players.values()].filter((p) => p.bot).length,
      won: m.ffa ? -1 : won,
      score: m.ffa ? [0, 0] : m.score.map((n) => Math.max(0, Math.round(n))),
      players,
    });
  }
}
