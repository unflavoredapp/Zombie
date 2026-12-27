// Pistol (a Glock 17)
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { WR } from '../charTextures.js';
import { profile, sectionZ, symX, cylZ, latheZ, barrelZ, boxR, M, GRIPS, trigger, guardStrap, magRounds } from './parts.js';

const SIGHT_DOT = { region: WR.PLAIN, color: 0xe8e8d0, glow: 0.3 }; // the white dots on the sights

// A rear sight: two posts gap either side of the middle, from y0 up to yPost, on a plate up to yBase, from z0 to z1.
// The Desert Eagle's is the same, taller.
export function rearNotch(mb, gap, y0, yPost, yBase, z0, z1) {
  boxR(mb, -0.011, -gap, y0, yPost, z0, z1, M.gunDark);
  boxR(mb, gap, 0.011, y0, yPost, z0, z1, M.gunDark);
  boxR(mb, -0.011, 0.011, y0, yBase, z0, z1, M.gunDark);
}

// The magazine ('mag'): drawn upright, then laid along the grip's rake with its pivot at its top, where it leaves the
// well. baseMat is its base plate's material. The Desert Eagle's is the same (the same well).
export function pistolMag(P, baseMat) {
  const MG = P.get('mag');
  const ga = Math.atan2(0.042, 0.109); // grip angle
  const magLen = 0.0925;
  const magStart = MG.parts.length; // in world mode MG === body builder: only transform the mag's own parts
  MG.box(0, [0, -magLen / 2, 0], [0.021, magLen, 0.03], { ...M.polyDark });
  if (P.split) {
    // the witness holes down its back
    for (let i = 0; i < 4; i++) boxR(MG, -0.0012, 0.0012, -0.03 - i * 0.014, -0.0325 - i * 0.014, 0.0148, 0.0153, M.brass);
  }
  magRounds(P, 0.0045, 0.0125, 0.0049, 0.019, 0.0095, new THREE.Vector3(0, 0.025, -0.013));
  MG.box(0, [0, -magLen - 0.0045, -0.001], [0.0275, 0.0095, 0.047], { ...baseMat, round: 0.35, seg: 2 });
  // orient mag along grip axis; pivot at mag top
  const magGeoRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -ga);
  const own = MG.parts.slice(magStart);
  if (P.split) own.push(...P.get('rounds').parts, ...P.get('tips').parts);
  for (const part of own) {
    part.geo.applyQuaternion(magGeoRot);
    part.geo.translate(0, 0.025, -0.013);
    part.geo.computeVertexNormals();
  }
  P.pivot('mag', new THREE.Vector3(0, 0.025, -0.013));
  P.meta.magAxis = new THREE.Vector3(0, -Math.cos(ga), Math.sin(ga));
}

// A Glock 17, to its maker's figures: a slide 186 mm long and 25.5 mm wide, 202 mm over all, the sights 165 mm apart. The
// slide is the plain slab it is known for: flat sides, a narrow chamfer either side of a flat top, serrations at the rear
// alone, the ejection port cut across the top onto a barrel hood flush with it. The polymer frame under it has the rail and
// its serial plate, a squared guard hooked at the front, the take-down and slide-stop levers.
const GL_Y0 = 0.0505, GL_Y1 = 0.0795; // the slide's underside and top
function buildPistol(P) {
  const hi = P.hi;
  const B = P.get('body');
  // frame: the tang over the web of the hand, the dust cover rising a little to the front
  profile(B, [[-0.0215, 0.0445], [-0.013, 0.037], [-0.007, 0.03], [0.034, 0.0285], [0.101, 0.0305], [0.146, 0.0345], [0.152, 0.038], [0.152, GL_Y0], [-0.0165, GL_Y0], [-0.0215, 0.048]], 0.0265, { ...M.frame, bevel: 0.0022, bevelSegs: 2 });
  profile(B, GRIPS.pistol.grip, 0.029, { ...M.frame, bevel: 0.0045, bevelSegs: hi ? 3 : 1 });
  guardStrap(B, [[0.036, 0.031], [0.04, 0.004], [0.047, -0.0035], [0.088, -0.0045], [0.0965, -0.001], [0.1025, 0.012], [0.106, 0.032], [0.099, 0.032], [0.0965, 0.014], [0.0915, 0.0035], [0.085, 0.0005], [0.0505, 0.0012], [0.045, 0.0062], [0.0425, 0.031]], 0.0085, M.frame);
  trigger(B, GRIPS.pistol.trigger, 0.0031, 0.0024, M.frame);
  if (hi) {
    for (const s of [-1, 1]) {
      profile(B, GRIPS.pistol.panel, 0.0008, { ...M.polyDark, bevel: 0, x: s * 0.0146 }); // the stippled panel
      boxR(B, s * 0.0131, s * 0.0137, 0.0395, 0.0425, -0.112, -0.151, M.black); // the rail's groove
      boxR(B, s * 0.0131, s * 0.0141, 0.0425, 0.0468, -0.086, -0.0955, M.steel); // the take-down lever
      for (const z of [-0.012, -0.071]) B.seg(0, [s * 0.0125, 0.0375, z], [s * 0.0137, 0.0375, z], 0.0021, 0.0021, { ...M.black, rs: 8, hs: 1 }); // pins
    }
    // the grip's studs, row on row in its panels, and the ridges across its front and back straps
    const dir = [-0.0355 / 0.0945, -1], stud = { ...M.polyDark, color: [1.35, 1.35, 1.35] };
    for (let r = 0; r < 15; r++) for (let c = 0; c < 7; c++) {
      const y = 0.006 - r * 0.0043, f = -0.0055 + dir[0] * (0.0265 - y) + 0.0225 + (c - 3) * 0.0041;
      for (const s of [-1, 1]) boxR(B, s * 0.0149, s * 0.0159, y, y - 0.0021, -f - 0.001, -f + 0.001, stud);
    }
    for (let r = 0; r < 14; r++) {
      const y = 0.014 - r * 0.0052, f = -0.006 + dir[0] * (0.027 - y);
      boxR(B, -0.0095, 0.0095, y, y - 0.0022, -f + 0.0002, -f + 0.0016, stud); // the back strap
    }
    for (const s of [-1, 1]) boxR(B, s * 0.0131, s * 0.0142, 0.0315, 0.0338, -0.108, -0.15, M.polyDark); // the rail's lip under its groove
    for (let i = 0; i < 4; i++) boxR(B, -0.0158, -0.0151, 0.0213 + i * 0.0018, 0.0221 + i * 0.0018, -0.033, -0.039, M.frame); // the catch's ridges
    for (let i = 0; i < 4; i++) boxR(B, -0.0156, -0.0148, 0.0456, 0.0486, -0.034 - i * 0.0026, -0.0352 - i * 0.0026, M.steel); // and the slide stop's
    boxR(B, -0.0136, 0.0136, 0.0325, 0.0365, -0.128, -0.1325, M.black); // the rail's cross slot
    boxR(B, -0.0055, 0.0055, 0.0305, 0.0312, -0.107, -0.121, M.steel); // the serial plate
    profile(B, [[0.02, 0.0448], [0.052, 0.0448], [0.05, 0.0488], [0.03, 0.0488], [0.02, 0.0474]], 0.0014, { ...M.steel, color: [0.42, 0.42, 0.44], bevel: 0, x: -0.0139 }); // slide stop
    boxR(B, -0.0152, -0.0138, 0.0205, 0.0285, -0.0325, -0.0395, M.polyDark); // magazine catch
    boxR(B, -0.0008, 0.0008, 0.011, 0.024, -0.0655, -0.0675, M.poly); // the safety tab in the trigger's face
  }
  pistolMag(P, M.frame);
  // slide
  const S = P.get('slide');
  sectionZ(S, symX([[0.01275, GL_Y0], [0.01275, 0.0742], [0.0088, GL_Y1]]), 0.018, -0.168, { ...M.matte, bevel: 0.0009, inset: true });
  if (hi) {
    // the chamfers at the nose, where it goes into a holster, and the seam of the back plate
    for (const s of [-1, 1]) profile(S, [[0.146, 0.0735], [0.1682, 0.0655], [0.1682, 0.0742], [0.146, 0.0742]], 0.0007, { ...M.matte, color: [0.85, 0.85, 0.9], bevel: 0, x: s * 0.0129 });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) boxR(S, s * 0.0122, s * 0.01302, 0.0515, 0.0735, 0.0125 - i * 0.0046, 0.0104 - i * 0.0046, M.black);
    // the ejection port, over the top and down the right side, and the bright hood filling it
    boxR(S, -0.0085, 0.01295, 0.0715, GL_Y1 + 0.0002, -0.0475, -0.0815, M.black);
    boxR(S, -0.0078, 0.0132, 0.0728, GL_Y1 + 0.0005, -0.0495, -0.0808, { ...M.steel, color: [0.55, 0.55, 0.58] });
    boxR(S, 0.0127, 0.0135, 0.0665, 0.0705, -0.032, -0.048, { ...M.steel, color: [0.4, 0.4, 0.42] }); // extractor
    // front face: the barrel standing proud of it, the guide rod's end below
    barrelZ(S, 0, 0.0662, -0.16, -0.1702, 0.0073, 0.0047, { ...M.steel, color: [0.42, 0.42, 0.45], rs: 16 });
    cylZ(S, 0, 0.0548, -0.166, -0.1692, 0.0036, { ...M.black, rs: 10 });
    boxR(S, -0.0106, 0.0106, 0.052, 0.0712, 0.0181, 0.0189, M.frame); // the back plate
    rearNotch(S, 0.0022, GL_Y1, 0.0868, 0.0832, 0.0125, 0.0055);
    // its white outline, and the front sight's dot
    for (const s of [-1, 1]) boxR(S, s * 0.003, s * 0.0042, 0.0815, 0.0862, 0.0126, 0.0129, SIGHT_DOT);
    boxR(S, -0.0042, 0.0042, 0.0806, 0.0818, 0.0126, 0.0129, SIGHT_DOT);
  } else {
    boxR(S, -0.0098, 0.0098, GL_Y1, 0.0862, 0.0125, 0.0055, M.gunDark);
    boxR(S, -0.0078, 0.0131, 0.0728, GL_Y1 + 0.0004, -0.0495, -0.0808, { ...M.steel, color: [0.55, 0.55, 0.58] });
  }
  profile(S, [[0.152, GL_Y1 - 0.0005], [0.1615, GL_Y1 - 0.0005], [0.1575, 0.0868], [0.1525, 0.0868]], 0.0036, { ...M.gunDark, bevel: 0.0003 });
  if (hi) boxR(S, -0.0013, 0.0013, 0.0838, 0.0864, -0.1521, -0.1517, SIGHT_DOT);
  P.meta.muzzle = new THREE.Vector3(0, 0.0662, -0.172);
  P.meta.leftHand = new THREE.Vector3(-0.028, -0.02, -0.012);
  P.meta.sight = new THREE.Vector3(0, 0.0862, 0.004);
  P.meta.eject = new THREE.Vector3(0.012, 0.078, -0.062);
}

// How the pistol is held, and the revolver, the Desert Eagle and (but for its hands) the flare gun, whose grips sit
// where the pistol's does. CS-style: low on the right, angled in toward the crosshair. Thumbs-forward two-hand grip:
// the right palm turned ~26 deg toward the muzzle so its wrist sits behind the backstrap, index pad on the trigger;
// the left palm on the left of the grip, its fingers over the right hand's, both thumbs along the frame. rGrip / lGrip
// and the 'trigger' / 'pistolCup' poses were fitted together against this grip's outline (fingers resting on it, nothing
// inside)
export const PISTOL_HOLD = {
  kind: 'pistol', hip: [0.11, -0.158, -0.29, 0.09, 0.18, -0.06], ads: 0.2, adsZ: -0.42,
  rPose: 'trigger', rGrip: { p: [0, 0, -0.007], q: new THREE.Quaternion(0.6074, -0.1737, 0.1272, 0.7647) },
  lGrip: { p: [0, -0.02, -0.007], q: new THREE.Quaternion(0.5734, 0.0845, -0.0356, 0.8141), pose: 'pistolCup' },
  poleR: new THREE.Vector3(0.5, -1, 0.2), poleL: new THREE.Vector3(-0.6, -0.9, 0.2), // elbows down
  sprint: [0.0, -0.015, 0.03, -0.3, 0.22, 0.28],
};
const PISTOL_CUP = { curl: [[1.6, 0.07, 0.56], [1.6, 0.28, 0.19], [1.6, 0.3, 0.2], [1.6, 0.27, 0.17]], spreads: [0.039, -0.017, 0.017, 0.052], thumb: [[-0.271, -0.743, -0.612], [-0.139, -0.952, -0.274]], tmcp: [-0.0153, -0.0182, -0.013], tback: [0.9107, -0.0373, -0.373], thumbL: [0.031, 0.026], center: [-0.0475, -0.0435, -0.0123] };

export default {
  id: ITEM.PISTOL,
  build: buildPistol,
  vm: { ...PISTOL_HOLD, slideLock: true, flash: 'pistol', casing: 'pistol', recoil: { z: 0.03, rx: 0.1, ry: 0.01 } },
  poses: { pistolCup: PISTOL_CUP }, // the support hand over the gun hand's fingers (scripts/clip/fit-hand.js --with R)
};
