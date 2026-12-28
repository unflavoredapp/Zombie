// What goes on a gun in a match (the loadout: client/ui/armory.js): four places on it, one thing at a time in each, and what each does to how
// the gun handles. None is better than nothing at all everywhere: each gives something up for what it gives (docs/design.md, a fair fight),
// but for the plain red dot, which every gun that takes one has within a match.
//   level, price  what it takes in the shop, once for every gun it goes on (a gun has what it comes with from the start: pvp.js ownParts)
//   kills  how many with one gun give it to that gun for nothing (shared/achievements.js)
//   fx     x its numbers: aim the cone behind the sights, hip the cone without them, move what walking adds to it, kick the climb, reload its
//          time, mag its magazine, dmg its blow; prone: the same again, lying down
// On the wire and in the state (s.parts) a gun's four are a byte, two bits each in this order; the primary's low, the sidearm's high.
import { ITEM } from './defs/itemdefs.js';
import { DOT_GUNS } from './defs/mods.js';

export const PART_SLOTS = ['optic', 'muzzle', 'grip', 'mag'];
export const PARTS = {
  optic: [
    { name: 'Iron sights', note: 'The sights it came with.' },
    { name: 'Red dot', kills: 10, level: 2, price: 1000, note: 'A clean dot, tighter aim.', fx: {} }, // (its own effect is FIT.DOT's: playersim.js)
    { name: 'Holo sight', kills: 30, level: 5, price: 2500, note: 'A wide window. Steadier on the move, a little less exact than the dot.', fx: { aim: 1.15, move: 0.85 } },
    { name: 'Combat scope', kills: 60, level: 9, price: 4500, note: 'Brings them closer and tightens your aim. Wild from the hip.', fx: { aim: 0.8, hip: 1.35 } },
  ],
  muzzle: [
    { name: 'Open muzzle', note: 'Loud, and every bit of its damage.' },
    { name: 'Silencer', kills: 25, level: 4, price: 2500, note: 'Harder to hear and to find. Each shot does a little less.', fx: { dmg: 0.94 } },
    { name: 'Compensator', kills: 15, level: 3, price: 1500, note: 'Climbs much less in a burst. Spreads a little wider.', fx: { kick: 0.7, aim: 1.12, hip: 1.1 } },
    { name: 'Long barrel', kills: 40, level: 7, price: 3500, note: 'Tighter at a distance. Clumsy on the move.', fx: { aim: 0.8, move: 1.35 } },
  ],
  grip: [
    { name: 'No grip', note: 'Nothing under the barrel.' },
    { name: 'Hand stop', kills: 5, level: 2, price: 800, note: 'Steadier while you walk. Slower to reload.', fx: { move: 0.75, reload: 1.08 } },
    { name: 'Bipod', kills: 35, level: 6, price: 3000, note: 'Hardly climbs when you lie down. Clumsy on the move.', fx: { move: 1.25 }, prone: { kick: 0.4, aim: 0.75 } },
  ],
  mag: [
    { name: 'Standard magazine', note: 'What it was made for.' },
    { name: 'Fast magazine', kills: 20, level: 4, price: 2000, note: 'A quicker reload. Holds fewer rounds.', fx: { reload: 0.75, mag: 0.8 } },
    { name: 'Extended magazine', kills: 75, level: 10, price: 6000, note: 'A third more rounds. Slower to reload, heavier to walk with.', fx: { mag: 1.34, reload: 1.2, move: 1.1 } },
  ],
};
const I = ITEM;
const set = (...a) => new Set(a);
const DOTS = new Set([...DOT_GUNS, I.HONEY_BADGER]), LONG = set(I.AK47, I.M4A1, I.MP5, I.HONEY_BADGER, I.CROSSBOW);
const CANS = set(I.AK47, I.M4A1, I.MP5, I.SAK21, I.H6, I.PISTOL, I.G34, I.DEAGLE), RIFLES = set(I.AK47, I.M4A1, I.MP5, I.SAK21);
const TAKES = {
  optic: [null, DOTS, set(...LONG, I.SHOTGUN, I.DB_SHOTGUN), LONG],
  muzzle: [null, CANS, set(...RIFLES, I.PISTOL, I.G34, I.DEAGLE), RIFLES],
  grip: [null, set(...RIFLES, I.HONEY_BADGER), set(...RIFLES, I.HONEY_BADGER, I.H6, I.HUNTING_RIFLE)],
  mag: [null, set(...RIFLES, I.HONEY_BADGER, I.H6, I.PISTOL, I.G34, I.DEAGLE), set(...RIFLES, I.HONEY_BADGER, I.H6, I.AA12, I.PISTOL, I.G34)],
};
export const goesOn = (gun, slot, k) => !k || !!TAKES[slot][k]?.has(gun);
export const packParts = (p) => PART_SLOTS.reduce((n, slot, i) => n | ((p[slot] & 3) << (i * 2)), 0);
export const partIn = (bits, slot) => (bits >> (PART_SLOTS.indexOf(slot) * 2)) & 3;
export const unpackParts = (bits) => Object.fromEntries(PART_SLOTS.map((slot) => [slot, partIn(bits, slot)]));

const PLAIN = { aim: 1, hip: 1, move: 1, kick: 1, reload: 1, mag: 1, dmg: 1 };
const made = new Map();
/** what these four do together (low: lying down) */
export function partsFx(bits, low = false) {
  if (!bits) return PLAIN;
  const key = bits | (low ? 256 : 0);
  let fx = made.get(key);
  if (!fx) {
    fx = { ...PLAIN };
    for (const slot of PART_SLOTS) {
      const p = PARTS[slot][partIn(bits, slot)];
      for (const by of [p?.fx, low && p?.prone]) for (const k in by || {}) fx[k] *= by[k];
    }
    made.set(key, fx);
  }
  return fx;
}
/** the byte of the gun in their hands */
export const partsInHand = (s) => (s.parts && s.slot < 2 ? (s.parts >> (s.slot * 8)) & 255 : 0);
/** how many rounds this gun holds with them */
export const magOf = (def, bits) => (bits && def.mag > 2 ? Math.round(def.mag * partsFx(bits).mag) : def.mag);
