// The roads of Port Alder (shared/patrol/city.js) as a car drives them: lanes, and across each junction the links from one lane to the next. Every
// lane and link is a line with a length along it; whoever is on one is so many metres along it and so many to the side. Both ends work it
// out from the lists below (server/patrol drives on it, client/patrol draws it).
// North is -z. One drives on the right. A name, a limit in miles an hour.
export const LANE = 3.6, PARK = 2.6, WALK = 3.4; // m: a lane, the strip along the kerb, the pavement
export const HALF_ROAD = LANE + PARK;
export const DECK = 7.2; // m the highway stands over the ground
const MPH = 0.44704;
const CUT = 11.5; // m from the middle of a junction that its lanes end

// junctions: x, z, and y over the ground
const X = { harbor: -250, linden: -140, main: -40, foundry: 70, quarry: 180 };
const Z = { alder: -110, birch: -20, cannery: 70, dover: 170 };
export const NODES = {};
for (const [a, x] of Object.entries(X)) for (const [s, z] of Object.entries(Z)) NODES[`${a}/${s}`] = { x, z, y: 0 };
Object.assign(NODES, {
  south19: { x: -40, z: -176, y: 0 }, north19: { x: -40, z: -254, y: 0 },
  // where the city is left, and come into
  'out north': { x: -40, z: -505, y: 0, out: 1 }, 'out west': { x: -505, z: 170, y: 0, out: 1 }, 'out east': { x: 505, z: 170, y: 0, out: 1 }, 'out south': { x: 70, z: 505, y: 0, out: 1 },
  // the highway: each way has its own
  eb0: { x: -505, z: -208, y: DECK, out: 1 }, eb1: { x: -215, z: -208, y: DECK, hw: 1 }, eb2: { x: 135, z: -208, y: DECK, hw: 1 }, eb3: { x: 505, z: -208, y: DECK, out: 1 },
  wb0: { x: 505, z: -222, y: DECK, out: 1 }, wb1: { x: 135, z: -222, y: DECK, hw: 1 }, wb2: { x: -215, z: -222, y: DECK, hw: 1 }, wb3: { x: -505, z: -222, y: DECK, out: 1 },
});
// streets, both ways: name, the junctions along it, limit, and what it bends round between two of them
const two = (name, limit, via, bends = {}) => via.slice(1).map((b, i) => ({ name, limit, a: via[i], b, bend: bends[i] }));
const ave = (k) => ['alder', 'birch', 'cannery', 'dover'].map((s) => `${k}/${s}`);
const st = (k) => ['harbor', 'linden', 'main', 'foundry', 'quarry'].map((a) => `${a}/${k}`);
export const STREETS = [
  ...two('Harbor Ave', 35, ave('harbor')), ...two('Linden Ave', 30, ave('linden')),
  ...two('Main St', 35, ['out north', 'north19', 'south19', ...ave('main')]),
  ...two('Foundry Ave', 30, [...ave('foundry'), 'out south']), ...two('Quarry Rd', 35, ave('quarry')),
  ...two('Alder St', 30, st('alder')), ...two('Birch St', 30, st('birch')), ...two('Cannery St', 35, st('cannery')), ...two('Dover St', 35, ['out west', ...st('dover'), 'out east']),
  ...two('Orchard Ln', 25, ['quarry/birch', 'quarry/cannery'], { 0: [[215, -20], [262, -26], [306, -8], [322, 26], [306, 58], [262, 76], [215, 70]] }),
  ...two('Mill Ln', 25, ['harbor/alder', 'harbor/cannery'], { 0: [[-285, -110], [-326, -100], [-350, -66], [-352, -20], [-346, 30], [-322, 60], [-285, 70]] }),
];
// ...and one way: the highway and its ramps
export const HIGHWAY = 'Route 19';
const ONEWAY = [
  { name: HIGHWAY, dir: 'East', limit: 65, a: 'eb0', b: 'eb1', n: 2 }, { name: HIGHWAY, dir: 'East', limit: 65, a: 'eb1', b: 'eb2', n: 2 }, { name: HIGHWAY, dir: 'East', limit: 65, a: 'eb2', b: 'eb3', n: 2 },
  { name: HIGHWAY, dir: 'West', limit: 65, a: 'wb0', b: 'wb1', n: 2 }, { name: HIGHWAY, dir: 'West', limit: 65, a: 'wb1', b: 'wb2', n: 2 }, { name: HIGHWAY, dir: 'West', limit: 65, a: 'wb2', b: 'wb3', n: 2 },
  { name: 'Exit 4', limit: 40, a: 'eb1', b: 'south19', n: 1, ramp: 1, bend: [[-180, -201], [-140, -190], [-95, -178], [-70, -176]] },
  { name: 'Route 19 East', limit: 45, a: 'south19', b: 'eb2', n: 1, ramp: 1, bend: [[-10, -176], [15, -178], [60, -190], [100, -201]] },
  { name: 'Exit 4', limit: 40, a: 'wb1', b: 'north19', n: 1, ramp: 1, bend: [[100, -229], [60, -240], [15, -252], [-10, -254]] },
  { name: 'Route 19 West', limit: 45, a: 'north19', b: 'wb2', n: 1, ramp: 1, bend: [[-70, -254], [-95, -252], [-140, -240], [-180, -229]] },
];

// a line through points: { p: [x, y, z, ...] every metre or so, at: metres to each, len }
function line(pts) {
  const p = [], at = [];
  let d = 0;
  pts.forEach(([x, y, z], i) => {
    if (i) d += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][2]);
    p.push(x, y, z);
    at.push(d);
  });
  return { p: Float32Array.from(p), at: Float32Array.from(at), len: d };
}
// a smooth line (Catmull-Rom) through corners, y easing from one end's to the other's
function smooth(c, y0, y1, step = 4) {
  const out = [];
  const total = c.reduce((n, q, i) => n + (i ? Math.hypot(q[0] - c[i - 1][0], q[1] - c[i - 1][1]) : 0), 0);
  let gone = 0;
  for (let i = 0; i + 1 < c.length; i++) {
    const a = c[i - 1] || c[i], b = c[i], e = c[i + 1], f = c[i + 2] || e, L = Math.hypot(e[0] - b[0], e[1] - b[1]), n = c.length === 2 ? Math.ceil(L / 40) : Math.max(1, Math.ceil(L / step));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const q = [0, 1].map((j) => 0.5 * (2 * b[j] + (e[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * e[j] - f[j]) * t2 + (3 * b[j] - a[j] - 3 * e[j] + f[j]) * t3));
      const u = Math.max(0, Math.min(1, ((gone + L * t) / total - 0.12) / 0.74));
      out.push([q[0], y0 + (y1 - y0) * u * u * (3 - 2 * u), q[1]]);
    }
    gone += L;
  }
  return out;
}
// the same line, o metres to the right of it
function beside(pts, o) {
  return pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    return [q[0] - ((b[2] - a[2]) / l) * o, q[1], q[2] + ((b[0] - a[0]) / l) * o];
  });
}
// so much cut from either end
function trim(pts, c0, c1) {
  const l = line(pts), out = [], q = {};
  for (const s of [c0, ...[...l.at].filter((d) => d > c0 + 0.5 && d < l.len - c1 - 0.5), l.len - c1]) {
    along(l, s, q);
    out.push([q.x, q.y, q.z]);
  }
  return out;
}
// where s metres along a line is, and which way it goes there: x, y, z, dx, dz
export function along(l, s, out = {}) {
  const { p, at } = l, n = at.length;
  let i = 1;
  if (n > 8) {
    let a = 1, b = n - 1;
    while (a < b) {
      const m = (a + b) >> 1;
      if (at[m] < s) a = m + 1;
      else b = m;
    }
    i = a;
  } else while (i < n - 1 && at[i] < s) i++;
  const k = i * 3, L = at[i] - at[i - 1] || 1, t = (s - at[i - 1]) / L;
  out.dx = (p[k] - p[k - 3]) / L;
  out.dz = (p[k + 2] - p[k - 1]) / L;
  out.slope = (p[k + 1] - p[k - 2]) / L;
  out.x = p[k - 3] + out.dx * L * t;
  out.y = p[k - 2] + (p[k + 1] - p[k - 2]) * Math.max(0, Math.min(1, t));
  out.z = p[k - 1] + out.dz * L * t;
  return out;
}

export function buildRoads() {
  const lanes = [], roads = [], nodes = {};
  for (const [id, n] of Object.entries(NODES)) nodes[id] = { id, ...n, in: [], out: [], edge: n.out };
  const lane = (o) => {
    const l = { id: lanes.length, next: [], prev: [], ...o, ...line(o.pts), v: o.limit * MPH };
    delete l.pts;
    lanes.push(l);
    if (!l.link) {
      nodes[l.to].in.push(l.id);
      nodes[l.from].out.push(l.id);
    }
    return l;
  };
  const cutOf = (n) => (n.edge ? 0 : n.hw ? 6 : CUT);
  STREETS.forEach((s, ri) => {
    const a = nodes[s.a], b = nodes[s.b], mid = smooth([[a.x, a.z], ...(s.bend || []), [b.x, b.z]], 0, 0);
    const road = { ...s, id: ri, mid: line(mid), half: HALF_ROAD, lanes: [] };
    const there = trim(mid, cutOf(a), cutOf(b));
    road.lanes.push(lane({ road: ri, name: s.name, limit: s.limit, from: s.a, to: s.b, pts: beside(there, LANE / 2), k: 0, n: 1 }).id);
    road.lanes.push(lane({ road: ri, name: s.name, limit: s.limit, from: s.b, to: s.a, pts: beside([...there].reverse(), LANE / 2), k: 0, n: 1 }).id);
    roads.push(road);
  });
  ONEWAY.forEach((s) => {
    const a = nodes[s.a], b = nodes[s.b], ri = roads.length;
    const mid = smooth([[a.x, a.z], ...(s.bend || []), [b.x, b.z]], a.y, b.y);
    const road = { ...s, id: ri, mid: line(mid), half: s.ramp ? LANE / 2 + PARK : LANE + PARK, lanes: [], oneway: 1 };
    // (a ramp leaves the highway from its right hand lane)
    const cut = trim(mid, a.hw && s.ramp ? 14 : cutOf(a), b.hw && s.ramp ? 14 : cutOf(b));
    for (let k = 0; k < s.n; k++) road.lanes.push(lane({ road: ri, name: s.name, limit: s.limit, from: s.a, to: s.b, pts: s.n === 2 ? beside(cut, k ? -LANE / 2 : LANE / 2) : cut, k, n: s.n, hw: !s.ramp, ramp: s.ramp }).id);
    roads.push(road);
  });
  // across the junctions
  const e = {}, f = {};
  for (const n of Object.values(nodes)) {
    for (const i of n.in) for (const o of n.out) {
      const A = lanes[i], B = lanes[o];
      if (A.road === B.road && !A.hw) continue; // (no turning about)
      if (n.hw && A.hw && B.hw && B.k > A.k) continue;
      if (n.hw && A.hw && B.ramp && A.k) continue;
      if (n.hw && A.ramp && B.hw && B.k) continue;
      along(A, A.len, e);
      along(B, 0, f);
      const cross = e.dx * f.dz - e.dz * f.dx, dot = e.dx * f.dx + e.dz * f.dz, turn = n.hw || dot > 0.8 ? 's' : cross > 0 ? 'r' : 'l';
      // the corner: where the two lines meet
      let cx = (e.x + f.x) / 2, cz = (e.z + f.z) / 2;
      if (turn !== 's' && Math.abs(cross) > 0.2) {
        const t = ((f.x - e.x) * f.dz - (f.z - e.z) * f.dx) / cross;
        (cx = e.x + e.dx * t), (cz = e.z + e.dz * t);
      }
      const pts = [];
      const N = turn === 's' ? 4 : 10;
      for (let k = 0; k <= N; k++) {
        const t = k / N, u = 1 - t;
        pts.push([u * u * e.x + 2 * u * t * cx + t * t * f.x, e.y + (f.y - e.y) * t, u * u * e.z + 2 * u * t * cz + t * t * f.z]);
      }
      const l = lane({ link: 1, turn, node: n.id, name: B.name, limit: turn === 's' ? A.limit : turn === 'r' ? 13 : 16, from: n.id, to: n.id, pts, road: B.road, hw: A.hw && B.hw });
      l.next = [B.id];
      l.prev = [A.id];
      A.next.push(l.id);
      B.prev.push(l.id);
    }
    // the lights: one way in after another has the green (so nobody ever turns across anybody)
    if (!n.hw && !n.edge) {
      n.lights = [...n.in].sort((a, b) => {
        const A = along(lanes[a], lanes[a].len, e), aa = Math.atan2(A.dx, A.dz), B = along(lanes[b], lanes[b].len, f);
        return aa - Math.atan2(B.dx, B.dz);
      });
      n.offset = (Math.abs(n.x * 13 + n.z * 7) % 40) | 0;
    }
  }
  return { lanes, roads, nodes };
}
export const LIGHT = { GREEN: 7, AMBER: 2.4, RED: 1.1 };
// what the light at the end of a lane shows at time t: 0 green, 1 amber, 2 red
export function lightOf(net, l, t) {
  const n = net.nodes[l.to];
  if (!n?.lights) return 0;
  const one = LIGHT.GREEN + LIGHT.AMBER + LIGHT.RED, at = (t + n.offset) % (one * n.lights.length), k = Math.floor(at / one), u = at - k * one;
  return n.lights[k] !== l.id ? 2 : u < LIGHT.GREEN ? 0 : u < LIGHT.GREEN + LIGHT.AMBER ? 1 : 2;
}
// the nearest spot of a lane (no link) to (x, z): { lane, s, d }
export function nearestLane(net, x, z, ok = null) {
  let best = null, bd = 1e9;
  const q = {};
  for (const l of net.lanes) {
    if (l.link || (ok && !ok(l))) continue;
    const { p, at } = l;
    for (let i = 1; i < at.length; i++) {
      const ax = p[i * 3 - 3], az = p[i * 3 - 1], bx = p[i * 3], bz = p[i * 3 + 2], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)), d = Math.hypot(ax + ex * t - x, az + ez * t - z);
      if (d < bd) (bd = d), (best = { lane: l.id, s: at[i - 1] + (at[i] - at[i - 1]) * t, d });
    }
  }
  void q;
  return best;
}
// "Main St at Birch St", or "Main St between Birch St and Cannery St" cut short
export function placeName(net, x, z) {
  const near = nearestLane(net, x, z);
  if (!near) return 'Port Alder';
  const l = net.lanes[near.lane];
  if (l.hw) return `${HIGHWAY} ${net.roads[l.road].dir}bound`;
  let cross = '', bd = 1e9;
  for (const id of [l.from, l.to]) {
    const n = net.nodes[id], d = Math.hypot(n.x - x, n.z - z);
    if (d > bd) continue;
    const o = [...n.in, ...n.out].map((k) => net.lanes[k].name).find((m) => m !== l.name);
    if (o) (bd = d), (cross = o);
  }
  return cross ? `${l.name} ${bd < 32 ? 'at' : 'near'} ${cross}` : l.name;
}
