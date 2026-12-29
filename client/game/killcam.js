// The kill cam of a match: once we are down, the last seconds before it over again, out of the eyes of whoever did it, with their gun in
// hand. Nothing of it comes from the server. Where everybody was is in the entities' own samples (kept longer for people in a match:
// entities/samples.js KEEP), what they looked like then in e.past, where we were in this.me; the shots, the hits and the wounds are kept
// as they come (note) and played again. While it runs Game.renderTick is a moment of the past, and the world is drawn at it.
import * as THREE from 'three';
import { SERVER_TICK_RATE, EYE_HEIGHT, EYE_HEIGHT_CROUCH, EYE_HEIGHT_PRONE } from '../../shared/constants.js';
import { PFLAG, PSTAT } from '../../shared/protocol.js';
import { currentWeapon } from '../../shared/playersim.js';
import { WEAPONS, ITEM } from '../../shared/defs.js';
import { ENT } from '../../shared/protocol.js';
import { LEFT, overMine, seeMine, madeAgain, put } from './minecam.js';
import { doubleOf, arm } from './doubles.js';
import { ACT } from '../../shared/protocol.js';
import { AT, HOLD_MAX } from '../../shared/comeback.js';
import { Samples, KEEP } from './entities/samples.js';

const FALL = 0.85; // s we see ourselves go down first
const LEAD = 3.4; // s of what led up to it, at the most...
const TAIL = 0.45; // ...and on past it
const KEPT = (HOLD_MAX + LEAD) * SERVER_TICK_RATE; // (as long as it may be asked for again)
const LINGER = 2; // s it stands on its last picture, for whoever wants it again ([R])
const LEAST = 2; // s of it at the least; between the two it begins BEFORE s ahead of the first round of theirs that struck us
const BEFORE = 1.3;
const SLOW = 0.3; // how fast it goes past the round that did it, and how many ticks about it
const SLOW_T = [4, 3];
const CLOSE = 4; // ticks from a shot of theirs to the wound it makes
const _v = new THREE.Vector3();
const _at = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
const _me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

// what a body does as its gun goes off, it strikes or it throws
const act = (v, item) => (WEAPONS[item]?.melee ? v.melee?.() : THROWN.has(item) ? v.throwAnim?.() : v.fire?.());
const THROWN = new Set([ITEM.MOLOTOV, ITEM.PIPEBOMB, ITEM.GRENADE, ITEM.DECOY, ITEM.CLAYMORE, ITEM.BETTY]);

export class KillCam {
  constructor(game) {
    this.g = game;
    this.reset();
  }
  reset() {
    this.stop();
    this.me = new Samples(KEEP);
    this.how = []; // [tick, how we were: { crouch, item, air, aim, load, fired, hp }]
    this.thrown = new Map(); // what flew about, or lay there: id -> { type, owner, face, at: [[tick, x, y, z]] }
    this.log = []; // [tick, what, args]
    this.wait = null;
    this.last = null; // what was shown last: [R] shows it again
  }
  // the handlers' events as they come (game/events.js). True: a replay is on, and this one is not for now
  note(what, args) {
    const g = this.g;
    if (!g.match) return false;
    this.keep(g.latestTick, what, args);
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
    // (on the server's clock: we are ahead of the newest snapshot by as long as our word takes to get there and be told of, so that is where
    // the rounds that struck us found us - not where we were among the others as we saw them)
    const t = Math.floor((g.clientTick + g.conn.rtt / 50) * 2) / 2;
    if (t <= (this.lastT ?? -1)) return;
    this.lastT = t;
    const s = g.prediction.state;
    this.me.push(t, g.renderPos.x, g.renderPos.y, g.renderPos.z, g.input.yaw, g.input.pitch);
    this.how.push([t, { crouch: s.crouch, item: currentWeapon(s), air: !s.onGround, load: s.reloadT > 0, fired: this.shots | 0, hp: g.self.hp }]);
    if (this.how.length > KEEP) this.how.shift();
  }
  // we are dead, by this one (0: by nobody), with this
  died(killer, gun = 0) {
    const g = this.g;
    this.stop();
    this.last = null;
    this.wait = null;
    if (!g.match || g.match.over || !killer || killer === g.myId || g.settings.killCam === false) return;
    if (!g.entities.ents.get(killer)?.samples || this.me.n < 8) return;
    this.hits = null;
    // (by something they had left there: that is what it is seen from)
    const mine = LEFT[gun] ? this.mineAt(LEFT[gun], killer) : null;
    this.wait = { killer, mine, tick: g.latestTick, t: g.time + FALL };
    this.last = { killer, mine, tick: g.latestTick, t: 0, till: g.time + HOLD_MAX - LEAD - TAIL };
  }
  // the one that had us: theirs before anybody else's, the nearest that was there till just now
  mineAt(type, killer) {
    const g = this.g, p = g.renderPos;
    let best = null, near = 9;
    for (const f of this.thrown.values()) {
      const [t, x, , z] = f.at[f.at.length - 1], d = Math.hypot(x - p.x, z - p.z) + (f.owner === killer ? 0 : 3);
      if (f.type === type && t > g.renderTick - 12 && d < near) [near, best] = [d, { x, y: f.at[0][2], z }];
    }
    return best;
  }
  // seen from over it, not out of anybody's eyes
  get away() {
    return this.replaying && !!this.mine;
  }
  // a shot, a swing or a throw of our own (localevents.js): our body does it too
  fired(ev) {
    this.shots = (this.shots | 0) + 1;
    if (ev && this.g.match) this.keep(this.g.clientTick + this.g.conn.rtt / 50, 'shot', [{ ...ev, shooter: this.g.myId }]);
  }
  // onto the log, by its time (our own shots are ahead of what we are told)
  keep(t, what, args) {
    let k = this.log.length;
    while (k > 0 && this.log[k - 1][0] > t) k--;
    this.log.splice(k, 0, [t, what, args]);
  }
  // what is in the air, each frame that nothing is replayed
  flights() {
    const g = this.g, t = g.renderTick;
    for (const e of g.entities.ents.values()) {
      if (e.kind !== ENT.PROJECTILE || !e.obj) continue;
      let f = this.thrown.get(e.id);
      if (!f) this.thrown.set(e.id, (f = { type: e.ptype, owner: e.owner, face: e.face, at: [] }));
      const l = f.at, a = l[l.length - 1], b = l[l.length - 2];
      if (t <= a?.[0]) continue;
      // (what lies still is one stretch of time, however long it lies)
      if (b && a[1] === e.rx && a[2] === e.ry && a[3] === e.rz && b[1] === e.rx && b[2] === e.ry && b[3] === e.rz) a[0] = t;
      else l.push([t, e.rx, e.ry, e.rz]);
    }
    for (const [id, f] of this.thrown) if (f.at[f.at.length - 1][0] < t - KEPT) this.thrown.delete(id);
  }
  // the rounds of theirs that found somebody, by the wounds that came right after a shot of theirs, the way it went: [tick, whose, flags]
  found(killer, from, to) {
    const out = [];
    let shot = null;
    for (const [t, what, a] of this.log) {
      if (t > to) break;
      if (what === 'shot' && a[0].shooter === killer) shot = [t, a[0]];
      else if (what === 'wound' && t >= from && shot && t - shot[0] <= CLOSE) {
        const [id, , , , dx, , dz, weapon, flags] = a, n = Math.hypot(dx, dz) || 1;
        if (id !== killer && weapon === shot[1].weapon && (-Math.sin(shot[1].yaw) * dx - Math.cos(shot[1].yaw) * dz) / n > 0.96) out.push([t, id, flags]);
      }
    }
    return out;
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
      _v.y += this.at >= this.fell ? 0.9 : this.was?.crouch ? 1.6 : 2.05;
      _v.project(this.g.camera);
      if (_v.z < 1 && Math.abs(_v.x) < 0.97 && Math.abs(_v.y) < 0.95) you = [(_v.x + 1) / 2, (1 - _v.y) / 2];
    }
    return { left: (this.end - this.at) / SERVER_TICK_RATE, done: Math.min(1, (this.at - from) / Math.max(1, this.end - from)), fell: (this.fell - from) / Math.max(1, this.end - from), you, hp: this.at >= this.fell ? 0 : (this.was?.hp ?? 100), aim: !!this.aims && !this.mine, away: !!this.mine, still: this.at >= this.end, hits: this.hits };
  }
  get tick() {
    return this.at;
  }
  // once a frame, before the clock's tick is used. Moves the replay on; Game.renderTick is its moment while it is on
  update(dt) {
    const g = this.g;
    if (this.live && g.inventory.spectate === this.live) return void (this.at = g.renderTick); // (an admin's: up, and looking on)
    if (g.match && !this.replaying) this.flights();
    if (g.self.alive || !g.match || g.match.over) {
      if (this.wait && g.self.alive && g.time < this.wait.t) return; // (told who did it before that we are dead)
      this.wait = null;
      return this.stop();
    }
    if (this.live) return void (this.at = g.renderTick);
    const w = this.wait;
    if (w && !this.on && g.time >= w.t) this.start(w);
    if (!this.on) return;
    // (slowly past the moment it happens)
    const near = this.at - this.fell;
    this.at += dt * SERVER_TICK_RATE * (near > -SLOW_T[0] && near < SLOW_T[1] ? SLOW : 1);
    if (!g.entities.ents.get(this.killer)) return this.stop();
    if (this.at >= this.end) {
      this.at = this.end;
      if ((this.still = (this.still || 0) + dt) > LINGER) return this.stop();
    }
    g.renderTick = this.at;
    while (this.next < this.log.length && this.log[this.next][0] <= this.at) this.again(this.log[this.next++]);
    // what the one who fired saw of it: the mark at their crosshair for every round that found somebody
    while (this.mark < this.marks.length && this.marks[this.mark][0] <= this.at) {
      const [, id, flags] = this.marks[this.mark++], dead = !!(flags & 4), head = !!(flags & 1);
      g.ui.hitmarker(head, dead, (head ? 1 : 0) | (dead ? 2 : 0) | (flags & 2 ? 4 : 8));
      g.audio.playLocal(dead ? 'kill_ding' : head ? 'headshot' : flags & 2 ? 'hit_vest' : 'hitmarker', { volume: 0.6 });
      void id;
    }
  }
  start(w) {
    const g = this.g;
    this.wait = null;
    this.live = 0;
    this.killer = w.killer;
    this.mine = w.mine || null;
    this.over = null;
    this.gunItem = -1;
    // (all of the fight, if there was one: from before the first round of theirs that struck us)
    const all = this.found(w.killer, w.tick - LEAD * SERVER_TICK_RATE - 40, w.tick + 6), ours = all.filter(([, id]) => id === g.myId);
    this.hits ??= { n: ours.length, heads: ours.filter(([, , f]) => f & 1).length };
    const lead = Math.max(LEAST, Math.min(LEAD, ours.length ? (w.tick - ours[0][0]) / SERVER_TICK_RATE + BEFORE : 0)) * SERVER_TICK_RATE;
    this.at = Math.max(w.tick - lead, this.me.first() + 1, g.entities.ents.get(w.killer).samples.first() + 1);
    this.from = this.at;
    this.marks = all.filter(([t]) => t > this.at);
    this.mark = 0;
    this.eye = this.ly = this.lp = this.lx = this.lz = undefined;
    this.speed = 0;
    this.fires = null;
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
    for (const o of this.flown?.values() || []) g.scene.remove(o);
    this.flown = null;
    this.was = null;
    for (const e of g.entities.ents.values()) if (e.kind === ENT.PROJECTILE && e.obj) e.obj.visible = true;
    if (this.body) {
      g.scene.remove(this.body.object);
      this.body.dispose?.();
      this.body = null;
      this.bodyFired = undefined;
    }
  }
  again([, what, a]) {
    const g = this.g;
    if (what === 'shot') {
      const by = a[0].shooter;
      if (by === this.killer && this.away) g.remoteShot(a[0]);
      else if (by === this.killer) g.remoteShot(a[0], null, true), g.vm.fire(false);
      else if (by === g.myId) this.body && g.remoteShot(a[0], this.body);
      else g.remoteShot(a[0]);
    } else if (what === 'impact') g.effects.impact(...a.slice(0, 7));
    else if (what === 'blast') g.effects.explosion(...a), g.lights.flashFx(a[0], a[1], a[2], a[4] === 2 ? 40 : 120, 0.5);
    else if (what === 'sound') g.audio.play(a[0], { x: a[1], y: a[2], z: a[3] });
    else if (what === 'wound') {
      g.showWound(...a);
      // (ours: on the body that stands in for us)
      if (a[0] === g.myId && this.body) this.body.struck?.(a[4], a[6], 1, a[2] - this.body.object.position.y, !!(a[8] & 1), !!(a[8] & 4)), this.body.flash?.(a[8] & 4 ? 1 : 0.65);
    }
  }
  // the camera: the killer's eyes
  look(cam) {
    if (this.away) {
      this.me.sample(this.fell, _me);
      return seeMine(cam, (this.over ||= overMine(this.g.world, this.mine, _me)));
    }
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
    this.aims = !!(q[9] & PSTAT.AIM);
    return { aim: !!(q[9] & PSTAT.AIM), sprint: !!(q[5] & PFLAG.SPRINT), crouch: !!(q[5] & PFLAG.CROUCH), prone: !!(q[9] & PSTAT.PRONE), slide: !!(q[9] & PSTAT.SLIDE), load, loads: load && was !== q[6], fit: e.handFit | 0, skin: e.handSkin | 0, lamp: e.handLamp || null };
  }
  // ...and after the entities have been drawn: their body out of our view, ours where it was
  bodies(dt, time) {
    const g = this.g;
    if (!this.on) return;
    const e = g.entities.ents.get(this.killer);
    if (e?.view && !this.away) e.view.object.visible = false;
    {
      // (how fast they go, for the hands: view.js)
      const d = e ? Math.hypot(e.rx - (this.lx ?? e.rx), e.rz - (this.lz ?? e.rz)) / Math.max(dt, 1e-3) : 0;
      this.speed = (this.speed || 0) + (Math.min(8, d) - (this.speed || 0)) * Math.min(1, dt * 8);
      if (e) [this.lx, this.lz] = [e.rx, e.rz];
    }
    if (this.live) return;
    this.others(e);
    this.flying();
    this.me.sample(Math.min(this.at, this.fell), _me);
    if (!this.body) {
      this.body = doubleOf(g, g.myId);
      this.bodyItem = -1;
      [this.bx, this.bz] = [_me.x, _me.z];
    }
    const b = this.body;
    let h = this.how[this.how.length - 1];
    for (let k = this.how.length - 1; k >= 0 && (h = this.how[k])[0] > this.at; k--);
    const w = (this.was = h?.[1] || { crouch: 0, item: 0, fired: 0, hp: 100 });
    if (w.item !== this.bodyItem) arm(g, b, g.myId, (this.bodyItem = w.item));
    if (w.fired !== this.bodyFired) {
      if (this.bodyFired !== undefined && w.fired > this.bodyFired) act(b, w.item);
      this.bodyFired = w.fired;
    }
    const speed = Math.min(9, Math.hypot(_me.x - this.bx, _me.z - this.bz) / Math.max(dt, 1e-3));
    this.bspeed = (this.bspeed || 0) + (speed - (this.bspeed || 0)) * Math.min(1, dt * 10);
    [this.bx, this.bz] = [_me.x, _me.z];
    b.object.position.set(_me.x, _me.y, _me.z);
    b.object.rotation.set(0, _me.yaw, 0);
    b.update(dt, { speed: this.bspeed, sprint: this.bspeed > 5.5, crouch: !!w.crouch, prone: w.crouch === 2, pitch: _me.pitch, onGround: !w.air, reloading: w.load, dead: this.at >= this.fell, time });
  }
  // everybody else's swings, throws and shots at the moment shown (what they do now is not for this: entities/survivors.js survivorFired)
  others(killer) {
    const g = this.g;
    this.fires ||= new Map();
    for (const e of g.entities.ents.values()) {
      if (e.kind !== ENT.PLAYER) continue;
      const q = this.pastOf(e);
      if (!q) continue;
      const was = this.fires.get(e.id);
      this.fires.set(e.id, q[8]);
      if (was === undefined || was === q[8]) continue;
      if (e !== killer || this.away) act(e.view || {}, q[6]);
      else if (WEAPONS[q[6]]?.melee) g.vm.melee(false);
      else if (THROWN.has(q[6])) g.vm.throwItem();
    }
  }
  // ...and what was in the air then
  flying() {
    const g = this.g;
    this.flown ||= new Map();
    for (const e of g.entities.ents.values()) if (e.kind === ENT.PROJECTILE && e.obj) e.obj.visible = false;
    for (const [id, f] of this.thrown) {
      const l = f.at, on = l.length > 1 && l[0][0] <= this.at && l[l.length - 1][0] >= this.at - 4; // (what is seen is that much behind what is told: it is there till its blast)
      let o = this.flown.get(id);
      if (!on) {
        if (o) o.visible = false;
        continue;
      }
      if (!o) this.flown.set(id, (o = madeAgain(g, f.type)));
      let k = l.length - 1;
      while (k > 0 && l[k][0] > this.at) k--;
      const a = l[k], b = l[Math.min(k + 1, l.length - 1)], u = b[0] > a[0] ? Math.min(1, (this.at - a[0]) / (b[0] - a[0])) : 0;
      put(g, o, f.type, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u, f.face, Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) > 0.01, this.at);
    }
  }
}
