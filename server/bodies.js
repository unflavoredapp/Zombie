// What the fight needs to know of bodies whoever they belong to: is the line between two points open, what a blast does to somebody it
// throws, the way between the two levels of a map (for the bots). What is left on this branch of the campaign's horde (Game.zm): there is
// nobody but people in a match, so everything that asks for the dead near a spot finds none.
import { COL, raycastWorld, footprintContains } from '../shared/collision.js';

const _ray = { t: -1, col: null, terrain: false };
const _dir = { x: 0, z: 0 };

/** The height on somebody a blow is aimed at, over their feet */
export const strikeHeight = (s) => (s.downed ? 0.3 : s.crouch ? 0.6 : 0.9);

/** Is the line of a blow open: nothing solid in between */
export function strikeOpen(world, ox, oy, oz, tx, ty, tz) {
  const dx = tx - ox, dy = ty - oy, dz = tz - oz;
  const l = Math.hypot(dx, dy, dz) || 1;
  raycastWorld(world, ox, oy, oz, dx / l, dy / l, dz / l, l, _ray);
  const c = _ray.col;
  return !c || !!(c.flags & COL.HUMANPASS && footprintContains(c, tx, tz));
}

export class Bodies {
  constructor(game) {
    this.g = game;
  }
  clearLine(ox, oy, oz, tx, ty, tz) {
    const dx = tx - ox, dy = ty - oy, dz = tz - oz;
    const l = Math.hypot(dx, dy, dz) || 1;
    raycastWorld(this.g.world, ox, oy, oz, dx / l, dy / l, dz / l, l - 0.5, _ray, COL.NOBLOCK | COL.NOBULLET);
    return _ray.t < 0;
  }
  // thrown off their feet, away from (x, z)
  knock(p, x, z, power, up, stun) {
    const s = p.state;
    if ((s.drive || s.pass) && this.g.vehicles.onKnock(p, x, z, power)) return;
    const dx = s.x - x, dz = s.z - z;
    const l = Math.hypot(dx, dz) || 1;
    s.vx += (dx / l) * power;
    s.vz += (dz / l) * power;
    s.vy = Math.max(s.vy, up);
    s.onGround = 0;
    s.stunT = Math.max(s.stunT, stun || 0);
  }
  // the way for e to somewhere on the other level (tu: is that the lower one), or on the lower one itself: a unit vector, or null
  wayBetween(e, tx, tz, tu) {
    const g = this.g;
    const mn = g.mineNav;
    if (!mn) return null;
    if (e.under && tu) return mn.dir(e.x, e.z, tx, tz, _dir) ? _dir : null;
    const p = e.under ? mn.between(e.x, e.z, tx, tz).portal : mn.between(tx, tz, e.x, e.z).portal;
    const [near, far] = e.under ? [p.in, p.out] : [p.out, p.in];
    let a = far;
    const q = p.p;
    const s = (e.x - q.x) * q.dx + (e.z - q.z) * q.dz;
    if (s < -3.6 || s > 3.1 || Math.abs((e.z - q.z) * q.dx - (e.x - q.x) * q.dz) > 2.2) {
      if (e.under ? mn.dir(e.x, e.z, near.x, near.z, _dir) : g.nav.flowDir(p.key, e.x, e.z, _dir, e.y)) return _dir;
      a = near;
    }
    const l = Math.hypot(a.x - e.x, a.z - e.z) || 1;
    _dir.x = (a.x - e.x) / l;
    _dir.z = (a.z - e.z) / l;
    return _dir;
  }
  forNear() {}
  noise() {}
  releaseLink() {}
  answerShot() {}
  spotStruck() {}
  spotHit() {}
  throwOff() {}
  setWorld() {}
  save() {
    return null;
  }
  load() {}
}
