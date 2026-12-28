// The lobby's panels, opened from the splash: the list of public games (Browse games) and making a game of your own
// (Create game). Both are panels (panel.js: the settings panel's card) and close the same ways: the cross, Esc, or a
// click outside the card. The lobby itself is client/net/lobby.js.
import { MODES } from '../../shared/deathmatch.js';
import { el, svgEl, button } from './dom.js';
import { Panel } from './panel.js';
import { glyph } from './icons.js';
import { listGames, createGame } from '../net/lobby.js';
import { playerId } from '../net/identity.js';
import './ux-splash.css'; // (the splash's layout and these panels as sheets beside it)

// what a game in a list, or an invitation, is
export const gameText = (g) => `${MODES[g.mode | 0].name} · ${MODES[g.mode | 0].short}`;
export const PVP = 5; // (the matches' map: shared/acts.js WORLD.ARENA; the mode says which)
export const seatsText = (g) => `${g.players} / ${g.max}`;

// ---------------------------------------------------------------- Browse games
// splash: the splash, whose name field and join the list's Join buttons use
export class GameBrowser extends Panel {
  constructor(ui, parent, splash) {
    super(ui, parent, 'gb-panel', 'Games');
    this.splash = splash;
    this.list = el('div', 'gb-list', this.body);
    const refresh = button('btn btn-ghost', this.foot);
    el('span', '', refresh, 'Refresh');
    refresh.addEventListener('click', () => this.poll());
    el('span', 'gb-gap', this.foot);
    const make = button('btn btn-ghost', this.foot);
    svgEl('i', 'btn-ico', make, glyph('plus'));
    el('span', '', make, 'Create game');
    make.addEventListener('click', () => {
      this.hide();
      this.splash.creator.show();
    });
    this.games = null;
  }

  show() {
    super.show();
    if (!this.games) this.render(null, 'Looking for games…');
    this.poll();
    clearInterval(this._iv);
    this._iv = setInterval(() => this.poll(), 3000);
  }

  hide() {
    super.hide();
    clearInterval(this._iv);
    this._iv = 0;
  }

  async poll() {
    try {
      const lobby = await listGames();
      if (this.root.hidden) return;
      this.games = lobby.list;
      this.sub.textContent = `${lobby.games} running · ${lobby.players} player${lobby.players === 1 ? '' : 's'} on this server`;
      this.render(lobby.list);
    } catch (err) {
      if (!this.root.hidden) this.render(null, err.message);
    }
  }

  render(list, note = '') {
    this.list.textContent = '';
    if (!list) {
      el('div', 'gb-empty', this.list, note);
      return;
    }
    if (!list.length) {
      const e = el('div', 'gb-empty', this.list);
      el('p', '', e, 'No public games right now.');
      el('p', 'gb-empty-sub', e, 'Make one and send the link around, or press Play to start a match anybody can drop into.');
      return;
    }
    for (const g of [...list].sort((a, b) => b.players - a.players)) {
      const row = el('div', 'gb-row' + (g.full ? ' full' : ''), this.list);
      const who = el('div', 'gb-who', row);
      el('div', 'gb-name', who, g.name);
      el('div', 'gb-meta', who, gameText(g));
      const seats = el('div', 'gb-seats', row);
      svgEl('i', 'gb-ico', seats, glyph('people'));
      el('span', '', seats, seatsText(g));
      const join = button('btn btn-ghost gb-join', row);
      join.disabled = g.full || this.splash.joining;
      el('span', '', join, g.full ? 'Full' : 'Join');
      join.addEventListener('click', () => {
        this.hide();
        this.splash.join(g.code);
      });
    }
  }
}

// ---------------------------------------------------------------- Create game
const WHAT = {
  conquest: 'Two teams of twenty-four over five flags in the terminal, the jumbo jet and the tunnels',
  patrol: 'You are dispatch for a small city. Send six patrol cars, and watch every stop through the officer\'s body cam. What they do there is up to them',
  command: 'Conquest from above, against another commander or the server: four squads of six, five flags. You send them, they find their own cover',
  snd: 'Two teams of eight, one life a round. Arm the bomb at A or B, or keep them from it. First to five rounds',
  tdm: 'Two teams of six. The first to 75 kills has it',
  ffa: 'Everybody against everybody. The first to 25 kills has it',
};

export class GameCreator extends Panel {
  constructor(ui, parent, splash) {
    super(ui, parent, 'gc-panel', 'New room');
    this.splash = splash;
    this.sub.textContent = 'you get a link to send your friends';
    this.inviteOnly = false;
    this.mode = 'conquest'; // (shared/deathmatch.js MODES)

    const nameRow = el('label', 'set-row', this.body);
    const nl = el('span', 'set-label', nameRow, 'Name');
    el('span', 'set-hint', nl, 'what the room list calls it');
    this.name = el('input', 'gc-name', nameRow);
    this.name.type = 'text';
    this.name.maxLength = 28;
    this.name.autocomplete = 'off';
    this.name.spellcheck = false;

    const modeRow = el('div', 'set-row', this.body);
    const mdl = el('span', 'set-label', modeRow, 'Mode');
    this.modeHint = el('span', 'set-hint', mdl, '');
    const modeSeg = el('div', 'set-seg', modeRow);
    this.modeBtns = ['conquest', 'valley', 'tdm', 'ffa'].map((id) => {
      const m = MODES.find((o) => o.id === id);
      const b = button('seg-btn', modeSeg, `${m.name} ${m.short === 'FFA' ? '' : m.short}`.trim());
      b.addEventListener('click', () => {
        this.mode = id;
        this.sync();
      });
      return [id, b];
    });

    const whoRow = el('div', 'set-row', this.body);
    const wl = el('span', 'set-label', whoRow, 'Who can join');
    this.whoHint = el('span', 'set-hint', wl, '');
    const seg = el('div', 'set-seg', whoRow);
    this.whoBtns = [
      [false, 'Anyone'],
      [true, 'Invite only'],
    ].map(([only, label]) => {
      const b = button('seg-btn', seg);
      svgEl('i', 'gc-seg-ico', b, glyph(only ? 'lock' : 'unlock'));
      el('span', '', b, label);
      b.addEventListener('click', () => {
        this.inviteOnly = only;
        this.sync();
      });
      return [only, b];
    });

    this.err = el('div', 'gc-err', this.body, '');
    this.err.hidden = true;

    const cancel = button('btn btn-ghost', this.foot);
    el('span', '', cancel, 'Cancel');
    cancel.addEventListener('click', () => this.hide());
    this.go = button('btn btn-blood', this.foot);
    this.goTxt = el('span', '', this.go, 'Create');
    this.go.addEventListener('click', () => this.create());
    this.name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.create();
      }
    });
    this.busy = false;
    this.sync();
  }

  // (how many a room holds goes by its mode)
  setLimits() {}

  sync() {
    for (const [m, b] of this.modeBtns) b.classList.toggle('on', m === this.mode);
    this.modeHint.textContent = `${WHAT[this.mode]}. Bots fill every empty place`;
    if (this.splash.name) this.name.placeholder = `${this.splash.playerName()}'s match`;
    for (const [only, b] of this.whoBtns) b.classList.toggle('on', only === this.inviteOnly);
    this.whoHint.textContent = this.inviteOnly ? 'only people you send the link to' : 'listed under Rooms for anybody';
    this.go.disabled = this.busy;
    this.goTxt.textContent = this.busy ? 'Making it…' : 'Create & join';
  }

  show() {
    super.show();
    this.sync();
    this.err.hidden = true;
    setTimeout(() => this.visible && this.name.focus({ preventScroll: true }), 30);
  }

  async create() {
    if (this.busy || this.splash.joining) return;
    this.busy = true;
    this.err.hidden = true;
    this.sync();
    try {
      const host = this.splash.playerName();
      const g = await createGame({ name: this.name.value.trim() || `${host}'s match`, host, inviteOnly: this.inviteOnly, map: PVP, mode: this.mode });
      this.hide();
      this.splash.join(g.code);
    } catch (err) {
      this.err.textContent = err.message || 'Could not make the game';
      this.err.hidden = false;
    } finally {
      this.busy = false;
      this.sync();
    }
  }
}
