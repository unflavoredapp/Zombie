// The bouncing betty's icon: [viewBox width, height, inner markup]
import { ITEM } from '../../../shared/defs.js';
import { P, S, rrect, rct } from './svg.js';

export default {
  id: ITEM.BETTY,
  icon: [32, 32, P(rrect(7, 14, 18, 16, 2.4)) + P(rct(13.4, 7.6, 5.2, 5.4)) + S('M16 8V1.8M15 7.6L10.6 2.4M17 7.6L21.4 2.4', 1.6)],
};
