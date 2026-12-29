// The leaderboard and every player's lifetime stats, kept in Postgres (player_stats, migrations/001). The same
// face to the games as the file-kept one (stats.js PlayerStats): enter / leave / bump / board, from the records the
// worker of each game posts (room-worker.js RemoteRecords, room.js Room.record).
//
// A player signed in to an account is filed under 'u:<user id>'. A guest - not signed in, as anybody can play - is
// filed under 'g:<SHA-256 of their browser's id>' as before there were accounts, and that record moves onto their
// account when they register or sign in from that browser (claimGuest). The browser id itself is never kept.
//
// The board's stats (kills, nights, wins, revives) and XP are counted as they happen and written every couple of
// seconds, a row per player at most per write (flush). The rest - games, deaths, downs, headshots, the furthest day,
// time played - come with each stint of a match as it ends (addStint, from matchstore.js).
import { BOARD_STATS, BOARDF, BOARD_TOP } from '../shared/protocol.js';
import { pvpInfo } from '../shared/pvp.js';
import { levelOf, PRESTIGE_MAX, xpForLevel, prestigeAt } from '../shared/progress.js';
import { idKey, cleanPerks, cleanName } from './stats.js';
import { ACH_STATS, ACH_STAT_MAX } from '../shared/achievements.js';

const FLUSH_MS = 2000;
const STAT_MAX = 0x7fffffff;
const XP_MAX = 0xffffffff; // XP is a bigint now: the climb to level 6000 passes a signed 32-bit integer
// The key a player's record is filed under: 'u:<account id>' signed in, else 'g:<guest key>' (stats.js idKey of their
// browser's id); '' for nobody
const recordKey = (userId, guestKey) => (userId ? `u:${userId}` : guestKey ? `g:${guestKey}` : '');

const OLD = ['kills', 'nights', 'wins', 'revives']; // (the campaign's: on no board now, and kept)
// the matches' columns (migrations/029), as each statement lists them
const P = BOARD_STATS.join(', ');
const P_ADD = BOARD_STATS.map((k) => `${k} = LEAST(${STAT_MAX}::bigint, player_stats.${k}::bigint + EXCLUDED.${k})::int`).join(', ');

export class DbStats {
  constructor({ db, log = () => {} }) {
    this.db = db;
    this.log = log;
    this.recs = new Map(); // key -> { key, userId, name, on, add: { kills, ... } }: the players in a game, and what is not written yet
    this.dirty = new Set();
    this.flushing = null;
    this.timer = setInterval(() => this.flush().catch(() => {}), FLUSH_MS);
    this.timer.unref?.();
  }

  // ---------------------------------------------------------------- what a game asks for
  // userId: their account's (signed in), else id: the browser's (a guest). null for nobody: nothing is kept
  enter(id, name, userId = '') {
    const key = recordKey(userId, idKey(id));
    if (!key) return null;
    let rec = this.recs.get(key);
    if (!rec) {
      rec = { key, userId: userId || null, name: cleanName(name), on: 0, add: {}, touched: false };
      this.recs.set(key, rec);
    }
    rec.name = cleanName(name);
    rec.on++;
    return rec;
  }

  leave(rec) {
    if (!rec) return;
    rec.on--;
    if (rec.on <= 0 && !this.dirty.has(rec)) this.recs.delete(rec.key);
  }

  // stat: one of BOARD_STATS, 'xp' or 'crossings' (map 1 beaten: migrations/023)
  bump(rec, stat, n = 1) {
    if (!rec || !(stat === 'xp' || stat === 'crossings' || stat === 'pvp' || stat === 'dinar' || OLD.includes(stat) || BOARD_STATS.includes(stat))) return;
    rec.add[stat] = Math.min(stat === 'xp' ? XP_MAX : STAT_MAX, (rec.add[stat] || 0) + n);
    this.dirty.add(rec);
  }

  // they saw dawn on this day: the furthest day on their record, if it is further (written with the next flush)
  best(rec, day) {
    if (!rec || !(day > 0)) return;
    rec.add.best = Math.max(rec.add.best || 0, Math.min(STAT_MAX, day | 0));
    this.dirty.add(rec);
  }

  // ---------------------------------------------------------------- progress (shared/progress.js)
  // What a game needs to know of a player as they join -> Promise of { xp, perks, best }. What is counted for them and
  // not written yet is in it.
  async progress(rec) {
    if (!rec) return null;
    await this.flushing;
    const r = (await this.db.query('SELECT xp, pvp_xp, dinar, owned, perks, best_day, prestige, kills, nights, revives, ach_stats, ach_paid, ach_day FROM player_stats WHERE key = $1', [rec.key])).rows[0];
    const xp = Math.min(XP_MAX, (r?.xp || 0) + (rec.add.xp || 0));
    const prestige = r?.prestige || 0;
    const achStats = {};
    const raw = r?.ach_stats && typeof r.ach_stats === 'object' ? r.ach_stats : {};
    for (const k of ACH_STATS) achStats[k] = Math.max(0, Math.min(ACH_STAT_MAX, Math.floor(+raw[k] || 0)));
    return {
      xp,
      pvp: (r?.pvp_xp || 0) + (rec.add.pvp || 0),
      dinar: (r?.dinar || 0) + (rec.add.dinar || 0),
      own: r?.owned || [],
      prestige,
      perks: cleanPerks(r?.perks, xp, prestige),
      best: Math.max(r?.best_day || 0, rec.add.best || 0),
      achStats,
      achPaid: Array.isArray(r?.ach_paid) ? r.ach_paid : [],
      achDone: rec.userId ? (await this.db.query('SELECT achievement_id FROM user_achievements WHERE user_id = $1', [rec.userId])).rows.map((x) => x.achievement_id) : [],
      achDay: r?.ach_day || 0,
      boardKills: (r?.kills || 0) + (rec.add.kills || 0),
      boardNights: (r?.nights || 0) + (rec.add.nights || 0),
      boardRevives: (r?.revives || 0) + (rec.add.revives || 0),
    };
  }

  // a guest's achievement counts and the unlocks already paid. Written at once: the next join reads them back
  async achKeep(rec, stats, paid, day) {
    if (!rec) return;
    const clean = {};
    for (const k of ACH_STATS) clean[k] = Math.max(0, Math.min(ACH_STAT_MAX, Math.floor(+stats?.[k] || 0)));
    const ids = Array.isArray(paid) ? paid.filter((id) => typeof id === 'string').slice(0, 400) : [];
    await this.flush();
    await this.db.query(
      `INSERT INTO player_stats (key, user_id, name, ach_stats, ach_paid, ach_day)
         VALUES ($1, $2, $3, $4::jsonb, $5::text[], $6)
       ON CONFLICT (key) DO UPDATE SET ach_stats = EXCLUDED.ach_stats, ach_paid = EXCLUDED.ach_paid, ach_day = GREATEST(player_stats.ach_day, EXCLUDED.ach_day)`,
      [rec.key, rec.userId, rec.name, JSON.stringify(clean), ids, Math.max(0, day | 0)],
    );
  }

  // A player's progress for the API, by who asks (signed in: userId, else guestId, the browser's id) -> Promise of
  // { key, xp, perks, respecs }, all nothing for someone with nothing on record; null for nobody
  async progressOf({ userId, guestId }) {
    const key = recordKey(userId, idKey(guestId));
    if (!key) return null;
    await this.flush();
    const r = (await this.db.query('SELECT xp, pvp_xp, dinar, owned, perks, respecs, crossings, prestige FROM player_stats WHERE key = $1', [key])).rows[0];
    const xp = r?.xp || 0;
    const prestige = r?.prestige || 0;
    return { key, xp, pvp: r?.pvp_xp || 0, dinar: r?.dinar || 0, own: r?.owned || [], prestige, perks: cleanPerks(r?.perks, xp, prestige), respecs: r?.respecs || 0, stored: r ? r.perks.map(Number) : [], map1: (r?.crossings || 0) > 0 };
  }

  // Whether they have beaten map 1 (driven off the island with their team), which opens the games that start on the
  // mainland to them: signed in, by userId; a guest by guestKey (the SHA-256 of their browser's id, as a JOIN makes
  // it). -> Promise of a boolean
  async map1Cleared({ userId = '', guestKey = '' } = {}) {
    const key = recordKey(userId, guestKey);
    if (!key) return false;
    if (this.recs.get(key)?.add.crossings > 0) return true; // (counted, not written yet)
    const r = (await this.db.query('SELECT crossings FROM player_stats WHERE key = $1', [key])).rows[0];
    return (r?.crossings || 0) > 0;
  }

  // Their picks are these now (checked by the caller: server/progress.js), if they are still what progressOf read:
  // two picks at once do not both go in. -> Promise of true when written
  async setPerks(prog, perks, respecs) {
    const r = await this.db.query('UPDATE player_stats SET perks = $2::smallint[], respecs = $3 WHERE key = $1 AND perks = $4::smallint[] AND respecs = $5', [prog.key, perks, respecs, prog.stored, prog.respecs]);
    return r.rowCount === 1;
  }

  // Something from the shop (checked by the caller: server/progress.js), in one statement: two at once do not spend the same Dinar, nor buy one
  // thing twice. keys: one, or all that comes in a pack. -> Promise of true when it is theirs
  async buy(prog, keys, price) {
    const r = await this.db.query('UPDATE player_stats SET dinar = dinar - $3, owned = owned || $2::text[] WHERE key = $1 AND dinar >= $3 AND NOT (owned && $2::text[])', [prog.key, keys, price]);
    return r.rowCount === 1;
  }

  async prestige(prog) {
    await this.flush();
    const need = prestigeAt(prog.prestige || 0);
    if (!need) return false;
    const r = await this.db.query('UPDATE player_stats SET prestige = prestige + 1 WHERE key = $1 AND prestige = $2 AND prestige < $3 AND xp >= $4', [prog.key, prog.prestige || 0, PRESTIGE_MAX, xpForLevel(need)]);
    return r.rowCount === 1;
  }

  // Writes what was counted since the last time: one statement for every player who scored. A write that fails
  // keeps its counts for the next one.
  async flush() {
    if (this.flushing) return this.flushing;
    if (!this.dirty.size) return;
    const recs = [...this.dirty];
    this.dirty.clear();
    const rows = recs.map((r) => ({ key: r.key, user_id: r.userId, name: r.name, kills: r.add.kills || 0, nights: r.add.nights || 0, wins: r.add.wins || 0, revives: r.add.revives || 0, xp: r.add.xp || 0, best_day: r.add.best || 0, crossings: r.add.crossings || 0, pvp_xp: r.add.pvp || 0, dinar: r.add.dinar || 0, ...Object.fromEntries(BOARD_STATS.map((k) => [k, r.add[k] || 0])) }));
    const taken = recs.map((r) => r.add);
    for (const r of recs) r.add = {};
    this.flushing = this.db
      .query(
        `INSERT INTO player_stats (key, user_id, name, kills, nights, wins, revives, xp, best_day, crossings, pvp_xp, dinar, map1_at, ${P})
         SELECT key, user_id, name, kills, nights, wins, revives, xp, best_day, crossings, pvp_xp, dinar, CASE WHEN crossings > 0 THEN now() END, ${P}
           FROM jsonb_to_recordset($1::jsonb) AS x(key text, user_id uuid, name text, kills int, nights int, wins int, revives int, xp bigint, best_day int, crossings int, pvp_xp int, dinar int, ${BOARD_STATS.map((k) => `${k} int`).join(', ')})
         ON CONFLICT (key) DO UPDATE SET
           name = EXCLUDED.name,
           kills = LEAST(${STAT_MAX}, player_stats.kills + EXCLUDED.kills),
           nights = LEAST(${STAT_MAX}, player_stats.nights + EXCLUDED.nights),
           wins = LEAST(${STAT_MAX}, player_stats.wins + EXCLUDED.wins),
           revives = LEAST(${STAT_MAX}, player_stats.revives + EXCLUDED.revives),
           xp = LEAST(${XP_MAX}, player_stats.xp + EXCLUDED.xp),
           best_day = GREATEST(player_stats.best_day, EXCLUDED.best_day),
           crossings = LEAST(${STAT_MAX}, player_stats.crossings + EXCLUDED.crossings),
           pvp_xp = LEAST(${STAT_MAX}::bigint, player_stats.pvp_xp::bigint + EXCLUDED.pvp_xp)::int,
           dinar = LEAST(${STAT_MAX}::bigint, player_stats.dinar::bigint + EXCLUDED.dinar)::int,
           ${P_ADD},
           map1_at = COALESCE(player_stats.map1_at, EXCLUDED.map1_at),
           last_seen = now()`,
        [JSON.stringify(rows)]
      )
      .then(
        () => {
          for (const r of recs) if (r.on <= 0 && !this.dirty.has(r)) this.recs.delete(r.key);
        },
        (err) => {
          this.log(`stats: could not write ${recs.length} record(s) (${err.message}); trying again`);
          recs.forEach((r, i) => {
            for (const [k, v] of Object.entries(taken[i])) r.add[k] = k === 'best' ? Math.max(r.add[k] || 0, v) : (r.add[k] || 0) + v;
            this.dirty.add(r);
          });
        }
      )
      .finally(() => {
        this.flushing = null;
      });
    return this.flushing;
  }

  // The board as one player gets it (as PlayerStats.board): the best BOARD_TOP by each stat, everybody here and me,
  // each once, with my place in each stat on my own row. -> Promise of { total, rows }
  async board(me, here) {
    await this.flush();
    const want = [...here].map((r) => r.key);
    if (me) want.push(me.key);
    const tops = BOARD_STATS.map((k) => `(SELECT key FROM player_stats WHERE ${k} > 0 ORDER BY ${k} DESC, last_seen DESC LIMIT ${BOARD_TOP})`).join(' UNION ');
    const [rows, total, ranks] = await Promise.all([
      this.db.query(`SELECT key, name, xp, pvp_xp, ${BOARD_STATS.join(', ')} FROM player_stats WHERE key IN (${tops}) OR key = ANY($1::text[])`, [want]),
      this.db.query(`SELECT count(*)::int AS n FROM player_stats WHERE ${BOARD_STATS.map((k) => `${k} > 0`).join(' OR ')}`),
      me ? this.db.query(`SELECT ${BOARD_STATS.map((k) => `(SELECT count(*)::int FROM player_stats o WHERE o.${k} > s.${k}) AS ${k}`).join(', ')}, ${BOARD_STATS.map((k) => `s.${k} AS my_${k}`).join(', ')} FROM player_stats s WHERE s.key = $1`, [me.key]) : null,
    ]);
    const hereKeys = new Set([...here].map((r) => r.key));
    const out = [];
    const seen = new Set();
    const row = (key, name, vals) => {
      seen.add(key);
      const r = { name, flags: (me && key === me.key ? BOARDF.ME : 0) | (hereKeys.has(key) ? BOARDF.HERE : 0), level: pvpInfo(vals.pvp_xp || vals.pvp || 0).level };
      for (const k of BOARD_STATS) r[k] = Math.max(0, vals[k] | 0);
      if (r.flags & BOARDF.ME) {
        const mine = ranks?.rows[0];
        r.ranks = BOARD_STATS.map((k) => (mine && mine[`my_${k}`] > 0 ? mine[k] + 1 : 0));
      }
      out.push(r);
    };
    for (const r of rows.rows) row(r.key, this.recs.get(r.key)?.name || r.name, r);
    // whoever is here or me with nothing on record yet: on the list with nothing
    for (const r of [...here, ...(me ? [me] : [])]) if (!seen.has(r.key)) row(r.key, r.name, {});
    return { total: total.rows[0]?.n || 0, rows: out };
  }

  // ---------------------------------------------------------------- the rest of a player's stats
  // A stint of a match ended (analytics.js 'player' record): what goes on the record of whoever played it.
  async addStint(rec) {
    const key = recordKey(rec.userId, rec.guestKey);
    if (!key) return;
    const n = (v) => Math.max(0, Math.min(STAT_MAX, Math.round(+v || 0)));
    await this.db.query(
      `INSERT INTO player_stats (key, user_id, name, games, deaths, downs, headshots, boss_kills, best_day, play_seconds)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (key) DO UPDATE SET
         games = player_stats.games + EXCLUDED.games,
         deaths = player_stats.deaths + EXCLUDED.deaths,
         downs = player_stats.downs + EXCLUDED.downs,
         headshots = player_stats.headshots + EXCLUDED.headshots,
         boss_kills = player_stats.boss_kills + EXCLUDED.boss_kills,
         best_day = GREATEST(player_stats.best_day, EXCLUDED.best_day),
         play_seconds = LEAST(${STAT_MAX}, player_stats.play_seconds + EXCLUDED.play_seconds),
         last_seen = now()`,
      [key, rec.userId || null, cleanName(rec.name), rec.firstStint === false ? 0 : 1, n(rec.deaths), n(rec.downs), n(rec.headshots), n(rec.bossKills), n(rec.leftDay), n(rec.seconds)]
    );
  }

  // ---------------------------------------------------------------- accounts
  // A guest's record (by their browser's id) goes onto the account: added to what it has, or becoming it.
  async claimGuest(userId, username, browserId) {
    const g = idKey(browserId);
    if (!g) return false;
    await this.flush();
    return this.db.tx(async (t) => {
      const guest = (await t.query('DELETE FROM player_stats WHERE key = $1 RETURNING *', [`g:${g}`])).rows[0];
      if (!guest) return false;
      // (XP adds up; the account keeps its own picks if it has any, else takes the guest's - valid either way, since
      // the XP only grew)
      await t.query(
        `INSERT INTO player_stats (key, user_id, name, kills, nights, wins, revives, games, deaths, downs, headshots, boss_kills, best_day, play_seconds, first_seen, xp, perks, respecs, crossings, map1_at, prestige, pvp_xp, dinar, owned, ${P})
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28)
         ON CONFLICT (key) DO UPDATE SET
           xp = LEAST(${XP_MAX}, player_stats.xp + EXCLUDED.xp),
           perks = CASE WHEN cardinality(player_stats.perks) > 0 THEN player_stats.perks ELSE EXCLUDED.perks END,
           respecs = GREATEST(player_stats.respecs, EXCLUDED.respecs),
           kills = player_stats.kills + EXCLUDED.kills, nights = player_stats.nights + EXCLUDED.nights,
           wins = player_stats.wins + EXCLUDED.wins, revives = player_stats.revives + EXCLUDED.revives,
           games = player_stats.games + EXCLUDED.games, deaths = player_stats.deaths + EXCLUDED.deaths,
           downs = player_stats.downs + EXCLUDED.downs, headshots = player_stats.headshots + EXCLUDED.headshots,
           boss_kills = player_stats.boss_kills + EXCLUDED.boss_kills, best_day = GREATEST(player_stats.best_day, EXCLUDED.best_day),
           play_seconds = player_stats.play_seconds + EXCLUDED.play_seconds, first_seen = LEAST(player_stats.first_seen, EXCLUDED.first_seen),
           crossings = player_stats.crossings + EXCLUDED.crossings, map1_at = LEAST(player_stats.map1_at, EXCLUDED.map1_at),
           prestige = GREATEST(player_stats.prestige, EXCLUDED.prestige),
           pvp_xp = LEAST(${STAT_MAX}::bigint, player_stats.pvp_xp::bigint + EXCLUDED.pvp_xp)::int, dinar = LEAST(${STAT_MAX}::bigint, player_stats.dinar::bigint + EXCLUDED.dinar)::int,
           owned = ARRAY(SELECT DISTINCT unnest(player_stats.owned || EXCLUDED.owned)), ${P_ADD}`,
        [`u:${userId}`, userId, username, guest.kills, guest.nights, guest.wins, guest.revives, guest.games, guest.deaths, guest.downs, guest.headshots, guest.boss_kills, guest.best_day, guest.play_seconds, guest.first_seen, guest.xp, guest.perks, guest.respecs, guest.crossings, guest.map1_at, guest.prestige || 0, guest.pvp_xp || 0, guest.dinar || 0, guest.owned || [], ...BOARD_STATS.map((k) => guest[k])]
      );
      // the matches they played as a guest are theirs too
      await t.query('UPDATE match_players SET user_id = $1, guest_key = NULL WHERE guest_key = $2', [userId, g]);
      await t.query('UPDATE pvp_players SET user_id = $1, guest_key = NULL WHERE guest_key = $2', [userId, g]);
      return true;
    });
  }

  // an account's lifetime stats, and its place in the board's: { kills, ..., ranks: { kills: n } } or null
  async forUser(userId) {
    const key = `u:${userId}`;
    await this.flush();
    const r = (await this.db.query(`SELECT *, ${BOARD_STATS.map((k) => `(SELECT count(*)::int FROM player_stats o WHERE o.${k} > s.${k}) AS rank_${k}`).join(', ')} FROM player_stats s WHERE key = $1`, [key])).rows[0];
    if (!r) return null;
    const ranks = {};
    for (const k of BOARD_STATS) ranks[k] = r[k] > 0 ? r[`rank_${k}`] + 1 : 0;
    return { xp: r.xp, ...Object.fromEntries(BOARD_STATS.map((k) => [k, r[k]])), kills: r.kills, nights: r.nights, wins: r.wins, revives: r.revives, games: r.games, deaths: r.deaths, downs: r.downs, headshots: r.headshots, bossKills: r.boss_kills, bestDay: r.best_day, playSeconds: r.play_seconds, firstSeen: r.first_seen, ranks };
  }

  // An account's public profile by its name (any case): what the board shows of it, its level and its perks. null for
  // nobody by that name
  async profile(username) {
    const name = typeof username === 'string' ? username.trim().slice(0, 32) : '';
    if (!name) return null;
    await this.flush();
    const r = (await this.db.query(`SELECT u.username, u.created_at, s.* FROM users u LEFT JOIN player_stats s ON s.key = 'u:' || u.id WHERE lower(u.username) = lower($1)`, [name])).rows[0];
    if (!r) return null;
    const xp = r.xp || 0;
    const n = (v) => Math.max(0, v | 0);
    return {
      username: r.username,
      since: r.created_at,
      xp,
      level: pvpInfo(r.pvp_xp || 0).level,
      prestige: r.prestige || 0,
      perks: cleanPerks(r.perks, xp, r.prestige || 0),
      pvp: r.pvp_xp || 0,
      stats: { ...Object.fromEntries(BOARD_STATS.map((k) => [k, n(r[k])])), kills: n(r.kills), nights: n(r.nights), wins: n(r.wins), revives: n(r.revives), games: n(r.games), deaths: n(r.deaths), downs: n(r.downs), headshots: n(r.headshots), bossKills: n(r.boss_kills), bestDay: n(r.best_day), playSeconds: n(r.play_seconds) },
    };
  }

  async close() {
    clearInterval(this.timer);
    await this.flush();
  }
}
