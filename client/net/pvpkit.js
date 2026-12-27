// What this browser takes into a match: { gun, side, camo, perk, card, round }, an index into each list of shared/pvp.js. The server has the last word
// on what the level opens; what is not open yet is not sent.
import { lsGet, lsSet } from '../ui/dom.js';
import { allowed, pvpInfo, EVERYTHING } from '../../shared/pvp.js';
import { achievementsView } from './achievements.js';
import { listeners } from './listeners.js';

const news = listeners();
export const onKit = news.on;
export function kit() {
  try {
    const k = JSON.parse(lsGet('stn.pvpkit', '') || '{}');
    return allowed(k, EVERYTHING);
  } catch {
    return allowed(null, 1);
  }
}
// what this player has unlocked besides their level (the camos a challenge opens)
export const challenges = () => achievementsView().unlocked;
export const kitAt = (xp) => allowed(kit(), pvpInfo(xp).level, challenges());
export function setKit(change) {
  const k = { ...kit(), ...change };
  lsSet('stn.pvpkit', JSON.stringify(k));
  news.emit(k);
  return k;
}
