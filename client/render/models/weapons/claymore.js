// Claymore: a curved plate of olive plastic on two steel legs, its face to -Z, a laser's eye at either end of its top. At real size (21 cm across).
// Carried, the legs are folded together and the hand has them, the plate up out of the fist; set down (build's `set`), they are apart and in the
// ground, and the two beams stand out from it (server/charges.js, game/entities/projectiles.js)
import { ITEM } from '../../../../shared/defs.js';
import { WR } from '../charTextures.js';
import { PI, latheY, plateY, boxR, M, R, gunGrip, SPRINT } from './parts.js';

export const EYE = [0.078, 0.004]; // m either side of its middle and forward: where a beam starts
const Y0 = 0.062, Y1 = 0.15, RAD = 0.16, HALF = 0.68; // the plate: its foot and top, the curve it is bent to, half its angle
const OLIVE = { region: WR.PLAIN, color: [0.2, 0.235, 0.115], mottle: 0.1, mf: 90 };

function build(P, set = false) {
  const hi = P.hi, B = P.get('body');
  // the plate, bowed out to the front
  const n = R(hi, 14, 7), band = (r0, r1, w) => {
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = -w + (i / n) * w * 2; pts.push([Math.sin(a) * r1, Math.cos(a) * r1 - RAD]); }
    for (let i = n; i >= 0; i--) { const a = -w + (i / n) * w * 2; pts.push([Math.sin(a) * r0, Math.cos(a) * r0 - RAD]); }
    return pts;
  };
  plateY(B, band(RAD - 0.017, RAD + 0.011, HALF), Y0, Y1, { ...OLIVE, bevel: 0.003, curveSegs: 1 });
  // raised bars on the face, as the letters are on it, and a rim round it
  for (const [a, b, w] of [[0.118, 0.13, 0.5], [0.1, 0.112, 0.58], [0.082, 0.094, 0.42]]) plateY(B, band(RAD + 0.009, RAD + 0.0135, w), a, b, { ...OLIVE, color: [0.29, 0.33, 0.17], bevel: 0.0008, curveSegs: 1 });
  for (const [a, b] of [[Y0 + 0.002, Y0 + 0.008], [Y1 - 0.008, Y1 - 0.002]]) plateY(B, band(RAD + 0.009, RAD + 0.0135, HALF - 0.03), a, b, { ...OLIVE, color: [0.16, 0.19, 0.095], bevel: 0.0008, curveSegs: 1 });
  // on top: the peep sight, and the two wells with the fuze in one of them
  boxR(B, -0.014, 0.014, Y1 - 0.002, Y1 + 0.009, -0.006, 0.006, { ...OLIVE, round: 0.2, seg: 2 });
  for (const s of [-1, 1]) latheY(B, [[0, Y1 - 0.004], [0.0075, Y1 - 0.004], [0.0075, Y1 + 0.011], [0.0055, Y1 + 0.014], [0, Y1 + 0.014]], s * 0.055, 0.012, { ...M.gunDark, rs: R(hi, 12, 7), sharp: true });
  latheY(B, [[0, Y1 + 0.013], [0.0036, Y1 + 0.013], [0.0036, Y1 + 0.021], [0, Y1 + 0.022]], 0.055, 0.012, { ...M.red, rs: 8, sharp: true });
  B.tube(0, [[-0.055, Y1 + 0.012, 0.012], [-0.06, Y1 + 0.03, 0.02], [-0.04, Y1 + 0.028, 0.035], [-0.02, Y1 - 0.02, 0.034], [-0.012, Y0 + 0.012, 0.018], [-0.01, Y0 + 0.004, 0.004]], 0.0017, 0.0015, { region: WR.PLAIN, color: 0x1c1c18, rs: 5, ts: R(hi, 14, 7) });
  // the eyes of the two beams, at the ends of its top, each turned a little outward
  for (const k of [-1, 1]) {
    const [x, z] = EYE;
    boxR(B, k * x - 0.009, k * x + 0.009, Y1 - 0.004, Y1 + 0.012, z - 0.012, z + 0.012, { ...M.gunDark, round: 0.2, seg: 2 });
    B.ellip(0, [k * x + k * 0.003, Y1 + 0.004, z - 0.012], [0.0045, 0.0045, 0.003], { ...M.red, ws: 8, hs: 6 });
  }
  // the two legs: flat steel, hinged under the plate, a point at the foot of each
  for (const k of [-1, 1]) {
    const top = set ? [k * 0.058, Y0 + 0.004, 0] : [k * 0.0098, Y0 + 0.004, 0.004], foot = set ? [k * 0.088, -0.045, 0.004] : [k * 0.0098, -0.075, 0.004];
    B.seg(0, top, foot, set ? 0.0052 : 0.0098, set ? 0.0045 : 0.0092, { ...M.steel, color: [0.34, 0.36, 0.32], rs: R(hi, 10, 6), hs: 1 });
    B.seg(0, foot, [foot[0] + (set ? k * 0.006 : 0), foot[1] - 0.03, 0.004], 0.0042, 0.0008, { ...M.steel, rs: 6, hs: 1 });
    B.ellip(0, [top[0], Y0, top[2]], [0.0085, 0.0085, 0.0085], { ...M.gunDark, ws: 8, hs: 6 });
  }
  P.meta.muzzle = null;
}

export default {
  id: ITEM.CLAYMORE,
  build,
  lay: [-PI / 2 + 0.1, 0.5, 0, 'YXZ'],
  vm: { kind: 'throw', set: 'claymore', hip: [0.13, -0.2, -0.36, 0.12, 0.42, -0.08], rPose: 'pipe', rGrip: { p: [0, -0.012, 0.004], q: gunGrip(0.0) }, sprint: SPRINT.throwable },
};
