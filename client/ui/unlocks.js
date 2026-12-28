// What a rank, an achievement or a gun's own kills open, as it is shown to be picked from (the loadout, the profile's card): the colours of
// a camo, our PvP XP, one thing to pick with its lock on it, and the card that comes up over it - what it takes, how far along that is, and
// what it gives.
import { el, svgEl, button } from './dom.js';
import { glyph } from './icons.js';
import { SKINS } from '../../shared/defs/mods.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { ACH_BY_ID, achProgress } from '../../shared/achievements.js';
import { opener, pvpInfo } from '../../shared/pvp.js';
import { lastProgress } from '../net/progress.js';
import { achievementsView } from '../net/achievements.js';
import { opensOf } from './books.js';
import { num } from './format.js';
import './ux-unlocks.css';

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
export const camoSwatch = (c) => (c.item ? hex(SKINS[c.item].color) : `linear-gradient(135deg, ${TEAMS[0].color} 50%, ${TEAMS[1].color} 50%)`);
export const pvpXp = () => lastProgress()?.pvp?.xp || 0;

// What it takes: { text, have, goal, reward, xp }. by: the achievement that opens it, or none: then a level does
export function takes(name, { by, level, price }, mine) {
  if (price) return { text: `In the shop for ${num(price)} Dinar, from level ${level}.`, short: mine < level ? `Level ${level}` : 'In the shop', have: Math.min(level, mine), goal: level, reward: name };
  const a = by && ACH_BY_ID.get(by);
  if (a) return { text: a.desc, short: a.group === 'guns' ? `${a.goal} kills` : a.name, ...(achProgress(a, achievementsView().stats) || {}), reward: opensOf(a) || name, xp: a.xp };
  return { text: `Reach level ${level}.`, short: `Level ${level}`, have: Math.min(level, mine), goal: level, reward: name };
}
// ...of an entry of a list of shared/pvp.js (gun: the one it is to go on)
export const takesFor = (o, xp, gun = 0, name = o.name) => takes(name, { by: opener(o, gun), level: o.level, price: o.price }, pvpInfo(xp).level);

// one of them: { b, ico, t, need }
export function choice(cls, parent, name, sub, pick) {
  const b = button(`pick ${cls}`, parent);
  const ico = el('i', 'pick-ico', b);
  const t = el('span', 'pick-t', b);
  el('b', '', t, name);
  if (sub) el('span', '', t, sub);
  const lock = el('em', 'pick-lock', b);
  svgEl('i', '', lock, glyph('lock'));
  const need = el('span', '', lock, '');
  b.addEventListener('click', pick);
  return { b, ico, t, need };
}
export function mark(c, on, open, short = '') {
  c.b.classList.toggle('on', on);
  c.b.classList.toggle('shut', !open);
  c.b.setAttribute('aria-pressed', String(on));
  c.need.textContent = open ? '' : short;
}

// The card over whatever the pointer (or the keyboard) is on. says(): { title, note, open, need (takes), pic (html) }, or null for none
let card = null;
export function tip(b, says) {
  const show = () => {
    const s = says();
    if (!s) return hide();
    card ||= el('div', 'pick-tip');
    (b.closest('.stn-ui') || document.body).append(card);
    card.textContent = '';
    card.classList.toggle('open', s.open);
    const h = el('div', 'pick-tip-h', card);
    if (!s.open) svgEl('i', '', h, glyph('lock'));
    el('b', '', h, s.title);
    el('span', '', h, s.open ? 'Unlocked' : 'Locked');
    if (s.note) el('p', '', card, s.note);
    if (!s.open && s.need) {
      const { text, have, goal, reward, xp } = s.need;
      el('em', '', card, 'What you need');
      el('p', '', card, text);
      if (goal) {
        const r = el('div', 'pick-tip-r', card);
        el('i', '', el('div', 'pick-tip-bar', r)).style.width = `${(100 * have) / goal}%`;
        el('b', '', r, `${num(have)} / ${num(goal)}`);
      }
      el('em', '', card, 'Reward');
      const w = el('div', 'pick-tip-w', card);
      if (s.pic) svgEl('i', '', w, s.pic);
      el('b', '', w, reward);
      if (xp) el('span', '', w, `+${num(xp)} XP`);
    }
    // (over it when it stands low on the screen, or else beside it to whichever side there is room; all of it on the screen)
    const a = b.getBoundingClientRect(), c = card.getBoundingClientRect();
    const over = a.top > innerHeight * 0.55 && a.top - c.height - 10 > 8;
    const x = over ? a.left + a.width / 2 - c.width / 2 : a.left - c.width - 12 > 8 ? a.left - c.width - 12 : a.right + 12;
    card.style.left = `${Math.max(8, Math.min(innerWidth - c.width - 8, x))}px`;
    card.style.top = `${Math.max(8, Math.min(innerHeight - c.height - 8, over ? a.top - c.height - 10 : a.top + a.height / 2 - c.height / 2))}px`;
  };
  const hide = () => card?.remove();
  b.addEventListener('pointerenter', show);
  b.addEventListener('focus', () => b.matches(':focus-visible') && show());
  b.addEventListener('click', () => b.matches(':hover') && show());
  for (const n of ['pointerleave', 'blur']) b.addEventListener(n, hide);
}
export const dropTip = () => card?.remove();
