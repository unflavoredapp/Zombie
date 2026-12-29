// The fists' icon: [viewBox width, height, inner markup]
import { ITEM } from '../../../shared/defs.js';
import { E, P } from './svg.js';

export default {
  id: ITEM.FISTS,
  icon: [
    64,
    40,
    P('M2 14H14V33H2Z') + // the cuff
      E('M16 12Q16 9 19 8.500L24 7.500V20H27V6.500Q27 4 30.500 4T34 6.500V20H36.500V5.500Q36.500 3 40 3T43.500 5.500V20H46V7Q46 4.500 49 4.500T52 7V20H54.500V10.500Q54.500 8.500 57 8.500T60 11V25Q60 35 50 35H27Q16 35 16 26Z') + // four fingers closed
      P('M24 22.500H46Q49.500 22.500 49.500 25.600T46 28.800H33Q29 28.800 27 26Z', ' fill="#0b1218" opacity="0.55"'), // the thumb over them
  ],
};
