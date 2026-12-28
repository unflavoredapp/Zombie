// The stats page's numbers (server/publicstats.js) against PGlite:
//   - three matches whose every number is known, written through the match store as a game's would be: the totals, the running totals
//     before a range, the day rows, the records, the guns and the top players come out exactly;
//   - a real match, played by the game and ended: what each person did in it reaches the page, the ranking and their achievements;
//   - the public answer names no account id and no guest key; the admin's answer from the same matches;
//   - an empty database answers every range with zeros, not an error; an answer is kept for a while, and a range that is not one is 30 days;
//   - 60 days of made-up history (scripts/seed-stats.js): the totals agree with the tables, every range answers.
import { randomUUID } from 'node:crypto';
import { openDb } from '../server/db/index.js';
import { migrate } from '../server/db/migrate.js';
import { MatchStore } from '../server/matchstore.js';
import { PublicStats, label } from '../server/publicstats.js';
import { seedStats } from './seed-stats.js';

const fails = [];
const check = (name, ok, info = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`);
  if (!ok) fails.push(name);
};

const db = await openDb('pglite:memory');
await migrate(db);
const ps = new PublicStats({ db, live: () => ({ games: 2, players: 5, list: [{ code: 'ABCDEF', name: 'Open game', players: 3, max: 8, day: 2, phase: 1 }] }) });

// ---------------------------------------------------------------- an empty database
{
  let ok = true;
  for (const r of ['7d', '30d', '90d', 'all']) {
    const v = await ps.publicView(r);
    const a = await ps.adminView(r);
    ok &&= v.enabled && v.totals.kills === 0 && v.totals.matches === 0 && v.daily.length === 1 && v.heatmap.length === 168 && v.online24h.length >= 96 && Object.values(v.records).every((x) => x === null) && a.actives.mau === 0;
  }
  check('an empty database answers every range with zeros', ok);
  ps.cache.clear();
}

// ---------------------------------------------------------------- three known matches
const ANN = { id: randomUUID(), name: 'Ann' };
await db.query(`INSERT INTO users (id, email, username, password_hash, created_at) VALUES ($1, 'ann@example.com', 'Ann', 'x', now() - interval '20 days')`, [ANN.id]);
const BOB_KEY = 'b0b'.repeat(21) + 'b';
const store = new MatchStore({ db, build: 'abc1234def' });
const H = 3600_000;
const now = Date.now();
const stint = (matchId, who, joinedAt, seconds, o) => ({
  k: 'player', matchId, userId: who.userId ?? null, guestKey: who.guestKey ?? null, name: who.name, firstStint: true, joinedAt, leftAt: joinedAt + seconds * 1000, seconds,
  joinedDay: 1, joinedPhase: 'day', leftDay: o.leftDay ?? 2, leftPhase: o.leftPhase ?? 'night', leftReason: o.leftReason ?? 'match_end', outcome: o.outcome ?? 'dead',
  kills: o.kills, zombieKills: 0, deaths: o.deaths ?? 0, downs: o.downs ?? 0, revivesGiven: o.revives ?? 0, revivesReceived: 0, damageDealt: 0, damageTaken: 0,
  shots: o.shots ?? 0, hits: 0, headshots: o.headshots ?? 0, bossKills: o.bossKills ?? 0, nightsSurvived: o.nights ?? 0, distanceM: o.distanceM ?? 0, crafted: 0, built: o.built ?? 0,
  itemsUsed: 0, cachesSearched: 0, suppliesFound: 0, suppliesInstalled: 0, pingAvg: 50, killsByType: o.killsByType ?? {}, killsByWeapon: o.killsByWeapon ?? {},
  damageTakenBy: {}, shotsByWeapon: o.shotsByWeapon ?? {}, hitsByWeapon: {}, craftedItems: {}, builtTypes: {}, usedItems: {}, stats: { longestLifeS: o.life ?? 0 },
});
const match = (id, startedAt, o) => store.push({ k: 'match', id, startedAt, seed: 1, startDay: 1, seats: 8, protocol: 37, settings: { difficulty: o.mode } });
const end = (id, endedAt, o) =>
  store.push({ k: 'match_end', matchId: id, endedAt, outcome: o.outcome, lastDay: o.lastDay, lastPhase: 'night', nightsSurvived: o.nights, durationS: o.durationS, peakPlayers: o.peak, uniquePlayers: o.peak, playerSeconds: 0, suppliesInstalled: 0, suppliesNeeded: 7, engineStartedS: null, escaped: 0, kills: o.kills, deaths: 0, downs: 0, revives: 0, structuresBuilt: 0, structuresLost: o.lost ?? 0, summary: {} });

// match 1, 10 days ago: Ann (account) and Bob (guest), wiped on night 2
const m1 = randomUUID();
const t1 = now - 10 * 24 * H;
match(m1, t1, { mode: 'nightfall' });
store.push(stint(m1, { userId: ANN.id, name: 'Ann' }, t1, 1200, { kills: 30, deaths: 1, downs: 2, headshots: 5, shots: 100, nights: 1, revives: 1, distanceM: 1500, built: 4, life: 600, killsByType: { walker: 25, runner: 5 }, killsByWeapon: { ak47: 30 }, shotsByWeapon: { ak47: 100 } }));
store.push(stint(m1, { guestKey: BOB_KEY, name: 'Bob' }, t1 + 5000, 1100, { kills: 10, deaths: 1, nights: 1, distanceM: 900, life: 500, killsByType: { walker: 10 }, killsByWeapon: { pistol: 10 } }));
store.push({ k: 'night', matchId: m1, night: 1, startedAt: t1 + 400_000, endedAt: t1 + 580_000, durationS: 180, theme: null, boss: null, bossKilled: false, hordeSize: 40, hordeHpMul: 1, playersStart: 2, survivorsStart: 2, survivorsEnd: 2, kills: 25, structuresLost: 1, downs: 0, deaths: 0, revives: 0, outcome: 'dawn' });
store.push({ k: 'night', matchId: m1, night: 2, startedAt: t1 + 900_000, endedAt: t1 + 1_080_000, durationS: 180, theme: null, boss: 'boss_brute', bossKilled: false, hordeSize: 60, hordeHpMul: 1, playersStart: 2, survivorsStart: 2, survivorsEnd: 0, kills: 15, structuresLost: 3, downs: 2, deaths: 2, revives: 1, outcome: 'wipe' });
store.push({ k: 'event', matchId: m1, at: t1 + 1_000_000, t: 1000, day: 2, phase: 'night', type: 'death', userId: ANN.id, name: 'Ann', x: 0, z: 0, data: { cause: 'boss_brute' } });
store.push({ k: 'sample', matchId: m1, t: 30, at: t1 + 30_000, day: 1, phase: 'day', players: 2, survivors: 2, downed: 0, dead: 0, zombies: 10, tickMs: 0.5, tickP99: 1, pingAvg: 50 });
end(m1, t1 + 1200_000, { outcome: 'wipe', lastDay: 2, nights: 1, durationS: 1200, peak: 2, kills: 40, lost: 4 });

// match 2, 2 days ago: Ann alone, escaped on day 5 (Ann is back: the same player)
const m2 = randomUUID();
const t2 = now - 2 * 24 * H;
match(m2, t2, { mode: 'ember' });
store.push(stint(m2, { userId: ANN.id, name: 'Ann' }, t2, 2400, { kills: 50, headshots: 20, shots: 150, nights: 4, outcome: 'escaped', bossKills: 1, distanceM: 4000, life: 2400, killsByType: { walker: 30, runner: 15, boss_brute: 5 }, killsByWeapon: { ak47: 40, bat: 10 } }));
end(m2, t2 + 2400_000, { outcome: 'victory', lastDay: 5, nights: 4, durationS: 2400, peak: 1, kills: 50 });

// match 3, 1 hour ago: Cy (no id at all) walked out after 50 s
const m3 = randomUUID();
const t3 = now - H;
match(m3, t3, { mode: 'nightfall' });
store.push(stint(m3, { name: 'Cy' }, t3, 50, { kills: 1, leftReason: 'left', outcome: 'left', leftDay: 1, leftPhase: 'day' }));
end(m3, t3 + 60_000, { outcome: 'abandoned', lastDay: 1, nights: 0, durationS: 60, peak: 1, kills: 1 });
// ...and what was done in them (the third nobody played to its end)
const did = (o) => ({ userId: null, guestKey: null, seconds: 600, kills: 0, deaths: 0, heads: 0, revives: 0, flags: 0, shots: 0, hits: 0, points: 0, bestStreak: 0, bestMulti: 0, longest: 0, won: false, mvp: false, weapons: {}, ...o });
store.push({ k: 'pvp', endedAt: t1 + 1200_000, mode: 'tdm', seconds: 600, people: 2, bots: 10, won: 0, score: [75, 60], players: [
  did({ userId: ANN.id, name: 'Ann', kills: 30, deaths: 10, heads: 5, revives: 1, shots: 100, hits: 40, points: 2000, bestStreak: 7, bestMulti: 3, longest: 41, won: true, mvp: true, weapons: { ak47: { kills: 25, heads: 5, shots: 90, hits: 38 }, knife: { kills: 5, heads: 0, shots: 0, hits: 0 } } }),
  did({ guestKey: BOB_KEY, name: 'Bob', kills: 10, deaths: 12, points: 500, bestStreak: 2, bestMulti: 1, weapons: { pistol: { kills: 10, heads: 0, shots: 20, hits: 10 } } })] });
store.push({ k: 'pvp', endedAt: t2 + 2400_000, mode: 'conquest', seconds: 900, people: 1, bots: 47, won: 1, score: [0, 120], players: [
  did({ userId: ANN.id, name: 'Ann', kills: 50, deaths: 10, heads: 20, flags: 4, shots: 150, hits: 60, points: 4000, bestStreak: 9, bestMulti: 4, longest: 88, weapons: { ak47: { kills: 50, heads: 20, shots: 150, hits: 60 } } })] });
await store.flush();
await store.close();

{
  const v = await ps.publicView('all');
  const t = v.totals;
  check('totals: kills, players, accounts and guests', t.kills === 90 && t.players === 3 && t.accounts === 1 && t.guests === 2, JSON.stringify(t));
  check('totals: matches, headshots, accuracy, flags, revives, triples', t.matches === 2 && t.headshots === 25 && t.headPct === 28 && t.shots === 250 && t.accuracy === 40 && t.flags === 4 && t.revives === 1 && t.triples === 2, JSON.stringify(t));
  check('totals: the hours are everybody\'s, the first match when it ended', t.hours === Math.round(((1200 + 1100 + 2400 + 50) / 3600) * 10) / 10 && Math.abs(new Date(t.firstMatchAt).getTime() - t1 - 1200_000) < 1000);
  check('live: what the lobby says is there now', v.live.players === 5 && v.live.games === 2 && v.live.list.length === 1);

  const daySum = (k) => v.daily.reduce((a, d) => a + d[k], 0);
  check('days: one row for every day from the first match to today', v.daily.length === 11 && v.daily.at(-1).day === new Date().toISOString().slice(0, 10), `${v.daily.length} rows`);
  check('days: kills, headshots, matches and new players add up to the totals', daySum('kills') === 90 && daySum('headshots') === 25 && daySum('matches') === 2 && daySum('newPlayers') === 3);
  check('days: the busiest moment from the samples', v.daily[0].peak === 2);
  check('heatmap: one session begun per first stint, in the hour of the week it began', v.heatmap.reduce((a, b) => a + b, 0) === 4);

  const r = v.records;
  check('records: the most in one match, whose, and in which mode', r.mostKills?.value === 50 && r.mostKills.name === 'Ann' && r.mostKills.mode === 'Conquest' && r.bestStreak.value === 9 && r.bestMulti.value === 4 && r.longestKill.value === 88 && r.mostRevives.value === 1 && r.mostRevives.mode === 'Team Deathmatch' && r.mostFlags.value === 4 && r.mostPoints.value === 4000, JSON.stringify(r));
  check('top players: Ann first with both matches together, then Bob', v.topPlayers.map((p) => `${p.name}:${p.kills}:${p.kd}:${p.headPct}:${p.wins}:${p.mvps}:${p.matches}`).join() === 'Ann:80:4:31:1:1:2,Bob:10:0.83:0:0:0:1' && v.topPlayers[0].account && !v.topPlayers[1].account, JSON.stringify(v.topPlayers));
  check('guns: by their kills, named as the game names them, with headshots and accuracy', v.weapons[0].key === 'ak47' && v.weapons[0].label === 'AK-47' && v.weapons[0].kills === 75 && v.weapons[0].headPct === 33 && v.weapons[0].accuracy === 41 && v.weapons.length === 3, JSON.stringify(v.weapons));
  check('modes and the latest matches, newest first', v.modes.length === 2 && v.modes.find((m) => m.key === 'conquest').wins[1] === 1 && v.recent.length === 2 && v.recent[0].mode === 'Conquest' && v.recent[0].best === 'Ann' && v.recent[0].score[1] === 120);
  const json = JSON.stringify(v);
  check('nothing that says who someone is beyond their name: no account id, no guest key', !json.includes(ANN.id) && !json.includes(BOB_KEY) && !json.includes(m1));

  const w = await ps.publicView('7d');
  check('a range: running totals start from what came before it', w.base.kills === 40 && w.base.players === 2 && w.daily.length === 8 && w.daily.reduce((a, d) => a + d.kills, 0) === 50);
  check('a range: the all-time totals stay all-time', w.totals.kills === 90);
  check('a range that is not one is read as 30 days', (await ps.publicView('nonsense')).range === '30d');
  const again = await ps.publicView('all');
  check('an answer is kept for a while (the same numbers, not asked again)', again.generatedAt === v.generatedAt);

  const a = await ps.adminView('all');
  check('admin: actives today, this week, this month', a.actives.dau === 1 && a.actives.wau === 2 && a.actives.mau === 3 && a.actives.accounts === 1, JSON.stringify(a.actives));
  check('admin: of the first day\'s two new players Ann came back (8 days on: not within the week), Bob never', a.cohorts.length === 2 && a.cohorts[0].newPlayers === 2 && a.cohorts[0].d7 === 0 && a.cohorts[0].ever === 1, JSON.stringify(a.cohorts));
  check('admin: sessions by length, and their median', a.sessions.n === 4 && a.sessions.buckets[0].n === 1 && a.sessions.buckets[3].n === 2 && a.sessions.buckets[4].n === 1 && a.sessions.medianMinutes === 19.2, JSON.stringify(a.sessions));
  check('admin: Cy bounced (left his first run inside 2 minutes)', a.bounce.newPlayers === 3 && a.bounce.bounced === 1);
  check('admin: the deploy the runs were played on, by its short commit', a.builds.length === 1 && a.builds[0].build === 'abc1234' && a.builds[0].matches === 3 && a.builds[0].victoryPct === 50);
  check('admin: where players walk out: Cy on day 1, by day', a.quits.length === 1 && a.quits[0].day === 1 && a.quits[0].byDay === 1);
  check('admin: regulars by hours, guests marked', a.regulars[0].name === 'Ann' && a.regulars[0].account && a.regulars[0].days === 2 && !a.regulars[1].account);
}

// ---------------------------------------------------------------- a match the game plays
{
  const { Game } = await import('../server/game.js');
  const { AchievementStore } = await import('../server/userachievements.js');
  const { DbStats } = await import('../server/dbstats.js');
  const { WORLD } = await import('../shared/acts.js');
  const { ITEM, KILLER } = await import('../shared/defs.js');
  const { C2S, PROTOCOL_VERSION, Writer } = await import('../shared/protocol.js');
  const { CAMOS, allowed } = await import('../shared/pvp.js');
  const stats = new DbStats({ db });
  const kept = new AchievementStore({ db, stats });
  const matches = new MatchStore({ db });
  const g = new Game({ seed: 4, startAct: WORLD.ARENA, bots: 0, log: () => {}, analytics: (r) => matches.push(r), achieve: (m) => kept.add(m.user, m.add, m.feats, m.strangers, { achieved: (...a) => g.ach.achieved(...a) }) });
  const session = g.onOpen({ send() {}, close() {}, end() {} });
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str('Dee');
  g.onMessage(session, w.bytes().slice());
  const dee = [...g.players.values()].find((p) => p.name === 'Dee');
  const DEE = randomUUID();
  await db.query(`INSERT INTO users (id, email, username, password_hash) VALUES ($1, 'dee@example.com', 'Dee', 'x')`, [DEE]);
  await db.query(`INSERT INTO user_achievement_stats (user_id, stat, value) VALUES ($1, 'kpistol', 74)`, [DEE]);
  dee.account = DEE;
  const rec = stats.enter('dee-browser-0001', 'Dee', DEE);
  g.records = { bump: (_r, k, n = 1) => stats.bump(rec, k, n), leave() {} };
  dee.rec = {};
  const run = (s) => {
    for (let i = 0; i < s * 20; i++) g.update();
  };
  run(6);
  g.bots.still = true;
  run(12);
  const foe = () => [...g.players.values()].find((q) => q.bot && q.alive && g.match.enemies(dee, q));
  const down = (weapon, head) => {
    const q = foe();
    q.tdm.guard = 0;
    g.damagePlayer(q, 900, { kind: KILLER.PLAYER, id: dee.id, weapon, headshot: head, x: 0, z: 0 });
  };
  check('a camo a challenge gives is not there before it, unless bought', !allowed({ camo: CAMOS.findIndex((c) => c.by === 'kpistol_75') }, 50, { ids: dee.achDone, own: new Set() }).camo);
  down(ITEM.PISTOL, true);
  run(0.3);
  down(ITEM.AK47, false);
  run(0.3);
  down(ITEM.AK47, false);
  g.match.end(dee.team);
  run(4);
  await matches.flush();
  await kept.flush();
  await stats.flush();
  const n = (await kept.forUser(DEE)).unlocked.map((u) => u.id);
  check('their achievements: a kill, by its gun, three in a row, a win and the MVP', ['pkills_1', 'kill_pistol', 'kill_rifle', 'triple', 'pwins_1', 'pmvp_1', 'kpistol_75'].every((id) => n.includes(id)), n.join());
  check('...and the camo it opens is theirs from then on', allowed({ camo: CAMOS.findIndex((c) => c.by === 'kpistol_75') }, 1, { ids: dee.achDone, own: new Set() }).camo > 0 && (await stats.progress(rec)).achDone.includes('kpistol_75'));
  const row = (await stats.board(rec, new Set([rec]))).rows.find((x) => x.name === 'Dee');
  check('the ranking has them', row.pkills === 3 && row.pheads === 1 && row.pwins === 1 && row.previves === 0, JSON.stringify(row));
  ps.cache.clear();
  const v = await ps.publicView('7d');
  const m = v.recent[0], top = v.topPlayers.find((p) => p.name === 'Dee');
  check('the stats page has the match', m.mode === 'Team Deathmatch' && m.kills === 3 && m.people === 1 && m.bots === 15 && m.best === 'Dee' && top.kills === 3 && top.wins === 1 && top.mvps === 1 && top.account, JSON.stringify([m, top]));
  await matches.close();
}

// ---------------------------------------------------------------- 60 days of made-up history
{
  const big = await openDb('pglite:memory');
  await migrate(big);
  const seeded = await seedStats(big, { days: 60, seed: 11 });
  const ps2 = new PublicStats({ db: big });
  const sum = (await big.query('SELECT sum(kills)::int AS k, count(DISTINCT match_id)::int AS m FROM pvp_players')).rows[0];
  const v = await ps2.publicView('all');
  check('seeded: the totals agree with the tables', v.totals.kills === sum.k && v.totals.matches === sum.m && v.totals.players === seeded.players, `${v.totals.kills} kills, ${v.totals.matches} matches`);
  let ok = true;
  for (const r of ['7d', '30d', '90d']) {
    const x = await ps2.publicView(r);
    const runningEnd = x.base.kills + x.daily.reduce((a, d) => a + d.kills, 0);
    ok &&= runningEnd === v.totals.kills && x.daily.length >= Math.min(60, +r.slice(0, -1));
    const a = await ps2.adminView(r);
    ok &&= a.cohorts.length > 0 && a.health.length > 0 && a.builds.length > 0;
  }
  check('seeded: every range answers, and its running totals end at the all-time total', ok);
  await big.close();
}

await db.close();
console.log(fails.length ? `\n${fails.length} FAILED: ${fails.join('; ')}` : '\nall passed');
process.exit(fails.length ? 1 : 0);
