// The dock side of Pelican Rock (shared/pelican.js): the portal crane, the freighter it unloads, the quay they stand at. All of it can be come down on and
// climbed: the crane up its leg, over its deck and out along the jib, the ship over its gangways, its ladders and its masts.
import { COL } from '../collision.js';
import { rail, ladder, stair, seaLadder, banister } from './bits.js';

const { PI } = Math;
const lerp = (a, b, k) => a + (b - a) * k;

// A portal crane on two rails (along X, 4.2 to either side of the builder): four legs, a deck, the house that turns on it, a jib out over -Z with a walk up the
// middle of it, and something on the hook
export function crane(b, ladders, name) {
  const Y = 9, D = Y + 0.5, H = 'hazard', tip = [0, 25.2, -26];
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      const x = e * 4.4, z = s * 4.2;
      b.box(x, 0.12, z, 2.9, 0.75, 0.9, 'hall_dark');
      for (const q of [-0.85, 0.85]) b.cyl(x + q, 0.02, z, 0.34, 0.5, 'metal', { rx: PI / 2, sides: 12, collide: false });
      b.box(x, 0.87, z, 1, Y - 0.87, 1, H);
      b.box(x, 0.87, z, 1.35, 0.3, 1.35, H, { collide: false });
      b.box(x, Y - 0.45, z, 1.35, 0.45, 1.35, H, { collide: false });
    }
    b.box(0, 7.7, s * 4.2, 8, 0.7, 0.6, H);
    b.box(s * 4.4, 7.7, 0, 0.6, 0.7, 7.5, H);
    // (braces across the ends, clear of whatever goes under it)
    for (const q of [-1, 1]) b.beam([s * 4.4, 3.4, q * 3.8], [s * 4.4, 7.7, 0], 0.26, 0.26, H);
    b.box(s * 4.92, 1.4, 4.2, 0.03, 1, 0.7, 'hall_dark', { collide: false });
  }
  b.box(0, Y, 0, 11, 0.5, 11, 'metal');
  b.box(0, Y - 0.04, 0, 11.3, 0.3, 11.3, H, { collide: false });
  // the way up: inside the leg on the land side, through a gap in the rail
  ladder(b, ladders, -4.4, -5.62, D, name, { on: 1.3 });
  for (const y of [2.2, 4.6, 7]) for (const s of [-1, 1]) b.box(-4.4 + s * 0.26, y, -5.15, 0.06, 0.06, 0.95, H, { collide: false });
  rail(b, -3.6, -5.4, -1.2, -5.4, D), rail(b, 1.2, -5.4, 5.4, -5.4, D), rail(b, 5.4, -5.4, 5.4, 5.4, D), rail(b, 5.4, 5.4, -5.4, 5.4, D), rail(b, -5.4, 5.4, -5.4, -5.4, D);
  // the house
  b.cyl(0, D, 1, 2.7, 0.5, 'hall_dark', { sides: 20 });
  const h = b.sub(0, 1, 0, D + 0.5), HW = 2.5, F = -3.3, B = 3.6;
  h.box(0, 0, (F + B) / 2, HW * 2, 3.1, B - F, 'shut_blue');
  h.box(0, 3.1, (F + B) / 2, HW * 2 + 0.3, 0.14, B - F + 0.3, 'hall_dark');
  h.box(0, 0.3, B + 0.75, 4.4, 2.2, 1.5, 'concrete');
  for (const s of [-1, 1]) {
    for (let z = F + 0.8; z < B; z += 0.75) h.box(s * (HW + 0.03), 0.1, z, 0.06, 2.9, 0.1, 'shut_blue', { collide: false });
    h.box(s * (HW + 0.05), 1.3, 1.6, 0.05, 1, 1.5, 'hall_dark', { collide: false });
  }
  h.cyl(1.2, 3.24, 2.3, 0.22, 1.1, 'rust', { sides: 8 });
  h.box(-1, 3.24, 2.4, 1.5, 0.8, 1.5, 'metal');
  ladder(h.sub(0, 0, PI / 2), ladders, -0.3, -(HW + 0.3), 3.24, `${name}, the house`, { stand: [-0.5, -(HW - 0.75)], from: -0.5, over: 0.6 }); // (up its side, off the deck)
  // the cab
  h.box(HW + 0.85, 0.2, F + 0.9, 1.7, 0.25, 2.3, 'hall_dark');
  for (const [x, z, sx, sz] of [[HW + 0.85, F - 0.2, 1.6, 0.08], [HW + 1.66, F + 0.9, 0.08, 2.1]]) h.box(x, 0.45, z, sx, 0.8, sz, 'shut_blue'), h.box(x, 1.25, z, sx, 1.05, sz, 'glass', { collide: false });
  h.box(HW + 0.85, 0.45, F + 1.98, 1.6, 1.9, 0.08, 'shut_blue');
  h.box(HW + 0.85, 2.3, F + 0.9, 1.9, 0.14, 2.5, 'hall_dark');
  // the A over it
  const top = [0, 9.4, 1.2];
  for (const s of [-1, 1]) {
    h.beam([s * 1.7, 3.2, B - 0.4], [s * 0.5, top[1], top[2]], 0.3, 0.3, H);
    h.beam([s * 1.7, 3.2, -0.9], [s * 0.5, top[1], top[2]], 0.3, 0.3, H);
    h.beam([s * 1.35, 5.2, 2.55], [s * 1.35, 5.2, 0], 0.14, 0.14, H, { collide: false });
  }
  h.box(0, top[1] - 0.1, top[2], 1.7, 0.5, 0.8, H);
  // the jib: four chords laced together, a walk between the lower two from the deck to the tip
  const foot = [0, D + 0.1, -4.3], len = Math.hypot(tip[1] - foot[1], tip[2] - foot[2]), up = [0, (-(tip[2] - foot[2])) / len, (tip[1] - foot[1]) / len];
  const at = (k, x, u) => [x * lerp(1, 0.6, k), lerp(foot[1], tip[1], k) + up[1] * u, lerp(foot[2], tip[2], k) + up[2] * u];
  b.beam(at(0, 0, 0), at(1, 0, 0), 1.3, 0.1, 'metal');
  for (const s of [-1, 1]) {
    b.beam(at(0, s * 0.95, 0.1), at(1, s * 0.95, 0.1), 0.2, 0.24, H);
    b.beam(at(0.05, s * 0.95, 1.55), at(1, s * 0.95, 0.75), 0.14, 0.14, H, { collide: false });
    for (let i = 0; i < 13; i++) {
      const k = 0.05 + (i * 0.95) / 13, j = k + 0.95 / 13, hi = (q) => lerp(1.55, 0.75, (q - 0.05) / 0.95);
      b.beam(at(k, s * 0.95, 0.1), at(j, s * 0.95, hi(j)), 0.08, 0.08, H, { collide: false });
      b.beam(at(j, s * 0.95, 0.1), at(j, s * 0.95, hi(j)), 0.08, 0.08, H, { collide: false });
    }
    // (the stays, from the A to the tip and to the middle)
    b.beam([s * 0.35, D + 0.5 + top[1] + 0.3, 1 + top[2]], at(0.97, s * 0.9, 0.8), 0.06, 0.06, 'hall_dark', { collide: false });
    b.beam([s * 0.35, D + 0.5 + top[1] + 0.3, 1 + top[2]], at(0.55, s * 0.9, 1.1), 0.06, 0.06, 'hall_dark', { collide: false });
  }
  for (let i = 1; i < 14; i++) b.beam(at(i / 14, -0.95, 0.2), at(i / 14, 0.95, 0.2), 0.1, 0.06, 'hall_dark', { collide: false });
  const e = at(1, 0, 0);
  b.box(0, e[1] - 0.1, e[2] - 0.5, 1.5, 0.5, 1.3, H);
  for (const s of [-1, 1]) b.cyl(s * 0.35, e[1] - 0.35, e[2] - 0.6, 0.5, 0.12, 'hall_dark', { rz: PI / 2, sides: 14, collide: false });
  b.light(0, e[1] - 0.6, e[2], 'lamp');
  // on the hook: a container on its four slings
  const z = e[2] - 0.6, y = 11.4;
  for (const s of [-0.12, 0.12]) b.box(s, y + 5.5, z, 0.05, e[1] - y - 5.6, 0.05, 'hall_dark', { collide: false });
  b.box(0, y + 4.6, z, 0.7, 0.9, 0.5, H);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.beam([0, y + 4.7, z], [sx * 1.15, y + 2.62, z + sz * 2.9], 0.05, 0.05, 'hall_dark', { collide: false });
  b.prop('shipping_container', 0, z, 0, { ly: y, seed: 4 });
  b.loot(0, 3.6, D + 3.76), b.loot(3.6, 3.4, D + 0.02);
}

// ---- a freighter at the quay, its bow toward -X, the builder on the water line. Half as wide as it is at each of its stations, at the water and at the deck
const D = 5.4, HOLDS = [[-24, -8], [-2, 14]], FLOOR = 0.35;
const LOW = [[-45, 0.25], [-42, 1.6], [-38, 3.4], [-34, 5], [-29, 6.3], [-24, 6.9], [14, 7], [34, 7], [40, 6.6], [45, 5.4], [48, 3.6]];
const HIGH = [[-50, 0.3], [-47, 2.1], [-43, 4], [-38, 5.5], [-32, 6.6], [-24, 7], [14, 7], [36, 7], [43, 6.6], [48, 5.4], [51, 3.6]];
const wideAt = (list, x) => {
  for (let i = 0; i + 1 < list.length; i++) if (x <= list[i + 1][0]) return lerp(list[i][1], list[i + 1][1], Math.max(0, (x - list[i][0]) / (list[i + 1][0] - list[i][0])));
  return list[list.length - 1][1];
};
// (at a height between the two: every station of the one goes over into the other's)
const outline = (k) => {
  const half = LOW.map(([x, w], i) => [lerp(x, HIGH[i][0], k), lerp(w, HIGH[i][1], k)]);
  return [...half, ...[...half].reverse().map(([x, w]) => [x, -w])];
};
export function ship(b, ladders, rng) {
  const deck = 'metal', K = (y) => Math.max(0, Math.min(1, (y - 0.6) / (D - 0.6)));
  // the hull: red under the water line, a white one, black above it
  for (const [y0, y1, m] of [[-4, 0.9, 'shut_red'], [0.9, 1.15, 'hall_white'], [1.15, D + 1, 'hall_dark']]) b.slice(0, y0, 0, y1 - y0, outline(K(y0)), m, { top: outline(K(y1)), bare: true });
  // (what it stops: slices of it, solid at the ends, the two sides of it between them)
  const [a0, , , a1] = HOLDS.flat();
  for (let x = -49; x < 51; x += 2) {
    const m = x + 1, lo = m > -44.5 && m < 48 ? wideAt(LOW, m) : 0, hi = wideAt(HIGH, m);
    if (m < a0 || m > a1) {
      if (lo > 0.3) b.wallOf(m, -4, 0, 2.02, 5.2, lo * 2, 0, COL.STATIC, 'metal');
      for (const [y0, y1, k] of [[1.2, 3.2, 0.5], [3.2, D, 0.85]]) b.wallOf(m, y0, 0, 2.02, y1 - y0, lerp(lo, hi, k) * 2, 0, COL.STATIC, 'metal');
    } else for (const s of [-1, 1]) b.wallOf(m, -4, s * 6.15, 2.02, D + 4, 1.7, 0, COL.STATIC, 'metal');
  }
  // the deck, the bulwark round it with a gap at each gangway and each ladder
  const plate = (xs, m = deck) => {
    const half = xs.map((x) => [x, wideAt(HIGH, x) - 0.05]);
    b.slice(0, D - 0.16, 0, 0.16, [...half, ...[...half].reverse().map(([x, w]) => [x, -w])], m);
  };
  plate([-50, -47, -43, -38, -32, a0]);
  plate([a1, 36, 43, 48, 51]);
  b.box((HOLDS[0][1] + HOLDS[1][0]) / 2, D - 0.16, 0, HOLDS[1][0] - HOLDS[0][1], 0.16, 13.9, deck);
  for (const [a, c] of HOLDS) for (const s of [-1, 1]) b.box((a + c) / 2, D - 0.16, s * 6.15, c - a, 0.16, 1.65, deck);
  const gaps = { 1: [[-6, -3], [18, 21]], '-1': [[-32.6, -31.4], [4.4, 5.6]] };
  for (const s of [-1, 1]) {
    const cut = [...new Set([...HIGH.map(([x]) => x), ...gaps[s].flat()])].sort((p, q) => p - q);
    for (let i = 0; i + 1 < cut.length; i++) {
      const [x0, x1] = [cut[i], cut[i + 1]], m = (x0 + x1) / 2;
      if (gaps[s].some(([p, q]) => m > p && m < q)) continue;
      const z0 = s * wideAt(HIGH, x0), z1 = s * wideAt(HIGH, x1), l = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
      b.box(m, D, (z0 + z1) / 2 - s * 0.06, l, 1, 0.12, 'hall_dark', { ry });
      b.box(m, D + 1, (z0 + z1) / 2 - s * 0.06, l + 0.1, 0.07, 0.24, 'rust', { ry, collide: false });
      for (let q = 1; q < l; q += 2) b.box(x0 + ((x1 - x0) * q) / l, D, z0 + ((z1 - z0) * q) / l - s * 0.25, 0.08, 0.9, 0.3, 'hall_dark', { ry, collide: false });
    }
  }
  // the holds: dry over the water line, a coaming round each, a stair down, cargo
  for (const [a, c] of HOLDS) {
    const m = (a + c) / 2, w = c - a;
    b.box(m, FLOOR - 0.38, 0, w, 0.38, 10.6, 'planks');
    for (const s of [-1, 1]) {
      b.box(m, FLOOR, s * 5.32, w, D - FLOOR - 0.16, 0.06, 'rust', { collide: false });
      for (let x = a + 1.3; x < c; x += 2.7) b.box(x, FLOOR, s * 5.2, 0.16, D - FLOOR - 0.16, 0.22, 'metal', { collide: false });
      b.box(m, D, s * 5.35, w + 0.3, 0.75, 0.2, 'rust');
    }
    for (const x of [a, c]) b.box(x, FLOOR - 0.4, 0, 0.2, D - FLOOR + 1.15, 10.7, 'rust');
    // (down from the hatch's edge: the steps begin at the top of the coaming)
    const n = 19;
    for (let q = 0; q < n; q++) b.box(c - 0.5 - q * 0.4, FLOOR, -4.35, 0.41, ((n - q) * (D + 0.42 - FLOOR)) / n, 1.5, 'metal');
    banister(b, [c - 0.5, D + 0.42, -3.55], [c - 0.5 - (n - 1) * 0.4, FLOOR + 0.3, -3.55]);
    b.box(c + 0.55, D, -4.35, 0.9, 0.38, 1.5, 'metal');
    b.prop('shipping_container', a + 4, 2.2, PI / 2, { ly: FLOOR, seed: a < 0 ? 1 : 0 });
    b.prop('shipping_container', a + 4.4, 2.2, PI / 2, { ly: FLOOR + 2.6, seed: 2 });
    for (const [t, x, z, r] of [['crate', c - 2.4, 3.6, 0.2], ['crate', c - 3.6, 3.9, 0.6], ['pallet', c - 4.6, 1, 0.1], ['barrel', c - 1.4, 1.6, 0], ['barrel', c - 1.5, 2.5, 0], ['military_crate', a + 2.4, -2.4, 0.2]]) b.prop(t, x, z, r, { ly: FLOOR, seed: rng.int(0, 9) });
    b.loot(m, -0.6, FLOOR + 0.02);
    for (const x of [a + 3, c - 3]) b.light(x, 4.2, 0, 'lamp');
  }
  // (the hatch boards, stacked where they were lifted off to)
  for (let q = 0; q < 4; q++) b.box(-5, D + q * 0.16, -3.6 + (q % 2) * 0.15, 4.4, 0.15, 2.6, 'planks');

  // the forecastle: windlass, bollards, a hatch, the anchors in their pockets, the ropes to the quay
  b.box(-41.5, D, 0, 3, 0.55, 2.4, 'hall_dark');
  b.cyl(-41.5, D + 0.95 - 1.5, 0, 0.55, 3, 'rust', { rx: PI / 2, sides: 12 });
  for (const s of [-1, 0, 1]) b.cyl(-41.5, D + 0.95 - 0.09, s * 1.42, 0.72, 0.18, 'hall_dark', { rx: PI / 2, sides: 16, collide: false });
  for (const s of [-1, 1]) b.beam([-42, D + 0.9, s * 0.7], [-46.4, D + 0.1, s * 1], 0.14, 0.14, 'rust', { collide: false });
  b.box(-36.6, D, 0, 2.2, 0.85, 2.2, 'metal');
  for (const s of [-1, 1]) {
    for (const x of [-45.4, -38.5, 45.5]) for (const q of [-0.4, 0.4]) b.cyl(x + q, D, s * (wideAt(HIGH, x) - 1.1), 0.16, 0.55, 'hall_dark', { sides: 10 });
    b.box(-43.5, 3.5, s * 3.35, 1.1, 1, 0.5, 'rust', { ry: s * 0.36, collide: false });
    for (const x of [-29, -26.6]) b.cyl(x, D, s * 3.6, 0.3, 1.2, 'hall_white', { sides: 10 }), b.cyl(x - 0.2, D + 1.15, s * 3.6, 0.46, 0.5, 'hall_white', { rz: PI / 2, sides: 10 });
  }
  for (const [x, w, qx] of [[-45.4, 4.2, -52], [45.5, 4.8, 52]]) b.beam([x, D + 0.4, w], [qx, 4, 12.1], 0.09, 0.09, 'planks', { collide: false });

  // the bridge: two decks, a wheelhouse over them, a stair up either side of it at the back, rails round every deck
  const X = 27, h1 = 2.9;
  const win = (at, w = 1.5, y0 = 0.95, y1 = 2.35) => ({ at, w, y0, y1, glass: true }), door = (at) => ({ at, w: 1.5, y0: 0, y1: 2.25 });
  const A = b.sub(X, 0, 0, D);
  A.room(0, 0, 14, 10, h1, 'hall_white', { n: [win(3), door(7), win(11)], s: [win(3), door(7), win(11)], w: [win(2.5), door(5), win(7.5)], e: [door(5)] }, { roof: 'flat', t: 0.2, roofMat: 'metal', floorMat: 'hall_lino' });
  A.box(0, 0.12, 0, 0.14, h1 - 0.12, 4, 'hall_white');
  for (const [t, x, z, r] of [['field_cot', -5.6, -3.4, 0], ['field_cot', -4, -3.4, 0], ['locker', -6.4, 3.4, PI / 2], ['kitchen_table', 3.6, 2.6, 0], ['chair', 4.8, 2.4, 1], ['stove', 6.4, -3.8, -PI / 2], ['fridge', 6.3, -2.7, -PI / 2]]) A.prop(t, x, z, r, { ly: 0.12, seed: 1 });
  A.loot(-2, 2.6, 0.14), A.loot(3.4, -2.6, 0.14);
  A.light(-3, 2.5, 0, 'lamp'), A.light(4, 2.5, 0, 'lamp');
  const y2 = h1 + 0.3, U = A.sub(-1.5, 0, 0, y2);
  U.room(0, 0, 9, 9, 2.7, 'hall_white', { n: [win(2.6, 2.6, 0.9), win(6.4, 2.6, 0.9)], s: [win(2.6, 2.6, 0.9), win(6.4, 2.6, 0.9)], w: [win(1.7, 2.4, 0.9), win(4.5, 2.4, 0.9), win(7.3, 2.4, 0.9)], e: [door(4.5)] }, { roof: 'flat', t: 0.2, roofMat: 'metal', floorMat: 'hall_lino' });
  U.box(-3.2, 0.12, 0, 0.7, 0.95, 4.4, 'shut_brown'), U.box(-3.2, 1.07, 1, 0.5, 0.35, 0.7, 'hall_dark', { collide: false });
  U.cyl(-2, 0.12, 0, 0.12, 1, 'metal', { sides: 8 }), U.cyl(-2, 0.55, 0, 0.5, 0.06, 'shut_brown', { rz: PI / 2 - 0.3, sides: 16, collide: false });
  U.loot(1.4, 2.6, 0.14), U.light(0, 2.3, 0, 'lamp');
  rail(A, -7.2, -5.2, -7.2, 5.2, y2, { mat: 'hall_white' }), rail(A, -7.2, 5.2, 7.2, 5.2, y2, { mat: 'hall_white' }), rail(A, -7.2, -5.2, 7.2, -5.2, y2, { mat: 'hall_white' });
  rail(A, 7.2, -5.2, 7.2, 2.7, y2, { mat: 'hall_white' });
  stair(A, 7.35 + 0.3 * 11 + 0.05, 3.9, -PI / 2, 0, y2, 1.8, 'metal', { railMat: 'hall_white' });
  // (up to the roof of the wheelhouse, where the mast and the light are)
  const y3 = 3, R = U.sub(0, 0, -PI / 2, 0);
  ladder(R, ladders, -3.5, -4.9, y3, 'The ship, its bridge', { stand: [-3.5, -3.4], mat: 'hall_white', over: 0.6 });
  rail(U, -4.7, -4.7, -4.7, 4.7, y3, { mat: 'hall_white' }), rail(U, -4.7, -4.7, 4.7, -4.7, y3, { mat: 'hall_white' }), rail(U, -4.7, 4.7, 4.7, 4.7, y3, { mat: 'hall_white' }), rail(U, 4.7, -2.2, 4.7, 4.7, y3, { mat: 'hall_white' });
  U.cyl(0.6, y3, 0, 0.14, 5.4, 'hall_white', { sides: 8 }), U.box(0.6, y3 + 3.6, 0, 0.14, 0.12, 3.6, 'hall_white'), U.box(0.6, y3 + 4.9, 0, 2, 0.2, 0.3, 'hall_white');
  U.loot(-2.4, 2, y3 + 0.02);
  // funnel, boats on their blocks, winches
  b.cyl(41, D, 0, 1.9, 0.5, 'hall_dark', { sides: 18 }), b.cyl(41, D + 0.5, 0, 1.7, 5, 'shut_red', { sides: 18 }), b.cyl(41, D + 5.5, 0, 1.73, 1.3, 'hall_white', { sides: 18 }), b.cyl(41, D + 6.8, 0, 1.75, 1.6, 'hall_dark', { sides: 18 });
  const fn = b.sub(41, 0, 0, D);
  ladder(fn, ladders, 0, -1.86, 8.4, 'The ship, its funnel', { stand: [0, 0], over: 0.5 });
  for (const s of [-1, 1]) {
    b.box(35.4, D, s * 5, 0.3, 0.6, 1.4, 'hall_white'), b.box(38, D, s * 5, 0.3, 0.6, 1.4, 'hall_white');
    b.prop('boat', 36.7, s * 5, PI / 2, { ly: D + 0.5, seed: 1 });
  }
  b.loot(46, 1, D + 0.02), b.loot(-33, 2, D + 0.02);
  for (const x of [-46, 24, 47]) b.light(x, D + 3, 0, 'lamp');

  // the masts: rungs up the after side to a platform, two derricks each, lowered over the hold ahead of it
  [[-5, 'fore'], [17, 'main']].forEach(([x, name]) => {
    const M = b.sub(x, 0, 0, D), top = 14.2;
    M.box(0, 0, 0, 2.2, 0.9, 2.2, 'metal');
    M.cyl(0, 0.9, 0, 0.5, 16, 'metal', { sides: 12 });
    M.cyl(0, 16.9, 0, 0.12, 3, 'metal', { sides: 6 });
    M.box(-0.35, top - 0.2, 0, 2.1, 0.2, 2.8, 'metal');
    const turned = M.sub(0, 0, -PI / 2, 0);
    ladder(turned, ladders, 0, -0.62, top, `The ship, its ${name}mast`, { stand: [0.95, 0.2], from: 0.9 });
    rail(M, -1.35, -1.35, -1.35, 1.35, top), rail(M, -1.35, -1.35, 0.65, -1.35, top), rail(M, -1.35, 1.35, 0.65, 1.35, top);
    M.box(-0.1, top - 1.1, 0, 0.5, 0.5, 8.6, 'metal');
    M.loot(-0.95, -0.95, top + 0.02);
    for (const s of [-1, 1]) {
      const heel = [-0.7, 1.6, s * 1.5], head = [-12.6, 9.6, s * 3];
      M.box(-0.7, 0.9, s * 1.5, 0.5, 0.75, 0.5, 'hall_dark', { collide: false });
      M.beam(heel, head, 0.36, 0.36, 'hall_white');
      M.beam([-0.1, top - 0.8, s * 4], head, 0.05, 0.05, 'hall_dark', { collide: false });
      M.beam([head[0] + 0.1, head[1] - 0.2, head[2]], [head[0] + 0.1, 3.6, head[2]], 0.05, 0.05, 'hall_dark', { collide: false });
      M.box(head[0] + 0.1, 3.2, head[2], 0.24, 0.45, 0.24, 'hazard', { collide: false });
      for (const q of [-1, 1]) M.beam([q * 0.3, 16.2, 0], [q * 5.2 + 0.6, 0.6, s * 6.7], 0.04, 0.04, 'hall_dark', { collide: false });
      M.cyl(-1.6, 0.15, s * 3.2, 0.4, 1.1, 'rust', { rx: PI / 2, sides: 12 });
      M.box(-1.6, 0, s * 3.2, 1.2, 0.34, 1.3, 'hall_dark'), M.box(-1.6, 0.34, s * 3.2 + 0.66, 0.5, 0.75, 0.12, 'hall_dark', { collide: false }), M.box(-1.6, 0.34, s * 3.2 - 0.66, 0.5, 0.75, 0.12, 'hall_dark', { collide: false });
    }
  });
  // the gangways to the quay, and the ladders up its side out of the sea
  for (const x of [-4.5, 19.5]) {
    for (let q = 0; q < 13; q++) b.box(x, D - 0.34 - q * 0.147, 6.8 + q * 0.42, 1.8, 0.3, 0.44, 'planks');
    for (const s of [-1, 1]) banister(b, [x + s * 0.92, D - 0.05, 6.8], [x + s * 0.92, D - 1.8, 11.9]);
  }
  const port = b.sub(0, 0, 0, 0);
  for (const x of [-32, 5]) seaLadder(port, ladders, x, -wideAt(HIGH, x) - 0.12, D, 'The ship, from the sea', { on: 1.5 });
}

// The quay: rails for the crane, a painted edge, bollards, tyres down its face, tall lamps, steps cut in it down to the water and ladders out of it
export function quay(b, ladders, { x0, x1, face, clear = [] }) {
  const m = (x0 + x1) / 2, w = x1 - x0, open = (x, r = 1) => clear.every(([a, c]) => x < a - r || x > c + r);
  b.box(m, 0.05, face + 0.35, w, 0.03, 0.5, 'hazard', { collide: false });
  b.box(m, -0.35, face + 0.12, w, 0.42, 0.3, 'concrete');
  for (let x = x0 + 4; x <= x1 - 4; x += 12) {
    b.cyl(x, 0.05, face + 1.1, 0.24, 0.5, 'hall_dark', { sides: 10 }), b.cyl(x, 0.55, face + 1.1, 0.36, 0.14, 'hall_dark', { sides: 10 });
    if (open(x + 6)) for (const q of [-0.5, 0.5]) b.cyl(x + 6 + q, -1.7, face - 0.16, 0.5, 0.26, 'rubber', { rx: PI / 2, sides: 12, collide: false });
  }
  const sea = b.sub(0, 0, 0, -2 - b.y0);
  for (let x = x0 + 10, k = 1; x < x1 - 4; x += 32, k++) seaLadder(sea, ladders, x, face - 0.08, b.y0 + 2.05, `The quay, ladder ${k}`);
}
