import { BASE_ITEM as ITEM } from '../items.js';

// A long slide and seventeen in the grip: the pistol for somebody who means to use it
export default {
  key: 'G34',
  id: 135,
  def: { name: 'G34', cat: 'weapon', stack: 1, color: 0x26272a, desc: 'Long-slide 9mm. Seventeen rounds.' },
  stats: { slot: 1, damage: 28, rate: 0.13, mag: 17, reload: 1.4, ammo: 0, pellets: 1, spread: 0.01, moveSpread: 0.018, recoil: 0.015, range: 130, headMul: 3.0, auto: false, noise: 45, sound: 'pistol' },
  recipe: { n: 1, cost: { [ITEM.GUNPARTS]: 4, [ITEM.SCRAP]: 5, [ITEM.TAPE]: 2 }, station: 'bench' },
  salvage: { [ITEM.GUNPARTS]: 2, [ITEM.SCRAP]: 2 },
  feat: 'kill_pistol',
  hole: 0.75,
  shotSound: 'PISTOL',
};
