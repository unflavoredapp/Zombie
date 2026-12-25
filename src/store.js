import { defaultProfile, levelFromXp, SAVE_KEY } from "./data.js";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function mergeProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== "object") return base;
  const settings = { ...base.settings, ...(raw.settings || {}) };
  settings.binds = { ...base.settings.binds, ...((raw.settings && raw.settings.binds) || {}) };
  const profile = { ...base, ...raw, settings };
  const ranked = levelFromXp(profile.xp || 0);
  profile.level = ranked.level;
  const spent = Array.isArray(profile.perks) ? profile.perks.length : 0;
  const earned = Math.max(0, profile.level - 1);
  profile.perkPoints = Math.max(0, earned - spent);
  if (!Array.isArray(profile.runs)) profile.runs = [];
  if (!Array.isArray(profile.perks)) profile.perks = [];
  if (!Array.isArray(profile.recipes)) profile.recipes = [...base.recipes];
  if (!Array.isArray(profile.achievements)) profile.achievements = [];
  profile.stats = { ...base.stats, ...(profile.stats || {}) };
  if (typeof profile.skulls !== "number") profile.skulls = base.skulls;
  return profile;
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return mergeProfile(raw ? JSON.parse(raw) : null);
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(profile));
}

export function resetBinds(profile) {
  profile.settings.binds = defaultProfile().settings.binds;
  saveProfile(profile);
}

export function grantRun(profile, result) {
  const xpGain = Math.round(result.xp);
  profile.xp += xpGain;
  const ranked = levelFromXp(profile.xp);
  const gainedLevels = Math.max(0, ranked.level - profile.level);
  profile.level = ranked.level;
  profile.perkPoints += gainedLevels;
  profile.bestNights = Math.max(profile.bestNights || 0, result.nights || 0);
  profile.bestKills = Math.max(profile.bestKills || 0, result.kills || 0);
  const skullGain = Math.round(result.kills || 0) * 2 + (result.escaped ? 12 : 0);
  profile.skulls = (profile.skulls || 0) + skullGain;
  profile.stats.runs = (profile.stats.runs || 0) + 1;
  profile.stats.scrap = (profile.stats.scrap || 0) + (result.scrapFound || 0);
  profile.stats.wood = (profile.stats.wood || 0) + (result.woodFound || 0);
  const unlock = (id) => {
    if (!profile.achievements.includes(id)) profile.achievements.push(id);
  };
  if (profile.stats.runs >= 3) unlock("regular");
  if (profile.stats.scrap >= 10) unlock("scrapper");
  if (profile.stats.wood >= 10) unlock("timber");
  profile.runs.unshift({
    at: Date.now(),
    mode: result.mode,
    nights: result.nights,
    kills: result.kills,
    escaped: !!result.escaped,
    xp: xpGain,
  });
  profile.runs = profile.runs.slice(0, 12);
  saveProfile(profile);
  return { xpGain, gainedLevels, level: profile.level, skullGain };
}

export { clone };
