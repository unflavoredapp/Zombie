// Holes in walls and cover blown away, on the server (what it does to the world: shared/breach.js): what a blast breaks, the bots'
// ways opened through it, and everybody told. A barrel that goes with a blast, or is shot enough, goes up itself a moment later.
import { EVT, ITEM } from '../shared/defs.js';
import { S2C, Writer } from '../shared/protocol.js';
import { broken, breach, breachOf, mend, PROP } from '../shared/breach.js';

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
      for (const t of g.match?.towers || []) for (const c of d.gone) t.patch(c.x, c.z, c.y0, c.y1);
      if (d.part) g.match.opened?.(d.hole, by);
      if (d.prop?.type === 'barrel') this.fuses.push({ x: d.prop.x, y: d.prop.y + 0.5, z: d.prop.z, t: g.time + BARREL.fuse + g.rng() * 0.15, by });
    }
    g.emit((w) => {
      w.u8(EVT.BREACH);
      w.u16(seq);
      put(w, e);
    });
  }
  // a round into a prop
  shot(col, dmg, by) {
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
    for (const t of g.match?.towers || []) t.work();
    g.match?.routes?.work(2);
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
    mend(this.g.world, (d) => this.g.nav.patch(d.added, d.gone));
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
