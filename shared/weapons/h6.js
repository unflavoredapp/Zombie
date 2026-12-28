import { BASE_ITEM as ITEM } from '../items.js';

// A light rifle for a long way off: two to the body, one to the head, and quicker on the bolt than the hunting rifle
export default {
  key: 'H6',
  id: 138,
  def: { name: 'Hera H6', cat: 'weapon', stack: 1, color: 0x3a4236, desc: 'Bolt-action precision rifle with a scope.' },
  stats: { slot: 0, damage: 95, rate: 0.72, mag: 8, reload: 2.6, ammo: 3, pellets: 1, spread: 0.0018, hipSpread: 0.05, moveSpread: 0.03, recoil: 0.06, range: 220, headMul: 3.0, auto: false, noise: 95, pierce: 2, sound: 'rifle' },
  recipe: { n: 1, cost: { [ITEM.GUNPARTS]: 4, [ITEM.SCRAP]: 5, [ITEM.TAPE]: 2 }, station: 'bench', schem: ITEM.SCHEM_RIFLE },
  salvage: { [ITEM.GUNPARTS]: 2, [ITEM.SCRAP]: 2 },
  feat: 'kill_rifle',
  hole: 1.1,
  shotSound: 'RIFLE',
  kick: [1.15, 0.26],
};
