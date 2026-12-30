// Lockdown, this end of it (shared/lockdown.js; server/lockdown.js): the gas standing round the island, the chests and what comes out of them, the
// crates and the contracts that lie about, the buy station's list and what is on a body, everything [E] is for there, whose eyes the dead look out
// of, and what of it is on the screen - how many are left, how long till the gas moves, the squad, the money, the plates.
import * as THREE from 'three';
import { dropModel } from '../render/dropkit.js';
import { Chests } from '../render/chests.js';
import { LOCK, SHOP, BUY, JOB, JOBS, RINGS, COLORS, ISLEF, TIERS, CHESTS, TAKE_ALL, readGun } from '../../shared/lockdown.js';
import { CHEST } from '../../shared/pelican/chests.js';
import { PARTS, PART_SLOTS, partIn } from '../../shared/attach.js';
import { ACT, ENT, HOLD, PFLAG, dqpos } from '../../shared/protocol.js';
import { ITEM, ITEM_DEFS, WEAPONS, isFirearm } from '../../shared/defs.js';
import { WATER_LEVEL, EYE_HEIGHT } from '../../shared/constants.js';
import { canReach } from '../../shared/collision.js';
import { el } from '../ui/dom.js';
import { realIcon, realGun, lying, drawn } from '../ui/realpic.js';
import { chuted } from '../../shared/playersim.js';
import '../ui/ux-lock.css';

const svg = (d, w = 24) => `<svg viewBox="0 0 ${w} 24"><path fill="currentColor" d="${d}"/></svg>`;
export const GLYPH = {
  cart: svg('M3 4h3l2 10h10l2-7H8M9 18a1.600 1.600 0 1 0 .01 0M17 18a1.600 1.600 0 1 0 .01 0').replace('fill="currentColor"', 'fill="none" stroke="currentColor" stroke-width="2.200"'),
  crate: svg('M4 9h16v11H4zM12 2c5 0 8 3 8 6H4c0-3 3-6 8-6z'),
  target: svg('M12 3a9 9 0 1 0 .01 0M12 7.500a4.500 4.500 0 1 0 .01 0M12 0v5M12 19v5M0 12h5M19 12h5').replace('fill="currentColor"', 'fill="none" stroke="currentColor" stroke-width="2"'),
  card: svg('M5 3h14v18H5zM8 7h8v2H8zM8 11h8v2H8zM8 15h5v2H8z').replace('<path', '<path fill-rule="evenodd"'),
  run: svg('M13 2L4 14h6l-1 8 9-12h-6z'),
  squad: svg('M12 3a4 4 0 1 0 .01 0M4 21c0-5 3-8 8-8s8 3 8 8z'),
  aid: svg('M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'),
};
const POP_S = 0.5; // s what a chest throws out is in the air
const _look = new THREE.Vector3();
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// the message (server/lockdown.js shout)
export function readIsle(r) {
  const p = () => dqpos(r.i16()), f = r.u8();
  const o = { reborn: !!(f & ISLEF.REBORN), closing: !!(f & ISLEF.CLOSING), out: !!(f & ISLEF.OUT), n: r.u8(), t: r.u16(), x: p(), z: p(), tx: p(), tz: p(), r: r.u16() / 16, tr: r.u16() / 16 };
  Object.assign(o, { squads: r.u8(), alive: r.u8(), place: r.u8(), cash: r.u16(), plates: r.u8(), plating: r.u8() });
  const tiers = r.u8();
  o.tiers = [tiers & 3, (tiers >> 2) & 3];
  o.eyes = r.u16(); // (whose, while we are dead)
  o.back = r.u8(); // s till we drop in again
  const kind = r.u8();
  if (kind) o.job = { kind, left: r.u8(), x: p(), y: p(), z: p() };
  o.said = r.u8();
  o.mates = Array.from({ length: r.u8() }, () => {
    const id = r.u16(), hp = r.u8(), down = hp > 100;
    return { id, hp: down ? 0 : hp, down, bleed: down ? hp - 101 : 0, armor: r.u8(), back: r.u8(), x: p(), y: p(), z: p() };
  });
  o.uav = r.u8();
  o.seen = Array.from({ length: r.u8() }, () => ({ x: p(), z: p() }));
  o.drops = Array.from({ length: r.u8() }, () => {
    const id = r.u8(), b = r.u8();
    return { id, used: !!(b & 1), ours: !!(b & 2), down: r.u8() / 20, x: p(), y: p(), z: p() };
  });
  o.cards = Array.from({ length: r.u8() }, () => ({ kind: r.u8(), x: p(), y: p(), z: p() }));
  return o;
}

// the wall of the gas: seen from both sides, thickest at its foot
function wall() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, r: { value: 1 } },
    vertexShader: 'uniform float r; varying vec3 w; varying float d; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = vec3(uv.x * r * 6.283, p.y, 0.0); vec4 v = viewMatrix * p; d = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `uniform float t; varying vec3 w; varying float d;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 p = w.xy * 0.045;
        float f = n(p + vec2(t * 0.09, -t * 0.12)) * 0.6 + n(p * 2.7 - vec2(t * 0.16, t * 0.2)) * 0.4;
        float a = (0.24 + 0.5 * f) * (1.0 - smoothstep(26.0, 120.0, w.y)) * smoothstep(1.0, 9.0, d);
        gl_FragColor = vec4(mix(vec3(0.34, 0.015, 0.02), vec3(0.96, 0.2, 0.12), f), a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 150, 96, 1, true), m);
  mesh.position.y = WATER_LEVEL + 73;
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  return mesh;
}

export class LockGame {
  constructor(game) {
    this.g = game;
    this.s = null; // the last of what the server said
    this.crates = new Map();
    this.open = false; // the buy station's list
    this.body = null; // the body we look through: { id, who, things: [{ item, count, gun }] }
    window.addEventListener('keydown', (e) => this.key(e), true);
  }
  get on() {
    return !!this.g.match?.isle && !!this.s;
  }
  tell(r) {
    const was = this.s;
    this.s = readIsle(r);
    this.at = this.g.time;
    if (!was || !this.ui) return;
    if (this.s.said && !was.said) this.say(this.s.said === 2 ? 'Contract done' : 'Contract failed', this.s.said === 2 ? 'good' : 'bad');
    if (this.s.closing && !was.closing) this.say('The gas is closing in', 'bad');
    if (!this.s.closing && was.closing) this.say(this.s.n >= LOCK.REBIRTHS && was.n < LOCK.REBIRTHS ? 'No more coming back' : 'The gas has stopped', this.s.n >= LOCK.REBIRTHS ? 'bad' : '');
    if (this.s.plating && !was.plating) this.g.audio.playLocal('equip', {}), this.g.vm.putPlate(LOCK.PLATE_S * (1 - this.s.plating / 100));
  }
  // S2C.CHESTS: which are open, or one that somebody has just opened
  tellChests(r) {
    const g = this.g, how = r.u8();
    this.chests ||= new Chests(g.scene);
    if (this.chests.world !== g.world) this.chests.setWorld(g.world);
    if (how === CHESTS.ALL) {
      const n = r.u16();
      return this.chests.all(Array.from({ length: (n + 7) >> 3 }, () => r.u8()));
    }
    const i = r.u16(), tier = r.u8(), who = r.u16(), c = g.world.chests?.[i];
    if (!c) return;
    this.chests.opened(i, tier, g.time);
    const T = TIERS[tier] || TIERS[0], d = Math.hypot(c.x - g.renderPos.x, c.z - g.renderPos.z);
    if (d < 40) g.audio.play('chest_open', { x: c.x, y: c.y + 0.4, z: c.z, volume: 0.9 });
    if (d < 30 && tier > 1) g.lights.flashFx?.(c.x, c.y + 0.9, c.z, tier > 2 ? 26 : 14, 0.6);
    if (who !== g.myId) return;
    g.audio.playLocal(tier > 2 ? 'chest_legendary' : tier > 0 ? 'chest_rare' : 'chest_common', { volume: 0.8 });
    this.found.textContent = T.name;
    this.found.style.setProperty('--c', T.color);
    this.found.classList.remove('up');
    void this.found.offsetWidth;
    this.found.classList.add('up');
  }
  // S2C.BODY
  tellBody(r) {
    const id = r.u16(), who = r.u16(), things = Array.from({ length: r.u8() }, () => {
      const item = r.u8(), n = r.u16();
      return { item, count: isFirearm(item) ? 1 : n, gun: isFirearm(item) ? readGun(n) : null };
    });
    const was = this.body;
    this.body = id ? { id, who, things } : null;
    if (this.body && !was) this.open = false;
    this.bodyKey = '';
  }
  // m from here to the edge of the gas: less than nothing in it
  inside(p) {
    const s = this.s;
    return s.r - Math.hypot(p.x - s.x, p.z - s.z);
  }

  build() {
    dropModel('plate'); // (there by the time one is held)
    const g = this.g, root = (this.ui = el('div', 'lock', g.ui.hud.root));
    this.jobEl = el('div', 'lk-job', root);
    this.squad = el('div', 'lk-squad', root);
    this.plates = el('div', 'lk-plates', root);
    this.big = el('div', 'lk-say', root);
    this.fall = el('div', 'lk-fall', root);
    this.gasEl = el('div', 'lk-gas', root);
    this.back = el('div', 'lk-back', root);
    this.shop = el('div', 'lk-shop', root);
    el('header', '', this.shop).innerHTML = '<b>Buy station</b><span></span>';
    this.rows = SHOP.map((o, i) => {
      const r = el('div', 'lk-buy', this.shop);
      el('kbd', '', r, String(i + 1));
      el('i', '', r).innerHTML = realIcon(o.item);
      const t = el('div', '', r);
      el('b', '', t, o.name);
      el('span', '', t, o.blurb);
      el('em', '', r, `$${o.price.toLocaleString('en')}`);
      return r;
    });
    el('footer', '', this.shop, 'Press the number to buy · E to close');
    // what is on a body
    this.loot = el('div', 'lk-shop lk-loot', root);
    this.lootHead = el('header', '', this.loot);
    this.lootRows = el('div', 'lk-rows', this.loot);
    el('footer', '', this.loot, 'Press the number to take it · E takes all · X to close');
    this.found = el('div', 'lk-found', root); // (how good what we have just opened is)
    this.downEl = el('div', 'lk-down', root);
    this.downEl.innerHTML = '<b>You are down</b><i><u></u></i><span></span>';
    this.eyesEl = el('div', 'lk-eyes', root);
  }
  // a gun in words: how good it is, what is on it
  gunText(gun) {
    const on = PART_SLOTS.map((slot) => PARTS[slot][partIn(gun.parts, slot)]).filter((o, i) => o && partIn(gun.parts, PART_SLOTS[i]));
    return on.length ? on.map((o) => o.name).join(', ') : 'Nothing on it';
  }
  bodyUp() {
    const g = this.g, B = this.body, up = !!B && g.self.alive && !g.prediction.state.downed;
    this.loot.classList.toggle('up', up);
    if (!up) return;
    const key = `${B.id}|${B.things.map((t) => t.item + ':' + t.count + (t.gun ? t.gun.tier : '')).join()}`;
    if (key === this.bodyKey) return;
    this.bodyKey = key;
    this.lootHead.textContent = '';
    el('b', '', this.lootHead, g.name(B.who) || 'Somebody');
    el('span', '', this.lootHead, 'had on them');
    this.lootRows.textContent = '';
    B.things.slice(0, 9).forEach((t, i) => {
      const r = el('div', 'lk-buy', this.lootRows), T = t.gun && TIERS[t.gun.tier];
      if (T) r.style.setProperty('--c', T.color);
      r.classList.toggle('gun', !!T);
      el('kbd', '', r, String(i + 1));
      realGun(el('i', '', r), t.item, t.gun && lying(t.gun));
      const d = el('div', '', r);
      el('b', '', d, ITEM_DEFS[t.item]?.name || 'Something');
      if (T) el('span', '', d, `${T.name} · ${this.gunText(t.gun)}`);
      el('em', '', r, t.item === ITEM.CASH ? `$${t.count.toLocaleString('en')}` : t.count > 1 ? `x${t.count}` : '');
    });
  }
  say(text, cls = '') {
    this.big.textContent = text;
    this.big.className = `lk-say up ${cls}`;
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => this.big.classList.remove('up'), 3200);
  }

  key(e) {
    if (!this.on || e.repeat || !this.g.self.alive || document.activeElement?.tagName === 'INPUT') return;
    if (this.body && !this.g.prediction.state.downed) {
      const n = /^Digit[1-9]$/.test(e.code) ? +e.code[5] - 1 : -1;
      if (n >= 0 || e.code === 'KeyX') {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (n < 0) this.shutBody();
        else if (n < this.body.things.length) this.g.audio.playLocal('ui_click', { volume: 0.7 }), this.g.conn.action(ACT.LOOT, n);
        return;
      }
    }
    if (this.open && /^Digit[1-6]$/.test(e.code)) {
      const o = SHOP[+e.code[5] - 1];
      e.stopImmediatePropagation();
      e.preventDefault();
      if (this.s.cash < o.price) return void this.g.audio.playLocal('ui_error');
      this.g.audio.playLocal('ui_click', { volume: 0.7 });
      this.g.conn.action(ACT.ISLE, o.id);
      if (o.id === BUY.DROP || o.id === BUY.UAV) this.open = false;
      return;
    }
    if (e.code === 'Digit5' && !this.open) {
      e.stopImmediatePropagation();
      this.g.quickPlate();
    }
  }
  // somebody has been hit down (knock), or is dead
  fell(by, who, knock) {
    const g = this.g;
    if (!this.on || !knock) return;
    if (by === g.myId && who !== g.myId) g.audio.playLocal('kill_ding', { rate: 0.72, volume: 0.7 });
    if (this.s.mates.some((m) => m.id === who)) this.say(`${g.name(who)} is down`, 'bad'), g.audio.playLocal('mate_down', { volume: 0.8 });
  }
  // is it anything to us that one has had the other: our own, or somebody near
  concerns(a, b) {
    const g = this.g, p = g.renderPos;
    return [a, b].some((id) => {
      if (id === g.myId || this.s?.mates.some((m) => m.id === id)) return true;
      const e = id && g.entities.ents.get(id);
      return !!e && Math.hypot(e.rx - p.x, e.rz - p.z) < 90;
    });
  }
  // is one of ours lying before us, for the HP gun? (server/locklife.js downedBy)
  mateDown() {
    const g = this.g, p = g.renderPos, fx = -Math.sin(g.input.yaw), fz = -Math.cos(g.input.yaw);
    return !!this.s?.mates.some((m) => {
      const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz);
      return m.down && d < 3.2 && Math.abs(m.y - p.y) < 1.6 && (d < 0.9 || (dx * fx + dz * fz) / d > 0.55);
    });
  }
  shutBody() {
    if (!this.body) return;
    this.body = null;
    this.g.conn.action(ACT.LOOT, 254);
  }
  // What [E] is for on the island, and nothing else is: somebody of ours who is down, a body, a chest, a gun on the ground, a crate, a contract, a
  // station, a lift, something to be driven, a ladder. True when it is one of them (Game.lookTarget, Game.prompt)
  look(cam, was) {
    const g = this.g, p = g.renderPos, s = g.prediction.state;
    if (!this.on || g.match.over) return false;
    const st = g.world.stations.find((o) => Math.hypot(o.x - p.x, o.z - p.z) < LOCK.REACH - 0.3 && Math.abs(o.y - p.y) < 2.2);
    if (!st) this.open = false;
    if (s.downed) return false;
    const near = (o, r = LOCK.REACH - 0.3) => Math.hypot(o.x - p.x, o.z - p.z) < r && Math.abs(o.y - p.y) < 2.2;
    const set = (target, prompt) => {
      g.lookTarget = target;
      g.prompt = prompt;
      return true;
    };
    cam.getWorldDirection(_look);
    const flat = Math.hypot(_look.x, _look.z) || 1, fx = _look.x / flat, fz = _look.z / flat;
    // (how much in front of us something is: 1 dead ahead)
    const ahead = (o) => {
      const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz);
      return d < 0.6 ? 1 : (dx * fx + dz * fz) / d;
    };
    const eye = cam.position, sees = (x, y, z) => canReach(g.world, eye.x, eye.y, eye.z, x, y, z, p.y + EYE_HEIGHT);
    // one of ours, down
    let mate = null, md = 2.5;
    for (const m of this.s.mates) {
      const e = m.down && g.entities.ents.get(m.id);
      if (!e) continue;
      const d = Math.hypot(e.rx - p.x, e.rz - p.z);
      if (d < md && Math.abs(e.ry - p.y) < 1.6 && ahead({ x: e.rx, z: e.rz }) > 0.2) (md = d), (mate = e);
    }
    if (mate) return set(mate, `Hold [E] Get ${g.name(mate.id)} up`);
    if (this.body) return set({ isle: 'body' }, '');
    const e = g.entities.pick(eye.x, eye.y, eye.z, _look.x, _look.y, _look.z, 3.1, p.y + EYE_HEIGHT, was);
    if (e?.kind === ENT.ITEM) {
      const d = ITEM_DEFS[e.item];
      return set(e, this.saysOf(e, s) || `[E] Pick up ${d?.name || 'it'}`);
    }
    // the chest before us
    let chest = null, cd = CHEST.reach;
    for (const c of g.world.chests || []) {
      const dx = c.x - p.x, dz = c.z - p.z;
      if (dx > cd || dx < -cd || dz > cd || dz < -cd) continue;
      const d = Math.hypot(dx, dz);
      if (d < cd && Math.abs(c.y - p.y) < 1.4 && ahead(c) > 0.35 && !this.chests?.isOpen(c.i) && sees(c.x - Math.sin(c.ry) * 0.36, c.y + 0.5, c.z - Math.cos(c.ry) * 0.36)) (cd = d), (chest = c);
    }
    if (chest) return set({ isle: 'chest', i: chest.i }, '[E] Open the chest');
    const lies = this.before(p, ahead, sees); // (it need not be looked straight at)
    if (lies) return set(lies, this.saysOf(lies, s));
    const d = this.s.drops.find((o) => !o.used && o.down <= 0 && near(o)), c = !this.s.job && this.s.cards.find((o) => near(o) && ahead(o) > 0);
    if (st) return set({ isle: 'shop' }, this.open ? '' : '[E] Buy station');
    if (d) return set({ isle: 'take' }, '[E] Take your loadout');
    if (c) return set({ isle: 'take' }, `[E] Take the contract: ${JOBS[c.kind].name} · $${JOBS[c.kind].pay.toLocaleString('en')}`);
    // (a tall house's lift goes one floor up at a press, and from the top back to the ground)
    const lift = g.world.front.lifts.find((l) => l.stops && Math.hypot(l.x - p.x, l.z - p.z) < l.r);
    if (lift) {
      const f = lift.stops.findIndex((y) => Math.abs(p.y - y) < 1.6), n = lift.stops.length;
      if (f >= 0) return set({ isle: 'lift', to: (f + 1) % n }, f + 1 < n - 1 ? `[E] Lift to floor ${f + 2}` : f + 1 < n ? '[E] Lift to the roof' : '[E] Lift to the ground');
    }
    if (g.vehicles.look(eye.x, eye.y, eye.z, _look.x, _look.y, _look.z, g.invCounts())) return true;
    return g.ropes.look(s);
  }
  // the gun, or the pack of somebody who fell, that lies before us
  before(p, ahead, sees) {
    let best = null, bv = 1.9;
    for (const e of this.g.entities.loose) {
      if (e.item !== ITEM.BACKPACK && !isFirearm(e.item)) continue;
      const d = Math.hypot(e.rx - p.x, e.rz - p.z);
      if (d < bv && Math.abs(e.ry - p.y) < 1.2 && ahead({ x: e.rx, z: e.rz }) > 0.5 && sees(e.rx, e.ry + 0.2, e.rz)) (best = e), (bv = d);
    }
    return best;
  }
  saysOf(e, s) {
    if (e.item === ITEM.BACKPACK) return `[E] Search ${this.g.name(e.q[3]) || 'the body'}`;
    if (!isFirearm(e.item)) return '';
    const gun = readGun(e.q[3]), T = TIERS[gun.tier], own = s.weapons[WEAPONS[e.item].slot];
    return `[E] ${own ? 'Swap for' : 'Take'} ${T.name} ${ITEM_DEFS[e.item].name}${gun.parts ? ` · ${this.gunText(gun)}` : ''}`;
  }
  use(t) {
    const g = this.g;
    if (t.isle === 'shop') {
      this.open = !this.open;
      g.audio.playLocal('ui_click', { volume: 0.5 });
    } else if (t.isle === 'lift') g.conn.action(ACT.LIFT, t.to);
    else if (t.isle === 'chest') g.conn.action(ACT.CHEST, t.i);
    else if (t.isle === 'body') g.conn.action(ACT.LOOT, TAKE_ALL);
    else g.conn.action(ACT.INTERACT, 0);
  }

  update(dt) {
    const g = this.g, on = this.on;
    if (!g.match?.isle) this.s = null;
    if (this.ui) this.ui.hidden = !on;
    document.body.classList.toggle('in-lock', on);
    if (this.chests && this.chests.world !== g.world) this.chests.setWorld(g.world);
    if (!on) {
      if (this.chests) this.chests.group.visible = !!g.world?.chests;
      this.body = null;
      if (this.wall) this.wall.visible = false;
      for (const id of [...this.crates.keys()]) this.drop(id);
      for (const c of this.pool || []) c.visible = false;
      if (this.plane) this.plane.visible = false;
      return;
    }
    if (!this.ui) this.build();
    if (!this.wall) this.wall = wall();
    if (this.wall.parent !== g.scene) g.scene.add(this.wall);
    const s = this.s, since = g.time - this.at, W = this.wall;
    // (between two messages it closes on as it was)
    const [, T] = RINGS[s.n] || [0, 1], k = s.closing ? Math.min(1, since / Math.max(0.2, s.t)) : 0;
    this.ring = { x: s.x + (s.tx - s.x) * k, z: s.z + (s.tz - s.z) * k, r: s.r + (s.tr - s.r) * k };
    void T;
    const S = (this.smooth ||= { ...this.ring });
    for (const v of ['x', 'z', 'r']) S[v] += (this.ring[v] - S[v]) * Math.min(1, dt * 5);
    W.visible = true;
    W.position.x = S.x;
    W.position.z = S.z;
    W.scale.set(Math.max(0.1, S.r), 1, Math.max(0.1, S.r));
    W.material.uniforms.t.value = g.time;
    W.material.uniforms.r.value = S.r;
    this.things(dt);
    this.boxes();
    this.ui.classList.toggle('cam', !!g.killcam?.replaying);
    this.hud();
  }
  // the chests, and a light under every gun that lies about; what has just been thrown out of one comes down where it is going to lie
  boxes() {
    const g = this.g, t = g.time, eye = g.camera.position, guns = (this.lit ||= []);
    if (!this.chests) (this.chests = new Chests(g.scene)), this.chests.setWorld(g.world);
    this.chests.group.visible = true;
    guns.length = 0;
    for (const e of g.entities.loose) {
      if (e.pop === undefined) {
        const from = this.chests.mouthBy(e.rx, e.rz, e.ry, t);
        e.pop = from ? { t, from } : null;
      }
      let k = 1;
      if (e.pop && e.obj) {
        k = Math.min(1, (t - e.pop.t) / POP_S);
        const f = e.pop.from;
        e.obj.position.set(f.x + (e.rx - f.x) * k, f.y + (e.ry - f.y) * k + Math.sin(k * Math.PI) * 0.75, f.z + (e.rz - f.z) * k);
        e.obj.scale.setScalar(0.45 + 0.55 * k);
        if (k >= 1) e.pop = null;
      }
      if (!isFirearm(e.item) || Math.hypot(e.rx - eye.x, e.rz - eye.z) > 80) continue;
      const gun = readGun(e.q[3]);
      guns.push({ x: e.rx, y: e.ry, z: e.rz, tier: gun.tier, k });
      // (its picture, for when it is picked up)
      if (!e.shown && Math.hypot(e.rx - eye.x, e.rz - eye.z) < 14) (e.shown = true), drawn(e.item, lying(gun));
    }
    this.chests.update(eye, t, guns);
  }
  // the crates, coming down on their parachutes and lying there; the cards
  things() {
    const g = this.g, keep = new Set(), since = g.time - this.at;
    for (const d of this.s.drops) {
      keep.add(d.id);
      let o = this.crates.get(d.id);
      if (!o) this.crates.set(d.id, (o = this.crate(d))), g.scene.add(o);
      const up = Math.max(0, d.down - since);
      o.position.set(d.x, d.y + up * 9, d.z);
      o.rotation.y = up * 0.4 + d.id;
      const U = o.userData;
      U.chute.visible = up > 0;
      o.visible = !d.used;
      // (the aircraft it left goes on its way)
      const gone = U.up - up;
      U.plane.visible = up > 0 && gone < 9;
      U.plane.position.set(d.x + Math.sin(U.way) * gone * 95, d.y + U.up * 9 + 14, d.z + Math.cos(U.way) * gone * 95);
      if (U.plane.visible && U.plane.parent !== g.scene) g.scene.add(U.plane);
    }
    this.canopies();
    this.flight(since);
    for (const id of [...this.crates.keys()]) if (!keep.has(id)) this.drop(id);
    if (!this.cardGeo) {
      this.cardGeo = new THREE.BoxGeometry(0.62, 0.42, 0.06);
      this.cardMat = [0xe04a32, 0x3fa7ff].map((c) => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.35) }));
      this.cardMesh = [];
    }
    const list = this.s.job ? [] : this.s.cards.slice(0, 16);
    while (this.cardMesh.length < list.length) this.cardMesh.push(new THREE.Mesh(this.cardGeo, this.cardMat[0]));
    this.cardMesh.forEach((m, i) => {
      const c = list[i];
      m.visible = !!c;
      if (!c) return;
      if (m.parent !== g.scene) g.scene.add(m);
      m.material = this.cardMat[c.kind === JOB.RUN ? 1 : 0];
      m.position.set(c.x, c.y + 0.9 + Math.sin(g.time * 2 + i) * 0.06, c.z);
      m.rotation.y = g.time * 1.3 + i;
    });
  }
  crate(d) {
    const o = dropModel('crate', new THREE.Group()), all = new THREE.Group(), chute = dropModel('chute'), way = (d.id * 2.4) % 6.28;
    chute.position.y = 1;
    chute.scale.setScalar(1.15);
    all.add(o, chute);
    const plane = dropModel('plane');
    plane.rotation.y = way + Math.PI;
    all.userData = { chute, plane, way, up: Math.max(0.1, d.down) };
    return all;
  }
  // a parachute over whoever hangs from one: the near ones, a pool of them
  canopies() {
    const g = this.g, pool = (this.pool ||= []), W = g.world, s = g.prediction.state;
    let n = 0;
    const put = (x, y, z, ry) => {
      let c = pool[n++];
      if (!c) pool.push((c = dropModel('chute')));
      if (c.parent !== g.scene) g.scene.add(c);
      c.visible = true;
      c.scale.setScalar(0.78);
      c.position.set(x, y + 1.25, z);
      c.rotation.set(Math.sin(g.time * 1.3 + n) * 0.05, ry, Math.cos(g.time * 1.1 + n) * 0.05);
    };
    const hangs = (x, y, z) => y - Math.max(W.heightAt(x, z), WATER_LEVEL) > 4 && chuted({ x, y, z }, W);
    if (g.self.alive && !s.onGround && s.vy < -4 && hangs(s.x, s.y, s.z)) put(g.renderPos.x, g.renderPos.y, g.renderPos.z, s.yaw || 0);
    for (const e of g.entities.ents.values()) {
      if (e.kind !== ENT.PLAYER || !e.q || e.q[5] & PFLAG.DEAD || n > 24) continue;
      const fell = (e.lockY ?? e.ry) - e.ry;
      e.lockV = (e.lockV || 0) * 0.85 + (fell > 0.02 ? 0.15 : 0);
      e.lockY = e.ry;
      if (e.lockV > 0.5 && hangs(e.rx, e.ry, e.rz)) put(e.rx, e.ry, e.rz, e.yaw || 0);
    }
    for (let i = n; i < pool.length; i++) pool[i].visible = false;
  }
  // the aircraft everybody left, on its way out over the sea
  flight(since) {
    const g = this.g, s = this.s, t = RINGS[0][0] - (s.t - since), on = s.n === 0 && !s.closing && t < 24;
    if (on && !this.plane) this.plane = dropModel('plane');
    if (!this.plane) return;
    this.plane.visible = on;
    if (!on) return;
    if (this.plane.parent !== g.scene) g.scene.add(this.plane);
    this.plane.rotation.y = -Math.PI / 2;
    this.plane.position.set(-420 + t * 72, LOCK.HIGH + 38 + t * 2.4, -30);
  }
  drop(id) {
    this.crates.get(id)?.userData.plane.removeFromParent();
    this.crates.get(id)?.removeFromParent();
    this.crates.delete(id);
  }

  color(id) {
    const i = this.s.mates.findIndex((m) => m.id === id);
    return COLORS[(i < 0 ? 0 : i + 1) % 4];
  }
  hud() {
    const g = this.g, s = this.s, set = (e, v) => e.textContent !== v && (e.textContent = v), since = g.time - this.at;
    // (on the match's own bar: client/ui/match.js)
    g.match.lock = { squads: s.squads, cash: s.cash, place: s.place, hot: s.closing, time: s.t > 60000 ? 0 : Math.max(0, Math.ceil(s.t - since)), phase: s.closing ? 'Gas closing' : s.n < RINGS.length - 1 ? `Circle ${s.n + 1}` : 'Last circle' };
    const j = s.job, p = g.renderPos;
    this.jobEl.hidden = !j;
    if (j) set(this.jobEl, `${JOBS[j.kind].name} · ${JOBS[j.kind].text} · ${clock(Math.max(0, j.left - since))}`);
    // the squad: name, health, armour, how long till they are back
    const key = s.mates.map((m) => `${m.id}|${m.hp}|${m.armor}|${m.back}|${m.bleed}`).join() + g.players.size;
    if (key !== this.squadKey) {
      this.squadKey = key;
      this.squad.textContent = '';
      for (const m of s.mates) {
        const r = el('div', `lk-mate${m.down ? ' hurt' : m.hp ? '' : ' down'}`, this.squad);
        r.style.setProperty('--c', this.color(m.id));
        el('b', '', r, g.name(m.id));
        el('i', 'hp', r).style.setProperty('--k', `${m.down ? (m.bleed / LOCK.BLEED) * 100 : m.hp}%`);
        el('i', 'ar', r).style.setProperty('--k', `${m.armor}%`);
        if (m.down) el('em', '', r, `down · ${m.bleed}`);
        else if (!m.hp) el('em', '', r, m.back ? `back in ${m.back}` : 'out');
      }
    }
    this.plates.hidden = !g.self.alive;
    const armor = g.self.armor || 0, pk = `${Math.ceil(armor)}|${s.plates}|${s.plating}`;
    if (pk !== this.pk) {
      this.pk = pk;
      this.plates.innerHTML = `${[0, 1, 2].map((i) => `<i style="--k:${Math.round(Math.max(0, Math.min(1, armor / LOCK.PLATE - i)) * 100)}%"></i>`).join('')}<b>${s.plates}</b><span>${s.plating ? 'putting it on' : armor < LOCK.ARMOR - 1 && s.plates ? '[5] plate' : ''}</span>`;
      this.plates.classList.toggle('want', armor < LOCK.PLATE && s.plates > 0 && !s.plating);
    }
    const alive = g.self.alive, y = p.y - Math.max(g.world.heightAt(p.x, p.z), WATER_LEVEL), air = alive && !g.prediction.state.onGround && y > 6 && !g.prediction.state.drive && !g.prediction.state.pass;
    this.fall.hidden = !air;
    if (air) set(this.fall, chuted(g.prediction.state, g.world) ? `Parachute open · ${Math.round(y)} m` : `${Math.round(y)} m · steer with W A S D`);
    const off = this.inside(p);
    this.gasEl.classList.toggle('in', alive && off < 0);
    if (alive && off < 0 && g.time > (this.coughT || 0)) (this.coughT = g.time + 2.1 + Math.random() * 1.6), g.audio.playLocal('cough');
    const warn = alive && off < 0 ? `In the gas · ${Math.round(-off)} m to safety` : '';
    set(this.gasEl, warn);
    this.fallen(alive);
    this.bodyUp();
    const tier = TIERS[s.tiers[g.prediction.state.slot]] || null, color = alive && tier && s.tiers[g.prediction.state.slot] ? tier.color : '';
    if (color !== this.tierColor) document.body.style.setProperty('--gun-tier', (this.tierColor = color) || '#fff');
    this.shop.classList.toggle('up', this.open && alive);
    if (this.open) {
      this.shop.querySelector('header span').textContent = `$${s.cash.toLocaleString('en')}`;
      this.rows.forEach((r, i) => r.classList.toggle('no', s.cash < SHOP[i].price));
    }
  }

  // Hit down: how long there is, and who is coming. Dead: whose eyes these are, and how long till we drop in again
  fallen(alive) {
    const g = this.g, s = this.s, since = g.time - this.at, down = alive && !!g.prediction.state.downed, set = (e, v) => e.textContent !== v && (e.textContent = v);
    this.downEl.classList.toggle('up', down);
    if (down) {
      const left = Math.max(0, g.self.bleed || 0), up = s.mates.filter((m) => m.hp), p = g.renderPos;
      const by = up.map((m) => ({ m, d: Math.hypot(m.x - p.x, m.z - p.z) })).sort((a, b) => a.d - b.d)[0];
      this.downEl.querySelector('u').style.width = `${Math.min(100, (left / LOCK.BLEED) * 100)}%`;
      this.downEl.classList.toggle('late', left < 9);
      set(this.downEl.querySelector('span'), g.self.beingRevived ? `${by ? g.name(by.m.id) : 'Somebody'} is getting you up` : by ? `${g.name(by.m.id)} is ${Math.round(by.d)} m away · crawl to them` : 'Nobody is left to get you up');
    }
    const cam = g.killcam, over = g.match.over, back = Math.max(0, Math.ceil(s.back - since));
    this.eyesEl.hidden = alive || over || !cam?.live;
    if (!this.eyesEl.hidden) {
      const id = cam.live, foe = g.isEnemy(id), key = `${id}|${foe}`;
      if (key !== this.eyesKey) {
        this.eyesKey = key;
        this.eyesEl.textContent = '';
        el('span', '', this.eyesEl, 'Watching');
        el('b', foe ? 'foe' : '', this.eyesEl, g.name(id));
        el('em', '', this.eyesEl, 'click: next');
      }
    }
    this.back.hidden = alive || over || !!cam?.replaying;
    if (alive) return;
    const nth = `${s.place}${['th', 'st', 'nd', 'rd'][s.place % 10 > 3 || (s.place > 10 && s.place < 14) ? 0 : s.place % 10]}`;
    set(this.back, s.out ? `Your squad came ${nth} of ${LOCK.SQUADS}` : !s.reborn ? 'Nobody drops back in now' : s.mates.some((m) => m.hp) ? (back ? `Dropping in again in ${back}` : 'Dropping in') : '');
  }

  // over the world. push(mark)
  marks(push, rp, sc) {
    const g = this.g;
    if (!this.on || g.match.over || (g.aimT || 0) > 0.5) return;
    const s = this.s, put = (o, y, icon, cls, name = '', least = 6, most = 900) => {
      const d = Math.hypot(o.x - rp.x, o.z - rp.z);
      if (d < least || d > most || !g.project(o.x, y, o.z, sc)) return;
      push({ kind: 'flag', x: sc.x, y: sc.y, icon, name, sub: `${Math.round(d)}m`, cls: `lock ${cls}`, scale: Math.max(0.72, 1 - d / 900) });
    };
    // (one of ours who is down: from anywhere)
    for (const m of s.mates) if (m.down) put(m, m.y + 1.1, GLYPH.aid, 'aid', `${m.bleed}`, 1.5);
    if (s.job) put(s.job, s.job.y + 2.3, s.job.kind === JOB.RUN ? GLYPH.run : GLYPH.target, 'job', JOBS[s.job.kind].name, 3);
    for (const d of s.drops) if (!d.used) put(d, d.y + 2 + Math.max(0, d.down) * 9, GLYPH.crate, d.ours ? 'ours' : '', 'Loadout', 4, 260);
    for (const o of g.world.stations) put(o, o.y + 2, GLYPH.cart, 'shop', '', 7, 75);
    if (!s.job) for (const c of s.cards) put(c, c.y + 1.7, GLYPH.card, c.kind === JOB.RUN ? 'run' : 'hunt', '', 4, 60);
  }
  // onto the maps
  map() {
    if (!this.on) return null;
    const s = this.s;
    return { ring: this.smooth, to: { x: s.tx, z: s.tz, r: s.tr }, mates: s.mates.filter((m) => m.hp).map((m) => ({ ...m, color: this.color(m.id) })), seen: s.seen, job: s.job, stations: this.g.world.stations, drops: s.drops.filter((d) => !d.used), cards: s.job ? [] : s.cards };
  }
}
void HOLD;
