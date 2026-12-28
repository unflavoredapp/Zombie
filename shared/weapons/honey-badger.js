import { BASE_ITEM as ITEM } from '../items.js';

// Short and quiet, and it hits like a rifle as far as a street is wide
export default {
  key: 'HONEY_BADGER',
  id: 136,
  def: { name: 'Honey Badger', cat: 'weapon', stack: 1, color: 0x8a7a58, desc: 'Suppressed .300 carbine. Short, quiet, quick.' },
  stats: { slot: 0, damage: 32, rate: 0.08, mag: 30, reload: 2.0, ammo: 4, pellets: 1, spread: 0.014, moveSpread: 0.022, recoil: 0.015, range: 120, headMul: 2.5, auto: true, noise: 30, sound: 'mp5' },
  recipe: { n: 1, cost: { [ITEM.GUNPARTS]: 4, [ITEM.SCRAP]: 5, [ITEM.TAPE]: 2 }, station: 'bench', schem: ITEM.SCHEM_RIFLE },
  salvage: { [ITEM.GUNPARTS]: 2, [ITEM.SCRAP]: 2 },
  feat: 'kill_rifle',
  hole: 1,
  shotSound: 'MP5',
  kick: [0.9, 0.04],
};
