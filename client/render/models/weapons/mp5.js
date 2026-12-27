// MP5 (fixed polymer stock)
import * as THREE from 'three';
import { WR } from '../charTextures.js';
import { ITEM } from '../../../../shared/defs.js';
import { PI, profile, sectionZ, symX, latheZ, cylZ, barrelZ, boxR, M, R, trigger, triggerGuard, magOutline, SPRINT } from './parts.js';

function buildMP5(P) {
  const hi = P.hi;
  const B = P.get('body');
  // stamped receiver (round top), end cap
  // (its section: a round roof, the flanks pinched in under it, a wider box below for the bolt)
  sectionZ(B, symX([[0.0165, 0.03], [0.0188, 0.034], [0.0188, 0.05], [0.0165, 0.054], [0.0165, 0.059], [0.0188, 0.064], [0.0184, 0.074], [0.0145, 0.082], [0.0075, 0.0868]]), 0.055, -0.2, { ...M.matte, bevel: 0.001, inset: true });
  boxR(B, -0.02, 0.02, 0.03, 0.084, 0.055, 0.068, M.gunDark);
  if (hi) {
    boxR(B, 0.0185, 0.0194, 0.058, 0.078, -0.05, -0.1, M.black); // ejection port
    boxR(B, 0.015, 0.01965, 0.0605, 0.0755, -0.0515, -0.0965, { ...M.steel, color: [0.72, 0.72, 0.76] }); // the bolt in it
    for (const z of [0.02, -0.15]) B.seg(0, [-0.02, 0.04, z], [0.02, 0.04, z], 0.0026, 0.0026, { ...M.gunDark, rs: 6, hs: 1 }); // pins
  }
  if (hi) {
    // the stamping: long swages pressed along the flanks, the weld down the roof with the lugs a sight clamps on, the grip's pin
    for (const s of [-1, 1]) {
      profile(B, [[-0.03, 0.0365], [0.075, 0.0365], [0.079, 0.0415], [0.075, 0.0465], [-0.03, 0.0465], [-0.034, 0.0415]], 0.0011, { ...M.matte, color: [0.9, 0.9, 0.93], bevel: 0.0003, x: s * 0.0189 });
      profile(B, [[0.112, 0.036], [0.186, 0.036], [0.19, 0.041], [0.186, 0.046], [0.112, 0.046]], 0.0011, { ...M.matte, color: [0.9, 0.9, 0.93], bevel: 0.0003, x: s * 0.0189 });
      B.seg(0, [s * 0.0168, 0.0225, -0.052], [s * 0.0181, 0.0225, -0.052], 0.003, 0.0027, { ...M.steel, color: [0.5, 0.5, 0.52], rs: 10, hs: 1 });
      // the selector's marks: white safe, red fire
      boxR(B, s * 0.0171, s * 0.0176, 0.0265, 0.0282, 0.014, 0.0122, { region: WR.PLAIN, color: 0xd8d8d0 });
      boxR(B, s * 0.0171, s * 0.0176, 0.0175, 0.0192, 0.004, 0.0022, M.red);
      // the hand guard's grain: rows of low studs
      for (let r = 0; r < 4; r++) for (let c = 0; c < 18; c++) boxR(B, s * 0.0221, s * 0.0227, 0.0355 + r * 0.0055, 0.0383 + r * 0.0055, -0.2225 - c * 0.0058, -0.2253 - c * 0.0058, { ...M.polyDark, color: [1.25, 1.25, 1.25] });
      // and the pistol grip's
      for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) boxR(B, s * 0.0144, s * 0.0151, -0.022 - r * 0.005, -0.0245 - r * 0.005, 0.014 + r * 0.001 - c * 0.0048, 0.0116 + r * 0.001 - c * 0.0048, { ...M.polyDark, color: [1.25, 1.25, 1.25] });
    }
    for (const z of [-0.012, -0.05, -0.118, -0.156]) boxR(B, -0.0085, 0.0085, 0.0862, 0.0893, z, z - 0.013, M.matte);
    // the push pins of the hand guard and the stock, the ring for a sling at the front sight
    B.seg(0, [-0.0235, 0.048, -0.33], [0.0235, 0.048, -0.33], 0.0034, 0.0034, { ...M.steel, color: [0.5, 0.5, 0.52], rs: 10, hs: 1 });
    B.seg(0, [-0.0205, 0.05, 0.061], [0.0205, 0.05, 0.061], 0.0032, 0.0032, { ...M.steel, color: [0.5, 0.5, 0.52], rs: 10, hs: 1 });
    B.tube(0, [[-0.0128, 0.086, -0.338], [-0.021, 0.084, -0.338], [-0.0215, 0.07, -0.338], [-0.013, 0.069, -0.338]], 0.0014, 0.0014, { ...M.gunDark, rs: 6, ts: 12 });
    latheZ(B, [[0, 0.343], [0.0136, 0.343], [0.0136, 0.351], [0.0105, 0.354], [0, 0.354]], 0, 0.078, { ...M.gunDark, rs: 16, sharp: true }); // the cocking tube's cap
  }
  // cocking tube over the barrel
  cylZ(B, 0, 0.078, -0.19, -0.345, 0.0125, { ...M.matte, rs: R(hi, 12, 7) });
  if (hi) boxR(B, -0.0128, -0.0118, 0.073, 0.083, -0.2, -0.31, M.black); // cocking slot (left)
  // slim polymer handguard
  profile(B, [[0.198, 0.066], [0.198, 0.034], [0.21, 0.0265], [0.222, 0.0245], [0.318, 0.026], [0.332, 0.031], [0.338, 0.039], [0.338, 0.066]], 0.044, { ...M.frame, bevel: 0.008, bevelSegs: 3 });
  if (hi) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) boxR(B, s * 0.0218, s * 0.0224, 0.034 + i * 0.0055, 0.0365 + i * 0.0055, -0.218, -0.326, M.polyDark); // the ribs along it
  // barrel + locking lugs
  barrelZ(B, 0, 0.05, -0.335, -0.405, 0.0085, 0.0035, { ...M.matte, rs: R(hi, 12, 7) });
  if (hi) for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    boxR(B, Math.sin(a) * 0.0095 - 0.002, Math.sin(a) * 0.0095 + 0.002, 0.05 + Math.cos(a) * 0.0095 - 0.002, 0.05 + Math.cos(a) * 0.0095 + 0.002, -0.37, -0.382, M.matte);
  }
  // hooded front sight (post tip at y 0.114) + drum rear sight (aperture at y 0.114)
  boxR(B, -0.008, 0.008, 0.086, 0.103, -0.325, -0.345, M.matte);
  latheZ(B, [[0.0095, 0.325], [0.0118, 0.325], [0.0118, 0.345], [0.0095, 0.345], [0.0095, 0.325]], 0, 0.114, { ...M.matte, rs: R(hi, 12, 7), sharp: true });
  B.seg(0, [0, 0.102, -0.335], [0, 0.114, -0.335], 0.0017, 0.0013, { ...M.gunDark, rs: 5, hs: 1 });
  boxR(B, -0.012, 0.012, 0.082, 0.096, 0.03, 0.06, M.matte);
  B.seg(0, [-0.0125, 0.1, 0.045], [0.0125, 0.1, 0.045], 0.0085, 0.0085, { ...M.matte, rs: R(hi, 12, 7), hs: 1 });
  latheZ(B, [[0.0042, -0.048], [0.0072, -0.048], [0.0072, -0.043], [0.0042, -0.043], [0.0042, -0.048]], 0, 0.114, { ...M.gunDark, rs: R(hi, 14, 6), sharp: true });
  // polymer trigger group, pistol grip, trigger guard + trigger, selector
  profile(B, [[0.066, 0.031], [0.066, 0.012], [0.04, 0.004], [-0.026, 0.004], [-0.046, 0.018], [-0.05, 0.031]], 0.034, { ...M.frame, bevel: 0.004, bevelSegs: 2 });
  profile(B, [[0.03, 0.01], [0.022, -0.012], [0.012, -0.03], [0.017, -0.042], [0.007, -0.074], [-0.027, -0.08], [-0.035, -0.066], [-0.026, -0.024], [-0.02, 0.01]], 0.029, { ...M.frame, bevel: 0.005, bevelSegs: 2 });
  triggerGuard(B, hi, [[0, 0.006, -0.012], [0, -0.008, -0.016], [0, -0.012, -0.04], [0, -0.008, -0.062], [0, 0.006, -0.066]], 0.003, M.frame);
  trigger(B, [[0, 0.008, -0.034], [0, -0.002, -0.037], [0, -0.008, -0.032]]);
  if (hi) {
    boxR(B, -0.0195, -0.0175, 0.016, 0.026, 0.02, -0.012, M.gunDark); // selector lever
    boxR(B, -0.0176, -0.0171, 0.0235, 0.0255, 0.0, -0.002, M.red);
    boxR(B, -0.006, 0.006, 0.0, 0.01, -0.07, -0.086, M.gunDark); // paddle release
  }
  // magwell
  boxR(B, -0.017, 0.017, 0.008, 0.032, -0.098, -0.148, M.matte);
  // fixed A2 stock + butt plate
  profile(B, [[-0.055, 0.083], [-0.07, 0.085], [-0.09, 0.077], [-0.288, 0.067], [-0.296, 0.058], [-0.296, -0.052], [-0.288, -0.058], [-0.262, -0.054], [-0.2, -0.026], [-0.13, 0.008], [-0.09, 0.024], [-0.055, 0.031]], 0.036, { ...M.frame, bevel: 0.007, bevelSegs: 3 });
  profile(B, [[-0.293, 0.066], [-0.304, 0.064], [-0.304, -0.056], [-0.293, -0.06]], 0.038, { ...M.polyDark, color: [0.7, 0.7, 0.7], bevel: 0.002 });
  // curved 9mm magazine
  const MG = P.get('mag');
  const magMid = (t) => [0.123 + 0.05 * t * t + 0.018 * t, 0.024 - 0.2 * t]; // its middle line, t from the top (0) to the base (1)
  const magPts = magOutline(magMid, () => 0.021, hi ? 8 : 4);
  profile(MG, magPts, 0.02, { ...M.matte, color: [0.64, 0.65, 0.68], bevel: 0.002 });
  if (hi) {
    const c = magMid(1);
    boxR(MG, -0.0115, 0.0115, c[1] - 0.004, c[1] + 0.005, -(c[0] - 0.023), -(c[0] + 0.024), M.gunDark);
    for (const s of [-1, 1]) for (const a of [-0.008, 0.007]) profile(MG, magOutline((t) => { const q = magMid(0.2 + t * 0.7); return [q[0] + a, q[1]]; }, () => 0.0028, 8), 0.001, { ...M.matte, color: [0.9, 0.91, 0.95], bevel: 0, x: s * 0.0104 });
  }
  P.pivot('mag', new THREE.Vector3(0, 0.024, -0.123));
  // cocking handle (front left of the tube)
  const CH = P.get('charge');
  CH.seg(0, [-0.011, 0.079, -0.3], [-0.033, 0.082, -0.296], 0.0034, 0.003, { ...M.matte, rs: 6, hs: 1 });
  CH.ellip(0, [-0.036, 0.082, -0.296], [0.0055, 0.0055, 0.0065], { ...M.gunDark, ws: 8, hs: 6 });

  P.meta.muzzle = new THREE.Vector3(0, 0.05, -0.408);
  P.meta.leftHand = new THREE.Vector3(0, 0.044, -0.27);
  P.meta.sight = new THREE.Vector3(0, 0.114, 0.045);
  P.meta.chargeKnob = new THREE.Vector3(-0.037, 0.082, -0.296);
  P.meta.eject = new THREE.Vector3(0.022, 0.07, -0.075);
  P.meta.magGrab = new THREE.Vector3(0, -0.065, -0.14);
}

export default {
  id: ITEM.MP5,
  build: buildMP5,
  vm: {
    kind: 'rifle', hip: [0.17, -0.18, -0.3, 0.03, 0.15, 0.0], ads: 0.2, adsZ: -0.2, chargeFire: false, chargeQ: [1.6, -0.3, 0.4],
    rPose: 'mp5Grip', rGrip: { p: [0, 0, 0], q: new THREE.Quaternion(0.6311, -0.0599, -0.0490, 0.7718) }, lGrip: { q: new THREE.Quaternion(0.1349, 0.2355, 0.5122, 0.8148), pose: 'mp5Support' },
    magPose: 'mp5Mag', flash: 'smg', casing: 'pistol', recoil: { z: 0.016, rx: 0.026, ry: 0.008 }, sprint: SPRINT.longGun,
  },
  poses: {
    // the support hand under the handguard
    mp5Support: { curl: [[0.7, 0.33, 0.22], [0.74, 0.91, 0.59], [0.85, 1, 0.47], [1, 0.82, 0.45]], spreads: [-0.091, -0.01, 0.01, 0.03], thumb: [[-0.614, 0.02, -0.789], [-0.811, -0.271, -0.518]], tmcp: [-0.0348, -0.0517, -0.0167], center: [-0.0573, -0.0855, -0.0148] },
    // the right hand on the pistol grip: lower on it than the old fist (its middle finger clears the trigger guard and
    // the magazine to wrap the front of the grip), the index laid straight along the side of the guard
    mp5Grip: { curl: [[0.22, 1.6, 0.62], [0.84, 1.53, 0.74], [0.75, 1.53, 0.4], [0.73, 1.33, 0.28]], spreads: [-0.1, 0.07, -0.054, 0.035], thumb: [[-0.379, -0.79, -0.482], [0.121, -0.908, -0.401]], tmcp: [-0.0031, -0.0539, -0.0492], center: [-0.0402, -0.068, -0.0383] },
    // the left hand on the magazine as it comes out (reload)
    mp5Mag: { curl: [[0.48, 1.6, 0.7], [0.65, 1.75, 0.79], [0.73, 1.56, 0.87], [0.85, 0.88, 0.57]], spreads: [-0.228, -0.07, 0.022, 0.07], thumb: [[-0.539, -0.716, -0.444], [-0.855, -0.51, -0.099]], tmcp: [-0.0196, -0.0313, -0.0369], center: [-0.0119, -0.0804, 0.0111] },
  },
};
