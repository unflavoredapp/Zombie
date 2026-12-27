// Conquest (map 6: shared/front.js, server/conquest.js): two teams of twenty-four over five flags in the airport's terminal: the check-in hall, a concourse and a jumbo jet, and two on the level under them. Holding more
// flags than the other side bleeds its tickets, and so does every death; the side out of tickets has lost.
// What both ends need of it is here.
export const CQ = {
  SIDE: 24, // a team, bots in every place nobody has taken
  TICKETS: 300,
  TIME: 720, // s, if nobody has run out by then
  RESPAWN: 5,
  RADIUS: 9, // m: inside this of a flag's pole is on it
  TAKE: 9, // s for one alone to bring a flag from one side's to nobody's, and as long again to raise their own...
  MORE: 0.45, // ...this much quicker for each one more, up to CROWD of them
  CROWD: 4,
  BLEED: 4, // s for a ticket, for each flag one side holds over the other
  VEH_BACK: 25, // s after a base's vehicle is lost until the next one stands there
  LEFT: 45, // s a vehicle stands empty away from its base before it is taken back
  HOT: 5, // s after a shot fired or taken that somebody is in a firefight
  IDLE: 60, // s somebody dead may take over where to come back to, before they are put back anyway
  AWAY: 8, // s somebody may be off the ground the battle is fought on (front.area) before it kills them
};
export const FLAG_NAMES = ['Check-In', 'Red Line Station', 'Baggage Hall', 'The Jumbo Jet', 'Concourse C'];
export const LEVEL_GAP = 2.6; // m up or down from a flag that is another floor: the tunnels run under the concourses
export const LETTERS = ['A', 'B', 'C', 'D', 'E'];
export const NOBODY = 2; // a flag's owner, when neither team is
export const FRONT_NAME = 'Hopkins Terminal';
// where somebody asks to come back: a flag's number, BASE, or AUTO (the held flag nearest the fighting)
// (MATE: beside somebody of ours who is alive, whose id goes with it)
// HOLD, GO: whoever is dead is watching the kill cam again, and is not to be put back yet; they are done with it (any match)
export const HOLD_MAX = 20; // s after a fall that one is put back whatever they are watching
export const AT = { GO: 251, HOLD: 252, MATE: 253, BASE: 254, AUTO: 255 };
