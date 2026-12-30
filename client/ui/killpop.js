// What a kill of ours says (ui/match.js), and nothing more than that: under the crosshair the scores of it, a line each, the newest on top - a kill large
// and in gold, what else it was in white - with the sum of them beside a skull and a stroke for each kill; and right under them the level one is at,
// filling up from where it stood by what came in. XP for anything else is a line there too.
import { el } from './dom.js';
import { glyph } from './icons.js';
import { rankIcon } from './ranks.js';
import { pvpInfo, dashesOf, PAID, WHY } from '../../shared/pvp.js';

const LINE = 4200; // ms a line stays, after which it goes by itself
const LINES = 6; // as many as there are at once
const BAR_AT = 380; // ms after the XP that the bar begins to fill
const COUNT = 320; // ms the sum takes to its new figure
const BIG_H = 30, H = 23; // (u: how tall a line is: ux-killpop.css)
const num = (v) => Math.round(v).toLocaleString('en-US');
const BIG = new Set([WHY.KILL, WHY.CONFIRM, WHY.KNOCK, WHY.BLOWN, WHY.CUT, WHY.WIN, WHY.MVP]);
const SAYS = { [WHY.KILL]: 'Enemy killed', [WHY.KNOCK]: 'Enemy down', [WHY.ASSIST]: 'Kill assist', [WHY.SPOT]: 'Enemy spotted' };
const ROW = ['', '', 'Double kill', 'Triple kill', 'Quad kill', 'Penta kill'];

export class KillPop {
  constructor(parent) {
    this.root = el('div', 'kp', parent);
    this.list = el('div', 'kp-lines', this.root);
    const sum = el('div', 'kp-sum', this.root);
    el('i', '', sum).innerHTML = glyph('skull');
    this.n = el('b', '', sum);
    this.tally = el('span', '', sum);
    const foot = el('div', 'kp-foot', this.root);
    const lv = (this.lv = el('div', 'kp-lv', foot));
    this.rank = el('i', '', lv); // (one's own, with its dashes)
    this.from = el('b', '', lv);
    const bar = el('div', '', lv);
    this.lit = el('u', 'new', bar);
    this.had = el('u', '', bar);
    this.to = el('b', '', lv);
    this.left = el('div', 'kp-left', foot);
    this.rows = []; // the newest first: { e, big, bare }
    this.multi = 1;
    this.clear();
  }
  set hidden(v) {
    if (this.root.hidden !== !!v) this.root.hidden = !!v;
  }
  clear() {
    for (const r of this.rows.splice(0)) clearTimeout(r.t), r.e.remove();
    this.root.classList.remove('on', 'paid');
    this.total = this.shown = this.kills = 0;
    this.n.textContent = '0';
    this.tally.textContent = '';
    this.low();
  }
  // the level under the lines, as many as there are of them
  low() {
    this.root.style.setProperty('--h', this.rows.reduce((h, r) => h + (r.big ? BIG_H : H), 0));
  }
  line(text, big) {
    clearTimeout(this.t);
    if (!this.root.classList.contains('on')) this.clear(); // (what was there before has gone)
    this.root.classList.add('on');
    const e = el('div', big ? 'big' : ''), r = { e, big };
    el('span', '', e, text);
    r.n = el('b', '', e);
    this.list.prepend(e);
    this.rows.unshift(r);
    while (this.rows.length > LINES) this.drop(this.rows[this.rows.length - 1], true);
    this.low();
    r.t = setTimeout(() => this.drop(r), LINE);
    return r;
  }
  // a line's time is up: it fades, and the last of them takes the rest with it
  drop(r, now = false) {
    clearTimeout(r.t);
    const k = this.rows.indexOf(r);
    if (k < 0) return;
    if (this.rows.length === 1) {
      this.root.classList.remove('on');
      this.t = setTimeout(() => this.clear(), 260);
      return;
    }
    this.rows.splice(k, 1);
    r.e.classList.add('off');
    setTimeout(() => r.e.remove(), now ? 0 : 200);
    this.low();
  }
  // multi: which in a row it is. What it pays comes right after (gain)
  kill(name, color, { multi = 1 } = {}) {
    this.multi = multi;
    this.bare = this.line(SAYS[WHY.KILL], true);
    this.kills++;
    this.tally.textContent = '';
    for (let i = 0; i < Math.min(5, this.kills); i++) el('i', '', this.tally);
    if (this.kills > 5) el('b', '', this.tally, `x${this.kills}`);
  }
  gain(n, why = 0) {
    let r;
    if (why === WHY.KILL && this.bare && this.rows.includes(this.bare)) r = this.bare; // (the line that is up already)
    else r = this.line(why === WHY.MULTI ? ROW[this.multi] || `Multi kill x${this.multi}` : SAYS[why] || PAID[why] || 'XP', BIG.has(why));
    if (why === WHY.KILL) this.bare = null;
    r.n.textContent = num(n);
    this.root.classList.add('paid');
    this.total += n;
    this.at0 = this.shown;
    this.t0 = performance.now();
    if (!this.run) this.run = requestAnimationFrame(() => this.count());
  }
  count() {
    const u = Math.min(1, (performance.now() - this.t0) / COUNT);
    this.shown = Math.round(this.at0 + (this.total - this.at0) * (1 - (1 - u) ** 3));
    this.n.textContent = num(this.shown);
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
