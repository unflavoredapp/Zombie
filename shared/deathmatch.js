// The matches people play against each other, as both ends know them: the five modes and how each is won, the maps they
// are played on by turns, and the teams. What is carried, and the level that opens it: shared/pvp.js.
import { WORLD } from './acts.js';
import { ITEM } from './defs/itemdefs.js';

export const TDM = { SIDE: 8, KILLS: 75, BOT_HIT: 0.9 /* what a bot's shot does, of what a person's does */, TIME: 480, RESPAWN: 3, GUARD: 3, BREAK: 10, REGEN_AFTER: 4, REGEN: 30,
  FFA_SIDE: 10 /* how many a free-for-all is made up to with bots */, FFA_MAX: 12, FFA_KILLS: 25 };
export const MODE = { TDM: 0, FFA: 1, BOMB: 2, DEMO: 3, TAGS: 4, ISLE: 5 };
// ...and the map each is on (acts.js WORLD)
export const actOf = (mode) => (mode === MODE.BOMB ? WORLD.BOMB : mode === MODE.DEMO ? WORLD.DEMO : mode === MODE.TAGS ? WORLD.TAGS : mode === MODE.ISLE ? WORLD.ISLE : WORLD.ARENA);
export const modeOn = (act) => (act === WORLD.BOMB ? MODE.BOMB : act === WORLD.DEMO ? MODE.DEMO : act === WORLD.TAGS ? MODE.TAGS : act === WORLD.ISLE ? MODE.ISLE : MODE.TDM);
export const MODES = [
  { id: 'tdm', name: 'Team deathmatch', short: '8v8', goal: `First team to ${75} kills` },
  { id: 'ffa', name: 'Free-for-all', short: 'FFA', goal: `First to ${25} kills` },
  { id: 'snd', name: 'Search and Destroy', short: '8v8', goal: 'One life a round. Arm the bomb at A or B, or stop them' }, // (shared/bomb.js)
  { id: 'dem', name: 'Demolition', short: '8v8', goal: 'Blow up both missiles, or stop them. Everybody comes back' }, // (shared/demolition.js)
  { id: 'kc', name: 'Kill Confirmed', short: '8v8', goal: `Pick up the tags of whoever you drop. First team to ${40} tags` }, // (shared/dogtags.js)
  { id: 'lock', name: 'Lockdown', short: '26 squads', goal: 'Drop in, open chests, stay out of the gas. The last squad up wins' }, // (shared/lockdown.js)
];
export const modeOf = (id) => Math.max(0, MODES.findIndex((m) => m.id === id));
// the maps there are, and which of them a world's seed is of
export const MAPS = ['Harrow Cross', 'Meridian Hall', 'Kestrel Depot', 'Frostpeak Station', 'Pelican Rock'];
export const mapsOf = (mode) => (mode === MODE.BOMB ? [0, 1] : mode === MODE.DEMO ? [2] : mode === MODE.TAGS ? [3] : mode === MODE.ISLE ? [4] : [0, 3]); // (Meridian Hall has its bombs and nothing else, Kestrel Depot its missiles)
export const mapOf = (seed, mode = MODE.TDM) => mapsOf(mode)[(seed >>> 0) % mapsOf(mode).length];
export const TEAMS = [
  { name: 'Cutters', color: '#3fd49a', tint: 0x9cecc8 },
  { name: 'Salvors', color: '#ffc42e', tint: 0xffdf90 },
];
export const CAMO_OF = [ITEM.SKIN_ARCTIC, ITEM.SKIN_CRIMSON]; // each team's, for whoever has not picked one
