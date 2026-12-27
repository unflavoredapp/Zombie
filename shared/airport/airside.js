// The rest of the airport (airport.js): the runways' and the taxiways' paint and lights, the plane the team flies out
// in and its fuel truck, and what stands round the field - the hangars, the control tower, the fire station, the cargo
// road, the airmail building, the exposition center with its wheel, the research campus, the fuel farm, the fence.
import { ZONE, CONT } from '../defs.js';
import { OUTLYING } from '../mainland-places.js';
import { LEVEL, RUNWAYS, TAXIWAYS, START, ROADS } from './layout.js';

const PI = Math.PI;
const FL = 0.12;
const on = { ly: FL };

export function buildAirside({ rng, plan, ground, kit, ck, K, part }) {
  const { zones, zoneById } = plan;
  const { heightAt, roadDistAt } = ground;
  const { props, clears, addPropColliders, propBlocked, Builder, door, win, gap, spawnPoints, startCrates } = kit;
  const { groundRoom, partition, extra, block, signAt, drumFire, solid } = ck;
  const place = (id, build) => {
    const zn = zoneById[id];
    const b = new Builder(zn.x, zn.z, zn.ry, zn.h);
    b.zone = id;
    b.yard = { x: zn.x, z: zn.z, flat: zn.flat - 2.5 };
    build(b, zn);
  };
  const lie = (b, type, x, z, ly = 0) => b.prop(type, x, z, rng.range(0, 6), { nocollide: true, ly, seed: rng.int(0, 5) });
  const strew = (b, n, hx, hz, ly = 0, what = ['litter', 'paper_scatter', 'skeleton', 'corpse', 'debris', 'blood_pool']) => {
    for (let k = 0; k < n; k++) lie(b, what[rng.int(0, what.length - 1)], rng.range(-hx, hx), rng.range(-hz, hz), ly);
  };

  // ---------------------------------------------------------------- the runways and the taxiways: paint, lights
  const SEG = { a: [0, 6.6, 3, 0.75], g: [0, 3.5, 3, 0.75], d: [0, 0.4, 3, 0.75], f: [-1.1, 5.25, 0.75, 3.5], b: [1.1, 5.25, 0.75, 3.5], e: [-1.1, 1.75, 0.75, 3.5], c: [1.1, 1.75, 0.75, 3.5] };
  const DIGIT = { 0: 'abcdef', 1: 'bc', 2: 'abged', 4: 'fgbc', 6: 'afgedc', 8: 'abcdefg', L: 'fed', R: 'abfeg' };
  const taxiNear = (x, z) => TAXIWAYS.some(([, pts]) => pts.some((p, i) => i && (() => {
    const [ax, az] = pts[i - 1];
    const [ex, ez] = [p[0] - ax, p[1] - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    return Math.hypot(x - ax - ex * t, z - az - ez * t) < 9;
  })()));
  const strips = RUNWAYS.map(([name, a, b, half]) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // (its frame: the first end at +Z, the way a plane leaves from it -Z)
    return { name, half, len, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, ry: Math.atan2(a[0] - b[0], a[1] - b[1]) };
  });
  const NUM = [['24L', '6R'], ['6L', '24R'], ['10', '28']]; // (as read on the way in over each end)
  strips.forEach((r, ri) => {
    const b = new Builder(r.x, r.z, r.ry, LEVEL);
    b.zone = ZONE.AP_CRASH;
    const E = r.len / 2;
    const paint = (lx, lz, sx, sz) => b.box(lx, -0.012, lz, sx, 0.03, sz, 'roadpaint', { collide: false });
    for (let z = -E + 66; z < E - 62; z += 30) if (rng.chance(0.86)) paint(0, z, 0.8, 16);
    for (const end of [-1, 1]) {
      for (let k = -5; k <= 5; k++) if (k) paint(k * 2.3, end * (E - 12), 1.3, 15);
      const text = NUM[ri][end > 0 ? 0 : 1];
      [...text].forEach((ch, i) => {
        const letter = ch === 'L' || ch === 'R';
        const digits = letter ? 1 : text.length - (/[LR]/.test(text) ? 1 : 0);
        const cx = letter ? 0 : (i - (digits - 1) / 2) * 4.4 * end;
        const foot = letter ? 26 : 36;
        for (const s of DIGIT[ch]) {
          const [x, z, sx, sz] = SEG[s];
          paint(cx + x * end, end * (E - foot - z), sx, sz);
        }
      });
      for (const sx of [-1, 1]) {
        paint(sx * 5, end * (E - 78), 2.6, 18);
        for (const dz of [58, 102, 122]) paint(sx * 5, end * (E - dz), 3.4, 7);
      }
      for (const dz of [8, 20, 32, 44]) for (let k = -2; k <= 2; k++) b.prop('runway_light', k * 3, end * (E + dz), 0, { nocollide: true, ground: true, seed: (k + dz) & 1 });
      b.prop('windsock', (r.half + 14) * end, end * (E - 60), 0.4, { ground: true });
    }
    for (const sx of [-1, 1]) {
      for (let z = -E + 4; z < E - 30; z += 34) if (rng.chance(0.85) && !taxiNear(b.wx(sx * r.half, z + 14), b.wz(sx * r.half, z + 14))) paint(sx * (r.half - 1), z + 14, 0.6, 28);
      for (let z = -E + 6; z <= E - 6; z += 42) if (!taxiNear(b.wx(sx * (r.half + 1), z), b.wz(sx * (r.half + 1), z))) b.prop('runway_light', sx * (r.half + 1), z, 0, { nocollide: true, ground: true, seed: (z + sx) & 1 });
    }
    // what stands on it: well off its middle, and none on the plane's run
    for (let z = -E + 90, k = 0; z < E - (ri ? 80 : 420); z += rng.range(110, 190), k++) {
      const sx = rng.chance(0.5) ? 1 : -1;
      extra(b, ['pickup_truck', 'fire_truck', 'car_wreck', 'light_plane', 'army_truck'][k % 5], sx * rng.range(10, 13), z, rng.range(0, 6), { ly: 0 });
      lie(b, ['corpse', 'skeleton', 'suitcases', 'debris'][k % 4], sx * 5, z + 9);
      if (k % 2) b.loot(-sx * 8, z, 0.04);
    }
  });
  for (const [name, pts] of TAXIWAYS) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      const b = new Builder(ax, az, Math.atan2(bx - ax, bz - az), LEVEL);
      b.zone = ZONE.AP_LOTS;
      for (let s = 6; s < L - 6; s += 22) if (rng.chance(0.9)) b.box(0, -0.014, s + 9, 0.34, 0.03, Math.min(18, L - s - 6), 'roadpaint', { collide: false });
      // (the letter of it on a board at either end of a leg)
      if (L > 70 && name.length === 1) {
        const x = b.wx(-9.5, 26);
        const z = b.wz(-9.5, 26);
        if (heightAt(x, z) > LEVEL - 0.3 && !plan.onField(x, z, 0) && roadDistAt(x, z) > 5) {
          b.box(-9.5, 0, 26, 1.7, 0.95, 0.45, 'metal');
          b.clear(-9.5, 26, 2);
        }
      }
    }
  }

  // ---------------------------------------------------------------- the way out: the plane at the threshold of 24L
  const R = strips[0];
  const run = new Builder(R.x, R.z, R.ry, LEVEL);
  run.zone = ZONE.AP_HANGARS;
  const PZ = R.len / 2 - 20;
  const car = { x: run.wx(0, PZ), y: LEVEL, z: run.wz(0, PZ), ry: R.ry, plane: true };
  props.push({ type: 'plane_wreck', x: car.x, y: car.y, z: car.z, ry: car.ry, seed: 7, live: true });
  addPropColliders('plane_wreck', car.x, car.y, car.z, car.ry);
  const truck = { x: run.wx(18, PZ - 10), y: LEVEL, z: run.wz(18, PZ - 10), ry: R.ry - 0.35 };
  props.push({ type: 'fuel_truck', x: truck.x, y: truck.y, z: truck.z, ry: truck.ry, seed: 3 });
  addPropColliders('fuel_truck', truck.x, truck.y, truck.z, truck.ry, props[props.length - 1]);
  clears.push([car.x, car.z, 12], [truck.x, truck.z, 7]);
  const runway = { x: R.x, z: R.z, ry: R.ry, z0: -R.len / 2, z1: R.len / 2, half: R.half, y: LEVEL, truck };
  // (cover to hold it from)
  for (const [t, lx, dz, ry] of [['jersey_barrier', -9, 6, 0.1], ['jersey_barrier', 9, 8, -0.1], ['sandbags', -11, -8, 1.4], ['sandbags', 11.6, 2, 1.7]]) run.prop(t, lx, PZ + dz, ry, { seed: 1 });
  run.cont(CONT.AMMO_BOX, -12, PZ - 3, { prop: 'military_crate', ry: 0.4 });

  // ---------------------------------------------------------------- the entrance: where a game here starts
  {
    const b = new Builder(START.x, START.z, PI / 2, LEVEL); // (its -Z: west, down the drive to the terminal)
    b.zone = ZONE.AP_ENTRANCE;
    for (let i = 0; i < 8; i++) spawnPoints.push({ x: b.wx(-5 + (i % 4) * 3.2, -2 - Math.floor(i / 4) * 3), z: b.wz(-5 + (i % 4) * 3.2, -2 - Math.floor(i / 4) * 3) });
    for (const [lx, lz, ry] of [[-3.4, -9.4, 0.1], [-0.8, -9.6, -0.15], [1.8, -9.4, 0.2], [4.4, -9.6, -0.05], [-2.1, -12, 0.25], [0.5, -12.2, -0.2]]) startCrates.push({ x: b.wx(lx, lz), z: b.wz(lx, lz), ry: b.ry + ry });
    b.prop('car', 0, 9, 0.08, { seed: 7 }); // (the car the team came in: theirs to drive, as at the bridgehead)
    props[props.length - 1].live = true;
    b.prop('military_tent', 14.5, -4, PI / 2, { seed: 1 });
    for (const [t, lx, lz, ry] of [['sandbags', -9, -9, 0.1], ['sandbags', 9.4, 5, PI / 2], ['jersey_barrier', -5.4, 14, 0], ['jersey_barrier', 0.4, 14.4, 0.1], ['floodlight_tower', -13, 5, 0.6], ['streetlight', -8.4, -2, PI / 2], ['generator', 13, 2.6, 0]]) b.prop(t, lx, lz, ry, { seed: 0 });
    b.cont(CONT.AMMO_BOX, 9.6, -10, { prop: 'military_crate', ry: 0.3 });
    b.cont(CONT.DUFFEL, 9, -0.6, { prop: 'duffel_bag', ry: 0.7, nocollide: true });
    b.cont(CONT.CRATE, -11.6, -1, { prop: 'crate', ry: 0.2 });
    b.wreck('army_truck', -13, 12, 0.3, { trunk: false });
    for (const [lx, lz] of [[-10, -5], [11, 0], [-6, 6]]) b.loot(lx, lz);
    strew(b, 7, 14, 14);
    b.clear(0, 0, 16);
  }

  // AIRPORT OPERATIONS, by the drive: brick, two doors, small enough to hold through a night
  {
    const b = new Builder(692, -235, 0, LEVEL);
    b.zone = ZONE.AP_ENTRANCE;
    const O = groundRoom(b, 0, 0, 20, 13, 4, 'brick', { s: [door(6, 1.4), win(14, 4, 1, 2.8)], w: [win(6.5, 3, 1, 2.8)], e: [door(4, 1.4), win(9.5, 2.6, 1, 2.8)], n: [win(5, 3, 1, 2.8), win(15, 3, 1, 2.8)] }, { roof: 'flat', roofMat: 'roofing', floorMat: 'concrete', lino: true });
    partition(b, O, -2, -6.5, -2, 0.5, 4, 'plaster', [door(4.6, 1.4)]);
    for (const [t, x, z, r] of [['office_desk', -6, -3, 0], ['office_desk', 4, -3.4, 0], ['reception_desk', 3, 2.6, 0]]) extra(b, t, x, z, r, on);
    b.cont(CONT.AMMO_BOX, -9, -5.4, { prop: 'military_crate', ry: 0, ly: FL });
    b.cont(CONT.LOCKER, -9.55, -2.4, { prop: 'locker', ry: -PI / 2, ly: FL });
    b.cont(CONT.TOOLBOX, 8.4, -5.4, { prop: 'toolbox', ry: 0.4, nocollide: true, ly: FL });
    b.loot(-5, 3, FL + 0.02);
    b.loot(7, 4, FL + 0.02);
    b.wreck('car_open', 14, -2, 0.2, { ly: 0 });
    b.clear(0, 0, 14);
  }

  // ---------------------------------------------------------------- hangars. Doors along local -Z
  const hangar = (b, lx, lz, w, d, h, k, ry = 0) => {
    const s = b.sub(lx, lz, ry);
    s.room(0, 0, w, d, h, 'tin', { n: [gap(w / 2, w * 0.66, h * 0.8)], s: [door(w - 4, 1.3), win(w / 3, 3, 1.6, 3)], e: [win(d / 2, 3, 1.6, 3)], w: [win(d / 2, 3, 1.6, 3), door(3.4, 1.3)] }, { roof: 'gableZ', roofH: Math.min(5, d * 0.15), roofMat: 'tin', floorMat: 'concrete' });
    for (const sx of [-1, 1]) {
      s.box(sx * w * 0.41, 0, -d / 2 - 0.36, w * 0.17, h * 0.79, 0.45, 'tin_rust');
      for (let z = -d / 2 + 6; z < d / 2; z += 6) s.box(sx * (w / 2 + 0.14), 0, z, 0.2, h, 0.3, 'rust', { collide: false });
    }
    s.box(0, h * 0.8, -d / 2 - 0.4, w + 0.4, 0.3, 0.3, 'rust', { collide: false });
    const back = d / 2;
    s.cont(CONT.SHELF, -w / 2 + 5, back - 0.6, { prop: 'shelf', ry: 0, ly: FL, seed: k });
    s.cont(CONT.SHELF, -w / 2 + 7.4, back - 0.6, { prop: 'shelf', ry: 0, ly: FL, seed: k + 1 });
    s.cont(CONT.LOCKER, w / 2 - 0.45, 3, { prop: 'locker', ry: PI / 2, ly: FL, seed: k });
    s.cont(CONT.TOOLBOX, -w / 2 + 3, back - 3.4, { prop: 'toolbox', ry: 0.5, nocollide: true, ly: FL, seed: k });
    s.cont(CONT.CRATE, w / 2 - 6, back - 2, { prop: 'crate', ry: 0.2, ly: FL, seed: k });
    s.prop('barrel', -w / 2 + 1.2, -2, 0, { ly: FL, seed: k });
    s.prop('saw_table', w / 2 - 3, -2, 0.1, { ly: FL });
    s.loot(-w / 4, back - 4, FL + 0.02);
    s.loot(w / 4, 0, FL + 0.02);
    s.loot(0, -back + 5, FL + 0.02);
    strew(s, 4, w / 2 - 3, d / 2 - 4, FL);
    s.clear(0, -back - 8, 9);
    return s;
  };
  place(ZONE.AP_HANGARS, (b) => {
    const r = 0.09;
    const h1 = hangar(b, -28, -18, 34, 28, 9, 0, r + PI);
    h1.prop('light_plane', -3, 1, 0.35, { ly: FL, seed: 1 });
    const h2 = hangar(b, 12, -22, 34, 28, 9, 1, r + PI);
    extra(h2, 'light_plane', 2, -2, 2.6, { ly: FL, seed: 0 });
    part(h2, 1, 11, 6, FL + 0.02);
    const h3 = hangar(b, 44, 22, 24, 24, 8, 2, PI / 2);
    h3.wreck('pickup_truck', -4, 2, 0.3, { ly: FL, trunk: false });
    part(h3, 2, 4, 8, FL + 0.02);
    for (const [t, x, z, ry] of [['light_plane', -34, 20, 1.2], ['light_plane', -14, 26, -0.4], ['fuel_tank', 6, 12, 0], ['box_truck', 20, 14, 2], ['dumpster', 34, -8, 0], ['floodlight_tower', -10, 8, 0.4], ['shipping_container', 24, 34, 0.1]]) extra(b, t, x, z, ry, { ly: 0 });
    b.cont(CONT.FREIGHT, 28.6, 33, { prop: 'crate', ry: 0.3 });
    b.loot(-22, 12);
    b.loot(0, 30);
    strew(b, 9, 44, 30);
  });
  place(ZONE.AP_FIRE, (b, zn) => OUTLYING[ZONE.FIREHOUSE].build(b, K, zn));
  place(ZONE.AP_DEICE, (b, zn) => OUTLYING[ZONE.QUARANTINE].build(b, K, zn));
  place(ZONE.AP_CRASH, (b, zn) => OUTLYING[ZONE.CRASH].build(b, K, zn));

  // THE CONTROL TOWER: its base building, eight floors of shaft, a cab of glass
  place(ZONE.AP_TOWER, (b) => {
    const M = groundRoom(b, 0, 10, 26, 14, 4.2, 'concrete', { n: [door(13, 1.7), win(5, 5, 0.9, 3), win(21, 5, 0.9, 3)], s: [door(4, 1.3), win(16, 5, 0.9, 3)], e: [win(7, 4, 0.9, 3)], w: [win(7, 4, 0.9, 3)] }, { roof: 'flat', roofMat: 'roofing', floorMat: 'concrete', lino: true });
    partition(b, M, 3, 3, 3, 17, 4.2, 'plaster', [door(4, 1.3)]);
    partition(b, M, 3, 11, 13, 11, 4.2, 'plaster', [door(3, 1.3)]);
    for (const [t, x, z, r] of [['office_desk', 7, 6, 0], ['office_desk', 10.6, 6, 0], ['radio_set', 12.3, 13.4, PI / 2], ['office_desk', 7, 14, PI], ['filing_cabinet', 4, 16, 0], ['reception_desk', -4, 9, 0], ['sofa', -11.6, 9, -PI / 2], ['vending_machine', -12.2, 13, -PI / 2]]) extra(b, t, x, z, r, on);
    b.cont(CONT.LOCKER, 12.4, 8.6, { prop: 'locker', ry: PI / 2, ly: FL });
    b.cont(CONT.CABINET, -6, 16.5, { prop: 'cabinet', ry: 0, ly: FL });
    part(b, 3, 9.6, 15, FL + 0.02);
    b.loot(-9, 5, FL + 0.02);
    b.loot(5, 9, FL + 0.02);
    drumFire(b, -2, 14.6);
    // the shaft beside it
    b.cyl(-4, 0, -9, 4.6, 4, 'concrete', { sides: 8 });
    b.cyl(-4, 4, -9, 3.3, 30, 'plaster', { sides: 8 });
    for (let y = 9; y < 32; y += 5) for (let k = 0; k < 4; k++) b.box(-4 + Math.sin(k * PI / 2) * 3.12, y, -9 + Math.cos(k * PI / 2) * 3.12, 0.8, 2.2, 0.8, 'dark', { collide: false, ry: k * PI / 2 });
    b.cyl(-4, 34, -9, 5, 1.6, 'concrete', { sides: 8, collide: false });
    b.cyl(-4, 35.6, -9, 5.4, 0.5, 'metal', { sides: 8, collide: false });
    b.cyl(-4, 36.1, -9, 4.4, 3.2, 'glass', { sides: 8, collide: false });
    b.cyl(-4, 36.1, -9, 2.4, 3.2, 'dark', { sides: 8, collide: false });
    b.cyl(-4, 39.3, -9, 5.2, 0.7, 'concrete', { sides: 8, collide: false });
    b.cyl(-4, 40, -9, 1.5, 1.6, 'plaster', { sides: 12, collide: false });
    b.box(-2.6, 40, -10, 0.12, 6, 0.12, 'metal', { collide: false });
    for (const [t, x, z, r] of [['generator', 16, 12, 0], ['satellite_dish', 17, 3, 1], ['car_wreck', 10, -12, 0.3], ['car_open', 16, -11, 2.9], ['army_truck', -18, -6, 0.5], ['sandbag_nest', 0, -18, 0]]) extra(b, t, x, z, r, { ly: 0 });
    for (let x = -25.5; x <= 26; x += 3) if (Math.abs(x) > 5) b.prop('fence_chain', x, -23, 0, { ground: true });
    b.loot(8, -7);
    strew(b, 6, 18, 14);
  });

  // THE CARGO ROAD: two long sheds with doors all down them, trucks backed up to one, the containers' yard
  place(ZONE.AP_CARGO, (b) => {
    for (const [lx, lz, len, k] of [[-28, 22, 74, 0], [4, -30, 48, 1]]) {
      const s = b.sub(lx, lz, PI / 2);
      const n = [];
      const back = [];
      for (let a = 7, i = 0; a < len - 5; a += 9, i++) {
        n.push(i % 2 ? gap(a, 3.6, 3.6) : win(a, 3, 2, 3.4));
        back.push(i % 3 === 1 ? gap(a, 3.6, 3.6) : win(a, 3, 2, 3.4));
      }
      const S = groundRoom(s, 0, 0, len, 20, 6.4, 'tin', { n, s: back, w: [door(5, 1.4)], e: [door(5, 1.4)] }, { roof: 'flat', roofMat: 'tin', floorMat: 'concrete', plain: true });
      partition(s, S, -len / 2, -2, -len / 2 + 9, -2, 3.2, 'plaster', [door(6, 1.3)]);
      partition(s, S, -len / 2 + 9, -2, -len / 2 + 9, -10, 3.2, 'plaster', []);
      extra(s, 'office_desk', -len / 2 + 4, -6, 0, on);
      s.cont(CONT.LOCKER, -len / 2 + 0.5, -4, { prop: 'locker', ry: -PI / 2, ly: FL });
      for (let x = -len / 2 + 14, i = 0; x < len / 2 - 4; x += 8, i++) {
        extra(s, 'shipping_container', x, i % 2 ? 4 : -3.6, i % 2 ? 0 : PI / 2, on);
        extra(s, 'pallet', x + 3.4, 1, 0.2, on);
        const [t, p] = i % 3 ? [CONT.FREIGHT, 'crate'] : [CONT.SHELF, 'shelf'];
        if (ck.fits(s, p, x + 4, 8.8, 0, FL)) s.cont(t, x + 4, 8.8, { prop: p, ry: 0, ly: FL, seed: i });
        s.loot(x + 2, -8, FL + 0.02);
      }
      strew(s, 9, len / 2 - 4, 8, FL);
      s.clear(0, 0, len / 2);
      if (k) part(s, 4, 14, 7.4, FL + 0.02);
      for (let x = -len / 2 + 12; x < len / 2 - 6; x += 18) extra(s, k ? 'box_truck' : 'semi_truck', x, k ? 16 : -21, 0, { ly: 0 });
    }
    for (let i = 0; i < 12; i++) extra(b, 'shipping_container', 38 + (i % 3) * 4.2, -44 + Math.floor(i / 3) * 9 + rng.range(-1, 1), rng.range(-0.05, 0.05), { ly: 0 });
    for (const [x, z] of [[34, -30], [28, 4], [-8, 48], [-46, 40]]) b.cont(CONT.FREIGHT, x, z, { prop: 'crate', ry: rng.range(0, 1) });
    for (const [x, z] of [[30, -12], [-52, 0], [6, 44]]) b.loot(x, z);
    for (const [t, x, z, r] of [['light_plane', -52, -40, 0.8], ['fuel_tank', 22, 12, 0.1], ['dumpster', 14, 6, PI / 2], ['city_bus', 40, 30, 0.6]]) extra(b, t, x, z, r, { ly: 0 });
    strew(b, 10, 50, 50);
  });
  // AIRMAIL: a sorting hall
  place(ZONE.AP_POSTAL, (b) => {
    const M = groundRoom(b, -4, 6, 40, 26, 6, 'brick', { n: [door(20, 1.7), gap(6, 4, 4), gap(34, 4, 4), win(13, 4, 1.4, 3.2), win(27, 4, 1.4, 3.2)], s: [gap(10, 4, 4), win(24, 6, 1.4, 3.2)], w: [door(6, 1.4)], e: [win(13, 6, 1.4, 3.2)] }, { roof: 'flat', roofMat: 'roofing', floorMat: 'concrete' });
    partition(b, M, 6, 9, 16, 9, 3.4, 'plaster', [door(3, 1.3)]);
    partition(b, M, 6, 9, 6, 19, 3.4, 'plaster', [door(7, 1.3)]);
    for (const lz of [-2, 5, 12]) {
      b.box(-10, FL, lz, 18, 0.9, 1.4, 'metal');
      b.box(-10, FL + 0.9, lz, 17.6, 0.06, 1.1, 'tire', { collide: false });
      for (let x = -17; x < 0; x += 4) lie(b, 'paper_scatter', x, lz + 2.2, FL);
      b.loot(-4, lz + 2.4, FL + 0.02);
    }
    for (const lx of [8, 10.4, 12.8]) b.cont(CONT.SHELF, lx, 18.4, { prop: 'shelf', ry: 0, ly: FL, seed: lx | 0 });
    b.cont(CONT.FREIGHT, -22, 16.6, { prop: 'crate', ry: 0.2, ly: FL });
    b.cont(CONT.CRATE, 13, 0, { prop: 'crate', ry: 0.5, ly: FL });
    b.prop('baggage_cart', 4, 2, 0.3, on);
    for (const [t, x, z, r] of [['box_truck', -18, -14, 0], ['box_truck', -12, -13.6, 0.1], ['box_truck', 10, -14, 3.1], ['mail_dropbox', 3.4, -9, PI], ['dumpster', 22, 8, PI / 2]]) extra(b, t, x, z, r, { ly: 0 });
    b.loot(18, -10);
    strew(b, 8, 26, 22);
  });

  // THE EXPOSITION CENTER: one enormous hall, the rows of a show that never opened, a big wheel under its roof
  place(ZONE.AP_EXPO, (b) => {
    const [w, d, h] = [112, 84, 15];
    const doors = (l, step) => {
      const o = [];
      for (let a = 9, i = 0; a < l - 6; a += step, i++) o.push(i % 2 ? gap(a, 3.4, 3.4) : { at: a, w: 6, y0: 1.2, y1: 4.4, glass: rng.chance(0.5) });
      return o;
    };
    b.room(0, 0, w, d, h, 'tin', { n: doors(w, 11), s: doors(w, 13), e: doors(d, 13), w: doors(d, 13) }, { roof: 'flat', roofMat: 'tin', floorMat: 'concrete' });
    for (let x = -42; x <= 42; x += 21) for (let z = -28; z <= 28; z += 28) if (x || z) b.box(x, FL, z, 0.8, h - FL, 0.8, 'rust');
    for (let z = -28; z <= 28; z += 14) b.box(0, h - 1.2, z, w - 1, 0.7, 0.3, 'rust', { collide: false });
    // the wheel: two rims on a frame, its cars hanging where it stopped
    const [wx, wy, wr] = [0, 7.1, 6.2];
    for (const sz of [-0.9, 0.9]) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * PI * 2;
        b.box(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr - 0.08, sz, 2 * wr * Math.sin(PI / 16) + 0.1, 0.16, 0.16, 'metal', { rz: a + PI / 2, collide: false });
        if (k % 2 === 0) b.box(wx + (Math.cos(a) * wr) / 2, wy + (Math.sin(a) * wr) / 2 - 0.05, sz, wr, 0.1, 0.1, 'rust', { rz: a, collide: false });
      }
      for (const sx of [-1, 1]) b.box(wx + sx * 2.2, wy / 2 - 0.15, sz * 1.8, wy + 1.2, 0.3, 0.3, 'metal', { rz: PI / 2 + sx * 0.3, collide: false });
    }
    for (const sx of [-1, 1]) solid(b, wx + sx * 4, 0, 0, 0.8, 1.7, 3.4, 'metal');
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * PI * 2 + 0.2;
      b.box(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr - 1.1, 0, 1.1, 0.9, 1.4, ['rust', 'olive', 'metal'][k % 3], { collide: false });
    }
    b.clear(0, 0, 60);
    // the stands: back walls in rows, what each had to show
    const SHOW = ['car_open', 'boat', 'camper', 'tent', 'tractor', 'sofa', 'shop_gondola', 'light_plane', 'picnic_table', 'bathtub', 'kitchen_counter', 'double_bed'];
    let k = 0;
    for (const lz of [-31, -17, 17, 31]) for (let lx = -48; lx <= 48; lx += 12) {
      if (Math.abs(lx % 21) < 1.4) continue;
      const s = b.sub(lx, lz, lz < 0 ? 0 : PI);
      s.box(0, FL, 3, 7.4, 2.6, 0.45, 'plaster');
      const t = SHOW[k++ % SHOW.length];
      extra(s, t, 0, -0.6, t === 'light_plane' ? 0.3 : PI / 2 * (k % 2), on);
      const f = k % 4;
      if (f === 0 && ck.fits(s, 'cabinet', 2.8, 2.2, 0, FL)) s.cont(CONT.CABINET, 2.8, 2.2, { prop: 'cabinet', ry: 0, ly: FL });
      else if (f === 1 && ck.fits(s, 'crate', -3, 1.8, 0, FL)) s.cont(CONT.CRATE, -3, 1.8, { prop: 'crate', ry: 0.2, ly: FL });
      else if (f === 2) s.loot(3, 1.4, FL + 0.02);
      else s.cont(CONT.DUFFEL, -3, 1.6, { prop: 'duffel_bag', ry: 1, nocollide: true, ly: FL });
      if (k % 3 === 0) lie(s, ['litter', 'corpse', 'skeleton', 'paper_scatter'][k % 4], 0, -4, FL);
    }
    for (const lx of [-34, 34]) {
      extra(b, 'reception_desk', lx, 0, PI / 2, on);
      extra(b, 'turnstiles', lx, 6, 0, on);
      b.loot(lx + 4, -4, FL + 0.02);
    }
    part(b, 0, -30, 5, FL + 0.02);
    drumFire(b, 26, 4);
    for (const [t, x, z, r] of [['billboard', 40, -56, 0], ['city_bus', -30, -58, 1.5], ['semi_truck', 62, 16, 0], ['car_wreck', 10, -54, 0.4], ['car_burnt', 18, -56, 1], ['dumpster', -59, 10, PI / 2]]) extra(b, t, x, z, r, { ly: 0 });
    strew(b, 14, 60, 60);
  });

  // THE RESEARCH CAMPUS: laboratories along its loop, and the closed ring of a wind tunnel
  place(ZONE.AP_LAB, (b) => {
    for (const [lx, lz, ry, w, d, k] of [[-46, -44, 0.2, 26, 14, 0], [24, -52, -0.1, 24, 14, 1], [48, 6, PI / 2, 26, 14, 2], [-52, 24, -PI / 2, 24, 14, 3], [14, 56, PI, 28, 14, 4]]) {
      const s = b.sub(lx, lz, ry);
      if (roadDistAt(s.ox, s.oz) < 13) continue;
      s.y0 = heightAt(s.ox, s.oz);
      const M = groundRoom(s, 0, 0, w, d, 4.2, 'brick', { n: [door(w / 2, 1.7), win(5, 4, 0.9, 2.8), win(w - 5, 4, 0.9, 2.8)], s: [door(4, 1.3), win(w - 7, 5, 0.9, 2.8)], w: [win(d / 2, 4, 0.9, 2.8)], e: [win(d / 2, 4, 0.9, 2.8)] }, { roof: 'flat', roofMat: 'roofing', floorMat: 'concrete', lino: true });
      partition(s, M, 3, -d / 2, 3, d / 2, 4.2, 'plaster', [door(5, 1.3)]);
      if (k !== 2) block(s, 0, 0, w, d, 4.5, k & 1 ? 1 : 2, 3.2, 'office', 'brick', { wear: 0.8 });
      for (const [t, x, z, r] of [['office_desk', 7, -2, 0], ['office_desk', 9.6, 3, PI], ['table', -4, 0, 0], ['table', -7, 0, 0], ['generator', -9, 4, 0], ['bookshelf', 5, d / 2 - 0.7, 0], ['medical_cart', -4, 4, 0]]) extra(s, t, x, z, r, on);
      s.cont(CONT.CABINET, w / 2 - 0.5, 4, { prop: 'cabinet', ry: PI / 2, ly: FL });
      s.cont(CONT.LOCKER, -w / 2 + 0.5, 4.6, { prop: 'locker', ry: -PI / 2, ly: FL });
      s.cont(CONT.CRATE, -w / 2 + 1.4, -5, { prop: 'crate', ry: 0.3, ly: FL });
      s.loot(-5.5, 2.2, FL + 0.02);
      s.loot(6, 1, FL + 0.02);
      if (k === 1) part(s, 3, 9, -5, FL + 0.02);
      if (k === 3) part(s, 1, -8, -3, FL + 0.02);
      strew(s, 5, w / 2 - 2, d / 2 - 2, FL);
      for (const [t, x, z, r] of [['car_wreck', -6, -13, 1.5], ['streetlight', 6, -11, 0], ['street_bench', -3, -9.4, PI]]) extra(s, t, x, z, r, { ly: 0 });
    }
    // the tunnel's ring: pipe 5 m through, on saddles; it drives round a yard
    const s = b.sub(-4, 0, 0.35);
    s.y0 = heightAt(s.ox, s.oz);
    if (roadDistAt(s.ox, s.oz) > 8) {
      for (const sz of [-1, 1]) {
        s.cyl(0, 3.4 - 13, sz * 9, 2.5, 26, 'metal', { rz: PI / 2, sides: 18, collide: false });
        for (const lx of [-9, 0, 9]) s.box(lx, 0, sz * 9, 1, 1.4, 4, 'concrete');
        solid(s, 0, 1, sz * 9, 26, 4.8, 4.4, 'metal');
      }
      for (const sx of [-1, 1]) {
        s.cyl(sx * 13, 3.4 - 11.4, 0, sx > 0 ? 2.5 : 3.6, 22.8, sx > 0 ? 'metal' : 'plaster', { rz: PI / 2, ry: PI / 2, sides: 18, collide: false });
        solid(s, sx * 13, 0, 0, sx > 0 ? 4.4 : 6.2, sx > 0 ? 5.8 : 6.8, 23, 'metal');
      }
      s.cont(CONT.TOOLBOX, 4, -15, { prop: 'toolbox', ry: 1, nocollide: true });
      s.clear(0, 0, 20);
    }
    b.loot(-20, 14);
  });
  place(ZONE.AP_FLIGHTLAB, (b) => {
    const s = hangar(b, 0, 8, 42, 34, 12, 4, 0.7);
    s.prop('light_plane', -8, 2, 0.6, { ly: FL, seed: 0 });
    extra(s, 'heli_wreck', 9, 3, 0.3, on);
    part(s, 0, -2, -8, FL + 0.02); // the propeller
    s.cont(CONT.AMMO_BOX, 15, -11, { prop: 'military_crate', ry: 0.2, ly: FL });
    for (const [t, x, z, r] of [['fuel_tank', 30, -6, 0], ['light_plane', -20, -26, 2], ['floodlight_tower', 18, -28, 0], ['pickup_truck', 26, -22, 1]]) extra(b, t, x, z, r, { ly: 0 });
    b.loot(-10, -30);
    strew(b, 8, 34, 34);
  });
  place(ZONE.AP_SOUTH_HANGAR, (b) => {
    const s = hangar(b, -4, 4, 44, 32, 11, 6, -PI / 2);
    extra(s, 'light_plane', 8, -1, 1.2, on);
    s.wreck('fire_truck', -9, 0, 0.1, { ly: FL, trunk: false });
    part(s, 0, 2, 9, FL + 0.02);
    part(s, 2, -16, 4, FL + 0.02);
    for (const [t, x, z, r] of [['light_plane', 30, -20, 0.4], ['box_truck', 28, 24, 2.2], ['shipping_container', -28, 26, 0], ['dumpster', -26, -26, 0]]) extra(b, t, x, z, r, { ly: 0 });
    b.loot(30, 4);
    strew(b, 8, 36, 36);
  });
  // THE FUEL FARM: tanks in a bund, the pump house
  place(ZONE.AP_FUEL, (b) => {
    for (const [lx, lz] of [[-12, 8], [1, 8], [14, 8]]) {
      b.cyl(lx, 0, lz, 5, 8.4, 'tin_rust', { sides: 18 });
      b.cone(lx, 8.4, lz, 5.1, 1.1, 'tin', 18, { ry: 0 });
      for (let y = 0.5; y < 8.6; y += 0.5) b.box(lx, y, lz - 5.1, 0.5, 0.04, 0.05, 'rust', { collide: false });
    }
    b.box(1, 0, 1.2, 42, 0.7, 0.45, 'concrete');
    b.box(1, 0.35, 0, 34, 0.24, 0.24, 'rust', { collide: false });
    b.room(-14, -10, 8, 6, 3, 'concrete', { e: [door(3, 1.3)], n: [win(4, 1.6)] }, { roof: 'flat', roofMat: 'concrete', floorMat: 'concrete' });
    b.cont(CONT.LOCKER, -17.4, -9, { prop: 'locker', ry: -PI / 2, ly: FL });
    part(b, 4, -16, -11.6, FL + 0.02);
    b.shelter(9, -10, 10, 7, 3.2, 'tin', 'metal');
    for (const [dx, dz] of [[6, -11.4], [7, -11.4], [6.5, -10.5], [11.5, -8.4]]) b.prop('barrel', dx, dz, 0, { seed: 0 });
    for (const [lx, lz] of [[9, -11.6], [11.6, -10.4], [8.4, -8.4]]) part(b, 4, lx, lz);
    b.prop('fuel_truck', -2, -14, 1.2, { seed: 1 });
    b.cont(CONT.CRATE, 3, -17, { prop: 'crate', ry: 0.3 });
    for (let x = -22.5; x <= 24; x += 3) if (Math.abs(x) > 4) b.prop('fence_chain', x, -24, 0);
    b.loot(0, -6);
    b.loot(18, -4);
    strew(b, 5, 18, 14);
  });

  // ---------------------------------------------------------------- along the roads: lamps, signs, what stopped there
  for (const [ri, road] of ground.roads.entries()) {
    const p = road.pts;
    const paved = ROADS[ri][3] === 2;
    for (let k = 4, n = 0; k < p.length / 2 - 4; k += 1) {
      const dx = p[k * 2 + 2] - p[k * 2];
      const dz = p[k * 2 + 3] - p[k * 2 + 1];
      const l = Math.hypot(dx, dz) || 1;
      const b = new Builder(p[k * 2], p[k * 2 + 1], Math.atan2(dx / l, dz / l), heightAt(p[k * 2], p[k * 2 + 1]));
      b.ground = true;
      b.zone = ZONE.ROADSIDE;
      const clearAt = (lx, r) => roadDistAt(b.wx(lx, 0), b.wz(lx, 0)) > 4.6 && !plan.onField(b.wx(lx, 0), b.wz(lx, 0), r) && !zones.some((zn) => Math.hypot(b.wx(lx, 0) - zn.x, b.wz(lx, 0) - zn.z) < zn.flat - 6);
      const out = road.width + 3.4;
      if (paved && k % 7 === 0 && clearAt(out, 1) && !propBlocked('streetlight', b.wx(out, 0), b.wz(out, 0), b.ry)) extra(b, 'streetlight', out, 0, PI / 2);
      if (rng.chance(paved ? 0.05 : 0.02)) {
        const [x, z] = [b.wx(1.2, 0), b.wz(1.2, 0)];
        if (Math.hypot(x - START.x, z - START.z) < 30 || !K.fits(b, 'car_wreck', 1.9, 0, 0.1)) continue;
        const t = ['car_wreck', 'car_burnt', 'car_open', 'pickup_truck', 'van_wreck'][n++ % 5];
        b.wreck(t, 1.9 * (n % 2 ? 1 : -1), 0, rng.range(-0.3, 0.3), { trunk: t !== 'van_wreck' && t !== 'car_burnt' && n % 2 === 0, zone: ZONE.ROADSIDE });
        if (n % 2) b.loot(out, 0);
      }
    }
  }
  void signAt;
  return { car, runway };
}
