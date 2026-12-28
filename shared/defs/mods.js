// What is made at a workbench to go on what a survivor already has: attachments and paint for a gun (used with the gun in
// hand, they stay on it until it leaves the hands, and come back off into the pack), a lens for the flashlight and a dye for
// the pack on their back (theirs for the run, and kept with their backpack: server/packs.js).
import { ITEM } from './itemdefs.js';

export const FIT = { DOT: 1, LASER: 2 }; // per gun slot (0 the primary, 1 the pistol): two bits each in s.fit
export const FIT_OF = { [ITEM.RED_DOT]: FIT.DOT, [ITEM.LASER]: FIT.LASER };
// the guns with somewhere to put a red dot (the others have a scope or sights of their own that stay)
export const DOT_GUNS = new Set([ITEM.PISTOL, ITEM.DEAGLE, ITEM.REVOLVER, ITEM.SHOTGUN, ITEM.DB_SHOTGUN, ITEM.MP5, ITEM.AK47, ITEM.M4A1, ITEM.CROSSBOW]);
export const fitBits = (s) => (s.slot < 2 ? (s.fit >> (s.slot * 2)) & 3 : 0);
export const DOT_SPREAD = 0.6; // x the cone behind a red dot
export const LASER_SPREAD = 0.65; // x the cone from the hip with a laser

// camo: the pattern (client/render/models/camo.js); color: its icon's and its can's
export const SKINS = {
  [ITEM.SKIN_WOODLAND]: { camo: 'woodland', color: 0x5a6a38 },
  [ITEM.SKIN_ARCTIC]: { camo: 'digital', color: 0xc4d8e4 },
  [ITEM.SKIN_CRIMSON]: { camo: 'tiger', color: 0xc8302a },
  [ITEM.SKIN_TOXIC]: { camo: 'splinter', color: 0x9ce838 },
  [ITEM.SKIN_DAMASCUS]: { camo: 'damascus', color: 0x9fb2c8 },
  [ITEM.SKIN_GOLD]: { camo: 'gold', color: 0xf0b83c },
  [ITEM.SKIN_MOLTEN]: { camo: 'molten', color: 0xff6a1c },
  [ITEM.SKIN_ABYSS]: { camo: 'abyss', color: 0x9050ff },
  [ITEM.SKIN_BONE]: { camo: 'bone', color: 0xe6dcc4 },
  [ITEM.SKIN_CARBON]: { camo: 'carbon', color: 0x3a3f46 },
  [ITEM.SKIN_MEDIC]: { camo: 'medic', color: 0xf2f2f0 },
  [ITEM.SKIN_HAZARD]: { camo: 'hazard', color: 0xf2b90c },
  [ITEM.SKIN_CIRCUIT]: { camo: 'circuit', color: 0x18e0c8 },
  [ITEM.SKIN_DIAMOND]: { camo: 'diamond', color: 0xbfe8ff },
  [ITEM.SKIN_CONTOUR]: { camo: 'contour', color: 0x3f7f86 },
  [ITEM.SKIN_PLASMA]: { camo: 'plasma', color: 0xff3fa4 },
  [ITEM.SKIN_OBSIDIAN]: { camo: 'obsidian', color: 0x2a2030 },
};
export const LENSES = { [ITEM.LENS_RED]: 0xff4a3a, [ITEM.LENS_AMBER]: 0xffb040, [ITEM.LENS_GREEN]: 0x5aff70, [ITEM.LENS_BLUE]: 0x5a9aff, [ITEM.LENS_VIOLET]: 0xb86aff };
export const DYES = { [ITEM.DYE_BLACK]: 0x3c3c40, [ITEM.DYE_CRIMSON]: 0xd8483c, [ITEM.DYE_FOREST]: 0x6aa04a, [ITEM.DYE_NAVY]: 0x4a70b8, [ITEM.DYE_GOLD]: 0xe8b040 };
export const isMod = (item) => !!(FIT_OF[item] || SKINS[item] || LENSES[item] || DYES[item]);
