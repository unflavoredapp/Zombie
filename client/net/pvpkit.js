// What this browser takes into a match: { gun, side, perk, card, pic, border, light, lcamo, extra }, an index into each list of shared/pvp.js, and what is on each
// gun - sets: { gun0: { camo, round, optic, muzzle, grip, mag }, side2: ... }. The server has the last word on what the level opens; what is not open yet
// is not sent.
import { lsGet, lsSet } from '../ui/dom.js';
import { allowed, pvpInfo, isOpen, partOpen, ownParts, withExtra, extraIn, placed, widened, ARM_GUN, ARM_SIDE, GUNS, SIDEARMS, CAMOS, ROUNDS, EVERYTHING } from '../../shared/pvp.js';
import { PART_SLOTS, packParts } from '../../shared/attach.js';
import { ACHIEVEMENTS } from '../../shared/achievements.js';
import { achievementsView } from './achievements.js';
import { lastProgress } from './progress.js';
import { listeners } from './listeners.js';

const news = listeners();
export const onKit = news.on;
function saved() {
  try {
    const k = JSON.parse(lsGet('stn.pvpkit', '') || '{}') || {};
    // (bag: what is in the places that are bought, a byte each; it was `extra` when it was four bits)
    return { ...k, extra: k.bag ?? widened(k.extra | 0) };
  } catch {
    return {};
  }
}
const LISTS = { gun: GUNS, side: SIDEARMS };
// what is on the k-th gun (of: 'gun') or sidearm ('side'): what they put on it, or how it comes
// (k.camo, k.round: from before each gun had its own)
export function setOf(of, k, level = EVERYTHING, kit = saved()) {
  const o = LISTS[of][k], s = kit.sets?.[of + k] || {}, own = ownParts(o);
  const ok = (list, n) => (Number.isInteger(n) && list[n] && isOpen(list[n], level, challenges(), o.gun) ? n : 0);
  const parts = {};
  for (const slot of PART_SLOTS) parts[slot] = partOpen(o, slot, s[slot] ?? own[slot], level, challenges()) ? s[slot] ?? own[slot] : 0;
  return { camo: ok(CAMOS, s.camo ?? kit.camo), round: ok(ROUNDS, s.round ?? kit.round), ...parts };
}
function kitFor(level, done) {
  const k = saved(), at = allowed(k, level, done);
  const a = setOf('gun', at.gun, level, k), b = setOf('side', at.side, level, k);
  const arms = at.arms.map((q) => {
    if (!q) return null;
    const c = setOf(q.of, q.k, level, k);
    return { ...q, camo: c.camo, round: c.round, parts: packParts(c) };
  });
  return { ...at, arms, camo: a.camo, round: a.round, camo2: b.camo, round2: b.round, parts: packParts(a), parts2: packParts(b) };
}
export const kit = () => kitFor(EVERYTHING);
// what this player has unlocked besides their level (the camos a challenge opens)
// (an admin may have all of it open, to try it: the panel's own switch, and the server's /unlock)
const ALL = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 1]));
export const allOpen = () => lsGet('stn.allopen', '') === '1';
export function setAllOpen(on) {
  lsSet('stn.allopen', on ? '1' : '');
  news.emit();
}
const EVERY = { ids: ALL, own: { has: () => true } };
// (what they have bought: as the server last said, and till it has said, whatever their level could buy)
let bought = null, own = null;
export function owned() {
  const l = lastProgress()?.pvp?.own;
  if (l !== bought) own = (bought = l) && new Set(l);
  return own;
}
export const challenges = () => (allOpen() ? EVERY : { ids: achievementsView().unlocked, own: owned() });
export const kitAt = (xp) => kitFor(pvpInfo(xp).level, challenges());
function save({ extra, ...k }) {
  lsSet('stn.pvpkit', JSON.stringify({ ...k, bag: extra }));
  news.emit();
}
// what goes into the k-th of the places that are bought (shared/pvp.js SLOTS)
export const setExtra = (k, n) => save({ ...saved(), extra: withExtra(saved().extra, k, n) });
// one of the eight places filled (place: 0 the gun's, 1 the sidearm's, 5.. the bought ones). A weapon that is in another place already changes with
// what was here, as far as that may go there. now: the kit as it stands (kitAt)
export function putIn(place, n, now) {
  const it = placed(n), s = saved();
  if (place >= 5) {
    const i = place - 5, key = it?.arm ? it.of : '';
    if (key && now[key] === it.k) {
      // (the one in hand goes into the place: only what is there and fits the hand can come back for it)
      const back = placed(extraIn(now.extra, i));
      if (!back?.arm || back.of !== key) return false;
      save({ ...s, [key]: back.k, extra: withExtra(now.extra, i, n) });
    } else save({ ...s, extra: withExtra(now.extra, i, n) });
    return true;
  }
  const key = it.of, base = key === 'gun' ? ARM_GUN : ARM_SIDE, i = [0, 1, 2].find((q) => extraIn(now.extra, q) === n);
  save({ ...s, [key]: it.k, ...(i === undefined ? {} : { extra: withExtra(now.extra, i, base + now[key]) }) });
  return true;
}
export const setKit = (change) => save({ ...saved(), ...change });
// change: any of { camo, round, optic, muzzle, grip, mag }
export function setGun(of, k, change) {
  const s = saved(), at = of + k;
  save({ ...s, sets: { ...s.sets, [at]: { ...s.sets?.[at], ...change } } });
}
