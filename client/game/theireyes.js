// What somebody else saw, for whoever looks out of their eyes (killcam.js: the kill cam, a teammate watched; matchreplay.js: the replays at a match's end).
// All there is of them is where they stood and which way they looked, twenty times a second. Between those the look goes round as a hand moves it, and the
// rest is put back as our own camera has it (game/view.js updateCamera): the stride, a step up, a landing, the lean into a step to the side, and the gun's
// climb and the punch of every round.
import { EYE_HEIGHT, EYE_HEIGHT_CROUCH, EYE_HEIGHT_PRONE, SERVER_TICK_RATE } from '../../shared/constants.js';
import { stepClimb, punchAt } from './aimview.js';

const WIDE = 1.5; // ticks either side that the look is drawn from
const TAPS = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((u) => [u * WIDE, Math.exp(-2.2 * u * u)]);
const LAND = 14; // the spring a landing dips the view on
const _p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0 };
const _q = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
const turnOf = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// where samples have them looking at t, without the corner there is at every one: { yaw, pitch }
export function lookAt(samples, t, out) {
  samples.sample(t, _q);
  const { yaw, pitch } = _q;
  let dy = 0, dp = 0, sum = 0;
  for (const [o, w] of TAPS) {
    samples.sample(t + o, _q);
    dy += turnOf(_q.yaw, yaw) * w;
    dp += (_q.pitch - pitch) * w;
    sum += w;
  }
  out.yaw = yaw + dy / sum;
  out.pitch = pitch + dp / sum;
  return out;
}

export class TheirEyes {
  constructor(game) {
    this.g = game;
    this.reset();
  }
  reset() {
    this.eye = this.y = this.yaw = this.pitch = null;
    this.climb = this.climbTo = this.bob = this.roll = this.dip = this.dipV = this.fall = this.speed = 0;
    this.shotT = 9;
    this.turned = [0, 0];
    this.g.punch = 0; // (what was left of our own last round)
    this.g.lensKick = 0;
  }
  // a round of theirs (game/shots.js remoteShot)
  shot(def, ev, aim) {
    if (def.melee || def.flame) return;
    this.climbTo = ev.recoilPitch || 0;
    this.shotT = 0;
    this.hold = Math.max(0.12, (def.rate || 0.1) * 1.3); // (as long as the next may still follow)
    this.g.punchView(def, aim);
  }
  // the camera where they had it at tick t. how: { crouch, prone, aim, and air where it is known }
  put(cam, samples, t, how, dt) {
    const g = this.g, still = dt <= 0;
    samples.sampleSmooth(t, _p, 0);
    const speed = Math.min(9, Math.hypot(_p.vx, _p.vz) * SERVER_TICK_RATE);
    this.speed += (speed - this.speed) * Math.min(1, dt * 10);
    const air = how.air ?? Math.abs(_p.vy) * SERVER_TICK_RATE > 3.4; // (nothing says so of whoever is only seen: faster than any stair is taken)
    const eye = how.prone ? EYE_HEIGHT_PRONE : how.crouch ? EYE_HEIGHT_CROUCH : EYE_HEIGHT;
    this.eye = this.eye === null ? eye : this.eye + (eye - this.eye) * Math.min(1, dt * 11);
    // (a step or a stair is come up in a tenth of a second; what is jumped or fallen is as it was)
    if (this.y === null || air || Math.abs(_p.y - this.y) > 1.2) this.y = _p.y;
    else this.y += (_p.y - this.y) * (1 - Math.exp(-dt * 18));
    // down again: the knees give, by how hard it was
    if (air) this.fall = Math.max(0, -_p.vy * SERVER_TICK_RATE);
    else if (this.fall) {
      this.dipV += 0.12 * Math.min(1, (this.fall / 9) ** 2) * LAND * Math.E;
      this.fall = 0;
    }
    const a = (this.dipV + LAND * this.dip) * dt, e = Math.exp(-LAND * dt);
    this.dip = Math.min(0.12, (this.dip + a) * e);
    this.dipV = (this.dipV - LAND * a) * e;
    const bobbed = g.settings.viewBob === false ? 0 : 1;
    if (!air && this.speed > 0.5) this.bob += dt * this.speed * 1.9;
    const bob = Math.sin(this.bob * 2) * 0.035 * Math.min(1, this.speed / 5) * (how.aim ? 0.45 : 1) * bobbed;
    lookAt(samples, t, _p);
    this.shotT += dt;
    this.climb = stepClimb(this.climb, this.shotT < (this.hold || 0) ? this.climbTo : 0, dt);
    const side = (_p.vx * Math.cos(_p.yaw) - _p.vz * Math.sin(_p.yaw)) * SERVER_TICK_RATE;
    this.roll += (Math.max(-1, Math.min(1, side / 6)) * -0.013 * (how.aim ? 0.4 : 1) * bobbed - this.roll) * Math.min(1, dt * 8);
    // (how the look has turned since the last frame: the hands trail it, as our own do)
    if (!still) this.turned = [-turnOf(_p.yaw, this.yaw ?? _p.yaw), (this.pitch ?? _p.pitch) - _p.pitch];
    [this.yaw, this.pitch] = [_p.yaw, _p.pitch];
    const shake = g.effects.shake * 0.03 * (g.settings.cameraShake ?? 1), r = () => (Math.random() - 0.5) * shake; // (a blast near by)
    cam.position.set(_p.x, this.y + this.eye + bob - this.dip, _p.z);
    cam.rotation.set(_p.pitch + this.climb + g.punch * punchAt(g.punchT / g.punchLen) + r(), _p.yaw + r(), this.roll);
  }
}
