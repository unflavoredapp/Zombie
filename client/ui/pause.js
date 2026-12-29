// The Esc menu: a popup in the lobby's look over the match, which never stops for it. Back to the match, then settings, controls, reports (and the admin's
// own menu), and Leave at the foot, which asks once - "Stay" picked first. A red bar across the top says when you are being hit behind it. The arrow keys
// move through the rows and stop at the ends, Enter opens one; Esc is a way back in the desktop game (desktop/app/main.cjs: a browser gives the mouse to
// no Esc), a click beside it anywhere.
import { el, svgEl, button, replay } from './dom.js';
import { glyph } from './icons.js';
import { Reports } from './reports.js';
import './ux-pause.css';

// how long the "You're taking hits" bar stays up after the last hit
const HIT_SHOW_MS = 2600;

export class Pause {
  constructor(ui, parent) {
    this.ui = ui;
    this.room = null;
    this.sel = 0;
    this.asking = false; // Leave pressed: "Stay / Leave" up in its place
    this.pick = 0; // ...and which of the two Enter takes: 0 Stay, 1 Leave
    const root = (this.root = el('div', 'pause', parent));
    root.hidden = true;

    // hit behind the menu: the bar across the top, for a moment after each hit
    const hit = (this.hitBar = el('div', 'pm-hit', root));
    hit.hidden = true;
    hit.setAttribute('role', 'alert');
    svgEl('i', 'pm-hit-ico', hit, glyph('hazard'));
    el('b', 'pm-hit-t', hit, 'You’re taking hits');
    this.hitHp = el('span', 'pm-hit-hp', hit, '');

    const win = el('div', 'pm-win', root);
    const head = el('div', 'pm-head', win);
    this.title = el('b', 'pm-title', head, 'Menu');
    this.sub = el('span', 'pm-sub', head, '');
    const list = el('div', 'pm-rows', win);
    list.setAttribute('role', 'menu');

    this.rows = [];
    const row = (into, icon, label, run, cls = '') => {
      const b = button('pm-row' + cls, into);
      b.setAttribute('role', 'menuitem');
      svgEl('i', 'pm-ico', b, glyph(icon));
      el('span', 'pm-label', b, label);
      const r = { b, run };
      b.addEventListener('pointerenter', () => this.select(this.rows.indexOf(r), false));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.ui.sound('ui_click');
        r.run();
      });
      this.rows.push(r);
      return r;
    };
    row(list, 'arrowRight', 'Back to the match', () => this.ui.cb.onResume(), ' pm-back');
    row(list, 'gear', 'Settings', () => this.ui.settingsPanel.show());
    row(list, 'keyboard', 'Controls', () => this.ui.settingsPanel.show('keys'));
    this.reportRow = row(list, 'hazard', 'Report a player', () => this.reports.show(this.reports.root.hidden, this.ui.cb.onPeople?.() || [], !this.spawnRow.b.hidden));
    this.spawnRow = row(list, 'hammer', 'Admin menu', () => this.ui.cb.onSpawn?.());
    this.spawnRow.b.hidden = true;

    // Leave, apart: asks once, Stay first
    const box = el('div', 'pm-leavebox', win);
    this.leave = row(box, 'exit', 'Leave the match', () => this._ask(true), ' pm-leave');
    const ask = (this.askEl = el('div', 'pm-ask', box));
    ask.hidden = true;
    ask.setAttribute('role', 'group');
    el('b', 'pm-ask-q', ask, 'Leave the match?');
    el('span', 'pm-ask-s', ask, 'A bot takes your place.');
    const btns = el('div', 'pm-ask-btns', ask);
    const choice = (cls, label, i, run) => {
      const b = button(cls, btns);
      b.textContent = label;
      b.addEventListener('pointerenter', () => this._pick(i));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.ui.sound('ui_click');
        run();
      });
      return b;
    };
    this.stayBtn = choice('pm-stay', 'Stay', 0, () => this._ask(false));
    this.goBtn = choice('pm-go', 'Leave', 1, () => this.ui.cb.onLeave());

    this.reports = new Reports(root, (cmd) => this.ui.cb.onChatSend(cmd));

    // captured before input.js, which would otherwise take Enter for the chat
    window.addEventListener('keydown', (e) => this._key(e), true);
    // (the desktop game's Esc, as a press of ours that the mouse may be taken back on)
    window.oneshotEsc = () => {
      if (this.root.hidden || performance.now() - this.shownAt < 350 || this._covered) return;
      if (this.asking) return this._ask(false);
      if (!this.reports.root.hidden) return this.reports.show(false);
      this.ui.cb.onResume();
    };
    // with the field notes up, a click off them only closes them (like any other modal's backdrop): taken before the
    // rows or the resume below see it
    root.addEventListener(
      'click',
      (e) => {
        if (!this.ui.fieldNotes?.visible || e.target.closest('.bkn')) return;
        e.stopPropagation();
        e.preventDefault();
        this.ui.fieldNotes.hide();
      },
      true,
    );
    // clicking anywhere off it resumes (keeps the user gesture for pointer lock)
    root.addEventListener('click', (e) => {
      if (e.target.closest('.pm-win, .rpt')) return;
      this.ui.sound('ui_click');
      this.ui.cb.onResume();
    });
  }

  // the game we are in: { code, name, inviteOnly, difficulty } (null: none), and its invite link
  setRoom(room, link) {
    this.room = room;
    this.ui.invitePanel.set(room, link);
    this._sync();
  }

  // what is played, where, and how long there is of it left
  _sync() {
    const t = this.ui.cb.onWhat?.() || '';
    if (this.sub.textContent !== t) this.sub.textContent = t;
  }

  // the row that Enter opens: hovered, or moved to with the arrow keys (hidden rows are stepped over)
  select(i, sound = true) {
    if (i < 0) return;
    if (this.asking && this.rows[i] !== this.leave) this._ask(false); // (moved off the question: it is put away)
    if (i === this.sel) return;
    this.rows[this.sel]?.b.classList.remove('on');
    this.sel = i;
    this.rows[i].b.classList.add('on');
    if (sound) this.ui.sound('ui_hover');
  }

  // up or down a row; the ends stop it (one up from the first is not Leave)
  _step(d) {
    for (let i = this.sel + d; i >= 0 && i < this.rows.length; i += d) if (!this.rows[i].b.hidden) return this.select(i);
  }

  // Leave pressed: the question up in its place, Stay picked; or put away again
  _ask(on) {
    on = !!on;
    if (on === this.asking) return;
    this.asking = on;
    this.root.classList.toggle('asking', on);
    this.leave.b.hidden = on;
    this.askEl.hidden = !on;
    if (on) {
      this._pick(0, false);
    }
  }

  _pick(i, sound = true) {
    const moved = i !== this.pick;
    this.pick = i;
    this.stayBtn.classList.toggle('on', i === 0);
    this.goBtn.classList.toggle('on', i === 1);
    if (sound && moved) this.ui.sound('ui_hover');
  }

  // a panel opened from here, or the chat, has the keys
  get _covered() {
    return this.ui.isTyping() || !!this.ui.root.querySelector('.layer-modal > :not([hidden])');
  }

  _key(e) {
    if (this.root.hidden || this._covered) return;
    const k = e.key;
    if (this.ui.fieldNotes?.visible) {
      if (k === 'Escape' || k === 'Backspace') {
        this.ui.fieldNotes.hide();
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (this.asking) {
      if (k === 'ArrowLeft' || k === 'ArrowRight') this._pick(k === 'ArrowRight' ? 1 : 0);
      else if (k === 'ArrowUp') {
        this._ask(false);
        this._step(-1);
      } else if (k === 'Enter') {
        // (a held Enter repeats: never a way out)
        if (!e.repeat) {
          this.ui.sound('ui_click');
          if (this.pick) this.ui.cb.onLeave();
          else this._ask(false);
        }
      } else if (k !== 'ArrowDown') return;
    } else if (k === 'ArrowDown' || k === 'ArrowUp') this._step(k === 'ArrowDown' ? 1 : -1);
    else if (k === 'Enter') {
      if (!e.repeat) {
        this.ui.sound('ui_click');
        this.rows[this.sel].run();
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // a hit while the menu is up (ui.damage): the bar across the top, and the health it left
  hit() {
    if (this.root.hidden) return;
    this.hitBar.hidden = false;
    this._syncHit();
    replay(this.hitBar, 'flash');
    clearTimeout(this._hitT);
    this._hitT = setTimeout(() => (this.hitBar.hidden = true), HIT_SHOW_MS);
  }

  _syncHit() {
    const hp = this.ui.hud.c.hp;
    this.hitHp.textContent = hp >= 0 ? `${hp} health` : '';
  }

  setAdmin(on) {
    if (this.spawnRow) this.spawnRow.b.hidden = !on;
  }

  show(on) {
    on = !!on;
    if (on === !this.root.hidden) return;
    this.root.hidden = !on;
    this.ui.root.classList.toggle('paused', on);
    this.reports.show(false);
    clearInterval(this._iv);
    clearTimeout(this._hitT);
    this.hitBar.hidden = true;
    this._ask(false);
    this.ui.fieldNotes?.hide();
    if (on) {
      this.shownAt = performance.now();
      this.sel = -1;
      this.rows.forEach((r) => r.b.classList.remove('on'));
      this.select(0, false);
      this._sync();
      this._iv = setInterval(() => {
        this._sync();
        if (!this.hitBar.hidden) this._syncHit();
      }, 250);
      replay(this.root, 'in');
    } else {
      if (this.ui.splash.root.hidden) {
        if (this.ui.settingsPanel.visible) this.ui.settingsPanel.hide();
        if (this.ui.invitePanel.visible) this.ui.invitePanel.hide();
        if (this.ui.friends.visible) this.ui.friends.hide();
        if (this.ui.accountPanel.visible) this.ui.accountPanel.hide();
      }
    }
  }
}
