// Lockdown: twenty-six squads of four come down on Pelican Rock (shared/pelican.js) with a pistol each, open its chests for what is in them, and the
// last of them standing has it (server/lockdown.js). Whoever is hit down can be got up again by one of their own; whoever falls is back by parachute
// while one of their squad is up, until the gas has closed in REBIRTHS times: from then on nobody is. The numbers both ends need.
import { ITEM } from './defs.js';

export const LOCK = {
  SQUAD: 4, SQUADS: 26, HIGH: 190, // m up: where the match begins
  REDROP: 125, RESPAWN: 12, MORE: 5, SKIP: 4, // s: down for, each circle more, and what a kill takes off a mate's
  REBIRTHS: 3, PLATE: 50, ARMOR: 150, PLATES: 5, PLATE_S: 1.1, CASH_KILL: 500, START: 500, KEEP: 0.5,
  REACH: 3.4, SEARCH: 3, // m: from a station or a crate; from a body looked through
  BLEED: 32, DOWN_HURT: 0.32, REVIVE_S: 2.4, REVIVE_HP: 50, // s somebody lies there, what of a blow comes off that, how long getting them up takes and with what
};
// how good a find is: how often a chest has it, how many of the four places on a gun have something in them, how many magazines come with it
export const TIERS = [
  { name: 'Common', color: '#c9d2d9', hex: 0xc9d2d9, odds: 50, parts: 0, mags: 2 },
  { name: 'Rare', color: '#4aa8ff', hex: 0x4aa8ff, odds: 29, parts: 2, mags: 3 },
  { name: 'Epic', color: '#b56cff', hex: 0xb56cff, odds: 14, parts: 3, mags: 4 },
  { name: 'Legendary', color: '#ffb02e', hex: 0xffb02e, odds: 7, parts: 4, mags: 5 },
];
// A gun lying about says what it is in the two bytes its count has on the wire: what is on it (attach.js), how good a find, its paint (pvp.js CAMOS)
export const gunWire = (parts, tier, camo) => 0x8000 | (parts & 255) | ((tier & 3) << 8) | ((camo & 31) << 10);
export const readGun = (n) => (n & 0x8000 ? { parts: n & 255, tier: (n >> 8) & 3, camo: (n >> 10) & 31 } : { parts: 0, tier: 0, camo: 0 });
// S2C.CHESTS and S2C.BODY
export const CHESTS = { ALL: 0, ONE: 1 };
export const TAKE_ALL = 255;
// the gas: [s it stands still, s it closes for, how far across the half of it then is, hp a second in it]
export const RINGS = [[95, 60, 400, 3], [60, 50, 215, 5], [50, 45, 110, 8], [40, 40, 48, 12], [30, 35, 14, 18], [25, 30, 0, 25]];
export const RING0 = { x: -16, z: -20, r: 540 };
export const LOCK_TIME = RINGS.reduce((s, [a, b]) => s + a + b, 0);

export const BUY = { PLATE: 0, DROP: 1, UAV: 2, ARMOR: 3, AMMO: 4, HEAL: 5, STRIKE: 6 };
export const SHOP = [
  { id: BUY.DROP, name: 'Loadout drop', price: 5000, blurb: 'A crate with your own guns in it, for the whole squad', item: ITEM.AK },
  { id: BUY.UAV, name: 'Radar sweep', price: 3000, blurb: 'Everybody within 180 m on your map for 25 s', item: ITEM.BATTERY },
  { id: BUY.ARMOR, name: 'Armour plates', price: 1200, blurb: 'Five of them', item: ITEM.PLATE },
  { id: BUY.HEAL, name: 'HP shot', price: 800, blurb: 'All of your health back at once', item: ITEM.HP_SHOT },
  { id: BUY.AMMO, name: 'Ammunition', price: 400, blurb: 'Full reserves for what you carry', item: ITEM.AMMO_556 },
  { id: BUY.STRIKE, name: 'Grenades', price: 600, blurb: 'Three of them', item: ITEM.GRENADE },
];
// what a squad can take on: a card on the ground, one at a time
export const JOB = { BOUNTY: 1, RUN: 2 };
export const JOBS = {
  [JOB.BOUNTY]: { name: 'Bounty', time: 150, pay: 2500, text: 'Take out the marked player' },
  [JOB.RUN]: { name: 'Supply run', time: 75, pay: 1500, text: 'Get to the buy station' },
};
export const COLORS = ['#35d3ff', '#ffd23d', '#6fe36a', '#ff8a3d']; // a squad's four
// what the server says of it (S2C.ISLE): bits
export const ISLEF = { REBORN: 1, CLOSING: 2, OUT: 4 };
