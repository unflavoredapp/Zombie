// The frame round every page of the lobby (splash.js): the band along the top with who you are and the six icons, the pictures down the left, and the two
// bars along the foot, each of which opens upward - the channel, and who is about. Its look is ux-front.css; its pictures are drawn from the game's own
// soldiers (scripts/bake-front.mjs).
import { GM } from '../../shared/gm.js';
import { pvpInfo, dashesOf, rankName } from '../../shared/pvp.js';
import { MODES } from '../../shared/deathmatch.js';
import { socialState, unreadCount, onSocialChange } from '../net/friends.js';
import { accountState, onAccountChange } from '../net/account.js';
import { lastProgress } from '../net/progress.js';
import { el, button, lsGet, lsSet } from './dom.js';
import { glyph } from './icons.js';
import { rankIcon } from './ranks.js';
import { picArt } from './avatars.js';
import { kitAt } from '../net/pvpkit.js';
import { EMBLEM } from './emblem.js';
import shopPic from './art/front-shop.jpg';
import invPic from './art/front-inv.jpg';
import quickPic from './art/front-quick.jpg';
import profilePic from './art/front-profile.jpg';
import rankPic from './art/front-rank.jpg';

const num = (n) => Math.round(n).toLocaleString('en-US');
const ICO = {
  mail: '<path d="M2 5h20v14H2zM2 6l10 8 10-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>',
  chat: '<path d="M12 3C6 3 2 6.4 2 10.6c0 2.4 1.4 4.5 3.6 5.9L5 21l4.6-3.2c.8.1 1.6.2 2.4.2 6 0 10-3.3 10-7.4S18 3 12 3z" fill="currentColor"/><g fill="#0b1118"><circle cx="7.5" cy="10.6" r="1.4"/><circle cx="12" cy="10.6" r="1.4"/><circle cx="16.5" cy="10.6" r="1.4"/></g>',
  out: '<path d="M14 7V3H3v18h11v-4" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M8 9.5h7V5.5L22 12l-7 6.5v-4H8z" fill="currentColor"/>',
  up: '<path d="M4 12l8-7 8 7M4 19l8-7 8 7" fill="none" stroke="currentColor" stroke-width="3"/>',
  swap: '<path d="M3 8h15l-4-4M21 16H6l4 4" fill="none" stroke="currentColor" stroke-width="2.4"/>',
};
const ico = (k) => `<svg viewBox="0 0 24 24">${ICO[k]}</svg>`;
// the channels: which rooms the list shows
export const CHANNELS = [['', 'ALL MODES', 'Channel'], ['snd', 'S&D', 'Search and Destroy'], ['tdm', 'TDM', 'Team Deathmatch'], ['ffa', 'FFA', 'Free-for-all'], ['dem', 'DEM', 'Demolition'], ['kc', 'KC', 'Kill Confirmed'], ['lock', 'LOCK', 'Lockdown']];

export class Front {
  constructor(splash, page) {
    this.s = splash;
    this.tabs = {};
    this.top(page);
    this.side(page);
    this.foot(page);
    onAccountChange(() => (this.sync(), this.friends()));
    onSocialChange(() => this.friends());
    this.friends();
  }
  // a button that opens page id
  to(id, b) {
    b.addEventListener('click', () => this.s.setPage(id));
    (this.tabs[id] ||= []).push(b);
    return b;
  }
  top(page) {
    const t = el('header', 'ft-top', page), in_ = el('div', 'ft-in', t);
    const flag = this.to('profile', button('ft-flag', in_));
    flag.title = 'Your profile';
    this.badge = el('i', '', flag);
    const me = el('div', 'ft-me', in_);
    // (their name: a guest's may be written over; an account's is not)
    const nm = el('label', 'ft-name', me);
    this.tag = el('gm-tag', '', nm, GM.trim());
    nm.append(this.s.name);
    const lv = el('div', 'ft-lv', me);
    this.lv = el('span', '', lv, 'Lv.01');
    this.pc = el('em', '', lv, '');
    this.bar = el('i', '', el('div', 'ft-bar', me));
    const two = (a, b) => {
      const c = el('div', 'ft-two', in_);
      this.to(a[1], button('', c, a[0]));
      this.to(b[1], button('', c, b[0]));
    };
    two(['Achievements', 'achievements'], ['Account', 'account']);
    this.pic = el('div', 'ft-pic', in_);
    const cash = el('div', 'ft-cash', in_);
    this.rank = el('span', '', cash, '');
    this.cash = el('b', '', cash, '0 Dinar');
    // (the way back, in the same place on every page: the list, or the room that was being looked at)
    this.home = button('ft-home', in_, 'LOBBY');
    this.home.addEventListener('click', () => this.s.back());
    const icons = el('nav', 'ft-ico', in_);
    icons.setAttribute('aria-label', 'Lobby');
    const icon = (svg, title, fn, id) => {
      const b = button('', icons);
      b.innerHTML = svg;
      b.title = title;
      b.setAttribute('aria-label', title);
      if (id) this.to(id, b);
      else b.addEventListener('click', fn);
      return b;
    };
    this.mail = icon(ico('mail'), 'Friends and messages', null, 'friends');
    icon(ico('chat'), 'Channel', () => this.open(this.bars[0]));
    icon(glyph('gear'), 'Settings', null, 'settings');
    if (window.oneshot) icon(ico('out'), 'Leave the game', () => window.oneshot.quit()).classList.add('out');
  }
  side(page) {
    const side = el('div', 'ft-side', page), ch = el('div', 'ft-ch', side), c = el('div', '', ch);
    this.chB = el('b', '', c, '');
    this.chS = el('span', '', c, '');
    const change = button('ft-change', ch);
    change.innerHTML = ico('swap');
    el('span', '', change, 'Change Channel');
    change.addEventListener('click', () => this.channel((this.at + 1) % CHANNELS.length));
    const tile = (id, text, pic) => {
      const b = this.to(id, button(`ft-tile ${id}`, side));
      b.style.backgroundImage = `url(${pic})`;
      el('b', '', b, text);
    };
    tile('shop', 'SHOP', shopPic);
    tile('inv', 'INVENTORY', invPic);
    const q = button('ft-quick', side);
    q.style.backgroundImage = `url(${quickPic})`;
    q.insertAdjacentHTML('beforeend', EMBLEM);
    el('b', '', q, 'QUICK PLAY');
    this.quickSub = el('span', '', q, '');
    q.addEventListener('click', () => this.s.playPvp(CHANNELS[this.at][0]));
    tile('profile', 'PROFILE', profilePic);
    tile('ranking', 'RANKING', rankPic);
    this.at = Math.max(0, CHANNELS.findIndex(([id]) => id === lsGet('stn.channel', '')));
  }
  // the k-th channel: its rooms in the list
  channel(k) {
    this.at = k;
    const [id, a, b] = CHANNELS[k];
    this.chB.textContent = a;
    this.chS.textContent = b;
    lsSet('stn.channel', id);
    this.s.rooms.show(id);
    this.s._syncBtn();
    // (from the shop or the settings it only changes; over the other ways into a match, it is the list one wants to see)
    if (this.s.pageOn === 'play' || this.s.pageOn === 'create') this.s.setPage('rooms');
  }
  foot(page) {
    const f = el('footer', 'ft-foot', page), in_ = el('div', 'ft-in', f);
    this.bars = [['Channel', 'Playing'], ['Friends', 'Lobby', 'Server']].map((names, k) => {
      const bar = el('section', `ft-bar${k}`, in_), box = el('div', 'ft-box', bar), row = el('div', 'ft-row', bar);
      box.hidden = true;
      const B = { bar, box, up: null, on: -1, tabs: [], views: names.map(() => el('div', 'ft-view', box)) };
      names.forEach((n, i) => {
        const b = button('', row, n);
        b.addEventListener('click', () => (B.on === i && !box.hidden ? this.shut(B) : this.open(B, i)));
        B.tabs.push(b);
      });
      B.say = el('span', 'ft-last', row, '');
      B.up = button('ft-up', row);
      B.up.innerHTML = ico('up');
      B.up.title = 'Open or shut it';
      B.up.addEventListener('click', () => (box.hidden ? this.open(B, Math.max(0, B.on)) : this.shut(B)));
      return B;
    });
    [this.chatView, this.playView] = this.bars[0].views;
    [this.friendsView, this.lobbyView, this.servView] = this.bars[1].views;
    for (const b of this.bars) this.pick(b, 0);
    document.addEventListener('pointerdown', (e) => {
      if (!this.s.root.hidden) for (const b of this.bars) if (!b.box.hidden && !b.bar.contains(e.target) && !e.target.closest?.('.ft-ico')) this.shut(b);
    });
  }
  pick(B, i) {
    B.on = i;
    B.tabs.forEach((t, k) => t.classList.toggle('on', k === i));
    B.views.forEach((v, k) => (v.hidden = k !== i));
  }
  open(B, i = 0) {
    for (const o of this.bars) if (o !== B) this.shut(o);
    this.pick(B, i);
    B.box.hidden = false;
    B.bar.classList.add('open');
    B.box.querySelector('.ft-view:not([hidden]) input')?.focus();
  }
  shut(B) {
    B.box.hidden = true;
    B.bar.classList.remove('open');
  }
  friends() {
    const { friends = [] } = socialState();
    this.people(this.friendsView, friends.map((f) => ({ l: f.level, n: f.username, at: f.status === 'playing' ? 'Playing' : f.status === 'online' ? 'Online' : '', fn: () => this.s.setPage('friends') })), accountState().user ? 'Nobody yet. Add somebody with the envelope at the top' : 'Sign in to have friends');
    const n = unreadCount();
    this.mail.classList.toggle('lit', n > 0);
  }
  // who is about: friends of yours, whoever is in the lobby, everybody in a room
  people(view, rows, none) {
    const key = JSON.stringify(rows);
    if (view.key === key) return;
    view.key = key;
    view.textContent = '';
    if (!rows.length) return void el('p', 'ft-none', view, none);
    for (const { l, n, at, fn } of rows) {
      const r = fn ? button('ft-p', view) : el('div', 'ft-p', view);
      el('i', '', r, l ? `Lv.${String(l).padStart(2, '0')}` : '');
      el('b', '', r, n);
      el('span', '', r, at || '');
      if (fn) r.addEventListener('click', fn);
    }
  }
  games(list, offline) {
    const all = list.flatMap((g) => (g.who || []).map((p) => ({ l: p.l, n: (p.g ? GM : '') + p.n, at: g.name })));
    this.people(this.playView, all, 'Nobody is playing');
    this.bars[0].tabs[1].textContent = `Playing${all.length ? ` (${all.length})` : ''}`;
    this.servView.textContent = '';
    for (const [k, v] of [['Server', offline ? 'not answering' : 'ForceFire, this PC'], ['Rooms', list.length], ['Playing', all.length], ...MODES.map((m, i) => [m.name, list.filter((g) => (g.mode | 0) === i).length])]) {
      const r = el('div', 'ft-kv', this.servView);
      el('span', '', r, k);
      el('b', '', r, String(v));
    }
  }
  // Esc: whichever bar is open, shut. False with none open
  shutAll() {
    const up = this.bars.filter((b) => !b.box.hidden);
    up.forEach((b) => this.shut(b));
    return up.length > 0;
  }
  sync(v = lastProgress()) {
    const user = accountState().user, xp = v?.pvp?.xp || 0, at = pvpInfo(xp);
    this.tag.hidden = !user?.admin;
    this.pic.innerHTML = picArt(kitAt(xp).pic);
    this.badge.innerHTML = rankIcon(at.level, dashesOf(xp));
    this.lv.textContent = `Lv.${String(at.level).padStart(2, '0')}`;
    this.pc.textContent = at.need ? `${num(at.into)} / ${num(at.need)} XP` : 'Highest level';
    this.bar.style.width = `${Math.round(at.frac * 100)}%`;
    this.rank.textContent = rankName(at.level);
    this.cash.textContent = `${num(v?.pvp?.dinar || 0)} Dinar`;
  }
}
