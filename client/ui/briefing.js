// The card a run in the cave (map 4) opens on: how big it is, why so many come along, and why most do not come back - with
// what to do about it. Shown once a run, over the middle of the screen; gone when we have walked a few steps past reading
// it, on [Esc], or by itself. It takes no key and stops nothing.
import { el, svgEl } from './dom.js';
import { glyph } from './icons.js';
import { TIERS, PACK_TOTAL } from '../../shared/defs.js';
import './ux-briefing.css';

const STAY = 45; // s
const READ = 6; // s it stays whatever we do
const WALK = 14; // m walked from where it came up, and it has been read

export class Briefing {
  constructor(parent) {
    this.root = el('div', 'brief', parent);
    this.root.hidden = true;
    this.t = 0;
    this.at = null;
    const h = el('div', 'brief-head', this.root);
    el('div', 'brief-tag', h, 'Mammoth Cave · Kentucky');
    el('div', 'brief-title', h, 'You will probably die down here');
    el('div', 'brief-sub', h, 'The roof fell in behind you. 5.8 km of dark ahead, and the way out has to be blasted open.');
    const cols = el('div', 'brief-cols', this.root);
    const col = (ico, title, text) => {
      const c = el('div', 'brief-col', cols);
      svgEl('i', 'brief-ico', c, glyph(ico));
      el('div', 'brief-ct', c, title);
      return el('div', 'brief-cx', c, text);
    };
    this.why = col('people', 'Why so many of you', '');
    col('skull', 'Why you will die', 'You start with one gun and a few magazines. Each night brings a horde sized to your whole party, and what lives here hunts by day too. An empty gun down here is the end.');
    col('search', 'What keeps you alive', 'Search everything. Ammo crates first, then armour, then a bigger pack to haul it all. The best gear is behind the ropes, the crawls and the water.');
    const p = el('div', 'brief-packs', this.root);
    el('span', 'brief-pl', p, 'Backpack slots');
    Object.values(PACK_TOTAL).forEach((n, i) => {
      const c = el('span', 'brief-pack', p);
      c.style.setProperty('--tier', TIERS[i].color);
      el('b', '', c, String(n));
      el('i', '', c, TIERS[i].name);
    });
    el('div', 'brief-foot', this.root, 'Start with the gun crates around you. This closes when you walk on.');
  }

  show(bots) {
    this.tell(bots);
    this.t = 0;
    this.at = null;
    this.root.hidden = false;
    this.root.classList.remove('out');
    document.body.classList.add('briefed'); // (the finds' and the feats' toasts wait: ux-briefing.css)
  }

  // (they come in a moment after we do: told again as the list of who is here does)
  tell(bots) {
    if (bots === this.bots) return;
    this.bots = bots;
    this.why.textContent = bots
      ? `The cave is too big for one group. Your ${bots} bots hold rooms, clear passages and follow you down the ropes while you search. The horde grows with the party, so every one you lose costs you.`
      : 'You came alone. The cave is built for a big party: bring friends, or pick 12 bots next time.';
  }

  hide() {
    if (this.root.hidden || this.root.classList.contains('out')) return;
    this.root.classList.add('out');
    document.body.classList.remove('briefed');
    setTimeout(() => (this.root.hidden = true), 450);
  }

  get visible() {
    return !this.root.hidden;
  }

  update(dt, x, z) {
    if (this.root.hidden) return;
    this.t += dt;
    if (!this.at) this.at = [x, z];
    if (this.t > STAY || (this.t > READ && Math.hypot(x - this.at[0], z - this.at[1]) > WALK)) this.hide();
  }
}
