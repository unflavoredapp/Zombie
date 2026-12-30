// The room list of the lobby (splash.js): every public game on the server, a row each, nine to a page, in the order of the column whose heading was
// pressed. A click on a row opens the room (waitroom.js), a double click goes in; while the pointer or the focus is on it a card says what is played there and by whom.
import { LOCK } from '../../shared/lockdown.js';
import { PHASE } from '../../shared/constants.js';
import { GM } from '../../shared/gm.js';
import { MODES, MODE, TEAMS, MAPS, mapOf, mapsOf } from '../../shared/deathmatch.js';
import { el, svgEl, button } from './dom.js';
import { seatsText } from './games.js';
import townPic from './art/map-harrow.jpg';
import hallPic from './art/map-meridian.jpg';
import depotPic from './art/map-kestrel.jpg';
import peakPic from './art/map-frostpeak.jpg';

const PICS = [townPic, hallPic, depotPic, peakPic];
const ROWS = 9;
const many = (g) => g.stand && mapsOf(g.mode | 0).length > 1;
const mapName = (g) => (many(g) ? 'Any map' : MAPS[mapOf(g.seed, g.mode | 0)]);
// always there to walk into: a public match of each kind (the server finds one or starts it), listed till there is one on
const STANDING = [[MODE.ISLE, 'lock', '26 squads, one island', LOCK.SQUADS * LOCK.SQUAD], [MODE.TAGS, 'kc', 'Pick up their tags, no waiting', 16], [MODE.DEMO, 'dem', 'Two missiles, no waiting', 16], [MODE.BOMB, 'snd', 'One life a round', 16], [MODE.TDM, 'tdm', 'Eight on eight, no waiting', 16], [MODE.FFA, 'ffa', 'Every one for themselves', 12]];
const PLAY = '<svg viewBox="0 0 14 14"><path d="M3 1.500l9 5.5-9 5.500z" fill="currentColor"/></svg>', WAIT = '<svg viewBox="0 0 14 14"><path d="M3 2h3v10H3zM8 2h3v10H8z" fill="currentColor"/></svg>', FULL = '<svg viewBox="0 0 14 14"><path d="M2.5 2.500l9 9M11.5 2.500l-9 9" stroke="currentColor" stroke-width="3"/></svg>';
const SHIELD = '<svg viewBox="0 0 16 14"><path d="M1 1h14v7l-7 5-7-5z" fill="currentColor"/><path d="M4 4h8M4 6.500h8" stroke="#3a2c0a" stroke-width="1.2"/></svg>';
const kindOf = (g) => (g.stand ? 'wait' : g.full ? 'full' : g.phase === PHASE.DAY ? 'play' : 'wait');
const STATE = { play: [PLAY, 'Playing'], wait: [WAIT, 'Waiting'], full: [FULL, 'Full'] };
// the headings, and what each sorts by (first press; a second turns it round)
const COLS = [['State', (g) => ['play', 'wait', 'full'].indexOf(kindOf(g))], ['Room', (g) => g.name.toLowerCase()], ['Mode', (g) => MODES[g.mode | 0].name], ['Map', (g) => mapName(g)], ['Players', (g) => -g.players], ['Score', null], ['Level', (g) => -level(g)]];
const KIND = { snd: MODE.BOMB, tdm: MODE.TDM, ffa: MODE.FFA, dem: MODE.DEMO, kc: MODE.TAGS, lock: MODE.ISLE };

export class RoomList {
  // splash: whose join a row uses
  constructor(parent, splash) {
    this.splash = splash;
    this.games = [];
    this.kind = '';
    this.open = false; // (only those with a place in them)
    this.page = 0;
    const root = (this.root = el('section', 'rl', parent));
    root.setAttribute('aria-label', 'Rooms');
    const head = el('div', 'rl-head', root);
    const tick = (text, on, fn) => {
      const b = button('rl-tick', head);
      el('i', '', b);
      el('span', '', b, text);
      b.setAttribute('role', 'checkbox');
      b.addEventListener('click', fn);
      return b;
    };
    this.ticks = [tick('Show All', true, () => this.only(false)), tick('Open places', false, () => this.only(!this.open))];
    this.serv = el('span', 'rl-serv', head, '');
    const th = el('div', 'rl-tr rl-th', root);
    this.by = -1; // (the heading they are sorted by; none: the oldest first, which never moves a row from under the pointer)
    this.down = 1;
    this.heads = COLS.map(([t, of], k) => {
      if (!of) return void el('span', '', th, t);
      const b = button('rl-by', th, t);
      b.title = `Sort by ${t.toLowerCase()}`;
      b.addEventListener('click', () => {
        this.down = this.by === k ? -this.down : 1;
        this.by = k;
        this.page = 0;
        this.render();
      });
      return b;
    });
    this.body = el('div', 'rl-body', root);
    this.foot = el('div', 'rl-pages', root);
    this.card = el('div', 'rl-card', root);
    this.card.hidden = true;
    this.body.addEventListener('pointerleave', () => this.look(null));
    this.key = null;
    this.only(false);
  }
  only(open) {
    this.open = open;
    this.page = 0;
    this.ticks[0].classList.toggle('on', !open);
    this.ticks[1].classList.toggle('on', open);
    this.render();
  }
  // the rooms of one mode ('' : all of them)
  show(kind) {
    this.kind = kind;
    this.page = 0;
    this.render();
  }
  set(list, offline = false) {
    this.games = Array.isArray(list) ? list : [];
    this.offline = offline;
    this.render();
  }
  render() {
    const pick = (g) => (!this.kind || (g.mode | 0) === KIND[this.kind]) && !(this.open && g.full);
    const stand = this.offline ? [] : STANDING.filter(([m]) => !this.games.some((g) => (g.mode | 0) === m && !g.full)).map(([m, id, name, max]) => ({ code: '', stand: id, name, mode: m, players: 0, max, phase: -1, seed: 0 }));
    const list = [...this.games.filter(pick).sort((a, b) => b.ageS - a.ageS), ...stand.filter(pick)];
    const of = COLS[this.by]?.[1];
    if (of) list.sort((a, b) => (of(a) < of(b) ? -this.down : of(a) > of(b) ? this.down : 0));
    const pages = Math.max(1, Math.ceil(list.length / ROWS));
    this.page = Math.min(this.page, pages - 1);
    const now = list.slice(this.page * ROWS, (this.page + 1) * ROWS);
    if (this.on) this.look(now.find((g) => g.code && g.code === this.on.code) || null, this.onRow);
    this.serv.textContent = this.offline ? 'Server not answering' : `ForceFire Server${this.ping ? ` · ${this.ping} ms` : ''}`;
    const key = JSON.stringify([this.offline, pages, this.page, this.by, this.down, now.map((g) => [g.code, g.name, g.players, g.max, g.full, g.phase, g.seed, g.mode, g.score, level(g)])]);
    if (key === this.key) return;
    this.key = key;
    this.heads.forEach((b, k) => b && (b.className = `rl-by${k === this.by ? (this.down > 0 ? ' on' : ' on up') : ''}`));
    const had = document.activeElement?.dataset?.room;
    this.body.textContent = '';
    now.forEach((g) => {
      const kind = kindOf(g), r = button(`rl-tr ${kind}`, this.body);
      r.dataset.room = g.code || g.stand;
      r.disabled = kind === 'full';
      const st = el('span', 'rl-st', r);
      svgEl('i', '', st, STATE[kind][0]);
      st.append(STATE[kind][1]);
      el('span', 'rl-name', r, g.name);
      el('span', '', r, MODES[g.mode | 0].name);
      el('span', '', r, mapName(g));
      el('span', '', r, `${g.players}/${g.max}`);
      el('span', 'rl-opt', r, g.score ? `${g.score[0]} : ${g.score[1]}` : '');
      const lv = el('span', 'rl-lv', r);
      if (level(g)) svgEl('i', '', lv, SHIELD), lv.append(level(g));
      r.addEventListener('click', () => (g.stand ? this.splash.playPvp(g.stand) : this.splash.waitRoom.open(g)));
      for (const e of ['pointerenter', 'focus']) r.addEventListener(e, () => this.look(g, r));
      r.addEventListener('blur', () => this.look(null));
      if ((g.code || g.stand) === had) r.focus({ preventScroll: true });
      if (this.on && g.code === this.on.code) this.onRow = r;
    });
    for (let i = now.length; i < ROWS; i++) el('div', 'rl-tr rl-none', this.body);
    if (!now.length) el('p', 'rl-empty', this.body, this.offline ? 'The server is not answering. Trying again…' : 'No rooms here. Pick another channel, or create one.');
    this.foot.textContent = '';
    if (pages < 2) return void el('span', 'rl-tip', this.foot, 'Click a room to look inside · double-click to join');
    const go = (t, p) => {
      const b = button(p === this.page && t !== '‹' && t !== '›' ? 'on' : '', this.foot, t);
      b.disabled = p < 0 || p >= pages;
      b.addEventListener('click', () => ((this.page = p), this.render()));
    };
    go('‹', this.page - 1);
    for (let p = 0; p < pages; p++) go(String(p + 1), p);
    go('›', this.page + 1);
  }
  // the card of the room under the pointer
  look(g, row = null) {
    this.on = g;
    this.onRow = row;
    const c = this.card;
    c.hidden = !g;
    if (!g) return void (this.seen = null);
    const who = g.who || [], key = JSON.stringify([g.code || g.stand, g.players, g.score, g.phase, who]);
    if (key !== this.seen) {
      this.seen = key;
      c.textContent = '';
      const kind = kindOf(g), m = MODES[g.mode | 0], h = el('header', '', c);
      el('b', '', h, g.name);
      el('span', kind, h, STATE[kind][1]);
      const pic = el('div', 'rl-pic', c);
      pic.style.backgroundImage = `url(${PICS[mapOf(g.seed, g.mode | 0)]})`;
      el('b', '', pic, mapName(g));
      const t = el('div', 'rl-what', c);
      for (const l of [mapName(g), `Players : ${seatsText(g)}`, `Mode : ${m.name}`, m.goal]) el('p', '', t, l);
      if (g.score) el('p', 'hot', t, `${TEAMS[0].name} ${g.score[0]} : ${g.score[1]} ${TEAMS[1].name}`);
      if (who.length) {
        const ffa = (g.mode | 0) === MODE.FFA || (g.mode | 0) === MODE.ISLE, half = Math.ceil(who.length / 2), box = el('div', 'rl-who', c);
        for (const k of [0, 1]) {
          const col = el('div', ffa ? '' : `s${k}`, box);
          for (const p of ffa ? who.slice(k * half, (k + 1) * half) : who.filter((q) => q.t === k)) {
            const r = el('div', '', col);
            el('i', '', r, String(p.l).padStart(2, '0'));
            el('span', '', r, (p.g ? GM : '') + p.n);
            el('b', '', r, `${p.k}/${p.d}`);
          }
        }
      }
    }
    // (under the last room there is, so that the others stay in sight; with no space left there, over the one under the pointer or below it)
    if (!row?.isConnected) return;
    const R = this.root.getBoundingClientRect(), q = row.getBoundingClientRect(), h = c.offsetHeight, last = [...this.body.children].filter((r) => r.dataset.room).at(-1).getBoundingClientRect();
    const low = last.bottom + 6 + h < window.innerHeight - 40 ? last : q;
    const under = low.bottom - R.top + 6;
    // (all of it on the page: a page's height is less than the window's)
    c.style.top = `${under + h < R.height - 8 ? under : q.top - R.top - 6 - h > 8 ? q.top - R.top - 6 - h : R.height - 8 - h}px`;
  }
}
// how good they are in there, by and large
function level(g) {
  const w = g.who || [];
  return w.length ? Math.round(w.reduce((n, p) => n + p.l, 0) / w.length) : 0;
}
