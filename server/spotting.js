// Spotting through the glasses on the big map (ACT.SPOT): an enemy or a vehicle of theirs, in sight and looked at, is marked for the
// spotter's whole team for a few seconds. XP: shared/pvp.js SPOT the first time for each life of it, AGAIN after that, HELPED when one of
// ours finishes it while the mark is up. Nothing for marking what is marked already.
import { EVT } from '../shared/defs.js';
import { ENT } from '../shared/protocol.js';
import { PVP_XP, WHY } from '../shared/pvp.js';
import { VEHICLES } from '../shared/vehicles.js';
import { raycastWorld } from '../shared/collision.js';
import { eyeHeight } from '../shared/playersim.js';

export const MARK_S = 8;
const FAR = 1100, EVERY = 0.35, AIM = 0.05; // m, s between two tries, rad off the middle of the glass
const _ray = { t: -1, col: null, terrain: false };

export class Spotting {
  constructor(match) {
    this.m = match;
    this.g = match.g;
    this.marks = new Map(); // id -> { by, team, till }
    this.seen = new Set(); // 'spotter:target:life'
  }
  clear() {
    this.marks.clear();
    this.seen.clear();
  }
  live(id) {
    const k = this.marks.get(id);
    return k && k.till > this.g.time ? k : null;
  }
  spot(p, id) {
    const { g, m } = this;
    if (m.over || !p.alive || p.downed || g.time < (p.spotT || 0)) return;
    p.spotT = g.time + EVERY;
    const e = g.ents[id], veh = e?.kind === ENT.VEHICLE;
    if (veh ? e.removed || g.vehicles.empty(e) || m.sideOf(e) === p.team : !e?.tdm || !e.alive || !m.enemies(p, e)) return;
    const s = p.state, at = veh ? e : e.state, h = veh ? Math.min(1.4, VEHICLES[e.vk].tall * 0.6) : at.crouch === 2 ? 0.35 : at.crouch ? 0.8 : 1.3;
    const ox = s.x, oy = s.y + eyeHeight(s), oz = s.z;
    const dx = at.x - ox, dy = at.y + h - oy, dz = at.z - oz, l = Math.hypot(dx, dy, dz) || 1;
    const c = Math.cos(s.pitch), dot = (-Math.sin(s.yaw) * c * dx + Math.sin(s.pitch) * dy - Math.cos(s.yaw) * c * dz) / l;
    if (l > FAR || Math.acos(Math.min(1, dot)) > AIM + 2.5 / l) return;
    raycastWorld(g.world, ox, oy, oz, dx / l, dy / l, dz / l, l, _ray);
    if (_ray.t >= 0 && _ray.t < l - (veh ? 4 : 0.5)) return;
    const was = this.live(id);
    if (was?.team === p.team) return;
    this.marks.set(id, { by: p.id, team: p.team, till: g.time + MARK_S });
    const key = `${p.id}:${id}:${veh ? 0 : e.tdm.deaths}`;
    m.reward(p, this.seen.has(key) ? PVP_XP.AGAIN : PVP_XP.SPOT, WHY.SPOT);
    this.seen.add(key);
    for (const q of g.players.values()) if (!q.bot && q.team === p.team) g.emit((w) => (w.u8(EVT.SPOT), w.u16(id), w.u8(MARK_S * 10)), { to: q.id });
  }
  // id has been put down by `by`
  fell(id, by) {
    const k = this.live(id);
    this.marks.delete(id);
    if (!k || !by || by.team !== k.team || by.id === k.by) return;
    const p = this.g.players.get(k.by);
    if (p?.tdm) this.m.reward(p, PVP_XP.HELPED, WHY.HELPED);
  }
}
