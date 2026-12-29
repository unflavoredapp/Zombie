// The stats page (/stats, client/stats/): what the matches people play against each other say about the game as a whole
// (migrations/029: pvp_matches, pvp_players - server/pvprecord.js), with who plays and when from the match store's own
// tables (002_matches.sql), and a part only an admin sees.
//
//   publicView(range)  totals since the first match, a series a day over the range, records, breakdowns
//   adminView(range)   who comes back, how long they stay, signups, the server's health, each deploy's matches
//
// range: '7d' | '30d' | '90d' | 'all'. Days are UTC days. Each answer is kept for a while (TTL_MS) and asked for once
// however many pages ask at the same time, so the page costs the database one round of queries a minute.
// Names on it are the names players play under, as the leaderboard shows them; no game codes but those of the public
// games running now (which /api/games lists anyway), no account ids, no guest keys.
import { ITEM, ITEM_DEFS, ZTYPE, ZOMBIE_DEFS } from '../shared/defs.js';
import { PVP_CAP, pvpInfo, pvpNeed, rankOf, rankFrom } from '../shared/pvp.js';
import { DIFFICULTIES } from '../shared/difficulty.js';

export const RANGES = { '7d': 7, '30d': 30, '90d': 90, all: null };
const TTL_MS = 60_000;
const ADMIN_TTL_MS = 30_000;
// who a player is across matches: their account, else their browser's key, else their name (003_analytics.sql)
const WHO = `COALESCE(p.user_id::text, 'g:' || p.guest_key, 'n:' || p.name)`;
const DAY = (col) => `(${col} AT TIME ZONE 'UTC')::date`;

// a name in the records -> what the game calls it
const ITEM_LABEL = {};
for (const [k, v] of Object.entries(ITEM)) if (ITEM_DEFS[v]) ITEM_LABEL[k.toLowerCase()] = ITEM_DEFS[v].name;
const ZOMBIE_LABEL = {};
for (const [k, v] of Object.entries(ZTYPE)) if (ZOMBIE_DEFS[v]) ZOMBIE_LABEL[k.toLowerCase()] = ZOMBIE_DEFS[v].name;
const OTHER_LABEL = {
  turned_player: 'Turned survivor',
  survivor: 'Another survivor',
  fall: 'Falling',
  drowned: 'Drowning',
  undead_deer: 'Undead deer',
  world: 'The world',
  mounted_gun: 'Mounted gun',
  fire: 'Fire',
  explosion: 'Explosion',
  unknown: 'Unknown',
};
const DIFF_LABEL = Object.fromEntries(DIFFICULTIES.map((d) => [d.id, d.name]));
export const label = (key) => OTHER_LABEL[key] || ZOMBIE_LABEL[key] || ITEM_LABEL[key] || String(key || 'Unknown').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const MELEE = Object.fromEntries(Object.entries(ITEM).filter(([, v]) => ITEM_DEFS[v]?.melee || ITEM_DEFS[v]?.kind === 'melee').map(([k]) => [k.toLowerCase(), 1]));
const ME_TTL_MS = 5000;
// the PvP XP a level begins at
const xpAt = (level) => {
  let xp = 0;
  for (let l = 1; l < level; l++) xp += pvpNeed(l);
  return xp;
};
const num = (v) => (v === null || v === undefined ? 0 : +v || 0);
const numOrNull = (v) => (v === null ? null : num(v)); // (null: nothing to count it over)
const pct = (a, b) => (num(b) ? Math.round((100 * num(a)) / num(b)) : 0);
const MODE_LABEL = { tdm: 'Team Deathmatch', ffa: 'Free-for-all', conquest: 'Conquest', areas: 'Capture Areas', snd: 'Search and Destroy', dem: 'Demolition', kc: 'Kill Confirmed', lock: 'Lockdown', command: 'Commander' };
const modeLabel = (k) => MODE_LABEL[k] || label(k);
const r1 = (v) => Math.round(num(v) * 10) / 10;
const iso = (d) => (d instanceof Date ? d.toISOString() : d ? new Date(d).toISOString() : null);
const dayKey = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

export class PublicStats {
  // live: () => { games, players, list } (the lobby's, or the cluster's), asked on every request: it costs nothing
  constructor({ db, live = () => ({ games: 0, players: 0, list: [] }), log = () => {} }) {
    this.db = db;
    this.live = live;
    this.log = log;
    this.cache = new Map(); // key -> { at, value: Promise }
  }

  static since(range) {
    const days = RANGES[range];
    return days ? new Date(Date.now() - days * 86400_000) : new Date('1970-01-01T00:00:00Z');
  }

  cached(key, ttl, fn) {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.value;
    const value = fn();
    this.cache.set(key, { at: Date.now(), value });
    // (a failure is not kept: the next request asks again)
    value.catch(() => this.cache.get(key)?.value === value && this.cache.delete(key));
    return value;
  }

  q(text, params = []) {
    return this.db.query(text, params).then((r) => r.rows);
  }

  async publicView(range = '30d') {
    if (!(range in RANGES)) range = '30d';
    const data = await this.cached(`public:${range}`, TTL_MS, () => this._public(range));
    return { ...data, live: await this.live() };
  }

  async adminView(range = '30d') {
    if (!(range in RANGES)) range = '30d';
    return this.cached(`admin:${range}`, ADMIN_TTL_MS, () => this._admin(range));
  }

  // ---------------------------------------------------------------- what anyone sees
  async _public(range) {
    const since = PublicStats.since(range);
    const [totals, daily, base, online, heat, modes, weapons, records, top, recent] = await Promise.all([
      this.totals(),
      this.daily(since),
      this.before(since),
      this.online24h(),
      this.heatmap(since),
      this.q(`SELECT mode, count(*) AS matches, avg(seconds) / 60 AS minutes, count(*) FILTER (WHERE won = 0) AS a, count(*) FILTER (WHERE won = 1) AS b FROM pvp_matches WHERE ended_at >= $1 GROUP BY 1 ORDER BY 2 DESC`, [since]),
      this.q(
        `SELECT w.key AS weapon, sum((w.value->>'kills')::int) AS kills, sum((w.value->>'heads')::int) AS heads, sum((w.value->>'shots')::int) AS shots, sum((w.value->>'hits')::int) AS hits
           FROM pvp_players p JOIN pvp_matches m ON m.id = p.match_id, jsonb_each(p.weapons) w WHERE m.ended_at >= $1 GROUP BY 1 HAVING sum((w.value->>'kills')::int) > 0 ORDER BY 2 DESC LIMIT 12`,
        [since]
      ),
      this.records(),
      this.topPlayers(since),
      this.q(
        `SELECT m.ended_at, m.mode, m.seconds, m.people, m.bots, m.won, m.score_a, m.score_b, (SELECT sum(kills) FROM pvp_players p WHERE p.match_id = m.id) AS kills,
                (SELECT name FROM pvp_players p WHERE p.match_id = m.id ORDER BY points DESC LIMIT 1) AS best
           FROM pvp_matches m ORDER BY m.ended_at DESC LIMIT 12`
      ),
    ]);
    return {
      enabled: true,
      generatedAt: new Date().toISOString(),
      range,
      since: range === 'all' ? null : since.toISOString(),
      totals,
      base,
      daily,
      online24h: online,
      heatmap: heat,
      modes: modes.map((r) => ({ key: r.mode, label: modeLabel(r.mode), matches: num(r.matches), minutes: r1(r.minutes), wins: [num(r.a), num(r.b)] })),
      weapons: weapons.map((r) => ({ key: r.weapon, label: label(r.weapon), kills: num(r.kills), headPct: pct(r.heads, r.kills), shots: num(r.shots), accuracy: num(r.shots) ? Math.min(100, pct(r.hits, r.shots)) : null })),
      records,
      topPlayers: top,
      recent: recent.map((r) => ({ endedAt: iso(r.ended_at), mode: modeLabel(r.mode), people: num(r.people), bots: num(r.bots), won: r.won, score: [num(r.score_a), num(r.score_b)], kills: num(r.kills), best: r.best || '', minutes: r1(num(r.seconds) / 60) })),
    };
  }

  // every number since the first match
  async totals() {
    const [p, m, w] = await Promise.all([
      this.q(
        `SELECT COALESCE(sum(kills), 0) AS kills, COALESCE(sum(heads), 0) AS heads, COALESCE(sum(deaths), 0) AS deaths, COALESCE(sum(revives), 0) AS revives, COALESCE(sum(flags), 0) AS flags,
                COALESCE(sum(shots), 0) AS shots, COALESCE(sum(hits), 0) AS hits, count(*) FILTER (WHERE best_multi >= 3) AS triples FROM pvp_players`
      ),
      this.q(`SELECT count(*) AS matches, min(ended_at) AS first, max(people) AS peak FROM pvp_matches`),
      this.q(`SELECT count(DISTINCT ${WHO}) AS players, count(DISTINCT p.user_id) AS accounts, COALESCE(sum(p.seconds), 0) / 3600 AS hours FROM match_players p`),
    ]);
    const a = p[0] || {}, b = m[0] || {}, c = w[0] || {};
    return {
      players: num(c.players),
      accounts: num(c.accounts),
      guests: Math.max(0, num(c.players) - num(c.accounts)),
      hours: r1(c.hours),
      matches: num(b.matches),
      kills: num(a.kills),
      headshots: num(a.heads),
      headPct: pct(a.heads, a.kills),
      deaths: num(a.deaths),
      revives: num(a.revives),
      flags: num(a.flags),
      shots: num(a.shots),
      accuracy: Math.min(100, pct(a.hits, a.shots)),
      triples: num(a.triples),
      peakInOneGame: num(b.peak),
      firstMatchAt: iso(b.first),
    };
  }

  // what came before the range, so the page can draw running totals from the first match on
  async before(since) {
    const r = (
      await this.q(
        `SELECT (SELECT count(*) FROM (SELECT ${WHO} FROM match_players p GROUP BY 1 HAVING min(p.joined_at) < $1) x) AS players,
                (SELECT COALESCE(sum(p.kills), 0) FROM pvp_players p JOIN pvp_matches m ON m.id = p.match_id WHERE m.ended_at < $1) AS kills`,
        [since]
      )
    )[0] || {};
    return { players: num(r.players), kills: num(r.kills) };
  }

  // a row for every UTC day of the range (from the first match, if that is later), days without a match included
  async daily(since) {
    const rows = await this.q(
      `WITH lo AS (SELECT GREATEST($1::timestamptz, COALESCE((SELECT min(started_at) FROM matches), now())) AS at),
            days AS (SELECT generate_series(${DAY('(SELECT at FROM lo)')}, ${DAY('now()')}, interval '1 day')::date AS day),
            m AS (SELECT ${DAY('ended_at')} AS day, count(*) AS matches FROM pvp_matches WHERE ended_at >= $1 GROUP BY 1),
            k AS (SELECT ${DAY('m.ended_at')} AS day, sum(p.kills) AS kills, sum(p.heads) AS heads FROM pvp_players p JOIN pvp_matches m ON m.id = p.match_id WHERE m.ended_at >= $1 GROUP BY 1),
            p AS (SELECT ${DAY('p.joined_at')} AS day, count(DISTINCT ${WHO}) AS players, sum(p.seconds) / 3600 AS hours FROM match_players p WHERE p.joined_at >= $1 GROUP BY 1),
            f AS (SELECT ${DAY('min(p.joined_at)')} AS day FROM match_players p GROUP BY ${WHO}),
            n AS (SELECT day, count(*) AS new_players FROM f GROUP BY 1),
            b AS (SELECT s.match_id, to_timestamp(floor(extract(epoch FROM s.at) / 120) * 120) AS at, max(s.players) AS n
                    FROM match_samples s WHERE s.at >= $1 GROUP BY 1, 2),
            c AS (SELECT ${DAY('at')} AS day, max(t) AS peak FROM (SELECT at, sum(n) AS t FROM b GROUP BY at) x GROUP BY 1)
       SELECT days.day, COALESCE(m.matches, 0) AS matches, COALESCE(p.players, 0) AS players, COALESCE(n.new_players, 0) AS new_players, COALESCE(p.hours, 0) AS hours,
              COALESCE(k.kills, 0) AS kills, COALESCE(k.heads, 0) AS heads, COALESCE(c.peak, 0) AS peak
         FROM days LEFT JOIN m USING (day) LEFT JOIN k USING (day) LEFT JOIN p USING (day) LEFT JOIN n USING (day) LEFT JOIN c USING (day)
        ORDER BY days.day`,
      [since]
    );
    return rows.map((r) => ({ day: dayKey(r.day), matches: num(r.matches), players: num(r.players), newPlayers: num(r.new_players), hours: r1(r.hours), kills: num(r.kills), headshots: num(r.heads), peak: num(r.peak) }));
  }

  // players in a game, every 15 minutes of the last 24 hours (the most in each, from the 30 s samples)
  async online24h() {
    const rows = await this.q(
      `WITH slots AS (SELECT generate_series(to_timestamp(floor(extract(epoch FROM now() - interval '24 hours') / 900) * 900),
                                             to_timestamp(floor(extract(epoch FROM now()) / 900) * 900), interval '15 minutes') AS at),
            b AS (SELECT s.match_id, to_timestamp(floor(extract(epoch FROM s.at) / 900) * 900) AS at, max(s.players) AS n
                    FROM match_samples s WHERE s.at >= now() - interval '25 hours' GROUP BY 1, 2),
            c AS (SELECT at, sum(n) AS n FROM b GROUP BY at)
       SELECT slots.at, COALESCE(c.n, 0) AS n FROM slots LEFT JOIN c USING (at) ORDER BY slots.at`
    );
    return rows.map((r) => ({ at: iso(r.at), players: num(r.n) }));
  }

  // when people sit down to play: stints begun in each hour of the week (UTC), Monday 00:00 first, 168 of them
  async heatmap(since) {
    const rows = await this.q(
      `SELECT (extract(isodow FROM joined_at AT TIME ZONE 'UTC')::int - 1) * 24 + extract(hour FROM joined_at AT TIME ZONE 'UTC')::int AS h, count(*) AS n
         FROM match_players WHERE joined_at >= $1 AND first_stint GROUP BY 1`,
      [since]
    );
    const out = new Array(168).fill(0);
    for (const r of rows) if (r.h >= 0 && r.h < 168) out[r.h] = num(r.n);
    return out;
  }

  // One person's own record, for the lobby's Profile page. who: { userId } or { guestKey }; xp: their PvP XP. Beside it, the same three
  // ratios for everybody of their rank (all its levels). null: nobody to look up
  async profile(who, xp = 0) {
    const col = who.userId ? 'user_id' : 'guest_key', id = who.userId || who.guestKey;
    if (!id) return null;
    const { rank } = rankOf(pvpInfo(xp).level);
    const [mine, guns, recent, avg] = await Promise.all([
      this.cached(`me:${id}`, ME_TTL_MS, () =>
        this.q(
          `SELECT count(*) AS matches, count(*) FILTER (WHERE won) AS wins, count(*) FILTER (WHERE mvp) AS mvps, sum(kills) AS kills, sum(deaths) AS deaths, sum(heads) AS heads, sum(revives) AS revives,
                  sum(flags) AS flags, sum(shots) AS shots, sum(hits) AS hits, sum(seconds) AS seconds, max(best_streak) AS streak, max(best_multi) AS multi, max(longest) AS longest, max(kills) AS most, max(points) AS points
             FROM pvp_players WHERE ${col} = $1`,
          [id]
        )
      ),
      this.cached(`me-guns:${id}`, ME_TTL_MS, () =>
        this.q(
          `SELECT w.key AS weapon, sum((w.value->>'kills')::int) AS kills, sum((w.value->>'heads')::int) AS heads, sum((w.value->>'shots')::int) AS shots, sum((w.value->>'hits')::int) AS hits
             FROM pvp_players p, jsonb_each(p.weapons) w WHERE p.${col} = $1 GROUP BY 1 ORDER BY 2 DESC, 4 DESC LIMIT 24`,
          [id]
        )
      ),
      this.cached(`me-last:${id}`, ME_TTL_MS, () =>
        this.q(`SELECT m.ended_at, m.mode, p.kills, p.deaths, p.heads, p.won, p.weapons FROM pvp_players p JOIN pvp_matches m ON m.id = p.match_id WHERE p.${col} = $1 ORDER BY m.ended_at DESC LIMIT 12`, [id])
      ),
      this.rankAverage(rank),
    ]);
    const t = Object.fromEntries(Object.entries(mine[0]).map(([k, v]) => [k, num(v)]));
    return {
      total: t,
      average: avg,
      weapons: guns.map((r) => ({ key: r.weapon, label: label(r.weapon), melee: !!MELEE[r.weapon], kills: num(r.kills), heads: num(r.heads), shots: num(r.shots), hits: num(r.hits) })),
      recent: recent.reverse().map((r) => ({ at: iso(r.ended_at), mode: modeLabel(r.mode), kills: num(r.kills), deaths: num(r.deaths), heads: num(r.heads), won: !!r.won, by: Object.fromEntries(Object.entries(r.weapons || {}).map(([k, w]) => [k, num(w?.kills)])) })),
    };
  }

  // a rank's kills a death, % of matches won and % of kills to the head, over everybody who holds it now
  rankAverage(rank) {
    const next = rankFrom(rank + 1), from = xpAt(rankFrom(rank)), to = next > PVP_CAP ? 2147483647 : xpAt(next);
    return this.cached(`rank:${rank}`, TTL_MS, async () => {
      const r = (
        await this.q(
          `SELECT count(DISTINCT s.key) AS people, count(*) AS matches, count(*) FILTER (WHERE p.won) AS wins, sum(p.kills) AS kills, sum(p.deaths) AS deaths, sum(p.heads) AS heads
             FROM pvp_players p JOIN player_stats s ON s.key = CASE WHEN p.user_id IS NOT NULL THEN 'u:' || p.user_id::text ELSE 'g:' || p.guest_key END
            WHERE s.pvp_xp >= $1 AND s.pvp_xp < $2`,
          [from, to]
        )
      )[0];
      return num(r.matches) ? { people: num(r.people), kd: num(r.kills) / Math.max(1, num(r.deaths)), win: (100 * num(r.wins)) / num(r.matches), head: (100 * num(r.heads)) / Math.max(1, num(r.kills)) } : null;
    });
  }

  // the best of everything since the first match: each the most one person did in one match
  async records() {
    const most = async (col) => {
      const r = (await this.q(`SELECT p.name, p.${col} AS v, m.mode, m.ended_at AS at FROM pvp_players p JOIN pvp_matches m ON m.id = p.match_id ORDER BY p.${col} DESC, m.ended_at LIMIT 1`))[0];
      return r && num(r.v) > 0 ? { value: num(r.v), name: r.name, mode: modeLabel(r.mode), at: iso(r.at) } : null;
    };
    const keys = { mostKills: 'kills', bestStreak: 'best_streak', bestMulti: 'best_multi', mostHeadshots: 'heads', longestKill: 'longest', mostRevives: 'revives', mostFlags: 'flags', mostPoints: 'points' };
    return Object.fromEntries(await Promise.all(Object.entries(keys).map(async ([k, col]) => [k, await most(col)])));
  }

  // the range's best players, by their kills
  async topPlayers(since, limit = 10) {
    const rows = await this.q(
      `SELECT (array_agg(p.name ORDER BY m.ended_at DESC))[1] AS name, bool_or(p.user_id IS NOT NULL) AS account, sum(p.kills) AS kills, sum(p.deaths) AS deaths, sum(p.heads) AS heads,
              sum(p.revives) AS revives, sum(p.flags) AS flags, count(*) AS matches, count(*) FILTER (WHERE p.won) AS wins, count(*) FILTER (WHERE p.mvp) AS mvps
         FROM pvp_players p JOIN pvp_matches m ON m.id = p.match_id WHERE m.ended_at >= $1
        GROUP BY ${WHO} HAVING sum(p.kills) > 0 ORDER BY 3 DESC, 4 LIMIT $2`,
      [since, limit]
    );
    return rows.map((r) => ({ name: r.name, account: !!r.account, kills: num(r.kills), kd: Math.round((num(r.kills) / Math.max(1, num(r.deaths))) * 100) / 100, headPct: pct(r.heads, r.kills), wins: num(r.wins), matches: num(r.matches), mvps: num(r.mvps), revives: num(r.revives), flags: num(r.flags) }));
  }

  // ---------------------------------------------------------------- what only an admin sees
  async _admin(range) {
    const since = PublicStats.since(range);
    const [actives, signups, cohorts, sessions, bounce, loyalty, health, builds, votes, pacing, quits, regulars] = await Promise.all([
      this.q(
        `SELECT count(DISTINCT ${WHO}) FILTER (WHERE p.joined_at >= now() - interval '1 day') AS dau,
                count(DISTINCT ${WHO}) FILTER (WHERE p.joined_at >= now() - interval '7 days') AS wau,
                count(DISTINCT ${WHO}) FILTER (WHERE p.joined_at >= now() - interval '30 days') AS mau,
                (SELECT count(*) FROM users) AS accounts,
                (SELECT count(*) FROM users WHERE created_at >= now() - interval '7 days') AS accounts_week
           FROM match_players p WHERE p.joined_at >= now() - interval '30 days'`
      ),
      this.q(`SELECT ${DAY('created_at')} AS day, count(*) AS n FROM users WHERE created_at >= $1 GROUP BY 1 ORDER BY 1`, [since]),
      this.q(
        `WITH s AS (SELECT ${WHO} AS id, ${DAY('p.joined_at')} AS d FROM match_players p),
              f AS (SELECT id, min(d) AS d0 FROM s GROUP BY id),
              c AS (SELECT f.id, f.d0, bool_or(s.d = f.d0 + 1) AS d1, bool_or(s.d > f.d0 AND s.d <= f.d0 + 7) AS d7, bool_or(s.d > f.d0) AS ever
                      FROM f JOIN s USING (id) GROUP BY f.id, f.d0)
         SELECT d0 AS day, count(*) AS new_players, count(*) FILTER (WHERE d1) AS d1, count(*) FILTER (WHERE d7) AS d7, count(*) FILTER (WHERE ever) AS ever
           FROM c WHERE d0 >= ${DAY('$1::timestamptz')} GROUP BY d0 ORDER BY d0`,
        [since]
      ),
      // a session: one player's time in one match, all their stints of it together
      this.q(
        `WITH s AS (SELECT sum(p.seconds) AS secs FROM match_players p WHERE p.joined_at >= $1 GROUP BY p.match_id, ${WHO})
         SELECT count(*) FILTER (WHERE secs < 60) AS b0, count(*) FILTER (WHERE secs >= 60 AND secs < 300) AS b1,
                count(*) FILTER (WHERE secs >= 300 AND secs < 900) AS b2, count(*) FILTER (WHERE secs >= 900 AND secs < 1800) AS b3,
                count(*) FILTER (WHERE secs >= 1800 AND secs < 3600) AS b4, count(*) FILTER (WHERE secs >= 3600) AS b5,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY secs) AS median, avg(secs) AS mean, count(*) AS n
           FROM s`,
        [since]
      ),
      // new players whose first match lasted under two minutes for them
      this.q(
        `WITH f AS (SELECT DISTINCT ON (${WHO}) ${WHO} AS id, p.match_id, p.joined_at FROM match_players p ORDER BY ${WHO}, p.joined_at),
              s AS (SELECT f.id, sum(p.seconds) AS secs FROM f JOIN match_players p ON p.match_id = f.match_id AND ${WHO} = f.id
                     WHERE f.joined_at >= $1 GROUP BY f.id)
         SELECT count(*) AS n, count(*) FILTER (WHERE secs < 120) AS bounced FROM s`,
        [since]
      ),
      this.q(`SELECT matches_played, players, accounts, avg_days_active, avg_hours FROM analytics_retention($1)`, [since]),
      this.q(`SELECT day, samples, avg_tick_ms, worst_tick_p99, avg_ping_ms, most_zombies, most_players FROM analytics_server_health($1) ORDER BY day`, [since]),
      this.q(
        `SELECT left(build, 7) AS build, min(started_at) AS first, max(started_at) AS last, count(*) AS matches,
                round(100.0 * count(*) FILTER (WHERE outcome = 'victory') / NULLIF(count(*) FILTER (WHERE outcome IN ('victory', 'wipe')), 0), 1) AS victory_pct,
                round(avg(nights_survived), 2) AS avg_nights, round(avg(duration_s)::numeric / 60, 1) AS avg_minutes,
                round(avg(kills)::numeric, 1) AS avg_kills
           FROM matches WHERE started_at >= $1 AND build IS NOT NULL AND build <> '' GROUP BY left(build, 7) ORDER BY min(started_at) DESC LIMIT 15`,
        [since]
      ),
      this.q(`SELECT bucket, votes, avg, too_easy, easy, just_right, hard, too_hard FROM analytics_difficulty($1)`, [since]),
      this.q(`SELECT item, matches_found, avg_found_min, matches_installed, avg_installed_min FROM analytics_supply_pacing($1)`, [since]),
      // where players walk out of a match that is still going: the day they left on, and whether it was day or night
      this.q(
        `SELECT p.left_day AS day, count(*) FILTER (WHERE p.left_phase = 'day') AS by_day, count(*) FILTER (WHERE p.left_phase IN ('night', 'final_stand')) AS by_night
           FROM match_players p WHERE p.joined_at >= $1 AND p.left_reason = 'left' AND p.left_day IS NOT NULL AND p.left_day <= 20
          GROUP BY 1 ORDER BY 1`,
        [since]
      ),
      this.q(
        `SELECT (array_agg(p.name ORDER BY p.joined_at DESC))[1] AS name, bool_or(p.user_id IS NOT NULL) AS account,
                sum(p.seconds) / 3600 AS hours, count(DISTINCT p.match_id) AS matches, count(DISTINCT ${DAY('p.joined_at')}) AS days,
                max(p.left_at) AS last_seen, min(p.joined_at) AS first_seen
           FROM match_players p WHERE p.joined_at >= $1 GROUP BY ${WHO} ORDER BY 3 DESC LIMIT 15`,
        [since]
      ),
    ]);
    const a = actives[0] || {};
    const s = sessions[0] || {};
    const bn = bounce[0] || {};
    return {
      generatedAt: new Date().toISOString(),
      range,
      actives: { dau: num(a.dau), wau: num(a.wau), mau: num(a.mau), accounts: num(a.accounts), accountsWeek: num(a.accounts_week), stickiness: num(a.mau) ? Math.round((100 * num(a.dau)) / num(a.mau)) : 0 },
      signups: signups.map((r) => ({ day: dayKey(r.day), n: num(r.n) })),
      cohorts: cohorts.map((r) => ({ day: dayKey(r.day), newPlayers: num(r.new_players), d1: num(r.d1), d7: num(r.d7), ever: num(r.ever) })),
      sessions: {
        buckets: [
          { label: '< 1 min', n: num(s.b0) },
          { label: '1-5 min', n: num(s.b1) },
          { label: '5-15 min', n: num(s.b2) },
          { label: '15-30 min', n: num(s.b3) },
          { label: '30-60 min', n: num(s.b4) },
          { label: '1 h +', n: num(s.b5) },
        ],
        medianMinutes: r1(num(s.median) / 60),
        meanMinutes: r1(num(s.mean) / 60),
        n: num(s.n),
      },
      bounce: { newPlayers: num(bn.n), bounced: num(bn.bounced), pct: num(bn.n) ? Math.round((100 * num(bn.bounced)) / num(bn.n)) : 0 },
      loyalty: loyalty.map((r) => ({ bucket: r.matches_played, players: num(r.players), accounts: num(r.accounts), avgDays: num(r.avg_days_active), avgHours: num(r.avg_hours) })),
      health: health.map((r) => ({ day: dayKey(r.day), samples: num(r.samples), tickMs: num(r.avg_tick_ms), tickP99: num(r.worst_tick_p99), pingMs: num(r.avg_ping_ms), zombies: num(r.most_zombies), players: num(r.most_players) })),
      builds: builds.map((r) => ({ build: r.build, first: iso(r.first), last: iso(r.last), matches: num(r.matches), victoryPct: numOrNull(r.victory_pct), avgNights: num(r.avg_nights), avgMinutes: num(r.avg_minutes), avgKills: num(r.avg_kills) })),
      votes: votes.map((r) => ({ bucket: r.bucket, votes: num(r.votes), avg: num(r.avg), tooEasy: num(r.too_easy), easy: num(r.easy), justRight: num(r.just_right), hard: num(r.hard), tooHard: num(r.too_hard) })),
      pacing: pacing.map((r) => ({ key: r.item, label: label(r.item), found: num(r.matches_found), foundMin: numOrNull(r.avg_found_min), installed: num(r.matches_installed), installedMin: numOrNull(r.avg_installed_min) })),
      quits: quits.map((r) => ({ day: num(r.day), byDay: num(r.by_day), byNight: num(r.by_night) })),
      regulars: regulars.map((r) => ({ name: r.name, account: !!r.account, hours: r1(r.hours), matches: num(r.matches), days: num(r.days), firstSeen: iso(r.first_seen), lastSeen: iso(r.last_seen) })),
    };
  }
}
