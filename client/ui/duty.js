// What is on the screen of a match about oneself: one panel, bottom left - the class and how one stands, the weapon in hand with its rounds, health
// and armour - and down the right what one carries, which is only there while it is being changed: it slides in, what is picked steps out of
// the row, and it goes again. In place of the campaign's vitals and slots (hud/vitals.js, hud/weapons.js), off the same data (Hud.update).
import { WEAPONS, ITEM } from '../../shared/defs.js';
import { el, svgEl, clamp } from './dom.js';
import { itemIcon } from './icons.js';
import { roundIcon } from './roundicon.js';
import { classOf } from './classes.js';
import standPic from './art/man-stand.png';
import crouchPic from './art/man-crouch.png';
import pronePic from './art/man-prone.png';
import './ux-duty.css';

const STAY = 1700; // ms the row stays after the last change
const N = 8; // the gun, the sidearm, the knife, the grenades, the medic's own, and the three places filled in the inventory (shared/pvp.js SLOTS)
// the soldier as he is, standing, down on a knee, lying (made from the model itself: scripts/bake-art.mjs)
const MAN = [standPic, crouchPic, pronePic].map((src) => `<img src="${src}" alt="" draggable="false">`);

export class Duty {
  constructor(parent) {
    const root = (this.root = el('div', 'duty', parent));
    const p = (this.panel = el('div', 'du-panel', root));
    const who = el('div', 'du-who', p);
    this.man = svgEl('i', 'du-man', who, MAN[0]);
    this.cls = el('b', '', who, '');
    const at = el('div', 'du-at', p);
    this.ammo = el('div', 'du-ammo', at);
    this.mag = el('b', '', this.ammo, '');
    this.res = el('span', '', this.ammo, '');
    const bar = (cls, name) => {
      const r = el('div', `du-row ${cls}`, at);
      el('em', '', r, name);
      return { r, f: el('i', '', el('div', 'du-bar', r)) };
    };
    this.hp = bar('hp', 'HP');
    this.ar = el('i', 'du-ar', this.hp.r.querySelector('.du-bar')); // (the plate, over the health it covers)
    this.sp = bar('sp', 'SP'); // (breath: what sprinting takes)
    this.tiles = el('div', 'du-tiles', root); // (what one has on oneself: the rounds, a medic's kit)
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
    // (what is where: game/controls.js places)
    const all = h.places || items.map((item, k) => ({ item, n: k === 3 ? h.throwCount | 0 : -1, on: k === slot }));
    all.forEach(({ item: id, n }, k) => {
      const q = this.rows[k];
      if (q.item === id && q.count === n) return;
      (q.item = id), (q.count = n);
      q.r.classList.toggle('none', !id);
      q.r.classList.toggle('out', !!id && n === 0);
      q.i.innerHTML = id ? itemIcon(id) : '';
      q.n.textContent = id && n > 1 ? `+${n}` : '';
    });
    const at = all.findIndex((o) => o.on);
    if (c.at !== at) {
      if (c.at !== undefined && at >= 0) this.show();
      c.at = at;
      this.rows.forEach((q, k) => q.r.classList.toggle('on', k === at));
    }
    const id = slot === 3 ? items[3] : W[slot] | 0, w = WEAPONS[id];
    const cls = classOf(h.places?.[0]?.item || items[0], h.medic).name;
    if (c.cls !== cls) this.cls.textContent = c.cls = cls;
    const shots = all.filter((o) => o.item === ITEM.HP_SHOT || o.item === ITEM.SP_SHOT);
    const kit = `${h.round | 0}|${shots.map((o) => `${o.item}:${o.n}`)}`;
    if (c.kit !== kit) {
      c.kit = kit;
      this.tiles.innerHTML = `${shots.map((o) => `<i class="${o.item === ITEM.HP_SHOT ? 'hp' : 'sp'}${o.n > 0 ? '' : ' out'}">${itemIcon(o.item)}<b>${o.n}</b></i>`).join('')}<i>${roundIcon(h.round | 0)}</i>`;
    }
    const pose = h.prone ? 2 : h.crouch ? 1 : 0;
    if (c.pose !== pose) this.man.innerHTML = MAN[(c.pose = pose)];
    const gun = w && !w.melee && slot < 3 && h.mag != null, three = (n) => String(Math.max(0, n)).padStart(3, '0');
    const inj = shots.find((o) => o.on);
    const mag = inj ? three(inj.n) : gun ? three(h.mag | 0) : slot === 3 ? three(h.throwCount | 0) : '- - -', res = gun && !inj ? `/ ${h.reserve == null || h.reserve < 0 ? '∞' : String(h.reserve | 0).padStart(2, '0')}` : '';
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
      if (key === 'hp') q.r.classList.toggle('low', f < 0.35);
    };
    put(this.hp, 'hp', h.hp || 0, h.maxHp || 100);
    put(this.sp, 'sp', h.stamina || 0, 100);
    const ar = h.armorMax > 0 ? Math.round((clamp(h.armor / h.armorMax, 0, 1)) * 100) : 0;
    if (c.ar !== ar) this.ar.style.width = `${(c.ar = ar)}%`;
  }
}
