// The lobby's Profile page: who you are and your rank down the left side, and on the right what you have done in the matches
// you played to the end (POST /api/pvp/me: server/publicstats.js profile), in five tabs:
//   Player Card      the picture, its border and the calling card the others see, to pick from
//   Battle Info      three dials (kills a death, matches won, kills to the head), yours against the average of your rank; kills a match, by gun
//   Weapon Record    every gun you have used
//   Weapon Rank      the same guns, by their kills
//   Personal Record  the best you have done in one match
import { el, button } from './dom.js';
import { itemIcon } from './icons.js';
import { rankIcon } from './ranks.js';
import { num, duration } from './format.js';
import { ITEM } from '../../shared/defs.js';
import { PICS, BORDERS, CARDS, isOpen, RANKS, PVP_CAP, pvpInfo, rankOf, rankName, dashesOf, nextOpen, opensAt } from '../../shared/pvp.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { lastProgress, onProgress } from '../net/progress.js';
import { onAchievements } from '../net/achievements.js';
import { kitAt, setKit, onKit, challenges } from '../net/pvpkit.js';
import { cardArt } from './callcards.js';
import { picArt, borderArt } from './avatars.js';
import { playerCard } from './playercard.js';
import { choice, mark, tip, takesFor, pvpXp } from './unlocks.js';
import { fetchRecord } from '../net/pvprecord.js';

const TABS = [['card', 'Player Card'], ['info', 'Battle Info'], ['guns', 'Weapon Record'], ['ranked', 'Weapon Rank'], ['best', 'Personal Record'], ['ranks', 'Ranks']];
const LINES = ['#ffcb2e', '#5fb4ff', '#ff7a4d']; // (the three guns of the graph)
const iconOf = (key) => itemIcon(ITEM[key.toUpperCase()] ?? ITEM.GRENADE);
const pct = (a, b) => (b ? (100 * a) / b : 0);
const n1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const table = (parent, heads, rows) => {
  const t = el('div', 'pp-table', parent);
  t.style.setProperty('--n', heads.length - 1);
  for (const [k, r] of [heads, ...rows].entries()) {
    const line = el('div', k ? 'pp-tr' : 'pp-tr pp-th', t);
    r.forEach((c, i) => {
      const cell = el('span', i ? 'pp-n' : 'pp-g', line);
      if (c?.icon) el('i', 'pp-ico', cell).innerHTML = c.icon;
      el('b', '', cell, c?.text ?? c);
    });
  }
};

// a dial: the outer ring is yours, the inner the average of your rank; most: a full ring
function dial(parent, value, avg, most, text, name) {
  const ring = (r, v, cls) => {
    const len = 2 * Math.PI * r, on = len * Math.max(0, Math.min(1, v / most));
    return `<circle class="${cls} rest" cx="60" cy="60" r="${r}"/>` + (on > 0.5 ? `<circle class="${cls}" cx="60" cy="60" r="${r}" stroke-dasharray="${on.toFixed(1)} ${len.toFixed(1)}" transform="rotate(-90 60 60)"/>` : '');
  };
  const d = el('div', 'pp-dial', parent);
  const g = el('div', 'pp-ring', d);
  g.innerHTML = `<svg viewBox="0 0 120 120" aria-hidden="true">${ring(54, value, 'me')}${ring(45, avg ?? 0, 'avg')}</svg>`;
  const t = el('div', 'pp-ring-t', g);
  el('b', '', t, text(value));
  el('span', '', t, name);
  el('em', '', d, avg === undefined || avg === null ? 'No average yet' : `Rank average ${text(avg)}`);
  return el('div', 'pp-facts', d);
}
const fact = (parent, k, v) => {
  const f = el('p', '', parent);
  el('span', '', f, k);
  el('b', '', f, v);
};

// kills a match over the last matches, a line for each of the three guns used most
function graph(parent, recent, guns) {
  const W = 560, H = 170, L = 26, B = 22, n = recent.length;
  const top = Math.max(4, ...recent.flatMap((m) => guns.map((g) => m.by[g.key] || 0)));
  const step = Math.ceil(top / 4), max = step * 4;
  const x = (i) => L + ((W - L - 12) * (n > 1 ? i / (n - 1) : 0.5)), y = (v) => H - B - ((H - B - 8) * v) / max;
  let s = '';
  for (let k = 0; k <= 4; k++) s += `<path class="grid" d="M${L} ${y(k * step)}H${W}"/><text x="${L - 6}" y="${y(k * step) + 3.5}" text-anchor="end">${k * step}</text>`;
  recent.forEach((m, i) => {
    const d = new Date(m.at), day = `${d.getMonth() + 1}/${d.getDate()}`;
    if (!i || new Date(recent[i - 1].at).toDateString() !== d.toDateString()) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${day}</text>`;
  });
  guns.forEach((g, k) => {
    const p = recent.map((m, i) => [x(i), y(m.by[g.key] || 0)]);
    s += `<path d="M${p.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="${LINES[k]}" stroke-width="2.4" stroke-linejoin="round"/>` + p.map((q, i) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3.2" fill="${LINES[k]}"><title>${recent[i].by[g.key] || 0} kills · ${recent[i].mode}</title></circle>`).join('');
  });
  el('div', 'pp-graph', parent).innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kills a match, by gun">${s}</svg>`;
}

export class ProfilePage {
  constructor(ui, parent) {
    this.ui = ui;
    this.data = null;
    this.err = '';
    this.tab = 'card';
    this.root = el('div', 'lby-page profile', parent);
    const left = el('aside', 'pp-left', this.root);
    this.view = el('div', 'pp-view', left);
    this.nameEl = el('b', 'pp-name', left, '');
    const plate = el('div', 'pp-plate', left);
    this.badge = el('i', 'pp-badge', plate);
    const t = el('div', 'pp-rank', plate);
    this.rank = el('b', '', t, '');
    this.level = el('span', '', t, '');
    this.bar = el('i', '', el('div', 'pp-bar', t));
    this.xp = el('span', '', t, '');
    this.next = el('p', 'pp-next', left, '');
    this.facts = el('div', 'pp-facts', left);
    this.side = el('div', 'pp-side', left); // (the account's line: splash.js)
    const right = el('section', 'pp-right', this.root);
    const tabs = el('div', 'pp-tabs', right);
    this.tabs = TABS.map(([id, text]) => {
      const b = button('pp-tab', tabs, text);
      b.addEventListener('click', () => {
        this.tab = id;
        this.render();
      });
      return [id, b];
    });
    this.body = el('div', 'pp-body', right);
    this.makeCard();
    for (const on of [onProgress, onAchievements, onKit]) on(() => this.root.offsetParent && this.tab === 'card' && this.syncCard());
  }

  async show() {
    this.sync();
    this.render();
    try {
      this.data = await fetchRecord();
      this.err = this.data.enabled ? '' : 'This server keeps no match records.';
    } catch (err) {
      this.err = err.message || 'Could not load your record.';
    }
    this.render();
  }

  // the name and the rank
  sync() {
    const xp = lastProgress()?.pvp?.xp || 0, at = pvpInfo(xp);
    this.badge.innerHTML = rankIcon(at.level, dashesOf(xp));
    this.rank.textContent = rankName(at.level);
    this.level.textContent = `Level ${at.level} of ${PVP_CAP}`;
    this.bar.style.width = `${Math.round(at.frac * 100)}%`;
    this.xp.textContent = at.need ? `${num(at.into)} / ${num(at.need)} XP to ${rankName(at.level + 1)}` : 'The highest rank there is';
    const n = nextOpen(at.level);
    this.next.textContent = n ? `From level ${n} in the shop: ${opensAt(n).join(', ')}` : '';
  }
  // all of the ranks there are, ours lit
  ranks() {
    const now = pvpInfo(lastProgress()?.pvp?.xp || 0).level;
    el('div', 'pp-h', this.body, `All ${PVP_CAP} ranks`);
    const wall = el('div', 'pp-wall', this.body);
    for (let l = 1; l <= PVP_CAP; l++) {
      const r = el('i', l === now ? 'on' : l < now ? 'got' : '', wall);
      r.innerHTML = rankIcon(l);
      r.title = `${l}: ${rankName(l)}`;
    }
  }

  render() {
    for (const [id, b] of this.tabs) {
      b.classList.toggle('on', id === this.tab);
      b.setAttribute('aria-pressed', String(id === this.tab));
    }
    const d = this.data, t = d?.total;
    this.nameEl.textContent = document.querySelector('.sp-as-name')?.value || '';
    this.facts.innerHTML = '';
    this.body.textContent = '';
    if (this.tab === 'card') {
      this.body.append(this.cardBox);
      this.syncCard();
    }
    if (this.tab === 'ranks') this.ranks();
    if (!t && this.tab !== 'card' && this.tab !== 'ranks') return void el('p', 'pp-none', this.body, this.err || 'Loading your record…');
    if (!t) return;
    fact(this.facts, 'Matches', num(t.matches));
    fact(this.facts, 'Time played', duration(t.seconds));
    fact(this.facts, 'MVP', num(t.mvps));
    fact(this.facts, 'Teammates revived', num(t.revives));
    fact(this.facts, 'Bombs armed or cut', num(t.flags));
    if (this.tab === 'card' || this.tab === 'ranks') return;
    if (!t.matches) return void el('p', 'pp-none', this.body, 'Play a match to its end and your record starts here.');
    this[this.tab](d, t);
  }

  // the card as the others see it when we have put them down, and what there is to put on it
  makeCard() {
    const box = (this.cardBox = el('div', 'pp-card'));
    this.own = el('div', 'match-kc-card', el('div', 'pp-own', box));
    const nav = el('nav', 'pp-kinds', box);
    const pick = (key) => this.rows.forEach((r) => ((r.grid.hidden = r.key !== key), r.b.classList.toggle('on', r.key === key)));
    this.rows = [['pic', 'Avatar', PICS, picArt], ['border', 'Border', BORDERS, borderArt], ['card', 'Calling card', CARDS, cardArt]].map(([key, title, list, art]) => {
      const b = button('', nav, title), grid = el('div', `pp-picks ${key}`, box);
      b.addEventListener('click', () => pick(key));
      return { key, list, b, grid, cs: list.map((o, k) => {
        const c = choice('pp-pick', grid, o.name, '', () => isOpen(o, pvpInfo(pvpXp()).level, challenges()) && setKit({ [key]: k }));
        c.ico.innerHTML = art(k);
        tip(c.b, () => {
          const open = isOpen(o, pvpInfo(pvpXp()).level, challenges());
          return open ? null : { title: o.name, open, need: takesFor(o, pvpXp(), 0, `${o.name} ${title.toLowerCase()}`) };
        });
        return c;
      }) };
    });
    pick('pic');
  }
  syncCard() {
    const xp = pvpXp(), { level } = pvpInfo(xp), mine = kitAt(xp);
    playerCard(this.own, { name: document.querySelector('.sp-as-name')?.value || 'You', color: TEAMS[0].color, level, card: mine.card, pic: mine.pic, border: mine.border });
    for (const { key, list, cs } of this.rows) list.forEach((o, k) => {
      if (key === 'border') cs[k].ico.innerHTML = picArt(mine.pic) + borderArt(k); // (each round the picture that is worn)
      mark(cs[k], mine[key] === k, isOpen(o, level, challenges()), `Level ${o.level}`);
    });
  }

  info({ average: a, weapons, recent }, t) {
    const head = el('div', 'pp-h', this.body, 'Total battle info');
    const key = el('div', 'pp-key', head);
    el('span', 'me', key, 'You');
    el('span', 'avg', key, `Average ${RANKS[rankOf(pvpInfo(lastProgress()?.pvp?.xp || 0).level).rank]}`);
    const kills = (f) => weapons.filter(f).reduce((n, w) => n + w.kills, 0);
    const row = el('div', 'pp-dials', this.body);
    let f = dial(row, t.kills / Math.max(1, t.deaths), a?.kd, 3, (v) => v.toFixed(2), 'Kills / deaths');
    fact(f, 'Kills', num(t.kills));
    fact(f, 'Deaths', num(t.deaths));
    fact(f, 'Accuracy', t.shots ? `${n1(Math.min(100, pct(t.hits, t.shots)))}%` : '–');
    f = dial(row, pct(t.wins, t.matches), a?.win, 100, (v) => `${n1(v)}%`, 'Matches won');
    fact(f, 'Wins', num(t.wins));
    fact(f, 'Losses', num(t.matches - t.wins));
    fact(f, 'MVP', num(t.mvps));
    f = dial(row, pct(t.heads, t.kills), a?.head, 100, (v) => `${n1(v)}%`, 'Headshots');
    fact(f, 'Headshot kills', num(t.heads));
    fact(f, 'Grenade kills', num(kills((w) => w.key === 'grenade')));
    fact(f, 'Knife kills', num(kills((w) => w.melee)));
    el('div', 'pp-h', this.body, 'Kills per match, by weapon');
    const guns = weapons.slice(0, 3), low = el('div', 'pp-low', this.body);
    graph(low, recent, guns);
    const list = el('div', 'pp-guns', low);
    guns.forEach((g, k) => {
      const r = el('div', 'pp-gun', list);
      r.style.setProperty('--c', LINES[k]);
      el('i', 'pp-ico', r).innerHTML = iconOf(g.key);
      el('b', '', r, g.label);
      el('span', '', r, `${num(g.kills)} kills`);
    });
  }

  guns({ weapons }) {
    table(this.body, ['Weapon', 'Kills', 'Headshots', 'Shots', 'Hits', 'Accuracy'], weapons.map((w) => [{ icon: iconOf(w.key), text: w.label }, num(w.kills), w.kills ? `${n1(pct(w.heads, w.kills))}%` : '–', num(w.shots), num(w.hits), w.shots ? `${n1(Math.min(100, pct(w.hits, w.shots)))}%` : '–']));
  }

  ranked({ weapons }, t) {
    const list = el('div', 'pp-bars', this.body), most = Math.max(1, weapons[0]?.kills || 0);
    weapons.filter((w) => w.kills).forEach((w, k) => {
      const r = el('div', 'pp-barrow', list);
      el('em', '', r, String(k + 1));
      el('i', 'pp-ico', r).innerHTML = iconOf(w.key);
      el('b', '', r, w.label);
      el('i', '', el('div', 'pp-bar', r)).style.width = `${(100 * w.kills) / most}%`;
      el('span', '', r, `${num(w.kills)} · ${n1(pct(w.kills, t.kills))}%`);
    });
  }

  best({ recent }, t) {
    const g = el('div', 'pp-best', this.body);
    for (const [k, v] of [['Most kills', num(t.most)], ['Best streak', num(t.streak)], ['Most at once', num(t.multi)], ['Longest kill', `${num(t.longest)} m`], ['Most points', num(t.points)]]) {
      const c = el('div', '', g);
      el('b', '', c, v);
      el('span', '', c, k);
    }
    el('div', 'pp-h', this.body, 'Last matches');
    table(this.body, ['Mode', 'Result', 'Kills', 'Deaths', 'Headshots'], [...recent].reverse().map((m) => [m.mode, m.won ? 'Won' : 'Lost', num(m.kills), num(m.deaths), num(m.heads)]));
  }
}
