// Search and Destroy, as both ends know it (server/bombmatch.js plays it): one side carries a bomb to one of two sites, the other keeps it
// from them. Eight a side, one life a round, the first side to win five.
export const SND = {
  SIDE: 8, WIN: 5, SWAP: 4 /* rounds, and the sides change places */,
  PREP: 7, EARLY: 5 /* the last of it, in which the defenders may walk, not fire: to be there as it begins */, TIME: 300, FUSE: 40, END: 6,
  ARM: 4.2 /* s to arm it: the hands' own time, render/models/weapons/bomb.js */, CUT: 6.4 /* ...and to cut it */,
  SITE: 2.7 /* m about the middle of a site it can be put down in */, REACH: 1.7, PICK: 1.3,
  BEHIND: 2 /* rounds behind, and a side is helped: */, LOOK: 12 /* s into the round they see, once, where the others are */, SEEN: 5 /* ...for so long */,
  BLAST: 11, SLACK: 0.6, /* m one may shift at it */
};
export const PH = { PREP: 0, LIVE: 1, END: 2 };
export const BOMB = { CARRIED: 0, DOWN: 1, SET: 2, SAFE: 3, BLOWN: 4 };
export const DOING = { NONE: 0, ARM: 1, CUT: 2 };
// what a round was won by
export const BY = { KILLS: 0, TIME: 1, CUT: 2, BLAST: 3 };
export const BY_TEXT = ['The other side is down', 'Time ran out', 'The bomb was defused', 'The bomb went off'];
export const NONE = 255;
// which side attacks in a round (from 0): they change places every SWAP rounds
export const attackers = (round) => Math.floor(round / SND.SWAP) & 1;
