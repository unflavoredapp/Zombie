// The two hands at the bomb, in first person: arming it (the case set down, its lid up, a code typed, the guard flipped and the switch thrown) and undoing it
// (each wire picked out between finger and thumb, the cutters brought round it, squeezed). They are the hands the guns are held in, on the same arms, but
// bent finger by finger every frame (handmodel.js LiveHand).
//
// Everything is in the case's own space (bombkit.js), so a finger is put on a key by saying which. A hand's part is a list of keys: at time t, this
// point of it (at: 'tip' the end of the forefinger, 'pinch' between it and the thumb, 'grip' the middle of the palm's hold, 'jaws' the cutters')
// is at p, the fingers lying along f with the palm facing n, bent as `pose`. Between two keys the wrist goes along an arc (`up`).
import * as THREE from 'three';
import { BombKit, Cutters, CASE, GUARD, OPEN, keyAt, wireTop, CUT_OPEN, CUT_SHUT } from './bombkit.js';
import { VMArm, ARM_L1, ARM_L2, THUMB_MCP, poseDigits } from './weapons/hands.js';
import { LiveHand, handReady, handMaterial, whenHand } from './weapons/handmodel.js';
import { handQ } from './weapons/parts.js';
import { ikTwoBone } from './skinning.js';
import { SND, DOING } from '../../../shared/bomb.js';

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const ramp = (a, b, t) => smooth((t - a) / (b - a));
const SHOULDER = { 1: new THREE.Vector3(0.21, -0.3, 0.06), [-1]: new THREE.Vector3(-0.21, -0.3, 0.06) };
const POLE = { 1: new THREE.Vector3(1, -0.62, 0.35), [-1]: new THREE.Vector3(-1, -0.62, 0.35) };
// where the case is before the eye, and how far it is tipped toward it
export const VIEW = { x: 0, y: -0.15, z: -0.375, pitch: 0.88 };

// ---------------------------------------------------------------- the ways the fingers are bent (as hands.js HAND_POSES)
const P = {
  // on the side of the case, holding it
  side: { curl: [[0.07, 0.14, 0.1], [0.05, 0.13, 0.1], [0.07, 0.14, 0.1], [0.1, 0.18, 0.12]], spread: 0.03, thumb: [[0.12, -0.72, -0.69], [0.02, -0.92, -0.38]], center: [-0.02, -0.095, 0] },
  flat: { curl: [[0.22, 0.34, 0.22], [0.2, 0.34, 0.24], [0.24, 0.36, 0.24], [0.3, 0.4, 0.26]], spread: 0.05, thumb: [[-0.3, -0.62, -0.72], [-0.12, -0.86, -0.5]], center: [-0.02, -0.095, 0] },
  // under the lid's edge
  hook: { curl: [[0.55, 0.95, 0.6], [0.55, 1.0, 0.62], [0.6, 1.0, 0.62], [0.7, 0.95, 0.6]], spread: 0.02, thumb: [[-0.62, -0.5, -0.6], [-0.75, -0.62, 0.1]], center: [-0.05, -0.115, 0] },
  // the forefinger out, the rest folded away
  point: { curl: [[0.16, 0.34, 0.22], [1.12, 1.35, 0.85], [1.25, 1.42, 0.88], [1.32, 1.4, 0.88]], spread: 0.01, thumb: [[-0.78, -0.4, -0.48], [-0.6, -0.62, 0.5]], center: [-0.034, -0.083, 0] },
  press: { curl: [[0.34, 0.46, 0.28], [1.14, 1.36, 0.85], [1.27, 1.43, 0.88], [1.34, 1.4, 0.88]], spread: 0.01, thumb: [[-0.78, -0.4, -0.48], [-0.6, -0.62, 0.5]], center: [-0.034, -0.083, 0] },
  // finger and thumb apart, and closed on something thin
  reach: { curl: [[0.42, 0.62, 0.36], [0.62, 0.8, 0.5], [0.86, 0.98, 0.6], [1.02, 1.05, 0.65]], spread: 0.03, thumb: [[-0.52, -0.62, -0.58], [-0.42, -0.9, -0.12]], center: [-0.03, -0.1, -0.02] },
  // the cutters: open across the palm, and squeezed
  cutOpen: { curl: [[0.52, 0.86, 0.52], [0.56, 0.92, 0.56], [0.6, 0.94, 0.58], [0.68, 0.96, 0.6]], spread: 0.01, thumb: [[-0.36, -0.52, -0.78], [-0.42, -0.72, -0.55]], center: [-0.034, -0.083, 0] },
  cutShut: { curl: [[0.92, 1.22, 0.72], [0.98, 1.28, 0.76], [1.02, 1.3, 0.78], [1.1, 1.28, 0.78]], spread: 0.0, thumb: [[-0.36, -0.52, -0.78], [-0.42, -0.72, -0.55]], center: [-0.034, -0.083, 0] },
};
// the thumb bent so that its pad meets the forefinger's, `gap` m between the two bones' ends
function meet(pose, gap) {
  const D = poseDigits({ thumb: [[0, -1, 0], [0, -1, 0]], ...pose })[1], end = D.J[3], back = D.back[2];
  const to = [0, 1, 2].map((k) => end[k] - back[k] * gap);
  to[1] += 0.004;
  const A = 0.036, B = 0.03, m = THUMB_MCP, d = [0, 1, 2].map((k) => to[k] - m[k]);
  const L = Math.min(A + B - 0.001, Math.hypot(...d)), u = d.map((v) => v / Math.hypot(...d));
  const a = (A * A - B * B + L * L) / (2 * L), h = Math.sqrt(Math.max(0, A * A - a * a));
  // (its joint out to the thumb's own side)
  let o = [0.35, 0, -1];
  const dot = o.reduce((s, v, k) => s + v * u[k], 0);
  o = o.map((v, k) => v - dot * u[k]);
  const ol = Math.hypot(...o);
  const J = [0, 1, 2].map((k) => m[k] + u[k] * a + (o[k] / ol) * h), T = [0, 1, 2].map((k) => m[k] + u[k] * L);
  return { ...pose, thumb: [[0, 1, 2].map((k) => (J[k] - m[k]) / A), [0, 1, 2].map((k) => (T[k] - J[k]) / B)] };
}
P.pinch = meet({ curl: [[0.62, 0.84, 0.42], [1.12, 1.3, 0.8], [1.28, 1.42, 0.88], [1.36, 1.4, 0.88]], spread: 0.02, center: [-0.03, -0.1, -0.02] }, 0.0195);
P.wide = meet({ curl: [[0.46, 0.7, 0.36], [1.06, 1.24, 0.78], [1.24, 1.38, 0.86], [1.34, 1.38, 0.86]], spread: 0.02, center: [-0.03, -0.1, -0.02] }, 0.034);
export { P as BOMB_POSES };

const mixPose = (a, b, k) => {
  const v = (x, y) => x.map((n, i) => n + (y[i] - n) * k);
  return { curl: a.curl.map((c, i) => v(c, b.curl[i])), spread: a.spread + (b.spread - a.spread) * k, thumb: a.thumb.map((t, i) => v(t, b.thumb[i])), center: v(a.center, b.center) };
};
// the cutters in the hand: where their pivot is, and how far down the jaws bite
export const HOLD = { x: -0.0335, y: -0.086, z: -0.086 }, BITE = 0.017;
// a point of a hand in its own space
function anchor(pose, at, side, out) {
  if (at === 'grip') out.set(...pose.center);
  else if (at === 'jaws') out.set(HOLD.x - Math.sin(CUT_OPEN) * BITE * 0.5, HOLD.y, HOLD.z - BITE);
  else {
    const D = poseDigits(pose), i = D[1], t = D[0];
    if (at === 'tip') out.set(i.J[3][0] - i.back[2][0] * 0.0055 - 0.0, i.J[3][1] - i.back[2][1] * 0.0055 - 0.004, i.J[3][2]);
    else out.set((i.J[3][0] + t.J[3][0]) / 2, (i.J[3][1] + t.J[3][1]) / 2, (i.J[3][2] + t.J[3][2]) / 2);
  }
  out.x *= side;
  return out;
}

const X = CASE.W / 2, Z = CASE.D / 2;
const key = (t, at, p, f, n, pose, up = 0) => ({ t, at, p, f, n, pose, up });

// ---------------------------------------------------------------- arming it
const CODE = [4, 9, 1, 6]; // (which keys)
const T0 = 1.3, TAP = 0.34; // the first of them, and s from one to the next
const DOWN = [-0.14, -0.84, -0.5], DOWN_N = [-0.05, -0.5, 0.84];
const armR = [
  key(0, 'grip', [X + 0.0075, 0.036, 0.012], [0, -0.12, -1], [-1, 0, 0], P.side),
  key(0.52, 'grip', [X + 0.0075, 0.036, 0.012], [0, -0.12, -1], [-1, 0, 0], P.side),
  // to the lid's front edge, and up with it
  key(0.61, 'grip', [X + 0.05, 0.05, 0.15], [-0.2, 0, -1], [-0.7, 0.7, 0], P.flat),
  key(0.74, 'tip', [0.05, CASE.H - 0.002, Z + 0.0325], [-0.25, 0.1, -1], [-0.1, 1, 0.1], P.hook),
  key(0.82, 'tip', [0.05, CASE.H + 0.046, Z + 0.004], [-0.25, 0.3, -0.95], [-0.1, 0.95, 0.3], P.hook),
  // (the flat of the fingers under its front edge: a push, and it goes over by itself)
  ...[0.36].map((k, i) => {
    const a = k * OPEN, c = Math.cos(a), n = Math.sin(a), D = CASE.D - 0.035;
    return key(0.92 + i * 0.08, 'tip', [0.05, CASE.H - 0.013 * c + D * n, -Z + 0.013 * n + D * c], [-0.12, -n, -c], [0, c, -n], P.flat);
  }),
  key(1.12, 'tip', [0.085, 0.12, 0.05], DOWN, DOWN_N, P.point, 0.02),
  ...CODE.flatMap((k, i) => {
    const [x, y, z] = keyAt(k), t = T0 + i * TAP;
    return [key(t - 0.07, 'tip', [x, y + 0.014, z], DOWN, DOWN_N, P.point), key(t, 'tip', [x, y - 0.0018, z], DOWN, DOWN_N, P.press), key(t + 0.055, 'tip', [x, y - 0.003, z], DOWN, DOWN_N, P.press), key(t + 0.15, 'tip', [x, y + 0.016, z], DOWN, DOWN_N, P.point)];
  }),
  // the guard, from under its front edge, over
  key(2.86, 'tip', [GUARD.x, GUARD.y + 0.008, GUARD.z + 0.028], [-0.3, -0.72, -0.6], [-0.05, -0.6, 0.75], P.point, 0.02),
  key(2.98, 'tip', [GUARD.x, GUARD.y + 0.031, GUARD.z + 0.02], [-0.3, -0.62, -0.7], [-0.05, -0.68, 0.7], P.point),
  key(3.1, 'tip', [GUARD.x, GUARD.y + 0.045, GUARD.z - 0.018], [-0.3, -0.52, -0.8], [-0.05, -0.75, 0.62], P.press),
  // the switch: up behind it, and thrown forward
  key(3.3, 'tip', [GUARD.x, GUARD.y + 0.02, GUARD.z + 0.016], [-0.25, -0.8, -0.5], [-0.05, -0.5, 0.82], P.press, 0.012),
  key(3.42, 'tip', [GUARD.x, GUARD.y + 0.0195, GUARD.z + 0.009], [-0.25, -0.8, -0.5], [-0.05, -0.5, 0.82], P.press),
  key(3.52, 'tip', [GUARD.x, GUARD.y + 0.0195, GUARD.z - 0.003], [-0.25, -0.76, -0.56], [-0.05, -0.56, 0.78], P.point),
  key(3.72, 'tip', [0.14, 0.12, 0.05], [-0.2, -0.6, -0.75], [-0.2, -0.72, 0.6], P.flat, 0.02),
  key(SND.ARM, 'tip', [0.24, -0.06, 0.3], [0, -0.2, -1], [-0.4, -0.9, 0.1], P.flat),
];
const armL = [
  key(0, 'grip', [-X - 0.0075, 0.036, 0.012], [0, -0.12, -1], [1, 0, 0], P.side),
  key(3.6, 'grip', [-X - 0.0075, 0.036, 0.012], [0, -0.12, -1], [1, 0, 0], P.side),
  key(SND.ARM, 'grip', [-0.26, -0.1, 0.26], [0, -0.2, -1], [0.6, -0.8, 0], P.flat),
];

// ---------------------------------------------------------------- cutting it
const SNIP = [1.72, 3.4, 5.42]; // s: the three cuts (the last one takes its time)
const CUT_F = [-0.5, -0.3, -0.82], CUT_N = [0.3, -0.94, 0.16]; // (from the right and beyond it: what is being cut is seen in front of the hand)
const PIN_F = [0.42, -0.86, 0.3], PIN_N = [-0.86, -0.46, -0.1]; // (from above, the thumb on the near side of it, the rest of the hand clear of the others)
const cutR = [key(0, 'jaws', [0.26, 0.02, 0.28], CUT_F, CUT_N, P.cutShut)];
const cutL = [key(0, 'grip', [-0.28, -0.06, 0.24], [0.2, -0.3, -1], [0.6, -0.8, 0], P.flat), key(0.45, 'grip', [-X - 0.0075, 0.036, 0.012], [0, -0.12, -1], [1, 0, 0], P.side)];
SNIP.forEach((s, k) => {
  const w = wireTop(k, 1), low = wireTop(k, 0), slow = k === 2 ? 0.5 : 0;
  // the left hand: onto the wire in front of where it will be cut, and up with it
  const grip = (y) => [w[0], y - 0.0065, -0.03];
  cutL.push(key(s - 1.0 - slow, 'pinch', [low[0], low[1] + 0.022, -0.03], PIN_F, PIN_N, P.wide, k ? 0.03 : 0.075));
  cutL.push(key(s - 0.8 - slow, 'pinch', grip(low[1]), PIN_F, PIN_N, P.pinch));
  cutL.push(key(s - 0.5 - slow, 'pinch', grip(w[1]), PIN_F, PIN_N, P.pinch));
  cutL.push(key(s + 0.1, 'pinch', grip(w[1]), PIN_F, PIN_N, P.pinch));
  cutL.push(key(s + 0.3, 'pinch', [w[0] - 0.012, w[1] + 0.03, -0.045], PIN_F, PIN_N, P.wide));
  // the right: up to it with the jaws open, round it, closed
  cutR.push(key(s - 0.85 - slow, 'jaws', [w[0] + 0.075, w[1] + 0.045, 0.004], CUT_F, CUT_N, P.cutOpen));
  cutR.push(key(s - 0.26 - slow * 0.8, 'jaws', [w[0] + 0.012, w[1] + 0.006, 0], CUT_F, CUT_N, P.cutOpen));
  cutR.push(key(s - 0.13, 'jaws', [w[0], w[1] - 0.0004, 0], CUT_F, CUT_N, P.cutOpen));
  cutR.push(key(s, 'jaws', [w[0], w[1] - 0.0004, 0], CUT_F, CUT_N, P.cutShut));
  cutR.push(key(s + 0.12, 'jaws', [w[0] + 0.002, w[1] + 0.002, 0], CUT_F, CUT_N, P.cutShut));
  cutR.push(key(s + 0.36, 'jaws', [w[0] + 0.07, w[1] + 0.05, 0.01], CUT_F, CUT_N, P.cutOpen));
});
cutL.push(key(5.9, 'grip', [-0.2, 0.16, 0.06], [0.3, -0.3, -1], [0.6, -0.8, 0], P.flat), key(SND.CUT, 'grip', [-0.28, -0.1, 0.28], [0.2, -0.3, -1], [0.6, -0.8, 0], P.flat));
cutR.push(key(SND.CUT, 'jaws', [0.3, -0.05, 0.3], CUT_F, CUT_N, P.cutShut, 0.09));

// each key once worked out: the wrist and the turn of the hand
const _a = new THREE.Vector3();
for (const [side, list] of [[1, armR], [-1, armL], [1, cutR], [-1, cutL]]) for (const k of list) {
  k.q = handQ(side, k.f, k.n);
  k.w = new THREE.Vector3(...k.p).sub(anchor(k.pose, k.at, side, _a).applyQuaternion(k.q));
}
const at = (list, t, out) => {
  let i = 0;
  while (i < list.length - 1 && list[i + 1].t <= t) i++;
  const a = list[i], b = list[Math.min(i + 1, list.length - 1)];
  const u = b === a ? 1 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))), k = smooth(u);
  out.w.lerpVectors(a.w, b.w, k);
  out.w.y += Math.sin(Math.PI * u) * b.up;
  out.q.slerpQuaternions(a.q, b.q, k);
  out.pose = a.pose === b.pose ? a.pose : mixPose(a.pose, b.pose, k);
  return out;
};
/** For the checks (scripts/clip/bomb-hands.js) and for whoever draws it: everything at t s into what */
export function bombAt(what, t, out = { R: { w: new THREE.Vector3(), q: new THREE.Quaternion() }, L: { w: new THREE.Vector3(), q: new THREE.Quaternion() }, kit: {} }) {
  const arm = what === DOING.ARM;
  at(arm ? armR : cutR, t, out.R);
  at(arm ? armL : cutL, t, out.L);
  const K = out.kit;
  K.lift = [0, 0, 0];
  K.cut = [0, 0, 0];
  if (arm) {
    out.up = ramp(0, 0.42, t);
    // (the lid goes with the fingers, then falls back by itself)
    K.lid = t < 0.74 ? 0 : t < 0.82 ? 0.15 * ramp(0.74, 0.82, t) : t < 0.92 ? 0.15 + 0.21 * smooth((t - 0.82) / 0.1) : t < 1.0 ? 0.36 + 0.22 * smooth((t - 0.92) / 0.08) : 0.58 + 0.42 * ramp(1.0, 1.22, t);
    const n = Math.floor((t - T0 + 0.07) / TAP), i = Math.max(0, Math.min(CODE.length - 1, n)), pt = t - (T0 + i * TAP);
    K.pressed = CODE[i];
    K.press = n < 0 ? 0 : ramp(-0.012, 0.03, pt) * (1 - ramp(0.055, 0.1, pt));
    const typed = CODE.filter((_, j) => t >= T0 + j * TAP).length;
    const live = t > 3.48;
    K.guard = ramp(2.88, 3.12, t);
    K.toggle = ramp(3.43, 3.5, t);
    const digit = (k) => String((k + 1) % 10);
    K.text = live ? '0040'.replace(/(..)(..)/, '$1:$2') : typed ? CODE.slice(0, typed).map(digit).join('').padEnd(4, '-') : '----';
    K.color = live ? '#ff3b22' : '#3dff7a';
    K.lit = live && Math.floor(t * 8) % 2 === 0;
    out.open = null;
  } else {
    out.up = 1;
    K.lid = K.guard = K.toggle = 1;
    K.pressed = -1;
    K.press = 0;
    SNIP.forEach((s, k) => {
      const slow = k === 2 ? 0.5 : 0;
      K.lift[k] = ramp(s - 0.8 - slow, s - 0.5 - slow, t) * (1 - 0.6 * ramp(s + 0.02, s + 0.25, t));
      K.cut[k] = t < s ? 0 : 1 - Math.exp(-(t - s) * 16);
    });
    let open = CUT_SHUT;
    SNIP.forEach((s) => {
      const o = ramp(s - 1.15, s - 0.8, t) * (1 - ramp(s - 0.13, s, t));
      open = Math.max(open, CUT_SHUT + (CUT_OPEN - CUT_SHUT) * o, t > s + 0.12 && s < SNIP[2] ? CUT_SHUT + (CUT_OPEN - CUT_SHUT) * ramp(s + 0.12, s + 0.36, t) * (1 - ramp(s + 1.6, s + 1.62, t)) : 0);
    });
    // (never opened again until the next of them is behind it)
    for (const s of SNIP) if (t >= s - 0.13 && t < s + 0.12) open = CUT_SHUT + (CUT_OPEN - CUT_SHUT) * (1 - ramp(s - 0.13, s, t));
    out.open = open;
  }
  return out;
}
// what is heard, and when
const HEARD = {
  [DOING.ARM]: [[0.5, 'case_down'], [0.75, 'case_latch'], ...CODE.map((_, i) => [T0 + i * TAP, 'bomb_key']), [3.0, 'case_latch'], [3.46, 'bomb_switch'], [3.56, 'bomb_live']],
  [DOING.CUT]: SNIP.map((s) => [s, 'wire_snip']),
};

export class BombHands {
  constructor(sound) {
    this.sound = sound;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.kit = new BombKit(true);
    this.stage = new THREE.Group(); // the case's space
    this.stage.rotation.x = VIEW.pitch;
    this.stage.add(this.kit.root);
    this.group.add(this.stage);
    this.cutters = new Cutters();
    this.arms = [1, -1].map((side) => {
      const arm = new VMArm(side);
      arm.shoulder.position.copy(SHOULDER[side]);
      this.group.add(arm.shoulder);
      return { side, arm, hand: null, w: new THREE.Vector3(), q: new THREE.Quaternion(), qU: new THREE.Quaternion(), qL: new THREE.Quaternion() };
    });
    whenHand(() => this.fit());
    this.what = 0;
    this.t = 0;
    this.gone = 1;
  }
  // the live hands in place of the arms' own
  fit() {
    for (const A of this.arms) {
      if (A.hand) continue;
      A.live = new LiveHand(poseDigits(P.flat), A.side);
      A.hand = new THREE.Mesh(A.live.geometry, handMaterial());
      A.hand.frustumCulled = false;
      A.hand.renderOrder = 1;
      A.arm.wrist.add(A.hand);
      for (const s of Object.values(A.arm.sets)) for (const h of Object.values(s.hands)) h.visible = false;
      A.arm.hand = () => null; // (it has none of its own from now on)
      if (A.side > 0) {
        this.cutters.root.position.set(HOLD.x, HOLD.y, HOLD.z);
        A.arm.wrist.add(this.cutters.root);
      }
    }
  }
  /** what: DOING, t: s into it as the server has it (or as we run ahead of it); 0 puts them away */
  begin(what, t = 0) {
    this.what = what;
    this.t = t;
    this.heard = HEARD[what]?.filter(([at]) => at <= t).length || 0;
    this.gone = 0;
    this.group.visible = true;
  }
  end() {
    if (this.what) this.left = { what: this.what, t: this.t };
    this.what = 0;
  }
  /** left: s on its clock, for the display while it is being cut */
  update(dt, left = 0) {
    if (!this.what) {
      // (let go of: down out of the view)
      this.gone = Math.min(1, this.gone + dt * 5);
      if (this.gone >= 1) return void (this.group.visible = false);
      return void (this.group.position.y = -0.5 * smooth(this.gone));
    }
    const arm = this.what === DOING.ARM, end = arm ? SND.ARM : SND.CUT;
    this.t = Math.min(end, this.t + dt);
    const list = HEARD[this.what];
    while (this.heard < list.length && list[this.heard][0] <= this.t) this.sound?.(list[this.heard++][1]);
    this.pose(this.what, this.t, left);
  }
  pose(what, t, left = 0) {
    if (!handReady()) return;
    const S = (this.state = bombAt(what, t, this.state));
    if (what === DOING.CUT) {
      const s = Math.max(0, Math.ceil(left)), out = S.kit.cut[2] > 0;
      S.kit.text = out ? '--:--' : `00:${String(s).padStart(2, '0')}`;
      S.kit.color = out ? '#3dff7a' : '#ff3b22';
      S.kit.lit = !out && (left % 1) > 0.5;
    }
    this.kit.set(S.kit);
    // (it is brought up from below, and breathes)
    const b = Math.sin(t * 2.1) * 0.0016;
    this.group.position.y = 0;
    this.stage.position.set(VIEW.x, VIEW.y - (1 - S.up) * 0.34 + b, VIEW.z + (1 - S.up) * 0.08);
    this.stage.rotation.x = VIEW.pitch - (1 - S.up) * 0.5;
    this.stage.updateMatrix();
    this.cutters.root.visible = what === DOING.CUT;
    if (S.open !== null) this.cutters.set(S.open);
    // the last wire: they shake a little
    const shake = what === DOING.CUT ? ramp(4.2, 4.9, t) * (1 - ramp(5.2, 5.36, t)) * 0.0011 : 0;
    for (const A of this.arms) {
      const H = A.side > 0 ? S.R : S.L;
      A.w.copy(H.w);
      if (A.side > 0) (A.w.x += Math.sin(t * 47) * shake), (A.w.y += Math.sin(t * 61 + 1) * shake);
      A.w.applyMatrix4(this.stage.matrix);
      A.q.copy(this.stage.quaternion).multiply(H.q);
      ikTwoBone(SHOULDER[A.side], A.w, ARM_L1, ARM_L2, POLE[A.side], A.qU, A.qL);
      A.arm.orient(A.qU, A.qL, A.q);
      A.live?.set(poseDigits(H.pose));
    }
  }
}
