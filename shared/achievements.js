// Achievements: the one list the server and the client both go by (ids, numbers, rules), and the pure rules on a
// player's progress: what a counter has reached, what a batch of progress unlocks, two records merged.
//
// Two kinds:
//   counters  `stat` + `goal`: unlocked once the player's lifetime count of that stat reaches the goal. The counts
//             are ACH_STATS, kept per player (an account's in Postgres, a guest's in their browser's localStorage)
//   feats     no stat: the server sees it happen (server/achievements.js) and says so
// `n` is the achievement's number on the wire (EVT.ACHIEVE, a u16) and `id` its name in storage: neither is ever
// changed or reused. A new achievement takes the next free number.
//
// Who keeps what (docs/ARCHITECTURE.md, Achievements):
//   a guest    the server sends the stat counts as they grow and the feats as they happen; the browser adds them up,
//              decides the counters (applyAchievements) and keeps it all (client/net/achievements.js)
//   an account the server does all of it, against the database (server/userachievements.js), and tells the
//              browser what unlocked. Signing in merges what the browser earned as a guest (mergeProgress).
import { ITEM } from './defs.js';
import { WEAPON_LIST } from './weapons/index.js';
import { GUNS, SIDEARMS, CAMOS, partNeeds, gunStat, gunWork } from './pvp.js';
import { PARTS, PART_SLOTS } from './attach.js';

// The lifetime counts. The index is the stat's number on the wire: append only.
//   the first ten are the campaign's (kills to days), kept for the numbers they hold on the wire; of those only `days` still counts here.
//   A match's (server/pvprecord.js), all of them against the other side:
//   pkills  kills            pheads    of them to the head      previves  HP shots taken when hurt    pwins    matches won
//   pmatch  matches played   pflags    bombs armed and cut              pmvp      times MVP                 pmulti   doubles and better
//   kauto   by assault rifle ksmg      submachine gun           kshot     shotgun                   ksnipe   hunting rifle, crossbow
//   kpistol sidearm          kknife    knife                    kblast    grenade or rocket         klong    from LONG_SHOT m and more
export const ACH_STATS = ['kills', 'nights', 'escapes', 'headshots', 'revives', 'crafted', 'salvaged', 'trees', 'distance', 'days',
  'pkills', 'pheads', 'previves', 'pwins', 'pmatch', 'pflags', 'pmvp', 'pmulti', 'kauto', 'ksmg', 'kshot', 'ksnipe', 'kpistol', 'kknife', 'kblast', 'klong',
  // kills by each gun of the loadout, for what goes on it (shared/pvp.js gunStat): a new gun's goes last
  'g_ak47', 'g_m4a1', 'g_mp5', 'g_shotgun', 'g_db_shotgun', 'g_hunting_rifle', 'g_crossbow', 'g_aa12', 'g_sak21', 'g_honey_badger', 'g_h6', 'g_pistol', 'g_revolver', 'g_deagle', 'g_g34'];
export const ACH_STAT_INDEX = Object.fromEntries(ACH_STATS.map((k, i) => [k, i]));
export const ACH_STAT_MAX = 0x7fffffff;

// EVT.ACHIEVE flags. ACCOUNT: what it names is the player's account's, already kept by the server (only unlocks
// follow); without it, it is a guest's progress for the browser to add to its own
export const ACHF = { ACCOUNT: 1 };

export const ACH_TIERS = ['bronze', 'silver', 'gold', 'platinum', 'majestic', 'legendary', 'mythic'];

// what one pays, in the matches' XP (shared/pvp.js): a bronze one is two kills' worth, a mythic one a level or more
export const ACH_XP = { bronze: 1000, silver: 3000, gold: 7500, platinum: 15000, majestic: 25000, legendary: 40000, mythic: 60000 };
export const ACH_GROUPS = [
  ['progress', 'Career'],
  ['guns', 'Gun challenges'],
  ['combat', 'Medals'],
  ['social', 'Social'],
];
export const LONG_SHOT = 40;

// icon: a glyph name (client/ui/icons.js), or 'item:<id>' for an item's icon. unit 'm': the stat is metres
const C = (n, id, tier, stat, goal, name, desc, icon, extra) => ({ n, id, group: 'progress', tier, stat, goal, name, desc, icon, ...extra });
const F = (n, id, group, tier, name, desc, icon, extra) => ({ n, id, group, tier, name, desc, icon, ...extra });

export const ACHIEVEMENTS = [
  // ---- careers: lifetime counts (600 and up: the campaign's had the numbers under it)
  C(600, 'pkills_1', 'bronze', 'pkills', 1, 'First Blood', 'Get a kill.', 'skull'),
  C(601, 'pkills_25', 'bronze', 'pkills', 25, 'Finding Your Feet', 'Get 25 kills.', 'skull'),
  C(602, 'pkills_100', 'silver', 'pkills', 100, 'Body Count', 'Get 100 kills.', 'skull'),
  C(603, 'pkills_500', 'gold', 'pkills', 500, 'Veteran', 'Get 500 kills.', 'skull'),
  C(604, 'pkills_1000', 'platinum', 'pkills', 1000, 'One Thousand', 'Get 1,000 kills.', 'skull'),
  C(605, 'pkills_5000', 'legendary', 'pkills', 5000, 'War Machine', 'Get 5,000 kills.', 'skull'),
  C(606, 'pkills_20000', 'mythic', 'pkills', 20000, 'Nobody Left', 'Get 20,000 kills.', 'skull'),
  C(607, 'pheads_10', 'bronze', 'pheads', 10, 'Sharpshooter', 'Get 10 kills to the head.', 'headshot'),
  C(608, 'pheads_100', 'gold', 'pheads', 100, 'Headhunter', 'Get 100 kills to the head.', 'headshot'),
  C(609, 'pheads_500', 'platinum', 'pheads', 500, 'Dead Eye', 'Get 500 kills to the head.', 'headshot'),
  C(610, 'pheads_2500', 'mythic', 'pheads', 2500, 'One Shot, One Kill', 'Get 2,500 kills to the head.', 'headshot'),
  C(611, 'previves_1', 'bronze', 'previves', 1, 'Shot in the Arm', 'Take an HP shot with less than half your health left.', 'cross'),
  C(612, 'previves_25', 'gold', 'previves', 25, 'Field Medic', 'Take 25 HP shots with less than half your health left.', 'cross'),
  C(613, 'previves_100', 'platinum', 'previves', 100, 'Will Not Go Down', 'Take 100 HP shots with less than half your health left.', 'cross'),
  C(614, 'pwins_1', 'bronze', 'pwins', 1, 'Winner', 'Win a match.', 'trophy'),
  C(615, 'pwins_10', 'silver', 'pwins', 10, 'Winning Habit', 'Win 10 matches.', 'trophy'),
  C(616, 'pwins_25', 'gold', 'pwins', 25, 'Champion', 'Win 25 matches.', 'trophy'),
  C(617, 'pwins_100', 'legendary', 'pwins', 100, 'Dynasty', 'Win 100 matches.', 'trophy'),
  C(618, 'pmatch_5', 'bronze', 'pmatch', 5, 'Reporting In', 'Play 5 matches to the end.', 'people'),
  C(619, 'pmatch_50', 'silver', 'pmatch', 50, 'Regular', 'Play 50 matches to the end.', 'people'),
  C(620, 'pmatch_250', 'platinum', 'pmatch', 250, 'Lifer', 'Play 250 matches to the end.', 'people'),
  C(621, 'pflags_1', 'bronze', 'pflags', 1, 'Planted', 'Arm or cut a bomb.', 'flag'),
  C(622, 'pflags_25', 'silver', 'pflags', 25, 'Bomb Squad', 'Arm or cut 25 bombs.', 'flag'),
  C(623, 'pflags_100', 'gold', 'pflags', 100, 'Red Wire, Blue Wire', 'Arm or cut 100 bombs.', 'flag'),
  C(624, 'pmvp_1', 'silver', 'pmvp', 1, 'Star of the Show', 'Be the MVP of a match.', 'star'),
  C(625, 'pmvp_10', 'platinum', 'pmvp', 10, 'Everybody Watch This', 'Be the MVP of 10 matches.', 'star'),
  C(626, 'pmulti_5', 'bronze', 'pmulti', 5, 'Two for One', 'Get 5 double kills or better.', 'bolt'),
  C(627, 'pmulti_50', 'silver', 'pmulti', 50, 'Double Vision', 'Get 50 double kills or better.', 'bolt'),
  C(628, 'pmulti_250', 'platinum', 'pmulti', 250, 'Chain Reaction', 'Get 250 double kills or better.', 'bolt'),
  C(629, 'kauto_50', 'bronze', 'kauto', 50, 'Rifle Drill', 'Get 50 kills with an assault rifle.', `item:${ITEM.AK47}`),
  C(630, 'kauto_500', 'gold', 'kauto', 500, 'Full Auto', 'Get 500 kills with an assault rifle.', `item:${ITEM.AK47}`),
  C(631, 'ksmg_50', 'bronze', 'ksmg', 50, 'Close Quarters', 'Get 50 kills with the MP5.', `item:${ITEM.MP5}`),
  C(632, 'ksmg_250', 'gold', 'ksmg', 250, 'Bullet Hose', 'Get 250 kills with the MP5.', `item:${ITEM.MP5}`),
  C(633, 'kshot_50', 'bronze', 'kshot', 50, 'Buckshot', 'Get 50 kills with a shotgun.', `item:${ITEM.SHOTGUN}`),
  C(634, 'kshot_250', 'gold', 'kshot', 250, 'Room Clearer', 'Get 250 kills with a shotgun.', `item:${ITEM.SHOTGUN}`),
  C(635, 'ksnipe_25', 'bronze', 'ksnipe', 25, 'Patience', 'Get 25 kills with a scoped rifle or the crossbow.', `item:${ITEM.HUNTING_RIFLE}`),
  C(636, 'ksnipe_200', 'gold', 'ksnipe', 200, 'Long Watch', 'Get 200 kills with a scoped rifle or the crossbow.', `item:${ITEM.HUNTING_RIFLE}`),
  C(637, 'kpistol_10', 'bronze', 'kpistol', 10, 'Backup Plan', 'Get 10 kills with a sidearm.', `item:${ITEM.PISTOL}`),
  C(638, 'kpistol_75', 'gold', 'kpistol', 75, 'Gunslinger', 'Get 75 kills with a sidearm.', `item:${ITEM.PISTOL}`),
  C(639, 'kknife_5', 'bronze', 'kknife', 5, 'Up Close', 'Get 5 kills with the knife.', `item:${ITEM.KNIFE}`),
  C(640, 'kknife_50', 'gold', 'kknife', 50, 'Silent Work', 'Get 50 kills with the knife.', `item:${ITEM.KNIFE}`),
  C(641, 'kblast_5', 'bronze', 'kblast', 5, 'Fire in the Hole', 'Get 5 kills with explosives.', `item:${ITEM.GRENADE}`),
  C(642, 'kblast_50', 'gold', 'kblast', 50, 'Demolition', 'Get 50 kills with explosives.', `item:${ITEM.GRENADE}`),
  C(643, 'klong_5', 'bronze', 'klong', 5, 'Reach Out', `Get 5 kills from ${LONG_SHOT} m or more.`, 'search'),
  C(644, 'klong_50', 'gold', 'klong', 50, 'Overwatch', `Get 50 kills from ${LONG_SHOT} m or more.`, 'search'),
  C(645, 'days_3', 'bronze', 'days', 3, 'Back for More', 'Play on 3 different days.', 'sun'),
  C(646, 'days_30', 'gold', 'days', 30, 'Habit', 'Play on 30 different days.', 'sun'),
  // ---- medals: seen to happen (server/pvprecord.js)
  F(32, 'kill_pistol', 'combat', 'bronze', 'Sidearm', 'Get a kill with a sidearm.', `item:${ITEM.PISTOL}`),
  F(33, 'kill_shotgun', 'combat', 'bronze', 'Boomstick', 'Get a kill with a shotgun.', `item:${ITEM.SHOTGUN}`),
  F(34, 'kill_rifle', 'combat', 'bronze', 'Rifleman', 'Get a kill with a rifle.', `item:${ITEM.AK47}`),
  F(38, 'kill_knife', 'combat', 'bronze', 'Personal', 'Get a kill with the knife.', `item:${ITEM.KNIFE}`),
  F(647, 'triple', 'combat', 'silver', 'Triple Kill', 'Get 3 kills in a row, none of them more than a few seconds after the last.', 'bolt'),
  F(648, 'quadra', 'combat', 'gold', 'Quadra Kill', 'Get 4 kills in a row like that.', 'bolt'),
  F(649, 'penta', 'combat', 'platinum', 'Unstoppable', 'Get 5 kills in a row like that.', 'crown'),
  F(650, 'streak_5', 'combat', 'silver', 'On a Roll', 'Get 5 kills without dying.', 'flame'),
  F(651, 'streak_10', 'combat', 'platinum', 'Untouchable', 'Get 10 kills without dying.', 'flame'),
  F(652, 'frag_3', 'combat', 'gold', 'Three in One', 'Kill 3 with one grenade.', `item:${ITEM.GRENADE}`),
  F(653, 'long_80', 'combat', 'gold', 'Postcard', 'Get a kill from 80 m or more.', 'search'),
  F(654, 'match_20', 'combat', 'gold', 'Twenty Bomb', 'Get 20 kills in one match.', 'bossSkull'),
  F(655, 'revive_3', 'combat', 'silver', 'Triage', 'Take 3 HP shots in one match, each with less than half your health left.', 'cross'),
  F(656, 'last_word', 'combat', 'silver', 'The Last Word', 'Get the kill that ends the match: everybody watches it.', 'trophy'),
  F(657, 'payback', 'combat', 'bronze', 'Payback', 'Kill whoever killed you last.', 'claw'),
  F(658, 'nailed_it', 'combat', 'silver', 'From the Grave', 'Get a kill after you are dead.', 'skull'),
  // ---- with other people
  F(60, 'friend', 'social', 'bronze', 'Better Together', 'Play in a game with a friend.', 'people'),
  F(61, 'stranger', 'social', 'bronze', 'Kindness of Strangers', 'Bring back a teammate who is not on your friends list.', 'personPlus'),
  F(62, 'invited', 'social', 'bronze', 'Plus One', 'Join an invite-only game.', 'link'),
];
// ---- what each gun of the loadout earns for itself: what goes on it (shared/attach.js), and three camos no other way comes by
// (n: 1000, and twenty for each gun by its place in ACH_STATS; opens: what it is, in words; camo: which, of CAMOS)
const WORK = [
  ...PART_SLOTS.flatMap((slot) => PARTS[slot].map((p, k) => ({ slot, part: k, goal: p.kills, tier: p.kills >= 40 ? 'silver' : 'bronze', xp: p.kills >= 40 ? 100 : 50, name: p.name, opens: p.name })).filter((w) => w.goal)),
  ...CAMOS.map((c, camo) => ({ c, camo })).filter(({ c }) => c.mastery).map(({ c, camo }, i) => ({ camo, goal: c.mastery, tier: ['silver', 'gold', 'platinum'][i], xp: [200, 400, 800][i], name: c.name, opens: `${c.name} camo` })),
].sort((a, b) => a.goal - b.goal);
for (const o of [...GUNS, ...SIDEARMS]) {
  const stat = gunStat(o.gun), at = ACH_STATS.indexOf(stat);
  WORK.forEach((w, k) => {
    if (w.slot && !partNeeds(o, w.slot, w.part)) return;
    ACHIEVEMENTS.push({ n: 1000 + 20 * at + k, id: gunWork(o.gun, w.goal), group: 'guns', tier: w.tier, stat, goal: w.goal, name: `${o.name}: ${w.name}`, desc: `Get ${w.goal} kills with the ${o.name}.`, icon: `item:${o.gun}`, xp: w.xp, gun: o.gun, camo: w.camo, opens: `${w.opens} for the ${o.name}` });
  });
}
for (const a of ACHIEVEMENTS) a.xp ??= ACH_XP[a.tier];

export const ACH_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export const ACH_BY_N = [];
for (const a of ACHIEVEMENTS) ACH_BY_N[a.n] = a;

// The kind of weapon a kill counts for (combat's "first kill with..."), by the weapon on the kill
// (a weapon's is `feat` in its file, shared/weapons/)
export const KILL_FEATS = Object.fromEntries(WEAPON_LIST.filter((w) => w.feat).map((w) => [w.id, w.feat]));
// ...and the count it goes on
const COUNT = {
  kauto: [ITEM.AK47, ITEM.M4A1, ITEM.SAK21, ITEM.HONEY_BADGER],
  ksmg: [ITEM.MP5],
  kshot: [ITEM.SHOTGUN, ITEM.DB_SHOTGUN, ITEM.AA12],
  ksnipe: [ITEM.HUNTING_RIFLE, ITEM.CROSSBOW, ITEM.H6],
  kpistol: [ITEM.PISTOL, ITEM.REVOLVER, ITEM.DEAGLE, ITEM.G34],
  kknife: [ITEM.KNIFE],
  kblast: [ITEM.GRENADE, ITEM.PIPEBOMB, ITEM.RPG, ITEM.CLAYMORE, ITEM.BETTY],
};
export const GUN_COUNT = Object.fromEntries([...GUNS, ...SIDEARMS].map((o) => [o.gun, gunStat(o.gun)]));
export const KILL_COUNT = Object.fromEntries(Object.entries(COUNT).flatMap(([stat, list]) => list.map((w) => [w, stat])));

// ---------------------------------------------------------------- the rules
const whole = (v, max = ACH_STAT_MAX) => (typeof v === 'number' && v > 0 ? Math.min(Math.floor(v), max) : 0);
const EARLIEST = Date.UTC(2024, 0, 1); // (no unlock is older than the game)

// is this one a feat (the server says it happened), not a counter?
export const isFeat = (id) => {
  const a = ACH_BY_ID.get(id);
  return !!a && !a.stat;
};

// The counters reached by these counts that are not in `unlocked` (an object: id -> when) yet: [id]
export function counterUnlocks(stats, unlocked = {}) {
  const out = [];
  for (const a of ACHIEVEMENTS) if (a.stat && !unlocked[a.id] && (stats[a.stat] || 0) >= a.goal) out.push(a.id);
  return out;
}

// A record of the right shape out of anything at all: { stats: { stat: n }, unlocked: { id: ms } }. Unknown stats and
// achievements are dropped, counts are whole numbers in range, and a time that is no time is "some time" (1). The
// stored or posted value is never trusted.
export function sanitizeProgress(raw, now = Date.now()) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const s = o.stats && typeof o.stats === 'object' ? o.stats : {};
  const u = o.unlocked && typeof o.unlocked === 'object' && !Array.isArray(o.unlocked) ? o.unlocked : {};
  const stats = {};
  for (const k of ACH_STATS) stats[k] = whole(s[k]);
  const unlocked = {};
  for (const id of Object.keys(u)) {
    if (!ACH_BY_ID.has(id)) continue;
    const t = whole(u[id], now);
    unlocked[id] = t >= EARLIEST ? t : 1;
  }
  return { stats, unlocked };
}

// Two records of one player as one (a guest's browser and their account): the greater of each count, every
// unlock of either at the earlier of its two times. Neither is changed.
export function mergeProgress(a, b) {
  const stats = {};
  for (const k of ACH_STATS) stats[k] = Math.max(a.stats[k] || 0, b.stats[k] || 0);
  const unlocked = { ...a.unlocked };
  for (const [id, t] of Object.entries(b.unlocked)) unlocked[id] = unlocked[id] ? Math.min(unlocked[id], t) : t;
  return { stats, unlocked };
}

// Adds what came in to a record, in place: counts (`add`: stat -> n), feats (ids) and every counter that now
// reaches its goal. -> the ids newly unlocked, feats first
export function applyAchievements(prog, add = {}, feats = [], now = Date.now()) {
  const fresh = [];
  for (const k of ACH_STATS) {
    const n = whole(add[k]);
    if (n) prog.stats[k] = Math.min(ACH_STAT_MAX, (prog.stats[k] || 0) + n);
  }
  for (const id of feats) {
    if (!isFeat(id) || prog.unlocked[id]) continue;
    prog.unlocked[id] = now;
    fresh.push(id);
  }
  for (const id of counterUnlocks(prog.stats, prog.unlocked)) {
    prog.unlocked[id] = now;
    fresh.push(id);
  }
  return fresh;
}

// How far along a counter is: { have, goal } (have capped at goal); null for a feat
export function achProgress(a, stats) {
  if (!a.stat) return null;
  return { have: Math.min(a.goal, stats[a.stat] || 0), goal: a.goal };
}
