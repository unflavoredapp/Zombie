// The passenger side of the airport (airport.js): the headhouse with its bend come down, Concourses A to D with their
// gates and what stands at them, the old control tower between A and B, the parking garage and the car parks. All of
// it stands where layout.js has it, near enough at its real size.
import { ZONE, CONT } from '../defs.js';
import { LEVEL, SOUTH_HALL, CORE, NORTH_HALL, CONC_A, CONC_B, CONC_C, CONC_D, POD, OLD_TOWER, MOUTHS } from './layout.js';
import { strokes } from './letters.js';
import { JETWAY } from './field.js';

const PI = Math.PI;
const FL = 0.12; // a room's floor over the ground
const H = 4.6; // from a concourse's floor to its roof

export function buildTerminal({ rng, kit, ck, weed, field = null }) {
  const { Builder, door, win, gap } = kit;
  const { groundRoom, partition, solid, extra, heap, jagged, signAt, block, drumFire } = ck;
  const hole = (at, w, y0, y1) => ({ at, w, y0, y1 });
  const builder = (x, z, ry, zone) => {
    const b = new Builder(x, z, ry, LEVEL);
    b.zone = zone;
    return b;
  };
  const on = { ly: FL };
  const lie = (b, type, x, z, ly = FL) => b.prop(type, x, z, rng.range(0, 6), { nocollide: true, ly, seed: rng.int(0, 5) });
  const CLUTTER = ['suitcases', 'suitcases', 'paper_scatter', 'litter', 'skeleton', 'corpse', 'blood_pool', 'ceiling_debris', 'stroller', 'glass_shards'];
  const FIND = [[CONT.DUFFEL, 'duffel_bag'], [CONT.DUFFEL, 'duffel_bag'], [CONT.CABINET, 'cabinet'], [CONT.LOCKER, 'locker'], [CONT.FRIDGE, 'fridge'], [CONT.CRATE, 'crate']];
  // something to search, set down where it fits (a bag anywhere on the floor)
  const find = (b, x, z, ry, [ctype, prop] = rng.pick(FIND)) => {
    const bag = prop === 'duffel_bag';
    if (!bag && !ck.fits(b, prop, x, z, ry, FL)) return;
    b.cont(ctype, x, z, { prop, ry: bag ? rng.range(0, 6) : ry, nocollide: bag, ly: FL, seed: rng.int(0, 9999) });
  };
  // big letters of steel along a wall or a roof's edge: the middle of the word at (lx, ly, lz), read from the frame's -Z
  const name = (b, text, lx, ly, lz, h, mat = 'plaster') => {
    for (const [x, y, len, a] of strokes(text, h)) b.box(lx - x, ly + y - h * 0.08, lz, len, h * 0.16, 0.22, mat, { rz: -a, collide: false });
  };

  // ---------------------------------------------------------------- the aeroplanes
  // An airliner 34 m long, its nose to the builder's -Z: a skin of rings, wings swept back, engines hung under them.
  // What is solid is said apart (hidden boxes): the body from over a head up, the engines, the wheels, the fin
  const airliner = (x, z, ry, zone, { stripe = 'rust', broken = 0 } = {}) => {
    const b = builder(x, z, ry, zone);
    const CY = 4.75;
    const tube = (z0, len, r, y = CY, mat = 'aircraft') => b.cyl(0, y - len / 2, z0 + len / 2, r, len, mat, { rz: PI / 2, ry: PI / 2, sides: 18, collide: false });
    tube(-13, 24, 1.9);
    tube(-14.4, 1.4, 1.72, CY - 0.06);
    tube(-15.6, 1.2, 1.36, CY - 0.18);
    tube(-16.5, 0.9, 0.86, CY - 0.32);
    tube(-17, 0.5, 0.42, CY - 0.42);
    for (const [z0, len, r, up] of [[11, 2.2, 1.66, 0.18], [13.2, 2.2, 1.26, 0.45], [15.4, 1.9, 0.8, 0.74]]) tube(z0, len, r, CY + up);
    for (const sx of [-1, 1]) {
      // the cabin's line, its windows, the doors
      b.box(sx * 1.86, CY - 0.62, -1, 0.1, 0.34, 23.8, stripe, { collide: false });
      for (let k = -12; k <= 10.4; k += 1.12) if (rng.chance(0.93)) b.box(sx * 1.87, CY + 0.12, k, 0.08, 0.34, 0.26, 'dark', { collide: false });
      for (const dz of [-12, 9.6]) b.box(sx * 1.84, CY - 0.8, dz, 0.12, 1.75, 0.85, 'metal', { collide: false });
      // the wing: three lengths of it, swept back and thinner to the tip
      if (broken !== sx) {
        for (const [d, w, zz, chord, y] of [[3.8, 4.6, 0.9, 5.2, 3.3], [8, 4.4, 2.7, 3.8, 3.42], [12.4, 4.8, 4.8, 2.5, 3.55]]) b.box(sx * d, y, zz, w + 0.4, 0.5, chord, 'aircraft', { ry: -sx * 0.42 });
        b.box(sx * 14.9, 3.6, 6, 0.14, 1.5, 1.4, stripe, { collide: false });
      } else {
        b.box(sx * 3.4, 3.3, 0.7, 4, 0.5, 5.2, 'aircraft', { ry: -sx * 0.42 });
        b.box(sx * 9, 0.02, 4.4, 9.6, 0.5, 3.2, 'aircraft', { ry: -sx * 0.7 });
      }
      b.cyl(sx * 5.4, 2.25 - 1.8, -0.8, 0.98, 3.6, 'metal', { rz: PI / 2, ry: PI / 2, sides: 16, collide: false });
      b.cyl(sx * 5.4, 2.25 - 0.1, -2.62, 0.78, 0.2, 'dark', { rz: PI / 2, ry: PI / 2, sides: 16, collide: false });
      solid(b, sx * 5.4, 1.27, -0.8, 1.8, 2.1, 3.5, 'metal');
      b.box(sx * 2.5, 0, 2.6, 0.55, 3.3, 0.9, 'tire');
      b.box(sx * 3.1, CY + 1.1, 15, 4.4, 0.16, 1.7, 'aircraft', { ry: -sx * 0.4, collide: false });
    }
    solid(b, 0, 2.95, -1, 3.3, 3.5, 26, 'metal');
    b.box(0, 0, -11.6, 0.4, 3, 0.6, 'tire');
    // the fin: two slabs of it leaning back
    b.box(0, CY + 1.3, 13.4, 0.26, 2.6, 3.8, 'aircraft', { collide: false });
    b.box(0, CY + 3.4, 14.9, 0.24, 2.5, 2.7, stripe, { collide: false });
    b.box(0, CY + 0.55, -14.6, 1.7, 0.62, 0.9, 'dark', { collide: false });
    b.clear(0, 0, 18);
    return b;
  };

  // ---------------------------------------------------------------- the headhouse
  // THE SOUTH HALL: ticketing. Its front (east) is glass on the drive, its back the way through to the concourses
  {
    const { x, z, w, d, h } = SOUTH_HALL;
    const b = builder(x, z, 0, ZONE.AP_TERMINAL);
    const top = z - d / 2;
    const e = [];
    for (let a = 5; a < d - 3; a += 7.4) e.push(Math.round(a / 7.4) % 3 === 1 ? gap(a, 2.6, 2.9) : (rng.chance(0.4) ? hole : win)(a, 5.6, 0.7, 4.2));
    const R = groundRoom(b, 0, 0, w, d, h, 'concrete', {
      n: [gap(13, 7, 3.6)],
      s: [gap(x + w / 2 - 506.5, 7.4, 3.6), win(3.4, 3.4, 0.8, 3.4)],
      w: [gap(z + d / 2 + 158, 7, 3.6), win(14, 6, 1.6, 4), win(28, 6, 1.6, 4), field ? win(42, 6, 1.6, 4) : hole(42, 6, 1.6, 4), field ? gap(z + d / 2 - JETWAY.z, 2.9, 2.7) : door(56, 1.6)],
      e,
    }, { roof: 'flat', roofMat: 'roofing', floorMat: 'concrete', lino: true, tint: 1 });
    void top;
    // the check-in islands down the middle of it, a queue's worth of ground each side
    for (const lz of [-26, -12, 6, 20]) {
      for (const dx of [-3.6, 0, 3.6]) b.prop('reception_desk', dx - 1, lz, 0, { ...on, seed: (lz + dx) & 1 });
      b.box(-1, 2.95, lz + 1.4, 11, 0.9, 0.24, 'metal', { collide: false });
      for (const dx of [-6.2, 4.2]) b.box(dx, FL, lz + 1.4, 0.3, 3.9, 0.3, 'metal');
      b.box(-1, FL, lz + 1.7, 9, 0.5, 0.9, 'tire'); // (the belt behind the desks)
      b.loot(-4.6, lz, FL + 1.14);
      for (let k = 0; k < 4; k++) lie(b, CLUTTER[rng.int(0, CLUTTER.length - 1)], rng.range(-9, 9), lz - rng.range(2, 6));
      find(b, rng.range(-9, 9), lz - rng.range(3, 5), 0, FIND[0]);
    }
    // the offices behind a partition down its west side
    partition(b, R, -13, 27, -5, 27, 4, 'plaster', [door(6, 1.3)]);
    partition(b, R, -5, 27, -5, 36, 4, 'plaster', [door(4.4, 1.3)]);
    partition(b, R, -13, 36, -5, 36, 4, 'plaster', []);
    extra(b, 'office_desk', -9, 31, 0, on);
    find(b, -12.4, 33, -PI / 2, FIND[3]);
    find(b, -7.4, 35.4, 0, FIND[2]);
    b.loot(-10, 29, FL + 0.02);
    for (const [lx, lz] of [[8, -35], [9, -20], [9, 0], [8.6, 13], [9, 30]]) {
      extra(b, 'waiting_chairs', lx, lz, PI / 2, on);
      extra(b, 'trash_bin', lx + 2, lz + 2, 0, on);
      extra(b, 'vending_machine', 12.2, lz + 3.7, PI / 2, on);
    }
    for (let lz = -36; lz < 40; lz += 9) for (const lx of [-6, 6]) b.prop('ceiling_lamp', lx, lz, 0, { nocollide: true, ly: h - 0.02, seed: rng.int(0, 2) });
    drumFire(b, -9.6, -4);
    b.loot(-10, 14, FL + 0.02);
    b.loot(4, 38, FL + 0.02);
    // the drive's side: a canopy on its posts, the kerb, and the name on the roof
    for (let lz = -38; lz <= 38; lz += 9.5) if (Math.abs(z + lz - MOUTHS.station.z) > 5) b.cyl(18.2, 0, lz, 0.22, 4.4, 'metal', { sides: 10 });
    b.box(16.4, 4.4, 0, 6.2, 0.45, 80, 'concrete', { collide: false });
    b.roofSpan(16.4, 0, 3.1, 40, 4.4, 0.45);
    const front = builder(x + w / 2 + 0.4, z, -PI / 2, ZONE.AP_TERMINAL); // (its -Z to the east)
    front.sub(0, 0);
    name(front, 'CLEVELAND HOPKINS', 0, h + 0.8, 0, 2.6);
    front.box(0, h + 0.35, 0.1, 40, 0.3, 0.3, 'rust', { collide: false });
    for (let k = -18; k <= 18; k += 6) front.box(k, h + 0.3, 0.5, 0.12, 2.9, 0.12, 'rust', { collide: false });
    // (the upper level: shut, seen from the drive and the apron)
    block(b, 0, 4, 18, 58, h + 0.3, 1, 3.6, 'glass', 'concrete', { wear: 0.85, lost: 0 });
    for (const [lx, lz, r] of [[21, -14, 0.1], [27, 12, 0], [21.4, 30, 3.1], [27.4, -34, 0.2]]) extra(b, rng.chance(0.4) ? 'city_bus' : 'van_wreck', lx + 11, lz, r, { ly: 0 });
    b.wreck('car_open', 21.6, 8, 0.1, { ly: 0, seed: 1 });
    b.wreck('ambulance', 21.8, 20, 0.05, { ly: 0, trunk: false });
    b.wreck('car_wreck', 21.4, -30, 3.2, { ly: 0 });
    for (const lz of [-34, -8, 16, 33]) extra(b, 'street_bench', 15.2, lz, -PI / 2, { ly: 0 });
    for (let k = 0; k < 12; k++) lie(b, CLUTTER[rng.int(0, 5)], rng.range(14.5, 18), rng.range(-38, 38), 0);
  }
  // THE MIDDLE: security, where the concourses meet
  {
    const { x, z, w, d, h } = CORE;
    const b = builder(x, z, 0, ZONE.AP_TERMINAL);
    groundRoom(b, 0, 0, w, d, h, 'concrete', {
      n: [gap(488.8 - (x - w / 2), 7.4, 3.6)],
      s: [door(5, 1.6), hole(12, 5, 0.8, 3.4), win(19, 5, 0.8, 3.4)],
      w: [gap(z + d / 2 + 164.8, 7.4, 3.6), win(5, 4, 0.8, 3.4)],
      e: [gap(-158 - (z - d / 2), 7, 3.6)],
    }, { roof: 'flat', roofMat: 'roofing', floorMat: 'concrete', lino: true, tint: 3 });
    for (const lz of [-6, 0, 6]) {
      b.box(-2, FL, lz, 5.4, 0.85, 0.9, 'metal'); // the belts, and the arch beside each
      b.box(-2, FL + 0.85, lz, 1.9, 0.75, 1.1, 'dark');
      for (const dz of [1.35, 2.55]) b.box(-2, FL, lz + dz, 0.5, 2.3, 0.18, 'metal');
      b.box(-2, FL + 2.3, lz + 1.95, 0.5, 0.25, 1.4, 'metal', { collide: false });
    }
    b.prop('sandbag_nest', 6, 10.4, PI / 2, { ...on, seed: 0 });
    b.cont(CONT.AMMO_BOX, 9.8, -11.6, { prop: 'military_crate', ry: PI / 2, ly: FL });
    b.cont(CONT.LOCKER, 0, 14.5, { prop: 'locker', ry: 0, ly: FL });
    for (let k = 0; k < 9; k++) lie(b, CLUTTER[rng.int(0, CLUTTER.length - 1)], rng.range(-10, 10), rng.range(-13, 13));
    b.loot(5, 0, FL + 0.02);
    b.loot(-9, -10, FL + 0.02);
  }
  // THE NORTH HALL, bent back along the drive: baggage claim. Where it met the south hall the roof is down
  {
    const { at, dir, len, w, h } = NORTH_HALL;
    const b = builder(at[0] + dir[0] * (len / 2 + 1), at[1] + dir[1] * (len / 2 + 1), Math.atan2(dir[0], dir[1]), ZONE.AP_TERMINAL);
    const side = (k0) => {
      const l = [];
      for (let a = 6, k = k0; a < len - 4; a += 8.6, k++) l.push(k % 3 === 0 ? gap(a, 2.6, 2.9) : (rng.chance(0.45) ? hole : win)(a, 6, 0.7, 4.2));
      return l;
    };
    groundRoom(b, 0, 0, w, len, h, 'concrete', { n: [gap(12, 8, 3.6)], s: [win(5, 5, 0.8, 4), door(12, 1.6), hole(19, 5, 0.8, 4)], w: side(1), e: side(2) }, { roof: 'flat', roofMat: 'roofing', floorMat: 'concrete', lino: true, tint: 2 });
    for (const lz of [-22, -4, 14]) {
      // a carousel: a ring of belt round its middle
      b.box(0, FL, lz, 3.2, 1.3, 7, 'metal');
      for (const sx of [-1, 1]) b.box(sx * 2.15, FL, lz, 1.1, 0.5, 9.2, 'tire');
      for (const sz of [-1, 1]) b.box(0, FL, lz + sz * 4.05, 3.2, 0.5, 1.1, 'tire');
      for (let k = 0; k < 5; k++) b.prop('suitcases', rng.range(-5, 5) > 0 ? rng.range(3.2, 6) : rng.range(-6, -3.2), lz + rng.range(-5, 5), rng.range(0, 6), { nocollide: true, ly: FL, seed: k });
      b.loot(0, lz + rng.range(-2, 2), FL + 1.32);
      find(b, 6.4, lz + 2, 0, FIND[0]);
      find(b, -11.4, lz + 4.8, -PI / 2);
    }
    extra(b, 'reception_desk', 7, 27, 0, on);
    extra(b, 'vending_machine', 11.2, 24, PI / 2, on);
    extra(b, 'waiting_chairs', -8, 27, 0, on);
    extra(b, 'phone_booth', -11, 30.6, -PI / 2, on);
    for (let k = 0; k < 14; k++) lie(b, CLUTTER[rng.int(0, CLUTTER.length - 1)], rng.range(-10, 10), rng.range(-33, 33));
    for (let lz = -31; lz < 34; lz += 9) b.prop('ceiling_lamp', 0, lz, PI / 2, { nocollide: true, ly: h - 0.02, seed: rng.int(0, 2) });
    b.loot(8, -30, FL + 0.02);
    b.loot(-9, 31, FL + 0.02);
    // (the way in to its gap, open to the sky: what came down of the bend)
    const f = builder(516, -178, 0, ZONE.AP_TERMINAL);
    heap(f, -8.6, 1.4, 2.6, 2.2, 1.6, { ly: 0, brick: 0.1, across: true });
    heap(f, 10.6, 3.4, 2.4, 1.9, 1.4, { ly: 0, brick: 0.1, across: true });
    f.box(-7, 0.3, 1, 3.4, 0.3, 2.4, 'concrete', { rz: 0.3, collide: false });
    for (const [lx, lz, t] of [[-2, 0, 'debris'], [2.6, 3, 'debris'], [5.4, -1, 'skeleton'], [0.4, 4, 'glass_shards']]) lie(f, t, lx, lz, 0);
    f.loot(4.6, 5, 0.04);
    weed(f, -4.4, 4.6, 1.1);
    weed(f, 7.4, 5, 0.9);
  }

  // ---------------------------------------------------------------- the concourses
  // A long hall of gates: seats in rows by the glass, a desk and a door to the apron at each gate, stalls down the
  // middle, the closed ends of things. Its frame: the terminal at -Z, the gates on down +Z.
  // side: which way its gates are looked at first; planes: [how far along, side, options]; shut: it has been closed for years
  const concourse = (C, zone, letter, planes, o = {}) => {
    const { at, dir, len, w } = C;
    const b = builder(at[0] + (dir[0] * len) / 2, at[1] + (dir[1] * len) / 2, Math.atan2(dir[0], dir[1]), zone);
    const hw = w / 2;
    const GATE = 17;
    const side = (off) => {
      const l = [];
      for (let a = off, k = 0; a < len - 4; a += GATE / 2, k++) {
        if (k % 2) l.push(k % 4 === 1 ? door(a, 1.6) : { at: a, w: 1.3, y0: 0, y1: 2.2 });
        else l.push((rng.chance(o.shut ? 0.6 : 0.35) ? hole : win)(a, 5, 0.75, 3.3));
      }
      return l;
    };
    const R = groundRoom(b, 0, 0, w, len, H, 'concrete', {
      n: [gap(hw, Math.min(8, w - 5), 3.6)],
      s: o.end || [win(hw, 6, 0.75, 3.3), door(2.4, 1.4)],
      w: side(5.5),
      e: side(5.5),
    }, { roof: 'flat', roofMat: 'roofing', floorMat: 'concrete', lino: true, tint: o.tint ?? 0 });
    // shops in the middle of it: a box of a room each, open at the front
    for (let lz = -len / 2 + 30, k = 0; lz < len / 2 - 16; lz += 34, k++) {
      const s = 5.6;
      partition(b, R, -2.2, lz, -2.2, lz + s, H, 'plaster', [gap(s / 2, 2.4, 2.4)]);
      partition(b, R, 2.2, lz, 2.2, lz + s, H, 'plaster', k % 2 ? [gap(s / 2, 2.4, 2.4)] : []);
      partition(b, R, -2.2, lz, 2.2, lz, H, 'plaster', []);
      partition(b, R, -2.2, lz + s, 2.2, lz + s, H, 'plaster', []);
      if (o.shut) extra(b, 'cabinet', 0.8, lz + 5, 0, on);
      else {
        extra(b, k % 2 ? 'display_fridge' : 'shop_gondola', 1, lz + 0.8, PI, on);
        extra(b, 'checkout_counter', 0.6, lz + 4.6, 0, on);
      }
      b.loot(-0.6, lz + s / 2, FL + 0.02);
      find(b, 1.4, lz + 2.8, PI / 2, FIND[rng.int(2, 4)]);
    }
    // the gates
    for (let g = 0, lz = -len / 2 + 9; lz < len / 2 - 7; lz += GATE, g++) {
      for (const sx of [-1, 1]) {
        if (!o.shut || rng.chance(0.4)) for (const dz of [-2.4, 0.2, 2.8]) if (rng.chance(0.8)) extra(b, 'waiting_chairs', sx * (hw - 2.5), lz + dz, sx * PI / 2 + (rng.chance(0.2) ? rng.range(-0.6, 0.6) : 0), on);
        if (sx === (g & 1 ? 1 : -1)) extra(b, 'reception_desk', sx * (hw - 3.4), lz + 6.2, sx * PI / 2, on);
        else extra(b, ['vending_machine', 'trash_bin', 'phone_booth', 'newspaper_box'][(g + (sx > 0 ? 1 : 0)) & 3], sx * (hw - 0.75), lz + 4.2, sx * PI / 2, on);
        for (let k = rng.int(1, 3); k > 0; k--) lie(b, CLUTTER[rng.int(0, CLUTTER.length - 1)], sx * rng.range(2.8, hw - 1), lz + rng.range(-7, 7));
        if (rng.chance(o.shut ? 0.35 : 0.55)) find(b, sx * (hw - rng.range(1, 3.6)), lz + rng.range(-6, 6), sx * PI / 2);
        // the gate's letter and number over its door, outside
        const f = b.sub(sx * (hw + 0.2), lz + 0.75, -sx * PI / 2);
        if (g % 2 === 0) for (const [x, y, l, a] of strokes(letter, 1.1)) f.box(-x, 3.3 + y, 0, l, 0.18, 0.1, 'plaster', { rz: -a, collide: false });
      }
      b.prop('ceiling_lamp', 0, lz + 5, 0, { nocollide: true, ly: H - 0.02, seed: rng.int(0, 2) });
      if (rng.chance(0.6)) b.loot(rng.range(-1, 1) * (hw - 3), lz + rng.range(-3, 3), FL + 0.02);
      // on the roof: plant, ducts
      if (g % 3 === 1) b.box(rng.range(-3, 3), H + 0.3, lz, 2.6, 1.3, 3.4, 'metal', { collide: false });
    }
    if (rng.chance(0.8)) drumFire(b, hw - 2, len / 2 - 11);
    // the aeroplanes at their gates, and the bridges to them
    for (const [s, sx, opt] of planes) {
      const lz = -len / 2 + s;
      const bridge = b.sub(sx * (hw + 0.2), lz, sx > 0 ? -PI / 2 : PI / 2); // (its -Z out over the apron... its +Z back to the wall)
      void bridge;
      // the bridge: a tube of steel from the wall out over the apron, on a leg on wheels
      b.box(sx * (hw + 6), 2.95, lz, 11.4, 2.6, 2.5, 'metal');
      b.box(sx * (hw + 12.6), 2.95, lz + 0.5, 2.6, 2.7, 3.6, 'metal');
      for (const dz of [-1.27, 1.27]) b.box(sx * (hw + 6), 3.8, lz + dz, 10.6, 0.9, 0.04, 'dark', { collide: false });
      b.box(sx * (hw + 9.6), 0, lz, 0.6, 3, 1.6, 'rust');
      if (!opt?.empty) {
        const [px, pz] = [b.wx(sx * (hw + 21), lz + 9.6), b.wz(sx * (hw + 21), lz + 9.6)];
        const p = airliner(px, pz, b.ry + sx * 0.12, zone, opt);
        for (const [t, x, z, r] of [['baggage_cart', -6.4, -8, 0.3], ['baggage_cart', -6.6, -11.4, 0.4], ['traffic_cones', 5.8, -7, 0], ['box_truck', 8, 9, 0.5]]) extra(p, t, x * sx, z, r, { ly: 0 });
        if (rng.chance(0.7)) p.cont(CONT.FREIGHT, 4.4 * sx, -9.4, { prop: 'crate', ry: 0.3 });
        lie(p, 'suitcases', 3, 5, 0);
        lie(p, 'corpse', -3.4, -4, 0);
        p.loot(-3, 7, 0.04);
      }
    }
    b.clear(0, 0, 10);
    for (let lz = -len / 2; lz <= len / 2; lz += 8) b.clear(0, lz, hw + 5);
    return b;
  };
  const plug = (x0, z0, x1, z1, zone) => {
    // (the wedge between a square wall and a concourse that leaves it at an angle, walled up)
    const b = builder((x0 + x1) / 2, (z0 + z1) / 2, 0, zone);
    b.box(0, 0, 0, Math.max(0.45, Math.abs(x1 - x0)), H, Math.max(0.45, Math.abs(z1 - z0)), 'concrete');
  };
  const near = (C, sx) => [C.at[0] + (C.dir[1] * sx * C.w) / 2, C.at[1] - (C.dir[0] * sx * C.w) / 2];
  concourse(CONC_A, ZONE.AP_CONC_A, 'A', [[58, -1, { stripe: 'rust' }], [106, -1, { broken: 1 }], [126, 1, { stripe: 'metal' }]], { tint: 4 });
  // (where the jumbo of Conquest lies, no other stands)
  concourse(CONC_B, ZONE.AP_CONC_B, 'B', field ? [] : [[44, -1, { stripe: 'rust' }], [78, 1, { stripe: 'olive' }]], { tint: 5 });
  concourse(CONC_C, ZONE.AP_CONC_C, 'C', [...(field ? [] : [[46, -1, { stripe: 'olive' }]]), [104, 1, { stripe: 'rust' }], [94, -1, { empty: true }], [140, -1, { broken: -1, stripe: 'metal' }]], { end: [gap(CONC_C.w / 2, 8, 3.6)], tint: 2 });
  concourse(CONC_D, ZONE.AP_CONC_D, 'D', [[34, -1, { empty: true }], [92, -1, { empty: true }], [132, -1, { stripe: 'rust' }]], { shut: true, tint: 0 });
  for (const [C, wall, axis] of [[CONC_A, CORE.z - CORE.d / 2, 'z'], [CONC_B, CORE.x - CORE.w / 2, 'x'], [CONC_C, SOUTH_HALL.z + SOUTH_HALL.d / 2, 'z']]) {
    for (const sx of [-1, 1]) {
      const [x, z] = near(C, sx);
      if (axis === 'z' && Math.abs(z - wall) > 1) plug(x, z, x, wall, ZONE.AP_TERMINAL);
      if (axis === 'x' && Math.abs(x - wall) > 1) plug(x, z, wall, z, ZONE.AP_TERMINAL);
    }
  }
  // THE POD at the end of C: eight sides of glass round a drum of a column
  {
    const b = builder(POD.x, POD.z, Math.atan2(CONC_C.dir[0], CONC_C.dir[1]), ZONE.AP_CONC_C);
    const n = 10;
    const r = POD.r;
    const p = (k) => [Math.sin(((k - 0.5) / n) * 2 * PI) * r, -Math.cos(((k - 0.5) / n) * 2 * PI) * r];
    for (let k = 0; k < n; k++) {
      const [x0, z0] = p(k);
      const [x1, z1] = p(k + 1);
      const L = Math.hypot(x1 - x0, z1 - z0);
      const ops = k === 0 ? [gap(L / 2, 8.4, 3.6)] : k % 3 === 0 ? [door(L / 2, 1.6), hole(2.6, 3.4, 0.75, 3.3), win(L - 2.6, 3.4, 0.75, 3.3)] : [(rng.chance(0.5) ? hole : win)(L / 2, 9.6, 0.75, 3.3)];
      b.wall(x0, z0, x1, z1, H, 0.3, 'concrete', ops);
    }
    b.cyl(0, 0, 0, r + 0.4, FL, 'concrete', { sides: n, ry: PI / n });
    b.cyl(0, H, 0, r + 1, 0.5, 'roofing', { sides: n, ry: PI / n });
    // (tiles on the floor and boards under the roof, in strips as wide as the ring is there)
    for (let s = -5; s <= 5; s++) {
      const z = s * 3.8;
      const half = Math.sqrt(Math.max(0, (r * 0.95) ** 2 - (Math.abs(z) + 1.9) ** 2));
      if (half < 3) continue;
      b.box(0, FL, z, half * 2, 0.02, 3.8, 'lino', { collide: false });
      b.box(0, H - 0.04, z, half * 2, 0.03, 3.8, 'ceiling', { collide: false });
    }
    b.cyl(0, H + 0.5, 0, 6, 1.6, 'concrete', { sides: n });
    b.roofSpan(0, 0, r * 0.86, r * 0.86, H, 0.5);
    b.cyl(0, FL, 0, 2.6, H - FL, 'concrete', { sides: 16 });
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 2 * PI + 0.35;
      extra(b, 'waiting_chairs', Math.sin(a) * 13, -Math.cos(a) * 13, -a, on);
      if (k % 2) extra(b, 'reception_desk', Math.sin(a) * 17.6, -Math.cos(a) * 17.6, -a, on);
      if (k % 3 === 0) find(b, Math.sin(a) * 8, -Math.cos(a) * 8, -a);
      lie(b, CLUTTER[rng.int(0, CLUTTER.length - 1)], Math.sin(a + 0.4) * 10, -Math.cos(a + 0.4) * 10);
    }
    b.loot(5, 6, FL + 0.02);
    b.loot(-6, 4, FL + 0.02);
    b.loot(2, -9, FL + 0.02);
    b.clear(0, 0, r + 4);
  }

  // ---------------------------------------------------------------- the old control tower: a cream shaft, its head flared
  {
    const b = builder(OLD_TOWER.x, OLD_TOWER.z, 0.3, ZONE.AP_TERMINAL);
    b.cyl(0, 0, 0, 4.2, 5, 'concrete', { sides: 8 });
    b.cyl(0, 5, 0, 2.9, 25, 'plaster', { sides: 8 });
    for (const [y, r, h] of [[30, 3.5, 1.2], [31.2, 4.3, 1.2], [32.4, 5.1, 1.1]]) b.cyl(0, y, 0, r, h, 'plaster', { sides: 8, collide: false });
    b.cyl(0, 33.5, 0, 4.2, 2.7, 'glass', { sides: 8, collide: false });
    b.cyl(0, 33.5, 0, 2.2, 2.7, 'dark', { sides: 8, collide: false });
    for (let k = 0; k < 8; k++) b.box(Math.sin((k + 0.5) * PI / 4) * 4.2, 33.5, Math.cos((k + 0.5) * PI / 4) * 4.2, 0.16, 2.7, 0.16, 'metal', { collide: false });
    b.cyl(0, 36.2, 0, 4.9, 0.6, 'concrete', { sides: 8, collide: false });
    b.box(0, 36.8, 0, 0.14, 5, 0.14, 'metal', { collide: false });
    b.box(1.4, 37.4, 0.4, 2.6, 0.6, 0.24, 'metal', { ry: 0.5, collide: false });
    b.box(0, 0, -4.3, 1.3, 2.2, 0.1, 'rust', { collide: false });
    b.clear(0, 0, 7);
  }

  // ---------------------------------------------------------------- the parking garage: decks on columns
  {
    const b = builder(616, -112, 0.45, ZONE.AP_GARAGE);
    const [hx, hz, D] = [23, 33, 3.4];
    for (let lx = -hx + 0.6; lx <= hx; lx += 9.12) for (let lz = -hz + 0.6; lz <= hz; lz += 10.96) b.box(lx, 0, lz, 0.6, D * 3 + 0.4, 0.6, 'concrete');
    for (const k of [1, 2, 3]) {
      b.box(0, D * k, 0, hx * 2, 0.45, hz * 2, 'concrete');
      for (const sz of [-1, 1]) b.box(0, D * k + 0.45, sz * (hz - 0.1), hx * 2, 0.9, 0.2, 'concrete');
      for (const sx of [-1, 1]) b.box(sx * (hx - 0.1), D * k + 0.45, 0, 0.2, 0.9, hz * 2 - 0.4, 'concrete');
      for (let n = 0; n < 9; n++) b.prop(['car_wreck', 'car_burnt', 'van_wreck', 'pickup_truck'][rng.int(0, 3)], rng.range(-1, 1) > 0 ? hx - 4 : -hx + 4, -hz + 5 + n * 7, PI / 2 + rng.range(-0.1, 0.1), { ly: D * k + 0.45, seed: n });
    }
    b.roofSpan(0, 0, hx, hz, D, 0.45);
    // the two spiral stairs' towers at its corners, the name on one
    for (const sz of [-1, 1]) b.box(-hx - 1.6, 0, sz * (hz - 6), 3, D * 3 + 3.2, 5, 'concrete');
    const s = b.sub(-hx - 3.2, -hz + 6, PI / 2);
    signAt(s, 0, D * 3 + 1.6, -0.05, 0, 4, 1, 'parking', { far: true });
    // the ground floor: cars in their bays, one row each side of two lanes
    for (const lx of [-17.6, -4.2, 4.6, 17.8]) for (let lz = -27.4; lz <= 28; lz += 5.48) {
      if (!rng.chance(0.42)) continue;
      const t = ['car_wreck', 'car_burnt', 'car_open', 'van_wreck', 'pickup_truck'][rng.int(0, 4)];
      if (ck.fits(b, t, lx, lz, PI / 2)) b.wreck(t, lx, lz, PI / 2 + (rng.chance(0.5) ? PI : 0), { trunk: t !== 'car_burnt' && t !== 'van_wreck' && rng.chance(0.4), seed: rng.int(0, 4) });
    }
    for (let k = 0; k < 9; k++) {
      lie(b, ['litter', 'glass_shards', 'skeleton', 'blood_pool', 'traffic_cones'][k % 5], rng.range(-20, 20), rng.range(-30, 30), 0);
      if (k < 5) b.loot(k % 2 ? -11 : 11.4, -24 + k * 11, 0.04);
    }
    b.prop('barrel', 11, 2, 0, { seed: 2 });
    b.light(11, 1, 2, 'embers');
    b.cont(CONT.TOOLBOX, -11.4, 14, { prop: 'toolbox', ry: 1, nocollide: true });
    b.prop('boom_gate', 11.2, -hz - 2.4, 0, { ground: true });
    b.clear(0, 0, 30);
  }
  // THE RED LOT: rows of what was left for the week
  {
    const b = builder(704, -46, 0.5, ZONE.AP_LOTS);
    for (const lz of [-34, -17, 0, 17, 34]) for (let lx = -36; lx <= 36; lx += 3.1) {
      if (!rng.chance(0.4)) continue;
      const [x, z] = [b.wx(lx, lz), b.wz(lx, lz)];
      if (Math.hypot(x - MOUTHS.lots.x, z - MOUTHS.lots.z) < 15) continue;
      const t = ['car_wreck', 'car_wreck', 'car_burnt', 'car_open', 'pickup_truck', 'van_wreck'][rng.int(0, 5)];
      if (ck.fits(b, t, lx, lz) && kit.levelRoad(x, z) > 6) b.wreck(t, lx, lz, (rng.chance(0.5) ? PI : 0) + rng.range(-0.06, 0.06), { trunk: t !== 'car_burnt' && t !== 'van_wreck' && rng.chance(0.3), seed: rng.int(0, 4) });
    }
    for (const [lx, lz] of [[-26, -26], [0, -26], [26, 25], [-26, 25], [0, 25]]) {
      extra(b, 'streetlight', lx, lz, 0);
      b.loot(lx + 4, lz, 0.04);
    }
    extra(b, 'bus_shelter', 8, 8.6, 0);
    extra(b, 'city_bus', 20, 8.6, PI / 2);
    for (let k = 0; k < 8; k++) lie(b, CLUTTER[rng.int(0, 5)], rng.range(-30, 30), rng.range(-30, 30), 0.01);
  }
  void jagged;
}
