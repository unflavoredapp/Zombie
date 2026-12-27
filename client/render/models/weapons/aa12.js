// AA-12 (drawn to scale from photographs of the 2005 gun: 991 mm over all)
import * as THREE from 'three';
import { ITEM } from '../../../../shared/defs.js';
import { WR } from '../charTextures.js';
import { profile, latheZ, cylZ, barrelZ, boxR, M, R, trigger, SPRINT } from './parts.js';
import { shotgunShell } from './shotgun.js';

// its finish: a mid grey polymer shell, a darker grey where the hand goes, bare steel for the barrel and the sights
const GREY = { region: WR.POLYMER, color: [3.9, 3.98, 4.1], mottle: 0.02 };
const GREY_LOW = { region: WR.POLYMER, color: [2.5, 2.55, 2.65], mottle: 0.03 };
const GRIP = { region: WR.POLYMER, color: [1.05, 1.06, 1.1], mottle: 0.03 };
const STEEL = { ...M.steel, color: [0.62, 0.63, 0.66] };

function buildAA12(P) {
  const hi = P.hi;
  const B = P.get('body');
  // the shell: two halves of moulded polymer from the butt to the end of the handguard, all of a piece
  const shell = [[-0.303, 0.142], [-0.29, 0.1455], [-0.03, 0.1385], [0.03, 0.1385], [0.47, 0.1345], [0.4835, 0.129], [0.4835, 0.066], [0.474, 0.058], [0.225, 0.0475], [0.09, 0.0455], [0.055, 0.0455], [0.02, 0.0475], [-0.028, 0.0515], [-0.052, 0.0565], [-0.075, 0.056], [-0.12, 0.0465], [-0.21, 0.0195], [-0.295, -0.0085], [-0.303, -0.004]];
  profile(B, shell, 0.051, { ...GREY, bevel: 0.0065, bevelSegs: hi ? 3 : 1, widthFn: (f) => (f < -0.06 ? 0.86 : 1) });
  profile(B, [[-0.301, 0.1405], [-0.313, 0.138], [-0.313, -0.0045], [-0.301, -0.0025]], 0.046, { ...GRIP, bevel: 0.003 }); // butt pad
  if (hi) {
    // the seam the halves meet at, along the top; the screws that hold them
    boxR(B, -0.0006, 0.0006, 0.1375, 0.1398, 0.02, -0.46, GRIP);
    for (const s of [-1, 1]) {
      for (const [f, y] of [[-0.268, 0.122], [-0.268, 0.022], [-0.02, 0.122], [0.012, 0.06], [0.226, 0.125], [0.214, 0.058], [0.455, 0.122], [0.455, 0.07]]) {
        B.seg(0, [s * (f < -0.06 ? 0.0215 : 0.0252), y, -f], [s * (f < -0.06 ? 0.0226 : 0.0262), y, -f], 0.0043, 0.0039, { ...STEEL, color: [0.4, 0.4, 0.42], rs: 12, hs: 1 });
        boxR(B, s * (f < -0.06 ? 0.0224 : 0.026), s * (f < -0.06 ? 0.0228 : 0.0264), y - 0.0006, y + 0.0006, -f - 0.003, -f + 0.003, M.black);
      }
      // the handguard's long grip panel, let in, its rows of ribs
      profile(B, [[0.246, 0.068], [0.246, 0.116], [0.436, 0.1135], [0.436, 0.0705]], 0.001, { ...GREY_LOW, bevel: 0.0004, x: s * 0.0256 });
      for (let i = 0; i < 27; i++) boxR(B, s * 0.0259, s * 0.0271, 0.0735, 0.1105, -0.2515 - i * 0.0069, -0.2551 - i * 0.0069, GRIP);
      // the raised line the shell is stiffened by, and the hollow in the stock
      profile(B, [[-0.045, 0.129], [0.225, 0.127], [0.225, 0.1245], [-0.045, 0.1265]], 0.0014, { ...GREY, color: [4.4, 4.5, 4.6], bevel: 0.0005, x: s * 0.0257 });
      profile(B, [[-0.105, 0.122], [-0.262, 0.1275], [-0.262, 0.012], [-0.235, 0.0195], [-0.13, 0.0545]], 0.0008, { ...GREY_LOW, bevel: 0.0003, x: s * 0.0217 });
      // the swell over the magazine well
      profile(B, [[0.096, 0.0475], [0.096, 0.078], [0.106, 0.084], [0.196, 0.084], [0.206, 0.078], [0.206, 0.0485]], 0.003, { ...GREY, bevel: 0.0012, x: s * 0.0262 });
    }
    // the port, on the right, and the bolt in it
    boxR(B, 0.0246, 0.0262, 0.094, 0.1185, -0.105, -0.183, M.black);
    boxR(B, 0.0246, 0.0266, 0.0965, 0.116, -0.1065, -0.17, { ...M.steel, color: [0.66, 0.66, 0.7] });
    boxR(B, 0.0255, 0.0277, 0.0905, 0.094, -0.1, -0.188, GREY_LOW); // its lower lip
    // the selector on the left, by the thumb
    B.seg(0, [-0.0252, 0.066, -0.02], [-0.0275, 0.066, -0.02], 0.0068, 0.0062, { ...STEEL, rs: 14, hs: 1 });
    boxR(B, -0.0294, -0.0272, 0.0636, 0.0684, -0.017, -0.037, STEEL);
    boxR(B, -0.0262, -0.0257, 0.0765, 0.0785, -0.016, -0.018, M.red);
  }
  // the barrel, the gas tube over it seen at the mouth of the shell, the collar
  barrelZ(B, 0, 0.0935, -0.478, -0.677, 0.0122, 0.0092, { ...STEEL, color: [0.5, 0.51, 0.54], rs: R(hi, 18, 8) });
  latheZ(B, [[0, 0.482], [0.0205, 0.482], [0.0205, 0.4885], [0.0165, 0.493], [0, 0.493]], 0, 0.0935, { ...STEEL, rs: R(hi, 20, 8), sharp: true });
  if (hi) latheZ(B, [[0.0122, 0.664], [0.0134, 0.666], [0.0134, 0.675], [0.0122, 0.677]], 0, 0.0935, { ...STEEL, color: [0.42, 0.42, 0.45], rs: 18 });
  // the sights on their tall posts: a rear leaf with its notch over the grip, a winged blade at the handguard's end
  const rear = (y0, y1, z0, z1, x) => { for (const s of [-1, 1]) boxR(B, s * x, s * (x + 0.0026), y0, y1, z0, z1, STEEL); };
  profile(B, [[-0.002, 0.137], [0.03, 0.137], [0.024, 0.15], [0.004, 0.15]], 0.02, { ...STEEL, bevel: 0.001 });
  rear(0.148, 0.1965, -0.006, -0.018, 0.0072);
  boxR(B, -0.0075, 0.0075, 0.1815, 0.1855, -0.0105, -0.0135, { ...STEEL, color: [0.4, 0.4, 0.43] });
  for (const s of [-1, 1]) boxR(B, s * 0.0016, s * 0.0075, 0.185, 0.19, -0.0105, -0.0135, { ...STEEL, color: [0.4, 0.4, 0.43] });
  profile(B, [[0.456, 0.133], [0.482, 0.13], [0.477, 0.151], [0.463, 0.151]], 0.018, { ...STEEL, bevel: 0.001 });
  for (const s of [-1, 1]) profile(B, [[0.463, 0.149], [0.477, 0.149], [0.4745, 0.196], [0.4665, 0.196]], 0.0024, { ...STEEL, bevel: 0.0004, x: s * 0.0082 });
  B.seg(0, [0, 0.149, -0.47], [0, 0.1893, -0.47], 0.0019, 0.0013, { ...STEEL, color: [0.36, 0.36, 0.39], rs: 6, hs: 1 });
  if (hi) for (const z of [-0.012, -0.47]) B.seg(0, [-0.0115, 0.1545, z], [0.0115, 0.1545, z], 0.0024, 0.0024, { ...M.gunDark, rs: 10, hs: 1 });
  // the grip: raked, rubbered, grooves for the fingers down its front
  profile(B, [[0.03, 0.05], [0.0235, 0.02], [0.0255, 0.008], [0.017, -0.004], [0.0185, -0.017], [0.0085, -0.03], [0.0095, -0.044], [0.0005, -0.0585], [-0.002, -0.081], [-0.034, -0.0885], [-0.0415, -0.076], [-0.034, -0.03], [-0.026, 0.0], [-0.022, 0.03], [-0.032, 0.052]], 0.0325, { ...GRIP, bevel: 0.006, bevelSegs: hi ? 3 : 1 });
  if (hi) for (const s of [-1, 1]) for (let r = 0; r < 11; r++) for (let c = 0; c < 5; c++) boxR(B, s * 0.0162, s * 0.0171, 0.012 - r * 0.0068, 0.0086 - r * 0.0068, 0.0165 + r * 0.0011 - c * 0.0062, 0.0127 + r * 0.0011 - c * 0.0062, { ...GRIP, color: [1.5, 1.52, 1.56] });
  // the trigger, and the guard for a gloved hand: a wire from the foot of the magazine well right down to the butt of the grip
  trigger(B, [[0, 0.046, -0.05], [0, 0.028, -0.054], [0, 0.016, -0.0465]], 0.0036, 0.0028);
  B.tube(0, [[0, 0.046, -0.094], [0, -0.02, -0.096], [0, -0.074, -0.088], [0, -0.0845, -0.06], [0, -0.0865, -0.01], [0, -0.084, 0.012]], 0.0024, 0.0024, { ...STEEL, rs: 8, ts: hi ? 36 : 12 });
  // the magazine: a straight box of eight, its ribs, its floor plate
  const MG = P.get('mag');
  profile(MG, [[0.1085, 0.066], [0.1975, 0.066], [0.1995, 0.03], [0.206, -0.157], [0.1165, -0.1605], [0.1085, 0.0]], 0.0305, { ...GREY_LOW, bevel: 0.0025, bevelSegs: hi ? 2 : 1 });
  if (hi) {
    for (const s of [-1, 1]) for (const f of [0.126, 0.146, 0.166, 0.186]) profile(MG, [[f, 0.036], [f + 0.0065, 0.036], [f + 0.0125, -0.146], [f + 0.006, -0.146]], 0.0016, { ...GREY, bevel: 0.0005, x: s * 0.0153 });
    profile(MG, [[0.1135, -0.1565], [0.2085, -0.153], [0.2085, -0.1645], [0.1135, -0.168]], 0.0345, { ...GRIP, bevel: 0.002 });
    for (let i = 0; i < 4; i++) boxR(MG, -0.0158, -0.0149, -0.02 - i * 0.032, -0.0225 - i * 0.032, -0.153 - i * 0.0011, -0.1575 - i * 0.0011, M.black); // the holes its shells are counted through
  }
  if (P.split) {
    // the shells at its lips: red hulls, brass heads to the rear
    const C = P.get('rounds'), T = P.get('tips');
    for (let i = 0; i < 2; i++) {
      const x = i ? -0.0035 : 0.0035, y = 0.0745 - i * 0.0145;
      cylZ(T, x, y, -0.128, -0.186, 0.0101, { region: WR.PLAIN, color: 0xa81c12, rs: 16 });
      cylZ(C, x, y, -0.114, -0.129, 0.0104, { ...M.brass, color: [1.5, 1.1, 0.48], rs: 16 });
      cylZ(C, x, y, -0.1115, -0.1145, 0.0113, { ...M.brass, color: [1.5, 1.1, 0.48], rs: 16 });
    }
    P.pivot('rounds', new THREE.Vector3(0, 0.062, -0.153));
    P.pivot('tips', new THREE.Vector3(0, 0.062, -0.153));
  }
  P.pivot('mag', new THREE.Vector3(0, 0.062, -0.153));
  // the cocking handle, on top ahead of the rear sight: it stays put while the gun fires
  const CH = P.get('charge');
  boxR(CH, -0.0048, 0.0048, 0.1365, 0.1475, -0.205, -0.225, STEEL);
  CH.seg(0, [-0.0175, 0.1505, -0.215], [0.0175, 0.1505, -0.215], 0.0055, 0.0055, { ...STEEL, rs: 12, hs: 1 });
  if (hi) boxR(B, -0.003, 0.003, 0.1378, 0.1396, -0.09, -0.235, M.black); // the slot it runs in

  P.meta.muzzle = new THREE.Vector3(0, 0.0935, -0.68);
  P.meta.leftHand = new THREE.Vector3(0, 0.09, -0.292);
  P.meta.sight = new THREE.Vector3(0, 0.1893, -0.012);
  P.meta.chargeKnob = new THREE.Vector3(0.012, 0.1505, -0.215);
  P.meta.eject = new THREE.Vector3(0.03, 0.106, -0.14);
  P.meta.magGrab = new THREE.Vector3(0, -0.05, -0.156);
}

export default {
  id: ITEM.AA12,
  build: buildAA12,
  vm: {
    kind: 'rifle', hip: [0.19, -0.225, -0.27, 0.03, 0.16, 0.0], ads: 0.2, adsZ: -0.2, adsFov: 54, chargeFire: false, chargeTravel: 0.085, rackRight: true,
    rPose: 'aa12Grip', rGrip: { p: [0, 0, 0], q: new THREE.Quaternion(0.5594, -0.0255, -0.1009, 0.8223) }, lGrip: { q: new THREE.Quaternion(0.0710, 0.1049, 0.6156, 0.7778), pose: 'aa12Support' },
    magPose: 'aa12Mag', flash: 'shotgun', casing: 'shell', recoil: { z: 0.034, rx: 0.05, ry: 0.012 }, sprint: SPRINT.longGun,
  },
  poses: {
    aa12Support: { curl: [[0.27, 0.88, 0.57], [0.4, 1.15, 0.54], [0.4, 1.15, 0.52], [0.25, 1.15, 0.48]], spreads: [-0.22, -0.053, -0.07, -0.07], thumb: [[-0.362, -0.083, -0.928], [-0.158, -0.434, -0.887]], tmcp: [-0.0125, -0.0737, -0.0421], center: [-0.0708, -0.0961, -0.0406] },
    aa12Grip: { curl: [[0.02, 1.45, 1.06], [0.73, 1.45, 0.74], [0.63, 1.48, 0.5], [0.4, 1.29, 0.41]], spreads: [-0.3, 0.07, 0.012, 0.002], thumb: [[0.244, -0.696, -0.675], [0.036, -0.919, -0.394]], tmcp: [-0.0198, -0.0489, -0.0423], center: [-0.0394, -0.0742, -0.0111] },
    aa12Mag: { curl: [[0.02, 0.11, 0.07], [0.1, 0.06, 0.04], [0.1, 0.57, 0.08], [0.25, 0.25, 0.12]], spreads: [-0.199, -0.07, -0.022, -0.053], thumb: [[-0.713, -0.475, -0.516], [-0.848, -0.525, -0.075]], tmcp: [-0.0061, -0.0286, -0.0575], center: [-0.0212, -0.0935, 0.0384] },
  },
};
