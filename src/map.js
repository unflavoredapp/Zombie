export function createYard() {
  const solids = [];
  const boxes = [];

  function box(x, y, z, sx, sy, sz, color, solid = true) {
    boxes.push({ x, y, z, sx, sy, sz, color });
    if (solid) {
      solids.push({
        minx: x - sx / 2,
        maxx: x + sx / 2,
        minz: z - sz / 2,
        maxz: z + sz / 2,
        miny: y - sy / 2,
        maxy: y + sy / 2,
      });
    }
  }

  box(0, -0.5, 0, 92, 1, 92, [0.36, 0.34, 0.28], false);
  box(0, 0.02, 0, 10, 0.04, 78, [0.28, 0.27, 0.24], false);

  const walls = [
    [0, 2, -44, 92, 4, 2],
    [0, 2, 44, 92, 4, 2],
    [-44, 2, 0, 2, 4, 92],
    [44, 2, 0, 2, 4, 92],
  ];
  for (const wall of walls) box(...wall, [0.42, 0.4, 0.36]);

  box(-22, 3.2, -18, 16, 6.4, 12, [0.45, 0.38, 0.3]);
  box(24, 2.6, -16, 14, 5.2, 10, [0.4, 0.42, 0.38]);
  box(-26, 2.2, 18, 12, 4.4, 14, [0.48, 0.4, 0.32]);
  box(20, 3.4, 20, 18, 6.8, 12, [0.38, 0.4, 0.44]);
  box(0, 5.5, -8, 6, 11, 6, [0.5, 0.52, 0.48]);
  box(0, 11.4, -8, 8, 1.2, 8, [0.35, 0.37, 0.4]);

  const crates = [
    [-8, 0.7, 6], [-6.4, 0.7, 7.2], [10, 0.7, -4], [11.6, 0.7, -2.6],
    [-14, 0.7, -2], [16, 0.7, 8], [4, 0.7, 16], [-4, 0.7, -22],
    [28, 0.7, 4], [-30, 0.7, 6], [8, 0.7, 28], [-10, 0.7, 30],
  ];
  for (const [x, y, z] of crates) box(x, y, z, 1.6, 1.4, 1.6, [0.46, 0.34, 0.2]);

  box(-18, 1.1, 2, 8, 2.2, 2.2, [0.32, 0.36, 0.3]);
  box(14, 1.1, -28, 2.2, 2.2, 9, [0.34, 0.3, 0.26]);

  return {
    solids,
    boxes,
    spawns: {
      ffa: [
        [0, 0, 32], [28, 0, -28], [-28, 0, 28], [28, 0, 28],
        [0, 0, -30], [0, 0, 30], [-30, 0, 0], [30, 0, 0],
        [-14, 0, 4], [14, 0, 10],
      ],
      ally: [[-30, 0, -24], [-30, 0, -16], [-24, 0, -30], [-18, 0, -30], [-30, 0, -8]],
      rival: [[30, 0, 24], [30, 0, 16], [24, 0, 30], [18, 0, 30], [30, 0, 8]],
    },
    points: [
      { id: "A", x: -20, z: -16 },
      { id: "B", x: 0, z: 2 },
      { id: "C", x: 20, z: 18 },
    ],
  };
}

export function blocked(solids, x, z, radius, y = 0) {
  for (const solid of solids) {
    if (y > solid.maxy + 0.2 || y + 1.7 < solid.miny) continue;
    const nx = Math.max(solid.minx, Math.min(x, solid.maxx));
    const nz = Math.max(solid.minz, Math.min(z, solid.maxz));
    const dx = x - nx;
    const dz = z - nz;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

export function moveWithCollision(solids, pos, dx, dz, radius) {
  const nextX = pos.x + dx;
  if (!blocked(solids, nextX, pos.z, radius, pos.y)) pos.x = nextX;
  const nextZ = pos.z + dz;
  if (!blocked(solids, pos.x, nextZ, radius, pos.y)) pos.z = nextZ;
  pos.x = Math.max(-42, Math.min(42, pos.x));
  pos.z = Math.max(-42, Math.min(42, pos.z));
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
