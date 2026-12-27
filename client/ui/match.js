// The deathmatch's part of the screen (server/deathmatch.js): the two scores and the clock at the top, the class to come back as
// while we are dead, and who won. The campaign's own panels are out of the way meanwhile (ux-match.css, body.in-match).
import { el } from './dom.js';
import { itemIcon } from './icons.js';
import { TDM, TEAMS, CLASSES } from '../../shared/deathmatch.js';
import './ux-match.css';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class MatchHud {
  constructor(parent) {
    this.root = el('div', 'match', parent);
    this.root.hidden = true;
    const bar = el('div', 'match-bar', this.root);
    this.sides = [0, 1].map((k) => {
      const s = el('div', `match-side s${k}`, bar);
      const name = el('span', 'match-name', s);
      const n = el('b', 'match-n', s, '0');
      const fill = el('i', 'match-fill', el('span', 'match-track', s));
      return { s, name, n, fill };
    });
    this.time = el('div', 'match-time', null, '');
    bar.insertBefore(this.time, this.sides[1].s);
    this.dead = el('div', 'match-dead', this.root);
    this.deadT = el('div', 'match-dead-t', this.dead);
    const row = el('div', 'match-classes', this.dead);
    this.cards = CLASSES.map((c, k) => {
      const d = el('div', 'match-class', row);
      el('span', 'kbd', d, String(k + 1));
      el('i', 'match-ico', d).innerHTML = itemIcon(c.gun);
      el('b', '', d, c.name);
      el('span', '', d, c.blurb);
      return d;
    });
    this.end = el('div', 'match-end', this.root);
    this.endT = el('div', 'match-end-t', this.end);
    this.endS = el('div', 'match-end-s', this.end);
    this.key = '';
  }

  // m: the match as the server tells it (Connection.match), me: our id, alive, left: s on the clock, dead: s we have been, best: who
  // has the most kills { name, kills, mine }
  update(m, { me, alive, left, dead, best }) {
    const on = !!m;
    if (this.root.hidden === on) {
      this.root.hidden = !on;
      document.body.classList.toggle('in-match', on);
    }
    if (!on) return;
    const mine = m.teams.get(me)?.team ?? 0;
    const t = clock(Math.max(0, Math.ceil(left)));
    const back = Math.max(0, Math.ceil(TDM.RESPAWN - dead));
    const klass = m.teams.get(me)?.klass ?? 0;
    const key = [m.score, m.over, m.won, t, alive, back, klass, mine, best?.name, best?.kills].join();
    if (key === this.key) return;
    this.key = key;
    // (ours on the left, whichever it is)
    [mine, 1 - mine].forEach((team, k) => {
      const S = this.sides[k];
      S.s.style.setProperty('--team', TEAMS[team].color);
      S.name.textContent = k ? TEAMS[team].name : `${TEAMS[team].name} · you`;
      S.n.textContent = String(m.score[team]);
      S.fill.style.width = `${Math.min(100, (m.score[team] / TDM.KILLS) * 100)}%`;
    });
    this.time.textContent = t;
    this.time.classList.toggle('low', left < 30);
    this.dead.hidden = alive || m.over;
    this.deadT.textContent = back > 0 ? `Back in ${back}` : 'Coming in';
    this.cards.forEach((c, k) => c.classList.toggle('on', k === klass));
    this.end.hidden = !m.over;
    if (m.over) {
      this.endT.textContent = m.won < 0 ? 'Draw' : m.won === mine ? 'Victory' : 'Defeat';
      this.endT.style.color = m.won < 0 ? '' : TEAMS[m.won].color;
      this.endS.textContent = `${m.score[mine]} to ${m.score[1 - mine]}${best ? ` · most kills: ${best.mine ? 'you' : best.name}, ${best.kills}` : ''} · next match in a moment`;
    }
  }
}
