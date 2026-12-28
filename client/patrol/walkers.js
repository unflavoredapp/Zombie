// People on the pavements of the city: nobody in particular, going round a block, on the phone, waiting for somebody. They are nobody's business but the
// picture's: made here, seen only near by, a handful of bodies lent to whoever is nearest. When there is shooting they run.
import { mulberry32 } from '../../shared/rng.js';
import { KERB } from '../../shared/patrol/city.js';
import { Body, CIVIL } from './folk.js';
import { settle } from './people.js';

const N = 190, BODIES = 13, SEE = 95;

export class Walkers {
  constructor(scene, world) {
    this.scene = scene;
    this.Y = world.arena.level + KERB;
    const rng = (this.rng = mulberry32(99)), B = world.patrol.blocks.filter((b) => b.kind !== 'yard' && b.x1 - b.x0 > 20);
    this.l = Array.from({ length: N }, (_, i) => {
      const b = B[Math.floor(rng() * B.length)], e = 1.9 + rng() * 1.1, key = CIVIL[Math.floor(rng() * CIVIL.length)];
      return { b, e, key, w: b.x1 - b.x0 - e * 2, d: b.z1 - b.z0 - e * 2, s: rng() * 400, v: (0.95 + rng() * 0.6) * (rng() < 0.5 ? 1 : -1), x: 0, z: 0, yaw: 0, rest: 0, p: { id: i, kind: 3, f: key.includes('female') ? 1 : 0, pose: 0, v: 0, phone: rng() < 0.16 ? 1 + (rng() < 0.5) : 0, mood: 'quiet' } };
    });
    this.bodies = [];
  }
  // round the block: where s metres along it is
  at(w) {
    const L = (w.w + w.d) * 2, x0 = w.b.x0 + w.e, z0 = w.b.z0 + w.e;
    let s = ((w.s % L) + L) % L;
    if (s < w.w) return [x0 + s, z0, 1, 0];
    if ((s -= w.w) < w.d) return [x0 + w.w, z0 + s, 0, 1];
    if ((s -= w.d) < w.w) return [x0 + w.w - s, z0 + w.d, -1, 0];
    return [x0, z0 + w.d - (s - w.w), 0, -1];
  }
  // w is somebody now: another comes along elsewhere
  away(w) {
    if (w.body) (w.body.w = null), (w.body.body.object.visible = false), (w.body = null);
    w.s += (w.w + w.d) * (0.8 + this.rng() * 0.4);
  }
  update(dt, eye, time, scared) {
    const near = [];
    for (const w of this.l) {
      const run = scared && Math.hypot(w.x - eye.x, w.z - eye.z) < 80;
      if (w.rest > 0 && !run) (w.rest -= dt), (w.go = 0);
      else {
        w.go = run ? 4.2 * Math.sign(w.v) : w.v;
        w.s += w.go * dt;
        if (!run && this.rng() < dt * (w.p.phone ? 0.05 : 0.012)) w.rest = 3 + this.rng() * (w.p.phone ? 20 : 7);
      }
      const [x, z, dx, dz] = this.at(w), sg = Math.sign(w.v), to = Math.atan2(-dx * sg, -dz * sg);
      (w.x = x), (w.z = z);
      w.yaw += Math.atan2(Math.sin(to - w.yaw), Math.cos(to - w.yaw)) * Math.min(1, dt * 5);
      w.p.v = Math.abs(w.go);
      const d = Math.hypot(x - eye.x, this.Y - eye.y, z - eye.z);
      if (d < SEE) near.push([d, w]);
    }
    near.sort((a, b) => a[0] - b[0]);
    const want = near.slice(0, BODIES);
    for (const b of this.bodies) if (b.w && !want.some((q) => q[1] === b.w)) (b.w.body = null), (b.w = null), (b.body.object.visible = false);
    for (const [, w] of want) {
      if (w.body) continue;
      // (one of the same looks that is free, or a new one, or the one that has stood about longest)
      let b = this.bodies.find((q) => !q.w && q.body.key === w.key);
      if (!b) {
        if (this.made === time) break;
        this.made = time;
        if (this.bodies.length >= BODIES + 8) {
          const old = this.bodies.findIndex((q) => !q.w);
          if (old < 0) break;
          this.bodies.splice(old, 1)[0].body.dispose();
        }
        this.bodies.push((b = { body: new Body(this.scene, w.key), w: null, t: 0 }));
      }
      (b.w = w), (w.body = b);
      b.body.object.visible = true;
    }
    for (const [d, w] of want) {
      const b = w.body;
      if (!b) continue;
      b.body.object.position.set(w.x, this.Y, w.z);
      b.body.object.rotation.y = w.yaw;
      b.t += dt;
      if (d > 38 && b.t < 0.07) continue;
      settle(b.body, w.p, b.t, time, d > 24);
      b.t = 0;
    }
  }
  dispose() {
    for (const b of this.bodies) b.body.dispose();
  }
}
