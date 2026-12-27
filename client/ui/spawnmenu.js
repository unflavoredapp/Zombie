// The admin menu [`]: the switches at the top (wallhack, aimbot, god mode, noclip, endless ammunition), and under them every gun, round,
// throwable and thing that can be done to a match, found by typing a few letters or by clicking. Only a player the server said is an
// admin (WELCOMEF.ADMIN) is offered it, and what it does goes out as admin chat commands (/aimbot, /gun, /endmatch, ...): the server checks
// each one itself (server/game/commands.js), so there is nothing here for anybody else to turn on. Everything starts off, and nothing
// is earned while a switch is on.
//
// Search: each word typed has to fit the name somewhere - its start, the start of one of its words, its initials
// ("hr": Hunting Rifle), its ITEM / ZTYPE key, its category ("ammo", "match") or, failing those, its letters in order.
// A trailing number is how many ("frag 5"). The best fit is picked: Enter spawns it.
import { ITEM, ITEM_DEFS, WEAPONS } from '../../shared/defs.js';
import { ROUNDS } from '../../shared/rounds.js';
import { roundIcon } from './roundicon.js';
import { el, svgEl, lsGet, lsSet, replay, iconButton, button } from './dom.js';
import { itemIcon, glyph } from './icons.js';
import { keyHint } from './keycap.js';
import { touchMode } from '../game/touchmode.js';

// (a fixed key, not a keybind: the menu is not everybody's, so it has no place in the settings' list)
export const SPAWN_KEY = 'Backquote';
const RECENT_KEY = 'stn.spawn.recent';
const QTY_KEY = 'stn.spawn.qty';
const RECENT_MAX = 10;

const SPAWN_CATS = [
  { id: 'all', label: 'Everything' },
  { id: 'recent', label: 'Recent' },
  { id: 'weapon', label: 'Weapons', words: ['weapons', 'guns', 'melee'] },
  { id: 'round', label: 'Rounds', words: ['ammo', 'rounds', 'bullets', 'tips'] },
  { id: 'throw', label: 'Throwables', words: ['throwables', 'explosives', 'grenades'] },
  { id: 'me', label: 'Me', words: ['me', 'self', 'player'] },
  { id: 'match', label: 'Match', words: ['match', 'bots', 'game'] },
  { id: 'go', label: 'Go to a flag', words: ['teleport', 'flags', 'conquest'] },
];
const CAT = Object.fromEntries(SPAWN_CATS.map((c) => [c.id, c]));
// (what a match has no hands for: build tools, the campaign's noisemakers and flares)
const THROWN = ['GRENADE', 'MOLOTOV'];
const NOT_HERE = new Set(['HAMMER', 'WALKIE', 'FLARE_GUN', 'FLAREGUN']);

const DO = [
  { id: 'heal', cat: 'me', name: 'Full health and vest', glyph: 'heart', cmd: '/heal', sub: 'Both back to the top', alias: ['armor', 'vest', 'hp'] },
  { id: 'lv10', cat: 'me', name: 'Level 10', glyph: 'arrowUp', cmd: '/level 10', sub: 'Your rank, kept on your record', alias: ['rank', 'xp'] },
  { id: 'lv25', cat: 'me', name: 'Level 25', glyph: 'arrowUp', cmd: '/level 25', sub: 'Every unlock open', alias: ['rank', 'xp', 'unlock'] },
  { id: 'lv50', cat: 'me', name: 'Level 50', glyph: 'arrowUp', cmd: '/level 50', sub: 'The top rank', alias: ['rank', 'xp', 'warlord'] },
  { id: 'lv1', cat: 'me', name: 'Level 1', glyph: 'arrowUp', cmd: '/level 1', sub: 'Back to a recruit', alias: ['rank', 'xp', 'reset'] },
  { id: 'team', cat: 'me', name: 'Switch teams', glyph: 'flag', cmd: '/team', sub: 'You come back on the other side', alias: ['side', 'swap'] },
  { id: 'kill', cat: 'me', name: 'Respawn', glyph: 'skull', cmd: '/kill', sub: 'Falls where you stand', alias: ['kill', 'suicide', 'die'] },
  { id: 'wipeout', cat: 'match', name: 'Drop the enemy team', glyph: 'skull', cmd: '/wipeout', sub: 'All of them at once', alias: ['kill', 'nuke'] },
  { id: 'boff', cat: 'match', name: 'Freeze the bots', glyph: 'person', cmd: '/bots off', sub: 'They stand still and hold fire', alias: ['stop', 'pause'] },
  { id: 'bon', cat: 'match', name: 'Wake the bots', glyph: 'person', cmd: '/bots on', sub: 'They fight again', alias: ['start', 'resume'] },
  { id: 'end', cat: 'match', name: 'End the match', glyph: 'flag', cmd: '/endmatch', sub: 'Whoever is ahead has it', alias: ['finish', 'next', 'map'] },
  ...'ABCDE'.split('').map((l) => ({ id: `f${l}`, cat: 'go', name: `Flag ${l}`, glyph: 'flag', cmd: `/flag ${l.toLowerCase()}`, sub: 'In Conquest', alias: ['teleport', 'tp'] })),
];

const compact = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const wordsOf = (s) => String(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const STOP = new Set(['the', 'of', 'a']);

function entry(e) {
  const words = wordsOf(e.name).filter((w) => !STOP.has(w));
  return {
    ...e,
    compact: words.join(''),
    words,
    initials: words.map((w) => w[0]).join(''),
    alias: (e.alias || []).flatMap((a) => [compact(a), ...wordsOf(a)]),
    catWords: [...wordsOf(CAT[e.cat].label), ...(CAT[e.cat].words || [])],
  };
}

/** Everything the menu offers, in the order it browses: [{ key, name, cat, sub, icon, auto, max, cmd(n) }]. */
export function spawnCatalog() {
  const items = [];
  for (const [key, id] of Object.entries(ITEM)) {
    const def = ITEM_DEFS[id];
    if (!def || NOT_HERE.has(key)) continue;
    if (WEAPONS[id] && def.cat === 'weapon') items.push(entry({ key: `i${id}`, name: def.name, cat: 'weapon', sub: WEAPONS[id].melee ? 'Melee' : 'Loaded, in your hands', icon: itemIcon(id), alias: [key], auto: 1, max: 0, cmd: () => `/gun ${key.toLowerCase()}` }));
    else if (THROWN.includes(key)) items.push(entry({ key: `i${id}`, name: def.name, cat: 'throw', sub: 'Throwable', icon: itemIcon(id), alias: [key], auto: 2, max: 20, cmd: (n) => `/give ${key.toLowerCase()} ${n}` }));
  }
  const rounds = ROUNDS.map((r, k) => entry({ key: `r${k}`, name: r.name, cat: 'round', sub: r.blurb, icon: roundIcon(k), alias: ['load'], auto: 1, max: 0, cmd: () => `/round ${k}` }));
  const order = SPAWN_CATS.map((c) => c.id);
  return [...items, ...rounds, ...DO.map((w) => entry({ key: `w${w.id}`, name: w.name, cat: w.cat, sub: w.sub, icon: glyph(w.glyph), alias: w.alias, auto: 1, max: 0, cmd: () => w.cmd }))].sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat));
}

/** "frag 5" -> { tokens: ['frag'], qty: 5 }. A number on its own is a search ("308"), not how many. */
function parseQuery(text) {
  const raw = String(text || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  let qty = null;
  if (raw.length > 1) {
    const m = /^(?:x(\d+)|(\d+)x?)$/.exec(raw[raw.length - 1]);
    if (m) {
      qty = Math.max(1, Math.min(999, +(m[1] || m[2])));
      raw.pop();
    }
  }
  return { tokens: raw.map(compact).filter(Boolean), qty };
}

// letters of t in order through hay: how tightly they sit (1 = side by side), 0 if they are not all there
function inOrder(hay, t) {
  let i = 0;
  let first = -1;
  let last = -1;
  for (let k = 0; k < hay.length && i < t.length; k++) {
    if (hay[k] !== t[i]) continue;
    if (first < 0) first = k;
    last = k;
    i++;
  }
  return i === t.length ? t.length / (last - first + 1) : 0;
}

function scoreWord(e, t) {
  if (e.compact === t) return 100;
  if (e.compact.startsWith(t)) return 85;
  if (e.words.some((w) => w.startsWith(t))) return 75;
  if (t.length >= 2 && e.initials.startsWith(t)) return 65;
  if (e.alias.some((a) => a.startsWith(t))) return 55;
  if (e.catWords.some((w) => w.startsWith(t))) return 25;
  // (inside a word, or letters in order: only for three letters or more, or two would fit half the list)
  if (t.length < 3) return 0;
  if (e.compact.includes(t)) return 45;
  if (e.alias.some((a) => a.includes(t))) return 35;
  const tight = inOrder(e.compact, t);
  return tight >= 0.5 ? 5 + 15 * tight : 0;
}

/** How well the query's words fit an entry (0: not at all). A plural fits the singular ("walkers"). */
function scoreEntry(e, tokens) {
  let total = 0;
  for (const t of tokens) {
    let s = scoreWord(e, t);
    if (!s && t.length > 3 && t.endsWith('s')) s = scoreWord(e, t.slice(0, -1)) * 0.9;
    if (!s) return 0;
    total += s;
  }
  return total;
}

/** The entries that fit, best first. recent: keys, most recent first (they win a tie). */
function searchSpawns(catalog, tokens, recent = []) {
  const out = [];
  catalog.forEach((e, i) => {
    const s = scoreEntry(e, tokens);
    if (s > 0) out.push({ e, s, r: recent.indexOf(e.key), i });
  });
  const rank = (r) => (r < 0 ? RECENT_MAX : r);
  out.sort((a, b) => b.s - a.s || rank(a.r) - rank(b.r) || a.e.name.length - b.e.name.length || a.i - b.i);
  return out.map((x) => x.e);
}

function loadRecent() {
  try {
    const v = JSON.parse(lsGet(RECENT_KEY, '[]'));
    return Array.isArray(v) ? v.filter((k) => typeof k === 'string').slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

const QTYS = [
  ['auto', 'Auto', 'As many as one usually has'],
  [1, '1'],
  [5, '5'],
  [10, '10'],
  [20, '20'],
];

const POWERS = [
  ['wallhack', 'Wallhack', 'A frame round every enemy, through walls'],
  ['aimbot', 'Aimbot', 'While you aim or fire, the sights go to the nearest head in view'],
  ['god', 'God mode', 'Nothing hurts you'],
  ['noclip', 'Noclip', 'Fly, and go through walls. Jump rises, crouch drops'],
  ['endless', 'Endless ammo', 'The magazine never runs out'],
];

export class SpawnMenu {
  constructor(ui, parent) {
    this.ui = ui;
    this.open = false;
    this.onSpawn = null; // (command): the game sends it as chat
    this.onClose = null;
    this.catalog = spawnCatalog();
    this.byKey = new Map(this.catalog.map((e) => [e.key, e]));
    this.cat = 'all';
    const q = lsGet(QTY_KEY, 'auto');
    this.qty = QTYS.some(([v]) => String(v) === q) ? (q === 'auto' ? 'auto' : +q) : 'auto';
    this.query = { tokens: [], qty: null };
    this.recent = loadRecent();
    this.shown = []; // the entries listed, in order, and their rows
    this.rows = [];
    this.sel = -1;
    this.sentT = -1e9;

    this.root = el('div', 'spawnscr', parent);
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Admin menu');
    const bg = el('div', 'spawn-bg', this.root);
    const frame = el('div', 'spawn-frame paper', this.root);
    const head = el('div', 'map-head', frame);
    el('span', 'map-title', head, 'Admin');
    el('span', 'spawn-tag', head, 'No XP while a switch is on');
    this.count = el('span', 'map-coords', head, '');
    const close = iconButton('set-close btn-icon map-close', head, glyph('xmark'));
    close.title = touchMode() ? 'Close' : 'Close (` or Esc)';
    close.setAttribute('aria-label', 'Close admin menu');
    close.addEventListener('click', () => this.onClose?.());

    const powers = el('div', 'spawn-powers', frame);
    this.powers = POWERS.map(([key, label, tip]) => {
      const b = button('spawn-power', powers, label);
      b.type = 'button';
      b.title = tip;
      b.addEventListener('click', () => this.togglePower(key));
      return { key, label, b, on: false };
    });
    this.watchBtn = button('spawn-power', powers, 'Spectate');
    this.watchBtn.type = 'button';
    this.watchBtn.title = 'Watch the next player. Click again for the one after. Shift-click to stop';
    this.watchBtn.addEventListener('click', (ev) => {
      this.onSpawn?.(ev.shiftKey ? '/spectate off' : '/spectate next');
      this.say(ev.shiftKey ? 'Spectating off' : 'Spectating the next player');
      this.ui?.sound?.('ui_click');
    });
    this.paintPowers();

    const top = el('div', 'spawn-top', frame);
    const bar = el('label', 'spawn-search', top);
    svgEl('i', 'spawn-search-ico', bar, glyph('search'));
    this.input = el('input', 'spawn-field', bar);
    this.input.type = 'text';
    this.input.maxLength = 60;
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.placeholder = 'Search guns, rounds, bots, flags…';
    this.input.setAttribute('aria-label', 'Search what to spawn');
    this.input.setAttribute('aria-controls', 'spawn-list');
    this.input.addEventListener('input', () => {
      const was = this.query.tokens.length;
      this.query = parseQuery(this.input.value);
      // a new search looks through everything (a category picked while searching narrows it)
      if (!was && this.query.tokens.length) this.cat = 'all';
      this.render();
    });
    const qty = el('div', 'set-seg spawn-qty', top);
    qty.title = 'How many';
    this.qtyBtns = QTYS.map(([v, label, tip]) => {
      const b = button('seg-btn', qty, label);
      b.title = tip || `${label} at a time`;
      b.addEventListener('click', () => this.setQty(v));
      return b;
    });

    const body = el('div', 'spawn-body', frame);
    this.side = el('div', 'spawn-side', body);
    this.catBtns = new Map();
    for (const c of SPAWN_CATS) {
      const b = button('spawn-cat', this.side);
      el('span', 'spawn-cat-l', b, c.label);
      b.n = el('span', 'spawn-n', b, '');
      b.addEventListener('click', () => this.setCat(c.id));
      this.catBtns.set(c.id, b);
    }
    this.list = el('div', 'spawn-list', body);
    this.list.id = 'spawn-list';
    this.list.setAttribute('role', 'listbox');

    const foot = el('div', 'spawn-foot', frame);
    this.status = el('div', 'spawn-status', foot, '');
    const keys = el('div', 'map-keys', foot);
    for (const [k, t] of [
      ['↑↓', 'choose'],
      ['Enter', 'do it'],
      ['Shift+Enter', 'and stay open'],
      ['Tab', 'category'],
      ['` / Esc', 'close'],
    ]) keyHint(keys, 'gh', k, t);

    // the search box keeps the keys: a click on a row, a category or a count never takes the focus off it
    for (const n of [this.list, this.side, qty]) n.addEventListener('mousedown', (e) => e.preventDefault());
    this.root.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && (e.target === bg || e.target === this.root)) this.onClose?.();
    });
    this.list.addEventListener('pointermove', (e) => {
      const i = this.rows.indexOf(e.target.closest?.('.spawn-row'));
      if (i >= 0 && i !== this.sel) this.select(i, false);
    });
    this.list.addEventListener('click', (e) => {
      const i = this.rows.indexOf(e.target.closest?.('.spawn-row'));
      if (i >= 0) this.spawn(i, false);
    });
    // (stopped here: none of these keys are the game's while the menu is up)
    this.root.addEventListener('keydown', (e) => this.key(e));
    this.syncQty();
  }

  setOpen(open) {
    open = !!open;
    if (open === this.open) return;
    this.open = open;
    this.root.hidden = !open;
    this.ui.root.classList.toggle('spawn-open', open);
    if (open) {
      this.cat = 'all';
      this.recent = loadRecent();
      this.say('');
      this.paintPowers();
      this.render();
      // what was searched last stays, selected: Enter spawns it again, a letter starts a new search. (Focused on the
      // next tick, so the key that opened the menu is not typed into it)
      // a phone's keyboard would cover the list, so the search stays unfocused until it is tapped
      if (!touchMode()) setTimeout(() => {
        if (!this.open) return;
        this.input.focus({ preventScroll: true });
        this.input.select();
      }, 0);
    } else this.input.blur();
  }

  // what the server last said (self.god and the rest), so the switches match
  setPowers(self) {
    for (const p of this.powers) p.on = !!self[p.key];
    this.paintPowers();
  }

  paintPowers() {
    for (const p of this.powers) {
      p.b.textContent = `${p.label}: ${p.on ? 'on' : 'off'}`;
      p.b.classList.toggle('on', p.on);
      p.b.setAttribute('aria-pressed', String(p.on));
    }
  }

  togglePower(key) {
    const p = this.powers.find((q) => q.key === key);
    p.on = !p.on;
    this.paintPowers();
    this.onSpawn?.(`/${key} ${p.on ? 'on' : 'off'}`);
    this.sentT = performance.now();
    this.say(`${p.label} ${p.on ? 'on' : 'off'}`);
    this.ui.sound('ui_click');
  }

  setCat(id) {
    if (!CAT[id]) return;
    this.cat = id;
    this.render();
  }

  setQty(v) {
    this.qty = v;
    lsSet(QTY_KEY, String(v));
    this.syncQty();
    this.render(true);
  }

  syncQty() {
    this.qtyBtns.forEach((b, i) => b.classList.toggle('on', QTYS[i][0] === this.qty));
  }

  // how many of e a spawn makes now: the number typed, else the count picked, within what one command can make
  amount(e) {
    if (!e.max) return 0;
    const want = this.query.qty ?? (this.qty === 'auto' ? e.auto : this.qty);
    return Math.max(1, Math.min(e.max, want));
  }

  inCat(e, cat) {
    if (cat === 'all') return true;
    if (cat === 'recent') return this.recent.includes(e.key);
    return e.cat === cat;
  }

  // keep: the same entry stays selected (the count changed, nothing moved)
  render(keep = false) {
    const was = keep ? this.shown[this.sel] : null;
    const tokens = this.query.tokens;
    const searching = tokens.length > 0;
    const recentEntries = this.recent.map((k) => this.byKey.get(k)).filter(Boolean);
    const pool = searching ? searchSpawns(this.catalog, tokens, this.recent) : this.catalog;
    // per category: what fits the search, or everything in it
    for (const c of SPAWN_CATS) {
      const n = c.id === 'recent' ? (searching ? pool.filter((e) => this.recent.includes(e.key)).length : recentEntries.length) : pool.filter((e) => this.inCat(e, c.id)).length;
      const b = this.catBtns.get(c.id);
      b.n.textContent = String(n);
      b.classList.toggle('on', c.id === this.cat);
      b.classList.toggle('none', n === 0);
    }
    this.list.textContent = '';
    this.shown = [];
    this.rows = [];
    const section = (label) => el('div', 'spawn-sec', this.list, label);
    if (!searching && this.cat === 'all') {
      // browsing everything: what was spawned lately first, then each category under its heading
      if (recentEntries.length) {
        section('Recent');
        for (const e of recentEntries) this.row(e);
      }
      for (const c of SPAWN_CATS) {
        const list = this.catalog.filter((e) => e.cat === c.id);
        if (!list.length) continue;
        section(c.label);
        for (const e of list) this.row(e);
      }
    } else {
      const list = !searching && this.cat === 'recent' ? recentEntries : pool.filter((e) => this.inCat(e, this.cat));
      for (const e of list) this.row(e);
    }
    if (!this.rows.length) {
      const elsewhere = searching && this.cat !== 'all' ? pool.length : 0;
      el('div', 'spawn-note', this.list, elsewhere ? `Nothing in ${CAT[this.cat].label} - ${elsewhere} found in Everything (Tab)` : searching ? 'Nothing fits that. Try fewer letters.' : 'Nothing spawned yet.');
    }
    this.count.textContent = searching ? `${this.rows.length} found` : `${this.catalog.length} things`;
    const i = was ? this.shown.indexOf(was) : -1;
    this.select(i >= 0 ? i : this.rows.length ? 0 : -1, true);
  }

  row(e) {
    const r = el('div', `spawn-row ${e.kind} cat-${e.cat}`, this.list);
    r.setAttribute('role', 'option');
    svgEl('i', 'spawn-ico', r, e.icon);
    const txt = el('span', 'spawn-txt', r);
    el('span', 'spawn-name', txt, e.name);
    el('span', 'spawn-sub', txt, e.sub);
    const n = this.amount(e);
    el('span', 'spawn-amt', r, n ? `×${n}` : '');
    r.title = n ? `${e.name}: ${n}` : e.name;
    this.shown.push(e);
    this.rows.push(r);
  }

  select(i, scroll) {
    const old = this.rows[this.sel];
    if (old) {
      old.classList.remove('on');
      old.setAttribute('aria-selected', 'false');
    }
    this.sel = i;
    const r = this.rows[i];
    if (!r) return;
    r.classList.add('on');
    r.setAttribute('aria-selected', 'true');
    if (scroll) r.scrollIntoView({ block: 'nearest' });
  }

  // the arrow keys through a grid of rows: up / down to the nearest row on the next line that way
  step(dx, dy) {
    if (!this.rows.length) return;
    if (this.sel < 0) return this.select(0, true);
    if (dx) return this.select((this.sel + dx + this.rows.length) % this.rows.length, true);
    const cur = this.rows[this.sel].getBoundingClientRect();
    const cx = cur.left + cur.width / 2;
    let best = -1;
    let bestD = Infinity;
    this.rows.forEach((r, i) => {
      const b = r.getBoundingClientRect();
      const ahead = dy > 0 ? b.top - cur.bottom : cur.top - b.bottom;
      if (ahead < -2) return;
      const d = ahead * 10 + Math.abs(b.left + b.width / 2 - cx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) this.select(best, true);
  }

  spawn(i, close) {
    const e = this.shown[i];
    if (!e) return;
    const n = this.amount(e);
    this.onSpawn?.(e.cmd(n));
    this.sentT = performance.now();
    this.recent = [e.key, ...this.recent.filter((k) => k !== e.key)].slice(0, RECENT_MAX);
    lsSet(RECENT_KEY, JSON.stringify(this.recent));
    this.say(n ? `${n} × ${e.name}` : `${e.name}…`);
    if (this.rows[i]) replay(this.rows[i], 'fired');
    this.ui.sound('ui_click');
    if (close) this.onClose?.();
  }

  // the server's answer to what was just sent (a system chat line), on the menu's status line
  serverSays(text) {
    if (!this.open || performance.now() - this.sentT > 3000 || text.startsWith('[debug]')) return;
    this.say(text, /^(no |which )/i.test(text));
  }

  say(text, bad = false) {
    this.status.textContent = text;
    this.status.classList.toggle('err', bad);
  }

  key(e) {
    e.stopPropagation();
    if (e.code === SPAWN_KEY) {
      e.preventDefault();
      if (!e.repeat) this.onClose?.();
      return;
    }
    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        if (this.input.value) {
          this.input.value = '';
          this.query = parseQuery('');
          this.render();
        } else this.onClose?.();
        break;
      case 'Enter':
        e.preventDefault();
        if (!e.repeat) this.spawn(this.sel, !e.shiftKey);
        break;
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault();
        this.step(0, e.key === 'ArrowDown' ? 1 : -1);
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        // (the caret's keys while there is text to move through)
        if (this.input.value && document.activeElement === this.input) break;
        e.preventDefault();
        this.step(e.key === 'ArrowRight' ? 1 : -1, 0);
        break;
      case 'PageDown':
      case 'PageUp':
        e.preventDefault();
        for (let k = 0; k < 4; k++) this.step(0, e.key === 'PageDown' ? 1 : -1);
        break;
      case 'Tab': {
        e.preventDefault();
        // through the categories that have something in them
        const ids = SPAWN_CATS.map((c) => c.id).filter((id) => id === this.cat || !this.catBtns.get(id).classList.contains('none'));
        const i = ids.indexOf(this.cat);
        this.setCat(ids[(i + (e.shiftKey ? -1 : 1) + ids.length) % ids.length]);
        break;
      }
    }
  }
}
