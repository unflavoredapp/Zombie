// The loadout: the gun one carries, large, in the middle of an open floor, and one row along the foot of it - the guns, or what can go on
// this one in the place that is being changed. A place is picked from the words over the row, or off the gun itself. Each gun keeps its own
// (net/pvpkit.js). A page of the lobby (splash.js), and the whole screen over a match (LoadoutScreen: Game.toggleLoadout), where what is
// picked is what one comes back with.
import { el, button } from './dom.js';
import { itemIcon } from './icons.js';
import { roundIcon } from './roundicon.js';
import { camoSwatch, choice, mark, tip, dropTip, takes, takesFor, pvpXp } from './unlocks.js';
import { WEAPONS, FIT, ITEM, LENSES } from '../../shared/defs.js';
import { CAMO_OF } from '../../shared/deathmatch.js';
import { roundOf, roundSays } from '../../shared/rounds.js';
import { PARTS, PART_SLOTS, packParts, partsFx, magOf } from '../../shared/attach.js';
import { GUNS, SIDEARMS, CAMOS, PERKS, ROUNDS, LIGHTS, partNeeds, partOpen, pvpInfo, isOpen } from '../../shared/pvp.js';
import { kit, kitAt, setKit, setOf, setGun, onKit, challenges } from '../net/pvpkit.js';
import { onProgress } from '../net/progress.js';
import { onAchievements, refreshAchievements } from '../net/achievements.js';
import { accountState } from '../net/account.js';
import './ux-loadout.css';

const CAN = 4, TORCH = 8; // (render/models/fittings.js, which is only loaded with the models)
const KINDS = [['gun', 'Primary', GUNS], ['side', 'Sidearm', SIDEARMS], ['perk', 'Perk', PERKS]];
const PLACES = [['guns', 'Guns'], ['optic', 'Optic'], ['muzzle', 'Muzzle'], ['grip', 'Grip'], ['mag', 'Magazine'], ['round', 'Bullets'], ['camo', 'Camo'], ['light', 'Light']];
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
// (what stands for nothing in a place: a post between two ears, a bare barrel, an empty rail, a plain magazine)
const bare = (d) => `<svg viewBox="0 0 50 30" aria-hidden="true"><path d="${d}" fill="none" stroke="#c3ccd6" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
const BARE = { optic: bare('M6 25H44M12 25V12H17V25M33 25V12H38V25M23.4 25V9H26.6V25'), muzzle: bare('M4 11H38V19H4ZM38 9H43V21H38Z'), grip: bare('M4 9H46V15H4ZM10 15V18M18 15V18M26 15V18M34 15V18M42 15V18'), mag: bare('M18 3H32V8L30 27H16L18 8Z') };
const STATS = ['Damage', 'Fire rate', 'Accuracy', 'Control', 'Mobility', 'Reload', 'Magazine'];

export class LoadoutView {
  // xp: our PvP XP as it stands
  constructor(parent, xp = pvpXp) {
    this.xp = xp;
    this.kind = 'gun';
    this.place = 'guns';
    this.look = { gun: 0, side: 0 }; // the one in the middle: the one carried, or one still shut that they want to see
    this.over = {}; // what is under the pointer: tried on, not picked
    this.up = false;
    this.root = el('div', 'ld', parent);

    const floor = (this.floor = el('div', 'ld-floor', this.root));
    this.view = el('div', 'ld-view', floor);
    const head = el('div', 'ld-head', floor);
    const kinds = el('div', 'ld-kinds', head);
    this.kinds = KINDS.map(([id, text]) => {
      const b = button('ld-kind', kinds, text);
      b.addEventListener('click', () => this.go(id));
      return [id, b];
    });
    this.name = el('b', 'ld-name', head, '');
    this.state = el('span', 'ld-state', head, '');
    const stats = el('div', 'ld-stats', floor);
    this.stats = STATS.map((name) => {
      const s = el('div', 'ld-stat', stats);
      el('span', '', s, name);
      const bar = el('div', 'ld-bar', s);
      return { was: el('i', 'was', bar), bar: el('i', '', bar), v: el('b', '', s, '') };
    });
    // what can be changed, pinned to where it is on the gun
    this.pins = Object.fromEntries(['muzzle', 'optic', 'grip', 'light', 'mag'].map((id) => {
      const line = el('i', 'ld-line', this.view), b = button('ld-pin', this.view);
      el('span', '', b, PLACES.find((p) => p[0] === id)[1]);
      const v = el('b', '', b, '');
      b.addEventListener('click', () => this.goPlace(id));
      return [id, { b, v, line }];
    }));

    const dock = el('div', 'ld-dock', this.root);
    const nav = (this.nav = el('div', 'ld-nav', dock));
    this.places = PLACES.map(([id, text]) => {
      const b = button('ld-place', nav, text);
      b.addEventListener('click', () => this.goPlace(id));
      return [id, b];
    });
    this.row = el('div', 'ld-row', dock);
    // (a wheel over the row runs it along)
    this.row.addEventListener('wheel', (e) => {
      if (this.row.scrollWidth <= this.row.clientWidth) return;
      e.preventDefault();
      this.row.scrollLeft += e.deltaY || e.deltaX;
    }, { passive: false });
    for (const on of [onProgress, onAchievements, onKit]) on(() => this.up && this.sync());
  }

  show() {
    this.up = true;
    dropTip();
    const now = kitAt(this.xp());
    this.look = { gun: now.gun, side: now.side };
    this.over = {};
    if (accountState().user) refreshAchievements();
    this.fill();
    this.run();
  }
  hide() {
    this.up = false;
    dropTip();
    cancelAnimationFrame(this.raf);
  }

  async run() {
    const { gunStage } = await import('./gunstage.js');
    if (!this.up) return;
    if (!this.thumbs) {
      this.thumbs = { light0: gunStage().thumb('light') };
      for (const slot of PART_SLOTS) PARTS[slot].forEach((p, k) => k && (this.thumbs[slot + k] = gunStage().thumb(slot, k)));
      this.fill();
    }
    cancelAnimationFrame(this.raf);
    let last = performance.now();
    const frame = (now) => {
      if (!this.up) return;
      this.raf = requestAnimationFrame(frame);
      const st = gunStage();
      if (now - last < (st.idle < 0.5 || st.slide ? 12 : 30)) return; // (half the frames are enough for something that hardly moves)
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (st.canvas.parentNode !== this.view) this.view.prepend(st.canvas);
      st.set(...this.shown);
      const w = this.view.clientWidth, h = this.view.clientHeight;
      st.draw(w, h, dt);
      this.pin(st.spots(w, h), w, h);
    };
    this.raf = requestAnimationFrame(frame);
  }
  // the labels over and under the gun, each with a line to its place on it
  pin(at, w, h) {
    if (!at) return;
    const spread = (list, y) => {
      // (along one line, in the order they stand on the gun, and never one over another)
      list = list.filter((id) => !this.pins[id].b.hidden);
      if (!list.length) return;
      if (at.muzzle[0] < at.mag[0]) list.reverse();
      const xs = list.map((id) => at[id][0]), gap = Math.min(w * 0.2, 170);
      for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
      const past = Math.max(0, xs[xs.length - 1] - w * (y < h / 2 ? 0.7 : 0.92));
      list.forEach((id, i) => {
        const { b, line } = this.pins[id], [px, py] = at[id], x = Math.max(w * 0.07 + i * gap, xs[i] - past);
        b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
        const from = y < py ? y + b.offsetHeight / 2 : y - b.offsetHeight / 2, dx = px - x, dy = py - from;
        line.style.width = `${Math.hypot(dx, dy).toFixed(1)}px`;
        line.style.transform = `translate(${x.toFixed(1)}px, ${from.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
      });
    };
    spread(['optic', 'muzzle'], h * 0.2);
    spread(['mag', 'grip', 'light'], h * 0.9);
  }

  // ---- where we are
  go(kind) {
    this.kind = kind;
    this.place = 'guns';
    this.over = {};
    this.fill();
  }
  goPlace(id) {
    this.place = id;
    this.over = {};
    this.fill();
  }
  // the gun in the middle: whether it is the primary or the sidearm, which of the list, and as the list has it
  get of() {
    return this.kind === 'side' ? 'side' : 'gun';
  }
  get entry() {
    return (this.of === 'side' ? SIDEARMS : GUNS)[this.look[this.of]];
  }
  change(what) {
    setGun(this.of, this.look[this.of], what);
    this.sync();
  }
  // a camo's colours on this gun (some come in a finish of their own, not in the team's colours)
  colors(o, c) {
    return !c.item && o.plain ? '#8d9298' : camoSwatch(c);
  }
  camoName(c, o = this.entry) {
    return !c.item && o.plain ? 'Factory finish' : c.name;
  }

  // ---- the row along the foot: what there is to pick from, made again whenever that changes
  fill() {
    dropTip();
    this.row.textContent = '';
    this.row.scrollLeft = 0;
    this.tiles = [];
    const xp = this.xp(), level = (this.level = pvpInfo(xp).level), gun = this.entry.gun;
    // o: { name, sub, ico, open() , on(), pick(), over, need, note }
    const tile = (cls, o) => {
      const c = choice(`ld-tile ${cls}`, this.row, o.name, o.sub || '', () => {
        if (!o.look && !o.open()) return;
        o.pick();
        this.sync();
      });
      c.ico.innerHTML = o.ico;
      tip(c.b, () => {
        const open = o.open();
        return open && !o.note ? null : { title: o.name, note: o.note, open, need: o.need, pic: o.ico };
      });
      if (o.over) for (const [n, v] of [['pointerenter', o.over], ['pointerleave', {}]]) c.b.addEventListener(n, () => {
        this.over = v;
        this.sync();
      });
      this.tiles.push({ c, o });
      return c;
    };
    const done = () => challenges();
    if (this.kind === 'perk') PERKS.forEach((o, k) => tile('perk', { name: o.name, sub: o.blurb, ico: itemIcon(o.medic ? ITEM.MEDKIT : ITEM.AMMO_762), open: () => isOpen(o, this.level, done()), on: () => kitAt(this.xp()).perk === k, pick: () => setKit({ perk: k }), need: takesFor(o, xp) }));
    else if (this.place === 'guns') {
      const id = this.of, list = id === 'side' ? SIDEARMS : GUNS;
      list.forEach((o, k) => tile('gun', { name: o.name, sub: o.blurb, look: true, ico: itemIcon(o.gun), open: () => isOpen(o, this.level, done()), on: () => kitAt(this.xp())[id] === k, seen: () => this.look[id] === k, pick: () => {
        this.look[id] = k;
        if (isOpen(o, this.level, done())) setKit({ [id]: k });
      }, need: takesFor(o, xp) }));
    } else if (this.place === 'camo') CAMOS.forEach((o, k) => tile('camo', { name: this.camoName(o), ico: `<span style="background:${this.colors(this.entry, o)}"></span>`, open: () => isOpen(o, this.level, done(), gun), on: () => this.has.camo === k, pick: () => this.change({ camo: k }), over: { camo: k }, need: takesFor(o, xp, gun, `${o.name} camo`) }));
    else if (this.place === 'round') ROUNDS.forEach((o, k) => tile('round', { name: o.name, sub: roundSays(k, gun), ico: roundIcon(k), open: () => isOpen(o, this.level, done()), on: () => this.has.round === k, pick: () => this.change({ round: k }), over: { round: k }, need: takesFor(o, xp, 0, `${o.name} bullets`) }));
    else if (this.place === 'light') {
      el('span', 'ld-of', this.row, 'Color');
      LIGHTS.forEach((o, k) => tile('dot', { name: o.name, ico: `<span style="background:${hex(LENSES[o.lens] || 0xfff6dc)}"></span>`, open: () => isOpen(o, this.level, done()), on: () => kitAt(this.xp()).light === k, pick: () => setKit({ light: k }), over: { light: k }, need: takesFor(o, xp, 0, `${o.name} light`) }));
      el('span', 'ld-of', this.row, 'Light camo');
      CAMOS.forEach((o, k) => o.mastery || tile('camo', { name: k ? o.name : 'Black', ico: `<span style="background:${k ? camoSwatch(o) : '#2b2d31'}"></span>`, open: () => isOpen(o, this.level, done()), on: () => kitAt(this.xp()).lcamo === k, pick: () => setKit({ lcamo: k }), over: { lcamo: k }, need: takesFor(o, xp, 0, `${o.name} camo`) }));
    } else {
      const slot = this.place, o = this.entry;
      let n = 0;
      PARTS[slot].forEach((p, k) => {
        const by = partNeeds(o, slot, k);
        if (by === null) return;
        n++;
        tile('part', { name: p.name, sub: p.note, ico: k ? `<img src="${this.thumbs?.[slot + k] || ''}" alt="">` : BARE[slot], open: () => partOpen(o, slot, k, this.level, done()), on: () => this.has[slot] === k, pick: () => this.change({ [slot]: k }), over: { [slot]: k }, need: by && takes(p.name, { by }, level) });
      });
      if (n < 2) el('p', 'ld-none', this.row, slot === 'optic' ? `The ${o.name} keeps its own sights.` : `Nothing else fits here on the ${o.name}.`);
    }
    this.sync();
  }
  // the n-th of the row, by its number key
  key(n) {
    this.tiles[n - 1]?.c.b.click();
  }

  sync() {
    const xp = this.xp(), done = challenges(), level = (this.level = pvpInfo(xp).level), mine = kitAt(xp), all = kit();
    const id = this.of, k = this.look[id], o = this.entry, w = WEAPONS[o.gun], open = isOpen(o, level, done);
    const has = (this.has = setOf(id, k, level)), s = { ...has, ...this.over };
    const light = this.over.light ?? all.light, lcamo = this.over.lcamo ?? all.lcamo;
    const perk = this.kind === 'perk';
    this.root.classList.toggle('perks', perk);
    this.root.classList.toggle('shut', !open);
    for (const [list, now] of [[this.kinds, this.kind], [this.places, this.place]]) for (const [n, b] of list) {
      b.classList.toggle('on', n === now);
      b.setAttribute('aria-pressed', String(n === now));
    }
    for (const { c, o: q } of this.tiles) {
      mark(c, q.on(), q.open(), q.need?.short || '');
      c.b.classList.toggle('look', !!q.seen?.());
    }
    this.name.textContent = perk ? PERKS[mine.perk].name : o.name;
    this.state.textContent = perk ? PERKS[mine.perk].blurb : !open ? `Opens at level ${o.level}` : mine[id] === k ? o.blurb || 'You carry this' : o.blurb || '';
    this.state.classList.toggle('shut', !perk && !open);
    // (a place where nothing goes on this gun is not offered)
    for (const slot of PART_SLOTS) {
      const none = !PARTS[slot].some((p, n) => n && partNeeds(o, slot, n) !== null), pin = this.pins[slot];
      pin.v.textContent = PARTS[slot][has[slot]].name;
      pin.b.hidden = pin.line.hidden = this.places.find((q) => q[0] === slot)[1].hidden = none;
    }
    this.pins.light.v.textContent = LIGHTS[mine.light].name;
    for (const n in this.pins) this.pins[n].b.classList.toggle('on', n === this.place);

    // what it does as it is set up, and with what is under the pointer
    const nums = (q) => {
      const fx = partsFx(packParts(q)), dmg = w.damage * roundOf(q.round).dmg * fx.dmg, rpm = 60 / (w.pellets > 1 && !w.auto ? Math.max(w.rate, 0.2) : w.rate);
      const mag = magOf(w, packParts(q)), reload = w.reload * fx.reload * (w.reloadEach ? mag : 1);
      return [
        [Math.sqrt((dmg * w.pellets) / 200), w.pellets > 1 ? `${Math.round(dmg)} × ${w.pellets}` : String(Math.round(dmg))],
        [Math.sqrt(rpm / 850), `${Math.round(rpm)} / min`],
        ...[1 - Math.sqrt((w.spread * fx.aim * (q.optic ? 0.6 : 1)) / 0.11), 1 - Math.sqrt((w.recoil * fx.kick) / 0.12), 1 - Math.sqrt((w.moveSpread * fx.move) / 0.07)].map((v) => [v, String(Math.round(Math.max(0.03, v) * 100))]),
        [1 - reload / 5, `${reload.toFixed(1)} s`],
        [Math.sqrt(mag / 42), String(mag)],
      ];
    };
    const at = (v) => Math.max(0.03, Math.min(1, v)), was = nums(has), now = nums(s);
    this.stats.forEach((q, n) => {
      const a = at(was[n][0]), b = at(now[n][0]);
      q.v.textContent = now[n][1];
      q.v.className = b > a + 0.004 ? 'up' : b < a - 0.004 ? 'down' : '';
      q.bar.style.width = `${(100 * Math.min(a, b)).toFixed(1)}%`;
      q.was.style.width = `${(100 * Math.max(a, b)).toFixed(1)}%`;
      q.was.className = `was ${q.v.className}`;
    });
    const camo = CAMOS[s.camo], lit = this.place === 'light' && !perk;
    this.shown = [o.gun, (s.optic ? FIT.DOT : 0) | (s.muzzle === 1 ? CAN : 0) | (lit ? TORCH : 0) | (packParts(s) << 8), camo.item || (o.plain ? 0 : CAMO_OF[0]), s.round, { lens: LIGHTS[light].lens, paint: CAMOS[lcamo].item }];
  }
}

// ...over a match: the whole screen, shut by B, Esc or its button (onHide). xp: as the server last had it
export class LoadoutScreen {
  constructor(parent, xp) {
    this.root = el('div', 'ld-screen', parent);
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Loadout');
    this.view = new LoadoutView(this.root, xp);
    const top = el('div', 'ld-top', this.root);
    this.say = el('span', '', top, '');
    const x = button('ld-done', top, 'Done');
    el('span', 'kbd', x, 'B');
    x.addEventListener('click', () => this.hide());
    // (the game's keys are not for it: a digit picks from the row, and nothing else opens over it)
    document.addEventListener('keydown', (e) => {
      if (this.root.hidden || /^F\d+$/.test(e.code)) return;
      e.stopPropagation();
      if (e.code === 'Escape' || e.code === 'KeyB') {
        e.preventDefault();
        this.hide();
      } else if (/^Digit[1-9]$/.test(e.code)) this.view.key(+e.code[5]);
    }, true);
  }
  get visible() {
    return !this.root.hidden;
  }
  show(alive) {
    this.say.textContent = alive ? 'You carry it from your next life' : 'You come back with it';
    this.root.hidden = false;
    this.view.show();
  }
  hide() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.view.hide();
    this.onHide?.();
  }
}
