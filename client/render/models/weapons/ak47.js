// AK-47
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { profile, latheZ, cylZ, barrelZ, boxR, M, R, gunGrip, GRIPS, trigger, triggerGuard, magOutline, rivets, LONG_GUN_SUPPORT, SPRINT } from './parts.js';

// its sights: the line of sight's height over the grip, how far ahead of the grip the rear notch stands, the notch
// (width, depth) and the hood's inner radius. The post is at f = 0.538: a sight radius of 38 cm, as the real one's
const AK_SIGHT_Y = 0.131, AK_REAR_F = 0.16, AK_NOTCH = 0.0026, AK_NOTCH_DEEP = 0.0026, AK_PLATE = 0.005, AK_HOOD_R = 0.0125;
// the sights' steel: the hood parkerised grey, lighter than the gun, and the edges that are handled worn bright
const AK_HOOD = { ...M.steel, color: [0.62, 0.62, 0.6] }, AK_WORN = { ...M.steel, color: [1.3, 1.3, 1.25] };
function buildAK(P) {
  const hi = P.hi;
  const B = P.get('body');
  // receiver
  boxR(B, -0.021, 0.021, 0.028, 0.074, 0.07, -0.2, M.blued);
  cylZ(B, 0, 0.07, 0.068, -0.158, 0.0205, { ...M.blued, rs: R(hi, 14, 8) }); // dust cover
  boxR(B, -0.008, 0.008, 0.086, 0.094, 0.07, 0.058, M.blued); // rear latch
  if (hi) {
    for (let i = 0; i < 5; i++) latheZ(B, [[0.0195, -0.045 + i * 0.03], [0.0214, -0.0435 + i * 0.03], [0.0214, -0.0395 + i * 0.03], [0.0195, -0.038 + i * 0.03]], 0, 0.07, { ...M.blued, rs: 18 }); // the cover's ribs
    for (const s of [-1, 1]) {
      profile(B, [[0.082, 0.036], [0.136, 0.036], [0.13, 0.05], [0.09, 0.05]], 0.0008, { ...M.gunDark, color: [0.45, 0.45, 0.48], bevel: 0, x: s * 0.0212 }); // the dimple over the magazine
      boxR(B, s * 0.0205, s * 0.0216, 0.0665, 0.0715, 0.066, -0.196, { ...M.blued, color: [0.55, 0.56, 0.6] }); // the rail lip the cover sits on
    }
    rivets(B, 0.0212, 0.035, [0.03, -0.02, -0.12, -0.17]);
    // magazine well lip
    boxR(B, -0.022, 0.022, 0.026, 0.033, -0.078, -0.145, M.blued);
  }
  // rear sight: the block on the trunnion, and the tangent leaf hinged at its front end. The notch plate stands at
  // the leaf's rear end, nearest the eye: a flat-topped plate with a square notch AK_NOTCH wide, its top on the line of
  // sight (y = AK_SIGHT_Y). Nothing else on the gun reaches that line but the front post, so the notch shows the
  // post and what it is on, and no handguard or gas block
  // The block is narrow and low and the leaf rises to the plate, which is no wider than the leaf: from behind the
  // sights there is open view either side of the plate. The plate's top edge and the notch's edges are worn to bare
  // steel (AK_WORN), so the notch reads against a dark target and against the dark plate itself
  profile(B, [[0.158, 0.074], [0.215, 0.074], [0.215, 0.112], [0.2, 0.114], [0.158, 0.098]], 0.02, { ...M.blued, bevel: 0.001 });
  profile(B, [[AK_REAR_F, 0.1195], [0.213, 0.11], [0.213, 0.1165], [AK_REAR_F, 0.125]], 0.0095, { ...M.gunDark, bevel: 0.0008 }); // the leaf
  boxR(B, -0.0056, 0.0056, 0.118, 0.1236, -0.176, -0.184, M.blued); // its slider
  const pz0 = -AK_REAR_F, pz1 = -AK_REAR_F + 0.003, floor = AK_SIGHT_Y - AK_NOTCH_DEEP;
  for (const s of [-1, 1]) boxR(B, s * AK_NOTCH * 0.5, s * AK_PLATE, 0.1215, AK_SIGHT_Y - 0.0001, pz0, pz1, M.gunDark); // the notch's walls
  boxR(B, -AK_NOTCH * 0.5, AK_NOTCH * 0.5, 0.1215, floor, pz0, pz1, M.gunDark); // the notch's floor
  if (hi) {
    for (const s of [-1, 1]) {
      boxR(B, s * AK_NOTCH * 0.5, s * AK_PLATE, AK_SIGHT_Y - 0.0006, AK_SIGHT_Y, pz0, pz1 + 0.0002, AK_WORN); // the top edge
      boxR(B, s * AK_NOTCH * 0.5, s * (AK_NOTCH * 0.5 + 0.0005), floor, AK_SIGHT_Y - 0.0006, pz1, pz1 + 0.0002, AK_WORN); // the notch's sides
    }
    boxR(B, -AK_NOTCH * 0.5 - 0.0005, AK_NOTCH * 0.5 + 0.0005, floor - 0.0005, floor, pz1, pz1 + 0.0002, AK_WORN); // ...and its floor
  }
  // front trunnion
  boxR(B, -0.019, 0.019, 0.03, 0.09, -0.2, -0.228, M.blued);
  // barrel (415 mm of it, from the chamber) and the slant brake: a tube cut off at an angle, its lip underneath
  barrelZ(B, 0, 0.078, -0.2, -0.572, 0.0085, 0.004, { ...M.blued, rs: R(hi, 14, 7) });
  cylZ(B, 0, 0.078, -0.566, -0.588, 0.0112, { ...M.blued, rs: R(hi, 16, 7) });
  profile(B, [[0.587, 0.067], [0.611, 0.067], [0.611, 0.071], [0.6, 0.0885], [0.587, 0.0885]], 0.0205, { ...M.blued, bevel: 0.003, bevelSegs: 2 });
  if (hi) profile(B, [[0.6005, 0.0865], [0.6112, 0.0705], [0.6118, 0.0715], [0.6011, 0.0875]], 0.0115, { ...M.black, bevel: 0 }); // the bore, in the cut
  // front sight: the block, ears round the post (a ring, the post's tip at its middle and on the line of sight)
  // and the post, its tip worn to bare steel so it shows against a dark target
  cylZ(B, 0, 0.078, -0.515, -0.558, 0.0125, { ...M.blued, rs: R(hi, 14, 7) });
  profile(B, [[0.516, 0.078], [0.556, 0.078], [0.549, 0.106], [0.5455, 0.1195], [0.5305, 0.1195], [0.527, 0.106]], 0.0135, { ...M.blued, bevel: 0.0015 });
  latheZ(B, [[AK_HOOD_R, 0.531], [AK_HOOD_R + 0.0026, 0.531], [AK_HOOD_R + 0.0026, 0.545], [AK_HOOD_R, 0.545], [AK_HOOD_R, 0.531]], 0, AK_SIGHT_Y, { ...AK_HOOD, rs: R(hi, 24, 10), sharp: true });
  B.seg(0, [0, 0.116, -0.538], [0, AK_SIGHT_Y - 0.0038, -0.538], 0.0015, 0.0014, { ...M.gun, rs: 6, hs: 1 });
  B.seg(0, [0, AK_SIGHT_Y - 0.004, -0.538], [0, AK_SIGHT_Y, -0.538], 0.0012, 0.0011, { ...AK_WORN, color: [1.5, 1.5, 1.45], rs: 6, hs: 1 });
  // the cleaning rod under the barrel
  cylZ(B, 0, 0.0595, -0.4, -0.575, 0.0026, { ...M.steel, color: [0.5, 0.5, 0.52], rs: 6 });
  // gas block, canted back to the tube, and the tube
  cylZ(B, 0, 0.078, -0.437, -0.468, 0.0122, { ...M.blued, rs: R(hi, 14, 7) });
  profile(B, [[0.44, 0.08], [0.468, 0.08], [0.462, 0.094], [0.45, 0.115], [0.434, 0.115], [0.434, 0.094]], 0.019, { ...M.blued, bevel: 0.0025, bevelSegs: 2 });
  cylZ(B, 0, 0.104, -0.385, -0.437, 0.0092, { ...M.blued, rs: R(hi, 14, 6) });
  if (hi) for (let k = 0; k < 2; k++) for (const s of [-1, 1]) cylZ(B, s * 0.0086, 0.107, -0.401 - k * 0.015, -0.406 - k * 0.015, 0.0019, { ...M.black, rs: 6 }); // gas ports
  // upper handguard (wood over gas tube)
  latheZ(B, [[0, 0.235], [0.0165, 0.235], [0.0175, 0.245], [0.0175, 0.38], [0.013, 0.392], [0, 0.392]], 0, 0.103, { ...M.wood, rs: R(hi, 12, 7), sx: 1.28 });
  // lower handguard
  profile(B, [[0.228, 0.086], [0.228, 0.036], [0.245, 0.03], [0.27, 0.029], [0.29, 0.034], [0.31, 0.029], [0.33, 0.034], [0.35, 0.029], [0.375, 0.032], [0.405, 0.04], [0.412, 0.086]], 0.054, { ...M.wood, bevel: 0.006, curveSegs: 4 });
  boxR(B, -0.0265, 0.0265, 0.03, 0.089, -0.222, -0.232, M.blued); // retainer
  boxR(B, -0.027, 0.027, 0.03, 0.089, -0.412, -0.422, M.blued);
  // pistol grip
  profile(B, GRIPS.ak.grip, 0.029, { ...M.wood, bevel: 0.004, x: 0 });
  // trigger guard + trigger
  triggerGuard(B, hi, GRIPS.ak.guard, 0.0032, M.blued);
  trigger(B, GRIPS.ak.trigger);
  // selector lever (right side)
  profile(B, [[-0.03, 0.055], [-0.026, 0.047], [0.075, 0.053], [0.094, 0.047], [0.1, 0.052], [0.09, 0.0625], [0.075, 0.0655], [-0.022, 0.0625]], 0.0018, { ...M.blued, color: [0.95, 0.96, 1.0], bevel: 0.0004, x: 0.0222 });
  boxR(B, 0.021, 0.027, 0.0475, 0.051, -0.088, -0.099, M.blued);
  // stock
  profile(B, [[-0.068, 0.079], [-0.09, 0.073], [-0.315, 0.051], [-0.319, 0.046], [-0.329, -0.056], [-0.324, -0.061], [-0.26, -0.04], [-0.17, -0.009], [-0.11, 0.013], [-0.068, 0.03]], 0.036, { ...M.wood, bevel: 0.005, widthFn: (f) => 1 + Math.min(0, f + 0.1) * 0.35 });
  profile(B, [[-0.318, 0.05], [-0.323, 0.049], [-0.334, -0.06], [-0.329, -0.061]], 0.037, { ...M.blued, bevel: 0.001 });
  // bolt carrier slot (right)
  boxR(B, 0.0206, 0.0214, 0.056, 0.066, -0.03, -0.155, M.black);
  // magazine
  const MG = P.get('mag');
  const magMid = (t) => [0.11 + 0.075 * t * t + 0.018 * t, 0.032 - 0.235 * t]; // its middle line, t from the top (0) to the base (1)
  const magPts = magOutline(magMid, (t) => 0.025 + 0.007 * t, hi ? 10 : 5);
  profile(MG, magPts, 0.027, { ...M.blued, color: [0.68, 0.69, 0.74], bevel: 0.0025 });
  // pressed ribs along its flanks (stamped steel), the spine up its back, the floor plate
  const rib = (a, b, w, x) => profile(MG, magOutline((t) => { const c = magMid(0.16 + t * 0.78); return [c[0] + a, c[1] + b]; }, () => w, hi ? 10 : 5), 0.0012, { ...M.blued, color: [0.92, 0.93, 0.98], bevel: 0, x });
  for (const s of [-1, 1]) { rib(-0.012, 0, 0.003, s * 0.0141); rib(0.0, 0, 0.003, s * 0.0141); rib(0.012, 0, 0.003, s * 0.0141); }
  const mb = magMid(1);
  profile(MG, [[mb[0] - 0.034, mb[1] + 0.0045], [mb[0] + 0.034, mb[1] - 0.004], [mb[0] + 0.033, mb[1] - 0.0085], [mb[0] - 0.035, mb[1] + 0.0]], 0.0295, { ...M.blued, bevel: 0.001 });
  if (P.split) {
    cylZ(MG, 0.004, 0.0355, -0.092, -0.118, 0.0056, { ...M.brass, rs: 8 });
    latheZ(MG, [[0, 0.118], [0.0042, 0.118], [0.0036, 0.128], [0, 0.136]], 0.004, 0.0355, { ...M.steel, color: [0.8, 0.45, 0.3], rs: 8 });
  }
  P.pivot('mag', new THREE.Vector3(0, 0.03, -0.135));
  // charging handle / carrier
  const CH = P.get('charge');
  CH.seg(0, [0.021, 0.061, -0.145], [0.038, 0.063, -0.148], 0.0042, 0.004, { ...M.blued, rs: 6, hs: 1 });
  CH.ellip(0, [0.04, 0.063, -0.148], [0.0065, 0.0058, 0.0058], { ...M.blued, ws: 8, hs: 6 });
  boxR(CH, 0.0195, 0.0215, 0.057, 0.065, -0.1, -0.15, M.gunDark);

  P.meta.muzzle = new THREE.Vector3(0, 0.078, -0.613);
  P.meta.leftHand = new THREE.Vector3(0, 0.064, -0.315);
  P.meta.sight = new THREE.Vector3(0, AK_SIGHT_Y, -AK_REAR_F); // the rear notch (the post's tip is at the same height: the bore is level when aimed)
  P.meta.chargeKnob = new THREE.Vector3(0.042, 0.063, -0.148);
  P.meta.eject = new THREE.Vector3(0.024, 0.066, -0.09);
  P.meta.magGrab = new THREE.Vector3(0, -0.06, -0.15);
}

export default {
  id: ITEM.AK47,
  build: buildAK,
  vm: {
    kind: 'rifle', hip: [0.19, -0.19, -0.28, 0.03, 0.17, 0.0], ads: 0.2, adsZ: -0.17, adsFov: 50,
    rPose: 'akGrip', rGrip: { p: [0, 0, 0], q: gunGrip(0.15) }, lGrip: { q: LONG_GUN_SUPPORT, pose: 'akSupport' },
    magPose: 'akMag', flash: 'ak', casing: 'rifle', recoil: { z: 0.028, rx: 0.045, ry: 0.01 }, sprint: SPRINT.longGun,
  },
  poses: {
    // the support hand under the handguard
    akSupport: { curl: [[0.37, 0.42, 0.29], [0.46, 0.53, 0.37], [0.56, 0.64, 0.45], [0.56, 0.64, 0.45]], spread: 0.02, thumb: [[-0.46, -0.87, 0.19], [0.1, -0.97, -0.24]], center: [-0.0708, -0.088, 0] }, // AK-47
    // the right hand on the pistol grip: lower on it than the old fist (its middle finger clears the trigger guard and
    // the magazine to wrap the front of the grip), the index laid straight along the side of the guard
    akGrip: { curl: [[0.1, 0.1, 0.08], [0.64, 1.2, 0.84], [0.64, 1.08, 0.76], [0.68, 0.72, 0.5]], spread: 0, thumb: [[0.03, -0.99, -0.13], [-0.09, -0.99, -0.09]], center: [-0.0394, -0.083, -0.025] }, // AK-47
    // the left hand on the magazine as it comes out (reload)
    akMag: { curl: [[0.89, 1.09, 0.76], [1, 1.2, 0.83], [0.91, 1.04, 0.72], [0.74, 0.85, 0.59]], spread: 0.02, thumb: [[-0.84, 0.26, -0.48], [-0.56, -0.71, -0.43]], center: [-0.022, -0.088, 0] },
  },
};
