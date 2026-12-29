// Who wears an ankle monitor in the match, this end of it (server/tagged.js): where each of them is, seen through everything - over them in the
// world, on the minimap and on the whole map - and the word to somebody who wears one that everybody has them.
import { glyphLeg } from '../ui/monitoricon.js';
import { ENT } from '../../shared/protocol.js';

const OLD = 1600; // ms: past this a word of where somebody was is no use

export class TagGame {
  constructor(game) {
    this.g = game;
    this.at = new Map(); // id -> where they are drawn: the last word of it, come to smoothly
  }
  // hours it stays on for somebody (255: until an admin takes it off), 0: they wear none
  hours(id) {
    return this.g.match?.teams.get(id)?.tag || 0;
  }
  // everybody else who wears one and is up: { id, x, y, z }
  update(dt) {
    const { conn, entities } = this.g, list = performance.now() - (conn.taggedT || 0) < OLD ? conn.tagged || [] : [];
    const keep = new Set();
    for (const t of list) {
      keep.add(t.id);
      const e = entities.ents.get(t.id), to = e && e.kind === ENT.PLAYER ? { x: e.rx, y: e.ry, z: e.rz } : t;
      const was = this.at.get(t.id);
      if (!was || Math.hypot(was.x - to.x, was.z - to.z) > 12) this.at.set(t.id, { id: t.id, x: to.x, y: to.y, z: to.z });
      else {
        const k = e ? 1 : 1 - Math.exp(-dt * 5);
        for (const a of ['x', 'y', 'z']) was[a] += (to[a] - was[a]) * k;
      }
    }
    for (const id of this.at.keys()) if (!keep.has(id)) this.at.delete(id);
  }
  // onto the maps
  dots() {
    const g = this.g;
    return [...this.at.values()].filter((t) => t.id !== g.myId).map((t) => ({ x: t.x, z: t.z, foe: g.isEnemy(t.id) }));
  }
  // over the world. push(mark), project(x, y, z, sc)
  marks(push, rp, sc) {
    const g = this.g;
    if (g.match?.over) return;
    for (const t of this.at.values()) {
      if (t.id === g.myId || t.id === g.killcam.live || !g.project(t.x, t.y + 2.45, t.z, sc)) continue;
      push({ kind: 'flag', x: sc.x, y: sc.y, icon: glyphLeg, name: g.isEnemy(t.id) ? g.name(t.id) : '', sub: `${Math.round(Math.hypot(t.x - rp.x, t.z - rp.z))}m`, cls: 'tagged', scale: 1 });
    }
  }
  // for the one who wears it: the line under the score
  hud() {
    const h = this.hours(this.g.myId);
    return h && { left: h === 255 ? 'until an admin takes it off' : h > 47 ? `${Math.ceil(h / 24)} days left` : `${h} h left` };
  }
}
