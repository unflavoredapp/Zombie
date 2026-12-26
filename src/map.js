export function createChicago() {
  const solids = [];
  const boxes = [];

  function box(x, y, z, sx, sy, sz, color, solid = true) {
    boxes.push({ x, y, z, sx, sy, sz, color });
    if (!solid) return;
    solids.push({
      minx: x - sx / 2,
      maxx: x + sx / 2,
      minz: z - sz / 2,
      maxz: z + sz / 2,
      miny: y - sy / 2,
      maxy: y + sy / 2,
    });
  }

  box(0, -0.4, 0, 220, 0.8, 220, [0.22, 0.23, 0.24], false);
  box(78, -0.2, 0, 48, 0.4, 220, [0.16, 0.28, 0.38], false);

  for (let i = -3; i <= 3; i++) {
    box(i * 22, 0.03, 0, 8, 0.05, 180, [0.18, 0.18, 0.19], false);
    box(0, 0.03, i * 22, 180, 0.05, 8, [0.18, 0.18, 0.19], false);
  }

  const blocks = [
    [-33, -33, 14, 18, 12, 0.42, 0.28, 0.24],
    [-33, 11, 12, 22, 14, 0.36, 0.3, 0.28],
    [-11, -33, 16, 28, 12, 0.4, 0.34, 0.3],
    [-11, 33, 14, 16, 12, 0.34, 0.32, 0.3],
    [11, -11, 14, 20, 14, 0.38, 0.3, 0.26],
    [33, -33, 12, 24, 14, 0.32, 0.34, 0.38],
    [33, 11, 14, 18, 12, 0.4, 0.32, 0.28],
    [11, 33, 16, 14, 10, 0.36, 0.3, 0.26],
    [-33, 33, 12, 12, 12, 0.44, 0.3, 0.24],
    [33, 33, 12, 26, 12, 0.3, 0.32, 0.36],
    [-55, -11, 12, 20, 12, 0.38, 0.28, 0.24],
    [-55, 22, 14, 16, 12, 0.34, 0.3, 0.28],
    [55, -22, 12, 18, 12, 0.36, 0.32, 0.3],
  ];
  for (const [x, z, sx, sy, sz, r, g, b] of blocks) {
    box(x, sy / 2, z, sx, sy, sz, [r, g, b]);
  }

  box(-8, 2.2, 8, 10, 4.4, 8, [0.18, 0.16, 0.2]);
  box(-8, 4.6, 8, 11, 0.4, 9, [0.55, 0.18, 0.16]);

  const lamps = [[-11, -11], [11, -11], [-11, 11], [11, 11], [-33, -11], [33, 11]];
  for (const [x, z] of lamps) box(x, 2.4, z, 0.25, 4.8, 0.25, [0.15, 0.15, 0.16]);

  return {
    solids,
    boxes,
    studio: { x: -8, z: 8 },
    spawns: {
      player: [0, 0, -8],
      crew: [[-2.5, 0, -6], [2.5, 0, -6], [-3, 0, -10], [3, 0, -10], [0, 0, -5]],
      opps: [[28, 0, -28], [36, 0, 20], [-40, 0, 24], [20, 0, 36], [-28, 0, -40], [40, 0, -8]],
    },
  };
}

export function blocked(solids, x, z, radius) {
  for (const solid of solids) {
    const nx = Math.max(solid.minx, Math.min(x, solid.maxx));
    const nz = Math.max(solid.minz, Math.min(z, solid.maxz));
    const dx = x - nx;
    const dz = z - nz;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

export function moveWithCollision(solids, pos, dx, dz, radius) {
  if (!blocked(solids, pos.x + dx, pos.z, radius)) pos.x += dx;
  if (!blocked(solids, pos.x, pos.z + dz, radius)) pos.z += dz;
  pos.x = Math.max(-100, Math.min(58, pos.x));
  pos.z = Math.max(-100, Math.min(100, pos.z));
}

export function raySolids(solids, origin, dir, maxDist) {
  let best = maxDist;
  for (const solid of solids) {
    const hit = rayAabb(origin, dir, solid);
    if (hit != null && hit < best) best = hit;
  }
  return best;
}

function rayAabb(origin, dir, box) {
  let tmin = 0;
  let tmax = 1e6;
  const axes = [
    [origin.x, dir.x, box.minx, box.maxx],
    [origin.y, dir.y, box.miny, box.maxy],
    [origin.z, dir.z, box.minz, box.maxz],
  ];
  for (const [o, d, min, max] of axes) {
    if (Math.abs(d) < 1e-6) {
      if (o < min || o > max) return null;
      continue;
    }
    let t1 = (min - o) / d;
    let t2 = (max - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}
