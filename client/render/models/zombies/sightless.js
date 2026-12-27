// The Sightless (ZTYPE.BOSS_SIGHTLESS), what lives at the bottom of the cave: its model, how it moves, its scream and its
// swing (gathered by zombies/index.js). Nearly five metres of something that was people once and has been stone's
// neighbour since: hide the white of flowstone, a back grown into stalagmites, arms it walks on, and for a head no
// more than a mouth with a throat that lights when it screams. No eyes at all; the ears are down its neck.
import { ZTYPE } from '../../../../shared/defs.js';
import { MeshBuilder, mulberry32, fbm3, smooth, color, mulColor, clamp } from '../skinning.js';
import { CR } from '../charTextures.js';
import { hulk, field, bigHand, bigFoot, shard, blister, ringLoft } from '../monsters.js';
import { surfPoint } from '../humans.js';
import { SPINE, CHEST, JAW, humanP, addHumanoidBones } from '../characters/skeleton.js';
import { clearPose, R, arm, headLook, legsStatic } from '../characters/posekit.js';

const PI = Math.PI;
export const type = ZTYPE.BOSS_SIGHTLESS;

function buildSightless() {
  const P = humanP({
    hipY: 1.55, hipW: 0.3, thighLen: 0.76, shinLen: 0.7, spineLen: 0.45, chestLen: 0.62, neckOff: 0.7, neckLen: 0.36,
    headR: 0.34, shoulderW: 0.84, shoulderDrop: 0.06, uarmLen: 1.25, farmLen: 1.3, handLen: 0.55, headZ: -0.62, neckZ: -0.32, depth: 0.6,
  });
  const skinC = 0xb4aa9c;
  const mb = new MeshBuilder();
  addHumanoidBones(mb, P);
  mb.dirt = { y0: 0.8, k: 0.5 };
  mb.blood([0, 3.3, -0.9], 0.3, 0.9);
  mb.blood([0.95, 0.7, -0.1], 0.5, 0.9);
  mb.blood([-0.95, 0.7, -0.1], 0.5, 0.9);
  const yH = P.hipY, yS = P.spineY, yC = P.chestY, ySh = P.shoulderY, yE = P.elbowY, yW = P.wristY;
  // hide like flowstone: bands of white and rust running down it, raw where it has split
  const hideT = (p, n, c) => {
    const band = fbm3(p.x * 4, p.y * 0.7, p.z * 4, 3, 61);
    c.lerp(color(0x8a6a48), clamp((band - 0.5) * 3, 0, 0.6));
    c.lerp(color(0xe2dcd0), clamp(n.y * 0.5, 0, 0.45));
    if (Math.abs(fbm3(p.x * 2.2, p.y * 2.2, p.z * 2.2, 3, 13) - 0.5) < 0.012) c.lerp(color(0x4a1a18), 0.7);
  };
  const tf = field([
    { t: 0.55, y: yC + 0.3, st: 0.4, sy: 0.2, k: 0.06, sym: true },
    { t: 0, y: yC + 0.1, st: 0.12, sy: 0.4, k: -0.05 },
    ...[0, 1, 2, 3, 4].map((i) => ({ t: 1.0, y: yC + 0.3 - i * 0.13, st: 0.7, sy: 0.026, k: 0.05, sym: true })), // ribs
    { t: 0, y: yS, st: 0.7, sy: 0.16, k: -0.11 },
    { t: PI, ridge: 't', st: 0.1, k: 0.07, y0: yH - 0.1, y1: ySh + 0.2, fade: 0.15 },
    { t: PI - 0.8, y: ySh - 0.1, st: 0.45, sy: 0.3, k: 0.12, sym: true },
  ]);
  const B = hulk(mb, P, {
    skin: { color: skinC, region: CR.ROT, mottle: 0.2, tint: hideT }, raw: 0x6a2420, rawAt: -0.05, shade: 7, tf,
    torso: [
      [1.3, 0.14, 0.13, 0.15, 2], [1.42, 0.42, 0.27, 0.32, 2.4], [1.56, 0.52, 0.34, 0.38, 2.4], [1.8, 0.45, 0.3, 0.34, 2.3], [2.02, 0.42, 0.3, 0.34, 2.3],
      [2.3, 0.56, 0.4, 0.42, 2.4], [2.6, 0.74, 0.5, 0.54, 2.5], [2.9, 0.86, 0.52, 0.64, 2.5], [3.15, 0.86, 0.48, 0.7, 2.5, 0, 0.03], [3.36, 0.66, 0.44, 0.66, 2.4, 0, 0], [3.55, 0.42, 0.4, 0.5, 2.2, 0, -0.06], [3.7, 0.24, 0.26, 0.3, 2, 0, -0.12],
    ],
    nu: 26, nvT: 24, neck: [0.25, 0.2], neckDown: 0.2, neckBack: 0.05,
    arm: (s) => [
      [yW - 0.04, 0.13, 0.12, 0.12], [yW + 0.16, 0.16, 0.14, 0.15], [yE - 0.7, 0.2, 0.18, 0.19], [yE - 0.3, 0.25, 0.22, 0.24], [yE - 0.06, 0.2, 0.19, 0.22], [yE + 0.08, 0.18, 0.18, 0.21],
      [yE + 0.5, 0.23, 0.24, 0.23], [yE + 0.9, 0.24, 0.25, 0.24], [ySh - 0.12, 0.28, 0.29, 0.3, 2, s * 0.02], [ySh + 0.08, 0.28, 0.27, 0.29], [ySh + 0.22, 0.2, 0.19, 0.21, 2, -s * 0.04], [ySh + 0.3, 0.08, 0.08, 0.09, 2, -s * 0.1],
    ],
    af: (side) => field([{ t: 0, y: yE + 0.5, st: 0.7, sy: 0.26, k: 0.04 }, { t: PI, y: yE + 0.02, st: 0.5, sy: 0.08, k: 0.07 }, { t: side * 1.4, ridge: 't', st: 0.1, k: -0.03, y0: yW + 0.3, y1: ySh - 0.3, fade: 0.2 }]),
    nuA: 14, nvA: 18,
    leg: () => [
      [P.ankleY - 0.01, 0.12, 0.12, 0.13], [P.ankleY + 0.12, 0.13, 0.13, 0.15], [P.kneeY - 0.4, 0.16, 0.15, 0.2], [P.kneeY - 0.12, 0.18, 0.17, 0.2], [P.kneeY + 0.03, 0.19, 0.2, 0.18],
      [P.thighY - 0.4, 0.22, 0.22, 0.22], [P.thighY - 0.12, 0.28, 0.28, 0.28], [P.thighY + 0.08, 0.3, 0.29, 0.31], [P.thighY + 0.22, 0.23, 0.23, 0.24],
    ],
  });
  const { T, arms } = B;
  const hr = P.headR;
  const skin = { color: mulColor(skinC, 1.05), region: CR.ROT, mottle: 0.18, tint: hideT };
  const wet = { region: CR.FLESH, mottle: 0.2, blood: false, ao: false };
  const jb = mb.bonePos('jaw'), hb = mb.bonePos('head');
  // (ringLoft works in the model's own space, everything else in the bone's)
  const M = (x, y, z) => [x * hr, hb[1] + y * hr, hb[2] + z * hr];
  // the head: a long blind skull, smooth where eyes would be, open at the front all the way back
  ringLoft(mb, 'head', [
    { c: M(0, 0.7, 0.75), rx: hr * 0.55, ry: hr * 0.55 },
    { c: M(0, 1.0, 0.3), rx: hr * 0.88, ry: hr * 0.74 },
    { c: M(0, 1.16, -0.35), rx: hr * 0.95, ry: hr * 0.66 },
    { c: M(0, 1.2, -1.0), rx: hr * 0.82, ry: hr * 0.48 },
    { c: M(0, 1.12, -1.45), rx: hr * 0.6, ry: hr * 0.32 },
  ], { nu: 16, sub: 3, up: [0, 1, 0], cap0: hr * 0.2, cap1: hr * 0.12, ...skin });
  // the lower jaw, on its bone
  const J = (x, y, z) => [x * hr, hb[1] + y * hr - jb[1], hb[2] + z * hr - jb[2]];
  const H = (x, y, z) => [x * hr, y * hr, z * hr];
  ringLoft(mb, 'jaw', [
    { c: M(0, 0.34, 0.45), rx: hr * 0.62, ry: hr * 0.3 },
    { c: M(0, 0.2, -0.2), rx: hr * 0.76, ry: hr * 0.24 },
    { c: M(0, 0.16, -0.9), rx: hr * 0.64, ry: hr * 0.19 },
    { c: M(0, 0.24, -1.36), rx: hr * 0.42, ry: hr * 0.13 },
  ], { nu: 14, sub: 2, up: [0, 1, 0], cap0: hr * 0.12, cap1: hr * 0.08, ...skin });
  // its throat, and the light in it
  mb.ellip('head', H(0, 0.58, -0.15), [hr * 0.62, hr * 0.36, hr * 0.85], { ws: 10, hs: 8, color: 0x3a0a0a, ...wet });
  mb.ellip('head', H(0, 0.58, -0.62), [hr * 0.34, hr * 0.2, hr * 0.42], { ws: 9, hs: 7, color: 0x58e0c8, glow: 0.9, ...wet });
  // teeth: two rows, needles of calcite
  for (let i = 0; i < 13; i++) {
    const a = -1.25 + (i / 12) * 2.5;
    const x = Math.sin(a) * 0.72, z = -0.42 - Math.cos(a) * 0.98;
    const l = 0.42 + 0.2 * ((i * 5) % 3) / 2;
    mb.spike('head', H(x, 0.92, z), H(x * 1.02, 0.92 - l, z - 0.08), hr * 0.075, { rs: 4, color: 0xe6dcc2, region: CR.BONE, blood: false });
    if (i % 2 === 0) mb.spike('jaw', J(x * 0.84, 0.26, z * 0.93), J(x * 0.9, 0.26 + l * 0.9, z * 0.98), hr * 0.07, { rs: 4, color: 0xdcd0b4, region: CR.BONE, blood: false });
  }
  // the ears: gills of thin skin down each side of the skull, red inside
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) mb.ellip('head', H(s * (1.02 - i * 0.08), 1.2 - i * 0.34, 0.1 + i * 0.2), [hr * 0.09, hr * 0.32, hr * 0.42], { ws: 7, hs: 6, rot: [0.4, -s * 0.5, s * 0.5], color: i % 2 ? 0x9a4a42 : 0xc0a898, region: CR.ROT, mottle: 0.2, blood: false });
  // its back: stalagmites, and the pearls of a cave pool between them
  const rnd = mulberry32(909);
  for (let i = 0; i < 17; i++) {
    const y = yS + 0.1 + (i / 16) * (ySh + 0.12 - yS);
    const t = PI + (rnd() - 0.5) * 1.7;
    const a = surfPoint(T, t, y, -0.06);
    const l = 0.22 + rnd() * 0.5 * (y > yC ? 1 : 0.6);
    shard(mb, T.wts(y, a[0]), a, [a[0] * 1.15, a[1] + l, a[2] + l * 0.55], 0.06 + rnd() * 0.05, { rs: 6, color: rnd() < 0.5 ? 0xd8cdb8 : 0xa88a64 });
  }
  for (let i = 0; i < 12; i++) blister(mb, T, PI + (rnd() - 0.5) * 2.4, yC - 0.2 + rnd() * 0.9, 0.05 + rnd() * 0.05, 0.7, { color: 0x58d0b8, glow: 0.55, rim: 0x8a7a66, ws: 7, hs: 5 });
  for (const s of [0, 1]) for (let i = 0; i < 4; i++) {
    const y = yE - 0.1 - i * 0.24;
    shard(mb, arms[s].wts(y), surfPoint(arms[s], PI, y, -0.05), (([x, yy, z]) => [x, yy + 0.2, z + 0.22])(surfPoint(arms[s], PI, y, 0)), 0.05, { rs: 5, color: 0xcabda4 });
  }
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R';
    bigHand(mb, 'hand' + n, s, { scale: 3.5, curl: 0.55, spread: 1.15, thick: 1.15, fingerMul: 1.5, claws: 0.26, skin: mulColor(skinC, 0.9), region: CR.ROT, tint: hideT, nu: 6, nail: 0xcabda4 });
    bigFoot(mb, 'foot' + n, s, { w: 2.7, l: 2.3, h: 2.3, skin: mulColor(skinC, 0.88), region: CR.ROT, tint: hideT, claws: 0.12, toes: 4 });
  }
  mb.aoStrength = 0.36;
  return { mb, P };
}

// the light in its throat and on its back beats slowly
export const glow = (time, off) => 0.7 + 0.45 * Math.max(0, Math.sin(time * 1.7 + off)) ** 3;

export const style = {
  walkLean: -0.42, runLean: -0.55, cycleWalk: 3.2, cycleRun: 4.0, walkStride: 0.36, walkKnee: 0.5, runStride: 0.5, runKnee: 0.75,
  limp: 0, sway: 0.9, armWalk: 0.55, armDroop: 0.2, armSwing: 0.45, armRun: 0.6, elbow: 0.3, headPitch: 0.05, headTilt: 0.25, jaw: 0.3, legSplay: 0.12, idleLean: -0.36, roar: true,
};

/** Its special: it rears back, arms wide, and screams at the roof */
function poseScream(z, p) {
  const t = z.stateT;
  clearPose(p, z.nb);
  const k = smooth(t / 0.45);
  const sh = Math.sin(t * 36) * 0.035 * k;
  legsStatic(z, p, 0.36, -0.5, -0.1, -0.25, 0.16);
  z.standOn = true;
  R(p, SPINE, -0.3 + 0.42 * k, 0, 0);
  R(p, CHEST, -0.2 + 0.42 * k + sh, 0, 0);
  arm(p, 0, 0.4 + 0.5 * k + sh, 0.25 + 0.95 * k, 0.3, 0.4 + 0.5 * k, 0.3);
  arm(p, 1, 0.4 + 0.5 * k - sh, 0.25 + 0.95 * k, 0.3, 0.4 + 0.5 * k, 0.3);
  headLook(p, 0.1 + 0.75 * k + sh, 0, 0, 0.45);
  R(p, JAW, -0.3 - 0.75 * k, 0, 0);
}

export { buildSightless as build, poseScream as special };
export { abomSweep as attack } from './abomination.js';
