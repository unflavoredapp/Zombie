// What a soldier (soldiers.js) does with their arms while they have a gun, as everybody else sees it: the hands on it wherever it goes, the reload,
// the pump and the bolt. survivor.js says where the gun is (solveArms); this puts the hands to it, and the arms to the hands. All in the chest's space.
import * as THREE from 'three';
import { ikTwoBone, lerp, clamp, smooth, sstep } from '../skinning.js';
import { WEAPONS, ITEM } from '../../../../shared/defs.js';
import { gunApart } from '../weapons.js';
import { handQ } from '../weapons/parts.js';
import { CHEST, CLAV_L, UARM_L, FARM_L, HAND_L, CLAV_R, UARM_R, FARM_R, HAND_R } from './skeleton.js';
import { PALM, FIST, SHELL, KNOB, foreShape, gripShape, magShape, reachOf, against, alsoAgainst, closeOn, palmGap, indexTo, indexBase, thumbLine, thumbTo, bendFingers, SKIN } from './fingers.js';
import { gunField, fieldAt } from './gunfield.js';

const HALF = Math.PI / 2, WRIST = 0.8, TWIST = [22, 23]; // rad: as far as a wrist bends; the bones soldiers.js adds
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), qt = () => new THREE.Quaternion();
const X = v3(1), Y = v3(0, 1), Z = v3(0, 0, 1), I = qt();
// ---------------------------------------------------------------- time
/** A value through keys [u, v, u, v, ...], eased from each to the next. */
export function track(u, ...k) {
  if (u <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) if (u < k[i]) return lerp(k[i - 1], k[i + 1], smooth((u - k[i - 2]) / (k[i] - k[i - 2])));
  return k[k.length - 1];
}
const jolt = (u, at, len = 0.05) => (u < at ? 0 : Math.exp(-(u - at) / len) * Math.sin(Math.min(Math.PI, ((u - at) / len) * 2.2)));

// ---------------------------------------------------------------- triggers and safeties
// where a finger's pad goes on each gun's trigger (y, z of its face, m, read off the models: client/sandbox/triggers.html), and what keeps it safe,
// which the thumb works: a lever on the left side at y, z; a slide on the tang behind the receiver; or a revolver's hammer, drawn back
const TRIGGERS = {
  [ITEM.SAK21]: [0.025, -0.058, 'lever', 0.045, -0.012], [ITEM.HONEY_BADGER]: [0.016, -0.052, 'lever', 0.044, -0.008], [ITEM.H6]: [0.011, -0.07, 'lever', 0.048, -0.016], [ITEM.G34]: [0.027, -0.05, 'lever', 0.052, -0.004],
  [ITEM.SHOTGUN]: [-0.038, -0.082, 'tang', 0, 0.004], [ITEM.AK47]: [0.018, -0.044, 'lever', 0.037, -0.004], [ITEM.M4A1]: [0.011, -0.041, 'lever', 0.031, -0.004], [ITEM.MP5]: [-0.005, -0.038, 'lever', 0.017, -0.004],
  [ITEM.AA12]: [0.027, -0.056, 'lever', 0.049, -0.012], [ITEM.HUNTING_RIFLE]: [0.02, -0.05, 'tang', 0, 0.03], [ITEM.DB_SHOTGUN]: [-0.038, -0.086, 'tang', 0, 0.0], [ITEM.CROSSBOW]: [-0.04, -0.086, 'tang', 0, 0.0],
  [ITEM.PISTOL]: [0.02, -0.065, 'lever', 0.042, -0.012], [ITEM.REVOLVER]: [0.02, -0.065, 'hammer', 0.078, 0.022], [ITEM.DEAGLE]: [0.02, -0.065, 'lever', 0.046, -0.008],
};
/** The skin of a gun at y, z from its side (s: -1 left, 1 right): x; or (s 0) from above at z: y. */
function skinAt(f, s, y, z) {
  if (!s) {
    for (let t = 0.1; t > -0.05; t -= 0.002) if (fieldAt(f, 0, t, z) < 0.0008) return t;
    return 0.03;
  }
  for (let x = 0.05; x > 0.004; x -= 0.0015) if (fieldAt(f, x * s, y, z) < 0.0008) return x * s;
  return 0.014 * s;
}
// ---------------------------------------------------------------- kinds of reload
const kinds = new Map();
/** How a gun is reloaded: kind, whose hand works its action at the end, and how. */
export function kindOf(item) {
  let k = kinds.get(item);
  if (k) return k;
  const a = gunApart(item), w = WEAPONS[item] || {}, m = a?.meta || {}, p = a?.parts || {}, pistol = !!p.slide || item === ITEM.G34 || item === ITEM.PISTOL || item === ITEM.DEAGLE;
  k = { a, meta: m, parts: p, time: w.reload || 2, pistol };
  k.kind = w.reloadEach ? 'each' : p.mag ? 'mag' : p.bolt ? 'bolt' : 'few';
  k.knob = m.boltKnob || m.chargeKnob || null;
  k.bolt = !!p.bolt; // (worked by hand after every shot)
  k.pump = !!p.pump;
  const tr = TRIGGERS[item];
  if (tr) k.trig = { y: tr[0], z: tr[1], safe: tr[2], sy: tr[3], sz: tr[4] };
  k.end = pistol ? 'slide' : k.kind !== 'mag' ? 'none' : k.bolt || (k.knob && k.knob.x > 0.02) ? 'right' : item === ITEM.MP5 ? 'chop' : k.knob ? 'catch' : 'none';
  if (item === ITEM.AA12) k.end = 'none'; // (its handle is on top: left alone)
  kinds.set(item, k);
  return k;
}
/** How the gun itself is moved by a reload at u: turned (x up, z over), shifted, and the head bowed to it; into out. */
export function reloadMove(out, o) {
  const k = kindOf(o.item), u = o.relU;
  out.x = out.y = out.z = out.rx = out.rz = out.ry = out.head = out.turn = 0;
  if (k.kind === 'mag' && !k.pistol) {
    out.rx = track(u, 0, 0, 0.12, 0.17, 0.3, 0.22, 0.52, 0.2, 0.7, 0.1, 1, 0) - 0.09 * jolt(u, 0.15) + 0.13 * jolt(u, 0.575) + 0.1 * jolt(u, 0.655);
    out.rz = track(u, 0, 0, 0.12, -0.42, 0.55, -0.36, 0.7, k.end === 'right' ? 0.22 : -0.2, 0.86, k.end === 'right' ? 0.2 : -0.1, 1, 0);
    out.ry = track(u, 0, 0, 0.14, 0.1, 0.56, 0.08, 0.8, 0, 1, 0) + 0.05 * jolt(u, 0.735);
    out.y = track(u, 0, 0, 0.14, -0.055, 0.56, -0.05, 0.8, -0.03, 1, 0) + 0.02 * jolt(u, 0.575);
    out.z = track(u, 0, 0, 0.14, 0.02, 0.6, 0.02, 1, 0) + 0.02 * jolt(u, 0.8);
    out.head = track(u, 0, 0, 0.1, 0.2, 0.22, 0.12, 0.4, 0.26, 0.58, 0.24, 0.72, 0.08, 1, 0);
    out.turn = track(u, 0, 0, 0.14, 0.08, 0.36, 0.16, 0.6, 0.06, 1, 0);
  } else if (k.pistol) {
    out.rx = track(u, 0, 0, 0.14, 0.42, 0.56, 0.4, 0.74, 0.16, 1, 0) + 0.12 * jolt(u, 0.575);
    out.rz = track(u, 0, 0, 0.14, -0.35, 0.56, -0.3, 0.74, 0, 1, 0);
    out.x = track(u, 0, 0, 0.14, 0.02, 1, 0);
    out.y = track(u, 0, 0, 0.14, -0.02, 0.6, -0.02, 0.76, -0.04, 1, 0) + 0.02 * jolt(u, 0.575);
    out.z = track(u, 0, 0, 0.14, 0.15, 0.6, 0.15, 0.78, 0.17, 1, 0) + 0.03 * jolt(u, 0.8);
    out.head = track(u, 0, 0, 0.12, 0.16, 0.6, 0.2, 0.8, 0.06, 1, 0);
  } else if (k.kind === 'bolt') {
    out.rx = 0.12;
    out.rz = 0.1;
    out.y = -0.05;
    out.head = 0.2;
  } else {
    // shells, one after another: the belly of the gun turned to the hand that feeds it
    out.rx = 0.2 + 0.03 * jolt(u, 0.82, 0.08);
    out.rz = -0.55;
    out.ry = 0.12;
    out.y = -0.06;
    out.z = 0.02;
    out.head = 0.2 + 0.06 * Math.sin(u * 6.28);
  }
  return out;
}

// ---------------------------------------------------------------- the arm
const S = v3(), Ax = v3(), Ay = v3(), C1 = v3(), D = v3(), P1 = v3(), El = v3(), T1 = v3(), Q1 = qt(), R1 = qt(), Tw = qt(), qU = qt(), qL = qt(), g3 = [0, 0, 0];
/** How deep (m) a limb of radius r at p is in the trunk and what it wears (soldiers.js girthOf). */
function inTrunk(o, p, r) {
  const rows = o.soldier.girth, f = (p.y + 0.4) / 0.04, i = Math.floor(f), a = rows[i], b = rows[i + 1];
  if (!a || !b) return 0;
  const t = f - i, ax = lerp(a.a, b.a, t) + r, bz = lerp(a.b, b.b, t) + r;
  const x = Math.abs(p.x - lerp(a.x, b.x, t)) / ax, z = Math.abs(p.z - lerp(a.z, b.z, t)) / bz;
  if (x >= 1 || z >= 1) return 0;
  const k = (x ** 5 + z ** 5) ** 0.2; // (a rounded box)
  return k < 1 ? (1 - k) * Math.min(ax, bz) : 0;
}
/** The same for a whole arm from the elbow at e to the wrist at w (the upper arm's top is in the shoulder and does not count). */
function armIn(o, e, w) {
  let d = Math.max(inTrunk(o, e, 0.05), inTrunk(o, T1.lerpVectors(S, e, 0.72), 0.045));
  for (let t = 0.3; t < 0.9; t += 0.28) d = Math.max(d, inTrunk(o, T1.lerpVectors(e, w, t), 0.045 - 0.012 * t));
  return d;
}
/**
 * One arm (side 1 right, -1 left): the hand turned about as Q with its own point cup on C. A hand is not nailed to what it holds: it may go round
 * the gun's upright axis and one more as far as lim, and the elbow swings about the line from the shoulder to the wrist, all to where the wrist is
 * straightest, clear of the body. The turn that is left goes down the forearm; past what a wrist can do the hand gives and the arm is solved
 * again, so that cup stays on C. Leaves the hand as it came out in o.handQ, o.handP.
 */
export function armTo(o, side, C, cup, Q, qW, axis, lim, pole, w = 1) {
  const P = o.P, b = o.bones, cy = P.shoulderY - P.chestY, R = side > 0, k = R ? 1 : 0;
  const U = R ? UARM_R : UARM_L, F = R ? FARM_R : FARM_L, H = R ? HAND_R : HAND_L, clav = b[R ? CLAV_R : CLAV_L].quaternion;
  const max = (P.uarmLen + P.farmLen) * 0.985, m = ((o.wrist ||= [])[k] ||= { t: 0, s: 0, in: 0 });
  S.set(P.shoulderW * side, cy, 0);
  Ax.copy(axis).applyQuaternion(qW);
  Ay.copy(Y).applyQuaternion(qW);
  const arm = (phi) => {
    C1.copy(C).sub(P1.copy(cup).applyQuaternion(Q1));
    D.copy(C1).sub(S);
    const far = Math.max(0, D.length() - max);
    P1.copy(pole).applyAxisAngle(D.normalize(), phi);
    ikTwoBone(S, C1, P.uarmLen, P.farmLen, P1, qU, qL, El);
    R1.copy(qU).multiply(qL).invert().multiply(Q1); // the hand against the forearm
    const n = Math.hypot(R1.y, R1.w) || 1, tw = 2 * Math.atan2(R1.y, R1.w);
    m.t = Math.atan2(Math.sin(tw), Math.cos(tw));
    Tw.set(0, R1.y / n, 0, R1.w / n).invert();
    R1.premultiply(Tw); // what is left when the turn is out of it
    if (R1.w < 0) R1.set(-R1.x, -R1.y, -R1.z, -R1.w);
    m.s = 2 * Math.acos(Math.min(1, R1.w));
    return far;
  };
  const cost = (q) => {
    Q1.copy(Tw.setFromAxisAngle(Ay, q[1])).multiply(Tw.setFromAxisAngle(Ax, q[2])).multiply(Q);
    const far = arm(q[0]), high = Math.max(0, El.y - cy + 0.18), body = Math.max(0, (m.in = armIn(o, El, C1)) - 0.024), // (the outline is that much fuller than what is worn)
       over = Math.max(0, Math.abs(m.t) - 1.2);
    return m.s * m.s + over * over * 2 + q[0] * q[0] * 0.4 + (q[1] * q[1] + q[2] * q[2]) * 0.1 + far * far * 300 + body * 20 + body * body * 600 + high * high * 80;
  };
  const q = ((o.armFree ||= [])[k] ||= [0, 0, 0]), warm = (o.armN ||= [0, 0])[k]++ > 0;
  const settle = (q, n) => {
    for (; n > 0; n--) {
      const c = cost(q);
      for (let i = 0; i < 3; i++) {
        q[i] += 0.02;
        g3[i] = (cost(q) - c) / 0.02;
        q[i] -= 0.02;
      }
      for (let i = 0; i < 3; i++) q[i] = clamp(q[i] - clamp(g3[i] * 0.25, -0.1, 0.1), -(i ? lim[i - 1] : 1.3), i ? lim[i - 1] : 1.3);
    }
    return q;
  };
  if (!warm || ((m.s > 0.62 || m.in > 0.045) && o.armN[k] % 12 === 0)) {
    // (from a few places at once: a bent wrist may be sitting in a hollow)
    let best = cost(settle(q, warm ? 0 : 20)) - 0.08, at = null;
    for (const f of [-1.1, -0.4, 0.4, 1.1])
      for (const y of [-0.5, 0.5]) {
        const t = settle([f, y * lim[0], 0], 10), c = cost(t);
        if (c < best) [best, at] = [c, t];
      }
    if (at && !warm) q.splice(0, 3, ...at);
    else if (at) (o.armGo ||= [])[k] = at;
  }
  const go = o.armGo?.[k]; // (gone over to by degrees)
  if (go) {
    let left = 0;
    for (let i = 0; i < 3; i++) (left += Math.abs(go[i] - q[i])), (q[i] += clamp(go[i] - q[i], -0.08, 0.08));
    if (left < 0.15) o.armGo[k] = null;
  }
  if (!go) settle(q, warm ? 2 : 8);
  cost(q);
  for (let it = 0; it < 4; it++) {
    arm(q[0]);
    if (m.s <= WRIST + 0.01) break;
    R1.slerp(I, 1 - WRIST / m.s);
    Q1.copy(qU).multiply(qL).multiply(Tw.setFromAxisAngle(Y, m.t)).multiply(R1);
  }
  const t = clamp(m.t, -2, 2);
  o.handQ[k].copy(qU).multiply(qL).multiply(Tw.setFromAxisAngle(Y, t)).multiply(R1);
  o.handP[k].copy(C1);
  qU.premultiply(Q1.copy(clav).invert());
  qL.multiply(Tw.setFromAxisAngle(Y, t * 0.3));
  R1.premultiply(Tw.setFromAxisAngle(Y, t * 0.7));
  if (w < 1) {
    qU.slerp(b[U].quaternion, 1 - w);
    qL.slerp(b[F].quaternion, 1 - w);
    R1.slerp(b[H].quaternion, 1 - w);
  }
  b[U].quaternion.copy(qU);
  b[F].quaternion.copy(qL);
  b[H].quaternion.copy(R1);
  b[TWIST[k]].rotation.set(0, t * 0.5 * w, 0);
}

// ---------------------------------------------------------------- where a hand goes
// a place for a hand: p what it holds (chest space), q how it is turned, cup where that goes in the hand; sh its shape and gp, gq where the shape's
// own space is (chest space); lim: how freely the hand goes round it; thumb: how the thumb lies
const place = () => ({ p: v3(), q: qt(), cup: v3(), sh: null, gp: v3(), gq: qt(), lim: [0, 0], thumb: 'fore', open: 0, f: null, dz: 0 });
const A = place(), B = place();
const dir = v3(), iq = qt();
/** Fills cup so that the skin of the palm is on the shape: x by the shape, y down the hand, z along it. */
function cupOn(h, side, y, z) {
  dir.set(-side, 0, 0).applyQuaternion(h.q).applyQuaternion(iq.copy(h.gq).invert());
  h.cup.set(-side * (PALM + reachOf(h.sh, dir)), y, z);
}
function mix(a, b, w) {
  if (w <= 0) return;
  a.p.lerp(b.p, w);
  a.q.slerp(b.q, w);
  a.cup.lerp(b.cup, w);
  a.lim[0] = lerp(a.lim[0], b.lim[0], w);
  a.lim[1] = lerp(a.lim[1], b.lim[1], w);
  a.open = Math.max(a.open * (1 - w), Math.sin(Math.min(1, w) * Math.PI)); // (the hand opens on its way from one thing to the next)
  if (w > 0.55) {
    a.sh = b.sh;
    a.gp.copy(b.gp);
    a.gq.copy(b.gq);
    a.f = b.f;
    a.dz = b.dz;
    a.thumb = b.thumb;
  }
}
const LEFT_FORE = handQ(-1, [0.86, -0.24, -0.45], [0.3, 0.94, 0.08]); // under it from its left, the palm up, the fingers across and up its far side
const LEFT_MAG = handQ(-1, [0.05, 0.12, -1], [1, 0, 0.12]); // from its left, the fingers ahead round the front
const LEFT_SLAP = handQ(-1, [0.35, 0.05, -0.94], [0.1, 1, 0]);
const LEFT_CATCH = handQ(-1, [0.1, 0.35, -0.93], [1, 0.05, 0.1]);
const LEFT_CHOP = handQ(-1, [0.75, 0.25, -0.6], [0.25, -0.9, -0.1]);
const LEFT_SLIDE = handQ(-1, [0.86, 0.05, -0.5], [0.1, -0.98, 0.1]);
const LEFT_SHELL = handQ(-1, [0.42, 0.2, -0.88], [0.1, 0.97, 0.2]);
const LEFT_FIST = new THREE.Quaternion().setFromEuler(new THREE.Euler(HALF - 0.5, 0.3, 0.1, 'YXZ'));
const LEFT_POUCH = handQ(-1, [0.55, -0.5, -0.67], [0.75, 0.1, 0.62]);
const RIGHT_KNOB = handQ(1, [-0.62, 0.1, -0.78], [-0.72, -0.12, 0.68]);
const RIGHT_BOLT = handQ(1, [-0.5, 0.2, -0.84], [-0.72, -0.5, 0.45]);
const RIGHT_SHELL = handQ(1, [-0.55, -0.35, -0.75], [-0.4, -0.75, 0.5]);
const RIGHT_POUCH = handQ(1, [-0.5, -0.55, -0.67], [-0.75, 0.1, 0.62]);
const POUCH_L = v3(-0.165, -0.16, -0.27), POUCH_R = v3(0.17, -0.16, -0.27), POUCH_MAG = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, -0.45, 0, 'YXZ'));
const magP = v3(), magQ = qt(), loc = v3();

/** Put h on a thing at g in the gun's space, turned as q there. */
function onGun(h, G, W, g, q, sh, thumb, lim) {
  h.p.copy(g).applyQuaternion(W).add(G);
  h.q.copy(W).multiply(q);
  h.sh = sh;
  h.gp.copy(G);
  h.gq.copy(W);
  h.thumb = thumb;
  h.f = BODY;
  h.dz = 0;
  h.lim[0] = lim[0];
  h.lim[1] = lim[1];
  h.open = 0;
}
let BODY = null; // (the field of the gun in hand, or null)
const dP = v3(), dQ = qt(), eQ = qt();
/** Lets h's hand in till its palm lies on what it holds (or draws it off till it does), as the hand was turned last (o.handD). */
function settlePalm(o, h, side) {
  if (!h.f) return;
  const k = side > 0 ? 1 : 0;
  dQ.copy(h.q);
  if (o.handD) dQ.premultiply(o.handD[k]);
  dP.copy(h.p).sub(gv3.copy(h.cup).applyQuaternion(dQ));
  eQ.copy(dQ).invert();
  against(h.sh === KNOB || h.sh === SHELL ? null : h.box ? h.sh : null, h.f, dP.sub(h.gp).negate().applyQuaternion(eQ), dQ.copy(eQ).multiply(h.gq), h.dz);
  h.cup.x -= side * palmGap(side);
}
const gv3 = v3(), gv2q = qt();
const cO = v3(), cP = v3(), cN = v3(), cQ = qt(), cW = qt();
/** Moves where h wants a hand to, till its palm is out of the gun (and out of mag, where that is in the gun): 3 cm at most. */
function clearPalm(o, h, side, G, W, mag) {
  if (!BODY) return;
  cW.copy(W).invert();
  cQ.copy(h.q);
  if (o.handD) cQ.premultiply(o.handD[side > 0 ? 1 : 0]);
  cO.copy(h.p).sub(cP.copy(h.cup).applyQuaternion(cQ)).sub(G).applyQuaternion(cW);
  cQ.premultiply(cW);
  const at = (x, y, z) => Math.min(fieldAt(BODY, x, y, z), mag ? fieldAt(mag, x, y, z) : 1);
  let gone = 0;
  for (let it = 0; it < 6 && gone < 0.03; it++) {
    let worst = 0.0008, X0 = 0, Y0 = 0, Z0 = 0;
    for (const [x, y, z, r] of SKIN) {
      cP.set(x * side, y, z).applyQuaternion(cQ).add(cO);
      const d = r - at(cP.x, cP.y, cP.z);
      if (d > worst) (worst = d), (X0 = cP.x), (Y0 = cP.y), (Z0 = cP.z);
    }
    if (worst <= 0.0008) break;
    const e = 0.004;
    cN.set(at(X0 + e, Y0, Z0) - at(X0 - e, Y0, Z0), at(X0, Y0 + e, Z0) - at(X0, Y0 - e, Z0), at(X0, Y0, Z0 + e) - at(X0, Y0, Z0 - e));
    if (cN.lengthSq() < 1e-10) break;
    worst = Math.min(worst, 0.03 - gone);
    gone += worst;
    cO.add(cN.setLength(worst));
    h.p.add(cN.applyQuaternion(W));
  }
}
const small = place(), lh = place(), pouchAt = place(), held = place();
/** ...and with a small thing (a knob, a shell) in the fingertips. */
function pinch(h, G, W, g, q, sh, lim, side, y = -0.118, z = -0.012) {
  onGun(h, G, W, g, q, sh, 'mag', lim);
  h.gp.copy(h.p);
  h.cup.set(-side * (PALM + 0.014), y, z);
}
const BASE = indexBase(1), YAW = -0.38;
const none = [0, 0], FORE_LIM = [0.2, 0.3], GRIP_LIM = [0.16, 0.2], MAG_LIM = [0.7, 0.35], LOOSE = [0.5, 0.5];
const gv = v3(), gv2 = v3(), pole = v3(), pole2 = v3(), parts = {};

/**
 * Both arms on the gun at G turned W. c: { run, ease, rl (how far into a reload), prone, go (the crawl), crawl (its left hand), kick }.
 */
export function gunArms(o, s, G, W, c) {
  const P = o.P, cy = P.shoulderY - P.chestY, k = kindOf(o.item), u = o.relU, rl = c.rl, fire = o.pulseFire;
  o.handQ ||= [qt(), qt()];
  o.handP ||= [v3(), v3()];
  o.handD ||= [qt(), qt()];
  (o.gunG ||= v3()).copy(G);
  (o.gunW ||= qt()).copy(W);
  const near = o.near !== false;
  BODY = near ? gunField(o.item, 'body', o.now) : null;
  const MAG = near ? gunField(o.item, 'mag', o.now) : null;
  for (const n in parts) delete parts[n];
  // the action after a shot
  let pump = 0, act = 0;
  if (k.pump && fire < 0.6 && rl < 0.5) pump = track(fire, 0.12, 0, 0.26, 1, 0.31, 1, 0.47, 0);
  if (k.bolt && fire < 0.95 && rl < 0.5 && c.run < 0.5) act = 1;
  if (pump) parts.pump = { z: 0.085 * pump };

  // ---- the right hand: on the grip, away to the bolt, the handle or a round
  const gs = gripShape(o.item);
  const lean = gs.bar ? -0.12 : 2 * Math.atan2(gs.q.x, gs.q.w), HIGH = 0.003; // (well up the grip, the web of the thumb under the receiver)
  gv.set(gs.c.x, HIGH, gs.c.z + (HIGH - gs.c.y) * Math.tan(lean));
  if (gs.bar) gv.copy(gs.c);
  const T = k.trig;
  // (the wrist in behind the grip, the palm on its right hind corner)
  onGun(A, G, W, gv, Q1.setFromAxisAngle(Y, YAW).multiply(Tw.setFromAxisAngle(X, HALF + (gs.bar ? -0.6 : clamp(lean, -0.5, 0.1) * 0.8))), gs, 'grip', GRIP_LIM);
  if (T && BODY) {
    // the hand goes where its first finger comes to the trigger
    if (T.back === undefined) {
      // (the web of the thumb against the back of the grip)
      T.back = 0.02;
      for (let z = 0.085; z > -0.03; z -= 0.0015) if (fieldAt(BODY, 0, T.y - 0.006, z) < 0.002) { T.back = z; break; }
      // (and the middle finger just under the guard)
      T.up = T.y - 0.008;
      for (let y = T.y - 0.045; y < T.y - 0.004; y += 0.001) if (Math.min(fieldAt(BODY, 0, y, T.z), fieldAt(BODY, 0, y, T.z + 0.01)) < 0.002) { T.up = clamp(y + 0.0095, T.y - 0.022, T.y + 0.006); break; }
      if (gs.bar) T.up = gs.c.y + 0.014; // (round the wrist of the stock from over it, the first finger down to the trigger)
      T.at = gs.bar ? T.z + 0.06 : clamp(T.back - 0.034, T.z + 0.014, T.z + 0.04);
    }
    A.p.set(0, T.up, T.at).applyQuaternion(W).add(G);
    A.cup.set(-PALM - 0.012, BASE.y, BASE.z);
    settlePalm(o, A, 1);
  } else cupOn(A, 1, -0.07, 0);
  let away = 0;
  const toKnob = (t0, t1, t2, t3, x, pull, lift) => {
    const w = track(x, t0, 0, t1, 1, t2, 1, t3, 0);
    if (w <= 0) return;
    gv.copy(k.knob);
    if (lift) gv.sub(gv2.copy(k.parts.bolt.pivot)).applyAxisAngle(Z, lift).add(gv2);
    gv.z += pull;
    pinch(B, G, W, gv, k.bolt ? RIGHT_BOLT : RIGHT_KNOB, KNOB, LOOSE, 1);
    mix(A, B, w);
    away = Math.max(away, w);
  };
  const boltAt = (x, a, b2, c2, d) => {
    // open from a to b2, shut from c2 to d
    const m1 = lerp(a, b2, 0.4), m2 = lerp(c2, d, 0.6);
    return [track(x, a, 0, m1, 1, m2, 1, d, 0) * 0.95, track(x, m1, 0, b2, 0.075, c2, 0.075, m2, 0)];
  };
  if (act && k.knob) {
    const [lift, pull] = boltAt(fire, 0.27, 0.42, 0.47, 0.62);
    parts.bolt = { rz: lift, z: pull };
    toKnob(0.1, 0.25, 0.63, 0.85, fire, pull, lift);
  }
  if (rl > 0.01 && k.kind === 'mag' && k.end === 'right' && k.knob) {
    const pull = k.bolt ? 0 : track(u, 0.79, 0, 0.835, 0.062, 0.845, 0.062, 0.86, 0);
    if (k.bolt) {
      const [lift, z] = boltAt(u, 0.78, 0.82, 0.835, 0.875);
      parts.bolt = { rz: lift, z };
      toKnob(0.7, 0.775, 0.88, 0.97, u, z, lift);
    } else {
      parts.charge = { z: pull };
      toKnob(0.7, 0.785, 0.845, 0.96, u, u < 0.845 ? pull : 0.062, 0);
    }
  }
  let shell = null;
  if (rl > 0.01 && k.kind === 'bolt') {
    // the bolt back, rounds pressed in from above one by one, the bolt home
    const [lift, z] = boltAt(u, 0.1, 0.19, 0.83, 0.92);
    parts.bolt = { rz: lift, z };
    if (u < 0.24) toKnob(0.0, 0.09, 0.2, 0.24, u, z, lift);
    else if (u > 0.76) toKnob(0.76, 0.82, 0.92, 0.99, u, z, lift);
    const x = ((u - 0.21) / 0.55) * 3, f = x - Math.floor(x);
    if (x > 0 && x < 3) {
      const port = (k.meta.port || gv2.set(0, 0.09, -0.06)).clone(), edge = track(x, 0, 0, 0.12, 1, 2.88, 1, 3, 0);
      port.y -= track(f, 0.75, 0, 0.92, 0.025);
      pinch(small, G, W, port, RIGHT_SHELL, SHELL, LOOSE, 1);
      onChest(B, POUCH_R, RIGHT_POUCH, SHELL);
      B.cup.set(-(PALM + 0.014), -0.118, -0.012);
      mix(B, small, track(f, 0.25, 0, 0.68, 1));
      if (x > 1) mix(B, small, 1 - track(f, 0, 0, 0.22, 1));
      mix(A, B, edge);
      away = Math.max(away, edge);
      if (f > 0.2 && f < 0.9) copy(held, B), (shell = 1);
    }
  }
  pole.set(0.8, -0.55, 0.3).lerp(pole2.set(0.95, -0.25, 0.55), Math.max(c.run, c.ease));
  armTo(o, 1, A.p, A.cup, A.q, W, X, A.lim, pole);
  o.handD[1].copy(o.handQ[1]).multiply(iq.copy(A.q).invert());
  // (however the hand came out, the gun points where it points)
  iq.copy(o.handQ[1]).invert();
  o.mount.quaternion.copy(iq).multiply(W);
  o.mount.position.copy(G).sub(o.handP[1]).applyQuaternion(iq);
  const tight = c.run * 0.0012 * (1 + Math.sin(o.phase * 2)) + 0.002 * c.kick;
  // safe while there is nothing to shoot at; the thumb puts it off as they start to, and on again a while after
  const safe = c.run > 0.5 || c.ease > 0.5 || rl > 0.3 || fire > 2.6;
  if (o.safe === undefined) o.safe = safe ? 1 : 0;
  if (safe !== !!o.safeTo) (o.safeTo = safe), (o.safeAt = 0);
  o.safeAt = (o.safeAt ?? 1) + (o._dt || 0.016);
  const turn = safe ? sstep(0.2, 0.32, o.safeAt) : 1 - sstep(0.02, 0.13, o.safeAt);
  o.safe = safe ? Math.max(o.safe, turn) : Math.min(o.safe, turn);
  hand(o, 1, A, away > 0.5 ? 1 : 2, tight, safe || away > 0.02, fire, false, away > 0.5 ? null : k.trig);

  // ---- the left hand
  const pist = k.pistol || c.pistol;
  if (pist) {
    // round the other hand
    B.sh = FIST;
    A.p.copy(FIST.c).applyQuaternion(o.handQ[1]).add(o.handP[1]);
    A.q.copy(W).multiply(LEFT_FIST);
    A.sh = FIST;
    A.gp.copy(o.handP[1]);
    A.gq.copy(o.handQ[1]);
    A.thumb = 'flat';
    A.f = null;
    A.dz = 0;
    A.lim[0] = A.lim[1] = 0.35;
    A.open = 0;
    cupOn(A, -1, -0.078, 0.006);
  } else {
    // under the fore-end: as far out as the gun's maker has it, or as the arm goes
    gv.copy(o.leftGrip || gv2.set(0, 0.05, -0.3));
    if (k.pump) gv.z += 0.045; // (the near end of it)
    gv.z += pump * 0.085;
    const far = (P.uarmLen + P.farmLen) * 0.985 + 0.085;
    loc.copy(gv).applyQuaternion(W).add(G);
    dir.copy(Z).applyQuaternion(W);
    S.set(-P.shoulderW, cy, 0).sub(loc);
    const al = S.dot(dir), off = S.lengthSq() - al * al;
    gv.z += clamp(al - Math.sqrt(Math.max(0, far * far - off)), 0, 0.22);
    const fs = foreShape(o.item, o.leftGrip ? o.leftGrip.y : 0.05, gv.z);
    gv.set(fs.c.x, fs.c.y, gv.z);
    onGun(A, G, W, gv, LEFT_FORE, fs, 'fore', FORE_LIM);
    // (its far edge at the second joints, so that they go up round it)
    dir.set(0, -1, 0).applyQuaternion(gv2q.copy(LEFT_FORE)).applyQuaternion(iq.copy(W)).applyQuaternion(o.handD[0]).applyQuaternion(iq.invert());
    cupOn(A, -1, -clamp(0.116 - fs.h.x / Math.max(0.6, Math.abs(dir.x)), 0.078, 0.1), 0);
    A.dz = pump * 0.085;
    settlePalm(o, A, -1);
  }
  const hip = Math.max(c.run, c.ease);
  let back = 0;
  if (rl > 0.01) {
    const H = lh;
    copy(H, A);
    back = reloadLeft(o, k, u, G, W, H, MAG) * rl;
    mix(A, H, rl);
    if (rl > 0.5) A.open = H.open;
    if (H.shell) copy(held, H), (shell = 0);
  }
  if (rl > 0.5) clearPalm(o, A, -1, G, W, k.kind === 'mag' && (u < 0.14 || u > 0.575) ? MAG : null);
  if (c.go > 0.01) A.p.lerp(gv.set(-0.24, cy + 0.12 - 0.2 * c.crawl, -0.36 + 0.07 * Math.max(0, Math.cos(o.phase))), c.go);
  pole.set(-0.55, -1, 0.15).lerp(pole2.set(-1, -0.3, 0.3), hip).lerp(pole2.set(-0.75, -0.3, 0.8), back);
  const free = pist ? c.run * (1 - rl) : 0;
  if (free < 0.98) armTo(o, -1, A.p, A.cup, A.q, W, Z, A.lim, pole, 1 - free);
  o.handD[0].copy(o.handQ[0]).multiply(iq.copy(A.q).invert());
  if (free > 0.5) A.open = 0.55;
  hand(o, 0, A, 1, tight, false, 9, free > 0.5);
  drawParts(o, k, G, W, shell);
  drawSafety(o, k);
}
function onChest(h, p, q, sh) {
  h.p.copy(p);
  h.q.copy(q);
  h.sh = sh;
  h.gp.copy(p);
  h.gq.copy(q);
  h.thumb = 'mag';
  h.f = null;
  h.dz = 0;
  h.lim[0] = h.lim[1] = 0.5;
  h.open = 0;
}
function copy(a, b) {
  a.p.copy(b.p), a.q.copy(b.q), a.cup.copy(b.cup), a.gp.copy(b.gp), a.gq.copy(b.gq);
  (a.sh = b.sh), (a.thumb = b.thumb), (a.open = b.open), (a.shell = false);
  (a.lim[0] = b.lim[0]), (a.lim[1] = b.lim[1]), (a.f = b.f), (a.dz = b.dz);
}

const magAt = v3(), axis = v3();
/** The left hand's way through a reload at u, from where h has it; returns how much its elbow is by the ribs. */
function reloadLeft(o, k, u, G, W, h, MAG) {
  if (k.kind === 'bolt') return 0;
  if (k.kind === 'mag') {
    const g = k.meta.magGrab || gv2.set(0, k.pistol ? -0.05 : -0.03, k.pistol ? 0.02 : -0.13), ms = magShape(o.item, g);
    axis.copy(k.meta.magAxis || gv.set(0, -1, 0.12)).normalize();
    const out = track(u, 0.14, 0, 0.21, 1, 0.525, 1, 0.575, 0), pouch = track(u, 0.2, 0, 0.32, 1, 0.41, 1, 0.525, 0), arc = Math.sin(pouch * Math.PI);
    // the magazine: in its well, drawn out along it, down to the pouch; and another back the same way
    magAt.copy(g).addScaledVector(axis, out * (k.pistol ? 0.11 : 0.13) + (u > 0.14 && u < 0.2 ? 0 : 0));
    magP.copy(magAt).applyQuaternion(W).add(G).lerp(POUCH_L, pouch);
    magP.x -= 0.035 * arc;
    magP.z -= 0.05 * arc;
    magQ.copy(W).slerp(POUCH_MAG, pouch);
    o.magOn = u > 0.13 && u < 0.6;
    o.magGone = u > 0.335 && u < 0.4;
    // the hand on it: its grabbed place in the palm, whatever way it is turned
    B.p.copy(magP);
    B.q.copy(magQ).multiply(LEFT_MAG);
    B.sh = ms;
    B.gq.copy(magQ);
    B.gp.copy(magP).sub(gv.copy(g).applyQuaternion(magQ));
    B.thumb = 'mag';
    B.lim[0] = MAG_LIM[0];
    B.lim[1] = MAG_LIM[1];
    cupOn(B, -1, -0.064, 0.004);
    B.f = MAG;
    B.dz = 0;
    settlePalm(o, B, -1);
    B.open = o.magGone ? 0.8 : track(u, 0.31, 0, 0.345, 0.8, 0.385, 0.8, 0.415, 0);
    mix(h, B, track(u, 0, 0, 0.115, 1));
    h.open = Math.max(h.open * (u < 0.13 ? 1 : 0), B.open);
    // a push home with the heel of the hand
    if (u > 0.585) {
      const mb = k.parts.mag.geometry.boundingBox || (k.parts.mag.geometry.computeBoundingBox(), k.parts.mag.geometry.boundingBox), low = (g.y - (mb.min.y + k.parts.mag.pivot.y)) / Math.max(0.5, -axis.y);
      gv.copy(g).addScaledVector(axis, low + 0.002 + track(u, 0.6, 0.02, 0.63, 0.055, 0.655, 0, 0.68, 0.012));
      if (k.bottomZ === undefined) k.bottomZ = bottomZ(k.parts.mag, mb);
      gv.z = k.bottomZ;
      onGun(B, G, W, gv, LEFT_SLAP, ms, 'flat', LOOSE);
      B.cup.set(PALM + 0.002, -0.055, 0);
      B.f = MAG;
      B.open = 0.7;
      const w = track(u, 0.585, 0, 0.632, 1);
      mix(h, B, w);
      // (out round the side of it and under)
      h.p.add(gv.set(-0.06, -0.02, 0).multiplyScalar(Math.sin(w * Math.PI)).applyQuaternion(W));
      h.open = 0.7;
    }
    const last = track(u, 0.68, 0, 0.745, 1);
    if (last > 0 && (k.end === 'catch' || k.end === 'chop') && k.knob) {
      gv.copy(k.knob);
      const hit = track(u, 0.735, 1, 0.76, 0, 0.8, 0.5);
      if (k.end === 'chop') (gv.y += 0.09 * hit - 0.01), (gv.x -= 0.01);
      else gv.x -= 0.05 * hit;
      onGun(B, G, W, gv, k.end === 'chop' ? LEFT_CHOP : LEFT_CATCH, KNOB, 'flat', LOOSE);
      B.cup.set(PALM - 0.002, -0.07, 0);
      settlePalm(o, B, -1);
      B.open = 0.55;
      mix(h, B, last);
      h.open = 0.55;
      if (k.parts.charge) parts.charge = { z: k.end === 'chop' ? 0.05 * (1 - track(u, 0.755, 0, 0.765, 1)) : 0 };
      leave(o, h, G, W, track(u, 0.82, 0, 0.95, 1));
    } else if (last > 0 && k.end === 'slide') {
      const pull = track(u, 0.755, 0, 0.8, 0.036), shut = track(u, 0.805, 0, 0.82, 1), sl = k.parts.slide;
      gv.set(0, 0.066, 0.012);
      if (sl) (sl.geometry.boundingBox || sl.geometry.computeBoundingBox()), gv.set(0, sl.pivot.y + (sl.geometry.boundingBox.max.y + sl.geometry.boundingBox.min.y) / 2, sl.pivot.z + sl.geometry.boundingBox.max.z - 0.03);
      gv.z += pull;
      onGun(B, G, W, gv, LEFT_SLIDE, SLIDE, 'mag', LOOSE);
      B.gp.copy(B.p);
      cupOn(B, -1, -0.085, 0);
      settlePalm(o, B, -1);
      mix(h, B, last);
      if (sl) parts.slide = { z: pull * (1 - shut) };
      leave(o, h, G, W, track(u, 0.815, 0, 0.95, 1));
    } else leave(o, h, G, W, k.end === 'right' ? track(u, 0.665, 0, 0.76, 1) : track(u, 0.7, 0, 0.88, 1));
    return track(u, 0.02, 0, 0.12, 0.4, 0.3, 1, 0.42, 1, 0.56, 0.4, 0.7, 0);
  }
  // shells: from the pouch to the port, over and over (each: once a shell; few: twice in a reload)
  const x = k.kind === 'each' ? (o.relT || 0) / k.time : track(u, 0.12, 0, 0.14, 0.02, 0.82, 2), f = x - Math.floor(x), port = gv.copy(k.meta.loadPort || gv2.set(0, 0.085, -0.08));
  if (k.parts.barrels) parts.barrels = { rx: -0.5 * track(u, 0.02, 0, 0.12, 1, 0.84, 1, 0.92, 0) };
  if (k.parts.cyl) parts.cyl = { x: -0.03 * track(u, 0.04, 0, 0.12, 1, 0.84, 1, 0.92, 0) };
  port.y -= 0.013 + 0.026 * (1 - track(f, 0.62, 0, 0.72, 1));
  port.z += 0.045 * (1 - track(f, 0.7, 0, 0.88, 1));
  pinch(B, G, W, port, LEFT_SHELL, SHELL, LOOSE, -1);
  const S2 = pouchAt;
  onChest(S2, POUCH_L, LEFT_POUCH, SHELL);
  S2.cup.copy(B.cup);
  // (out of the port and down, a shell taken, up to it again)
  const down = x >= 1 || k.kind !== 'each' ? track(f, 0, 0, 0.32, 1) : 1, up = track(f, 0.38, 0, 0.66, 1);
  if (x < 1) mix(h, S2, track(f, 0, 0, 0.32, 1));
  else copy(h, B), mix(h, S2, down);
  mix(h, B, up);
  h.shell = f > 0.36 && f < 0.88 && x < (k.kind === 'each' ? 99 : 2);
  if (k.kind !== 'each') leave(o, h, G, W, track(u, 0.86, 0, 1, 1));
  return 0.6;
}
const SLIDE = { c: v3(), h: v3(0.0125, 0.013, 0.09), r: 0.005, q: qt() };
const home = place();
/** z of the middle of a magazine's floor. */
function bottomZ(m, b) {
  const p = m.geometry.attributes.position;
  let a = 9, c = -9;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < b.min.y + 0.012) (a = Math.min(a, p.getZ(i))), (c = Math.max(c, p.getZ(i)));
  return (a + c) / 2 + m.pivot.z;
}
/** Back to where the hand was before the reload (o.homeL: kept by gunArms). */
function leave(o, h, G, W, w) {
  if (w <= 0) return;
  copy(home, A);
  mix(h, home, w);
}

// ---------------------------------------------------------------- the fingers
const gP = v3(), gQ = qt(), hp = v3(), hq = qt(), tg = v3(), by = [v3(), v3()];
const made = (b, thumb, t) => [-1, 1].map((side) => {
  const out = new Float32Array(22);
  out.set(b);
  thumbLine(out, side, thumb, t);
  return out;
});
const OPEN_HAND = made([0.12, 0.3, 0.2, 0.1, 0.26, 0.18, 0.14, 0.3, 0.2, 0.22, 0.36, 0.22], 'fore', 0.1), SWING = made([0.42, 0.6, 0.4, 0.5, 0.68, 0.45, 0.58, 0.72, 0.48, 0.64, 0.74, 0.5], 'fore', 0.35);
const FISTED = made([0.95, 1.35, 0.8, 1.05, 1.4, 0.85, 1.1, 1.4, 0.85, 1.1, 1.3, 0.8], 'grip', 0.8);
/** The fingers of hand k (1 right) on h. first 2: the index is on its own - along the gun, or on the trigger; T: where that and the safety are. */
function hand(o, k, h, first, give, along, fire, swing = false, T = null) {
  const side = k ? 1 : -1, f = ((o.fing ||= [])[k] ||= { now: SWING[k].slice(), to: SWING[k].slice(), n: 0 }), dt = o._dt || 0.016;
  // (hands that are doing nothing new: one frame in three, each soldier's in his turn)
  const still = !o.now && f.n > 2 && f.sh === h.sh && f.f === h.f && fire > 0.4 && !(o.relU > 0 && o.relU < 1) && (k === 0 || o.safeAt > 0.5) && f.op === h.open;
  f.op = h.open;
  if ((o.near !== false || !f.n) && !(still && (f.beat = (f.beat ?? Math.floor(Math.random() * 3)) + 1) % 3)) {
    iq.copy(o.handQ[k]).invert();
    hp.copy(h.gp).sub(o.handP[k]).applyQuaternion(iq);
    hq.copy(iq).multiply(h.gq);
    if (swing) f.to.set(SWING[k]);
    else {
      // (afresh when there is something new in the hand, and now and then: it may have been moved to where another way round it is better)
      const small = h.sh === KNOB || h.sh === SHELL, warm = f.sh === h.sh && f.f === h.f && ++f.n % 24 !== 0;
      f.wrap ||= new Float32Array(22);
      f.sh = h.sh;
      f.f = h.f;
      if (small || !h.f || h.sh === SLIDE) {
        // (a thing by itself; and the gun behind it, where there is one)
        against(h.sh, null, hp, hq);
        if (BODY) alsoAgainst(BODY, gP.copy(o.gunG).sub(o.handP[k]).applyQuaternion(iq), gQ.copy(iq).multiply(o.gunW));
        closeOn(f.wrap, side, h.thumb, first, give + 0.001, warm);
      } else {
        against(null, h.f, hp, hq, h.dz);
        if (h.f !== BODY && BODY) alsoAgainst(BODY, gP.copy(o.gunG).sub(o.handP[k]).applyQuaternion(iq), gQ.copy(iq).multiply(o.gunW));
        closeOn(f.wrap, side, h.thumb, first, give + 0.0015, warm);
      }
      f.to.set(f.wrap);
      if (first === 2 && T && h.f) {
        const F = h.f, K = o.kindT === T ? o.trigX : ((o.kindT = T), (o.trigX = { r: skinAt(F, 1, T.y + 0.024, T.z - 0.012), l: T.safe === 'lever' ? skinAt(F, -1, T.sy, T.sz) : 0, top: T.safe === 'tang' ? skinAt(F, 0, 0, T.sz) : 0 }));
        const pull = fire < 0.13 ? 1 - fire / 0.13 : 0;
        if (along) tg.set(K.r + 0.0095, T.y + 0.022, T.z - 0.02);
        else tg.set(0.002, T.y - 0.001, T.z - 0.0086 + 0.006 * pull);
        indexTo(f.ix ||= new Float32Array(22), side, tg.applyQuaternion(hq).add(hp), along, f.n && f.was === along && f.item === o.item);
        f.was = along;
        f.item = o.item;
        for (const i of [0, 1, 2, 12]) f.to[i] = f.ix[i];
        // the thumb: on the safety while it is on and as it goes over; then forward along the gun's other side
        const sf = o.safe, on = along ? 1 : 1 - sstep(0.16, 0.34, o.safeAt);
        const zb = T.back;
        if (T.safe === 'lever') {
          tg.set(K.l - 0.0095, T.sy + 0.003 - 0.012 * (1 - sf), T.sz - 0.01 + 0.007 * (1 - sf)), gv3.set(K.l - 0.0095, T.sy - 0.024, Math.min(T.sz - 0.02, zb - 0.034));
          by[0].set(0.004, T.y + 0.004, zb + 0.014), by[1].set(K.l - 0.012, T.y + 0.01, zb - 0.002);
        } else if (T.safe === 'tang') {
          tg.set(-0.002, K.top + 0.0085, T.sz - 0.012 * (1 - sf)), gv3.set(-0.018, K.top - 0.006, T.sz - 0.018);
          by[0].set(0.022, K.top - 0.004, T.sz + 0.04), by[1].set(0.008, K.top + 0.012, T.sz + 0.02);
        } else {
          tg.set(0, T.sy + 0.006 - 0.012 * (1 - sf), T.sz + 0.01 * (1 - sf)), gv3.set(-0.021, T.sy - 0.036, T.sz - 0.034);
          by[0].set(0.006, T.sy - 0.034, zb + 0.016), by[1].set(-0.006, T.sy - 0.012, zb + 0.014);
        }
        for (const v of by) v.applyQuaternion(hq).add(hp);
        tg.lerp(gv3, 1 - on).applyQuaternion(hq).add(hp);
        thumbTo(f.to, side, tg, 14, by);
      } else if (first === 2) {
        const pull = fire < 0.12 ? 1 - fire / 0.12 : 0;
        f.to[0] = along ? 0.02 : 0.38 + 0.05 * pull;
        f.to[1] = along ? 0.14 : 0.8 + 0.32 * pull;
        f.to[2] = along ? 0.1 : 0.35 + 0.18 * pull;
        f.to[12] = 0;
      }
    }
    f.n ||= 1;
    const op = clamp(h.open, 0, 1), O = OPEN_HAND[k];
    if (op > 0.01) for (let i = 0; i < 22; i++) f.to[i] = lerp(f.to[i], i < 12 ? Math.min(f.to[i], O[i]) : O[i], op);
    if (!swing && k === 0 && (op > 0.01 || h.sh === SHELL || h.sh === KNOB)) thumbTo(f.to, side, null, 0);
    // (never quite still: a hand easing on what it holds)
    const t = o.time || 0;
    if (!swing) for (let i = first === 2 ? 1 : 0; i < 4; i++) f.to[i * 3 + 1] -= 0.03 * Math.max(0, Math.sin(t * 0.7 + i * 0.9 + k));
  }
  const r = 1 - Math.exp(-dt * 22), q = first === 2 && fire < 0.25 ? 1 - Math.exp(-dt * 60) : r;
  for (let i = 0; i < 22; i++) f.now[i] += (f.to[i] - f.now[i]) * (i < 3 || i > 11 ? q : r);
  bendFingers(o.bones, side, f.now);
}
/** The hands of somebody with nothing in them (or something in the fist only). */
export function restHands(o, fist) {
  for (const k of [0, 1]) {
    const f = ((o.fing ||= [])[k] ||= { now: SWING[k].slice(), to: SWING[k].slice(), n: 0 }), to = k && fist ? FISTED[k] : SWING[k];
    const r = 1 - Math.exp(-(o._dt || 0.016) * 14);
    for (let i = 0; i < 22; i++) f.now[i] += (to[i] - f.now[i]) * r;
    bendFingers(o.bones, k ? 1 : -1, f.now);
  }
}

// ---------------------------------------------------------------- the gun's own parts
let shellGeo = null, shellMat = null;
const levers = {};
/** The safety on the gun: a lever that swings down from ahead, or a slide pushed on. */
function drawSafety(o, k) {
  const T = k.trig, X0 = o.kindT === T ? o.trigX : null;
  if (!T || !X0 || T.safe === 'hammer' || o.near === false) {
    if (o.lever) o.lever.visible = false;
    return;
  }
  if (!o.lever || o.lever.parent !== o.weapon || o.lever.kind !== T.safe) {
    o.lever?.removeFromParent();
    if (!levers.mat) {
      levers.mat = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.45, metalness: 0.6 });
      const hub = new THREE.CylinderGeometry(0.0046, 0.0052, 0.004, 14).rotateZ(HALF).toNonIndexed(), arm = new THREE.BoxGeometry(0.0032, 0.0052, 0.017).translate(-0.0012, 0, -0.0095).toNonIndexed(), end = new THREE.BoxGeometry(0.005, 0.0062, 0.004).translate(-0.002, 0, -0.0165).toNonIndexed();
      levers.lever = merge([hub, arm, end]);
      levers.tang = merge([0, 1, 2, 3].map((i) => new THREE.BoxGeometry(0.009, 0.0028 + (i % 2) * 0.0012, 0.0035).translate(0, 0.001, i * 0.0035 - 0.005).toNonIndexed()));
    }
    o.lever = new THREE.Mesh(levers[T.safe], levers.mat);
    o.lever.kind = T.safe;
    o.weapon.add(o.lever);
  }
  o.lever.visible = true;
  if (T.safe === 'lever') {
    o.lever.position.set(X0.l - 0.0015, T.sy, T.sz);
    o.lever.rotation.x = -1.35 * (1 - o.safe);
  } else o.lever.position.set(0, X0.top, T.sz - 0.012 * (1 - o.safe));
}
function merge(gs) {
  const n = gs.reduce((a, g) => a + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const a = new Float32Array(n * 3);
    let at = 0;
    for (const g of gs) a.set(g.attributes[name].array, at), (at += g.attributes[name].array.length);
    out.setAttribute(name, new THREE.BufferAttribute(a, 3));
  }
  return out;
}
function drawParts(o, k, G, W, shell) {
  const wm = o.weapon?.getObjectByName('weaponMesh');
  if (!wm || !k.a) return;
  const mag = o.reloadW > 0.3 && k.kind === 'mag' && o.magOn && o.relU < 0.6 && o.relU > 0.13;
  let any = mag;
  for (const n in parts) if (k.parts[n] && (parts[n].z || parts[n].rz || parts[n].rx || parts[n].x)) any = true;
  const M = (o.gunParts ||= {});
  if (M.item !== o.item || M.wm !== wm) {
    clearParts(o);
    M.item = o.item;
    M.wm = wm;
    M.list = {};
  }
  if (any && !M.on) {
    M.whole = wm.geometry;
    wm.geometry = k.a.body;
    M.on = true;
  } else if (!any && M.on) {
    wm.geometry = M.whole;
    M.on = false;
  }
  for (const n in k.parts) {
    let m = M.list[n];
    if (!M.on) {
      if (m) m.visible = false;
      continue;
    }
    if (!m) {
      m = M.list[n] = new THREE.Mesh(k.parts[n].geometry, wm.material);
      o.weapon.add(m);
    }
    m.visible = true;
    m.material = wm.material;
    const p = parts[n];
    m.position.copy(k.parts[n].pivot);
    m.quaternion.identity();
    if (p) (m.position.x += p.x || 0), (m.position.z += p.z || 0), m.rotation.set(p.rx || 0, 0, p.rz || 0);
    if (n === 'mag' && mag) {
      const g = k.meta.magGrab || gv2.set(0, k.pistol ? -0.05 : -0.03, k.pistol ? 0.02 : -0.13);
      iq.copy(W).invert();
      m.quaternion.copy(iq).multiply(magQ);
      m.position.copy(k.parts.mag.pivot).sub(g).applyQuaternion(m.quaternion).add(gv.copy(magP).sub(G).applyQuaternion(iq));
      m.visible = !o.magGone;
    }
  }
  if (shell !== null && !o.shellMesh) {
    shellGeo ||= new THREE.CylinderGeometry(0.0095, 0.0095, 0.06, 10).rotateX(HALF);
    shellMat ||= new THREE.MeshLambertMaterial({ color: 0xa8321f });
    o.shellMesh = new THREE.Mesh(shellGeo, shellMat);
    o.bones[CHEST].add(o.shellMesh);
  }
  if (o.shellMesh) {
    o.shellMesh.visible = shell !== null;
    if (shell !== null) {
      const sd = shell, h = held;
      o.shellMesh.position.copy(h.cup).applyQuaternion(o.handQ[sd]).add(o.handP[sd]);
      o.shellMesh.quaternion.copy(h.gq);
    }
  }
}
export function clearParts(o) {
  const M = o.gunParts;
  if (o.shellMesh) o.shellMesh.visible = false;
  if (!M) return;
  if (M.on && M.wm) M.wm.geometry = M.whole;
  for (const n in M.list) M.list[n].removeFromParent();
  M.on = false;
  M.item = M.wm = null;
  M.list = {};
}
