// Experience, levels and perks: what a player earns over every game they play, and the small bonuses they pick
// with it. Pure rules, the same on both ends: the server awards the XP (server/game/experience.js, at the points the
// leaderboard's stats are bumped) and keeps it with the rest of a player's record (stats.js / dbstats.js), the
// client only shows it.
//
// XP is stored and the level is worked out from it (levelOf), so the curve can be retuned without touching anyone's
// record. The level keeps climbing past 100, to LEVEL_CAP. Each of PICK_LEVELS earns a perk point, and each prestige
// earns one more, spent on the perk tree (PERKS): five branches, later tiers that open by level and by prestige,
// combinations that need a perk from two branches, and keystones. At every hundred levels the survivor can prestige,
// up to PRESTIGE_MAX: the level and the XP stay, the perks stay, and the next tier opens. Prestige 1 earns half again
// as much XP; prestige 2 and after earn double. What the chosen perks do is perkMods, read by the player simulation
// (s.perks, a bitmask of perk ids) and by the server's rules.
import { ZTYPE, ZOMBIE_DEFS } from './defs.js';

// ---------------------------------------------------------------- XP
// What each thing a survivor does is worth. All first guesses: nobody has played them yet.
export const XP = {
  kill: 5, // one of the rank and file (walkers, runners, dogs, bats)
  kinds: Object.fromEntries(Object.values(ZTYPE).filter((t) => ZOMBIE_DEFS[t].xp).map((t) => [t, ZOMBIE_DEFS[t].xp])), // each kind's row's xp (shared/defs/zombies.js)
  headshot: 2, // on top of the kill
  boss: 150,
  revive: 40,
  night: 100, // x the night's number, for being alive at its dawn...
  nightCap: 500, // ...up to this
  escape: 500, // in the car as it leaves
  team: 250, // the run won without them in the car (turned, left behind)
  best: 50, // a dawn past the furthest day they have ever seen
  killsFull: 60, // kills a night (or a day) that carry the fresh-night bonus: the kill's other half, on top
  revivesFull: 6, // revives a night that earn anything
};
// the sources of a run's XP, in the order S2C.PROGRESS sends them and the end screen lists them
// (fresh: the fresh-night bonus, the half of a kill or a headshot that only the night's first XP.killsFull earn. The
// same XP that used to be "half past the first 60", told as a bonus up front: losing half feels worse than a bonus)
export const XP_SRC = ['kills', 'headshots', 'bosses', 'revives', 'nights', 'escape', 'best', 'fresh'];
export const XP_SRC_NAMES = ['Kills', 'Headshots', 'Bosses', 'Revives', 'Nights survived', 'Escape', 'Personal best', 'Fresh-night bonus'];
export const XPS = Object.fromEntries(XP_SRC.map((k, i) => [k, i]));

// what killing one of the dead is worth (with the fresh-night bonus): the kind, a boss, a headshot
export function killXp(ztype, boss, headshot) {
  if (boss) return XP.boss;
  return (XP.kinds[ztype] ?? XP.kill) + (headshot ? XP.headshot : 0);
}

// ---------------------------------------------------------------- levels
// The level keeps climbing. The first prestige opens at 100, and each one after at the next hundred, up to 60.
// Prestige does not reset the level or the XP. After the last prestige the level can still reach LEVEL_CAP.
export const LEVEL_CAP = 6000;
export const PRESTIGE_MAX = 60;
export const PRESTIGE_EVERY = 100;
// the level the next prestige asks for, or 0 when there is no next one
export const prestigeAt = (prestige = 0) => ((prestige | 0) < PRESTIGE_MAX ? PRESTIGE_EVERY * ((prestige | 0) + 1) : 0);
// XP multiplier: prestige 1 is half again, prestige 2 and after is double
export const prestigeXp = (prestige = 0) => ((prestige | 0) >= 2 ? 2 : (prestige | 0) >= 1 ? 1.5 : 1);
// XP from level L to L + 1
export const xpToNext = (level) => 200 + 120 * level;
// the XP a level starts at (level 1: 0)
const STARTS = [0, 0];
for (let l = 2; l <= LEVEL_CAP; l++) STARTS[l] = STARTS[l - 1] + xpToNext(l - 1);
export const xpForLevel = (level) => STARTS[Math.max(1, Math.min(LEVEL_CAP, level | 0))];

export function levelOf(xp) {
  let l = 1;
  while (l < LEVEL_CAP && xp >= STARTS[l + 1]) l++;
  return l;
}

// { level, into: XP past the level's start, need: XP from its start to the next (0 at the cap), frac: 0..1 }
export function levelInfo(xp) {
  const level = levelOf(Math.max(0, xp));
  if (level >= LEVEL_CAP) return { level, into: 0, need: 0, frac: 1 };
  const into = xp - STARTS[level];
  const need = xpToNext(level);
  return { level, into, need, frac: Math.min(1, into / need) };
}

export const canPrestige = (xp, prestige = 0) => {
  const need = prestigeAt(prestige);
  return need > 0 && levelOf(xp) >= need;
};

// ---------------------------------------------------------------- perks
// A perk point at each of these levels, and one more for each prestige. The level does not start again, so the
// points already earned stay.
export const PICK_LEVELS = [2, 4, 6, 9, 12, 15, 18, 21, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];
for (let l = 150; l <= LEVEL_CAP; l += 50) PICK_LEVELS.push(l);
export const PERK_POINTS = 24; // points earned by level 100, before any prestige
export const picksEarned = (level, prestige = 0) => PICK_LEVELS.filter((l) => l <= level).length + Math.max(0, Math.min(PRESTIGE_MAX, prestige | 0));
// The tree's rows: a branch's tiers, then the combinations, then the keystones. Tiers 4-6 open later on the way to
// 100. Tiers 7-14 open at prestige 1, 2, 3, 5, 10, 20, 40 and 60. A perk opens at its row's level and its row's prestige.
export const TIER = { COMBO: 14, KEYSTONE: 15 };
export const TIER_LEVELS = [2, 6, 12, 40, 70, 100, 100, 200, 300, 500, 1000, 2000, 4000, 6000, 14, 20];
export const TIER_PRESTIGE = [0, 0, 0, 0, 0, 0, 1, 2, 3, 5, 10, 20, 40, 60, 0, 0];
export const TIER_NAMES = ['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4', 'Tier 5', 'Tier 6', 'Tier 7', 'Tier 8', 'Tier 9', 'Tier 10', 'Tier 11', 'Tier 12', 'Tier 13', 'Tier 14', 'Combination', 'Keystone'];
export const KEYSTONE_LEVEL = TIER_LEVELS[TIER.KEYSTONE];
// groups 0..BRANCHES-1 are the tree's branches; the keystones and the combinations stand below them
export const PERK_GROUPS = ['Survivor', 'Gunner', 'Scavenger', 'Support', 'Movement', 'Keystone', 'Combination'];
export const BRANCHES = 5;
const G = { SURVIVOR: 0, GUNNER: 1, SCAVENGER: 2, SUPPORT: 3, MOVEMENT: 4, KEYSTONE: 5, COMBO: 6 };

// The tree. `id` is what a record stores and the bit in s.perks: never reuse or renumber one. The mask is 128 bits,
// sent as four u32s. In a branch, `tier` is its row and `col` (0, 1) its side; `req` are the perks it needs, all of
// them, and a keystone needs any one of `reqAny` (the tier 3 perks). `mods` are the changes to perkMods' BASE, each a
// multiplier or (hp, reviveHp, extraFind, gather, killStamina, killHeal, reviveSelf) an amount. `icon` is a glyph of
// client/ui/icons.js. Later tiers use amounts the 25% limit does not swallow.
export const PERKS = [
  // Survivor: hard to put down
  { id: 0, group: G.SURVIVOR, tier: 0, col: 0, req: [], icon: 'heart', name: 'Thick Skin', text: '+10 max health', mods: { hp: 10 } },
  { id: 1, group: G.SURVIVOR, tier: 0, col: 1, req: [], icon: 'ecg', name: 'Deep Lungs', text: 'Sprinting drains stamina 15% slower', mods: { staminaDrain: 0.85 } },
  { id: 3, group: G.SURVIVOR, tier: 1, col: 0, req: [0], icon: 'cross', name: 'Field Medic', text: 'Medkits, bandages, food and drink are used 25% faster', mods: { useTime: 0.75 } },
  { id: 2, group: G.SURVIVOR, tier: 1, col: 1, req: [1], icon: 'wave', name: 'Strong Swimmer', text: 'Swim 15% faster, and treading water tires you less', mods: { swim: 1.15, swimDrain: 0.8 } },
  { id: 20, group: G.SURVIVOR, tier: 2, col: 0, req: [3], icon: 'shield', name: 'Hardened', text: 'You take 15% less damage', mods: { hurt: 0.85 } },
  // Gunner: quicker and surer with a gun
  { id: 4, group: G.GUNNER, tier: 0, col: 0, req: [], icon: 'bolt', name: 'Quick Hands', text: 'Reload 15% faster', mods: { reload: 0.85 } },
  { id: 5, group: G.GUNNER, tier: 0, col: 1, req: [], icon: 'hand', name: 'Steady Grip', text: '20% less recoil', mods: { recoil: 0.8 } },
  { id: 7, group: G.GUNNER, tier: 1, col: 0, req: [4], icon: 'container', name: 'Scrounger', text: 'The dead you kill drop something 25% more often', mods: { drops: 1.25 } },
  { id: 6, group: G.GUNNER, tier: 1, col: 1, req: [5], icon: 'headshot', name: 'Deadeye', text: 'Headshots deal 15% more damage', mods: { headshot: 1.15 } },
  { id: 21, group: G.GUNNER, tier: 2, col: 1, req: [6], icon: 'skull', name: 'Executioner', text: 'Every kill gives you back 5 health', mods: { killHeal: 5 } },
  // Scavenger: more out of the valley
  { id: 9, group: G.SCAVENGER, tier: 0, col: 0, req: [], icon: 'search', name: 'Light Fingers', text: 'Search containers 25% faster', mods: { search: 0.75 } },
  { id: 10, group: G.SCAVENGER, tier: 0, col: 1, req: [], icon: 'axe', name: 'Lumberjack', text: 'A one in four chance of more sticks or scrap from every chop and salvage', mods: { gather: 0.25 } },
  { id: 8, group: G.SCAVENGER, tier: 1, col: 0, req: [9], icon: 'eye', name: 'Keen Eye', text: 'A one in four chance of an extra find in every container you search', mods: { extraFind: 0.25 } },
  { id: 22, group: G.SCAVENGER, tier: 1, col: 1, req: [10], icon: 'hammer', name: 'Heavy Swing', text: 'Melee hits on the dead deal 20% more damage', mods: { melee: 1.2 } },
  { id: 23, group: G.SCAVENGER, tier: 2, col: 0, req: [8], icon: 'map', name: 'Treasure Hunter', text: 'The extra find comes one time in two, not one in four', mods: { extraFind: 0.25 } },
  // Support: keeping the team on its feet
  { id: 11, group: G.SUPPORT, tier: 0, col: 0, req: [], icon: 'person', name: 'Guardian Angel', text: 'Revive teammates 25% faster', mods: { revive: 0.75 } },
  { id: 13, group: G.SUPPORT, tier: 0, col: 1, req: [], icon: 'trophy', name: 'Mentor', text: 'Revives earn you 50% more XP', mods: { reviveXp: 1.5 } },
  { id: 12, group: G.SUPPORT, tier: 1, col: 0, req: [11], icon: 'flag', name: 'Rally', text: 'Teammates you revive get up with 20 more health', mods: { reviveHp: 20 } },
  { id: 24, group: G.SUPPORT, tier: 1, col: 1, req: [13], icon: 'blueprint', name: 'Quick Study', text: 'Everything you do earns 10% more XP', mods: { xp: 1.1 } },
  { id: 25, group: G.SUPPORT, tier: 2, col: 0, req: [12], icon: 'heart', name: 'Second Wind', text: 'Reviving a teammate gives you back 20 health', mods: { reviveSelf: 20 } },
  // Movement: getting there, and not being seen
  { id: 14, group: G.MOVEMENT, tier: 0, col: 0, req: [], icon: 'arrowRight', name: 'Fleet Foot', text: 'Sprint 8% faster', mods: { sprint: 1.08 } },
  { id: 15, group: G.MOVEMENT, tier: 0, col: 1, req: [], icon: 'eyeOff', name: 'Quiet Steps', text: 'The dead notice you 15% closer', mods: { notice: 0.85 } },
  { id: 16, group: G.MOVEMENT, tier: 1, col: 0, req: [14], icon: 'downed', name: 'Sure Footing', text: 'Knockdowns stun you 25% shorter', mods: { stun: 0.75 } },
  { id: 26, group: G.MOVEMENT, tier: 1, col: 1, req: [15], icon: 'moon', name: 'Ghost', text: 'The dead notice you another 10% closer', mods: { notice: 0.9 } },
  { id: 27, group: G.MOVEMENT, tier: 2, col: 0, req: [16], icon: 'compass', name: 'Marathoner', text: 'Sprinting drains stamina 10% slower', mods: { staminaDrain: 0.9 } },
  // combinations: a tier 2 perk from each of two branches
  { id: 28, group: G.COMBO, tier: TIER.COMBO, col: 0, req: [3, 12], icon: 'cross', name: 'Combat Medic', text: 'Medkits and revives both go 15% faster', mods: { useTime: 0.85, revive: 0.85 } },
  { id: 29, group: G.COMBO, tier: TIER.COMBO, col: 1, req: [6, 26], icon: 'ping', name: 'Stalker', text: 'Headshots deal 10% more damage, and the dead notice you 10% closer', mods: { headshot: 1.1, notice: 0.9 } },
  { id: 30, group: G.COMBO, tier: TIER.COMBO, col: 2, req: [7, 8], icon: 'wrench', name: 'Pack Rat', text: 'The dead drop something 15% more often, and containers are searched 10% faster', mods: { drops: 1.15, search: 0.9 } },
  // keystones: one per survivor, from any branch's tier 3
  { id: 17, group: G.KEYSTONE, tier: TIER.KEYSTONE, col: 0, keystone: true, req: [], icon: 'flame', name: 'Last Stand', text: 'Downed, you bleed out half as fast', mods: { bleed: 0.5 } },
  { id: 18, group: G.KEYSTONE, tier: TIER.KEYSTONE, col: 1, keystone: true, req: [], icon: 'bolt', name: 'Adrenaline', text: 'Every kill gives you back 10 stamina', mods: { killStamina: 10 } },
  { id: 19, group: G.KEYSTONE, tier: TIER.KEYSTONE, col: 2, keystone: true, req: [], icon: 'sun', name: 'Second Chance', text: 'Once a night, a blow that would put you down leaves you on 1 health', mods: { secondChance: 1 } },
];
// Later branch tiers. Each needs the tier 3 perk of its branch (or the tier before it, further on). One a branch,
// on the left, so the path stays a chain.
const LATER = [
  // tier, level comes from TIER_LEVELS. names, text, mods, icon
  [
    ['Iron Hide', '+8 max health', { hp: 8 }, 'heart'],
    ['Bandolier', 'Every kill gives you back 3 health', { killHeal: 3 }, 'skull'],
    ['Deep Pockets', 'A one in five chance of more sticks or scrap from every chop and salvage', { gather: 0.2 }, 'axe'],
    ['Steady Hands', 'Reviving a teammate gives you back 10 health', { reviveSelf: 10 }, 'cross'],
    ['Trail Legs', 'Every kill gives you back 4 stamina', { killStamina: 4 }, 'bolt'],
  ],
  [
    ['Thick Blood', '+6 max health', { hp: 6 }, 'heart'],
    ['Finisher', 'Every kill gives you back 3 health', { killHeal: 3 }, 'skull'],
    ['Magpie', 'A one in five chance of an extra find in every container you search', { extraFind: 0.2 }, 'eye'],
    ['Field Hospital', 'Teammates you revive get up with 10 more health', { reviveHp: 10 }, 'flag'],
    ['Long March', 'Every kill gives you back 4 stamina', { killStamina: 4 }, 'compass'],
  ],
  [
    ['Unbroken', '+10 max health', { hp: 10 }, 'shield'],
    ['Blooded', 'Every kill gives you back 4 health', { killHeal: 4 }, 'skull'],
    ['Prospector', 'Everything you do earns 5% more XP', { xp: 1.05 }, 'trophy'],
    ['Lifeline', 'Reviving a teammate gives you back 10 health', { reviveSelf: 10 }, 'heart'],
    ['Trailwise', 'Every kill gives you back 5 stamina', { killStamina: 5 }, 'arrowRight'],
  ],
  [
    ['Iron Will', '+8 max health', { hp: 8 }, 'shield'],
    ['Killer Instinct', 'Every kill gives you back 3 health', { killHeal: 3 }, 'skull'],
    ['Forager', 'A one in five chance of more sticks or scrap from every chop and salvage', { gather: 0.2 }, 'axe'],
    ['Combat Nurse', 'Teammates you revive get up with 10 more health', { reviveHp: 10 }, 'cross'],
    ['Pathfinder', 'Every kill gives you back 4 stamina', { killStamina: 4 }, 'compass'],
  ],
  [
    ['Veteran Hide', '+8 max health', { hp: 8 }, 'shield'],
    ['Veteran Sight', 'Every kill gives you back 4 health', { killHeal: 4 }, 'headshot'],
    ['Veteran Haul', 'Everything you do earns 5% more XP', { xp: 1.05 }, 'trophy'],
    ['Veteran Care', 'Reviving a teammate gives you back 12 health', { reviveSelf: 12 }, 'heart'],
    ['Veteran Stride', 'Every kill gives you back 5 stamina', { killStamina: 5 }, 'compass'],
  ],
  [
    ['Legend Hide', '+12 max health', { hp: 12 }, 'shield'],
    ['Legend Sight', 'Every kill gives you back 5 health', { killHeal: 5 }, 'skull'],
    ['Legend Haul', 'Everything you do earns 8% more XP', { xp: 1.08 }, 'trophy'],
    ['Legend Care', 'Teammates you revive get up with 15 more health', { reviveHp: 15 }, 'flag'],
    ['Legend Stride', 'Every kill gives you back 6 stamina', { killStamina: 6 }, 'arrowRight'],
  ],
  [
    ['Mythic Hide', '+8 max health', { hp: 8 }, 'shield'],
    ['Mythic Sight', 'Every kill gives you back 4 health', { killHeal: 4 }, 'headshot'],
    ['Mythic Haul', 'A one in five chance of more sticks or scrap from every chop and salvage', { gather: 0.2 }, 'axe'],
    ['Mythic Care', 'Reviving a teammate gives you back 12 health', { reviveSelf: 12 }, 'heart'],
    ['Mythic Stride', 'Every kill gives you back 5 stamina', { killStamina: 5 }, 'compass'],
  ],
  [
    ['Ancient Hide', '+10 max health', { hp: 10 }, 'shield'],
    ['Ancient Sight', 'Every kill gives you back 5 health', { killHeal: 5 }, 'skull'],
    ['Ancient Haul', 'Everything you do earns 6% more XP', { xp: 1.06 }, 'trophy'],
    ['Ancient Care', 'Teammates you revive get up with 12 more health', { reviveHp: 12 }, 'flag'],
    ['Ancient Stride', 'Every kill gives you back 6 stamina', { killStamina: 6 }, 'arrowRight'],
  ],
  [
    ['Eternal Hide', '+10 max health', { hp: 10 }, 'heart'],
    ['Eternal Sight', 'Every kill gives you back 5 health', { killHeal: 5 }, 'skull'],
    ['Eternal Haul', 'A one in four chance of an extra find in every container you search', { extraFind: 0.25 }, 'eye'],
    ['Eternal Care', 'Reviving a teammate gives you back 14 health', { reviveSelf: 14 }, 'cross'],
    ['Eternal Stride', 'Every kill gives you back 6 stamina', { killStamina: 6 }, 'compass'],
  ],
  [
    ['Apex Hide', '+12 max health', { hp: 12 }, 'shield'],
    ['Apex Sight', 'Every kill gives you back 6 health', { killHeal: 6 }, 'skull'],
    ['Apex Haul', 'Everything you do earns 8% more XP', { xp: 1.08 }, 'trophy'],
    ['Apex Care', 'Teammates you revive get up with 15 more health', { reviveHp: 15 }, 'flag'],
    ['Apex Stride', 'Every kill gives you back 7 stamina', { killStamina: 7 }, 'arrowRight'],
  ],
  [
    ['Last Hide', '+15 max health', { hp: 15 }, 'shield'],
    ['Last Sight', 'Every kill gives you back 8 health', { killHeal: 8 }, 'skull'],
    ['Last Haul', 'Everything you do earns 10% more XP', { xp: 1.1 }, 'trophy'],
    ['Last Care', 'Reviving a teammate gives you back 16 health', { reviveSelf: 16 }, 'heart'],
    ['Last Stride', 'Every kill gives you back 8 stamina', { killStamina: 8 }, 'compass'],
  ],
];
const BRANCH_TOP = [20, 21, 23, 25, 27]; // the tier 3 perk each later tier continues
let nextId = 31;
for (let t = 0; t < LATER.length; t++) {
  const tier = 3 + t;
  for (let g = 0; g < BRANCHES; g++) {
    const [name, text, mods, icon] = LATER[t][g];
    const req = t === 0 ? BRANCH_TOP[g] : nextId - BRANCHES;
    const col = PERKS.find((p) => p.id === req)?.col ?? 0;
    PERKS.push({ id: nextId++, group: g, tier, col, req: [req], icon, name: name.trim(), text, mods });
  }
}
const TOPS = PERKS.filter((p) => p.tier === 2).map((p) => p.id);
export const PERK_BY_ID = [];
for (const p of PERKS) {
  p.level = TIER_LEVELS[p.tier];
  p.prestige = TIER_PRESTIGE[p.tier] || 0;
  if (p.keystone) p.reqAny = TOPS;
  PERK_BY_ID[p.id] = p;
}

// No stat moves more than this far from its base through the branches' perks. A combination's bonus goes on top of
// it: the perks a combination needs already take the stats it touches to the cap (Field Medic and Guardian Angel
// healing and reviving, Scrounger and Light Fingers drops and searching), so under the cap Combat Medic and Pack Rat
// did nothing at all. The keystones may pass it too: they are the late, stronger picks, one per player.
export const PERK_CAP = 0.25;
const BASE = { hp: 0, staminaDrain: 1, swim: 1, swimDrain: 1, useTime: 1, reload: 1, recoil: 1, headshot: 1, drops: 1, extraFind: 0, search: 1, gather: 0, revive: 1, reviveHp: 0, reviveXp: 1, sprint: 1, notice: 1, stun: 1, bleed: 1, killStamina: 0, secondChance: 0, hurt: 1, melee: 1, xp: 1, killHeal: 0, reviveSelf: 0 };
const MULS = ['staminaDrain', 'swim', 'swimDrain', 'useTime', 'reload', 'recoil', 'headshot', 'drops', 'search', 'revive', 'sprint', 'notice', 'stun', 'bleed', 'reviveXp', 'hurt', 'melee', 'xp'];
const CAPPED = MULS.filter((k) => k !== 'bleed' && k !== 'reviveXp' && k !== 'xp'); // (a keystone's, and XP, which is no stat of the fight)
const cache = new Map();
export const NO_PERKS = Object.freeze({ ...BASE });

// What a set of perks (a bitmask of ids, as s.perks) does: one frozen object per mask, so it costs nothing to ask
// every command.
export function perkHas(mask, id) {
  const m = typeof mask === 'bigint' ? mask : BigInt(mask || 0);
  return id >= 0 && id < 128 && (m & (1n << BigInt(id))) !== 0n;
}

export function perkMods(mask) {
  mask = typeof mask === 'bigint' ? mask : BigInt(mask || 0);
  if (!mask) return NO_PERKS;
  let m = cache.get(mask);
  if (m) return m;
  m = { ...BASE };
  const add = (keep) => {
    for (const p of PERKS) {
      if (!perkHas(mask, p.id) || !keep(p)) continue;
      for (const [k, v] of Object.entries(p.mods)) {
        if (MULS.includes(k)) m[k] *= v;
        else m[k] += v;
      }
    }
  };
  add((p) => p.tier < 3);
  for (const k of CAPPED) m[k] = Math.max(1 - PERK_CAP, Math.min(1 + PERK_CAP, m[k]));
  m.hp = Math.min(m.hp, Math.round(100 * PERK_CAP));
  add((p) => p.tier >= 3); // later tiers, keystones and combinations, on top of the cap
  cache.set(mask, Object.freeze(m));
  return m;
}

export function perkMask(ids) {
  let m = 0n;
  if (!Array.isArray(ids)) return m;
  for (const id of ids) if (PERK_BY_ID[id]) m |= 1n << BigInt(id);
  return m;
}
export const perkIds = (mask) => PERK_BY_ID.filter((p) => p && perkHas(mask, p.id)).map((p) => p.id);
// the four u32s the wire carries for a mask
export function perkParts(mask) {
  const m = typeof mask === 'bigint' ? mask : BigInt(mask || 0);
  return [0, 1, 2, 3].map((i) => Number((m >> BigInt(i * 32)) & 0xffffffffn));
}
export const perkFromParts = (...parts) => parts.reduce((m, p, i) => m | (BigInt((p ?? 0) >>> 0) << BigInt(i * 32)), 0n);

// does a set of perks (ids) have what this perk needs?
export const perkNeedsMet = (p, have) => p.req.every((r) => have.includes(r)) && (!p.reqAny || p.reqAny.some((r) => have.includes(r)));

// A perk opens at its level and its prestige. The level does not start again, so a perk once open stays open.
export function perkReady(p, level, prestige = 0) {
  return (prestige | 0) >= (p.prestige || 0) && level >= p.level;
}

// Why someone at `level` with `owned` (ids) cannot take this perk now, '' when they can: 'unknown', 'owned', 'level'
// (below the perk's level), 'needs' (a perk it needs is missing), 'keystone' (they have one) or 'points' (none left)
export function perkLock(owned, id, level, prestige = 0) {
  const p = Number.isInteger(id) ? PERK_BY_ID[id] : null;
  if (!p) return 'unknown';
  if (owned.includes(id)) return 'owned';
  if (!perkReady(p, level, prestige)) return 'level';
  if (!perkNeedsMet(p, owned)) return 'needs';
  if (p.keystone && owned.some((o) => PERK_BY_ID[o]?.keystone)) return 'keystone';
  if (owned.length >= picksEarned(level, prestige)) return 'points';
  return '';
}

// The perks of `owned` that need this one, and would be left without what they need if it went
export function perkDependents(owned, id) {
  const rest = owned.filter((o) => o !== id);
  return rest.filter((o) => PERK_BY_ID[o] && !perkNeedsMet(PERK_BY_ID[o], rest));
}

// Is this a set of perks a player with this much XP can have? Known, none twice, no more than their level has earned
// points for, each at or under their level with what it needs in the set, and at most one keystone. The order is
// not looked at.
export function perksValid(ids, xp, prestige = 0) {
  const level = levelOf(xp);
  if (!Array.isArray(ids) || ids.length > picksEarned(level, prestige)) return false;
  if (new Set(ids).size !== ids.length) return false;
  let keys = 0;
  for (const id of ids) {
    const p = Number.isInteger(id) ? PERK_BY_ID[id] : null;
    if (!p || !perkReady(p, level, prestige) || !perkNeedsMet(p, ids)) return false;
    if (p.keystone && ++keys > 1) return false;
  }
  return true;
}

// As much of a stored set as a player with this much XP can still have (the tree or the curve may have changed
// since it was picked): the perks taken in their order, each once what it needs is in, until the points run out
export function fitPerks(ids, xp, prestige = 0) {
  const level = levelOf(xp);
  const want = Array.isArray(ids) ? ids.map(Number) : [];
  const out = [];
  for (let grew = true; grew; ) {
    grew = false;
    for (const id of want) {
      if (perkLock(out, id, level, prestige)) continue;
      out.push(id);
      grew = true;
    }
  }
  return out;
}

// What a player's progress amounts to, as the API and the Perks panel show it: points earned (picks), unspent
// (pending), the level of the next one
export function progressView(xp, perks, prestige = 0) {
  prestige = Math.max(0, Math.min(PRESTIGE_MAX, prestige | 0));
  const info = levelInfo(xp);
  const earned = picksEarned(info.level, prestige);
  const nextPick = PICK_LEVELS.find((l) => l > info.level) || 0;
  return { xp, prestige, ...info, perks: perks.slice(), picks: earned, points: earned, pending: Math.max(0, earned - perks.length), nextPick, nextPrestige: prestigeAt(prestige), xpMul: prestigeXp(prestige), canPrestige: canPrestige(xp, prestige) };
}
