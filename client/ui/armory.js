// The shop and the inventory: two pages of the lobby (splash.js) with one frame. Down the left yourself, holding what is looked at; beside it what that
// gun does, and how much better or worse than the one you have (gunstats.js); on the right the cards. In the shop they are everything that is sold
// (shared/pvp.js SHOP), for the Dinar a match pays, to whoever has the level for it. In the inventory they are what is ours, and under the guns
// what goes on the one in hand. A press on a card puts it on, another takes it off. What is worn is this browser's (net/pvpkit.js); what is owned
// is the server's. In a match the deploy screen's own rows pick from what is owned (deploy.js).
import { el, svgEl, button } from './dom.js';
import { itemIcon, glyph } from './icons.js';
import { roundIcon } from './roundicon.js';
import { picArt, borderArt } from './avatars.js';
import { cardArt } from './callcards.js';
import { rankIcon } from './ranks.js';
import { num } from './format.js';
import { CLASSES } from './classes.js';
import { pvpXp } from './unlocks.js';
import { getStage } from './stage.js';
import { lobbyRef } from './picker.js';
import { ROWS, gunNumbers } from './gunstats.js';
import { CAN } from '../render/models/fittings.js';
import { FIT, ITEM, LENSES } from '../../shared/defs.js';
import { ITEM_DEFS } from '../../shared/defs/itemdefs.js';
import { CAMO_OF } from '../../shared/deathmatch.js';
import { roundSays } from '../../shared/rounds.js';
import { PARTS, PART_SLOTS, goesOn, packParts } from '../../shared/attach.js';
import { GUNS, SIDEARMS, CAMOS, ROUNDS, LIGHTS, SLOTS, EXTRAS, LISTS, SHOP, extraIn, noSale, isOpen, ownParts, partNeeds, partOpen, pvpInfo, rankName } from '../../shared/pvp.js';
import { kitAt, setKit, setExtra, setOf, setGun, onKit, challenges, owned } from '../net/pvpkit.js';
import { onProgress, lastProgress, fetchProgress, buyItem } from '../net/progress.js';
import { onAchievements, refreshAchievements } from '../net/achievements.js';
import { accountState } from '../net/account.js';
import './ux-armory.css';

const EX = 5; // the first of the places that are bought
const SIDE = CLASSES.length; // (after the classes: the sidearms)
// the pages of each: a name, and the kinds of LISTS each of its tabs holds
const PLACES = [['optic', 'Optic'], ['muzzle', 'Muzzle'], ['grip', 'Grip'], ['mag', 'Magazine'], ['round', 'Bullets'], ['camo', 'Camo'], ['light', 'Light']];
const LOOKS = [['pic', 'Avatar'], ['border', 'Border'], ['card', 'Calling card']];
const PAGES = {
  shop: [['Weapons'], ['Attachments', PLACES], ['Gear', [['extra', 'Gear'], ['slot', 'Extra slots']]], ['Character', LOOKS]],
  inv: [['Weapons'], ['Gear'], ['Character']],
};
const WORD = { gun: 'Slot 1', side: 'Slot 2', slot: 'Extra slot', extra: 'Slots 6-8', round: 'Bullets', camo: 'Camo', light: 'Light', pic: 'Avatar', border: 'Border', card: 'Calling card', optic: 'Optic', muzzle: 'Muzzle', grip: 'Grip', mag: 'Magazine' };
const NEW = new Set(['gun8', 'gun9', 'side3', 'extra8', 'extra9']); // (the last to come into the shop)
const SORTS = [['all', 'Everything'], ['can', 'I can buy now'], ['level', 'By level'], ['price', 'By price'], ['new', 'Not mine yet']];
const BAG = '<svg viewBox="0 0 24 24"><path d="M8 7V5.500a4 4 0 0 1 8 0V7" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M3 7h18v14H3z" fill="currentColor"/><path d="M8 11h8" stroke="#0a121a" stroke-width="2"/></svg>';
const COIN = '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" fill="currentColor"/><path d="M8 6h4.500a6 6 0 0 1 0 12H8zM10.500 8.500v7h2a3.500 3.500 0 0 0 0-7z" fill="#0a121a"/></svg>';
const PISTOL = '<svg viewBox="0 0 24 24"><path d="M2 6h19v5h-9l-1 3H8l-2 6H2l2-7-2-2z"/></svg>';
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const dot = (k) => `<span class="ar-dot" style="--c:${hex(LENSES[LIGHTS[k].lens] || 0xfff6dc)}"></span>`;
const THROWN = [ITEM.CLAYMORE, ITEM.BETTY, ITEM.PIPEBOMB, ITEM.GRENADE, ITEM.MOLOTOV];
const medic = CLASSES.find((c) => c.perk);

export class Armory {
  // xp: our PvP XP as it stands
  // page: the lobby's own way from one page to another (splash.js setPage)
  constructor(parent, xp = pvpXp, page = null) {
    this.xp = xp;
    this.tab = 'shop';
    this.at = { shop: 0, inv: 0 }; // which of PAGES
    this.sub = { shop: [0, 0, 0, 0], inv: [0, 0, 0] }; // ...and which tab of it
    this.klass = -1; // -1: every gun; SIDE: the sidearms
    this.sort = 'all';
    this.part = ''; // what the lower half of the inventory shows ('' : all of it)
    this.slot = 0; // the place that is picked, of the eight
    this.sel = 'gun8'; // the shop's: the one that is looked at
    this.jobs = [];
    const root = (this.root = el('div', 'ar', parent));
    root.hidden = true;
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Shop and inventory');

    const top = el('header', 'ar-top', root);
    this.tabs = [['shop', 'Shop', COIN], ['inv', 'Inventory', BAG]].map(([id, text, ico]) => {
      const b = button('ar-tab', top);
      svgEl('i', '', b, ico);
      el('span', '', b, text);
      b.addEventListener('click', () => (page ? page(id) : this.go(id)));
      return [id, b];
    });
    this.have = el('span', 'ar-have', top, '');
    this.purse = el('b', 'ar-purse', top, '');
    this.purse.title = '10 XP in a match pays 1 Dinar';
    const shut = button('ar-shut', top);
    shut.innerHTML = glyph('xmark');
    shut.title = 'Back (Esc)';
    shut.setAttribute('aria-label', 'Back');
    shut.addEventListener('click', () => (page ? page('back') : this.hide()));

    this.pages = el('nav', 'ar-pages', root);
    const row = el('div', 'ar-row', root);
    this.subs = el('nav', 'ar-subs', row);
    this.pick = this.choose(row, 'Show', (v) => (this.sort = v));

    const body = el('div', 'ar-body', root);
    // ---- yourself, and what it is you hold
    const man = el('section', 'ar-man', body);
    this.view = el('div', 'ar-view', man);
    this.about = el('div', 'ar-about', man);
    // ---- what it does
    const S = (this.stats = el('section', 'ar-stats', body));
    const sh = el('header', '', S);
    this.statOf = el('b', '', sh, '');
    this.statTo = el('span', '', sh, '');
    this.cells = ROWS.map(([name]) => {
      const r = el('div', '', S);
      el('span', '', r, name);
      return [el('b', '', r, ''), el('em', '', r, '')];
    });
    // ---- (on the character's page: your card as the others see it)
    this.card = el('section', 'ar-id', body);
    // ---- the eight places
    const L = el('nav', 'ar-load', body);
    this.places = Array.from({ length: 8 }, (_, k) => {
      const b = button('ar-place', L);
      el('span', '', b, String(k + 1));
      const ico = el('i', '', b), name = el('b', '', b, '');
      b.addEventListener('click', () => this.toPlace(k));
      return { b, ico, name };
    });
    // ---- the cards
    const R = (this.list = el('section', 'ar-list', body));
    this.grid = el('div', 'ar-grid', R);
    const ph = (this.low = el('header', 'ar-low', R));
    this.lowT = el('b', '', ph, '');
    this.lowPick = this.choose(ph, 'Show', (v) => (this.part = v));
    this.parts = el('div', 'ar-grid small', R);

    // ---- are you sure
    this.ask = el('div', 'ar-ask', root);
    this.ask.hidden = true;
    const a = el('div', '', this.ask);
    this.askT = el('b', '', a, '');
    this.askPic = el('div', 'ar-pic', a);
    this.askP = el('p', '', a, '');
    const ab = el('div', '', a);
    this.no = button('ar-buy plain', ab, 'Cancel');
    this.no.addEventListener('click', () => (this.ask.hidden = true));
    this.yes = button('ar-buy', ab, 'Buy');
    this.yes.addEventListener('click', () => this.pay());

    for (const on of [onProgress, onAchievements, onKit]) on(() => !this.root.hidden && this.fill(true));
    // (the game's keys, and the lobby's, are not for it)
    document.addEventListener('keydown', (e) => {
      if (this.root.hidden || /^F\d+$/.test(e.code)) return;
      e.stopPropagation();
      if (e.code !== 'Escape') return;
      e.preventDefault();
      if (this.ask.hidden) page ? page('back') : this.hide();
      else this.ask.hidden = true;
    }, true);
  }
  // a small list to pick from, with a word before it
  choose(parent, word, set) {
    const lab = el('label', 'ar-choose', parent);
    el('span', '', lab, word);
    const s = el('select', '', lab);
    s.addEventListener('change', () => (set(s.value), this.fill()));
    return s;
  }
  options(s, opts, now) {
    const key = JSON.stringify(opts);
    if (s.key !== key) {
      s.key = key;
      s.textContent = '';
      for (const [v, text] of opts) el('option', '', s, text).value = v;
    }
    s.value = String(now);
  }

  get visible() {
    return !this.root.hidden;
  }
  show(tab = 'inv') {
    if (this.root.hidden) this.slot = 0, this.klass = -1;
    this.root.hidden = false;
    this.ask.hidden = true;
    this.go(tab);
    fetchProgress().catch(() => {}); // (what has been earned since)
    if (accountState().user) refreshAchievements();
    this.stand().catch((err) => console.warn('inventory: nobody to draw', err));
  }
  hide() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.jobs = [];
    this.onHide?.();
  }
  go(tab) {
    if (tab !== this.tab) this.klass = -1;
    this.tab = tab;
    this.fill();
  }

  get level() {
    return pvpInfo(this.xp()).level;
  }
  get dinar() {
    return lastProgress()?.pvp?.dinar || 0;
  }
  // the gun in the place that is picked: which list, which of it, and what is on it
  get target() {
    const of = this.slot === 1 ? 'side' : 'gun', k = kitAt(this.xp())[of];
    return { of, k, o: LISTS[of][k], at: setOf(of, k, this.level) };
  }
  // the shop, at what goes on a gun
  get trying() {
    return this.tab === 'shop' && this.at.shop === 1;
  }
  open(o, gun = 0) {
    return isOpen(o, this.level, challenges(), gun);
  }

  // ---------------------------------------------------------------- pictures
  // The guns' come from their models, one a frame, and stand in place of the drawn ones as they are ready
  photo(into, icon, make) {
    into.textContent = '';
    if (icon) svgEl('i', '', into, icon);
    this.jobs.push(async () => {
      const url = make(await import('./gunstage.js'));
      if (!into.isConnected) return;
      into.textContent = '';
      el('img', '', into).src = url;
    });
    this.work();
  }
  async work() {
    if (this.working) return;
    this.working = true;
    while (this.jobs.length) {
      await new Promise((r) => requestAnimationFrame(r));
      try {
        await this.jobs.shift()?.();
      } catch (err) {
        console.warn('no picture of it', err);
      }
    }
    this.working = false;
  }
  fit(p) {
    return (p.optic ? FIT.DOT : 0) | (p.muzzle === 1 ? CAN : 0) | (packParts(p) << 8);
  }
  // the paint on a gun set up like that (one with no camo on: its own finish, or its side's)
  skin(o, camo) {
    return CAMOS[camo || 0].item || (o.plain ? 0 : CAMO_OF[0]);
  }
  gunShot(into, o, at) {
    this.photo(into, itemIcon(o.gun), (m) => m.gunPic(o.gun, this.fit(at), at.asIs ? 0 : this.skin(o, at.camo), at.round || 0));
  }
  // how a gun comes out of the shop
  fresh(o) {
    return { ...ownParts(o), camo: 0, round: 0, asIs: true };
  }
  art(into, kind, k) {
    into.className = `ar-pic is-${kind}`;
    if (kind === 'gun' || kind === 'side') return this.gunShot(into, LISTS[kind][k], this.fresh(LISTS[kind][k]));
    if (kind === 'camo') return this.gunShot(into, this.target.o, { ...this.target.at, camo: k });
    if (PARTS[kind]) return this.photo(into, '', (m) => m.partPic(kind, k));
    const item = kind === 'extra' && EXTRAS[k].item;
    if (THROWN.includes(item)) return this.photo(into, itemIcon(item), (m) => m.thingPic(item));
    into.innerHTML = kind === 'slot' ? `<span class="ar-num">${k + EX + 1}</span>` : item ? itemIcon(item) : kind === 'round' ? roundIcon(k) : kind === 'light' ? dot(k) : kind === 'pic' ? picArt(k) : kind === 'border' ? picArt(kitAt(this.xp()).pic) + borderArt(k) : cardArt(k);
  }

  // ---------------------------------------------------------------- the screen, as it stands
  // soft: something came in: the lists keep their places
  fill(soft = false) {
    const shop = this.tab === 'shop', P = PAGES[this.tab], n = this.at[this.tab], keep = soft ? [this.grid.scrollTop, this.parts.scrollTop] : [0, 0];
    this.root.dataset.tab = this.tab;
    this.root.dataset.page = P[n][0].toLowerCase();
    this.jobs = [];
    for (const [id, b] of this.tabs) b.classList.toggle('on', id === this.tab);
    const mine = Object.values(LISTS).reduce((t, l) => t + l.filter((o) => this.open(o)).length, 0);
    this.have.textContent = `${mine} of ${Object.values(LISTS).reduce((t, l) => t + l.length, 0)} items`;
    this.purse.textContent = `${num(this.dinar)} Dinar`;
    const nav = (into, list) => {
      into.textContent = '';
      for (const [text, on, fn, ico] of list) {
        const b = button(on ? 'on' : '', into);
        if (ico) svgEl('i', '', b, ico);
        el('span', '', b, text);
        b.addEventListener('click', () => (fn(), this.fill()));
      }
    };
    nav(this.pages, P.map(([text], k) => [text, k === n, () => (this.at[this.tab] = k)]));
    nav(this.subs, !n
      ? [['All', shop ? this.klass < 0 : this.klass < 0 && this.slot !== 1, () => this.toClass(-1)], ...CLASSES.map((c, k) => [c.name, this.klass === k, () => this.toClass(k), c.ico]), ['Sidearms', shop ? this.klass === SIDE : this.slot === 1, () => this.toClass(SIDE), PISTOL]]
      : (P[n][1] || []).map(([, text], k) => [text, this.sub[this.tab][n] === k, () => (this.sub[this.tab][n] = k)]));
    this.subs.parentNode.hidden = !shop && n > 0;
    this.pick.parentNode.hidden = !shop;
    this.options(this.pick, SORTS, this.sort);
    this.grid.textContent = this.parts.textContent = '';
    this.low.hidden = this.parts.hidden = shop || n === 1;
    this.stats.hidden = P[n][0] === 'Character';
    this.card.hidden = !this.stats.hidden;
    this.fillPlaces();
    if (shop) this.fillShop(n);
    else [this.fillGuns, this.fillGear, this.fillSelf][n].call(this);
    if (!this.card.hidden) this.fillCard();
    [this.grid.scrollTop, this.parts.scrollTop] = keep;
  }
  toClass(k) {
    this.klass = k;
    if (k === SIDE) this.slot = 1;
    else if (this.tab === 'inv') this.slot = 0;
  }
  // one of the eight places pressed: what may go into it
  toPlace(k) {
    if (k >= EX && !this.open(SLOTS[k - EX])) return this.toShop(2, 1, `slot${k - EX}`);
    this.slot = k;
    // (over the shop's attachments: which gun they are shown on)
    if (this.trying && k < 2) return this.fill();
    this.klass = k === 1 ? SIDE : -1;
    this.at.inv = k < 2 ? 0 : 1;
    if (this.tab === 'inv') this.fill();
    else this.tabs[1][1].click();
  }
  toShop(page, sub = 0, key = '') {
    this.at.shop = page;
    this.sub.shop[page] = sub;
    this.sel = key;
    this.sort = 'all';
    if (this.tab === 'shop') this.fill();
    else this.tabs[0][1].click();
  }
  fillPlaces() {
    const now = kitAt(this.xp());
    const has = [['gun', now.gun], ['side', now.side], { name: 'Knife', item: ITEM.KNIFE }, { name: 'Grenade', item: ITEM.GRENADE }, now.perk === medic.perk ? { name: 'Defibrillator', item: ITEM.DEFIB } : null, ...SLOTS.map((o, i) => (this.open(o) ? EXTRAS[extraIn(now.extra, i)] : { name: `${num(o.price)} Dinar`, buy: true }))];
    this.places.forEach((s, k) => {
      const h = has[k], gun = Array.isArray(h);
      s.b.className = `ar-place${k === this.slot && (this.tab === 'inv' || (this.trying && k < 2)) ? ' on' : ''}${h ? '' : ' none'}${h?.buy ? ' buy' : ''}`;
      s.b.disabled = !gun && k < EX;
      s.name.textContent = gun ? LISTS[h[0]][h[1]].name : h?.name || (k === 4 ? 'Medic only' : '');
      s.ico.textContent = '';
      if (gun) this.gunShot(s.ico, LISTS[h[0]][h[1]], setOf(...h, this.level));
      else if (h?.buy) s.ico.innerHTML = glyph('lock');
      else if (h?.item) s.ico.innerHTML = itemIcon(h.item);
      else if (h) s.ico.textContent = '+';
    });
  }

  // ---- what is in the two columns beside the cards
  // it: { o, at } the gun that is looked at; to: { o, at } the one it is held against, or null; word: what that one is called
  numbers(it, to = null, word = '') {
    const a = gunNumbers(it.o, it.at), b = to && gunNumbers(to.o, to.at);
    this.statOf.textContent = it.o.name;
    this.statTo.textContent = word;
    ROWS.forEach(([, says, less], k) => {
      const [v, d] = this.cells[k], by = b ? a[k] - b[k] : 0, seen = says(Math.abs(by));
      v.textContent = says(a[k]);
      const same = !b || !parseFloat(seen);
      d.textContent = same ? '' : `${by > 0 ? '+' : '−'}${seen}`;
      d.className = same ? '' : (by > 0) === !less ? 'up' : 'down';
    });
  }
  // who can use it: the classes that carry this gun
  tell(name, text, pic = null, guns = null) {
    const a = this.about;
    a.textContent = '';
    if (pic) this.art(el('div', 'ar-pic', a), ...pic);
    el('b', '', a, name);
    el('p', '', a, text);
    if (!guns) return;
    const w = el('div', 'ar-who', a);
    for (const c of CLASSES) if (c.guns.includes(guns.k)) svgEl('i', '', w, c.ico), el('span', '', w, c.name);
  }
  // your card, as whoever you put down sees it. with: something else on it
  fillCard(with_ = {}) {
    const now = { ...kitAt(this.xp()), ...with_ }, c = this.card, at = pvpInfo(this.xp());
    c.textContent = '';
    el('header', '', c, 'Your card');
    el('div', 'ar-face', c).innerHTML = picArt(now.pic) + borderArt(now.border);
    el('div', 'ar-strip', c).innerHTML = cardArt(now.card);
    el('i', 'ar-rank', c).innerHTML = rankIcon(at.level);
    el('b', '', c, rankName(at.level));
    el('span', '', c, `Level ${at.level}`);
    el('p', '', c, 'What a player sees when you put them down');
  }

  // ---- the shop
  fillShop(n) {
    const kinds = n ? [PAGES.shop[n][1][this.sub.shop[n]][0]] : this.klass === SIDE ? ['side'] : this.klass < 0 ? ['gun', 'side'] : ['gun'];
    const me = { level: this.level, dinar: this.dinar, own: owned() || new Set() }, has = (i) => me.own.has(i.key);
    let list = [...SHOP.values()].filter((i) => kinds.includes(i.kind) && (n || this.klass < 0 || i.kind === 'side' || CLASSES[this.klass].guns.includes(i.k)));
    if (this.sort === 'can') list = list.filter((i) => !noSale(i.key, me));
    else if (this.sort === 'new') list = list.filter((i) => !has(i));
    if (this.sort === 'price') list.sort((a, b) => a.o.price - b.o.price);
    else if (this.sort !== 'all') list.sort((a, b) => a.o.level - b.o.level);
    if (!list.some((i) => i.key === this.sel)) this.sel = list[0]?.key;
    if (!list.length) el('p', 'ar-empty', this.grid, this.sort === 'can' ? `Nothing here for ${num(me.dinar)} Dinar at level ${me.level} yet. Every 10 XP you earn in a match is 1 Dinar.` : 'You have all of it.');
    for (const i of list) {
      const { o, key, kind, k } = i, why = noSale(key, me);
      const c = el('article', `ar-card sell${key === this.sel ? ' on' : ''}${why === 'level' ? ' high' : why ? '' : ' can'}`, this.grid);
      const face = button('ar-in', c);
      face.setAttribute('aria-label', o.name);
      const tags = el('div', 'ar-tags', face);
      el('span', '', tags, WORD[kind]);
      if (NEW.has(key) && why !== 'owned') el('em', '', tags, 'New');
      el('b', '', face, o.name);
      this.art(el('div', '', face), kind, k);
      face.addEventListener('click', () => ((this.sel = key), this.fill(true)));
      const f = el('footer', '', c);
      svgEl('i', '', f, rankIcon(o.level)).title = rankName(o.level);
      el('span', '', f, `Lv ${o.level}`);
      const pay = el('em', why === 'dinar' ? 'short' : '', f, why === 'owned' ? '' : num(o.price));
      if (why !== 'owned') el('small', '', pay, ' Dinar');
      const b = button('ar-buy', f, why === 'owned' ? 'Owned' : why === 'level' ? 'Locked' : 'Buy');
      b.disabled = !!why;
      b.title = why === 'level' ? `Sold from level ${o.level}: you are at level ${me.level}` : why === 'dinar' ? `You need ${num(o.price - me.dinar)} more Dinar` : '';
      b.addEventListener('click', () => this.sure(i));
    }
    this.lookAt(SHOP.get(this.sel), me);
  }
  // the one that is looked at: in your hands, or on what is in them
  lookAt(i, me) {
    const t = this.target;
    this.held = t;
    if (!i) return this.numbers(t), this.tell(t.o.name, '');
    const { o, kind, k } = i, why = noSale(i.key, me);
    const more = why === 'owned' ? 'You own this.' : why === 'level' ? `Sold from level ${o.level}. You are level ${me.level}.` : why === 'dinar' ? `You need ${num(o.price - me.dinar)} more Dinar.` : 'You can buy this now.';
    if (kind === 'gun' || kind === 'side') {
      const now = kitAt(this.xp())[kind], to = { o: LISTS[kind][now], at: setOf(kind, now, this.level) };
      this.held = { o, at: this.fresh(o) };
      this.numbers(this.held, to, `against your ${to.o.name}`);
      return this.tell(o.name, `${ITEM_DEFS[o.gun]?.desc || ''}${o.blurb ? ` ${o.blurb}.` : ''}\n${more}`, null, kind === 'gun' ? { k } : null);
    }
    if (PARTS[kind] || kind === 'round' || kind === 'camo') {
      // (on the gun in hand; one it does not go on is shown on the first of ours that takes it, else the first there is)
      let on = t;
      if (PARTS[kind] && !goesOn(t.o.gun, kind, k)) {
        const all = [...GUNS.map((g, q) => ['gun', q, g]), ...SIDEARMS.map((g, q) => ['side', q, g])].filter(([, , g]) => goesOn(g.gun, kind, k)), [of, q, g] = all.find(([, , g]) => this.open(g)) || all[0];
        on = { of, k: q, o: g, at: setOf(of, q, this.level) };
      }
      this.held = { o: on.o, at: { ...on.at, [kind]: k } };
      this.numbers(this.held, kind === 'camo' ? null : on, kind === 'camo' ? '' : `with ${kind === 'round' ? `${o.name} rounds` : o.name}`);
      const n = PARTS[kind] ? [...GUNS, ...SIDEARMS].filter((g) => goesOn(g.gun, kind, k)).length : 0;
      const fits = n ? `Fits ${n} guns${on === t ? '' : `, but not your ${t.o.name}`}.` : kind === 'camo' ? 'For every gun you own, and the light on it.' : 'Goes into every gun you own.';
      return this.tell(o.name, `${PARTS[kind] ? o.note : kind === 'round' ? `${roundSays(k, on.o.gun)}.` : ''} ${fits}\n${more}`.trim(), kind === 'camo' ? null : [kind, k]);
    }
    this.numbers(t);
    const says = { slot: 'One more place for gear. You have what you put there every life.', extra: `${o.blurb}. Every life, in slot 6, 7 or 8.`, light: 'The color of the light on your gun.', pic: 'Your picture beside your name.', border: 'Goes round your avatar.', card: 'The strip under your name.' };
    this.tell(o.name, `${says[kind]}\n${more}`, [kind, k]);
    if (['pic', 'border', 'card'].includes(kind)) setTimeout(() => !this.card.hidden && this.fillCard({ [kind]: k }));
  }
  sure(i) {
    this.buying = i;
    this.askT.textContent = `Buy ${i.o.name}?`;
    this.art(this.askPic, i.kind, i.k);
    this.askP.textContent = `${num(i.o.price)} Dinar. You will have ${num(this.dinar - i.o.price)} left.`;
    this.askP.className = '';
    this.yes.disabled = false;
    this.ask.hidden = false;
    this.yes.focus();
  }
  async pay() {
    this.yes.disabled = true;
    try {
      await buyItem(this.buying.key); // (onProgress: the screen is filled again)
      this.ask.hidden = true;
    } catch (err) {
      this.askP.textContent = err.message || 'The shop did not answer. Try again.';
      this.askP.className = 'bad';
      this.yes.disabled = false;
    }
  }

  // ---- the inventory
  // o: { name, note, tag, on, fixed (in use, and nothing takes it off), art(into), use(), off(), like: { o, at } the gun as it would be with it, held: against what }
  own(grid, o) {
    const b = button(`ar-card mine${o.on ? ' on' : ''}`, grid);
    const face = el('div', 'ar-in', b);
    el('b', '', face, o.name);
    o.art(el('div', 'ar-pic', face));
    if (o.tag) el('small', '', face, o.tag);
    const f = el('footer', '', b);
    el('span', '', f, o.on ? (o.off ? 'In use · take off' : 'In use') : 'Use');
    b.disabled = o.on && !o.off;
    b.title = o.note || '';
    b.addEventListener('click', () => (o.on ? o.off() : o.use()));
    // (what it would change, while the pointer is on it)
    const t = this.target, hint = () => o.like && this.numbers(o.like, t, o.word || `with ${o.name}`), back = () => o.like && this.rest();
    b.addEventListener('pointerenter', hint);
    b.addEventListener('focus', hint);
    b.addEventListener('pointerleave', back);
    b.addEventListener('blur', back);
  }
  // the numbers with nothing pointed at: the gun in hand, and what is on it has done to it
  rest() {
    const t = this.target, plain = { o: t.o, at: { ...this.fresh(t.o), optic: 0, muzzle: 0 } };
    this.numbers(t, plain, 'with what is on it');
  }
  // the way to the rest of them
  more(grid, text, page, sub) {
    const b = button('ar-more', grid);
    svgEl('i', '', b, COIN);
    el('span', '', b, text);
    b.addEventListener('click', () => this.toShop(page, sub));
  }
  fillGuns() {
    const now = kitAt(this.xp()), t = (this.held = this.target), of = t.of, c = of === 'gun' && this.klass >= 0 && this.klass < SIDE ? CLASSES[this.klass] : null;
    LISTS[of].forEach((o, k) => {
      if (!this.open(o) || (c && !c.guns.includes(k))) return;
      const at = setOf(of, k, this.level), on = now[of] === k && (!c || c.perk === now.perk);
      // (whoever takes up what a medic has not got is no medic any more)
      this.own(this.grid, { name: o.name, tag: o.blurb, on, art: (into) => this.gunShot(into, o, at), like: { o, at }, word: `against your ${t.o.name}`, use: () => setKit(of === 'side' ? { side: k } : { gun: k, perk: c ? c.perk : now.perk === medic.perk && !medic.guns.includes(k) ? 0 : now.perk }) });
    });
    this.more(this.grid, of === 'side' ? 'More sidearms' : 'More guns', 0);
    this.rest();
    this.tell(t.o.name, `${ITEM_DEFS[t.o.gun]?.desc || ''}${t.o.blurb ? ` ${t.o.blurb}.` : ''}`, null, of === 'gun' ? { k: t.k } : null);
    // ---- what goes on it
    const { o: g, at, k: gk } = t, put = (change) => setGun(of, gk, change), like = (change) => ({ o: g, at: { ...at, ...change } });
    const there = PLACES.filter(([id]) => !PARTS[id] || PARTS[id].some((p, k) => k && partNeeds(g, id, k) !== null));
    if (this.part && !there.some(([id]) => id === this.part)) this.part = '';
    this.lowT.textContent = `On your ${g.name}`;
    this.options(this.lowPick, [['', 'Everything'], ...there], this.part);
    for (const [id, word] of there) {
      if (this.part && this.part !== id) continue;
      if (PARTS[id]) PARTS[id].forEach((p, k) => k && partNeeds(g, id, k) !== null && partOpen(g, id, k, this.level, challenges()) && this.own(this.parts, { name: p.name, tag: word, note: p.note, on: at[id] === k, art: (into) => this.art(into, id, k), like: like({ [id]: k }), use: () => put({ [id]: k }), off: () => put({ [id]: 0 }) }));
      else if (id === 'round') ROUNDS.forEach((o, k) => k && this.open(o) && this.own(this.parts, { name: o.name, tag: word, note: roundSays(k, g.gun), on: at.round === k, art: (into) => this.art(into, 'round', k), like: like({ round: k }), use: () => put({ round: k }), off: () => put({ round: 0 }) }));
      else if (id === 'camo') CAMOS.forEach((o, k) => k && this.open(o, g.gun) && this.own(this.parts, { name: o.name, tag: word, on: at.camo === k, art: (into) => this.gunShot(into, g, { ...at, camo: k }), use: () => put({ camo: k }), off: () => put({ camo: 0 }) }));
      else LIGHTS.forEach((o, k) => this.open(o) && this.own(this.parts, { name: `${o.name} light`, tag: word, on: now.light === k, art: (into) => this.art(into, 'light', k), use: () => setKit({ light: k }) }));
    }
    const at_ = PLACES.findIndex(([id]) => id === this.part);
    this.more(this.parts, 'More in the shop', 1, Math.max(0, at_));
  }
  fillGear() {
    const now = kitAt(this.xp()), t = (this.held = this.target), mine = SLOTS.map((o, i) => (this.open(o) ? i : -1)).filter((i) => i >= 0);
    EXTRAS.forEach((o, k) => {
      if (!k || !this.open(o)) return;
      const in_ = mine.find((i) => extraIn(now.extra, i) === k);
      this.own(this.grid, { name: o.name, tag: in_ === undefined ? o.blurb.split(': [')[0] : `In slot ${EX + in_ + 1}`, note: o.blurb, on: in_ !== undefined, art: (into) => this.art(into, 'extra', k), use: () => {
        // (into the place that is picked, else the first empty one of ours, else the last)
        const i = this.slot >= EX ? this.slot - EX : mine.find((q) => !extraIn(now.extra, q)) ?? mine[mine.length - 1];
        this.slot = EX + i;
        setExtra(i, k);
      }, off: () => setExtra(in_, 0) });
    });
    if (!this.grid.childElementCount) el('p', 'ar-empty', this.grid, 'No gear yet. What you buy goes into slots 6, 7 and 8, and you have it every life.');
    this.more(this.grid, 'More gear', 2);
    if (mine.length < SLOTS.length) this.more(this.grid, 'More slots', 2, 1);
    this.rest();
    const h = this.slot >= EX ? EXTRAS[extraIn(now.extra, this.slot - EX)] : null;
    this.tell(h ? `Slot ${this.slot + 1}: ${h.name}` : 'Gear', h ? h.blurb || 'Pick what goes in here.' : 'What you carry besides your guns, every life. It goes into slots 6, 7 and 8.');
  }
  fillSelf() {
    const now = kitAt(this.xp());
    this.held = this.target;
    const row = (grid, kind) => LISTS[kind].forEach((o, k) => this.open(o) && this.own(grid, { name: o.name, tag: kind === 'pic' ? '' : WORD[kind], on: now[kind] === k, art: (into) => ((into.className = `ar-pic is-${kind}`), this.art(into, kind, k)), use: () => setKit({ [kind]: k }) }));
    row(this.grid, 'pic');
    this.more(this.grid, 'More avatars', 3, 0);
    this.lowT.textContent = 'Border and calling card';
    this.options(this.lowPick, [['', 'Everything'], ['border', 'Border'], ['card', 'Calling card']], ['border', 'card'].includes(this.part) ? this.part : '');
    for (const kind of ['border', 'card']) if (!['border', 'card'].includes(this.part) || this.part === kind) row(this.parts, kind);
    this.more(this.parts, 'More in the shop', 3, this.part === 'card' ? 2 : 1);
    this.tell(accountState().user?.username || 'You', `${rankName(this.level)}, level ${this.level}`);
  }

  // ---- yourself, with what is looked at in your hands
  async stand() {
    const st = await getStage(), mine = (this.turn = (this.turn || 0) + 1);
    let last = performance.now();
    const frame = (t) => {
      if (this.root.hidden || mine !== this.turn) return;
      requestAnimationFrame(frame);
      if (t - last < 40 || !this.held) return;
      const dt = Math.min(0.1, (t - last) / 1000), ref = lobbyRef();
      last = t;
      if (st.canvas.parentNode !== this.view) this.view.append(st.canvas);
      const w = this.view.clientWidth, h = this.view.clientHeight;
      if (w < 10 || h < 10 || ref === null) return;
      const { o, at } = this.held;
      st.stand(ref, w, h, dt, { gun: o.gun, fit: this.fit(at), skin: at.asIs ? 0 : this.skin(o, at.camo), level: this.level, tall: true });
    };
    requestAnimationFrame(frame);
  }
}
