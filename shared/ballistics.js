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
  [ITEM.G34]: { power: 1.05, pen: 0.32 },
  [ITEM.HONEY_BADGER]: { power: 1.75, pen: 0.6 },
  [ITEM.SAK21]: { power: 2, pen: 0.62 },
  [ITEM.H6]: { power: 2.4, pen: 0.8 },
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

// ---------------------------------------------------------------- a round in the air
// On the big map (world.wind: { x, z } m/s) a round drops as it goes and the wind has its way with it. It is followed in straight legs of
// LEG metres, the same ones on the server that judges it and on the clients that draw it: the first is as good as a straight line, so a
// fight across a room is what it is everywhere else.
const LEG = 60;
const MUZZLE = { [ITEM.G34]: 375, [ITEM.HONEY_BADGER]: 640, [ITEM.SAK21]: 730, [ITEM.H6]: 860, [ITEM.HUNTING_RIFLE]: 820, [ITEM.AT_RIFLE]: 1000, [ITEM.M4A1]: 880, [ITEM.AK47]: 715, [ITEM.CROSSBOW]: 110, [ITEM.MP5]: 400, [ITEM.PISTOL]: 360, [ITEM.REVOLVER]: 430, [ITEM.DEAGLE]: 460 };
const REACH = { [ITEM.HONEY_BADGER]: 260, [ITEM.SAK21]: 370, [ITEM.H6]: 560, [ITEM.HUNTING_RIFLE]: 620, [ITEM.AT_RIFLE]: 700, [ITEM.M4A1]: 380, [ITEM.AK47]: 360 };
const DRIFT = 0.2; // how much of the wind it takes on
export const reachOf = (world, weapon, def) => (world.wind && def.range > 100 && !(def.range > 300) ? REACH[weapon] || def.range : def.range);
// where a round is d m out: into out
export function flightAt(world, weapon, ox, oy, oz, dx, dy, dz, d, out) {
  const t = d / (MUZZLE[weapon] || 700), w = world.wind;
  out.x = ox + dx * d + w.x * DRIFT * t;
  out.y = oy + dy * d - 4.9 * t * t;
  out.z = oz + dz * d + w.z * DRIFT * t;
  return out;
}
const _a = { x: 0, y: 0, z: 0 }, _b = { x: 0, y: 0, z: 0 };
// its k-th leg: from out.x, y, z along out.dx, dy, dz for out.len m (out.at: how far out it begins), or null past its reach
export function legOf(world, weapon, ox, oy, oz, dx, dy, dz, k, range, out) {
  const at = k * LEG;
  if (at >= range) return null;
  flightAt(world, weapon, ox, oy, oz, dx, dy, dz, at, _a);
  flightAt(world, weapon, ox, oy, oz, dx, dy, dz, Math.min(range, at + LEG), _b);
  const x = _b.x - _a.x, y = _b.y - _a.y, z = _b.z - _a.z, l = Math.hypot(x, y, z);
  out.x = _a.x, out.y = _a.y, out.z = _a.z;
  out.dx = x / l, out.dy = y / l, out.dz = z / l;
  out.len = l;
  out.at = at;
  return out;
}
