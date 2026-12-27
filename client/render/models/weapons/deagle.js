// Desert Eagle (gas-operated hand cannon)
// Held as the pistol is: the same grip outline, trigger and magazine well, so the same hands fit it. Above them it is
// all steel and much bigger: a tall flat-sided slide behind a long fixed barrel with the polygonal top rib, a squared
// trigger guard. Parts (viewmodel): body, slide (rides back over the barrel), mag.
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { WR } from '../charTextures.js';
import { profile, sectionZ, symX, cylZ, boxR, M, GRIPS, trigger, guardStrap } from './parts.js';
import { PISTOL_HOLD, pistolMag, rearNotch } from './pistol.js';

const DE_STEEL = { region: WR.STEEL, color: [0.66, 0.67, 0.7], mottle: 0.02 };
const DE_STEEL_DARK = { region: WR.STEEL, color: [0.5, 0.51, 0.54], mottle: 0.02 };
// A Mark XIX with the 6 inch barrel: 273 mm over all, the slide 32 mm wide. What it is known by is its section: flat
// flanks that lean in to a narrow top, the same through the slide and the long fixed barrel, the slide's two arms running
// forward under the barrel almost to the muzzle.
function buildDeagle(P) {
  const hi = P.hi;
  const B = P.get('body');
  const BY = 0.0672; // bore axis
  profile(B, [[-0.0215, 0.0445], [-0.013, 0.037], [-0.007, 0.03], [0.036, 0.028], [0.104, 0.028], [0.215, 0.0335], [0.226, 0.039], [0.226, 0.047], [-0.0185, 0.047]], 0.027, { ...DE_STEEL_DARK, bevel: 0.0022, bevelSegs: 2 });
  profile(B, GRIPS.pistol.grip, 0.029, { ...M.frame, bevel: 0.0045, bevelSegs: hi ? 3 : 1 });
  if (hi) for (const s of [-1, 1]) profile(B, GRIPS.pistol.panel, 0.0008, { ...M.polyDark, bevel: 0, x: s * 0.0146 });
  // the guard, squared and hooked for the other hand's finger
  guardStrap(B, [[0.036, 0.03], [0.04, 0.004], [0.047, -0.0035], [0.096, -0.0045], [0.1065, -0.007], [0.1055, 0.002], [0.1035, 0.014], [0.108, 0.03], [0.1, 0.03], [0.0975, 0.014], [0.0955, 0.0015], [0.0505, 0.0012], [0.045, 0.0062], [0.0425, 0.03]], 0.0085, DE_STEEL_DARK);
  trigger(B, GRIPS.pistol.trigger, 0.0031, 0.0024, DE_STEEL);
  // the barrel
  sectionZ(B, symX([[0.0145, 0.0535], [0.0155, 0.058], [0.0155, 0.0655], [0.0085, 0.0875], [0.0065, 0.09]]), -0.108, -0.247, { ...DE_STEEL, bevel: 0.0012, inset: true });
  cylZ(B, 0, BY, -0.06, -0.11, 0.0105, { ...DE_STEEL, rs: 12 }); // its breech end, seen as the slide rides back
  cylZ(B, 0, BY, -0.246, -0.2474, 0.0088, { ...DE_STEEL_DARK, rs: 16 }); // the crown
  cylZ(B, 0, BY, -0.247, -0.2478, 0.0064, { ...M.black, rs: 16 });
  profile(B, [[0.2275, 0.0885], [0.243, 0.0885], [0.238, 0.0953], [0.2285, 0.0953]], 0.0036, { ...M.gunDark, bevel: 0.0003 }); // front sight
  if (hi) {
    for (let i = 0; i < 6; i++) boxR(B, -0.0068, 0.0068, 0.0888, 0.0907, -0.124 - i * 0.0125, -0.129 - i * 0.0125, M.black); // the scope rail's slots
    for (const s of [-1, 1]) {
      boxR(B, s * 0.0134, s * 0.014, 0.0365, 0.0395, -0.128, -0.214, M.black); // the frame's rail
      B.seg(0, [s * 0.0125, 0.0375, -0.018], [s * 0.0139, 0.0375, -0.018], 0.0024, 0.0024, { ...DE_STEEL, rs: 8, hs: 1 });
    }
    boxR(B, -0.0155, -0.0138, 0.0205, 0.0285, -0.0325, -0.0395, DE_STEEL); // magazine catch
    profile(B, [[0.024, 0.0415], [0.058, 0.0415], [0.054, 0.0455], [0.034, 0.0455]], 0.0016, { ...DE_STEEL, bevel: 0, x: -0.0142 }); // slide stop
  }
  pistolMag(P, DE_STEEL_DARK);
  // the slide and its arms
  const S = P.get('slide');
  sectionZ(S, symX([[0.016, 0.047], [0.016, 0.0665], [0.0092, 0.0878], [0.007, 0.0902]]), 0.022, -0.1075, { ...DE_STEEL, bevel: 0.0012, inset: true });
  for (const s of [-1, 1]) boxR(S, s * 0.009, s * 0.0158, 0.0472, 0.0532, -0.1, -0.222, DE_STEEL);
  if (hi) {
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) boxR(S, s * 0.0152, s * 0.01625, 0.0495, 0.066, 0.0085 - i * 0.0042, 0.0068 - i * 0.0042, M.black);
    // the port: a long window in the right flank and over the top, the bolt inside it
    boxR(S, 0.003, 0.0145, 0.0745, 0.0835, -0.036, -0.086, M.black);
    boxR(S, 0.003, 0.0115, 0.0815, 0.0906, -0.036, -0.086, M.black);
    boxR(S, 0.0035, 0.01485, 0.076, 0.0825, -0.0375, -0.074, { ...M.steel, color: [0.9, 0.9, 0.94] });
    boxR(S, 0.0035, 0.0119, 0.0815, 0.0909, -0.0375, -0.074, { ...M.steel, color: [0.9, 0.9, 0.94] });
    for (const s of [-1, 1]) S.seg(0, [s * 0.0145, 0.059, 0.0155], [s * 0.0178, 0.059, 0.0155], 0.0038, 0.0036, { ...M.gunDark, rs: 10, hs: 1 }); // the safety, both sides
    for (const s of [-1, 1]) boxR(S, s * 0.0165, s * 0.0182, 0.0572, 0.0608, 0.013, 0.0, M.gunDark);
    boxR(S, -0.0045, 0.0045, 0.058, 0.0715, 0.0215, 0.027, M.gunDark); // the hammer
    rearNotch(S, 0.0024, 0.089, 0.0965, 0.0925, 0.0065, -0.0015);
  } else {
    boxR(S, -0.0105, 0.0105, 0.089, 0.0955, 0.0065, -0.0015, M.gunDark);
  }
  P.meta.muzzle = new THREE.Vector3(0, BY, -0.252);
  P.meta.leftHand = new THREE.Vector3(-0.028, -0.02, -0.012);
  P.meta.sight = new THREE.Vector3(0, 0.0953, 0.0);
  P.meta.eject = new THREE.Vector3(0.014, 0.084, -0.06);
}

export default {
  id: ITEM.DEAGLE,
  build: buildDeagle,
  vm: {
    // held exactly as the pistol is (the same grip outline under it, so the same fitted hands and poses), with a much
    // harder kick: the muzzle climbs and the gun comes back further
    ...PISTOL_HOLD,
    slideLock: true, flash: 'magnum', casing: 'magnum', recoil: { z: 0.05, rx: 0.2, ry: 0.025 },
  },
};
