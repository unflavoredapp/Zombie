// The team deathmatch in Breaker's Yard, as both ends know it: how a match is won, and what each class carries.
import { ITEM } from './defs/itemdefs.js';
import { FIT } from './defs/mods.js';

export const TDM = { SIDE: 6, KILLS: 75, BOT_HIT: 0.55 /* what a bot's shot does, of what a person's does */, TIME: 480, RESPAWN: 3, GUARD: 1.6, BREAK: 10, REGEN_AFTER: 4, REGEN: 30 };
export const TEAMS = [
  { name: 'Cutters', color: '#62b4ff', tint: 0x9cc8ff },
  { name: 'Salvors', color: '#ff8652', tint: 0xffb094 },
];
// (fit: what is on the primary, as s.fit has it. No lasers: a yard full of red dots says where nobody is; quiet: a silencer)
export const CLASSES = [
  { name: 'Assault', gun: ITEM.AK47, fit: FIT.DOT, blurb: 'AK-47, red dot' },
  { name: 'Ranger', gun: ITEM.M4A1, fit: FIT.DOT, quiet: true, blurb: 'M4A1, red dot, silencer' },
  { name: 'Runner', gun: ITEM.MP5, fit: 0, blurb: 'MP5' },
  { name: 'Breacher', gun: ITEM.SHOTGUN, fit: 0, blurb: 'Shotgun' },
];
export const CAMO_OF = [ITEM.SKIN_ARCTIC, ITEM.SKIN_CRIMSON]; // each team's
