// The houses of Pelican Rock (shared/pelican.js): what a storey is made of, and the cell house, which is like nothing else on the island.
// Every house one can go up in hands back a plan of itself (`towers`: its floors all the same height, its flights, its lift) for the bots'
// way about it: server/towernav.js.
import { COL } from '../collision.js';
import { PROPS } from '../props.js';
import { slab, rail, ladder, banister, STEPS, T, SLAB, LANE, RUN, L, CAR } from './bits.js';

const { PI } = Math;

// a flight from one floor to the next, its foot at zA (up toward +Z) or at zB. open: the side of it (-1, 1) that has a rail
function flight(b, x, y, zA, storey, back, mat = 'concrete', lane = LANE, open = 0) {
  for (let q = 0; q < STEPS; q++) {
    const z = zA + (back ? STEPS - q - 0.5 : q + 0.5) * RUN, h = ((q + 1) * storey) / STEPS;
    b.box(x, y, z, lane - 0.06, h, RUN + 0.01, mat);
    b.box(x, y + h - 0.02, z + (back ? 1 : -1) * (RUN / 2 - 0.03), lane - 0.04, 0.03, 0.07, 'hall_dark', { collide: false }); // (its nosing)
  }
  if (!open) return;
  const e = x + open * (lane / 2 - 0.05), z0 = zA + (back ? L : 0), z1 = zA + (back ? 0 : L);
  banister(b, [e, y + storey / STEPS, z0], [e, y + storey, z1]);
}
const flightOf = (k, x, zA) => ({ k, x, z0: k % 2 ? zA + L + 0.45 : zA - 0.45, z1: k % 2 ? zA - 0.45 : zA + L + 0.45 });
const planOf = (b, { hw, hd, n, storey, flights, lift = null }) => ({ x: b.ox, z: b.oz, c: b.c, s: b.s, hw, hd, n, y0: b.y0 + 0.12, storey, flights, lift, lx: lift ? lift.lx : 0, lz: lift ? lift.lz : 0 });

// what is on the back wall of a cell (at z, which looks to s): a washbasin, hollow, with its tap and its waste; the pan, its seat and the pipe that flushes it
function basin(b, x, y, z, s) {
  const o = { collide: false }, W = 'hall_white';
  b.box(x, y + 0.7, z + s * 0.035, 0.46, 0.34, 0.05, W, o), b.box(x, y + 0.7, z + s * 0.21, 0.42, 0.07, 0.3, W);
  b.box(x, y + 0.72, z + s * 0.345, 0.46, 0.13, 0.045, W, o);
  for (const q of [-1, 1]) b.box(x + q * 0.21, y + 0.72, z + s * 0.19, 0.04, 0.13, 0.27, W, o);
  b.box(x, y + 0.9, z + s * 0.1, 0.03, 0.03, 0.1, 'metal', o), b.box(x, y + 0.87, z + s * 0.135, 0.025, 0.035, 0.025, 'metal', o);
  b.box(x, y + 0.772, z + s * 0.2, 0.05, 0.004, 0.05, 'hall_dark', o), b.cyl(x, y + 0.36, z + s * 0.12, 0.025, 0.34, 'metal', { sides: 6, ...o }), b.box(x, y + 0.36, z + s * 0.055, 0.05, 0.05, 0.11, 'metal', o);
}
function pan(b, x, y, z, s) {
  const o = { sides: 12, collide: false }, c = z + s * 0.36;
  b.cyl(x, y, c, 0.125, 0.3, 'hall_white', o), b.cyl(x, y + 0.27, c, 0.2, 0.13, 'hall_white', { sides: 12 }), b.cyl(x, y + 0.4, c, 0.21, 0.025, 'hall_white', o), b.cyl(x, y + 0.42, c, 0.135, 0.008, 'hall_dark', o);
  b.box(x, y + 0.2, z + s * 0.12, 0.16, 0.2, 0.24, 'hall_white', { collide: false }), b.cyl(x, y + 0.38, z + s * 0.06, 0.022, 0.62, 'metal', { sides: 6, collide: false }), b.box(x + 0.05, y + 0.92, z + s * 0.075, 0.09, 0.025, 0.025, 'metal', { collide: false });
}

const dr = (at, w = 1.35) => ({ at, w, y0: 0, y1: 2.3 });
const FIT = {
  flat: [['double_bed', 'wardrobe', 'rug'], ['sofa', 'tv_set', 'rug'], ['kitchen_table', 'fridge', 'chair', 'stove'], ['dresser', 'armchair', 'bookshelf']],
  office: [['office_desk', 'office_chair', 'filing_cabinet'], ['bookshelf', 'office_desk', 'filing_cabinet'], ['paper_scatter', 'office_desk', 'office_chair', 'vending_machine']],
  ward: [['hospital_bed', 'iv_stand', 'medicine_cabinet'], ['gurney', 'privacy_curtain'], ['hospital_bed', 'medical_cart']],
  store: [['shelf', 'crate', 'pallet', 'shelf'], ['crate', 'barrel', 'pallet'], ['shelf', 'crate_small', 'toolbox', 'locker']],
  lab: [['office_desk', 'medical_cart', 'cabinet'], ['generator', 'locker', 'cabinet'], ['office_desk', 'radio_set', 'locker']],
  arms: [['locker', 'locker', 'military_crate'], ['military_crate', 'crate'], ['shelf', 'locker']],
};
// what a floor, its walls and its ceiling are lined with, by what it is for: [floor, walls, ceiling, the band along the foot of the corridor's walls]
const LINED = {
  flat: ['parquet', 'plaster_b', 'ceil_plain', 'shut_brown'], office: ['carpet_office', 'plaster_a', 'ceil_tile', 'shut_blue'], ward: ['tile_lobby', 'plaster_a', 'ceil_tile', 'shut_mint'], lab: ['tile_lobby', 'plaster_a', 'ceil_tile', 'shut_green'],
  store: [null, 'plaster_a', 'ceil_plain', 'olive'], arms: [null, 'plaster_a', 'ceil_plain', 'olive'], works: [null, 'plaster_a', null, 'olive'],
};
// a lamp in the ceiling: a tube in its tray, and the light it gives. y: the ceiling's
export function tube(b, x, y, z, along = true, lit = true) {
  const s = (l, w) => (along ? [l, w] : [w, l]), [a, c] = s(1.5, 0.26), [d, e] = s(1.35, 0.12);
  b.box(x, y - 0.07, z, a, 0.07, c, 'hall_white', { collide: false });
  b.box(x, y - 0.1, z, d, 0.035, e, 'tube', { collide: false });
  if (lit) b.light(x, y - 0.35, z, 'lamp');
}

// A house of n storeys, w along X and d along Z, its front at the builder's -Z: a corridor down the back, rooms off it either side, a stair at one
// end (at both, in a long one), its roof to be stood on, a ladder up to it outside. theme: what the rooms are (FIT), a storey each; 'works': an open floor on columns
const SIDE = 1.2;
export function block(b, { w, d, n, mat: mats, piers = null, themes, rng, lifts, towers, ladders, name, storey = 3.6, lift = false, ruin = 0, cap = 'concrete' }) {
  const matOf = (f) => (Array.isArray(mats) ? mats[Math.min(f, mats.length - 1)] : mats);
  let mat = matOf(n);
  const hw = w / 2, hd = d / 2, zB = hd - T - 1.2, zA = zB - L, z1 = zA - 1.9, H = n * storey, h = storey - SLAB;
  const ends = w > 40 ? [-1, 1] : [-1], coreIn = SIDE + LANE * 2 + 0.3; // (SIDE: the way back past the flight, along the outer wall, from its head to the corridor)
  const lanes = (e, k) => e * (hw - SIDE - LANE * ((k % 2) + 0.5));
  // (the lift: right by the stair, its shaft behind the corridor's wall and its door in it)
  const lx = -hw + coreIn + 0.25 + CAR, lz = zA + 0.08 + CAR, lz1 = lz + CAR + 0.25;
  const win = (len, y1 = 2.75) => {
    const out = [];
    for (let s = 2.1; s < len - 1.6; s += 3.1) out.push({ at: s, w: 1.7, y0: 0.95, y1, glass: true });
    return out;
  };
  const gap = hw - 2.1 - 1.55 - 3.1 * Math.max(1, Math.round((hw - 6) / 3.1 / 2)); // (where the ladder to the roof is, up the back)
  // (piers up its long sides: one at each corner, one between every third pair of windows, none before a door)
  if (piers) for (const s of [-1, 1]) for (let at = -0.05; at < w + 0.1; at = at < 0 ? 3.65 : at + 9.3 < w - 2 ? at + 9.3 : at < w ? w + 0.05 : w + 1) {
    const x = s * (hw - at), way = s < 0 && w > 60 ? [w * 0.25, w * 0.5, w * 0.75] : [w / 2];
    if (way.every((q) => Math.abs(q - at) > 1.7) && (s < 0 || Math.abs(x - gap) > 1)) b.box(x, -0.2, s * (d / 2 + 0.3), 0.6, n * storey + 1.27, 0.45, piers);
  }
  const doors = (len, at, more = []) => [...at.map((x) => ({ at: x, w: 2.4, y0: 0, y1: 2.6 })), ...win(len).filter((o) => at.every((x) => Math.abs(o.at - x) > 2.4))].concat(more);
  b.box(0, -1.4, 0, w + 0.6, 1.52, d + 0.6, 'concrete');
  const put = (type, x, z, ry, y) => PROPS[type] && b.prop(type, x, z, ry, { ly: y, seed: rng.int(0, 99) });
  const flights = [];
  for (let f = 0; f < n; f++) {
    mat = matOf(f);
    const y = 0.12 + f * storey, theme = themes[f % themes.length], works = theme === 'works', fd = w > 60 ? [w * 0.25, w * 0.5, w * 0.75] : [w / 2];
    const [under, inner, over, band] = LINED[theme] || LINED.store, foot = { skirt: [0.12, 'trim'] };
    const lost = (o) => !(ruin && rng.chance(ruin * 0.4)) || !o.glass;
    b.wall(-hw, -hd, hw, -hd, h, T, mat, f ? win(w).filter(lost) : doors(w, fd), y);
    b.wall(hw, hd, -hw, hd, h, T, mat, f ? win(w).filter((o) => Math.abs(o.at - w / 2) < hw - coreIn - 1) : doors(w, [w / 2]).filter((o) => !o.glass || Math.abs(o.at - w / 2) < hw - coreIn - 1), y);
    const side = f ? win(d).filter((o) => o.at < d * 0.55) : [{ at: z1 + 0.95 + hd, w: 1.8, y0: 0, y1: 2.5 }];
    b.wall(-hw, hd, -hw, -hd, h, T, mat, side.map((o) => ({ ...o, at: d - o.at })), y);
    b.wall(hw, -hd, hw, hd, h, T, mat, side, y);
    if (under) b.box(0, y, (z1 - hd + T) / 2, w - T * 2, 0.012, z1 + hd - T, under, { collide: false });
    // the flights
    const holes = [];
    for (const e of ends) {
      const x = lanes(e, f);
      flight(b, x, y, zA, storey, f % 2, 'concrete', LANE, f % 2 ? 0 : -e);
      flights.push(flightOf(f, x, zA));
      holes.push([x - LANE / 2, zA, x + LANE / 2, zB]);
      if (f % 2) flightRail(b, e * (hw - SIDE - LANE * 2 - 0.02), zA, zB, y, storey);
      // (over the foot of the flight there is a drop, for whoever comes along the floor above)
      if (f < n - 1) rail(b, x - LANE / 2, f % 2 ? zB : zA, x + LANE / 2, f % 2 ? zB : zA, y + storey);
    }
    if (lift) holes.push([lx - CAR, lz - CAR, lx + CAR, lz + CAR]);
    // (gutted: here and there the floor over it is broken through)
    const hx = ((f * 37 + 11) % 5) * (w / 9) - w / 5;
    const torn = ruin && f < n - 1 && rng.chance(ruin) ? [hx - 0.8, -hd + 2.2, hx + 3.4, -hd + 5.2] : null;
    if (torn) {
      holes.push([hx, -hd + 2.4, hx + 2.6, -hd + 5]);
      for (const [x, z, r] of [[hx + 0.4, -hd + 3, 0.5], [hx + 1.9, -hd + 4.1, 2]]) b.box(x, y, z, 1.2, 0.4, 0.9, 'rubble', { ry: r, collide: false });
    }
    slab(b, y + storey, [-hw, -hd, hw, hd], holes, f === n - 1 ? cap : 'concrete', SLAB, over);
    if (lift) shaft(b, lx, y, lz, h);
    if (works) {
      // an open floor: two rows of columns under beams, benches and machines between them, a lane painted down the middle
      for (const z of [-hd * 0.36, hd * 0.24]) b.box(0, y + h - 0.45, z, w - T * 2, 0.45, 0.4, 'concrete_pale', { collide: false });
      b.box(0, y, -hd * 0.06, w - 12, 0.014, 0.14, 'hazard', { collide: false }), b.box(0, y, hd * 0.12, w - 12, 0.014, 0.14, 'hazard', { collide: false });
      let q = 0;
      for (let x = -hw + 6; x < hw - 4; x += 7.6, q++) {
        for (const z of [-hd * 0.36, hd * 0.24]) {
          b.box(x, y, z, 0.55, h, 0.55, 'concrete_pale');
          b.box(x, y, z, 0.6, 1.1, 0.6, 'hazard', { collide: false });
        }
        b.box(x, y + h - 0.38, 0, 0.34, 0.38, d - T * 2, 'concrete_pale', { collide: false });
        const k = rng.int(0, 5), m = x + 3.8;
        if ((Math.abs(x) > 3 || f) && m < hw - 5) {
          if (k < 2) {
            bench(b, m, y, -hd * 0.66, rng);
          } else if (k < 4) machine(b, m, y, -hd * 0.66, rng);
          else put(['shelf', 'pallet', 'cart', 'crate'][rng.int(0, 3)], m, -hd * 0.62, rng.int(0, 3) * (PI / 2), y);
        }
        if (rng.chance(0.5) && m < hw - 5) b.loot(m, -hd * 0.3, y + 0.02);
        if (m < hw - 3) tube(b, m, y + h - 0.02, hd * 0.05, true, q % 2 === 0), tube(b, m, y + h - 0.02, -hd * 0.66, true, false);
        // (a duct along the front, hung from the ceiling)
        if (q === 0) b.box(0, y + h - 1, -hd + 1.3, w - 8, 0.6, 0.75, 'metal', { collide: false });
      }
    } else {
      // rooms of two or three windows, a door to each; a pier of the front where a wall meets it
      const cuts = [-hw];
      for (let k = 0, x; ; ) {
        k += rng.int(2, 3);
        x = -hw + 3.65 + 3.1 * (k - 1);
        if (x > hw - 5) break;
        cuts.push(x);
      }
      cuts.push(hw);
      const row = (za, zb, zc, list, mid) => {
        const ds = [];
        for (let k = 0; k + 1 < list.length; k++) {
          const [a, c] = [list[k], list[k + 1]], at = a + 1.3 + rng.range(0, Math.max(0.1, c - a - 2.6));
          if (!(ruin && rng.chance(ruin * 0.5))) ds.push(dr(at - list[0]));
          else ds.push(dr(at - list[0], 2.2));
          if (k) b.wall(a, za, a, zb, h, 0.14, inner, rng.chance(0.4) ? [dr((zb - za) * 0.5)] : [], y, foot);
          const kit = FIT[theme] || FIT.store, own = kit[rng.int(0, kit.length - 1)], cx = (a + c) / 2, deep = zb - za;
          own.forEach((type, i) => {
            const x = i === 0 ? cx : a + 1.1 + rng.range(0, 1) * Math.max(0.1, c - a - 2.2), z = i === 0 ? za + deep * 0.45 : mid > 0 ? zb - 1 : za + 1 + rng.range(0, deep - 2.4);
            if (Math.abs(x - at) > 1.5 || Math.abs(z - zc) > 2) put(type, x, z, rng.int(0, 3) * (PI / 2), y);
          });
          if (rng.chance(0.62)) b.loot(cx + rng.range(-1, 1), za + deep * 0.75, y + 0.02);
          const zt = (za + zb) / 2, lit = rng.chance(0.4);
          if (!torn || cx < torn[0] || cx > torn[2] || zt < torn[1] || zt > torn[3]) tube(b, cx, y + h - 0.02, zt, true, lit);
        }
        b.wall(list[0], zc, list[list.length - 1], zc, h, 0.14, inner, ds, y, { skirt: [1.05, band] });
        return ds.map((o) => o.at + list[0]);
      };
      row(-hd + T, z1, z1, cuts, -1);
      const from = lift ? lx + CAR + 0.25 : -hw + coreIn, to = ends.length > 1 ? hw - coreIn : hw, back = [from];
      for (let x = from + 6.2; x < to - 4; x += 6.2) back.push(x);
      back.push(to);
      const way = row(zA, hd - T, zA, back, 1);
      // (the corridor's wall goes on past the lift, its door let into it; the first room reaches round behind the shaft)
      if (lift) {
        b.wall(-hw + coreIn, zA, from, zA, h, 0.14, inner, [{ at: lx + hw - coreIn, w: 2.62, y0: 0, y1: 2.9 }], y);
        b.wall(-hw + coreIn, lz1, -hw + coreIn, hd - T, h, 0.14, inner, [], y, foot);
      } else b.wall(from, zA, from, hd - T, h, 0.14, inner, [], y, foot);
      if (ends.length > 1) b.wall(to, zA, to, hd - T, h, 0.14, inner, [], y, foot);
      for (let x = -hw + 6, k = 0; x < hw - 3; x += 6, k++) tube(b, x, y + h - 0.02, z1 + 0.95, true, k % 2 === 0);
      // (what hangs in a corridor: a hose in its box, a board with notices on it)
      for (const [x, m, sx, sy] of [[-hw + coreIn + (lift ? 3.9 : 0.8), 'shut_red', 0.6, 0.7], [hw * 0.35, 'hall_brown', 1.3, 0.8]]) if (way.every((q) => Math.abs(q - x) > 0.9 + sx / 2)) b.box(x, y + 1.25, zA - 0.12, sx, sy, 0.1, m, { collide: false });
    }
  }
  // the roof: a parapet to lie behind, what stands on it. (the ladder: up the back of it between two windows, over the parapet through a gap)
  const y = 0.12 + H;
  for (const [x, z, sx, sz] of [[0, -hd + 0.15, w, 0.3], [-hw + 0.15, 0, 0.3, d], [hw - 0.15, 0, 0.3, d], [(gap - 0.6 - hw) / 2, hd - 0.15, gap - 0.6 + hw, 0.3], [(gap + 0.6 + hw) / 2, hd - 0.15, hw - gap - 0.6, 0.3]]) {
    b.box(x, y, z, sx, 0.95, sz, mat);
    b.box(x, y + 0.95, z, sx + 0.12, 0.07, sz + 0.14, 'concrete_pale', { collide: false });
  }
  ladder(b.sub(0, 0, PI), ladders, -gap, -hd - 0.16, y, name, { on: 1.4 });
  // courses round it at every floor, pipes down its corners, a roof over each door
  for (let f = 1; f <= n; f++) for (const s of [-1, 1]) {
    const q = 0.12 + f * storey - 0.3;
    b.box(0, q, s * (hd + 0.06), w + 0.24, 0.22, 0.14, 'concrete_pale', { collide: false });
    b.box(s * (hw + 0.06), q, 0, 0.14, 0.22, d + 0.24, 'concrete_pale', { collide: false });
  }
  for (const [z, sx] of [[-hd - 0.02, w + 0.1], [hd + 0.02, w + 0.1]]) b.box(0, y + 0.55, z, sx, 0.22, 0.12, 'shut_red', { collide: false });
  for (const x of [-hw - 0.02, hw + 0.02]) b.box(x, y + 0.55, 0, 0.12, 0.22, d + 0.1, 'shut_red', { collide: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(sx * (hw - 0.5), 0.1, sz * (hd + 0.12), 0.13, H + 0.4, 0.13, 'hall_dark', { collide: false });
    b.box(sx * (hw - 0.5), H + 0.4, sz * (hd + 0.14), 0.3, 0.26, 0.2, 'hall_dark', { collide: false });
  }
  for (const [x, s] of [...(w > 60 ? [-w * 0.25, 0, w * 0.25] : [0]).map((x) => [x, -1]), [0, 1]]) {
    b.box(x, 2.95, s * (hd + 0.62), 3.1, 0.14, 1.25, 'concrete_pale');
    for (const e of [-1, 1]) b.beam([x + e * 1.35, 2.5, s * (hd + 0.02)], [x + e * 1.35, 2.96, s * (hd + 1.05)], 0.07, 0.07, 'hall_dark', { collide: false });
    b.box(x, 2.86, s * (hd + 0.3), 0.5, 0.1, 0.16, 'hall_glow', { collide: false });
    b.box(x, -0.12, s * (hd + 0.95), 3.2, 0.22, 1.1, 'concrete');
  }
  // (a box of an air conditioner under a window here and there)
  for (let k = 0; k < Math.round(w / 9); k++) {
    const f = rng.int(1, Math.max(1, n - 1)), i = rng.int(0, Math.floor((w - 3.7) / 3.1)), q = 0.12 + f * storey;
    if (f >= n) continue;
    b.box(-hw + 2.1 + i * 3.1, q + 0.3, -hd - 0.32, 0.85, 0.55, 0.36, 'hall_white', { collide: false });
    b.box(-hw + 2.1 + i * 3.1, q + 0.36, -hd - 0.51, 0.62, 0.42, 0.02, 'hall_dark', { collide: false });
  }
  // (the stair comes up in a house of its own, its door the way the last flight goes; long glass lights down the middle; what a roof has on it)
  for (const e of ends) roofhouse(b, lanes(e, n - 1), y, zA, (n - 1) % 2);
  if (w > 34) for (let x = -hw + 16; x < hw - 15; x += 22) skylight(b, x, y, -hd * 0.3, 12, 2.6);
  for (let x = -hw + 9; x < hw - 6; x += 11) {
    const k = rng.int(0, 3), z = hd * 0.3 + (Math.round(x) % 2);
    if (Math.abs(Math.abs(x) - hw) < 8.6 || Math.abs(x - gap) < 2) continue;
    if (k === 0) aircon(b, x, y, z);
    else if (k === 1) b.prop('crate', x, z, 0.3, { ly: y, seed: 1 });
    else if (k === 2) for (const q of [-0.6, 0.6]) b.box(x + q, y, z, 0.7, 1.7, 0.7, 'brick'), b.box(x + q, y + 1.7, z, 0.85, 0.12, 0.85, 'concrete_pale'), b.cyl(x + q, y + 1.8, z, 0.17, 0.35, 'town_clay', { sides: 8, collide: false });
    else b.box(x, y, z, 3, 0.7, 0.6, 'metal'), b.box(x, y + 0.7, z, 3.1, 0.05, 0.7, 'hall_dark', { collide: false });
  }
  b.loot(hw * 0.4, -hd * 0.6, y + 0.02);
  b.roofSpan(0, 0, hw, hd, 0.12 + storey - SLAB, H - storey);
  b.clear(0, 0, Math.hypot(hw, hd) + 2);
  let l = null;
  if (lift) {
    for (const s of [-1, 1]) b.box(lx + s * (CAR + 0.125), y, lz, 0.25, 3.1, CAR * 2 + 0.5, 'concrete');
    b.box(lx, y, lz + CAR + 0.125, CAR * 2, 3.1, 0.25, 'concrete');
    b.box(lx, y + 3.1, lz, CAR * 2 + 0.7, 0.4, CAR * 2 + 0.7, 'concrete');
    const dir = [-b.s, -b.c], low = b.y0 + 0.12;
    l = { x: b.wx(lx, lz), z: b.wz(lx, lz), d: dir, ry: Math.atan2(dir[0], dir[1]), r: CAR, top: low + H, low, lx, lz, stops: Array.from({ length: n + 1 }, (_, k) => low + k * storey) };
    // (the floor of the car, on every stop: the shaft is a hole in each)
    for (let k = 1; k <= n; k++) b.box(lx, k * storey - 0.02, lz, CAR * 2, 0.14, CAR * 2, 'metal');
    lifts.push(l);
  }
  towers.push(planOf(b, { hw, hd, n, storey, flights, lift: l }));
}
// the walls of a lift's shaft, a storey of them, its door to -Z
function shaft(b, x, y, z, h) {
  for (const s of [-1, 1]) b.box(x + s * (CAR + 0.125), y, z + 0.07, 0.25, h, CAR * 2 + 0.36, 'concrete');
  b.box(x, y, z + CAR + 0.125, CAR * 2, h, 0.25, 'concrete');
}
// (the outer rail of an upper flight: from the floor to the next)
function flightRail(b, x, zA, zB, y, storey) {
  banister(b, [x, y + storey / STEPS, zB], [x, y + storey, zA]);
}
// a joiner's bench with a vice, and a drawer under it; a machine on its bed
function bench(b, x, y, z, rng) {
  b.box(x, y + 0.82, z, 3.4, 0.12, 1.1, 'planks');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx * 1.5, y, z + sz * 0.42, 0.14, 0.82, 0.14, 'planks', { collide: false });
  b.wallOf(x, y, z, 3.2, 0.82, 0.9, 0, COL.STATIC, 'planks');
  b.box(x, y + 0.22, z, 3, 0.05, 0.86, 'planks', { collide: false });
  b.box(x - 1.1, y + 0.94, z - 0.3, 0.36, 0.2, 0.24, 'hall_dark', { collide: false });
  b.box(x + 0.7, y + 0.94, z + 0.2, 0.5, 0.26, 0.3, ['shut_red', 'olive', 'shut_blue'][rng.int(0, 2)], { collide: false });
}
function machine(b, x, y, z, rng) {
  const k = rng.int(0, 2), m = ['shut_green', 'olive', 'shut_blue'][k];
  b.box(x, y, z, 2.6, 0.75, 1.5, m);
  b.box(x - 0.75, y + 0.75, z, 0.9, 0.95, 1.2, m);
  b.cyl(x - 0.27, y + 1.2, z, 0.26, 0.2, 'metal', { rz: PI / 2, sides: 12, collide: false });
  b.cyl(x + 0.4, y + 1.3 - 0.6, z, 0.07, 1.2, 'metal', { rz: PI / 2, sides: 8, collide: false });
  b.box(x + 1, y + 0.75, z, 0.3, 0.75, 0.5, 'hall_dark', { collide: false });
  b.box(x - 0.75, y + 1.7, z, 0.24, 0.12, 0.24, 'hazard', { collide: false });
  b.box(x + 0.3, y + 0.755, z - 0.62, 1.5, 0.05, 0.12, 'hazard', { collide: false });
}
// what cools a house, on its roof
export function aircon(b, x, y, z, k = 1) {
  b.box(x, y, z, 2.4 * k, 0.18, 1.7 * k, 'concrete');
  b.box(x, y + 0.18, z, 2.2 * k, 1.12, 1.5 * k, 'hall_white');
  for (const s of [-1, 1]) for (let q = 0; q < 5; q++) b.box(x, y + 0.38 + q * 0.17, z + s * 0.76 * k, 1.9 * k, 0.06, 0.04, 'hall_dark', { collide: false });
  b.cyl(x - 0.5 * k, y + 1.3, z, 0.45 * k, 0.12, 'hall_dark', { sides: 14, collide: false }), b.cyl(x + 0.55 * k, y + 1.3, z, 0.45 * k, 0.12, 'hall_dark', { sides: 14, collide: false });
  b.box(x + 1.4 * k, y + 0.3, z, 0.7, 0.35, 0.5, 'metal', { collide: false });
}

// where a stair comes out on a roof: a small house over the flight, open the way it leads (back: toward -Z)
export function roofhouse(b, x, y, zA, back, mat = 'concrete_pale', lane = LANE) {
  const z0 = zA - 0.25, z1 = zA + L + 0.25, hw = lane / 2 + 0.16, h = 2.5;
  for (const s of [-1, 1]) b.box(x + s * hw, y, (z0 + z1) / 2, 0.2, h, z1 - z0, mat);
  b.box(x, y, back ? z1 : z0, hw * 2 + 0.2, h, 0.2, mat);
  b.box(x, y + h, (z0 + z1) / 2, hw * 2 + 0.7, 0.2, z1 - z0 + 0.6, 'concrete');
  b.box(x, y + 2.15, back ? z0 : z1, hw * 2, 0.35, 0.2, mat);
  b.box(x, y + 2.25, (back ? z0 - 0.12 : z1 + 0.12), 0.4, 0.1, 0.06, 'hall_glow', { collide: false });
}
// a pitched roof of tinted panes in ribs, along X from a to c, r either side of z: walked over, not fallen through
export function glassRoof(b, a, c, z, r, y, mat = 'olive') {
  const l = c - a, up = r * 0.55, slope = Math.hypot(r + 0.3, up), tilt = Math.atan2(up, r + 0.3), m = (a + c) / 2, n = Math.max(2, Math.round((l + 0.4) / 2.2)), w = (l + 0.4) / n;
  for (const s of [-1, 1]) {
    // (the panes lie on the ribs, and bear whoever walks on them)
    b.box(m, y + up / 2 + 0.03, z + s * (r + 0.3) * 0.5, l + 0.4, 0.05, slope, 'glass', { rx: s * tilt });
    for (let k = 0; k <= n; k++) b.box(a - 0.2 + k * w, y + up / 2 - 0.05, z + s * (r + 0.3) * 0.5, 0.1, 0.16, slope, mat, { rx: s * tilt, collide: false });
    for (const q of [0.36, 0.7]) b.box(m, y + up * (1 - q) - 0.02, z + s * (r + 0.3) * q, l + 0.4, 0.08, 0.08, mat, { collide: false });
    b.box(m, y - 0.04, z + s * (r + 0.24), l + 0.5, 0.14, 0.16, mat, { collide: false });
  }
  for (let k = 1; k < n; k += 2) b.box(a - 0.2 + k * w, y - 0.02, z, 0.07, 0.07, r * 2, mat, { collide: false }), b.box(a - 0.2 + k * w, y + 0.05, z, 0.07, up - 0.1, 0.07, mat, { collide: false });
  b.box(m, y + up + 0.02, z, l + 0.56, 0.12, 0.24, mat, { collide: false });
  for (const x of [a, c]) for (let q = 0; q < 3; q++) b.box(x, y + 0.1 + q * r * 0.17, z, 0.14, r * 0.17, r * 2 * (1 - (q + 0.5) / 3.2), mat, { collide: false });
}
// a long low light: glass on a slope, not to be gone through
export function skylight(b, x, y, z, w, d) {
  b.box(x, y, z, w, 0.7, d, 'metal');
  b.prism(x, y + 0.7, z, d, 0.8, w, 'glass', { ry: PI / 2 });
  for (let q = -w / 2; q <= w / 2 + 0.01; q += 1.5) for (const s of [-1, 1]) b.box(x + q, y + 1.07, z + (s * d) / 4, 0.07, 0.06, Math.hypot(d / 2, 0.8), 'hall_dark', { rx: s * Math.atan2(0.8, d / 2), collide: false });
  b.box(x, y + 1.48, z, w + 0.1, 0.06, 0.12, 'hall_dark', { collide: false });
}

// The cell house. A high middle: three tiers of cells in four blocks, back to back, the corridors between them open to the roof. A lower wing off its
// -X end, the dining hall with the hospital over it, and the offices across its other end, lower too: both roofs are walked out onto from the
// top tier. On the high roof stand three long houses of glass over the corridors, one with a stair in it at either end: the way in from above
export const CELLS = { hw: 89, hd: 28, storey: 4, x0: -31, x1: 58.6, n: 28, rows: [-17.1, -5.9, 5.9, 17.1], main: [-39, 65], wing: [-89, -39, -26, 0], front: [65, 89, -18, 18] };
export function cellhouse(b, { rng, towers, lift }) {
  const { hw, hd, storey, x0, x1, rows, n: N } = CELLS, n = 3, h = storey - SLAB, H = n * storey, M = (x1 - x0) / N, mat = 'brick', [mx0, mx1] = CELLS.main;
  const [wx0, wx1, wz0, wz1] = CELLS.wing, [fx0, fx1, fz0, fz1] = CELLS.front;
  const put = (type, x, z, ry, y) => PROPS[type] && b.prop(type, x, z, ry, { ly: y, seed: rng.int(0, 99) });
  const flights = [], zL = 11, zR = -11 - L, zM = -L / 2;
  const laneL = (k) => -38.05 + (k % 2) * LANE, laneR = (k) => 64.05 - (k % 2) * LANE;
  // (the floor it stands on: under the house itself. It is no rectangle: the yard is in one corner of it, and nothing of the house hangs over that)
  for (const [a, c, d, e] of [[mx0 - 0.4, -hd - 0.4, mx1 + 0.4, hd + 0.4], [wx0 - 0.4, wz0 - 0.4, mx0 - 0.4, wz1 + 0.4], [mx1 + 0.4, fz0 - 0.4, fx1 + 0.4, fz1 + 0.4]]) b.box((a + d) / 2, -1.6, (c + e) / 2, d - a, 1.72, e - c, 'concrete');
  const C = 'ceil_plain';
  const pad = (a, c, d, e, m) => b.box((a + d) / 2, 0.12, (c + e) / 2, d - a, 0.012, e - c, m, { collide: false });
  pad(mx0, -hd + 0.3, mx1, hd - 0.3, 'hall_lino');
  pad(wx0, wz0, wx1, wz1, 'tile_lobby');
  pad(fx0, fz0, fx1, fz1, 'carpet_office');
  const tall = (len, skip = []) => {
    const out = [];
    for (let s = 3.2; s < len - 2.4; s += 4.6) if (skip.every(([p, r]) => Math.abs(s - p) > r)) out.push({ at: s, w: 1.9, y0: 0.8, y1: 3.3, glass: true });
    return out;
  };
  const big = (at, w = 2.6) => ({ at, w, y0: 0, y1: 2.7 });
  // a wall with windows all along it, but where there are doors
  const wall = (ax, az, bx, bz, y, doors = [], t = 0.45, m = mat, glass = true) => b.wall(ax, az, bx, bz, h, t, m, [...doors, ...(glass ? tall(Math.hypot(bx - ax, bz - az), doors.map((d) => [d.at, d.w / 2 + 1.5])) : [])], y);
  const pier = (x, z, top, along) => b.box(x, -0.3, z, along ? 0.9 : 0.4, top + 0.3, along ? 0.4 : 0.9, 'concrete_pale', { collide: false });
  for (let f = 0; f < n; f++) {
    const y = 0.12 + f * storey, g = f === 0, low = f < 2;
    // ---- the high middle
    wall(mx0, -hd, mx1, -hd, y, g ? [big(20), big(88)] : []);
    wall(mx1, hd, mx0, hd, y, g ? [big(16), big(70)] : []);
    wall(mx0, hd, mx0, wz1, y, g ? [big(12)] : []);
    b.wall(mx0, wz1, mx0, wz0, h, 0.35, low ? 'plaster_b' : mat, low ? [big(13, 3), big(5.6, 1.8)] : [big(13, 2.4), big(22, 1.8)], y);
    b.wall(mx1, fz0, mx1, fz1, h, 0.35, low ? 'plaster_b' : mat, low ? [big(18, 3), big(6, 1.8)] : [big(18, 2.4), big(30, 1.8)], y);
    wall(mx1, -hd, mx1, fz0, y);
    wall(mx1, fz1, mx1, hd, y);
    // ---- the wing and the offices
    if (low) {
      wall(wx0, wz0, wx1, wz0, y, g ? [big(12)] : []);
      wall(wx1, wz1, wx0, wz1, y, g ? [big(18), big(38)] : []);
      wall(wx0, wz1, wx0, wz0, y, g ? [big(13)] : []);
      wall(fx0, fz0, fx1, fz0, y, g ? [big(12, 2)] : []);
      wall(fx1, fz1, fx0, fz1, y, g ? [big(12, 2)] : []);
      wall(fx1, fz0, fx1, fz1, y, g ? [big(18, 4)] : []);
    }

    // ---- the cells
    for (const zc of rows) {
      b.box((x0 + x1) / 2, y, zc, x1 - x0, h, 0.8, 'hall_block');
      // (the ends of the block: painted dark to the shoulder, the door to the pipes between its two rows of cells, a riser, a board)
      for (const [x, s] of [[x0, -1], [x1, 1]]) {
        const at = x + s * 0.1;
        b.box(at, y, zc, 0.06, 1.25, 5.94, 'shut_green', { collide: false }), b.box(at, y + 1.25, zc, 0.07, 0.07, 5.94, 'hall_dark', { collide: false });
        b.box(at + s * 0.02, y, zc, 0.07, 2.15, 0.95, 'rust', { collide: false }), b.box(at + s * 0.05, y + 0.95, zc + 0.32, 0.06, 0.16, 0.08, 'hall_dark', { collide: false });
        b.box(at + s * 0.05, y, zc - 1.2, 0.12, h, 0.12, 'shut_red', { collide: false }), b.box(at + s * 0.01, y + 1.45, zc + 1.7, 0.07, 0.8, 1.2, 'hall_brown', { collide: false });
      }
      for (let i = 0; i <= N; i++) b.box(x0 + i * M, y, zc, 0.16, h - 0.01, 5.9, 'hall_green2');
      for (const s of [-1, 1]) {
        const zf = zc + s * 2.95;
        b.box((x0 + x1) / 2, y + 2.5, zf, x1 - x0, h - 2.5, 0.18, 'hall_block');
        for (let i = 0; i < N; i++) {
          const x = x0 + i * M, open = rng.chance(0.42), D = 1.2;
          const bars = (cx, w, off = 0) => b.box(cx, y, zf + off, w, 2.5, 0.05, 'jailbars', { flags: COL.STATIC | COL.NOBULLET, collide: !off });
          bars(x + (M - D) / 2, M - D);
          bars(open ? x + M - D * 1.45 : x + M - D / 2, D, open ? s * 0.09 : 0);
          if (!open) continue;
          b.box(x + 0.52, y + 0.42, zc + s * 1.5, 0.78, 0.2, 1.95, 'mattress');
          b.box(x + 0.52, y + 0.34, zc + s * 1.5, 0.84, 0.08, 2, 'metal', { collide: false }), b.box(x + 0.9, y, zc + s * 0.55, 0.06, 0.4, 0.06, 'metal', { collide: false }), b.box(x + 0.9, y, zc + s * 2.45, 0.06, 0.4, 0.06, 'metal', { collide: false });
          basin(b, x + 1.75, y, zc + s * 0.4, s), b.box(x + 1.75, y + 1.25, zc + s * 0.5, 0.9, 0.05, 0.22, 'planks', { collide: false });
          pan(b, x + 2.6, y, zc + s * 0.4, s);
          if (rng.chance(0.13)) b.loot(x + 1.7, zc + s * 1.7, y + 0.02);
        }
      }
    }
    // (lamps along the corridors: under the galleries, and on the ground out in the middle; more in the ends)
    for (const z of [-27, -23.6, -11.5, 0, 11.5, 23.6, 27]) for (let x = x0 + 6, k = 0; x < x1; x += 11, k++) {
      const under = Math.abs(z) > 25;
      if (under) tube(b, x, y + h + (f < n - 1 ? 0.04 : -0.02), z, true, false);
      else if (k % 2 === 0) b.light(x, y + 3.1, z, 'lamp');
    }
    for (const z of rows) for (const s of [-1, 1]) for (let x = x0 + 4; x < x1; x += 16.5) tube(b, x, y + h + (f < n - 1 ? 0.04 : -0.02), z + s * 3.55, true, false);
    for (const x of [mx0 + 3.6, mx1 - 3]) for (const z of [-22, -11, 2, 20]) tube(b, x, y + h - 0.02, z, false);

    // ---- the floors over it: the ends whole, a gallery along each row of cells, one for the guards along each outer wall; the corridors open
    const top = y + storey, k = f % 2, L0 = laneL(k), R0 = laneR(k);
    if (f < n - 1) {
      slab(b, top, [mx0, -hd, x0, hd], [[L0 - LANE / 2, zL, L0 + LANE / 2, zL + L]], 'concrete', SLAB, C);
      slab(b, top, [x1, -hd, mx1, hd], [[R0 - LANE / 2, zR, R0 + LANE / 2, zR + L]], 'concrete', SLAB, C);
      for (const zc of rows) slab(b, top, [x0, zc - 4.15, x1, zc + 4.15], [], 'concrete', 0.18, C);
      for (const s of [-1, 1]) slab(b, top, [x0, s > 0 ? hd - 2 : -hd, x1, s > 0 ? hd : -hd + 2], [], 'concrete', 0.18, C);
      // (the galleries' rails: posts to them, a plate along their foot)
      const along = (z) => {
        for (const q of [0.5, 1]) b.box((x0 + x1) / 2, top + q, z, x1 - x0, 0.05, 0.05, 'iron', { collide: false });
        b.box((x0 + x1) / 2, top, z, x1 - x0, 0.12, 0.03, 'iron', { collide: false });
        for (let x = x0 + 0.1; x < x1; x += 2.98) b.box(x, top, z, 0.05, 1, 0.05, 'iron', { collide: false });
        b.wallOf((x0 + x1) / 2, top, z, x1 - x0, 1.05, 0.06, 0, COL.STATIC | COL.NOBULLET, 'iron');
      };
      for (const zc of rows) for (const s of [-1, 1]) along(zc + s * 4.12);
      for (const s of [-1, 1]) along(s * (hd - 1.98));
      for (const [x, z, s] of [[L0, zL, 1], [R0, zR, -1]]) {
        flight(b, x, y, z, storey, k, 'hall_block', LANE, s);
        flights.push(flightOf(f, x, z));
        // (round what is open of the floor over it)
        rail(b, x - LANE / 2, k ? z + L : z, x + LANE / 2, k ? z + L : z, top);
        if (k) for (const q of [-1, 1]) rail(b, x + (q * LANE) / 2, z, x + (q * LANE) / 2, z + L, top);
      }
      // (the wing's floors and the offices': the second of each is their roof)
      slab(b, top, [wx0, wz0, wx1, wz1], [], 'concrete', SLAB, C);
      slab(b, top, [fx0, fz0, fx1, fz1], [], 'concrete', SLAB, C);
    } else for (const [x, s] of [[laneL(1), 1], [laneR(1), -1]]) {
      flight(b, x, y, zM, storey, 0, 'hall_block', LANE, s);
      banister(b, [x - s * (LANE / 2 - 0.05), y + storey / STEPS, zM], [x - s * (LANE / 2 - 0.05), y + storey, zM + L]);
      flights.push(flightOf(f, x, zM));
    }

    // ---- what is in the ends
    if (f === 0) {
      for (let x = wx0 + 5; x < wx1 - 8; x += 5.6) for (const z of [wz0 + 5, wz1 - 6]) {
        b.box(x, y, z, 1.1, 0.78, 4.2, 'planks');
        for (const s of [-1, 1]) b.box(x + s * 0.95, y, z, 0.35, 0.45, 4, 'planks', { collide: false });
      }
      b.wall(fx0, -5, fx1, -5, h, 0.16, 'plaster_a', [dr(6), dr(18)], y);
      b.wall(fx0, 5, fx1, 5, h, 0.16, 'plaster_a', [dr(8), dr(19)], y);
      for (const s of [-1, 1]) b.wall(77, s < 0 ? fz0 : 5, 77, s < 0 ? -5 : fz1, h, 0.16, 'plaster_a', [dr(7)], y);
      put('reception_desk', 82, 3, PI, y);
      for (const [t, x, z] of [['office_desk', 71, -11], ['filing_cabinet', 67, -16.6], ['office_desk', 83, -12], ['bookshelf', 86, -17], ['radio_set', 82, 11], ['office_desk', 83, 14], ['waiting_chairs', 70, 10], ['waiting_chairs', 70, 14]]) put(t, x, z, 0, y);
    } else if (f === 1) {
      for (const z of [-17.5, -8.5]) b.wall(wx0, z, wx1, z, h, 0.16, 'plaster_a', [dr(8), dr(25), dr(43)], y);
      for (let x = wx0 + 12; x < wx1 - 6; x += 12.4) for (const s of [-1, 1]) b.wall(x, s < 0 ? wz0 : -8.5, x, s < 0 ? -17.5 : wz1, h, 0.16, 'plaster_a', [], y);
      for (let x = wx0 + 4; x < wx1 - 4; x += 6.2) for (const z of [-23.4, -2.6]) put(Math.round(x) % 2 ? 'hospital_bed' : 'gurney', x, z, 0, y);
      for (const z of [-5, 5]) b.wall(fx0, z, fx1, z, h, 0.16, 'plaster_a', [dr(7), dr(18)], y);
      for (const [t, x, z] of [['military_crate', 71, -12], ['locker', 84, -14], ['military_crate', 72, 12], ['office_desk', 84, 13]]) put(t, x, z, 0, y);
    }
    const spots = low ? [[71, -9], [84, -9], [71, 8], [84, 16], [-70, -13], [-58, -13], [-48, -13], [-80, -13]] : [];
    for (const [x, z] of [...spots, [-35, 0], [-35, -20], [62, 10], [62, -22], [10, -25], [30, 25]]) if (rng.chance(0.85)) b.loot(x, z, y + 0.02);
    if (low) for (const [x, z] of [[-80, -13], [-64, -13], [-48, -13], [71, -10], [84, 0], [71, 10]]) b.light(x, y + 3, z, 'lamp');
  }

  // ---- the roofs. Parapets; piers up the walls
  const y = 0.12 + H, y2 = 0.12 + 2 * storey;
  const wells = (list, z, d) => list.map(([a, c]) => [a, z - d, c, z + d]);
  const mid = wells([[-26, -9], [4, 22], [34, 50]], 0, 1.35), sides = [-1, 1].flatMap((s) => wells([[-16, -2], [4, 18], [24, 38]], s * 11.5, 1.05));
  const rl = laneL(1), rr = laneR(1);
  slab(b, y, [mx0, -hd, mx1, hd], [...mid, ...sides, [rl - LANE / 2, zM, rl + LANE / 2, zM + L], [rr - LANE / 2, zM, rr + LANE / 2, zM + L]], 'tarmac', SLAB, C);
  const lip = (ax, az, bx, bz, at) => {
    const l = Math.hypot(bx - ax, bz - az), along = Math.abs(bx - ax) > Math.abs(bz - az), x = (ax + bx) / 2, z = (az + bz) / 2;
    b.box(x, at - 0.35, z, along ? l + 0.5 : 0.8, 1.35, along ? 0.8 : l + 0.5, 'olive');
    b.box(x, at - 0.8, z, along ? l + 0.7 : 1, 0.45, along ? 1 : l + 0.7, 'concrete', { collide: false });
    b.box(x, at + 1, z, along ? l + 0.5 : 0.84, 0.07, along ? 0.84 : l + 0.5, 'hall_dark', { collide: false });
    for (let q = 1.5; q < l - 1; q += 3.1) b.box(along ? ax + q : x, at - 0.36, along ? z : az + q, along ? 0.5 : 0.92, 1.47, along ? 0.92 : 0.5, 'planks', { collide: false });
  };
  for (const s of [-1, 1]) lip(mx0, s * (hd - 0.2), mx1, s * (hd - 0.2), y);
  lip(mx0 + 0.2, -hd, mx0 + 0.2, hd, y);
  lip(mx1 - 0.2, -hd, mx1 - 0.2, hd, y);
  lip(wx0, wz0 + 0.2, wx1, wz0 + 0.2, y2), lip(wx0, wz1 - 0.2, wx1, wz1 - 0.2, y2), lip(wx0 + 0.2, wz0, wx0 + 0.2, wz1, y2);
  lip(fx0, fz0 + 0.2, fx1, fz0 + 0.2, y2), lip(fx0, fz1 - 0.2, fx1, fz1 - 0.2, y2), lip(fx1 - 0.2, fz0, fx1 - 0.2, fz1, y2);
  for (let x = mx0 + 5.5; x < mx1; x += 9.2) for (const s of [-1, 1]) pier(x, s * (hd + 0.28), H, true);
  for (let x = wx0 + 5.5; x < wx1; x += 9.2) for (const z of [wz0 - 0.28, wz1 + 0.28]) pier(x, z, 2 * storey, true);
  for (let z = fz0 + 5.5; z < fz1; z += 9.2) pier(fx1 + 0.28, z, 2 * storey, false);
  // the glass houses: posts, panes on a low wall, a flat lid; a door at each end, and in the long one two on either side
  const glasshouse = (a, c, z, r, h2, gates) => {
    const l = c - a, pane = [];
    for (let s = 1.2; s < l - 0.8; s += 2.3) pane.push(gates.some((q) => Math.abs(s - q) < 2) ? null : { at: s, w: 2.1, y0: 0.75, y1: h2 - 0.35, glass: true });
    for (const s of [-1, 1]) b.wall(s < 0 ? a : c, z + s * r, s < 0 ? c : a, z + s * r, h2, 0.16, 'metal', [...pane.filter(Boolean).map((o) => (s < 0 ? o : { ...o, at: l - o.at })), ...gates.map((q) => ({ at: s < 0 ? q : l - q, w: 1.6, y0: 0, y1: 2.3 }))], y);
    for (const x of [a, c]) b.wall(x, x === a ? z + r : z - r, x, x === a ? z - r : z + r, h2, 0.16, 'metal', [{ at: r, w: 1.7, y0: 0, y1: 2.3 }], y);
    glassRoof(b, a, c, z, r, y + h2);
    b.roofSpan((a + c) / 2, z, l / 2, r, H + h2, 0.3);
  };
  glasshouse(mx0 + 0.9, mx0 + 34, 0, 3.6, 2.7, [14, 28]);
  glasshouse(mx0 + 40, mx0 + 64, 0, 3.6, 2.7, [12]);
  glasshouse(mx1 - 34, mx1 - 0.9, 0, 3.6, 2.7, [6, 20]);
  for (const s of [-1, 1]) for (const [a, c] of [[-19, 0.5], [2, 20], [22, 40]]) glasshouse(a, c, s * 11.5, 2.4, 2.4, [(c - a) / 2]);
  // the mast, on its feet
  for (let k = 0; k < 8; k++) b.box(14, y + k * 2.4, 20, 0.5 - k * 0.04, 2.42, 0.5 - k * 0.04, k % 2 ? 'hall_white' : 'shut_red');
  for (const [dx, dz] of [[-5, 0], [4.6, 0], [0, -4.6]]) b.beam([14, y + 14, 20], [14 + dx, y + 0.1, 20 + dz], 0.04, 0.04, 'hall_dark', { collide: false });
  b.box(14, y, 20, 2, 0.6, 2, 'concrete');
  for (const q of [mid, sides]) for (const [a, z0, d, z1] of q) rail(b, a, z0, d, z0, y), rail(b, a, z1, d, z1, y), rail(b, a, z0, a, z1, y), rail(b, d, z0, d, z1, y);
  for (const [x, z] of [[-28, 21], [-6, 22], [20, 20.5], [48, 22], [-30, -21], [4, -22], [34, -20.5], [54, -21]]) aircon(b, x, y, z, 1.15);
  for (const [x, z, q] of [[-14, 21, 0], [12, -21, 1], [44, -23, 0]]) for (let i = 0; i < 3; i++) b.box(x + i * 1.6, y, z, 1.2, 1.2 + (q ? 0.4 : 0), 1.2, 'planks');
  for (let x = wx0 + 8; x < wx1 - 10; x += 14) skylight(b, x, y2, -13, 9, 3);
  for (const [x, z] of [[77, -11], [80, 10]]) b.box(x, y2, z, 3, 1.4, 2.2, 'metal');
  for (const [x, z, at] of [[-20, 20, y], [30, 22, y], [58, -14, y], [-34, 7, y], [0, -20, y], [-75, -5, y2], [-50, -21, y2], [84, 0, y2], [70, -14, y2]]) b.loot(x, z, at + 0.02);
  for (let x = -30; x < 60; x += 15) b.light(x, y + 2.7, 2.6, 'lamp');
  b.roofSpan((mx0 + mx1) / 2, 0, (mx1 - mx0) / 2, hd, H - 0.1, 0.4);
  b.roofSpan((wx0 + wx1) / 2, (wz0 + wz1) / 2, (wx1 - wx0) / 2, (wz1 - wz0) / 2, 2 * storey - 0.1, 0.4);
  b.roofSpan((fx0 + fx1) / 2, 0, (fx1 - fx0) / 2, (fz1 - fz0) / 2, 2 * storey - 0.1, 0.4);
  for (const [x, r] of [[-64, 34], [-14, 46], [30, 46], [76, 28]]) b.clear(x, 0, r);
  // the goods lift down to the dungeon: behind a wall across the wing's corner, its door in it, the kitchen's store beside it
  if (lift) {
    const [cx, cz] = lift, front = cz - CAR - 0.08, side = cx - CAR - 0.25, far = side - 5.4;
    b.wall(far, front, wx1, front, h, 0.16, 'plaster_a', [dr(2.4), { at: cx - far, w: 2.62, y0: 0, y1: 2.9 }], 0.12, { skirt: [1.05, 'shut_green'] });
    b.wall(far, front, far, wz1, h, 0.16, 'plaster_a', [], 0.12, { skirt: [1.05, 'shut_green'] });
    b.box(side + 0.125, 0.12, (front + wz1) / 2, 0.25, h, wz1 - front - 0.2, 'concrete');
    for (const [t, x, z, r] of [['shelf', far + 1.2, wz1 - 0.7, 0], ['shelf', far + 3.2, wz1 - 0.7, 0], ['crate_small', side - 0.8, wz1 - 1, 0.3]]) put(t, x, z, r, 0.12);
    tube(b, far + 2.4, 0.12 + h - 0.02, (front + wz1) / 2, true);
    b.loot(far + 3.4, front + 1.3, 0.14);
    b.box(cx - 1.75, 1.3, front - 0.1, 0.24, 0.36, 0.05, 'metal', { collide: false }), b.box(cx - 1.75, 1.42, front - 0.13, 0.1, 0.1, 0.02, 'hall_glow', { collide: false });
  }
  towers.push(planOf(b, { hw, hd, n, storey, flights }));
}
