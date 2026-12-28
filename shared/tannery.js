// Tannery Row, the map of Search and Destroy (shared/bomb.js): 60 m by 54 inside its walls, all of it on one floor. Drawn for the mode:
//
//   - Three short lanes: Cooper's Lane down the west, the drying hall in the middle, the market down the east. The hall opens onto both of the
//     others, so whoever holds it can turn up at either site; nobody needs it to win.
//   - A is out of doors, the dye yard, B under a roof, the loading bay. Each is come at three ways: by a wide way in from its lane, a narrow one round
//     the side, and a door from the hall. From one spot behind the bomb two of the three can be watched, never all.
//   - The defenders come in nearer: to the ways into each site about two seconds before anybody could be in them. From one site to the other
//     is six or seven seconds behind the hall for them, and rather more for the others.
//   - No line of sight over 30 m but the one down the back of the hall, and something to stand behind every few strides.
//
// x runs from A to B, z from the defenders' end (-) to the attackers' (+).
export const TANNERY = { hx: 30, hz: 27, name: 'Tannery Row' };

export function tannery({ B, lights, SIZE }) {
  const { PI } = Math;
  const H = 3.7, T = 0.42;
  const seen = { collide: false };
  const X0 = -SIZE.hx, X1 = SIZE.hx, Z0 = -SIZE.hz, Z1 = SIZE.hz;
  const lamp = (x, z, y = 3.1) => lights.push({ x, y: 3 + y, z, kind: 'lamp' });
  const prop = (type, x, z, ry = 0, seed = 7) => B.prop(type, x, z, ry, { seed });
  // a way through a wall that begins at `from`: [middle, width, height, sill]
  const ways = (from, list) => list.map(([at, w, y1, y0 = 0]) => ({ at: Math.abs(at - from), w, y0, y1 }));
  const wallX = (x0, x1, z, h, mat, list = [], t = T) => B.wall(x0, z, x1, z, h, t, mat, ways(x0, list));
  const wallZ = (z0, z1, x, h, mat, list = [], t = T) => B.wall(x, z0, x, z1, h, t, mat, ways(z0, list));
  // a course along the top of a wall, and the frame of a way through one
  const cope = (x, z, w, d, y) => B.box(x, y, z, w, 0.14, d, 'concrete', seen);
  const frameX = (x, z, w, h) => {
    for (const s of [-1, 1]) B.box(x + s * (w / 2 + 0.05), 0, z, 0.16, h, T + 0.14, 'wood', seen);
    B.box(x, h, z, w + 0.4, 0.2, T + 0.18, 'wood', seen);
  };
  const frameZ = (x, z, w, h) => {
    for (const s of [-1, 1]) B.box(x, 0, z + s * (w / 2 + 0.05), T + 0.14, h, 0.16, 'wood', seen);
    B.box(x, h, z, T + 0.18, 0.2, w + 0.4, 'wood', seen);
  };

  // ---- what is underfoot
  const floor = (x0, z0, x1, z1, mat) => B.box((x0 + x1) / 2, -0.17, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, mat, seen);
  floor(X0, -16, -11, 4, 'stone');
  floor(11, -16, X1, 3, 'concrete');
  floor(-11, -12, 11, 14, 'planks');
  floor(X0, 4, -11, 19, 'stone');
  floor(11, 3, X1, 19, 'stone');
  floor(-11, 14, 11, 19, 'concrete');
  floor(X0, 19, X1, Z1, 'concrete');
  floor(X0, Z0, X1, -16, 'concrete');
  floor(-11, -16, 11, -12, 'concrete');

  // ---- the houses all round: their fronts are the walls of it, two floors high
  for (const [z, s] of [[Z0 - 0.25, 1], [Z1 + 0.25, -1]]) {
    B.box(0, 0, z, SIZE.hx * 2 + 1, 6.4, 0.5, 'brick');
    cope(0, z, SIZE.hx * 2 + 1.4, 0.9, 6.4);
    for (let x = -26; x <= 26; x += 6.5) {
      B.box(x, 3.5, z + s * 0.27, 1.3, 1.7, 0.08, 'dark', seen);
      B.box(x, 3.34, z + s * 0.34, 1.6, 0.14, 0.24, 'stone', seen);
      B.box(x + 3.2, 0, z + s * 0.3, 0.5, 6.3, 0.16, 'brick', seen);
    }
  }
  for (const [x, s] of [[X0 - 0.25, 1], [X1 + 0.25, -1]]) {
    B.box(x, 0, 0, 0.5, 6.4, SIZE.hz * 2, 'brick');
    cope(x, 0, 0.9, SIZE.hz * 2 + 1.4, 6.4);
    for (let z = -23; z <= 23; z += 5.75) {
      B.box(x + s * 0.27, 3.5, z, 0.08, 1.7, 1.3, 'dark', seen);
      B.box(x + s * 0.34, 3.34, z, 0.24, 0.14, 1.6, 'stone', seen);
    }
  }

  // ---- the attackers' yard, and the wall across it: a way into each lane and one to the hall's front
  wallX(X0, X1, 19, H, 'brick', [[-21, 4.6, 3], [0, 3, 2.7], [21, 4.6, 3]]);
  for (const [a, b] of [[-26.65, 6.7], [-10.1, 17.2], [10.1, 17.2], [26.65, 6.7]]) cope(a, 19, b, 0.7, H);
  frameX(0, 19, 3, 2.7);
  prop('dump_truck', -11.5, 23.6, PI / 2, 3);
  prop('sandbags', 12, 21.6, 0.1);
  prop('crate', 9.2, 25.4, 0.3, 2);
  prop('crate_small', 10.3, 25.9, 0.8, 3);
  prop('pallet', -4.6, 25.7, 0.2);
  prop('streetlight', 26.5, 24.5, -PI / 2);
  lamp(-15, 20, 3.4);
  lamp(15, 20, 3.4);

  // ---- Cooper's Lane (west): barrels, a cart, a stub of wall to come round
  wallZ(19, 4, -11, H, 'brick', [[16.4, 2.8, 2.6], [9.2, 2.3, 2.5]]);
  frameZ(-11, 16.4, 2.8, 2.6);
  frameZ(-11, 9.2, 2.3, 2.5);
  B.box(-26.2, 0, 13.4, 7.2, 3, T, 'brick');
  cope(-26.2, 13.4, 7.4, 0.7, 3);
  B.box(-15, 0, 11.3, 7.4, 3, T, 'brick');
  cope(-15, 11.3, 7.6, 0.7, 3);
  prop('cart', -15.4, 13.6, 0.35, 1);
  for (const [x, z, s] of [[-12.4, 12.3, 1], [-12.3, 13.1, 2], [-28.9, 15, 3], [-28.8, 6.4, 5], [-28.1, 6.2, 6]]) prop('barrel', x, z, s, s);
  prop('crate', -20.6, 8, 0.2, 5);
  prop('crate', -20.5, 6.9, 0.05, 6);
  prop('woodpile', -23.8, 14.4, 0, 2);
  prop('awning', -18.4, 18.75, 0, 1);
  lamp(-19, 11);

  // ---- the market (east): stalls under tin, and what was on them
  wallZ(19, 3, 11, H, 'brick', [[16.4, 2.8, 2.6], [8, 2.3, 2.5]]);
  frameZ(11, 16.4, 2.8, 2.6);
  frameZ(11, 8, 2.3, 2.5);
  for (const [x, z] of [[17.4, 12.4], [25.4, 9.4]]) {
    const b = B.sub(x, z, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 1.7, 0, sz * 1.05, 0.14, 2.6, 0.14, 'wood');
    b.box(0, 2.6, 0, 4, 0.12, 2.8, 'tin', seen);
    b.box(0, 0, 0.55, 3.2, 1.05, 0.8, 'planks');
    b.box(0, 1.05, 0.55, 3.5, 0.08, 1.1, 'wood', seen);
    for (let k = 0; k < 4; k++) b.box(-1.2 + k * 0.8, 1.13, 0.55, 0.6, 0.18, 0.7, k % 2 ? 'wood' : 'planks', seen);
  }
  B.box(26.4, 0, 14.6, 7, 3, T, 'brick');
  cope(26.4, 14.6, 7.2, 0.7, 3);
  B.box(14.4, 0, 10.4, 6.2, 3, T, 'brick');
  cope(14.4, 10.4, 6.4, 0.7, 3);
  prop('crate', 12.4, 13, 0.15, 9);
  prop('crate_small', 12.4, 14, 0.5, 4);
  prop('barrel', 12.2, 5.4, 0, 8);
  prop('hay_square', 21.4, 6.2, 0.3, 2);
  prop('hay_square', 21.5, 5.4, 0.2, 3);
  prop('dumpster', 28.7, 12.8, PI / 2, 2);
  prop('awning', 14, 18.75, 0, 2);
  lamp(19, 10);

  // ---- the hall (middle): two rooms, their ways through set aside from one another, a drum in the far one and hides hung in the near one
  const HH = 4.3;
  wallX(-11, 11, 14, HH, 'brick', [[-6.6, 2.2, 2.2, 1], [0, 3.2, 2.6], [6.6, 2.2, 2.2, 1]]);
  frameX(0, 14, 3.2, 2.6);
  wallZ(4, -12, -11, HH, 'brick', [[-4.4, 2.4, 2.5]]);
  wallZ(3, -12, 11, HH, 'brick', [[-3.4, 2.4, 2.5]]);
  B.box(-11, H, 11.5, T, HH - H, 15, 'brick', seen);
  B.box(11, H, 11, T, HH - H, 16, 'brick', seen);
  frameZ(-11, -4.4, 2.4, 2.5);
  frameZ(11, -3.4, 2.4, 2.5);
  wallX(-11, 11, -12, HH, 'brick', [[-5, 2.2, 2.5], [4.6, 2.2, 2.5]]);
  frameX(-5, -12, 2.2, 2.5);
  frameX(4.6, -12, 2.2, 2.5);
  wallX(-10.8, 10.8, 2.2, HH, 'plaster', [[-7.4, 2.4, 2.5], [7.4, 2.4, 2.5]], 0.3);
  // its roof: beams, and tin over them
  B.box(0, HH, 1, 22.8, 0.16, 26.8, 'tin', seen);
  B.roofSpan(0, 1, 11.4, 13.4, HH, 0.3);
  for (let z = -10; z <= 12; z += 4.4) B.box(0, HH - 0.32, z, 21.6, 0.28, 0.22, 'wood', seen);
  for (const [x, z] of [[-4.6, 6.6], [4.6, 6.6], [-4.6, -6.6], [4.6, -6.6]]) B.box(x, 0, z, 0.36, HH, 0.36, 'wood');
  // the drum, on its cradle
  B.box(0, 0, -5.2, 2.6, 0.5, 1.9, 'concrete');
  B.cyl(0, 0.5, -5.2, 1.15, 1.7, 'wood', { sides: 18 });
  for (const y of [0.62, 1.3, 1.98]) B.cyl(0, y, -5.2, 1.19, 0.1, 'rust', { sides: 18, collide: false });
  B.cyl(0, 2.2, -5.2, 0.1, 1.9, 'metal', { sides: 8, collide: false });
  // hides on their rails: high enough to be seen under, no cover from a shot
  for (const z of [5.2, 9.6]) {
    B.box(0, 2.7, z, 6.4, 0.07, 0.07, 'metal', seen);
    for (let k = 0; k < 5; k++) B.box(-2.5 + k * 1.25, 1.15 + (k % 2) * 0.12, z, 0.9, 1.5, 0.03, k % 3 ? 'canvas' : 'wood', seen);
  }
  prop('saw_table', -8.7, 7.2, 0, 2);
  prop('shelf', 10.4, 11.4, -PI / 2, 3);
  prop('table', 3.4, 12.2, 0.2, 2);
  prop('crate', -9.8, -10.2, 0.1, 11);
  prop('crate', 9.7, -10.6, 0.25, 12);
  prop('barrel', 9.9, -9.4, 0, 13);
  prop('locker', -9.9, 0.9, 0, 1);
  prop('cabinet', 3.4, 1.65, PI, 4);
  lamp(-5, 8, 3);
  lamp(5, 8, 3);
  lamp(-5.5, -7, 3);
  lamp(5.5, -7, 3);

  // ---- A, the dye yard: sunk vats to go between, the crates the bomb is wanted on in the middle of it
  wallX(X0, -11, 4, H, 'brick', [[-26, 2.2, 2.5], [-15.2, 4, 3]]);
  frameX(-26, 4, 2.2, 2.5);
  frameX(-15.2, 4, 4, 3);
  cope(-20.8, 4, 6.8, 0.7, H);
  wallX(X0, -11, -16, H, 'brick', [[-28, 2, 2.5], [-17.6, 3.4, 2.8]]);
  frameX(-17.6, -16, 3.4, 2.8);
  frameX(-28, -16, 2, 2.5);
  for (const [x, z] of [[-26.4, -3], [-26.2, -10.4], [-14.4, -11.6]]) {
    B.cyl(x, 0, z, 1.45, 1.15, 'stone', { sides: 20 });
    B.cyl(x, 1.15, z, 1.24, 0.02, 'dark', { sides: 20, collide: false });
    B.cyl(x, 0.95, z, 1.5, 0.12, 'rust', { sides: 20, collide: false });
  }
  // (inside the wide way in, a wall to come round: nobody looks from the lane to the far end of the yard)
  B.box(-16.4, 0, -1.2, 5.6, 2.9, T, 'brick');
  cope(-16.4, -1.2, 5.8, 0.7, 2.9);
  B.box(-19.3, 0, -13.2, 5, 2.9, T, 'brick');
  cope(-19.3, -13.2, 5.2, 0.7, 2.9);
  B.box(-22.6, 0, 0.4, 2.8, 2.6, 0.4, 'planks');
  site(-20, -6.6);
  prop('crate', -18.3, -5.2, 0.1, 21);
  prop('crate', -18.3, -8, 0.32, 22);
  prop('barrel', -21.9, -5.2, 0, 23);
  prop('pallet', -21.6, -8.4, 0.3, 24);
  prop('barrel', -12.2, -14.9, 0, 25);
  prop('barrel', -13, -15, 0, 26);
  lamp(-20, -14.5, 3.4);
  lamp(-24, 2.5, 3.4);

  // ---- B, the loading bay: racks, a container across the back of it, a roof over the lot
  const BH = 4.7;
  wallX(11, X1, 3, BH, 'plaster', [[15.4, 4, 3], [27.6, 2, 2.5]]);
  frameX(15.4, 3, 4, 3);
  frameX(27.6, 3, 2, 2.5);
  wallX(11, X1, -16, BH, 'plaster', [[17.4, 3.4, 2.8], [28.2, 2, 2.5]]);
  frameX(17.4, -16, 3.4, 2.8);
  frameX(28.2, -16, 2, 2.5);
  B.box(20.5, BH, -6.5, 19.6, 0.16, 19.8, 'tin', seen);
  B.roofSpan(20.5, -6.5, 9.8, 9.9, BH, 0.3);
  for (let z = -13.5; z <= 1; z += 4.8) B.box(20.5, BH - 0.36, z, 18.8, 0.32, 0.24, 'metal', seen);
  for (const x of [16.2, 24.8]) for (const z of [-1.6, -11.6]) B.box(x, 0, z, 0.34, BH, 0.34, 'metal');
  site(20.4, -6.6);
  prop('shipping_container', 27.2, -9.6, 0.02, 2);
  prop('military_crate', 18.5, -5.4, 0.15, 31);
  prop('crate', 22.3, -8.2, 0.2, 32);
  prop('crate', 22.3, -5, 0, 33);
  prop('shelf', 12, -9.2, PI / 2, 34);
  prop('shelf', 12, -11.2, PI / 2, 35);
  prop('pallet', 18.2, -9, 0.4, 36);
  B.box(16.6, 0, -1.6, 5.4, 3, 0.36, 'planks');
  B.box(19.6, 0, -13.2, 5, 3, 0.36, 'planks');
  B.box(24.6, 0, -14, 2.4, 1.15, 0.8, 'planks');
  prop('generator', 28.9, -1.4, PI / 2, 2);
  prop('barrel', 13, -14.8, 0, 37);
  for (const [x, z] of [[17, -2.5], [24, -2.5], [17, -11], [23, -12.5]]) lamp(x, z, 3.5);

  // ---- behind it all, the defenders' street
  prop('sandbags', 0, -18.4, 0, 2);
  B.box(-17.6, 0, -19.6, 4.6, 2.9, T, 'brick');
  cope(-17.6, -19.6, 4.8, 0.7, 2.9);
  B.box(17.4, 0, -19.6, 4.6, 2.9, T, 'brick');
  cope(17.4, -19.6, 4.8, 0.7, 2.9);
  B.box(-9.8, 0, -19.5, 0.5, 3, 4.4, 'brick');
  B.box(9.8, 0, -19.5, 0.5, 3, 4.4, 'brick');
  prop('ambulance', -22.6, -23.6, PI / 2 + 0.05, 1);
  prop('car_wreck', 22.4, -23.4, PI / 2 - 0.12, 2);
  prop('crate', 6.8, -25.8, 0.1, 41);
  prop('barrel', -7.4, -25.9, 0, 42);
  prop('jersey_barrier', -12.6, -23.4, 0.12, 1);
  prop('jersey_barrier', 12.6, -23.6, -0.1, 2);
  lamp(-10, -17.5, 3.4);
  lamp(10, -17.5, 3.4);

  // the ground a site is painted on: a square in yellow, its corners open
  function site(x, z) {
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      B.box(x + s * 1.75, 0.03, z + e * 2.6, 1.7, 0.012, 0.14, 'hazard', seen);
      B.box(x + s * 2.6, 0.03, z + e * 1.75, 0.14, 0.012, 1.7, 'hazard', seen);
    }
  }

  const row = (z, yaw) => [-7, -5, -3, -1, 1, 3, 5, 7].map((x) => ({ x, z: z + (Math.abs(x) % 4 === 1 ? 0.9 : 0), yaw }));
  // [x, z, where one there looks]
  const A = { x: -20, z: -6.6 }, C = { x: 20.4, z: -6.6 };
  return {
    ends: [row(23.4, 0), row(-23.2, PI)],
    sites: [{ name: 'A', ...A, place: 'Dye yard' }, { name: 'B', ...C, place: 'Loading bay' }],
    // for the bots. hold: where a defender waits, and what he watches. ways: how the attackers come at a site, spot by spot, the last just inside.
    // keep: where to wait for them to come back for it, once it is armed
    plan: [
      {
        hold: [[-28.4, -7, -26, 4], [-12.4, -9.2, -12.6, 2], [-22.8, -8.8, -20.4, 0], [-12.6, -7.8, -11, -4.4], [-23.4, -11.6, -20, 0], [-28.6, -13.4, -26, 4]],
        ways: [[[-21, 17], [-20.2, 11.4], [-15.2, 5.8], [-20.6, 0]], [[-21, 17], [-27.6, 10], [-26, 5.6], [-25.4, 1.6]], [[0, 16.6], [-7.4, 4.2], [-8.6, -4.4], [-12.6, -4.6]]],
        keep: [[-28.4, -6.6, -28, -16], [-13, 1.8, -20, -6.6], [-12.4, -9.4, -14.6, -16], [-24.2, 1.6, -20, -6.6], [-8.6, -6.8, -11, -4.4], [-23.4, -11.6, -26, -16]],
      },
      {
        hold: [[13.6, -8.4, 12.6, 1], [24.4, -8, 27.6, 3], [23.6, -11.4, 20.6, 0], [13.4, -7, 11, -3.4], [14.8, -11.6, 12.6, 1], [24.6, -4.4, 27.6, 3]],
        ways: [[[21, 17], [19.4, 10.6], [15.4, 5.4], [20.4, 0]], [[21, 17], [22.6, 11.4], [27.6, 5], [27.4, 1]], [[0, 16.6], [7.4, 4.2], [8.6, -3.4], [12.6, -3.4]]],
        keep: [[13.2, 1.4, 17.4, -16], [28.6, 0.8, 28.2, -16], [24.2, -1.4, 17.4, -16], [8.6, -6, 11, -3.4], [13.4, -8, 17.4, -16], [24.6, -12, 17.4, -16]],
      },
    ],
    // ...and the hall, for whoever is sent to hold it
    mid: [[-7.6, -9.8, -7.4, 2.2], [7.6, -9.6, 7.4, 2.2], [2.4, -10, 0, 2.2]],
  };
}
