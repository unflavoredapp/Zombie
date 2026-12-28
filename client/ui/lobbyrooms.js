// The room list in the middle of the lobby (splash.js): every public game on the server, a row each, by kind. A click on a row goes in,
// and the map it is on is shown beside the list (MapPreview) while the pointer or the focus is on it.
import { PHASE } from '../../shared/constants.js';
import { MODES, MODE, MAPS, mapOf } from '../../shared/deathmatch.js';
import { el, svgEl, button } from './dom.js';
import { glyph } from './icons.js';
import { seatsText } from './games.js';
import yardPic from './art/map-yard.jpg';
import brickPic from './art/map-brickworks.jpg';
import bombPic from './art/map-oldtown.jpg';
import { TOWN } from '../../shared/oldtown.js';

const MAP_PICS = [yardPic, brickPic]; // (as MAPS)
const mapName = (g) => (g.mode === MODE.BOMB ? TOWN.name : MAPS[mapOf(g.seed)]);
const TURN_MS = 6000;

const ROWS = 8; // at least this many lines, so that the list keeps its shape
// always there to walk into: a public match of each kind (the server finds one or starts it), listed till there is one on
const STANDING = [[MODE.BOMB, 'snd', `${TOWN.name}, day and night`, 16], [MODE.TDM, 'tdm', 'Six on six, no waiting', 12], [MODE.FFA, 'ffa', 'Every one for themselves', 10]];
const STATE = { open: ['go', '<svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z" fill="currentColor"/></svg>'], wait: ['hold', '<svg viewBox="0 0 10 10"><path d="M2 1h2v8H2zM6 1h2v8H6z" fill="currentColor"/></svg>'], full: ['no', '<svg viewBox="0 0 10 10"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" stroke-width="2.2"/></svg>'] };
const KINDS = [
  ['', 'All rooms', () => true],
  ['tdm', 'Team Deathmatch', (g) => !g.mode],
  ['ffa', 'Free-for-all', (g) => g.mode === MODE.FFA],
  ['snd', 'Search and Destroy', (g) => g.mode === MODE.BOMB],
];

export class RoomList {
  // splash: whose join a row uses; create: opens the Create panel
  constructor(parent, splash, create, onLook = () => {}) {
    this.onLook = onLook; // (the game under the pointer, or null)
    this.splash = splash;
    this.games = [];
    this.kind = '';
    const root = (this.root = el('section', 'lby-rooms', parent));
    root.setAttribute('aria-label', 'Rooms');
    const head = el('div', 'lby-tabs', root);
    this.tabs = KINDS.map(([id, text]) => {
      const b = button('lby-tab', head, text);
      b.addEventListener('click', () => {
        this.kind = id;
        this.render();
      });
      return [id, b];
    });
    const th = el('div', 'lby-tr lby-th', root);
    for (const t of ['No.', '', 'Room name', 'Mode', 'Map', 'Players', 'State']) el('span', '', th, t);
    this.body = el('div', 'lby-body', root);
    const foot = el('div', 'lby-foot', root);
    this.note = el('span', 'lby-note', foot, '');
    const make = button('lby-create', foot);
    svgEl('i', '', make, glyph('plus'));
    el('span', '', make, 'Create room');
    make.addEventListener('click', create);
    this.key = null;
    this.render();
  }

  set(list, offline = false) {
    this.games = Array.isArray(list) ? list : [];
    this.offline = offline;
    this.render();
  }

  render() {
    const pick = KINDS.find(([id]) => id === this.kind)[2];
    const stand = this.offline ? [] : STANDING.filter(([m]) => !this.games.some((g) => (g.mode | 0) === m && !g.full)).map(([m, id, name, max]) => ({ code: '', stand: id, name, mode: m, players: 0, max, phase: -1, seed: 0 }));
    const list = [...this.games.filter(pick).sort((a, b) => b.players - a.players), ...stand.filter(pick)];
    const key = JSON.stringify([this.kind, this.offline, list.map((g) => [g.code, g.name, g.players, g.max, g.full, g.phase, g.day, g.seed, g.mode])]);
    if (key === this.key) return;
    this.key = key;
    for (const [id, b] of this.tabs) b.classList.toggle('on', id === this.kind);
    const had = document.activeElement?.dataset?.code;
    this.body.textContent = '';
    list.forEach((g, i) => {
            const r = button('lby-tr pvp', this.body);
      r.dataset.code = g.code;
      r.disabled = g.full;
      r.title = g.full ? 'Every seat is taken' : `Join ${g.name}`;
      el('span', '', r, String(i + 1).padStart(3, '0'));
      const [cls, ico] = STATE[g.full ? 'full' : g.stand ? 'wait' : 'open'];
      svgEl('i', `lby-st ${cls}`, r, ico);
      el('span', 'lby-name', r, g.name);
      el('span', 'lby-mode', r, MODES[g.mode | 0].name);
      el('span', '', r, g.stand && g.mode !== MODE.BOMB ? 'By turns' : mapName(g));
      el('span', '', r, g.stand ? `0/${g.max}` : seatsText(g));
      el('span', 'lby-state', r, g.full ? 'Full' : g.stand ? 'Ready' : g.phase === PHASE.DAY ? 'Playing' : 'Waiting');
      r.classList.toggle('on', !g.stand && !g.full);
      r.addEventListener('click', () => (g.stand ? this.splash.playPvp(g.stand) : this.splash.join(g.code)));
      for (const e of ['pointerenter', 'focus']) r.addEventListener(e, () => this.onLook(g));
      for (const e of ['pointerleave', 'blur']) r.addEventListener(e, () => this.onLook(null));
      if (g.code === had) r.focus({ preventScroll: true });
    });
    for (let i = list.length; i < ROWS; i++) el('div', 'lby-tr empty', this.body);
    this.note.textContent = this.offline ? 'The server is not answering' : this.games.length ? `${this.games.length} room${this.games.length === 1 ? '' : 's'} open` : 'Click a room to go in. Bots fill it until people come.';
  }
}

// The card beside the list: a map's picture, and what is played on it. No room looked at: the matches' maps by turns
export class MapPreview {
  constructor(parent) {
    this.root = el('div', 'lby-map', parent);
    this.img = el('img', 'lby-map-img', this.root);
    this.img.alt = '';
    const t = el('div', 'lby-map-t', this.root);
    this.kicker = el('span', '', t, '');
    this.name = el('b', '', t, '');
    this.sub = el('span', '', t, '');
    this.turn = 0;
    this.look(null);
  }
  look(g) {
    this.game = g;
    if (!g) return this.idle();
    this.put(g.mode === MODE.BOMB ? bombPic : MAP_PICS[mapOf(g.seed)], g.name, mapName(g), `${MODES[g.mode | 0].name} · ${seatsText(g)} players`);
  }
  idle() {
    this.put(MAP_PICS[this.turn], 'In rotation', MAPS[this.turn], 'The map changes every match');
  }
  put(pic, kicker, name, sub) {
    if (this.img.getAttribute('src') !== pic) this.img.src = pic;
    this.kicker.textContent = kicker;
    this.name.textContent = name;
    this.sub.textContent = sub;
  }
  run(on) {
    clearInterval(this.iv);
    this.iv = on ? setInterval(() => {
      this.turn = (this.turn + 1) % MAPS.length;
      if (!this.game) this.idle();
    }, TURN_MS) : 0;
  }
}
