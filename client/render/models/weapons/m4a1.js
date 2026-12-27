// M4A1 carbine (flat-top, collapsible stock)
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { profile, sectionZ, symX, latheZ, cylZ, barrelZ, boxR, M, R, gunGrip, GRIPS, trigger, triggerGuard, magOutline, LONG_GUN_SUPPORT, SPRINT } from './parts.js';

function buildM4(P) {
  const hi = P.hi;
  const B = P.get('body');
  // lower receiver + flared magwell
  profile(B, [[-0.066, 0.056], [-0.066, 0.05], [-0.058, 0.036], [-0.034, 0.03], [-0.02, 0.0205], [0.064, 0.0205], [0.067, 0.0], [0.066, -0.013], [0.1365, -0.016], [0.1385, 0.0], [0.1375, 0.03], [0.1435, 0.04], [0.1435, 0.056]], 0.036, { ...M.matte, bevel: 0.0025, bevelSegs: 2 });
  if (hi) for (const s of [-1, 1]) profile(B, [[0.0715, 0.018], [0.0725, -0.009], [0.1315, -0.0115], [0.132, 0.018]], 0.0012, { ...M.matte, color: [0.6, 0.6, 0.62], bevel: 0, x: s * 0.0182 }); // the well's raised panel
  // upper receiver + picatinny rail
  sectionZ(B, symX([[0.0165, 0.0535], [0.0175, 0.06], [0.0185, 0.073], [0.0165, 0.085], [0.0105, 0.094]]), 0.07, -0.142, { ...M.matte, bevel: 0.0012, inset: true });
  boxR(B, -0.0105, 0.0105, 0.094, 0.1, 0.066, -0.142, M.gunDark);
  if (hi) {
    for (let i = 0; i < 11; i++) boxR(B, -0.0107, 0.0107, 0.0985, 0.1005, 0.056 - i * 0.018, 0.05 - i * 0.018, M.black); // rail slots
    boxR(B, 0.0145, 0.019, 0.0615, 0.0815, -0.012, -0.076, M.black); // ejection port
    boxR(B, 0.0145, 0.0193, 0.064, 0.0795, -0.0135, -0.0735, { ...M.steel, color: [0.5, 0.5, 0.53] }); // the bolt carrier behind it
    boxR(B, 0.0182, 0.0208, 0.0555, 0.0605, -0.01, -0.078, M.matte); // its cover, hanging open
    profile(B, [[-0.008, 0.07], [0.008, 0.072], [0.004, 0.086], [-0.006, 0.086]], 0.006, { ...M.matte, bevel: 0.0015, x: 0.0205 }); // brass deflector
    cylZ(B, 0.021, 0.081, 0.052, 0.012, 0.0075, { ...M.gunDark, rs: 8 }); // forward assist
    cylZ(B, 0.0195, 0.034, -0.09, -0.098, 0.0045, { ...M.gunDark, rs: 6 }); // mag release
    boxR(B, -0.0215, -0.0185, 0.03, 0.05, -0.1, -0.124, M.matte); // bolt catch
    // selector (left)
    B.seg(0, [-0.02, 0.041, 0.018], [-0.024, 0.041, 0.018], 0.0045, 0.0045, { ...M.matte, rs: 6, hs: 1 });
    boxR(B, -0.0255, -0.0215, 0.038, 0.044, 0.018, 0.034, M.matte);
    // takedown pins
    for (const z of [0.052, -0.13]) B.seg(0, [-0.02, 0.048, z], [0.02, 0.048, z], 0.0028, 0.0028, { ...M.gunDark, rs: 6, hs: 1 });
  }
  // flip-up rear sight (aperture centre at y 0.127)
  profile(B, [[-0.058, 0.1], [-0.026, 0.1], [-0.03, 0.112], [-0.042, 0.118], [-0.058, 0.114]], 0.028, { ...M.gunDark, bevel: 0.001 });
  boxR(B, -0.004, 0.004, 0.112, 0.121, 0.047, 0.043, M.gunDark);
  latheZ(B, [[0.0033, -0.047], [0.0065, -0.047], [0.0065, -0.043], [0.0033, -0.043], [0.0033, -0.047]], 0, 0.127, { ...M.gunDark, rs: R(hi, 12, 6), sharp: true });
  for (const s of [-1, 1]) boxR(B, s * 0.0078, s * 0.0108, 0.112, 0.136, 0.049, 0.041, M.gunDark);
  // barrel, delta ring, ribbed handguard, front sight base, birdcage
  barrelZ(B, 0, 0.072, -0.142, -0.5, 0.0092, 0.0035, { ...M.gunDark, rs: R(hi, 12, 7) });
  latheZ(B, [[0, 0.142], [0.031, 0.142], [0.031, 0.154], [0, 0.154]], 0, 0.072, { ...M.matte, rs: R(hi, 14, 8), sharp: true });
  const hg = [[0, 0.152], [0.0245, 0.152], [0.027, 0.16]];
  if (hi) {
    for (let i = 0; i < 8; i++) {
      const f = 0.17 + i * 0.018;
      hg.push([0.027, f], [0.0248, f + 0.004], [0.0248, f + 0.01], [0.027, f + 0.014]);
    }
  }
  hg.push([0.027, 0.316], [0.024, 0.322], [0, 0.322]);
  latheZ(B, hg, 0, 0.072, { ...M.polyDark, rs: R(hi, 14, 8), sx: 0.94, sharp: hi });
  latheZ(B, [[0, 0.32], [0.026, 0.32], [0.026, 0.328], [0, 0.328]], 0, 0.072, { ...M.matte, rs: R(hi, 12, 7), sharp: true });
  profile(B, [[0.338, 0.06], [0.374, 0.06], [0.374, 0.082], [0.36, 0.118], [0.35, 0.118], [0.338, 0.082]], 0.022, { ...M.matte, bevel: 0.001 });
  boxR(B, -0.005, 0.005, 0.046, 0.06, -0.34, -0.37, M.matte); // bayonet lug
  for (const s of [-1, 1]) boxR(B, s * 0.0072, s * 0.0102, 0.114, 0.132, -0.349, -0.359, M.matte); // sight ears
  B.seg(0, [0, 0.114, -0.354], [0, 0.127, -0.354], 0.0018, 0.0014, { ...M.gunDark, rs: 5, hs: 1 }); // post
  barrelZ(B, 0, 0.072, -0.498, -0.548, 0.0108, 0.0056, { ...M.black, rs: R(hi, 10, 6) });
  if (hi) for (const s of [-1, 1]) boxR(B, s * 0.004 - 0.0012, s * 0.004 + 0.0012, 0.08, 0.0832, -0.51, -0.538, M.black);
  // A2 pistol grip + squared trigger guard + trigger
  profile(B, GRIPS.a2.grip, 0.028, { ...M.frame, bevel: 0.005, bevelSegs: 2 });
  triggerGuard(B, hi, GRIPS.a2.guard, 0.003, M.matte);
  trigger(B, GRIPS.a2.trigger);
  // buffer tube + collapsible stock
  cylZ(B, 0, 0.074, 0.062, 0.27, 0.0155, { ...M.gunDark, rs: R(hi, 12, 7) });
  cylZ(B, 0, 0.074, 0.062, 0.074, 0.0185, { ...M.matte, rs: R(hi, 10, 6) });
  // the stock: a sleeve round the tube, the toe swept down from it to a ribbed butt, a web between with its slot
  profile(B, [[-0.165, 0.092], [-0.3, 0.095], [-0.308, 0.09], [-0.308, 0.057], [-0.176, 0.057], [-0.165, 0.062]], 0.042, { ...M.frame, bevel: 0.006, bevelSegs: 3 });
  profile(B, [[-0.262, 0.06], [-0.308, 0.06], [-0.308, -0.047], [-0.289, -0.047], [-0.283, -0.022], [-0.246, 0.02], [-0.205, 0.044], [-0.19, 0.06]], 0.03, { ...M.frame, bevel: 0.004, bevelSegs: 2 });
  if (hi) for (const s of [-1, 1]) {
    profile(B, [[-0.224, 0.048], [-0.292, 0.048], [-0.292, 0.0], [-0.262, 0.02]], 0.001, { ...M.polyDark, color: [0.45, 0.45, 0.46], bevel: 0, x: s * 0.0152 }); // the hollow in its side
    boxR(B, s * 0.0205, s * 0.0216, 0.0735, 0.077, 0.18, 0.296, M.polyDark); // its rib
  }
  profile(B, [[-0.306, 0.093], [-0.316, 0.091], [-0.316, -0.046], [-0.306, -0.049]], 0.041, { ...M.polyDark, bevel: 0.002 });
  if (hi) for (let i = 0; i < 9; i++) boxR(B, -0.0195, 0.0195, -0.036 + i * 0.0135, -0.033 + i * 0.0135, 0.3155, 0.317, M.black);
  if (hi) boxR(B, -0.005, 0.005, 0.048, 0.056, 0.2, 0.235, M.polyDark); // adjustment lever
  // STANAG magazine
  const MG = P.get('mag');
  const magMid = (t) => [0.103 + 0.028 * t * t + 0.012 * t, 0.02 - 0.19 * t]; // its middle line, t from the top (0) to the base (1)
  const magPts = magOutline(magMid, () => 0.03, hi ? 8 : 4);
  profile(MG, magPts, 0.022, { ...M.matte, color: [0.74, 0.75, 0.78], bevel: 0.002 });
  if (hi) {
    const c = magMid(1);
    boxR(MG, -0.0125, 0.0125, c[1] - 0.004, c[1] + 0.006, -(c[0] - 0.032), -(c[0] + 0.033), M.polyDark); // floor plate
    // the pressed ribs of an aluminium magazine, two either side
    for (const s of [-1, 1]) for (const a of [-0.012, 0.011]) profile(MG, magOutline((t) => { const q = magMid(0.3 + t * 0.6); return [q[0] + a, q[1]]; }, () => 0.0045, 8), 0.001, { ...M.matte, color: [0.95, 0.96, 1.0], bevel: 0, x: s * 0.0114 });
    if (P.split) {
      cylZ(MG, 0.003, 0.0235, -0.082, -0.113, 0.0047, { ...M.brass, rs: 8 });
      latheZ(MG, [[0, 0.113], [0.0032, 0.114], [0.0024, 0.124], [0, 0.13]], 0.003, 0.0235, { ...M.steel, color: [0.8, 0.45, 0.3], rs: 8 });
    }
  }
  P.pivot('mag', new THREE.Vector3(0, 0.02, -0.103));
  // T charging handle (rear of the upper; the shaft shows when pulled)
  const CH = P.get('charge');
  boxR(CH, -0.006, 0.006, 0.086, 0.093, 0.068, -0.02, M.gunDark);
  boxR(CH, -0.021, 0.021, 0.085, 0.095, 0.068, 0.082, M.gunDark);
  if (hi) boxR(CH, -0.024, -0.017, 0.083, 0.097, 0.074, 0.084, M.gunDark); // latch

  P.meta.muzzle = new THREE.Vector3(0, 0.072, -0.55);
  P.meta.leftHand = new THREE.Vector3(0, 0.068, -0.25);
  P.meta.sight = new THREE.Vector3(0, 0.127, 0.045);
  P.meta.chargeKnob = new THREE.Vector3(-0.026, 0.04, -0.112); // reload ends with a slap on the bolt catch
  P.meta.eject = new THREE.Vector3(0.022, 0.074, -0.045);
  P.meta.magGrab = new THREE.Vector3(0, -0.06, -0.113);
}

export default {
  id: ITEM.M4A1,
  build: buildM4,
  vm: {
    kind: 'rifle', hip: [0.18, -0.185, -0.27, 0.03, 0.17, 0.0], ads: 0.2, adsZ: -0.16, chargeFire: false, chargeTravel: 0, chargeQ: [1.3, 0.1, 0],
    rPose: 'm4Grip', rGrip: { p: [0, 0, 0], q: gunGrip(0.15) }, lGrip: { q: LONG_GUN_SUPPORT, pose: 'm4Support' },
    magPose: 'm4Mag', flash: 'birdcage', casing: 'rifle', recoil: { z: 0.022, rx: 0.035, ry: 0.008 }, sprint: SPRINT.longGun,
  },
  poses: {
    // the support hand under the handguard
    m4Support: { curl: [[0.45, 0.52, 0.36], [0.62, 0.71, 0.64], [0.71, 0.82, 0.57], [0.72, 0.82, 0.57]], spread: 0.02, thumb: [[-0.48, -0.87, 0.13], [0.1, -0.92, -0.37]], center: [-0.0468, -0.088, 0] }, // M4A1
    // the right hand on the pistol grip: lower on it than the old fist (its middle finger clears the trigger guard and
    // the magazine to wrap the front of the grip), the index laid straight along the side of the guard
    m4Grip: { curl: [[0.1, 0.1, 0.08], [0.56, 0.88, 0.62], [1, 1, 0.7], [1.08, 0.48, 0.34]], spread: 0, thumb: [[0.23, -0.79, -0.56], [-0.3, -0.92, -0.23]], center: [-0.043, -0.068, -0.025] }, // M4A1
    // the left hand on the magazine as it comes out (reload)
    m4Mag: { curl: [[0.35, 0.4, 1.2], [0.45, 1.22, 0.85], [0.52, 0.94, 1.1], [0.49, 0.56, 0.96]], spread: 0.02, thumb: [[-0.86, -0.5, -0.11], [-0.7, -0.71, -0.09]], center: [-0.0142, -0.088, 0] },
  },
};
