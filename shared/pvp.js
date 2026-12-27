// The PvP level: what a match earns, the level it makes, and the guns and camos each level opens. Kept apart from the campaign's
// XP and level (shared/progress.js): neither gives the other anything. The server decides what may be carried (allowed).
// The four guns everybody starts with are the all-round ones. What is opened later is different, not better: each kills
// sooner somewhere and is worse everywhere else, so that a new player is never outgunned for being new (docs/design.md).
import { ITEM } from './defs/itemdefs.js';
import { FIT } from './defs/mods.js';
import { ROUNDS } from './rounds.js';
export { ROUNDS };

export const PVP_XP = { KILL: 100, BOT: 50, HEAD: 25, WIN: 400, MATCH: 150, MULTI: 25, REVIVE: 60 };
export const MULTI_S = 4; // s between two kills that still make a double, and so on up
export const multiXp = (n) => PVP_XP.MULTI * Math.min(5, Math.max(0, n - 1)); // on top, for the nth of them
export const PVP_CAP = 50;
export const pvpNeed = (level) => 400 + 150 * level; // XP from this level to the next
export function pvpInfo(xp) {
  let into = Math.max(0, Math.floor(xp || 0));
  let level = 1;
  while (level < PVP_CAP && into >= pvpNeed(level)) into -= pvpNeed(level++);
  const need = level < PVP_CAP ? pvpNeed(level) : 0;
  return { level, into, need, frac: need ? into / need : 1 };
}

// (fit: what is on it, as s.fit has the primary's; quiet: a silencer. No lasers: a yard full of red dots says where nobody is)
export const GUNS = [
  { name: 'AK-47', gun: ITEM.AK47, fit: FIT.DOT, level: 1, blurb: 'Hits hard, kicks' },
  { name: 'M4A1', gun: ITEM.M4A1, fit: FIT.DOT, quiet: true, level: 1, blurb: 'Steady, silenced' },
  { name: 'MP5', gun: ITEM.MP5, fit: 0, level: 1, blurb: 'Fast, best on the move' },
  { name: 'Shotgun', gun: ITEM.SHOTGUN, fit: 0, level: 1, blurb: 'Six shells, up close' },
  { name: 'Double barrel', gun: ITEM.DB_SHOTGUN, fit: 0, level: 3, blurb: 'Two shots, then pray' },
  { name: 'Hunting rifle', gun: ITEM.HUNTING_RIFLE, fit: 0, level: 6, blurb: 'One shot, one second' },
  { name: 'Crossbow', gun: ITEM.CROSSBOW, fit: FIT.DOT, level: 10, blurb: 'One quiet bolt' },
  { name: 'AA-12', gun: ITEM.AA12, fit: 0, level: 1, blurb: 'Full-auto buckshot', plain: true }, // (last: a kit is kept by its number here. plain: its own grey, unless a camo is picked)
];
export const STARTERS = 4; // the first of them, which bots carry
export const SIDEARMS = [
  { name: 'Pistol', gun: ITEM.PISTOL, level: 1 },
  { name: 'Revolver', gun: ITEM.REVOLVER, level: 4 },
  { name: 'Desert Eagle', gun: ITEM.DEAGLE, level: 8 },
];
export const CAMOS = [
  { name: 'Team colors', item: 0, level: 1 },
  { name: 'Woodland', item: ITEM.SKIN_WOODLAND, level: 2 },
  { name: 'Arctic', item: ITEM.SKIN_ARCTIC, level: 5 },
  { name: 'Blood Tiger', item: ITEM.SKIN_CRIMSON, level: 7 },
  { name: 'Toxic', item: ITEM.SKIN_TOXIC, level: 9 },
  { name: 'Damascus', item: ITEM.SKIN_DAMASCUS, level: 12 },
  { name: 'Gold', item: ITEM.SKIN_GOLD, level: 15 },
  { name: 'Molten', item: ITEM.SKIN_MOLTEN, level: 20 },
  { name: 'Abyss', item: ITEM.SKIN_ABYSS, level: 25 },
];
// what somebody is besides their gun
export const PERKS = [
  { name: 'Rifleman', blurb: 'No kit: half again the ammo', level: 1, ammo: 1.5 },
  { name: 'Medic', blurb: 'A defibrillator: [E] over a fallen teammate', level: 1, medic: true },
];
// the strip under one's name, on the kill cam of whoever one has put down (drawn in client/ui/callcards.js, in this order)
export const CARDS = [
  { name: 'Plain Steel', level: 1 },
  { name: 'Tracer', level: 1 },
  { name: 'Red Line', level: 2 },
  { name: 'Short Final', level: 3 },
  { name: 'Keep Clear', level: 5 },
  { name: 'Night Shift', level: 7 },
  { name: 'Checkered', level: 10 },
  { name: 'Still Beating', level: 13 },
  { name: 'Flashpoint', level: 18 },
  { name: 'High Command', level: 25 },
];
// the medic's paddles: s after a fall that somebody can still be brought back, m to them, s they take, s till they are ready again, the
// health one gets up with, s nothing hurts them then; m a bot goes for it
export const MEDIC = { WINDOW: 10, REACH: 2.4, CHARGE: 1, AGAIN: 1.5, HP: 60, GUARD: 1.2, SEEK: 26 };
// kit: { gun, side, camo, perk, card, round }, an index into each list. What of it this level may carry: the rest is the first of its list
export function allowed(kit, level) {
  const ok = (list, k) => (Number.isInteger(k) && list[k] && list[k].level <= level ? k : 0);
  return { gun: ok(GUNS, kit?.gun), side: ok(SIDEARMS, kit?.side), camo: ok(CAMOS, kit?.camo), perk: ok(PERKS, kit?.perk), card: ok(CARDS, kit?.card), round: ok(ROUNDS, kit?.round) };
}
// what reaching this level opens, by name
export const opensAt = (level) => [...GUNS, ...SIDEARMS, ...CAMOS.map((c) => ({ ...c, name: `${c.name} camo` })), ...ROUNDS.map((c) => ({ ...c, name: `${c.name} rounds` }))].filter((o) => o.level === level && level > 1).map((o) => o.name);
// the next level that opens something, or 0
export const nextOpen = (level) => Math.min(...[...GUNS, ...SIDEARMS, ...CAMOS, ...ROUNDS].map((o) => o.level).filter((l) => l > level), 999) % 999;
// ---------------------------------------------------------------- ranks: ten of them, five steps in each (their badges: client/ui/ranks.js)
// what a bot goes by: nobody's record, only a rank to be known by, the same one for as long as it is in the match
export const botRank = (id) => ({ level: 1 + ((id * 37 + 11) % 28), dashes: (id * 5 + 2) % 6 });
export const RANKS = ['Recruit', 'Rifleman', 'Sergeant', 'Master Sergeant', 'Lieutenant', 'Captain', 'Major', 'Colonel', 'General', 'Warlord'];
// under a badge: six dashes, a sixth of the way to the next each. (The way gets longer with every level: pvpNeed)
export const DASHES = 6;
export function dashesOf(xp) {
  const { need, frac } = pvpInfo(xp);
  return need ? Math.floor(frac * DASHES) : DASHES;
}
export const rankOf = (level) => {
  const k = Math.max(0, Math.min(PVP_CAP, level | 0) - 1);
  return { rank: Math.floor(k / 5), step: (k % 5) + 1 };
};
export const rankName = (level) => {
  const { rank, step } = rankOf(level);
  return `${RANKS[rank]} ${['I', 'II', 'III', 'IV', 'V'][step - 1]}`;
};
