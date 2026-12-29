// What a kill of ours says (ui/match.js), and nothing more than that: over the crosshair the skull, with a pair of blades and the count on it for each more
// in a row, and in large what it paid (EVT.PAID); at the foot of the screen whom, on their card, and under it the level one is at, filling up from where it
// stood. XP that comes in for anything else is the figure and the bar.
import { el } from './dom.js';
import { killMark } from './killmark.js';
import { cardArt } from './callcards.js';
import { picArt, borderArt } from './avatars.js';
import { rankIcon } from './ranks.js';
import { pvpInfo, dashesOf } from '../../shared/pvp.js';

const STAY = 2600; // ms after the last of it that it goes
const BAR_AT = 380; // ms after the XP that the bar begins to fill
const COUNT = 320; // ms the figure takes to its new sum
const num = (v) => Math.round(v).toLocaleString('en-US');

export class KillPop {
  constructor(parent) {
    this.root = el('div', 'kp', parent);
    const top = el('div', 'kp-top', this.root), foot = el('div', 'kp-foot', this.root);
    this.mark = el('div', 'kp-mark', top);
    this.n = el('div', 'kp-xp', top);
    this.you = el('div', 'kp-you', foot, 'You killed');
    this.card = el('div', 'kp-card', foot);
    const lv = (this.lv = el('div', 'kp-lv', foot));
    this.rank = el('i', '', lv); // (one's own, with its dashes)
    this.from = el('b', '', lv);
    const bar = el('div', '', lv);
    this.lit = el('u', 'new', bar);
    this.had = el('u', '', bar);
    this.to = el('b', '', lv);
    this.left = el('div', 'kp-left', foot);
    this.clear();
  }
  set hidden(v) {
    if (this.root.hidden !== !!v) this.root.hidden = !!v;
  }
  clear() {
    this.root.classList.remove('on', 'paid', 'killed');
    this.mark.textContent = '';
    this.total = this.shown = 0;
  }
  // something has come in: up, and to stay a while yet
  up() {
    if (!this.root.classList.contains('on')) this.clear(); // (what was there before has gone)
    this.root.classList.add('on');
    clearTimeout(this.t);
    this.t = setTimeout(() => {
      this.root.classList.remove('on');
      this.t = setTimeout(() => this.clear(), 240);
    }, STAY);
  }
  // multi: which in a row it is; kind: how (killmark.js); foe: whoever it was, as the match has them (level, card, pic, border)
  kill(name, color, { head = false, multi = 1, kind = 'gun', foe = null } = {}) {
    this.up();
    // (what is counted up is this kill's)
    this.total = this.shown = 0;
    this.root.classList.remove('paid');
    this.mark.innerHTML = killMark(head ? 'head' : kind, multi);
    again(this.mark, 'in');
    const c = this.card;
    c.textContent = '';
    el('i', 'kp-pic', c).innerHTML = picArt(foe?.pic || 0) + borderArt(foe?.border || 0);
    const m = el('div', '', c);
    el('i', '', m).innerHTML = cardArt(foe?.card || 0);
    el('b', '', m, name).style.color = color;
    const r = el('span', '', c);
    el('i', '', r).innerHTML = rankIcon(foe?.level || 1, foe?.dashes || 0);
    el('b', '', r, String(foe?.level || 1));
    this.root.classList.add('killed');
    again(c, 'in');
  }
  gain(n) {
    this.up();
    this.root.classList.add('paid');
    this.total += n;
    this.at0 = this.shown;
    this.t0 = performance.now();
    if (!this.run) this.run = requestAnimationFrame(() => this.count());
    again(this.n, 'in');
  }
  count() {
    const u = Math.min(1, (performance.now() - this.t0) / COUNT);
    this.shown = Math.round(this.at0 + (this.total - this.at0) * (1 - (1 - u) ** 3));
    this.n.textContent = `+${num(this.shown)}`;
    this.run = u < 1 && this.total ? requestAnimationFrame(() => this.count()) : 0;
  }
  // our XP altogether: the bar stands where it did, and then goes up to it
  xp(all) {
    if (all === this.all) return;
    const was = this.all;
    this.all = all;
    clearTimeout(this.barT);
    if (was === undefined || all < was) return this.bar(all, all);
    this.bar(was, was);
    this.barT = setTimeout(() => this.bar(was, all), BAR_AT);
  }
  bar(was, all) {
    const { level, into, need } = pvpInfo(all), old = pvpInfo(was), w = (v) => `${need ? Math.max(0, Math.min(100, (v / need) * 100)).toFixed(2) : 100}%`;
    this.rank.innerHTML = rankIcon(level, dashesOf(all));
    this.from.textContent = `Level ${level}`;
    this.to.textContent = need ? String(level + 1) : '';
    this.had.style.width = w(old.level === level ? old.into : 0);
    this.lit.style.width = w(into);
    this.left.textContent = need ? `${num(into)} / ${num(need)}` : '';
    if (old.level < level) again(this.lv, 'up');
  }
}
// its animation from the start
function again(e, cls) {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}
