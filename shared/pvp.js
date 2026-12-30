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
export const PVP_XP = { KILL: 500, HEAD: 500, MULTI: 500, REVIVE: 2000, TAKE: 2500, HELP: 1200, WIN: 5000, MATCH: 1500, MVP: 2500, ASSIST: 250, SPOT: 200, AGAIN: 50, HELPED: 750, ROUND: 600, ARM: 2000, CUT: 3000, HOT: 250, BLOWN: 2500, CONFIRM: 500, DENY: 400 };
export const ASSIST_S = 8; // s after hurting somebody that their fall to one of ours is an assist
// what it was for, on the wire (EVT.PAID) and on the screen
export const PAID = ['Kill', 'Headshot', 'Multi-kill', 'Teammate revived', 'Flag taken', 'Flag pulled down', 'Victory', 'Match played', 'MVP', 'Challenge', 'Assist', 'Spotted', 'Spot assist', 'Performance', 'Round won', 'Bomb armed', 'Bomb defused', 'Hot zone', 'Target destroyed', 'Kill confirmed', 'Kill denied', 'Knocked down'];
export const WHY = { KILL: 0, HEAD: 1, MULTI: 2, REVIVE: 3, TAKE: 4, HELP: 5, WIN: 6, MATCH: 7, MVP: 8, CHALLENGE: 9, ASSIST: 10, SPOT: 11, HELPED: 12, PLAYED: 13, ROUND: 14, ARM: 15, CUT: 16, HOT: 17, BLOWN: 18, CONFIRM: 19, DENY: 20, KNOCK: 21 };
export const MULTI_S = 4; // s between two kills that still make a double, and so on up
export const multiXp = (n) => (n < 2 ? 0 : PVP_XP.MULTI * Math.min(6, n)); // on top, for the nth of them
export const PVP_CAP = 119; // (as many as there are ranks: SETS)
// how somebody played, all in all, paid as the match ends: where they came of everybody in it (place: 0 the best), how often they won their
// fights, and what they did for the team
export const playedXp = ({ place, kills, deaths, assists = 0, revives = 0, takes = 0 }) =>
  ([3000, 2000, 1000][place] || 0) + (kills >= 5 ? Math.min(2000, 500 * Math.floor(kills / Math.max(1, deaths))) : 0) + Math.min(3000, 400 * (takes + revives) + 150 * assists);
// XP from this level to the next: a couple of good matches for the first, ten for the tenth, a hundred for the fiftieth and each one after it
export const pvpNeed = (level) => {
  const l = Math.min(50, level);
  return 15000 + 9000 * l + 500 * l * l;
};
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
  { name: 'Double barrel', gun: ITEM.DB_SHOTGUN, fit: 0, level: 3, price: 3000, blurb: 'Two shots, then pray' },
  { name: 'Hunting rifle', gun: ITEM.HUNTING_RIFLE, fit: 0, level: 6, price: 9000, blurb: 'One shot, one second' },
  { name: 'Crossbow', gun: ITEM.CROSSBOW, fit: FIT.DOT, level: 10, price: 12000, blurb: 'One quiet bolt' },
  { name: 'AA-12', gun: ITEM.AA12, fit: 0, level: 8, price: 15000, blurb: 'Full-auto buckshot', plain: true }, // (last: a kit is kept by its number here. plain: its own grey, unless a camo is picked)
  { name: 'SAK-21', gun: ITEM.SAK21, fit: 0, level: 5, price: 8000, blurb: 'Hits hard, sees far', plain: true },
  { name: 'Honey Badger', gun: ITEM.HONEY_BADGER, fit: FIT.DOT, level: 4, price: 6000, blurb: 'Short, quiet, quick', plain: true },
  { name: 'Hera H6', gun: ITEM.H6, fit: 0, level: 1, blurb: 'Scoped, one bolt at a time', plain: true },
];
export const STARTERS = 4; // the first of them, which bots carry
export const SIDEARMS = [
  { name: 'Pistol', gun: ITEM.PISTOL, level: 1 },
  { name: 'Revolver', gun: ITEM.REVOLVER, level: 4, price: 2500 },
  { name: 'Desert Eagle', gun: ITEM.DEAGLE, level: 8, price: 6500 },
  { name: 'G34', gun: ITEM.G34, level: 2, price: 1500 },
];
// the third place: what is swung, and what somebody comes in with in their hands. x: what of its blow a player takes, so that each gives something up for what it is better at (docs/design.md)
export const MELEES = [
  { name: 'Fists', gun: ITEM.FISTS, level: 1, x: 1, blurb: 'Left, right, left. A hook with the heavy attack' },
  { name: 'Baseball bat', gun: ITEM.BAT, level: 2, price: 1500, x: 0.85, blurb: 'The longest reach, and it can hit two at once. Slow' },
  { name: 'Machete', gun: ITEM.MACHETE, level: 4, price: 3000, x: 0.72, blurb: 'Between the two: a bit slower than the knife, a bit longer' },
  { name: 'Nunchucks', gun: ITEM.NUNCHAKU, level: 7, price: 5000, x: 0.8, blurb: 'Light blows in a chain, and the fourth is the hard one. The shortest reach' },
  { name: 'Spiked bat', gun: ITEM.SPIKED_BAT, level: 10, price: 8000, x: 0.65, blurb: 'The hardest blow, and the slowest' },
  { name: 'Knife', gun: ITEM.KNIFE, level: 1, x: 1, blurb: 'The quickest. A stab with the heavy attack' },
];
export const MELEE_X = Object.fromEntries(MELEES.map((o) => [o.gun, o.x]));
export const CAMOS = [
  { name: 'Team colors', item: 0, level: 1 },
  { name: 'Woodland', item: ITEM.SKIN_WOODLAND, level: 2, price: 1500 },
  { name: 'Arctic', item: ITEM.SKIN_ARCTIC, level: 5, price: 3000 },
  { name: 'Blood Tiger', item: ITEM.SKIN_CRIMSON, level: 7, price: 4000 },
  { name: 'Toxic', item: ITEM.SKIN_TOXIC, level: 9, price: 5000 },
  { name: 'Damascus', item: ITEM.SKIN_DAMASCUS, level: 12, price: 8000 },
  { name: 'Gold', item: ITEM.SKIN_GOLD, level: 15, price: 15000 },
  { name: 'Molten', item: ITEM.SKIN_MOLTEN, level: 20, price: 20000 },
  { name: 'Abyss', item: ITEM.SKIN_ABYSS, level: 25, price: 25000 },
  // (by: the achievement that gives it for nothing - shared/achievements.js)
  { name: 'Headhunter', item: ITEM.SKIN_BONE, by: 'pheads_100', level: 8, price: 6000 },
  { name: 'Carbon', item: ITEM.SKIN_CARBON, by: 'kpistol_75', level: 6, price: 4000 },
  { name: 'Medic', item: ITEM.SKIN_MEDIC, by: 'previves_25', level: 4, price: 3000 },
  { name: 'Hazard', item: ITEM.SKIN_HAZARD, by: 'kblast_50', level: 10, price: 7000 },
  { name: 'Circuit', item: ITEM.SKIN_CIRCUIT, by: 'pwins_25', level: 14, price: 10000 },
  { name: 'Diamond', item: ITEM.SKIN_DIAMOND, by: 'pkills_1000', level: 30, price: 40000 },
  // (mastery: a gun earns it for itself too, with this many kills)
  { name: 'Contour', item: ITEM.SKIN_CONTOUR, mastery: 50, level: 5, price: 3500 },
  { name: 'Plasma', item: ITEM.SKIN_PLASMA, mastery: 150, level: 18, price: 16000 },
  { name: 'Obsidian', item: ITEM.SKIN_OBSIDIAN, mastery: 300, level: 28, price: 30000 },
];
// What a gun earns with its own kills: the achievement's id (shared/achievements.js)
const KEYS = Object.fromEntries(WEAPON_LIST.map((w) => [w.id, w.key.toLowerCase()]));
export const gunStat = (gun) => `g_${KEYS[gun]}`;
export const gunWork = (gun, kills) => `${gunStat(gun)}_${kills}`;
// What goes on it (shared/attach.js): what it comes with is everybody's, the rest is opened with that gun's own kills
export const ownParts = (o) => ({ optic: o.fit & FIT.DOT ? 1 : 0, muzzle: o.quiet ? 1 : 0, grip: 0, mag: 0 });
// the achievement that gives this one to this gun: '' for what it comes with, null where it does not go on
export const partNeeds = (o, slot, k) => (!goesOn(o.gun, slot, k) ? null : !k || ownParts(o)[slot] === k ? '' : gunWork(o.gun, PARTS[slot][k].kills));
export function partOpen(o, slot, k, level, done) {
  const by = PARTS[slot][k] ? partNeeds(o, slot, k) : null;
  return by !== null && (!by || has(by, level, done) || (!!k && sold(PARTS[slot][k], level, done)));
}
const partsFor = (o, bits, level, done) => {
  const p = Number.isInteger(bits) ? unpackParts(bits) : ownParts(o);
  for (const slot of PART_SLOTS) if (!partOpen(o, slot, p[slot], level, done)) p[slot] = 0;
  return packParts(p);
};
// ---- the places past the four that everybody has (gun, sidearm, knife, grenade) and the fifth, which is one's own job's (PERKS): bought one by one,
// and what goes into them, as many of it every life. In a kit: `extra`, a byte a place: an index into EXTRAS,
// or ARM_GUN + one of GUNS, or ARM_SIDE + one of SIDEARMS: another weapon, which its place's key brings up in a match (server/deathmatch.js arm)
//   item, n   what goes into the backpack; vest: worn in place of the Kevlar; ammo: x what is carried for both guns
export const SLOTS = [
  { name: 'Slot 6', level: 1 },
  { name: 'Slot 7', level: 8, price: 9000 },
  { name: 'Slot 8', level: 15, price: 20000 },
];
export const EXTRAS = [
  { name: 'Empty', level: 1 },
  { name: 'Frag grenades', item: ITEM.GRENADE, n: 2, level: 2, price: 2500, blurb: 'Two more grenades' },
  { name: 'Bandages', item: ITEM.BANDAGE, n: 2, level: 2, price: 2000, blurb: 'Two of them, 25 health each' },
  { name: 'Ammo pouch', item: ITEM.AMMO_556, ammo: 1.5, level: 3, price: 3000, blurb: 'Half again the ammo for both guns' },
  { name: 'Molotov', item: ITEM.MOLOTOV, n: 1, level: 5, price: 5000, blurb: 'Sets the ground on fire' },
  { name: 'HP shot', item: ITEM.HP_SHOT, n: 1, level: 7, price: 7000, blurb: 'One: all of your health back at once' },
  { name: 'Riot vest', item: ITEM.RIOT, vest: true, level: 9, price: 9000, blurb: 'Takes half again what the Kevlar does' },
  { name: 'Pipe bomb', item: ITEM.PIPEBOMB, n: 1, level: 11, price: 10000, blurb: 'Beeps, then a big blast' },
  { name: 'Claymores', item: ITEM.CLAYMORE, n: 2, level: 4, price: 4500, blurb: 'Two: an enemy in its lasers sets it off' },
  { name: 'Bouncing betties', item: ITEM.BETTY, n: 2, level: 6, price: 6500, blurb: 'Two: stepped on, they jump. Lie down' },
  { name: 'SP shots', item: ITEM.SP_SHOT, n: 2, level: 1, price: 1500, blurb: 'Two: all of your sprint back at once' },
];
const SP = EXTRAS.findIndex((o) => o.item === ITEM.SP_SHOT);
export const ARM_GUN = 64, ARM_SIDE = 128;
export const extraIn = (extra, k) => ((extra | 0) >> (k * 8)) & 255;
// what that is: { of: 'gun' | 'side' | 'extra', k, o, arm: is it a weapon }, or undefined
export function placed(n) {
  const [of, list, k] = n >= ARM_SIDE ? ['side', SIDEARMS, n - ARM_SIDE] : n >= ARM_GUN ? ['gun', GUNS, n - ARM_GUN] : ['extra', EXTRAS, n];
  return list[k] && { of, k, o: list[k], arm: of !== 'extra' };
}
// (a kit from when it was four bits a place)
export const widened = (extra) => [0, 1, 2].reduce((n, k) => n | (((extra >> (k * 4)) & 15) << (k * 8)), 0);
export const withExtra = (extra, k, n) => {
  let out = 0;
  // (one of a kind: put in another place, it leaves the one it was in)
  for (let i = 0; i < SLOTS.length; i++) out |= (i === k ? n : extraIn(extra, i) === n ? 0 : extraIn(extra, i)) << (i * 8);
  return out;
};
// the light on the gun ([J]): its colour. (Its body takes any camo that is open for everything)
export const LIGHTS = [
  { name: 'White', lens: 0, level: 1 },
  { name: 'Amber', lens: ITEM.LENS_AMBER, level: 1 },
  { name: 'Red', lens: ITEM.LENS_RED, level: 3, price: 1000 },
  { name: 'Blue', lens: ITEM.LENS_BLUE, level: 6, price: 1500 },
  { name: 'Green', lens: ITEM.LENS_GREEN, level: 9, price: 2000 },
  { name: 'Violet', lens: ITEM.LENS_VIOLET, level: 13, price: 2500 },
];
// what somebody is besides their gun
export const PERKS = [
  { name: 'Rifleman', blurb: 'No kit: half again the ammo', level: 1, ammo: 1.5 },
  { name: 'Medic', blurb: 'Two HP shots on [5], and SP shots', level: 1, medic: true },
];
// the strip under one's name, on the kill cam of whoever one has put down (client/ui/callcards.js, in this order)
export const CARDS = [
  { name: 'Plain Steel', level: 1 },
  { name: 'Tracer', level: 1 },
  { name: 'Red Line', level: 2, price: 500 },
  { name: 'Last Patrol', level: 3, price: 800 },
  { name: 'Keep Clear', level: 5, price: 1200 },
  { name: 'Night Shift', level: 7, price: 1600 },
  { name: 'Checkered', level: 10, price: 2200 },
  { name: 'Last Rites', level: 13, price: 3000 },
  { name: 'Flashpoint', level: 18, price: 4500 },
  { name: 'High Command', level: 25, price: 8000 },
];
// the picture beside it, and the border round that (client/ui/avatars.js, in this order). No more than 16 of either: they share a byte
export const PICS = [
  { name: 'Rifleman', level: 1 },
  { name: 'Ranger', level: 1 },
  { name: 'Pilot', level: 1 },
  { name: 'Skull', level: 1 },
  { name: 'Fox', level: 2, price: 500 },
  { name: 'Shade', level: 3, price: 800 },
  { name: 'Android', level: 5, price: 1200 },
  { name: 'Bone Raider', level: 7, price: 1600 },
  { name: 'Knight', level: 9, price: 2200 },
  { name: 'Barbarian', level: 12, price: 3000 },
  { name: 'Witch Doctor', level: 16, price: 4500 },
  { name: 'Kingpin', level: 25, price: 8000 },
];
export const BORDERS = [
  { name: 'Plain', level: 1 },
  { name: 'Riveted', level: 2, price: 500 },
  { name: 'Webbing', level: 4, price: 1000 },
  { name: 'Hazard', level: 6, price: 1500 },
  { name: 'Bronze', level: 8, price: 2000 },
  { name: 'Neon', level: 11, price: 3000 },
  { name: 'Silver', level: 15, price: 4500 },
  { name: 'Burning', level: 20, price: 7000 },
  { name: 'Gold', level: 30, price: 12000 },
  { name: 'Warlord', level: 45, price: 20000 },
];
// the medic (server/medic.js)
export const MEDIC = { SHOTS: 2, BOT_AT: 45 }; // how many HP shots a medic has a life; the health under which a bot takes one
// kit: { gun, side, camo, perk, card, round, pic, border, camo2, round2, parts, parts2, light, lcamo }, an index into each list (camo2, round2:
// the sidearm's, the gun's when not told; parts, parts2: attach.js, as the guns come when not told; light, lcamo: the light's colour and camo). What of it this level may carry: the rest is the first of its list
// (done: the achievements they have, a Set of ids or an object by id; level EVERYTHING: nothing is asked)
export const EVERYTHING = 999;
// (done may be { ids, own }: what they have bought too, by key (SHOP below) - without it, what is sold is open to whoever could buy it)
const has = (id, level, done) => {
  const ids = done?.ids !== undefined ? done.ids : done;
  return level >= EVERYTHING || !!(ids instanceof Set ? ids.has(id) : ids?.[id]);
};
// the achievement that gives it for nothing, or undefined (gun: the one it is to go on, for a camo each gun earns for itself)
export const opener = (o, gun) => (o.mastery ? gunWork(gun, o.mastery) : o.by);
export const isOpen = (o, level, done = null, gun = 0) => (!!opener(o, gun) && has(opener(o, gun), level, done)) || sold(o, level, done);
const sold = (o, level, done) => (o.price && done?.own && level < EVERYTHING ? done.own.has(o.key) : o.level <= level);
export function allowed(kit, level, done = null) {
  const ok = (list, k, on = 0) => (Number.isInteger(k) && list[k] && isOpen(list[k], level, done, on) ? k : 0);
  const gun = ok(GUNS, kit?.gun), side = ok(SIDEARMS, kit?.side);
  let extra = 0;
  // (arms: how the weapons in the places are set up, { camo, round, parts } for each place)
  const arms = SLOTS.map((o, i) => {
    const n = isOpen(o, level, done) ? extraIn(kit?.extra, i) : 0, it = placed(n);
    if (!it || !isOpen(it.o, level, done) || (it.arm && it.k === (it.of === 'gun' ? gun : side))) return null;
    extra = withExtra(extra, i, n);
    if (!it.arm) return null;
    const at = kit?.arms?.[i];
    return { ...it, camo: ok(CAMOS, at?.camo, it.o.gun), round: ok(ROUNDS, at?.round), parts: partsFor(it.o, at?.parts, level, done) };
  });
  // a medic has the SP shots besides, in the first of the places that has nothing in it, whether it is theirs yet or not
  if (PERKS[ok(PERKS, kit?.perk)].medic && ![0, 1, 2].some((i) => extraIn(extra, i) === SP)) {
    const free = [0, 1, 2].findIndex((i) => !extraIn(extra, i));
    if (free >= 0) extra = withExtra(extra, free, SP);
  }
  return { gun, side, melee: ok(MELEES, kit?.melee), extra, arms, camo2: ok(CAMOS, kit?.camo2 ?? kit?.camo, SIDEARMS[side].gun), round2: ok(ROUNDS, kit?.round2 ?? kit?.round), parts: partsFor(GUNS[gun], kit?.parts, level, done), parts2: partsFor(SIDEARMS[side], kit?.parts2, level, done), light: ok(LIGHTS, kit?.light), lcamo: CAMOS[kit?.lcamo]?.mastery ? 0 : ok(CAMOS, kit?.lcamo), camo: ok(CAMOS, kit?.camo, GUNS[gun].gun), perk: ok(PERKS, kit?.perk), card: ok(CARDS, kit?.card), round: ok(ROUNDS, kit?.round), pic: ok(PICS, kit?.pic), border: ok(BORDERS, kit?.border) };
}
// ---------------------------------------------------------------- the shop
// Dinar: what the shop takes. It is earned by playing and by nothing else, one with every point of XP, and spent; no real money buys any.
export const dinarFor = (xp) => Math.max(0, Math.floor(xp / 10));
// What is sold: all with a price, by key ('gun5'). A key is kept on people's records: the lists only ever grow at their ends.
//   kind: gun, side, slot, extra, optic, muzzle, grip, mag, round, camo, light, pic, border, card
export const LISTS = { gun: GUNS, side: SIDEARMS, slot: SLOTS, extra: EXTRAS, ...PARTS, round: ROUNDS, camo: CAMOS, light: LIGHTS, pic: PICS, border: BORDERS, card: CARDS, melee: MELEES };
export const SHOP = new Map();
for (const [kind, list] of Object.entries(LISTS)) list.forEach((o, k) => o.price && SHOP.set((o.key = kind + k), { key: o.key, kind, k, o }));
// Packs: several of these together for a fifth less. What of one is theirs already is not paid for again, and a pack is sold from the level of the
// highest thing in it, so none opens anything early. The things go on the record, the pack does not (bundleOf)
//   camo  what its gun is painted in on its picture; hue: its colours, in the shop
const OFF = 0.8;
export const PACKS = [
  { name: 'Field Kit', items: ['side3', 'extra1', 'extra2', 'camo1', 'card2'], camo: 1, hue: ['#5d6b3a', '#c8d48a'], blurb: 'A better pistol, more grenades and bandages. The first thing to save for.' },
  { name: 'Whiteout', items: ['gun9', 'camo2', 'border2', 'pic5'], camo: 2, hue: ['#7f97ad', '#eaf6ff'], blurb: 'The Honey Badger, short and quiet, with a coat of snow.' },
  { name: 'Blood Tiger', items: ['gun8', 'camo3', 'light2', 'pic7'], camo: 3, hue: ['#7d1310', '#ff5a3c'], blurb: 'The SAK-21 in stripes nobody forgets.' },
  { name: 'Combat Medic', items: ['extra2', 'extra5', 'camo11', 'card5'], camo: 11, hue: ['#8d2430', '#ffffff'], blurb: 'Bandages, an HP shot and the colors to go with them.' },
  { name: 'Long Watch', items: ['gun5', 'grip2', 'camo10', 'border3'], camo: 10, hue: ['#2c333a', '#a9c4d8'], blurb: 'A hunting rifle, a bipod to rest it on, and a black finish.' },
  { name: 'Heavy Metal', items: ['gun7', 'extra6', 'camo4', 'border4'], camo: 4, hue: ['#3f6b17', '#b7f24a'], blurb: 'The AA-12 and a riot vest: walk in and stay in.' },
  { name: 'Demolition', items: ['extra4', 'extra7', 'extra8', 'extra9', 'camo12'], camo: 12, hue: ['#7a5a08', '#ffc52e'], blurb: 'Everything that burns, beeps or jumps.' },
  { name: 'Damascus', items: ['side2', 'camo5', 'card6', 'border5'], camo: 5, hue: ['#4a4f57', '#dfe6ee'], blurb: 'A Desert Eagle in folded steel.' },
  { name: 'Gold Rush', items: ['camo6', 'border6', 'optic3', 'card7'], camo: 6, hue: ['#8a5d08', '#ffd23e'], blurb: 'Gold on every gun you own, and a scope to show it through.' },
  { name: 'Molten', items: ['camo7', 'border7', 'light5', 'card8'], camo: 7, hue: ['#7a1f05', '#ff8d1f'], blurb: 'Still hot. Moves while you look at it.' },
  { name: 'Abyss', items: ['gun6', 'camo8', 'pic11', 'card9'], camo: 8, hue: ['#33135f', '#b06bff'], blurb: 'The crossbow, from somewhere without light.' },
  { name: 'Quick Hands', items: ['mag1', 'grip1', 'muzzle2', 'side1', 'light3'], camo: 0, hue: ['#12506e', '#53c9f6'], blurb: 'Fast magazines, a hand stop, a compensator and a revolver.' },
];
PACKS.forEach((o, k) => {
  const of = o.items.map((key) => SHOP.get(key).o);
  o.key = `pack${k}`;
  o.level = Math.max(...of.map((q) => q.level));
  o.price = packPrice(of);
});
PACKS.forEach((o, k) => SHOP.set(o.key, { key: o.key, kind: 'pack', k, o }));
function packPrice(of) {
  return Math.round((of.reduce((n, q) => n + q.price, 0) * OFF) / 100) * 100;
}
// what a key is, to somebody who has these: { items: the keys they would get, price: what they pay }
export function bundleOf(key, own) {
  const it = SHOP.get(key);
  if (it?.kind !== 'pack') return { items: [key], price: it?.o.price };
  const items = it.o.items.filter((k) => !own.has(k));
  return { items, price: packPrice(items.map((k) => SHOP.get(k).o)) };
}
// why somebody may not buy it: 'none' (not sold), 'owned', 'level', 'dinar'; '' when they may
export function noSale(key, { level, dinar, own }) {
  const it = SHOP.get(key), { items, price } = it ? bundleOf(key, own) : {};
  return !it ? 'none' : items.every((k) => own.has(k)) ? 'owned' : level < it.o.level ? 'level' : dinar < price ? 'dinar' : '';
}
// What somebody of this level had before there was a shop, when a level opened it (these four guns and the sidearm were everybody's). It stays
// theirs: server/db/migrations/031 has done the same for the database
const WAS_FREE = new Set(['gun7', 'gun8', 'gun9', 'gun10', 'side3']);
export const ownedAt = (level) => [...SHOP.values()].filter(({ key, kind, o }) => WAS_FREE.has(key) || (o.level <= level && !o.by && !o.mastery && kind !== 'slot' && kind !== 'extra' && kind !== 'pack' && kind !== 'melee' && !PARTS[kind])).map((i) => i.key);
// what reaching this level puts on sale, by name
export const opensAt = (level) => [...GUNS, ...SIDEARMS, ...CAMOS.map((c) => ({ ...c, name: `${c.name} camo` })), ...ROUNDS.map((c) => ({ ...c, name: `${c.name} rounds` }))].filter((o) => o.level === level && level > 1).map((o) => o.name);
// the next level that opens something, or 0
export const nextOpen = (level) => Math.min(...[...GUNS, ...SIDEARMS, ...CAMOS, ...ROUNDS].map((o) => o.level).filter((l) => l > level), 999) % 999;
// ---------------------------------------------------------------- ranks: one a level (their badges: client/ui/ranks.js). A rank's steps are the
// colors its badge goes through
export const SETS = [['Recruit', 1], ['Private', 3], ['Corporal', 3], ['Sergeant', 5], ['Staff Sergeant', 5], ['Master Sergeant', 5], ['Sergeant Major', 6], ['Second Lieutenant', 6], ['First Lieutenant', 6], ['Captain', 7], ['Major', 7], ['Lieutenant Colonel', 7], ['Colonel', 8], ['Brigadier General', 8], ['Major General', 8], ['Lieutenant General', 8], ['General', 8], ['General of the Army', 3], ['Marshal', 3], ['Field Marshal', 3], ['Warlord', 3], ['High Warlord', 3], ['Supreme Warlord', 3]];
export const RANKS = SETS.map(([name]) => name);
// under a badge: six dashes, a sixth of the way to the next each. (The way gets longer with every level: pvpNeed)
export const DASHES = 6;
export function dashesOf(xp) {
  const { need, frac } = pvpInfo(xp);
  return need ? Math.floor(frac * DASHES) : DASHES;
}
export const rankOf = (level) => {
  let k = Math.max(0, Math.min(PVP_CAP, level | 0) - 1), rank = 0;
  while (k >= SETS[rank][1]) k -= SETS[rank++][1];
  return { rank, step: k + 1 };
};
// the first level of a rank
export const rankFrom = (rank) => 1 + SETS.slice(0, rank).reduce((n, [, of]) => n + of, 0);
export const rankName = (level) => {
  const { rank, step } = rankOf(level);
  return SETS[rank][1] < 2 ? RANKS[rank] : `${RANKS[rank]} ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][step - 1]}`;
};
