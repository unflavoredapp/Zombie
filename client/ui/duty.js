// What is on the screen of a match about oneself: one panel, bottom left - the class and how one stands, the weapon in hand with its rounds, health,
// armour and breath - and down the right what one carries, which is only there while it is being changed: it slides in, what is picked steps out of
// the row, and it goes again. In place of the campaign's vitals and slots (hud/vitals.js, hud/weapons.js), off the same data (Hud.update).
import { WEAPONS, ITEM_DEFS } from '../../shared/defs.js';
import { el, svgEl, clamp } from './dom.js';
import { itemIcon } from './icons.js';
import { classOf } from './classes.js';
import './ux-duty.css';

const STAY = 1700; // ms the row stays after the last change
const N = 4;
const MAN = [
  // standing, crouched, lying
  '<svg viewBox="0 0 40 60"><circle cx="20" cy="8" r="5.4"/><path d="M12.500 16h15l2.600 15-3.800.9L25 24v11l3 22h-6L20 40l-2 17h-6l3-22V24l-1.300 7.900-3.800-.9z"/><path d="M8 25l24-7 1 3L9 28.500z" class="g"/></svg>',
  '<svg viewBox="0 0 40 60"><circle cx="22" cy="22" r="5.400"/><path d="M14 29h15l1 13-9 2 10 5-1 8h-6l.500-5L12 47l1-10z"/><path d="M8 38l24-6 1 3L9 41.500z" class="g"/></svg>',
  '<svg viewBox="0 0 40 60"><circle cx="8" cy="42" r="5"/><path d="M13 41l12 1 13 7-1 5-15-4-10-1z"/><path d="M1 49h15v3H1z" class="g"/></svg>',
];

export class Duty {
  constructor(parent) {
    const root = (this.root = el('div', 'duty', parent));
    const p = (this.panel = el('div', 'du-panel', root));
    const who = el('div', 'du-who', p);
    this.man = svgEl('i', 'du-man', who, MAN[0]);
    this.cls = el('b', '', who, '');
    const at = el('div', 'du-at', p);
    this.gun = el('span', 'du-gun', at, '');
    this.ammo = el('div', 'du-ammo', at);
    this.mag = el('b', '', this.ammo, '');
    this.res = el('span', '', this.ammo, '');
    const bar = (cls, name) => {
      const r = el('div', `du-row ${cls}`, at);
      el('em', '', r, name);
      const b = el('div', 'du-bar', r);
      return { r, f: el('i', '', b), n: el('span', '', r, '') };
    };
    this.hp = bar('hp', 'HP');
    this.ap = bar('ap', 'AP');
    this.sp = bar('sp', 'SP');
    this.list = el('div', 'du-list', root);
    this.rows = Array.from({ length: N }, (_, k) => {
      const r = el('div', 'du-item', this.list);
      el('span', '', r, `0${k + 1}`);
      return { r, i: el('i', '', r), n: el('b', '', r, ''), item: -1 };
    });
    this.c = {};
  }

  // the row in, for a moment
  show() {
    this.list.classList.add('up');
    clearTimeout(this.t);
    this.t = setTimeout(() => this.list.classList.remove('up'), STAY);
  }

  update(h) {
    const c = this.c, W = h.weapons || [], slot = h.slot | 0;
    const items = [W[0] | 0, W[1] | 0, W[2] | 0, h.throwItem || W[3] || 0];
    items.forEach((id, k) => {
      const q = this.rows[k], n = k === 3 ? h.throwCount | 0 : 0;
      if (q.item === id && q.count === n) return;
      (q.item = id), (q.count = n);
      q.r.classList.toggle('none', !id);
      q.i.innerHTML = id ? itemIcon(id) : '';
      q.n.textContent = id ? `${ITEM_DEFS[id]?.name || ''}${n > 1 ? ` ×${n}` : ''}` : '';
    });
    if (c.slot !== slot) {
      if (c.slot !== undefined && slot < N) this.show();
      c.slot = slot;
      this.rows.forEach((q, k) => q.r.classList.toggle('on', k === slot));
    }
    const id = slot === 3 ? items[3] : W[slot] | 0, w = WEAPONS[id];
    const cls = classOf(items[0], h.medic).name;
    if (c.cls !== cls) this.cls.textContent = c.cls = cls;
    const pose = h.prone ? 2 : h.crouch ? 1 : 0;
    if (c.pose !== pose) this.man.innerHTML = MAN[(c.pose = pose)];
    const name = id ? ITEM_DEFS[id]?.name || '' : 'Unarmed';
    if (c.name !== name) this.gun.textContent = c.name = name;
    const gun = w && !w.melee && slot < 3 && h.mag != null, three = (n) => String(Math.max(0, n)).padStart(3, '0');
    const mag = gun ? three(h.mag | 0) : slot === 3 ? three(h.throwCount | 0) : '- - -', res = gun ? `/ ${h.reserve == null || h.reserve < 0 ? '∞' : String(h.reserve | 0).padStart(2, '0')}` : '';
    if (c.mag !== mag) this.mag.textContent = c.mag = mag;
    if (c.res !== res) this.res.textContent = c.res = res;
    const full = h.magFull || w?.mag || 0, low = gun ? ((h.mag | 0) === 0 ? 2 : full > 2 && h.mag <= Math.ceil(full * 0.25) ? 1 : 0) : 0, rl = gun && h.reloading >= 0 ? Math.round(h.reloading * 100) : -1;
    if (c.low !== low || c.rl !== rl) {
      (c.low = low), (c.rl = rl);
      this.ammo.className = `du-ammo${low === 2 ? ' out' : low ? ' low' : ''}${rl >= 0 ? ' load' : ''}`;
      this.ammo.style.setProperty('--k', `${Math.max(0, rl)}%`);
    }
    const put = (q, key, v, max) => {
      const k = `${Math.ceil(Math.max(0, v))}|${max}`;
      if (c[key] === k) return;
      c[key] = k;
      const f = clamp(v / (max || 1), 0, 1);
      q.f.style.width = `${(f * 100).toFixed(1)}%`;
      q.n.textContent = String(Math.ceil(Math.max(0, v)));
      if (key === 'hp') q.r.classList.toggle('low', f < 0.35);
    };
    put(this.hp, 'hp', h.hp || 0, h.maxHp || 100);
    put(this.ap, 'ap', h.armor || 0, h.armorMax || 0);
    if (this.ap.r.hidden !== !(h.armorMax > 0)) this.ap.r.hidden = !(h.armorMax > 0);
    put(this.sp, 'sp', h.stamina || 0, 100);
    if (c.ex !== !!h.exhausted) this.sp.r.classList.toggle('low', (c.ex = !!h.exhausted));
  }
}
