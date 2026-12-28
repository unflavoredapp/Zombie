// The jumbo jet of Conquest's map (shared/front.js), parked nose in at the check-in hall and whole: on its wheels, its cabin JET.F over the
// apron, and one way into it - a jet bridge that climbs from a doorway of the hall to the door behind its nose, on its left. The cabin has a
// flag in the middle. Its sides are the hull's: nothing opens them, but its windows are out, to shoot through both ways. What is solid is
// here, and what the cabin is furnished with; the hull, the wings, the engines and the wheels are drawn by client/render/airliner.js from
// the same numbers. The builder's -Z is its nose, its y 0 the cabin's floor.
export const CABIN = { HW: 3.9, WALL: 2.5, CEIL: 3.25, NOSE: -26, TAIL: 20 };
export const JET = {
  F: 4, // m from the apron up to the cabin's floor
  R: 4.18, MID: 1.25, // the hull's radius, and its middle over the floor
  NOSE: -35.5, TAIL: 37, // its ends
  DOOR: { z: -21, w: 1.9, h: 2.2 }, // the one that is open, on the left (x < 0)
  WIN: { y0: 0.98, y1: 1.52, w: 0.62, step: 1.6 },
  WING: { z: -6, chord: 12, tipZ: 9, tipChord: 3.4, span: 27, y: -1.5, tipY: 1.1 }, // (its front edge at the root and at the tip)
  ENGINES: [[10.5, -9.5], [18.5, -3.2]], // [out from the middle, its mouth], both sides
};
// the bridge: how far out from the plane's middle the leg along the hall's side is, half its width, and its first step at the hall
export const BRIDGE = { x: -11, HW: 1.35, H: 2.6, STEPS: 20, RUN: 0.62 };
export const windowsAt = () => {
  const out = [];
  for (let z = CABIN.NOSE + 2; z < CABIN.TAIL - 1; z += JET.WIN.step) out.push(z);
  return out;
};

// a box tilted about its own x: turned a quarter round and tilted about its z, which comes before the turn (rx is about the world's x).
// Its width and its depth change places. a > 0: the end at -z is the higher
const lean = (a) => ({ ry: Math.PI / 2, rz: a, collide: false });

// b: at the middle of the plane, on the cabin's floor. hall: the z (the builder's) of the hall's wall, where the bridge begins
export function buildJumbo(b, { rng, hall }) {
  const { HW, WALL, CEIL, NOSE, TAIL } = CABIN;
  const { DOOR, WIN, F } = JET;
  const seen = { collide: false };
  const doors = [DOOR.z];
  // ---- the cabin's shell: its sides, its ends, its floor and its ceiling
  for (const sx of [-1, 1]) {
    const ops = sx < 0 ? [{ at: DOOR.z - NOSE, w: DOOR.w, y0: 0, y1: DOOR.h }] : [];
    for (const z of windowsAt()) if (!ops.some((o) => o.y0 === 0 && Math.abs(o.at - (z - NOSE)) < o.w / 2 + 0.6)) ops.push({ at: z - NOSE, w: WIN.w, y0: WIN.y0, y1: WIN.y1 });
    b.wall(sx * HW, NOSE, sx * HW, TAIL, WALL, 0.2, 'cabinwall', ops);
  }
  const L = TAIL - NOSE, mid = (NOSE + TAIL) / 2;
  b.box(0, -0.3, mid, HW * 2, 0.42, L, 'metal');
  b.box(0, 0.12, mid, HW * 2 - 0.3, 0.02, L, 'carpet', seen);
  b.box(0, CEIL - 0.08, mid, HW * 2 - 0.5, 0.12, L, 'cabinwall');
  for (const z of [NOSE, TAIL]) b.box(0, 0.12, z, HW * 2, CEIL - 0.2, 0.25, 'cabinwall');
  b.box(0, 0.12, NOSE + 0.16, 1, 2.1, 0.08, 'binlatch', seen); // (the way to the cockpit, shut)
  lining(b, NOSE + 0.3, TAIL - 0.3, doors);
  b.roofSpan(0, mid, HW, L / 2, CEIL, 1.6);

  // ---- inside. Bulkheads with a way through at each aisle; seats either side and down the middle; the middle of it stripped out, for the flag
  const AISLE = 2.0; // the middle of each aisle, out from the middle of the cabin
  const bulkhead = (z) => b.wall(-HW + 0.1, z, HW - 0.1, z, CEIL - 0.1, 0.12, 'plaster', [-AISLE, AISLE].map((x) => ({ at: x + HW - 0.1, w: 1.75, y0: 0, y1: 2.25 })));
  for (const z of [-24.2, -11.4, 8.2]) bulkhead(z);
  // n seats side by side, w wide in all, facing the nose. What stops a shot and a body is two boxes, a block to sit on and the backs; the
  // cushions, the head rests, the arms and what is folded away behind each back are drawn on them
  const seats = (x, z, w, n) => {
    b.box(x, 0.12, z + 0.02, w, 0.3, 0.48, 'binlatch');
    b.box(x, 0.12, z + 0.33, w, 1.0, 0.1, 'binlatch');
    const s = w / n;
    for (let k = 0; k < n; k++) {
      const sx = x + (k + 0.5) * s - w / 2;
      b.box(sx, 0.4, z - 0.01, s - 0.08, 0.13, 0.54, 'seat', seen);
      b.box(sx, 0.5, z + 0.27, 0.12, 0.6, s - 0.08, 'seat', lean(0.1));
      b.box(sx, 1.06, z + 0.32, 0.13, 0.24, s - 0.15, 'headrest', lean(0.1));
      b.box(sx, 0.72, z + 0.39, s - 0.13, 0.26, 0.03, 'cabinwall', seen); // (the table, folded up)
      b.box(sx, 1.05, z + 0.39, s - 0.24, 0.17, 0.02, 'dark', seen); // (the screen)
    }
    for (let k = 0; k <= n; k++) {
      const ax = x + k * s - w / 2;
      b.box(ax, 0.68, z + 0.02, 0.06, 0.05, 0.44, 'binlatch', seen);
      b.box(ax, 0.42, z + 0.14, 0.04, 0.27, 0.06, 'binlatch', seen);
    }
  };
  const rows = (z0, z1, lost) => {
    for (let z = z0; z <= z1; z += 1.2) {
      const by = doors.some((d) => Math.abs(d - z) < 1.75);
      for (const sx of [-1, 1]) if (!by && !rng.chance(lost)) seats(sx * (HW - 0.66), z, 1.02, 2);
      if (!by && !rng.chance(lost)) seats(0, z, 1.86, 3);
    }
  };
  rows(-19, -12.6, 0.1);
  rows(9.3, 11, 0);
  rows(12.4, 18.6, 0.1);
  // the galley up front, and what is left to get down behind round the flag
  for (const [x, z, w, d] of [[0, -24.9, 1.6, 0.7], [2.9, -22, 1.2, 1.6], [0, -7.4, 1.9, 0.7], [-2.7, -4.6, 1.5, 0.6], [2.7, -2.4, 1.5, 0.6], [-2.7, 3.2, 1.5, 0.6], [2.7, 5.2, 1.5, 0.6], [0, 6.2, 1.9, 0.7]]) b.box(x, 0.12, z, w, 1.1, d, 'metal');
  for (const [t, x, z] of [['suitcases', -1.4, -3], ['suitcases', 1.6, 2], ['litter', 0.6, -1.4], ['paper_scatter', -0.8, 4], ['debris', 0.4, 11.8], ['blood_pool', 1.8, -14], ['suitcases', -1.9, 17.6], ['ceiling_debris', 0.3, -20]]) b.prop(t, x, z, x + z, { nocollide: true, ly: 0.14, seed: rng.int(0, 5) });
  for (const z of [-21, -14, -5, 5, 15]) b.light(0, 2.7, z, 'lamp');

  // ---- the jet bridge: up from the hall's doorway in low steps under one long slope, along, and across to the door
  {
    const { x, HW: W, H, STEPS, RUN } = BRIDGE;
    const from = hall + 0.1, top = from + STEPS * RUN, end = DOOR.z + W + 0.15; // (it climbs towards +z)
    const wall = (x0, z0, x1, z1, y0, y1) => {
      const along = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
      // (glass from the hip up between posts, a rail under it)
      b.box((x0 + x1) / 2, y0, (z0 + z1) / 2, along, 0.95, 0.12, 'aircraft', { ry });
      b.box((x0 + x1) / 2, y0 + 0.95, (z0 + z1) / 2, along, y1 - y0 - 0.95, 0.06, 'glass', { ry });
      const n = Math.max(1, Math.round(along / 2.4));
      for (let k = 0; k <= n; k++) b.box(x0 + ((x1 - x0) * k) / n, y0, z0 + ((z1 - z0) * k) / n, 0.14, y1 - y0, 0.14, 'metal', { ry, collide: false });
    };
    const rise = F / STEPS;
    for (let k = 0; k < STEPS; k++) {
      const y = -F + (k + 1) * rise, z = from + (k + 0.5) * RUN;
      b.box(x, y - 0.24, z, W * 2, 0.24, RUN + 0.02, 'metal', { flags: undefined });
      if (k % 4 === 0) for (const sx of [-1, 1]) wall(x + sx * W, from + k * RUN, x + sx * W, from + Math.min(STEPS, k + 4) * RUN, y, y + rise * 3 + H);
    }
    const slope = Math.atan2(F, STEPS * RUN) * (top < from ? 1 : -1), len = Math.hypot(F, STEPS * RUN);
    b.box(x, -F / 2 - 0.42, (from + top) / 2, len + 0.1, 0.2, W * 2 + 0.2, 'aircraft', lean(slope));
    b.box(x, -F / 2 + H + 0.1, (from + top) / 2, len + 0.3, 0.14, W * 2 + 0.3, 'aircraft', lean(slope));
    // the level leg, and the one across to the plane
    const flat = (x0, z0, x1, z1) => {
      b.box((x0 + x1) / 2, -0.24, (z0 + z1) / 2, x1 - x0, 0.36, z1 - z0, 'metal');
      b.box((x0 + x1) / 2, 0.12, (z0 + z1) / 2, x1 - x0 - 0.1, 0.02, z1 - z0, 'carpet', seen);
      b.box((x0 + x1) / 2, H + 0.12, (z0 + z1) / 2, x1 - x0 + 0.3, 0.14, z1 - z0 + 0.3, 'aircraft');
    };
    const near = -HW - 0.1;
    flat(x - W, top, x + W, end);
    flat(x + W, DOOR.z - W, near, end);
    wall(x - W, top, x - W, end, 0, H);
    wall(x - W, end, near, end, 0, H);
    wall(x + W, top, x + W, DOOR.z - W, 0, H);
    wall(x + W, DOOR.z - W, near, DOOR.z - W, 0, H);
    // (the bellows it is closed against the hull with, and what it stands on)
    for (const s of [-1, 1]) b.box(near - 0.35, 0, DOOR.z + s * (W - 0.05), 0.7, H, 0.3, 'tire', seen);
    b.box(near - 0.35, DOOR.h + 0.05, DOOR.z, 0.7, 0.55, W * 2, 'tire', seen);
    for (const z of [top + 0.6, DOOR.z]) {
      b.cyl(x, -F, z, 0.34, F - 0.24, 'metal', { sides: 12 });
      b.box(x, -F, z, 1.6, 0.35, 1.6, 'concrete');
    }
    b.roofSpan(x, (from + end) / 2, W, (end - from) / 2, H, 0.2);
    b.roofSpan((x + near) / 2, DOOR.z, (near - x) / 2, W, H, 0.2);
    for (const [lx, lz] of [[x, top - 3], [x, (top + end) / 2], [(x + near) / 2, DOOR.z]]) b.light(lx, lz === top - 3 ? 1.4 : 2.4, lz, 'lamp');
  }

  // ---- outside, what a body or a shot is stopped by: the belly, the wheels, the engines (all drawn by the client)
  hidden(b, 0, -2.6, -4, 5.6, 2.2, 52);
  hidden(b, 0, -1.4, 26, 4.4, 3.4, 9);
  hidden(b, 0, -1.2, -30, 4, 3.4, 7);
  hidden(b, 0, 0.6, 33, 2, 2.6, 6);
  for (const sx of [-1, 1]) {
    hidden(b, sx * 3.1, -F, 6.7, 1.5, 2.2, 4.4);
    for (const [ex, ez] of JET.ENGINES) hidden(b, sx * ex, -F + 0.55, ez + 2.4, 2.2, 2.3, 4.4);
  }
  hidden(b, 0, -F, -25.5, 1, 2, 1.4);
}

// What the cabin is lined with overhead: the wall curving in, the lockers over the seats - at each side, and back to back over the middle
// ones - each with its door and its catch, some of them hanging open, a strip of light along them, and the seat signs. None of it is lower
// than a head or solid (below it the wall is the hull's own: a blast opens that, and nothing is left hanging over the hole)
const BIN = 1.5;
function lining(b, z0, z1, doors) {
  const { HW } = CABIN;
  const seen = { collide: false };
  const mid = (z0 + z1) / 2, L = z1 - z0;
  const tilted = (rz) => ({ rz, collide: false });
  // the ceiling's middle, let up between the lockers, with the light along both its edges
  b.box(0, 3.1, mid, 1.0, 0.05, L, 'cabinwall', seen);
  for (const sx of [-1, 1]) {
    b.box(sx * (HW - 0.2), 1.86, mid, 0.05, 0.5, L, 'cabinwall', tilted(sx * 0.32));
    b.box(sx * 2.0, 3.02, mid, 1.15, 0.05, L, 'cabinwall', tilted(-sx * 0.12));
    b.box(sx * 2.66, 2.86, mid, 0.1, 0.05, L, 'lampglow', seen);
    b.box(sx * 1.12, 2.9, mid, 0.08, 0.05, L, 'lampglow', seen);
  }
  const n = Math.floor(L / BIN), l = L / n;
  for (let k = 0; k < n; k++) {
    const z = z0 + (k + 0.5) * l;
    const by = doors.some((d) => Math.abs(d - z) < 1.3);
    if (by) continue;
    for (const sx of [-1, 1]) {
      // at the side: the underside, a front that curves in three, its lid's seam and catch
      const x = HW - 0.2;
      const open = (k * 7 + (sx > 0 ? 3 : 0)) % 11 === 0;
      b.box(sx * (x - 0.48), 2.18, z, 0.92, 0.05, l - 0.03, 'cabinwall', seen);
      b.box(sx * (x - 0.5), 2.24, z, 0.8, 0.5, 0.03, 'bin', seen);
      if (open) {
        b.box(sx * (x - 0.86), 2.86, z, 0.5, 0.04, l - 0.05, 'bin', tilted(sx * 0.3));
        b.box(sx * (x - 0.3), 2.24, z, 0.4, 0.28, l * 0.5, 'binlatch', seen);
      } else {
        b.box(sx * (x - 0.96), 2.2, z, 0.05, 0.22, l - 0.04, 'bin', tilted(sx * 0.42));
        b.box(sx * (x - 0.98), 2.38, z, 0.05, 0.22, l - 0.04, 'bin', tilted(-sx * 0.12));
        b.box(sx * (x - 0.9), 2.57, z, 0.05, 0.24, l - 0.04, 'bin', tilted(-sx * 0.62));
        b.box(sx * (x - 1.0), 2.29, z, 0.05, 0.05, 0.16, 'binlatch', seen);
      }
      // over the middle seats, one each way
      b.box(sx * 0.44, 2.24, z, 0.86, 0.05, l - 0.03, 'cabinwall', seen);
      b.box(sx * 0.88, 2.26, z, 0.05, 0.24, l - 0.04, 'bin', tilted(-sx * 0.34));
      b.box(sx * 0.88, 2.45, z, 0.05, 0.24, l - 0.04, 'bin', tilted(sx * 0.16));
      b.box(sx * 0.76, 2.65, z, 0.05, 0.26, l - 0.04, 'bin', tilted(sx * 0.7));
      b.box(sx * 0.93, 2.35, z, 0.05, 0.05, 0.16, 'binlatch', seen);
      b.box(sx * (x - 0.6), 2.165, z, 0.3, 0.02, 0.14, k % 3 ? 'binlatch' : 'emissive_red', seen);
    }
  }
}

// a solid the client draws something rounder over: no part of its own
function hidden(b, x, y, z, sx, sy, sz) {
  b.solid(x, y, z, sx, sy, sz, 'dark');
}
