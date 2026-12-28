// Shells on the ground two sides are fighting over (Conquest): a ranging round, then a salvo about it, never right on top of a person. They open walls,
// throw up dust nobody sees through, and make everybody keep their heads down for a moment. And the bots' own rockets (rocket).
import { ITEM, KILLER, PROJ, SOUND } from '../shared/defs.js';
import { eyeHeight } from '../shared/playersim.js';

const EVERY = [38, 70]; // s between two
const SHELLS = [6, 9];
const SPREAD = [7, 32]; // m from what they are aimed at
const CLEAR = 9; // m from any person that one is put, at the least
const SHELL = { radius: 5, damage: 0 };
const HIT = { r: 5, hp: 95 }; // what one does to whoever is by it
const DUST = { r: 5.5, s: 7 }; // m, s: no bot sees through it
const SHOOK = 20; // m within which a bot loses its head for a moment
export const TUBE = { radius: 3.4, damage: 110, speed: 52, every: 9 /* s between two of a side's */, again: 28 /* ...and of one bot's */ };

export class Barrage {
  constructor(match) {
    this.m = match;
    this.g = match.g;
    this.clear();
  }
  clear() {
    this.next = this.g.time + 45;
    this.shells = [];
    this.dust = [];
    this.tubeT = [0, 0];
  }
  update() {
    const g = this.g, m = this.m, t = g.time;
    while (this.dust.length && this.dust[0].t < t) this.dust.shift();
    if (m.over) return;
    if (t > this.next) this.order();
    for (let k = this.shells.length - 1; k >= 0; k--) if (t >= this.shells[k].t) this.fall(this.shells.splice(k, 1)[0]);
  }
  // on the flag that is being fought over, if there is anybody there and it is under the sky
  order() {
    const g = this.g, m = this.m, rnd = (a) => a[0] + g.rng() * (a[1] - a[0]);
    this.next = g.time + 12;
    const f = m.flags[m.hot];
    if (!f || f.under) return;
    let n = 0;
    for (const p of g.players.values()) if (p.alive && Math.hypot(p.state.x - f.x, p.state.z - f.z) < 55) n++;
    if (n < 5) return;
    this.next = g.time + rnd(EVERY);
    const count = Math.round(rnd(SHELLS));
    for (let i = 0; i < count; i++) {
      const a = g.rng() * 6.283, r = rnd(SPREAD);
      this.shells.push({ x: f.x + Math.sin(a) * r, z: f.z + Math.cos(a) * r, t: g.time + (i ? 2.2 + i * (0.35 + g.rng() * 0.75) : 0) });
    }
  }
  fall(q) {
    const g = this.g;
    for (const p of g.players.values()) {
      if (p.bot || !p.alive) continue;
      const dx = q.x - p.state.x, dz = q.z - p.state.z, d = Math.hypot(dx, dz);
      if (d < CLEAR) (q.x = p.state.x + (d > 0.1 ? dx / d : 1) * CLEAR), (q.z = p.state.z + (d > 0.1 ? dz / d : 0) * CLEAR);
    }
    const y = Math.max(g.world.heightAt(q.x, q.z), g.world.arena.level) + 85;
    const e = g.combat.spawnProjectile(PROJ.ROCKET, null, q.x - 14, y, q.z - 6, 11, -66, 4.7, { grav: 0, range: 140 });
    if (e) (e.charge = SHELL), (e.shell = true);
  }
  // something has gone up at (x, y, z), whatever it was
  burst(x, y, z, radius, shell) {
    const g = this.g;
    if (radius >= 3) this.dust.push({ x, y: y + 1, z, r: Math.min(DUST.r, radius * 1.15), t: g.time + DUST.s * Math.min(1, radius / 5) });
    for (const p of g.players.values()) {
      if (!p.alive) continue;
      const d = Math.hypot(p.state.x - x, p.state.y + 1 - y, p.state.z - z);
      if (shell && d < HIT.r && g.zm.clearLine(x, y + 0.4, z, p.state.x, p.state.y + 1, p.state.z)) g.damagePlayer(p, HIT.hp * (1 - d / HIT.r), { kind: KILLER.WORLD, x, z });
      if (p.bot && d < SHOOK) p.bot.shookT = g.time + (1 - d / SHOOK) * 1.6 + 0.5 + g.rng() * 0.6;
    }
  }
  // is there dust between two spots?
  hides(ax, ay, az, bx, by, bz) {
    if (!this.dust.length) return false;
    const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz || 1;
    for (const c of this.dust) {
      const k = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.y - ay) * dy + (c.z - az) * dz) / l2));
      if (Math.hypot(ax + dx * k - c.x, ay + dy * k - c.y, az + dz * k - c.z) < c.r * 0.75) return true;
    }
    return false;
  }
  // A bot with a tube over its shoulder, at somebody it sees or knows of: for the wall by them, not for their chest
  rocket(p, at, person) {
    const g = this.g, b = p.bot, s = p.state, t = g.time;
    if (this.m.over || t < this.tubeT[p.team] || t < (b.tubeT || 0)) return false;
    const d = Math.hypot(at.x - s.x, at.z - s.z);
    if (d < 20 || d > 95 || g.rng() > 0.12) return false;
    const y0 = s.y + eyeHeight(s) - 0.05;
    const miss = person ? 3.2 + g.rng() * 2.5 : g.rng() * 2, side = g.rng() * 6.283;
    const ex = at.x + Math.sin(side) * miss - s.x, ey = (at.y ?? s.y) + 0.5 - y0, ez = at.z + Math.cos(side) * miss - s.z, l = Math.hypot(ex, ey, ez);
    if (!g.zm.clearLine(s.x, y0, s.z, s.x + (ex / l) * 7, y0 + (ey / l) * 7, s.z + (ez / l) * 7)) return false; // (not into the wall before its nose)
    this.tubeT[p.team] = t + TUBE.every * (0.7 + g.rng() * 0.8);
    b.tubeT = t + TUBE.again;
    const v = TUBE.speed, e = g.combat.spawnProjectile(PROJ.ROCKET, p, s.x + (ex / l) * 0.9, y0 + (ey / l) * 0.9, s.z + (ez / l) * 0.9, (ex / l) * v, (ey / l) * v, (ez / l) * v, { grav: 0, range: 150 });
    if (!e) return false;
    e.charge = TUBE;
    p.tdm.shotT = t;
    g.sound(SOUND.RPG, s.x, y0, s.z, 160);
    return true;
  }
}
