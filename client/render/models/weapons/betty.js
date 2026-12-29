// Bouncing betty: a steel can no thicker than a fist, a fuze on top of it with three prongs that somebody treads on. Set down, only the fuze shows
// (server/charges.js, game/entities/charges.js)
import { ITEM } from '../../../../shared/defs.js';
import { WR } from '../charTextures.js';
import { PI, latheY, M, R, gunGrip, SPRINT } from './parts.js';

const GREY = { region: WR.PLAIN, color: [0.23, 0.25, 0.2], mottle: 0.12, mf: 110 };

function build(P) {
  const hi = P.hi, B = P.get('body'), rs = R(hi, 28, 14);
  latheY(B, [[0, -0.052], [0.029, -0.052], [0.0318, -0.049], [0.0318, -0.036], [0.0306, -0.034], [0.0306, 0.03], [0.0318, 0.032], [0.0318, 0.04], [0.029, 0.0435], [0.012, 0.046], [0, 0.046]], 0, 0, { ...GREY, rs, sharp: true });
  // a yellow band, worn, and two wells beside the fuze
  latheY(B, [[0, -0.006], [0.0311, -0.006], [0.0311, 0.004], [0, 0.004]], 0, 0, { region: WR.PLAIN, color: [0.62, 0.45, 0.08], mottle: 0.2, mf: 160, rs, sharp: true });
  for (const a of [0.9, 0.9 + PI]) latheY(B, [[0, 0.043], [0.0048, 0.043], [0.0048, 0.0505], [0, 0.0505]], Math.cos(a) * 0.02, Math.sin(a) * 0.02, { ...M.gunDark, rs: R(hi, 10, 6), sharp: true });
  latheY(B, [[0, 0.044], [0.0105, 0.044], [0.0105, 0.052], [0.0074, 0.054], [0.0074, 0.066], [0.009, 0.068], [0.009, 0.074], [0.005, 0.077], [0, 0.077]], 0, 0, { ...M.steel, color: [0.62, 0.62, 0.58], rs: R(hi, 14, 8), sharp: true });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    B.tube(0, [[Math.cos(a) * 0.002, 0.07, Math.sin(a) * 0.002], [Math.cos(a) * 0.004, 0.084, Math.sin(a) * 0.004], [Math.cos(a) * 0.012, 0.096, Math.sin(a) * 0.012]], 0.0013, 0.0009, { ...M.steel, rs: 5, ts: R(hi, 6, 3) });
  }
  P.meta.muzzle = null;
}

export default {
  id: ITEM.BETTY,
  build,
  lay: [0, 0.3, PI / 2 - 0.02, 'YXZ'],
  vm: { kind: 'throw', set: 'betty', hip: [0.13, -0.15, -0.32, 0.25, 0.35, -0.12], rPose: 'can', rGrip: { p: [0, -0.004, 0], q: gunGrip(0.0) }, sprint: SPRINT.throwable },
  poses: {
    can: { curl: [[0.67, 0.77, 0.54], [0.7, 0.88, 0.61], [0.69, 0.79, 0.55], [0.56, 0.64, 0.45]], spread: 0.0, thumb: [[-0.79, -0.13, -0.6], [-0.71, 0, -0.71]], center: [-0.05, -0.08, 0] },
  },
};
