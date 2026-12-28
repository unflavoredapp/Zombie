// What a gun is loaded with in a match (the kit's `round`, an index into ROUNDS). None is better than ball: each gives up some of its blow
// for what else it does (docs/design.md, a fair fight), and what it does goes by the gun that fires it.
//   tip    the colour its bullets show in the magazine; trace: of the streak it leaves, or 0 for the plain one
//   dmg    its blow, of a ball round's
//   pen    added to how much of a vest it ignores (shared/ballistics.js); wall: how well it goes through things, of a ball round's (shared/breach.js)
//   burn   sets who it strikes partly on fire; wind: takes the breath out of them. How much of either: BY_GUN
import { ITEM } from './defs/itemdefs.js';
import { WEAPONS } from './defs.js';

export const ROUNDS = [
  { name: 'Ball', tip: 0xc98a52, trace: 0, level: 1, blurb: 'Full damage, no tricks', dmg: 1, pen: 0, wall: 1 },
  { name: 'Red Tip', tip: 0xf0301c, trace: 0xff5a28, level: 3, price: 2500, blurb: 'Sets them partly on fire', dmg: 0.84, pen: 0, wall: 1, burn: true },
  { name: 'Black Tip', tip: 0x17191d, trace: 0, level: 5, price: 4000, blurb: 'Through vests and walls', dmg: 0.88, pen: 0.6, wall: 2, },
  { name: 'Hollow Point', tip: 0xd9dde2, trace: 0, level: 8, price: 5000, blurb: 'Hits harder, stopped by vests', dmg: 1.15, pen: -0.45, wall: 0.3 },
  { name: 'Blue Tip', tip: 0x2f8dff, trace: 0x62b4ff, level: 12, price: 6500, blurb: 'Knocks their breath out', dmg: 0.88, pen: 0, wall: 0.8, wind: true },
];
// the guns by how they put a round out: a fast light one sets a small short fire each time, a slow heavy one a long one
const LIGHT = { s: 1.4, dps: 6, wind: 12 }; // pistol rounds
const RIFLE = { s: 2, dps: 7, wind: 18 };
const SHOT = { s: 2.6, dps: 8, wind: 9 }; // (a pellet)
const HEAVY = { s: 3.5, dps: 9, wind: 100 }; // one shot at a time
const BY_GUN = {
  [ITEM.HONEY_BADGER]: RIFLE, [ITEM.SAK21]: RIFLE, [ITEM.H6]: HEAVY,
  [ITEM.M4A1]: RIFLE, [ITEM.AK47]: RIFLE, [ITEM.SHOTGUN]: SHOT, [ITEM.DB_SHOTGUN]: SHOT, [ITEM.AA12]: SHOT,
  [ITEM.HUNTING_RIFLE]: HEAVY, [ITEM.CROSSBOW]: HEAVY, [ITEM.DEAGLE]: { s: 2.4, dps: 7, wind: 34 }, [ITEM.REVOLVER]: { s: 2, dps: 7, wind: 28 },
};
// which of them this gun of theirs has in it: p { round, round2 }, the gun's and the sidearm's
export const loadedIn = (p, weapon) => (WEAPONS[weapon]?.slot === 1 ? p?.round2 : p?.round) | 0;
export const roundOf = (k) => ROUNDS[k] || ROUNDS[0];
export const biteOf = (weapon) => BY_GUN[weapon] || LIGHT;
// what it does out of this gun, in a few words
export function roundSays(k, weapon) {
  const r = roundOf(k), b = biteOf(weapon);
  if (r.burn) return `Burns for ${b.s} s`;
  if (r.wind) return b.wind >= 100 ? 'One hit and they cannot run' : `Takes ${b.wind}% of their stamina`;
  return r.blurb;
}
