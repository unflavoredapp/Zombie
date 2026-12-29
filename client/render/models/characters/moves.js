// What a living body does on top of its walk (survivor.js poseHuman): twenty-two small movements, each added to the pose as it stands, each driven by
// what the player is really doing - setting off, stopping, turning on the spot, a jump, a landing, a shot, a reload, a gun coming up. None of them
// is played from a file and none waits for another: they are laid over each other, and fade in and out by themselves, so that no two bodies move alike.
// Nothing here changes where anybody is or what a shot strikes.
import { WEAPONS } from '../../../../shared/defs.js';
import { HIPS, SPINE, CHEST, NECK, HEAD, CLAV_L, CLAV_R, THIGH_L, THIGH_R } from './skeleton.js';
import { A } from './posekit.js';

export const MOVES = ['breathe', 'stance', 'glance', 'gun check', 'set off', 'stop', 'turn on the spot', 'walk', 'run', 'side step', 'back off', 'take off', 'in the air', 'land',
  'crouch and rise', 'crouch walk', 'recoil', 'burst', 'low ready', 'draw', 'up from a run', 'reload', 'set down'];

const { PI, sin, cos, abs, min, max, exp } = Math;
const clamp = (x, a, b) => max(a, min(b, x)), smooth = (x) => x * x * (3 - 2 * x);
const wrap = (a) => a - PI * 2 * Math.round(a / (PI * 2));
// a blow that is over in len s: up fast, down slowly (0..1); and one as long up as down
const hit = (t, len) => (t >= len ? 0 : sin(PI * (t / len) ** 0.55));
const swell = (t, len) => (t >= len ? 0 : sin((PI * t) / len));

export class Moves {
  constructor(seed) {
    this.off = (seed % 97) * 0.61;
    this.rnd = () => ((seed = (seed * 16807 + 11) % 2147483647) / 2147483647);
    this.t = 0;
    // s since each of them began
    Object.assign(this, { go: 9, halt: 9, up: 9, down: 9, duck: 9, drawn: 9, raise: 9, shot: 9, idle: 0, burst: 0, air: 0, look: 0, lookTo: 0, lookT: 0, checkT: 6 + this.rnd() * 8, check: 9, still: 1, ready: 0, side: 1 });
    this.feet = null; // which way the feet stand (world)
    this.stepT = 9;
    this.gun = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  }

  // a round has gone off
  fire(weapon) {
    this.shot = 0;
    this.idle = 0;
    this.side = this.rnd() < 0.5 ? -1 : 1;
    this.kick = clamp((WEAPONS[weapon]?.damage || 25) * (WEAPONS[weapon]?.pellets > 1 ? 5 : 1) * 0.012, 0.25, 1.3);
    this.burst = min(1, this.burst + 0.17);
  }

  step(dt, v, s, speed) {
    this.t += dt;
    for (const k of ['go', 'halt', 'up', 'down', 'duck', 'drawn', 'raise', 'shot', 'check', 'stepT']) this[k] += dt;
    const ground = s.onGround !== false, yaw = v.object.rotation.y, off = s.sit || s.swim || s.rope != null;
    // setting off, and stopping: how fast it was going counts
    const was = this.speed ?? speed;
    this.speed = was + (speed - was) * (1 - exp(-dt * 9));
    if (speed > 1.1 && !this.moving) (this.moving = true), (this.go = 0);
    else if (speed < 0.6 && this.moving) (this.moving = false), (this.halt = 0), (this.haltK = clamp(this.top / 7, 0.25, 1)), (this.top = 0);
    if (this.moving) this.top = max(speed, (this.top || 0) * exp(-dt * 2));
    // off the ground and back on it
    if (!ground && this.ground !== false) (this.up = 0), (this.air = 0);
    if (!ground) this.air += dt;
    else if (this.ground === false) (this.down = 0), (this.landK = clamp(this.air / 0.65, 0.2, 1.3));
    this.ground = ground;
    if (!!s.crouch !== !!this.low) (this.low = !!s.crouch), (this.duck = 0);
    if (v.item !== this.item) (this.item = v.item), (this.drawn = 0);
    if (!s.sprint && this.ran) this.raise = 0;
    this.ran = !!s.sprint;
    this.burst *= exp(-dt * (this.shot > 0.2 ? 5 : 0.4));
    const calm = !this.moving && ground && !s.prone && !off && !s.dead;
    const k = 1 - exp(-dt * 6);
    this.still += ((calm ? 1 : 0) - this.still) * k;
    this.idle = calm && this.shot > 1.5 && !s.reloading ? this.idle + dt : 0;
    // the gun comes down a little when there has been nothing to shoot at, and up at once for the first round
    const low = this.shot > 3 && !s.reloading && !s.crouch && !s.prone && abs(s.pitch || 0) < 0.3 && this.idle > 2 ? 1 : 0;
    this.ready += (low - this.ready) * (1 - exp(-dt * (low ? 2.2 : 14)));
    // looking about
    if (this.idle > 1.5) {
      if ((this.lookT -= dt) < 0) (this.lookT = 1.1 + this.rnd() * 2.6), (this.lookTo = this.rnd() < 0.35 ? 0 : (this.rnd() - 0.5) * 1.35);
      if ((this.checkT -= dt) < 0) (this.checkT = 9 + this.rnd() * 12), (this.check = 0);
    } else (this.lookTo = 0), (this.check = 9);
    this.look += (this.lookTo - this.look) * (1 - exp(-dt * 4.5));
    // the feet stay where they stand while the body turns over them, until they have to come round: a step or two
    if (this.feet === null || !calm) this.feet = this.feet === null || off ? yaw : yaw + wrap(this.feet - yaw) * exp(-dt * 12);
    else {
      const d = wrap(this.feet - yaw), turning = abs(wrap(yaw - (this.yaw ?? yaw))) / max(dt, 1e-3);
      this.rest = turning < 0.4 ? (this.rest || 0) + dt : 0;
      if (this.stepT > 0.36 && (abs(d) > 0.8 || (abs(d) > 0.2 && this.rest > 0.45))) (this.stepT = 0), (this.stepBy = d), (this.lead = d < 0 ? 0 : 1);
      if (this.stepT < 0.36) this.feet = yaw + wrap(this.feet - yaw) * (1 - smooth(clamp(this.stepT / 0.36, 0, 1)) * 0.45);
      if (abs(wrap(this.feet - yaw)) > 1.25) this.feet = yaw + Math.sign(wrap(this.feet - yaw)) * 1.25;
    }
    this.yaw = yaw;
  }

  // the trunk and the legs, before the head is set to look where they aim
  body(p, v, s, speed) {
    const P = v.P, at = v.nb * 4, t = this.t + this.off, ph = v.phase, sn = sin(ph), cs = cos(ph);
    const u = 1 - max(v.sitW, v.proneW, v.swimW), up = u * (1 - v.airW), cr = v.crouchW, run = v.runW, mv = clamp(speed / 1.2, 0, 1), still = this.still * u;
    if (u < 0.02) return;
    // a leg's thigh and knee by so much, the foot kept flat, the body let down as far as its legs are bent
    const reach = () => {
      let e = -9;
      for (const th of [THIGH_L, THIGH_R]) e = max(e, P.thighLen * cos(p[th * 4]) * cos(p[th * 4 + 2]) + P.shinLen * cos(p[th * 4] + p[(th + 1) * 4]));
      return e;
    };
    const leg = (th, dt, dk, splay = 0, flat = 0.9) => (A(p, th, dt, 0, th === THIGH_L ? -splay : splay), A(p, th + 1, dk, 0, 0), A(p, th + 2, -(dt + dk) * flat, 0, 0));
    const before = reach();

    // set down: over what is put on the ground, a knee well bent, and up again
    const sd1 = v.pulseSet < 1 ? smooth(clamp(sin(PI * v.pulseSet ** 0.8), 0, 1)) * up : 0;
    if (sd1 > 0) {
      A(p, SPINE, -0.5 * sd1, -0.1 * sd1, 0), A(p, CHEST, -0.22 * sd1, 0, 0);
      leg(THIGH_L, 1.15 * sd1 * (1 - cr * 0.6), -1.5 * sd1 * (1 - cr * 0.6)), leg(THIGH_R, 0.25 * sd1 * (1 - cr * 0.6), -1.35 * sd1 * (1 - cr * 0.6), 0, 0.5);
    }
    // breathe
    const br = sin(t * 1.7) * (1 - mv * 0.6) * u;
    A(p, CHEST, 0.018 * br, 0, 0);
    A(p, CLAV_L, 0, 0, -0.03 * br), A(p, CLAV_R, 0, 0, 0.03 * br);
    // stance: a foot forward, the knees not locked, the weight going over from one leg to the other
    const st = still * (1 - cr), sway = sin(t * 0.47) * 0.6 + sin(t * 0.83 + 2) * 0.4;
    leg(THIGH_L, 0.3 * st, (-0.28 - 0.06 * max(0, sway)) * st, 0.1 * st);
    leg(THIGH_R, -0.17 * st, (-0.12 - 0.08 * max(0, -sway)) * st, 0.12 * st);
    p[at] += 0.022 * sway * st;
    A(p, HIPS, 0, 0.1 * st, 0.035 * sway * st);
    A(p, SPINE, -0.03 * st, -0.1 * st, -0.045 * sway * st);
    // set off: the weight thrown forward over a pushing leg
    const go = hit(this.go, 0.34) * up;
    A(p, SPINE, -0.16 * go, 0, 0), A(p, CHEST, -0.06 * go, 0, 0);
    leg(THIGH_L, 0.18 * go, -0.3 * go);
    // stop: it runs on over the legs, and they take it
    const halt = hit(this.halt, 0.46) * (this.haltK || 0) * up;
    A(p, SPINE, 0.17 * halt, 0, 0.04 * halt);
    leg(THIGH_L, 0.42 * halt, -0.62 * halt, 0.04 * halt), leg(THIGH_R, 0.16 * halt, -0.42 * halt, 0.05 * halt);
    // turn on the spot: the legs a while behind the shoulders, then stepping round, one foot and the other
    const d = clamp(wrap((this.feet ?? 0) - v.object.rotation.y), -1.25, 1.25) * still;
    A(p, HIPS, 0, d, 0), A(p, SPINE, 0, -d * 0.45, 0), A(p, CHEST, 0, -d * 0.55, 0);
    if (this.stepT < 0.36) {
      const a = swell(this.stepT, 0.2) * still, b = swell(max(0, this.stepT - 0.16), 0.2) * still, [one, two] = this.lead ? [THIGH_R, THIGH_L] : [THIGH_L, THIGH_R];
      leg(one, 0.34 * a, -0.62 * a, 0.03 * a, 0.6), leg(two, 0.34 * b, -0.62 * b, 0.03 * b, 0.6);
    }
    // walk: the hips drop to the leg that swings and go round with it, the shoulders the other way
    const walk = mv * (1 - run) * (1 - cr) * up;
    A(p, HIPS, 0, 0.05 * sn * walk, 0.055 * cs * walk);
    A(p, SPINE, 0.018 * cos(ph * 2) * walk, -0.05 * sn * walk, -0.05 * cs * walk);
    A(p, CHEST, 0, -0.03 * sn * walk, -0.022 * cs * walk);
    p[at] += 0.018 * cs * walk;
    // run: all of that more, the shoulders working, the trunk pressed down over each landing
    const r = run * mv * up;
    A(p, HIPS, 0, 0.09 * sn * r, 0.075 * cs * r);
    A(p, SPINE, (-0.03 + 0.045 * cos(ph * 2 + 0.6)) * r, -0.12 * sn * r, -0.06 * cs * r);
    A(p, CHEST, 0, -0.08 * sn * r, -0.03 * cs * r);
    A(p, CLAV_L, 0, 0.1 * sn * r, 0.06 * cs * r), A(p, CLAV_R, 0, 0.1 * sn * r, 0.06 * cs * r);
    p[at + 1] += 0.018 * cos(ph * 2 + 2.4) * r;
    // side step: the feet go apart and together, the shoulder dips the way it goes
    const m = v._m || { f: 0, r: 0 }, sd = clamp(m.r / 4, -1, 1) * mv * up * (1 - run);
    A(p, THIGH_L, 0, 0, -0.13 * abs(sd) * (0.5 + 0.5 * sn)), A(p, THIGH_R, 0, 0, 0.13 * abs(sd) * (0.5 - 0.5 * sn));
    A(p, SPINE, 0, 0, -0.05 * sd), A(p, CHEST, 0, 0, -0.035 * sd);
    // back off: sat back into the hips, the knees kept bent
    const bk = (v.mBack < 0 ? 1 : 0) * mv * up * (1 - run);
    this.bk = (this.bk || 0) + (bk - (this.bk || 0)) * 0.15;
    A(p, SPINE, -0.07 * this.bk, 0, 0);
    leg(THIGH_L, 0.14 * this.bk, -0.26 * this.bk), leg(THIGH_R, 0.14 * this.bk, -0.26 * this.bk);
    // take off: straight out of the legs, toes last; and in the air, one leg ahead of the other, coming together to land
    const off = hit(this.up, 0.26) * u;
    A(p, SPINE, 0.12 * off, 0, 0), A(p, CHEST, 0.08 * off, 0, 0);
    A(p, THIGH_R, -0.55 * off, 0, 0), A(p, THIGH_R + 1, 0.4 * off, 0, 0), A(p, THIGH_R + 2, -0.6 * off, 0, 0);
    const fly = v.airW * u, open = clamp(1 - this.air / 0.6, -0.35, 1) * clamp(speed / 4, 0.25, 1);
    A(p, THIGH_L, 0.3 * fly * open, 0, -0.05 * fly), A(p, THIGH_R, -0.45 * fly * open, 0, 0.07 * fly), A(p, THIGH_R + 1, -0.35 * fly * open, 0, 0);
    A(p, SPINE, -0.09 * fly, 0, 0.03 * sin(t * 5) * fly);
    // land: down into the knees and up again, by how long the fall was
    const dn = hit(this.down, 0.5) * (this.landK || 0) * u;
    leg(THIGH_L, 0.62 * dn, -1.12 * dn, 0.05 * dn), leg(THIGH_R, 0.5 * dn, -1.0 * dn, 0.06 * dn);
    A(p, SPINE, -0.24 * dn, 0, 0), A(p, CHEST, -0.1 * dn, 0, 0);
    // crouch and rise: the trunk goes first, over the knees, both ways
    const dk = hit(this.duck, 0.36) * up;
    A(p, SPINE, (this.low ? -0.2 : -0.14) * dk, 0, 0), A(p, CHEST, -0.06 * dk, 0, 0.03 * dk);
    // crouch walk: a waddle from knee to knee
    const wd = cr * mv * up;
    A(p, HIPS, 0, 0.07 * sn * wd, 0.085 * cs * wd), A(p, SPINE, 0, -0.07 * sn * wd, -0.075 * cs * wd);
    p[at + 1] += 0.02 * cos(ph * 2) * wd;
    // recoil: into the shoulder, and through it into the back and the hips
    const k = hit(this.shot, 0.2) * (this.kick || 0) * u;
    A(p, CHEST, 0.06 * k, -0.085 * k, 0.02 * k * this.side), A(p, SPINE, 0.04 * k, -0.03 * k, 0), A(p, CLAV_R, 0, -0.12 * k, 0.07 * k);
    // burst: leaned into, the feet set wider
    const b = this.burst * up;
    A(p, SPINE, -0.11 * b, 0, 0), A(p, CHEST, -0.05 * b, 0, 0);
    if (still > 0.05) leg(THIGH_L, 0.12 * b * still, -0.2 * b * still, 0.03 * b * still), leg(THIGH_R, -0.1 * b * still, -0.06 * b * still, 0.03 * b * still);
    // reload: bent over it a little, the knees giving
    const rl = v.reloadW * up;
    A(p, SPINE, -0.07 * rl, 0, 0.03 * sin(t * 3) * rl);
    leg(THIGH_L, 0.1 * rl, -0.2 * rl), leg(THIGH_R, 0.1 * rl, -0.2 * rl);

    if (fly < 0.5) p[at + 1] += (reach() - before) * (1 - fly);

    // ---- and what the gun does meanwhile, in the shoulder's frame (solveArms adds it)
    const G = this.gun, long = v.hold === 1;
    const dw = this.drawn < 0.45 ? 1 - smooth(this.drawn / 0.45) : 0; // (draw: up from the hip)
    const ra = swell(this.raise, 0.3) * (1 - run); // (up from a run: over its mark, and back)
    const ck = this.check < 1.7 ? smooth(min(1, this.check / 0.3)) * smooth(min(1, (1.7 - this.check) / 0.35)) : 0; // (gun check: turned over and looked at)
    this.checkW = ck;
    const lr = this.ready * still * (1 - ck);
    G.x = -0.02 * ck + 0.006 * this.side * k;
    G.y = -0.24 * dw * u - 0.05 * lr - 0.05 * dn - 0.03 * dk + 0.03 * fly + 0.004 * br + 0.05 * ck - 0.03 * halt;
    G.z = 0.05 * dw + 0.035 * k + 0.05 * ck + 0.02 * lr;
    G.rx = -0.85 * dw - (long ? 0.34 : 0.45) * lr + 0.1 * ra + 0.07 * k - 0.12 * dn + 0.05 * fly + 0.2 * ck + 0.05 * halt + 0.012 * b * sin(t * 47);
    G.ry = 0.25 * dw + 0.14 * lr + 0.4 * ck + 0.012 * b * sin(t * 39 + 1) + 0.015 * k * this.side;
    G.rz = 0.2 * dw + (long ? 0.62 : 0.4) * ck + 0.05 * k * this.side - 0.03 * walk * sn;
  }

  // the head, after it has been set
  head(p, v) {
    const u = 1 - max(v.sitW, v.swimW), l = this.look * this.still * u * (1 - (this.checkW || 0)), ck = (this.checkW || 0) * u, rl = v.reloadW * u;
    // glance: the neck begins it, the eyes are there first
    A(p, NECK, 0, l * 0.4, 0), A(p, HEAD, -0.05 * abs(l), l * 0.6, -0.06 * l);
    // (down at the gun: checking it, and at the magazine as it goes in)
    A(p, HEAD, -0.32 * ck - 0.2 * rl, 0.12 * ck + 0.16 * rl, 0.08 * ck);
    const k = hit(this.shot, 0.16) * (this.kick || 0) * u, dn = hit(this.down, 0.4) * (this.landK || 0) * u;
    A(p, HEAD, 0.05 * k - 0.16 * dn, 0.02 * k * this.side, 0);
    // level on the move: what the trunk does, the head takes back
    const w = clamp((this.speed || 0) / 4, 0, 1) * (1 - v.airW) * u;
    A(p, NECK, 0, 0.05 * sin(v.phase) * w, 0.03 * cos(v.phase) * w);
  }
}
