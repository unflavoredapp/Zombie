// The room list in the middle of the lobby (splash.js): every public game on the server, a row each, by kind. A click on a row goes in,
// and the map it is on is shown beside the list (MapPreview) while the pointer or the focus is on it.
import { PHASE } from '../../shared/constants.js';
import { MODES, MODE, MAPS, mapOf } from '../../shared/deathmatch.js';
import { FRONT_NAME } from '../../shared/conquest.js';
import { el, svgEl, button } from './dom.js';
import { glyph } from './icons.js';
import { isPvp, phaseText, difficultyText, seatsText } from './games.js';
import { lastProgress } from '../net/progress.js';
import yardPic from './art/map-yard.jpg';
import brickPic from './art/map-brickworks.jpg';
import frontPic from './art/map-front.jpg';
import valleyPic from './splash-still.jpg';

const MAP_PICS = [yardPic, brickPic]; // (as MAPS)
const mapName = (g) => (g.mode === MODE.CONQUEST ? FRONT_NAME : MAPS[mapOf(g.seed)]);
const TURN_MS = 6000;

const ROWS = 12; // at least this many lines, so that the list keeps its shape
const ZOMBIE_MAPS = { 1: 'Island', 2: 'Mainland', 3: 'Airport', 4: 'Mammoth Cave' };
const KINDS = [
  ['', 'All rooms', () => true],
  ['tdm', 'Team', (g) => isPvp(g.map) && !g.mode],
  ['ffa', 'Free-for-all', (g) => isPvp(g.map) && g.mode === MODE.FFA],
  ['conquest', 'Conquest', (g) => g.mode === MODE.CONQUEST],
  ['zom', 'Zombies', (g) => !isPvp(g.map)],
];

export class RoomList {
  // splash: whose join a row uses; create: opens the Create panel
  constructor(parent, splash, create, onLook = () => {}) {
    this.onLook = onLook; // (the game under the pointer, or null)
    this.splash = splash;
    this.games = [];
    this.kind = '';
    const root = el('section', 'lby-rooms', parent);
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
    for (const t of ['No.', 'Room', 'Mode', 'Map', 'Players', 'State']) el('span', '', th, t);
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
    const list = this.games.filter(pick).sort((a, b) => isPvp(b.map) - isPvp(a.map) || b.players - a.players);
    const key = JSON.stringify([this.kind, this.offline, list.map((g) => [g.code, g.name, g.players, g.max, g.full, g.phase, g.day, g.seed, g.mode]), !!lastProgress()?.map1]);
    if (key === this.key) return;
    this.key = key;
    for (const [id, b] of this.tabs) b.classList.toggle('on', id === this.kind);
    const had = document.activeElement?.dataset?.code;
    this.body.textContent = '';
    list.forEach((g, i) => {
      const pvp = isPvp(g.map);
      const locked = g.map === 2 && !lastProgress()?.map1;
      const r = button('lby-tr' + (pvp ? ' pvp' : ' zom'), this.body);
      r.dataset.code = g.code;
      r.disabled = g.full || locked;
      r.title = g.full ? 'Every seat is taken' : locked ? 'Beat map 1 to play map 2' : `Join ${g.name}`;
      el('span', '', r, String(i + 1).padStart(3, '0'));
      el('span', 'lby-name', r, g.name);
      el('span', 'lby-mode', r, pvp ? MODES[g.mode | 0].name : 'Zombies');
      el('span', '', r, pvp ? mapName(g) : ZOMBIE_MAPS[g.map] || 'Island');
      el('span', '', r, seatsText(g));
      el('span', 'lby-state', r, g.full ? 'Full' : locked ? 'Locked' : pvp ? (g.phase === PHASE.DAY ? 'Playing' : 'Waiting') : phaseText(g.phase, g.day));
      r.addEventListener('click', () => this.splash.join(g.code));
      for (const e of ['pointerenter', 'focus']) r.addEventListener(e, () => this.onLook(g));
      for (const e of ['pointerleave', 'blur']) r.addEventListener(e, () => this.onLook(null));
      if (g.code === had) r.focus({ preventScroll: true });
    });
    for (let i = list.length; i < ROWS; i++) el('div', 'lby-tr empty', this.body);
    this.note.textContent = this.offline ? 'The server is not answering' : list.length ? `${list.length} room${list.length === 1 ? '' : 's'} open` : 'No rooms open. Quick Join starts one, with bots.';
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
    const pvp = isPvp(g.map);
    this.put(pvp ? (g.mode === MODE.CONQUEST ? frontPic : MAP_PICS[mapOf(g.seed)]) : valleyPic, g.name, pvp ? mapName(g) : ZOMBIE_MAPS[g.map] || 'Island', pvp ? `${MODES[g.mode | 0].name} · ${seatsText(g)} players` : `Zombies · ${difficultyText(g.difficulty)} · ${seatsText(g)} players`);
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
