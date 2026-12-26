function box(list, solids, x, y, z, sx, sy, sz, color, solid = true) {
  list.push({ x, y, z, sx, sy, sz, color });
  if (!solid) return;
  solids.push({
    minx: x - sx / 2,
    maxx: x + sx / 2,
    minz: z - sz / 2,
    maxz: z + sz / 2,
  });
}

function shell(boxes, solids, ground, wall) {
  box(boxes, solids, 0, -0.4, 0, 180, 0.8, 180, ground, false);
  box(boxes, solids, 0, 3, -78, 156, 6, 1.2, wall);
  box(boxes, solids, 0, 3, 78, 156, 6, 1.2, wall);
  box(boxes, solids, -78, 3, 0, 1.2, 6, 156, wall);
  box(boxes, solids, 78, 3, 0, 1.2, 6, 156, wall);
}

function block(boxes, solids, x, z, sx, sy, sz, color) {
  box(boxes, solids, x, sy / 2, z, sx, sy, sz, color);
}

export const MAPS = [
  {
    id: "ward",
    name: "Mercy Ward",
    blurb: "Cross the hospital yard, hold the courtyard, and reach the ambulance.",
    fog: [0.45, 0.5, 0.52],
  },
  {
    id: "rail",
    name: "Rail Cut",
    blurb: "Restart the yard generator, clear the platform, and board the train.",
    fog: [0.38, 0.4, 0.42],
  },
  {
    id: "dock",
    name: "Flood Dock",
    blurb: "Recover three supply caches on the flooded streets and reach the boat.",
    fog: [0.34, 0.42, 0.46],
  },
];

export function createMap(id) {
  const boxes = [];
  const solids = [];
  if (id === "rail") return railMap(boxes, solids);
  if (id === "dock") return dockMap(boxes, solids);
  return wardMap(boxes, solids);
}

function wardMap(boxes, solids) {
  shell(boxes, solids, [0.28, 0.3, 0.28], [0.55, 0.56, 0.54]);
  block(boxes, solids, -28, -18, 22, 10, 16, [0.72, 0.74, 0.73]);
  block(boxes, solids, 8, -30, 28, 12, 14, [0.68, 0.7, 0.7]);
  block(boxes, solids, 34, -8, 16, 9, 20, [0.64, 0.66, 0.67]);
  block(boxes, solids, -8, 16, 18, 8, 12, [0.7, 0.68, 0.64]);
  block(boxes, solids, 22, 28, 20, 7, 14, [0.6, 0.62, 0.6]);
  block(boxes, solids, -40, 24, 14, 6, 18, [0.58, 0.5, 0.46]);
  for (const [x, z] of [[-6, -6], [6, 4], [-16, 8], [14, 12], [0, 22]]) {
    block(boxes, solids, x, z, 2.2, 1.3, 1.4, [0.35, 0.28, 0.2]);
  }
  box(boxes, solids, -48, 0.05, -48, 16, 0.1, 16, [0.2, 0.35, 0.28], false);
  return {
    id: "ward",
    name: "Mercy Ward",
    fog: [0.45, 0.5, 0.52],
    boxes,
    solids,
    spawn: [-48, -48],
    bots: [[-45, -50], [-51, -46], [-46, -44]],
    extract: { x: 46, z: 48, label: "Ambulance" },
    objectives: [
      { id: "pharmacy", kind: "reach", label: "Reach the pharmacy", x: -8, z: 4, radius: 6 },
      { id: "hold", kind: "hold", label: "Hold the courtyard", x: 0, z: -2, radius: 10, seconds: 18 },
      { id: "extract", kind: "reach", label: "Reach the ambulance", x: 46, z: 48, radius: 6 },
    ],
  };
}

function railMap(boxes, solids) {
  shell(boxes, solids, [0.24, 0.23, 0.22], [0.4, 0.38, 0.34]);
  block(boxes, solids, -20, -24, 30, 8, 12, [0.42, 0.36, 0.3]);
  block(boxes, solids, 24, -16, 18, 10, 22, [0.36, 0.34, 0.32]);
  block(boxes, solids, -36, 10, 12, 7, 26, [0.4, 0.32, 0.26]);
  block(boxes, solids, 6, 8, 10, 5, 10, [0.3, 0.3, 0.32]);
  block(boxes, solids, 30, 30, 24, 6, 10, [0.45, 0.28, 0.22]);
  for (let i = -4; i <= 4; i++) box(boxes, solids, i * 8, 0.08, 40, 6, 0.16, 1.2, [0.2, 0.2, 0.22], false);
  box(boxes, solids, 0, 1.6, 52, 36, 3.2, 4, [0.25, 0.27, 0.3]);
  return {
    id: "rail",
    name: "Rail Cut",
    fog: [0.38, 0.4, 0.42],
    boxes,
    solids,
    spawn: [-50, 46],
    bots: [[-47, 48], [-53, 44], [-48, 42]],
    extract: { x: 0, z: 46, label: "Train" },
    objectives: [
      { id: "power", kind: "reach", label: "Restart the generator", x: 6, z: 18, radius: 5 },
      { id: "clear", kind: "hold", label: "Hold the platform", x: 0, z: 36, radius: 8, seconds: 16 },
      { id: "extract", kind: "reach", label: "Board the train", x: 0, z: 46, radius: 6 },
    ],
  };
}

function dockMap(boxes, solids) {
  shell(boxes, solids, [0.26, 0.28, 0.27], [0.42, 0.4, 0.36]);
  box(boxes, solids, 52, -0.15, 0, 40, 0.3, 150, [0.18, 0.32, 0.4], false);
  block(boxes, solids, -24, -30, 16, 8, 14, [0.5, 0.42, 0.34]);
  block(boxes, solids, -8, -8, 12, 6, 12, [0.46, 0.4, 0.34]);
  block(boxes, solids, -30, 18, 18, 7, 12, [0.44, 0.38, 0.32]);
  block(boxes, solids, 10, 24, 14, 5, 16, [0.4, 0.36, 0.32]);
  block(boxes, solids, -16, 42, 20, 6, 10, [0.48, 0.4, 0.3]);
  box(boxes, solids, 40, 0.4, 46, 8, 0.8, 14, [0.3, 0.22, 0.16], false);
  return {
    id: "dock",
    name: "Flood Dock",
    fog: [0.34, 0.42, 0.46],
    boxes,
    solids,
    spawn: [-52, -52],
    bots: [[-49, -54], [-55, -50], [-50, -47]],
    extract: { x: 40, z: 46, label: "Boat" },
    objectives: [
      { id: "cache1", kind: "reach", label: "Take the street cache", x: -8, z: 2, radius: 5 },
      { id: "cache2", kind: "reach", label: "Take the warehouse cache", x: -18, z: 18, radius: 5 },
      { id: "cache3", kind: "reach", label: "Take the pier cache", x: 10, z: 12, radius: 5 },
      { id: "extract", kind: "reach", label: "Reach the boat", x: 40, z: 46, radius: 6 },
    ],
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
  pos.x = Math.max(-74, Math.min(74, pos.x));
  pos.z = Math.max(-74, Math.min(74, pos.z));
}

export function raySolids(solids, origin, dir, maxDist) {
  let best = maxDist;
  for (const solid of solids) {
    const hit = rayAabb(origin, dir, solid);
    if (hit != null && hit < best) best = hit;
  }
  return best;
}

function rayAabb(origin, dir, solid) {
  let tmin = 0;
  let tmax = 1e6;
  const axes = [
    [origin.x, dir.x, solid.minx, solid.maxx],
    [origin.z, dir.z, solid.minz, solid.maxz],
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
  if (origin.y < 0 || origin.y > 12) return null;
  return tmin;
}
