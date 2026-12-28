// Commander (shared/command.js), for whoever gives the orders: the battlefield from above, the squads as they stand and where they are bound, what their
// own eyes have seen of the others - and any soldier's own view for the asking. The pointer is free: a click picks a squad, a drag the squads
// in it, a right click sends them (twice: at a run). Nothing of the first-person game is up meanwhile.
import * as THREE from 'three';
import { ACT, PFLAG } from '../../shared/protocol.js';
import { DO } from '../../shared/command.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { CommandHud } from '../ui/commandhud.js';

const NEAR = 9, FAR = 170; // m up
const SWOOP = 0.7; // s
const TILT = [0.72, 1.02]; // rad down, near and far
const _v = new THREE.Vector3(), _d = new THREE.Vector3();

export function readCommand(r) {
  const c = { side: r.u8(), guns: r.u8(), squads: [], seen: new Set() };
  for (let n = r.u8(); n > 0; n--) {
    const b = r.u8(), q = { what: b & 127, auto: !!(b & 128), flag: r.u8(), x: r.i16() / 32, z: r.i16() / 32, fight: !!r.u8(), men: [] };
    for (let k = r.u8(); k > 0; k--) q.men.push(r.u16());
    c.squads.push(q);
  }
  for (let n = r.u8(); n > 0; n--) c.seen.add(r.u16());
  return c;
}

export class Commander {
  constructor(game) {
    this.g = game;
    this.reset();
    // (the pointer is free, and with it free the game's own keys are off: these are heard here)
    addEventListener('keydown', (e) => {
      const ui = game.ui;
      if (!this.on || ui.isTyping() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape') {
        if (ui.pauseOpen) return; // (it shuts itself: ui/pause.js)
        if (this.aim) this.aim = false;
        else if (this.big) this.big = false;
        else if (!game.killcam.live) return void setTimeout(() => ui.showPause(true)); // (once this press is over: the menu hears it too)
        else this.look(0);
        return e.preventDefault();
      }
      if (ui.pauseOpen) return;
      if (e.repeat ? this.keys.has(e.code) : this.key(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keyUp(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  reset() {
    this.now = null;
    this.up = false;
    this.x = 0;
    this.z = 12;
    this.h = 60;
    this.eye = null;
    this.big = false; // the battle map, over everything
    this.yaw = 0;
    this.picked = 1; // the squads the next order is for, a bit each
    this.aim = false; // the shells' target is being picked
    this.keys = new Set();
    this.last = { t: 0 };
    this.pings = [];
    this.faced = this.met = false;
    this.upT = 0;
    this.hud?.show(false);
  }
  tell(r) {
    const c = readCommand(r);
    if (!this.faced) {
      // (over one's own base, looking at the battle)
      const b = this.g.world?.front?.bases;
      if (!b) return;
      this.faced = true;
      const at = b[c.side].spawns[3], to = b[1 - c.side].spawns[3];
      this.yaw = Math.atan2(at.x - to.x, at.z - to.z);
      [this.x, this.z] = [at.x, at.z];
    }
    this.now = c;
    this.gunsAt = this.g.time + c.guns;
  }
  get on() {
    return !!this.g.match?.command && !!this.now && this.g.state === 'playing' && !!this.g.world?.front;
  }
  // over the field (and not in somebody's eyes)
  get above() {
    return this.on && !this.g.killcam.live && !this.g.match.over;
  }

  // ---------------------------------------------------------------- orders
  send(what, at = { x: 0, z: 0 }, mask = this.picked) {
    if (!mask && what !== DO.SHELLS) return;
    this.g.conn.action(ACT.COMMAND, what, mask, at.x, at.z);
    this.g.audio.playLocal('ui_click', { volume: 0.6 });
    if (what === DO.GO || what === DO.CHARGE || what === DO.SHELLS) this.pings.push({ ...at, t: this.g.time, hot: what !== DO.GO });
  }
  pick(mask, add = false) {
    this.picked = add ? this.picked ^ mask : mask;
    this.g.audio.playLocal('ui_click', { volume: 0.35 });
  }
  // where on the ground the pointer is
  // (sure: null where that is the sky)
  under(px, py, sure = false) {
    const cam = this.g.camera, w = this.g.world;
    _v.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(cam);
    _d.copy(_v).sub(cam.position).normalize();
    // (the lie of the land along the ray, in steps, and the last of them halved till it is near enough)
    const at = (t) => cam.position.y + _d.y * t - w.heightAt(cam.position.x + _d.x * t, cam.position.z + _d.z * t);
    let t = 4, step = 8;
    while (t < 1400 && at(t) > 0) t += step;
    if (sure && t >= 1400) return null;
    for (; step > 0.1; step /= 2) t += at(t) > 0 ? step / 2 : -step / 2;
    const [x0, z0, x1, z1] = w.front.area, x = Math.max(x0, Math.min(x1, cam.position.x + _d.x * t)), z = Math.max(z0, Math.min(z1, cam.position.z + _d.z * t));
    return { x, z };
  }
  // the squad whose man is nearest to the pointer, and the man
  manAt(px, py, r = 34) {
    let best = null, bd = r;
    for (const m of this.men || []) {
      const d = Math.hypot(m.sx - px, m.sy - py);
      if (d < bd) (bd = d), (best = m);
    }
    return best;
  }
  click(px, py, add, twice) {
    if (this.aim) {
      const at = this.under(px, py, true);
      return at && this.shell(at);
    }
    if (!this.above) return this.next(1);
    const m = this.manAt(px, py);
    if (!m) return add ? undefined : this.pick(0);
    if (twice) return this.look(m.id);
    this.pick(1 << m.k, add);
  }
  shell(at) {
    this.aim = false;
    this.send(DO.SHELLS, at, 0);
  }
  goTo(x, z) {
    [this.x, this.z] = [x, z];
    if (Math.hypot((this.eye?.x ?? x) - x, (this.eye?.z ?? z) - z) > 220) this.eye = null; // (a long way: there at once)
  }
  box(x0, y0, x1, y1, add) {
    if (!this.above) return;
    let mask = 0;
    for (const m of this.men || []) if (m.sx > x0 && m.sx < x1 && m.sy > y0 && m.sy < y1) mask |= 1 << m.k;
    if (mask || !add) this.pick(add ? this.picked | mask : mask);
  }
  // at: a spot on the ground (the battle map's), if it is no matter of the screen's
  order(px, py, at = this.under(px, py, true)) {
    if (this.aim || !at) return void (this.aim = false);
    const t = performance.now(), twice = t - this.last.t < 340 && Math.hypot(px - this.last.px, py - this.last.py) < 12;
    this.last = { px, py, t };
    this.send(twice ? DO.CHARGE : DO.GO, at, this.above ? this.picked : this.mine);
  }
  // out of a soldier's eyes; 0: back up
  look(id) {
    const e = !id && this.g.entities.ents.get(this.g.killcam.live);
    if (e) (this.x = e.rx), (this.z = e.rz), (this.eye = null); // (back up over where they are)
    this.g.killcam.watch(id);
    if (!id) return;
    this.eyesOf = id;
    this.keys.clear();
  }
  // the next man of the squads picked (or of any)
  next(d = 1) {
    const l = this.now.squads.flatMap((q, k) => (!this.picked || this.picked & (1 << k) ? q.men : [])).filter((id) => this.alive(id)), i = l.indexOf(this.eyesOf);
    if (l.length) this.look(l[(i + d + l.length) % l.length]);
  }
  alive(id) {
    const e = this.g.entities.ents.get(id);
    return !!e?.samples && !(e.q[5] & PFLAG.DEAD);
  }
  // a key goes down. True: it was for here
  key(code) {
    if (!this.on || this.g.match.over) return false;
    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(code);
    if (digit) {
      const bit = 1 << (digit[1] - 1);
      if (this.picked === bit && this.above) this.center(digit[1] - 1); // (twice: the camera goes there)
      this.pick(bit, this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
      if (!this.above) this.next(1);
      return true;
    }
    if (code === 'Space' || code === 'KeyV') {
      this.above ? this.next(1) : this.look(0);
      return true;
    }
    const what = { KeyH: DO.HOLD, KeyB: DO.BACK, KeyG: DO.AUTO }[code];
    if (what !== undefined) return this.send(what, undefined, this.above ? this.picked : this.mine), true;
    if (!this.above && (code === 'KeyE' || code === 'KeyQ')) return this.next(code === 'KeyE' ? 1 : -1), true;
    if (code === 'KeyR') return (this.aim = !this.aim && this.guns <= 0), true;
    if (!this.above) return false;
    if (code === 'KeyM' || code === 'Tab') return (this.big = !this.big), true;
    if (code === 'Backquote' || code === 'KeyF') return this.pick(15), true;
    if (/^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(code)) return this.keys.add(code), true;
    return false;
  }
  keyUp(code) {
    this.keys.delete(code);
  }
  center(k) {
    const l = this.now.squads[k].men.map((id) => this.g.entities.ents.get(id)).filter((e) => e && !(e.q[5] & PFLAG.DEAD));
    if (l.length) {
      // (where most of them are: the middlemost)
      const mx = l.reduce((n, e) => n + e.rx, 0) / l.length, mz = l.reduce((n, e) => n + e.rz, 0) / l.length;
      const e = l.reduce((a, q) => (Math.hypot(q.rx - mx, q.rz - mz) < Math.hypot(a.rx - mx, a.rz - mz) ? q : a));
      this.goTo(e.rx, e.rz);
    }
  }
  get guns() {
    return Math.max(0, Math.ceil((this.gunsAt || 0) - this.g.time));
  }
  wheel(d) {
    this.h = Math.max(NEAR, Math.min(FAR, this.h * (d > 0 ? 1.12 : 0.89)));
  }

  // ---------------------------------------------------------------- each frame
  // before the camera is used
  update(dt) {
    const g = this.g;
    if (!this.on) {
      if (this.up) this.shut();
      return;
    }
    if (!this.up) {
      this.up = true;
      (this.hud ||= new CommandHud(g.ui.hud.root, this)).show(true);
      g.pointerForPanel(true, false);
    }
    const kc = g.killcam;
    if (kc.live && !this.alive(kc.live)) {
      // (they are down: somebody else of theirs, or back up)
      const l = this.now.squads.find((q) => q.men.includes(kc.live))?.men.filter((id) => this.alive(id)) || [];
      this.look(l[0] || 0);
    }
    this.upT = (this.upT || 0) + dt;
    if (!this.met && this.upT > 0.8 && this.now.squads[0]?.men.some((id) => this.alive(id))) (this.met = true), this.center(0), (this.eye = null);
    if (!this.above) return;
    const K = this.keys, sp = this.h * 1.05 * dt * (K.has('ShiftLeft') ? 1.8 : 1);
    const f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) + (this.edge?.[1] || 0);
    const r = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) + (this.edge?.[0] || 0);
    this.yaw += ((K.has('KeyQ') ? 1 : 0) - (K.has('KeyE') ? 1 : 0)) * dt * 1.6;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), [x0, z0, x1, z1] = g.world.front.area;
    this.x = Math.max(x0, Math.min(x1, this.x + (-s * f + c * r) * sp));
    this.z = Math.max(z0, Math.min(z1, this.z + (-c * f - s * r) * sp));
  }
  shut() {
    this.up = this.aim = false;
    this.keys.clear();
    this.hud?.show(false);
    this.now = null;
    this.upT = 0;
    this.faced = this.met = false;
  }
  // the camera, over the field. True: it is ours
  see(cam, dt) {
    if (!this.above) return false;
    const e = 1 - Math.exp(-dt * 9), o = (this.eye ||= { x: this.x, z: this.z, h: this.h });
    o.x += (this.x - o.x) * e;
    o.z += (this.z - o.z) * e;
    o.h += (this.h - o.h) * e;
    const w = this.g.world, u = (o.h - NEAR) / (FAR - NEAR), tilt = TILT[0] + (TILT[1] - TILT[0]) * Math.sqrt(Math.max(0, u)), back = o.h / Math.tan(tilt);
    // (over the ground it looks at, eased; and never into a hill behind)
    const y = w.heightAt(o.x, o.z);
    o.y = o.y === undefined ? y : o.y + (y - o.y) * Math.min(1, dt * 4);
    const x = o.x + Math.sin(this.yaw) * back, z = o.z + Math.cos(this.yaw) * back;
    cam.position.set(x, Math.max(o.y + o.h, w.heightAt(x, z) + 6), z);
    cam.rotation.set(-tilt, this.yaw, 0);
    cam.updateMatrixWorld();
    return true;
  }
  // from over the field down into somebody's eyes, and out of them again: one move of the camera, not a cut
  swoop(cam, dt) {
    if (!this.on) return void (this.was = null);
    const w = (this.was ||= { above: this.above, p: cam.position.clone(), q: cam.quaternion.clone(), f: null });
    if (w.above !== this.above) {
      w.above = this.above;
      w.f = w.p.distanceTo(cam.position) < 420 ? { p: w.p.clone(), q: w.q.clone(), t: 0 } : null;
    }
    if (w.f) {
      const k = Math.min(1, (w.f.t += Math.min(dt, 0.05) / SWOOP)), e = k * k * (3 - 2 * k);
      cam.position.lerpVectors(w.f.p, cam.position, e);
      cam.quaternion.copy(w.f.q.clone().slerp(cam.quaternion, e));
      cam.updateMatrixWorld();
      this.g.vm.group.visible = k >= 1 && !this.above; // (no gun hangs over the field on the way)
      if (k >= 1) w.f = null;
    }
    w.p.copy(cam.position);
    w.q.copy(cam.quaternion);
  }
  // the squad whose eyes these are, a bit
  get mine() {
    const k = this.now.squads.findIndex((q) => q.men.includes(this.g.killcam.live));
    return k < 0 ? this.picked : 1 << k;
  }
  // after everybody has been drawn where they are: nobody of theirs that ours do not see; and what is painted over it all
  draw(dt) {
    if (!this.on || !this.up) return;
    const g = this.g, C = this.now, above = this.above;
    if (above) for (const [id, t] of g.match.teams) {
      const e = t.team !== C.side && g.entities.ents.get(id);
      if (e?.view && !(e.q[5] & PFLAG.DEAD)) e.view.object.visible = C.seen.has(id);
    }
    this.men = [];
    const foes = [], down = [];
    const put = (this.put = (x, y, z) => {
      _v.set(x, y, z).project(g.camera);
      return _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 ? [((_v.x + 1) / 2) * innerWidth, ((1 - _v.y) / 2) * innerHeight] : null;
    });
    if (above) {
      C.squads.forEach((q, k) => {
        for (const id of q.men) {
          const e = g.entities.ents.get(id);
          if (!e) continue;
          const at = put(e.rx, e.ry + 1.1, e.rz);
          if (e.q[5] & PFLAG.DEAD) {
            if (at) down.push(at);
            continue;
          }
          if (at) this.men.push({ id, k, sx: at[0], sy: at[1], yaw: e.ryaw, hp: e.q[7] / 255, x: e.rx, z: e.rz });
        }
      });
      for (const id of C.seen) {
        const e = g.entities.ents.get(id), at = e && !(e.q[5] & PFLAG.DEAD) && put(e.rx, e.ry + 1.1, e.rz);
        if (at) foes.push({ sx: at[0], sy: at[1] });
      }
    }
    this.pings = this.pings.filter((p) => g.time - p.t < 1.2);
    this.hud.draw(dt, { C, above, foes, down, foeColor: TEAMS[1 - C.side].color, own: TEAMS[C.side].color });
  }
}
