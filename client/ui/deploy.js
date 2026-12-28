// The deploy screen: two plates bolted side by side. On the left who you go in as - a class along the top, yourself, and a row for each thing you
// carry, whose choices slide out beside it - and on the right the map with your side of it, and the way in. Up as a match is come into and after
// every fall (game/game/hud.js deployNow). What is picked is kept as the loadout page keeps it (net/pvpkit.js); the gunsmith is that page.
import { el, svgEl, button } from './dom.js';
import { MatchMap } from './matchmap.js';
import { itemIcon, glyph } from './icons.js';
import { roundIcon } from './roundicon.js';
import { camoSwatch, takesFor } from './unlocks.js';
import { getStage, releaseStage } from './stage.js';
import { lobbyRef } from './picker.js';
import { CAN } from '../render/models/fittings.js';
import { ITEM, FIT } from '../../shared/defs.js';
import { TEAMS, MODES, TDM, CAMO_OF } from '../../shared/deathmatch.js';
import { SND } from '../../shared/bomb.js';
import { PARTS } from '../../shared/attach.js';
import { roundSays } from '../../shared/rounds.js';
import { GUNS, SIDEARMS, CAMOS, PERKS, ROUNDS, isOpen, partNeeds, partOpen, pvpInfo } from '../../shared/pvp.js';
import { kitAt, setKit, setOf, setGun, onKit, challenges } from '../net/pvpkit.js';
import './ux-deploy.css';

// the classes: what sort of gun each goes in with
const CLASSES = [
  ['Assault', [ITEM.AK47, ITEM.M4A1, ITEM.SAK21]],
  ['Scout', [ITEM.MP5, ITEM.HONEY_BADGER]],
  ['Breacher', [ITEM.SHOTGUN, ITEM.AA12, ITEM.DB_SHOTGUN]],
  ['Marksman', [ITEM.HUNTING_RIFLE, ITEM.H6, ITEM.CROSSBOW]],
].map(([name, l]) => ({ name, guns: l.map((id) => GUNS.findIndex((g) => g.gun === id)).filter((k) => k >= 0) }));
const PAD = 7; // m round the ground that is fought on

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
    el('h2', '', L, 'Class');
    const tabs = el('div', 'dp-tabs', L);
    this.tabs = CLASSES.map((c, k) => {
      const b = button('dp-tab', tabs, c.name);
      b.addEventListener('click', () => this.setClass(k));
      return b;
    });
    const sheet = el('div', 'dp-sheet', L);
    this.view = el('div', 'dp-view', sheet);
    const rows = el('div', 'dp-rows', sheet);
    this.rows = ['side', 'gun', 'optic', 'round', 'camo', 'perk'].map((id, k) => this.row(rows, id, k + 3));
    // (what everybody has: shown, and nothing to pick)
    rows.prepend(...[['Knife', ITEM.KNIFE], ['2 grenades', ITEM.GRENADE]].map(([name, it], k) => {
      const r = el('div', 'dp-row own');
      el('span', 'dp-n', r, `0${k + 1}`);
      el('i', 'dp-ico', r).innerHTML = itemIcon(it);
      el('b', '', r, name);
      return r;
    }));
    const foot = el('div', 'dp-foot', L);
    const smith = button('dp-btn', foot, 'Gunsmith');
    smith.addEventListener('click', () => this.on?.gunsmith());
    this.again = button('dp-btn', foot, 'Watch kill cam');
    this.again.addEventListener('click', () => this.on?.again());
    const menu = button('dp-btn plain', foot, 'Main menu');
    menu.addEventListener('click', () => this.on?.menu());
    // what there is to pick from, out from under the left plate
    this.fly = el('div', 'dp-fly', this.root);
    this.flyT = el('h3', '', this.fly, '');
    this.flyL = el('div', 'dp-list', this.fly);
    this.fly.hidden = true;
    // ---- where
    const R = plate('right');
    const head = el('div', 'dp-head', R);
    this.clock = el('b', 'dp-clock', head, '');
    this.what = el('div', 'dp-what', head);
    this.teams = el('div', 'dp-teams', head);
    this.field = el('div', 'dp-map', R);
    this.cv = el('canvas', 'dp-plan', this.field);
    this.over = el('canvas', 'dp-marks', this.field);
    for (const k of 'NESW') el('span', `dp-pole ${k}`, this.field, k);
    this.legend = el('div', 'dp-legend', this.field);
    const go = el('div', 'dp-go', R);
    this.say = el('div', 'dp-say', go, '');
    this.ok = button('dp-ok', go);
    this.okT = el('b', '', this.ok, 'Deploy');
    this.okS = el('span', '', this.ok, 'Enter');
    this.ok.addEventListener('click', () => this.go());
    addEventListener('keydown', (e) => {
      if (this.root.hidden || document.querySelector('.ld-screen:not([hidden])') || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') e.preventDefault(), e.stopPropagation(), this.go();
      else if (/^Digit[1-4]$/.test(e.code)) e.stopPropagation(), this.setClass(+e.code[5] - 1);
    }, true);
    onKit(() => !this.root.hidden && this.sync());
  }

  row(into, id, n) {
    const b = button('dp-row', into);
    el('span', 'dp-n', b, `0${n}`);
    const ico = el('i', 'dp-ico', b), name = el('b', '', b, '');
    svgEl('i', 'dp-more', b, '<svg viewBox="0 0 10 16"><path d="M1 0l8 8-8 8z" fill="currentColor"/></svg>');
    b.addEventListener('click', () => ((this.kind = this.kind === id ? '' : id), this.list(), this.sync()));
    return { id, b, ico, name };
  }

  // ---- what there is of a kind: [{ name, sub, ico, on, open, need, pick }]
  choices(id) {
    const xp = this.on?.xp() || 0, level = pvpInfo(xp).level, done = challenges(), now = kitAt(xp), G = GUNS[now.gun], has = setOf('gun', now.gun, level);
    const need = (o, gun = 0, name = o.name) => {
      const t = takesFor(o, xp, gun, name);
      return t?.short || (o.level > level ? `Level ${o.level}` : 'Locked');
    };
    const colors = (c) => `<span class="dp-camo" style="background:${!c.item && G.plain ? '#8d9298' : camoSwatch(c)}"></span>`;
    const L = {
      side: () => SIDEARMS.map((o, k) => ({ name: o.name, ico: itemIcon(o.gun), on: now.side === k, open: isOpen(o, level, done), need: need(o), pick: () => setKit({ side: k }) })),
      gun: () => CLASSES[this.klass].guns.map((k) => ({ name: GUNS[k].name, sub: GUNS[k].blurb, ico: itemIcon(GUNS[k].gun), on: now.gun === k, open: isOpen(GUNS[k], level, done), need: need(GUNS[k]), pick: () => setKit({ gun: k }) })),
      optic: () => PARTS.optic.map((o, k) => ({ o, k })).filter(({ k }) => partNeeds(G, 'optic', k) !== null).map(({ o, k }) => ({ name: k ? o.name : 'Iron sights', sub: o.note, ico: glyph(k ? 'eye' : 'xmark'), on: has.optic === k, open: partOpen(G, 'optic', k, level, done), need: `${o.kills || ''} kills with it`, pick: () => setGun('gun', now.gun, { optic: k }) })),
      round: () => ROUNDS.map((o, k) => ({ name: o.name, sub: roundSays(k, G.gun), ico: roundIcon(k), on: has.round === k, open: isOpen(o, level, done), need: need(o, 0, `${o.name} bullets`), pick: () => setGun('gun', now.gun, { round: k }) })),
      camo: () => CAMOS.map((o, k) => ({ name: !o.item && G.plain ? 'Factory finish' : o.name, ico: colors(o), on: has.camo === k, open: isOpen(o, level, done, G.gun), need: need(o, G.gun, `${o.name} camo`), pick: () => setGun('gun', now.gun, { camo: k }) })),
      perk: () => PERKS.map((o, k) => ({ name: o.name, sub: o.blurb, ico: itemIcon(o.medic ? ITEM.MEDKIT : ITEM.AMMO_762), on: now.perk === k, open: isOpen(o, level, done), need: need(o), pick: () => setKit({ perk: k }) })),
    };
    return L[id]();
  }
  list() {
    this.fly.hidden = !this.kind;
    if (!this.kind) return;
    this.flyT.textContent = { side: 'Sidearm', gun: CLASSES[this.klass].name, optic: 'Sight', round: 'Bullets', camo: 'Camo', perk: 'Kit' }[this.kind];
    this.flyL.textContent = '';
    for (const c of this.choices(this.kind)) {
      const b = button(`dp-pick${c.on ? ' on' : ''}${c.open ? '' : ' shut'}`, this.flyL);
      if (c.on) el('span', 'dp-use', b, 'In use');
      el('i', 'dp-ico', b).innerHTML = c.ico;
      el('b', '', b, c.name);
      const sub = c.open ? c.sub : c.need;
      if (sub) el('span', 'dp-sub', b, sub);
      b.disabled = !c.open;
      b.addEventListener('click', () => c.pick());
    }
  }
  setClass(k) {
    const xp = this.on?.xp() || 0, level = pvpInfo(xp).level, l = CLASSES[k].guns.filter((n) => isOpen(GUNS[n], level, challenges()));
    this.klass = k;
    if (!l.includes(kitAt(xp).gun) && l.length) setKit({ gun: this.lastOf?.[k] ?? l[0] }); // (onKit: sync)
    else this.sync();
  }
  sync() {
    const xp = this.on?.xp() || 0, now = kitAt(xp), k = CLASSES.findIndex((c) => c.guns.includes(now.gun));
    if (k >= 0) (this.klass = k), ((this.lastOf ||= {})[k] = now.gun);
    this.tabs.forEach((b, n) => b.classList.toggle('on', n === this.klass));
    for (const r of this.rows) {
      const c = this.choices(r.id).find((q) => q.on);
      r.ico.innerHTML = c?.ico || '';
      r.name.textContent = c?.name || '-';
      r.b.classList.toggle('on', r.id === this.kind);
    }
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
      st.stand(ref, w, h, dt, { gun: g.gun, fit: (has.optic ? FIT.DOT : 0) | (has.muzzle === 1 ? CAN : 0) | (now.parts << 8), skin: CAMOS[now.camo].item || (g.plain ? 0 : CAMO_OF[this.d?.side || 0]), level, tall: true });
    };
    requestAnimationFrame(frame);
  }

  // ---- the map
  paint(world) {
    if (this.world === world) return;
    this.world = world;
    const at = [...world.arena.spawns.flat(), ...(world.arena.posts || []), ...(world.arena.bomb?.sites || [])];
    const xs = at.map((p) => p.x), zs = at.map((p) => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const span = Math.max(x1 - x0, z1 - z0) + PAD * 2;
    this.box = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, span };
    const m = new MatchMap(span, Math.min(12, 1000 / span));
    m.bake(world, this.box.x, this.box.z, world.arena.level + 0.12);
    this.cv.width = m.cv.width;
    this.cv.height = m.cv.height;
    this.cv.getContext('2d').drawImage(m.cv, 0, 0);
  }
  marks(d) {
    const w = Math.round(this.field.clientWidth * Math.min(2, devicePixelRatio || 1)), h = Math.round(this.field.clientHeight * Math.min(2, devicePixelRatio || 1));
    if (this.over.width !== w || this.over.height !== h) (this.over.width = w), (this.over.height = h);
    const g = this.over.getContext('2d'), side = Math.min(w, h), u = side / 520, B = this.box;
    g.clearRect(0, 0, w, h);
    const on = (x, z) => [w / 2 + ((x - B.x) / B.span) * side, h / 2 + ((z - B.z) / B.span) * side];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // where each side comes in: ours lit
    const A = d.world.arena, ends = d.m.ffa ? [] : d.m.bomb ? [d.atk ?? 0, 1 - (d.atk ?? 0)].map((t, k) => [t, A.spawns[k]]) : A.spawns.slice(0, 2).map((s, t) => [t, s]);
    for (const [t, list] of ends) {
      const [x, y] = on(list.reduce((s, p) => s + p.x, 0) / list.length, list.reduce((s, p) => s + p.z, 0) / list.length), ours = t === d.side;
      if (ours) {
        const k = 0.5 + 0.5 * Math.sin(performance.now() / 260);
        g.strokeStyle = `rgba(74, 222, 74, ${0.35 + 0.5 * k})`;
        g.lineWidth = 2.5 * u;
        g.beginPath(), g.arc(x, y, (20 + 5 * k) * u, 0, 7), g.stroke();
      }
      const tag = ours ? 'SPAWN' : 'ENEMY';
      g.font = `700 ${13 * u}px Oswald, 'Arial Narrow', Arial, sans-serif`;
      const tw = g.measureText(tag).width + 14 * u;
      g.fillStyle = ours ? '#35d435' : TEAMS[t].color;
      g.fillRect(x - tw / 2, y - 9 * u, tw, 18 * u);
      g.fillStyle = '#07120a';
      g.fillText(tag, x, y + 1 * u);
    }
    for (const s of A.bomb?.sites || []) {
      const [x, y] = on(s.x, s.z);
      g.fillStyle = '#ffb02e';
      g.fillRect(x - 13 * u, y - 13 * u, 26 * u, 26 * u);
      g.fillStyle = '#14110a';
      g.font = `700 ${19 * u}px Oswald, 'Arial Narrow', Arial, sans-serif`;
      g.fillText(s.name, x, y + 1 * u);
    }
    g.fillStyle = TEAMS[d.side || 0].color;
    for (const m of d.mates) {
      const [x, y] = on(m.x, m.z), c = Math.cos(-m.yaw), s = Math.sin(-m.yaw), r = 6.5 * u, P = (a, b) => [x + a * c - b * s, y + a * s + b * c];
      g.beginPath(), g.moveTo(...P(0, -r)), g.lineTo(...P(r * 0.75, r * 0.8)), g.lineTo(...P(-r * 0.75, r * 0.8)), g.closePath(), g.fill();
    }
  }

  go() {
    if (!this.root.hidden) this.on?.go();
  }

  // d: Game.deployData, or null
  update(d) {
    const open = !!d;
    if (this.root.hidden === open) {
      this.root.hidden = !open;
      document.body.classList.toggle('deploying', open);
      if (open) {
        this.kind = '';
        this.sync();
        this.stand().catch((err) => console.warn('deploy: nobody to draw', err));
      }
    }
    this.d = d;
    if (!d) return;
    this.paint(d.world);
    if ((this.markT = (this.markT || 0) + 1) % 3 === 1) this.marks(d);
    const s = Math.max(0, Math.ceil(d.left)), key = [s, d.up, d.all, d.m.score, Math.ceil(d.back), d.again, d.alive, d.world.arena.name].join();
    if (key === this.key) return;
    this.key = key;
    this.clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const mode = MODES[d.m.mode];
    this.what.textContent = '';
    el('b', '', this.what, d.world.arena.name);
    el('span', '', this.what, `${mode.name} · ${d.m.bomb ? `first to ${SND.WIN} rounds` : `first to ${d.m.ffa ? TDM.FFA_KILLS : TDM.KILLS}`}`);
    this.teams.textContent = '';
    if (!d.m.ffa) for (const t of [d.side, 1 - d.side]) {
      const x = el('div', 'dp-team', this.teams);
      x.style.setProperty('--team', TEAMS[t].color);
      el('span', '', x, t === d.side ? `${TEAMS[t].name} · you` : TEAMS[t].name);
      el('b', '', x, String(d.m.score[t]));
      el('i', '', x, `${d.up[t]}/${d.all[t]} up`);
    }
    if (this.legend.dataset.k !== String(d.m.mode)) {
      this.legend.dataset.k = String(d.m.mode);
      this.legend.textContent = '';
      for (const [cls, t] of [!d.m.ffa && ['me', 'Teammate'], d.m.bomb && ['site', 'Bomb site']].filter(Boolean)) el('span', cls, this.legend, t);
    }
    const back = Math.ceil(d.back);
    this.okT.textContent = 'Deploy';
    this.okS.textContent = back > 0 ? `In ${back}` : 'Enter';
    this.say.textContent = d.m.bomb ? (d.side === d.atk ? 'You attack: arm the bomb at A or B' : 'You defend: keep them off A and B') : d.m.ffa ? 'Everybody is an enemy' : `You fight for the ${TEAMS[d.side].name}`;
    this.again.hidden = !d.again;
  }
  // the match is left: the soldier's own renderer goes with it
  drop() {
    this.update(null);
    releaseStage();
  }
}
