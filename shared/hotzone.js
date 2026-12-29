// Team deathmatch's hot zone: a ring on the ground in which a kill counts for two, so that there is always somewhere to fight over and it is
// never for long the same place. Which one it is follows from the map's seed and the clock alone, so both ends work it out and nothing is sent.
import { TDM } from './deathmatch.js';

export const HOT = { R: 9, FIRST: 25 /* s into the match before the first */, STAY: 60, POINTS: 2 };

// { x, z, name, left (s it stays), k (the how-manieth) }, or null while there is none
export function hotZone(world, seed, left) {
  const list = world?.arena?.hot, t = TDM.TIME - left - HOT.FIRST;
  if (!list || t < 0 || left <= 0) return null;
  const k = Math.floor(t / HOT.STAY), n = list.length;
  // (from another of them each match, and the other way round every second one: never the same twice running)
  const [x, z, name] = list[(((seed >>> 1) + (seed & 1 ? k : n - 1 - (k % n))) >>> 0) % n];
  return { x, z, name, left: Math.min(left, HOT.STAY - (t % HOT.STAY)), k };
}
export const inHot = (h, x, z) => !!h && Math.hypot(x - h.x, z - h.z) < HOT.R;
