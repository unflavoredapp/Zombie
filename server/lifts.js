// The lifts of a match's map (shared/arena.js world.arena.up.lifts): a car that waits open on both floors. Whoever steps in is taken to the
// other one, with everybody else in it: the doors shut (EVT.LIFT), and what is in the car above goes below and the other way about.
import { EVT, SOUND } from '../shared/defs.js';

export const LIFT = { WAIT: 0.9, SHUT: 0.7, RIDE: 0.7 }; // s: somebody in it before the doors go, the doors, and shut after they have moved

export class Lifts {
  constructor(game) {
    this.g = game;
    this.of = null;
  }
  // which floor of lift l body s is in the car on: 1 above, 0 below, -1 not in it
  static floor(l, s) {
    const x = s.x - l.x, z = s.z - l.z;
    if (Math.abs(x * l.d[1] - z * l.d[0]) > l.r - 0.05 || Math.abs(x * l.d[0] + z * l.d[1]) > l.r - 0.15) return -1;
    if (l.stops) return l.stops.findIndex((y) => Math.abs(s.y - y) < 1.6);
    return Math.abs(s.y - l.top) < 1.6 ? 1 : Math.abs(s.y - l.low) < 1.6 ? 0 : -1;
  }
  // (a tall house's lift: ACT.LIFT, the stop somebody in it has pressed)
  ask(p, stop) {
    const k = (this.of || []).findIndex((l) => l.stops && Lifts.floor(l, p.state) >= 0);
    if (k < 0 || !p.alive || stop >= this.of[k].stops.length || this.at[k].step) return;
    if (stop !== Lifts.floor(this.of[k], p.state)) this.at[k].to = stop;
  }
  update(dt) {
    const g = this.g;
    const lifts = g.world.front?.lifts || g.world.arena?.up?.lifts;
    if (!lifts?.length) return;
    if (this.of !== lifts) {
      this.of = lifts;
      this.at = lifts.map(() => ({ t: 0, step: 0 })); // step 0 open, 1 the doors shutting, 2 there, about to open
    }
    lifts.forEach((l, k) => {
      const a = this.at[k];
      const in_ = [];
      for (const p of g.players.values()) {
        const f = p.alive ? Lifts.floor(l, p.state) : -1;
        if (f < 0) {
          if (p.rode === k) p.rode = undefined;
          continue;
        }
        in_.push([p, f]);
      }
      if (a.step === 0) {
        // (a tall house's waits to be told where)
        if (l.stops) {
          if (a.to === undefined || !in_.length) (a.to = undefined), (a.t = 0);
          else if ((a.t += dt) >= 0.35) this.go(l, k, 1);
          return;
        }
        // (who has just been brought is not taken back: not till they have been out of it)
        a.t = in_.some(([p]) => p.rode !== k) ? a.t + dt : 0;
        if (a.t >= LIFT.WAIT) this.go(l, k, 1);
      } else if ((a.t += dt) >= (a.step === 1 ? LIFT.SHUT : LIFT.RIDE)) {
        if (a.step === 2) return this.go(l, k, 0);
        for (const [p, f] of in_) {
          const s = p.state;
          s.y += l.stops ? l.stops[a.to] - l.stops[f] : f ? l.low - l.top : l.top - l.low;
          s.vy = 0;
          p.rode = k;
          p.selfSync = true;
          g.fillHistory(p);
        }
        a.step = 2;
        a.t = 0;
        a.to = undefined;
      }
    });
  }
  go(l, k, step) {
    const g = this.g;
    this.at[k].step = step;
    this.at[k].t = 0;
    for (const y of l.stops || [l.top, l.low]) g.sound(step ? SOUND.VEH_DOOR : SOUND.BIKE_BELL, l.x, y + 1.4, l.z, 18);
    g.emit((w) => {
      w.u8(EVT.LIFT);
      w.u8(k);
      w.u8(step ? 1 : 0);
    });
  }
}
