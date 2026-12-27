// Pump shotgun
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { WR } from '../charTextures.js';
import { profile, sectionZ, symX, latheZ, cylZ, barrelZ, boxR, M, R, trigger, triggerGuard, SPRINT } from './parts.js';

// The parts the double-barrel shares with it (the same maker's furniture):
// the bead front sight, on the rib at height y
export function bead(mb, y, z) {
  mb.ellip(0, [0, y, z], [0.0023, 0.0023, 0.0023], { region: WR.PLAIN, color: 0xd8d0b0, ws: 6, hs: 4 });
}

// the checkered panels either side of the stock's wrist
export function wristCheckering(mb) {
  for (const s of [-1, 1]) profile(mb, [[-0.05, 0.05], [-0.1, 0.04], [-0.1, -0.02], [-0.06, 0.0]], 0.001, { ...M.walnut, color: [0.55, 0.5, 0.5], bevel: 0, x: s * 0.0191 });
}

// a shell, its brass head to the rear: the red hull r thick, the rim rimR, at x (drawn about its own origin)
export function shotgunShell(mb, x, r, rimR) {
  cylZ(mb, x, 0, 0.0, -0.052, r, { region: WR.PLAIN, color: 0xa01810, rs: 10 });
  cylZ(mb, x, 0, 0.012, 0.0, rimR, { ...M.brass, rs: 10 });
}

function buildShotgun(P) {
  const hi = P.hi;
  const B = P.get('body');
  // authoring origin: receiver rear bottom; shift so the stock wrist is the grip origin
  const O = [0, -0.035, -0.058]; // added to authored coords at the end (stock wrist -> origin)
  // receiver
  // (one solid block: flat flanks, a rounded top falling away at the back to the stock)
  sectionZ(B, symX([[0.0165, 0.018], [0.0188, 0.021], [0.0188, 0.064], [0.0172, 0.073], [0.0125, 0.081], [0.006, 0.0845]]), -0.012, -0.196, { ...M.blued, bevel: 0.0012, inset: true });
  profile(B, [[0.013, 0.0835], [-0.012, 0.079], [-0.03, 0.0695], [-0.034, 0.06], [-0.034, 0.02], [0.013, 0.019]], 0.0365, { ...M.blued, bevel: 0.004, bevelSegs: 2 });
  if (hi) {
    boxR(B, 0.0145, 0.0192, 0.05, 0.0725, -0.066, -0.142, M.black); // ejection port
    boxR(B, 0.015, 0.0195, 0.0525, 0.07, -0.0675, -0.136, { ...M.steel, color: [0.72, 0.72, 0.76] }); // the bright bolt in it
    boxR(B, -0.012, 0.012, 0.0172, 0.019, -0.035, -0.16, M.black); // loading port
    boxR(B, 0.0188, 0.0196, 0.028, 0.036, -0.05, -0.058, M.gunDark); // pins
    boxR(B, 0.0188, 0.0196, 0.028, 0.036, -0.15, -0.158, M.gunDark);
    // receiver top groove (sight)
    boxR(B, -0.003, 0.003, 0.084, 0.0852, -0.02, -0.19, M.black);
  }
  if (hi) {
    // the shell carrier up in the loading port, the pins that hold the trigger plate, the cross-bolt safety, the maker's border
    // rolled round the flanks; and the ring the barrel's lug goes over
    boxR(B, -0.0105, 0.0105, 0.0195, 0.022, -0.05, -0.15, { ...M.steel, color: [0.5, 0.5, 0.53] });
    for (const s of [-1, 1]) {
      for (const z of [-0.022, -0.17]) B.seg(0, [s * 0.0186, 0.03, z], [s * 0.0197, 0.03, z], 0.0032, 0.0029, { ...M.steel, color: [0.5, 0.5, 0.53], rs: 10, hs: 1 });
      for (const [y0, y1, z0, z1] of [[0.0245, 0.0252, -0.028, -0.18], [0.0452, 0.0459, -0.028, -0.18]]) boxR(B, s * 0.0187, s * 0.0191, y0, y1, z0, z1, { ...M.blued, color: [1.5, 1.5, 1.6] });
    }
    B.seg(0, [-0.0125, 0.0125, 0.004], [0.0125, 0.0125, 0.004], 0.0032, 0.0032, { ...M.gunDark, rs: 10, hs: 1 });
    boxR(B, 0.0118, 0.0126, 0.0108, 0.0142, 0.0022, 0.0058, M.red);
    latheZ(B, [[0.0118, 0.196], [0.0146, 0.198], [0.0146, 0.206], [0.0118, 0.21]], 0, 0.062, { ...M.blued, rs: 18 });
    // the white line between the wood and the pad, and the studs for a sling
    profile(B, [[-0.379, 0.0312], [-0.3818, 0.0312], [-0.3818, -0.1095], [-0.379, -0.1095]], 0.0396, { region: WR.PLAIN, color: 0xcfc8b4, bevel: 0.001 });
    for (const [y, z] of [[-0.089, 0.31], [0.0225, -0.643]]) B.tube(0, [[-0.006, y, z], [-0.0085, y - 0.012, z], [0.0085, y - 0.012, z], [0.006, y, z]], 0.0015, 0.0015, { ...M.gunDark, rs: 6, ts: 12 });
  }
  // trigger group
  profile(B, [[-0.022, 0.02], [-0.02, 0.009], [-0.01, 0.0045], [0.066, 0.0045], [0.078, 0.02]], 0.0195, { ...M.gunDark, bevel: 0.0015 });
  triggerGuard(B, hi, [[0, 0.006, 0.012], [0, -0.012, 0.005], [0, -0.016, -0.03], [0, -0.006, -0.062], [0, 0.006, -0.07]], 0.0032, M.blued);
  trigger(B, [[0, 0.006, -0.02], [0, -0.006, -0.024], [0, -0.012, -0.018]]);
  // stock (walnut)
  profile(B, [[-0.03, 0.074], [-0.085, 0.058], [-0.38, 0.03], [-0.38, -0.108], [-0.3, -0.085], [-0.2, -0.062], [-0.12, -0.035], [-0.075, -0.012], [-0.045, 0.006], [-0.03, 0.018]], 0.038, { ...M.walnut, bevel: 0.005, curveSegs: 4 });
  if (hi) wristCheckering(B);
  profile(B, [[-0.38, 0.032], [-0.402, 0.032], [-0.402, -0.111], [-0.38, -0.111]], 0.04, { ...M.polyDark, bevel: 0.003 }); // recoil pad
  // barrel + vent rib + bead
  barrelZ(B, 0, 0.062, -0.19, -0.72, 0.0118, 0.0092, { ...M.blued, rs: R(hi, 14, 8) });
  if (hi) {
    boxR(B, -0.004, 0.004, 0.0775, 0.0795, -0.2, -0.712, M.blued);
    for (let i = 0; i < 9; i++) boxR(B, -0.0015, 0.0015, 0.071, 0.078, -0.23 - i * 0.055, -0.236 - i * 0.055, M.blued);
  }
  bead(B, 0.0815, -0.706);
  // magazine tube + cap
  cylZ(B, 0, 0.036, -0.19, -0.63, 0.0108, { ...M.blued, rs: R(hi, 12, 7) });
  latheZ(B, [[0, 0.628], [0.0128, 0.628], [0.0128, 0.64], [0.0122, 0.642], [0.0128, 0.645], [0.0128, 0.658], [0.009, 0.664], [0, 0.664]], 0, 0.036, { ...M.gunDark, rs: R(hi, 12, 7), sharp: true });
  boxR(B, -0.008, 0.008, 0.036, 0.062, -0.605, -0.62, M.blued); // barrel clamp
  // pump (forend) — separate part
  const PU = P.get('pump');
  const pp = [[0, 0.27]];
  const grooves = hi ? 9 : 0;
  pp.push([0.0195, 0.27], [0.021, 0.275]);
  for (let i = 0; i < grooves; i++) {
    const f = 0.29 + i * 0.016;
    pp.push([0.0215, f], [0.0198, f + 0.003], [0.0198, f + 0.007], [0.0215, f + 0.01]);
  }
  pp.push([0.0215, 0.43], [0.0195, 0.44], [0, 0.44]);
  latheZ(PU, pp, 0, 0.042, { ...M.walnut, rs: R(hi, 14, 8), sx: 1.12, sharp: hi });
  boxR(PU, -0.0135, -0.0105, 0.033, 0.041, -0.12, -0.28, M.blued); // action bars
  boxR(PU, 0.0105, 0.0135, 0.033, 0.041, -0.12, -0.28, M.blued);
  // spare shell (for loading anims)
  if (P.split) {
    const SH = P.get('shell');
    shotgunShell(SH, 0, 0.0105, 0.0112);
  }
  // shift so the stock wrist is the grip origin
  const sh = P.shift(O, ['shell']);
  P.meta.muzzle = sh(0, 0.062, -0.722);
  P.meta.leftHand = sh(0, 0.041, -0.355);
  P.meta.sight = sh(0, 0.0845, -0.706); // front bead (ADS pivots around it)
  P.meta.eject = sh(0.022, 0.062, -0.1);
  P.meta.loadPort = sh(0, 0.014, -0.1);
}

export default {
  id: ITEM.SHOTGUN,
  build: buildShotgun,
  vm: {
    kind: 'shotgun', hip: [0.2, -0.19, -0.2, 0.03, 0.17, 0.0], ads: 0.22, adsZ: -0.79, adsPitch: 0.1,
    rPose: 'wristGrip', rGrip: { p: [0, 0, 0], q: new THREE.Quaternion(0.4082, -0.0919, -0.0413, 0.9073) }, lGrip: { q: new THREE.Quaternion(0.1500, 0.2401, 0.5246, 0.8029), pose: 'pumpSupport' },
    flash: 'shotgun', casing: 'shell', recoil: { z: 0.06, rx: 0.12, ry: 0.02 }, sprint: SPRINT.longGun,
  },
  poses: {
    // the support hand under the pump
    pumpSupport: { curl: [[0.72, 0.43, 0.28], [0.85, 0.85, 0.9], [1, 1.05, 0.77], [1.16, 0.81, 0.53]], spreads: [-0.103, -0.045, 0.02, -0.018], thumb: [[-0.688, -0.176, -0.704], [-0.699, -0.653, -0.291]], tmcp: [-0.0223, -0.0538, -0.0216], center: [-0.0443, -0.0824, -0.0111] },
    // the right hand round the stock's wrist
    wristGrip: { curl: [[0.15, 1.79, 1.31], [0.4, 0.69, 0.45], [0.4, 1, 0.45], [0.42, 0.78, 0.63]], spreads: [-0.261, -0.029, -0.041, 0.058], thumb: [[-0.139, -0.697, -0.703], [0.116, -0.813, -0.571]], tmcp: [-0.0208, -0.0512, -0.0314], center: [-0.0458, -0.0898, -0.0124] },
  },
};
