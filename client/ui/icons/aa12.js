// The AA-12's icon (side profile, muzzle to the right): [viewBox width, height, inner markup]
import { ITEM } from '../../../shared/defs.js';
import { P, S, rct } from './svg.js';

export default {
  id: ITEM.AA12,
  icon: [
    128,
    46,
    P('M2 9.6L34 11H100V19.6L62 21.6H42L36 20.4L6 27.6L2 27Z') + // the shell of it, stock to handguard
      P('M100 14H125V18H100Z') + // barrel
      P(rct(97.6, 5, 2.6, 7)) + // front sight
      P(rct(40, 3, 2.6, 9)) + // rear sight
      P('M56 21H66.4L68 43H57.6Z') + // magazine
      P('M36 20.4H45L43 33Q42.6 35.4 40.6 35.4H35.2Q33.4 35.4 34 33Z') + // grip
      S('M41.4 35.6L58 38.6', 1.4) + // the big guard
      S('M46.4 21.6L47.6 27', 1.6),
  ],
};
