// How far any point round a gun is from its surface: a grid over the gun's own triangles, so that fingers (fingers.js) rest on what is drawn. It is
// worked out a little a frame the first time somebody close by has the gun; until then fingers.js goes by its boxes.
import { gunApart } from '../weapons.js';

const H = 0.004, PAD = 0.018, X = 0.056, Y0 = -0.19, Y1 = 0.11, Z1 = 0.09; // m
const fields = new Map();
let last = 0; // (when a bit of one was last worked out: a bit a frame, however many guns are waiting and whoever asks)
const seg = (px, py, pz, ax, ay, az, bx, by, bz) => {
  const ux = bx - ax, uy = by - ay, uz = bz - az, l = ux * ux + uy * uy + uz * uz || 1e-12, t = Math.min(1, Math.max(0, ((px - ax) * ux + (py - ay) * uy + (pz - az) * uz) / l));
  const x = px - ax - ux * t, y = py - ay - uy * t, z = pz - az - uz * t;
  return x * x + y * y + z * z;
};
function* make(f, gs) {
  yield* fill(f, gs);
  yield* inside(f);
}
function* fill(f, gs) {
  const { d, nx, ny, nz, z0 } = f;
  let work = 0;
  for (const [g, ox, oy, oz] of gs) {
    const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, v = new Float64Array(9);
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) {
        const i = ix ? ix.getX(t + k) : t + k;
        v[k * 3] = p.getX(i) + ox;
        v[k * 3 + 1] = p.getY(i) + oy;
        v[k * 3 + 2] = p.getZ(i) + oz;
      }
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = v;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - PAD + X) / H)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx, cx) + PAD + X) / H));
      const j0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - PAD - Y0) / H)), j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by, cy) + PAD - Y0) / H));
      const k0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - PAD - z0) / H)), k1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz, cz) + PAD - z0) / H));
      if (i0 > i1 || j0 > j1 || k0 > k1) continue;
      const ex = bx - ax, ey = by - ay, ez = bz - az, fx = cx - ax, fy = cy - ay, fz = cz - az;
      let nX = ey * fz - ez * fy, nY = ez * fx - ex * fz, nZ = ex * fy - ey * fx;
      const nl = Math.hypot(nX, nY, nZ);
      if (nl < 1e-10) continue;
      nX /= nl;
      nY /= nl;
      nZ /= nl;
      const e2 = ex * ex + ey * ey + ez * ez, f2 = fx * fx + fy * fy + fz * fz, ef = ex * fx + ey * fy + ez * fz, den = e2 * f2 - ef * ef;
      for (let k = k0; k <= k1; k++)
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const x = i * H - X, y = j * H + Y0, z = k * H + z0, qx = x - ax, qy = y - ay, qz = z - az, h = qx * nX + qy * nY + qz * nZ, at = i + nx * (j + ny * k);
            if (Math.abs(h) >= d[at]) continue;
            const qe = qx * ex + qy * ey + qz * ez, qf = qx * fx + qy * fy + qz * fz, u = (f2 * qe - ef * qf) / den, w = (e2 * qf - ef * qe) / den;
            const r = u >= 0 && w >= 0 && u + w <= 1 ? Math.abs(h) : Math.sqrt(Math.min(seg(x, y, z, ax, ay, az, bx, by, bz), seg(x, y, z, bx, by, bz, cx, cy, cz), seg(x, y, z, cx, cy, cz, ax, ay, az)));
            if (r < d[at]) d[at] = r;
          }
      work += (i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1);
      if (work > 25000) {
        work = 0;
        yield;
      }
    }
  }
}
/** What cannot be got at from outside is inside: its distances made less than none. */
function* inside(f) {
  const { d, nx, ny, nz } = f, p = nx, q = nx * ny, n = d.length, WALL = H * 0.52, seen = new Uint8Array(n), stack = new Int32Array(n);
  let top = 0; // (from the sides and from below: ahead, behind and above, the grid ends within the gun)
  const go = (i) => {
    if (!seen[i] && d[i] > WALL) (seen[i] = 1), (stack[top++] = i);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!i || !j || i === nx - 1) go(i + p * j + q * k);
  let work = 0;
  while (top) {
    const o = stack[--top], i = o % nx, j = Math.floor(o / nx) % ny, k = Math.floor(o / q);
    if (i) go(o - 1);
    if (i < nx - 1) go(o + 1);
    if (j) go(o - p);
    if (j < ny - 1) go(o + p);
    if (k) go(o - q);
    if (k < nz - 1) go(o + q);
    if (++work % 60000 === 0) yield;
  }
  yield;
  for (let o = 0; o < n; o++) {
    if (seen[o]) continue;
    // (one right at the surface is out if anything next to it is)
    if (d[o] <= WALL && (seen[o - 1] || seen[o + 1] || seen[o - p] || seen[o + p] || seen[o - q] || seen[o + q])) continue;
    d[o] = -d[o];
  }
}
/** The field of a gun (part: 'mag', or everything but it), or null while it is being worked out. now: all of it at once. */
export function gunField(item, part = 'body', now = false) {
  const key = item * 2 + (part === 'mag' ? 1 : 0);
  let f = fields.get(key);
  if (f === undefined) {
    const a = gunApart(item), at = (p) => [p.geometry, p.pivot.x, p.pivot.y, p.pivot.z];
    const gs = !a ? [] : part === 'mag' ? (a.parts.mag ? [at(a.parts.mag)] : []) : [[a.body, 0, 0, 0], ...Object.keys(a.parts).filter((n) => n !== 'mag').map((n) => at(a.parts[n]))];
    if (!gs.length) f = null;
    else {
      const z0 = -0.5, nx = Math.ceil((2 * X) / H) + 1, ny = Math.ceil((Y1 - Y0) / H) + 1, nz = Math.ceil((Z1 - z0) / H) + 1;
      f = { nx, ny, nz, z0, d: new Float32Array(nx * ny * nz).fill(PAD), done: false };
      f.go = make(f, gs);
    }
    fields.set(key, f);
  }
  if (!f) return null;
  if (!f.done) {
    const t = performance.now();
    if (!now && t - last < 8) return null;
    last = t;
    do f.done = !!f.go.next().done;
    while (now && !f.done);
    if (f.done) f.go = null;
  }
  return f.done ? f : null;
}
/** m from the surface at a point in the gun's space (less than none inside it; never more than PAD either way, and that much where nothing is known). */
export function fieldAt(f, x, y, z) {
  const u = (x + X) / H, v = (y - Y0) / H, w = (z - f.z0) / H, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), { d, nx, ny, nz } = f;
  if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return PAD;
  const a = u - i, b = v - j, c = w - k, o = i + nx * (j + ny * k), p = nx, q = nx * ny;
  const l = (s) => d[s] * (1 - a) + d[s + 1] * a;
  return (l(o) * (1 - b) + l(o + p) * b) * (1 - c) + (l(o + q) * (1 - b) + l(o + p + q) * b) * c;
}
