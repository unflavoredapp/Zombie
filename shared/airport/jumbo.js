// The jumbo jet of Conquest's map (shared/front.js): it came in short with its wheels up, and lies on its belly with its nose through the
// wall of the check-in hall, sunk to the floor of its cabin. The cabin is a way from the hall to the apron, and has a flag in the middle of
// it. Its sides are thin sheets, upright, so that a grenade opens them (shared/breach.js: 'aircraft'); the curve of the hull over them, the
// wings' ends and the fin are only drawn. The builder's -Z is its nose.
export const CABIN = { HW: 3.9, WALL: 2.5, CEIL: 3.25, NOSE: -33.5, TAIL: 23.5 };
const DOOR = 1.9;
const BREAK = [12, 15.4]; // where its back is broken: no hull at all there

export function buildJumbo(b, { rng }) {
  const { HW, WALL, CEIL, NOSE, TAIL } = CABIN;
  const seen = { collide: false };
  // ---- the two lengths of hull either side of the break
  const lengths = [[NOSE, BREAK[0]], [BREAK[1], TAIL]];
  const doors = [-21, -9.6, 20];
  for (const [z0, z1] of lengths) {
    const L = z1 - z0;
    for (const sx of [-1, 1]) {
      const ops = doors.filter((d) => d > z0 && d < z1).map((d) => ({ at: d - z0, w: DOOR, y0: 0, y1: 2.2 }));
      for (let s = 1.6; s < L - 0.9; s += 2) if (!ops.some((o) => Math.abs(o.at - s) < o.w / 2 + 0.95)) ops.push({ at: s, w: 0.86, y0: 1.2, y1: 1.62, glass: rng.chance(0.55) });
      b.wall(sx * HW, z0, sx * HW, z1, WALL, 0.2, 'aircraft', ops);
      // (the curve over it, in four flats; a stripe under the windows)
      const pts = [[HW, WALL - 0.02], [HW - 0.35, 3.5], [HW - 1.25, 4.4], [HW - 2.5, 4.95], [0, 5.15]];
      for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
        const l = Math.hypot(bx - ax, by - ay) + 0.05, a = Math.atan2(by - ay, bx - ax);
        b.box((sx * (ax + bx)) / 2, (ay + by) / 2 - 0.06, (z0 + z1) / 2, l, 0.12, L, 'aircraft', { rz: sx * a, collide: false });
      }
      for (const [d0, d1] of cut(z0, z1, doors)) b.box(sx * (HW + 0.11), 0.72, (d0 + d1) / 2, 0.03, 0.26, d1 - d0, 'rust', seen);
      // (the lockers over the seats)
      b.box(sx * (HW - 0.62), 2.2, (z0 + z1) / 2, 0.95, 0.55, L - 1, 'plaster', seen);
    }
    b.box(0, 0, (z0 + z1) / 2, HW * 2, 0.12, L, 'metal');
    b.box(0, 0.12, (z0 + z1) / 2, HW * 2 - 0.3, 0.02, L, 'lino', seen);
    b.box(0, CEIL - 0.08, (z0 + z1) / 2, HW * 2 - 0.5, 0.12, L, 'ceiling');
    b.roofSpan(0, (z0 + z1) / 2, HW, L / 2, CEIL, 1.6);
  }
  // its open ends: at the nose, where it tore, and either side of the break - a rib right round, the skin bent off it here and there
  for (const [z, bent] of [[NOSE, 1], [BREAK[0], 0], [BREAK[1], 0]]) {
    b.box(0, 2.72, z, HW * 2 - 0.2, 0.85, 0.22, 'dark', seen);
    b.box(0, 3.55, z, HW * 2 - 1.1, 0.85, 0.22, 'aircraft', seen);
    b.box(0, 4.35, z, HW * 2 - 2.9, 0.8, 0.22, 'aircraft', seen);
    b.box(0, 4.85, z, HW * 2 - 5.2, 0.4, 0.22, 'aircraft', seen);
    for (const sx of [-1, 1]) b.box(sx * (HW - 0.06), 0.1, z, 0.34, 2.6, 0.26, 'dark', seen);
    if (!bent) continue;
    for (const [x, y, w, h, a, r] of [[-3.7, 1.4, 1.1, 1.2, 0.5, 0.2], [3.8, 0.7, 1.3, 1, -0.6, -0.3], [3.5, 2.3, 1, 0.9, -0.4, 0.5], [-2.4, 3.9, 1.5, 0.7, 0.2, 0.7], [1.2, 4.6, 1.8, 0.6, -0.1, -0.2]]) b.box(x, y, z - 0.45, w, h, 0.07, 'aircraft', { ry: a, rz: r, collide: false });
  }
  // the bubble of the upper deck, behind the nose, and its windows
  for (const sx of [-1, 1]) {
    b.box(sx * 2.05, 5.0, -21, 0.14, 1.7, 17, 'aircraft', { rz: sx * 0.22, collide: false });
    b.box(sx * 1.05, 6.05, -21, 1.95, 0.14, 17, 'aircraft', { rz: -sx * 0.28, collide: false });
    for (let z = -28; z < -13; z += 1.3) b.box(sx * 2.06, 5.45, z, 0.16, 0.34, 0.3, 'dark', { rz: sx * 0.22, collide: false });
  }
  b.box(0, 5, -12.7, 3.9, 0.9, 0.3, 'aircraft', { rx: -0.5, collide: false });
  b.box(0, 5, -29.5, 3.9, 1.1, 0.3, 'aircraft', { rx: 0.5, collide: false });

  // ---- inside. Bulkheads with a way through at each aisle; seats either side and down the middle; the middle of it stripped out, for the flag
  const AISLE = 2.0; // the middle of each aisle, out from the middle of the cabin
  const bulkhead = (z) => b.wall(-HW + 0.1, z, HW - 0.1, z, CEIL - 0.1, 0.12, 'plaster', [-AISLE, AISLE].map((x) => ({ at: x + HW - 0.1, w: 1.75, y0: 0, y1: 2.25 })));
  for (const z of [-24.2, -11.4, 8.2]) bulkhead(z);
  const seat = (x, z, w) => {
    b.box(x, 0.12, z, w, 0.42, 0.52, 'canvas');
    b.box(x, 0.12, z + 0.32, w, 1.12, 0.14, 'canvas');
    for (let k = -1; k <= 1; k += 2) b.box(x + (k * w) / 2, 0.54, z + 0.02, 0.06, 0.18, 0.46, 'dark', seen);
  };
  const rows = (z0, z1, lost) => {
    for (let z = z0; z <= z1; z += 1.35) {
      const by = doors.some((d) => Math.abs(d - z) < 1.75);
      for (const sx of [-1, 1]) if (!by && !rng.chance(lost)) seat(sx * (HW - 0.62), z, 0.95);
      if (!by && !rng.chance(lost)) seat(0, z, 1.9);
    }
  };
  rows(-19, -12.6, 0.12);
  rows(9.4, 11.2, 0);
  rows(16.4, 22.6, 0.2);
  // the galley up front, and what is left to get down behind round the flag
  for (const [x, z, w, d] of [[0, -28.4, 2, 0.8], [-2.9, -31, 1.3, 0.7], [2.9, -26.6, 1.3, 0.7], [0, -7.4, 1.9, 0.7], [-2.7, -4.6, 1.5, 0.6], [2.7, -2.4, 1.5, 0.6], [-2.7, 3.2, 1.5, 0.6], [2.7, 5.2, 1.5, 0.6], [0, 6.2, 1.9, 0.7]]) b.box(x, 0.12, z, w, 1.1, d, 'metal');
  for (const [t, x, z] of [['suitcases', -1.4, -3], ['suitcases', 1.6, 2], ['litter', 0.6, -1.4], ['paper_scatter', -0.8, 4], ['debris', 0.4, 13.6], ['blood_pool', 1.8, -14], ['suitcases', -1.9, 17.6], ['ceiling_debris', 0.3, -26]]) b.prop(t, x, z, x + z, { nocollide: true, ly: 0.14, seed: rng.int(0, 5) });
  for (const z of [-28, -17, -5, 5, 18]) b.light(0, 2.7, z, 'lamp');

  // ---- outside: wings on the ground at their roots and up off it further out, an engine torn off each, the tail
  for (const sx of [-1, 1]) {
    for (const [d, w, z, chord, y, t] of [[8.6, 9.8, 0.4, 9.6, 0, 1.25], [17, 8.4, 5, 6.4, 2.35, 0.7], [23.6, 6.4, 8.8, 4, 2.85, 0.45]]) b.box(sx * d, y, z, w, t, chord, 'aircraft', { ry: -sx * 0.5 });
    b.box(sx * 26.6, 2.9, 10.8, 0.16, 2.1, 1.8, 'rust', { rz: -sx * 0.2, collide: false });
    b.box(sx * 14, 0, 2.2, 1, 2.4, 2.2, 'metal'); // (what holds the wing up out there: the pylon it came down on)
    b.cyl(sx * 13.6, 1.5 - 2.4, -8.4, 1.5, 4.8, 'metal', { rz: Math.PI / 2, ry: Math.PI / 2, sides: 18, collide: false });
    b.cyl(sx * 13.6, 1.5 - 0.1, -10.8, 1.22, 0.2, 'dark', { rz: Math.PI / 2, ry: Math.PI / 2, sides: 18, collide: false });
    hidden(b, sx * 13.6, 0.35, -8.4, 2, 2.2, 4.6);
    b.box(sx * 6, 4.2, 33.4, 9.6, 0.34, 3.4, 'aircraft', { ry: -sx * 0.5, collide: false });
  }
  for (const [z0, len, r, y] of Array.from({ length: 13 }, (_, k) => [TAIL + k * 0.95, 1, 3.45 - 2.9 * (k / 12) ** 1.35, 2.45 + 1.6 * (k / 12) ** 1.2])) b.cyl(0, y - len / 2, z0 + len / 2, r, len, 'aircraft', { rz: Math.PI / 2, ry: Math.PI / 2, sides: 20, collide: false });
  b.box(0, 0, TAIL + 0.1, HW * 2, 3.4, 0.25, 'aircraft'); // the pressure bulkhead: the cabin's end
  hidden(b, 0, 0, TAIL + 2.6, 4.4, 4.4, 4.8);
  hidden(b, 0, 1.8, TAIL + 6.5, 2.8, 2.6, 3);
  for (const [y, z, h, chord, mat] of [[4.4, 28.2, 3, 7.4, 'aircraft'], [7.3, 29.9, 3, 5.9, 'aircraft'], [10.2, 31.6, 2.8, 4.4, 'rust']]) b.box(0, y, z, 0.42, h, chord, mat, seen);
}

// the lengths of z0..z1 that no door stands in
function cut(z0, z1, doors) {
  const out = [];
  let at = z0;
  for (const d of doors) if (d > z0 && d < z1) {
    out.push([at, d - DOOR / 2]);
    at = d + DOOR / 2;
  }
  out.push([at, z1]);
  return out;
}
// a solid for what is drawn as something rounder: inside it, out of sight
function hidden(b, x, y, z, sx, sy, sz) {
  b.box(x, y, z, sx, sy, sz, 'dark');
}
