import { BASE_ITEM as ITEM } from '../items.js';

// An AK with the kick taken out of it, and a sight one can see through
export default {
  key: 'SAK21',
  id: 137,
  def: { name: 'SAK-21', cat: 'weapon', stack: 1, color: 0x7a6040, desc: 'Modern 7.62 rifle with a holographic sight.' },
  stats: { slot: 0, damage: 34, rate: 0.097, mag: 30, reload: 2.2, ammo: 2, pellets: 1, spread: 0.0145, moveSpread: 0.033, recoil: 0.0185, range: 165, headMul: 2.6, auto: true, sound: 'ak47' },
  recipe: { n: 1, cost: { [ITEM.GUNPARTS]: 4, [ITEM.SCRAP]: 5, [ITEM.TAPE]: 2 }, station: 'bench', schem: ITEM.SCHEM_RIFLE },
  salvage: { [ITEM.GUNPARTS]: 2, [ITEM.SCRAP]: 2 },
  feat: 'kill_rifle',
  hole: 1,
  shotSound: 'AK47',
};
