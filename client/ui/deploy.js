// The deploy screen of Conquest: what comes after the kill cam, and first of all on coming in. The battlefield from above, and on it what
// can be clicked to come back at - the base, each flag that is ours with nobody of theirs on it, anybody of ours who is up and not in a
// firefight (server/conquest.js heat) - and the loadout down the side (match.js kit). A click on a place is the way in: nobody is put
// down anywhere they did not choose.
import { el, button } from './dom.js';
import { MatchMap } from './matchmap.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { AT, LETTERS, FLAG_NAMES } from '../../shared/conquest.js';

const PAD = 14; // m round the battlefield

export class Deploy {
  // kit: the loadout's element (match.js), which is ours to hold while we are up. pick(at, id)
  constructor(parent, kit, pick) {
    this.pick = pick;
    this.kit = kit;
    this.root = el('div', 'dep', parent);
    this.root.hidden = true;
    const head = el('div', 'dep-head', this.root);
    el('b', '', head, 'Deploy');
    this.say = el('span', '', head, '');
    this.hint = el('em', '', head, '');
    const body = el('div', 'dep-body', this.root);
    this.field = el('div', 'dep-map', body);
    this.cv = el('canvas', '', this.field);
    this.pins = el('div', 'dep-pins', this.field);
    this.side = el('div', 'dep-kit', body);
    el('h3', '', this.side, 'Loadout');
    this.list = new Map(); // key -> the button
    this.chosen = null;
  }

  // the plan of the battlefield, once for each
  paint(world) {
    if (this.world === world) return;
    this.world = world;
    const [x0, z0, x1, z1] = world.front.area;
    const span = Math.max(x1 - x0, z1 - z0) + PAD * 2;
    this.box = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, span };
    const m = new MatchMap(span, Math.min(4, 1400 / span));
    m.bake(world, this.box.x, this.box.z, world.arena.level + 0.12);
    this.cv.width = m.cv.width;
    this.cv.height = m.cv.height;
    this.cv.getContext('2d').drawImage(m.cv, 0, 0);
  }

  // open: is it up. d: { world, side, front (Connection.front), mates: [{ id, name, x, y, z, hot, medic }], back: s till one may, again }
  update(open, d) {
    if (this.root.hidden === open) {
      this.root.hidden = !open;
      this.chosen = null;
      document.body.classList.toggle('deploying', open);
      if (open) this.side.append(this.kit);
    }
    if (!open) return;
    this.paint(d.world);
    const { flags, bases } = d.world.front;
    const seen = new Set();
    const pin = (key, cls, x, z, text, title, shut, go) => {
      seen.add(key);
      let b = this.list.get(key);
      if (!b) {
        b = button('dep-pin', this.pins);
        this.list.set(key, b);
        b.addEventListener('click', () => {
          if (b.disabled) return;
          this.chosen = key;
          b.go();
        });
      }
      b.go = go;
      const say = `dep-pin ${cls}${this.chosen === key ? ' on' : ''}`;
      if (b.className !== say) b.className = say;
      if (b.textContent !== text) b.textContent = text;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.disabled = shut;
      b.style.left = `${((x - this.box.x) / this.box.span + 0.5) * 100}%`;
      b.style.top = `${((z - this.box.z) / this.box.span + 0.5) * 100}%`;
    };
    const color = TEAMS[d.side].color;
    this.root.style.setProperty('--team', color);
    this.root.style.setProperty('--them', TEAMS[1 - d.side].color);
    const base = bases[d.side];
    pin('base', 'base', base.x, base.z, 'Base', 'Your base', false, () => this.pick(AT.BASE));
    flags.forEach((f, k) => {
      const now = d.front?.[k];
      const mine = now?.owner === d.side, hot = mine && now.held;
      pin(`f${k}`, `flag ${mine ? 'mine' : now?.owner === 1 - d.side ? 'theirs' : ''}${hot ? ' hot' : ''}`, f.x, f.z, LETTERS[k], `${FLAG_NAMES[k]}: ${hot ? 'under attack' : mine ? 'yours' : 'not yours'}`, !mine || hot, () => this.pick(k));
    });
    for (const m of d.mates) pin(`m${m.id}`, `mate${m.hot ? ' hot' : ''}`, m.x, m.z, '', `${m.name.replace(/ \[BOT\]$/, '')}${m.hot ? ': in a firefight' : ''}`, m.hot, () => this.pick(AT.MATE, m.id));
    for (const [key, b] of this.list) if (!seen.has(key)) {
      b.remove();
      this.list.delete(key);
      if (this.chosen === key) this.chosen = null;
    }
    const said = this.chosen ? (d.back > 0 ? `In ${d.back}` : 'Going in') : 'Click your base, a flag you hold, or a teammate who is not in a fight';
    if (this.say.textContent !== said) this.say.textContent = said;
    const hint = d.again ? 'R watch the kill cam again' : '';
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
  }
}
