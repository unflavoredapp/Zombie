// What a round does to somebody it strikes: how hard it hits and how well it goes through a vest. The server's harm (server/game/harm.js, in a
// match) and what is seen of a hit (client/render/effects.js wound, characters/survivor.js struck) both go by it.
//   power  the blow of it, a 9 mm being 1: the size of the mist, how much goes out behind, how far the body is thrown
//   pen    how much of a vest it ignores, 0..1
import { ITEM } from './defs.js';

const NINE = { power: 1, pen: 0.22 };
export const CALIBER = {
  [ITEM.PISTOL]: NINE,
  [ITEM.MP5]: NINE,
  [ITEM.REVOLVER]: { power: 1.7, pen: 0.4 }, // .357 magnum
  [ITEM.DEAGLE]: { power: 2.3, pen: 0.5 }, // .50
  [ITEM.M4A1]: { power: 1.6, pen: 0.7 }, // 5.56
  [ITEM.AK47]: { power: 2, pen: 0.62 }, // 7.62 x 39
  [ITEM.HUNTING_RIFLE]: { power: 3.2, pen: 0.92 }, // .308
  [ITEM.AT_RIFLE]: { power: 6, pen: 1 }, // 14.5 mm
  [ITEM.SHOTGUN]: { power: 0.9, pen: 0.1 }, // a pellet of buckshot, one of nine
  [ITEM.DB_SHOTGUN]: { power: 0.9, pen: 0.1 },
  [ITEM.AA12]: { power: 0.9, pen: 0.1 },
  [ITEM.CROSSBOW]: { power: 1.3, pen: 0.6 },
};
/** What of a vest's worth goes for a blow that is no round: all of it for a blade or a club, half for a blast, none for a car */
export const vestFor = (absorb, weapon, gun, melee) => (gun ? 0 : melee ? absorb : weapon ? absorb * 0.5 : 0);
export const caliberOf = (weapon) => CALIBER[weapon] || NINE;

/** How much of a blow a vest that takes `absorb` of one stops of a round's: all of that from what it was made for, less the better it goes through; a head has none */
// (more: what the round itself adds to that, or takes away: shared/rounds.js)
export const vestStops = (absorb, weapon, head, more = 0) => (head ? 0 : Math.max(0, Math.min(0.85, absorb * (1.22 - Math.min(1.22, caliberOf(weapon).pen + more)))));

/** How many rounds of a gun put somebody down: hp, and a vest { armor, absorb } or null */
export function roundsToKill(def, weapon, hp = 100, vest = null, head = false) {
  let armor = vest ? vest.armor : 0, n = 0;
  while (hp > 0 && n < 99) {
    const d = def.damage * (head ? 2 : 1) * (def.pellets || 1);
    const soak = Math.min(armor, vest ? d * vestStops(vest.absorb, weapon, head) : 0);
    armor -= soak;
    hp -= d - soak;
    n++;
  }
  return n;
}
