// Conquest (map 6: shared/front.js, server/conquest.js): two teams of twenty-four over five flags in the airport: three inside its concourses, two in the tunnels under them. Holding more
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
  XP_TAKE: 100,
  XP_HELP: 40,
};
export const FLAG_NAMES = ['Concourse A', 'Red Line Station', 'Concourse C', 'The Walkway', 'Concourse D'];
export const LEVEL_GAP = 2.6; // m up or down from a flag that is another floor: the tunnels run under the concourses
export const LETTERS = ['A', 'B', 'C', 'D', 'E'];
export const NOBODY = 2; // a flag's owner, when neither team is
export const FRONT_NAME = 'Hopkins Airfield';
// where somebody asks to come back: a flag's number, BASE, or AUTO (the held flag nearest the fighting)
export const AT = { BASE: 254, AUTO: 255 };
