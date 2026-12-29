// What a kill of ours says, and what it pays, under the crosshair (ui/match.js): an emblem a kill, the newest large and the ones before it moved
// along beside it for as long as they make one run; who it was, and with what; and one figure for all that came in, counting up as each part of it
// is told (EVT.PAID), with what the parts were under it. Below that, how far it is to the next level, for as long as something comes in.
import { el } from './dom.js';
import { killMark } from './killmark.js';
import { itemIcon } from './icons.js';
import { rankIcon } from './ranks.js';
import { PAID, WHY, pvpInfo } from '../../shared/pvp.js';

const MULTI = ['', '', 'Double kill', 'Triple kill', 'Quadra kill', 'Penta kill', 'Unstoppable']; // (within MULTI_S of each other: Game.ownKill)
const STAY = 2600; // ms after the last of it that it goes
const COUNT = 380; // ms the figure takes to its new sum

export class KillPop {
  constructor(parent) {
    this.root = el('div', 'kp', parent);
    this.big = el('div', 'kp-big', this.root);
    this.marks = el('div', 'kp-marks', this.root);
    this.who = el('div', 'kp-who', this.root);
    this.sum = el('div', 'kp-sum', this.root);
    this.n = el('b', '', this.sum, '');
    el('span', '', this.sum, 'XP');
    this.parts = el('div', 'kp-parts', this.root);
    this.lv = el('div', 'kp-lv', this.root);
    this.lvI = el('i', '', this.lv);
    this.lvF = el('u', '', el('div', '', this.lv));
    this.lvN = el('i', '', this.lv);
    this.clear();
  }
  set hidden(v) {
    if (this.root.hidden !== !!v) this.root.hidden = !!v;
  }
  clear() {
    this.root.classList.remove('on', 'paid');
    this.marks.textContent = this.who.textContent = this.big.textContent = this.parts.textContent = '';
    this.big.className = 'kp-big';
    this.total = this.shown = 0;
    this.got = new Map();
  }
  // something has come in: up, and to stay a while yet
  up() {
    this.root.classList.add('on');
    clearTimeout(this.t);
    this.t = setTimeout(() => {
      this.root.classList.remove('on');
      this.t = setTimeout(() => this.clear(), 260);
    }, STAY);
  }
  // multi: which in a row it is; streak: how many since we last fell; gun: with what
  kill(name, color, { head = false, multi = 1, streak = 1, kind = 'gun', gun = 0 } = {}) {
    if (!this.root.classList.contains('on')) this.clear();
    this.up();
    if (multi <= 1) this.marks.textContent = '';
    const m = el('i', '', this.marks);
    m.innerHTML = killMark(head ? 'head' : kind, 1);
    while (this.marks.childElementCount > 6) this.marks.firstElementChild.remove();
    for (const o of this.marks.children) o.className = o === m ? 'new' : '';
    this.who.textContent = '';
    if (gun) el('i', '', this.who).innerHTML = itemIcon(gun);
    el('span', '', this.who, head ? 'Headshot' : kind === 'blade' ? 'Up close' : kind === 'blast' ? 'Blown up' : 'Killed');
    el('b', '', this.who, name.replace(/ \[BOT\]$/, '')).style.color = color;
    again(this.who, 'in');
    const text = MULTI[Math.min(multi, MULTI.length - 1)] || (streak >= 5 && streak % 5 === 0 ? `${streak} in a row` : '');
    if (text) {
      this.big.textContent = text;
      this.big.className = `kp-big m${Math.max(2, Math.min(6, multi))}`;
      again(this.big, 'in');
    } else if (multi <= 1) this.big.textContent = '';
  }
  // n XP, for this (shared/pvp.js WHY)
  gain(n, why = WHY.KILL) {
    if (!this.root.classList.contains('on')) this.clear();
    this.up();
    this.root.classList.add('paid');
    // (a headshot's is told whole: the kill and what the head adds to it are one part)
    const key = PAID[why] || 'XP', part = this.got.get(key) || { n: 0, k: 0, e: null };
    part.n += n;
    part.k++;
    if (!part.e) part.e = el('span', '', this.parts);
    part.e.textContent = `${key}${part.k > 1 ? ` x${part.k}` : ''} `;
    el('b', '', part.e, String(part.n));
    again(part.e, 'in');
    this.got.set(key, part);
    this.total += n;
    this.from = this.shown;
    this.t0 = performance.now();
    if (!this.run) this.run = requestAnimationFrame(() => this.count());
    again(this.n, 'in');
  }
  count() {
    const u = Math.min(1, (performance.now() - this.t0) / COUNT);
    this.shown = Math.round(this.from + (this.total - this.from) * (1 - (1 - u) ** 3));
    this.n.textContent = `+${this.shown}`;
    this.run = u < 1 && this.total ? requestAnimationFrame(() => this.count()) : 0;
  }
  // our XP altogether, and so the bar
  xp(all) {
    if (all === this.all) return;
    this.all = all;
    const { level, into, need } = pvpInfo(all);
    if (level !== this.level) {
      this.level = level;
      this.lvI.innerHTML = rankIcon(level, 0);
      this.lvN.innerHTML = need ? rankIcon(level + 1, 0) : '';
    }
    this.lvF.style.width = `${need ? Math.min(100, (into / need) * 100).toFixed(1) : 100}%`;
  }
}
// its animation from the start
function again(e, cls) {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}
