// What gear is worth: six tiers, by their colour everywhere an item is named (the inventory, the prompt over a find, the
// notice of picking one up). A thing without one here is a supply, not gear. And the backpacks, whose tier is their size.
import { ITEM } from './itemdefs.js';
import { INVENTORY_SIZE } from '../constants.js';

export const TIERS = [
  { name: 'Common', color: '#b9b2a4' },
  { name: 'Uncommon', color: '#6fbf5a' },
  { name: 'Rare', color: '#4a9be0' },
  { name: 'Epic', color: '#a86be0' },
  { name: 'Legendary', color: '#e8a032' },
  { name: 'Mythical', color: '#ff4d5e' },
];

// every slot there is with that backpack on, a survivor's own pockets (INVENTORY_SIZE) among them
export const PACK_TOTAL = {
  [ITEM.BACKPACK]: 34,
  [ITEM.PACK_TRAIL]: 60,
  [ITEM.PACK_RUCK]: 100,
  [ITEM.PACK_EXPEDITION]: 180,
  [ITEM.PACK_VAULT]: 280,
  [ITEM.PACK_ABYSS]: 400,
};
export const packSlots = (item) => (PACK_TOTAL[item] ? PACK_TOTAL[item] - INVENTORY_SIZE : 0); // ...and what it adds
export const inventoryCap = (backpack) => PACK_TOTAL[backpack] || INVENTORY_SIZE;

const T = (tier, ...items) => items.map((i) => [i, tier]);
export const TIER_OF = Object.fromEntries([
  ...T(0, ITEM.SKIN_WOODLAND, ITEM.KNIFE, ITEM.BAT, ITEM.HAMMER, ITEM.PISTOL, ITEM.JACKET, ITEM.BACKPACK),
  ...T(1, ITEM.SKIN_ARCTIC, ITEM.SPIKED_BAT, ITEM.MACHETE, ITEM.REVOLVER, ITEM.DB_SHOTGUN, ITEM.CROSSBOW, ITEM.FLARE_GUN, ITEM.KEVLAR, ITEM.PACK_TRAIL),
  ...T(2, ITEM.RED_DOT, ITEM.LASER, ITEM.SILENCER, ITEM.SKIN_CRIMSON, ITEM.SKIN_TOXIC, ITEM.NUNCHAKU, ITEM.DEAGLE, ITEM.SHOTGUN, ITEM.HUNTING_RIFLE, ITEM.MP5, ITEM.RIOT, ITEM.PACK_RUCK),
  ...T(3, ITEM.SKIN_DAMASCUS, ITEM.AK47, ITEM.M4A1, ITEM.CARRIER, ITEM.PACK_EXPEDITION),
  ...T(4, ITEM.SKIN_GOLD, ITEM.SKIN_MOLTEN, ITEM.FLAMETHROWER, ITEM.AT_RIFLE, ITEM.JUGGERNAUT, ITEM.PACK_VAULT),
  ...T(5, ITEM.SKIN_ABYSS, ITEM.SKIN_BONE, ITEM.SKIN_CARBON, ITEM.SKIN_MEDIC, ITEM.SKIN_HAZARD, ITEM.SKIN_CIRCUIT, ITEM.SKIN_DIAMOND, ITEM.SKIN_CONTOUR, ITEM.SKIN_PLASMA, ITEM.SKIN_OBSIDIAN, ITEM.RPG, ITEM.DEEP_HIDE, ITEM.PACK_ABYSS),
]);
export const tierOf = (item) => (TIER_OF[item] === undefined ? null : TIERS[TIER_OF[item]]);
