// MP5 (fixed polymer stock)
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { PI, profile, sectionZ, symX, latheZ, cylZ, barrelZ, boxR, M, R, gunGrip, trigger, triggerGuard, magOutline, LONG_GUN_SUPPORT, SPRINT } from './parts.js';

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
    rPose: 'mp5Grip', rGrip: { p: [0, 0, 0], q: gunGrip(0.2) }, lGrip: { q: LONG_GUN_SUPPORT, pose: 'mp5Support' },
    magPose: 'mp5Mag', flash: 'smg', casing: 'pistol', recoil: { z: 0.016, rx: 0.026, ry: 0.008 }, sprint: SPRINT.longGun,
  },
  poses: {
    // the support hand under the handguard
    mp5Support: { curl: [[0.42, 0.48, 0.33], [0.56, 0.64, 0.79], [0.65, 0.75, 0.78], [0.69, 0.79, 0.55]], spread: 0.02, thumb: [[-0.65, -0.71, 0.27], [-0.3, -0.79, -0.53]], center: [-0.0573, -0.088, 0] }, // MP5
    // the right hand on the pistol grip: lower on it than the old fist (its middle finger clears the trigger guard and
    // the magazine to wrap the front of the grip), the index laid straight along the side of the guard
    mp5Grip: { curl: [[0.1, 0.1, 0.08], [0.8, 1.2, 0.84], [0.96, 1, 0.7], [0.92, 0.64, 0.45]], spread: 0, thumb: [[0.07, -0.87, -0.5], [-0.12, -0.99, -0.05]], center: [-0.0415, -0.068, -0.025] }, // MP5
    // the left hand on the magazine as it comes out (reload)
    mp5Mag: { curl: [[0.4, 1.31, 0.91], [0.51, 1.46, 1.02], [0.58, 1.28, 0.89], [0.58, 0.66, 0.98]], spread: 0.02, thumb: [[-0.61, -0.71, -0.35], [-0.96, -0.26, 0.13]], center: [-0.0119, -0.088, 0] },
  },
};
