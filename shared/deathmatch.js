// The matches people play against each other, as both ends know them: the three modes and how each is won, the maps they
// are played on by turns, and the teams. What is carried, and the level that opens it: shared/pvp.js.
import { WORLD } from './acts.js';
import { ITEM } from './defs/itemdefs.js';

export const TDM = { SIDE: 6, KILLS: 75, BOT_HIT: 0.75 /* what a bot's shot does, of what a person's does */, TIME: 480, RESPAWN: 3, GUARD: 1.6, BREAK: 10, REGEN_AFTER: 4, REGEN: 30,
  FFA_SIDE: 8 /* how many a free-for-all is made up to with bots */, FFA_MAX: 10, FFA_KILLS: 25 };
export const MODE = { TDM: 0, FFA: 1, BOMB: 2 };
// ...and the map each is on (acts.js WORLD)
export const actOf = (mode) => (mode === MODE.BOMB ? WORLD.BOMB : WORLD.ARENA);
export const MODES = [
  { id: 'tdm', name: 'Team deathmatch', short: '6v6', goal: `First team to ${75} kills` },
  { id: 'ffa', name: 'Free-for-all', short: 'FFA', goal: `First to ${25} kills` },
  { id: 'snd', name: 'Search and Destroy', short: '8v8', goal: 'One life a round. Arm the bomb at A or B, or stop them' }, // (shared/bomb.js)
];
export const modeOf = (id) => Math.max(0, MODES.findIndex((m) => m.id === id));
// which map a world's seed is of: they take turns, a match on each (server/deathmatch.js nextSeed)
export const MAPS = ["Breaker's Yard", 'The Brickworks'];
export const mapOf = (seed) => 1 - ((seed >>> 0) & 1);
export const TEAMS = [
  { name: 'Cutters', color: '#62b4ff', tint: 0x9cc8ff },
  { name: 'Salvors', color: '#ff8652', tint: 0xffb094 },
];
export const CAMO_OF = [ITEM.SKIN_ARCTIC, ITEM.SKIN_CRIMSON]; // each team's, for whoever has not picked one
