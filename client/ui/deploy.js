// The deploy screen: two plates bolted side by side. On the left who you go in as - a class along the top, yourself, and a row for each thing you
// carry, whose choices slide out beside it - and on the right how long till you may go, how many of your side are of each class, the map with where
// you come in, and OK. Up as a match is come into and after every fall (game/game/hud.js deployNow). What is picked is kept as the inventory keeps
// it (net/pvpkit.js)
import { el, svgEl, button } from './dom.js';
import { planOf } from './plan2d.js';
import { realGun, lookOf } from './realpic.js';
import { drawFlag } from './flags.js';
import { CLASSES, classOf } from './classes.js';
import { takesFor } from './unlocks.js';
import { getStage, releaseStage } from './stage.js';
import { lobbyRef } from './picker.js';
import { CAN } from '../render/models/fittings.js';
import { ITEM, FIT } from '../../shared/defs.js';
import { GUNS, SIDEARMS, MELEES, CAMOS, SLOTS, EXTRAS, ARM_GUN, ARM_SIDE, extraIn, isOpen, pvpInfo } from '../../shared/pvp.js';
import { kitAt, setKit, setExtra, putIn, setOf, onKit, challenges } from '../net/pvpkit.js';
import './ux-deploy.css';

const ROWS = 8; // (as many as there is room for: those with nothing in them are shown empty)

export class Deploy {
  constructor(parent) {
    this.root = el('div', 'dp', parent);
    this.root.hidden = true;
    const plate = (cls) => {
      const p = el('section', `dp-plate ${cls}`, this.root);
      for (const k of 'abcd') el('i', `dp-bolt ${k}`, p);
      return p;
    };
    // ---- who
    const L = plate('left');
    el('h2', '', L, 'Branch');
    const tabs = el('div', 'dp-tabs', L);
    this.tabs = CLASSES.map((c, k) => {
      const b = button('dp-tab', tabs, c.name);
      b.addEventListener('click', () => this.setClass(k));
      return b;
    });
    const sheet = el('div', 'dp-sheet', L);
    this.view = el('div', 'dp-view', sheet);
    const rows = el('div', 'dp-rows', sheet);
    // (numbered as the keys that take them in hand)
    this.rows = Array.from({ length: ROWS }, (_, k) => {
      const b = button('dp-row', rows);
      const n = el('span', 'dp-n', b, `0${k + 1}`), ico = el('i', 'dp-ico', b), name = el('b', '', b, ''), more = svgEl('i', 'dp-more', b, '<svg viewBox="0 0 10 16"><path d="M1 0l8 8-8 8z" fill="currentColor"/></svg>'), cnt = el('em', 'dp-cnt', b, '');
      b.addEventListener('click', () => ((this.kind = this.kind === k ? -1 : k), this.list(), this.sync()));
      return { b, n, ico, name, more, cnt };
    });
    el('div', 'dp-foot', L);
    // what there is to pick from, out from under the left plate
    this.fly = el('div', 'dp-fly', this.root);
    el('h3', '', this.fly, 'Inventory');
    this.flyL = el('div', 'dp-list', this.fly);
    this.fly.hidden = true;
    // ---- where
    const R = plate('right');
    const head = el('div', 'dp-head', R);
    this.wait = el('b', 'dp-wait', head, '00');
    const count = el('div', 'dp-count', head);
    this.counts = CLASSES.map((c) => {
      const s = el('span', '', count);
      s.title = c.name;
      svgEl('i', '', s, c.ico);
      return el('b', '', s, '00');
    });
    this.field = el('div', 'dp-map', R);
    this.cv = el('canvas', 'dp-plan', this.field);
    this.over = el('canvas', 'dp-marks', this.field);
    for (const k of 'NESW') el('span', `dp-pole ${k}`, this.field, k);
    const go = el('div', 'dp-go', R);
    this.ok = button('dp-ok', go, 'OK');
    this.ok.addEventListener('click', () => this.go());
    addEventListener('keydown', (e) => {
      if (this.root.hidden || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') e.preventDefault(), e.stopPropagation(), this.go();
    }, true);
    this.kind = -1;
    this.klass = 0;
    onKit(() => !this.root.hidden && this.sync());
  }

  // ---- what is in each row: [{ name, pic (which thing), look (what is on it: realpic.js), on, open, need, pick }], the one carried and the others there are; or nothing
  carried() {
    const xp = this.on?.xp() || 0, level = pvpInfo(xp).level, done = challenges(), now = kitAt(xp), c = CLASSES[this.klass];
    const need = (o) => takesFor(o, xp, 0, o.name)?.short || 'Locked';
    const looks = (kind, k) => lookOf(setOf(kind, k, level));
    const of = (list, at, pick) => list.map(([o, k]) => ({ name: o.name, pic: o.gun, look: looks(pick, k), on: at === k, base: !o.price, open: isOpen(o, level, done), need: need(o), pick: () => putIn(pick === 'gun' ? 0 : 1, (pick === 'gun' ? ARM_GUN : ARM_SIDE) + k, now) }));
    const own = (name, item, n = 0) => [{ name, pic: item, on: true, base: true, open: true, n, pick() {} }];
    // (a place that has been bought: what of ours may go into it)
    const all = [...EXTRAS.map((o, k) => [o, k]), ...GUNS.map((o, k) => [o, ARM_GUN + k]), ...SIDEARMS.map((o, k) => [o, ARM_SIDE + k])];
    const extras = (i) => all.filter(([o, k]) => (isOpen(o, level, done) || k === extraIn(now.extra, i)) && k !== ARM_GUN + now.gun && k !== ARM_SIDE + now.side).map(([o, k]) => ({ name: o.name, pic: o.item || o.gun || 0, look: k >= ARM_SIDE ? looks('side', k - ARM_SIDE) : k >= ARM_GUN ? looks('gun', k - ARM_GUN) : null, on: extraIn(now.extra, i) === k, base: !k, open: true, n: o.n, pick: () => setExtra(i, k) }));
    return [of(c.guns.map((k) => [GUNS[k], k]), now.gun, 'gun'), of(SIDEARMS.map((o, k) => [o, k]), now.side, 'side'), MELEES.map((o, k) => ({ name: o.name, pic: o.gun, on: now.melee === k, base: !o.price, open: isOpen(o, level, done), need: need(o), pick: () => setKit({ melee: k }) })), own('Grenade', ITEM.GRENADE, 2), c.perk ? own('HP shot', ITEM.HP_SHOT, 2) : null, ...SLOTS.map((o, i) => (isOpen(o, level, done) ? extras(i) : null))];
  }
  list() {
    const l = this.kind >= 0 && this.carried()[this.kind];
    this.fly.hidden = !l;
    if (!l) return;
    this.flyL.textContent = '';
    for (const c of l) {
      const b = button(`dp-pick${c.on ? ' on' : ''}${c.open ? '' : ' shut'}`, this.flyL);
      if (c.on) el('span', 'dp-use', b, 'In Use');
      realGun(el('i', 'dp-ico', b), c.pic, c.look);
      el('b', '', b, c.name);
      if (!c.open || c.base) el('span', 'dp-sub', b, c.open ? 'Base Item' : c.need);
      b.disabled = !c.open;
      b.addEventListener('click', () => c.pick());
    }
  }
  setClass(k) {
    const xp = this.on?.xp() || 0, level = pvpInfo(xp).level, c = CLASSES[k], l = c.guns.filter((n) => isOpen(GUNS[n], level, challenges())), now = kitAt(xp);
    const gun = this.lastOf?.[k] ?? (l.includes(now.gun) ? now.gun : l[0]);
    // (a class none of whose guns are open yet cannot be gone in as)
    if (gun === undefined) return;
    this.klass = k;
    this.kind = -1;
    putIn(0, ARM_GUN + gun, now);
    setKit({ perk: c.perk }); // (onKit: sync)
  }
  sync() {
    const xp = this.on?.xp() || 0, level = pvpInfo(xp).level, now = kitAt(xp);
    // (as the kit has it, whoever changed it)
    this.klass = CLASSES.indexOf(classOf(GUNS[now.gun].gun, !!CLASSES.find((c) => c.perk && c.perk === now.perk)));
    (this.lastOf ||= {})[this.klass] = now.gun;
    this.tabs.forEach((b, n) => {
      b.classList.toggle('on', n === this.klass);
      b.disabled = !CLASSES[n].guns.some((g) => isOpen(GUNS[g], level, challenges()));
      b.title = b.disabled ? 'You have no gun for it yet: look in the shop' : '';
    });
    const all = this.carried();
    this.rows.forEach((r, k) => {
      const c = all[k]?.find((q) => q.on) || all[k]?.[0];
      r.b.classList.toggle('none', !c);
      r.b.classList.toggle('on', k === this.kind);
      r.b.disabled = !c;
      realGun(r.ico, c?.pic || 0, c?.look);
      r.name.textContent = c?.name || '';
      r.cnt.textContent = c?.n ? String(c.n) : '';
    });
    this.list();
  }

  // ---- ourselves, turned a little, with the gun as it is set up
  async stand() {
    const st = await getStage(), mine = (this.turn = (this.turn || 0) + 1), ref = lobbyRef();
    let last = performance.now();
    const frame = (t) => {
      if (this.root.hidden || mine !== this.turn) return;
      requestAnimationFrame(frame);
      if (t - last < 45) return; // (a match is on behind it)
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      if (st.canvas.parentNode !== this.view) this.view.append(st.canvas);
      const w = this.view.clientWidth, h = this.view.clientHeight;
      if (w < 10 || h < 10) return;
      const xp = this.on?.xp() || 0, level = pvpInfo(xp).level, now = kitAt(xp), g = GUNS[now.gun], has = setOf('gun', now.gun, level);
      st.stand(ref, w, h, dt, { gun: g.gun, fit: (has.optic ? FIT.DOT : 0) | (has.muzzle === 1 ? CAN : 0) | (now.parts << 8), skin: CAMOS[now.camo].item || 0, level, tall: true });
    };
    requestAnimationFrame(frame);
  }

  // ---- the map
  paint(world) {
    if (this.world === world) return;
    this.world = world;
    const P = planOf(world), A = world.arena, w = this.field.clientWidth || 600, h = this.field.clientHeight || 540, k = Math.min(2, 1100 / Math.max(w, h) + 0.0001);
    const cw = (this.cv.width = Math.round(w * k)), ch = (this.cv.height = Math.round(h * k)), g = this.cv.getContext('2d');
    // as large as it goes, what lies round it out to every edge
    const ppm = (this.ppm = Math.min(cw / (A.hx * 2 + 5), ch / (A.hz * 2 + 5))), n = Math.max(cw, ch), side = P.span * ppm, step = 10;
    this.ppw = ppm / cw;
    g.fillStyle = P.out;
    g.fillRect(0, 0, cw, ch);
    g.imageSmoothingQuality = 'high';
    g.drawImage(P.cv, (cw - side) / 2, (ch - side) / 2, side, side);
    // a grid to call a place by, and how long ten metres are
    g.strokeStyle = 'rgba(240, 248, 255, 0.15)';
    g.lineWidth = 1;
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.shadowColor = '#000', g.shadowBlur = 4;
    g.font = `600 ${n * 0.018}px Oswald, 'Arial Narrow', Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [len, x] of [[cw, true], [ch, false]]) for (let i = 0; i * step * ppm < len; i++) {
      const p = Math.round(i * step * ppm) + 0.5, mid = p + (step * ppm) / 2;
      g.beginPath(), x ? (g.moveTo(p, 0), g.lineTo(p, ch)) : (g.moveTo(0, p), g.lineTo(cw, p)), g.stroke();
      if (mid < len - 12) x ? g.fillText(String.fromCharCode(65 + i), mid, n * 0.014) : g.fillText(String(i + 1), n * 0.014, mid);
    }
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    const bx = n * 0.045, by = ch - n * 0.014;
    g.beginPath(), g.moveTo(bx, by - 7), g.lineTo(bx, by), g.lineTo(bx + step * ppm, by), g.lineTo(bx + step * ppm, by - 7), g.stroke();
    g.fillText(`${step} m`, bx + (step * ppm) / 2, by - n * 0.013);
    g.shadowBlur = 0;
  }
  marks(d) {
    const px = Math.min(2, devicePixelRatio || 1), w = Math.round(this.field.clientWidth * px), h = Math.round(this.field.clientHeight * px);
    if (this.over.width !== w || this.over.height !== h) (this.over.width = w), (this.over.height = h);
    const g = this.over.getContext('2d'), u = Math.min(w, h) / 520, m = this.ppw * w, A = d.world.arena;
    g.clearRect(0, 0, w, h);
    const on = (x, z) => [w / 2 + x * m, h / 2 + z * m];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (d.m.ffa) return;
    // each side's flag where it comes in, and on the sites the flag of whoever has them to keep
    const atk = d.atk ?? 0, end = (t) => A.spawns[d.m.bomb ? (t === atk ? 0 : 1) : t], mid = (l) => on(l.reduce((s, p) => s + p.x, 0) / l.length, l.reduce((s, p) => s + p.z, 0) / l.length);
    for (const s of A.bomb?.sites || []) drawFlag(g, 1 - atk, ...on(s.x, s.z), u, s.name);
    drawFlag(g, 1 - d.side, ...mid(end(1 - d.side)), u);
    // where we come in, with rings going out from it
    const list = end(d.side);
    const [x, y] = on(list.reduce((s, p) => s + p.x, 0) / list.length, list.reduce((s, p) => s + p.z, 0) / list.length), t = performance.now() / 1800;
    for (let k = 0; k < 4; k++) {
      const r = (t + k / 4) % 1;
      g.strokeStyle = `rgba(255, 58, 48, ${0.85 * (1 - r)})`;
      g.lineWidth = (3.5 - 2 * r) * u;
      g.beginPath(), g.arc(x, y, (6 + 46 * r) * u, 0, 7), g.stroke();
    }
    drawFlag(g, d.side, x, y, u);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${14 * u}px Oswald, 'Arial Narrow', Arial, sans-serif`;
    const tw = g.measureText('SPAWN').width + 12 * u, tx = Math.max(tw / 2 + 3 * u, Math.min(w - tw / 2 - 3 * u, x));
    g.fillStyle = '#2bf02b';
    g.fillRect(tx - tw / 2, y + 8 * u, tw, 18 * u);
    g.fillStyle = '#04140a';
    g.fillText('SPAWN', tx, y + 18 * u);
  }

  go() {
    if (!this.root.hidden) this.on?.go();
  }

  // d: Game.deployData, or null
  update(d) {
    const open = !!d;
    this.d = d;
    if (this.root.hidden === open) {
      this.root.hidden = !open;
      document.body.classList.toggle('deploying', open);
      if (open) {
        this.kind = -1;
        this.sync();
        this.stand().catch((err) => console.warn('deploy: nobody to draw', err));
      }
    }
    if (!d) return;
    this.paint(d.world);
    if ((this.markT = (this.markT || 0) + 1) % 2) this.marks(d);
    const two = (n) => String(Math.min(99, n)).padStart(2, '0'), key = [Math.ceil(d.back), d.classes].join();
    if (key === this.key) return;
    this.key = key;
    this.wait.textContent = two(Math.ceil(d.back));
    d.classes.forEach((n, k) => (this.counts[k].textContent = two(n)));
  }
  // the match is left: the soldier's own renderer goes with it
  drop() {
    this.update(null);
    releaseStage();
  }
}
