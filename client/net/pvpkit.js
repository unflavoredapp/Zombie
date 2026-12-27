// What this browser takes into a match: { gun, side, camo, perk, card, round }, an index into each list of shared/pvp.js. The server has the last word
// on what the level opens; what is not open yet is not sent.
import { lsGet, lsSet } from '../ui/dom.js';
import { allowed, pvpInfo } from '../../shared/pvp.js';
import { listeners } from './listeners.js';

const news = listeners();
export const onKit = news.on;
export function kit() {
  try {
    const k = JSON.parse(lsGet('stn.pvpkit', '') || '{}');
    return allowed(k, 999);
  } catch {
    return allowed(null, 1);
  }
}
export const kitAt = (xp) => allowed(kit(), pvpInfo(xp).level);
export function setKit(change) {
  const k = { ...kit(), ...change };
  lsSet('stn.pvpkit', JSON.stringify(k));
  news.emit(k);
  return k;
}
