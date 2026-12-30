// Stonewater, the big war's map: a river valley a kilometre across under a dam. A hundred and twenty fight over it, for seven places:
//
//   A  the power house at the foot of the dam, in the north      E  the rail yard, in the south
//   B  the village on the west bank, its church and its square   F  the farm, in the south-west
//   C  the bridge, in the middle of it all                       G  the radio station on its hill, in the north-east
//   D  the cement works on the east bank
//
// The one side comes from a camp in the west, the other from one in the east; the road from the one to the other goes by the village, over the bridge and by
// the works. A track runs up either bank to the dam, another down to the farm and the yard; a path climbs either flank to the crest. Woods stand on the
// slopes and between the places, and in the fields there are walls, ditches, bales and wrecks, so that nobody has to cross them in the open.
//
// x runs west to east, z north (-) to south (+), y up from the river's bed. The land is squares of a metre.
import { mulberry32, createNoise2D } from '../../shared/rng.js';
import { createKit } from '../../shared/worldkit.js';
import { makeCyl, makeBox, COL } from '../../shared/collision.js';

const { PI, SQRT1_2, hypot, atan2, max, min, abs, round, floor, ceil, sin, cos, sqrt, exp } = Math;
export const BOULDERS = [0.5, 0.95, 1.6, 2.5];             // m: how far each size of them reaches (tools/maps.mjs makes them)
export const HALF = 512, N = 1025, HX = 468, HZ = 342;
export const RIVER = 4, LAKE = 54, CREST = 57;      // m: the river's surface, the lake's behind the dam, the road along the dam's top
const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const seen = { collide: false }, pane = { pane: true, flags: COL.STATIC | COL.NOBULLET };
// the ground at x z: two flat triangles to a square of a metre, as the game has it (MapData::groundAt)
const heightSampler = (H) => (x, z) => {
  const fx = max(0, min(N - 1.001, x + HALF)), fz = max(0, min(N - 1.001, z + HALF)), i = floor(fx), j = floor(fz), a = fx - i, b = fz - j, k = j * N + i;
  return a + b <= 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N] - H[k]) * b : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - a) + (H[k + 1] - H[k + N + 1]) * (1 - b);
};
// where the middle of the river is
export const riverX = (z) => (z < -256 ? 0 : 34 * sin((z - 20) / 88));

// ---------------------------------------------------------------- the lie of the land
const noise = [createNoise2D(811), createNoise2D(1213), createNoise2D(4391), createNoise2D(977)];
const HILLS = [[235, -186, 27, 80], [-300, -190, 15, 85], [334, 250, 15, 88], [-112, 290, 8, 60], [-344, 176, 9, 70], [330, 60, 5, 70], [-330, -40, 4, 60], [112, -96, 4, 40]];
const crag = (x, z, s, k) => 1 - abs(noise[k](x / s, z / s)) * 1.6;       // 1 along a crest, falling off to either side
// fine: how much of the small shapes it is to have (what lies far off has none)
export function wild(x, z, fine = 1) {
  const rx = riverX(z), d = abs(x - rx), n = noise[0](x / 95, z / 95), n1 = noise[1](x / 34, z / 34) * fine, n2 = noise[2](x / 11, z / 11) * fine;
  let y = 6.4 + 0.0115 * max(0, min(d, 500) - 24) + n * 2.6 * smooth(34, 150, d) + n1 * 0.75 * smooth(26, 70, d) + n2 * 0.14;
  for (const [a, b, h, r] of HILLS) { const q = ((x - a) ** 2 + (z - b) ** 2) / (r * r); if (q < 9) y += h * exp(-q * 1.5) * (1 + 0.12 * n1); }
  // rock and scree: broad crests, smaller ones on them, and what is loose
  const big = crag(x, z, 210, 0), mid = crag(x + 40, z - 90, 74, 3), low = noise[3](x / 26, z / 26) * fine, bits = low * 0.6 + noise[2](x / 9, z / 9) * 0.22 * fine;
  // ---- the mountains west and east, and the ones the river leaves between in the south
  const wob = noise[0](x / 130 + 5, z / 130 - 2) * 16 + noise[3](x / 48, z / 48 + 7) * 7 * fine;
  const rise = (e) => (e <= 0 ? 0 : 88 * (1 - exp(-e / 58)) + min(e, 1500) * (0.20 + 0.10 * big) + smooth(20, 170, e) * (big * 34 + mid * 20) + smooth(0, 26, e) * bits * 5.5);
  const west = rise(abs(x) - HX + 2 + wob), gate = smooth(30, 118, d), south = z > 250 ? rise(z - HZ + 1 + wob * 0.7) * gate * mix(1, 0.7, smooth(700, 1600, z)) : 0;
  // ---- the range across the north, with the gorge the dam closes; behind that the lake
  const up = smooth(-206 + wob * 0.9, -304, z), wide = mix(170, 56, smooth(-196, -300, z)), wall = smooth(wide, wide + 100 + low * 14, d);
  let north = up * (69 + big * 9 + mid * 7 + bits * 7) * wall;
  const far = -z - 330;
  if (far > 40) { const e = far - 40; north += rise((e * e) / (e + 60) * 0.7) * 0.75 * smooth(190, 420, abs(x)); }
  y += max(west, south, north) + 0.35 * (west + south + north - max(west, south, north));
  if (far > 0) {
    const shore = 176 + noise[0](z / 90, 3) * 46 + noise[3](z / 34, 8) * 9 * fine;
    return mix(y, 20 + n * 5, (1 - smooth(shore - 46, shore + 66, abs(x) + low * 7)) * (1 - smooth(1100, 1500, far)) * smooth(0, 34, far));
  }
  // the bed of the river
  if (z > -250) {
    const bank = 1 - smooth(12.5 + n1 * 1.2, 25 + n1 * 2, d), ford = max(exp(-(((z + 118) / 13) ** 2)), exp(-(((z - 150) / 13) ** 2)));
    y = mix(y, mix(2.5, 3.45, ford) + n2 * 0.18, bank * smooth(-250, -238, z));
  }
  return y;
}
// the places are levelled: middle, half across, half along, turned by, how much of it, how far it runs out
const PADS = [
  { x: 0, z: -276, hx: 56, hz: 26, y: 8, out: 12, k: 1 },                         // the power house and its yard
  { x: -204, z: -76, hx: 62, hz: 66, y: 9.4, out: 26, k: 0.93 },                    // the village
  { x: 214, z: 94, hx: 66, hz: 62, y: 9.6, out: 22, k: 1 },                         // the works
  { x: 84, z: 272, hx: 48, hz: 78, y: 7.6, out: 18, k: 1 },                         // the yard
  { x: -216, z: 206, hx: 50, hz: 44, y: 9.2, out: 24, k: 0.95 },                    // the farm
  { x: 236, z: -187, hx: 25, hz: 24, y: 35.5, out: 15, k: 1 },                      // the radio station
  { x: -424, z: 60, hx: 36, hz: 52, y: 13, out: 22, k: 1 }, { x: 428, z: -34, hx: 34, hz: 52, y: 13, out: 22, k: 1 }, // the two camps
];
// the roads: how wide, of what (0 tarmac, 1 gravel, 2 earth), and the way they go
const ROADS = [
  { w: 7.4, kind: 0, pts: [[-452, 62], [-404, 58], [-352, 42], [-300, 22], [-252, 12], [-204, 11], [-150, 17], [-100, 20], [-62, 20], [-49, 20]] },
  { w: 7.4, kind: 0, pts: [[49, 20], [62, 20], [104, 20], [146, 24], [200, 24], [262, 18], [322, -8], [372, -28], [410, -34], [454, -34]] },
  { w: 5.2, kind: 1, pts: [[-204, 11], [-205, -40], [-205, -124], [-190, -166], [-148, -202], [-100, -232], [-62, -254], [-42, -262]] },
  { w: 5.2, kind: 1, pts: [[146, 24], [143, -40], [128, -108], [104, -168], [84, -218], [62, -250], [42, -262]] },
  { w: 4.4, kind: 2, pts: [[128, -108], [168, -124], [206, -122], [250, -132], [276, -158], [268, -186], [250, -190]] },
  { w: 4.8, kind: 1, pts: [[-252, 12], [-262, 70], [-244, 132], [-218, 170], [-200, 206], [-166, 226], [-112, 240], [-58, 252], [-24, 254]] },
  { w: 4.8, kind: 1, pts: [[52, 254], [70, 244], [104, 226], [142, 206], [178, 176], [196, 140], [200, 24]] },
  { w: 3.4, kind: 2, pts: [[-100, -232], [-132, -226], [-162, -246], [-174, -282], [-156, -316], [-138, -330]] },
  { w: 3.4, kind: 2, pts: [[84, -218], [122, -218], [158, -242], [172, -280], [156, -316], [138, -330]] },
  { w: 3.4, kind: 2, pts: [[-205, -124], [-172, -132], [-110, -120], [-34, -118], [30, -112], [84, -106], [128, -108]] },   // (over the northern ford)
  { w: 3.4, kind: 2, pts: [[-244, 132], [-150, 128], [-60, 142], [33, 150], [110, 146], [176, 128]] },                     // (over the southern one)
];
function spline(pts, step = 2) {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[min(pts.length - 1, i + 2)], n = max(1, round(hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, c = (a) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3);
      out.push([c(0), c(1)]);
    }
  }
  out.push(pts.at(-1).slice());
  return out;
}

export function valleyWorld() {
  const rng = mulberry32(0x57a7e), R = (a = 1, b = 0) => b + rng() * (a - b), pick = (l) => l[floor(rng() * l.length)];
  const H = new Float32Array(N * N), at = (i, j) => j * N + i;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[at(i, j)] = wild(i - HALF, j - HALF);
  for (const p of PADS) for (let j = max(0, floor(p.z - p.hz - p.out + HALF)); j <= min(N - 1, p.z + p.hz + p.out + HALF); j++) for (let i = max(0, floor(p.x - p.hx - p.out + HALF)); i <= min(N - 1, p.x + p.hx + p.out + HALF); i++) {
    const d = hypot(max(0, abs(i - HALF - p.x) - p.hx), max(0, abs(j - HALF - p.z) - p.hz)), k = (1 - smooth(0, p.out, d)) * p.k;
    H[at(i, j)] = mix(H[at(i, j)], p.y, k);
  }
  const sample = heightSampler(H);
  // ---- the roads: each lies as evenly as it can, and the land runs up or down to it
  const roads = ROADS.map((r) => {
    const pts = spline(r.pts), hs = pts.map(([x, z]) => sample(x, z));
    for (let turn = 0; turn < (r.kind === 2 ? 14 : 40); turn++) for (let i = 1; i + 1 < hs.length; i++) hs[i] = (hs[i - 1] + hs[i] * 2 + hs[i + 1]) / 4;
    return { ...r, line: pts, hs };
  });
  // (the bridge is higher than the plain: the road goes up to it on a bank)
  const DECK = 12;
  for (const r of roads.slice(0, 2)) r.line.forEach(([x], i) => { const d = abs(x); if (d < 135) r.hs[i] = mix(r.hs[i], DECK, 1 - smooth(49, 128, d)); });
  // (and the two paths up to the crest are hewn into the rock)
  for (const r of [roads[7], roads[8]]) { const n = r.hs.length - 1, y0 = r.hs[0]; r.hs = r.hs.map((h, i) => { const t = i / n; return mix(y0, CREST, max(0, min(1, (t - 0.08) / 0.84))); }); }
  const far = new Float32Array(N * N).fill(99), kindAt = new Uint8Array(N * N), roadH = new Float32Array(N * N);
  for (const r of roads) {
    const reach = r.w / 2 + 10;
    for (let k = 0; k + 1 < r.line.length; k++) {
      const [ax, az] = r.line[k], [bx, bz] = r.line[k + 1], ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz || 1e-6;
      for (let j = max(0, floor(min(az, bz) - reach + HALF)); j <= min(N - 1, max(az, bz) + reach + HALF); j++) for (let i = max(0, floor(min(ax, bx) - reach + HALF)); i <= min(N - 1, max(ax, bx) + reach + HALF); i++) {
        const x = i - HALF, z = j - HALF, t = max(0, min(1, ((x - ax) * ux + (z - az) * uz) / l2)), d = hypot(x - ax - ux * t, z - az - uz * t) - r.w / 2, q = at(i, j);
        if (d < far[q]) far[q] = d, kindAt[q] = r.kind, roadH[q] = mix(r.hs[k], r.hs[k + 1], t);
      }
    }
  }
  for (let q = 0; q < N * N; q++) if (far[q] < 10) {
    const x = (q % N) - HALF, z = floor(q / N) - HALF, wet = z > -250 && abs(x - riverX(z)) < 22; // (through the river it goes as deep as that is)
    if (!wet) H[q] = mix(roadH[q] - (far[q] > -0.6 ? 0 : 0.03), H[q], smooth(0.4, 8, far[q]));
  }
  // ---- ditches somebody dug, craters
  const TRENCHES = [
    [[-86, -26], [-80, -8], [-86, 6]], [[-84, 34], [-78, 50], [-86, 66], [-80, 84]], [[86, -30], [80, -12], [86, 6]], [[84, 34], [80, 52], [88, 70], [82, 88]],   // by the bridge, on both banks
    [[202, -176], [194, -190], [202, -206]], [[214, -160], [228, -152], [244, -156]], [[262, -206], [250, -218], [232, -220]],                              // round the radio station
    [[-130, -34], [-124, -52], [-132, -72], [-126, -94]], [[-150, 176], [-142, 196], [-150, 214]], [[132, 92], [126, 108], [134, 124]], [[36, 200], [22, 210], [28, 226]],
    [[-46, -196], [-30, -190], [-34, -174]], [[60, -190], [74, -182], [70, -164]],
  ];
  const dug = new Float32Array(N * N);
  for (const t of TRENCHES) for (const [x, z] of spline(t, 0.5)) for (let j = floor(z + HALF) - 3; j <= z + HALF + 3; j++) for (let i = floor(x + HALF) - 3; i <= x + HALF + 3; i++) { const d = hypot(i - HALF - x, j - HALF - z); dug[at(i, j)] = max(dug[at(i, j)], 1.55 * (1 - smooth(0.7, 1.9, d))); if (d > 1.9 && d < 3.2) dug[at(i, j)] = max(dug[at(i, j)], -0.001); }
  const craters = [];
  const busy = (x, z, m) => PADS.some((p) => abs(x - p.x) < p.hx + m && abs(z - p.z) < p.hz + m) || far[at(round(x + HALF), round(z + HALF))] < m || abs(x - riverX(z)) < 27 + m;
  for (let k = 0; k < 900 && craters.length < 96; k++) {
    const c = pick([[0, 20, 150], [0, 20, 150], [-205, -76, 110], [214, 94, 110], [84, 262, 90], [-216, 206, 90], [235, -186, 80], [0, -230, 90]]), a = R(PI * 2), d = sqrt(R()) * c[2], x = c[0] + cos(a) * d, z = c[1] + sin(a) * d, r = R(3.4, 1.6);
    if (busy(x, z, 3) || craters.some((q) => hypot(q[0] - x, q[1] - z) < 6)) continue;
    craters.push([x, z, r]);
    for (let j = floor(z + HALF - r * 1.7); j <= z + HALF + r * 1.7; j++) for (let i = floor(x + HALF - r * 1.7); i <= x + HALF + r * 1.7; i++) { const q = hypot(i - HALF - x, j - HALF - z) / r; if (q < 1.6) dug[at(i, j)] += q < 1 ? r * 0.42 * (1 - q * q) : -r * 0.10 * (1 - ((q - 1.3) / 0.3) ** 2) * (abs(q - 1.3) < 0.3 ? 1 : 0); }
  }
  for (let q = 0; q < N * N; q++) H[q] -= dug[q];
  const y_ = (x, z) => sample(x, z);

  // ---------------------------------------------------------------- what it is built with
  const kit = createKit({ rng, heightAt: y_, half: HALF, turned: true }), { parts, props, lights, staticGrid, openings } = kit;
  const on = (x, z, ry = 0, y = y_(x, z)) => new kit.Builder(x, z, ry, y);
  const last = () => parts.at(-1);
  const solid = (f) => { f(); last().tilt = true; };
  let seed = 4000;
  const prop = (s, type, x, z, ry = 0, ly = 0) => s.prop(type, x, z, ry, { seed: seed++, ly });
  // on the open land: as the ground is there
  const out = (type, x, z, ry = R(PI * 2)) => { const y = y_(x, z); return new kit.Builder(x, z, 0, y).prop(type, 0, 0, ry, { seed: seed++, ground: true }); };
  const lamp = (s, x, y, z) => lights.push({ x: s.wx(x, z), y: s.y0 + y, z: s.wz(x, z), kind: 'lamp' });
  const door = (a, w = 1.25, y1 = 2.2) => ({ at: a, w, y0: 0, y1 }), win = (a, w = 1.1, y0 = 0.95, y1 = 2.2) => ({ at: a, w, y0, y1, glass: true }), gap = (a, w, y0, y1) => ({ at: a, w, y0, y1 });

  // a floor with a hole in it for a stair
  const floorOf = (s, x0, z0, x1, z1, y, t, mat, hole) => {
    const put = (a, b, c, d) => { if (c - a > 0.03 && d - b > 0.03) s.box((a + c) / 2, y - t, (b + d) / 2, c - a, t, d - b, mat); };
    if (!hole) return put(x0, z0, x1, z1);
    const [a, b, c, d] = hole;
    put(x0, z0, x1, b); put(x0, d, x1, z1); put(x0, b, a, d); put(c, b, x1, d);
  };
  // steps from (x, z) the way (dx, dz), up from y0 to y1; full: down to the floor they start from
  const steps = (s, x, z, dx, dz, y0, y1, w, mat = 'planks', run = 0.34, full = true) => {
    const n = ceil((y1 - y0) / 0.31), up = (y1 - y0) / n;
    for (let k = 0; k < n; k++) { const h = full ? (k + 1) * up : min((k + 1) * up, 0.42); s.box(x + dx * (k + 0.5) * run, y0 + (k + 1) * up - h, z + dz * (k + 0.5) * run, dx ? run : w, h, dx ? w : run, mat); }
    return n * run;
  };
  // a stair that goes round and round inside four walls (2 r apart), from y0 to at least y1; gives the height it ends at
  const well = (s, cx, cz, r, y0, y1, W = 1.1, mat = 'concrete') => {
    const L = 2 * r - 2 * W, n = max(2, round(L / 0.36)), run = L / n, up = 0.3, C = [[-1, -1, 1, 0], [1, -1, 0, 1], [1, 1, -1, 0], [-1, 1, 0, -1]];
    let y = y0, k = 0;
    s.box(cx - (r - W / 2), y - 0.16, cz - (r - W / 2), W, 0.17, W, mat);
    while (y < y1 - 0.05) {
      const [sx, sz, dx, dz] = C[k++ % 4];
      for (let i = 0; i < n; i++) { y += up; s.box(cx + sx * (r - W / 2) + dx * (W / 2 + (i + 0.5) * run), y - 0.3, cz + sz * (r - W / 2) + dz * (W / 2 + (i + 0.5) * run), dx ? run : W, 0.3, dx ? W : run, mat); if (y >= y1 - 0.05) break; }
      if (y < y1 - 0.05) y += up;
      const [tx, tz] = C[k % 4];
      s.box(cx + tx * (r - W / 2), y - 0.16, cz + tz * (r - W / 2), W, 0.17, W, mat);
    }
    return [y, k % 4];
  };
  // a gable roof, its ridge along x, over w by d with its eaves at y
  const gable = (s, w, d, y, rise, tile, wall, T = 0.3, over = 0.5, cx = 0, cz = 0) => {
    const a = atan2(rise, d / 2), L = hypot(d / 2, rise) + over;
    if (wall) for (const q of [-1, 1]) solid(() => s.prism(cx + q * (w / 2 - T / 2), y, cz, d, rise, T, wall, { ry: PI / 2, collide: false }));
    for (const q of [-1, 1]) s.box(cx, y + rise - sin(a) * (L / 2) - 0.02, cz + q * cos(a) * (L / 2), w + over * 2, 0.13, L, tile, { rx: q * a, collide: false, tilt: true });
    s.box(cx, y + rise - 0.02, cz, w + over * 2, 0.12, 0.28, tile, seen);
  };
  // the edge of something one could fall off
  const rail = (s, x0, z0, x1, z1, y, mat = 'steel', h = 1) => {
    const L = hypot(x1 - x0, z1 - z0), n = max(1, round(L / 2)), ry = atan2(-(z1 - z0), x1 - x0);
    for (let k = 0; k <= n; k++) s.box(mix(x0, x1, k / n), y, mix(z0, z1, k / n), 0.05, h, 0.05, mat, seen);
    for (const q of [h, h * 0.52]) s.box((x0 + x1) / 2, y + q - 0.04, (z0 + z1) / 2, L, 0.045, 0.05, mat, { ry, collide: false });
    s.wallOf((x0 + x1) / 2, y, (z0 + z1) / 2, L, h, 0.06, ry, COL.STATIC | COL.NOBULLET, mat);
  };

  // ---------------------------------------------------------------- a house: w along its front, d deep, its front looks to -z
  const PLASTER = ['lime_cream', 'lime_ochre', 'lime_rose', 'lime_sand', 'lime_blue', 'town_pale', 'lime_cream'], SHUT = ['shut_green', 'shut_brown', 'shut_blue', 'shut_red'];
  const house = (x, z, ry, o = {}) => {
    const w = o.w || 10, d = o.d || 8, F = o.floors || 2, S = 3.05, T = 0.32, mat = o.mat || pick(PLASTER), wood = o.wood || pick(['hall_brown', 'planks', 'hall_brown']), shut = pick(SHUT), tile = o.tile || pick(['rooftile', 'rooftile', 'shingles']);
    let low = 1e9, high = -1e9;
    const f = on(x, z, ry, 0);
    for (const a of [-w / 2, 0, w / 2]) for (const b of [-d / 2, 0, d / 2]) { const h = y_(f.wx(a, b), f.wz(a, b)); low = min(low, h); high = max(high, h); }
    const base = min(high + 0.12, low + 1.1), s = on(x, z, ry, base);
    s.box(0, low - base - 0.6, 0, w + 0.14, base - low + 0.6 - 0.01, d + 0.14, 'stone_rough');
    s.box(0, -0.01, 0, w - 0.1, 0.05, d - 0.1, o.floor || 'floorboards');
    // where the windows are: every 2.6 m or so, and the door in the place of one
    const across = (L) => { const n = max(1, floor((L - 1.2) / 2.5)); return Array.from({ length: n }, (_, k) => ((k + 0.5) * L) / n); };
    const fx = across(w), sx = across(d), dk = floor(fx.length / 2), bk = fx.length - 1 - floor(rng() * fx.length);
    const xp = fx.length > 1 ? (fx[dk] + (dk + 1 < fx.length ? fx[dk + 1] : fx[dk - 1])) / 2 - w / 2 : 0;      // (the wall between its two rooms)
    // the stair along the back wall, in the larger of the two
    const right = xp <= 0, run = 0.34 * ceil(S / 0.31), sx0 = right ? w / 2 - T - run - 0.15 : -w / 2 + T + run + 0.15, sdx = right ? 1 : -1, sz = d / 2 - T - 0.5;
    const hole = F > 1 ? [min(sx0, sx0 + sdx * run) - 0.05, sz - 0.5, max(sx0, sx0 + sdx * run) + (right ? 0.15 : 0.05), d / 2 - T / 2] : null;
    for (let k = 0; k < F; k++) {
      const y = 0.04 + k * S, m2 = k && o.timber ? wood : mat, bal = k === 1 && o.balcony, wh = S - 0.02;
      const fr = fx.map((a, i) => (k === 0 && i === dk ? door(a) : bal && i === dk ? door(a, 1.05) : win(a))), bc = fx.map((a, i) => (k === 0 && i === bk ? door(a, 1.1) : (hole && abs(a - w / 2 - (sx0 + (sdx * run) / 2)) < run / 2 + 0.7) ? win(a, 0.8, 1.55, 2.3) : win(a))), sd = sx.map((a) => win(a, 1));
      s.wall(-w / 2, -d / 2 + T / 2, w / 2, -d / 2 + T / 2, wh, T, m2, fr, y); s.wall(-w / 2, d / 2 - T / 2, w / 2, d / 2 - T / 2, wh, T, m2, bc, y);
      s.wall(-w / 2 + T / 2, -d / 2 + T, -w / 2 + T / 2, d / 2 - T, wh, T, m2, sd.map((q) => ({ ...q, at: q.at - T })), y); s.wall(w / 2 - T / 2, -d / 2 + T, w / 2 - T / 2, d / 2 - T, wh, T, m2, sd.map((q) => ({ ...q, at: q.at - T })), y);
      for (const [l, zz, q] of [[fr, -d / 2, -1], [bc, d / 2, 1]]) for (const g of l) if (g.glass && g.w > 0.9 && R() < 0.85) for (const v of [-1, 1]) s.box(g.at - w / 2 + v * (g.w / 2 + 0.3), y + g.y0 - 0.02, zz + q * 0.03, 0.52, g.y1 - g.y0 + 0.04, 0.05, shut, seen);
      // inside: a wall with a way through, and what one lives with
      if (d > 5 && w > 6) s.wall(xp, -d / 2 + T, xp, d / 2 - T, S - 0.24, 0.13, 'plaster_a', [door(d / 2 - T - 0.9 + (k ? -0.4 : 0), 1.15)], y);
      if (k < F - 1) floorOf(s, -w / 2 + 0.02, -d / 2 + 0.02, w / 2 - 0.02, d / 2 - 0.02, y + S, 0.2, 'floorboards', hole), steps(s, sx0, sz, sdx, 0, y, y + S, 1);
      else floorOf(s, -w / 2 + 0.02, -d / 2 + 0.02, w / 2 - 0.02, d / 2 - 0.02, y + S, 0.16, 'ceil_plain');
      if (k && hole) rail(s, hole[0], hole[1], hole[2], hole[1], y, wood, 0.95);
      const A = right ? -1 : 1, rx = (A * w) / 4;      // (the room without the stair)
      if (k === 0) { prop(s, 'table', rx, -0.3, R(0.3), y); prop(s, 'chair', rx + 0.9, -0.5, 1.7, y); prop(s, pick(['cabinet', 'fridge', 'shelf']), rx, d / 2 - T - 0.35, 0, y); if (w > 9) prop(s, pick(['sofa', 'bookshelf', 'cabinet']), -rx, -d / 2 + T + 0.55, PI, y); }
      else { prop(s, 'bed', rx + A * (w / 4 - T - 0.75), -d / 2 + T + 1.15, 0, y); prop(s, pick(['cabinet', 'locker', 'shelf']), rx, d / 2 - T - 0.35, 0, y); if (R() < 0.6) prop(s, 'bed', -rx * 1.1, -d / 2 + T + 1.15, 0, y); }
      if (bal) {
        s.box(0, y - 0.14, -d / 2 - 0.62, w - 0.6, 0.13, 1.24, wood); s.box(0, y, -d / 2 - 1.2, w - 0.6, 0.92, 0.07, wood);
        for (const v of [-1, 1]) s.box(v * (w / 2 - 0.33), y, -d / 2 - 0.62, 0.07, 0.92, 1.1, wood), s.box(v * (w / 2 - 0.4), -0.3, -d / 2 - 1.14, 0.14, y + 0.18, 0.14, wood);
      }
    }
    const top = 0.04 + F * S, rise = o.rise || d * 0.4;
    gable(s, w, d, top, rise, tile, o.timber ? wood : mat, T);
    s.box(xp + 0.9, top, d * 0.16, 0.66, rise + 0.7, 0.66, 'brick');
    // the step up to it, wood by its wall
    s.box(fx[dk] - w / 2, low - base, -d / 2 - 0.45, 1.6, base - low + 0.02, 0.9, 'step');
    if (base - low > 0.5) s.box(fx[dk] - w / 2, low - base, -d / 2 - 1.05, 1.6, (base - low) / 2, 0.5, 'step');
    if (R() < 0.6) prop(s, 'woodpile', w / 2 + 0.62, 0.6, PI / 2, low - base);
    return s;
  };

  // ---------------------------------------------------------------- A: the dam, and the power house under it
  {
    const zc = (x) => -330 - 22 * (1 - (x / 138) ** 2), SEG = 14, W = 276 / SEG;
    for (let k = 0; k < SEG; k++) {
      const xa = -138 + k * W, xb = xa + W, za = zc(xa), zb = zc(xb), xm = (xa + xb) / 2, zm = (za + zb) / 2, foot = min(y_(xa, za + 12), y_(xb, zb + 12), y_(xm, zm), CREST - 8) - 3, h = CREST - 0.9 - foot, ry = atan2(-(zb - za), W), deep = (y) => mix(4.2, 14, max(0, (CREST - y) / 52));
      const D = deep(foot), s = on(xm, zm, 0, foot);
      s.slice(0, 0, 0, h, [[xa - xm, za - zm + D], [xb - xm, zb - zm + D], [xb - xm, zb - zm - 5], [xa - xm, za - zm - 5]], 'concrete_pale', { top: [[xa - xm, za - zm + 4.2], [xb - xm, zb - zm + 4.2], [xb - xm, zb - zm - 5], [xa - xm, za - zm - 5]] });
      const L = hypot(W, zb - za) + 0.3, t = on(xm, zm, ry, foot), n = ceil(h / 5);
      for (let i = 0; i < n; i++) { const y = foot + ((i + 0.5) * h) / n, q = deep(y); t.solid(0, (i * h) / n, (q - 5) / 2, L, h / n, q + 5, 'concrete_pale'); }
      // (joints down its face, the road along its top, a wall either side of that)
      t.box(-L / 2 + 0.15, h, 0, 0.3, 0.02, 9.2, 'concrete', seen);
      t.box(0, h, 0, L, 0.9, 10.2, 'concrete');
      t.box(0, h + 0.9, 0, L, 0.03, 7.6, 'tarmac', seen);
      for (const q of [-1, 1]) t.box(0, h + 0.9, q * 4.75, L, 1.1, 0.5, 'concrete_pale'), t.box(0, h + 2, q * 4.75, L + 0.02, 0.08, 0.66, 'concrete', seen);
      if (k % 2 === 0) t.cyl(0, h + 2.05, -4.75, 0.06, 3.6, 'iron', { sides: 6, collide: false }), t.box(0, h + 5.6, -4.3, 0.24, 0.12, 0.9, 'iron', seen);
    }
    // the two gate houses on it, and what one crouches behind up there
    for (const x of [-62, 62]) {
      const s = on(x, zc(x), atan2(-(zc(x + 5) - zc(x - 5)), 10), CREST);
      for (const q of [-1, 1]) s.wall(-3.6, q * 3.3, 3.6, q * 3.3, 3.4, 0.35, 'concrete_pale', [win(1.8, 1.3, 1, 2.1), win(5.4, 1.3, 1, 2.1)], 0.04), s.wall(q * 3.4, -3.1, q * 3.4, 3.1, 3.4, 0.35, 'concrete_pale', [door(3.1, 2)], 0.04);
      s.box(0, 3.44, 0, 7.6, 0.35, 7.4, 'concrete'); s.box(0, 3.79, 0, 7.2, 0.5, 0.3, 'concrete', seen);
      prop(s, 'cabinet', -2, 2.7, 0, 0.04); prop(s, 'locker', 2.2, 2.75, 0, 0.04);
    }
    for (const x of [-106, -84, -34, -12, 14, 36, 88, 108]) prop(on(x, zc(x), 0, CREST), R() < 0.5 ? 'jersey_barrier' : 'sandbags', 0, R(2, -2), R(0.4, -0.4) + (R() < 0.5 ? PI / 2 : 0));
    prop(on(-22, zc(-22), 0, CREST), 'pickup_truck', 0, 1, 1.35); prop(on(96, zc(96), 0, CREST), 'car_burnt', 0, -1, 1.2);

    // ---- the power house: a long hall of concrete and glass, three machines in it, a gallery along its back
    const s = on(0, -290, 0, 8), W2 = 31, D2 = 9.5, H2 = 14.5;
    s.box(0, -0.6, 0, W2 * 2, 0.66, D2 * 2, 'concrete');
    const bays = 8, bw = (W2 * 2) / bays;
    for (let k = 0; k <= bays; k++) { const x = -W2 + k * bw; for (const q of [-1, 1]) s.box(x, 0.06, q * (D2 - 0.3), 1.1, H2, 0.9, 'concrete_pale'); }
    for (let k = 0; k < bays; k++) {
      const x = -W2 + (k + 0.5) * bw, wide = bw - 1.1, open = k === 1 || k === 6;
      s.box(x, 0.06, D2 - 0.3, wide, open ? 0.02 : 1.3, 0.35, 'concrete_pale'); s.box(x, 9.4, D2 - 0.3, wide, H2 - 9.3, 0.4, 'concrete_pale');
      const y0 = open ? 4.2 : 1.36;
      if (open) s.box(x, 4, D2 - 0.3, wide, 0.24, 0.5, 'steel');
      for (let i = 0; i < 3; i++) for (let j = 0; j < (open ? 2 : 3); j++) { const hh = (9.4 - y0) / (open ? 2 : 3); s.box(x - wide / 2 + ((i + 0.5) * wide) / 3, y0 + j * hh, D2 - 0.3, wide / 3 - 0.08, hh - 0.08, 0.04, 'glass', pane); }
      for (let i = 1; i < 3; i++) s.box(x - wide / 2 + (i * wide) / 3, y0, D2 - 0.3, 0.09, 9.4 - y0, 0.14, 'iron', seen);
      s.box(x, 0.06, -D2 + 0.3, wide, H2, 0.4, 'concrete_pale');
    }
    for (const q of [-1, 1]) {
      s.wall(q * (W2 - 0.2), -D2 + 0.7, q * (W2 - 0.2), D2 - 0.7, H2, 0.45, 'concrete_pale', [gap(11.2, 5, 0, 4.4), win(4, 1.6, 5.4, 9), win(12, 1.6, 5.4, 9)], 0.06);
      s.box(q * (W2 + 0.2), 4.5, 2.5, 0.4, 0.35, 5.8, 'steel', seen);
    }
    s.box(0, H2 + 0.06, 0, W2 * 2 + 1, 0.5, D2 * 2 + 1, 'concrete');
    for (const q of [-1, 1]) s.box(0, H2 + 0.56, q * (D2 + 0.3), W2 * 2 + 1, 0.9, 0.3, 'concrete_pale'), s.box(q * (W2 + 0.35), H2 + 0.56, 0, 0.3, 0.9, D2 * 2 + 0.3, 'concrete_pale');
    for (const x of [-18, 0, 18]) {
      s.cyl(x, 0.06, 1.2, 3, 1.1, 'metal', { sides: 20 }); s.cyl(x, 1.16, 1.2, 2.4, 1.5, 'olive', { sides: 20 }); s.cyl(x, 2.66, 1.2, 1.2, 0.7, 'steel', { sides: 16 }); s.cyl(x, 3.36, 1.2, 0.35, 0.5, 'hazard', { sides: 10, collide: false });
      s.box(x + 4.4, 0.06, 1.2, 1.1, 2, 2.4, 'metal'); s.box(x + 4.98, 1, 1.2, 0.04, 0.7, 1.8, 'dark', seen);
      s.box(x, 0.07, 1.2, 7, 0.01, 7, 'hazard', seen); s.box(x, 0.075, 1.2, 6.7, 0.01, 6.7, 'concrete', seen);
    }
    // the gallery: a floor of steel along the back, a stair at either end, desks and cabinets on it
    s.box(0, 4.4, -D2 + 2.5, W2 * 2 - 1, 0.18, 3.9, 'steel'); rail(s, -W2 + 5.6, -D2 + 4.4, W2 - 5.6, -D2 + 4.4, 4.58);
    for (let x = -25; x <= 25; x += 10) s.cyl(x, 0.06, -D2 + 4.2, 0.14, 4.34, 'steel', { sides: 8 });
    for (const q of [-1, 1]) steps(s, q * (W2 - 6.8), -D2 + 5.05, q, 0, 0.06, 4.58, 1.2, 'steel', 0.34, false), s.box(q * (W2 - 1.3), 4.4, -D2 + 5.1, 1.7, 0.18, 1.5, 'steel');
    for (const x of [-20, -8, 6, 19]) prop(s, 'locker', x, -D2 + 0.9, PI, 4.58), prop(s, 'office_desk', x + 3.4, -D2 + 1.6, 0, 4.58);
    s.box(0, 11.6, 1.2, 0.7, 0.9, D2 * 2 - 1.2, 'hazard'); for (const q of [-1, 1]) s.box(0, 11.2, q * (D2 - 0.95), W2 * 2 - 1, 0.4, 0.4, 'steel');
    for (const x of [-24, -8, 8, 24]) { s.box(x, 10.9, 0, 0.7, 0.14, 0.7, 'hall_lamp', seen); s.cyl(x, 11.04, 0, 0.03, 3.5, 'iron', { sides: 5, collide: false }); lamp(s, x, 10.7, 0); }
    // the steel steps up its east end to the roof
    { const t = on(W2 + 2.2, -290, 0, 8); let y = 0; for (let k = 0; k < 4; k++) { const dz = k % 2 ? -1 : 1, z0 = k % 2 ? 5.2 : -5.2, xx = k % 2 ? 1.3 : 0; steps(t, xx, z0 + dz * 0.6, 0, dz, y, y + 3.75, 1.2, 'steel', 0.34, false); y += 3.75; t.box(0.65, y - 0.16, -z0 + (k < 3 ? 0 : 0), 2.6, 0.16, 1.4, 'steel'); }
      for (const q of [-5.9, 5.9]) for (const x of [-0.6, 1.9]) t.box(x, 0, q, 0.14, 15.9, 0.14, 'iron'); t.box(-1.4, 14.84, 5.2, 1.7, 0.16, 1.4, 'steel'); }
    // ---- the yard before it: over the water that comes out from under it
    const y = on(0, -262, 0, 8);
    y.box(0, -0.35, 0.6, 104, 0.4, 25, 'concrete');
    y.box(0, -5, 13.6, 60, 5.0, 1, 'concrete_pale'); for (const x of [-12, 0, 12]) y.box(x, -4.6, 14.15, 7, 3.2, 0.12, 'dark', seen), y.box(x, -1.4, 14.2, 7.6, 0.3, 0.3, 'concrete', seen);
    for (const q of [[-51, -30], [-26, 26], [30, 51]]) rail(y, q[0], 13, q[1], 13, 0.05, 'steel', 1.05);
    for (const x of [-46, -40, -34]) prop(y, 'power_transformer', x, -7, 0, 0.05), y.cyl(x, 0.05, -10.4, 0.12, 7, 'metal', { sides: 6 });
    y.box(-40, 7, -10.4, 14, 0.12, 0.12, 'metal', seen);
    for (let x = -50; x < -30; x += 3) prop(y, 'fence_chain', x + 1.5, -3.4, 0, 0.05);
    prop(y, 'shipping_container', 20, 3, 1.3, 0.05); prop(y, 'shipping_container', 26.4, -2.4, 0.1, 0.05); prop(y, 'shipping_container', -16, 6.8, PI / 2, 0.05);
    prop(y, 'dump_truck', 42, 2, 0.4, 0.05); prop(y, 'semi_truck', -28, 4.6, 1.45, 0.05); prop(y, 'fuel_tank', 46, -8, 0, 0.05);
    for (const [x, z, a] of [[-6, 8.4, 0], [6, 9, 0.2], [-1, -3, 1.4], [12, -5.4, 0.3], [-20, -5.6, 1.2], [34, 8, 0.1], [-44, 7, 0.4]]) prop(y, 'sandbags', x, z, a, 0.05);
    for (const [x, z, a] of [[0, 3, 0.3], [9, 1, 1.4], [-10, -1, 0.7], [33, -6, 1.2]]) prop(y, 'jersey_barrier', x, z, a, 0.05);
    for (const [x, z] of [[14, 9.6], [15.3, 9.4], [14.4, 8.3], [-22, 9.4], [38, -9.6], [39.2, -9.3]]) prop(y, pick(['crate', 'military_crate', 'barrel']), x, z, R(1), 0.05);
  }

  // ---------------------------------------------------------------- C: the bridge
  {
    const s = on(0, 20, 0, DECK), L = 104, W = 11.4;
    s.box(0, -0.75, 0, L, 0.75, W, 'concrete'); s.box(0, 0, 0, L, 0.03, 7.4, 'tarmac', seen);
    for (const q of [-1, 1]) {
      s.box(0, 0, q * 4.55, L, 0.16, 1.7, 'concrete'); s.box(0, 0.16, q * 5.5, L, 0.95, 0.34, 'concrete_pale');
      for (const g of [2.2, 4.6]) s.box(0, -1.75, q * g, L, 1, 0.5, 'steel');
      // the truss over it: posts, a chord along their tops, a slant in every bay
      const n = 16, b = 96 / n, h = 6.4;
      for (let k = 0; k <= n; k++) if (k > 0 && k < n) s.box(-48 + k * b, 1.1, q * 5.5, 0.28, h - 1.1, 0.24, 'olive');
      for (let k = 1; k < n - 1; k++) s.box(-48 + (k + 0.5) * b, h - 0.02, q * 5.5, b + 0.02, 0.34, 0.34, 'olive');
      for (let k = 0; k < n; k++) { const up = k < n / 2, a = [-48 + k * b, up ? 1.1 : h, q * 5.5], c = [-48 + (k + 1) * b, up ? h : 1.1, q * 5.5]; s.beam(a, c, 0.18, 0.22, 'olive', { tilt: true }); }
    }
    for (let k = 2; k < 15; k += 2) s.box(-48 + k * 6, 6.3, 0, 0.24, 0.3, 11, 'olive');
    for (const x of [-34, -12, 12, 34]) {
      const p = on(x, 20, 0, 0), foot = min(y_(x, 14), y_(x, 26)) - 1.5;
      p.box(0, foot, 0, 2.4, DECK - 1.75 - foot, 9.6, 'concrete_pale'); p.box(0, foot, 0, 3.6, RIVER + 0.9 - foot, 11.4, 'concrete');
      for (const q of [-1, 1]) p.box(0, DECK - 2.6, q * 5, 2.6, 0.86, 1.6, 'concrete', seen);
    }
    for (const q of [-1, 1]) { const p = on(q * 51.2, 20, 0, 0); p.box(0, 3, 0, 4.4, DECK - 1.75 - 3, 13, 'concrete_pale'); }
    // what holds it: huts at both ends, wrecks and barriers along it
    for (const q of [-1, 1]) {
      const t = on(q * 58, 20 + q * 7.4, 0, y_(q * 58, 20 + q * 7.4));
      t.box(0, -0.5, 0, 4.4, 0.55, 3.6, 'concrete'); t.wall(-2, -1.6, 2, -1.6, 2.6, 0.2, 'planks', q > 0 ? [door(2)] : [win(1.1), win(2.9)], 0.05); t.wall(-2, 1.6, 2, 1.6, 2.6, 0.2, 'planks', q > 0 ? [win(1.1), win(2.9)] : [door(2)], 0.05);
      for (const v of [-1, 1]) t.wall(v * 1.9, -1.5, v * 1.9, 1.5, 2.6, 0.2, 'planks', [win(1.5)], 0.05);
      t.box(0, 2.65, 0, 4.8, 0.14, 4, 'tin'); prop(t, 'table', 0, q * -0.9, 0, 0.05);
      prop(on(q * 56, 20, 0), 'boom_gate', 0, 0, q > 0 ? PI / 2 : -PI / 2);
      for (const [x, z, a] of [[q * 47, -2.6, PI / 2], [q * 41, 2.4, 1.2], [q * 22, 1.6, 1.9]]) prop(s, 'sandbags', x, z, a, 0.02);
      prop(s, 'jersey_barrier', q * 36, -1.8, 1.2, 0.02); prop(s, 'jersey_barrier', q * 28, 3, 0.3, 0.02); prop(s, 'barricade', q * 14, -3, PI / 2, 0.02);
    }
    prop(s, 'semi_truck', -9, -1.7, PI / 2 + 0.12, 0.02); prop(s, 'car_burnt', 9, 2.6, 1.2, 0.02); prop(s, 'car_wreck', 26, -2.4, 0.5, 0.02); prop(s, 'ambulance', -27, 2.4, 1.7, 0.02); prop(s, 'barricade', 1, 2.8, 0.4, 0.02);
    // the boats under it, and the stones along the water
    for (const [x, z, a] of [[-20, 6, 0.4], [-21, 9, 0.7], [22, 34, 2.8], [19, 38, 0.2]]) out('boat', x, z, a);
  }

  // ---------------------------------------------------------------- B: the village
  {
    const q = PI / 2;
    // along the street, west side (looking east) and east side (looking west)
    house(-219, -8, -q, { w: 11, d: 8.6, balcony: true, timber: true }); house(-219.5, -27, -q, { w: 12, d: 9 }); house(-219, -46, -q, { w: 10, d: 8, timber: true });
    house(-191, -4, q, { w: 11, d: 8.4 }); house(-190.6, -23, q, { w: 12.4, d: 9, balcony: true }); house(-191, -43, q, { w: 11, d: 8.6, timber: true, balcony: true });
    house(-219, -121, -q, { w: 11, d: 9, timber: true }); house(-191, -118, q, { w: 11.4, d: 8.8, balcony: true, timber: true });
    // behind it, by the lane to the east, and to the west
    house(-168, -38, PI, { w: 10.4, d: 8.4, timber: true }); house(-151, -40, PI + 0.12, { w: 9, d: 7.6, floors: 1, rise: 3.6 }); house(-166, -64, 0, { w: 11, d: 8.6, balcony: true }); house(-160, -104, 0.2, { w: 10, d: 8, timber: true });
    house(-243, -30, 0.1, { w: 10, d: 8 }); house(-245, -122, PI + 0.1, { w: 10.6, d: 8.6, timber: true });
    // the inn on the square: three storeys
    house(-184, -84, q, { w: 15, d: 10.4, floors: 3, balcony: true, mat: 'lime_ochre', tile: 'rooftile' });

    // ---- the church: its door to the square, a stair up its tower to the bells
    const s = on(-243, -84, 0, 9.5), L = 13, W = 5.6, H1 = 8;
    s.box(-2, -1.4, 0, L * 2 + 0.4, 1.44, W * 2 + 0.6, 'stone_rough');
    for (const v of [-1, 1]) {
      s.wall(-L - 2, v * (W - 0.3), L - 2, v * (W - 0.3), H1, 0.6, 'lime_cream', [3.6, 8.6, 13.6, 18.6, 23].map((a) => win(a, 1.2, 2.4, 6)), 0.04);
      for (const a of [-12.6, -7.6, -2.6, 2.4, 7.4]) s.box(a - 0.9, 0.04, v * (W + 0.35), 0.8, 5.6, 0.9, 'stone_rough'), s.box(a - 0.9, 5.64, v * (W + 0.25), 0.8, 0.8, 0.6, 'stone_rough', seen);
    }
    s.wall(-L - 1.7, -W + 0.6, -L - 1.7, W - 0.6, H1, 0.6, 'lime_cream', [win(2.4, 0.9, 2.4, 6), door(5, 1.2), win(7.6, 0.9, 2.4, 6)], 0.04);
    s.wall(L - 2.3, -W + 0.6, L - 2.3, W - 0.6, H1, 0.6, 'lime_cream', [door(5, 2, 2.9)], 0.04);
    gable(s, L * 2, W * 2, H1 + 0.04, 6.2, 'shingles', 'lime_cream', 0.5, 0.5, -2, 0);
    for (let k = 0; k < 6; k++) for (const v of [-1, 1]) if (R() < 0.85) prop(s, 'pew', 6 - k * 2.6, v * 2.4, -q + R(0.1, -0.1), 0.04);
    prop(s, 'altar', -12, 0, -q, 0.04); prop(s, 'lantern_post', -11, 2.6, 0, 0.04); for (const a of [-9, -1, 7]) { s.cyl(a, 6.4, 0, 0.5, 0.12, 'brass_plate', { sides: 12, collide: false }); s.cyl(a, 6.5, 0, 0.02, 3, 'iron', { sides: 4, collide: false }); s.cyl(a, 6.34, 0, 0.3, 0.06, 'hall_warm', { sides: 10, collide: false }); lamp(s, a, 6, 0); }
    const t = s.sub(L + 0.7, 0), r = 3, TH = 21.5;    // (r: half the tower inside its walls)
    t.box(0, -1.4, 0, 7.2, 1.44, 7.2, 'stone_rough');
    for (const [x0, z0, x1, z1, k] of [[-r - 0.3, -r - 0.6, -r - 0.3, r + 0.6, 0], [r + 0.3, -r - 0.6, r + 0.3, r + 0.6, 1], [-r, -r - 0.3, r, -r - 0.3, 2], [-r, r + 0.3, r, r + 0.3, 3]]) {
      const len = hypot(x1 - x0, z1 - z0), c = len / 2;
      t.wall(x0, z0, x1, z1, 5.2, 0.6, 'stone_rough', k < 2 ? [door(c, k ? 1.7 : 2, 2.9)] : [], 0.04); t.wall(x0, z0, x1, z1, 6, 0.6, 'lime_cream', [gap(c, 0.5, 2, 3.4)], 5.24); t.wall(x0, z0, x1, z1, 6, 0.6, 'lime_cream', [gap(c, 0.5, 2, 3.4)], 11.24);
      t.wall(x0, z0, x1, z1, 4.3, 0.6, 'lime_cream', [gap(c - 1.15, 1.3, 1, 3.4), gap(c + 1.15, 1.3, 1, 3.4)], 17.24);
    }
    for (const h of [5.2, 11.2, 17.1]) t.box(0, h, 0, 7.5, 0.2, 7.5, 'step', seen);
    const [ye, side] = well(t, 0, 0, r, 0.04, 17.3, 1.15, 'planks');
    // (the bells' floor, open where the stair comes up)
    { const o = r - 1.15, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]][side]; floorOf(t, -r, -r, r, r, ye, 0.16, 'planks', C[0] === C[1] ? [C[0] > 0 ? -r : -o, C[1] > 0 ? o : -r, C[0] > 0 ? o : r, C[1] > 0 ? r : -o] : [C[0] > 0 ? o : -r, C[1] > 0 ? -r : -o, C[0] > 0 ? r : -o, C[1] > 0 ? o : r]); }
    prop(t, 'church_bell', 0, 0, 0, ye + 2.1); t.box(0, TH, 0, 7.4, 0.25, 7.4, 'step'); t.cone(0, TH + 0.25, 0, 5.1, 9, 'shingles', 4, { collide: false }); t.cyl(0, TH + 9, 0, 0.05, 2, 'iron', { sides: 5, collide: false }); t.box(0, TH + 10, 0, 0.9, 0.08, 0.08, 'brass_plate', seen);
    for (const v of [-1, 1]) t.cyl(3.66, 13.6, 0, 1.2, 0.08, 'hall_white', { sides: 20, collide: false, rz: q }), t.box(3.72, 13.6, 0.2, 0.04, 0.08, 0.7, 'iron', seen), t.box(3.72, 13.6, 0, 0.04, 0.8, 0.08, 'iron', seen);
    for (const [x, z] of [[-258, -70], [-255, -70.4], [-252, -69.6], [-259, -66.6], [-255.6, -66.8], [-251.6, -66.2], [-248.4, -70], [-248, -66.4]]) out(R() < 0.7 ? 'gravestone' : 'grave_cross', x, z, q + R(0.2, -0.2));

    // ---- the square: a hall of posts for the market, a fountain, stalls
    const m = on(-212, -84, 0, 9.42);
    for (const a of [-5, 0, 5]) for (const b of [-3, 3]) m.box(a, -0.3, b, 0.34, 3.4, 0.34, 'hall_brown');
    m.box(0, -0.35, 0, 12, 0.42, 7.6, 'step'); for (const b of [-3, 3]) m.box(0, 3.1, b, 11, 0.3, 0.3, 'hall_brown'); for (const a of [-5, 0, 5]) m.box(a, 3.1, 0, 0.28, 0.28, 6.3, 'hall_brown');
    gable(m, 11, 7.2, 3.4, 2.9, 'shingles', null);
    prop(m, 'crate', -3, 1.6, 0.2, 0.08); prop(m, 'crate', -2, 1.9, 0.5, 0.08); prop(m, 'table', 1.6, -1.4, 0, 0.08); prop(m, 'table', 3.6, 1.5, 0.1, 0.08); prop(m, 'barrel', -4.2, -1.8, 0, 0.08); prop(m, 'hay_square', 0.2, 1.8, 0.3, 0.08);
    const w = on(-204, -98, 0, 9.42); w.cyl(0, -0.4, 0, 2.6, 1.05, 'stone_rough', { sides: 16 }); w.cyl(0, 0.6, 0, 2.3, 0.06, 'water_dark', { sides: 16, collide: false }); w.cyl(0, 0.3, 0, 0.35, 2.2, 'step', { sides: 8 }); w.cyl(0, 2.4, 0, 0.9, 0.2, 'step', { sides: 12, collide: false });
    for (const [n, x, z, a] of [['sandbags', -205, -66, 0.1], ['sandbags', -200, -70, 1.4], ['barricade', -209, -112, 0], ['sandbags', -196, -103, 0.4], ['barricade', -205, 3, 0], ['sandbags', -211, -1, 0.2], ['cart', -196.6, -74, 0.6], ['car_burnt', -207.6, -33, 0.2], ['pickup_truck', -201.6, -56, 0.1], ['car_wreck', -202, -112.6, 2.9], ['tractor', -176, -51, 1.2], ['well', -173, -92, 0], ['picnic_table', -177.6, -99, 0.4], ['woodpile', -152, -50, 0], ['outhouse', -236, -40, 0], ['mailbox', -197.6, -30, 0], ['crate', -214.6, -62, 0.3], ['crate', -213.4, -61.6, 0.9], ['barrel', -196.4, -92, 0], ['jersey_barrier', -199, -14, 1.3], ['dumpster', -183, -30, q], ['log_pile', -258, -34, 0.3], ['cart', -232, -110, 1]]) out(n, x, z, a);
    // garden walls
    for (const [x, z, l, a] of [[-231, -14, 12, q], [-180, -14, 10, q], [-233, -56, 14, 0], [-181, -53, 12, 0], [-176, -112, 16, 0.2], [-262, -84, 34, q], [-150, -84, 26, q], [-228, -132, 14, 0.1]]) wallOf(x, z, l, a);
  }

  // a low wall of stones along the land, l long: to crouch behind
  function wallOf(x, z, l, a, h = 1.12) {
    const n = max(1, round(l / 2.4)), st = l / n, ux = cos(a), uz = -sin(a);
    for (let k = 0; k < n; k++) {
      if (R() < 0.07) continue;
      const px = x + ux * (k + 0.5 - n / 2) * st, pz = z + uz * (k + 0.5 - n / 2) * st, y0 = min(y_(px - (ux * st) / 2, pz - (uz * st) / 2), y_(px + (ux * st) / 2, pz + (uz * st) / 2)), y1 = max(y_(px - (ux * st) / 2, pz - (uz * st) / 2), y_(px + (ux * st) / 2, pz + (uz * st) / 2)), s = on(px, pz, a, y0);
      s.box(0, -0.4, 0, st + 0.02, y1 - y0 + 0.4 + h * R(1.02, 0.86), 0.5, 'stone_rough'); s.box(0, y1 - y0 + h * 0.98, 0, st - 0.1, 0.1, 0.56, 'stone', seen);
    }
  }

  // ---------------------------------------------------------------- D: the cement works
  {
    const Y = 9.6, s = on(196, 78, 0, Y);
    // ---- the kiln's hall: steel and sheet, open at its ends; the kiln itself lies all along it
    const L = 27, W = 9.6, H = 12.5;
    s.box(0, -0.5, 0, L * 2, 0.55, W * 2, 'concrete');
    for (let k = 0; k <= 9; k++) { const x = -L + 0.2 + (k * (L * 2 - 0.4)) / 9; for (const q of [-1, 1]) s.box(x, 0.05, q * (W - 0.25), 0.4, H, 0.4, 'steel'); s.box(x, H - 0.55, 0, 0.3, 0.5, W * 2 - 0.9, 'steel'); }
    for (const q of [-1, 1]) for (let k = 0; k < 9; k++) {
      const x = -L + 0.2 + ((k + 0.5) * (L * 2 - 0.4)) / 9, w = (L * 2 - 0.4) / 9 - 0.42, open = (q > 0 && (k === 2 || k === 6)) || (q < 0 && k === 4);
      if (open) s.box(x, 3.6, q * (W - 0.25), w, 1.4, 0.1, 'tin_rust'); else s.box(x, 0.05, q * (W - 0.25), w, 3.1, 0.1, k % 3 === 1 ? 'frost_wall' : 'tin'), s.box(x, 3.2, q * (W - 0.25), w, 1.7, 0.04, 'glass', pane);
      s.box(x, 5, q * (W - 0.25), w, H - 5, 0.1, k % 4 === 2 ? 'tin_rust' : 'tin');
    }
    for (const q of [-1, 1]) { s.box(q * (L - 0.1), 6.4, 0, 0.1, H - 6.4, W * 2 - 0.9, 'tin'); for (const v of [-1, 1]) s.box(q * (L - 0.1), 0.05, v * (W - 2.4), 0.1, 6.35, 3.9, 'tin'); }
    gable(s, L * 2, W * 2, H, 3, 'tin', 'tin', 0.1, 0.5);
    s.cyl(0, 4.2, -2.4, 1.75, 46, 'rust', { rz: PI / 2 + 0.035, sides: 20 }); last().tilt = true; parts.at(-1).y = Y + 5.4;
    for (const x of [-18, -6, 6, 18]) { const y = 5.4 - x * 0.035; s.cyl(x, 0, -2.4, 2.05, 0.7, 'steel', { rz: PI / 2, sides: 20 }); last().y = Y + y; last().tilt = true; s.box(x, 0.05, -2.4, 2.2, y - 2.0, 2.6, 'concrete_pale'); s.box(x + 1.6, 0.05, -0.4, 1, 1.5, 1.6, 'olive'); }
    s.box(-23.6, 0.05, -2.4, 3.4, 8.6, 5.4, 'concrete_pale'); s.box(23.8, 0.05, -2.4, 3, 7.4, 5, 'concrete_pale'); s.cyl(23.8, 7.4, -2.4, 0.8, 7.5, 'tin_rust', { sides: 12 });
    // a walk of steel along it
    s.box(0, 4.3, 3.2, 40, 0.14, 1.9, 'steel'); rail(s, -20, 4.1, 20, 4.1, 4.44); rail(s, -20, 2.3, 20, 2.3, 4.44); for (let x = -18; x <= 18; x += 9) s.cyl(x, 0.05, 3.2, 0.12, 4.25, 'steel', { sides: 8 });
    steps(s, -20 - 4.8, 3.2, 1, 0, 0.05, 4.44, 1.4, 'steel', 0.34, false); steps(s, 20 + 4.8, 3.2, -1, 0, 0.05, 4.44, 1.4, 'steel', 0.34, false);
    for (const x of [-16, 0, 16]) { s.box(x, H - 0.75, 3, 0.9, 0.16, 0.5, 'hall_lamp', seen); lamp(s, x, H - 1, 3); }
    prop(s, 'crate', -10, 7, 0.2, 0.05); prop(s, 'pallet', -8, 7.4, 0.4, 0.05); prop(s, 'barrel', 12, 7.6, 0, 0.05); prop(s, 'barrel', 13, 7.2, 0, 0.05); prop(s, 'generator', 2, 7.4, 0, 0.05); prop(s, 'military_crate', 20, 7, 1, 0.05);

    // ---- the mill: five floors of concrete, a stair up a corner of it
    const t = on(240, 60, 0, Y), A = 8, FH = 4.6, FL = 5;
    t.box(0, -0.5, 0, A * 2, 0.55, A * 2, 'concrete');
    for (let k = 0; k < FL; k++) {
      const y = 0.05 + k * FH;
      for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) t.box(a * (A - 0.35), y, b * (A - 0.35), 0.7, FH - 0.3, 0.7, 'concrete_pale');
      t.box(1.5, y, 1.5, 0.7, FH - 0.3, 0.7, 'concrete_pale');
      for (const [n, q] of [[0, -1], [0, 1], [1, -1], [1, 1]]) for (const v of [-1, 1]) {
        const c = v * (A / 2 - 0.18), wd = A - 1.05, way = k === 0 && ((n === 0 && q > 0 && v > 0) || (n === 1 && q < 0 && v > 0) || (n === 0 && q < 0 && v > 0)), put = (h0, h1, m = 'concrete') => (n ? t.box(q * (A - 0.2), y + h0, c, 0.25, h1 - h0, wd, m) : t.box(c, y + h0, q * (A - 0.2), wd, h1 - h0, 0.25, m));
        if (way) put(3.2, FH - 0.3); else if ((k * 3 + n * 2 + v + (q > 0 ? 1 : 0)) % 5 === 0) put(0, FH - 0.3); else put(0, 1.1), put(2.9, FH - 0.3);
      }
      // (its floor: open in the corner where the stair goes up)
      if (k < FL) floorOf(t, -A, -A, A, A, y + FH, 0.3, 'concrete', k < FL - 1 || true ? [-A + 0.75, -A + 0.75, -A + 6.05, -A + 3.05] : null);
      steps(t, -A + 0.95, -A + 1.4, 1, 0, y, y + FH, 1.1, 'concrete', 0.33, false);
      if (k < FL - 1) { prop(t, pick(['crate', 'pallet', 'barrel', 'locker']), R(6, 2.6), R(6, 2.6), R(1), y); prop(t, pick(['sandbags', 'crate', 'shelf']), R(6, 0), R(-3, -5.6), R(1), y); }
    }
    { const y = 0.05 + FL * FH; for (const q of [-1, 1]) t.box(0, y, q * (A - 0.15), A * 2, 1, 0.3, 'concrete_pale'), t.box(q * (A - 0.15), y, 0, 0.3, 1, A * 2 - 0.6, 'concrete_pale'); rail(t, -A + 0.75, -A + 3.1, -A + 6.05, -A + 3.1, y); t.box(4.6, y, 4.4, 4, 2.6, 4, 'tin'); t.cyl(-4, y, 4.6, 1.3, 3.2, 'rust', { sides: 14 }); prop(t, 'sandbags', 0.6, 6.6, 0, y); prop(t, 'sandbags', -6.6, 1.4, PI / 2, y); }
    // ---- the silos, a walk over their heads and a bridge from the mill to them
    for (let k = 0; k < 4; k++) { const x = 0, z = 88 + k * 11.4, c = on(242, z, 0, Y); c.cyl(x, -0.4, 0, 4.9, 1.3, 'concrete', { sides: 22 }); for (let i = 0; i < 4; i++) c.cyl(x, 0.9 + i * 5.2, 0, 4.6, 5.2, 'concrete_pale', { sides: 22 }); c.cyl(x, 21.7, 0, 4.8, 0.35, 'concrete', { sides: 22 }); c.box(0, 0.9, -4.7, 1.2, 2.2, 0.2, 'rust', seen); }
    { const c = on(242, 105, 0, Y); for (const q of [-1, 1]) rail(c, q * 1.6, -21, q * 1.6, 21, 22.05); c.box(0, 22.0, -13, 0.9, 0.9, 1.4, 'tin_rust'); c.box(0, 22.0, 10, 0.9, 0.9, 1.4, 'tin_rust');
      const b = on(241, 76, 0, Y); b.box(0, 21.75, 0.6, 2.8, 0.26, 17.4, 'steel'); for (const q of [-1, 1]) b.box(q * 1.35, 22, 0.6, 0.08, 1.1, 17.4, 'tin_rust'); for (let k = 0; k < 3; k++) steps(b, 0, -8.4 + 0.2, 0, 1, 22, 23.05, 0.01, 'steel'); b.box(0, 22, -7.4, 2.4, 0.3, 1.2, 'steel'); b.box(0, 22.3, -7.9, 2.4, 0.3, 0.6, 'steel'); b.box(0, 22.6, -8.2, 2.4, 0.3, 0.5, 'steel'); }
    // ---- the chimney, in rings: whatever takes a bite out of its foot brings it down
    { const c = on(160, 58, 0, Y); c.box(0, -0.6, 0, 7, 1.5, 7, 'concrete'); for (let k = 0; k < 11; k++) c.cyl(0, 0.9 + k * 4, 0, 2.2 - k * 0.075, 4, k > 7 && k % 2 ? 'shut_red' : k > 7 ? 'hall_white' : 'town_brick', { sides: 16 }); c.cyl(0, 44.9, 0, 1.6, 0.6, 'concrete', { sides: 16 }); }
    // ---- the belt from the hopper up to the mill
    { const a = [276, Y + 1.6, 26], b = [247, Y + 20.4, 52.4], c = new kit.Builder(0, 0, 0, 0); c.beam([a[0], a[1] + 1.2, a[2]], [b[0], b[1] + 1.2, b[2]], 2.2, 2.2, 'tin', { tilt: true, collide: false }); for (const t2 of [0.25, 0.5, 0.75]) { const x = mix(a[0], b[0], t2), z = mix(a[2], b[2], t2), y = mix(a[1], b[1], t2), g = y_(x, z); for (const q of [-1, 1]) c.box(x + q * 1.1, g - 0.4, z, 0.3, y - g + 0.4, 0.3, 'steel'); }
      const h = on(278, 24, 0.85, Y); h.box(0, -0.4, 0, 6, 0.6, 6, 'concrete'); for (const q of [-1, 1]) h.box(q * 2.6, 0.2, 0, 0.4, 3.4, 5.6, 'concrete_pale'); h.box(0, 0.2, -2.6, 4.8, 3.4, 0.4, 'concrete_pale'); }
    // ---- the office, and all that stands about
    house(176, 126, PI, { w: 16, d: 9, mat: 'concrete_pale', wood: 'metal', tile: 'tin', rise: 2.2, floor: 'hall_lino' });
    for (const [n, x, z, a] of [['gravel_pile', 262, 14, 0], ['gravel_pile', 268, 9, 0], ['gravel_pile', 150, 104, 0], ['gravel_pile', 155, 99, 0], ['gravel_pile', 284, 40, 0], ['dump_truck', 262, 40, 0.5], ['dump_truck', 212, 118, 1.5], ['dump_truck', 158, 36, 2], ['semi_truck', 214, 36, 1.62], ['fuel_tank', 224, 128, 0], ['fuel_tank', 228, 128, 0], ['shipping_container', 206, 140, 0.1], ['shipping_container', 209, 140.4, 0.1], ['shipping_container', 262, 84, 1.5], ['shipping_container', 262, 94, 1.3], ['shipping_container', 172, 46, 0.2], ['pickup_truck', 190, 112, 0.8], ['tire_pile', 220, 106, 0], ['pallet', 226, 104, 0], ['crate', 224, 100, 0.4], ['crate', 225.2, 100.4, 0.9], ['barrel', 230, 110, 0], ['barrel', 231, 109.4, 0], ['barrel', 230.6, 111, 0], ['jersey_barrier', 200, 50, 0.4], ['jersey_barrier', 196, 53, 0.1], ['jersey_barrier', 222, 90, 1.4], ['sandbags', 214, 104, 0.4], ['sandbags', 180, 104, 0.1], ['sandbags', 226, 76, 1.5], ['sandbags', 202, 60, 0], ['generator', 252, 74, 0], ['power_transformer', 168, 86, 0], ['barricade', 200, 40, 0], ['log_pile', 146, 124, 1], ['water_tower', 268, 122, 0], ['dumpster', 188, 134, 0]]) out(n, x, z, a);
    for (let k = 0; k < 16; k++) { const x = 151 + k * 3; if (k !== 7 && k !== 8 && R() < 0.85) out('fence_chain', x, 158, 0); }
    for (let k = 0; k < 24; k++) if (R() < 0.8) out('fence_chain', 286, 60 + k * 3, PI / 2);
  }

  // ---------------------------------------------------------------- E: the rail yard
  {
    const Y = 7.6, TR = [62, 68, 74, 86, 92], z0 = 208, z1 = 356;
    for (const x of TR) {
      const s = on(x, (z0 + z1) / 2, 0, Y), L = z1 - z0;
      s.box(0, -0.3, 0, 3.2, 0.38, L, 'gravel');
      for (const q of [-0.75, 0.75]) s.box(q, 0.2, 0, 0.07, 0.15, L, 'steel', seen);
      for (let k = 0; k < L / 1.3; k++) s.box(0, 0.08, -L / 2 + (k + 0.5) * 1.3, 2.5, 0.12, 0.26, 'dockwood', seen);
      s.box(0, 0.1, -L / 2 - 0.4, 2.6, 1.1, 0.7, 'hazard');
    }
    // wagons: a closed one (its doors open: one can go through), one with a tank, a flat one with logs or a box on it
    const under = (s, l) => { s.box(0, 0.85, 0, 2.7, 0.3, l, 'iron'); for (const e of [-1, 1]) { s.box(0, 0.5, e * (l / 2 - 1.9), 2.1, 0.4, 2.3, 'iron', seen); for (const w of [-0.75, 0.75]) for (const v of [-0.75, 0.75]) s.cyl(v, 0.28, e * (l / 2 - 1.9) + w, 0.42, 0.14, 'iron', { rz: PI / 2, sides: 12, collide: false }), last().y = s.y0 + 0.72; s.cyl(0.6, 1, e * (l / 2 + 0.25), 0.16, 0.12, 'iron', { sides: 8, collide: false }); } };
    const boxcar = (x, z, m = pick(['rust', 'shut_brown', 'barn', 'olive']), open = true) => {
      const s = on(x, z, 0, Y), l = 11.4; under(s, l); s.box(0, 1.15, 0, 2.8, 0.1, l, 'planks');
      for (const q of [-1, 1]) { for (const e of [-1, 1]) s.box(q * 1.36, 1.25, e * (l / 4 + 0.55), 0.09, 2.5, l / 2 - 1.1, m); if (!open) s.box(q * 1.4, 1.25, 0, 0.08, 2.4, 2.3, m); else s.box(q * 1.45, 1.25, 2.3, 0.07, 2.4, 2.2, m, seen); s.box(0, 1.25, q * (l / 2 - 0.05), 2.8, 2.5, 0.09, m); }
      s.box(0, 3.75, 0, 3, 0.12, l + 0.3, 'tin'); if (open && R() < 0.6) prop(s, 'crate', 0.5, -4, 0.2, 1.25), prop(s, 'crate', -0.6, 4, 0.5, 1.25);
    };
    const tank = (x, z) => { const s = on(x, z, 0, Y), l = 11; under(s, l); s.cyl(0, 0, 0, 1.38, l - 0.8, pick(['metal', 'rust', 'olive']), { rx: PI / 2, sides: 18 }); last().y = Y + 2.6; last().tilt = true; s.cyl(0, 3.9, 0, 0.45, 0.4, 'metal', { sides: 10 }); s.box(0, 4, 0, 0.7, 0.05, l - 2, 'steel', seen); for (const e of [-1, 1]) s.box(0, 1.15, e * 3.6, 2.2, 0.5, 0.5, 'iron'); };
    const flat = (x, z, load) => { const s = on(x, z, 0, Y), l = 12; under(s, l); s.box(0, 1.15, 0, 2.8, 0.12, l, 'planks'); if (load) prop(s, 'shipping_container', 0, -2.8, 0, 1.27), prop(s, 'crate', 0.3, 3.4, 0.4, 1.27); else for (const [a, b] of [[-0.8, 0], [0, 0], [0.8, 0], [-0.4, 0.68], [0.4, 0.68]]) { s.cyl(a, 0, 0, 0.36, l - 1.6, 'bark', { rx: PI / 2, sides: 9 }); last().y = Y + 1.63 + b; last().tilt = true; } };
    boxcar(62, 232); boxcar(62, 244.6, 'barn', false); tank(62, 257); boxcar(62, 288); boxcar(62, 300.6); flat(62, 314, true); boxcar(62, 334);
    flat(68, 222); boxcar(68, 262); boxcar(68, 274.6, 'rust'); tank(68, 298); tank(68, 310); boxcar(68, 330);
    boxcar(74, 236); flat(74, 249.4, true); boxcar(74, 292, 'olive'); flat(74, 322);
    boxcar(86, 226, 'barn'); tank(86, 238.6); boxcar(86, 268); boxcar(86, 281); flat(86, 304); boxcar(86, 328);
    flat(92, 244, true); boxcar(92, 256.6); boxcar(92, 296, 'shut_brown', false); boxcar(92, 309);
    // the engine that stands before one of them
    { const s = on(74, 266, 0, Y); under(s, 9.4); s.box(0, 1.15, 0, 2.9, 0.25, 9.4, 'hazard'); s.box(0, 1.4, 1.6, 2, 1.7, 5.8, 'shut_red'); s.box(0, 3.1, 1.6, 1.6, 0.12, 5.4, 'iron', seen); for (let k = 0; k < 6; k++) for (const q of [-1, 1]) s.box(q * 1.02, 1.7, -0.6 + k * 0.85, 0.04, 1, 0.5, 'dark', seen); s.cyl(0, 3.1, 3.4, 0.16, 0.9, 'iron', { sides: 8 });
      s.box(0, 1.4, -3, 2.8, 1.2, 2.6, 'shut_red'); for (const a of [-1.3, 1.3]) for (const b of [-4.2, -1.8]) s.box(a, 2.6, b, 0.16, 1.2, 0.16, 'shut_red'); for (const b of [-4.24, -1.76]) s.box(0, 2.6, b, 2.4, 1.15, 0.04, 'carglass', pane); s.box(0, 3.8, -3, 3, 0.16, 2.9, 'iron'); for (const q of [-1, 1]) rail(s, q * 1.4, -0.9, q * 1.4, 4.6, 1.4, 'hazard', 0.9); for (const q of [-0.7, 0.7]) s.box(q, 1.7, 4.55, 0.3, 0.3, 0.1, 'hall_lamp', seen); }
    // ---- the shed for the engines: brick, open at both ends, a pit under one of its tracks
    { const s = on(44, 236, 0, Y), W = 9, L = 16, H = 7.6; s.box(0, -0.4, 0, W * 2, 0.45, L * 2, 'concrete');
      for (const q of [-1, 1]) { s.wall(q * (W - 0.25), -L, q * (W - 0.25), L, H, 0.45, 'brick', [3, 8, 13, 19, 24, 29].map((a) => win(a, 2, 2, 5.4)), 0.05); s.wall(-W + 0.5, q * (L - 0.25), W - 0.5, q * (L - 0.25), H, 0.45, 'brick', [gap(4.2, 5, 0, 5.6), gap(12.8, 5, 0, 5.6)], 0.05); }
      { const t = s.sub(0, 0, PI / 2); gable(t, L * 2, W * 2, H + 0.05, 4.4, 'tin_rust', 'brick', 0.4, 0.5); } for (const z of [-10, 0, 10]) s.box(0, H - 0.2, z, W * 2 - 1, 0.35, 0.3, 'steel'), s.box(0, H - 0.4, z + 2, 0.8, 0.14, 0.4, 'hall_lamp', seen), lamp(s, 0, H - 0.7, z + 2);
      for (const x of [-4.3, 4.3]) for (const q of [-0.75, 0.75]) s.box(x + q, 0.05, 0, 0.08, 0.12, L * 2 + 6, 'steel', seen);
      boxcar(39.7, 240, 'rust'); prop(s, 'crate', 0, 6, 0.2, 0.05); prop(s, 'barrel', 0.6, 8, 0, 0.05); prop(s, 'barrel', -0.3, 8.6, 0, 0.05); prop(s, 'locker', 0, -12, PI / 2, 0.05); prop(s, 'military_crate', 4, -8, 0.4, 0.05); prop(s, 'saw_table', 5, 3, 0, 0.05); prop(s, 'sandbags', 3.6, 13, 0, 0.05); }
    // ---- the goods shed with its ramp, on the other side
    { const s = on(108, 268, 0, Y), W = 6, L = 20; s.box(0, -0.4, 0, W * 2 + 3, 1.5, L * 2, 'concrete'); s.box(0, 1.1, 0, W * 2, 0.06, L * 2 - 0.4, 'planks', seen);
      s.wall(-W, -L + 0.3, -W, L - 0.3, 3.9, 0.3, 'barn', [gap(5, 3, 0, 3), gap(15, 3, 0, 3), gap(25, 3, 0, 3), gap(35, 3, 0, 3)], 1.12); s.wall(W, -L + 0.3, W, L - 0.3, 3.9, 0.3, 'barn', [gap(8, 3, 0, 3), win(14, 1.4), win(20, 1.4), win(26, 1.4), gap(32, 3, 0, 3)], 1.12); for (const q of [-1, 1]) s.wall(-W, q * (L - 0.15), W, q * (L - 0.15), 3.9, 0.3, 'barn', [gap(6, 2.4, 0, 2.6)], 1.12);
      { const t = s.sub(0, 0, PI / 2); gable(t, L * 2, W * 2 + 3, 5.02, 2.7, 'tin', 'barn', 0.2, 0.5); } for (const q of [-1, 1]) { for (let k = 0; k < 4; k++) s.box(0, -0.4, q * (L + 0.2 + k * 0.4), 3, 1.5 - (k + 1) * 0.3, 0.42, 'concrete'); }
      for (let k = 0; k < 9; k++) prop(s, pick(['crate', 'pallet', 'crate', 'barrel', 'hay_square', 'military_crate']), R(3.6, -3.6), R(17, -17), R(1), 1.16); for (const z of [-12, 0, 12]) s.box(0, 4.8, z, 0.5, 0.12, 0.5, 'hall_lamp', seen), lamp(s, 0, 4.5, z); }
    house(114, 222, -PI / 2, { w: 15, d: 8.6, mat: 'town_brick', tile: 'shingles', timber: false });
    // ---- the bridge over the tracks
    { const s = on(77, 284, 0, Y), h = 5.6; s.box(0, h, 0, 44, 0.24, 2.8, 'steel'); for (const q of [-1, 1]) s.box(0, h + 0.24, q * 1.36, 44, 1.05, 0.07, 'olive'), steps(s, q * (22 + 6.6), 0, -q, 0, 0, h + 0.24, 2.4, 'steel', 0.34, false); for (const x of [-21.4, -12, 3, 21.4]) for (const q of [-1, 1]) s.box(x, 0, q * 1.2, 0.35, h, 0.35, 'steel'); }
    { const s = on(77, 318, 0, Y); for (const q of [-1, 1]) s.box(q * 19, -0.3, 0, 0.5, 7.4, 0.5, 'steel'); s.box(0, 6.6, 0, 38.5, 0.5, 0.5, 'steel'); for (const x of [-15, -9, -3, 9, 15]) s.box(x, 5.7, 0.3, 0.6, 1, 0.3, 'iron', seen), s.box(x, 6.2, 0.47, 0.24, 0.24, 0.04, 'emissive_red', seen); }
    for (const [n, x, z, a] of [['water_tower', 50, 262, 0], ['shipping_container', 52, 280, 0.1], ['shipping_container', 48.6, 280.6, 0], ['shipping_container', 50, 292, 1.4], ['semi_truck', 121, 252, 0.1], ['dump_truck', 122, 290, 3], ['log_pile', 48, 306, 0], ['log_pile', 48, 311, 0.1], ['fuel_tank', 56, 218, 0], ['sandbags', 80, 230, 0], ['sandbags', 80, 252, 0.2], ['sandbags', 80, 274, 0], ['sandbags', 56, 250, 1.5], ['sandbags', 98, 262, 1.4], ['crate', 80, 262, 0.3], ['crate', 80.4, 263.2, 0.7], ['barrel', 79.4, 246, 0], ['barrel', 80.2, 245.4, 0], ['barricade', 80, 300, 0], ['jersey_barrier', 99, 236, 1.5], ['tire_pile', 57, 300, 0], ['pallet', 98.4, 290, 0], ['crate', 98.6, 280, 0.4], ['generator', 57, 270, 0], ['car_burnt', 104, 238, 0.7]]) out(n, x, z, a);
  }
  // the low bridge of timber over the river south of it
  { const x = riverX(254), s = on(x, 254, 0, 7.4); s.box(0, -0.3, 0, 62, 0.3, 5, 'dockwood'); for (const q of [-1, 1]) s.box(0, 0, q * 2.35, 62, 0.35, 0.3, 'dockwood'); for (let k = -2; k <= 2; k++) for (const q of [-1.8, 1.8]) s.cyl(k * 12, -6.4, q, 0.3, 6.1, 'bark', { sides: 8 }); for (let k = -2; k <= 2; k++) s.box(k * 12, -0.7, 0, 0.4, 0.4, 4.8, 'dockwood'); prop(s, 'sandbags', -8, 1, 1.4); prop(s, 'cart', 9, -0.6, 1.6); }

  // ---------------------------------------------------------------- F: the farm
  {
    house(-238, 188, 0.06, { w: 13, d: 9.4, timber: true, balcony: true, mat: 'lime_cream' });
    // ---- the great barn: posts and boards, a loft of hay
    const s = on(-206, 214, 0, 9.3), W = 8, L = 14, Hb = 6.2;
    s.box(0, -0.6, 0, W * 2, 0.65, L * 2, 'stone_rough');
    for (const q of [-1, 1]) { s.wall(q * (W - 0.12), -L, q * (W - 0.12), L, Hb, 0.18, 'barn', [win(5, 1.2, 1.4, 2.4), gap(14, 1.4, 0, 2.2), win(23, 1.2, 1.4, 2.4)], 0.05); s.wall(-W + 0.2, q * (L - 0.1), W - 0.2, q * (L - 0.1), Hb, 0.18, 'barn', [gap(W - 0.2, 4.6, 0, 4.4)], 0.05); for (const v of [-1, 1]) s.box(v * 3.5, 0.05, q * (L + 0.1), 2.3, 4.3, 0.1, 'barn', seen); }
    for (const z of [-L + 0.4, -4.6, 4.6, L - 0.4]) { for (const x of [-W + 0.4, -3.4, 3.4, W - 0.4]) s.box(x, 0.05, z, 0.3, Hb - 0.05, 0.3, 'hall_brown'); s.box(0, Hb - 0.3, z, W * 2 - 0.4, 0.3, 0.28, 'hall_brown'); }
    { const t = s.sub(0, 0, PI / 2); gable(t, L * 2, W * 2, Hb + 0.05, 5.4, 'shingles', 'barn', 0.18, 0.7); }
    for (const q of [-1, 1]) floorOf(s, q < 0 ? -W + 0.3 : 3.2, -L + 0.4, q < 0 ? -3.2 : W - 0.3, L - 0.4, 3.45, 0.2, 'planks', q > 0 ? [W - 1.5, -8.2, W - 0.3, -4.2] : null), rail(s, q * 3.2, -L + 0.4, q * 3.2, L - 0.4, 3.45, 'hall_brown', 0.9);
    steps(s, W - 0.9, -4.3, 0, -1, 0.05, 3.45, 1.1, 'planks', 0.32); s.box(0, 3.25, 11.4, 6.4, 0.2, 2, 'planks');
    for (const [x, z, y] of [[-5.6, -10, 3.45], [-5.4, -8.4, 3.45], [-5.7, 8, 3.45], [5.6, 6, 3.45], [5.4, 9.6, 3.45], [-5.4, 2, 0.05], [5.7, 11, 0.05], [-5.8, 12, 0.05]]) prop(s, 'hay_round', x, z, R(1), y);
    for (let k = 0; k < 9; k++) prop(s, 'hay_square', R(-4.4, -7), R(6, -3), R(1), k % 2 ? 3.45 : 0.05); prop(s, 'tractor', -0.4, 2, 0.1, 0.05); prop(s, 'cart', 1.4, -8, 0.4, 0.05); lamp(s, 0, 5.2, 0); s.box(0, 5.5, 0, 0.3, 0.2, 0.3, 'hall_warm', seen);
    // ---- the cows' shed, long and low
    const c = on(-178, 200, 0, 9.3); c.box(0, -0.5, 0, 9.4, 0.55, 26, 'concrete');
    for (const q of [-1, 1]) c.wall(q * 4.5, -12.7, q * 4.5, 12.7, 2.9, 0.3, 'plaster_b', [3, 7.4, 17.8, 22].map((a) => win(a, 1.5, 1.2, 2.2)).concat([gap(12.6, 2.2, 0, 2.4)]), 0.05), c.wall(-4.6, q * 12.8, 4.6, q * 12.8, 2.9, 0.3, 'plaster_b', [gap(4.6, 2.6, 0, 2.5)], 0.05);
    { const t = c.sub(0, 0, PI / 2); gable(t, 26, 9.4, 2.96, 2.4, 'rooftile', 'plaster_b', 0.3, 0.5); } for (let k = -2; k <= 2; k++) for (const q of [-1, 1]) if (k) c.box(q * 2.8, 0.05, k * 4.2, 2.9, 1.25, 0.12, 'planks'), c.box(q * 1.4, 0.05, k * 4.2, 0.14, 2.9, 0.14, 'hall_brown');
    // ---- two silos of sheet, the glass house, a pump turned by the wind
    for (const [x, z] of [[-190, 232], [-183.6, 233]]) { const t = on(x, z, 0, 9.2); t.cyl(0, -0.4, 0, 2.9, 0.7, 'concrete', { sides: 18 }); for (let k = 0; k < 3; k++) t.cyl(0, 0.3 + k * 3.4, 0, 2.7, 3.4, 'tin', { sides: 18 }); t.cone(0, 10.5, 0, 2.95, 1.8, 'tin', 18); }
    { const g = on(-246, 224, 0.06, y_(-246, 224) + 0.1); g.box(0, -0.7, 0, 8.4, 0.75, 20.4, 'stone_rough'); for (const q of [-1, 1]) for (let k = 0; k < 8; k++) g.box(q * 4.1, 0.8, -8.75 + k * 2.5, 0.04, 1.7, 2.4, 'glass', pane), g.box(q * 4.1, 0.05, -8.75 + k * 2.5, 0.2, 0.75, 2.5, 'brick'), g.box(q * 4.1, 0.8, -10 + k * 2.5, 0.08, 1.75, 0.08, 'hall_steel', seen), g.box(q * 2.1, 3.35, -8.75 + k * 2.5, 4.35, 0.03, 2.4, 'glass', { rz: q * -0.41, collide: false, pane: true });
      for (const q of [-1, 1]) for (const v of [-1, 1]) g.box(v * 2.6, 0.8, q * 10, 2.9, 1.7, 0.04, 'glass', pane), g.box(v * 2.6, 0.05, q * 10, 2.9, 0.75, 0.2, 'brick'); for (let k = 0; k <= 8; k++) { for (const q of [-1, 1]) g.beam([q * 4.1, 2.5, -10 + k * 2.5], [0, 4.3, -10 + k * 2.5], 0.07, 0.09, 'hall_steel', seen); } g.box(0, 4.26, 0, 0.1, 0.1, 20, 'hall_steel'); for (const q of [-1, 1]) for (let k = 0; k < 3; k++) g.box(q * 2.3, 0.05, -6 + k * 6, 1.9, 0.85, 4.6, 'planks'), g.box(q * 2.3, 0.9, -6 + k * 6, 1.7, R(0.5, 0.3), 4.4, 'leaves', seen); }
    { const p = on(-256, 200, 0.5); for (const a of [-1, 1]) for (const b of [-1, 1]) p.beam([a * 1.3, -0.3, b * 1.3], [a * 0.25, 11, b * 0.25], 0.12, 0.12, 'iron', { tilt: true }); for (const y of [2.6, 5.4, 8.2]) { const r = 1.3 - y * 0.095; for (const q of [-1, 1]) p.box(0, y, q * r, r * 2, 0.08, 0.08, 'iron', seen), p.box(q * r, y, 0, 0.08, 0.08, r * 2, 'iron', seen); } for (let k = 0; k < 12; k++) p.box(sin((k * PI) / 6) * 1.1, 11.6 + cos((k * PI) / 6) * 1.1 - 0.75, -0.5, 0.36, 1.5, 0.03, 'tin', { rz: (-k * PI) / 6, collide: false }); p.box(0, 11.5, 0.9, 0.04, 0.9, 1.8, 'tin', seen); }
    for (const [n, x, z, a] of [['well', -222, 196, 0], ['cart', -218, 186, 0.9], ['pickup_truck', -226, 206, 2], ['log_pile', -252, 180, 0.2], ['woodpile', -229.6, 197, 0.1], ['sandbags', -214, 194, 0.2], ['sandbags', -192, 210, 1.5], ['sandbags', -222, 232, 0], ['outhouse', -248, 192, 0], ['crate', -196, 196, 0.3], ['barrel', -195, 194.6, 0], ['fuel_tank', -166, 216, 0], ['tire_pile', -168, 208, 0], ['scarecrow', -286, 226, 0.2], ['scarecrow', -240, 262, 1]]) out(n, x, z, a);
    // the fields round it, in stone walls and rails, with their bales
    for (const [x, z, l, a] of [[-270, 186, 40, PI / 2], [-262, 246, 46, 0.1], [-206, 250, 40, -0.05], [-154, 230, 34, PI / 2], [-154, 180, 30, PI / 2], [-190, 166, 44, 0.06], [-300, 206, 44, 0], [-300, 262, 40, 0.1], [-232, 280, 50, 0.05], [-126, 160, 40, PI / 2 + 0.2]]) wallOf(x, z, l, a);
    for (let k = 0; k < 40; k++) { const x = R(-150, -330), z = R(330, 150); if (!busy(x, z, 5) && kit.laid(x, z, 1.6) === false) out('hay_round', x, z); }
  }

  // ---------------------------------------------------------------- G: the radio station
  {
    const Y = 35.5, s = on(240, -190, 0, Y);
    // ---- the mast: nine stages of steel, wide at its foot
    s.box(0, -0.6, 0, 9, 0.9, 9, 'concrete');
    const HM = 60, w = (y) => mix(3.4, 0.5, y / HM);
    for (let k = 0; k < 10; k++) {
      const y0 = 0.3 + (k * (HM - 0.3)) / 10, y1 = 0.3 + ((k + 1) * (HM - 0.3)) / 10, a = w(y0), b = w(y1), m = k % 2 ? 'hall_white' : 'shut_red';
      for (const p of [-1, 1]) for (const q of [-1, 1]) s.beam([p * a, y0, q * a], [p * b, y1, q * b], 0.22, 0.22, m, { tilt: true });
      for (const q of [-1, 1]) { s.box(0, y1 - 0.08, q * b, b * 2, 0.12, 0.12, m); s.box(q * b, y1 - 0.08, 0, 0.12, 0.12, b * 2, m); s.beam([-a * (k % 2 ? 1 : -1), y0, q * a], [b * (k % 2 ? 1 : -1), y1, q * b], 0.1, 0.1, m, { tilt: true }); s.beam([q * a, y0, -a * (k % 2 ? 1 : -1)], [q * b, y1, b * (k % 2 ? 1 : -1)], 0.1, 0.1, m, { tilt: true }); }
    }
    s.cyl(0, HM, 0, 0.12, 6, 'iron', { sides: 6, collide: false }); s.box(0, HM + 6, 0, 0.3, 0.35, 0.3, 'emissive_red', seen); s.box(0, HM / 2, w(HM / 2) + 0.2, 0.3, 0.35, 0.3, 'emissive_red', seen);
    // ---- the bunker, half in the hill
    const b = on(224, -178, 0.3, Y - 0.6);
    b.box(0, -0.6, 0, 15, 0.65, 11, 'concrete');
    for (const q of [-1, 1]) b.wall(-7.2, q * 5.1, 7.2, q * 5.1, 2.7, 0.7, 'concrete', q > 0 ? [gap(3, 2.6, 1.15, 1.7), gap(7.2, 1.4, 0, 2.1), gap(11.4, 2.6, 1.15, 1.7)] : [gap(3.4, 2.8, 1.15, 1.7), gap(11, 2.8, 1.15, 1.7)], 0.05), b.wall(q * 7.1, -4.8, q * 7.1, 4.8, 2.7, 0.7, 'concrete', [gap(4.8, 1.4, q > 0 ? 0 : 1.15, q > 0 ? 2.1 : 1.7)], 0.05);
    b.box(0, 2.75, 0, 16, 0.75, 12, 'concrete'); b.wall(0, -4.7, 0, 4.7, 2.68, 0.3, 'concrete', [gap(4.7, 1.3, 0, 2.1)], 0.05);
    prop(b, 'military_crate', -4, 3.6, 0, 0.05); prop(b, 'radio_set', 3.4, -4.2, PI, 0.05); prop(b, 'table', 4.6, 2.6, 0, 0.05); prop(b, 'cabinet', -5, -4.2, PI, 0.05); prop(b, 'crate', -2, -3.8, 0.4, 0.05); lamp(b, 3.6, 2.4, 0); lamp(b, -3.6, 2.4, 0); for (const q of [-1, 1]) b.box(q * 3.6, 2.66, 0, 0.9, 0.08, 0.24, 'hall_lamp', seen);
    // ---- the station's own two huts
    house(252, -172, PI + 0.2, { w: 10, d: 7, floors: 1, mat: 'concrete_pale', tile: 'tin', rise: 1.8, floor: 'hall_lino' }); house(222, -200, 0.1, { w: 8, d: 6.4, floors: 1, mat: 'hall_block', tile: 'tin', rise: 1.6, floor: 'hall_lino' });
    for (const [n, x, z, a] of [['satellite_dish', 254, -198, 2.4], ['satellite_dish', 258, -192, 2.2], ['satellite_dish', 215, -190, 4], ['watchtower', 256, -182, 0], ['watchtower', 213, -178, 0], ['generator', 246, -178, 0], ['fuel_tank', 232, -206, 1.5], ['sandbags', 236, -168, 0.2], ['sandbags', 244, -164, 0], ['sandbags', 214, -196, 1.4], ['sandbags', 228, -190, 0.4], ['sandbags', 250, -206, 0.3], ['sandbags', 260, -176, 1.5], ['shipping_container', 234, -198, 1.2], ['military_crate', 230, -186, 0.4], ['military_crate', 246, -186, 1], ['pickup_truck', 250, -184, 0.6], ['barrel', 236, -180, 0], ['barrel', 236.8, -180.6, 0], ['razor_wire', 206, -182, 1.5], ['razor_wire', 206, -186, 1.5], ['razor_wire', 230, -162, 0], ['razor_wire', 226, -162.4, 0.1], ['razor_wire', 262, -200, 1.2]]) out(n, x, z, a);
  }

  // ---------------------------------------------------------------- the two camps
  const bases = [];
  for (const [bx, bz, d, m] of [[-424, 60, 1, 'olive'], [428, -34, -1, 'town_sand']]) {
    const s = on(bx, bz, d > 0 ? 0 : PI, 13);
    for (const [x, z, a] of [[-20, -36, 0], [-12, -36, 0.05], [-4, -36, 0], [-20, 36, PI], [-12, 36, PI], [-4, 36, PI]]) prop(s, 'military_tent', x, z, a);
    for (const [n, x, z, a] of [['shipping_container', -26, -22, 0], ['shipping_container', -26, -14, 0], ['shipping_container', -26, 14, 0], ['shipping_container', -26, 22, 0.05], ['military_crate', -16, -26, 0.3], ['military_crate', -14, -25.6, 0.8], ['military_crate', -9, 26, 0.2], ['crate', -18, 27, 0.2], ['fuel_tank', 6, -38, PI / 2], ['fuel_tank', 6, -42, PI / 2], ['generator', 2, 38, 0], ['radio_mast', -28, 0, 0], ['watchtower', 26, -40, 0], ['watchtower', 26, 40, 0], ['semi_truck', -8, 14, 0.04], ['ambulance', 4, 30, 1.2], ['satellite_dish', -30, 8, -PI / 2]]) prop(s, n, x, z, a);
    for (let k = -4; k <= 4; k++) if (k) for (const x of [31, 32.2]) prop(s, 'sandbags', x, k * 8.4 + (x > 31.5 ? 1.2 : 0), PI / 2);
    for (const q of [-1, 1]) for (let k = 0; k < 5; k++) prop(s, 'jersey_barrier', 14 + k * 3.4, q * 14, 0);
    s.cyl(-14, -0.3, 0, 0.09, 11, 'steel', { sides: 8 }); s.box(-12.4, 8.6, 0, 3, 1.9, 0.04, m === 'olive' ? 'shut_green' : 'town_ochre', seen);
    s.box(4, -0.2, 0, 26, 0.23, 18, 'tarmac');       // (where the vehicles stand)
    bases.push({ x: bx, z: bz, y: 13, yaw: d > 0 ? -PI / 2 : PI / 2 });
  }

  // ---------------------------------------------------------------- what lies between: ruins, walls, wrecks
  const ruin = (x, z, ry, w, d, m = 'town_brick') => {
    const s = on(x, z, ry); s.box(0, -0.8, 0, w, 0.86, d, 'stone_rough');
    const side = (n, f) => { for (let k = 0; k < n; k++) { const h = max(0, 1.6 + sin(k * 1.3 + x) * 1.1 + R(1.1, -1.1)); if (h > 0.35) f(k, min(3.4, h)); } };
    for (const q of [-1, 1]) side(round(w / 1.2), (k, h) => abs(k - w / 2.4) > 1 && s.box(-w / 2 + (k + 0.5) * 1.2, 0.05, q * (d / 2 - 0.2), 1.2, h, 0.4, m)), side(round(d / 1.2) - 1, (k, h) => s.box(q * (w / 2 - 0.2), 0.05, -d / 2 + (k + 0.85) * 1.2, 0.4, h, 1.2, m));
    if (R() < 0.7) prop(s, 'rubble_pile', R(1, -1), R(1, -1), R(3), 0.05);
  };
  for (const [x, z, a, w, d] of [[-112, -72, 0.3, 9.6, 8.4], [118, -58, -0.2, 9.6, 7.2], [-128, 88, 0.1, 10.8, 8.4], [116, 96, 0.4, 8.4, 7.2], [-84, 196, 0.8, 9.6, 7.2], [148, 214, 0.2, 9.6, 8.4], [-306, -6, 0.1, 9.6, 8.4], [318, 78, -0.4, 10.8, 8.4], [-292, 110, 0.5, 8.4, 7.2], [300, -96, 0.2, 9.6, 7.2], [-90, -176, 0.2, 8.4, 7.2], [92, -140, 0.5, 8.4, 7.2]]) ruin(x, z, a, w, d);
  for (const [x, z, l, a] of [[-70, -52, 26, 0.7], [-66, 72, 30, -0.4], [68, -58, 28, -0.6], [70, 84, 24, 0.5], [-150, 60, 40, 0.1], [-300, 60, 36, 0.4], [150, -20, 30, PI / 2], [300, 34, 40, 0.2], [104, 170, 40, 0.7], [-60, 210, 30, 0.9], [-120, -150, 36, 0.3], [-346, -20, 34, 1], [352, 10, 34, 0.9], [176, -70, 34, 0.2], [20, -170, 20, 0.2], [-16, 100, 18, PI / 2], [54, 112, 22, 1.2], [-270, -90, 30, PI / 2], [286, 116, 30, PI / 2 + 0.2], [-60, 116, 24, 0.2]]) wallOf(x, z, l, a);
  for (const [n, x, z, a] of [['heli_wreck', -72, -150, 0.7], ['heli_wreck', 150, 180, 2.1], ['dump_truck', -132, 26, 1.5], ['semi_truck', 126, 14, 1.45], ['car_burnt', -168, 22, 1.4], ['car_burnt', 172, 28, 1.7], ['car_wreck', -290, 24, 1.3], ['car_burnt', 296, 6, 1.1], ['ambulance', 262, 30, 1.2], ['school_bus', -112, 16, 1.62], ['light_plane', -300, 150, 0.4], ['tractor', -140, 140, 0.8], ['hunting_stand', -64, -94, 0], ['hunting_stand', 146, 142, 0], ['hunting_stand', -330, 96, 0], ['log_pile', -76, 124, 0.4], ['log_pile', 100, -26, 1], ['cart', -96, 112, 0.3], ['pickup_truck', 120, -86, 0.4], ['pickup_truck', -202, -146, 0.2], ['boat', 12, -150, 0.4], ['boat', 52, 118, 0.7]]) out(n, x, z, a);
  for (const [x, z] of [[-94, 28], [-94, 12], [94, 28], [94, 12], [-160, 26], [152, 34], [-250, 24], [250, 28], [-60, -30], [62, -34], [-58, 62], [60, 66]]) out('sandbags', x, z);
  // the poles along the main road
  for (const r of roads.slice(0, 2)) for (let k = 8; k < r.line.length; k += 17) { const [x, z] = r.line[k], [a, b] = r.line[min(r.line.length - 1, k + 1)], ry = atan2(a - x, b - z), nx = cos(ry), nz = -sin(ry); if (abs(x) > 60) out('power_pole', x + nx * 6.4, z + nz * 6.4, ry); }
  // the white dashes down the middle of it
  for (const r of roads.slice(0, 2)) for (let k = 2; k + 2 < r.line.length; k += 5) { const [x, z] = r.line[k], [a, b] = r.line[k + 2], L = hypot(a - x, b - z), mx = (x + a) / 2, mz = (z + b) / 2, y0 = y_(x, z), y1 = y_(a, b); if (abs(mx) > 52) new kit.Builder(mx, mz, atan2(a - x, b - z), 0).box(0, (y0 + y1) / 2 + 0.004, 0, 0.14, 0.02, L * 0.75, 'line_white', { collide: false, rx: -atan2(y1 - y0, L) }); }

  // ---------------------------------------------------------------- what grows: spruces on the slopes, broad trees in the valley; stones
  const trees = [], rocks = [], bushes = [];
  const forest = (x, z) => {
    const y = y_(x, z), n = noise[1](x / 60 + 9, z / 60 - 4) * 0.6 + noise[0](x / 140 - 3, z / 140 + 8) * 0.6;
    let k = 0.12 + n * 0.9 + smooth(16, 34, y) * 0.5 + (max(abs(x) - 360, abs(z) - 260, 0) / 110) * 0.6;
    for (const [a, b, r] of [[-120, -110, 34], [130, -150, 30], [-330, -120, 70], [340, -140, 60], [-330, 260, 70], [330, 200, 70], [-60, 300, 40], [150, 300, 30], [-110, 160, 26], [150, -10, 18], [-360, 0, 24], [366, 60, 30], [30, -200, 18]]) k += 0.9 * (1 - smooth(r * 0.6, r * 1.3, hypot(x - a, z - b)));
    return k;
  };
  const cell = new Map(), key = (x, z) => floor(x / 4) * 4096 + floor(z / 4);
  const free = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b, c] of cell.get(key(x + i * 4, z + j * 4)) || []) if (hypot(a - x, b - z) < r + c) return false; return true; };
  const take = (x, z, r) => { const k = key(x, z); if (!cell.has(k)) cell.set(k, []); cell.get(k).push([x, z, r]); };
  const steep = (x, z) => hypot(y_(x + 1.5, z) - y_(x - 1.5, z), y_(x, z + 1.5) - y_(x, z - 1.5)) / 3;
  for (let k = 0; k < 140000 && trees.length / 6 < 5600; k++) {
    const x = R(506, -506), z = R(506, -400), away = max(abs(x) - HX, z - HZ, 0);
    if (forest(x, z) < R(1.05, 0.42) || R() < (away > 40 ? 0.86 : away > 6 ? 0.7 : 0)) continue;
    if (z < -330 && y_(x, z) < LAKE + 1.5) continue;
    if (z < -300 && y_(x, z) > 100) continue;
    if (busy(x, z, 2.4) || steep(x, z) > 1.15 || !free(x, z, 1.25) || kit.laid(x, z, 1.4) || y_(x, z) < 5.4 || dug[at(round(x + HALF), round(z + HALF))] !== 0) continue;
    const high = y_(x, z), kind = R() < smooth(9, 17, high) + 0.22 + (max(abs(x) - 300, 0) / 300) ? 0 : 1, v = kind * 3 + floor(R(3)), sc = R(1.25, 0.72) * (kind ? 0.95 : 1.05);
    trees.push(x, high, z, sc, R(PI * 2), v); take(x, z, 0.5);
    if (away < 6) { const c = makeCyl(x, z, high - 0.5, high + 7 * sc, 0.24 * sc, COL.STATIC | COL.TREE); c.tag = 'bark'; c.part = -1; staticGrid.add(c); }
  }
  for (let k = 0; k < 9000 && rocks.length < 460; k++) {
    const x = R(490, -490), z = R(490, -330), wet = abs(abs(x - riverX(z)) - 19) < 5 && z > -236;
    if (!wet && R() > 0.18 + steep(x, z) * 0.8) continue;
    if ((wet ? far[at(round(x + HALF), round(z + HALF))] < 2 : busy(x, z, 2)) || !free(x, z, 1.6) || kit.laid(x, z, 1.8) || (z < -326 && y_(x, z) < LAKE)) continue;
    const size = wet ? (R() < 0.6 ? 0 : 1) : R() < 0.34 ? 2 + (R() < 0.35) : R() < 0.5 ? 1 : 0, r = BOULDERS[size];
    if (size > 1 && !free(x, z, r + 0.6)) continue;
    const y = min(y_(x, z), y_(x + r * 0.6, z), y_(x - r * 0.6, z), y_(x, z + r * 0.6), y_(x, z - r * 0.6)), p = { type: 'boulder', x, y: y - r * 0.12, z, ry: R(PI * 2), seed: size * 3 + floor(R(3)) };
    props.push(p); take(x, z, r); rocks.push(0);
    const c = makeCyl(x, z, y - 0.3, y + r * 0.86, r * 0.84, COL.STATIC | COL.ROCK); c.tag = p; c.part = -1; staticGrid.add(c);
  }
  for (let k = 0; k < 30000 && bushes.length / 6 < 2600; k++) {
    const x = R(480, -480), z = R(HZ + 20, -320), f = forest(x, z), wet = abs(abs(x - riverX(z)) - 25) < 5;
    if ((!wet && f < R(1.3, 0.1)) || busy(x, z, wet ? -2 : 1) || far[at(round(x + HALF), round(z + HALF))] < 0.8 || steep(x, z) > 1.2 || !free(x, z, 0.7) || kit.laid(x, z, 0.7) || y_(x, z) < RIVER + 0.4 || (z < -326 && y_(x, z) < LAKE)) continue;
    bushes.push(x, y_(x, z), z, R(1.35, 0.6), R(PI * 2), floor(R(3))); take(x, z, 0.4);
  }

  // ---------------------------------------------------------------- what the ground is of. A dot a metre:
  //   a: how much earth, rock, gravel, needles; b: how far from the edge of a road (128 at it, 8 a metre, more: on it), what that is of, mud by the water, stubble
  const A = new Uint8Array(N * N * 4), Bm = new Uint8Array(N * N * 4), u8 = (v) => max(0, min(255, round(v * 255)));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const q = at(i, j), x = i - HALF, z = j - HALF, y = H[q], st = i && j && i < N - 1 && j < N - 1 ? hypot(H[q + 1] - H[q - 1], H[q + N] - H[q - N]) / 2 : 0, n = noise[2](x / 14, z / 14), n1 = noise[1](x / 37, z / 37), d = abs(x - riverX(z));
    let rock = smooth(0.62, 1.05, st + n * 0.14), earth = smooth(0.34, 0.62, st + n * 0.10) * 0.8 + smooth(0.30, 0.62, n * 0.6 + n1 * 0.6) * 0.7, gravel = 0, needles = smooth(0.62, 1.05, forest(x, z) + n * 0.2) * 0.9, mud = 0, stub = 0;
    if (z > -250) mud = 1 - smooth(18, 27 + n * 4, d), gravel = max(gravel, (1 - smooth(13, 21, d)) * 0.8);
    if (z < -326) rock = max(rock, 0.4 + smooth(LAKE + 6, LAKE - 2, y));
    if (dug[q] > 0.08) earth = max(earth, smooth(0.05, 0.5, dug[q])); else if (dug[q] < -0.02) earth = max(earth, 0.8);
    // the trodden ground of each place
    const pad = (x0, z0, hx, hz, o) => 1 - smooth(0, o, hypot(max(0, abs(x - x0) - hx), max(0, abs(z - z0) - hz)) + n * 3);
    gravel = max(gravel, pad(214, 90, 58, 58, 12), pad(84, 276, 42, 72, 10) * 0.9, pad(-424, 60, 30, 46, 10) * 0.7, pad(428, -34, 30, 46, 10) * 0.7, pad(0, -276, 52, 24, 8), pad(236, -187, 20, 18, 8) * 0.8);
    earth = max(earth, pad(-206, -86, 16, 18, 8) * 0.95, pad(-212, 204, 30, 26, 14) * 0.85, pad(-205, -60, 8, 70, 8) * 0.6);
    for (const [a, b, c, e] of [[-292, 234, 26, 24], [-232, 264, 24, 12], [-120, 196, 22, 24], [-300, 178, 20, 18], [-292, 128, 26, 22], [310, 130, 24, 28], [-120, -30, 0, 0]]) stub = max(stub, c ? pad(a, b, c, e, 6) : 0);
    A.set([u8(earth), u8(rock), u8(gravel), u8(needles)], q * 4);
    Bm.set([max(0, min(255, round(128 - far[q] * 16))), kindAt[q] * 100, u8(mud), u8(stub)], q * 4);
  }

  const POINTS = [['A', 'The Dam', 0, -264, 27], ['B', 'The Village', -207, -84, 25], ['C', 'The Bridge', 0, 20, 27], ['D', 'The Works', 214, 92, 27], ['E', 'The Rail Yard', 80, 256, 27], ['F', 'The Farm', -214, 206, 26], ['G', 'The Radio Station', 236, -186, 24]];
  return {
    size: HALF * 2, half: HALF, gridN: N, heights: H, cover: [A, Bm],
    arena: {
      hx: HX, hz: 366, bounds: [-HX, -366, HX, HZ], level: 8, low: 1.5, high: 96, map: 5, ground: 'grass_ground',
      war: { decks: [[-54, 14.4, 54, 25.6, DECK], [riverX(254) - 31, 251.4, riverX(254) + 31, 256.6, 7.4], ...Array.from({ length: 28 }, (_, k) => { const a = -138 + (k * 276) / 28, b = a + 276 / 28, zc = (x) => -330 - 22 * (1 - (x / 138) ** 2); return [a, (zc(a) + zc(b)) / 2 - 3.6, b, (zc(a) + zc(b)) / 2 + 3.6, CREST]; })],
        points: POINTS.map(([n, name, x, z, r]) => ({ n, name, x, z, r, y: n === 'C' ? DECK : y_(x, z) })), bases },
      water: { y: RIVER, lake: LAKE, dam: -330, arch: [138, 22] }, spawns: bases.map((b) => [b]), posts: [], labels: POINTS.map(([, name, x, z]) => [x, z, name]),
    },
    cars: [], sea: null, zones: [], chests: [], ladders: [], roads: roads.map((r) => ({ kind: r.kind, width: r.w, name: '', pts: r.line.flat(), hs: r.hs })),
    parts, props, lights, staticGrid, openings, trees, rocks: [], crags: [], bushes, ocean: false, far: beyond(H),
  };
}

// what lies past the land one can walk on: rings of it, each further out than the last, all the way round. Points: x y z, FAR_ROUND a ring, the first along the land's edge
export const FAR_ROUND = 256, FAR_RINGS = 26;
function beyond(H) {
  const out = new Float32Array(FAR_ROUND * FAR_RINGS * 3), side = FAR_ROUND / 4;
  for (let r = 0; r < FAR_RINGS; r++) for (let k = 0; k < FAR_ROUND; k++) {
    const e = floor(k / side), t = ((k % side) / side) * 2 - 1, u = [[t, -1], [1, t], [-t, 1], [-1, -t]][e], m = HALF * 1.085 ** r * (1 + 0.004 * r), q = (r * FAR_ROUND + k) * 3;
    // (from a square, ring by ring, to a round one)
    const c = smooth(3, FAR_RINGS - 1, r), l = hypot(u[0], u[1]), x = u[0] * m * mix(1, 1.18 / l, c), z = u[1] * m * mix(1, 1.18 / l, c);
    out[q] = x; out[q + 2] = z;
    out[q + 1] = r === 0 ? H[round(z + HALF) * N + round(x + HALF)] : max(wild(x, z, max(0, 1 - r / 5)), z < -330 ? LAKE - 3 : RIVER - 1) - (r > FAR_RINGS - 3 ? 40 * (r - FAR_RINGS + 3) : 0);
  }
  return out;
}

