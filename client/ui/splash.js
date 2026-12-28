// The title screen and the way into a game: a name, then the big button (a public match with a place in it, or a new one: lobby.js
// quickMatch), Rooms or Create room (games.js). A page opened from a game's invite link (?g=CODE) shows
// that game's invitation instead, and Join goes straight into it - unless it is full or over.
import { CAMO_OF } from '../../shared/deathmatch.js';
import { getStage } from './stage.js';
import { CAN } from '../render/models/fittings.js';
import yardPic from './art/card-tdm.jpg';
import backPic from './art/lobby-back.jpg';
import brickPic from './art/card-ffa.jpg';
import bombPic from './art/card-snd.jpg';
import townPic from './art/map-oldtown.jpg';
import groundPic from './art/map-yard.jpg';
import worksPic from './art/map-brickworks.jpg';
import { Channel } from './channel.js';
import { pvpInfo, dashesOf, rankName, GUNS, SIDEARMS, CAMOS, PERKS } from '../../shared/pvp.js';
import { FIT } from '../../shared/defs/mods.js';
import { partIn } from '../../shared/attach.js';
import { rankIcon } from './ranks.js';
import { Armory } from './armory.js';
import { dropTip } from './unlocks.js';
import { ProfilePage } from './profilepage.js';
import { GAME } from '../../shared/brand.js';
import { el, svgEl, lsGet, lsSet, button, replay } from './dom.js';
import { glyph, itemIcon } from './icons.js';
import { RoomList, MapPreview } from './lobbyrooms.js';
import './ux-lobby.css';
import './ux-room.css';
import { kitAt, onKit } from '../net/pvpkit.js';
import { GameBrowser, GameCreator, gameText, seatsText } from './games.js';
import { linkedCode, gameInfo, listGames, getLeaderboard, quickMatch } from '../net/lobby.js';
import { accountState, onAccountChange, refreshAccount } from '../net/account.js';
import { playingFriends, unreadCount, onSocialChange } from '../net/friends.js';
import { fetchProgress, lastProgress, onProgress } from '../net/progress.js';
import { releaseStage, lobbyRef } from './picker.js';
import { fetchRecord } from '../net/pvprecord.js';
import { num } from './format.js';

// the count on a button (unread messages): '' hides it
function setBadge(b, n) {
  b.hidden = !n;
  b.textContent = n > 99 ? '99+' : n ? String(n) : '';
}

// the maps to pick from, and what is played on each (on: which of the two yards)
const GROUNDS = [
  { id: 'town', name: 'Lantern Steps', pic: townPic, modes: ['snd'] },
  { id: 'yard', name: "Breaker's Yard", pic: groundPic, modes: ['tdm', 'ffa'], on: 0 },
  { id: 'brick', name: 'The Brickworks', pic: worksPic, modes: ['tdm', 'ffa'], on: 1 },
];
// what the big button goes into (shared/deathmatch.js MODES)
const TILES = [
  { id: 'snd', name: 'Search and Destroy', sub: '8 v 8 · Lantern Steps', pic: bombPic },
  { id: 'tdm', name: 'Team Deathmatch', sub: '6 v 6 · first team to 75', pic: yardPic },
  { id: 'ffa', name: 'Free-for-all', sub: 'Everybody for themselves · first to 25', pic: brickPic },
];

// the game's own mark: a round, head on, in a ring of sights
const EMBLEM = '<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="60" cy="60" r="42" stroke-width="5"/><circle cx="60" cy="60" r="27" stroke-width="2" opacity=".6"/><path d="M60 4V34M60 86V116M4 60H34M86 60H116" stroke-width="5"/></g><path d="M60 41c7 7 10 14 10 22v14H50V63c0-8 3-15 10-22z" fill="#ffb02e"/><path d="M50 80h20v5H50z" fill="#ffb02e" opacity=".7"/></svg>';

export class Splash {
  constructor(ui, parent) {
    this.ui = ui;
    const root = (this.root = el('div', 'splash wr', parent));
    root.hidden = true;
    // the walk around the valley behind it (game/menutour.js) fades to black through this at every cut
    this.cut = el('div', 'sp-cut', root);
    this.cutK = 0;
    const back = el('img', 'lby-back', root);
    back.src = backPic;
    back.alt = '';
    el('div', 'sp-shade', root); // (the menu's side of the screen, darkened)
    el('div', 'ov-vignette', root);
    el('div', 'sp-fog', root);
    el('div', 'grain', root);
    el('div', 'scratches', root);

    // The lobby, in one page laid out in the flow (ux-lobby.css): a bar across the top
    // (the name, the tabs, Friends and Settings), and under it two pages - Play and Rooms - with a quiet "More" row for the rest. Nothing is pinned to a corner, so nothing can land on anything else
    // at any zoom; when it all cannot fit, the page scrolls down.
    const page = (this.page = el('div', 'sp-page', root));
    const top = el('div', 'sp-top', page);
        const logo = el('h1', 'logo', top);
    logo.setAttribute('aria-label', GAME.name);
    const l1 = el('div', 'logo-1', logo);
    [...GAME.top].forEach((ch, i) => {
      const s = el('span', 'lg-ch' + (i === 3 ? ' flick-a' : i === 5 ? ' flick-b' : ''), l1, ch);
      s.setAttribute('aria-hidden', 'true');
    });
    const l2 = el('div', 'logo-2', logo);
    el('i', 'logo-rule', l2);
    const l2t = el('span', 'logo-2t', l2, GAME.bottom);
    el('i', 'logo-rule', l2);
    const nav = (this.nav = el('nav', 'lby-nav', top));
    nav.setAttribute('aria-label', 'Lobby');
    const chip = el('div', 'lby-chip', top); // (who you are: the badge, the name and the way to the next rank)
    const tools = el('div', 'sp-tools', top);
    const tile = (parent, icon, text, fn, cls = '') => {
      const b = button('btn btn-ghost sp-tile' + (cls ? ' ' + cls : ''), parent);
      svgEl('i', 'btn-ico', b, glyph(icon));
      const t = el('span', 'sp-tile-t', b, text);
      b.addEventListener('click', fn);
      b.txt = t;
      return b;
    };
    // Friends (signed in only): how many of them are playing, and the messages nobody has read
    this.friendsBtn = tile(tools, 'people', '', () => this.setPage('friends'), 'sp-icon sp-friends');
    this.friendsTxt = this.friendsBtn.txt;
    this.friendsBadge = el('b', 'sp-badge', this.friendsBtn, '');
    this.friendsBadge.hidden = true;
    onSocialChange(() => this._syncFriends());
    // Settings (Keys & controls is a tab in it)
    const gear = tile(tools, 'gear', '', () => this.setPage('settings'), 'sp-icon sp-settings');
    gear.title = 'Settings, and Keys & controls';
    gear.setAttribute('aria-label', 'Settings');
    // (the desktop game: its window has no cross of its own)
    if (window.oneshot) {
      const out = tile(tools, 'xmark', '', () => window.oneshot.quit(), 'sp-icon sp-quit');
      out.title = 'Leave the game';
      out.setAttribute('aria-label', 'Leave the game');
    }
    // down the left, the other pages, a picture each; over the page itself, the ways into a match (both always there)
    const side = el('div', 'wr-side', page);
    const strip = el('div', 'wr-tabs', page);
    const main = (this.main = el('div', 'sp-main', page));
    // two pages: Play (what to play, who you are standing in the middle, what you carry) and Rooms (the list, and the map)
    const pagePlay = el('div', 'lby-page play', main);
    const hero = (this.hero = el('div', 'lby-hero', page));
    this.heroView = el('div', 'lby-hero-v', hero);
    // what you have done so far, under them: the way to the rest of it is the profile
    this.heroStats = button('lby-stats', hero);
    this.heroStats.title = 'Your stats';
    this.heroStats.addEventListener('click', () => {
      this.profile.tab = 'info';
      this.setPage('profile');
    });
    this.heroStats.hidden = true;
    const colPlay = el('div', 'lby-play', pagePlay);
    const pageRooms = el('div', 'lby-page rooms', main);
    const colRooms = el('div', 'lby-col lby-mid', pageRooms);
    const colSide = el('div', 'lby-col lby-side', pageRooms);
    this.profile = new ProfilePage(ui, main);
    this.pages = { play: pagePlay, rooms: pageRooms, profile: this.profile.root };
    this.pageOn = 'play';

    // the invitation, on a page opened from a game's link
    const inv = (this.invite = el('div', 'sp-invite', colPlay));
    inv.hidden = true;
    this.invKicker = el('div', 'sp-inv-k', inv, 'You are invited to');
    this.invName = el('div', 'sp-inv-name', inv, '');
    this.invMeta = el('div', 'sp-inv-meta', inv, '');

    this.preview = new MapPreview(colSide);
    // what to play, ticked: any of the modes on any of the maps
    const pick = (this.modes = el('div', 'qj', colPlay));
    const banner = el('div', 'qj-top', pick);
    banner.style.backgroundImage = `url(${townPic})`;
    el('b', '', banner, 'Quick join');
    this.qjSub = el('span', '', banner, '');
    let kept = {};
    try {
      kept = JSON.parse(lsGet('stn.quick', '') || '{}') || {};
    } catch {}
    this.want = { modes: new Set(TILES.map((t) => t.id).filter((id) => !kept.modes?.length || kept.modes.includes(id))), maps: new Set(GROUNDS.map((t) => t.id).filter((id) => !kept.maps?.length || kept.maps.includes(id))) };
    if (!this.plans().length) for (const [k, l] of [['modes', TILES], ['maps', GROUNDS]]) l.forEach((t) => this.want[k].add(t.id));
    const colM = el('div', 'qj-modes', pick), colG = el('div', 'qj-maps', pick);
    el('h3', '', colM, 'Mode');
    const gh = el('h3', '', colG, 'Map');
    const all = button('qj-all', gh, 'Select all');
    all.addEventListener('click', () => (TILES.forEach((t) => this.want.modes.add(t.id)), GROUNDS.forEach((t) => this.want.maps.add(t.id)), this._keepWant()));
    const grid = el('div', 'qj-grid', colG);
    const box = (b, set, id) => {
      b.setAttribute('role', 'checkbox');
      b.addEventListener('click', () => (set.has(id) ? set.delete(id) : set.add(id), this._keepWant()));
      return { b, set, id };
    };
    this.boxes = [
      ...TILES.map((t) => {
        const b = button('qj-mode', colM);
        el('i', 'qj-box', b);
        const x = el('span', '', b);
        el('b', '', x, t.name);
        el('em', '', x, t.sub);
        return box(b, this.want.modes, t.id);
      }),
      ...GROUNDS.map((t) => {
        const b = button('qj-map', grid);
        b.style.backgroundImage = `url(${t.pic})`;
        el('b', '', b, t.name);
        el('i', 'qj-box', b);
        el('em', '', b, t.modes.map((m) => ({ snd: 'S&D', tdm: 'TDM', ffa: 'FFA' }[m])).join(' · '));
        return box(b, this.want.maps, t.id);
      }),
    ];

    // under the cards: what you take in, and the big button
    const foot = el('div', 'lby-go', colPlay);
    const form = (this.form = el('form', 'sp-join', foot));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this._join();
    });
    form.id = 'sp-form';
    this.joinBtn = el('button', 'btn btn-blood sp-joinbtn', form);
    this.joinBtn.type = 'submit';
    const jt = el('span', 'sp-jb-text', this.joinBtn);
    this.joinTxt = el('span', 'sp-jb-t', jt, 'Quick join');
    this.joinSub = el('span', 'sp-jb-sub', jt, '');
    svgEl('i', 'btn-ico sp-go', this.joinBtn, glyph('arrowRight'));
    // who that is, in the bar across the top; the badge opens the profile
    this.cardBadge = button('lby-badge', chip);
    this.cardBadge.title = 'Your profile';
    this.cardBadge.setAttribute('aria-label', 'Your profile');
    this.cardBadge.addEventListener('click', () => this.setPage('profile'));
    const ct = el('div', 'lby-chip-t', chip);
    const as = el('p', 'sp-as', ct);
    this.cardRank = el('b', 'lby-rank', ct, '');
    this.stripBar = el('i', '', el('div', 'lby-chip-b', ct));
    this.cardXp = el('span', 'lby-xp', ct, '');
    this.name = el('input', 'sp-as-v sp-as-name', as);
    this.name.setAttribute('form', form.id); // (Enter in it is Play)
    this.name.type = 'text';
    this.name.maxLength = 16;
    this.name.autocomplete = 'off';
    this.name.spellcheck = false;
    this.name.setAttribute('aria-label', 'Your name');
    let saved = lsGet('stn.name', '');
    if (!saved) saved = 'Player' + String(100 + ((Math.random() * 900) | 0));
    this.name.value = saved.slice(0, 16);
    // kept as it is typed, not only on Join: a name outlives a tab closed, or a full server, before the first run
    this.name.addEventListener('input', () => {
      lsSet('stn.name', this._typedName());
      this._syncAs();
    });
    this.name.addEventListener('click', () => {
      if (this.name.readOnly) this.setPage('account');
    });
    this.name.addEventListener('blur', () => this._syncAs());
    // what they go into a match with, and the way to change it
    const kitCard = (this.kitCard = button('lby-kit', foot));
    kitCard.title = 'Your guns, and what is on them';
    kitCard.addEventListener('click', () => this.armory.show('inv'));
    this.kitGun = el('i', 'lby-gun', kitCard);
    el('span', 'lby-h', kitCard, 'Inventory');
    this.kitName = el('b', '', kitCard, '');
    this.kitSub = el('span', 'lby-kit-sub', kitCard, '');
    onKit(() => this._syncKit());

    // the other ways in
    const alt = el('div', 'sp-alt', colPlay);
    this.quickAlt = tile(alt, 'bolt', 'Quick join', () => this.playPvp());
    this.armBtn = tile(alt, 'star', 'Inventory', () => this.armory.show('inv'));
    this.armBtn.title = 'Your PvP rank, and the guns and camos it has opened';
    this.armBadge = el('i', 'sp-rank');
    this.armBtn.prepend(this.armBadge);
    onProgress((v) => {
      this._syncRank(v);
      this._syncWho();
    });
    this.browseBtn = tile(alt, 'search', 'Browse', () => this.setPage('rooms'));
    this.browseN = el('b', 'sp-count', this.browseBtn, '');
    tile(alt, 'plus', 'Create', () => this.setPage('create'));

    // Who you are, in one card (account.js, progress.js): a guest is asked to sign in, once; signed in, the name
    // (the way to the account), the level and the XP to the next, and the runs on the record
    const who = (this.who = el('div', 'sp-who', this.profile.side));
    this.avatar = el('span', 'sp-av', who, '?');
    this.avatar.setAttribute('aria-hidden', 'true');
    const wt = el('div', 'sp-who-txt', who);
    this.whoName = button('sp-who-nm', wt, '');
    this.whoName.addEventListener('click', () => this.setPage('account'));
    this.whoSub = el('div', 'sp-who-sub', wt, '');
    this.xp = el('div', 'sp-xp', wt);
    this.xpFill = el('i', '', this.xp);
    this.xp.hidden = true;
    this.signBtn = button('btn btn-ghost sp-sign', who, 'Sign in');
    this.signBtn.title = 'Sign in or make an account: stats kept on the server, friends';
    this.signBtn.addEventListener('click', () => this.setPage('account'));
    // ...and their things under it: the level and the perks to pick (lit while one is waiting), the loadout, the
    // achievements. A guest who has played sees them too, as quiet links: what this browser has kept for them.
    const mine = (this.mine = el('div', 'sp-mine', this.profile.side));
    this.mineL = el('span', 'sp-mine-l', mine, 'Saved in this browser');

    this.err = el('div', 'sp-err', colPlay, '');
    this.err.hidden = true;
    this.channel = null;
    this.rooms = new RoomList(colRooms, this, () => this.setPage('create'), (g) => this.preview.look(g));
    this.channel = new Channel(this.rooms.root, () => ({ name: this.playerName(), level: pvpInfo(lastProgress()?.pvp?.xp || 0).level }));
    // the bar's tabs
    nav.remove();
    const go = (id, b) => (b.addEventListener('click', () => this.setPage(id)), [id, b]);
    const quick = button('wr-quick', side);
    quick.innerHTML = EMBLEM;
    el('b', '', quick, 'Quick play');
    this.quickSub = el('span', '', quick, '');
    quick.addEventListener('click', () => this.playPvp());
    this.pageTabs = Object.fromEntries([
      ...[['play', 'Quick join'], ['rooms', 'Room list'], ['create', 'Create room']].map(([id, text]) => go(id, button('wr-tab', strip, text))),
      ...[['shop', 'Shop', townPic], ['inv', 'Inventory', brickPic], ['profile', 'Profile', yardPic], ['ranking', 'Ranking', yardPic], ['achievements', 'Medals', bombPic]].map(([id, text, pic]) => {
        const b = button(`wr-tile t-${id}`, side);
        el('i', '', b).style.backgroundImage = `url(${pic})`;
        svgEl('em', '', b, id === 'shop' ? itemIcon(GUNS[8].gun) : id === 'inv' ? itemIcon(GUNS[0].gun) : glyph({ profile: 'person', ranking: 'trophy', achievements: 'star' }[id]));
        el('b', '', b, text);
        if (id === 'shop' || id === 'inv') return b.addEventListener('click', () => this.armory.show(id)), [id, b];
        return go(id, b);
      }),
    ]);
    // along the foot: the server and who is on it, and your friends
    const footBar = el('div', 'wr-foot', page);
    this.footL = el('span', 'wr-serv', footBar, '');
    el('span', 'wr-note', footBar, 'Bots fill every empty place');
    footBar.append(this.friendsBtn);
    page.append(this.err);
    this.armory = new Armory(root); // the shop and the inventory, over all of it
    foot.append(kitCard, form);

    onAccountChange(() => {
      this._syncAccount();
      this._syncFriends();
    });

    this.browser = new GameBrowser(ui, root, this);
    this.creator = new GameCreator(ui, root, this);
    this.code = ''; // the game this page was opened for (its invite link)
    this.game = null; // ...as the server last described it
    this.gone = false; // ...and it is not there (any more)
    this.offline = false;
    this.joining = false;
    // the panels that are pages here (setPage): each laid over the room under the bar, whichever way it was opened
    new ResizeObserver(() => this._place()).observe(main);
    window.addEventListener('resize', () => this._place());
    queueMicrotask(() => {
      const seen = new MutationObserver(() => this._docked());
      for (const p of Object.values(this.docks())) {
        p.root.classList.add('dockable');
        seen.observe(p.root, { attributes: true, attributeFilter: ['hidden'] });
      }
    });
    this.setPage('rooms');
    this.next = ''; // a game to go on into once this is up (a friend's, picked in another game: FriendsPanel.join)
    this.boardRequest = 0;
    this.boardClose = null;
  }

  async _showLeaderboard() {
    if (this.ui.boardOpen) return;
    const request = ++this.boardRequest;
    this.boardClose = this.ui.board.onClose;
    this.ui.board.onClose = () => this._hideLeaderboard();
    this.ui.board.setLobbyMode(true);
    this.ui.setBoard(null);
    this.ui.setBoardOpen(true);
    try {
      const data = await getLeaderboard();
      if (request === this.boardRequest && this.ui.boardOpen && !this.root.hidden) this.ui.setBoard(data);
    } catch (err) {
      if (request === this.boardRequest && this.ui.boardOpen && !this.root.hidden) this.ui.board.setError(err.message || 'Could not load the leaderboard.');
    }
  }

  _hideLeaderboard() {
    this.boardRequest++;
    this.ui.setBoardOpen(false);
    this.ui.setBoard(null);
    this.ui.board.setLobbyMode(false);
    this.ui.board.onClose = this.boardClose;
    this.boardClose = null;
  }

  _typedName() {
    return this.name.value.replace(/\s+/g, ' ').trim().slice(0, 16);
  }

  // Signed in, the name is the account's (the server plays them under it whatever is typed): the field shows it and
  // takes no typing. Signed out again, the name typed before comes back (it stayed in storage all along).
  _syncAccount() {
    const user = accountState().user;
    if (user) {
      if (!this.name.readOnly) this.guestName = this._typedName(); // (a made-up one is not in storage until a join)
      this.name.value = user.username;
      this.name.readOnly = true;
      this.name.classList.add('locked');
      this.name.title = "Your account's name. Sign out (Your account) to play under another.";
    } else if (this.name.readOnly) {
      this.name.readOnly = false;
      this.name.classList.remove('locked');
      this.name.title = '';
      this.name.value = (lsGet('stn.name', '') || this.guestName || '').slice(0, 16);
    }
    this._syncWho();
    this._syncAs();
  }

  // the card: a guest's one Sign in, or the account's name, level, XP and record; and the things under it
  _syncWho() {
    const user = accountState().user;
    const v = lastProgress();
    this.who.classList.toggle('on', !!user);
    this.signBtn.hidden = !!user;
    this.whoName.disabled = !user;
    this.whoName.title = user ? 'Your account: stats, last games, signing out' : '';
    const at = pvpInfo(v?.pvp?.xp || 0); // (the rank of the matches, as everywhere else)
    if (user) {
      this.avatar.textContent = (user.username || '?').slice(0, 1).toUpperCase();
      this.whoName.textContent = user.username;
      this.whoSub.textContent = v ? `${rankName(at.level)} · Level ${at.level}` : 'Your account';
      this.xp.hidden = !v;
      if (v) this.xpFill.style.width = `${Math.round(at.frac * 100)}%`;
    } else {
      this.avatar.textContent = '?';
      this.whoName.textContent = 'Playing as a guest';
      this.whoSub.textContent = 'Sign in to keep your rank, unlocks and friends.';
      this.xp.hidden = true;
    }
    // (a new guest sees only the Sign in; one who has played can still get to what this browser kept)
    const played = (v?.pvp?.xp | 0) > 0;
    this.mine.hidden = !user && !played;
    this.mine.classList.toggle('quiet', !user);
  }

  // the line under the big button: "as <name> playing <survivor>"
  _syncAs() {
    if (!this.name.value && document.activeElement !== this.name) this.name.placeholder = 'a made-up name';
    // (the field as wide as the name in it: measured, for a narrow face; the made-up name's words when it is empty)
    this.name.style.width = '0';
    const w = this.name.value ? this.name.scrollWidth : 0;
    this.name.style.width = w ? `${w + 2}px` : `${Math.max(4, (this.name.placeholder || '').length)}ch`;
    this.name.title = this.name.readOnly ? 'Your account' : 'Change your name';
  }

  // the name to play under (one is made up if the field is empty)
  playerName() {
    let name = this._typedName();
    if (!name) {
      name = 'Player' + String(100 + ((Math.random() * 900) | 0));
      this.name.value = name;
      this._syncAs();
    }
    return name;
  }

  // the invited game, while there is one to go into
  get invited() {
    return !!this.code && !this.gone;
  }

  // the panels that are pages of the lobby, by the page's name, and the tab each is under
  docks() {
    const ui = this.ui;
    return { achievements: ui.achPanel, ranking: ui.board, settings: ui.settingsPanel, friends: ui.friends, account: ui.accountPanel, create: this.creator };
  }
  _open(id, on) {
    const p = this.docks()[id];
    if (!p || p.root.hidden === !on) return;
    if (id === 'ranking') on ? this._showLeaderboard() : this._hideLeaderboard();
    else on ? p.show() : p.hide();
  }
  // where a panel goes: over the page's own room, whatever the window's size
  _place() {
    if (this.root.hidden) return;
    const r = this.main.getBoundingClientRect(), s = this.ui.root.style;
    for (const [k, v] of [['x', r.left], ['y', r.top], ['w', r.width], ['h', r.height]]) s.setProperty(`--dock-${k}`, `${v.toFixed(1)}px`);
  }
  // one of them has been opened or shut by something else (a link in another, Esc): the page goes with it
  _docked() {
    if (this.root.hidden) return;
    const D = this.docks();
    const up = Object.keys(D).filter((k) => !D[k].root.hidden);
    const other = up.find((k) => k !== this.pageOn);
    if (other) this.setPage(other);
    else if (D[this.pageOn] && !up.length) this.setPage(this.pageWas || 'rooms');
  }

  setPage(id) {
    if (this.pages[id]) this.pageWas = id;
    if (id === 'profile') this.profile.show();
    this.pageOn = id;
    dropTip();
    this.root.dataset.page = id;
    for (const k in this.docks()) if (k !== id) this._open(k, false);
    this._open(id, true);
    this._place();
    const tab = { account: 'profile' }[id] || id;
    for (const k in this.pages) this.pages[k].hidden = k !== id;
    for (const k in this.pageTabs) {
      const id = tab;
      this.pageTabs[k].classList.toggle('on', k === id);
      if (k === id) this.pageTabs[k].setAttribute('aria-current', 'page');
      else this.pageTabs[k].removeAttribute('aria-current');
    }
  }

  // who you play as, standing in the middle with the gun you take in (stage.js stand): while the lobby is up and nothing else has the stage
  async _stand() {
    const st = await getStage();
    let last = performance.now();
    cancelAnimationFrame(this.raf);
    const frame = (now) => {
      if (this.root.hidden) return;
      this.raf = requestAnimationFrame(frame);
      if (now - last < 30 || this.armory.visible || !['play', 'rooms', 'create', 'profile'].includes(this.pageOn) || this.joining) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const view = this.pageOn === 'profile' ? this.profile.view : this.heroView;
      if (st.canvas.parentNode !== view) {
        // (the last stage's, let go of when a match began, would be left standing over it)
        for (const c of view.querySelectorAll('canvas.cp-stage')) c.remove();
        view.appendChild(st.canvas);
      }
      const w = view.clientWidth;
      const h = view.clientHeight;
      const ref = lobbyRef();
      if (w < 10 || h < 10 || ref === null) return;
      const k = kitAt(lastProgress()?.pvp?.xp || 0);
      const g = GUNS[k.gun];
      st.stand(ref, w, h, dt, { gun: g.gun, fit: (partIn(k.parts, 'optic') ? FIT.DOT : 0) | (partIn(k.parts, 'muzzle') === 1 ? CAN : 0) | (k.parts << 8), skin: CAMOS[k.camo].item || (g.plain ? 0 : CAMO_OF[0]), level: pvpInfo(lastProgress()?.pvp?.xp || 0).level, close: true });
    };
    if (!this.root.hidden) this.raf = requestAnimationFrame(frame);
  }

  // every mode ticked that can be played on a map that is: [mode, on]
  plans() {
    return TILES.filter((t) => this.want.modes.has(t.id)).flatMap((t) => GROUNDS.filter((q) => this.want.maps.has(q.id) && q.modes.includes(t.id)).map((q) => [t.id, q.on]));
  }
  _keepWant() {
    lsSet('stn.quick', JSON.stringify({ modes: [...this.want.modes], maps: [...this.want.maps] }));
    this._syncBtn();
  }

  _join() {
    if (this.invited) this.join(this.code);
    else this.playPvp();
  }

  // the big button: the server finds a match with a place in it, or starts one, and we go in by its code
  // mode: one kind of match, on any map; else one of what is ticked
  async playPvp(mode = '') {
    if (this.joining || this.finding) return;
    const plans = this.plans(), plan = typeof mode === 'string' && mode ? [mode] : plans[Math.floor(Math.random() * plans.length)];
    if (!plan) return this.setPage('play');
    this.finding = true;
    this.err.hidden = true;
    this._syncBtn();
    try {
      const g = await quickMatch(...plan);
      this.finding = false;
      if (!this.root.hidden) this.join(g.code);
    } catch (err) {
      this.finding = false;
      this.setError(err.message || 'No match could be found');
    }
  }

  // code: the game to go into; '' for a quick join
  join(code) {
    if (this.joining || this.finding) return;
    if (code && code === this.code && this.game?.full) return;
    const name = this.playerName();
    if (!accountState().user) lsSet('stn.name', name); // (the guest name: an account's own is not one to keep)
    this.joining = true;
    this.err.hidden = true;
    this.root.classList.add('joining');
    this._syncBtn();
    this.ui.cb.onJoin(name, code);
  }

  setJoinNote(text) {
    if (!this.joining || !text) return;
    this.joinSub.textContent = text;
  }

  _syncBtn() {
    const full = this.invited && !!this.game?.full;
    this.joinBtn.disabled = this.joining || this.finding || full || (!this.invited && !this.plans().length);
    this.modes.hidden = this.invited;
    for (const { b, set, id } of this.boxes) {
      b.classList.toggle('on', set.has(id));
      b.setAttribute('aria-checked', String(set.has(id)));
      b.disabled = this.joining || this.finding;
    }
    // (a map with none of the ticked modes on it is dimmed)
    this.boxes.forEach(({ b, id }) => b.classList.toggle('off', GROUNDS.some((g) => g.id === id && !g.modes.some((m) => this.want.modes.has(m)))));
    const n = this.plans().length, names = TILES.filter((t) => this.plans().some(([m]) => m === t.id)).map((t) => t.name), what = names.length === TILES.length ? 'Any mode' : names.join(' or ') || 'Nothing to play';
    this.qjSub.textContent = n ? 'You go into a match with a place in it, or a new one' : 'Pick a mode and a map it is played on';
    this.joinTxt.textContent = this.finding ? 'Finding…' : this.joining ? 'Joining…' : !this.invited ? 'Quick join' : full ? 'Game full' : 'Join game';
    this.joinSub.textContent = this.finding ? 'Looking for a match with a place in it' : this.joining ? 'Loading the world…' : this.invited ? (full ? 'Every seat is taken' : this.game ? `Into ${this.game.name}` : 'Into the game you were sent') : what;
    this.quickSub.textContent = this.finding ? 'Finding a match…' : this.joining ? 'Loading…' : what;
    this.quickAlt.hidden = !this.invited; // (without an invitation, the big button is that)
  }

  // the Friends button (signed in only) says how many of them are in a game, and counts the messages nobody has read
  _syncFriends() {
    const on = !!accountState().user;
    const n = on ? playingFriends().length : 0;
    const unread = on ? unreadCount() : 0;
    this.friendsBtn.hidden = !on;
    this.friendsTxt.textContent = n ? String(n) : '';
    this.friendsBtn.classList.toggle('lit', n > 0);
    setBadge(this.friendsBadge, unread);
    const parts = [n ? `${n} playing` : '', unread ? `${unread} new message${unread === 1 ? '' : 's'}` : ''].filter(Boolean);
    this.friendsBtn.title = parts.length ? `Friends · ${parts.join(' · ')}` : 'Friends';
    this.friendsBtn.setAttribute('aria-label', this.friendsBtn.title);
  }

  // the loadout's card: the gun, the sidearm and the camo, as far as the level goes
  _syncKit() {
    const k = kitAt(lastProgress()?.pvp?.xp || 0);
    this.kitGun.innerHTML = itemIcon(GUNS[k.gun].gun);
    this.kitName.textContent = GUNS[k.gun].name;
    this.kitSub.textContent = `${SIDEARMS[k.side].name} · ${CAMOS[k.camo].name} · ${PERKS[k.perk].name}`;
  }

  // the PvP rank's badge, on the card and the loadout's button
  _syncRank(v) {
    const xp = v?.pvp?.xp || 0, now = `${xp} ${v?.pvp?.dinar} ${v?.pvp?.own?.length}`;
    if (now === this.rankOn) return;
    this.rankOn = now;
    this.armBadge.innerHTML = rankIcon(pvpInfo(xp).level, dashesOf(xp));
    this.armBtn.querySelector('.btn-ico')?.remove();
    const at = pvpInfo(xp);
    this.cardBadge.innerHTML = rankIcon(at.level, dashesOf(xp));
    this.cardRank.textContent = rankName(at.level);
    this.cardXp.textContent = `Level ${at.level}${at.need ? ` · ${at.into} / ${at.need} XP` : ''} · ${num(v?.pvp?.dinar || 0)} Dinar`;
    this.stripBar.style.width = `${Math.round(at.frac * 100)}%`;
    this.profile.sync();
    this._syncKit();
  }


  _syncInvite() {
    this.invite.hidden = !this.code;
    if (!this.code) return;
    const g = this.game;
    this.invite.className = 'sp-invite' + (this.gone ? ' gone' : g?.full ? ' full' : '');
    if (this.gone) {
      this.invKicker.textContent = 'Your invitation';
      this.invName.textContent = 'That game has ended';
      this.invMeta.textContent = 'Play PvP, or find another under Browse games.';
    } else if (!g) {
      this.invKicker.textContent = 'You are invited to';
      this.invName.textContent = this.offline ? 'A game on this server' : 'Finding the game…';
      this.invMeta.textContent = `Code ${this.code}`;
    } else {
      this.invKicker.textContent = 'You are invited to';
      this.invName.textContent = g.name;
      const parts = [`${seatsText(g)} players`, gameText(g)];
      if (g.inviteOnly) parts.push('Invite only');
      this.invMeta.textContent = g.full ? `Full · ${seatsText(g)} · a seat may free up, or pick another game` : parts.join(' · ');
    }
  }

  setError(text) {
    this.joining = false;
    this.root.classList.remove('joining');
    this.err.textContent = text || 'Connection failed';
    this.err.hidden = !text;
    this._syncBtn();
    replay(this.err, 'shake');
    if (text) this._poll(); // (a full or ended game: show it as it is now)
  }

  async _poll() {
    try {
      if (this.code && !this.gone) {
        // (a game that has ended does not come back: no asking again, which an address can only do so often)
        try {
          this.game = await gameInfo(this.code);
          this.gone = false;
        } catch (err) {
          if (err.status !== 404) throw err;
          this.game = null;
          this.gone = true;
        }
      }
      const lobby = await listGames();
      // (the server was not there when the page asked who it is signed in as: asked again now it is)
      const acct = accountState();
      if (!acct.ready || acct.offline) refreshAccount();
      if (this.root.hidden) return;
      this.offline = false;
      this.creator.setLimits(lobby.maxPlayers, lobby.defaultPlayers);
      // (the public games, the ones Browse lists)
      const open = Array.isArray(lobby.list) ? lobby.list.length : 0;
      this.rooms.set(lobby.list);
      this.footL.textContent = `Server online · ${open ? `${open} match${open === 1 ? '' : 'es'} on` : 'no matches on yet'}`;
      this.browseN.textContent = open ? String(open) : '';
      this.browseBtn.title = open ? `${open} public game${open === 1 ? '' : 's'} to pick from` : 'No public games right now';
    } catch {
      if (this.root.hidden) return;
      this.browseN.textContent = '';
      this.footL.textContent = 'The server is not answering';
      this.rooms.set([], true);
      this.offline = true;
    }
    this._syncInvite();
    this._syncBtn();
  }

  // the runs on the record (records.js) are in the card
  syncRecord() {
    this._syncWho();
  }

  // How far across the screen the middle of the open part beside the menu is (where Renderer.setCenter puts the
  // scene's): half way when the menu takes the whole width (a narrow screen: the scene is behind it)
  _measure() {
    if (this.root.hidden) return;
    const w = window.innerWidth;
    const right = this.main.getBoundingClientRect().right;
    this.sceneX = right > 0 && right < w * 0.65 ? (right + w) / 2 / w : 0.5;
    // (where the menu ends: the lobby's panels open as a sheet beside it, ux-splash.css, the account's included)
    this.ui.root.style.setProperty('--sp-edge', `${Math.round(Math.max(0, right))}px`);
  }

  // the cut between two shots of the walk behind: 0 shows the scene, 1 is black
  setCut(k) {
    k = Math.round(k * 100) / 100;
    if (k === this.cutK) return;
    this.cutK = k;
    this.cut.style.opacity = String(k);
  }

  show() {
    this.root.hidden = false;
    this.joining = false;
    this.root.classList.remove('joining');
    const code = linkedCode();
    if (code !== this.code) {
      this.code = code;
      this.game = null;
      this.gone = false;
      if (code) this.setPage('play');
    }
    this._syncInvite();
    this._syncBtn();
    this._syncAccount();
    this._syncFriends();
    this._syncRank(lastProgress());
    fetchProgress().catch(() => {}); // (what the run just played earned: the button says if a pick is waiting)
    this.syncRecord();
    this._syncStats();
    this._stand().catch((err) => console.warn('lobby: nobody to draw', err)); // (the lobby works without)
    this._measure();
    replay(this.root, 'in');
    this._place();
    clearInterval(this._iv);
    this._poll();
    this._iv = setInterval(() => this._poll(), 3000);
    this.preview.run(true);
    this.channel.run(true);
    if (this.next) {
      const code = this.next;
      this.next = '';
      setTimeout(() => !this.root.hidden && this.join(code), 0);
    }
  }

  // the four numbers under the soldier
  async _syncStats() {
    try {
      const t = (await fetchRecord()).total;
      this.heroStats.hidden = !t?.matches;
      if (!t?.matches) return;
      this.heroStats.textContent = '';
      for (const [v, k] of [[(t.kills / Math.max(1, t.deaths)).toFixed(2), 'K/D'], [num(t.kills), 'Kills'], [`${Math.round((100 * t.wins) / t.matches)}%`, 'Wins'], [`${Math.round((100 * t.heads) / Math.max(1, t.kills))}%`, 'Headshots']]) {
        const c = el('span', '', this.heroStats);
        el('b', '', c, v);
        el('i', '', c, k);
      }
    } catch {
      this.heroStats.hidden = true;
    }
  }

  hide() {
    if (this.ui.boardOpen && this.ui.board.lobbyMode) this._hideLeaderboard();
    this.root.hidden = true;
    this.preview.run(false);
    this.channel.run(false);
    clearInterval(this._iv);
    this._iv = 0;
    this.joining = false;
    this.browser.hide();
    this.creator.hide();
    this.setPage('rooms');
    this.armory.hide();
    import('./gunstage.js').then((m) => m.dropGunStage()); // (a match makes its own, if it is asked for)
    releaseStage(); // (the picker's renderer: not needed in play)
  }
}
