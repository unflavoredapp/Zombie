// Harrow Cross, the game's map: 96 m by 80 of a dry market town where two streets meet, shelled some years ago and never put right. Every mode is
// played on it (shared/arena.js).
//
//   - The one side comes in at the south-west, in the carters' yard; the other at the north, behind the grain hall.
//   - A is the courtyard of the houses in the north-west: come at from West Street through a gap in its wall or through the end house, and from
//     the Cross road by the gate at its foot.
//   - B is a shelled block in the middle of the town: broken walls to crouch behind, open on every side.
//   - The grain hall stands between the north street and the crossing: the quick way down for the defenders, with a loading yard beside it.
//   - The Long Walk, a covered way with windows onto South Street, runs the length of the south side: the quiet way round to B.
//
// The streets lie level. Five of the houses can be gone into and have an upstairs, a stair up to it and windows with glass in them to shoot from:
// the corner house, the end house and the tall house by A, the offices over the loading yard, and the house at the east end of B. x runs west to east, z north (-) to south (+).
import { mulberry32 } from './rng.js';
import { CARS } from './cars.js';

export const HARROW = { hx: 48, hz: 40, name: 'Harrow Cross' };
const { PI, floor, min, max, abs } = Math;
export const UP = 3.5; // m: the floor of the second storey
const seen = { collide: false };
const WALLS = ['town_sand', 'town_clay', 'town_pale', 'town_sand', 'town_ochre'];
const SHUT = ['shut_green', 'shut_blue', 'shut_brown', 'shut_green'];

export function harrow({ B, lights, LEVEL }) {
  const rng = mulberry32(0x4a7c15), R = (a = 1, b = 0) => b + rng() * (a - b), pick = (l) => l[floor(rng() * l.length)];
  const lamp = (x, z, y = 3) => lights.push({ x, y: LEVEL + y, z, kind: 'lamp' });
  let seed = 100;
  const prop = (type, x, z, ry = 0) => B.prop(type, x, z, ry, { seed: seed++, ly: 0 });

  // a car left where it stood (shared/cars.js)
  const cars = [];
  const car = (model, x, z, ry, paint = 'white') => {
    cars.push({ model, x, y: LEVEL + 0.02, z, ry, paint });
    const b = B.sub(x, z, ry);
    for (const [w, y0, y1, z0, z1] of CARS[model]) b.solid(0, y0, (z0 + z1) / 2, w * 2, y1 - y0, z1 - z0, 'metal');
  };

  // ---------------------------------------------------------------- what is underfoot: the yards of trodden earth, the streets laid over them
  B.box(0, -0.2, 0, 100, 0.21, 84, 'town_earth', seen);
  const street = (x0, z0, x1, z1) => {
    B.box((x0 + x1) / 2, -0.1, (z0 + z1) / 2, x1 - x0, 0.125, z1 - z0, 'town_road', seen);
    // two worn tracks down it, and the kerb stones along it
    const alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0, W = alongX ? z1 - z0 : x1 - x0;
    for (const s of [-1, 1]) {
      if (alongX) B.box((x0 + x1) / 2, 0, (z0 + z1) / 2 + s * 0.85, L, 0.03, 0.5, 'town_track', seen), B.box((x0 + x1) / 2, 0, (z0 + z1) / 2 + s * (W / 2 - 0.12), L, 0.09, 0.24, 'step', seen);
      else B.box((x0 + x1) / 2 + s * 0.85, 0, (z0 + z1) / 2, 0.5, 0.03, L, 'town_track', seen), B.box((x0 + x1) / 2 + s * (W / 2 - 0.12), 0, (z0 + z1) / 2, 0.24, 0.09, L, 'step', seen);
    }
  };
  street(-20, -40, -12, 40);
  street(-48, -6, -20, 3);
  street(-12, -6, 48, 4);
  street(-12, 24, 41, 31);
  street(-12, -40, 48, -34);
  street(41, -34, 48, -6);
  street(41, 4, 48, 40);

  // ---------------------------------------------------------------- how things are built
  // what a front has on it: along side n (0 north, 1 south, 2 west, 3 east) of a house, windows with shutters by the storey, a door now and then
  const front = (x0, z0, x1, z1, h, n, bare = false) => {
    const alongX = n < 2, L = alongX ? x1 - x0 : z1 - z0, out = n % 2 ? 1 : -1;
    const f = (a, y, o, w, hh, t, mat) => {
      const px = alongX ? x0 + a : (n === 2 ? x0 : x1) + out * (o + t / 2), pz = alongX ? (n === 0 ? z0 : z1) + out * (o + t / 2) : z0 + a;
      B.box(px, y, pz, alongX ? w : t, hh, alongX ? t : w, mat, seen);
    };
    f(L / 2, 0, 0, L, 0.55, 0.06, 'step');
    const k = max(1, floor(L / 3.2)), step = L / k, mat = pick(SHUT);
    for (let i = 0; i < k; i++) {
      const a = (i + 0.5) * step;
      if (!bare && R() < 0.24) {
        f(a, 0, 0, 1.4, 2.4, 0.08, 'step');
        f(a, 0, 0.05, 1.08, 2.2, 0.05, mat);
      } else if (!bare && R() < 0.5) window_(f, a, 1.2, mat);
      for (let y = 4; y + 1.9 < h; y += 3) if (R() < 0.72) window_(f, a, y, mat);
    }
    if (R() < 0.6) f(R(L - 0.5, 0.5), 0.2, 0.02, 0.1, h - 0.4, 0.1, 'metal'); // (a rainpipe)
    worn(f, L, h);
  };
  // what the years and the shells have done to a wall: the render off the bricks in patches, old bills, a cable, the box of a cooler
  const worn = (f, L, h) => {
    for (let n = floor(L / 5) + 1; n > 0; n--) {
      const a = R(L - 1.4, 1.4), y = R() < 0.6 ? 0.5 : R(h - 2.4, 1), k = 3 + floor(R(4));
      for (let i = 0; i < k; i++) f(min(L - 0.5, max(0.5, a + R(1.1, -1.1))), max(0.3, y + R(0.9, -0.2)), 0, R(1.1, 0.4), R(0.75, 0.25), 0.025 + i * 0.002, 'town_brick');
    }
    if (R() < 0.4) for (let i = 0, a = R(L - 2.4, 0.6); i < 3; i++) f(a + i * 0.72, 1.35 + R(0.12), 0, 0.6, 0.85, 0.03, pick(['town_pale', 'shut_red', 'lime_blue', 'town_ochre']));
    if (R() < 0.5) f(L / 2, 3.25, 0, L - 0.4, 0.05, 0.05, 'dark');
    if (R() < 0.45) {
      const a = R(L - 1, 1), y = 3.45;
      f(a, y, 0, 0.85, 0.55, 0.42, 'metal');
      f(a, y + 0.08, 0.42, 0.5, 0.4, 0.02, 'dark');
    }
  };
  const window_ = (f, a, y, mat) => {
    f(a, y, 0, 0.92, 1.2, 0.03, 'dark');
    f(a, y - 0.12, 0, 1.2, 0.12, 0.16, 'step');
    f(a, y + 1.2, 0, 1.12, 0.14, 0.08, 'step');
    if (R() < 0.3) return; // (its shutters gone)
    const open = R() < 0.55;
    for (const s of [-1, 1]) f(open ? a + s * 0.72 : a + s * 0.24, y, open ? 0 : 0.03, 0.46, 1.2, 0.05, mat);
  };
  // a flat roof with a low wall round it, and what stands on such roofs
  const roof = (x0, z0, x1, z1, h, mat) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B.box(cx, h - 0.02, cz, w, 0.06, d, 'town_roof', seen);
    for (const s of [-1, 1]) {
      B.box(cx, h, cz + s * (d / 2 - 0.15), w, 0.7, 0.3, mat, seen);
      B.box(cx + s * (w / 2 - 0.15), h, cz, 0.3, 0.7, d - 0.6, mat, seen);
      B.box(cx, h + 0.7, cz + s * (d / 2 - 0.15), w + 0.12, 0.1, 0.44, 'step', seen);
      B.box(cx + s * (w / 2 - 0.15), h + 0.7, cz, 0.44, 0.1, d - 0.5, 'step', seen);
    }
    if (w < 5 || d < 5) return;
    const k = R(), px = cx + R(w / 4, -w / 4), pz = cz + R(d / 4, -d / 4);
    if (k < 0.35) {
      // a tank on its legs
      for (const a of [-0.7, 0.7]) for (const b of [-0.7, 0.7]) B.box(px + a, h, pz + b, 0.12, 1.2, 0.12, 'metal', seen);
      B.cyl(px, h + 1.2, pz, 1.15, 1.7, 'rust', { sides: 12, collide: false });
      B.cone(px, h + 2.9, pz, 1.25, 0.5, 'tin_rust', 12);
    } else if (k < 0.65) {
      B.box(px, h, pz, 2.6, 2.1, 2.4, mat, seen); // the head of the stair
      B.box(px, h + 2.1, pz, 2.9, 0.14, 2.7, 'step', seen);
      B.box(px, h, pz + 1.21, 0.9, 1.8, 0.06, 'shut_brown', seen);
    } else for (let i = 0; i < 3; i++) B.box(px + i * 1.1 - 1.1, h, pz, 0.8, 0.5, 1.1, i % 2 ? 'tin' : 'metal', seen);
  };
  // a house that is only its outside. sides: which fronts are looked at, of 'nswe'
  const house = (x0, z0, x1, z1, h, sides = '', mat = pick(WALLS)) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    // (round the town they are solid. In it they are four walls and a dark room, for whoever makes himself a door)
    if (max(abs(x0), abs(x1)) > HARROW.hx || max(abs(z0), abs(z1)) > HARROW.hz) B.box(cx, -0.3, cz, w, h + 0.3, d, mat);
    else {
      for (const s of [-1, 1]) B.box(cx, 0, cz + s * (d / 2 - 0.2), w, h, 0.4, mat), B.box(cx + s * (w / 2 - 0.2), 0, cz, 0.4, h, d - 0.8, mat);
      B.box(cx, h - 0.3, cz, w - 0.8, 0.3, d - 0.8, mat);
      B.box(cx, 3.2, cz, w - 0.8, 0.2, d - 0.8, 'planks');
      B.box(cx, -0.1, cz, w - 0.8, 0.14, d - 0.8, 'planks', seen);
      B.roofSpan(cx, cz, w / 2, d / 2, 3.2, 0.3);
      for (let k = 1; k < w / 9; k++) B.box(x0 + (k * w) / Math.ceil(w / 9), 0, cz, 0.3, 3.2, d - 0.8, 'town_pale');
      prop('crate', cx + 0.6, z0 + 1, 0.2);
      if (w > 7) prop('shelf', cx - w / 4, z1 - 0.8, PI);
    }
    for (const s of sides) front(x0, z0, x1, z1, h, 'nswe'.indexOf(s));
    roof(x0, z0, x1, z1, h, mat);
  };
  // a wall with ways through it: [along, width, sill, top]. frame: what they are edged with
  // (a fifth: glass in it. ly: what it stands on)
  const wall = (x0, z0, x1, z1, h, mat, ways = [], t = 0.4, frame = 'wood', ly = 0) => {
    B.wall(x0, z0, x1, z1, h, t, mat, ways.map(([at, w, y0, y1, glass]) => ({ at, w, y0, y1, glass: !!glass })), ly);
    const alongX = z0 === z1;
    for (const [at, w, y0, y1] of ways) {
      const b = (a, y, len, hh, tt) => B.box(alongX ? x0 + at + a : x0, y + ly, alongX ? z0 : z0 + at + a, alongX ? len : tt, hh, alongX ? tt : len, frame, seen);
      for (const s of [-1, 1]) b(s * (w / 2 + 0.06), y0, 0.16, y1 - y0, t + 0.12);
      b(0, y1, w + 0.4, 0.18, t + 0.14);
      if (y0 > 0) b(0, y0 - 0.08, w + 0.3, 0.1, t + 0.24);
    }
  };
  // a house one goes through: its four walls (ways: { n, s, w, e }), a floor, and the storey over it. o: sides: which are looked at; stair: where it begins
  // and which way it goes up; up: the windows upstairs, m along each side
  const shell = (x0, z0, x1, z1, top, mat, ways, o = {}) => {
    const h = o.h || 3.2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    wall(x0, z0 + 0.2, x1, z0 + 0.2, h, mat, ways.n);
    wall(x0, z1 - 0.2, x1, z1 - 0.2, h, mat, ways.s);
    wall(x0 + 0.2, z0 + 0.4, x0 + 0.2, z1 - 0.4, h, mat, ways.w?.map(([a, ...q]) => [a - 0.4, ...q]));
    wall(x1 - 0.2, z0 + 0.4, x1 - 0.2, z1 - 0.4, h, mat, ways.e?.map(([a, ...q]) => [a - 0.4, ...q]));
    B.box(cx, -0.1, cz, w - 0.7, 0.14, d - 0.7, o.floor || 'planks', seen);
    // the storey over it: its floor, open where the stair comes up, its walls with their windows, and the roof
    const { up, stair } = o, [ax, az, dx, dz] = stair, n = 9, D = 0.5, W = 1.3, hy = UP / n;
    const hole = dx ? [min(ax, ax + dx * n * D), az - W / 2, max(ax, ax + dx * n * D), az + W / 2] : [ax - W / 2, min(az, az + dz * n * D), ax + W / 2, max(az, az + dz * n * D)];
    const [a, b, c, e] = hole;
    for (const [p, q, r, s] of [[x0, z0, x1, b], [x0, e, x1, z1], [x0, b, a, e], [c, b, x1, e]]) if (r - p > 0.02 && s - q > 0.02) {
      B.box((p + r) / 2, h, (q + s) / 2, r - p, UP - h, s - q, mat);
      B.box((p + r) / 2, UP - 0.005, (q + s) / 2, max(0.02, r - p), 0.02, max(0.02, s - q), 'planks', seen);
      B.box((p + r) / 2, h - 0.03, (q + s) / 2, r - p, 0.04, s - q, 'town_pale', seen);
    }
    B.roofSpan(cx, cz, w / 2, d / 2, h, 0.3);
    const F = top - 0.3 - UP, wins = (l = []) => l.map((at) => [at, 1.5, 1, 2.2, 1]);
    wall(x0, z0 + 0.2, x1, z0 + 0.2, F, mat, wins(up.n), 0.4, 'wood', UP);
    wall(x0, z1 - 0.2, x1, z1 - 0.2, F, mat, wins(up.s), 0.4, 'wood', UP);
    wall(x0 + 0.2, z0 + 0.4, x0 + 0.2, z1 - 0.4, F, mat, wins(up.w?.map((q) => q - 0.4)), 0.4, 'wood', UP);
    wall(x1 - 0.2, z0 + 0.4, x1 - 0.2, z1 - 0.4, F, mat, wins(up.e?.map((q) => q - 0.4)), 0.4, 'wood', UP);
    B.box(cx, top - 0.3, cz, w, 0.3, d, mat);
    B.roofSpan(cx, cz, w / 2, d / 2, top - 0.3, 0.3);
    for (let k = 1; k < w / 2.4; k++) B.box(x0 + (k * w) / Math.ceil(w / 2.4), top - 0.48, cz, 0.16, 0.18, d - 0.8, 'wood', seen);
    // a course of stone where the one storey ends and the other begins, on the sides that are looked at, and shutters by the windows
    const shut = pick(SHUT);
    for (const k of o.sides || '') {
      const s = 'nswe'.indexOf(k), alongX = s < 2, out = s % 2 ? 1 : -1, at = alongX ? (s ? z1 : z0) : s === 3 ? x1 : x0;
      B.box(alongX ? cx : at + out * 0.05, h + 0.05, alongX ? at + out * 0.05 : cz, alongX ? w + 0.2 : 0.1, 0.2, alongX ? 0.1 : d + 0.2, 'step', seen);
      for (const q of up[k] || []) for (const v of [-1, 1]) {
        const g = (alongX ? x0 : z0) + q + v * 1.14;
        if (v > 0 && R() < 0.6) {
          // (a box of something growing on the sill)
          const bx = (alongX ? x0 : z0) + q;
          B.box(alongX ? bx : at + out * 0.17, UP + 0.72, alongX ? at + out * 0.17 : bx, alongX ? 1.2 : 0.26, 0.2, alongX ? 0.26 : 1.2, 'wood', seen);
          for (let i = 0; i < 5; i++) B.box(alongX ? bx - 0.46 + i * 0.23 : at + out * 0.17, UP + 0.88, alongX ? at + out * 0.17 : bx - 0.46 + i * 0.23, 0.2, R(0.24, 0.1), 0.2, i % 3 ? 'leaves' : 'shut_red', { ry: R(PI), collide: false });
        }
        B.box(alongX ? g : at + out * 0.04, UP + 0.96, alongX ? at + out * 0.04 : g, alongX ? 0.66 : 0.06, 1.26, alongX ? 0.06 : 0.66, shut, seen);
      }
      for (const [q, wd, lo] of ways[k] || []) if (!lo && R() < 0.8) {
        // (an awning over the door, on two iron arms)
        const bx = (alongX ? x0 : z0) + q, c0 = pick(['shut_red', 'shut_green', 'shut_blue', 'town_ochre']);
        for (let i = 0; i < 6; i++) B.box(alongX ? bx - (wd + 0.6) / 2 + ((i + 0.5) * (wd + 0.6)) / 6 : at + out * 0.55, 2.72, alongX ? at + out * 0.55 : bx - (wd + 0.6) / 2 + ((i + 0.5) * (wd + 0.6)) / 6, alongX ? (wd + 0.6) / 6 : 1.1, 0.07, alongX ? 1.1 : (wd + 0.6) / 6, i % 2 ? 'town_pale' : c0, seen);
        for (const v of [-1, 1]) B.box(alongX ? bx + v * (wd / 2 + 0.28) : at + out * 0.5, 2.62, alongX ? at + out * 0.5 : bx + v * (wd / 2 + 0.28), alongX ? 0.04 : 1, 0.05, alongX ? 1 : 0.04, 'metal', seen);
      }
      const L = alongX ? w : d;
      worn((p, y, off, ww, hh, t, m) => {
        // (not over a door or a window)
        if ((ways[k] || []).some(([q, wd, lo, hi]) => abs(p - q) < (wd + ww) / 2 + 0.1 && y < hi + 0.1 && y + hh > lo - 0.1) || (up[k] || []).some((q) => abs(p - q) < 1.6 + ww / 2 && y + hh > UP + 0.7) || (hh < 0.2 && ways[k])) return;
        B.box(alongX ? x0 + p : at + out * (off + t / 2), y, alongX ? at + out * (off + t / 2) : z0 + p, alongX ? ww : t, hh, alongX ? t : ww, m, seen);
      }, L, top);
    }
    // inside: the lower part of the walls painted, a skirting, cloth by the windows upstairs, the bricks showing here and there
    const tint = pick(['lime_blue', 'shut_green', 'town_ochre', 'shut_red', 'town_clay']), cloth = pick(['shut_red', 'shut_blue', 'town_ochre', 'lime_blue']);
    for (const [s, k] of [...'nswe'].entries()) {
      const alongX = s < 2, out = s % 2 ? 1 : -1, face = (alongX ? (s ? z1 : z0) : s === 3 ? x1 : x0) - out * 0.4, L = alongX ? w : d;
      const f = (p, y, off, ww, hh, t, m) => B.box(alongX ? x0 + p : face - out * (off + t / 2), y, alongX ? face - out * (off + t / 2) : z0 + p, alongX ? ww : t, hh, alongX ? t : ww, m, seen);
      for (const y of [0, UP]) {
        let at = 0.4;
        const gaps = y ? [] : (ways[k] || []).filter((q) => q[2] === 0).map(([q, wd]) => [q - wd / 2 - 0.14, q + wd / 2 + 0.14]).sort((p, q) => p[0] - q[0]);
        for (const [g0, g1] of [...gaps, [L - 0.4, L]]) {
          if (g0 - at > 0.05) f((at + g0) / 2, y, 0, g0 - at, 0.86, 0.02, tint), f((at + g0) / 2, y, 0.02, g0 - at, 0.12, 0.02, 'wood'), f((at + g0) / 2, y + 0.84, 0.02, g0 - at, 0.05, 0.02, 'wood');
          at = g1;
        }
      }
      for (const q of up[k] || []) {
        f(q, UP + 2.42, 0.06, 2.5, 0.05, 0.05, 'wood');
        for (const v of [-1, 1]) if (R() < 0.85) for (let i = 0; i < 3; i++) f(q + v * (0.86 + i * 0.15), UP + 0.75 + R(0.12), 0.05 + (i % 2) * 0.03, 0.17, 1.66, 0.04, cloth);
      }
      for (let i = 0; i < L / 5; i++) {
        const p = R(L - 1.2, 1.2), y = R() < 0.5 ? 1.5 : UP + 1.5;
        if ([...(y > 3 ? (up[k] || []).map((q) => [q, 1.5]) : ways[k] || [])].some(([q, wd]) => abs(q - p) < wd / 2 + 1.1)) continue;
        if (R() < 0.5) (f(p, y, 0, 0.9, 0.66, 0.04, 'wood'), f(p, y + 0.06, 0.04, 0.78, 0.54, 0.01, pick(['town_pale', 'shut_blue', 'town_ochre', 'shut_green'])), f(p + 0.12, y + 0.14, 0.05, 0.3, 0.3, 0.01, pick(['shut_red', 'dark', 'lime_blue'])));
        else for (let j = 0; j < 4; j++) f(p + R(0.5, -0.5), y + R(0.5, -0.3), 0, R(0.7, 0.3), R(0.4, 0.16), 0.02 + j * 0.002, 'town_brick');
      }
    }
    // a lamp on its flex in each room, and rugs
    for (const [y, top_] of [[h - 0.03, h], [top - 0.3, top]]) for (const s_ of w > 12 ? [-0.3, 0, 0.3] : [0]) {
      B.box(cx + s_ * w, y - 0.75, cz, 0.025, 0.75, 0.025, 'dark', seen);
      B.cyl(cx + s_ * w, y - 0.92, cz, 0.26, 0.17, 'shut_green', { sides: 10, collide: false });
      B.cyl(cx + s_ * w, y - 0.95, cz, 0.12, 0.05, 'hall_glow', { sides: 8, collide: false });
      const rug = pick(['shut_red', 'shut_blue', 'town_ochre', 'shut_green']), base = top_ === h ? 0.04 : UP + 0.015, rw = min(3.4, w - 3), rd = min(2.2, d - 3.4);
      B.box(cx + s_ * w, base, cz, rw, 0.012, rd, rug, seen);
      B.box(cx + s_ * w, base + 0.004, cz, rw - 0.4, 0.012, rd - 0.4, 'town_pale', seen);
      B.box(cx + s_ * w, base + 0.008, cz, rw - 0.6, 0.012, rd - 0.6, rug, seen);
    }
    // the stair, its rail, and the rail round the well
    for (let k = 0; k < n; k++) B.box(ax + dx * (k + 0.5) * D, 0, az + dz * (k + 0.5) * D, dx ? D : W, (k + 1) * hy, dx ? W : D, k % 2 ? 'wood' : 'planks');
    const side = dx ? (az > cz ? b : e) : ax > cx ? a : c;
    const rail = (x, z, ww, dd) => (B.box(x, UP, z, ww, 0.95, dd, 'planks'), B.box(x, UP + 0.95, z, ww + 0.06, 0.06, dd + 0.06, 'wood', seen));
    if (dx) rail((a + c) / 2, side, c - a, 0.1), rail(ax, az, 0.1, W);
    else rail(side, (b + e) / 2, 0.1, e - b), rail(ax, az, W, 0.1);
    stairs.push({ a: [ax - dx * 0.75, az - dz * 0.75], b: [ax + dx * (n * D + 0.8), az + dz * (n * D + 0.8)], hw: W / 2 });
    lamp(cx - w / 4, cz, UP + 2.1); lamp(cx + w / 4, cz, UP + 2.1);
    roof(x0, z0, x1, z1, top, mat);
  };
  const stairs = [];
  // what stands upstairs
  const upProp = (type, x, z, ry = 0) => B.prop(type, x, z, ry, { seed: seed++, ly: UP });
  const upLow = (x, z, w, d, h = 1.05) => (B.box(x, UP, z, w, h, d, 'town_clay'), B.box(x, UP + h, z, w + 0.1, 0.07, d + 0.1, 'step', seen));
  // a wall the shells have been at: a metre a step, each as high as it says (0: gone)
  const ruin = (x0, z0, alongX, heights, mat = 'town_brick', t = 0.5) => {
    heights.forEach((h, i) => {
      if (!h) return;
      const x = alongX ? x0 + i + 0.5 : x0, z = alongX ? z0 : z0 + i + 0.5;
      B.box(x, -0.2, z, alongX ? 1 : t, h + 0.2, alongX ? t : 1, mat);
      if (h > 0.7) B.box(x + R(0.2, -0.2), h, z + R(0.06, -0.06), alongX ? R(0.7, 0.4) : t * 0.8, R(0.3, 0.12), alongX ? t * 0.8 : R(0.7, 0.4), mat, seen); // (bricks still standing on it)
    });
  };
  // what fell off them: flat enough to walk over
  const spill = (x, z, r) => {
    for (let i = 0; i < r * 9; i++) {
      const a = R(PI * 2), d = R(r) * 0.95;
      B.box(x + Math.cos(a) * d, -0.05, z + Math.sin(a) * d, R(0.42, 0.14), R(0.2, 0.1), R(0.3, 0.12), pick(['town_brick', 'town_brick', 'step', 'town_sand']), { ry: R(PI), collide: false });
    }
  };
  // a garden wall over the height of a head; a low one to crouch behind
  const screen = (x, z, w, d, h = 3, mat = 'town_clay') => (B.box(x, -0.2, z, w, h + 0.2, d, mat), B.box(x, h, z, w + 0.2, 0.14, d + 0.2, 'step', seen));
  const low = (x, z, w, d, h = 1.12) => (B.box(x, -0.2, z, w, h + 0.2, d, 'town_brick'), B.box(x, h, z, w + 0.12, 0.09, d + 0.12, 'step', seen));
  // a trader's stall: a counter under an awning
  const stall = (x, z, ry, cloth) => {
    const b = B.sub(x, z, ry);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 1.35, 0, sz * 0.8, 0.1, 2.3, 0.1, 'wood', seen);
    b.box(0, 2.3, 0, 3.1, 0.07, 2.1, cloth, seen);
    for (const s of [-1, 1]) b.box(0, 2.08, s * 1.05, 3.1, 0.24, 0.03, cloth, seen);
    b.box(0, 0, 0, 2.7, 0.98, 0.9, 'planks');
    for (let k = 0; k < 4; k++) b.box(-1 + k * 0.66, 0.98, 0, 0.56, 0.18, 0.7, 'wood', seen);
  };

  // ---------------------------------------------------------------- round the town: houses shoulder to shoulder, and more behind them
  for (const [z0, z1, s] of [[-49, -40, 's'], [40, 49, 'n']]) for (let x = -58; x < 58;) {
    const w = min(58 - x, R(13, 8));
    house(x, z0, x + w, z1, R(10.5, 6), s);
    x += w;
  }
  for (const [x0, x1, s] of [[-57, -48, 'e'], [48, 57, 'w']]) for (let z = -40; z < 40;) {
    const d = 40 - z < 15 ? 40 - z : R(12, 8);
    house(x0, z, x1, z + d, R(10.5, 6), s);
    z += d;
  }
  for (const [x, z, w, d, h] of [[-30, -62, 22, 14, 13], [14, -64, 30, 14, 11], [-70, 10, 16, 26, 12], [70, -12, 16, 30, 13], [20, 62, 34, 14, 12], [-34, 62, 20, 14, 15]]) B.box(x, 0, z, w, h, d, pick(WALLS), seen);
  // (a minaret of a chimney over the brickfield, to know north by)
  B.cyl(38, 0, -58, 1.9, 26, 'town_brick', { sides: 12, collide: false });
  B.cyl(38, 26, -58, 2.2, 0.9, 'step', { sides: 12, collide: false });

  // ---------------------------------------------------------------- A: the courtyard of the north-west
  house(-48, -40, -35, -30, 8.4, 'se', 'town_sand');
  // the corner house: from the north street, round behind the site
  shell(-35, -40, -20, -31, 7.2, 'town_pale', { e: [[3.4, 1.9, 0, 2.4], [6.8, 1.3, 0.95, 2.3]], s: [[4, 1.9, 0, 2.4], [9, 1.5, 0.95, 2.3]] }, { sides: 'es', stair: [-23.5, -38.9, -1, 0], up: { s: [4, 9, 12.5], e: [3, 6.2] } });
  screen(-27.6, -35.6, 0.4, 4.6, 3.1, 'town_pale');
  // the wall along West Street, and the gap a shell made in it
  ruin(-20.3, -31, false, [3.4, 3.4, 3.1, 2.2, 0.8], 'town_clay');
  ruin(-20.3, -22, false, [0.7, 1.9, 2.8, 3.4, 3.4], 'town_clay');
  // the end house: a passage through from West Street
  shell(-28.5, -17, -20, -9, 6.6, 'town_ochre', { e: [[3.2, 1.9, 0, 2.4], [6, 1.3, 0.95, 2.3]], w: [[5, 1.9, 0, 2.4], [2.2, 1.3, 0.95, 2.3]] }, { sides: 'ews', stair: [-21.9, -15.9, -1, 0], up: { e: [3, 6], w: [3, 6], s: [2.4], n: [2.2] } });
  house(-28.5, -9, -20, -6, 5, 's', 'town_ochre');
  shell(-48, -30, -42.5, -14, 7.2, 'town_clay', { e: [[3.5, 1.7, 0, 2.4], [7.6, 1.4, 0.95, 2.3, 1], [12, 1.7, 0, 2.4]] }, { sides: 'e', stair: [-46.9, -27, 0, 1], up: { e: [4, 9, 13.4] } });
  house(-48, -14, -38.6, -6, 6.2, 'nse', 'town_pale');
  house(-33.6, -11, -28.5, -6, 5.6, 'nsw', 'town_sand');
  // the gate at its foot
  for (const x of [-38.6, -33.6]) B.box(x + (x < -36 ? 0.3 : -0.3), 0, -6.4, 0.6, 3.2, 0.8, 'step');
  B.box(-36.1, 3.2, -6.4, 5, 0.6, 0.8, 'step', seen);
  // what is in it
  site(-35, -21);
  prop('well', -39.8, -17.6, 0.4);
  prop('crate', -33, -23.2, 0.2);
  prop('crate', -32.9, -18.6, 0.05);
  prop('barrel', -31.9, -23.6);
  prop('cart', -39.4, -26.6, 0.7);
  low(-28.6, -21.4, 0.55, 3.2);
  low(-37.2, -14.6, 2.8, 0.55);
  low(-25.6, -27.8, 2.6, 0.55);
  screen(-30.6, -27.2, 0.42, 3);
  stall(-24.4, -19.3, 0, 'shut_red');
  prop('crate', -31.6, -13.4, 0.3);
  lamp(-41.8, -22); lamp(-28, -29.6); lamp(-34.4, -10.4);
  // inside the two houses
  prop('table', -31, -34, 0.2);
  prop('shelf', -34.2, -33, PI / 2);
  prop('cabinet', -21.2, -39, -PI / 2);
  prop('crate', -33.7, -38.6, 0.1);
  prop('table', -25.8, -10.2, 0);
  prop('shelf', -47.1, -17.4, PI / 2); prop('crate', -43.6, -22.4, 0.2); lamp(-45.4, -22, 2.6);
  // ...and over them, and over the tall house by it
  upProp('table', -32.6, -37, 0.3); upProp('cabinet', -34.2, -34.4, PI / 2); upProp('crate', -24.4, -34.6, 0.2); upLow(-28.2, -34.4, 0.4, 2.4);
  upProp('crate_small', -27.4, -10, 0.2); upProp('crate', -24.6, -12.4, 0.4); upProp('shelf', -23, -9.8, PI);
  upProp('crate', -46.8, -18.6, 0.1); upProp('table', -46.6, -15.4, PI / 2); upLow(-44.4, -23.4, 1.9, 0.4); upProp('cabinet', -43.3, -29, -PI / 2);
  prop('crate_small', -21.4, -10.4, 0.4);
  lamp(-31, -36, 2.6); lamp(-23.6, -35, 2.6); lamp(-24.4, -13, 2.6);

  // ---------------------------------------------------------------- the grain hall, and the loading yard by it
  const HX0 = -12, HX1 = 14, HZ0 = -34, HZ1 = -8, HH = 6.4;
  wall(HX0, HZ0 + 0.25, HX1, HZ0 + 0.25, HH, 'town_brick', [[8, 3, 0, 3], [20, 3, 0, 3], [3, 1.6, 1, 2.6], [14, 2, 3.8, 5.4]], 0.5, 'step');
  wall(HX0, HZ1 - 0.25, HX1, HZ1 - 0.25, HH, 'town_brick', [[5, 3.4, 0, 3.4], [13, 3.4, 0, 3.4], [21, 3.4, 0, 3.4]], 0.5, 'step');
  wall(HX0 + 0.25, HZ0 + 0.5, HX0 + 0.25, HZ1 - 0.5, HH, 'town_brick', [[10, 2.6, 0, 2.8], [4, 1.6, 1, 2.6], [18, 1.6, 1, 2.6]], 0.5, 'step');
  wall(HX1 - 0.25, HZ0 + 0.5, HX1 - 0.25, HZ1 - 0.5, HH, 'town_brick', [[18.5, 2.8, 0, 2.8]], 0.5, 'step');
  B.box(1, -0.1, -21, 25, 0.14, 25, 'concrete', seen);
  B.box(1, HH, -21, 26, 0.4, 26, 'town_roof');
  B.roofSpan(1, -21, 13, 13, HH, 0.3);
  for (let x = -9; x <= 11; x += 5) B.box(x, HH - 0.45, -21, 0.3, 0.45, 25, 'wood', seen);
  for (const x of [-4, 6]) for (const z of [-28, -21, -14]) (B.box(x, 0, z, 0.6, HH - 0.45, 0.6, 'step'), B.box(x, 0, z, 0.8, 0.4, 0.8, 'step', seen));
  // its roof: a parapet, a row of lights, a tank
  for (const s of [-1, 1]) (B.box(1, HH + 0.4, -21 + s * 12.8, 26, 0.6, 0.4, 'town_brick', seen), B.box(1 + s * 12.8, HH + 0.4, -21, 0.4, 0.6, 25.2, 'town_brick', seen));
  for (let k = 0; k < 4; k++) (B.box(-7 + k * 5.4, HH + 0.4, -23, 2.6, 0.9, 9, 'town_pale', seen), B.box(-7 + k * 5.4, HH + 1.3, -23, 2.7, 0.08, 9.1, 'glass', seen));
  B.cyl(9.5, HH + 0.4, -12, 1.7, 2.4, 'rust', { sides: 14, collide: false });
  // sacks, crates and a truck being loaded when it happened
  car('pickup', 1, -24.4, 0.08, 'green');
  prop('military_crate', -8.6, -13, 0.1);
  prop('crate', -8.8, -26.8, 0.1); prop('crate', -7.6, -27, 0.3);
  prop('pallet', 10.6, -28.6, 0.2); prop('crate', 10.8, -20, 0); prop('crate', 10.9, -21.2, 0.12);
  prop('barrel', -10.8, -32.4); prop('barrel', -10.2, -31.5);
  prop('sandbags', 1.4, -12.2, 0);
  for (const [x, z] of [[-4, -31], [6, -31], [-4, -18], [6, -18], [1, -10]]) lamp(x, z, 4.6);
  // the offices along the street, whole: from the north street or the lane, through to the yard
  shell(14, -34, 40.6, -21, 7.4, 'town_pale', { n: [[8, 1.9, 0, 2.4], [3.4, 1.4, 0.95, 2.3, 1], [21.6, 1.4, 0.95, 2.3, 1]], s: [[13, 2.2, 0, 2.5], [4, 1.5, 0.95, 2.3, 1], [18.4, 1.5, 0.95, 2.3, 1]], e: [[5, 1.9, 0, 2.4]] }, { sides: 'nse', stair: [30.9, -32.9, -1, 0], up: { n: [3.4, 8, 21.6], s: [4, 8.6, 13, 18.4], e: [4, 8.6] } });
  wall(23.4, -33.6, 23.4, -21.4, 3.2, 'town_pale', [[4.6, 1.4, 0, 2.3], [9.6, 1.4, 0, 2.3]], 0.24);
  wall(32.6, -33.6, 32.6, -21.4, 3.2, 'town_pale', [[7, 1.6, 0, 2.3]], 0.24);
  wall(20.6, -33.6, 20.6, -21.4, 3.6, 'town_pale', [[8.4, 1.6, 0, 2.3]], 0.24, 'wood', UP);
  wall(33.4, -33.6, 33.4, -21.4, 3.6, 'town_pale', [[9.2, 1.6, 0, 2.3], [3, 1.4, 0, 2.3]], 0.24, 'wood', UP);
  for (const [x, z, ry] of [[17.4, -25, 0], [17.6, -29.6, PI], [36.4, -24.4, 0], [27.6, -26.6, PI / 2]]) (prop('office_desk', x, z, ry), prop('office_chair', x + 0.2, z + (ry ? -1 : 1), ry + PI));
  prop('filing_cabinet', 14.9, -27.4, PI / 2); prop('filing_cabinet', 14.9, -28.2, PI / 2); prop('bookshelf', 33.2, -31.8, PI / 2); prop('crate', 38.6, -32.4, 0.2);
  for (const [x, z, ry] of [[17, -31, PI], [24, -28, PI / 2], [29.6, -27.4, PI / 2], [37, -31.4, PI]]) (upProp('office_desk', x, z, ry), upProp('office_chair', x + 0.9, z + 0.3, ry));
  upLow(27, -25.2, 2.4, 0.4); upLow(36.6, -26.4, 0.4, 2.2); upLow(17.4, -25.4, 2, 0.4); upProp('filing_cabinet', 32.8, -26.4, -PI / 2); upProp('bookshelf', 14.8, -24.8, PI / 2); upProp('crate', 34.6, -22.4, 0.2);
  lamp(18.6, -27.4, 2.6); lamp(28, -26, 2.6); lamp(36.6, -28, 2.6); lamp(27, -27.4, UP + 2.4);
  B.box(27, 7.5, -27.5, 6, 2.4, 5, 'shut_red', seen);
  house(36.6, -21, 40.6, -13, 6.4, 'wes', 'town_sand');
  // the yard: open to the Cross road and, round the corner house, to the east lane
  low(17.6, -8.2, 7, 0.5, 1.2);
  low(33.6, -8.2, 6, 0.5, 1.2);
  prop('shipping_container', 21.6, -17.2, PI / 2 + 0.06);
  car('suv_a', 31.6, -17, 0.5);
  prop('crate', 27, -12, 0.15); prop('crate', 26, -12.3, 0.4);
  prop('pallet', 16.2, -11, 0.2);
  prop('dumpster', 34.6, -11.4, 0.1);
  screen(38.8, -9.4, 0.42, 2.6);
  lamp(15, -19.6); lamp(36, -14, 3);

  // ---------------------------------------------------------------- B: the shelled block
  // what is left of a house on its west half
  ruin(-7, 7, true, [2.6, 2.9, 2.2, 1.2, 0, 0, 0.9, 1.8, 2.7, 3.1, 3, 2.4, 1.1, 0.6]);
  ruin(-7, 7, false, [2.6, 2.8, 2.2, 1.1, 0.7, 0, 0, 0, 0.9, 1.9, 2.7, 2.9, 2.2, 1.4]);
  ruin(-7, 21, true, [1.4, 2.2, 2.6, 2.4, 1.2, 0, 0, 0, 1.1, 2, 2.8, 2.9, 2.2, 1.2]);
  ruin(7, 7, false, [0.6, 0.9, 1.6, 0, 0, 0, 1.1, 1.9, 2.4, 1.3, 0.8, 0, 0, 1.2]);
  ruin(-1.4, 11.5, false, [1.1, 2, 2.6, 2.3, 1.2]);
  ruin(-7, 14.2, true, [1.2, 1.1, 0.8]);
  B.box(-4.6, 2.72, 8.9, 4.2, 0.22, 3.6, 'planks', { rx: 0.42, collide: false }); // (a floor hanging)
  prop('rubble_pile', 3.4, 17.6, 0.6);
  spill(-4, 17, 2.2); spill(2, 9.6, 1.8); spill(8.4, 11.2, 1.6);
  // the open half, where the bomb goes: low pieces of wall all about
  site(24, 14);
  ruin(14, 8, true, [1.2, 2.1, 2.7, 1.3, 0, 0, 0, 0, 1, 1.2, 1.1, 0, 0, 0, 0, 1.2, 2.4, 2.8, 2.2]);
  ruin(14, 8, false, [1.2, 1.1, 0, 0, 0, 0, 1.2, 1.2, 0, 0, 0, 1, 1.2]);
  ruin(14, 21, true, [1.1, 1.2, 0, 0, 0, 2.2, 2.7, 2.1, 1.1, 0, 0, 0, 0, 1.1, 1.2, 1.1, 0, 0]);
  ruin(20, 11.4, false, [1.1, 1.2, 1.1]);
  ruin(28.4, 14.8, false, [1.1, 1.2, 1.2]);
  ruin(22.4, 17.8, true, [1.1, 1.1, 1.2]);
  ruin(24.6, 10.6, true, [1.2, 1.1]);
  prop('crate', 26.2, 12.2, 0.2); prop('barrel', 21.6, 16.2);
  car('coupe', 31.6, 17.8, 0.5, 'red');
  spill(17, 11, 1.8); spill(26.5, 19, 2); spill(31, 11, 1.7);
  prop('streetlight', 11, 5.4, 0);
  // a house left standing at its east end, round which the lane goes
  shell(34, 8.6, 40.4, 20.6, 7.2, 'town_clay', { w: [[4.6, 1.8, 0, 2.4], [8.6, 1.5, 0.95, 2.3, 1]], e: [[2.8, 1.7, 0, 2.4]], n: [[1.8, 1.3, 0.95, 2.3, 1]], s: [[2, 1.3, 0.95, 2.3, 1]] }, { sides: 'nswe', stair: [39.3, 19, 0, -1], up: { w: [2.4, 6, 9.6], e: [2.6], n: [2, 4.6], s: [2.4] } });
  prop('table', 35.4, 18.6, 0.1); prop('shelf', 34.8, 10.4, PI / 2); prop('crate', 36.6, 9.6, 0.2); lamp(37, 14, 2.6);
  upProp('crate', 34.9, 12.8, 0.1); upProp('table', 36, 19.4, 0); upLow(36.8, 16.4, 0.4, 2); upProp('cabinet', 39.6, 9.6, -PI / 2);
  lamp(12.4, 14); lamp(33.4, 21.6);

  // ---------------------------------------------------------------- the carters' yard, where the south-west comes in
  house(-48, 3, -20, 13.4, 7.8, 'nse', 'town_sand');
  wall(-20.3, 13.4, -20.3, 40, 3.4, 'town_clay', [[15.6, 6, 0, 3.4], [6, 1.9, 0, 2.4]], 0.5, 'step');
  prop('cart', -25.4, 17.6, 0.6); prop('cart', -43.6, 17, 1.8);
  prop('hay_square', -30, 17.2, 0.1); prop('hay_square', -31.4, 17.4, 0.3);
  prop('crate', -23.6, 36.6, 0.2); prop('barrel', -22.4, 37.4);
  prop('well', -30.6, 24, 0);
  low(-25.6, 24, 0.55, 3.4);
  stall(-37, 16, 0, 'shut_green');
  lamp(-46, 24); lamp(-22, 22); lamp(-34, 38.6);

  // ---------------------------------------------------------------- South Street, and the Long Walk down its side
  const WZ0 = 31, WZ1 = 38;
  wall(-12, WZ0, 41, WZ0, 3.4, 'town_pale', [[5, 1.6, 0.95, 2.5], [9.5, 2.4, 0, 2.6], [15, 1.6, 0.95, 2.5], [20.5, 1.6, 0.95, 2.5], [26.5, 2.4, 0, 2.6], [32.5, 1.6, 0.95, 2.5], [38, 1.6, 0.95, 2.5], [43.5, 2.4, 0, 2.6], [49, 1.6, 0.95, 2.5]], 0.4, 'wood');
  B.box(14.5, -0.2, 39, 53, 6.4, 2, 'town_pale');
  for (const [x, ways] of [[-11.8, [[3.4, 2.6, 0, 2.7]]], [40.8, [[3.4, 2.6, 0, 2.7]]]]) wall(x, WZ0 + 0.2, x, WZ1, 3.4, 'town_pale', ways, 0.4, 'step');
  B.box(14.5, -0.1, 34.5, 52.4, 0.14, 6.8, 'planks', seen);
  B.box(14.5, 3.4, 34.5, 53, 0.3, 7.4, 'town_roof');
  B.box(14.5, 3.7, 31.1, 53.2, 0.5, 0.4, 'town_pale', seen);
  B.roofSpan(14.5, 34.5, 26.5, 3.5, 3.4, 0.3);
  for (let x = -9; x < 40; x += 3.5) B.box(x, 3.12, 34.5, 0.22, 0.28, 6.7, 'wood', seen);
  for (const x of [1.5, 12, 24, 33]) (B.box(x, 0, x % 2 ? 32.6 : 36.4, 0.36, 3.4, 2.8, 'town_pale'));
  prop('crate', -3.8, 37, 0.1); prop('crate', 6.4, 32.2, 0.2); prop('table', 17.4, 37, 0); prop('barrel', 18.8, 32.2); prop('shelf', 28.8, 37.4, PI); prop('crate', 37.6, 32.4, 0.1);
  for (let x = -7; x < 40; x += 8) lamp(x, 34.4, 2.9);

  // ---------------------------------------------------------------- what stands about in the streets, so that nobody sees the length of one
  // West Street
  car('charger_ev', -15.6, -29.4, 0.2, 'grey');
  screen(-18.2, -17.6, 3.4, 0.42);
  low(-13.6, -14.2, 2.6, 0.55);
  car('pickup', -15, 9, 0.35, 'blue');
  screen(-13.8, 18.4, 3.4, 0.42);
  low(-18.4, 20, 2.8, 0.55);
  stall(-13.8, 26.4, PI / 2, 'shut_blue');
  prop('crate', -18.6, 36, 0.2);
  prop('streetlight', -20.9, 0.2, 0);
  // the Cross road
  screen(-24.6, -3.6, 0.42, 4.4);
  screen(-30.4, 1.2, 0.42, 3.4);
  prop('cart', -43, 0, 0.4);
  prop('crate', -40.4, -4.6, 0.1);
  car('saloon', -6.4, -2.6, 1.3);
  prop('box_truck', 5.4, -2.7, PI / 2 + 0.08); // (nor from the carters' yard to the loading yard)
  screen(8.6, 1.8, 0.42, 4);
  low(11.6, -5, 0.55, 2.4);
  prop('jersey_barrier', 17.4, -1.4, 0.2); prop('jersey_barrier', 20, -1, -0.1);
  screen(28.4, -4.2, 0.42, 3.4);
  car('coupe', 34.4, 1.4, 1.2, 'blue');
  low(42.8, -1, 0.55, 3);
  // the north street
  screen(-7.6, -38.4, 0.42, 3.2);
  prop('crate', -11, -39, 0.1);
  prop('cart', 24, -38.4, 1.4);
  screen(29.6, -35.6, 0.42, 3.2);
  prop('barrel', 36, -39.2); prop('barrel', 36.9, -39);
  // the east lane
  screen(42.8, -26, 3.6, 0.42);
  car('pickup', 45.4, -17.4, 0.1, 'white');
  screen(46.2, -8.6, 3.4, 0.42);
  low(43, 9.4, 2.8, 0.55);
  screen(46, 17, 3.8, 0.42);
  prop('crate', 42.6, 22.4, 0.1); prop('crate', 43.7, 22.6, 0.3);
  // South Street
  low(-6, 26.2, 0.55, 2.8);
  screen(4.6, 29.2, 0.42, 3.4);
  car('pickup', 14.4, 27.6, 1.4, 'sand');
  screen(24, 26, 0.42, 3.6);
  low(31.6, 28.6, 0.55, 3);
  prop('crate', 38, 25.2, 0.2);
  for (const [x, z] of [[-13, -4], [-19, 5], [-13, 22.6], [2, 5], [24, 5], [40, 5], [10, 23.4], [30, 23.4], [0, -39.4], [18, -39.4], [42, -33], [47, -2], [47, 30], [-46, -1]]) lamp(x, z, 3.3);

  // houses that stand askew at the corners, so that no street runs straight past them
  const askew = (x, z, w, d, h, ry, mat) => {
    const b = B.sub(x, z, ry);
    for (const q of [-1, 1]) b.box(0, 0, q * (d / 2 - 0.2), w, h, 0.4, mat), b.box(q * (w / 2 - 0.2), 0, 0, 0.4, h, d - 0.8, mat);
    b.box(0, 3.2, 0, w - 0.8, 0.2, d - 0.8, 'planks');
    b.box(0, h, 0, w + 0.3, 0.18, d + 0.3, 'step', seen);
    b.box(0, h + 0.18, 0, w - 0.4, 0.5, d - 0.4, mat, seen);
    for (const [n, L, D] of [[0, w, d], [1, d, w], [2, w, d], [3, d, w]]) {
      const s = b.sub(0, 0, (n * PI) / 2), f = (a, y, o, ww, hh, t, m) => s.box(a - L / 2, y, D / 2 + o + t / 2, ww, hh, t, m, seen);
      f(L / 2, 0, 0, L, 0.55, 0.06, 'step');
      if (L > 2.6) for (let y = 1.3; y + 1.6 < h; y += 2.9) window_(f, L / 2, y, pick(SHUT));
      worn(f, L, h);
    }
  };
  askew(-20.6, 5.4, 4.6, 5, 6.4, 0.5, 'town_clay');
  askew(-10.6, 24.6, 3.4, 4.6, 5.6, -0.42, 'town_ochre');
  askew(41.4, -5.6, 3.2, 3.8, 6, 0.6, 'town_pale');
  askew(39.6, 25, 3.4, 3, 5.2, 0.35, 'town_sand');
  askew(-11.6, -36.8, 2.6, 3.4, 5.4, 0.3, 'town_clay');

  // the clock over the crossing: it stopped when the first shell came, and everybody meets by it
  const T = B.sub(-9.6, 5.2, 0.16);
  T.box(0, -0.2, 0, 3.4, 4.2, 3.4, 'town_ochre');
  T.box(0, 4, 0, 3.8, 0.3, 3.8, 'step', seen);
  T.box(0, 4.3, 0, 2.8, 7.4, 2.8, 'town_sand', seen);
  T.box(0, 11.7, 0, 3.3, 0.28, 3.3, 'step', seen);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) T.box(sx * 1.15, 12, sz * 1.15, 0.45, 2, 0.45, 'town_sand', seen);
  T.box(0, 14, 0, 3.2, 0.25, 3.2, 'step', seen);
  T.cone(0, 14.25, 0, 2.2, 2.2, 'rooftile', 4);
  T.cyl(0, 12.5, 0, 0.55, 0.9, 'rust', { sides: 12, collide: false });
  for (let n = 0; n < 4; n++) {
    const s = T.sub(0, 0, (n * PI) / 2), f = (a, y, o, w, h, t, m) => s.box(a - 1.7, y, (y > 4 ? 1.4 : 1.7) + o + t / 2, w, h, t, m, seen);
    for (let k = 0; k < 12; k++) s.box(Math.sin((k * PI) / 6) * 0.92, 9.6 + Math.cos((k * PI) / 6) * 0.92, 1.47, 0.12, 0.2, 0.05, 'dark', { rz: (-k * PI) / 6, collide: false });
    f(1.7, 8.55, 0, 2.3, 2.3, 0.05, 'town_pale');
    s.box(0.16, 9.72, 1.5, 0.09, 0.8, 0.05, 'dark', { rz: -0.42, collide: false });
    s.box(-0.24, 9.6, 1.5, 0.11, 0.55, 0.05, 'dark', { rz: 1.25, collide: false });
    f(1.7, 5.6, 0, 0.7, 1.5, 0.04, 'dark');
    f(1.7, 0, 0, 1.5, 2.6, 0.08, 'step');
    f(1.7, 0, 0.06, 1.15, 2.35, 0.05, 'shut_brown');
    worn((a, y, ...q) => y < 3 && f(a, y, ...q), 3.4, 3.4);
  }

  // where somebody has held a corner
  for (const [x, z, ry] of [[-14.6, 1.8, 0.2], [22, -5.4, 0], [44.6, 5, 0.1], [-24.6, -30, 0.3], [12.4, 20.4, 1.4], [-6.4, 29.8, 0.1], [33.4, 25, 0.2], [-36.2, -4, 0]]) prop('sandbags', x, z, ry);
  for (const [x, z, ry] of [[-43.6, -11.4, 0.4], [3.4, -5, 1.4]]) prop('tire_pile', x, z, ry);
  prop('barrel', -19.4, 10.6); prop('barrel', -19, 11.5); prop('crate', 15.6, 5.4, 0.3); prop('crate', 47, 26, 0.1); prop('pallet', 45.8, 33.6, 0.4);
  prop('dumpster', -46.8, -1.8, PI / 2);

  // the carters' yard has more to get behind, and there is dust and litter everywhere
  car('charger_ev', -44, 21.6, 0.12, 'black');
  car('coupe', -46.2, 34.6, 0.05, 'white');
  prop('hay_square', -27.2, 28.8, 0.2); prop('hay_square', -27.1, 30.2, 0.1);
  low(-36.4, 24, 3, 0.55);
  prop('woodpile', -46, 37.6, PI / 2);
  const flat = (type, x, z, ry) => B.prop(type, x, z, ry, { seed: seed++, ly: 0.02, nocollide: true });
  for (const [x, z] of [[-17, -23], [-14, -2], [-17.6, 14.6], [-15, 31], [-30, -1.4], [-42, -3], [-2, 0.6], [13, 2], [25, 1], [40, -3], [44, -20], [44.6, 13], [44, 34], [-2, 29], [10, 26], [27, 30], [-26, 21], [-38, 28], [-37, -25.4], [-30, -18], [4, -36.6], [20, -36], [18, -13.6], [29.6, -10.4], [20.6, 13], [29.6, 18.8]]) flat(pick(['litter', 'debris', 'litter', 'paper_scatter']), x, z, R(PI * 2));
  for (const [x, z] of [[1, 16], [-3, 11], [16.6, 18.6], [30.4, 9.4], [-19, -24], [-22, -24]]) spill(x, z, 1.5);

  // over the streets: washing, and wires from house to house
  const line = (x0, z0, x1, z1, y, wash) => {
    const L = Math.hypot(x1 - x0, z1 - z0), b = B.sub((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), y);
    b.box(0, 0, 0, L, 0.02, 0.02, 'dark', seen);
    if (wash) for (let a = -L / 2 + 0.6; a < L / 2 - 0.4; a += R(1, 0.7)) b.box(a, -R(0.95, 0.6), 0, R(0.62, 0.4), 0.95, 0.02, pick(['town_pale', 'shut_blue', 'shut_red', 'town_ochre']), seen);
  };
  for (const q of [[-20, -35, -12, -33.6, 5.4, 1], [-20, -11, -12, -12, 5, 1], [-20, 6, -12, 7.4, 6, 0], [-20, 12, -12, 20, 5.8, 1], [14, -7.6, 14, 6, 5, 0], [40.6, -28, 48, -27, 5.6, 1], [40.4, 12, 48, 13.4, 5.4, 1], [-33, -40, -20, -44, 7, 0]]) line(...q);

  // the ground a site is painted on: a square in yellow, its corners open
  function site(x, z) {
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      B.box(x + s * 1.75, 0.03, z + e * 2.6, 1.7, 0.012, 0.14, 'hazard', seen);
      B.box(x + s * 2.6, 0.03, z + e * 1.75, 0.14, 0.012, 1.7, 'hazard', seen);
    }
  }

  const row = (x0, step, z, yaw) => Array.from({ length: 8 }, (_, k) => ({ x: x0 + k * step, z: z + (k % 2 ? 1.1 : 0), y: LEVEL, yaw }));
  return {
    cars,
    // the second storey (as meridian.js's)
    up: {
      y: UP, stairs, lifts: [],
      spots: [[-43.7, -21, -35, -21], [-31, -32.4, -35, -21], [-26, -32.4, -28, -20], [-21.4, -11, -16, -10], [-21.4, -34, -16, -30], [18, -22.4, 20, -8], [27, -22.4, 27, -6], [31.6, -22.4, 34, -8], [22, -33, 22, -38], [39.8, -25.4, 45, -24], [35.4, 14.6, 24, 14], [35.4, 18.2, 24, 20], [38.4, 10, 38, 0]],
    },
    labels: [[-36, -26.6, 'Courtyard'], [-27, -36.6, 'Corner house'], [1, -18, 'Grain hall'], [27, -14.8, 'Loading yard'], [24, 19.6, 'Shelled block'], [0, 12.6, 'Ruin'], [14, 34.4, 'The Long Walk'], [-16, -22, 'West Street', 1], [-34, -1.6, 'Cross road'], [22, 0.2, 'Cross road'], [2, 27.4, 'South Street'], [16, -37, 'North Street'], [44.6, 10, 'East lane', 1], [-34, 32, "Carters' yard"]],
    // where the hot zone may be (hotzone.js): each about as far from the one end as from the other
    hot: [[1.5, 0.6, 'Main crossing'], [25, -8, 'Loading yard'], [0, 13.5, 'Ruin'], [-2, -16.5, 'Grain hall'], [-32, -2, 'West crossing'], [40, 4, 'East lane']],
    // windows one can go out of: where, and which way they look
    sills: [[-7, 31, 0, 1], [3, 31, 0, 1], [8.5, 31, 0, 1], [20.5, 31, 0, 1], [26, 31, 0, 1], [37, 31, 0, 1], [-20.2, -11, 1, 0], [-28.3, -14.8, 1, 0], [-20.2, -33.2, 1, 0], [-26, -31.2, 0, 1]],
    ends: [row(-41.4, 1.6, 29, 0), row(0.4, 1.7, -37.6, PI)],
    keepers: row(-6.6, 1.7, -30.6, PI), // (Search and Destroy: the defenders begin in the grain hall, as near to the one site as to the other)
    sites: [{ name: 'A', x: -35, z: -21, place: 'Courtyard' }, { name: 'B', x: 24, z: 14, place: 'Shelled block' }],
    // for the bots. hold: where a defender waits, and what he watches. ways: how the attackers come at a site, spot by spot, the last just inside.
    // keep: where to wait for them to come back for it, once it is armed
    plan: [
      {
        hold: [[-39.4, -20.2, -20, -14], [-29.8, -21.4, -20, -25], [-36.6, -13.2, -36, -2], [-27, -29.4, -20, -25], [-43.7, -21, -35, -21, 1], [-26, -32.4, -28, -20, 1]],
        ways: [[[-16, 28.6], [-16, 13.6], [-16.4, -8], [-17.6, -25]], [[-16, 28.6], [-16, 13.6], [-28, -4.4], [-36, -8]], [[-16, 28.6], [-16, 13.6], [-17.4, -10.8], [-24.6, -11.2]]],
        keep: [[-41, -20, -35, -21], [-30, -15.6, -35, -21], [-36, -9.6, -35, -21], [-25, -25.4, -35, -21], [-31, -32.4, -35, -21, 1], [-17, -25, -35, -21]],
      },
      {
        hold: [[22.6, 19.4, 24, 28], [29.8, 15.4, 24, 26], [18.6, 12.4, 8, 14], [26, 9.4, 24, -2], [35.4, 14.6, 24, 14, 1], [35.4, 18.2, 24, 20, 1]],
        ways: [[[-16, 28.6], [-2, 27.6], [10, 25.4], [18.4, 19.4]], [[-16, 34], [-8, 34.4], [14.6, 34.6], [31.4, 23]], [[-16, 28.6], [-12, 14], [4.4, 15.4], [10.6, 14]]],
        keep: [[22.6, 23, 24, 14], [31.4, 23, 24, 14], [10.6, 13, 24, 14], [18.4, 5.6, 24, 14], [30, 9.6, 24, 14], [35.4, 11, 24, 14, 1]],
      },
    ],
    // ...and the middle, for whoever is sent to hold it
    mid: [[-7, -10.4, -7, 2], [27, -22.4, 27, -6, 1], [-16.6, -4, -16, 14], [-21.4, -11, -16, -10, 1]],
    // where a fight without sites goes on, over the whole town
    posts: [[-16, 0], [-16, 28], [-36, -2], [-35, -21], [-24, -12], [-26, -35], [-16, -36], [-8, -20], [1, -16], [9, -31], [17.4, -14], [25.4, -5.2], [24, 14], [0, 16], [10.6, 14], [2, 1], [22, 1.6], [44.4, 1], [44, -30], [45, 12], [44, 30], [20, 27.4], [-2, 28.4], [-4, 34.4], [15, 34.4], [36, 35], [-30, 30], [33, -37]],
  };
}

// the parts of it, as anybody would call them: [x0, z0, x1, z1, name], the first that holds it
export const PLACES = [
  [-28.5, -17, -20, -9, 'in the end house, A'], [-35, -40, -20, -31, 'in the corner house, A'], [-38.6, -14, -33.6, -6, 'at the gate to A'], [-43, -31, -20, -6, 'at A'],
  [-12, -34, 14, -8, 'in the grain hall'], [14, -21, 40, -8, 'in the loading yard'], [14, 7, 34, 22, 'at B'], [-8, 6, 8, 22, 'in the ruin by B'],
  [-12, 31, 41, 38, 'in the Long Walk'], [-20, -40, -12, -6, 'West Street, top end'], [-20, 4, -12, 40, 'West Street, bottom end'], [-20, -6, -12, 4, 'on the crossing'],
  [-48, -6, -20, 3, 'on the Cross road, west'], [-12, -8, 41, 7, 'on the Cross road'], [-12, 22, 41, 31, 'on South Street'], [-12, -40, 41, -34, 'at the north end'], [41, -40, 48, 40, 'in the east lane'], [-48, 13, -20, 40, 'in the carters\' yard'],
];
