// Revolver (six-shot, swing-out cylinder)
// A 4-inch service revolver: a walnut grip inside the pistol's outline and its trigger guard (the same hands fit it) under a
// blued frame with a window for the cylinder, a ribbed barrel with an open ejector rod under it, an exposed hammer.
// Parts (viewmodel): body, cyl (the cylinder on its crane, swings out to the left about the crane pin), hammer,
// loader (a speedloader of six rounds, reload only).
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { PI, profile, sectionZ, latheZ, cylZ, barrelZ, boxR, M, R, GRIPS, trigger, triggerGuard } from './parts.js';
import { PISTOL_HOLD } from './pistol.js';

const RV_AXIS = 0.055; // the cylinder's axis
const RV_BORE = 0.068; // the bore: the top chamber lines up with it
const RV_CYL = [-0.03, -0.074]; // the cylinder's rear and front faces (z)
const RV_CRANE = new THREE.Vector3(-0.015, 0.037, 0); // the crane pin the cylinder swings out on
function buildRevolver(P) {
  const hi = P.hi;
  const B = P.get('body');
  const rs = R(hi, 16, 9);
  // grip: the pistol's, in walnut
  profile(B, [[-0.0165, 0.036], [-0.0065, 0.026], [-0.011, 0.004], [-0.021, -0.02], [-0.034, -0.046], [-0.0435, -0.061], [-0.0425, -0.0685], [-0.034, -0.071], [-0.002, -0.0715], [0.0055, -0.067], [0.009, -0.057], [0.0135, -0.045], [0.0205, -0.029], [0.026, -0.012], [0.032, 0.004], [0.039, 0.0295]], 0.029, { ...M.walnut, bevel: 0.003, bevelSegs: hi ? 3 : 1 });
  if (hi) for (const s of [-1, 1]) profile(B, [[0.0, 0.008], [-0.027, -0.052], [-0.003, -0.056], [0.0195, -0.008], [0.016, 0.004]], 0.0007, { ...M.walnut, color: [0.5, 0.44, 0.42], bevel: 0, x: s * 0.0148 }); // chequering
  if (hi) for (const s of [-1, 1]) B.ellip(0, [s * 0.0145, -0.012, -0.004], [0.0012, 0.004, 0.004], { ...M.blued, ws: 8, hs: 4 }); // grip screw
  // frame: the recoil shield and hammer housing behind the cylinder, the topstrap over it, the front of the window
  // and the strap under it
  // (the frame as wide as the pistol's and no further back, where the right hand's web and thumb lie along it)
  const FW = 0.024;
  profile(B, [[-0.012, 0.03], [-0.0165, 0.0415], [-0.0155, 0.05], [-0.0085, 0.058], [-0.0065, 0.07], [0.004, 0.0815], [0.012, 0.0835], [0.03, 0.0835], [0.03, 0.03]], FW, { ...M.blued, bevel: 0.002, bevelSegs: 2 });
  profile(B, [[0.028, 0.0765], [0.08, 0.0765], [0.08, 0.083], [0.028, 0.083]], FW - 0.006, { ...M.blued, bevel: 0.0015 });
  profile(B, [[0.076, 0.0285], [0.076, 0.0832], [0.09, 0.0825], [0.099, 0.079], [0.1005, 0.06], [0.0965, 0.044], [0.09, 0.0285]], FW - 0.003, { ...M.blued, bevel: 0.002 });
  profile(B, [[0.026, 0.029], [0.026, 0.034], [0.08, 0.034], [0.08, 0.029]], FW - 0.004, { ...M.blued, bevel: 0.0015 });
  if (hi) {
    boxR(B, -0.0122, -0.0118, 0.04, 0.07, 0.01, -0.02, M.gunDark); // side plate seam
    boxR(B, -0.0127, -0.0116, 0.062, 0.068, -0.004, -0.016, M.steel); // cylinder latch
  }
  // trigger guard + trigger (the pistol's: the trigger finger finds it)
  triggerGuard(B, hi, GRIPS.pistol.guard, 0.0036, M.gun);
  trigger(B, GRIPS.pistol.trigger, 0.0028, 0.0022);
  // barrel, a rib along its top, the front sight blade; the rear sight is a notch in the topstrap
  barrelZ(B, 0, RV_BORE, -0.09, -0.192, 0.0092, 0.0046, { ...M.blued, rs });
  // the lug under it, full length, its front end sloped, slotted for the ejector rod
  profile(B, [[0.094, 0.0475], [0.18, 0.0475], [0.1895, 0.053], [0.191, 0.064], [0.094, 0.064]], 0.0135, { ...M.blued, bevel: 0.002, bevelSegs: 2 });
  if (hi) for (const s of [-1, 1]) boxR(B, s * 0.0062, s * 0.007, 0.0515, 0.0585, -0.099, -0.158, M.black);
  boxR(B, -0.0035, 0.0035, 0.074, 0.08, -0.092, -0.19, M.gun);
  boxR(B, -0.0014, 0.0014, 0.08, 0.087, -0.172, -0.186, M.gunDark);
  boxR(B, -0.008, -0.0016, 0.083, 0.0865, 0.002, -0.008, M.gunDark);
  boxR(B, 0.0016, 0.008, 0.083, 0.0865, 0.002, -0.008, M.gunDark);
  // cylinder on its crane, with the ejector rod out in front
  const C = P.get('cyl');
  latheZ(C, [[0, -RV_CYL[0]], [0.0175, -RV_CYL[0]], [0.019, -RV_CYL[0] + 0.0025], [0.019, -RV_CYL[0] + 0.012], [0, -RV_CYL[0] + 0.012]], 0, RV_AXIS, { ...M.blued, rs: R(hi, 24, 10), sharp: true });
  // the front of it fluted: a scallop between each pair of chambers
  const flutes = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * PI * 2, d = Math.abs((((a - PI / 2 - PI / 6) / (PI / 3)) % 1 + 1.5) % 1 - 0.5);
    const r = 0.019 - 0.0036 * Math.max(0, 1 - (d / 0.27) ** 2);
    flutes.push([Math.cos(a) * r, RV_AXIS + Math.sin(a) * r]);
  }
  sectionZ(C, flutes, RV_CYL[0] - 0.0118, RV_CYL[1], { ...M.blued, bevel: 0.0008, inset: true });
  if (hi) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 2 + 0.16;
    boxR(C, Math.cos(a) * 0.0188 - 0.0011, Math.cos(a) * 0.0188 + 0.0011, RV_AXIS + Math.sin(a) * 0.0188 - 0.0011, RV_AXIS + Math.sin(a) * 0.0188 + 0.0011, RV_CYL[0] - 0.004, RV_CYL[0] - 0.008, M.black); // stop notches
  }
  if (hi) {
    // the six chamber mouths on its front face
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + PI / 2;
      cylZ(C, Math.cos(a) * 0.0128, RV_AXIS + Math.sin(a) * 0.0128, RV_CYL[1] + 0.001, RV_CYL[1] - 0.0004, 0.0046, { ...M.black, rs: 8 });
    }
  }
  cylZ(C, 0, RV_AXIS, RV_CYL[1] + 0.002, -0.147, 0.0026, { ...M.steel, rs: 8 });
  cylZ(C, 0, RV_AXIS, -0.145, -0.154, 0.0036, { ...M.steel, rs: 10 }); // its knurled head
  C.seg(0, [0, RV_AXIS, RV_CYL[1] - 0.003], [RV_CRANE.x, RV_CRANE.y, RV_CYL[1] - 0.003], 0.0045, 0.0045, { ...M.blued, rs: 8, hs: 1 });
  cylZ(C, RV_CRANE.x, RV_CRANE.y, RV_CYL[1] + 0.002, RV_CYL[1] - 0.012, 0.0045, { ...M.blued, rs: 8 });
  P.pivot('cyl', RV_CRANE.clone());
  // hammer, cocked: a chequered spur standing up behind the frame
  const HM = P.get('hammer');
  profile(HM, [[-0.004, 0.062], [0.0, 0.074], [-0.005, 0.0825], [-0.0125, 0.0845], [-0.02, 0.0855], [-0.0225, 0.0835], [-0.0185, 0.08], [-0.0125, 0.0765], [-0.0095, 0.071], [-0.0115, 0.062]], 0.0075, { ...M.gunDark, bevel: 0.0015 });
  if (hi) for (let i = 0; i < 3; i++) boxR(HM, -0.0042, 0.0042, 0.0846 + i * 0.0004, 0.0862, 0.0195 - i * 0.0025, 0.0205 - i * 0.0025, M.black);
  P.pivot('hammer', new THREE.Vector3(0, 0.063, 0.01));
  // a speedloader (reload only): six rounds held round a black body with a knob. Origin where the cylinder's axis
  // meets its rear face once the rounds are home, the rounds toward -Z
  if (P.split) {
    const LD = P.get('loader');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + PI / 2, x = Math.cos(a) * 0.0128, y = Math.sin(a) * 0.0128;
      cylZ(LD, x, y, 0.0, -0.03, 0.0046, { ...M.brass, rs: 8 });
      latheZ(LD, [[0, 0.03], [0.0042, 0.03], [0.0038, 0.036], [0.002, 0.04], [0, 0.0405]], x, y, { ...M.steel, color: [0.75, 0.7, 0.66], rs: 8 });
    }
    cylZ(LD, 0, 0, 0.0005, 0.013, 0.0175, { ...M.black, rs: 14 });
    cylZ(LD, 0, 0, 0.013, 0.027, 0.0062, { ...M.polyDark, rs: 10 });
  }
  P.meta.muzzle = new THREE.Vector3(0, RV_BORE, -0.195);
  P.meta.leftHand = new THREE.Vector3(-0.028, -0.02, -0.012);
  P.meta.sight = new THREE.Vector3(0, 0.086, 0.002);
  P.meta.cylRear = new THREE.Vector3(0, RV_AXIS, RV_CYL[0]);
}

export default {
  id: ITEM.REVOLVER,
  build: buildRevolver,
  vm: {
    // held as the pistol is (its grip and trigger guard are the pistol's, so the pistol's hands are fitted to it);
    // revolver: the reload swings the cylinder out, the free hand brings a speedloader up into it, then flicks it shut
    ...PISTOL_HOLD, revolver: true,
    flash: 'magnum', recoil: { z: 0.04, rx: 0.16, ry: 0.015 },
  },
};
