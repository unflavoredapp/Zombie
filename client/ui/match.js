// The deathmatch's part of the screen (server/deathmatch.js): the two scores and the clock at the top, the class to come back as
// while we are dead, and who won. The campaign's own panels are out of the way meanwhile (ux-match.css, body.in-match).
import { el } from './dom.js';
import { itemIcon } from './icons.js';
import { TDM, TEAMS, CLASSES } from '../../shared/deathmatch.js';
import './ux-match.css';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const MULTI = ['', '', 'Double kill', 'Triple kill', 'Quad kill', 'Killing spree']; // (within MULTI_S of each other: Game.ownKill)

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
    // what a kill of ours says, one over the other, under the crosshair
    this.pops = el('div', 'match-pops', this.root);
    // both teams, best first: held up with the player list's key, and at the end
    this.board = el('div', 'match-board', this.root);
    this.board.hidden = true;
    this.halves = [0, 1].map((k) => {
      const h = el('div', `match-half s${k}`, this.board);
      const top = el('div', 'match-row head', h);
      const name = el('span', 'match-r-n', top);
      for (const t of ['Kills', 'Deaths', 'Ping']) el('span', '', top, t);
      return { h, name, rows: el('div', '', h) };
    });
    this.dead = el('div', 'match-dead', this.root);
    this.by = el('div', 'match-by', this.dead);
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
  // killer: who put us down { name, color, gun, head }, or null. players: everybody, id -> { name, kills, ping }; board: is it held up
  update(m, { me, alive, left, dead, best, killer, players, board }) {
    const on = !!m;
    if (this.root.hidden === on) {
      this.root.hidden = !on;
      document.body.classList.toggle('in-match', on);
    }
    if (!on) return;
    const mine = m.teams.get(me)?.team ?? 0;
    const t = clock(Math.max(0, Math.ceil(left)));
    this._board(m, me, mine, players, board || m.over);
    const back = Math.max(0, Math.ceil(TDM.RESPAWN - dead));
    const klass = m.teams.get(me)?.klass ?? 0;
    const key = [m.score, m.over, m.won, t, alive, back, klass, mine, best?.name, best?.kills, killer?.name].join();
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
    this.pops.hidden = !alive || m.over;
    this.by.hidden = !killer;
    if (killer) {
      this.by.textContent = '';
      el('span', '', this.by, 'Killed by ');
      el('b', '', this.by, killer.name).style.color = killer.color;
      if (killer.gun) el('i', 'match-ico', this.by).innerHTML = itemIcon(killer.gun);
      if (killer.head) el('span', 'match-head', this.by, 'headshot');
    }
    this.deadT.textContent = back > 0 ? `Back in ${back}` : 'Coming in';
    this.cards.forEach((c, k) => c.classList.toggle('on', k === klass));
    this.end.hidden = !m.over;
    if (m.over) {
      this.endT.textContent = m.won < 0 ? 'Draw' : m.won === mine ? 'Victory' : 'Defeat';
      this.endT.style.color = m.won < 0 ? '' : TEAMS[m.won].color;
      this.endS.textContent = `${m.score[mine]} to ${m.score[1 - mine]}${best ? ` · most kills: ${best.mine ? 'you' : best.name}, ${best.kills}` : ''} · next match in a moment`;
    }
  }

  // a kill of ours: who, and what it makes it (several at once, a run of them without dying)
  kill(name, color, { head = false, multi = 1, streak = 1 } = {}) {
    const row = el('div', 'match-pop');
    el('span', '', row, head ? 'Headshot ' : 'Eliminated ');
    el('b', '', row, name).style.color = color;
    this.pops.prepend(row);
    const big = MULTI[Math.min(multi, MULTI.length - 1)] || (streak >= 5 && streak % 5 === 0 ? `${streak} in a row` : '');
    if (big) {
      this.pops.querySelector('.big')?.remove();
      this.pops.prepend(el('div', 'match-pop big', null, big));
    }
    while (this.pops.childElementCount > 4) this.pops.lastElementChild.remove();
    for (const e of [row, big && this.pops.firstElementChild]) if (e) setTimeout(() => e.remove(), 2200);
  }

  _board(m, me, mine, players, on) {
    if (this.board.hidden === !!on) this.board.hidden = !on;
    if (!on || !players) return void (this.bkey = '');
    const list = [];
    for (const [id, t] of m.teams) {
      const p = players.get(id);
      if (p) list.push({ id, team: t.team, name: p.name, kills: p.kills | 0, deaths: t.deaths, ping: /\[BOT\]$/.test(p.name) ? 'bot' : Math.round(p.ping || 0) });
    }
    list.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
    const key = JSON.stringify([list.map((p) => ({ ...p, ping: p.ping === 'bot' ? 0 : Math.round(p.ping / 10) })), m.score]);
    if (key === this.bkey) return;
    this.bkey = key;
    [mine, 1 - mine].forEach((team, k) => {
      const H = this.halves[k];
      H.h.style.setProperty('--team', TEAMS[team].color);
      H.name.textContent = `${TEAMS[team].name} · ${m.score[team]}`;
      H.rows.textContent = '';
      for (const p of list) if (p.team === team) {
        const row = el('div', 'match-row' + (p.id === me ? ' me' : ''), H.rows);
        el('span', 'match-r-n', row, p.name.replace(/ \[BOT\]$/, ''));
        for (const v of [p.kills, p.deaths, p.ping]) el('span', '', row, String(v));
      }
    });
  }
}
