// Holes in walls and cover blown away, on the server (what it does to the world: shared/breach.js): what a blast breaks, the bots'
// ways opened through it, and everybody told. A barrel that goes with a blast, or is shot enough, goes up itself a moment later.
import { EVT, ITEM } from '../shared/defs.js';
import { S2C, Writer } from '../shared/protocol.js';
import { broken, breach, breachOf, mend, panesOn, paneGone, chipped, PROP } from '../shared/breach.js';

const GLASS_S = 4; // s: how long whoever breaks a window is marked for the other side
const HEARD = 42; // m: ...and how far off their bots hear it
const BARREL_HP = 70;
const BARREL = { radius: 4.5, damage: 170, fuse: 0.18 };

const put = (w, e) => {
  w.u16(e.i);
  if (e.i & PROP) return;
  w.i16(e.along);
  w.i16(e.y);
  w.u8(e.r);
};

export class Breaches {
  constructor(game) {
    this.g = game;
    this.fuses = []; // barrels about to go: { x, y, z, t, by }
    this.hurt = new Map(); // barrel -> what it has taken
    this.worn = new Map(); // wall -> where bullets have worn it (shared/breach.js chipped)
  }
  blast(x, y, z, power, by = null) {
    const { walls, props } = broken(this.g.world, x, y, z, power);
    for (const e of [...walls, ...props]) this.doOne({ i: e.i, along: e.along, y: e.y, r: e.r }, by);
  }
  doOne(e, by) {
    const g = this.g;
    const seq = breachOf(g.world).log.length;
    if (seq > 60000) return;
    const d = breach(g.world, e);
    if (d) {
      g.nav.patch(d.gone, d.added);
      g.floors.patch([...d.gone, ...d.added]);
      for (const t of g.match?.towers || []) for (const c of d.gone) t.patch(c.x, c.z, c.y0, c.y1);
      if (d.part && !d.glass) g.match.opened?.(d.hole, by);
      if (d.prop?.type === 'barrel') this.fuses.push({ x: d.prop.x, y: d.prop.y + 0.5, z: d.prop.z, t: g.time + BARREL.fuse + g.rng() * 0.15, by });
    }
    g.emit((w) => {
      w.u8(EVT.BREACH);
      w.u16(seq);
      put(w, e);
    });
  }
  // whatever goes from o along d for far: the panes on its way fall out, and whoever did it has given themselves away
  glass(p, ox, oy, oz, dx, dy, dz, far) {
    let list = null;
    panesOn(this.g.world, ox, oy, oz, dx, dy, dz, far, (q) => (list ||= []).push(q));
    for (const q of list || []) this.pane(q, p);
  }
  pane(q, p) {
    this.doOne(paneGone(q), p);
    if (p) this.heard(p, q);
  }
  heard(p, at) {
    const g = this.g, m = g.match;
    if (!p.alive || !m?.enemies) return;
    for (const o of g.players.values()) {
      if (o === p || !m.enemies(o, p)) continue;
      if (!o.bot) {
        g.emit((w) => {
          w.u8(EVT.SPOT);
          w.u16(p.id);
          w.u8(GLASS_S * 10);
        }, { to: o.id });
      } else if (o.alive && !o.bot.foe && Math.hypot(o.state.x - at.x, o.state.z - at.z) < HEARD) o.bot.last = { x: p.state.x, y: p.state.y, z: p.state.z, t: g.time, heard: true };
    }
  }
  // who has gone through a window, and what has been thrown through one
  through() {
    const g = this.g, { panes } = breachOf(g.world);
    if (!panes.length) return;
    for (const p of g.players.values()) {
      if (!p.alive || p.spectateId) continue;
      const s = p.state;
      for (const q of panes) {
        const dx = s.x - q.x, dz = s.z - q.z;
        if (Math.abs(dx * q.nx + dz * q.nz) > 0.3 || Math.abs(dx * q.nz - dz * q.nx) > q.hw || s.y + 1.3 < q.y - q.hh || s.y > q.y + q.hh - 0.2 || q.w.gone) continue;
        this.pane(q, p);
      }
    }
    for (const e of g.projectiles) {
      const was = e.glass;
      if (was) {
        const dx = e.x - was.x, dy = e.y - was.y, dz = e.z - was.z, l = Math.hypot(dx, dy, dz);
        if (l > 0.02 && l < 8) this.glass(e.owner?.state ? e.owner : g.players.get(e.owner?.id ?? e.owner) || null, was.x, was.y, was.z, dx / l, dy / l, dz / l, l);
      }
      e.glass = { x: e.x, y: e.y, z: e.z };
    }
  }
  // a round into a prop, or a wall
  shot(col, dmg, by, x, y, z) {
    if (typeof col.tag === 'string') {
      const e = chipped(this.g.world, this.worn, col, x, y, z, dmg);
      if (e) this.doOne(e, by);
      return;
    }
    const prop = col.tag;
    if (prop?.type !== 'barrel') return;
    const took = (this.hurt.get(prop) || 0) + dmg;
    this.hurt.set(prop, took);
    if (took < BARREL_HP) return;
    this.hurt.delete(prop);
    this.doOne({ i: this.g.world.props.indexOf(prop) | PROP }, by);
  }
  update() {
    const g = this.g;
    // (the bots' ways about the hole, a little of the work each tick: one blast is no reason for everybody to stand still)
    g.floors.tick();
    this.through();
    for (let k = this.fuses.length - 1; k >= 0; k--) {
      const f = this.fuses[k];
      if (g.time < f.t) continue;
      this.fuses.splice(k, 1);
      const by = f.by && g.players.get(f.by.id) === f.by ? f.by : null;
      g.combat.explode(f.x, f.y, f.z, BARREL.radius, { zombies: BARREL.damage, kind: 0, owner: by, weapon: ITEM.GRENADE });
    }
  }
  // a new match on the world as it was built
  reset() {
    this.fuses.length = 0;
    this.hurt.clear();
    this.worn.clear();
    mend(this.g.world, (d) => {
      this.g.nav.patch(d.added, d.gone);
      this.g.floors.patch([...d.gone, ...d.added]);
    });
  }
  // all of it so far, to one or to everybody (S2C.BREACHES)
  tell(to = null) {
    const log = breachOf(this.g.world).log;
    const w = new Writer(4 + log.length * 7);
    w.u8(S2C.BREACHES);
    w.u16(log.length);
    for (const e of log) put(w, e);
    if (to) to.session.conn.send(w.bytes());
    else this.g.broadcast(w.bytes());
  }
}
