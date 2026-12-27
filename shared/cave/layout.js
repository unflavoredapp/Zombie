// The cave: where everything in it is. Mammoth Cave, Kentucky, by its real passages and in their real order (Hovey's
// Hand-Book of 1912 and the National Park Service's guide map): Houchins Narrows to the Rotunda; Audubon Avenue and
// Little Bat Avenue to Mammoth Dome; Broadway past the Methodist Church and Booth's Amphitheatre to the Giant's Coffin
// and on to the Star Chamber, Wright's Rotunda and Chief City; behind the Coffin the Wooden Bowl Room, the Bottomless
// Pit, Fat Man's Misery, Great Relief Hall and River Hall; the Dead Sea, the Styx, Lake Lethe, Echo River, Cascade Hall,
// Ole Bull's Concert Hall, Croghan's Hall and the Maelstrom. Distances are pressed together, depths are about half the
// real ones, and no two passages cross in plan (they do in the real cave): the floor is one heightfield, so that all
// that walks, looks and shoots needs to know nothing new.
//
// x east, z south, y up, metres. The rivers' water stands at WATER_LEVEL (-2).
import { ZONE } from '../defs/zones.js';
import { WATER_LEVEL } from '../constants.js';

export const SIZE = 960;
export const HALF = SIZE / 2;
export const N = SIZE / 2 + 1; // the heightfield's points a side (GRID_STEP 2 m)
const BED = -9; // the floor of a flooded passage
const AIR = WATER_LEVEL + 2.2; // its roof where there is air over the water...
const SUMP = WATER_LEVEL - 2.4; // ...and where there is none: it has to be dived
export const LEDGE = 5; // how far a shaft's ledge runs in from its wall

// ---- the rooms: [name, zone, x, z, floor, radius, height, lit by the old tour lights]
export const ROOMS = [
  ['mouth', ZONE.CV_ENTRANCE, 300, -396, 36, 10, 7, 1],
  ['rotunda', ZONE.CV_ROTUNDA, 250, -265, 34, 23, 13, 1],
  ['church', ZONE.CV_CHURCH, 126, -211, 33, 15, 12, 1],
  ['booth', ZONE.CV_BOOTH, 50, -180, 33, 17, 13, 1],
  ['gothic', ZONE.CV_GOTHIC, -95, -345, 38, 15, 5, 0],
  ['coffin', ZONE.CV_COFFIN, -55, -150, 32, 19, 14, 1],
  ['huts', ZONE.CV_COFFIN, -188, -232, 32, 14, 9, 0],
  ['star', ZONE.CV_STAR, -236, -290, 32, 18, 17, 0],
  ['wright', ZONE.CV_WRIGHT, -366, -270, 31, 29, 12, 0],
  ['chief', ZONE.CV_CHIEF, -396, -128, 30, 35, 15, 0],
  ['thule', ZONE.CV_CHIEF, -440, -54, 29, 9, 6, 0],
  ['rafinesque', ZONE.CV_AUDUBON, 425, -95, 32, 17, 9, 1],
  ['dome', ZONE.CV_DOME, 355, 30, 14, 18, 46, 1],
  ['bowl', ZONE.CV_PIT, -40, -78, 27, 9, 4, 0],
  ['saddle', ZONE.CV_PIT, -13, -36, 25, 9, 14, 0],
  ['revel', ZONE.CV_PIT, 58, 42, 22, 10, 6, 1],
  ['relief', ZONE.CV_RELIEF, 135, 145, 11, 18, 6, 1],
  ['river', ZONE.CV_RIVERHALL, 215, 142, 5, 23, 14, 1],
  ['deadsea', ZONE.CV_STYX, 222, 204, BED + 2, 13, 14, 0],
  ['lethe', ZONE.CV_STYX, 68, 286, BED, 19, 12, 0],
  ['bell1', ZONE.CV_ECHO, -166, 262, BED, 8, AIR + 2 - BED, 0],
  ['bell2', ZONE.CV_ECHO, -262, 268, BED, 8, AIR + 2 - BED, 0],
  ['cascade', ZONE.CV_CASCADE, -430, 252, 2, 20, 16, 0],
  ['bull', ZONE.CV_BULL, -330, 38, 3, 18, 12, 0],
  ['croghan', ZONE.CV_BULL, -262, 72, 2, 13, 8, 0],
  ['maelstrom', ZONE.CV_MAELSTROM, -188, 92, 0, 37, 30, 0],
  ['bell3', ZONE.CV_PIT, -96, 60, BED, 6, AIR + 1.5 - BED, 0],
].map(([name, zone, x, z, y, r, h, lit]) => ({ name, zone, x, z, y, r, h, lit: !!lit }));
// ...and the ones only the ropes, the crawls and the southern river lead to
for (const [name, zone, x, z, y, r, h] of [
  ['marion', ZONE.CV_GORIN, 80, -24, 9, 13, 7],
  ['snowball', ZONE.CV_SNOWBALL, -158, -6, 4, 13, 8],
  ['grotto', ZONE.CV_GROTTO, -12, -424, 15, 14, 9],
  ['crystal', ZONE.CV_CRYSTAL, 366, 348, 2, 22, 15],
  ['roaring', ZONE.CV_ROARING, 226, 386, 1, 26, 16],
  ['hades', ZONE.CV_HADES, 30, 376, 1.5, 18, 10],
  ['bell4', ZONE.CV_HADES, -186, 392, BED, 8, AIR + 2 - BED],
  ['bell5', ZONE.CV_HADES, -262, 396, BED, 8, AIR + 2 - BED],
]) ROOMS.push({ name, zone, x, z, y, r, h, lit: false });
export const room = (name) => ROOMS.find((r) => r.name === name);

// ---- the passages: name, zone, and a line of [x, z, floor, half the width, height]
export const WAYS = [
  ['houchins', ZONE.CV_ENTRANCE, [[300, -396, 36, 5, 5], [288, -352, 35, 4.5, 4.6], [264, -304, 34.4, 5, 5], [250, -265, 34, 6, 8]], 1],
  ['audubon', ZONE.CV_AUDUBON, [[250, -265, 34, 9, 9], [330, -236, 34, 9, 8], [402, -180, 33, 9, 8], [425, -95, 32, 9, 8]], 1],
  ['littlebat', ZONE.CV_DOME, [[425, -95, 32, 4, 5], [428, -48, 28, 2.8, 3.4], [398, -4, 21, 2.6, 3.4], [355, 30, 14, 4, 6]], 0],
  ['sparks', ZONE.CV_RIVERHALL, [[355, 30, 14, 5, 7], [332, 76, 12, 4, 5], [276, 112, 8, 4, 5], [215, 142, 5, 6, 8]], 1],
  ['broadway', ZONE.CV_CHURCH, [[250, -265, 34, 10, 11], [190, -238, 34, 10, 10], [126, -211, 33, 11, 11], [50, -180, 33, 11, 11], [0, -164, 32.6, 10, 10], [-55, -150, 32, 11, 11]], 1],
  ['maincave', ZONE.CV_STAR, [[-55, -150, 32, 10, 10], [-120, -164, 32, 10, 9], [-172, -196, 32, 9, 9], [-188, -232, 32, 9, 9], [-236, -290, 32, 9, 10], [-300, -300, 31.5, 10, 9], [-366, -270, 31, 11, 10], [-408, -204, 30.5, 10, 9], [-396, -128, 30, 12, 12]], 0],
  ['ultima', ZONE.CV_CHIEF, [[-396, -128, 30, 7, 6], [-440, -54, 29, 5, 4]], 0],
  ['gothicave', ZONE.CV_GOTHIC, [[50, -180, 33, 5, 6], [32, -236, 36.5, 6, 4], [-18, -292, 38, 7, 4], [-95, -345, 38, 7, 4]], 1],
  ['dante', ZONE.CV_COFFIN, [[-55, -150, 32, 4, 6], [-58, -118, 30, 2.6, 3], [-40, -78, 27, 3, 3.4], [-13, -36, 25, 3.4, 5], [3, -14, 24, 4, 8], [6, -9, 24, 4, 9]], 0],
  ['revellers', ZONE.CV_PIT, [[28, 15, 24, 4, 8], [33, 19, 24, 4, 7], [58, 42, 22, 4, 5]], 1],
  // (Fat Man's Misery: a slot a body's width and a half across, wound on itself)
  ['misery', ZONE.CV_RELIEF, [[58, 42, 22, 3, 4], [72, 62, 20.5, 1.25, 2.9], [92, 66, 19, 1.2, 2.8], [90, 88, 17, 1.2, 2.7], [108, 98, 15, 1.2, 2.8], [112, 118, 13, 1.4, 3], [135, 145, 11, 4, 5]], 0],
  ['bacon', ZONE.CV_RELIEF, [[135, 145, 11, 5, 5], [176, 150, 8, 5, 5], [215, 142, 5, 6, 7]], 1],
  // ---- the rivers. The Styx is waded where it is shallow and swum where it is not
  ['deadway', ZONE.CV_STYX, [[215, 142, 5, 5, 7], [220, 172, 2.5, 5, 7], [222, 192, -4, 7, 10], [222, 204, -7, 8, 12]], 0],
  ['styx', ZONE.CV_STYX, [[222, 204, -7, 6, 9], [196, 232, -5, 5.5, 6.6], [160, 252, -3.1, 6, 5], [124, 264, -6, 5.5, 7.4], [92, 278, -8, 6, 9], [68, 286, BED, 7, 11]], 0],
  ['greatwalk', ZONE.CV_ECHO, [[68, 286, BED, 7, 11], [44, 291, -3, 7, 7], [24, 293, 0.6, 6, 5], [-40, 284, 0.8, 6, 5], [-66, 278, -2.8, 6, 6], [-88, 272, BED + 1, 5.5, 10]], 0],
  ['echo1', ZONE.CV_ECHO, [[-88, 272, BED, 5.5, AIR - BED], [-118, 266, BED, 5.5, AIR - BED]], 0],
  ['sump1', ZONE.CV_ECHO, [[-118, 266, BED, 4.4, SUMP - BED], [-158, 262, BED, 4.4, SUMP - BED]], 0],
  ['echo2', ZONE.CV_ECHO, [[-166, 262, BED, 5, AIR - BED], [-196, 254, BED, 5, AIR - BED], [-212, 254, BED, 5, AIR - BED]], 0],
  ['sump2', ZONE.CV_ECHO, [[-212, 254, BED, 4.2, SUMP - BED], [-254, 266, BED, 4.2, SUMP - BED]], 0],
  ['echo3', ZONE.CV_ECHO, [[-262, 268, BED, 5.5, AIR - BED], [-304, 284, BED, 5.5, AIR - BED], [-318, 286.6, BED, 5, AIR - BED]], 0],
  ['sump3', ZONE.CV_ECHO, [[-318, 286.6, BED, 4.4, SUMP - BED], [-346, 292, BED, 4.4, SUMP - BED], [-364, 290, BED, 4.6, SUMP - BED]], 0],
  ['cascadeway', ZONE.CV_CASCADE, [[-364, 290, BED, 6, AIR + 1 - BED], [-384, 282, -6, 6, 8], [-402, 270, -0.5, 7, 7], [-430, 252, 2, 8, 10]], 0],
  // ---- the deep
  ['silliman', ZONE.CV_CASCADE, [[-430, 252, 2, 6, 7], [-438, 188, 4, 5, 6], [-408, 118, 4, 5, 6], [-372, 72, 3.4, 5, 6], [-330, 38, 3, 6, 8]], 0],
  ['minnehaha', ZONE.CV_BULL, [[-330, 38, 3, 5, 6], [-296, 58, 2.5, 4, 5], [-262, 72, 2, 5, 6]], 0],
  ['lover', ZONE.CV_MAELSTROM, [[-262, 72, 2, 3.4, 4], [-222, 84, 0.6, 5, 8]], 0],
  // (from the Maelstrom's pool to the bottom of the Bottomless Pit: the short way up, and the long dive)
  ['drainmouth', ZONE.CV_MAELSTROM, [[-168, 86, 0, 5, 9], [-150, 80, -2.6, 6, 9], [-138, 76, BED, 6, 12]], 0],
  ['drain1', ZONE.CV_PIT, [[-138, 76, BED, 4, SUMP - BED], [-102, 62, BED, 4, SUMP - BED]], 0],
  ['drain2', ZONE.CV_PIT, [[-90, 58, BED, 4, SUMP - BED], [-46, 38, BED, 4, SUMP - BED], [-14, 21, BED, 4.4, SUMP - BED]], 0],
  // ---- the crawls ('crawl': a roof to go under on hands and knees) and the ways the shafts lead to (WELLS)
  ['corkscrew', ZONE.CV_GORIN, [[126, -211, 33, 3, 4], [134, -186, 32.5, 1.45, 1.6], [152, -160, 31.5, 1.45, 1.6], [163, -128, 30.5, 1.45, 1.6], [172, -92, 30, 3, 5], [174.5, -76, 30, 3.4, 8]], 0, 1],
  ['gorinway', ZONE.CV_GORIN, [[178, -52, 5, 5, 7], [204, -4, 5.5, 4, 6], [236, 50, 6, 4, 5], [276, 112, 8, 4, 5]], 0],
  ['marioncrawl', ZONE.CV_GORIN, [[166, -54, 5, 2.6, 4], [140, -40, 6, 1.45, 1.6], [112, -30, 8, 1.45, 1.6], [92, -26, 9, 3, 4]], 0, 1],
  ['marionway', ZONE.CV_GORIN, [[78, -14, 9, 4, 5], [84, 10, 14, 2, 3.4], [74, 28, 19, 2.4, 3.6], [58, 42, 22, 3.4, 4.4]], 0],
  ['cleaveland', ZONE.CV_NIAGARA, [[-396, -128, 30, 8, 8], [-345, -108, 29.5, 6, 7], [-300, -86, 29, 5, 6], [-262, -68, 28, 5, 6], [-248, -59.5, 28, 4.4, 9]], 0],
  ['niagaraway', ZONE.CV_NIAGARA, [[-236, -42, 3, 5, 7], [-246, -4, 2.6, 5, 6], [-262, 34, 2.2, 4, 5], [-262, 72, 2, 5, 6]], 0],
  ['bowlway', ZONE.CV_SNOWBALL, [[-40, -78, 27, 3, 4], [-64, -74, 26.5, 2.5, 3.4], [-88, -66, 26, 3, 6]], 0],
  ['snowcrawl', ZONE.CV_SNOWBALL, [[-101, -55, 4, 3, 4], [-118, -36, 4, 1.45, 1.6], [-138, -22, 4, 1.45, 1.6], [-154, -10, 4, 3, 4]], 0, 1],
  ['deepcrawl', ZONE.CV_SNOWBALL, [[-164, 3, 3.6, 3, 4], [-176, 26, 2, 1.45, 1.6], [-184, 44, 1, 1.45, 1.6], [-188, 60, 0, 5, 6]], 0, 1],
  ['gothicway', ZONE.CV_GROTTO, [[-95, -352, 38, 4, 4], [-97, -372, 38, 3, 4], [-98, -388, 38, 3, 6]], 0],
  ['grottocrawl', ZONE.CV_GROTTO, [[-90, -403, 16, 3, 4], [-64, -412, 15.5, 1.45, 1.6], [-40, -420, 15, 1.45, 1.6], [-20, -424, 15, 3, 4]], 0, 1],
  ['hawkins', ZONE.CV_CRYSTAL, [[215, 142, 5, 5, 7], [258, 160, 7, 5, 6], [300, 176, 11, 4.5, 6], [336, 194, 14, 4.5, 6], [352.5, 203.5, 14, 4, 8]], 0],
  ['hawkinslake', ZONE.CV_CRYSTAL, [[366, 218, BED, 6, AIR + 3 - BED], [380, 252, BED, 5, AIR - BED]], 0],
  ['sump4', ZONE.CV_CRYSTAL, [[380, 256, BED, 4.4, SUMP - BED], [378, 296, BED, 4.4, SUMP - BED]], 0],
  ['crystalway', ZONE.CV_CRYSTAL, [[378, 300, BED, 5, AIR - BED], [376, 312, -5, 5, 8], [372, 328, 1.5, 6, 8], [366, 348, 2, 6, 10]], 0],
  ['floyd', ZONE.CV_CRYSTAL, [[350, 354, 2, 3, 4], [320, 364, 2.5, 1.45, 1.6], [296, 360, 3, 1.45, 1.6], [272, 372, 2.5, 1.45, 1.6], [246, 382, 1.5, 3, 5]], 0, 1],
  ['roaringriver', ZONE.CV_ROARING, [[204, 384, 1, 6, 7], [160, 384, -3, 5, 6], [120, 380, -4.5, 5, 7], [84, 386, 0.5, 5, 6], [30, 376, 1.5, 5, 6]], 0],
  ['hadescrawl', ZONE.CV_HADES, [[29, 362, 1.5, 3, 5], [26, 340, 1.4, 1.45, 1.6], [24, 318, 1, 1.45, 1.6], [24, 300, 0.8, 3, 5], [24, 293, 0.6, 5, 5]], 0, 1],
  ['violetwater', ZONE.CV_HADES, [[14, 380, 1, 5, 6], [-40, 398, -4, 5, 7], [-80, 404, BED, 5, AIR - BED], [-130, 398, BED, 5, AIR - BED]], 0],
  ['sump5', ZONE.CV_HADES, [[-134, 398, BED, 4.4, SUMP - BED], [-178, 392, BED, 4.4, SUMP - BED]], 0],
  ['sump6', ZONE.CV_HADES, [[-194, 392, BED, 4.2, SUMP - BED], [-254, 396, BED, 4.2, SUMP - BED]], 0],
  ['sump7', ZONE.CV_HADES, [[-270, 396, BED, 4.4, SUMP - BED], [-318, 388, BED, 4.4, SUMP - BED]], 0],
  ['violetway', ZONE.CV_CASCADE, [[-322, 387, BED, 5, AIR - BED], [-346, 380, BED, 5, AIR + 1 - BED], [-376, 364, -5, 5, 8], [-410, 338, -1, 5, 7], [-434, 300, 1.5, 5, 7], [-430, 252, 2, 6, 8]], 0],
].map(([name, zone, pts, lit, crawl]) => ({ name, zone, pts, lit: !!lit, crawl: !!crawl }));

// ---- the shafts: gone down on a rope (shared/ropes.js). A round well with a ledge on the side its way comes in from.
// top: the ledge's floor; floor: the bottom's; dir: the way out from the middle to the ledge (radians: x = cos, z = sin);
// h: how far the roof stands over the ledge. The rope hangs clear of the ledge; ROPE_STAND is where it is got on to
export const WELLS = [
  { name: 'gorin', zone: ZONE.CV_GORIN, x: 176, z: -62, r: 17, floor: 5, top: 30, dir: Math.atan2(-14, -1.5), h: 14 },
  { name: 'niagara', zone: ZONE.CV_NIAGARA, x: -236, z: -52, r: 18, floor: 3, top: 28, dir: Math.atan2(-7.5, -12), h: 13 },
  { name: 'sidesaddle', zone: ZONE.CV_SNOWBALL, x: -97, z: -62, r: 13, floor: 4, top: 26, dir: Math.atan2(-4, 9), h: 9 },
  { name: 'grottowell', zone: ZONE.CV_GROTTO, x: -98, z: -399, r: 14, floor: 16, top: 38, dir: Math.PI / 2, h: 8 },
  { name: 'hawkinswell', zone: ZONE.CV_CRYSTAL, x: 364, z: 212, r: 18, floor: BED, top: 14, dir: Math.atan2(-8.5, -11.5), h: 14 },
].map((w) => {
  const c = Math.cos(w.dir);
  const s = Math.sin(w.dir);
  const at = (r) => ({ x: w.x + c * r, z: w.z + s * r });
  return { ...w, stand: at(w.r - 2.6), hang: at(w.r - LEDGE - 3), foot: at(w.r - LEDGE - 4.6), half: 6.5 / w.r };
});

// ---- the Bottomless Pit: a ledge round its rim, a way cut down round its wall, a pool at the bottom; on the side the
// drain comes in from, neither (GAP: where that is, and how wide, in radians)
export const PIT = { x: 15, z: 5, y: 24, pool: 9.5, ramp: 14.5, r: 20, h: 21, gap: Math.atan2(21 - 5, -14 - 15), half: 0.36 };

// where the run begins, and what shuts it in: the fall of rock in the entrance
export const START = { x: 291, z: -363 };
export const FALL = { x: 302, z: -402, ry: 0.2 };

// where each thing for the blast may lie (escape.js CAVE_PARTS: 0 the drill .. 3 the exploder, 4 the dynamite). The
// first two in the dry cave; the last two only past the water. [supply, room, lx, lz]
export const PART_SPOTS = [
  [0, 'chief', 14, -10], [0, 'chief', -18, 9], [0, 'thule', 0, 3], [0, 'wright', -16, 8], [0, 'wright', 12, -15],
  [1, 'dome', -9, 8], [1, 'relief', 10, 8], [1, 'rafinesque', 8, 7], [1, 'river', -13, 9],
  [2, 'cascade', -10, -9], [2, 'cascade', 6, 13], [2, 'bull', 9, -8], [2, 'bull', -10, 7],
  [3, 'maelstrom', 0, 27], [3, 'maelstrom', -12, 24], [3, 'maelstrom', 13, 25],
  [4, 'star', 10, -9], [4, 'huts', -7, -6], [4, 'gothic', -8, 6], [4, 'gothic', 7, -7], [4, 'saddle', 4, 3], [4, 'relief', -11, -7], [4, 'river', 14, -11], [4, 'croghan', 4, 7], [4, 'bull', 2, 12], [4, 'cascade', -13, 3],
];
// what the escape's hiding places are open to besides: nothing (each spot is one thing's own)
