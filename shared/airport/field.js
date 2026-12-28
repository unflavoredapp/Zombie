// What of the airport Conquest is fought over (shared/front.js), and what it has that the campaign's airport does not: the check-in
// hall and Concourse C upstairs, a jumbo jet at the hall's west wall, on the end of a jet bridge (jumbo.js), and under them a level of its own - the
// Red Line's station, the baggage hall right below check-in, the plant room under the jet - with a stair or a lift at every corner of it.
import { ZONE } from '../defs.js';
import { CONC_C, MOUTHS, SOUTH_HALL } from './layout.js';
import { BRIDGE } from './jumbo.js';

// where the jet stands: its middle, and which way its tail is from there (its nose is to the hall); and the hall's doorway for its bridge
export const JUMBO = { x: 457, z: -131, ry: -Math.PI / 2 };
export const JETWAY = { z: JUMBO.z + BRIDGE.x, x: SOUTH_HALL.x - SOUTH_HALL.w / 2 - 0.35 };
// (its open doorways are at -142.8, -120.6 and -98.4: terminal.js)
const EAST = SOUTH_HALL.x + SOUTH_HALL.w / 2 + 0.35; // the hall's wall on the drive
const [cx, cz] = CONC_C.dir;
const off = (s, o) => [CONC_C.at[0] + cx * s + cz * o, CONC_C.at[1] + cz * s - cx * o]; // s along the concourse, o out from its middle

// ---- the stairs: each begins at a doorway of the hall or the concourse, in a house of its own outside it
const door = 29, half = CONC_C.w / 2 + 0.35; // (a gate's door: every 17 m from 12 on the jet's side, from 14 on the other)
export const FIELD_MOUTHS = {
  station: MOUTHS.station,
  east: { x: EAST, z: -120.6, d: [1, 0], zone: ZONE.AP_TERMINAL },
  south: { x: EAST, z: -98.4, d: [1, 0], zone: ZONE.AP_TERMINAL },
  gate: { x: off(door, -half)[0], z: off(door, -half)[1], d: [-cz, cx], zone: ZONE.AP_CONC_C },
  tail: { x: 424, z: -112, d: [1, 0], zone: ZONE.AP_TERMINAL },
};
// ---- the lifts: the middle of the car, and the way out of it on both floors (its door)
export const LIFTS = [
  { x: EAST + 1.6, z: -142.8, d: [-1, 0] },
  { x: off(48, half + 1.6)[0], z: off(48, half + 1.6)[1], d: [-cz, cx] },
];
export const CAR = 1.3; // half the inside of a lift's car

// ---- the rooms and the ways between them down there (underground.js digUnder). foot: the bottom of a stair, more m on
export const fieldPlan = ({ foot, at, STATION, HALL }) => {
  const M = FIELD_MOUTHS;
  const bags = { x: 512, z: -104, hw: 11, hl: 14, ry: 0 };
  const plant = { x: 463, z: -90, hw: 7.5, hl: 7.5, ry: 0 };
  const cars = LIFTS.map((l) => ({ x: l.x, z: l.z, hw: CAR, hl: CAR, ry: Math.atan2(l.d[0], l.d[1]) }));
  const out = (l, m) => [l.x + l.d[0] * m, l.z + l.d[1] * m];
  return {
    mouths: M,
    ways: [
      [[at(STATION, 0, 25), [622, -104], [648, -92]], 3.7, 'rail'], // (it has come down, further on)
      [[at(HALL, 0, -4), at(HALL, 0, 4), at(STATION, 0, -25)], 2.6, 'hall'],
      [[foot(M.south), foot(M.south, 3), [541, -109], foot(M.east, 3.6), [541, -130], at(HALL, -4, 0)], 2.3, 'baggage'],
      [[foot(M.east), foot(M.east, 3.6)], 2.1, 'baggage'],
      [[foot(M.east, 3), [532, -108], [522, -106]], 2.3, 'baggage'],
      [[out(LIFTS[0], 0), out(LIFTS[0], 7), [512, -134], [512, -116]], 2.1, 'baggage'],
      [[at(STATION, -7, 4), [566, -100], [548, -92], foot(M.south, 3)], 2.2, 'lots'],
      [[[501, -106], [486, -106], [469, -92]], 2.3, 'baggage'],
      [[foot(M.gate), foot(M.gate, 4), [463, -84]], 2.1, 'baggage'],
      [[foot(M.tail), [448, -106], [457, -95]], 2.2, 'culvert'],
      [[out(LIFTS[1], 0), out(LIFTS[1], 4), [488, -53], [500, -74], [508, -92]], 2.1, 'baggage'],
    ],
    rooms: [[bags, 'bags'], [plant, 'plant']],
    cars,
  };
};
// flags [x, z, under], the teams' bases, and the ground outside which one has left the battle: x0, z0, x1, z1
export const FLAG_SPOTS = [[513, -147], [578, -127, true], [512, -104, true], [JUMBO.x, JUMBO.z, 'up'], [481, -54]];
export const FIELD_BASES = [{ x: 526, z: -238, to: [508, -170] }, { x: 432, z: -26, to: [474, -54] }];
export const AREA = [385, -275, 660, 35];
