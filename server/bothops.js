// The short way: a window with a sill to go over, a rail to drop from, a low wall. The bots' ways (nav.js) go round all of it, as the dead did;
// a person goes over. Every so often, on its way somewhere, a bot looks whether there is something near that it could jump and be well
// ahead of the way round on the far side - and does (bothands.js: straight at it, at a run, the jump held).
import { raycastWorld, groundAt } from '../shared/collision.js';
import { WATER_LEVEL } from '../shared/constants.js';

const REACH = 3.4; // m off that it sees one
const SAVES = 22; // (nav's units, ten to the metre) what it has to be shorter by
const DROP = 3.4; // m down it dares to go
const EVERY = 0.7;
const SEES = 9; // m to a window that the map tells of
const _r = { t: -1, col: null, terrain: false };
const _s = { t: -1, col: null, terrain: false };

/** What p could go over now: { x, z (which way), t (till when), by }, or null */
export function hopFor(g, p) {
  const b = p.bot, s = p.state, t = g.time;
  if (b.hop) {
    if (t < b.hop.t && !(b.hop.air && s.onGround)) {
      if (!s.onGround && s.vy < 0) b.hop.air = true;
      return b.hop;
    }
    b.hop = null;
    b.hopN = t + 1.2;
    b.wk = null;
  }
  // on its way to a window it has seen
  if (b.via) {
    const dx = b.via.x - s.x, dz = b.via.z - s.z, d = Math.hypot(dx, dz);
    if (d < 0.4 || t > b.via.t || !b.go) (b.hopN = d < 0.8 ? 0 : t + 2), (b.via = null);
    else return { x: dx / d, z: dz / d, walk: true };
  }
  if (!b.go || !s.onGround || s.drive || s.pass || s.rope || p.under || s.stamina < 12 || t < (b.hopN || 0)) return null;
  b.hopN = t + EVERY * (0.7 + g.rng() * 0.6);
  // (out on a balcony, where no way leads: anywhere is nearer)
  const nav = g.nav, key = -1000 - p.id, here = Math.min(1e5, nav.fieldDist(key, s.x, s.z));
  // (only along a way it has worked out to where it is going, and not on the last of it)
  if (!b.at || Math.hypot(b.at.x - b.tx, b.at.z - b.tz) > 3 || !(here > SAVES + 30)) return null;
  let best = null, bv = here - SAVES;
  const w = g.world;
  for (let k = 0; k < 8; k++) {
    const a = k * 0.7854, x = Math.sin(a), z = Math.cos(a);
    raycastWorld(w, s.x, s.y + 0.62, s.z, x, 0, z, REACH, _r);
    if (_r.t < 0.3 || _r.terrain || !_r.col) continue;
    const c = _r.col, top = c.y1 - s.y, at = _r.t;
    if (top < 0.55 || top > 1.32) continue;
    // (straight at it: a sill come at from the side is a wall)
    // room to go over the top of it, and through, at the knees and at the head
    let free = true;
    for (const [side, up] of [[0, 0.2], [0, 0.95], [0.3, 0.55], [-0.3, 0.55]]) {
      raycastWorld(w, s.x - z * side, s.y + top + up, s.z + x * side, x, 0, z, at + 1.9, _s);
      if (_s.t >= 0) free = false;
    }
    if (!free) continue;
    const lx = s.x + x * (at + 1.5), lz = s.z + z * (at + 1.5), y = groundAt(w, lx, lz, s.y + top + 0.3, 0.2);
    if (s.y - y > DROP || y - s.y > 1.2 || y < WATER_LEVEL - 0.3) continue;
    // (on the far side it stands on the way again: here, or a stride or two on)
    let v = Infinity;
    for (const o of [0, 0.9, 1.8]) if (!nav.isBlocked(lx + x * o, lz + z * o)) v = Math.min(v, nav.fieldDist(key, lx + x * o, lz + z * o) + o * 10);
    v += at * 10;
    if (v < bv) (bv = v), (best = { x, z, ox: s.x + x * at, oz: s.z + z * at, t: t + 0.5 + at / 3.2 + Math.max(0, s.y - y) * 0.2, by: here - v, air: false });
  }
  if (best) return (b.hop = best);
  // one a few strides off, that the map tells of (arena.sills: [x, z, which way it goes through])
  for (const [x, z, nx, nz] of w.arena?.sills || []) {
    if (Math.abs(x - s.x) > SEES || Math.abs(z - s.z) > SEES) continue;
    for (const k of [1, -1]) {
      const sx = x - nx * k * 0.95, sz = z - nz * k * 0.95, d = Math.hypot(sx - s.x, sz - s.z);
      if (d > SEES || Math.abs(groundAt(w, sx, sz, s.y + 0.5, 0.2) - s.y) > 0.8 || !nav.segClear(s.x, s.z, sx, sz)) continue;
      let v = Infinity;
      for (const o of [1.2, 2.4, 3.6]) if (!nav.isBlocked(x + nx * k * o, z + nz * k * o)) v = Math.min(v, nav.fieldDist(key, x + nx * k * o, z + nz * k * o) + o * 10);
      if (v + d * 10 + 12 < here - SAVES) {
        b.via = { x: sx, z: sz, t: t + 1 + d / 2 };
        return null;
      }
    }
  }
  return (b.hop = null);
}
