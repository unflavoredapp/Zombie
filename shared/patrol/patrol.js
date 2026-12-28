// Patrol, as both ends know it: the city's police (server/patrol/*.js), sent about from above by whoever is dispatch (client/patrol/*.js).
// S2C.PATROL: u8 PMSG, then what that is; ACT.PATROL: u8 ORDER, u8 units (a bit each), u16 a car's or a call's id, i16 x, i16 z (1/32 m).
export const UNITS = 6;
export const HUES = ['#5fb4ff', '#ffd23f', '#6fe08a', '#ff9d5c', '#d28bff', '#ff7f9d'];
export const PMSG = { MOVE: 0, STATE: 1, WHO: 2, SAY: 3, BANG: 4, CARD: 5 };
export const ORDER = { GO: 0, STOP: 1, CALL: 2, FREE: 3, BACKUP: 4, CHECK: 5, AUTO: 6, JAIL: 7, DIRECT: 8, SET: 9, TAKE: 10, STEER: 11, ACT: 12 };
export const CAR = { SEDAN: 0, SUV: 1, PICKUP: 2, VAN: 3, TRUCK: 4, TAXI: 5, POLICE: 6, AMBULANCE: 7, COUPE: 8 };
export const LENGTH = [5.05, 4.7, 5.4, 5.2, 7, 4.5, 5.2, 5.8, 5];
export const CAR_NAME = ['sedan', 'SUV', 'pickup', 'van', 'box truck', 'taxi', 'police car', 'ambulance', 'sports coupe'];
// paints: [name, r, g, b] (linear)
export const PAINT = [['white', 0.62, 0.62, 0.6], ['black', 0.02, 0.02, 0.022], ['silver', 0.32, 0.34, 0.36], ['grey', 0.1, 0.11, 0.12], ['red', 0.36, 0.02, 0.02], ['blue', 0.03, 0.09, 0.32], ['green', 0.03, 0.14, 0.07], ['tan', 0.36, 0.27, 0.16], ['maroon', 0.13, 0.012, 0.02], ['yellow', 0.62, 0.4, 0.02]];
// how somebody holds themselves, on the wire
export const POSE = { STAND: 0, WALK: 1, RUN: 2, AIM: 3, HANDS: 4, CUFFED: 5, SIT: 6, DOWN: 7, KNEEL: 8, WRITE: 9, DRIVE: 10, COVER: 11, DANCE: 12 };
export const WHO = { OFFICER: 0, DRIVER: 1, MEDIC: 2, PERSON: 3 };
export const SHIFT = 720; // s

// what the director may set off (ORDER.DIRECT): [what it is, on the ground (0), on a car (1), on an officer (2)]
export const DEED = { ROBBERY: 0, STOLEN: 1, DRUNK: 2, ARGUMENT: 3, CRASH: 4, AMBUSH: 5, SPEED: 6, RUN: 7, GUN: 8, SHOOT: 9, STOP: 10, CALM: 11, TEMPER: 12, REST: 13, WANTED: 14, BANK: 15, MUG: 16, CREW: 17 };
// ...and turn (ORDER.SET): each 0..4, 2 as it comes
export const DIAL = { CRIME: 0, GUNS: 1, TRAFFIC: 2, TEMPER: 3, HOUR: 4, PACE: 5 };
export const CELLS = 8;
// which model a car is: the units have theirs, a private car the one its number gives it (client/patrol/fleet.js has them)
const UNIT_CARS = ['saloon', 'saloon', 'suv_a', 'suv_b', 'charger_police', 'charger_police'], FAST = ['coupe', 'muscle_a', 'charger_ev', 'coupe', 'muscle_b', 'exotic', 'charger_ev', 'muscle_a'];
export const modelOf = (c) => (c.type === CAR.POLICE ? UNIT_CARS[c.unit] : c.type === CAR.PICKUP ? 'pickup' : c.type === CAR.AMBULANCE ? 'ambulance' : c.type === CAR.COUPE ? FAST[c.id % 8] : c.type === CAR.SEDAN ? 'charger' : '');
const MAKES = { coupe: '2003 BMW M3', muscle_a: '2015 Dodge Challenger', muscle_b: '2015 Dodge Challenger SRT', charger_ev: '2026 Dodge Charger Daytona', exotic: '2026 Ferrari 849', charger: '2015 Dodge Charger', pickup: '1998 Ford F-150' };
export const makeOf = (c) => MAKES[modelOf(c)] || `${2004 + (c.id % 19)} ${['4-door sedan', 'SUV', 'pickup', 'cargo van', 'box truck', 'city taxi'][c.type] || CAR_NAME[c.type]}`;
// the codes on the radio, for whoever does not speak it
export const CODES = [
  [/\b211\b/, '211: armed robbery'],
  [/\b10-4\b/, '10-4: understood'], [/\b10-15\b/, '10-15: suspect in custody'], [/\b10-27\b/, "10-27: driver's license check"], [/\b10-28\b/, '10-28: registration check'], [/\b10-29\b/, '10-29: check for warrants'],
  [/\b10-32\b/, '10-32: person with a gun'], [/\b10-33\b/, '10-33: emergency, keep the air clear'], [/\b10-52\b/, '10-52: ambulance needed'], [/\b10-76\b/, '10-76: on the way'], [/\b10-78\b/, '10-78: needs backup'],
  [/\b10-97\b/, '10-97: arrived'], [/\b11-99\b/, '11-99: officer down, everybody come'], [/\b10-80\b/, '10-80: chase in progress'], [/\b10-8\b/, '10-8: back in service'], [/\b10-7\b/, '10-7: out of service'], [/\bCode 3\b/i, 'Code 3: lights and sirens'], [/\bCode 4\b/i, 'Code 4: under control'], [/\bBOLO\b/, 'BOLO: be on the lookout'], [/\bGSW\b/, 'GSW: gunshot wound'],
];
// whoever is taken over (ORDER.TAKE: 0 let go, 1 a car's driver, 2 a person, 3 a passer-by, by their face): the keys they are given (ORDER.STEER), and what
// else they may do (ORDER.ACT)
export const KEY = { GO: 1, BACK: 2, LEFT: 4, RIGHT: 8, FAST: 16, FIRE: 32, STOP: 64 };
export const ACTS = { DOOR: 0, GUN: 1, SHOUT: 2, PUNCH: 3, DANCE: 4, HANDS: 5, HORN: 6, BURN: 7 };
