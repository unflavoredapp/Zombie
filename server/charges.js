// What is set down in a match and left for somebody (laid onto Combat): a claymore, which stands on its two legs with a laser out of either end of it
// and fires the way it looks when somebody of the other side walks through one, and a
// bouncing betty, which lies in the ground, jumps when it is stepped on and bursts over it - so whoever throws themselves flat lives. Both are
// live a moment after they are set, both can be shot or blown up from a distance, and nobody has more than MAX of them out at once.
import { THROWABLES, ITEM, PROJ, PROJ_ITEM, SOUND } from '../shared/defs.js';
import { BEAM, BEAM_A, BEAM_R } from '../shared/defs/itemdefs.js';
import { raycastWorld } from '../shared/collision.js';

export const MAX = 2;
const WIDE = 0.5; // the cosine of half the angle a claymore covers
const UP = 1.25; // m a betty is over the ground as it bursts
const SIZE = 0.17; // m from its middle that a round still sets one off
const SETTLED = 2; // (as combat.js has it: it put itself where it is)
const _ray = { t: -1, col: null, terrain: false };
const isCharge = (e) => e.ptype === PROJ.CLAYMORE || e.ptype === PROJ.BETTY;

// is somebody in one of a claymore's two beams? They stand out from it a hand over the ground: a jump clears them
export function inBeam(e, s) {
  if (s.y > e.fy + 0.32) return false;
  const dx = s.x - e.x, dz = s.z - e.z, f = -Math.sin(e.yaw) * dx - Math.cos(e.yaw) * dz, r = Math.cos(e.yaw) * dx - Math.sin(e.yaw) * dz;
  for (const k of [-1, 1]) {
    const x = r - k * 0.078, along = f * Math.cos(BEAM_A) + k * x * Math.sin(BEAM_A), off = Math.abs(x * Math.cos(BEAM_A) - k * f * Math.sin(BEAM_A));
    if (along > 0.1 && along < BEAM && off < BEAM_R) return true;
  }
  return false;
}

export const charges = {
  // at one's feet, ahead of them: on the floor there, with nothing between. null: there is no room, and it stays in the hand
  setCharge(p, item) {
    const g = this.g, w = g.world, s = p.state, fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    if (!s.onGround) return null;
    raycastWorld(w, s.x, s.y + 0.5, s.z, fx, 0, fz, 1.05, _ray, 0);
    const d = Math.min(0.85, (_ray.t < 0 ? 1.05 : _ray.t) - 0.16);
    if (d < 0.3) return null;
    const x = s.x + fx * d, z = s.z + fz * d, y = w.floorAt(x, z, s.y + 0.5);
    if (Math.abs(y - s.y) > 0.6) return null;
    const ptype = item === ITEM.CLAYMORE ? PROJ.CLAYMORE : PROJ.BETTY;
    const mine = g.projectiles.filter((e) => isCharge(e) && e.owner === p.id);
    if (mine.length >= MAX) mine[0].gone = true;
    const e = this.spawnProjectile(ptype, p, x, y, z, 0, 0, 0, { grav: 0 });
    if (!e) return null;
    e.yaw = s.yaw;
    e.fy = y;
    g.sound(SOUND.METAL_HIT, x, y, z, 12, p.id);
    g.track?.used(p, item);
    g.ach?.used(p, item);
    return e;
  },
  // once a tick, from the projectiles' own round
  flyCharge(e, f, dt) {
    const g = this.g, def = THROWABLES[PROJ_ITEM[e.ptype]], by = e.ownerRef;
    // (whoever set it has left, or it is one too many)
    if (e.gone || !by || !g.players.has(by.id)) return true;
    if (e.ptype === PROJ.BETTY && e.goT > 0) e.y = e.fy + UP * Math.sin(Math.min(1, 1 - e.goT / def.fuse) * Math.PI * 0.5);
    if (e.goT > 0) {
      if ((e.goT -= dt) > 0) return SETTLED;
      this.burst(e, def);
      return true;
    }
    if (e.t < def.arm || !g.match || g.match.over) return SETTLED;
    for (const q of g.players.values()) {
      if (!q.alive || !g.match.enemies(by, q) || g.match.safe(q)) continue;
      const dx = q.state.x - e.x, dz = q.state.z - e.z, d = Math.hypot(dx, dz);
      if (d > def.near || Math.abs(q.state.y - e.fy) > 1.5) continue;
      if (e.ptype === PROJ.CLAYMORE && !inBeam(e, q.state)) continue;
      if (!g.zm.clearLine(e.x, e.fy + 0.3, e.z, q.state.x, q.state.y + 0.6, q.state.z)) continue;
      this.trip(e, def.fuse);
      break;
    }
    return SETTLED;
  },
  trip(e, fuse, by = null) {
    if (e.goT > 0) return;
    e.goT = fuse;
    // (whoever sets it off with a round or a blast of their own has it, if it was not theirs to be hurt by)
    if (by && this.g.match?.enemies(by, e.ownerRef)) e.ownerRef = by;
    this.g.sound(SOUND.METAL_HIT, e.x, e.y + 0.2, e.z, 30);
  },
  burst(e, def) {
    const clay = e.ptype === PROJ.CLAYMORE, fx = -Math.sin(e.yaw || 0), fz = -Math.cos(e.yaw || 0);
    e.gone = true;
    this.explode(e.x + (clay ? fx * 0.4 : 0), clay ? e.fy + 0.35 : e.y, e.z + (clay ? fz * 0.4 : 0), def.radius, {
      zombies: def.damage, kind: 0, owner: e.ownerRef, weapon: PROJ_ITEM[e.ptype], noise: def.noise, mark: true,
      share: (h) => {
        const dx = h.state.x - e.x, dz = h.state.z - e.z, d = Math.hypot(dx, dz) || 1;
        if (clay) return (fx * dx + fz * dz) / d > WIDE - 0.12 ? 1 : d < 1.2 ? 0.35 : 0;
        return h.state.crouch === 2 ? 0 : h.state.crouch ? 0.55 : 1;
      },
    });
  },
  // a blast sets off what is in it
  setOff(x, y, z, r) {
    for (const e of this.g.projectiles) if (isCharge(e) && !e.gone && !(e.goT > 0) && Math.hypot(e.x - x, e.y - y, e.z - z) < r * 0.6) this.trip(e, 0.12);
  },
  // a round along this line, as far as it got: one that passes through a charge sets it off
  shotAtCharge(p, ox, oy, oz, dx, dy, dz, far) {
    for (const e of this.g.projectiles) {
      if (!isCharge(e) || e.gone) continue;
      const cx = e.x - ox, cy = e.y + (e.ptype === PROJ.CLAYMORE ? 0.12 : 0.05) - oy, cz = e.z - oz, t = cx * dx + cy * dy + cz * dz;
      if (t > 0.3 && t < far + 0.2 && Math.hypot(cx - dx * t, cy - dy * t, cz - dz * t) < SIZE) this.trip(e, 0.05, p);
    }
  },
};
