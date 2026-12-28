// Patrol for whoever is dispatch (server/patrol): the city from above, the units and what they are at, the calls - and through any officer's body cam,
// live, for as long as one likes. What an officer does there is theirs; one only watches. (The camera and the picking are Commander's way:
// game/commander.js.)
import * as THREE from 'three';
import { ACT } from '../../shared/protocol.js';
import { PMSG, ORDER, POSE, CAR, WHO, DIAL, KEY, ACTS } from '../../shared/patrol/patrol.js';
import { nearestLane } from '../../shared/patrol/roads.js';
import { roadNet, KERB } from '../../shared/patrol/city.js';
import { raycastWorld } from '../../shared/collision.js';
import { FIT, modelOf } from './fleet.js';
import { Streets } from './streets.js';
import { Walkers } from './walkers.js';
import { Cars } from './cars.js';
import { People } from './people.js';
import { Cells } from './cells.js';
import { warm, CIVIL } from './folk.js';
import { Voices } from './voices.js';
import { PatrolHud, doesKey } from './hud.js';

const NEAR = 14, FAR = 240;
const TILT = [0.7, 1.12];
const SWOOP = 0.8; // s from over the city to a body cam
const BEHIND = 0.16; // s what is drawn is behind what has come
const _v = new THREE.Vector3(), _d = new THREE.Vector3();
const text = new TextDecoder();
const _hit = { t: -1, col: null, terrain: false };
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Patrol {
  constructor(game) {
    this.g = game;
    this.keys = new Set();
    this.reset();
    addEventListener('keydown', (e) => {
      const ui = game.ui;
      if (!this.on || ui.isTyping() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape') {
        if (ui.pauseOpen) return;
        if (!this.hud.pop.hidden) this.hud.shut();
        else if (this.arm) this.disarm();
        else if (this.mine) this.take(null);
        else if (this.cam) this.watch(-1);
        else if (this.jail) this.cell >= 0 ? (this.cell = -1) : this.peek(false);
        else if (this.car) this.car = 0;
        else return void setTimeout(() => ui.showPause(true));
        return e.preventDefault();
      }
      if (ui.pauseOpen) return;
      if (e.repeat ? this.keys.has(e.code) : this.key(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  reset() {
    this.view?.dispose();
    this.view = null;
    this.voices?.dispose();
    this.voices = null;
    this.up = false;
    this.snaps = [];
    this.who = new Map(); // car id -> [type, tint, plate, unit]
    this.folk = []; // (people told of before there is anything to draw them with)
    this.state = null;
    this.clock = 0;
    this.x = -90;
    this.z = 20;
    this.h = 95;
    this.yaw = 0;
    this.eye = null;
    this.picked = 1;
    this.car = 0; // the car a card is up for
    this.cam = 0; // whose body cam: the unit's number, or 0
    this.jail = false; // in front of the cells' camera
    this.cell = -1;
    this.arm = null; // a deed, waiting for where
    this.pings = [];
    this.keys?.clear();
    this.cars = [];
    this.byId = new Map();
    this.was = null;
    this.hud?.show(false);
  }
  get on() {
    return !!this.g.match?.patrol && !!this.g.world?.patrol && this.g.state === 'playing' && this.snaps.length > 1;
  }
  get above() {
    return this.on && !this.cam && !this.jail && !this.mine;
  }

  // ---------------------------------------------------------------- what comes
  tell(r) {
    const kind = r.u8();
    if (kind === PMSG.MOVE) return this.moved(r);
    const o = r.o ?? r.pos ?? 0, m = JSON.parse(text.decode(new Uint8Array(r.view.buffer, r.view.byteOffset + o, r.view.byteLength - o)));
    if (kind === PMSG.WHO) {
      if (m.shift !== this.shift) {
        // (another night: nobody of the last one is about)
        this.shift = m.shift;
        this.who.clear();
        this.folk.length = 0;
        this.snaps.length = 0;
        for (const id of [...(this.view?.people.list.keys() || [])]) this.view.people.drop(id);
        this.cam = 0;
        this.hud?.clear();
      }
      for (const [id, ...c] of m.cars) this.who.set(id, c);
      for (const p of m.people) this.view ? this.view.people.add(p) : this.folk.push(p);
    } else if (kind === PMSG.STATE) {
      this.state = m;
      this.known = new Map(m.cars.map(([id, k]) => [id, k]));
    } else if (kind === PMSG.SAY) this.said(m);
    else if (kind === PMSG.CARD) this.hud?.paper(m);
    else if (kind === PMSG.BANG) this.bang(m);
  }
  moved(r) {
    const s = { t: r.f32(), cars: new Map(), people: new Map() };
    for (let n = r.u8(); n > 0; n--) {
      const id = r.u16(), c = { x: r.i16() / 60, z: r.i16() / 60, y: r.u8() / 20, yaw: (r.u8() / 256) * 6.28318 }, f = r.u8();
      c.f = f;
      c.v = r.u8() / 4;
      s.cars.set(id, c);
    }
    for (let n = r.u8(); n > 0; n--) {
      const id = r.u16(), p = { x: r.i16() / 60, z: r.i16() / 60, y: r.u8() / 20, yaw: (r.u8() / 256) * 6.28318 }, b = r.u8();
      (p.pose = b & 31), (p.gun = !!(b & 32)), (p.talking = !!(b & 64)), (p.car = r.u16()), (p.seat = r.u8());
      const q = r.u8();
      (p.held = q & 1), (p.hurt = (q >> 1) & 3), (p.giving = !!(q & 8)), (p.taking = !!(q & 16)), (p.drunk = !!(q & 32)), (p.steady = !!(q & 64)), (p.touch = !!(q & 128)), (p.at = (r.u8() / 256) * 6.28318);
      s.people.set(id, p);
    }
    if (this.snaps.length && s.t < this.snaps[this.snaps.length - 1].t) this.snaps.length = 0;
    this.snaps.push(s);
    if (this.snaps.length > 5) this.snaps.shift();
  }
  said(m) {
    this.hud?.say(m);
    if (m.log) {
      if (m.k === 'hot' || m.k === 'call') this.g.audio.playLocal(m.k === 'hot' ? 'ui_deny' : 'ui_click', { volume: 0.5 });
      return;
    }
    // how near one is to it: in the ear of whoever is watched, or the one selected
    const mine = this.cam ? this.cam - 1 : -1, sel = this.picked && (this.picked & (this.picked - 1)) === 0 ? Math.log2(this.picked) : -1;
    const p = this.view?.people.list.get(m.id), c = this.g.camera.position, d = p?.on ? Math.hypot(p.x - c.x, p.z - c.z) : 999;
    const loud = this.cam ? (m.r ? (m.u === mine ? 0.8 : 0.22) : d < 25 ? 1 : 0) : m.r ? (m.u === sel ? 0.55 : 0.2) : m.u === sel || (sel >= 0 && this.near(m.id, sel)) ? 0.5 : 0;
    if (m.r && loud > 0.15) this.voices?.click(loud);
    this.voices?.say(m, loud, this.state?.units[m.u]?.m);
  }
  // is somebody at the scene unit k is at
  near(id, k) {
    const a = this.view?.people.list.get(id), b = this.view?.people.list.get(this.state?.units[k]?.p);
    return !!a?.on && !!b?.on && Math.hypot(a.x - b.x, a.z - b.z) < 14;
  }
  bang(m) {
    const g = this.g, P = this.view?.people.list;
    if (!P) return;
    if (m.crash) return void (m.soft ? g.audio.play?.(m.hard ? 1 : 1, { x: m.x, y: g.world.arena.level + 1, z: m.z }) : g.effects?.explosion?.(m.x, g.world.arena.level + 0.8, m.z, 1.2, 1));
    if (m.horn) return this.voices?.horn?.(Math.hypot(m.x - g.camera.position.x, m.z - g.camera.position.z));
    if (m.burn) return void (this.burns ||= []).push({ car: m.burn, t: g.time });
    if (m.punch) {
      const q = P.get(m.punch), w = P.get(m.b);
      if (q?.body) q.body.punch = 1;
      if (w) setTimeout(() => this.view?.people.struck(w, q), 170);
      return;
    }
    if (m.x !== undefined && !m.b) {
      const q = P.get(m.a);
      if (!q) return;
      this.view.people.fire(q);
      this.shotT = g.time;
      this.view.people.muzzle(q, _v);
      const lx = m.x - _v.x, lz = m.z - _v.z, l = Math.hypot(lx, lz) || 1;
      g.effects?.worldMuzzle?.(_v, 1, Math.atan2(-lx, -lz), 0);
      g.effects?.tracer?.(_v.x, _v.y, _v.z, lx / l, 0.02, lz / l, 40, 1);
      return void g.audio.play(1, { x: _v.x, y: _v.y, z: _v.z });
    }
    const a = P.get(m.a), b = P.get(m.b);
    if (!a || !b) return;
    this.view.people.fire(a);
    this.shotT = g.time;
    const y = 1.35, lx = b.x - a.x, ly = b.y - a.y - 0.2, lz = b.z - a.z, l = Math.hypot(lx, ly, lz) || 1;
    if (a.body?.object.visible) this.view.people.muzzle(a, _v);
    else _v.set(a.x + (lx / l) * 0.7, a.y + y, a.z + (lz / l) * 0.7);
    const miss = m.hit ? 0 : 0.05;
    g.effects?.worldMuzzle?.(_v, 1, Math.atan2(-lx, -lz), 0);
    g.effects?.tracer?.(_v.x, _v.y, _v.z, lx / l + (Math.random() - 0.5) * miss, ly / l + (Math.random() - 0.3) * miss, lz / l + (Math.random() - 0.5) * miss, l + (m.hit ? 0 : 14), 1);
    g.audio.play(1, { x: _v.x, y: _v.y, z: _v.z });
    if (m.hit) this.view.people.struck(b, a), (b.hurtT = g.time);
    this.shake = Math.max(this.shake || 0, a.unit === this.cam - 1 || b.unit === this.cam - 1 ? 1 : 0.35);
  }

  // ---------------------------------------------------------------- orders
  send(what, mask = this.picked, id = 0, at = { x: 0, z: 0 }) {
    this.g.conn.action(ACT.PATROL, what, mask, id, at.x, at.z);
    this.g.audio.playLocal('ui_click', { volume: 0.6 });
  }
  // ---- the director's
  give(deed, id = 0, at = { x: 0, z: 0 }) {
    this.send(ORDER.DIRECT, deed, id, at);
    if (at.x || at.z) this.pings.push({ ...at, t: this.g.time, hot: 1 });
    else if (id && deed < 11) this.pings.push({ car: id, t: this.g.time, hot: 1 });
  }
  dial(what, v) {
    this.send(ORDER.SET, what, v);
  }
  armed(a) {
    if (this.arm?.id === a.id) return this.disarm();
    if (this.cam) this.watch(-1);
    if (this.jail) this.peek(false);
    // (somebody is looked at already: them)
    const c = a.where === 'car' && this.byId.get(this.car);
    if (c && c.unit < 0) return this.give(a.id, c.id), this.hud.note(`${a.name}: ${c.plate}`);
    this.arm = a;
  }
  disarm() {
    this.arm = null;
  }
  deed(at, id) {
    const a = this.arm;
    if (!a) return;
    this.give(a.id, id, at || undefined);
    this.hud.note(a.name);
    this.arm = null;
  }
  // ---- somebody taken over: { id } | { car } | { walker }, or null to let go
  get mine() {
    return this.state?.mine || null;
  }
  take(p) {
    if (!p) return this.send(ORDER.TAKE, 0), this.keys.clear(), (this.eye = null), (this.taken = 0);
    if (this.cam) this.watch(-1);
    if (this.jail) this.peek(false);
    this.disarm();
    this.car = 0;
    this.keys.clear();
    this.chase = null;
    if (p.car) this.send(ORDER.TAKE, 1, p.car);
    else if (p.walker) this.send(ORDER.TAKE, 3, CIVIL.indexOf(p.walker.key) | (p.walker.p.f ? 128 : 0), { x: p.walker.x, z: p.walker.z }), this.view.walkers.away(p.walker);
    else this.send(ORDER.TAKE, 2, p.id);
  }
  act(id, who = 0) {
    this.g.conn.action(ACT.PATROL, ORDER.ACT, id, who, 0, 0);
  }
  toBank() {
    const b = this.g.world.patrol.places.bank;
    if (b) this.goTo(b.x, b.z), (this.h = 40);
  }
  // the keys, as they are held, to whoever is steered
  steer(dt) {
    const m = this.mine;
    if (!m) return void (this.sent = -1);
    const k = this.keys, h = (...c) => c.some((q) => k.has(q)), b = (h('KeyW', 'ArrowUp') ? KEY.GO : 0) | (h('KeyS', 'ArrowDown') ? KEY.BACK : 0) | (h('KeyA', 'ArrowLeft') ? KEY.LEFT : 0) | (h('KeyD', 'ArrowRight') ? KEY.RIGHT : 0) | (h('ShiftLeft', 'ShiftRight') ? KEY.FAST : 0) | (h('KeyF') || this.trigger ? KEY.FIRE : 0) | (h('Space') ? KEY.STOP : 0);
    this.sentT = (this.sentT || 0) - dt;
    if (b === this.sent && this.sentT > 0) return;
    this.sent = b;
    this.sentT = 0.5;
    this.g.conn.action(ACT.PATROL, ORDER.STEER, b, 0, 0, 0);
  }
  byMe(id) {
    const p = this.view?.people.list.get(this.mine?.p), q = this.view?.people.list.get(id);
    return id === this.mine?.p || (!!p?.on && !!q?.on && Math.hypot(p.x - q.x, p.z - q.z) < 26);
  }
  // somebody on their feet under the pointer: one of the server's, or of the pavement's
  personAt(px, py, r = 24) {
    if (!this.above || this.h > 130) return null;
    let best = null, bd = r;
    const at = (x, z, o) => {
      const q = this.put(x, this.g.world.arena.level + 1, z), d = q ? Math.hypot(q[0] - px, q[1] - py) : 1e9;
      if (d < bd) (bd = d), (best = o);
    };
    for (const p of this.view.people.list.values()) if (p.on && !p.car && p.unit < 0 && p.kind !== WHO.MEDIC && !p.held) at(p.x, p.z, p);
    for (const w of this.view.walkers.l) if (w.body) at(w.x, w.z, { walker: w, x: w.x, z: w.z });
    return best;
  }
  // the cells' camera, on or off, or at one door
  peek(on = !this.jail, cell = -1) {
    if (on && this.cam) this.watch(-1);
    this.jail = on;
    this.cell = on ? cell : -1;
    this.car = 0;
    this.hud.jailKey = '';
    if (on && this.hud.tabOn !== 'jail') this.hud.tab('jail');
  }
  nearest(q) {
    const l = (this.state?.units || []).filter((u) => u.hp > 0 && !u.b).map((u) => [u.k, this.unitCar(u.k)]).filter((u) => u[1]).sort((a, b) => Math.hypot(a[1].x - q.x, a[1].z - q.z) - Math.hypot(b[1].x - q.x, b[1].z - q.z));
    return l.length ? 1 << l[0][0] : 0;
  }
  stopCar(c) {
    this.send(ORDER.STOP, this.picked || this.nearest(c), c.id);
    this.pings.push({ car: c.id, t: this.g.time, hot: 1 });
  }
  // what is there on the screen: { unit } | { car } | { call } | { at }
  what(px, py) {
    const w = this.personAt(px, py), c = this.carAt(px, py), k = this.callAt(px, py);
    if (w && !k && !(c && this.put(c.x, c.y + 0.7, c.z) && Math.hypot(this.put(c.x, c.y + 0.7, c.z)[0] - px, this.put(c.x, c.y + 0.7, c.z)[1] - py) < 12)) return { person: w };
    return k ? { call: k } : c ? (c.unit >= 0 ? { unit: c.unit } : { car: c }) : { at: this.under(px, py) };
  }
  pick(mask, add = false) {
    this.picked = add ? this.picked ^ mask : mask;
    this.g.audio.playLocal('ui_click', { volume: 0.35 });
  }
  unitCar(k) {
    return this.byId.get(this.state?.units[k]?.c) || null;
  }
  center(k) {
    const c = this.unitCar(k);
    if (c) this.goTo(c.x, c.z), (this.follow = k + 1);
  }
  goTo(x, z) {
    (this.x = x), (this.z = z), (this.follow = 0);
    if (Math.hypot((this.eye?.x ?? x) - x, (this.eye?.z ?? z) - z) > 260) this.eye = null;
  }
  // through unit k's body cam; -1: back up
  watch(k) {
    if (k < 0) {
      const c = this.cam && this.unitCar(this.cam - 1);
      if (c) this.goTo(c.x, c.z), (this.eye = null), (this.h = Math.min(this.h, 60));
      this.cam = 0;
      this.voices?.hush();
      return;
    }
    if (!this.state?.units[k]) return;
    this.jail = false;
    this.disarm();
    if (this.cam !== k + 1) this.voices?.hush();
    this.cam = k + 1;
    this.picked = 1 << k;
    this.body = null;
    this.keys.clear();
    this.voices?.click(0.5);
  }
  // the next unit that has something going on (or any)
  next(d = 1) {
    const U = this.state?.units || [], from = this.cam ? this.cam - 1 : (Math.log2(this.picked & -this.picked) | 0) - d;
    for (const busy of [1, 0]) for (let n = 1; n <= U.length; n++) {
      const k = (from + d * n + U.length * 9) % U.length;
      if (!busy || U[k].sc) return this.watch(k);
    }
  }
  key(code) {
    if (this.mine) {
      const d = /^Digit([1-5])$/.exec(code)?.[1] || (code === 'KeyE' ? 'E' : ''), what = d && doesKey(d, !!this.mine.c);
      if (d && what !== undefined) return this.act(what), true;
      if (code === 'KeyH') return this.act(this.mine.c ? ACTS.HORN : ACTS.SHOUT), true;
      if (/^(Key[WASDF]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space)$/.test(code)) return this.keys.add(code), true;
      if (code !== 'KeyP' && code !== 'KeyN') return false;
    }
    const digit = /^(?:Digit|Numpad)([1-6])$/.exec(code);
    if (digit) {
      const k = digit[1] - 1, bit = 1 << k;
      if (this.cam) this.watch(k);
      else {
        if (this.picked === bit) this.center(k);
        this.pick(bit, this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
      }
      return true;
    }
    if (code === 'Space' || code === 'KeyV') {
      if (this.cam) this.watch(-1);
      else {
        const l = [0, 1, 2, 3, 4, 5].filter((k) => this.picked & (1 << k)), U = this.state?.units || [];
        this.watch(l.find((k) => U[k]?.sc) ?? l[0] ?? 0);
      }
      return true;
    }
    const tab = { F1: 'dispatch', F2: 'direct', F3: 'city', F4: 'jail' }[code];
    if (tab) return this.hud.tab(tab), true;
    if (code === 'KeyJ') return this.peek(), true;
    if (code === 'KeyP') return this.dial(DIAL.PACE, this.state?.dials[DIAL.PACE] ? ((this.wasPace = this.state.dials[DIAL.PACE]), 0) : this.wasPace || 2), true;
    if (code === 'KeyN') return this.hud.note(this.voices?.toggle() ? 'Voices on' : 'Voices off'), true;
    const what = { KeyF: ORDER.FREE, KeyB: ORDER.BACKUP, KeyG: ORDER.AUTO }[code];
    if (what !== undefined) return this.send(what), true;
    if (code === 'KeyC' && this.car) return this.send(ORDER.CHECK, 0, this.car), true;
    if (code === 'KeyT' && this.car) return this.byId.get(this.car) && this.stopCar(this.byId.get(this.car)), true;
    if (this.cam) return code === 'KeyE' || code === 'KeyQ' ? (this.next(code === 'KeyE' ? 1 : -1), true) : false;
    if (code === 'KeyA' && this.keys.has('ShiftLeft')) return this.pick(63), true;
    if (/^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(code)) return this.keys.add(code), true;
    return false;
  }
  wheel(d) {
    if (this.mine) return void (this.zoom = Math.max(0.55, Math.min(2.4, (this.zoom || 1) * (d > 0 ? 1.12 : 0.89))));
    if (!this.cam) this.h = Math.max(NEAR, Math.min(FAR, this.h * (d > 0 ? 1.13 : 0.885)));
  }
  // where on the ground the pointer is
  under(px, py) {
    const cam = this.g.camera, y = this.g.world.arena.level;
    _v.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(cam);
    _d.copy(_v).sub(cam.position).normalize();
    const t = Math.min(1500, (y - cam.position.y) / Math.min(-0.03, _d.y));
    return { x: Math.max(-500, Math.min(500, cam.position.x + _d.x * t)), z: Math.max(-500, Math.min(500, cam.position.z + _d.z * t)) };
  }
  carAt(px, py, r = 26) {
    let best = null, bd = r;
    for (const c of this.cars) {
      if (!c.on) continue;
      const q = this.put(c.x, c.y + 0.7, c.z);
      if (!q) continue;
      const d = Math.hypot(q[0] - px, q[1] - py);
      if (d < bd) (bd = d), (best = c);
    }
    return best;
  }
  callAt(px, py) {
    return this.state?.calls.find((k) => {
      const q = this.put(k.x, this.g.world.arena.level + 7, k.z);
      return q && Math.hypot(q[0] - px, q[1] - py) < 26;
    });
  }
  click(px, py, add, twice) {
    if (this.cam || this.jail || this.mine) return;
    const a = this.arm, c = this.carAt(px, py, a ? 34 : 26);
    if (a) {
      if (a.where === 'street') return this.deed(this.under(px, py), 0);
      if (c && (c.unit >= 0) === (a.where === 'unit')) return this.deed(null, c.unit >= 0 ? c.unit : c.id);
      return this.hud.note(a.where === 'unit' ? 'Click a police car' : 'Click a car');
    }
    if (c && c.unit >= 0) {
      if (twice) return this.watch(c.unit);
      return this.pick(1 << c.unit, add);
    }
    const k = this.callAt(px, py);
    if (k) return this.send(ORDER.CALL, this.picked || this.nearest(k), k.id);
    this.car = c ? c.id : 0;
    if (c) this.g.audio.playLocal('ui_click', { volume: 0.35 });
  }
  order(px, py) {
    if (!this.picked) return;
    const k = this.callAt(px, py), c = !k && this.carAt(px, py);
    if (k) return this.send(ORDER.CALL, this.picked, k.id);
    if (c && c.unit < 0) return (this.car = c.id), this.send(ORDER.STOP, this.picked, c.id), this.pings.push({ car: c.id, t: this.g.time, hot: 1 });
    if (this.cam) return;
    this.sendTo(this.under(px, py));
  }
  sendTo(at) {
    const l = nearestLane(roadNet(), at.x, at.z);
    if (!l || l.d > 60) return;
    this.send(ORDER.GO, this.picked, 0, at);
    this.pings.push({ ...at, t: this.g.time });
  }
  put(x, y, z) {
    _v.set(x, y, z).project(this.g.camera);
    return _v.z < 1 && Math.abs(_v.x) < 1.15 && Math.abs(_v.y) < 1.15 ? [((_v.x + 1) / 2) * innerWidth, ((1 - _v.y) / 2) * innerHeight] : null;
  }

  // ---------------------------------------------------------------- each frame: where everybody is by now
  update(dt) {
    const g = this.g;
    if (!this.on) {
      if (this.up && (!g.match?.patrol || g.state !== 'playing')) this.reset();
      return;
    }
    if (!this.view) {
      const streets = new Streets(g.scene, g.world);
      // (an officer's torch, at night: always there, so that nothing is built anew for it, and dark when nobody holds it)
      const torch = new THREE.SpotLight(0xfff0d8, 0, 38, 0.52, 0.85, 1);
      g.scene.add(torch, torch.target);
      this.view = {
        streets, cars: new Cars(g.scene, streets.poolTex), people: new People(g.scene, g), walkers: new Walkers(g.scene, g.world), cells: new Cells(g.scene), torch,
        dispose() {
          this.streets.dispose(), this.cars.dispose(), this.people.dispose(), this.walkers.dispose(), this.cells.dispose(), g.scene.remove(torch, torch.target);
        },
      };
      for (const p of this.folk) this.view.people.add(p);
      this.voices = new Voices(g.audio);
      warm(['officer_m', 'officer_m2', 'officer_f']);
    }
    if (!this.up) {
      this.up = true;
      (this.hud ||= new PatrolHud(g.ui.hud.root, this)).show(true);
      g.pointerForPanel(true, false);
      this.eye = null;
    }
    // the clock of what is drawn, a little behind the last that came
    const L = this.snaps, pace = this.state?.pace ?? 1, end = L[L.length - 1].t - BEHIND * pace;
    this.clock = Math.abs(end - this.clock) > 0.6 * Math.max(1, pace) ? end : this.clock + dt * pace + (end - this.clock) * Math.min(1, dt * 2);
    let i = 1;
    while (i < L.length - 1 && L[i].t < this.clock) i++;
    const a = L[i - 1], b = L[i], k = Math.max(0, Math.min(1.25, (this.clock - a.t) / Math.max(0.01, b.t - a.t))), Y = g.world.arena.level;
    const list = [];
    for (const [id, q] of b.cars) {
      const p = a.cars.get(id) || q, w = this.who.get(id);
      if (!w) continue;
      const c = this.byId.get(id) || { id };
      const jump = Math.hypot(q.x - p.x, q.z - p.z) > 14;
      c.x = jump ? q.x : p.x + (q.x - p.x) * k;
      c.z = jump ? q.z : p.z + (q.z - p.z) * k;
      c.y = Y + (jump ? q.y : p.y + (q.y - p.y) * k);
      c.yaw = turn(p.yaw, q.yaw, Math.min(1, k));
      const run = Math.hypot(q.x - p.x, q.z - p.z);
      c.pitch = (c.pitch || 0) + ((run > 0.15 ? Math.atan2(q.y - p.y, run) : c.pitch || 0) - (c.pitch || 0)) * Math.min(1, dt * 6);
      [c.type, c.tint, c.plate, c.unit] = w;
      (c.v = q.v), (c.brake = !!(q.f & 1)), (c.lit = !!(q.f & 2)), (c.siren = !!(q.f & 4)), (c.bent = !!(q.f & 8)), (c.hunted = !!(q.f & 16)), (c.stopped = !!(q.f & 64));
      c.on = true;
      this.byId.set(id, c);
      list.push(c);
    }
    for (const [id, c] of this.byId) if (!b.cars.has(id)) (c.on = false), this.byId.delete(id);
    this.cars = list;
    // the people
    const P = this.view.people.list, U = this.state?.units || [];
    for (const [id, p] of P) {
      const q = b.people.get(id), o = a.people.get(id) || q;
      p.on = !!q;
      if (!q) {
        if ((p.gone = (p.gone || 0) + dt) > 4) this.view.people.drop(id);
        continue;
      }
      p.gone = 0;
      p.x = o.x + (q.x - o.x) * k;
      p.z = o.z + (q.z - o.z) * k;
      p.yaw = turn(o.yaw, q.yaw, Math.min(1, k));
      const c = q.car ? this.byId.get(q.car) : null;
      p.car = q.car;
      p.seat = q.seat;
      p.seen = c && (c.stopped || c.v < 1 || p.unit >= 0) && [CAR.SEDAN, CAR.TAXI, CAR.POLICE, CAR.SUV, CAR.PICKUP, CAR.COUPE].includes(c.type);
      p.parked = !!c?.stopped;
      p.seatY = c?.type === CAR.POLICE && (c.unit === 2 || c.unit === 3) ? 0.78 : c?.type === CAR.SUV ? 0.66 : c?.type === CAR.PICKUP ? 0.7 : c?.type === CAR.COUPE ? 0.4 : 0.5;
      (p.pose = q.pose), (p.gun = q.gun), (p.talking = q.talking && pace > 0);
      (p.held = q.held), (p.hurt = q.hurt), (p.giving = q.giving), (p.taking = q.taking), (p.drunk = q.drunk), (p.steady = q.steady), (p.touch = q.touch);
      (p.aimAt = q.gun), (p.aim = [Math.atan2(Math.sin(q.at - p.yaw), Math.cos(q.at - p.yaw)), 0]);
      p.y = c ? c.y : Y + q.y + this.kerb(p.x, p.z, q.y);
      p.asked = p.kind === WHO.DRIVER && p.parked && [...P.values()].some((w) => w.on && w.kind === WHO.OFFICER && !w.car && Math.hypot(w.x - p.x, w.z - p.z) < 2.4);
      if (p.kind === WHO.OFFICER) (p.tense = /edge|Shaken/.test(U[p.unit]?.m || '')), (p.window = p.pose === POSE.STAND && list.some((w) => w.unit < 0 && w.stopped && Math.hypot(w.x - p.x, w.z - p.z) < 1.9));
    }
    this.steer(dt);
    if (this.mine && !this.taken) (this.taken = 1), (this.keys.clear());
    if (!this.mine) this.taken = 0;
    this.fly(dt);
    const s = list.filter((c) => c.siren || (c.lit && c.v > 6)).map((c) => ({ d: Math.hypot(c.x - g.camera.position.x, c.y - g.camera.position.y, c.z - g.camera.position.z) })).sort((m, n) => m.d - n.d);
    this.voices.sirens(s, dt);
  }
  // m up onto the pavement at (x, z)
  kerb(x, z, y) {
    if (y > 1) return 0;
    for (const b of this.g.world.patrol.blocks) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return KERB;
    return 0;
  }
  // the camera of whoever looks from above
  fly(dt) {
    if (this.cam) return;
    const K = this.keys, sp = this.h * 1.0 * dt * (K.has('ShiftLeft') ? 1.8 : 1);
    const f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) + (this.edge?.[1] || 0);
    const r = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) + (this.edge?.[0] || 0);
    this.yaw += ((K.has('KeyQ') ? 1 : 0) - (K.has('KeyE') ? 1 : 0)) * dt * 1.6;
    if (f || r) this.follow = 0;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), u = this.follow && this.unitCar(this.follow - 1);
    if (u) (this.x = u.x), (this.z = u.z);
    this.x = Math.max(-470, Math.min(470, this.x + (-s * f + c * r) * sp));
    this.z = Math.max(-470, Math.min(470, this.z + (-c * f - s * r) * sp));
  }
  // where it is all seen from: over the city, or out of a chest
  see(cam, dt) {
    if (!this.on || !this.view) return false;
    const g = this.g, Y = g.world.arena.level;
    let fov = 58, near = 0.05;
    // (somebody just taken over may not have come from the server yet)
    const mine = !!this.mine && (this.byId.has(this.mine.c) || !!this.view.people.list.get(this.mine.p)?.on);
    if (!this.cam && !this.jail && !mine) {
      const e = 1 - Math.exp(-dt * 9), o = (this.eye ||= { x: this.x, z: this.z, h: this.h });
      (o.x += (this.x - o.x) * e), (o.z += (this.z - o.z) * e), (o.h += (this.h - o.h) * e);
      const u = (o.h - NEAR) / (FAR - NEAR);
      let tilt = TILT[0] + (TILT[1] - TILT[0]) * Math.sqrt(Math.max(0, u));
      // (a house in the way: it is looked at more from above, till it is clear)
      for (let k = 0; k < 7 && tilt < 1.5; k++) {
        const c = Math.cos(tilt), s = Math.sin(tilt);
        raycastWorld(g.world, o.x, Y + 1.5, o.z, Math.sin(this.yaw) * c, s, Math.cos(this.yaw) * c, o.h / s, _hit);
        if (_hit.t < 0 || _hit.terrain) break;
        tilt = Math.min(1.5, tilt + 0.12);
      }
      tilt = o.tilt = (o.tilt ?? tilt) + (tilt - (o.tilt ?? tilt)) * Math.min(1, dt * 4);
      const back = o.h / Math.tan(tilt);
      cam.position.set(o.x + Math.sin(this.yaw) * back, Y + o.h, o.z + Math.cos(this.yaw) * back);
      cam.rotation.set(-tilt, this.yaw, 0);
      near = Math.max(0.05, o.h * 0.06);
      this.body = null;
    } else if (mine) {
      const c = this.byId.get(this.mine.c), p = c || this.view.people.list.get(this.mine.p), e = (this.chase ||= { yaw: p.yaw, x: p.x, y: p.y, z: p.z, d: 0 }), zoom = this.zoom || 1, far = (c ? 7.4 : 3.9) * zoom, up = (c ? 2.6 : 1.9) * (0.6 + 0.4 * zoom);
      e.yaw = turn(e.yaw, p.yaw, 1 - Math.exp(-dt * (c ? 3.4 : 6)));
      const k = 1 - Math.exp(-dt * 16);
      (e.x += (p.x - e.x) * k), (e.y += (p.y - e.y) * k), (e.z += (p.z - e.z) * k);
      if (Math.hypot(e.x - p.x, e.z - p.z) > 12) (e.x = p.x), (e.y = p.y), (e.z = p.z);
      // (not through a wall)
      const bx = Math.sin(e.yaw), bz = Math.cos(e.yaw), side = c ? 0 : 0.42;
      raycastWorld(g.world, e.x, e.y + 1.6, e.z, bx, 0.12, bz, far + 0.4, _hit);
      const room = _hit.t > 0 && !_hit.terrain ? Math.max(0.7, _hit.t - 0.35) : far;
      e.d += (Math.min(far, room) - e.d) * (room < e.d ? 1 : Math.min(1, dt * 3));
      cam.position.set(e.x + bx * e.d + bz * side, e.y + up, e.z + bz * e.d - bx * side);
      cam.rotation.set(c ? -0.17 : -0.2, e.yaw, 0, 'YXZ');
      fov = 64 + (c ? Math.min(14, (c.v || 0) * 0.45) : 0);
      near = 0.06;
      this.body = null;
      Object.assign(this, { x: p.x, z: p.z, eye: null, h: Math.min(this.h, 45) });
    } else if (this.jail) {
      fov = this.view.cells.see(cam, g.time, this.cell);
      near = 0.05;
      this.body = null;
    } else {
      const u = this.state?.units[this.cam - 1], p = this.view.people.list.get(u?.p), c = this.byId.get(p?.car || (p?.on ? 0 : u?.c));
      const t = g.time;
      const B = p?.body, there = p?.on && B?.ready && B.gp && B.object.visible;
      if (p?.on && (there || !p.car)) {
        // out of their own head: where it is, and where it looks, a little steadier than a neck is
        const down = p.pose === POSE.DOWN, e = (this.body ||= { yaw: p.yaw, x: 0, y: 1.62, z: 0, at: p.id, new: 1 }), q = dt * (this.state?.pace ?? 1);
        if (there) B.at('Head', _v).applyAxisAngle(_d.set(0, 1, 0), p.yaw);
        else _v.set(0, 1.6, 0);
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), k = e.new ? 1 : Math.min(1, dt * 14), hx = _v.x + fx * 0.085, hy = _v.y + (B?.lift || 0) + 0.085, hz = _v.z + fz * 0.085;
        (e.x += (hx - e.x) * k), (e.y += (hy - e.y) * k), (e.z += (hz - e.z) * k), (e.new = 0);
        const look = there ? B.look : [0, 0], aim = p.gun && there ? B.aimY * (B.aimK || 0) : 0;
        e.yaw = turn(e.yaw, p.yaw + (p.gun ? aim : look[0] * 0.7), Math.min(1, dt * (p.gun ? 11 : 7)));
        this.shake = Math.max(0, (this.shake || 0) - q * 2.4);
        const sh = (this.shake || 0) * 0.035 + (p.tense ? 0.002 : 0), nz = (n) => Math.sin(t * 31 * n) * sh, st = (this.stride = (this.stride || 0) + q * (2.2 + (p.v || 0) * 1.9));
        cam.position.set((p.car && c ? B.object.position.x : p.x) + e.x, (p.car && c ? B.object.position.y : p.y) + e.y, (p.car && c ? B.object.position.z : p.z) + e.z);
        const pitch = down ? 0.9 : p.car ? -0.1 : (p.window ? -0.16 : -0.04) + (p.pose === POSE.WRITE ? -0.42 : 0) + (p.gun ? 0.01 : 0);
        e.pitch = (e.pitch ?? pitch) + (pitch - (e.pitch ?? pitch)) * Math.min(1, dt * 5);
        cam.rotation.set(e.pitch + nz(1) + 0.006 * Math.min(1, p.v || 0) * Math.cos(st * 2), e.yaw + nz(1.3), (down ? 0.7 : 0) + 0.006 * Math.min(1, p.v || 0) * Math.sin(st), 'YXZ');
        // (that one's roof hangs into the picture: past it)
        near = p.car && c?.unit > 3 ? 0.85 : 0.04;
        fov = 74;
      } else if (c) {
        // (their body is not here yet: over the bonnet)
        const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), [ahead, up] = FIT[modelOf(c, CAR)]?.dash || [0.62, 1.2];
        cam.position.set(c.x + fx * ahead, c.y + up, c.z + fz * ahead);
        cam.rotation.set(-0.09 + (c.pitch || 0), c.yaw, 0, 'YXZ');
        fov = 74;
        this.body = null;
      } else return void this.watch(-1), this.see(cam, dt);
    }
    cam.rotation.order = 'YXZ';
    if (cam.fov !== fov || Math.abs(cam.near - near) > 0.02) (cam.fov = fov), (cam.near = near), cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.swoop(cam, dt);
    return true;
  }
  swoop(cam, dt) {
    const w = (this.was ||= { cam: this.cam, p: cam.position.clone(), q: cam.quaternion.clone(), f: null });
    if (w.cam !== this.cam) {
      w.f = !w.cam !== !this.cam && w.p.distanceTo(cam.position) < 480 ? { p: w.p.clone(), q: w.q.clone(), t: 0 } : null;
      w.cam = this.cam;
    }
    if (w.f) {
      const k = Math.min(1, (w.f.t += Math.min(dt, 0.05) / SWOOP)), e = k * k * (3 - 2 * k);
      cam.position.lerpVectors(w.f.p, cam.position, e);
      cam.quaternion.copy(w.f.q.clone().slerp(cam.quaternion, e));
      cam.updateMatrixWorld();
      if (k >= 1) w.f = null;
    }
    w.p.copy(cam.position);
    w.q.copy(cam.quaternion);
  }
  // how far into the night it is: 0 .. 1 (the light goes: game/surroundings.js), and how dark that is
  get night() {
    const h = this.state?.dials?.[DIAL.HOUR] ?? 2;
    if (h !== 2) return (this.nightNow = (this.nightNow ?? 0) + ([0, 0.42, 0, 0.8, 1][h] - (this.nightNow ?? 0)) * 0.03);
    return (this.nightNow = this.state ? Math.min(1, this.state.t / Math.max(1, this.state.t + this.state.left)) : 0);
  }
  get cycle() {
    return 0.3 + 0.27 * Math.pow(this.night, 0.8);
  }
  get dark() {
    const u = Math.max(0, Math.min(1, (this.cycle - 0.455) / 0.055));
    return u * u * (3 - 2 * u);
  }
  // once the camera is where it is
  draw(dt) {
    if (!this.on || !this.view) return;
    const cam = this.g.camera, eye = cam.position, quick = dt * (this.state?.pace ?? 1), V = this.view, own = this.cam ? this.state?.units[this.cam - 1]?.p : 0;
    V.streets.update(this.clock, this.dark, !this.cam, this.yaw, this.eye?.h || this.h);
    V.cars.draw(this.cars, eye, this.dark, this.g.time);
    this.beat = (this.beat || 0) + quick;
    V.people.update(quick, eye, own, this.beat);
    V.people.lie(this.state?.things);
    V.cells.update(Math.min(quick, dt), this.jail, this.state?.jail, this.beat);
    V.walkers.update(this.jail ? 0 : quick, eye, this.beat, this.snaps[this.snaps.length - 1].people.size ? this.g.time - (this.shotT ?? -99) < 9 : false);
    const w = own && V.people.list.get(own), out = w?.on && !w.car && w.pose !== POSE.DOWN;
    V.torch.intensity += ((out ? 13 * this.dark : 0) - V.torch.intensity) * Math.min(1, dt * 8);
    if (V.torch.intensity > 0.1) {
      cam.getWorldDirection(_d);
      V.torch.position.copy(cam.position).addScaledVector(_d, 0.1);
      V.torch.target.position.copy(cam.position).addScaledVector(_d, 10);
      V.torch.target.updateMatrixWorld();
    }
    this.pings = this.pings.filter((p) => this.g.time - p.t < 1.2);
    this.hud.draw(dt);
  }
}
