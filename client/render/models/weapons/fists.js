// Fists: nothing in the hands but the gloves themselves. The guard and the blows are ViewModel._updateFists (weapons.js) and, on somebody else,
// survivor.js; the model is a strip of padding across the knuckles, inside the closed hand
import { ITEM } from '../../../../shared/defs.js';
import { WR } from '../charTextures.js';
import { Q } from './parts.js';

function buildFists(P) {
  P.get('body').box(0, [0, 0, 0], [0.012, 0.012, 0.05], { region: WR.PLAIN, color: 0x1c1e20 });
  P.meta.muzzle = null;
}

export default {
  id: ITEM.FISTS,
  build: buildFists,
  vm: { kind: 'melee', swing: 'knife', fists: true, hip: [0.18, -0.18, -0.36, 0, 0, 0], rPose: 'fist', rGrip: { p: [0, 0, 0], q: Q(0, 0, 0) }, sprint: [0, 0, 0, 0, 0, 0] },
  poses: {
    fist: { curl: [[1.42, 1.72, 1.1], [1.45, 1.75, 1.1], [1.48, 1.72, 1.1], [1.5, 1.68, 1.1]], spread: 0, thumb: [[-0.8, -0.58, -0.1], [-0.42, -0.5, 0.75]], center: [-0.0265, -0.092, 0] },
  },
};
