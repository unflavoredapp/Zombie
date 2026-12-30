// The smaller things of Pelican Rock (shared/pelican.js): the old fort's guns, the stations things are bought at, the boathouse's jetty,
// the rock over the caves on the shore, the masts.
import { COL } from '../collision.js';
import { WATER_LEVEL } from '../constants.js';
import { rail, banister, stair, seaLadder } from './bits.js';

const { PI } = Math;

// a coast gun on its mount, looking along the builder's +Z: a ring to turn on, cheeks, a shield with a slot for the barrel, wheels to lay it with
export function coastGun(b, x, y, z, up = 0.14) {
  const g = b.sub(x, z, 0, y), dir = [0, Math.sin(up), Math.cos(up)], T = [0, 1.75, 0];
  const along = (from, to, r, mat, sides = 14) => {
    const m = (from + to) / 2, h = to - from;
    g.cyl(0, T[1] + dir[1] * m - h / 2, T[2] + dir[2] * m, r, h, mat, { rx: PI / 2 - up, sides });
  };
  g.cyl(0, 0, 0, 1.7, 0.42, 'concrete', { sides: 18 });
  g.cyl(0, 0.42, 0, 1.45, 0.14, 'hall_dark', { sides: 18 });
  for (let q = 0; q < 12; q++) g.cyl(Math.sin(q * PI / 6) * 1.57, 0.42, Math.cos(q * PI / 6) * 1.57, 0.05, 0.06, 'metal', { sides: 6, collide: false });
  for (const s of [-1, 1]) {
    g.box(s * 0.66, 0.56, -0.05, 0.2, 1.35, 1.9, 'olive');
    g.box(s * 0.79, 1.55, 0, 0.12, 0.42, 0.42, 'hall_dark', { collide: false });
    g.cyl(s * 0.98, 1.25 - 0.03, -0.55, 0.32, 0.06, 'metal', { rz: PI / 2, sides: 16, collide: false });
    g.cyl(s * 0.88, 1.22 - 0.1, -0.55, 0.05, 0.26, 'hall_dark', { rz: PI / 2, sides: 8, collide: false });
    g.box(s * 1.02, 0.56, 1.15, 1.15, 1.75, 0.09, 'olive', { rx: -0.12 }); // (the shield, either side of the slot)
    g.box(s * 1.05, 1.1, -1.25, 0.5, 0.06, 0.7, 'hall_dark', { collide: false }), g.box(s * 1.05, 0.56, -1.25, 0.08, 0.55, 0.08, 'hall_dark', { collide: false });
  }
  g.box(0, 2.18, 1.02, 0.94, 0.28, 0.09, 'olive', { rx: -0.12, collide: false });
  along(-1.55, 0.5, 0.42, 'olive'), along(0.5, 2.2, 0.34, 'olive'), along(2.2, 5.9, 0.25, 'olive'), along(5.9, 6.3, 0.31, 'hall_dark');
  along(-1.85, -1.5, 0.3, 'metal', 10), along(6.28, 6.32, 0.19, 'dark', 12);
  g.box(0.36, T[1] - 0.42, -1.66, 0.14, 0.08, 0.08, 'metal', { collide: false }), g.box(0.42, T[1] - 0.6, -1.66, 0.06, 0.26, 0.06, 'metal', { collide: false });
}

// where things are bought: a steel counter under a small roof, its screen laid back, the crates it sells out of behind it
export function kiosk(b, under = false) {
  b.box(0, 0, 0, 1.9, 0.12, 1.5, 'concrete');
  b.box(0, 0.12, -0.3, 1.7, 0.86, 0.62, 'olive');
  b.box(0, 0.98, -0.32, 1.82, 0.07, 0.74, 'hall_dark');
  if (!under) for (const s of [-1, 1]) {
    b.box(s * 0.82, 0.12, 0.6, 0.09, 2.62, 0.09, 'hall_dark');
    b.box(s * 0.82, 1.05, -0.1, 0.07, 1.6, 0.07, 'hall_dark', { collide: false });
  }
  for (const s of [-1, 1]) b.box(s * 0.45, 0.24, -0.62, 0.62, 0.3, 0.03, 'hall_dark', { collide: false });
  // (under the ground there is no room for a roof, and no need of one)
  if (!under) b.box(0, 2.74, 0.02, 2.1, 0.1, 1.5, 'olive'), b.box(0, 2.46, -0.72, 2.1, 0.3, 0.05, 'hall_dark', { collide: false }), b.box(0, 2.52, -0.755, 0.9, 0.18, 0.02, 'hall_glow', { collide: false });
  b.box(0, 0.12, 0.62, 1.6, under ? 1.5 : 2.62, 0.05, 'olive');
  // (the screen on its desk, a pad beside it, the light that finds it from far off)
  b.beam([0, 1.06, -0.12], [0, 1.58, 0.06], 1.02, 0.07, 'hall_dark', { collide: false }), b.beam([0, 1.1, -0.155], [0, 1.54, -0.005], 0.9, 0.03, 'hall_glow', { collide: false });
  b.box(0.66, 1.05, -0.36, 0.26, 0.05, 0.34, 'hall_dark', { collide: false }), b.box(0, 0.62, -0.625, 1.5, 0.05, 0.02, 'hazard', { collide: false });
  b.box(-0.5, 0.12, 0.3, 0.55, 0.42, 0.45, 'planks', { collide: false }), b.box(0.45, 0.12, 0.3, 0.7, 0.55, 0.45, 'olive', { collide: false });
  if (!under) b.box(0.7, 2.84, 0.4, 0.05, 1.5, 0.05, 'metal', { collide: false }), b.box(0.7, 4.3, 0.4, 0.12, 0.14, 0.12, 'hall_glow', { collide: false });
}

// a jetty out over the water along the builder's -Z from z1 to z0: boards on piles, a rail down one side, steps and a ladder to the water
export function jetty(b, ladders, { z0, z1, w = 5, top = 0, name }) {
  const l = z1 - z0, m = (z0 + z1) / 2, sea = WATER_LEVEL - b.y0;
  b.box(0, top - 0.3, m, w, 0.3, l, 'dockwood');
  for (const s of [-1, 1]) b.box(s * (w / 2 - 0.3), top - 0.62, m, 0.3, 0.32, l, 'planks', { collide: false }), b.box(s * (w / 2 - 0.08), top, m, 0.16, 0.16, l, 'planks', { collide: false });
  for (let z = z0 + 1.2; z <= z1; z += (l - 2) / 4) {
    for (const s of [-1, 1]) b.cyl(s * (w / 2 - 0.2), top - 7, z, 0.2, 7.9, 'dockwood', { sides: 8 }), b.cyl(s * (w / 2 - 0.2), top + 0.86, z, 0.23, 0.06, 'hall_dark', { sides: 8, collide: false });
    b.box(0, top - 0.86, z, w + 0.1, 0.26, 0.26, 'planks', { collide: false });
  }
  for (const s of [-1, 1]) b.box(s * (w / 2 - 0.2), top + 0.8, m, 0.05, 0.05, l - 2, 'planks', { collide: false });
  seaLadder(b.sub(0, 0, -PI / 2, sea), ladders, z0 + 6, -w / 2 - 0.06, top - sea, name, { over: 0.9 });
  seaLadder(b.sub(0, 0, PI / 2, sea), ladders, -z0 - 14, -w / 2 - 0.06, top - sea, name, { over: 0.9 });
}

// a mast of three legs, laced, a light and dishes at its head
export function mast(b, x, y, z, h, mat = 'shut_red') {
  const at = (q, k) => [x + Math.sin((q * 2 * PI) / 3) * (0.75 - k * 0.5), y + h * k, z + Math.cos((q * 2 * PI) / 3) * (0.75 - k * 0.5)];
  b.box(x, y, z, 2, 0.25, 2, 'concrete');
  for (let q = 0; q < 3; q++) {
    b.beam(at(q, 0), at(q, 1), 0.08, 0.08, mat, { collide: false });
    for (let k = 0; k < 9; k++) b.beam(at(q, k / 9), at(q + 1, (k + 1) / 9), 0.035, 0.035, k % 2 ? 'hall_white' : mat, { collide: false });
  }
  b.wallOf(x, y, z, 0.8, h, 0.8, 0, COL.STATIC | COL.NOBULLET, 'metal');
  b.box(x, y + h - 0.04, z, 0.56, 0.06, 0.56, mat, { collide: false }), b.cyl(x, y + h, z, 0.05, 1.8, 'metal', { sides: 6, collide: false }), b.box(x, y + h + 1.75, z, 0.16, 0.2, 0.16, 'hall_glow', { collide: false });
  for (const [k, a] of [[0.86, 0.4], [0.74, 2.6]]) b.cyl(x + Math.sin(a) * 0.42, y + h * k - 0.07, z + Math.cos(a) * 0.42, 0.5, 0.14, 'hall_white', { rx: PI / 2, ry: a, sides: 14, collide: false }), b.cyl(x + Math.sin(a) * 0.24, y + h * k - 0.2, z + Math.cos(a) * 0.24, 0.06, 0.4, 'metal', { rx: PI / 2, ry: a, sides: 6, collide: false });
}
void rail, banister, stair;
