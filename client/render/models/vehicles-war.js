// The rest of a battlefield's vehicles (shared/vehicles.js VEH.DIRT, ATV, JET), modelled after photographs of the kind: a motocross bike
// (tall seat, long fork, knobbly tyres, number plate), a military utility quad (racks fore and aft, fat tyres, bull bar) and a
// single-engined fighter (bubble canopy, belly intake, cropped wings, one tall fin). No maker's badge or livery on any of them.
// vehicles.js VehicleModel gets warMethods; -Z is ahead, as in all of them.
import * as THREE from 'three';
import { VEH, VSTATE } from '../../../shared/vehicles.js';
import { MeshBuilder, partsToGroup } from '../materials.js';
import { screens } from './cockpit.js';

const PI = Math.PI;
const X = [0, 0, PI / 2]; // a cylinder laid across
const BLACK = [0.035, 0.035, 0.038], RUBBER = [0.03, 0.03, 0.03], STEEL = [0.3, 0.31, 0.32];
const SIDE = [[0.07, 0.16, 0.3], [0.45, 0.2, 0.05]]; // (a stripe of each side's colour)
const DRAB = [[0.085, 0.105, 0.06], [0.19, 0.145, 0.08]];
const char = (burnt, c) => (burnt ? [0.045 + c[0] * 0.05, 0.04 + c[1] * 0.05, 0.037 + c[2] * 0.05] : c);

// a knobbly tyre on a rim, its axle along X. spokes: thin ones (the bike), else a pressed disc
function knobbly(b, r, w, spokes) {
  const hw = w / 2, ri = r * (spokes ? 0.78 : 0.52);
  b.lathe('flat', [[ri, hw * 0.75], [r * 0.9, hw], [r * 0.97, hw * 0.7], [r * 0.97, -hw * 0.7], [r * 0.9, -hw], [ri, -hw * 0.75]], 20, { r: X, c: [0.04, 0.04, 0.042] });
  const n = spokes ? 26 : 18;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * PI * 2;
    for (const s of k % 2 ? [0] : [-1, 1]) b.box('flat', w * 0.34, 0.03, r * 0.1, { p: [s * w * 0.3, Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98], r: [a, 0, 0], c: RUBBER });
  }
  if (spokes) {
    b.torus('steel', ri, 0.013, 5, 20, PI * 2, { r: [0, PI / 2, 0] });
    b.cyl('steel', 0.035, 0.035, w * 1.4, 8, { r: X });
    for (let k = 0; k < 9; k++) b.box('steel', 0.005, ri * 2, 0.005, { r: [(k * PI) / 9, 0, 0] });
  } else {
    b.cyl('flat', r * 0.93, r * 0.93, w * 0.94, 20, { r: X, c: [0.04, 0.04, 0.042] });
    b.cyl('steel', ri, ri, w * 0.98, 16, { r: X, c: STEEL });
    b.cyl('flat', ri * 0.38, ri * 0.38, w * 1.04, 10, { r: X, c: BLACK });
    for (let k = 0; k < 4; k++) b.cyl('chrome', 0.012, 0.012, w * 1.02, 6, { p: [0, Math.cos(k * PI / 2) * ri * 0.6, Math.sin(k * PI / 2) * ri * 0.6], r: X });
  }
}

// ---------------------------------------------------------------- the dirt bike
const DIRT = { wr: 0.35, ax: 0.72, head: [0, 1.0, -0.42], bar: 0.17 };
DIRT.rake = Math.atan2(DIRT.ax + DIRT.head[2], DIRT.head[1] - DIRT.wr);
DIRT.fork = Math.hypot(DIRT.ax + DIRT.head[2], DIRT.head[1] - DIRT.wr);
function buildDirt(side, burnt) {
  const D = DIRT, col = char(burnt, DRAB[side]), white = char(burnt, side ? [0.2, 0.16, 0.1] : [0.09, 0.11, 0.065]), blk = char(burnt, BLACK);
  const b = new MeshBuilder(7100 + side, { ao: false });
  if (!burnt) b.camo = { mat: side ? 'camo_sand' : 'camo', c: col };
  // the frame: twin spars from the headstock down round the engine
  for (const s of [-1, 1]) {
    b.cylBetween('steel', [s * 0.03, 0.98, -0.4], [s * 0.1, 0.62, 0.2], 0.026, 0.026, 7);
    b.cylBetween('steel', [s * 0.1, 0.62, 0.2], [s * 0.09, 0.34, 0.2], 0.026, 0.026, 7);
    b.cylBetween('steel', [s * 0.03, 0.93, -0.4], [s * 0.07, 0.36, -0.22], 0.02, 0.02, 7);
    b.cylBetween('steel', [s * 0.07, 0.35, -0.22], [s * 0.09, 0.33, 0.2], 0.02, 0.02, 7);
    b.cylBetween('steel', [s * 0.09, 0.78, 0.12], [s * 0.05, 0.93, 0.72], 0.014, 0.014, 6); // under the seat
    b.beam('steel', [s * 0.1, 0.42, 0.2], [s * 0.1, D.wr, D.ax], 0.03, 0.06); // the swing arm
    b.cylBetween('steel', [s * 0.1, 0.36, 0.13], [s * 0.24, 0.36, 0.14], 0.013, 0.013, 6); // the pegs
    // the radiators' shrouds, swept back from the fork over the tank
    b.poly('paint', [[s * 0.15, 0.99, -0.5], [s * 0.17, 0.74, -0.44], [s * 0.14, 0.72, -0.1], [s * 0.1, 0.9, 0.12], [s * 0.1, 0.98, -0.1]], s > 0 ? [[0, 2, 1], [0, 3, 2], [0, 4, 3]] : [[0, 1, 2], [0, 2, 3], [0, 3, 4]], { c: col });
    b.box('flat', 0.035, 0.24, 0.12, { p: [s * 0.11, 0.8, -0.36], c: blk });
    // the side plates
    b.poly('paint', [[s * 0.12, 0.88, 0.2], [s * 0.13, 0.62, 0.26], [s * 0.12, 0.7, 0.56], [s * 0.1, 0.9, 0.6]], s > 0 ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]], { c: white });
  }
  // the engine: cases, a finned barrel leant forward, its covers, the header sweeping round to the can
  b.box('steel', 0.2, 0.2, 0.34, { p: [0, 0.42, 0.02] });
  for (const s of [-1, 1]) b.cyl('steel', 0.085, 0.085, 0.05, 14, { p: [s * 0.12, 0.42, s > 0 ? -0.02 : 0.05], r: X, c: STEEL });
  b.group({ p: [0, 0.6, -0.08], r: [-0.22, 0, 0] }, () => {
    b.box('steel', 0.12, 0.26, 0.13, {});
    for (let k = 0; k < 6; k++) b.box('steel', 0.16, 0.008, 0.17, { p: [0, -0.09 + k * 0.036, 0] });
    b.box('flat', 0.13, 0.07, 0.15, { p: [0, 0.15, 0], c: blk });
  });
  b.tube('chrome', [[0.02, 0.62, -0.18], [0.08, 0.5, -0.3], [0.13, 0.42, -0.2], [0.14, 0.52, 0.12], [0.14, 0.66, 0.34]], 0.02, 18, 7);
  b.cylBetween('steel', [0.145, 0.67, 0.34], [0.15, 0.82, 0.78], 0.042, 0.047, 12);
  b.cylBetween('flat', [0.15, 0.82, 0.78], [0.151, 0.84, 0.84], 0.047, 0.03, 12, { c: blk });
  // the chain and its sprocket, the shock's spring
  b.cyl('steel', 0.11, 0.11, 0.008, 18, { p: [-0.11, D.wr, D.ax], r: X });
  for (const y of [0.1, -0.1]) b.cylBetween('flat', [-0.11, 0.42 + y * 0.4, 0.16], [-0.11, D.wr + y, D.ax], 0.008, 0.008, 4, { c: blk });
  for (let k = 0; k < 6; k++) b.torus('paint', 0.042, 0.009, 5, 10, PI * 2, { p: [0, 0.5 + k * 0.036, 0.27 + k * 0.004], r: [PI / 2, 0, 0], c: col });
  // saddle bags over the tail
  for (const s of [-1, 1]) {
    b.box('cloth', 0.13, 0.26, 0.34, { p: [s * 0.22, 0.74, 0.76], r: [0, 0, s * 0.08], c: white });
    b.box('flat', 0.14, 0.03, 0.35, { p: [s * 0.222, 0.8, 0.76], r: [0, 0, s * 0.08], c: blk });
  }
  // the tank, the long flat seat, the tail over the wheel
  b.loft('paint', [{ z: -0.34, w: 0.18, h: 0.16, y: 0.96 }, { z: -0.18, w: 0.24, h: 0.2, y: 0.95 }, { z: 0.02, w: 0.18, h: 0.16, y: 0.9 }], (t) => [Math.sin(t * PI * 2), Math.cos(t * PI * 2)], 12, { c: col });
  b.cyl('flat', 0.035, 0.035, 0.03, 10, { p: [0, 1.06, -0.2], c: blk });
  b.box('flat', 0.15, 0.09, 0.34, { p: [0, 0.94, 0.08], r: [0.06, 0, 0], c: blk });
  b.box('flat', 0.2, 0.09, 0.5, { p: [0, 0.94, 0.46], r: [-0.04, 0, 0], c: blk });
  b.box('paint', 0.17, 0.018, 0.5, { p: [0, 0.94, 0.88], r: [-0.2, 0, 0], c: white });
  b.box('flat', 0.08, 0.04, 0.02, { p: [0, 0.97, 1.12], c: char(burnt, [0.4, 0.03, 0.02]) });
  // ---- the fork's own frame: -Y down it to the axle
  const f = new MeshBuilder(7200 + side, { ao: false });
  for (const s of [-1, 1]) {
    f.cylBetween('steel', [s * 0.1, 0.05, 0], [s * 0.1, -D.fork * 0.55, 0], 0.027, 0.027, 8);
    f.cylBetween('chrome', [s * 0.1, -D.fork * 0.5, 0], [s * 0.1, -D.fork, 0], 0.021, 0.021, 8);
    f.box('paint', 0.03, 0.26, 0.09, { p: [s * 0.115, -D.fork * 0.78, -0.02], c: white }); // the guards
    f.cylBetween('steel', [s * 0.05, 0.1, 0.02], [s * 0.19, D.bar, 0.02], 0.013, 0.013, 7);
    f.cylBetween('steel', [s * 0.19, D.bar, 0.02], [s * 0.3, D.bar + 0.01, 0.06], 0.013, 0.013, 7);
    f.cylBetween('flat', [s * 0.28, D.bar + 0.01, 0.055], [s * 0.41, D.bar + 0.01, 0.1], 0.018, 0.018, 9, { c: blk });
    f.cylBetween('steel', [s * 0.27, D.bar, 0.0], [s * 0.38, D.bar - 0.01, 0.02], 0.005, 0.004, 5);
    f.box('paint', 0.12, 0.07, 0.02, { p: [s * 0.35, D.bar + 0.01, -0.04], r: [0, -s * 0.35, 0], c: col }); // hand guards
  }
  f.box('steel', 0.26, 0.035, 0.07, { p: [0, 0.03, 0] });
  f.box('steel', 0.26, 0.035, 0.07, { p: [0, -0.16, 0] });
  f.cylBetween('flat', [-0.15, D.bar + 0.0, 0.02], [0.15, D.bar + 0.0, 0.02], 0.024, 0.024, 8, { c: col });
  // the number plate, and the high front mudguard
  f.box('paint', 0.2, 0.22, 0.02, { p: [0, 0.02, -0.11], r: [-0.12, 0, 0], c: white });
  f.cyl('flat', 0.06, 0.055, 0.05, 14, { p: [0, 0.03, -0.13], r: [PI / 2 - 0.12, 0, 0], c: blk });
  f.cyl('chrome', 0.048, 0.048, 0.01, 14, { p: [0, 0.033, -0.158], r: [PI / 2 - 0.12, 0, 0] }); // (a lamp in place of a number)
  f.box('paint', 0.16, 0.02, 0.34, { p: [0, -0.19, -0.2], r: [-0.12, 0, 0], c: col });
  f.box('paint', 0.12, 0.018, 0.24, { p: [0, -0.18, 0.1], r: [0.16, 0, 0], c: col });
  const w = new MeshBuilder(7300, { ao: false });
  knobbly(w, D.wr, 0.1, true);
  return { body: b.build(), fork: f.build(), wheel: w.build() };
}

// ---------------------------------------------------------------- the quad
const ATV = { wr: 0.31, ax: 0.64, tr: 0.46, bar: 0.2 };
function buildAtv(side, burnt) {
  const col = char(burnt, DRAB[side]), blk = char(burnt, BLACK), mark = char(burnt, SIDE[side]);
  const b = new MeshBuilder(7400 + side, { ao: false });
  if (!burnt) b.camo = { mat: side ? 'camo_sand' : 'camo', c: col };
  b.box('flat', 0.42, 0.1, 1.3, { p: [0, 0.34, 0], c: blk });
  b.box('steel', 0.34, 0.26, 0.46, { p: [0, 0.48, 0.05] });
  for (let k = 0; k < 5; k++) b.box('steel', 0.38, 0.01, 0.3, { p: [0, 0.4 + k * 0.045, 0.02] });
  // the hood and the tank between the knees, the saddle
  b.loft('paint', [{ z: -0.84, w: 0.42, h: 0.2, y: 0.72 }, { z: -0.62, w: 0.56, h: 0.3, y: 0.76 }, { z: -0.3, w: 0.42, h: 0.3, y: 0.8 }, { z: 0.0, w: 0.3, h: 0.24, y: 0.78 }], (t) => { const a = t * PI * 2, s = Math.sin(a), c = Math.cos(a); return [Math.sign(s) * Math.abs(s) ** 0.6, Math.sign(c) * Math.abs(c) ** 0.6]; }, 16, { c: col });
  b.box('flat', 0.3, 0.12, 0.42, { p: [0, 0.85, 0.2], r: [0.05, 0, 0], c: blk });
  b.box('flat', 0.36, 0.14, 0.4, { p: [0, 0.88, 0.58], c: blk });
  b.box('flat', 0.34, 0.16, 0.08, { p: [0, 1.0, 0.8], r: [0.15, 0, 0], c: blk });
  for (const s of [-1, 1]) {
    // the wings over the wheels, a shelf for the foot between them
    for (const [z, k] of [[-ATV.ax, 1], [ATV.ax, -1]]) {
      b.box('paint', 0.36, 0.035, 0.5, { p: [s * ATV.tr, 0.74, z], c: col });
      b.box('paint', 0.36, 0.035, 0.26, { p: [s * ATV.tr, 0.67, z - k * 0.35], r: [k * -0.62, 0, 0], c: col });
      b.box('paint', 0.36, 0.035, 0.2, { p: [s * ATV.tr, 0.66, z + k * 0.32], r: [k * 0.75, 0, 0], c: col });
      b.box('paint', 0.03, 0.09, 0.5, { p: [s * (ATV.tr + 0.17), 0.7, z], c: col });
      for (const y of [0.32, 0.46]) b.cylBetween('steel', [s * 0.15, y, z * 0.92], [s * (ATV.tr - 0.09), ATV.wr + (y - 0.4) * 0.4, z], 0.018, 0.018, 6, { c: blk });
      for (let q = 0; q < 5; q++) b.torus('paint', 0.04, 0.009, 5, 8, PI * 2, { p: [s * (0.24 + q * 0.004), 0.45 + q * 0.045, z * 0.94], r: [PI / 2, 0, 0], c: mark });
    }
    b.box('flat', 0.3, 0.03, 0.62, { p: [s * 0.38, 0.33, 0.02], c: blk });
    for (let q = 0; q < 5; q++) b.box('steel', 0.24, 0.02, 0.02, { p: [s * 0.38, 0.352, -0.2 + q * 0.1] });
    // lamps, tail lamps, a jerrycan's worth of mud guard
    b.cyl('flat', 0.07, 0.06, 0.06, 14, { p: [s * 0.17, 0.74, -0.85], r: [PI / 2, 0, 0], c: blk });
    b.cyl('chrome', 0.055, 0.055, 0.01, 14, { p: [s * 0.17, 0.74, -0.885], r: [PI / 2, 0, 0] });
    b.box('flat', 0.08, 0.05, 0.02, { p: [s * 0.36, 0.7, 0.9], c: char(burnt, [0.4, 0.03, 0.02]) });
    b.box('paint', 0.012, 0.07, 0.3, { p: [s * (ATV.tr + 0.19), 0.7, ATV.ax], c: mark });
  }
  // the racks fore and aft, a pack strapped on the back one, the bull bar, the winch
  for (const [z0, z1] of [[-1.02, -0.48], [0.62, 1.1]]) {
    for (const x of [-0.36, -0.12, 0.12, 0.36]) b.cylBetween('steel', [x, 0.93, z0], [x, 0.93, z1], 0.011, 0.011, 6, { c: blk });
    for (const z of [z0, (z0 + z1) / 2, z1]) b.cylBetween('steel', [-0.42, 0.93, z], [0.42, 0.93, z], 0.013, 0.013, 6, { c: blk });
    for (const x of [-0.3, 0.3]) b.cylBetween('steel', [x, 0.72, (z0 + z1) / 2], [x, 0.93, (z0 + z1) / 2], 0.013, 0.013, 6, { c: blk });
  }
  b.box('cloth', 0.56, 0.2, 0.34, { p: [0, 1.05, 0.96], c: char(burnt, [0.24, 0.24, 0.16]) });
  for (const x of [-0.17, 0.17]) b.box('flat', 0.04, 0.215, 0.355, { p: [x, 1.05, 0.96], c: blk });
  for (const s of [-1, 1]) {
    b.cylBetween('steel', [s * 0.22, 0.36, -0.72], [s * 0.26, 0.42, -1.02], 0.02, 0.02, 7, { c: blk });
    b.cylBetween('steel', [s * 0.26, 0.42, -1.02], [s * 0.22, 0.8, -1.0], 0.02, 0.02, 7, { c: blk });
  }
  for (const y of [0.42, 0.6, 0.8]) b.cylBetween('steel', [-0.25, y, -1.02], [0.25, y, -1.02], 0.02, 0.02, 7, { c: blk });
  b.cyl('steel', 0.055, 0.055, 0.22, 10, { p: [0, 0.42, -0.9], r: X });
  b.cylBetween('steel', [0.17, 0.5, 0.5], [0.19, 0.52, 0.95], 0.05, 0.05, 10);
  // ---- the bars on their column
  const f = new MeshBuilder(7500, { ao: false });
  f.cylBetween('steel', [0, -0.2, 0], [0, 0.12, 0], 0.022, 0.022, 7, { c: blk });
  for (const s of [-1, 1]) {
    f.cylBetween('steel', [s * 0.03, 0.12, 0], [s * 0.18, ATV.bar, 0.02], 0.013, 0.013, 7, { c: blk });
    f.cylBetween('steel', [s * 0.18, ATV.bar, 0.02], [s * 0.28, ATV.bar, 0.08], 0.013, 0.013, 7, { c: blk });
    f.cylBetween('flat', [s * 0.27, ATV.bar, 0.075], [s * 0.4, ATV.bar, 0.14], 0.019, 0.019, 9, { c: blk });
    f.cylBetween('steel', [s * 0.26, ATV.bar, 0.02], [s * 0.37, ATV.bar - 0.01, 0.06], 0.005, 0.004, 5);
  }
  f.box('flat', 0.2, 0.05, 0.13, { p: [0, 0.16, -0.02], r: [0.5, 0, 0], c: blk });
  f.box('flat', 0.13, 0.006, 0.07, { p: [0, 0.187, -0.008], r: [0.5, 0, 0], c: char(burnt, [0.24, 0.36, 0.3]) });
  const w = new MeshBuilder(7600, { ao: false });
  knobbly(w, ATV.wr, 0.25, false);
  return { body: b.build(), fork: f.build(), wheel: w.build() };
}

// ---------------------------------------------------------------- the fighter
// 11.6 m long, 7.6 m across. y: of its middle line over the ground it stands on
const MID = 1.55;
function buildJet(side, burnt) {
  const top = char(burnt, [0.3, 0.33, 0.36]), low = char(burnt, [0.44, 0.47, 0.49]), dark = char(burnt, [0.12, 0.13, 0.14]), mark = char(burnt, SIDE[side]);
  const b = new MeshBuilder(7700 + side, { ao: false });
  if (!burnt) b.camo = { mat: side ? 'camo_sand' : 'camo_grey', c: top };
  const oval = (t) => [Math.sin(t * PI * 2), Math.cos(t * PI * 2)];
  // the body: a needle of a nose, deepest under the canopy, round at the nozzle
  b.loft('paint', [
    { z: -5.9, w: 0.02, h: 0.02, y: MID - 0.06 }, { z: -5.4, w: 0.3, h: 0.28, y: MID - 0.04 }, { z: -4.7, w: 0.58, h: 0.56, y: MID }, { z: -3.8, w: 0.82, h: 0.82, y: MID + 0.05 },
    { z: -2.4, w: 0.98, h: 0.98, y: MID + 0.12 }, { z: -0.8, w: 1.2, h: 1.02, y: MID + 0.14 }, { z: 1.2, w: 1.3, h: 1.0, y: MID + 0.1 }, { z: 3.2, w: 1.1, h: 0.98, y: MID + 0.06 }, { z: 4.7, w: 0.9, h: 0.9, y: MID + 0.04 },
  ], oval, 20, { c: top });
  b.cylBetween('steel', [0, MID - 0.06, -5.85], [0, MID - 0.06, -6.5], 0.014, 0.006, 6);
  b.loft('paint', [{ z: -5.42, w: 0.31, h: 0.29, y: MID - 0.04 }, { z: -4.75, w: 0.59, h: 0.57, y: MID }], oval, 20, { c: dark });
  // the intake under it, and the belly behind
  b.loft('paint', [{ z: -2.7, w: 0.98, h: 0.42, y: MID - 0.55 }, { z: -1.4, w: 1.04, h: 0.62, y: MID - 0.46 }, { z: 1.5, w: 1.0, h: 0.6, y: MID - 0.38 }, { z: 3.4, w: 0.7, h: 0.3, y: MID - 0.26 }], (t) => { const a = t * PI * 2, s = Math.sin(a), c = Math.cos(a); return [Math.sign(s) * Math.abs(s) ** 0.7, Math.sign(c) * Math.abs(c) ** 0.7]; }, 18, { c: low });
  b.cyl('flat', 0.45, 0.45, 0.02, 18, { p: [0, MID - 0.55, -2.71], r: [PI / 2, 0, 0], s: [1, 1, 0.42], c: char(burnt, [0.01, 0.01, 0.012]) });
  // a flat surface of two faces and an edge: pts [x, z] round, thick in the middle
  const slab = (pts, y, thick, c, dy = 0) => {
    const x0 = pts[0][0];
    const v = [...pts.map(([x, z]) => [x, y + dy * (x - x0) + thick * (Math.abs(x) < 1.4 ? 1 : 0.35), z]), ...pts.map(([x, z]) => [x, y + dy * (x - x0) - thick * (Math.abs(x) < 1.4 ? 1 : 0.35), z])];
    const n = pts.length, f = [], cw = pts[1][0] * 0 + Math.sign((pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[0][0]));
    for (let k = 1; k + 1 < n; k++) f.push(cw < 0 ? [0, k, k + 1] : [0, k + 1, k], cw < 0 ? [n, n + k + 1, n + k] : [n, n + k, n + k + 1]);
    for (let k = 0; k < n; k++) {
      const q = (k + 1) % n;
      f.push(...(cw < 0 ? [[k, n + k, n + q], [k, n + q, q]] : [[k, n + q, n + k], [k, q, n + q]]));
    }
    b.poly('paint', v, f, { c });
  };
  for (const s of [-1, 1]) {
    slab([[s * 0.5, -0.9], [s * 3.6, 1.5], [s * 3.6, 2.35], [s * 0.5, 2.5]], MID + 0.1, 0.075, top); // the wing
    slab([[s * 0.42, -3.1], [s * 0.72, -1.2], [s * 0.62, -0.4], [s * 0.42, -0.4]], MID + 0.16, 0.04, top); // the strake ahead of it
    slab([[s * 0.42, 3.4], [s * 1.95, 4.5], [s * 1.95, 5.05], [s * 0.42, 4.95]], MID + 0.02, 0.05, top, -0.06); // the tailplane
    b.box('flat', 1.1, 0.03, 0.36, { p: [s * 2.6, MID + 0.105, 2.24], c: dark }); // the flap's line
    b.box('paint', 0.34, 0.012, 0.9, { p: [s * 2.95, MID + 0.15, 1.62], c: mark });
    // a missile on the wing's end, a pod and a rail under it
    b.cyl('paint', 0.065, 0.065, 2.3, 10, { p: [s * 3.68, MID + 0.1, 1.7], r: [PI / 2, 0, 0], c: char(burnt, [0.62, 0.63, 0.62]) });
    b.cyl('flat', 0.0, 0.065, 0.22, 10, { p: [s * 3.68, MID + 0.1, 0.44], r: [-PI / 2, 0, 0], c: dark });
    for (const a of [0.785, 2.356]) b.box('flat', 0.4, 0.012, 0.2, { p: [s * 3.68, MID + 0.1, 2.7], r: [0, 0, a], c: dark });
    b.box('paint', 0.07, 0.28, 0.9, { p: [s * 1.9, MID - 0.08, 1.2], c: low });
    b.cyl('paint', 0.19, 0.19, 1.6, 14, { p: [s * 1.9, MID - 0.36, 1.1], r: [PI / 2, 0, 0], c: low });
    b.cyl('flat', 0.14, 0.19, 0.12, 14, { p: [s * 1.9, MID - 0.36, 0.25], r: [-PI / 2, 0, 0], c: dark });
    b.box('paint', 0.05, 0.42, 0.75, { p: [s * 0.36, MID - 0.55, 3.75], r: [0, 0, s * 0.28], c: low }); // the fins under the tail
  }
  // the fin: tall, swept, its tip in the side's colour
  const fin = (z0, z1, z2, z3, y0, y1, t0, t1, c) => {
    const v = [[t0, y0, z0], [t0, y0, z3], [t1, y1, z2], [t1, y1, z1], [-t0, y0, z0], [-t0, y0, z3], [-t1, y1, z2], [-t1, y1, z1]];
    b.poly('paint', v, [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5], [3, 7, 6], [3, 6, 2]], { c });
  };
  fin(2.4, 4.0, 4.95, 4.75, MID + 0.45, MID + 2.05, 0.07, 0.035, top);
  fin(4.0, 4.32, 5.0, 4.95, MID + 2.05, MID + 2.4, 0.035, 0.025, mark);
  b.box('paint', 0.3, 0.28, 1.6, { p: [0, MID + 0.5, 3.5], c: top });
  // the nozzle: petals round a black throat
  b.cylBetween('steel', [0, MID + 0.04, 4.6], [0, MID + 0.04, 5.35], 0.45, 0.36, 20, { c: dark });
  b.cylBetween('flat', [0, MID + 0.04, 5.3], [0, MID + 0.04, 5.37], 0.31, 0.31, 18, { c: char(burnt, [0.012, 0.012, 0.014]) });
  for (let k = 0; k < 12; k++) b.box('flat', 0.02, 0.02, 0.72, { p: [Math.cos(k * 0.5236) * 0.415, MID + 0.04 + Math.sin(k * 0.5236) * 0.415, 4.98], c: char(burnt, [0.2, 0.18, 0.16]) });
  // the tub, the seat, the coaming (the canopy over it is of glass: made live)
  b.box('flat', 0.5, 0.05, 1.5, { p: [0, MID + 0.3, -3.2], c: dark });
  b.box('flat', 0.42, 0.85, 0.1, { p: [0, MID + 0.68, -2.62], r: [0.3, 0, 0], c: char(burnt, [0.09, 0.09, 0.08]) });
  b.box('flat', 0.5, 0.2, 0.36, { p: [0, MID + 0.5, -3.95], c: dark });
  // the gear: a nose leg, two under the body
  const leg = (x, z, r) => {
    b.cylBetween('steel', [x * 0.6, MID - 0.5, z], [x, r + 0.02, z], 0.04, 0.035, 8);
    b.cyl('flat', r, r, 0.15, 16, { p: [x, r, z], r: X, c: RUBBER });
    b.cyl('steel', r * 0.5, r * 0.5, 0.16, 12, { p: [x, r, z], r: X });
  };
  leg(0, -2.5, 0.23);
  for (const s of [-1, 1]) leg(s * 0.95, 1.0, 0.31);
  return { body: b.build() };
}

// ---------------------------------------------------------------- the gunship
// An attack helicopter after the famous one: narrow, two glazed steps one behind the other, a gun under its chin and a turret of eyes on
// its nose, engines out on its shoulders, stub wings with missiles and pods, a tail wheel. side: whose
function buildGunship(side, burnt) {
  const col = char(burnt, side ? [0.17, 0.135, 0.08] : [0.07, 0.085, 0.058]), dark = char(burnt, [0.035, 0.038, 0.04]), mark = char(burnt, SIDE[side]);
  const b = new MeshBuilder(7900 + side, { ao: false });
  if (!burnt) b.camo = { mat: side ? 'camo_sand' : 'camo', c: col };
  const box8 = (t) => { const a = t * PI * 2, s = Math.sin(a), c = Math.cos(a); return [Math.sign(s) * Math.abs(s) ** 0.5, Math.sign(c) * Math.abs(c) ** 0.5]; };
  // the body: under the cockpits, then up behind them and back to the boom
  b.loft('paint', [{ z: -3.0, w: 0.5, h: 0.5, y: 0.86 }, { z: -2.6, w: 0.86, h: 0.66, y: 0.88 }, { z: -1.2, w: 1.0, h: 0.82, y: 0.86 }, { z: 0.3, w: 1.08, h: 1.0, y: 0.96 }], box8, 20, { c: col });
  b.loft('paint', [{ z: 0.28, w: 1.06, h: 1.7, y: 1.32 }, { z: 1.4, w: 1.1, h: 1.6, y: 1.34 }, { z: 2.3, w: 0.8, h: 1.0, y: 1.5 }, { z: 3.2, w: 0.46, h: 0.56, y: 1.6 }, { z: 5.2, w: 0.28, h: 0.36, y: 1.66 }], box8, 20, { c: col });
  for (const s of [-1, 1]) {
    b.loft('paint', [{ z: -2.2, x: s * 0.58, w: 0.22, h: 0.3, y: 0.72 }, { z: -1.0, x: s * 0.62, w: 0.36, h: 0.5, y: 0.7 }, { z: 0.6, x: s * 0.6, w: 0.34, h: 0.46, y: 0.68 }], box8, 14, { c: col }); // the bays along its cheeks
    // an engine out on each shoulder, its three-barrelled exhaust turned up and out
    b.loft('paint', [{ z: 0.1, x: s * 0.86, w: 0.44, h: 0.42, y: 1.98 }, { z: 0.5, x: s * 0.9, w: 0.62, h: 0.62, y: 1.98 }, { z: 1.7, x: s * 0.86, w: 0.56, h: 0.58, y: 1.96 }], box8, 16, { c: col });
    b.cyl('flat', 0.16, 0.16, 0.03, 14, { p: [s * 0.86, 1.98, 0.09], r: [PI / 2, 0, 0], c: char(burnt, [0.01, 0.01, 0.012]) });
    for (let k = 0; k < 3; k++) b.cylBetween('steel', [s * 0.86, 1.98, 1.66 + k * 0.02], [s * (1.04 + k * 0.04), 2.02 + k * 0.1, 2.12 - k * 0.1], 0.09, 0.1, 10, { c: dark });
    // the wing, a pod and a rack of four on it
    b.box('paint', 1.25, 0.1, 0.62, { p: [s * 1.1, 1.18, 0.82], r: [0, 0, -s * 0.05], c: col });
    b.cyl('paint', 0.2, 0.2, 1.25, 16, { p: [s * 1.08, 0.86, 0.72], r: [PI / 2, 0, 0], c: col });
    for (let k = 0; k < 7; k++) b.cyl('flat', 0.035, 0.035, 0.02, 8, { p: [s * 1.08 + (k ? Math.cos(k * 1.047) * 0.11 : 0), 0.86 + (k ? Math.sin(k * 1.047) * 0.11 : 0), 0.085], r: [PI / 2, 0, 0], c: char(burnt, [0.3, 0.06, 0.03]) });
    b.box('steel', 0.07, 0.34, 0.5, { p: [s * 1.56, 1.0, 0.78], c: dark });
    for (const [x, y] of [[-0.12, 0.98], [0.12, 0.98], [-0.12, 0.74], [0.12, 0.74]]) {
      b.cyl('paint', 0.075, 0.075, 1.15, 10, { p: [s * 1.56 + x, y, 0.74], r: [PI / 2, 0, 0], c: char(burnt, [0.12, 0.13, 0.1]) });
      b.sphere('flat', 0.073, 10, 6, { p: [s * 1.56 + x, y, 0.165], c: char(burnt, [0.02, 0.05, 0.06]) });
    }
    b.box('paint', 0.012, 0.16, 0.5, { p: [s * 0.565, 1.6, 0.95], c: mark });
    // the main wheels, forward, on trailing legs
    b.cylBetween('steel', [s * 0.5, 0.62, -0.95], [s * 0.86, 0.3, -0.6], 0.055, 0.05, 8, { c: dark });
    b.cyl('flat', 0.29, 0.29, 0.2, 18, { p: [s * 0.95, 0.29, -0.56], r: X, c: RUBBER });
    b.cyl('steel', 0.13, 0.13, 0.21, 12, { p: [s * 0.95, 0.29, -0.56], r: X });
    // the canopy's frame: flat panes in two steps
    const rail = [[0.4, 1.2, -2.5], [0.42, 1.72, -1.95], [0.42, 1.74, -1.1], [0.44, 2.14, -0.62], [0.44, 2.16, 0.24]];
    for (let k = 0; k + 1 < rail.length; k++) b.cylBetween('paint', [s * rail[k][0], rail[k][1], rail[k][2]], [s * rail[k + 1][0], rail[k + 1][1], rail[k + 1][2]], 0.026, 0.026, 6, { c: col });
    for (const [z, y] of [[-1.1, 1.74], [0.24, 2.16], [-1.95, 1.72]]) b.cylBetween('paint', [s * 0.42, y, z], [s * 0.48, 1.22, z], 0.026, 0.026, 6, { c: col });
    b.cylBetween('paint', [s * 0.4, 1.2, -2.5], [s * 0.49, 1.24, 0.24], 0.03, 0.03, 6, { c: col });
  }
  for (const [y, z] of [[1.2, -2.5], [1.72, -1.95], [1.74, -1.1], [2.14, -0.62], [2.16, 0.24]]) b.cylBetween('paint', [-0.43, y, z], [0.43, y, z], 0.026, 0.026, 6, { c: col });
  // the turret of eyes on the nose, the gun under the chin
  b.cyl('paint', 0.2, 0.2, 0.56, 16, { p: [0, 0.98, -3.1], r: X, c: dark });
  for (const s of [-1, 1]) b.cyl('chrome', 0.075, 0.075, 0.02, 14, { p: [s * 0.15, 1.0, -3.3], r: [PI / 2, 0, 0], c: char(burnt, [0.1, 0.16, 0.2]) });
  b.cyl('paint', 0.11, 0.13, 0.22, 14, { p: [0, 1.24, -2.98], c: dark });
  b.cyl('steel', 0.17, 0.2, 0.16, 14, { p: [0, 0.48, -2.0], c: dark });
  b.box('steel', 0.2, 0.16, 0.6, { p: [0, 0.36, -2.05], c: dark });
  b.cylBetween('steel', [0, 0.36, -2.3], [0, 0.34, -3.6], 0.035, 0.03, 10, { c: dark });
  b.cylBetween('steel', [0, 0.34, -3.5], [0, 0.34, -3.72], 0.048, 0.048, 10, { c: dark });
  // the doghouse and the mast, with the round radome over it
  b.loft('paint', [{ z: -0.05, w: 0.5, h: 0.4, y: 2.22 }, { z: 0.5, w: 0.74, h: 0.62, y: 2.3 }, { z: 1.5, w: 0.5, h: 0.4, y: 2.2 }, { z: 2.3, w: 0.2, h: 0.2, y: 2.0 }], box8, 16, { c: col });
  b.cylBetween('steel', [0, 2.5, 0.2], [0, 3.35, 0.2], 0.085, 0.07, 10, { c: dark });
  b.lathe('paint', [[0.01, 0.17], [0.26, 0.14], [0.42, 0.02], [0.4, -0.1], [0.14, -0.17], [0.01, -0.17]], 18, { p: [0, 3.5, 0.2], c: col });
  // the tail: the fin swept back, the slab at its foot, the wheel
  b.box('paint', 0.12, 1.5, 0.56, { p: [0, 2.3, 5.4], r: [0.5, 0, 0], c: col });
  b.box('paint', 0.125, 0.22, 0.56, { p: [0, 2.92, 5.74], r: [0.5, 0, 0], c: mark });
  b.box('paint', 2.4, 0.06, 0.44, { p: [0, 1.52, 5.35], c: col });
  b.cylBetween('steel', [0, 1.5, 4.9], [0, 0.72, 5.3], 0.04, 0.035, 8, { c: dark });
  b.cyl('flat', 0.17, 0.17, 0.12, 14, { p: [0, 0.6, 5.34], r: X, c: RUBBER });
  // ---- inside: a tub and a seat each, the panels, the sticks
  for (const [y, z] of [[1.42, -0.12], [1.02, -1.62]]) {
    b.box('flat', 0.72, 0.05, 1.2, { p: [0, y - 0.34, z - 0.3], c: dark });
    b.box('cloth', 0.44, 0.12, 0.44, { p: [0, y - 0.16, z + 0.02], c: char(burnt, [0.1, 0.11, 0.08]) });
    b.box('cloth', 0.42, 0.72, 0.09, { p: [0, y + 0.24, z + 0.3], r: [0.14, 0, 0], c: char(burnt, [0.1, 0.11, 0.08]) });
    for (const s of [-1, 1]) {
      b.box('flat', 0.13, 0.16, 0.8, { p: [s * 0.36, y - 0.1, z - 0.2], c: dark });
      for (let k = 0; k < 10; k++) b.box('flat', 0.022, 0.014, 0.03, { p: [s * 0.36 + (k % 2 ? 0.03 : -0.03), y - 0.014, z - 0.5 + ((k / 2) | 0) * 0.11], c: k % 5 ? [0.45, 0.45, 0.42] : [0.55, 0.12, 0.05] });
    }
    b.box('flat', 0.74, 0.32, 0.08, { p: [0, y + 0.16, z - 0.74], r: [-0.22, 0, 0], c: dark });
    b.box('flat', 0.78, 0.04, 0.26, { p: [0, y + 0.33, z - 0.82], c: dark });
    b.cylBetween('steel', [0, y - 0.3, z - 0.42], [0, y + 0.02, z - 0.36], 0.013, 0.013, 6);
    b.cylBetween('flat', [0, y + 0.02, z - 0.36], [0, y + 0.16, z - 0.34], 0.02, 0.018, 8, { c: BLACK });
  }
  // (between the two, a bulkhead of glass and frame)
  b.box('paint', 0.8, 0.4, 0.05, { p: [0, 1.2, -1.02], c: dark });
  const r = new MeshBuilder(7950, { ao: false });
  r.cyl('steel', 0.15, 0.17, 0.14, 12, {});
  for (let q = 0; q < 4; q++) r.group({ r: [0, (q * PI) / 2 + (q % 2 ? 0.08 : -0.08), 0] }, () => {
    r.box('steel', 0.13, 0.05, 0.6, { p: [0, 0.02, 0.35], c: dark });
    r.box('flat', 0.27, 0.03, 3.7, { p: [0, 0.02, 2.45], r: [0, 0, 0.06], c: [0.05, 0.05, 0.055] });
    r.box('flat', 0.2, 0.03, 0.34, { p: [0.07, 0.02, 4.42], r: [0, 0.35, 0.06], c: [0.05, 0.05, 0.055] });
  });
  const t = new MeshBuilder(7960, { ao: false });
  t.cyl('steel', 0.06, 0.06, 0.14, 8, { r: X });
  for (const a of [0.45, 1.05]) for (const s of [0, PI]) t.group({ r: [a + s, 0, 0] }, () => t.box('flat', 0.02, 0.62, 0.11, { p: [0.05, 0.36, 0], c: [0.05, 0.05, 0.055] }));
  return { body: b.build(), rotor: r.build(), tail: t.build() };
}

// ---------------------------------------------------------------- the army's car
// A wide, low 4x4 after the one every army game has: flat bonnet, upright split screen, half doors, a sloped back, fat tyres. It drives as the
// car does and seats four (shared/vehicles.js VEH.CAR)
const TRUCK = { wr: 0.44, tr: 0.83, zf: -1.42, zb: 1.36 };
function buildTruck(side, burnt) {
  const col = char(burnt, DRAB[side]), dark = char(burnt, [0.04, 0.042, 0.04]), mark = char(burnt, SIDE[side]);
  const b = new MeshBuilder(8100 + side, { ao: false });
  if (!burnt) b.camo = { mat: side ? 'camo_sand' : 'camo', c: col };
  b.box('flat', 1.5, 0.16, 4.1, { p: [0, 0.42, 0], c: dark });
  b.box('paint', 1.86, 0.1, 2.0, { p: [0, 0.34 + 0.16, 0.12], c: col });
  // the bonnet, its grille of upright slots, the lamps behind their guards, the bumper and the winch
  b.box('paint', 1.42, 0.42, 1.36, { p: [0, 0.79, -1.56], c: col });
  b.box('paint', 1.36, 0.05, 1.28, { p: [0, 1.02, -1.5], r: [0.04, 0, 0], c: col });
  b.box('flat', 0.7, 0.012, 0.5, { p: [0, 1.055, -1.42], r: [0.04, 0, 0], c: dark });
  for (let k = 0; k < 7; k++) b.box('flat', 0.055, 0.28, 0.03, { p: [-0.33 + k * 0.11, 0.8, -2.245], c: char(burnt, [0.008, 0.008, 0.008]) });
  for (const s of [-1, 1]) {
    b.cyl('chrome', 0.1, 0.1, 0.03, 16, { p: [s * 0.56, 0.84, -2.25], r: [PI / 2, 0, 0] });
    for (const y of [-0.05, 0.05]) b.box('steel', 0.24, 0.014, 0.02, { p: [s * 0.56, 0.84 + y, -2.28], c: dark });
    b.box('flat', 0.1, 0.06, 0.03, { p: [s * 0.56, 0.68, -2.25], c: char(burnt, [0.6, 0.25, 0.03]) });
    // the wings, flat and square over the wheels
    b.box('paint', 0.5, 0.05, 1.18, { p: [s * 0.83, 1.0, TRUCK.zf], c: col });
    b.box('paint', 0.05, 0.16, 1.18, { p: [s * 1.055, 0.94, TRUCK.zf], c: col });
    b.box('paint', 0.42, 0.2, 0.05, { p: [s * 0.86, 0.9, -2.0], c: col });
    b.box('paint', 0.42, 0.05, 1.16, { p: [s * 0.85, 1.0, TRUCK.zb], c: col });
    b.box('paint', 0.05, 0.16, 1.16, { p: [s * 1.055, 0.94, TRUCK.zb], c: col });
    // half doors, the posts, the side's stripe and its number
    for (const [z, l] of [[-0.44, 0.84], [0.42, 0.8]]) {
      b.box('paint', 0.07, 0.48, l, { p: [s * 0.98, 0.74, z], c: col });
      b.box('steel', 0.03, 0.03, 0.13, { p: [s * 1.025, 0.88, z + 0.3], c: dark });
      for (const q of [-1, 1]) b.box('paint', 0.02, 0.03, l * 0.75, { p: [s * 1.02, 0.74 + q * 0.12, z], c: col });
    }
    b.box('paint', 0.014, 0.1, 0.42, { p: [s * 1.02, 0.6, 0.42], c: mark });
    for (const [z, h] of [[-0.9, 0.62], [0.0, 0.66], [0.86, 0.66]]) b.box('paint', 0.07, h, 0.08, { p: [s * 0.93, 0.98 + h / 2, z], r: [z < -0.5 ? -0.12 : 0, 0, s * 0.04], c: col });
    b.box('steel', 0.03, 0.2, 0.14, { p: [s * 1.08, 1.18, -0.82], c: dark }); // mirrors
    // jerrycans on the back corners, tow hooks
    b.box('paint', 0.18, 0.44, 0.32, { p: [s * 0.72, 0.98, 2.2], c: char(burnt, [0.07, 0.085, 0.05]) });
    b.box('flat', 0.06, 0.05, 0.12, { p: [s * 0.72, 1.22, 2.2], c: dark });
    b.torus('steel', 0.05, 0.016, 6, 10, PI * 2, { p: [s * 0.4, 0.45, -2.36], c: dark });
    b.box('flat', 0.12, 0.09, 0.03, { p: [s * 0.9, 0.78, 2.06], c: char(burnt, [0.4, 0.03, 0.02]) });
  }
  b.box('flat', 1.9, 0.16, 0.12, { p: [0, 0.5, -2.32], c: dark });
  b.cyl('steel', 0.08, 0.08, 0.36, 12, { p: [0, 0.52, -2.4], r: X, c: STEEL });
  for (const x of [-0.42, 0.42]) b.cylBetween('steel', [x, 0.5, -2.36], [x, 0.98, -2.34], 0.025, 0.025, 7, { c: dark });
  b.cylBetween('steel', [-0.42, 0.98, -2.34], [0.42, 0.98, -2.34], 0.025, 0.025, 7, { c: dark });
  // the screen's frame, the roof, a hatch ring on it, whips of aerials
  b.box('paint', 1.84, 0.07, 0.07, { p: [0, 1.04, -0.93], c: col });
  b.box('paint', 0.05, 0.6, 0.05, { p: [0, 1.32, -0.9], r: [-0.12, 0, 0], c: col });
  b.box('paint', 1.84, 0.07, 1.86, { p: [0, 1.66, 0.02], c: col });
  b.torus('steel', 0.4, 0.035, 6, 22, PI * 2, { p: [0, 1.71, 0.2], r: [PI / 2, 0, 0], c: dark });
  b.cyl('paint', 0.37, 0.37, 0.03, 20, { p: [0, 1.71, 0.2], c: col });
  for (const x of [-0.86, 0.86]) b.cylBetween('steel', [x, 1.0, 2.0], [x * 1.04, 3.0, 2.16], 0.012, 0.005, 5, { c: dark });
  b.cylBetween('paint', [0.86, 0.98, -0.98], [0.86, 1.82, -0.92], 0.045, 0.045, 10, { c: col }); // the snorkel
  b.box('paint', 0.12, 0.12, 0.16, { p: [0.86, 1.88, -0.94], c: col });
  // the back: down from the roof to the tailgate, the spare on it, packs lashed over
  b.poly('paint', [[-0.92, 1.66, 0.92], [0.92, 1.66, 0.92], [0.92, 1.04, 2.02], [-0.92, 1.04, 2.02]], [[0, 2, 1], [0, 3, 2], [0, 1, 2], [0, 2, 3]], { c: col });
  for (const s of [-1, 1]) b.poly('paint', [[s * 0.92, 1.66, 0.92], [s * 0.92, 1.0, 0.92], [s * 0.92, 1.0, 2.02], [s * 0.92, 1.04, 2.02]], [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]], { c: col });
  b.box('paint', 1.4, 0.56, 0.08, { p: [0, 0.76, 2.04], c: col });
  b.cyl('flat', 0.36, 0.36, 0.2, 20, { p: [-0.2, 0.84, 2.18], r: [PI / 2, 0, 0], c: RUBBER });
  b.cyl('steel', 0.18, 0.18, 0.21, 14, { p: [-0.2, 0.84, 2.18], r: [PI / 2, 0, 0], c: STEEL });
  for (const [x, w] of [[-0.45, 0.7], [0.36, 0.8]]) {
    b.cyl('cloth', 0.15, 0.15, w, 12, { p: [x, 1.52, 1.45], r: X, c: char(burnt, [0.16, 0.16, 0.1]) });
    for (const q of [-0.2, 0.2]) b.cyl('flat', 0.156, 0.156, 0.03, 12, { p: [x + q, 1.52, 1.45], r: X, c: dark });
  }
  // inside: four seats, the tunnel between them with its radio, the dash
  b.box('flat', 0.5, 0.34, 1.9, { p: [0, 0.68, -0.02], c: dark });
  b.box('flat', 0.34, 0.16, 0.34, { p: [0, 0.93, -0.2], c: char(burnt, [0.1, 0.11, 0.09]) });
  for (let k = 0; k < 4; k++) b.cyl('steel', 0.022, 0.022, 0.03, 8, { p: [-0.1 + k * 0.066, 0.94, -0.38], r: [PI / 2, 0, 0], c: STEEL });
  for (const x of [-0.52, 0.52]) for (const z of [-0.12, 0.7]) {
    b.box('cloth', 0.44, 0.13, 0.44, { p: [x, 0.56, z - 0.02], c: char(burnt, [0.13, 0.14, 0.09]) });
    b.box('cloth', 0.42, 0.56, 0.09, { p: [x, 0.88, z + 0.24], r: [0.14, 0, 0], c: char(burnt, [0.13, 0.14, 0.09]) });
  }
  b.box('flat', 1.8, 0.2, 0.2, { p: [0, 0.94, -0.84], c: dark });
  for (const x of [-0.66, -0.52, -0.38]) b.cyl('flat', 0.05, 0.05, 0.012, 14, { p: [x, 0.97, -0.735], r: [PI / 2, 0, 0], c: char(burnt, [0.5, 0.52, 0.45]) });
  const w = new MeshBuilder(8200, { ao: false });
  knobbly(w, TRUCK.wr, 0.32, false);
  return { body: b.build(), wheel: w.build() };
}

const cache = new Map();
const partsOf = (key, make) => cache.get(key) || (cache.set(key, make()), cache.get(key));
const shadows = (g) => (g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true)), g);
let _glass = null, _flame = null;
const glass = () => (_glass ||= new THREE.MeshLambertMaterial({ color: 0x9fb4bd, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));

export const warMethods = {
  isWar() {
    return this.vk === VEH.DIRT || this.vk === VEH.ATV || this.vk === VEH.JET || this.vk === VEH.GUNSHIP || (this.vk === VEH.CAR && this.tint >= 8);
  },
  makeWar(WheelSet) {
    const side = this.tint === 1 || this.tint === 6 || this.tint === 9 ? 1 : 0;
    this.side = side;
    const make = this.vk === VEH.CAR ? buildTruck : this.vk === VEH.DIRT ? buildDirt : this.vk === VEH.ATV ? buildAtv : this.vk === VEH.GUNSHIP ? buildGunship : buildJet;
    this.mkWar = (burnt) => partsOf(`${this.vk}:${side}:${burnt ? 1 : 0}`, () => make(side, burnt));
    const P = this.mkWar(false);
    this.sets = [];
    this.live = new THREE.Group();
    this.body.add(this.live);
    this.live.add(shadows(partsToGroup(P.body, 'body')));
    const foot = (x, y, z) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      this.body.add(o);
      return o;
    };
    if (this.vk === VEH.CAR) return this.makeTruck(P, foot, WheelSet);
    if (this.vk === VEH.JET) return this.makeJet(foot);
    if (this.vk === VEH.GUNSHIP) return this.makeGunship(P, foot);
    const dirt = this.vk === VEH.DIRT, D = dirt ? DIRT : ATV;
    this.wr = D.wr;
    const fork = (this.fork = new THREE.Group());
    fork.rotation.order = 'XYZ';
    if (dirt) {
      fork.position.set(...D.head);
      fork.rotation.x = D.rake;
    } else {
      fork.position.set(0, 0.92, -0.42);
      fork.rotation.x = 0.35;
    }
    fork.add(shadows(partsToGroup(P.fork, 'fork')));
    this.live.add(fork);
    const wheel = (x, y, z, to = this.live) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      to.add(o);
      this.wheels.push(o);
      return o;
    };
    if (dirt) {
      wheel(0, -D.fork, 0, fork);
      wheel(0, D.wr, D.ax);
      this.feet.push([foot(-0.2, 0.375, 0.13), foot(0.2, 0.375, 0.13)]);
    } else {
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * D.tr, D.wr, -D.ax);
        this.live.add(pivot);
        wheel(0, 0, 0, pivot);
        this.front.push(pivot);
        wheel(s * D.tr, D.wr, D.ax);
      }
      this.feet.push([foot(-0.36, 0.37, -0.1), foot(0.36, 0.37, -0.1)], [foot(-0.42, 0.37, 0.24), foot(0.42, 0.37, 0.24)]);
    }
    this.sets.push(new WheelSet(this.live, P.wheel, this.wheels));
    const [gx, gy, gz] = dirt ? [0.345, D.bar + 0.01, 0.078] : [0.335, D.bar, 0.108];
    this.grips[0].position.set(-gx, gy, gz);
    this.grips[1].position.set(gx, gy, gz);
    fork.add(this.grips[0], this.grips[1]);
  },
  makeTruck(P, foot, WheelSet) {
    const D = TRUCK;
    this.wr = D.wr;
    for (const z of [D.zf, D.zb]) for (const s of [-1, 1]) {
      const pivot = new THREE.Group(), w = new THREE.Object3D();
      pivot.position.set(s * D.tr, D.wr, z);
      pivot.add(w);
      this.live.add(pivot);
      this.wheels.push(w);
      if (z < 0) this.front.push(pivot);
    }
    this.sets.push(new WheelSet(this.live, P.wheel, this.wheels));
    for (const z of [-0.7, 0.24]) for (const s of [-1, 1]) this.feet.push([foot(s * 0.4 - 0.11, 0.56, z), foot(s * 0.4 + 0.11, 0.56, z)]);
    const sw = (this.sw = new THREE.Group());
    sw.position.set(-0.38, 0.99, -0.52);
    sw.rotation.order = 'XYZ';
    sw.rotation.x = -0.5;
    const b = new MeshBuilder(8300, { ao: false });
    b.torus('flat', 0.17, 0.016, 7, 22, PI * 2, { c: BLACK });
    for (const a of [0, 2.09, 4.19]) b.cylBetween('steel', [0, 0, 0], [Math.cos(a + PI / 2) * 0.17, Math.sin(a + PI / 2) * 0.17, 0], 0.011, 0.011, 6);
    b.cylBetween('steel', [0, 0, 0], [0, 0, -0.3], 0.018, 0.018, 7);
    sw.add(partsToGroup(b.build(), 'steering'));
    for (const [k, a] of [[0, 2.98], [1, 0.16]]) {
      this.grips[k].position.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0);
      this.grips[k].rotation.z = a;
      sw.add(this.grips[k]);
    }
    this.live.add(sw);
  },
  makeGunship(P, foot) {
    glass();
    const pane = (pts) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((k) => pts[k]), 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, _glass);
      this.live.add(m);
    };
    const L = [[1.2, -2.5], [1.72, -1.95], [1.74, -1.1], [2.14, -0.62], [2.16, 0.24]];
    for (let k = 0; k < 4; k++) pane([[-0.42, ...L[k]], [0.42, ...L[k]], [0.42, ...L[k + 1]], [-0.42, ...L[k + 1]]]);
    for (const s of [-1, 1]) {
      pane([[s * 0.4, 1.2, -2.5], [s * 0.42, 1.72, -1.95], [s * 0.42, 1.74, -1.1], [s * 0.48, 1.22, -1.1]]);
      pane([[s * 0.42, 1.74, -1.1], [s * 0.44, 2.14, -0.62], [s * 0.48, 1.22, -0.62], [s * 0.48, 1.22, -1.1]]);
      pane([[s * 0.44, 2.14, -0.62], [s * 0.44, 2.16, 0.24], [s * 0.48, 1.24, 0.24], [s * 0.48, 1.22, -0.62]]);
    }
    for (const [y, z] of [[1.42, -0.12], [1.02, -1.62]]) this.live.add(screens([[y > 1.2 ? 'pfd' : 'wpn', 0.26, 0.23, -0.17, y + 0.17, z - 0.688, -0.22], ['map', 0.26, 0.23, 0.17, y + 0.17, z - 0.688, -0.22]]));
    this.rotor = shadows(partsToGroup(P.rotor, 'rotor'));
    this.rotor.position.set(0, 3.15, 0.2);
    this.tail = shadows(partsToGroup(P.tail, 'tailrotor'));
    this.tail.position.set(0.16, 2.75, 5.68);
    this.disc = new THREE.Mesh(new THREE.RingGeometry(0.3, 4.55, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    this.disc.position.set(0, 3.18, 0.2);
    this.disc.visible = false;
    this.live.add(this.rotor, this.tail, this.disc);
    this.feet.push([foot(-0.12, 1.12, -0.72), foot(0.12, 1.12, -0.72)], [foot(-0.12, 0.72, -2.2), foot(0.12, 0.72, -2.2)]);
    this.grips[0].position.set(-0.3, 1.42, -0.42);
    this.grips[0].rotation.set(-0.95, 0, PI);
    this.grips[1].position.set(0, 1.52, -0.465);
    this.body.add(this.grips[0], this.grips[1]);
    this.power = 0;
  },
  makeJet(foot) {
    glass();
    _glass ||= new THREE.MeshLambertMaterial({ color: 0x9fb4bd, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    _flame ||= new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const can = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12, 0, PI * 2, 0, PI / 2), _glass);
    can.scale.set(0.42, 0.72, 1.45);
    can.position.set(0, MID + 0.42, -3.05);
    this.live.add(can);
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.6, 14, 1, true).rotateX(PI / 2).translate(0, 0, 1.3), _flame);
    this.flame.position.set(0, MID + 0.04, 5.35);
    this.live.add(this.flame);
    this.feet.push([foot(-0.14, MID + 0.34, -3.9), foot(0.14, MID + 0.34, -3.9)]);
    this.grips[0].position.set(-0.24, MID + 0.62, -3.35);
    this.grips[1].position.set(0.24, MID + 0.62, -3.35);
    this.body.add(this.grips[0], this.grips[1]);
    this.power = 0;
    // (every frame, in place of the rotor's turn)
    this.spin = (dt, on, thr = 0) => {
      this.power += ((on ? 1 : 0) - this.power) * Math.min(1, dt * 1.4);
      const k = this.power * (0.35 + thr * 0.9);
      this.flame.visible = k > 0.1;
      this.flame.scale.set(0.8 + k * 0.3, 0.8 + k * 0.3, k * (0.9 + Math.random() * 0.25));
    };
  },
  warState(state) {
    const wreck = state === VSTATE.WRECK;
    if (wreck && !this.burnt) {
      const P = this.mkWar(true), jet = this.vk === VEH.JET;
      this.burnt = shadows(partsToGroup(P.body, 'burnt'));
      this.burnt.rotation.z = this.vk === VEH.DIRT ? 1.36 : jet ? 0.2 : this.vk === VEH.CAR ? 0 : 0.06;
      this.burnt.position.y = this.vk === VEH.DIRT ? 0.18 : jet ? -0.8 : this.vk === VEH.CAR ? -0.26 : -0.12;
      this.body.add(this.burnt);
    }
    if (this.burnt) this.burnt.visible = wreck;
    this.live.visible = !wreck;
    this.sag = [0, 0, 0];
  },
};
