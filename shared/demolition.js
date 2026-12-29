// Demolition, as both ends know it (server/demolition.js plays it): there are two things to destroy, and one side to do it. Whoever attacks has a
// charge of their own to put on either of them; the others cut it, or keep them from it. Nobody is out: whoever falls is back in the fight in a
// moment. Both of them blown up, the round is the attackers'; time run out, it is the defenders'. Then the sides change places.
import { SND } from './bomb.js';

export const DEM = {
  SIDE: 8, WIN: 2 /* rounds */,
  PREP: 6, TIME: 180, MORE: 75 /* s the first of them to go gives the attackers */, FUSE: 30, END: 7,
  RESPAWN: 2.5, GUARD: 1.2 /* s nothing hurts whoever has just come in */,
  CUT: SND.CUT, ARM: SND.ARM, REACH: 2,
};
// what a side is told of each of the two
export const TARGET = { UP: 0, SET: 2, BLOWN: 4 }; // (as shared/bomb.js BOMB has it: UP is BOMB.CARRIED)
export const demAttackers = (round) => round & 1;
// is somebody at (x, z) near enough to a target to put a charge on it? (the missile lies along x: kestrel.js)
export const beside = (site, x, z) => Math.abs(x - site.x) < 5.6 && Math.abs(z - site.z) < 2.7;
