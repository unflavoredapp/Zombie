// Where everything is on the third map: Cleveland Hopkins (CLE), laid out from its real plan at SCALE - the three
// runways by their surveyed ends, the taxiways, the bent headhouse, Concourses A to D, the garage, the cargo road and
// the exposition center where they stand. World metres: x runs east, z south, from the middle of the map (about
// 41.4085 N 81.8496 W). Sources: the FAA's runway data, and OpenStreetMap (map data (c) OpenStreetMap contributors, ODbL).
import { GRID_STEP, WATER_LEVEL } from '../constants.js';
import { ZONE } from '../defs.js';
import { AIRPORT_SIZE } from '../acts.js';

export const SCALE = 0.56;
export const SIZE = AIRPORT_SIZE;
export const HALF = SIZE / 2;
export const N = SIZE / GRID_STEP + 1;
export const LEVEL = WATER_LEVEL + 8.2; // an airfield is flat: everything built stands at this height...
export const DOWN = 5.9; // ...and the floors under it this far below

// ---- runways: [name, one end, the other, half the width]. The plane stands at the first end
// of the first: the threshold of 24L, the runway most departures take, nearest the terminal
export const RUNWAYS = [
  ['Runway 6R-24L', [353, -424], [-945, 669], 15],
  ['Runway 6L-24R', [-965, 411], [59, -456], 15],
  ['Runway 10-28', [-214, -529], [807, -466], 15],
];
// ---- taxiways, by their letters
export const TAXIWAYS = [
  ['L', [[359, -417], [402, -369], [333, -300], [239, -223], [51, -77], [-189, 132], [-275, 205], [-472, 342], [-849, 662]]],
  ['G', [[51, -437], [-35, -334], [-121, -257], [-292, -120], [-412, -9], [-618, 163], [-798, 330], [-930, 440]]],
  ['S', [[59, -437], [222, -266], [256, -197], [282, -146]]],
  ['A', [[-52, -352], [128, -137], [248, -9]]],
  ['N', [[-618, 163], [-455, 342], [-472, 454], [-566, 440]]],
  ['P', [[-798, 330], [-690, 505]]],
  ['E', [[-210, -463], [33, -454]]],
  ['V', [[-429, -343], [-314, -232], [-292, -120]]],
  ['V2', [[-215, -523], [-215, -403], [-138, -292]]],
  ['K', [[-266, 116], [33, 145], [273, 145], [393, 163]]],
  ['K1', [[393, 163], [470, 250], [575, 262], [634, 190], [668, 70], [640, 22]]],
  ['H', [[282, 145], [282, 454], [248, 557]]],
  ['Z', [[33, 145], [33, 265], [76, 317], [76, 345], [145, 345], [145, 145]]],
  ['J', [[539, -417], [462, -369], [282, -223], [282, -146], [248, -9], [171, 77], [111, 145]]],
  ['Y', [[539, -417], [702, -417], [813, -352], [807, -466]]],
  ['F', [[-266, 183], [-215, 334]]],
];
// ---- roads: [name, points, half width, kind (2 asphalt, 1 dirt)]
export const ROADS = [
  ['Berea Freeway', [[359, 625], [474, 436], [650, 145], [792, -90], [847, -180], [926, -300], [1010, -440]], 3.6, 2],
  ['Airport Terminal', [[847, -180], [775, -196], [722, -194], [668, -212], [618, -226], [596, -212], [580, -186], [566, -150], [558, -110], [556, -66], [604, 0], [646, 56], [700, 62]], 3.8, 2],
  ['Park Road', [[718, -254], [722, -194], [705, -140], [676, -80], [640, -30], [604, 0]], 2.8, 2],
  ['Hotel Road', [[775, -196], [800, -150], [770, -60], [720, 28], [700, 62]], 2.8, 2],
  ['Jackson Road', [[646, 56], [706, 110], [690, 210], [620, 290], [520, 306], [430, 290]], 2.8, 2],
  ['Cargo Road', [[520, 306], [436, 300], [432, 440], [400, 520], [330, 610], [300, 662]], 2.8, 2],
  ['Postal Road', [[190, 206], [190, 400], [192, 600], [200, 670], [250, 700], [300, 662], [359, 625]], 2.8, 2],
  ['Riverside Drive', [[-340, 462], [-130, 470], [20, 478], [40, 640], [110, 740], [200, 670]], 2.8, 2],
  ['Brookpark Road', [[-1020, -700], [-390, -676], [-245, -636], [52, -642], [232, -742], [360, -740], [690, -646], [1020, -560]], 3.6, 2],
  ['Research Parkway', [[-245, -636], [-350, -560], [-470, -500], [-590, -480], [-690, -500], [-860, -430], [-880, -260], [-800, -140], [-700, -60], [-650, -170], [-600, -290], [-560, -400], [-590, -480]], 2.8, 2],
  ['Perimeter Road', [[-215, 334], [-340, 462], [-500, 560], [-700, 700], [-900, 800]], 2.2, 1],
  ['North Gate Road', [[718, -254], [690, -330], [560, -372], [480, -345], [410, -290], [352, -232], [330, -120], [330, 30], [420, 160]], 2.2, 2],
  ['Tower Road', [[190, 400], [100, 402]], 2.2, 2],
];

// ---- the places: [id, x, z, ry, levelled radius, kept clear of trees]
export const PLACES = [
  [ZONE.AP_ENTRANCE, 760, -190, Math.PI / 2, 24, 40],
  [ZONE.AP_STATION, 578, -127, 0, 15, 15],
  [ZONE.AP_TERMINAL, 520, -150, 0, 64, 90],
  [ZONE.AP_CONC_A, 522, -272, 0, 62, 90],
  [ZONE.AP_CONC_B, 414, -181, 0, 52, 80],
  [ZONE.AP_CONC_C, 420, 10, 0, 78, 90],
  [ZONE.AP_CONC_D, 523, 131, 0, 84, 90],
  [ZONE.AP_GARAGE, 616, -112, 0, 62, 70],
  [ZONE.AP_LOTS, 704, -40, 0, 48, 60],
  [ZONE.AP_HANGARS, 742, -292, 0, 66, 76],
  [ZONE.AP_FIRE, 226, 196, 0, 26, 40],
  [ZONE.AP_TOWER, 60, 402, 0, 34, 50],
  [ZONE.AP_CARGO, 380, 370, 0, 84, 90],
  [ZONE.AP_POSTAL, 236, 440, 0, 46, 56],
  [ZONE.AP_EXPO, -166, 600, 0, 126, 130],
  [ZONE.AP_LAB, -745, -300, 0, 96, 60],
  [ZONE.AP_FLIGHTLAB, -480, -400, 0, 56, 70],
  [ZONE.AP_SOUTH_HANGAR, -236, 420, 0, 50, 60],
  [ZONE.AP_FUEL, 60, 690, 0, 34, 44],
  [ZONE.AP_DEICE, 124, -4, 0, 40, 44],
  [ZONE.AP_CRASH, 78, -272, 0.7, 34, 44],
];

// ---- ground that is paved and is no road: the ramp, the pads, the car parks
export const PAVED = [
  [470, -250, 118, 78], [548, -112, 26, 66], [420, -110, 96, 92], [420, 30, 92, 70], [500, -170, 88, 60], [530, 130, 92, 98],
  [124, -4, 60, 50, 0.87], [700, -300, 92, 58, 0.09], [840, -300, 40, 44], [700, -44, 50, 48, 0.5], [676, -150, 24, 30, 0.4],
  [690, -232, 34, 16], [-480, -380, 70, 46, 0.7], [-205, 400, 34, 62], [-20, 540, 46, 60], [-166, 500, 110, 14], [-318, 600, 44, 110],
  [236, 520, 40, 28], [330, 420, 30, 130], [392, 300, 60, 40], [214, 300, 34, 76], [60, 402, 40, 34],
].map(([x, z, hx, hz, ry = 0]) => ({ x, z, hx, hz, ry }));

// ---- the passenger buildings. A long one is { at: its near end, dir: the way it runs, len, w }
const unit = (x, z) => { const l = Math.hypot(x, z); return [x / l, z / l]; };
export const SOUTH_HALL = { x: 512, z: -128, w: 26, d: 84, h: 7 }; // the headhouse's south wing: ticketing
export const CORE = { x: 486.4, z: -160, w: 24.8, d: 30, h: 6 }; // ...the middle, where the concourses meet
export const NORTH_HALL = { at: [521, -183], dir: unit(0.69, -0.724), len: 72, w: 24, h: 7 }; // ...and its north wing, bent back along the drive
export const CONC_A = { at: [488.8, -177.3], dir: unit(0.309, -0.951), len: 146, w: 15 };
export const CONC_B = { at: [472, -164.8], dir: unit(-0.971, -0.24), len: 108, w: 14 };
export const CONC_C = { at: [506.5, -80.6], dir: unit(-136.5, 145.1), len: 179, w: 15 };
export const POD = { x: 370, z: 64.5, r: 22 }; // the round end of Concourse C
export const CONC_D = { at: [566, 57], dir: unit(-0.503, 0.864), len: 172, w: 16 };
export const OLD_TOWER = { x: 465, z: -187 };
export const START = { x: 760, z: -196 };

// ---- under the ground (underground.js). A mouth faces the way one walks down into it: { x, z, d }
export const RAIL_DIR = unit(0.891, 0.453);
// (a mouth `off` m out from the middle line of a concourse, `s` m along it, on one side or the other, leading away from it)
const beside = (c, s, off, side, zone) => ({ x: c.at[0] + c.dir[0] * s + c.dir[1] * off * side, z: c.at[1] + c.dir[1] * s - c.dir[0] * off * side, d: [c.dir[1] * side, -c.dir[0] * side], zone });
export const MOUTHS = {
  station: { x: 536, z: -148, d: RAIL_DIR, zone: ZONE.AP_STATION }, // the escalators off the baggage hall
  rail: { x: 886, z: -152, d: unit(-0.76, 0.65), zone: ZONE.AP_STATION }, // where the Red Line comes up, over the freeway
  walkC: beside(CONC_C, 82, 17.5, 1, ZONE.AP_CONC_C),
  walkD: beside(CONC_D, 56, 18, -1, ZONE.AP_CONC_D),
  lots: { x: 692, z: -36, d: unit(-0.891, -0.453), zone: ZONE.AP_LOTS }, // the pedestrian tunnel's far end, at the car parks
  drain: { x: 330, z: 252, d: [0, -1], zone: ZONE.AP_CARGO }, // the creek's culvert, behind the cargo road
};
