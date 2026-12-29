// The claymore's icon: [viewBox width, height, inner markup]
import { ITEM } from '../../../shared/defs.js';
import { P, S, rct } from './svg.js';

export default {
  id: ITEM.CLAYMORE,
  icon: [46, 32, P('M4 8Q23 1 42 8L41 21Q23 15 5 21Z') + P(rct(20, 1.4, 6, 3)) + S('M14 19L9 30M14 19L18 29M32 19L28 29M32 19L37 30', 2)],
};
