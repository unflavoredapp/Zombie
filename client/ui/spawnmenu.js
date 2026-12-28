// The admin panel [`]: a sheet down the right side, with the game going on in sight beside it. Three pages: what one can turn on for oneself
// (wallhack, aimbot, god mode, noclip, endless ammunition), the guns and what they are loaded with, and what can be done to the match. A few
// letters typed find any of it. Only a player the server said is an admin (WELCOMEF.ADMIN) is offered it, and what it does goes out as admin
// chat commands (/aimbot, /gun, /endmatch, ...): the server checks each one itself (server/game/commands.js), so there is nothing here for
// anybody else to turn on. Everything starts off.
//
// It is made once, the first time it is asked for, and after that only shown and hidden: opening it does no work.
//
// Search: each word typed has to fit the name somewhere - its start, the start of one of its words, its initials
// ("hr": Hunting Rifle), its key, its page or, failing those, its letters in order. A trailing number is how many ("frag 5").
import { ITEM, ITEM_DEFS, WEAPONS } from '../../shared/defs.js';
import { ROUNDS } from '../../shared/rounds.js';
import { PVP_CAP, pvpInfo } from '../../shared/pvp.js';
import { roundIcon } from './roundicon.js';
import { el, svgEl, iconButton, button } from './dom.js';
import { itemIcon, glyph } from './icons.js';
import { allOpen, setAllOpen } from '../net/pvpkit.js';
import { pvpXp } from './unlocks.js';
import './ux-admin.css';

// (a fixed key, not a keybind: the menu is not everybody's, so it has no place in the settings' list)
export const SPAWN_KEY = 'Backquote';
// (what a match has no hands for: build tools, the campaign's noisemakers and flares)
const NOT_HERE = new Set(['HAMMER', 'WALKIE', 'FLARE_GUN', 'FLAREGUN']);
const THROWN = [['GRENADE', 2], ['MOLOTOV', 2]];
const PAGES = [['you', 'You'], ['guns', 'Weapons'], ['match', 'Match']];
const POWERS = [
  ['god', 'God mode', 'Nothing hurts you'],
  ['endless', 'Endless ammo', 'The magazine never runs out'],
  ['aimbot', 'Aimbot', 'While you aim or fire, the sights go to the nearest head'],
  ['wallhack', 'Wallhack', 'A frame round every enemy, through walls'],
  ['noclip', 'Noclip', 'Fly through walls. Jump rises, crouch drops'],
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
    catWords: e.cat,
  };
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

/** The entries that fit, best first. */
function searchFor(catalog, tokens) {
  return catalog.map((e, i) => ({ e, i, s: scoreEntry(e, tokens) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.e.name.length - b.e.name.length || a.i - b.i).map((x) => x.e);
}


export class SpawnMenu {
  constructor(ui, parent) {
    this.ui = ui;
    this.parent = parent;
    this.open = false;
    this.onSpawn = null; // (command): the game sends it as chat
    this.onClose = null;
    this.on = {}; // the switches, as the server last said
    this.still = false; // the bots
    this.sentT = -1e9;
  }

  // ---- made the first time it is opened
  make() {
    this.root = el('div', 'adm', this.parent);
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Admin panel');
    const sheet = el('div', 'adm-sheet', this.root);
    const head = el('div', 'adm-head', sheet);
    el('b', '', head, 'Admin');
    this.status = el('span', 'adm-status', head, '');
    const x = iconButton('adm-x', head, glyph('xmark'));
    x.title = 'Close (` or Esc)';
    x.setAttribute('aria-label', 'Close admin panel');
    x.addEventListener('click', () => this.onClose?.());
    const bar = el('label', 'adm-search', sheet);
    svgEl('i', '', bar, glyph('search'));
    this.input = el('input', '', bar);
    Object.assign(this.input, { type: 'text', maxLength: 60, autocomplete: 'off', spellcheck: false, placeholder: 'Type to find anything' });
    this.input.setAttribute('aria-label', 'Find anything');
    this.input.addEventListener('input', () => this.find());
    const nav = el('div', 'adm-nav', sheet);
    this.tabs = PAGES.map(([id, text]) => {
      const b = button('adm-tab', nav, text);
      b.addEventListener('click', () => this.go(id));
      return [id, b];
    });
    const body = el('div', 'adm-body', sheet);
    this.pages = Object.fromEntries(PAGES.map(([id]) => [id, el('div', 'adm-page', body)]));
    this.found = el('div', 'adm-page', body);
    this.found.hidden = true;
    this.catalog = []; // everything there is a name for: { name, sub, icon, run(n) }
    this.you(this.pages.you);
    this.guns(this.pages.guns);
    this.match(this.pages.match);
    // a click beside it is back to the game
    this.root.addEventListener('pointerdown', (e) => e.target === this.root && this.onClose?.());
    // (stopped here: none of these keys are the game's while it is up)
    this.root.addEventListener('keydown', (e) => this.key(e));
    this.go('you');
  }

  // sends a command and says so
  send(cmd, say) {
    this.onSpawn?.(cmd);
    this.sentT = performance.now();
    this.say(say);
    this.ui.sound('ui_click');
  }
  // names it for the search
  list(page, name, sub, icon, alias, run) {
    this.catalog.push(entry({ name, sub, icon, alias, cat: [page], run }));
  }
  part(into, title) {
    el('h3', 'adm-h', into, title);
  }
  // a switch: label, what it does, and whether it is on. flip(): turned over
  toggle(into, label, sub, flip) {
    const b = button('adm-switch', into);
    const t = el('span', '', b);
    el('b', '', t, label);
    el('em', '', t, sub);
    el('i', '', b);
    b.setAttribute('role', 'switch');
    b.addEventListener('click', flip);
    return b;
  }
  act(into, page, name, sub, icon, cmd, alias = [], cls = '') {
    const run = () => this.send(cmd, name);
    const b = button(`adm-act ${cls}`, into);
    svgEl('i', '', b, glyph(icon));
    el('span', '', b, name);
    b.title = sub;
    b.addEventListener('click', run);
    this.list(page, name, sub, glyph(icon), alias, run);
    return b;
  }

  you(into) {
    this.powers = POWERS.map(([key, label, sub]) => {
      const flip = () => {
        this.on[key] = !this.on[key];
        this.paint();
        this.send(`/${key} ${this.on[key] ? 'on' : 'off'}`, `${label} ${this.on[key] ? 'on' : 'off'}`);
      };
      this.list('switches', label, sub, glyph('bolt'), [key, 'hack', 'power'], flip);
      return [key, this.toggle(into, label, sub, flip)];
    });
    const open = () => {
      setAllOpen(!allOpen());
      this.paint();
      this.send(`/unlock ${allOpen() ? 'on' : 'off'}`, allOpen() ? 'Every camo and attachment is open' : 'Back to what you have earned');
    };
    this.openAll = this.toggle(into, 'Unlock everything', 'Every camo and attachment in your loadout, to try them', open);
    this.list('you', 'Unlock everything', 'Every camo and attachment', glyph('lock'), ['camos', 'attachments'], open);
    this.part(into, 'Your level');
    const row = el('div', 'adm-level', into);
    this.level = el('input', '', row);
    Object.assign(this.level, { type: 'range', min: 1, max: PVP_CAP, step: 1 });
    this.level.setAttribute('aria-label', 'Your level');
    this.levelN = el('b', '', row, '');
    this.level.addEventListener('input', () => (this.levelN.textContent = this.level.value));
    this.level.addEventListener('change', () => this.send(`/level ${this.level.value}`, `Level ${this.level.value}`));
    this.part(into, 'Right now');
    const acts = el('div', 'adm-acts', into);
    this.act(acts, 'you', 'Heal', 'Full health and a full vest', 'heart', '/heal', ['armor', 'vest', 'hp']);
    this.act(acts, 'you', 'Respawn', 'You fall where you stand and come back', 'skull', '/kill', ['kill', 'die']);
    this.act(acts, 'you', 'Switch teams', 'You come back on the other side', 'flag', '/team', ['side', 'swap']);
  }

  guns(into) {
    const groups = [['Primary', (w) => w.slot === 0 && !w.melee], ['Sidearms', (w) => w.slot === 1], ['Up close', (w) => w.melee]];
    const all = Object.entries(ITEM).filter(([key, id]) => WEAPONS[id] && ITEM_DEFS[id]?.cat === 'weapon' && !NOT_HERE.has(key));
    this.part(into, 'Bullets');
    const rounds = el('div', 'adm-rounds', into);
    this.rounds = ROUNDS.map((r, k) => {
      const run = () => {
        this.rounds.forEach((b, i) => b.classList.toggle('on', i === k));
        this.send(`/round ${k}`, `${r.name} bullets`);
      };
      const b = button('adm-round', rounds);
      svgEl('i', '', b, roundIcon(k));
      el('span', '', b, r.name);
      b.title = r.blurb;
      b.addEventListener('click', run);
      this.list('bullets', r.name, r.blurb, roundIcon(k), ['rounds', 'ammo', 'load'], run);
      return b;
    });
    const tile = (grid, name, icon, run) => {
      const b = button('adm-gun', grid);
      svgEl('i', '', b, icon);
      el('span', '', b, name);
      b.addEventListener('click', () => run());
    };
    const left = new Set(all);
    for (const [title, fits] of groups) {
      const list = [...left].filter(([, id]) => fits(WEAPONS[id]));
      if (!list.length) continue;
      this.part(into, title);
      const grid = el('div', 'adm-guns', into);
      for (const it of list) {
        left.delete(it);
        const [key, id] = it, { name } = ITEM_DEFS[id], run = () => this.send(`/gun ${key.toLowerCase()}`, name);
        tile(grid, name, itemIcon(id), run);
        this.list('weapons', name, title, itemIcon(id), [key, 'gun'], run);
      }
    }
    this.part(into, 'Throwables');
    const grid = el('div', 'adm-guns', into);
    for (const [key, n0] of THROWN) {
      const id = ITEM[key], { name } = ITEM_DEFS[id], run = (n = n0) => this.send(`/give ${key.toLowerCase()} ${Math.min(20, n)}`, `${Math.min(20, n)} × ${name}`);
      for (const n of [n0, 10]) tile(grid, `${name} ×${n}`, itemIcon(id), () => run(n));
      this.list('throwables', name, 'Type a number after it for how many', itemIcon(id), [key, 'grenades'], run);
    }
  }

  match(into) {
    const flip = () => {
      this.still = !this.still;
      this.paint();
      this.send(`/bots ${this.still ? 'off' : 'on'}`, this.still ? 'The bots stand still' : 'The bots fight again');
    };
    this.bots = this.toggle(into, 'Freeze the bots', 'They stand still and hold fire', flip);
    this.list('match', 'Freeze the bots', 'Or wake them', glyph('person'), ['stop', 'pause', 'wake', 'bots'], flip);
    this.flagsH = el('h3', 'adm-h', into, 'Go to a flag');
    this.flags = el('div', 'adm-flags', into);
    for (const l of 'ABCDE') {
      const run = () => this.send(`/flag ${l.toLowerCase()}`, `Flag ${l}`);
      button('adm-flag', this.flags, l).addEventListener('click', run);
      this.list('match', `Flag ${l}`, 'Go there, in Conquest', glyph('flag'), ['teleport', 'tp', 'go'], run);
    }
    this.part(into, 'Watch the others');
    const watch = el('div', 'adm-acts', into);
    this.act(watch, 'match', 'Watch the next player', 'Again for the one after', 'people', '/spectate next', ['spectate']);
    this.act(watch, 'match', 'Stop watching', 'Back to yourself', 'xmark', '/spectate off', ['spectate', 'off']);
    this.part(into, 'The match');
    const acts = el('div', 'adm-acts', into);
    this.act(acts, 'match', 'Drop the enemy team', 'All of them at once', 'skull', '/wipeout', ['kill', 'nuke'], 'hot');
    this.act(acts, 'match', 'End the match', 'Whoever is ahead has it', 'trophy', '/endmatch', ['finish', 'next', 'map'], 'hot');
  }

  // ---- shown and hidden
  setOpen(open) {
    open = !!open;
    if (open === this.open) return;
    if (open && !this.root) this.make();
    this.open = open;
    this.root.hidden = !open;
    if (!open) return void this.input.blur();
    this.say('');
    this.input.value = '';
    this.find();
    this.level.value = String(pvpInfo(this.xp ?? pvpXp()).level);
    this.levelN.textContent = this.level.value;
    this.flags.hidden = this.flagsH.hidden = !document.body.classList.contains('in-front');
    this.paint();
    // (on the next tick, so that the key that opened it is not typed into it)
    setTimeout(() => this.open && this.input.focus({ preventScroll: true }), 0);
  }
  // what the server last said (self.god and the rest) and our XP, so that it shows how things stand
  setPowers(self, xp) {
    for (const [key] of POWERS) this.on[key] = !!self[key];
    this.xp = xp;
  }
  paint() {
    const set = (b, on) => {
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    };
    for (const [key, b] of this.powers) set(b, !!this.on[key]);
    set(this.bots, this.still);
    set(this.openAll, allOpen());
  }
  go(id) {
    this.page = id;
    if (this.input.value) {
      this.input.value = '';
      this.find();
    }
    this.show();
  }
  show() {
    const searching = !this.found.hidden;
    for (const [id, b] of this.tabs) {
      this.pages[id].hidden = searching || id !== this.page;
      b.classList.toggle('on', !searching && id === this.page);
      b.setAttribute('aria-pressed', String(!searching && id === this.page));
    }
  }

  find() {
    const { tokens, qty } = parseQuery(this.input.value);
    this.found.hidden = !tokens.length;
    this.found.textContent = '';
    this.hits = tokens.length ? searchFor(this.catalog, tokens).slice(0, 14).map((e) => {
      const b = button('adm-hit', this.found);
      svgEl('i', '', b, e.icon);
      const t = el('span', '', b);
      el('b', '', t, e.name);
      el('em', '', t, e.sub);
      b.run = () => e.run(qty ?? undefined);
      b.addEventListener('click', b.run);
      return b;
    }) : [];
    if (tokens.length && !this.hits.length) el('p', 'adm-none', this.found, 'Nothing fits that. Try fewer letters.');
    this.pickHit(0);
    this.show();
  }
  pickHit(k) {
    if (!this.hits.length) return;
    this.hit = (k + this.hits.length) % this.hits.length;
    this.hits.forEach((b, i) => b.classList.toggle('on', i === this.hit));
    this.hits[this.hit].scrollIntoView({ block: 'nearest' });
  }

  // the server's answer to what was just sent (a system chat line), on the panel's own line
  serverSays(text) {
    if (!this.open || performance.now() - this.sentT > 3000 || text.startsWith('[debug]')) return;
    this.say(text, /^(no |which |usage)/i.test(text));
  }
  say(text, bad = false) {
    this.status.textContent = text;
    this.status.classList.toggle('err', bad);
  }

  key(e) {
    e.stopPropagation();
    if (e.code === SPAWN_KEY || (e.key === 'Escape' && !this.input.value)) {
      e.preventDefault();
      if (!e.repeat) this.onClose?.();
    } else if (e.key === 'Escape') {
      this.input.value = '';
      this.find();
    } else if (e.key === 'Tab' && !this.hits.length) {
      e.preventDefault();
      const i = PAGES.findIndex(([id]) => id === this.page);
      this.go(PAGES[(i + (e.shiftKey ? PAGES.length - 1 : 1)) % PAGES.length][0]);
      this.input.focus({ preventScroll: true });
    } else if (this.hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      this.pickHit(this.hit + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' && this.hits.length && e.target === this.input) {
      e.preventDefault();
      if (!e.repeat) this.hits[this.hit].run();
    }
  }
}
