// The end of a match, shown to everybody alike (S2C.REPLAY, server/replay.js): the kill that ended it out of the eyes of whoever made
// it, then who did most - they stand there with their card - and the best few seconds they had. Unlike the kill cam's, all of it comes
// from the server, so it is there for whoever was at the other end of the map too. While it runs it stands in for the kill cam
// (Game.killcam: the same `on`, look, item, bodies), and the people who are really there are not drawn.
import { SERVER_TICK_RATE, EYE_HEIGHT, EYE_HEIGHT_CROUCH, EYE_HEIGHT_PRONE } from '../../shared/constants.js';
import { raycastWorld } from '../../shared/collision.js';
import { WEAPONS } from '../../shared/defs.js';
import { ENT } from '../../shared/protocol.js';
import { readReplay, CLIP, REV, HOW, STEP, CARD_S } from '../../shared/replaywire.js';
import { doubleOf, arm, gunOf } from './doubles.js';
import { Samples } from './entities/samples.js';
import { LEFT, overMine, seeMine, madeAgain, put } from './minecam.js';

const _at = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
const _ray = { t: -1, col: null, terrain: false };
const _p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

export class MatchReplay {
  constructor(game) {
    this.g = game;
    this.on = false;
    this.queue = [];
    this.cast = [];
    this.stage = null; // 'final', 'card', 'mvp'
  }
  begin(r) {
    this.end();
    this.queue = readReplay(r);
    this.last = this.queue[this.queue.length - 1] || null;
    this.next();
  }
  // [R]: what is on from its beginning; after it all, while the board is up, the MVP's play once more
  get more() {
    return !!this.last && (this.on || !!this.g.match?.over);
  }
  replay() {
    if (!this.more) return;
    if (!this.on) {
      this.queue = [this.last];
      this.next();
      if (this.stage === 'card') this.skip();
    } else if (this.stage !== 'card') {
      const c = this.clip;
      this.clearCast();
      this.t = 0;
      this.seat(c);
    }
  }
  // the next of what there is to see, or the end of it
  next() {
    this.clearCast();
    const c = (this.clip = this.queue.shift());
    if (!c || this.g.settings.killCam === false) return this.end();
    if (!this.on) {
      this.live = this.g.killcam;
      this.live.stop();
      this.g.killcam = this;
      this.home = { p: this.g.camera.position.clone(), r: this.g.camera.rotation.clone() };
      this.on = true;
    }
    this.stage = c.kind === CLIP.FINAL ? 'final' : 'card';
    this.t = 0;
    this.from = null; // (which way round the MVP is looked at from: look)
    this.seat(c);
  }
  seat(c) {
    const g = this.g;
    this.at = 0;
    this.ev = 0;
    this.eye = this.ly = this.lp = null;
    this.loading = 0;
    c.evs.sort((a, b) => a.t - b.t);
    this.cast = c.actors.map((a) => {
      const every = a.id === c.star ? 1 : STEP;
      const s = new Samples(Math.max(2, a.at.length));
      a.at.forEach(([x, y, z, yaw, pitch], k) => s.push(k * every, x, y, z, yaw, pitch));
      const view = doubleOf(g, a.id);
      view.object.visible = false;
      return { id: a.id, a, s, every, view, item: -1, speed: 0, x: a.at[0]?.[0] || 0, z: a.at[0]?.[2] || 0 };
    });
    this.star = this.cast.find((q) => q.id === c.star) || null;
    // the kills by something left on the ground: each is seen from over it
    this.mines = c.evs.filter((e) => e.k === REV.KILL && e.by === c.star && LEFT[e.weapon]).map((e) => this.mineOf(e)).filter(Boolean);
  }
  mineOf(e) {
    const q = this.cast.find((o) => o.id === e.id);
    if (!q) return null;
    const [x, y, z, yaw] = this.how(q, Math.max(0, e.t - 1));
    let best = null, near = 9;
    for (const o of this.clip.things) {
      const [mx, my, mz] = o.at[0], d = Math.hypot(mx - x, mz - z);
      if (o.type === LEFT[e.weapon] && Math.abs(o.to - e.t) < 14 && d < near) [near, best] = [d, { x: mx, y: my, z: mz }];
    }
    return best && { from: e.t - 2.2 * SERVER_TICK_RATE, to: e.t + 1.3 * SERVER_TICK_RATE, view: overMine(this.g.world, best, { x, y, z, yaw }) };
  }
  // the one that is on now, or none
  get away() {
    return (!this.third && this.mines?.find((m) => this.at >= m.from && this.at <= m.to)) || null;
  }
  things() {
    this.lay ||= new Map();
    for (const q of this.clip?.things || []) {
      const on = !this.third && this.at >= q.from && this.at <= q.to + 1;
      let o = this.lay.get(q);
      if (!on) {
        if (o) o.visible = false;
        continue;
      }
      if (!o) this.lay.set(q, (o = madeAgain(this.g, q.type)));
      const n = q.at.length - 1, u = Math.min(n, (this.at - q.from) / STEP), k = Math.floor(u), a = q.at[k], b = q.at[Math.min(n, k + 1)], f = u - k;
      put(this.g, o, q.type, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, q.face, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.01, this.at);
    }
    for (const e of this.g.entities.ents.values()) if (e.kind === ENT.PROJECTILE && e.obj) e.obj.visible = false;
  }
  clearCast() {
    for (const o of this.lay?.values() || []) this.g.scene.remove(o);
    if (this.lay?.size) for (const e of this.g.entities.ents.values()) if (e.kind === ENT.PROJECTILE && e.obj) e.obj.visible = true;
    this.lay = null;
    for (const q of this.cast) {
      this.g.scene.remove(q.view.object);
      q.view.dispose?.();
    }
    this.cast = [];
    this.star = null;
  }
  end() {
    this.clearCast();
    this.queue = [];
    this.stage = null;
    if (!this.on) return;
    const g = this.g;
    this.on = false;
    g.killcam = this.live;
    g.camera.position.copy(this.home.p);
    g.camera.rotation.copy(this.home.r);
    g.vmItem = undefined;
  }
  // ---- what Game asks of a kill cam
  stop() {
    if (this.on) this.skip(); // ([Space])
  }
  skip() {
    if (this.stage === 'card' && this.clip.ticks) this.play();
    else this.next();
  }
  play() {
    this.stage = 'mvp';
    this.t = 0;
    this.at = 0;
  }
  reset() {
    this.end();
  }
  note() {
    return true; // (nothing of what goes on now is shown meanwhile)
  }
  record() {}
  died() {}
  pastOf() {
    return null;
  }
  get third() {
    return this.stage === 'card';
  }
  how(q, at = this.at) {
    const l = q.a.at;
    return l[Math.max(0, Math.min(l.length - 1, Math.floor(at / q.every)))];
  }
  get item() {
    return this.third || !this.star ? 0 : this.how(this.star)[5];
  }
  // what the one whose eyes they are is doing, for the hands (view.js): as the kill cam says it
  get seen() {
    if (this.third || !this.star) return null;
    const [, , , , , item, how] = this.how(this.star), load = !!(how & HOW.RELOAD), was = this.loading;
    this.loading = load ? item : 0;
    this.aims = !!(how & HOW.AIM);
    return { aim: this.aims, sprint: this.speed > 5.5 && !this.aims && !(how & HOW.SLIDE), crouch: !!(how & HOW.CROUCH), prone: !!(how & HOW.PRONE), slide: !!(how & HOW.SLIDE), load, loads: load && was !== item, ...gunOf(this.g, this.star.id, item) };
  }
  get speed() {
    return this.star?.speed || 0;
  }
  update(dt) {
    const g = this.g;
    if (!this.on) return;
    if (!g.match?.over) return this.end();
    this.t += dt;
    if (this.stage === 'card') {
      if (this.t < CARD_S) return;
      if (!this.clip.ticks) return this.next();
      return this.play();
    }
    this.at += dt * SERVER_TICK_RATE;
    if (!this.star || this.at >= this.clip.ticks - 1) return this.next();
    const E = this.clip.evs;
    while (this.ev < E.length && E[this.ev].t <= this.at) this.again(E[this.ev++]);
  }
  again(e) {
    const g = this.g;
    if (e.k === REV.SHOT) {
      if (e.by === this.clip.star && !this.away) g.vm.fire(false);
      else this.cast.find((q) => q.id === e.by)?.view.fire?.();
      this.shot = e.by === this.clip.star ? e : this.shot;
      g.replayShot({ ...e, shooter: e.by }, this.cast.find((q) => q.id === e.by)?.view, e.by === this.clip.star && !this.away);
    } else if (e.k === REV.WOUND) {
      const q = this.cast.find((o) => o.id === e.id);
      g.replayWound(q?.view, q ? e.y - this.how(q)[1] : 1, e);
      // (a round of the star's own: the mark they saw)
      const S = this.shot;
      if (S && e.id !== this.clip.star && e.t - S.t <= 4 && (-Math.sin(S.yaw) * e.dx - Math.cos(S.yaw) * e.dz) / (Math.hypot(e.dx, e.dz) || 1) > 0.96) {
        const head = !!(e.flags & 1), dead = !!(e.flags & 4);
        q?.view.flash?.(dead ? 1 : 0.65);
        g.ui.hitmarker(head, dead, (head ? 1 : 0) | (dead ? 2 : 0) | (e.flags & 2 ? 4 : 8));
        if (!dead) g.audio.playLocal(head ? 'headshot' : e.flags & 2 ? 'hit_vest' : 'hitmarker', { volume: 0.6 });
      }
    } else if (e.k === REV.BLAST) g.effects.explosion(e.x, e.y, e.z, e.r, e.kind);
    else if (e.k === REV.KILL && e.by === this.clip.star) {
      const w = WEAPONS[e.weapon];
      this.hits = (this.hits || 0) + 1;
      g.matchHud?.replayKill(g.name(e.id), g.teamColor(e.id), { gun: e.weapon, foe: g.match?.teams.get(e.id), head: e.head, kind: w ? (w.melee ? 'blade' : 'gun') : 'blast' });
    }
  }
  look(cam) {
    const q = this.star;
    if (!q) return;
    if (this.third) {
      // (stood before them, coming slowly round, from wherever there is room to: their card is under them, so they stand in the upper half)
      q.s.sample(0, _at);
      if (this.from === null) {
        let far = -1;
        for (const o of [0.5, -0.5, 0, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
          const room = Math.min(this.room(_at.yaw + Math.PI + o), this.room(_at.yaw + Math.PI + o - 0.35));
          if (room > far + 0.3) [far, this.from] = [room, _at.yaw + Math.PI + o];
        }
      }
      const a = this.from - this.t * 0.11, d = this.room(a);
      const x = _at.x + Math.sin(a) * d, z = _at.z + Math.cos(a) * d;
      cam.position.set(x, _at.y + 1.45, z);
      cam.rotation.set(-Math.atan2(0.85, d), a, 0);
      this.g.lights.flashFx(x, _at.y + 0.9, z, 9, 0.2); // (somebody holds a lamp to them)
      return;
    }
    const mine = this.away;
    if (mine) return seeMine(cam, mine.view);
    q.s.sample(this.at, _at);
    const how = this.how(q)[6];
    const eye = how & HOW.PRONE ? EYE_HEIGHT_PRONE : how & HOW.CROUCH ? EYE_HEIGHT_CROUCH : EYE_HEIGHT;
    this.eye = (this.eye ?? eye) + (eye - (this.eye ?? eye)) * 0.2;
    cam.position.set(_at.x, _at.y + this.eye, _at.z);
    this.turned = [-Math.atan2(Math.sin(_at.yaw - (this.ly ?? _at.yaw)), Math.cos(_at.yaw - (this.ly ?? _at.yaw))), (this.lp ?? _at.pitch) - _at.pitch];
    [this.ly, this.lp] = [_at.yaw, _at.pitch];
    cam.rotation.set(_at.pitch, _at.yaw, 0);
  }
  // how far off them there is nothing in the way, this way round
  room(a) {
    raycastWorld(this.g.world, _at.x, _at.y + 1.4, _at.z, Math.sin(a), 0, Math.cos(a), 2.9, _ray);
    return Math.max(0.9, (_ray.t < 0 ? 2.9 : _ray.t) - 0.35);
  }
  bodies(dt, time) {
    if (!this.on) return;
    this.g.entities.hidePlayers();
    this.things();
    for (const q of this.cast) {
      const card = this.third;
      const at = card ? 0 : this.at;
      const [, , , , , item, how] = this.how(q, at);
      q.s.sample(at, _p);
      q.view.object.visible = !(how & HOW.GONE) && (card ? q === this.star : q !== this.star || !!this.away);
      if (item !== q.item && item) arm(this.g, q.view, q.id, (q.item = item));
      const v = Math.min(9, Math.hypot(_p.x - q.x, _p.z - q.z) / Math.max(dt, 1e-3));
      q.speed += ((card ? 0 : v) - q.speed) * Math.min(1, dt * 10);
      [q.x, q.z] = [_p.x, _p.z];
      q.view.object.position.set(_p.x, _p.y, _p.z);
      q.view.object.rotation.set(0, _p.yaw, 0);
      const low = card ? 0 : how;
      q.view.update(dt, { speed: q.speed, sprint: q.speed > 5.5, crouch: !!(low & (HOW.CROUCH | HOW.PRONE)), prone: !!(low & HOW.PRONE), pitch: card ? 0 : _p.pitch, onGround: card || !(how & HOW.AIR), reloading: !card && !!(how & HOW.RELOAD), dead: !card && !!(how & HOW.DEAD), time });
    }
  }
  // how far through it is (ui/match.js _tape)
  get tape() {
    if (!this.on || !this.clip) return null;
    if (this.stage === 'card') return { left: Math.max(0, CARD_S - this.t), done: Math.min(1, this.t / CARD_S), you: null };
    const n = Math.max(1, this.clip.ticks - 1);
    return { left: (n - this.at) / SERVER_TICK_RATE, done: Math.min(1, this.at / n), you: null, aim: this.aims && !this.away, eyes: true };
  }
  // what the screen says about it (ui/match.js)
  get show() {
    if (!this.on) return null;
    const c = this.clip, g = this.g;
    return { stage: this.stage, id: c.star, name: g.name(c.star), mine: c.star === g.myId, color: g.teamColor(c.star), kills: c.kills, heads: c.heads, best: c.best, gun: this.star ? this.how(this.star)[5] : 0, ...g.match.teams.get(c.star) };
  }
}
