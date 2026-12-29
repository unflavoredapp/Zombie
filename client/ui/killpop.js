// What a kill of ours says and pays (ui/match.js), in three pieces, each with a place of its own and one after the other: the kill itself under the
// crosshair - an emblem, the newest large and those before it along beside it, and what else there is to say of it; then the calling card of
// whoever it was; then, at the foot of the screen, one figure for all that came in (EVT.PAID), counting up, what its parts were, and how far it is
// to the next level.
import { el } from './dom.js';
import { killMark } from './killmark.js';
import { itemIcon } from './icons.js';
import { picArt, borderArt } from './avatars.js';
import { cardArt } from './callcards.js';
import { rankIcon } from './ranks.js';
import { PAID, WHY, pvpInfo } from '../../shared/pvp.js';

const MULTI = ['', '', 'Double kill', 'Triple kill', 'Quadra kill', 'Penta kill', 'Unstoppable']; // (within MULTI_S of each other: Game.ownKill)
const STAY = 2600; // ms after the last of it that it goes
const CARD_AT = 260, PAY_AT = 620; // ms after the kill that the card comes, and what it paid
const COUNT = 380; // ms the figure takes to its new sum

export class KillPop {
  constructor(parent) {
    this.root = el('div', 'kp', parent);
    const kill = el('div', 'kp-kill', this.root);
    this.big = el('div', 'kp-big', kill);
    this.marks = el('div', 'kp-marks', kill);
    this.medals = el('div', 'kp-medals', kill);
    // how many without falling: a bar of five, then five more over them
    this.run5 = el('div', 'kp-run', kill);
    this.pips = Array.from({ length: 5 }, () => el('i', '', this.run5));
    this.runN = el('b', '', this.run5, '');
    this.who = el('div', 'kp-who', this.root);
    const pay = el('div', 'kp-pay', this.root);
    this.sum = el('div', 'kp-sum', pay);
    this.n = el('b', '', this.sum, '');
    el('span', '', this.sum, 'XP');
    this.parts = el('div', 'kp-parts', pay);
    this.lv = el('div', 'kp-lv', pay);
    this.lvI = el('i', '', this.lv);
    this.lvF = el('u', '', el('div', '', this.lv));
    this.lvN = el('i', '', this.lv);
    this.clear();
  }
  set hidden(v) {
    if (this.root.hidden !== !!v) this.root.hidden = !!v;
  }
  clear() {
    this.root.classList.remove('on', 'paid', 'ran', 'card');
    clearTimeout(this.cardT);
    clearTimeout(this.payT);
    this.payT = 0;
    this.marks.textContent = this.who.textContent = this.medals.textContent = this.big.textContent = this.parts.textContent = '';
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
  // multi: which in a row it is; streak: how many since we last fell; gun: with what; m: how far off; foe: whoever it was, as the match has them
  // (level, pic, border); medals: what else there is to be said of it (game/hud.js medalsOf)
  kill(name, color, { head = false, multi = 1, streak = 1, kind = 'gun', gun = 0, m = 0, foe = null, medals = [] } = {}) {
    if (!this.root.classList.contains('on')) this.clear();
    this.up();
    if (multi <= 1) this.marks.textContent = '';
    const mark = el('i', '', this.marks);
    mark.innerHTML = killMark(head ? 'head' : kind, 1);
    while (this.marks.childElementCount > 6) this.marks.firstElementChild.remove();
    for (const o of this.marks.children) o.className = o === mark ? 'new' : '';
    this.killedT = performance.now();
    clearTimeout(this.cardT);
    this.cardT = setTimeout(() => this.card(name, color, foe, gun, m), this.root.classList.contains('card') ? 0 : CARD_AT);
    const how = head ? 'Headshot' : kind === 'blade' ? 'Up close' : kind === 'blast' ? 'Blown up' : '';
    if (how) medals = [how, ...medals];
    this.medals.textContent = '';
    for (const t of medals) {
      const e = el('span', '', this.medals, t);
      e.style.animationDelay = `${(this.medals.childElementCount - 1) * 70}ms`;
    }
    while (this.medals.childElementCount > 5) this.medals.firstElementChild.remove();
    this.root.classList.add('ran');
    const full = streak > 0 && streak % 5 === 0 ? 5 : streak % 5;
    this.pips.forEach((p, k) => (p.className = k < full ? (k === full - 1 ? 'on new' : 'on') : ''));
    this.run5.dataset.tier = Math.min(3, Math.floor((streak - 1) / 5));
    this.runN.textContent = `${streak} in this life`;
    const text = MULTI[Math.min(multi, MULTI.length - 1)] || (streak >= 5 && streak % 5 === 0 ? `${streak} in a row` : '');
    if (text) {
      this.big.textContent = text;
      this.big.className = `kp-big m${Math.max(2, Math.min(6, multi))}`;
      again(this.big, 'in');
    } else if (multi <= 1) this.big.textContent = '';
  }
  // whoever it was: their picture in its border, their card behind their name, their rank; what it was done with, and from how far
  card(name, color, foe, gun, m) {
    const w = this.who;
    w.textContent = '';
    w.style.setProperty('--team', color);
    el('i', 'kp-c-art', w).innerHTML = cardArt(foe?.card || 0);
    el('i', 'kp-c-pic', w).innerHTML = picArt(foe?.pic || 0) + borderArt(foe?.border || 0);
    const t = el('div', 'kp-c-t', w);
    el('b', '', t, name);
    const by = el('span', '', t);
    if (gun) el('i', '', by).innerHTML = itemIcon(gun);
    if (m > 1) el('em', '', by, `${m} m`);
    const r = el('div', 'kp-c-r', w);
    el('i', '', r).innerHTML = rankIcon(foe?.level || 1);
    el('b', '', r, String(foe?.level || 1));
    this.root.classList.add('card');
    again(w, 'in');
  }
  // n XP, for this (shared/pvp.js WHY)
  gain(n, why = WHY.KILL) {
    if (!this.root.classList.contains('on')) this.clear();
    this.up();
    // (after the kill and the card; what is not for a kill, at once)
    const wait = this.root.classList.contains('paid') ? 0 : PAY_AT - (performance.now() - (this.killedT ?? -1e4));
    if (!this.root.classList.contains('paid') && !this.payT) this.payT = setTimeout(() => this.pay(), Math.max(0, wait));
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
    if (this.root.classList.contains('paid')) this.pay();
  }
  pay() {
    this.payT = 0;
    this.root.classList.add('paid');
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
