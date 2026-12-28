// The PvP level: what a match earns, the level it makes, and the guns and camos each level opens. Kept apart from the campaign's
// XP and level (shared/progress.js): neither gives the other anything. The server decides what may be carried (allowed).
// The four guns everybody starts with are the all-round ones. What is opened later is different, not better: each kills
// sooner somewhere and is worse everywhere else, so that a new player is never outgunned for being new (docs/design.md).
import { ITEM } from './defs/itemdefs.js';
import { FIT } from './defs/mods.js';
import { PARTS, PART_SLOTS, goesOn, packParts, unpackParts } from './attach.js';
import { ROUNDS } from './rounds.js';
import { WEAPON_LIST } from './weapons/index.js';
export { ROUNDS };

// a kill is worth 50, one to the head 75 in all; a second within MULTI_S pays 100 more, a third 150 more, and so on up
export const PVP_XP = { KILL: 50, HEAD: 25, MULTI: 50, REVIVE: 200, TAKE: 250, HELP: 120, WIN: 500, MATCH: 150, MVP: 250, ASSIST: 25, SPOT: 20, AGAIN: 5, HELPED: 75, ROUND: 60, ARM: 200, CUT: 300 };
export const ASSIST_S = 8; // s after hurting somebody that their fall to one of ours is an assist
// what it was for, on the wire (EVT.PAID) and on the screen
export const PAID = ['Kill', 'Headshot', 'Multi-kill', 'Teammate revived', 'Flag taken', 'Flag pulled down', 'Victory', 'Match played', 'MVP', 'Challenge', 'Assist', 'Spotted', 'Spot assist', 'Performance', 'Round won', 'Bomb armed', 'Bomb defused'];
export const WHY = { KILL: 0, HEAD: 1, MULTI: 2, REVIVE: 3, TAKE: 4, HELP: 5, WIN: 6, MATCH: 7, MVP: 8, CHALLENGE: 9, ASSIST: 10, SPOT: 11, HELPED: 12, PLAYED: 13, ROUND: 14, ARM: 15, CUT: 16 };
export const MULTI_S = 4; // s between two kills that still make a double, and so on up
export const multiXp = (n) => (n < 2 ? 0 : PVP_XP.MULTI * Math.min(6, n)); // on top, for the nth of them
export const PVP_CAP = 50;
// how somebody played, all in all, paid as the match ends: where they came of everybody in it (place: 0 the best), how often they won their
// fights, and what they did for the team
export const playedXp = ({ place, kills, deaths, assists = 0, revives = 0, takes = 0 }) =>
  ([300, 200, 100][place] || 0) + (kills >= 5 ? Math.min(200, 50 * Math.floor(kills / Math.max(1, deaths))) : 0) + Math.min(300, 40 * (takes + revives) + 15 * assists);
// XP from this level to the next: a good match for the first of them, a few for each later on, and the last ones a long way
export const pvpNeed = (level) => 1000 + 450 * level + 10 * level * level;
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
  { name: 'SAK-21', gun: ITEM.SAK21, fit: 0, level: 1, blurb: 'Hits hard, sees far', plain: true },
  { name: 'Honey Badger', gun: ITEM.HONEY_BADGER, fit: FIT.DOT, level: 1, blurb: 'Short, quiet, quick', plain: true },
  { name: 'Hera H6', gun: ITEM.H6, fit: 0, level: 1, blurb: 'Scoped, one bolt at a time', plain: true },
];
export const STARTERS = 4; // the first of them, which bots carry
export const SIDEARMS = [
  { name: 'Pistol', gun: ITEM.PISTOL, level: 1 },
  { name: 'Revolver', gun: ITEM.REVOLVER, level: 4 },
  { name: 'Desert Eagle', gun: ITEM.DEAGLE, level: 8 },
  { name: 'G34', gun: ITEM.G34, level: 1 },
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
  // (by: the achievement that opens it instead of a level - shared/achievements.js)
  { name: 'Headhunter', item: ITEM.SKIN_BONE, by: 'pheads_100' },
  { name: 'Carbon', item: ITEM.SKIN_CARBON, by: 'kpistol_75' },
  { name: 'Medic', item: ITEM.SKIN_MEDIC, by: 'previves_25' },
  { name: 'Hazard', item: ITEM.SKIN_HAZARD, by: 'kblast_50' },
  { name: 'Circuit', item: ITEM.SKIN_CIRCUIT, by: 'pwins_25' },
  { name: 'Diamond', item: ITEM.SKIN_DIAMOND, by: 'pkills_1000' },
  // (mastery: each gun earns it for itself, with this many kills)
  { name: 'Contour', item: ITEM.SKIN_CONTOUR, mastery: 50 },
  { name: 'Plasma', item: ITEM.SKIN_PLASMA, mastery: 150 },
  { name: 'Obsidian', item: ITEM.SKIN_OBSIDIAN, mastery: 300 },
];
// What a gun earns with its own kills: the achievement's id (shared/achievements.js)
const KEYS = Object.fromEntries(WEAPON_LIST.map((w) => [w.id, w.key.toLowerCase()]));
export const gunStat = (gun) => `g_${KEYS[gun]}`;
export const gunWork = (gun, kills) => `${gunStat(gun)}_${kills}`;
// What goes on it (shared/attach.js): what it comes with is everybody's, the rest is opened with that gun's own kills
export const ownParts = (o) => ({ optic: o.fit & FIT.DOT ? 1 : 0, muzzle: o.quiet ? 1 : 0, grip: 0, mag: 0 });
// the achievement that opens this one on this gun: '' for what it comes with, null where it does not go on
export const partNeeds = (o, slot, k) => (!goesOn(o.gun, slot, k) ? null : !k || ownParts(o)[slot] === k ? '' : gunWork(o.gun, PARTS[slot][k].kills));
export function partOpen(o, slot, k, level, done) {
  const by = PARTS[slot][k] ? partNeeds(o, slot, k) : null;
  return by !== null && (!by || has(by, level, done));
}
const partsFor = (o, bits, level, done) => {
  const p = Number.isInteger(bits) ? unpackParts(bits) : ownParts(o);
  for (const slot of PART_SLOTS) if (!partOpen(o, slot, p[slot], level, done)) p[slot] = 0;
  return packParts(p);
};
// the light on the gun ([J]): its colour. (Its body takes any camo that is open for everything)
export const LIGHTS = [
  { name: 'White', lens: 0, level: 1 },
  { name: 'Amber', lens: ITEM.LENS_AMBER, level: 1 },
  { name: 'Red', lens: ITEM.LENS_RED, level: 3 },
  { name: 'Blue', lens: ITEM.LENS_BLUE, level: 6 },
  { name: 'Green', lens: ITEM.LENS_GREEN, level: 9 },
  { name: 'Violet', lens: ITEM.LENS_VIOLET, level: 13 },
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
// the picture beside it, and the border round that (drawn in client/ui/avatars.js, in this order). No more than 16 of either: they share a byte
export const PICS = [
  { name: 'Rifleman', level: 1 },
  { name: 'Gas Mask', level: 1 },
  { name: 'Pilot', level: 1 },
  { name: 'Skull', level: 1 },
  { name: 'Wolf', level: 2 },
  { name: 'Shade', level: 3 },
  { name: 'Drone', level: 5 },
  { name: 'Oni', level: 7 },
  { name: 'Raven', level: 9 },
  { name: 'Diver', level: 12 },
  { name: 'Tiger', level: 16 },
  { name: 'Kingpin', level: 25 },
];
export const BORDERS = [
  { name: 'Plain', level: 1 },
  { name: 'Riveted', level: 2 },
  { name: 'Webbing', level: 4 },
  { name: 'Hazard', level: 6 },
  { name: 'Bronze', level: 8 },
  { name: 'Neon', level: 11 },
  { name: 'Silver', level: 15 },
  { name: 'Burning', level: 20 },
  { name: 'Gold', level: 30 },
  { name: 'Warlord', level: 45 },
];
// the medic's paddles: s after a fall that somebody can still be brought back, m to them, s they take, s till they are ready again, the
// health one gets up with, s nothing hurts them then; m a bot goes for it
export const MEDIC = { WINDOW: 10, REACH: 2.4, CHARGE: 1, AGAIN: 1.5, HP: 60, GUARD: 1.2, SEEK: 26 };
// kit: { gun, side, camo, perk, card, round, pic, border, camo2, round2, parts, parts2, light, lcamo }, an index into each list (camo2, round2:
// the sidearm's, the gun's when not told; parts, parts2: attach.js, as the guns come when not told; light, lcamo: the light's colour and camo). What of it this level may carry: the rest is the first of its list
// (done: the achievements they have, a Set of ids or an object by id; level EVERYTHING: nothing is asked)
export const EVERYTHING = 999;
const has = (id, level, done) => level >= EVERYTHING || !!(done instanceof Set ? done.has(id) : done?.[id]);
// the achievement that opens it, or undefined: a level does (gun: the one it is to go on, for a camo each gun earns for itself)
export const opener = (o, gun) => (o.mastery ? gunWork(gun, o.mastery) : o.by);
export const isOpen = (o, level, done = null, gun = 0) => (opener(o, gun) ? has(opener(o, gun), level, done) : o.level <= level);
export function allowed(kit, level, done = null) {
  const ok = (list, k, on = 0) => (Number.isInteger(k) && list[k] && isOpen(list[k], level, done, on) ? k : 0);
  const gun = ok(GUNS, kit?.gun), side = ok(SIDEARMS, kit?.side);
  return { gun, side, camo2: ok(CAMOS, kit?.camo2 ?? kit?.camo, SIDEARMS[side].gun), round2: ok(ROUNDS, kit?.round2 ?? kit?.round), parts: partsFor(GUNS[gun], kit?.parts, level, done), parts2: partsFor(SIDEARMS[side], kit?.parts2, level, done), light: ok(LIGHTS, kit?.light), lcamo: CAMOS[kit?.lcamo]?.mastery ? 0 : ok(CAMOS, kit?.lcamo), camo: ok(CAMOS, kit?.camo, GUNS[gun].gun), perk: ok(PERKS, kit?.perk), card: ok(CARDS, kit?.card), round: ok(ROUNDS, kit?.round), pic: ok(PICS, kit?.pic), border: ok(BORDERS, kit?.border) };
}
// what reaching this level opens, by name
export const opensAt = (level) => [...GUNS, ...SIDEARMS, ...CAMOS.map((c) => ({ ...c, name: `${c.name} camo` })), ...ROUNDS.map((c) => ({ ...c, name: `${c.name} rounds` }))].filter((o) => o.level === level && level > 1).map((o) => o.name);
// the next level that opens something, or 0
export const nextOpen = (level) => Math.min(...[...GUNS, ...SIDEARMS, ...CAMOS, ...ROUNDS].map((o) => o.level).filter((l) => l > level), 999) % 999;
// ---------------------------------------------------------------- ranks: ten of them, five steps in each (their badges: client/ui/ranks.js)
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
