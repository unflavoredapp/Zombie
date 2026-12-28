// Commander: Conquest (shared/conquest.js, the big valley) given orders from above. Two sides of twenty-four, in four squads of six; whoever plays
// has none of it in their own hands but where each squad goes, how, and when the shells fall - and may look out of any soldier's eyes
// meanwhile. The flags, the tickets and the vehicles are Conquest's. A side with nobody to command it is commanded by the server
// (server/commandmatch.js).
export const CMD = {
  SQUADS: 4, MEN: 6,
  SHELLS: { n: 10, every: 0.4, spread: 12, wait: 3, again: 60 },
};
export const NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
export const HUES = ['#ffd23f', '#6fe08a', '#d28bff', '#7fd4ff'];
// ACT.COMMAND: u8 what, u8 squads (a bit each), i16 x, i16 z (1/32 m)
export const DO = { GO: 0, CHARGE: 1, HOLD: 2, BACK: 3, SHELLS: 4, AUTO: 5 }; // (AUTO: it finds its own work, as everybody does to begin with)
export const DO_TEXT = ['Moving', 'Charging', 'Holding', 'Falling back'];
export const NOBODY = 2;
