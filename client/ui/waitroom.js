// The room before the match (splash.js page 'room'): the two sides facing each other, who is on them as it stands now, the map between them, and JOIN MATCH,
// which goes in. A room picked in the list opens here (with a double click it is gone straight into); the big button of the lobby goes in too.
import { GM } from '../../shared/gm.js';
import { MODES, MODE, TEAMS, MAPS, mapOf } from '../../shared/deathmatch.js';
import { PHASE } from '../../shared/constants.js';
import { el, button } from './dom.js';
import { signArt } from './flags.js';
import { rankIcon } from './ranks.js';
import townPic from './art/map-harrow.jpg';
import hallPic from './art/map-meridian.jpg';
import depotPic from './art/map-kestrel.jpg';
import peakPic from './art/map-frostpeak.jpg';
import rockPic from './art/map-pelican.jpg';

const PICS = [townPic, hallPic, depotPic, peakPic, rockPic];

export class WaitRoom {
  constructor(parent, splash) {
    this.s = splash;
    this.root = el('div', 'lby-page wt', parent);
    const side = (k) => {
      const c = el('section', `wt-side s${k}`, this.root), h = el('header', '', c);
      el('i', 'wt-flag', h);
      const name = el('b', '', h, ''), score = el('span', '', h, '');
      return { c, h, name, score, rows: el('div', 'wt-rows', c) };
    };
    const a = side(0), m = el('section', 'wt-mid', this.root), b = side(1);
    this.sides = [a, b];
    this.ready = button('wt-ready', m, 'JOIN MATCH');
    this.ready.addEventListener('click', () => this.game && splash.join(this.game.code));
    this.mode = el('div', 'wt-mode', m, '');
    this.map = el('div', 'wt-map', m, '');
    this.pic = el('div', 'wt-pic', m);
    const two = el('div', 'wt-two', m);
    button('', two, 'Room list').addEventListener('click', () => splash.setPage('rooms'));
    button('', two, 'Inventory').addEventListener('click', () => splash.setPage('inv'));
    this.rows = el('div', 'wt-kv', m);
    this.game = null;
    // (the second press of a double click on a room lands on this page, wherever it is on it)
    this.openAt = -1e9;
    document.addEventListener('pointerdown', (e) => {
      if (e.button || splash.pageOn !== 'room' || splash.root.hidden || splash.joining || !this.game || this.game.full || performance.now() - this.openAt > 320) return;
      e.preventDefault();
      splash.join(this.game.code);
    }, true);
  }
  open(g) {
    this.game = g;
    this.key = '';
    this.openAt = performance.now();
    this.draw();
    this.s.setPage('room');
    this.ready.focus();
  }
  // the list has come again: this room as it stands now; gone: back to the list
  set(list) {
    if (!this.game) return;
    const g = list.find((q) => q.code === this.game.code);
    if (!g) {
      this.game = null;
      return this.s.pageOn === 'room' ? this.s.setPage('rooms') : this.s.syncBack();
    }
    this.game = g;
    this.draw();
  }
  busy(on, text) {
    this.ready.disabled = on || !!this.game?.full;
    this.ready.textContent = on ? text || 'LOADING' : this.game?.full ? 'ROOM FULL' : 'JOIN MATCH';
  }
  draw() {
    const g = this.game, who = g.who || [], key = JSON.stringify([g.code, g.full, g.score, g.phase, who]);
    this.busy(this.s.joining);
    if (key === this.key) return;
    this.key = key;
    const isle = (g.mode | 0) === MODE.ISLE, ffa = isle || (g.mode | 0) === MODE.FFA, m = MODES[g.mode | 0], map = mapOf(g.seed, g.mode | 0), half = Math.ceil(g.max / 2);
    this.mode.textContent = m.name;
    this.map.textContent = MAPS[map];
    this.pic.style.backgroundImage = `url(${PICS[map]})`;
    this.rows.textContent = '';
    for (const [k, v] of [['Room', g.name], ['Goal', m.goal], ['Players', `${g.players} / ${g.max}`], ['State', g.phase === PHASE.DAY ? 'Playing' : 'Waiting']]) {
      const r = el('div', '', this.rows);
      el('span', '', r, k);
      el('b', '', r, v);
    }
    // (where we would come in: the side with fewer on it)
    const on = [0, 1].map((k) => (ffa ? who.slice(k * half, (k + 1) * half) : who.filter((p) => p.t === k)).length);
    const mine = g.full ? -1 : ffa ? (on[0] < half ? 0 : 1) : on[1] < on[0] ? 1 : 0;
    this.sides.forEach((S, k) => {
      S.h.classList.toggle('ffa', ffa);
      S.h.firstChild.innerHTML = ffa ? '' : signArt(k);
      S.name.textContent = isle ? 'Squads of four' : ffa ? 'Everybody for themselves' : TEAMS[k].name;
      S.score.textContent = g.score ? String(g.score[k]) : '';
      S.rows.textContent = '';
      const list = ffa ? who.slice(k * half, (k + 1) * half) : who.filter((p) => p.t === k);
      for (let i = 0; i < half; i++) {
        const p = list[i], me = !p && k === mine && i === list.length, r = el('div', p ? 'wt-p' : me ? 'wt-p me' : 'wt-p none', S.rows);
        if (me) el('b', '', r, 'Your place');
        if (!p) continue;
        el('i', '', r).innerHTML = rankIcon(p.l, 0);
        el('span', 'lv', r, `Lv.${String(p.l).padStart(2, '0')}`);
        el('b', '', r, (p.g ? GM : '') + p.n);
        el('em', '', r, `${p.k} / ${p.d}`);
      }
    });
  }
}
