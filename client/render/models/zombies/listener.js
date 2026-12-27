// The Listener (ZTYPE.LISTENER, the cave's): its model, how it moves and how it stands listening (gathered by
// zombies/index.js). Somebody who has been down there so long that the skin has grown over their eyes, and the ears have
// grown to do their work: white as a cave fish, taller than anybody, all bone and hands.
import { ZTYPE } from '../../../../shared/defs.js';
import { MeshBuilder, fbm3, smooth, color } from '../skinning.js';
import { CR } from '../charTextures.js';
import { bigHand, bigFoot, shard, ringLoft } from '../monsters.js';
import { surfPoint } from '../humans.js';
import { SPINE, CHEST, JAW, humanP } from '../characters/skeleton.js';
import { clearPose, R, arm, headLook, legsStatic } from '../characters/posekit.js';
import { buildingFar, exposedRibs, standardHumanoid } from './helpers.js';

const PI = Math.PI;
export const type = ZTYPE.LISTENER;
export const calibrateRun = true;

// skin that has never seen the sun: the veins stand blue through it, and the limestone has dried on it
export const pale = (seed) => (p, n, c) => {
  const v = fbm3(p.x * 8, p.y * 3.4, p.z * 8, 3, seed);
  if (Math.abs(v - 0.5) < 0.02) c.lerp(color(0x50607c), 0.5);
  const m = fbm3(p.x * 5, p.y * 5, p.z * 5, 2, seed + 7);
  if (m > 0.6) c.lerp(color(0x9a8a72), Math.min(0.5, (m - 0.6) * 4));
};

/** An ear like a bat's: a cupped leaf standing off the side of the head. s: side; k: its size */
export function batEar(mb, P, s, k, skin) {
  const r = P.headR;
  const b = mb.bonePos('head'); // (ringLoft works in the model's own space)
  const rings = [];
  for (let i = 0; i <= 6; i++) {
    const u = i / 6;
    rings.push({ c: [s * r * (0.8 + 0.95 * u * k), b[1] + r * (0.75 + 1.7 * u * k), b[2] + r * (0.12 + 0.35 * u)], rx: r * k * (0.16 + 0.5 * Math.sin(Math.min(1, u * 1.15) * PI) ** 0.8) * (1 - u * 0.25), ry: r * 0.07 * (1.2 - u * 0.6) });
  }
  ringLoft(mb, 'head', rings, { nu: 8, sub: 1, up: [s * 0.55, 0.1, -0.8], color: skin, region: CR.ROT, mottle: 0.1, tint: (p, n, c) => n.z < -0.3 && c.lerp(color(0x8a3c3c), 0.55), cap0: 0.004, cap1: 0.004 });
}

function buildListener() {
  const P = humanP({ hipY: 1.12, hipW: 0.1, thighLen: 0.54, shinLen: 0.52, spineLen: 0.15, chestLen: 0.22, neckOff: 0.2, neckLen: 0.15, headR: 0.104, shoulderW: 0.17, uarmLen: 0.4, farmLen: 0.42, handLen: 0.22 });
  const far = buildingFar();
  const skinC = 0xc6bfb4;
  const L = {
    dead: true, skin: skinC, blind: true, noBrows: true, hair: null,
    face: { sockets: 1.5, gaunt: 1, rot: 0.15, lips: 0.2, jaw: 0.9, cheek: 1.4, brow: 0.5, ear: 0.2, nose: 0.5 },
    gaunt: 1, build: { w: 0.86, arm: 0.74, leg: 0.78, neck: 0.72 },
    top: null, pants: { color: 0x3a342a, region: CR.CANVAS, shorts: true, tear: 0.3, tearY: 0.2 }, shoes: null,
    skinTint: pale(31), fang: true, fingerMul: 1.4, claws: 0.04,
    noHands: !far, noFeet: !far,
    blood: [[[0, 1.7, -0.15], 0.1, 0.9]], dirt: { y0: 0.4, k: 0.6 },
  };
  const mb = new MeshBuilder();
  const built = standardHumanoid(mb, P, L);
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R';
    batEar(mb, P, s, 1, skinC);
    if (far) continue;
    bigHand(mb, 'hand' + n, s, { scale: 1.35, curl: 0.5, spread: 1.25, fingerMul: 1.7, claws: 0.06, skin: skinC, region: CR.ROT, tint: pale(33), nail: 0x4a4234 });
    bigFoot(mb, 'foot' + n, s, { w: 1.0, l: 1.3, h: 1, skin: skinC, region: CR.ROT, tint: pale(33), claws: 0.02 });
  }
  if (!far) {
    exposedRibs(mb, P, 1, -0.04, 4, built);
    for (let i = 0; i < 9; i++) {
      const y = P.hipY + 0.08 + i * 0.055;
      const a = surfPoint(built.T, PI, y, -0.006);
      shard(mb, built.T.wts(y, 0), a, [0, a[1] + 0.01, a[2] + 0.03], 0.016, { rs: 4, color: 0xb8ac98 });
    }
  }
  return { mb, P };
}

export const style = {
  walkLean: -0.32, runLean: -0.75, cycleWalk: 1.5, cycleRun: 2.9, walkStride: 0.36, walkKnee: 0.6, runStride: 0.75, runKnee: 1.0,
  limp: 0, sway: 0.3, elbow: 0.9, headPitch: 0.05, headTilt: 0.42, jaw: 0.18, idleLean: -0.24, neckFwd: 0.35, shoulderRoll: 0.2, armOut: 0.2,
};

/** Its special: it stands bolt upright, the head turning from side to side after the sound */
function poseListen(z, p) {
  const t = z.stateT;
  clearPose(p, z.nb);
  const k = smooth(t / 0.3);
  legsStatic(z, p, 0.1, -0.15, -0.05, -0.1, 0.1);
  R(p, SPINE, -0.05 * k, 0, 0);
  R(p, CHEST, 0.08 * k, 0, 0);
  arm(p, 0, 0.3, 0.25 * k, 0.2, 1.2 * k, 0.4);
  arm(p, 1, 0.3, 0.25 * k, 0.2, 1.2 * k, 0.4);
  headLook(p, 0.1, Math.sin(t * 2.2) * 0.6, 0.45 * Math.sin(t * 1.3), 0.4);
  R(p, JAW, -0.3 * k, 0, 0);
}

export { buildListener as build, poseListen as special };
