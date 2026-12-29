// The shop and the inventory: one window over the lobby (splash.js), closed by its cross, Esc or a press beside it. On the left yourself, by class, and
// the eight places of what you carry: a press on one slides out the list of what may go in it. On the right the wall of cards: what is sold
// (shared/pvp.js SHOP), for the Dinar a match pays and from its level, or what is ours. Along the foot the one that is picked: what it is, what it does
// next to the gun you have (gunstats.js), and what it costs. What is worn is this browser's (net/pvpkit.js); what is owned is the server's.
import { el, svgEl, button } from './dom.js';
import { itemIcon, glyph } from './icons.js';
import { roundIcon } from './roundicon.js';
import { picArt, borderArt } from './avatars.js';
import { cardArt } from './callcards.js';
import { num } from './format.js';
import { CLASSES, classOf } from './classes.js';
import { pvpXp } from './unlocks.js';
import { getStage } from './stage.js';
import { lobbyRef } from './picker.js';
import { ROWS, gunNumbers } from './gunstats.js';
import { CAN } from '../render/models/fittings.js';
import { FIT, ITEM, LENSES } from '../../shared/defs.js';
import { ITEM_DEFS, WEAPONS } from '../../shared/defs/itemdefs.js';
import { CAMO_OF } from '../../shared/deathmatch.js';
import { roundSays } from '../../shared/rounds.js';
import { PARTS, PART_SLOTS, goesOn, packParts } from '../../shared/attach.js';
import { GUNS, SIDEARMS, MELEES, CAMOS, LIGHTS, SLOTS, EXTRAS, LISTS, SHOP, PACKS, ARM_GUN, ARM_SIDE, extraIn, placed, noSale, isOpen, ownParts, partOpen, pvpInfo, rankName, bundleOf } from '../../shared/pvp.js';
import { kitAt, setKit, setExtra, setOf, setGun, putIn, onKit, challenges, owned } from '../net/pvpkit.js';
import { onProgress, lastProgress, fetchProgress, buyItem } from '../net/progress.js';
import { onAchievements, refreshAchievements } from '../net/achievements.js';
import { accountState } from '../net/account.js';
import './ux-armory.css';

const EX = 5; // the first of the places that are bought
const SIDE = CLASSES.length, MELEE = SIDE + 1; // (after the classes: the sidearms, and what is swung)
const ON_GUN = [['optic', 'Optic'], ['muzzle', 'Muzzle'], ['grip', 'Grip'], ['mag', 'Magazine'], ['round', 'Bullets'], ['camo', 'Camo'], ['light', 'Light']];
const LOOKS = [['pic', 'Avatar'], ['border', 'Border'], ['card', 'Calling card']];
// the pages of the wall: a name, and the kinds of LISTS in it (the guns' are gone through by class)
const PAGES = [
  { id: 'gun', name: 'Weapons' },
  { id: 'item', name: 'Items', kinds: [['extra', 'Gear'], ['slot', 'Slots']] },
  { id: 'pack', name: 'Packages', kinds: [['pack', '']], shop: true },
  { id: 'part', name: 'Attachments', kinds: ON_GUN },
  { id: 'self', name: 'Character', kinds: LOOKS },
];
const KIND = { gun: 'Main weapon', side: 'Sidearm', melee: 'Melee', slot: 'Extra slot', extra: 'Gear', pack: 'Package', ...Object.fromEntries([...ON_GUN, ...LOOKS]) };
const WHERE = { gun: 'Slot 1, 6, 7, 8', side: 'Slot 2, 6, 7, 8', melee: 'Slot 3', extra: 'Slot 6, 7, 8' };
const NEW = new Set(['gun8', 'gun9', 'side3', 'extra8', 'extra9']); // (the last to come into the shop)
const SORTS = [['all', 'All'], ['can', 'I can buy now'], ['level', 'By level'], ['price', 'By price'], ['new', 'Not mine yet']];
const BAG = '<svg viewBox="0 0 24 24"><path d="M8 7V5.500a4 4 0 0 1 8 0V7" fill="none" stroke="currentColor" stroke-width="2.200"/><path d="M3 7h18v14H3z" fill="currentColor"/><path d="M8 11h8" stroke="#0a121a" stroke-width="2"/></svg>';
const COIN = '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" fill="currentColor"/><path d="M8 6h4.500a6 6 0 0 1 0 12H8zM10.500 8.500v7h2a3.500 3.500 0 0 0 0-7z" fill="#0a121a"/></svg>';
const CASE = '<svg viewBox="0 0 200 84"><path d="M78 14V8a4 4 0 0 1 4-4h36a4 4 0 0 1 4 4v6" fill="none" stroke="#c9d4dc" stroke-width="5"/><rect x="8" y="14" width="184" height="64" rx="7" fill="var(--a)"/><path d="M8 40h184v32a7 7 0 0 1-7 7H15a7 7 0 0 1-7-7z" fill="#000" opacity=".35"/><path d="M40 14v64M160 14v64M72 14v64M128 14v64" stroke="#000" stroke-width="5" opacity=".45"/><path d="M8 44h184" stroke="var(--b)" stroke-width="2.500"/><path d="M80 24h40v14H80z" fill="#0a0f14" stroke="var(--b)" stroke-width="2"/><path d="M46 38h14v12H46zM140 38h14v12h-14z" fill="#d6dee4"/><rect x="8" y="14" width="184" height="64" rx="7" fill="none" stroke="var(--b)" stroke-width="2" opacity=".7"/></svg>';
// what goes on a gun, at the side of its card: lit when it takes any
const TAKES = {
  optic: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM10.700 8h2.600v2.700H16v2.600h-2.700V16h-2.600v-2.700H8v-2.600h2.700z"/></svg>',
  muzzle: '<svg viewBox="0 0 24 24"><path d="M2 8h13v8H2zM16.500 9.500H22v5h-5.500z"/></svg>',
  grip: '<svg viewBox="0 0 24 24"><path d="M4 4h16v4h-4l-1.500 12h-5L8 8H4z"/></svg>',
  mag: '<svg viewBox="0 0 24 24"><path d="M4 4h16v4H4zM4 10h16v4H4zM4 16h16v4H4z"/></svg>',
};
// the bars: a word, and which of ROWS
const BARS = [['Damage', 0], ['Speed', 1], ['Accuracy', 2], ['Control', 4]];
// ...of what is swung: how full each is, 0..1
const BLOWS = [['Damage', (w, o) => (w.damage * o.x) / 80], ['Heavy', (w, o) => (w.altDamage * o.x) / 140], ['Speed', (w) => 0.28 / w.rate], ['Reach', (w) => (w.range - 1.4) / 1.1]];
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const dot = (k) => `<span class="ar-dot" style="--c:${hex(LENSES[LIGHTS[k].lens] || 0xfff6dc)}"></span>`;
const THROWN = [ITEM.CLAYMORE, ITEM.BETTY, ITEM.PIPEBOMB, ITEM.GRENADE, ITEM.MOLOTOV];
const medic = CLASSES.find((c) => c.perk);
const isGun = (kind) => kind === 'gun' || kind === 'side';
const split = (key) => [key.replace(/\d+$/, ''), +key.match(/\d+$/)[0]];

export class Armory {
  // xp: our PvP XP as it stands
  constructor(parent, xp = pvpXp) {
    this.xp = xp;
    this.tab = 'shop';
    this.page = 0;
    this.sub = PAGES.map(() => -1); // which class, or which kind, of each page (-1: all of it)
    this.sort = 'all';
    this.slot = 0; // the place that is picked, of the eight: what goes on a gun goes on the one in it
    this.sel = { shop: 'gun8', inv: '' };
    this.jobs = [];
    this.spin = 0;
    const root = (this.root = el('div', 'ar', parent)), win = el('div', 'ar-win', root);
    root.addEventListener('pointerdown', (e) => e.target === root && this.hide());
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Shop and inventory');

    const top = el('header', 'ar-top', win);
    this.tabs = [['shop', 'Shop', COIN], ['inv', 'Inventory', BAG]].map(([id, text, ico]) => {
      const b = button('ar-tab', top);
      svgEl('i', '', b, ico);
      el('span', '', b, text);
      b.addEventListener('click', () => this.go(id));
      return [id, b];
    });
    const shut = button('ar-shut', top);
    el('span', '', shut, 'Close');
    svgEl('i', '', shut, glyph('xmark'));
    shut.title = 'Esc';
    shut.addEventListener('click', () => this.hide());

    // ---- yourself, and what you carry
    const me = el('section', 'ar-me', win);
    this.classes = CLASSES.map((c, k) => {
      const b = button('', this.classRow ||= el('nav', 'ar-classes', me));
      el('i', '', b, `0${k + 1}`);
      el('span', '', b, c.name);
      b.addEventListener('click', () => this.toClass(k));
      return b;
    });
    const man = el('div', 'ar-man', me);
    this.view = el('div', 'ar-view', man);
    for (const [dir, word] of [[-1, 'left'], [1, 'right']]) {
      const b = button(`ar-turn ${word}`, man);
      b.setAttribute('aria-label', `Turn ${word}`);
      b.addEventListener('click', () => (this.spin += dir * (Math.PI / 4)));
    }
    const load = el('nav', 'ar-load', me);
    this.places = Array.from({ length: 8 }, (_, k) => {
      const b = button('ar-place', load);
      el('span', '', b, String(k + 1));
      const ico = el('i', '', b), name = el('b', '', b, '');
      b.addEventListener('click', () => this.toPlace(k));
      return { b, ico, name };
    });
    // ...what may go into the one that is pressed
    this.fly = el('aside', 'ar-fly', win);
    this.fly.hidden = true;
    this.flyT = el('header', '', this.fly, '');
    this.flyL = el('div', '', this.fly);
    win.addEventListener('pointerdown', (e) => !this.fly.hidden && !this.fly.contains(e.target) && !load.contains(e.target) && this.shutFly());

    // ---- the wall
    const wall = el('section', 'ar-wall', win);
    this.pages = el('nav', 'ar-pages', wall);
    const row = el('div', 'ar-row', wall);
    this.subs = el('nav', 'ar-subs', row);
    const lab = el('label', 'ar-choose', row);
    el('span', '', lab, 'Sort');
    this.pick = el('select', '', lab);
    for (const [v, text] of SORTS) el('option', '', this.pick, text).value = v;
    this.pick.addEventListener('change', () => ((this.sort = this.pick.value), this.fill()));
    this.grid = el('div', 'ar-grid', wall);

    // ---- the one that is picked
    const foot = el('footer', 'ar-foot', win), purse = el('div', 'ar-purse', foot);
    const line = (name) => {
      const r = el('p', '', purse);
      el('span', '', r, name);
      return el('b', '', r, '');
    };
    this.money = line('Dinar');
    this.rank = line('Level');
    this.have = line('Owned');
    const pic = el('div', 'ar-it', foot), ph = el('header', '', pic);
    this.name = el('b', '', ph, '');
    this.state = el('span', '', ph, '');
    this.pic = el('div', '', pic);
    const says = el('div', 'ar-says', foot);
    this.barsBox = el('div', 'ar-bars', says);
    this.bars = BARS.map(([name]) => {
      const r = el('div', '', this.barsBox);
      const word = el('span', '', r, name);
      return [el('i', '', el('u', '', r)), el('b', '', r, ''), el('em', '', r, ''), word];
    });
    this.with = el('div', 'ar-with', says);
    this.text = el('p', '', says, '');
    const deal = el('div', 'ar-deal', foot);
    this.cost = el('p', '', deal, '');
    this.note = el('span', '', deal, '');
    this.act = button('ar-buy', deal);
    this.act.addEventListener('click', () => this.does?.());

    // ---- are you sure
    this.ask = el('div', 'ar-ask', win);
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
      if (!this.ask.hidden) this.ask.hidden = true;
      else if (!this.fly.hidden) this.shutFly();
      else this.hide();
    }, true);
  }

  get visible() {
    return !this.root.hidden;
  }
  show(tab = 'inv') {
    if (this.root.hidden) (this.slot = 0), (this.spin = 0), (this.sel.inv = '');
    this.root.hidden = false;
    this.ask.hidden = this.fly.hidden = true;
    this.go(tab);
    fetchProgress().catch(() => {}); // (what has been earned since)
    if (accountState().user) refreshAchievements();
    this.stand().catch((err) => console.warn('inventory: nobody to draw', err));
  }
  hide() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.jobs = this.jobs.filter((j) => j.keep);
    this.onHide?.();
  }
  go(tab) {
    this.tab = tab;
    if (tab === 'inv' && PAGES[this.page].shop) this.page = 0;
    this.fly.hidden = true;
    this.fill();
  }

  get level() {
    return pvpInfo(this.xp()).level;
  }
  get dinar() {
    return lastProgress()?.pvp?.dinar || 0;
  }
  get kit() {
    return kitAt(this.xp());
  }
  // the weapon in a place: { of, k, o, at: what is on it }, or null
  armed(place) {
    const now = this.kit, it = place < 2 ? { of: place ? 'side' : 'gun', k: place ? now.side : now.gun } : place >= EX ? placed(extraIn(now.extra, place - EX)) : null;
    return !it || it.of === 'extra' ? null : { of: it.of, k: it.k, o: LISTS[it.of][it.k], at: setOf(it.of, it.k, this.level) };
  }
  // the one that is worked on
  get target() {
    return this.armed(this.slot) || this.armed(0);
  }
  open(o, gun = 0) {
    return isOpen(o, this.level, challenges(), gun);
  }
  // is it ours (and does it go on the gun that is worked on)
  mine(kind, k) {
    return PARTS[kind] ? this.fits(kind, k) && partOpen(this.target.o, kind, k, this.level, challenges()) : this.open(LISTS[kind][k], kind === 'camo' ? this.target.o.gun : 0);
  }
  fits(kind, k) {
    return !PARTS[kind] || goesOn(this.target.o.gun, kind, k);
  }

  // ---------------------------------------------------------------- pictures
  // The guns' come from their models, one a frame, and stand in place of the drawn ones as they are ready
  photo(into, icon, make) {
    into.textContent = '';
    if (icon) svgEl('i', '', into, icon);
    const job = async () => {
      const url = make(await import('./gunstage.js'));
      if (!into.isConnected) return;
      into.textContent = '';
      el('img', '', into).src = url;
    };
    job.keep = this.placing; // (a place's picture is made once, whatever the wall does meanwhile)
    this.jobs.push(job);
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
    if (kind === 'melee') return this.photo(into, itemIcon(MELEES[k].gun), (m) => m.thingPic(MELEES[k].gun));
    if (kind === 'gun' || kind === 'side') return this.gunShot(into, LISTS[kind][k], this.fresh(LISTS[kind][k]));
    if (kind === 'camo') return this.gunShot(into, this.target.o, { ...this.target.at, camo: k });
    if (kind === 'pack') return this.crate(into, PACKS[k]);
    if (PARTS[kind]) return this.photo(into, '', (m) => m.partPic(kind, k));
    const item = kind === 'extra' && EXTRAS[k].item;
    if (THROWN.includes(item)) return this.photo(into, itemIcon(item), (m) => m.thingPic(item));
    into.innerHTML = kind === 'slot' ? `<span class="ar-num">${k + EX + 1}</span>` : item ? itemIcon(item) : kind === 'round' ? roundIcon(k) : kind === 'light' ? dot(k) : kind === 'pic' ? picArt(k) : kind === 'border' ? picArt(kitAt(this.xp()).pic) + borderArt(k) : cardArt(k);
  }

  // a pack: its gun in its paint, or else a case in its colours; its name across it
  crate(into, o) {
    const [a, b] = o.hue, gun = o.items.map((key) => SHOP.get(key)).find((i) => i.kind === 'gun'), case_ = el('div', 'ar-case', into);
    into.style.setProperty('--a', a);
    into.style.setProperty('--b', b);
    if (gun) this.photo(case_, itemIcon(gun.o.gun), (m) => m.gunPic(gun.o.gun, this.fit(ownParts(gun.o)), CAMOS[o.camo].item, 0));
    else case_.innerHTML = CASE;
    el('b', '', into, o.name);
  }

  // ---------------------------------------------------------------- the screen, as it stands
  // soft: something came in: the wall keeps its place
  fill(soft = false) {
    const shop = this.tab === 'shop', P = PAGES[this.page], keep = soft ? this.grid.scrollTop : 0, sub = this.sub[this.page];
    this.root.dataset.tab = this.tab;
    this.root.dataset.page = P.id;
    this.jobs = this.jobs.filter((j) => j.keep);
    this.who = { level: this.level, dinar: this.dinar, own: owned() || new Set() };
    for (const [id, b] of this.tabs) b.classList.toggle('on', id === this.tab);
    const nav = (into, list) => {
      into.textContent = '';
      for (const [text, on, fn] of list) button(on ? 'on' : '', into, text).addEventListener('click', () => (fn(), this.fill()));
    };
    nav(this.pages, PAGES.map((p, k) => [p.name, k === this.page, () => (this.page = k), p]).filter(([, , , p]) => shop || !p.shop));
    const to = (k) => () => (this.sub[this.page] = k);
    const kinds = P.kinds?.filter(([id]) => shop || id !== 'slot');
    nav(this.subs, [['All', sub < 0 || kinds?.length === 1, to(-1)], ...(!kinds ? [...CLASSES.map((c, k) => [c.name, sub === k, to(k)]), ['Sidearms', sub === SIDE, to(SIDE)], ['Melee', sub === MELEE, to(MELEE)]] : kinds.length < 2 ? [] : kinds.map(([id, text]) => [text, sub === P.kinds.findIndex((q) => q[0] === id), to(P.kinds.findIndex((q) => q[0] === id))]))]);
    this.pick.parentNode.hidden = !shop;
    this.pick.value = this.sort;
    this.money.textContent = num(this.dinar);
    this.rank.textContent = `${this.level}, ${rankName(this.level)}`;
    const all = [...SHOP.values()].filter((i) => i.kind !== 'pack');
    this.have.textContent = `${all.filter((i) => this.open(i.o)).length} of ${all.length}`;
    this.fillPlaces();
    this.fillWall(shop, sub < 0 ? null : P.kinds ? P.kinds[sub][0] : sub);
    this.fillFoot();
    if (!this.fly.hidden) this.fillFly();
    this.grid.scrollTop = keep;
  }

  // ---- the left: the class, and the eight places
  toClass(k) {
    const c = CLASSES[k], l = c.guns.filter((n) => this.open(GUNS[n])), now = this.kit.gun, gun = l.includes(now) ? now : l[0];
    if (gun === undefined) return;
    this.slot = 0;
    putIn(0, ARM_GUN + gun, this.kit);
    setKit({ perk: c.perk });
  }
  // a place pressed: what may go into it slides out; one that is not bought yet leads to where it is
  toPlace(k) {
    if (k >= EX && !this.open(SLOTS[k - EX])) return this.toShop('item', 'slot', `slot${k - EX}`);
    const again = this.slot === k && !this.fly.hidden;
    this.slot = k;
    this.fly.hidden = again;
    this.fill(true);
  }
  shutFly() {
    this.fly.hidden = true;
    this.fillPlaces();
  }
  fillPlaces() {
    const now = this.kit, cls = classOf(GUNS[now.gun].gun, now.perk === medic.perk);
    this.classes.forEach((b, k) => {
      b.classList.toggle('on', CLASSES[k] === cls);
      b.disabled = !CLASSES[k].guns.some((g) => this.open(GUNS[g]));
    });
    this.places.forEach((s, k) => {
      const w = this.armed(k), sold = k >= EX && !this.open(SLOTS[k - EX]) ? SLOTS[k - EX] : null;
      const h = w ? w.o : k === 2 ? { name: MELEES[now.melee].name, item: MELEES[now.melee].gun, own: true } : k === 3 ? { name: 'Grenade', item: ITEM.GRENADE } : k === 4 ? (cls === medic ? { name: 'Defibrillator', item: ITEM.DEFIB } : null) : sold ? null : EXTRAS[extraIn(now.extra, k - EX)];
      const none = !sold && (!h || (k >= EX && !w && !h.item));
      s.b.className = `ar-place${k === this.slot && !this.fly.hidden ? ' on' : ''}${sold ? ' shut' : ''}${none ? ' none' : ''}${k > 2 && k < EX ? ' set' : ''}`;
      s.b.disabled = k > 2 && k < EX;
      s.name.textContent = sold ? `${num(sold.price)} Dinar, level ${sold.level}` : k === 4 && !h ? 'Medics only' : none ? 'Empty' : h.name;
      const key = `${sold ? 'x' : h?.name}|${w ? JSON.stringify(w.at) : ''}`;
      if (s.key === key) return;
      s.key = key;
      s.ico.textContent = '';
      if (sold) s.ico.innerHTML = glyph('lock');
      else if (w) (this.placing = true), this.gunShot(s.ico, w.o, w.at), (this.placing = false);
      else if (h?.own && h.item !== ITEM.KNIFE) (this.placing = true), this.photo(s.ico, itemIcon(h.item), (m) => m.thingPic(h.item)), (this.placing = false);
      else if (h?.item) s.ico.innerHTML = itemIcon(h.item);
    });
  }
  // what may go into the place that is picked: all of ours that fits it
  fillFly() {
    const p = this.slot, now = this.kit, L = this.flyL, at = L.scrollTop, bought = p >= EX;
    const list = (p === 2 ? MELEES.map((o, k) => ({ o, n: k, kind: 'melee', k })) : [...(bought ? EXTRAS.map((o, k) => ({ o, n: k, kind: 'extra', k })) : []), ...(p !== 1 ? GUNS.map((o, k) => ({ o, n: ARM_GUN + k, kind: 'gun', k })) : []), ...(p !== 0 ? SIDEARMS.map((o, k) => ({ o, n: ARM_SIDE + k, kind: 'side', k })) : [])]).filter((i) => this.open(i.o));
    if (p > 2 && !bought) return void (this.fly.hidden = true);
    this.flyT.textContent = `Slot ${p + 1}: item list`;
    L.textContent = '';
    for (const { o, n, kind, k } of list) {
      const on = bought ? extraIn(now.extra, p - EX) === n : now[kind] === k, b = button(`ar-pickit${on ? ' on' : ''}`, L);
      const where = p !== 2 && (!on && isGun(kind) && now[kind] === k ? (kind === 'gun' ? 1 : 2) : !on && n && EX + 1 + [0, 1, 2].findIndex((q) => extraIn(now.extra, q) === n));
      const pic = el('div', '', b);
      if (isGun(kind)) (pic.className = 'ar-pic'), this.gunShot(pic, o, setOf(kind, k, this.level));
      else if (o.item || kind === 'melee') this.art(pic, kind, k);
      el('b', '', b, o.name);
      if (on) el('em', '', b, 'In use');
      else if (where > EX || (where && where < 3)) el('em', 'else', b, `In slot ${where}`);
      b.addEventListener('click', () => {
        if (on) return this.shutFly();
        this.fly.hidden = true;
        if (kind === 'melee') setKit({ melee: k });
        else this.wear(p, n);
      });
    }
    L.scrollTop = at;
  }
  // it into that place
  wear(place, n) {
    const now = this.kit, it = placed(n);
    if (!putIn(place, n, now)) return this.say(`That is already your ${it.of === 'gun' ? 'main weapon' : 'sidearm'}. Put another one in slot ${it.of === 'gun' ? 1 : 2} first.`);
    // (whoever takes up what a medic has not got is no medic any more)
    if (place === 0 && now.perk === medic.perk && !medic.guns.includes(it.k)) setKit({ perk: 0 });
    this.fill(true);
  }
  say(text) {
    this.note.textContent = text;
    this.note.className = 'bad';
  }
  toShop(page, kind, key) {
    this.page = PAGES.findIndex((p) => p.id === page);
    this.sub[this.page] = kind ? PAGES[this.page].kinds.findIndex(([id]) => id === kind) : -1;
    this.sort = 'all';
    this.sel.shop = key;
    this.go('shop');
    this.grid.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }

  // ---- the wall. of: a class's number, a kind, or null: all of the page
  fillWall(shop, of) {
    const P = PAGES[this.page], me = this.who, costs = (i) => bundleOf(i.key, me.own).price || i.o.price;
    const kinds = P.kinds ? P.kinds.map(([id]) => id).filter((id) => of === null || id === of) : of === null ? ['gun', 'side', 'melee'] : [of === SIDE ? 'side' : of === MELEE ? 'melee' : 'gun'];
    const inClass = (i) => P.kinds || of === null || of >= SIDE || CLASSES[of].guns.includes(i.k);
    let list = shop ? [...SHOP.values()].filter((i) => kinds.includes(i.kind) && inClass(i)) : kinds.filter((k) => k !== 'slot').flatMap((kind) => LISTS[kind].map((o, k) => ({ key: kind + k, kind, k, o }))).filter((i) => inClass(i) && (i.k || !(PARTS[i.kind] || ['extra', 'round', 'camo'].includes(i.kind))) && this.mine(i.kind, i.k));
    if (shop) {
      if (this.sort === 'can') list = list.filter((i) => !noSale(i.key, me));
      else if (this.sort === 'new') list = list.filter((i) => noSale(i.key, me) !== 'owned');
      if (this.sort === 'price') list.sort((a, b) => costs(a) - costs(b));
      else if (this.sort !== 'all') list.sort((a, b) => a.o.level - b.o.level);
    }
    if (!list.some((i) => i.key === this.sel[this.tab])) this.sel[this.tab] = (list.find((i) => this.used(i.kind, i.k)) || list[0])?.key || '';
    this.grid.textContent = '';
    if (!list.length) el('p', 'ar-empty', this.grid, !shop ? 'Nothing of this kind is yours yet. Look in the shop.' : this.sort === 'can' ? `Nothing here for ${num(me.dinar)} Dinar at level ${me.level} yet. Every 10 XP you earn in a match is 1 Dinar.` : 'You have all of it.');
    for (const i of list) {
      const { o, key, kind, k } = i, why = shop ? noSale(key, me) : '', used = this.used(kind, k);
      const c = button(`ar-card${key === this.sel[this.tab] ? ' on' : ''}${used ? ' used' : ''}${why ? ` ${why}` : ''}`, this.grid);
      el('b', '', c, o.name);
      if (shop && why !== 'owned' && (kind === 'pack' || NEW.has(key))) el('em', kind === 'pack' ? 'ar-rib off' : 'ar-rib', c, kind === 'pack' ? '−20%' : 'New');
      if (isGun(kind)) {
        const t = el('i', 'ar-takes', c);
        for (const slot of PART_SLOTS) svgEl('i', PARTS[slot].some((_, q) => q && goesOn(o.gun, slot, q)) ? 'yes' : '', t, TAKES[slot]);
      }
      const pic = el('div', '', c);
      if (!shop && isGun(kind)) (pic.className = 'ar-pic'), this.gunShot(pic, o, setOf(kind, k, this.level));
      else this.art(pic, kind, k);
      const f = el('footer', '', c);
      el('span', '', f, WHERE[kind] || KIND[kind]);
      if (used) el('strong', 'ours', f, typeof used === 'number' ? `In slot ${used}` : 'In use');
      else if (!shop) isGun(kind) && el('strong', '', f, `${gunNumbers(o, setOf(kind, k, this.level))[6]}/5`);
      else if (why === 'owned') el('strong', 'ours', f, 'Owned');
      else if (why === 'level') el('strong', 'no', f, `Level ${o.level}`);
      else svgEl('i', '', el('strong', 'cost', f, num(costs(i))), COIN);
      c.addEventListener('click', () => ((this.sel[this.tab] = key), this.fill(true)));
      c.addEventListener('dblclick', () => this.does?.());
    }
    for (let q = list.length; q < 9 || q % 3; q++) el('div', 'ar-card none', this.grid);
  }
  // is it on: the number of the place it is in, true, or false
  used(kind, k) {
    const now = this.kit, base = { extra: 0, gun: ARM_GUN, side: ARM_SIDE }[kind];
    if (isGun(kind) && now[kind] === k) return kind === 'gun' ? 1 : 2;
    if (base !== undefined) {
      const i = base + k ? [0, 1, 2].findIndex((q) => extraIn(now.extra, q) === base + k) : -1;
      return i >= 0 && EX + 1 + i;
    }
    if (kind === 'melee') return now.melee === k && 3;
    if (PARTS[kind] || kind === 'round' || kind === 'camo') return this.target.at[kind] === k;
    return kind !== 'pack' && kind !== 'slot' && now[kind] === k;
  }

  // ---- along the foot: the one that is picked
  fillFoot() {
    const key = this.sel[this.tab], shop = this.tab === 'shop', me = this.who, t = this.target;
    this.with.textContent = this.note.textContent = this.note.className = this.cost.textContent = this.state.textContent = '';
    this.does = null;
    this.act.hidden = !key;
    this.held = t;
    if (!key) return void (this.name.textContent = this.text.textContent = this.pic.textContent = ''), void (this.barsBox.hidden = true);
    const [kind, k] = split(key), o = kind === 'pack' ? PACKS[k] : LISTS[kind][k], why = SHOP.has(key) ? noSale(key, me) : 'owned', price = SHOP.has(key) ? bundleOf(key, me.own).price : 0, own = kind === 'pack' || kind === 'slot' ? why === 'owned' : this.mine(kind, k) || why === 'owned';
    this.name.textContent = o.name;
    this.state.textContent = kind === 'pack' ? 'Package' : own ? 'Inventory: in' : 'Inventory: out';
    this.state.className = own ? 'in' : '';
    // what it is
    const says = { slot: 'One more place to carry something: a second main weapon, a sidearm, or gear. It stays yours.', extra: `${o.blurb}. You have it every life. Goes in slot 6, 7 or 8, and its number takes it in hand.`, round: `${kind === 'round' ? roundSays(k, t.o.gun) : ''}. For every gun you own.`, camo: 'For every gun you own, and the light on it.', light: 'The color of the light on your gun.', pic: 'The picture beside your name, on the screen of whoever you put down.', border: 'Goes round your avatar.', card: 'The strip under your name, on the screen of whoever you put down.' };
    this.text.textContent = kind === 'pack' ? o.blurb : isGun(kind) ? `${ITEM_DEFS[o.gun]?.desc || ''}${o.blurb ? ` ${o.blurb}.` : ''}` : PARTS[kind] ? o.note : kind === 'melee' ? `${o.blurb}.` : says[kind];
    // its picture, and its numbers next to the gun you have
    let it = null, to = null;
    if (isGun(kind)) {
      it = { o, at: own ? setOf(kind, k, this.level) : this.fresh(o) };
      to = this.armed(kind === 'gun' ? 0 : 1);
      if (to.o === o) to = null;
      this.held = it;
    } else if (PARTS[kind] || kind === 'round' || kind === 'camo') {
      it = t;
      if (!this.fits(kind, k)) {
        const g = [...GUNS, ...SIDEARMS].find((q) => goesOn(q.gun, kind, k)), of = GUNS.includes(g) ? 'gun' : 'side';
        it = { o: g, at: setOf(of, LISTS[of].indexOf(g), this.level) };
      }
      to = kind === 'camo' ? null : { o: it.o, at: { ...it.at, [kind]: 0 } };
      it = { o: it.o, at: { ...it.at, [kind]: k } };
      this.held = it;
    }
    this.art(this.pic, kind, k);
    if (isGun(kind) && own) (this.pic.className = 'ar-pic'), this.gunShot(this.pic, o, it.at);
    this.barsBox.hidden = (!it && kind !== 'melee') || kind === 'camo';
    this.barsBox.title = '';
    const bar = (n, word, v, was) => {
      const [fill, pc, by, w] = this.bars[n], to = (x) => Math.round(100 * Math.max(0.03, Math.min(1, x))), d = was === null ? 0 : to(v) - to(was);
      w.textContent = word;
      fill.style.width = pc.textContent = `${to(v)}%`;
      by.textContent = d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : '';
      by.className = d > 0 ? 'up' : 'down';
    };
    if (kind === 'melee') {
      const mine = MELEES[this.kit.melee];
      BLOWS.forEach(([word, f], n) => bar(n, word, f(WEAPONS[o.gun], o), mine === o ? null : f(WEAPONS[mine.gun], mine)));
      if (mine !== o) this.barsBox.title = `Next to your ${mine.name}`;
    }
    if (it) {
      const a = gunNumbers(it.o, it.at), b = to && gunNumbers(to.o, to.at);
      BARS.forEach(([word, q], n) => bar(n, word, ROWS[q][2](a[q]), b && ROWS[q][2](b[q])));
      this.barsBox.title = !to ? '' : isGun(kind) ? `Next to your ${to.o.name}` : `On your ${it.o.name}, next to it without`;
      if (kind !== 'camo') this.text.textContent = `${isGun(kind) ? `Ammo ${a[6]}/5. ` : ''}${this.text.textContent}`;
    }
    if (kind === 'pack') for (const q of o.items.map((n) => SHOP.get(n))) {
      const b = el('div', 'ar-bit', this.with);
      this.art(el('div', '', b), q.kind, q.k);
      el('b', '', b, q.o.name);
      if (me.own.has(q.key)) el('span', '', b, 'Yours');
    }
    // what to do about it
    const act = (text, fn) => {
      this.act.textContent = text;
      this.act.disabled = !fn;
      this.does = fn;
    };
    if (!own || (shop && kind === 'pack' && why !== 'owned')) {
      svgEl('i', '', this.cost, COIN);
      el('b', '', this.cost, num(price));
      this.note.textContent = why === 'level' ? `Sold from level ${o.level}. You are level ${me.level}.` : why === 'dinar' ? `You need ${num(price - me.dinar)} more Dinar.` : why ? '' : `You will have ${num(me.dinar - price)} left.`;
      if (why) this.note.className = 'bad';
      return act('Buy', why ? null : () => this.sure(SHOP.get(key)));
    }
    if (kind === 'pack' || kind === 'slot') return act('Owned', null);
    if (!this.fits(kind, k)) {
      this.note.textContent = `It does not go on your ${t.o.name}. Pick another weapon on the left.`;
      return act('Use', null);
    }
    const used = this.used(kind, k), part = PARTS[kind] || kind === 'round' || kind === 'camo';
    el('span', '', this.cost, typeof used === 'number' ? `In slot ${used}` : part ? `On your ${t.o.name}` : used ? 'You wear it' : 'Yours');
    if (part) return used ? act('Take off', () => setGun(t.of, t.k, { [kind]: 0 })) : act('Use', () => setGun(t.of, t.k, { [kind]: k }));
    if (typeof used === 'number' && used > EX) return act('Take off', () => setExtra(used - EX - 1, 0));
    if (used) return act('In use', null);
    if (!isGun(kind) && kind !== 'extra') return act('Use', () => setKit({ [kind]: k }));
    // (into the place that is picked, if it goes there; else its own, or the first of ours that is empty, or the last)
    const free = [0, 1, 2].filter((i) => this.open(SLOTS[i])), n = { extra: 0, gun: ARM_GUN, side: ARM_SIDE }[kind] + k;
    const place = this.slot >= EX ? this.slot : isGun(kind) ? (kind === 'gun' ? 0 : 1) : EX + (free.find((i) => !extraIn(this.kit.extra, i)) ?? free[free.length - 1]);
    this.note.textContent = `Goes into slot ${place + 1}.`;
    act('Use', () => this.wear(place, n));
  }
  sure(i) {
    this.buying = i;
    this.askT.textContent = `Buy ${i.kind === 'pack' ? `the ${i.o.name} package` : i.o.name}?`;
    this.askPic.textContent = '';
    this.art(this.askPic, i.kind, i.k);
    const price = bundleOf(i.key, owned() || new Set()).price;
    this.askP.textContent = `${num(price)} Dinar. You will have ${num(this.dinar - price)} left.`;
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

  // ---- yourself, with what is picked in your hands
  async stand() {
    const st = await getStage(), mine = (this.turn = (this.turn || 0) + 1);
    let last = performance.now(), spin = 0;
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
      spin += (this.spin - spin) * Math.min(1, dt * 7);
      st.stand(ref, w, h, dt, { gun: o.gun, fit: this.fit(at), skin: at.asIs ? 0 : this.skin(o, at.camo), level: this.level, tall: true, spin });
    };
    requestAnimationFrame(frame);
  }
}
