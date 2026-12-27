// The Drowned (ZTYPE.DROWNED, the cave's rivers): its model and its stroke (gathered by zombies/index.js). A diver whose
// air ran out: the wetsuit split over a body the water has swollen, a cracked mask still on, webbed hands. It is laid
// along the water by entities/zombiekinds.js (drownedSwim).
import { ZTYPE, ZANIM } from '../../../../shared/defs.js';
import { MeshBuilder, fbm3, color, clamp } from '../skinning.js';
import { CR } from '../charTextures.js';
import { bigHand } from '../monsters.js';
import { SPINE, CHEST, JAW, THIGH_L, SHIN_L, FOOT_L, THIGH_R, SHIN_R, FOOT_R, humanP } from '../characters/skeleton.js';
import { clearPose, R, arm, headLook } from '../characters/posekit.js';
import { buildingFar, standardHumanoid, swollen } from './helpers.js';

export const type = ZTYPE.DROWNED;

function buildDrowned() {
  const P = humanP({ headR: 0.106, neckLen: 0.09, uarmLen: 0.31, farmLen: 0.3, handLen: 0.2 });
  const far = buildingFar();
  const skinC = 0x8a9c8e;
  const slime = (p, n, c) => {
    const k = fbm3(p.x * 5, p.y * 7, p.z * 5, 3, 23);
    c.lerp(color(0x2c4a30), clamp((k - 0.5) * 4, 0, 0.6));
  };
  const L = {
    dead: true, skin: skinC, eye: 0xe6f0e0, eyeGlow: 0.5, noBrows: true, hair: null,
    face: { sockets: 1.6, gaunt: 0.2, rot: 0.8, lips: 0.9, jaw: 1.1, cheek: 0.8 },
    gaunt: 0.1, build: { w: 1.12, arm: 1.05, leg: 1.02, neck: 1.1 },
    top: { kind: 'shirt', color: 0x15181c, region: CR.LEATHER, sleeves: 'long', tear: 0.16, hem: 0, collar: 'crew', tint: slime },
    pants: { color: 0x15181c, region: CR.LEATHER, tear: 0.12, tearY: 0.25, tint: slime },
    shoes: null, skinTint: swollen(19), noHands: !far, blood: [], dirt: { y0: 0, k: 0 },
  };
  const mb = new MeshBuilder();
  standardHumanoid(mb, P, L);
  const hr = P.headR;
  const black = { color: 0x101214, region: CR.LEATHER, mottle: 0.15, blood: false };
  // the tank on its back, and the fins
  mb.seg('chest', [0, -0.22, 0.2], [0, 0.2, 0.2], 0.085, 0.085, { rs: far ? 6 : 12, color: 0xa8922a, region: CR.PLAIN, mottle: 0.35, caps: 2, blood: false, tint: slime });
  mb.seg('chest', [0, 0.2, 0.2], [0, 0.27, 0.2], 0.045, 0.03, { rs: 7, color: 0x55585a, region: CR.PLAIN, caps: 2, blood: false });
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R';
    mb.box('foot' + n, [0, -0.05, -0.2], [0.17, 0.02, 0.42], { ...black, tint: slime });
    if (!far) bigHand(mb, 'hand' + n, s, { scale: 1.3, curl: 0.35, spread: 1.4, fingerMul: 1.35, claws: 0.035, skin: skinC, region: CR.ROT, tint: swollen(21) });
  }
  if (!far) {
    // the mask: its skirt, and what is left of the glass
    mb.ellip('head', [0, hr * 1.12, -hr * 0.86], [hr * 0.86, hr * 0.42, hr * 0.3], { ws: 12, hs: 7, ...black });
    mb.ellip('head', [0, hr * 1.12, -hr * 1.02], [hr * 0.7, hr * 0.31, hr * 0.2], { ws: 12, hs: 7, color: 0xa8d0b8, glow: 0.35, region: CR.PLAIN, blood: false, mottle: 0.3 });
    // the hose, off its regulator, trailing over the shoulder
    mb.tube('chest', [[0.03, 0.26, 0.2], [0.16, 0.36, 0.12], [0.22, 0.28, -0.06], [0.2, 0.08, -0.2], [0.26, -0.1, -0.24]], 0.014, 0.012, { rs: 6, ts: 12, ...black });
  }
  return { mb, P };
}

export const style = { walkLean: -0.1, runLean: -0.15, cycleWalk: 1.4, cycleRun: 2.2, limp: 0, sway: 0.4, headPitch: 0.4, headTilt: 0.15, jaw: 0.35, idleLean: -0.05 };

// it swims in every state it has: a flutter of the legs, a long pull of the arms. Dead, it hangs in the water
function poseSwim(z) {
  const p = z.pose;
  const t = z.time + z.off;
  clearPose(p, z.nb);
  const dead = z.state === ZANIM.DEAD;
  const bite = z.state === ZANIM.ATTACK ? Math.min(1, z.stateT / 0.12) : 0;
  const f = dead ? 0 : z.state === ZANIM.RUN ? 7.5 : 3.6;
  const a = Math.sin(t * f) * (dead ? 0 : 0.36);
  R(p, THIGH_L, a + 0.05, 0, -0.05);
  R(p, SHIN_L, -0.22 - Math.max(0, -a) * 0.8, 0, 0);
  R(p, FOOT_L, -0.75, 0, 0);
  R(p, THIGH_R, -a + 0.05, 0, 0.05);
  R(p, SHIN_R, -0.22 - Math.max(0, a) * 0.8, 0, 0);
  R(p, FOOT_R, -0.75, 0, 0);
  const s = t * f * 0.45;
  R(p, SPINE, 0.06, Math.sin(s) * 0.14, 0);
  R(p, CHEST, 0.08, Math.sin(s) * 0.14, 0);
  for (let side = 0; side < 2; side++) {
    const u = Math.sin(s + side * Math.PI);
    arm(p, side, dead ? 0.5 : bite ? 2.6 : 1.75 + 1.05 * u, dead ? 0.7 : 0.3 + 0.25 * Math.max(0, -u), 0.2, bite ? 0.35 : 0.5 - 0.3 * u, 0.1);
  }
  headLook(p, dead ? 0 : 1.05, Math.sin(t * 0.9) * 0.15, 0, 0.5);
  R(p, JAW, -0.2 - 0.6 * bite, 0, 0);
  return f;
}

export { buildDrowned as build, poseSwim as pose };
