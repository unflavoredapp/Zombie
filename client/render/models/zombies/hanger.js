// The Hanger (ZTYPE.HANGER, the cave's): its model and how it moves (gathered by zombies/index.js). A caver in what is left
// of an orange suit and a cracked helmet, the hands and feet grown into hooks that hold on to rock. Up there it hangs
// by its feet with its arms folded (special / frozen); down here it scuttles on all fours. It is turned upside down
// by entities/zombiekinds.js (hangerFlip).
import { ZTYPE, ZANIM } from '../../../../shared/defs.js';
import { MeshBuilder, fbm3, color, clamp } from '../skinning.js';
import { CR } from '../charTextures.js';
import { bloodied } from '../deadlooks.js';
import { bigHand, bigFoot, shard } from '../monsters.js';
import { surfPoint } from '../humans.js';
import { SPINE, CHEST, JAW, humanP } from '../characters/skeleton.js';
import { clearPose, R, arm, headLook, legsStatic } from '../characters/posekit.js';
import { buildingFar, standardHumanoid } from './helpers.js';

const PI = Math.PI;
export const type = ZTYPE.HANGER;
export const calibrateRun = true;

function buildHanger() {
  const P = humanP({ hipY: 0.94, hipW: 0.1, thighLen: 0.44, shinLen: 0.44, spineLen: 0.13, chestLen: 0.19, neckOff: 0.18, neckLen: 0.12, headR: 0.1, shoulderW: 0.18, uarmLen: 0.4, farmLen: 0.4, handLen: 0.2 });
  const far = buildingFar();
  const skinC = 0x8c8478;
  const mud = (p, n, c) => {
    const k = fbm3(p.x * 6, p.y * 5, p.z * 6, 3, 71);
    c.lerp(color(0x5a4a36), clamp((k - 0.42) * 3.4, 0, 0.8));
  };
  const L = {
    dead: true, skin: skinC, eye: 0xd8d8c8, eyeGlow: 0.35, noBrows: true, hair: null,
    face: { sockets: 2, gaunt: 1, rot: 0.6, lips: 0.2, jaw: 1.2, cheek: 1.3 },
    gaunt: 0.95, build: { w: 0.92, arm: 0.84, leg: 0.84, neck: 0.8 },
    top: { kind: 'shirt', color: 0xb45a1c, region: CR.CANVAS, sleeves: 'long', tear: 0.22, hem: 0.02, collar: 'crew', tint: mud },
    pants: { color: 0xa85218, region: CR.CANVAS, tear: 0.2, tearY: 0.3, tint: bloodied(5, 0.4) },
    shoes: null, fang: true, missingTeeth: 0x14, noHands: !far, noFeet: !far,
    blood: [[[0, 1.45, -0.1], 0.12, 1]], dirt: { y0: 0.7, k: 0.8 },
  };
  const mb = new MeshBuilder();
  const built = standardHumanoid(mb, P, L);
  const hr = P.headR;
  // the helmet, and its dead lamp
  const shell = { color: 0xc8c2a8, region: CR.PLAIN, mottle: 0.3, tint: mud };
  mb.ellip('head', [0, hr * 1.42, hr * 0.12], [hr * 1.12, hr * 0.78, hr * 1.24], { ws: far ? 8 : 14, hs: far ? 6 : 9, ...shell });
  if (!far) {
    mb.seg('head', [0, hr * 1.55, -hr * 1.02], [0, hr * 1.55, -hr * 1.3], hr * 0.24, hr * 0.27, { rs: 9, color: 0x26241f, region: CR.PLAIN, caps: 2, blood: false });
    mb.ellip('head', [0, hr * 1.55, -hr * 1.3], [hr * 0.2, hr * 0.2, hr * 0.05], { ws: 8, hs: 5, color: 0x6a7274, region: CR.PLAIN, blood: false });
    for (const s of [-1, 1]) {
      const n = s < 0 ? 'L' : 'R';
      bigHand(mb, 'hand' + n, s, { scale: 1.45, curl: 0.9, spread: 1.2, fingerMul: 1.6, claws: 0.085, skin: skinC, region: CR.ROT, tint: mud });
      bigFoot(mb, 'foot' + n, s, { w: 1.1, l: 1.6, h: 1.05, skin: skinC, region: CR.ROT, tint: mud, claws: 0.08, toes: 4 });
    }
    for (let i = 0; i < 7; i++) {
      const y = P.hipY + 0.1 + i * 0.06;
      const a = surfPoint(built.T, PI, y, -0.004);
      shard(mb, built.T.wts(y, 0), a, [0, a[1] - 0.03, a[2] + 0.06], 0.014, { rs: 4 });
    }
  }
  return { mb, P };
}

export const style = {
  walkLean: -1.0, runLean: -1.1, cycleWalk: 1.0, cycleRun: 2.2, walkStride: 0.45, walkKnee: 0.7, runStride: 0.7, runKnee: 0.95,
  baseT: 1.1, baseK: 1.8, limp: 0, sway: 0.5, elbow: 0.5, headPitch: 0.3, headTilt: 0.2, jaw: 0.35, quad: true, idleLean: -1.05,
};

/** Hanging, and about to let go: the legs straight up into the rock, the arms reaching for whoever is below */
function poseReach(z, p) {
  const t = z.stateT;
  clearPose(p, z.nb);
  const warn = z.state === ZANIM.SPECIAL ? Math.min(1, t / 0.25) : 0;
  const tr = Math.sin(t * 44) * 0.03 * warn;
  legsStatic(z, p, 0.12, -0.2, 0.05, -0.12, 0.08);
  R(p, SPINE, -0.12 + tr, 0, 0);
  R(p, CHEST, -0.1, 0, 0);
  arm(p, 0, 1.2 + 1.7 * warn, 0.15 + 0.2 * warn, 0.3, 1.8 - 1.5 * warn, 0.6);
  arm(p, 1, 1.2 + 1.7 * warn, 0.15 + 0.2 * warn, 0.3, 1.8 - 1.5 * warn, 0.6);
  headLook(p, 0.35 + 0.4 * warn, 0, 0, 0.4);
  R(p, JAW, -0.15 - 0.7 * warn, 0, 0);
}

export { buildHanger as build, poseReach as special };
