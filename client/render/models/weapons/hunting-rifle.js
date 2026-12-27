// Bolt-action hunting rifle
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { WR } from '../charTextures.js';
import { PI, profile, latheZ, cylZ, barrelZ, boxR, M, R, trigger, triggerGuard, SPRINT } from './parts.js';

function buildRifle(P) {
  const hi = P.hi;
  const B = P.get('body');
  const O = [0, 0.015, -0.025];
  // stock
  profile(B, [
    [-0.42, 0.044], [-0.16, 0.055], [-0.115, 0.0525], [-0.085, 0.0455], [-0.062, 0.045], [-0.045, 0.051], [-0.03, 0.06], [0.2, 0.06], [0.42, 0.058],
    [0.44, 0.05], [0.438, 0.036], [0.2, 0.026], [0.11, 0.02], [0.03, 0.016], [0.014, 0.004], [0.002, -0.028],
    [-0.012, -0.056], [-0.036, -0.064], [-0.052, -0.059], [-0.068, -0.043], [-0.09, -0.032], [-0.13, -0.0335], [-0.2, -0.044], [-0.42, -0.082],
  ], 0.04, {
    ...M.walnut,
    bevel: 0.007,
    bevelSegs: hi ? 2 : 1,
    curveSegs: 4,
    // slimmer wrist and forend, full butt
    widthFn: (f, u) => (f > 0.05 ? 0.85 - Math.min(0.2, (f - 0.05) * 0.4) : f > -0.1 ? 0.8 : 0.8 + Math.min(0.25, (-0.1 - f) * 0.9)) * (u > 0.05 && f > -0.03 ? 0.9 : 1),
  });
  profile(B, [[-0.42, 0.05], [-0.435, 0.05], [-0.435, -0.08], [-0.42, -0.08]], 0.042, { ...M.polyDark, bevel: 0.003 }); // butt pad
  if (hi) {
    profile(B, [[-0.012, -0.059], [-0.038, -0.068], [-0.042, -0.064], [-0.016, -0.055]], 0.03, { ...M.polyDark, bevel: 0.001 }); // grip cap
    for (const s of [-1, 1]) profile(B, [[0.25, 0.05], [0.38, 0.05], [0.38, 0.03], [0.25, 0.028]], 0.001, { ...M.walnut, color: [0.6, 0.55, 0.55], bevel: 0, x: s * 0.0201 });
  }
  // receiver
  cylZ(B, 0, 0.07, 0.04, -0.16, 0.0165, { ...M.blued, rs: R(hi, 14, 8) });
  if (hi) boxR(B, 0.004, 0.0168, 0.078, 0.0852, -0.02, -0.1, M.black); // ejection port
  if (hi) {
    // the recoil lug between action and barrel, the bolt stop, the action's screws, the floor plate's hinge and seam
    boxR(B, -0.012, 0.012, 0.055, 0.086, -0.158, -0.163, { ...M.steel, color: [0.45, 0.45, 0.48] });
    boxR(B, -0.0185, -0.0158, 0.064, 0.074, 0.018, 0.002, M.gunDark);
    for (const z of [0.026, -0.138]) B.seg(0, [0, 0.0122, z * 0.9], [0, 0.0168, z * 0.9], 0.0042, 0.0042, { ...M.steel, color: [0.55, 0.55, 0.57], rs: 12, hs: 1 });
    // checkering cut in the wrist, the white line at the pad, studs for a sling
    for (const s of [-1, 1]) for (let r = 0; r < 7; r++) for (let c = 0; c < 9; c++) boxR(B, s * 0.0158, s * 0.0166, 0.024 - r * 0.0052 - c * 0.0016, 0.0215 - r * 0.0052 - c * 0.0016, -0.004 + c * 0.0052, -0.0012 + c * 0.0052, { ...M.walnut, color: [0.5, 0.46, 0.44] });
    profile(B, [[-0.4185, 0.0492], [-0.4212, 0.0492], [-0.4212, -0.0805], [-0.4185, -0.0805]], 0.0424, { region: WR.PLAIN, color: 0xcfc8b4, bevel: 0.001 });
    for (const [y, z] of [[-0.066, 0.33], [0.032, -0.4]]) B.tube(0, [[-0.006, y, z], [-0.0085, y - 0.012, z], [0.0085, y - 0.012, z], [0.006, y, z]], 0.0015, 0.0015, { ...M.gunDark, rs: 6, ts: 12 });
    // the scope: screws in its rings, the ribbed magnification ring, the caps' knurling
    for (const z of [0.02, -0.13]) for (const s of [-1, 1]) for (const d of [-0.004, 0.004]) B.seg(0, [s * 0.0125, 0.1115, z + d], [s * 0.0165, 0.1115, z + d], 0.0017, 0.0017, { ...M.steel, color: [0.5, 0.5, 0.52], rs: 6, hs: 1 });
    latheZ(B, [[0.0126, -0.086], [0.0166, -0.084], [0.0166, -0.07], [0.0126, -0.068]], 0, 0.123, { ...M.polyDark, rs: 18 });
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; boxR(B, Math.sin(a) * 0.0166 - 0.0008, Math.sin(a) * 0.0166 + 0.0008, 0.123 + Math.cos(a) * 0.0166 - 0.0008, 0.123 + Math.cos(a) * 0.0166 + 0.0008, 0.0835, 0.0705, M.gunDark); }
  }
  // floor plate + trigger guard + trigger
  boxR(B, -0.01, 0.01, 0.012, 0.018, -0.02, -0.12, M.blued);
  triggerGuard(B, hi, [[0, 0.016, 0.02], [0, -0.004, 0.018], [0, -0.012, -0.005], [0, -0.004, -0.03], [0, 0.016, -0.038]], 0.0032, M.blued);
  trigger(B, [[0, 0.016, -0.004], [0, 0.002, -0.006], [0, -0.004, 0.0]]);
  // barrel (tapered)
  barrelZ(B, 0, 0.07, -0.16, -0.685, 0.0125, 0.004, { ...M.blued, r1: 0.0092, rs: R(hi, 12, 8) });
  // scope rings + bases (ring = outer band only, keeps the tube see-through from inside)
  for (const z of [0.02, -0.13]) {
    boxR(B, -0.008, 0.008, 0.084, 0.11, z + 0.007, z - 0.007, M.blued);
    latheZ(B, [[0.0152, -z - 0.007], [0.0152, -z + 0.007]], 0, 0.123, { ...M.blued, rs: R(hi, 14, 8), sharp: true });
  }
  // scope tube, bells (open, with inner surface)
  const srs = R(hi, 16, 8);
  // (outer surfaces + end rims only: from inside the tube everything is back-face culled -> see-through ADS)
  latheZ(B, [[0.0125, -0.088], [0.0125, 0.188]], 0, 0.123, { ...M.blued, rs: srs, sharp: true });
  latheZ(B, [[0.0152, -0.135], [0.018, -0.135], [0.018, -0.115], [0.0125, -0.086]], 0, 0.123, { ...M.blued, rs: srs, sharp: true });
  latheZ(B, [[0.0125, 0.186], [0.024, 0.235], [0.024, 0.268], [0.0212, 0.268]], 0, 0.123, { ...M.blued, rs: srs, sharp: true });
  if (hi) {
    // reticle wires inside the objective
    boxR(B, -0.021, 0.021, 0.12255, 0.12345, -0.25, -0.2505, { ...M.black });
    boxR(B, -0.00045, 0.00045, 0.102, 0.144, -0.25, -0.2505, { ...M.black });
  }
  // turrets (open at the tube side)
  const tur = [[0.0088, 0.0125], [0.0088, 0.03], [0.0, 0.03]].map((p) => new THREE.Vector2(p[0], p[1]));
  B.geom(0, new THREE.LatheGeometry(tur, R(hi, 10, 6)), { ...M.blued, at: [0, 0.123, -0.05] });
  B.geom(0, new THREE.LatheGeometry(tur, R(hi, 10, 6)), { ...M.blued, rot: [0, 0, -PI / 2], at: [0, 0.123, -0.05] });
  // bolt (separate)
  const BO = P.get('bolt');
  cylZ(BO, 0, 0.07, 0.085, 0.035, 0.012, { ...M.blued, rs: R(hi, 12, 7) }); // shroud
  cylZ(BO, 0, 0.07, 0.04, -0.03, 0.0095, { ...M.steel, rs: R(hi, 10, 6) });
  BO.tube(0, [[0.006, 0.07, 0.028], [0.03, 0.066, 0.03], [0.047, 0.052, 0.034]], 0.004, 0.0035, { ...M.steel, rs: 6, ts: 6 });
  BO.ellip(0, [0.05, 0.049, 0.035], [0.0085, 0.0085, 0.0085], { ...M.blued, ws: 8, hs: 6 });
  P.pivot('bolt', new THREE.Vector3(0, 0.07, 0.03));
  if (P.split) {
    const RD = P.get('round');
    cylZ(RD, 0, 0, 0.0, -0.05, 0.006, { ...M.brass, rs: 8 });
    latheZ(RD, [[0, 0.05], [0.0045, 0.05], [0.004, 0.062], [0.0015, 0.072], [0, 0.074]], 0, 0, { region: WR.STEEL, color: [0.95, 0.55, 0.35], rs: 8 });
  }
  const sh = P.shift(O, ['round']);
  P.meta.muzzle = sh(0, 0.07, -0.688);
  P.meta.leftHand = sh(0, 0.038, -0.3);
  P.meta.sight = sh(0, 0.123, 0.13);
  P.meta.boltKnob = sh(0.05, 0.049, 0.035);
  P.meta.eject = sh(0.014, 0.08, -0.05);
  P.meta.port = sh(0.0, 0.1, -0.06);
}

export default {
  id: ITEM.HUNTING_RIFLE,
  build: buildRifle,
  vm: {
    kind: 'rifle', bolt: true, scope: true, hip: [0.19, -0.205, -0.3, 0.03, 0.17, 0.0], ads: 0.22, adsZ: -0.085,
    rPose: 'rifleGrip', rGrip: { p: [0, 0, 0], q: new THREE.Quaternion(0.5144, -0.0748, -0.0711, 0.8513) }, lGrip: { q: new THREE.Quaternion(0.1564, 0.2507, 0.5058, 0.8105), pose: 'rifleSupport' },
    flash: 'rifle', casing: 'rifle', recoil: { z: 0.05, rx: 0.1, ry: 0.015 }, sprint: SPRINT.longGun,
  },
  poses: {
    // the support hand under the fore-end
    rifleSupport: { curl: [[0.73, 0.59, 0.38], [0.93, 0.72, 0.55], [1.1, 0.96, 0.62], [1.35, 0.71, 0.46]], spreads: [-0.056, -0.07, 0.02, 0.07], thumb: [[-0.658, -0.365, -0.658], [-0.757, -0.437, -0.485]], tmcp: [-0.0247, -0.058, -0.024], center: [-0.0438, -0.0844, -0.0093] },
    // the right hand round the rifle's grip
    rifleGrip: { curl: [[0, 1.45, 0.67], [0.48, 1.15, 0.66], [0.42, 1.06, 0.69], [0.55, 0.8, 0.51]], spreads: [0.112, 0.07, 0.07, 0.058], thumb: [[-0.439, -0.664, -0.605], [0.041, -0.871, -0.489]], tmcp: [-0.0113, -0.0319, -0.0357], center: [-0.0438, -0.083, -0.0136] },
  },
};
