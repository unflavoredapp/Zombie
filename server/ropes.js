// The ropes in the cave's shafts (shared/ropes.js): rigging one with a coil of rope, and getting on one.
import { ITEM, SOUND } from '../shared/defs.js';
import { CHATF } from '../shared/protocol.js';
import { ROPE, ropeEnd, dropsOf } from '../shared/ropes.js';
import { countItem, removeItem } from './inventory.js';
import { boardBlocked, interactReady } from './entkit.js';

export class Ropes {
  constructor(game) {
    this.g = game;
  }

  rigged(k) {
    return !!this.g.world.ladders || !!(this.g.ropes & (1 << k));
  }

  // [E] at shaft k (ACT.ROPE): rig it if it is bare, else get on. top: at the ledge (else at the rope's foot)
  use(p, k) {
    const g = this.g;
    const d = dropsOf(g.world)[k];
    if (!d || !p.alive || p.zombie || p.downed || !interactReady(g, p)) return false;
    const s = p.state;
    const top = Math.hypot(s.x - d.stand.x, s.z - d.stand.z) < ROPE.reach + 1.2 && Math.abs(s.y - d.top) < 2;
    const foot = !top && Math.hypot(s.x - d.hang.x, s.z - d.hang.z) < ROPE.reach + 1.2 && Math.abs(s.y - ropeEnd(d, s)) < 2.4;
    if (!top && !foot) return false;
    if (!this.rigged(k)) {
      if (!top) return false;
      if (countItem(p.inv, ITEM.ROPE) < 1) return false;
      removeItem(p.inv, ITEM.ROPE, 1);
      p.invDirty = true;
      this.rig(k);
      for (const q of g.players.values()) if (!q.bot) g.sendChat(q, 0, CHATF.SYSTEM, `${p.name} rigged a rope: ${d.name}`);
      return true;
    }
    return this.board(p, k, top);
  }

  rig(k) {
    const g = this.g;
    const d = g.world.cave.drops[k];
    g.ropes |= 1 << k;
    g.globalDirty = true;
    g.sound(SOUND.METAL_HIT, d.stand.x, d.top, d.stand.z, 30);
  }

  board(p, k, top) {
    const g = this.g;
    const s = p.state;
    const d = dropsOf(g.world)[k];
    if (!this.rigged(k) || s.rope || boardBlocked(s) || s.pet || s.drive || s.pass) return false;
    // (a bot waits its turn: not on top of whoever has just got on)
    if (p.bot) for (const q of g.players.values()) if (q !== p && q.state.rope === k + 1 && (top ? q.state.y > d.top - 4.5 : q.state.y < ropeEnd(d, s) + 4)) return false;
    p.hold = null;
    s.rope = k + 1;
    s.x = d.hang.x;
    s.z = d.hang.z;
    s.y = top ? d.top - 0.8 : ropeEnd(d, s) + 0.5;
    s.vx = s.vy = s.vz = 0;
    s.crouch = s.sprinting = 0;
    p.selfSync = true;
    return true;
  }

  // The shaft to take from one part of the cave toward another (Nav.partOf), over ropes that are rigged: { k, top } (top:
  // it is gone down), or null
  hop(from, to) {
    const nav = this.g.nav;
    const E = this.g.world.cave.drops.map((d) => [nav.partOf(d.stand.x, d.stand.z), nav.partOf(d.foot.x, d.foot.z)]);
    const seen = new Set([from]);
    let front = [{ at: from, first: null }];
    while (front.length) {
      const next = [];
      for (const f of front) for (let k = 0; k < E.length; k++) if (this.rigged(k)) for (const top of [true, false]) {
        const [a, b] = top ? E[k] : [E[k][1], E[k][0]];
        if (a !== f.at || !b || seen.has(b)) continue;
        const first = f.first || { k, top };
        if (b === to) return first;
        seen.add(b);
        next.push({ at: b, first });
      }
      front = next;
    }
    return null;
  }
}
