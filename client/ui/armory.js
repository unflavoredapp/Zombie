// The shop and the inventory: one framed screen with a tab for each. In the shop everything that is sold (shared/pvp.js SHOP), for the Dinar a
// match pays, to whoever has the level for it; in the inventory what is ours, yourself with it, and what is in each place. Over the lobby
// (splash.js) alone: in a match the deploy screen's own rows pick from what is owned (deploy.js). What is worn is this browser's (net/pvpkit.js); what is owned is the server's.
import { el, svgEl, button } from './dom.js';
import { itemIcon, glyph } from './icons.js';
import { roundIcon } from './roundicon.js';
import { picArt, borderArt } from './avatars.js';
import { cardArt } from './callcards.js';
import { num } from './format.js';
import { CLASSES } from './classes.js';
import { pvpXp } from './unlocks.js';
import { getStage } from './stage.js';
import { lobbyRef } from './picker.js';
import { CAN } from '../render/models/fittings.js';
import { WEAPONS, FIT, ITEM, LENSES } from '../../shared/defs.js';
import { ITEM_DEFS } from '../../shared/defs/itemdefs.js';
import { CAMO_OF } from '../../shared/deathmatch.js';
import { roundSays } from '../../shared/rounds.js';
import { PARTS, PART_SLOTS, goesOn, packParts, magOf } from '../../shared/attach.js';
import { GUNS, SIDEARMS, CAMOS, ROUNDS, LIGHTS, SLOTS, EXTRAS, LISTS, SHOP, extraIn, noSale, isOpen, ownParts, partNeeds, partOpen, pvpInfo } from '../../shared/pvp.js';
import { kitAt, setKit, setExtra, setOf, setGun, onKit, challenges, owned } from '../net/pvpkit.js';
import { onProgress, lastProgress, fetchProgress, buyItem } from '../net/progress.js';
import { onAchievements, refreshAchievements } from '../net/achievements.js';
import { accountState } from '../net/account.js';
import './ux-armory.css';

const KIND = { extra: 'Extra items', part: 'Attachments', round: 'Bullets', camo: 'Camo', light: 'Light', pic: 'Avatar', border: 'Border', card: 'Calling card' };
const SHOPS = [['Weapon', ['gun', 'side']], ['Item', ['extra', 'part', 'round', 'camo', 'light']], ['Character', ['pic', 'border', 'card']]];
const OF = { extra: ['slot', 'extra'], part: PART_SLOTS }; // (the kinds of SHOP under one name)
const TAG = { gun: '1 Slot', side: '2 Slot', slot: 'Extra slot', extra: 'Extra item', optic: 'Optic', muzzle: 'Muzzle', grip: 'Grip', mag: 'Magazine' };
const EX = 5; // the first of the places that are bought
const PLACES = [['optic', 'Optic'], ['muzzle', 'Muzzle'], ['grip', 'Grip'], ['mag', 'Magazine'], ['round', 'Bullets'], ['camo', 'Camo'], ['light', 'Light'], ['lcamo', 'Light camo']];
const SHIELD = '<svg viewBox="0 0 20 22"><path d="M2 2.500L10 .8l8 1.700V12c0 4.300-3.400 7.400-8 9.200C5.400 19.400 2 16.300 2 12z" fill="currentColor" stroke="#0a0f13"/><path d="M5 8.200h10M5 11.200h10" stroke="#0a0f13" stroke-width="1.300"/></svg>';
const GUN = '<svg viewBox="0 0 34 24"><path d="M1 7h23l2-2h3v2h4v3h-9l-2 3h-6l-2 6h-5l2-6H6l-3 3H1z" fill="currentColor"/></svg>';
const MAN = '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="3.600" fill="currentColor"/><path d="M4 23V13.500C4 11 5.500 10 8 10h8c2.500 0 4 1 4 3.500V23h-3v-8h-1v8H8v-8H7v8z" fill="currentColor"/></svg>';
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const dot = (k) => `<span class="arm-dot" style="--c:${hex(LENSES[LIGHTS[k].lens] || 0xfff6dc)}"></span>`;
const clamp = (v) => Math.max(3, Math.min(100, Math.round(v * 100)));

export class Armory {
  // xp: our PvP XP as it stands
  // page: the lobby's own way from one page to another (splash.js setPage), which its two tabs go by too
  constructor(parent, xp = pvpXp, page = null) {
    this.xp = xp;
    this.tab = 'shop';
    this.kind = { shop: 0, inv: 0 }; // which of SHOPS
    this.klass = -1; // -1: all of them
    this.sub = { shop: ['', 'extra', 'pic'], inv: ['', 'optic', 'pic'] };
    this.sort = 'all';
    this.slotOnly = 0; // the inventory's: the guns of one place alone
    this.slot = 0; // ...and the place that is picked
    this.sel = 'gun8';
    this.jobs = [];
    const root = (this.root = el('div', 'arm', parent));
    root.hidden = true;
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Shop and inventory');
    const box = el('div', 'arm-box', root);
    const top = el('header', 'arm-top', box);
    this.tabs = [['shop', 'Shop', GUN], ['inv', 'Inventory', MAN]].map(([id, text, ico]) => {
      const b = button(`arm-tab t-${id}`, top);
      svgEl('i', '', b, ico);
      el('span', '', b, text);
      b.addEventListener('click', () => (page ? page(id) : this.go(id)));
      return [id, b];
    });
    this.count = el('span', 'arm-have', top, '');
    this.purse = el('span', 'arm-purse', top, '');
    const bar = el('nav', 'arm-kinds', box);
    this.kinds = SHOPS.map(([name], k) => {
      const b = button('arm-kind', bar, name);
      b.addEventListener('click', () => ((this.kind[this.tab] = k), this.fill()));
      return b;
    });
    this.subs = el('nav', 'arm-subs', box);
    this.body = el('div', 'arm-body', box);

    // ---- the shop's left side: the one that is looked at, what is new, and what we have to spend
    const L = (this.look = el('div', 'arm-look', this.body));
    const d = el('section', 'arm-one', L);
    const dh = el('header', '', d);
    this.dName = el('b', '', dh, '');
    this.dSlot = el('span', 'arm-slot', dh, '');
    const dm = el('div', 'arm-mid', d);
    this.dPic = el('div', 'arm-pic', dm);
    this.dStats = el('div', 'arm-stats', dm);
    this.bars = ['Damage', 'Speed', 'Accuracy', 'Recoil'].map((n) => {
      const r = el('div', '', this.dStats);
      el('span', '', r, n);
      return [el('i', '', el('em', '', r)), el('b', '', r, '')];
    });
    this.dAmmo = el('p', 'arm-ammo', d, '');
    this.dText = el('p', 'arm-text', d, '');
    this.dWho = el('div', 'arm-who', d);
    this.who = CLASSES.map((c) => {
      const w = el('div', '', this.dWho);
      el('span', '', w, c.name);
      const b = el('p', '', w);
      svgEl('i', '', b, c.ico);
      return el('b', '', b, '');
    });
    const ad = (this.ad = button('arm-new', L));
    el('b', '', ad, 'New weapon');
    this.adPics = [8, 9].map(() => el('img', '', ad));
    ad.addEventListener('click', () => ((this.kind.shop = 0), (this.klass = -1), (this.sel = 'gun8'), this.fill()));
    const purse = el('dl', 'arm-cash', L);
    el('dt', '', purse, 'You have');
    this.cash = el('dd', '', purse, '');
    el('p', '', purse, '10 XP in a match pays 1 Dinar');

    // ---- the inventory's: ourselves, and what is where
    const M = (this.me = el('div', 'arm-me', this.body));
    this.view = el('div', 'arm-man', M);
    const slots = el('div', 'arm-slots', M);
    this.slots = Array.from({ length: 8 }, (_, k) => {
      const b = button('arm-place', slots);
      el('span', '', b, String(k + 1));
      const ico = el('i', '', b), name = el('b', '', b, '');
      b.addEventListener('click', () => {
        this.slot = k;
        if (k >= EX) {
          // (one that is not ours yet is in the shop; ours, what may go into it)
          this.slotOnly = 0;
          if (!this.open(SLOTS[k - EX])) return this.buyIt(1, 'extra', `slot${k - EX}`);
          this.kind.inv = 1;
        } else if (!this.kind.inv) this.slotOnly = k + 1 === this.slotOnly ? 0 : k + 1;
        this.fill();
      });
      return { b, ico, name };
    });

    // ---- what there is
    const R = el('div', 'arm-list', this.body);
    const rh = el('header', '', R);
    this.listName = el('b', '', rh, 'All');
    this.listN = el('span', '', rh, '');
    const lab = el('label', '', rh, 'Sort by ▸');
    this.pick = el('select', '', lab);
    this.pick.addEventListener('change', () => {
      if (this.tab === 'shop') this.sort = this.pick.value;
      else this.slotOnly = +this.pick.value;
      this.fill();
    });
    this.grid = el('div', 'arm-grid', R);

    // ---- are you sure
    this.ask = el('div', 'arm-ask', root);
    this.ask.hidden = true;
    const a = el('div', '', this.ask);
    this.askT = el('b', '', a, '');
    this.askP = el('p', '', a, '');
    const ab = el('div', '', a);
    this.yes = button('arm-buy', ab, 'Buy');
    this.yes.addEventListener('click', () => this.pay());
    this.no = button('arm-buy plain', ab, 'Cancel');
    this.no.addEventListener('click', () => (this.ask.hidden = true));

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

  get visible() {
    return !this.root.hidden;
  }
  show(tab = 'inv') {
    this.root.hidden = false;
    this.ask.hidden = true;
    this.klass = -1;
    this.slotOnly = 0;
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
    this.tab = tab;
    this.fill();
  }

  get level() {
    return pvpInfo(this.xp()).level;
  }
  get dinar() {
    return lastProgress()?.pvp?.dinar || 0;
  }
  // the gun in the place that is picked: which list, which of it
  get target() {
    const now = kitAt(this.xp()), of = this.slot === 1 ? 'side' : 'gun', k = now[of];
    return { of, k, o: LISTS[of][k] };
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
  // a gun as it is set up (at: setOf), or as it comes; camo: another on it
  gunShot(into, o, at = null, camo = null) {
    const p = at || ownParts(o), c = CAMOS[camo ?? at?.camo ?? 0];
    this.photo(into, itemIcon(o.gun), (m) => m.gunPic(o.gun, this.fit(p), c.item || (o.plain || !at ? 0 : CAMO_OF[0]), at?.round || 0));
  }
  fit(p) {
    return (p.optic ? FIT.DOT : 0) | (p.muzzle === 1 ? CAN : 0) | (packParts(p) << 8);
  }
  art(into, kind, k) {
    const o = LISTS[kind][k];
    if (kind === 'gun' || kind === 'side') return this.gunShot(into, o);
    if (kind === 'camo') {
      const t = this.target;
      return this.gunShot(into, t.o, setOf(t.of, t.k, this.level), k);
    }
    const mine = kitAt(this.xp());
    if (PARTS[kind]) return this.photo(into, '', (m) => m.partPic(kind, k));
    into.className = `${into.className.split(' ')[0]} is-${kind}`;
    if (kind === 'slot') return void (into.innerHTML = `<span class="arm-num">${k + EX + 1}</span>`);
    if (kind === 'extra' && [ITEM.CLAYMORE, ITEM.BETTY, ITEM.PIPEBOMB, ITEM.GRENADE, ITEM.MOLOTOV].includes(LISTS.extra[k].item)) return this.photo(into, itemIcon(LISTS.extra[k].item), (m) => m.thingPic(LISTS.extra[k].item));
    if (kind === 'extra') return void (into.innerHTML = LISTS.extra[k].item ? itemIcon(LISTS.extra[k].item) : '');
    into.innerHTML = kind === 'round' ? roundIcon(k) : kind === 'light' ? dot(k) : kind === 'pic' ? picArt(k) : kind === 'border' ? picArt(mine.pic) + borderArt(k) : cardArt(k);
  }

  // ---------------------------------------------------------------- the screen, as it stands
  // soft: something came in: the list keeps its place
  fill(soft = false) {
    const shop = this.tab === 'shop', K = this.kind[this.tab], at = soft ? this.grid.scrollTop : 0;
    this.root.dataset.tab = this.tab;
    for (const [id, b] of this.tabs) b.classList.toggle('on', id === this.tab);
    this.kinds.forEach((b, k) => {
      b.textContent = SHOPS[k][0] + (shop ? '' : 's');
      b.classList.toggle('on', k === K);
    });
    this.look.hidden = !shop;
    this.me.hidden = shop;
    this.jobs = [];
    this.cash.textContent = `${num(this.dinar)} Dinar`;
    this.purse.textContent = `Dinar: ${num(this.dinar)}`;
    const own = owned(), all = Object.values(LISTS).reduce((n, l) => n + l.length, 0);
    this.count.textContent = `Inventory ${Object.values(LISTS).reduce((n, l) => n + l.filter((o) => this.open(o)).length, 0)} / ${all}`;
    // the row of what kind of it
    this.subs.textContent = '';
    const sub = (text, on, fn, ico) => {
      const b = button(`arm-sub${on ? ' on' : ''}`, this.subs);
      if (ico) svgEl('i', '', b, ico);
      el('span', '', b, text);
      b.addEventListener('click', () => (fn(), this.fill()));
    };
    if (!K) {
      sub('All', this.klass < 0, () => (this.klass = -1));
      CLASSES.forEach((c, k) => sub(c.name, this.klass === k, () => (this.klass = k), c.ico));
    } else if (!shop && K === 1 && this.slot >= EX) sub(`Slot ${this.slot + 1}`, true, () => {});
    else if (shop || K === 2) for (const id of SHOPS[K][1]) sub(KIND[id], this.sub[this.tab][K] === id, () => (this.sub[this.tab][K] = id));
    else {
      const o = this.target.o, there = PLACES.filter(([id]) => !PARTS[id] || PARTS[id].some((p, k) => k && partNeeds(o, id, k) !== null));
      if (!there.some(([id]) => id === this.sub.inv[1])) this.sub.inv[1] = there[0][0];
      for (const [id, text] of there) sub(text, this.sub.inv[1] === id, () => (this.sub.inv[1] = id));
    }
    this.grid.textContent = '';
    if (shop) this.fillShop(K, own);
    else this.fillInv(K);
    this.grid.scrollTop = at;
  }
  open(o, gun = 0) {
    return isOpen(o, this.level, challenges(), gun);
  }
  picker(opts, now) {
    this.pick.textContent = '';
    for (const [v, text] of opts) el('option', '', this.pick, text).value = v;
    this.pick.value = String(now);
    this.pick.parentNode.hidden = opts.length < 2;
  }

  // ---- the shop
  fillShop(K, own) {
    const kinds = K ? OF[this.sub.shop[K]] || [this.sub.shop[K]] : SHOPS[0][1], all = [...SHOP.values()].filter((i) => kinds.includes(i.kind));
    const list = all.filter((i) => K || this.klass < 0 || i.kind === 'side' || CLASSES[this.klass].guns.includes(i.k));
    const has = (i) => (own ? own.has(i.key) : false);
    if (this.sort === 'price') list.sort((a, b) => a.o.price - b.o.price);
    else if (this.sort === 'level') list.sort((a, b) => a.o.level - b.o.level);
    else if (this.sort === 'new') list.sort((a, b) => has(a) - has(b));
    this.picker([['all', 'All'], ['level', 'Level'], ['price', 'Price'], ['new', 'Not mine yet']], this.sort);
    this.listName.textContent = K ? KIND[this.sub.shop[K]] : 'All';
    this.listN.textContent = `${list.length} / ${SHOP.size}`;
    if (!list.some((i) => i.key === this.sel)) this.sel = list[0]?.key;
    const me = { level: this.level, dinar: this.dinar, own: own || new Set() };
    for (const i of list) {
      const { o, key, kind, k } = i, why = noSale(key, me);
      const c = el('article', `arm-card${key === this.sel ? ' on' : ''}${why === 'level' ? ' high' : ''}`, this.grid);
      const face = button('arm-face', c);
      face.setAttribute('aria-label', o.name);
      el('span', 'arm-slot', face, TAG[kind] || '');
      el('b', '', face, o.name);
      this.art(el('div', 'arm-pic', face), kind, k);
      face.addEventListener('click', () => ((this.sel = key), this.fill(true)));
      const f = el('footer', '', c);
      // (above our level, the button itself says which it takes)
      svgEl('i', '', f, SHIELD);
      el('span', '', f, why === 'level' ? '' : `Lv ${o.level}`);
      const pay = el('em', why === 'dinar' ? 'short' : '', f, why === 'owned' ? '' : num(o.price));
      if (why !== 'owned') el('small', '', pay, ' Dinar');
      const b = button('arm-buy', f, why === 'owned' ? 'Owned' : why === 'level' ? `Level ${o.level}` : why === 'dinar' ? `Need ${num(o.price - me.dinar)}` : 'Buy');
      b.disabled = !!why;
      b.title = why === 'level' ? `Sold from level ${o.level}: you are at level ${me.level}` : why === 'dinar' ? `You need ${num(o.price - me.dinar)} more Dinar` : '';
      b.addEventListener('click', () => this.sure(i));
    }
    this.one(SHOP.get(this.sel));
  }
  // the one that is looked at
  one(i) {
    if (!i) return;
    const { o, kind, k } = i, gun = kind === 'gun' || kind === 'side', w = gun && WEAPONS[o.gun];
    this.dName.textContent = o.name;
    this.dSlot.textContent = TAG[kind] || KIND[kind];
    this.dPic.className = 'arm-pic';
    this.art(this.dPic, kind, k);
    this.dStats.hidden = this.dWho.hidden = this.dAmmo.hidden = !gun;
    this.dPic.parentNode.classList.toggle('alone', !gun);
    const fits = () => [...GUNS, ...SIDEARMS].filter((g) => goesOn(g.gun, kind, k)).map((g) => g.name).join(', ');
    const says = { slot: () => 'One more place in your loadout. Put any extra item you own into it, and you have it every life.', extra: () => `${o.blurb}, every life. Goes into slot 6, 7 or 8.`, round: () => roundSays(k, this.target.o.gun) + '. Goes into any gun you own.', camo: () => 'A camo for every gun and sidearm you own, and for the light on them.', light: () => 'The color of the light on your gun.', pic: () => 'The picture whoever you put down sees beside your name.', border: () => 'Goes round your avatar.', card: () => 'The strip under your name, on the screen of whoever you put down.' };
    this.dText.textContent = `${gun ? `${ITEM_DEFS[o.gun]?.desc || ''} ${o.blurb ? `${o.blurb}.` : ''}` : PARTS[kind] ? `${o.note}\nFits: ${fits()}.` : says[kind]()}\nMinimum level: ${o.level}`;
    if (!gun) return;
    const dmg = w.damage * w.pellets, rpm = 60 / (w.pellets > 1 && !w.auto ? Math.max(w.rate, 0.2) : w.rate);
    [Math.sqrt(dmg / 200), Math.sqrt(rpm / 850), 1 - Math.sqrt((w.spread * (ownParts(o).optic ? 0.6 : 1)) / 0.11), Math.sqrt(w.recoil / 0.12)].forEach((v, n) => {
      this.bars[n][0].style.width = `${clamp(v)}%`;
      this.bars[n][1].textContent = String(clamp(v));
    });
    this.dAmmo.textContent = `Ammo ${magOf(w, packParts(ownParts(o)))}   |   Magazines 5`;
    this.who.forEach((b, n) => {
      const yes = kind === 'side' || CLASSES[n].guns.includes(k);
      b.textContent = yes ? 'O' : '✕';
      b.className = yes ? 'yes' : '';
    });
    if (!this.adPics[0].src) this.jobs.push(async () => {
      const m = await import('./gunstage.js');
      [8, 9].forEach((n, q) => (this.adPics[q].src = m.gunPic(GUNS[n].gun, this.fit(ownParts(GUNS[n])), 0)));
    }), this.work();
  }
  // the shop, at this
  buyIt(K, sub, key) {
    this.kind.shop = K;
    this.sub.shop[K] = sub;
    this.sel = key;
    this.go('shop');
  }
  sure(i) {
    this.buying = i;
    this.askT.textContent = `Buy ${i.o.name}?`;
    this.askP.textContent = `${num(i.o.price)} Dinar. You have ${num(this.dinar)}.`;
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
  // o: { name, slot, note, on, art(into), use() }
  card(o) {
    const c = el('article', `arm-card mine${o.on ? ' on' : ''}`, this.grid);
    const face = el('div', 'arm-face', c);
    el('b', '', face, o.name);
    o.art(el('div', 'arm-pic', face));
    el('small', 'arm-note', face, o.note || '');
    const f = el('footer', '', c);
    el('span', 'arm-slot', f, o.slot || '');
    const b = button('arm-use', f, o.on ? 'In use' : 'Use');
    b.disabled = o.on;
    b.addEventListener('click', o.use);
  }
  fillInv(K) {
    const xp = this.xp(), now = kitAt(xp), level = this.level, t = this.target, medic = CLASSES.find((c) => c.perk);
    // what is in each place
    const has = [{ name: GUNS[now.gun].name, gun: ['gun', now.gun] }, { name: SIDEARMS[now.side].name, gun: ['side', now.side] }, { name: 'Knife', item: ITEM.KNIFE }, { name: 'Grenade', item: ITEM.GRENADE }, now.perk === medic.perk ? { name: 'Defibrillator', item: ITEM.DEFIB } : null, ...SLOTS.map((o, i) => (!this.open(o) ? { name: `${num(o.price)} Dinar`, buy: true } : { name: EXTRAS[extraIn(now.extra, i)].name, item: EXTRAS[extraIn(now.extra, i)].item, free: true }))];
    this.slots.forEach((s, k) => {
      const h = has[k];
      s.b.classList.toggle('on', k === this.slot);
      s.b.classList.toggle('none', !h);
      s.b.classList.toggle('buy', !!h?.buy);
      s.b.disabled = !h?.gun && !h?.buy && !h?.free;
      s.name.textContent = h?.name || '';
      s.ico.textContent = '';
      if (h?.gun) this.gunShot(s.ico, LISTS[h.gun[0]][h.gun[1]], setOf(...h.gun, level));
      else if (h?.buy) s.ico.innerHTML = glyph('lock');
      else if (h?.item) s.ico.innerHTML = itemIcon(h.item);
    });
    this.listN.textContent = '';
    this.listName.textContent = K === 1 ? (this.slot >= EX ? `Slot ${this.slot + 1}` : `On the ${t.o.name}`) : K ? KIND[this.sub.inv[K]] : this.klass < 0 ? 'All' : CLASSES[this.klass].name;
    this.picker(K ? [] : [['0', 'All'], ['1', '1 Slot'], ['2', '2 Slot'], ['6', 'Explosives & gear']], this.slotOnly);
    if (!K) {
      const c = this.klass < 0 ? null : CLASSES[this.klass];
      const list = (kind, n) => (this.slotOnly && this.slotOnly !== n) || LISTS[kind].forEach((o, k) => {
        if (!this.open(o) || (c && kind === 'gun' && !c.guns.includes(k))) return;
        this.card({ name: o.name, slot: `${n} Slot`, note: o.blurb, on: now[kind] === k && (!c || kind === 'side' || c.perk === now.perk), art: (into) => this.gunShot(into, o, setOf(kind, k, level)), use: () => {
          this.slot = n - 1;
          // (whoever takes up what a medic has not got is no medic any more)
          setKit(kind === 'side' ? { side: k } : { gun: k, perk: c ? c.perk : now.perk === medic.perk && !medic.guns.includes(k) ? 0 : now.perk });
        } });
      });
      list('gun', 1);
      list('side', 2);
      // (what is owned for the places past the five: into the first of ours that is empty, else the last)
      const mine = SLOTS.map((o, i) => (this.open(o) ? i : -1)).filter((i) => i >= 0);
      if (!c && mine.length && (!this.slotOnly || this.slotOnly === 6)) EXTRAS.forEach((o, k) => {
        if (!k || !this.open(o)) return;
        const in_ = mine.find((i) => extraIn(now.extra, i) === k);
        this.card({ name: o.name, slot: in_ === undefined ? 'Gear' : `${EX + in_ + 1} Slot`, note: o.blurb, on: in_ !== undefined, art: (into) => this.art(into, 'extra', k), use: () => {
          const i = mine.find((q) => !extraIn(now.extra, q)) ?? mine[mine.length - 1];
          this.slot = EX + i;
          setExtra(i, k);
        } });
      });
      return;
    }
    if (K === 2) {
      const kind = this.sub.inv[2];
      LISTS[kind].forEach((o, k) => this.open(o) && this.card({ name: o.name, on: now[kind] === k, art: (into) => this.art(into, kind, k), use: () => setKit({ [kind]: k }) }));
      return;
    }
    if (this.slot >= EX) {
      const i = this.slot - EX;
      EXTRAS.forEach((o, k) => this.open(o) && this.card({ name: o.name, slot: `${this.slot + 1} Slot`, note: o.blurb, on: extraIn(now.extra, i) === k, art: (into) => this.art(into, 'extra', k), use: () => setExtra(i, k) }));
      return this.more(1, 'extra');
    }
    // what goes on the gun in the place that is picked
    const place = this.sub.inv[1], at = setOf(t.of, t.k, level), tag = `${t.of === 'gun' ? 1 : 2} Slot`;
    if (PARTS[place]) PARTS[place].forEach((p, k) => {
      const by = partNeeds(t.o, place, k);
      if (by === null || !partOpen(t.o, place, k, level, challenges())) return;
      this.card({ name: p.name, slot: tag, note: p.note, on: at[place] === k, art: (into) => (k ? this.photo(into, '', (m) => m.partPic(place, k)) : this.gunShot(into, t.o, { ...at, [place]: 0 })), use: () => setGun(t.of, t.k, { [place]: k }) });
    });
    else if (place === 'round') ROUNDS.forEach((o, k) => this.open(o) && this.card({ name: o.name, slot: tag, note: roundSays(k, t.o.gun), on: at.round === k, art: (into) => this.art(into, 'round', k), use: () => setGun(t.of, t.k, { round: k }) }));
    else if (place === 'light') LIGHTS.forEach((o, k) => this.open(o) && this.card({ name: o.name, on: now.light === k, art: (into) => this.art(into, 'light', k), use: () => setKit({ light: k }) }));
    else {
      const lamp = place === 'lcamo';
      CAMOS.forEach((o, k) => {
        if ((lamp && o.mastery) || !this.open(o, lamp ? 0 : t.o.gun)) return;
        const name = k ? o.name : lamp ? 'Black' : t.o.plain ? 'Factory finish' : o.name;
        this.card({ name, slot: lamp ? '' : tag, on: (lamp ? now.lcamo : at.camo) === k, art: (into) => this.gunShot(into, t.o, at, lamp && !k ? at.camo : k), use: () => (lamp ? setKit({ lcamo: k }) : setGun(t.of, t.k, { camo: k })) });
      });
    }    this.more(1, PARTS[place] ? 'part' : place === 'lcamo' ? 'camo' : place);
  }
  // the way to the rest of them
  more(K, sub) {
    const b = button('arm-more', this.grid, `${KIND[sub]} in the shop`);
    b.addEventListener('click', () => this.buyIt(K, sub, ''));
  }

  // ---- ourselves, with the gun of the place that is picked
  async stand() {
    const st = await getStage(), mine = (this.turn = (this.turn || 0) + 1);
    let last = performance.now();
    const frame = (t) => {
      if (this.root.hidden || mine !== this.turn) return;
      requestAnimationFrame(frame);
      if (this.tab !== 'inv' || t - last < 40) return;
      const dt = Math.min(0.1, (t - last) / 1000), ref = lobbyRef();
      last = t;
      if (st.canvas.parentNode !== this.view) this.view.append(st.canvas);
      const w = this.view.clientWidth, h = this.view.clientHeight;
      if (w < 10 || h < 10 || ref === null) return;
      const { of, k, o } = this.target, at = setOf(of, k, this.level);
      st.stand(ref, w, h, dt, { gun: o.gun, fit: this.fit(at), skin: CAMOS[at.camo].item || (o.plain ? 0 : CAMO_OF[0]), level: this.level, tall: true });
    };
    requestAnimationFrame(frame);
  }
}
