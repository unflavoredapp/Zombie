import { BASE_ITEM as ITEM } from '../items.js';

// The AA-12: a shotgun that goes on firing. 300 rounds a minute, slow enough to let one off at a time, and hardly any kick for what it is
export default {
  key: 'AA12',
  id: 134,
  def: { name: 'AA-12', cat: 'weapon', stack: 1, color: 0x7d8084, desc: 'Full-auto 12 gauge. Eight shells, and they go fast.' },
  stats: { slot: 0, damage: 12, rate: 0.2, mag: 8, reload: 2.6, ammo: 1, pellets: 8, spread: 0.085, moveSpread: 0.018, recoil: 0.034, range: 36, headMul: 1.8, auto: true, noise: 80, sound: 'shotgun' },
  recipe: { n: 1, cost: { [ITEM.GUNPARTS]: 4, [ITEM.SCRAP]: 6, [ITEM.TAPE]: 2 }, station: 'bench', schem: ITEM.SCHEM_SHOTGUN },
  salvage: { [ITEM.GUNPARTS]: 2, [ITEM.SCRAP]: 3 },
  feat: 'kill_shotgun',
  hole: 0.55,
  shotSound: 'SHOTGUN',
  kick: [1.2, 0.13],
};
