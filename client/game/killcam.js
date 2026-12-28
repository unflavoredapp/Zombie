// The kill cam of a match: once we are down, the last seconds before it over again, out of the eyes of whoever did it, with their gun in
// hand. Nothing of it comes from the server. Where everybody was is in the entities' own samples (kept longer for people in a match:
// entities/samples.js KEEP), what they looked like then in e.past, where we were in this.me; the shots, the hits and the wounds are kept
// as they come (note) and played again. While it runs Game.renderTick is a moment of the past, and the world is drawn at it.
import * as THREE from 'three';
import { SERVER_TICK_RATE, EYE_HEIGHT, EYE_HEIGHT_CROUCH, EYE_HEIGHT_PRONE } from '../../shared/constants.js';
import { PFLAG, PSTAT } from '../../shared/protocol.js';
import { currentWeapon } from '../../shared/playersim.js';
import { createSurvivor } from '../render/models/characters.js';
import { ACT } from '../../shared/protocol.js';
import { AT, HOLD_MAX } from '../../shared/comeback.js';
import { Samples, KEEP } from './entities/samples.js';

const FALL = 0.85; // s we see ourselves go down first
const LEAD = 2.9; // s of what led up to it...
const TAIL = 0.45; // ...and on past it
const KEPT = (HOLD_MAX + LEAD) * SERVER_TICK_RATE; // (as long as it may be asked for again)
const LINGER = 2; // s it stands on its last picture, for whoever wants it again ([R])
const SHORT = 1.35; // s of lead where one is back on one's feet in three (the small maps)
const _v = new THREE.Vector3();
const _at = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
const _me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

export class KillCam {
  constructor(game) {
    this.g = game;
    this.reset();
  }
  reset() {
    this.stop();
    this.me = new Samples(KEEP);
    this.how = []; // [tick, crouch, weapon] of ours
    this.log = []; // [tick, what, args]
    this.wait = null;
    this.last = null; // what was shown last: [R] shows it again
  }
  // the handlers' events as they come (game/events.js). True: a replay is on, and this one is not for now
  note(what, args) {
    const g = this.g;
    if (!g.match) return false;
    this.log.push([g.latestTick, what, args]);
    while (this.log.length && this.log[0][0] < g.latestTick - KEPT) this.log.shift();
    return this.replaying;
  }
  // (on, and what is seen is of the past)
  get replaying() {
    return this.on && !this.live;
  }
  // Out until the next round (game/bomb.js): the eyes of a teammate who is still up, as it happens. 0: nobody's
  watch(id) {
    if (id === (this.live || 0) || (id && this.replaying)) return;
    if (!id) return void (this.live && this.stop());
    const g = this.g;
    if (!this.on) this.home = { p: g.camera.position.clone(), r: g.camera.rotation.clone() };
    this.live = this.killer = id;
    this.eye = this.ly = this.lp = undefined;
    this.on = true;
    this.at = g.renderTick;
    g.vmItem = undefined;
  }
  // once a frame while we are up: where we are and how
  record() {
    const g = this.g;
    if (!g.match || !g.self.alive || this.on) return;
    const t = Math.floor(g.renderTick * 2) / 2; // (on the clock the others are drawn by: so we are where we saw them from)
    if (t <= (this.lastT ?? -1)) return;
    this.lastT = t;
    const s = g.prediction.state;
    this.me.push(t, g.renderPos.x, g.renderPos.y, g.renderPos.z, g.input.yaw, g.input.pitch);
    this.how.push([t, s.crouch, currentWeapon(s)]);
    if (this.how.length > KEEP) this.how.shift();
  }
  // we are dead, by this one (0: by nobody)
  died(killer) {
    const g = this.g;
    this.stop();
    this.last = null;
    this.wait = null;
    if (!g.match || g.match.over || !killer || killer === g.myId || g.settings.killCam === false) return;
    if (!g.entities.ents.get(killer)?.samples || this.me.n < 8) return;
    this.wait = { killer, tick: g.renderTick, t: g.time + FALL };
    this.last = { killer, tick: g.renderTick, t: 0, till: g.time + HOLD_MAX - LEAD - TAIL };
  }
  // is there something to see again?
  get more() {
    const g = this.g;
    return !!this.last && !g.self.alive && !!g.match && !g.match.over && g.time < this.last.till && !!g.entities.ents.get(this.last.killer);
  }
  // [R]: from the beginning, and nobody puts us back on our feet meanwhile
  replay() {
    if (!this.more || (this.wait && !this.on)) return;
    this.stop(true);
    this.start(this.last);
  }
  // how far through it is (ui/match.js _tape), and where we stood in the picture
  get tape() {
    if (!this.replaying) return null;
    const from = this.from ?? this.at;
    let you = null;
    if (this.body) {
      _v.copy(this.body.object.position);
      _v.y += this.at >= this.fell ? 0.9 : 2.05;
      _v.project(this.g.camera);
      if (_v.z < 1 && Math.abs(_v.x) < 0.97 && Math.abs(_v.y) < 0.95) you = [(_v.x + 1) / 2, (1 - _v.y) / 2];
    }
    return { left: (this.end - this.at) / SERVER_TICK_RATE, done: Math.min(1, (this.at - from) / Math.max(1, this.end - from)), you, still: this.at >= this.end };
  }
  get tick() {
    return this.at;
  }
  // once a frame, before the clock's tick is used. Moves the replay on; Game.renderTick is its moment while it is on
  update(dt) {
    const g = this.g;
    if (this.live && g.inventory.spectate === this.live) return void (this.at = g.renderTick); // (an admin's: up, and looking on)
    if (g.self.alive || !g.match || g.match.over) {
      if (this.wait && g.self.alive && g.time < this.wait.t) return; // (told who did it before that we are dead)
      this.wait = null;
      return this.stop();
    }
    if (this.live) return void (this.at = g.renderTick);
    const w = this.wait;
    if (w && !this.on && g.time >= w.t) this.start(w);
    if (!this.on) return;
    this.at += dt * SERVER_TICK_RATE;
    if (!g.entities.ents.get(this.killer)) return this.stop();
    if (this.at >= this.end) {
      this.at = this.end;
      if ((this.still = (this.still || 0) + dt) > LINGER) return this.stop();
    }
    g.renderTick = this.at;
    while (this.next < this.log.length && this.log[this.next][0] <= this.at + 2) this.again(this.log[this.next++]);
  }
  start(w) {
    const g = this.g;
    this.wait = null;
    this.live = 0;
    this.killer = w.killer;
    this.gunItem = -1;
    const lead = SHORT * SERVER_TICK_RATE;
    this.at = Math.max(w.tick - lead, this.me.first() + 1, g.entities.ents.get(w.killer).samples.first() + 1);
    this.from = this.at;
    this.end = w.tick + TAIL * SERVER_TICK_RATE;
    this.fell = w.tick;
    this.next = this.log.findIndex(([t]) => t > this.at);
    if (this.next < 0) this.next = this.log.length;
    this.home = { p: g.camera.position.clone(), r: g.camera.rotation.clone() };
    this.on = true;
    this.still = 0;
    // (nobody puts us back on our feet while it is on)
    if (!this.hold) g.conn.action(ACT.SPAWN_AT, AT.HOLD);
    this.hold = true;
  }
  // again: it is about to be shown once more
  stop(again = false) {
    if (!this.on) return void (this.on = false);
    const g = this.g;
    this.on = false;
    this.live = 0;
    // (but for Search and Destroy the deploy screen is next, and says when: game/hud.js deployNow)
    if (this.hold && !again && (!g.match || g.match.bomb || g.match.over)) g.conn.action(ACT.SPAWN_AT, AT.GO);
    if (!again) this.hold = false;
    g.camera.position.copy(this.home.p);
    g.camera.rotation.copy(this.home.r);
    g.vmItem = undefined; // (the hands are given back what they held)
    if (this.body) {
      g.scene.remove(this.body.object);
      this.body.dispose?.();
      this.body = null;
    }
  }
  again([, what, a]) {
    const g = this.g;
    if (what === 'shot') {
      g.remoteShot(a[0]);
      if (a[0].shooter === this.killer) g.vm.fire(false);
    } else if (what === 'impact') g.effects.impact(...a.slice(0, 7));
    else if (what === 'wound') g.showWound(...a);
  }
  // the camera: the killer's eyes
  look(cam) {
    const g = this.g, e = g.entities.ents.get(this.killer);
    e.samples.sample(this.at, _at);
    const q = this.pastOf(e) || e.q;
    const eye = q[9] & PSTAT.PRONE ? EYE_HEIGHT_PRONE : q[5] & PFLAG.CROUCH ? EYE_HEIGHT_CROUCH : EYE_HEIGHT;
    this.eye = (this.eye ?? eye) + (eye - (this.eye ?? eye)) * Math.min(1, g.frameDt * 11);
    cam.position.set(_at.x, _at.y + this.eye, _at.z);
    // (how the look has turned since the last frame: the hands trail it, as our own do)
    const turn = Math.atan2(Math.sin(_at.yaw - (this.ly ?? _at.yaw)), Math.cos(_at.yaw - (this.ly ?? _at.yaw))), nod = _at.pitch - (this.lp ?? _at.pitch);
    this.turned = [-turn, -nod];
    [this.ly, this.lp] = [_at.yaw, _at.pitch];
    cam.rotation.set(_at.pitch, _at.yaw, 0);
  }
  // what the player e was like at the moment shown (their record then), or null
  pastOf(e) {
    const p = e.past;
    if (!this.replaying || !p?.length) return null;
    let k = p.length - 1;
    while (k > 0 && p[k][0] > this.at) k--;
    return p[k][1];
  }
  // what the killer has in hand, for the view (Game.updateViewModel)
  get item() {
    const e = this.g.entities.ents.get(this.killer);
    return (this.pastOf(e) || e.q)[6];
  }
  // ...and what they are doing: down the sights, at a run, loading
  get seen() {
    const e = this.g.entities.ents.get(this.killer), q = e && (this.pastOf(e) || e.q);
    if (!q) return null;
    const load = !!(q[5] & PFLAG.RELOADING), was = this.wasLoading;
    this.wasLoading = load ? q[6] : 0;
    return { aim: !!(q[9] & PSTAT.AIM), sprint: !!(q[5] & PFLAG.SPRINT), crouch: !!(q[5] & PFLAG.CROUCH), prone: !!(q[9] & PSTAT.PRONE), slide: !!(q[9] & PSTAT.SLIDE), load, loads: load && was !== q[6], fit: e.handFit | 0, skin: e.handSkin | 0, lamp: e.handLamp || null };
  }
  // ...and after the entities have been drawn: their body out of our view, ours where it was
  bodies(dt, time) {
    const g = this.g;
    if (!this.on) return;
    const e = g.entities.ents.get(this.killer);
    if (e?.view) e.view.object.visible = false;
    if (this.live) {
      // (how fast they go, for the hands: view.js)
      const d = e ? Math.hypot(e.rx - (this.lx ?? e.rx), e.rz - (this.lz ?? e.rz)) / Math.max(dt, 1e-3) : 0;
      this.speed = (this.speed || 0) + (Math.min(8, d) - (this.speed || 0)) * Math.min(1, dt * 8);
      if (e) [this.lx, this.lz] = [e.rx, e.rz];
      return;
    }
    this.me.sample(Math.min(this.at, this.fell), _me);
    if (!this.body) {
      this.body = createSurvivor(g.myId * 31 + 7, g.lookOf(g.myId) ?? undefined);
      g.scene.add(this.body.object);
      this.bodyItem = -1;
      [this.bx, this.bz] = [_me.x, _me.z];
    }
    const b = this.body;
    let h = this.how[this.how.length - 1];
    for (let k = this.how.length - 1; k >= 0 && (h = this.how[k])[0] > this.at; k--);
    if (h && h[2] !== this.bodyItem) b.setWeapon((this.bodyItem = h[2]));
    const speed = Math.min(9, Math.hypot(_me.x - this.bx, _me.z - this.bz) / Math.max(dt, 1e-3));
    this.bspeed = (this.bspeed || 0) + (speed - (this.bspeed || 0)) * Math.min(1, dt * 10);
    [this.bx, this.bz] = [_me.x, _me.z];
    b.object.position.set(_me.x, _me.y, _me.z);
    b.object.rotation.set(0, _me.yaw, 0);
    b.update(dt, { speed: this.bspeed, sprint: this.bspeed > 5.5, crouch: !!h?.[1], prone: h?.[1] === 2, pitch: _me.pitch, onGround: true, dead: this.at >= this.fell, time });
  }
}
