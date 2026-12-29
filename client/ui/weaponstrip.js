// What one carries, in a row at the bottom right for as long as one is up: the guns, the knife, the grenades, and the three places past them as they were filled in
// the inventory (shared/pvp.js SLOTS) - an empty one is there to be seen, with its number. What is in hand is lit. (The wheel goes through what can be
// taken in hand, in this order: game/game/controls.js onWheel)
import { el } from './dom.js';
import { itemIcon } from './icons.js';

export class WeaponStrip {
  constructor(parent) {
    this.root = el('div', 'wstrip', parent);
    this.root.hidden = true;
    this.key = '';
  }
  // list: [{ item (0: empty), n (how many; -1: not counted), on, k: its number }]
  update(list) {
    const key = list.map((o) => `${o.item}x${o.n}${o.on ? '*' : ''}`).join();
    if (key === this.key) return;
    this.key = key;
    this.root.hidden = !list.length;
    this.root.textContent = '';
    for (const o of list) {
      const e = el('div', `${o.on ? 'on' : ''}${!o.item ? ' none' : o.n === 0 ? ' out' : ''}`, this.root);
      el('u', '', e, String(o.k));
      if (o.item) el('i', '', e).innerHTML = itemIcon(o.item);
      else el('span', '', e, 'Empty');
      if (o.n > 0) el('b', '', e, String(o.n));
    }
  }
}
