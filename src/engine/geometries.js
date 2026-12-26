import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from "./core.js";

function geo(positions, normals, uvs, indices) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  if (indices) g.setIndex(indices.length > 65535 ? new BufferAttribute(new Uint32Array(indices), 1) : new BufferAttribute(new Uint16Array(indices), 1));
  return g;
}

export class BoxGeometry extends BufferGeometry {
  constructor(width = 1, height = 1, depth = 1) {
    super();
    const w = width / 2, h = height / 2, d = depth / 2;
    const faces = [
      { n: [0, 0, 1], v: [[-w, -h, d], [w, -h, d], [w, h, d], [-w, h, d]] },
      { n: [0, 0, -1], v: [[w, -h, -d], [-w, -h, -d], [-w, h, -d], [w, h, -d]] },
      { n: [0, 1, 0], v: [[-w, h, d], [w, h, d], [w, h, -d], [-w, h, -d]] },
      { n: [0, -1, 0], v: [[-w, -h, -d], [w, -h, -d], [w, -h, d], [-w, -h, d]] },
      { n: [1, 0, 0], v: [[w, -h, d], [w, -h, -d], [w, h, -d], [w, h, d]] },
      { n: [-1, 0, 0], v: [[-w, -h, -d], [-w, -h, d], [-w, h, d], [-w, h, -d]] },
    ];
    const positions = [], normals = [], uvs = [], indices = [];
    faces.forEach((face, f) => {
      const base = f * 4;
      const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      face.v.forEach((p, i) => {
        positions.push(...p);
        normals.push(...face.n);
        uvs.push(...uv[i]);
      });
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const built = geo(positions, normals, uvs, indices);
    this.attributes = built.attributes;
    this.index = built.index;
  }
}

export class PlaneGeometry extends BufferGeometry {
  constructor(width = 1, height = 1, widthSegments = 1, heightSegments = 1) {
    super();
    const w = width / 2, h = height / 2;
    const sx = Math.max(1, widthSegments | 0);
    const sy = Math.max(1, heightSegments | 0);
    const positions = [], normals = [], uvs = [], indices = [];
    for (let iy = 0; iy <= sy; iy++) {
      const v = iy / sy;
      const y = -h + height * v;
      for (let ix = 0; ix <= sx; ix++) {
        const u = ix / sx;
        positions.push(-w + width * u, y, 0);
        normals.push(0, 0, 1);
        uvs.push(u, v);
      }
    }
    for (let iy = 0; iy < sy; iy++) {
      for (let ix = 0; ix < sx; ix++) {
        const a = iy * (sx + 1) + ix;
        const b = a + 1;
        const c = a + sx + 1;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
    const built = geo(positions, normals, uvs, indices);
    this.attributes = built.attributes;
    this.index = built.index;
  }
}

function lathe(radiusTop, radiusBottom, height, radial, openEnded, yTop, yBottom) {
  const positions = [], normals = [], uvs = [], indices = [];
  const half = height / 2;
  for (let y = 0; y <= 1; y++) {
    const v = y;
    const radius = y === 0 ? radiusBottom : radiusTop;
    const yy = y === 0 ? (yBottom ?? -half) : (yTop ?? half);
    for (let x = 0; x <= radial; x++) {
      const u = x / radial;
      const theta = u * Math.PI * 2;
      const sx = Math.sin(theta);
      const cz = Math.cos(theta);
      positions.push(radius * sx, yy, radius * cz);
      const slope = (radiusBottom - radiusTop) / height;
      const n = newVec(sx, slope, cz);
      normals.push(n[0], n[1], n[2]);
      uvs.push(u, 1 - v);
    }
  }
  const row = radial + 1;
  for (let x = 0; x < radial; x++) {
    const a = x, b = row + x;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  if (!openEnded) {
    if (radiusTop > 0) cap(radiusTop, yTop ?? half, 1, radial, positions, normals, uvs, indices);
    if (radiusBottom > 0) cap(radiusBottom, yBottom ?? -half, -1, radial, positions, normals, uvs, indices);
  }
  return geo(positions, normals, uvs, indices);
}

function newVec(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function cap(radius, y, dir, radial, positions, normals, uvs, indices) {
  const center = positions.length / 3;
  positions.push(0, y, 0);
  normals.push(0, dir, 0);
  uvs.push(0.5, 0.5);
  for (let x = 0; x <= radial; x++) {
    const theta = (x / radial) * Math.PI * 2;
    const sx = Math.sin(theta);
    const cz = Math.cos(theta);
    positions.push(radius * sx, y, radius * cz);
    normals.push(0, dir, 0);
    uvs.push(sx * 0.5 + 0.5, cz * 0.5 + 0.5);
  }
  for (let x = 0; x < radial; x++) {
    const a = center + 1 + x;
    if (dir > 0) indices.push(center, a, a + 1);
    else indices.push(center, a + 1, a);
  }
}

export class CylinderGeometry extends BufferGeometry {
  constructor(radiusTop = 1, radiusBottom = 1, height = 1, radialSegments = 16, heightSegments = 1, openEnded = false) {
    super();
    const built = lathe(radiusTop, radiusBottom, height, Math.max(3, radialSegments), openEnded);
    this.attributes = built.attributes;
    this.index = built.index;
  }
}

export class ConeGeometry extends CylinderGeometry {
  constructor(radius = 1, height = 1, radialSegments = 16) {
    super(0, radius, height, radialSegments, 1, false);
  }
}

export class SphereGeometry extends BufferGeometry {
  constructor(radius = 1, widthSegments = 16, heightSegments = 12) {
    super();
    const positions = [], normals = [], uvs = [], indices = [];
    const ws = Math.max(3, widthSegments);
    const hs = Math.max(2, heightSegments);
    for (let y = 0; y <= hs; y++) {
      const v = y / hs;
      const phi = v * Math.PI;
      for (let x = 0; x <= ws; x++) {
        const u = x / ws;
        const theta = u * Math.PI * 2;
        const nx = -Math.cos(theta) * Math.sin(phi);
        const ny = Math.cos(phi);
        const nz = Math.sin(theta) * Math.sin(phi);
        positions.push(radius * nx, radius * ny, radius * nz);
        normals.push(nx, ny, nz);
        uvs.push(u, 1 - v);
      }
    }
    const row = ws + 1;
    for (let y = 0; y < hs; y++) {
      for (let x = 0; x < ws; x++) {
        const a = y * row + x;
        const b = a + row;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const built = geo(positions, normals, uvs, indices);
    this.attributes = built.attributes;
    this.index = built.index;
  }
}

export class CapsuleGeometry extends BufferGeometry {
  constructor(radius = 1, length = 1, capSegments = 4, radialSegments = 8) {
    super();
    const positions = [], normals = [], uvs = [], indices = [];
    const radial = Math.max(3, radialSegments);
    const caps = Math.max(1, capSegments);
    const rows = [];
    for (let i = 0; i <= caps; i++) {
      const phi = (i / caps) * (Math.PI / 2);
      rows.push({ y: length / 2 + Math.cos(phi) * radius, r: Math.sin(phi) * radius, ny: Math.cos(phi) });
    }
    for (let i = 0; i <= caps; i++) {
      const phi = (i / caps) * (Math.PI / 2);
      rows.push({ y: -length / 2 - Math.sin(phi) * radius, r: Math.cos(phi) * radius, ny: -Math.sin(phi) });
    }
    rows.forEach((row, yi) => {
      for (let x = 0; x <= radial; x++) {
        const u = x / radial;
        const theta = u * Math.PI * 2;
        const sx = Math.sin(theta);
        const cz = Math.cos(theta);
        const nx = sx * (row.r / radius || 0);
        const nz = cz * (row.r / radius || 0);
        const ny = row.ny;
        const len = Math.hypot(nx, ny, nz) || 1;
        positions.push(row.r * sx, row.y, row.r * cz);
        normals.push(nx / len, ny / len, nz / len);
        uvs.push(u, 1 - yi / (rows.length - 1));
      }
    });
    const stride = radial + 1;
    for (let y = 0; y < rows.length - 1; y++) {
      for (let x = 0; x < radial; x++) {
        const a = y * stride + x;
        const b = a + stride;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const built = geo(positions, normals, uvs, indices);
    this.attributes = built.attributes;
    this.index = built.index;
  }
}

export class TorusGeometry extends BufferGeometry {
  constructor(radius = 1, tube = 0.4, radialSegments = 8, tubularSegments = 16, arc = Math.PI * 2) {
    super();
    const positions = [], normals = [], uvs = [], indices = [];
    const rs = Math.max(3, radialSegments);
    const ts = Math.max(3, tubularSegments);
    for (let j = 0; j <= rs; j++) {
      for (let i = 0; i <= ts; i++) {
        const u = (i / ts) * arc;
        const v = (j / rs) * Math.PI * 2;
        const cx = radius * Math.cos(u);
        const cy = radius * Math.sin(u);
        const px = (radius + tube * Math.cos(v)) * Math.cos(u);
        const py = (radius + tube * Math.cos(v)) * Math.sin(u);
        const pz = tube * Math.sin(v);
        positions.push(px, py, pz);
        const n = newVec(px - cx, py - cy, pz);
        normals.push(...n);
        uvs.push(i / ts, j / rs);
      }
    }
    for (let j = 1; j <= rs; j++) {
      for (let i = 1; i <= ts; i++) {
        const a = (ts + 1) * j + i - 1;
        const b = (ts + 1) * (j - 1) + i - 1;
        const c = (ts + 1) * (j - 1) + i;
        const d = (ts + 1) * j + i;
        indices.push(a, b, d, b, c, d);
      }
    }
    const built = geo(positions, normals, uvs, indices);
    this.attributes = built.attributes;
    this.index = built.index;
  }
}

export class Shape {
  constructor() {
    this.points = [];
  }
  moveTo(x, y) {
    this.points.push([x, y]);
    return this;
  }
  lineTo(x, y) {
    this.points.push([x, y]);
    return this;
  }
  closePath() {
    return this;
  }
}

function earcut(points) {
  const verts = points.map((p, i) => ({ x: p[0], y: p[1], i }));
  const idx = [];
  let guard = 0;
  while (verts.length > 3 && guard++ < 1000) {
    let clipped = false;
    for (let i = 0; i < verts.length; i++) {
      const a = verts[(i + verts.length - 1) % verts.length];
      const b = verts[i];
      const c = verts[(i + 1) % verts.length];
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (cross <= 0) continue;
      let inside = false;
      for (const p of verts) {
        if (p === a || p === b || p === c) continue;
        if (pointInTri(p, a, b, c)) { inside = true; break; }
      }
      if (inside) continue;
      idx.push(a.i, b.i, c.i);
      verts.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (verts.length === 3) idx.push(verts[0].i, verts[1].i, verts[2].i);
  return idx;
}

function pointInTri(p, a, b, c) {
  const s = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
  const t = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  if ((s < 0) !== (t < 0) && s !== 0 && t !== 0) return false;
  const d = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
  return d === 0 || (d < 0) === (s + t <= 0);
}

export class ExtrudeGeometry extends BufferGeometry {
  constructor(shape, options = {}) {
    super();
    const depth = options.depth ?? 1;
    const pts = shape.points.slice();
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    const tris = earcut(pts);
    const positions = [], normals = [], uvs = [], indices = [];
    const push = (x, y, z, nx, ny, nz) => {
      positions.push(x, y, z);
      normals.push(nx, ny, nz);
      uvs.push(x, y);
      return positions.length / 3 - 1;
    };
    const front = pts.map((p) => push(p[0], p[1], depth, 0, 0, 1));
    const back = pts.map((p) => push(p[0], p[1], 0, 0, 0, -1));
    for (let i = 0; i < tris.length; i += 3) {
      indices.push(front[tris[i]], front[tris[i + 1]], front[tris[i + 2]]);
      indices.push(back[tris[i + 2]], back[tris[i + 1]], back[tris[i]]);
    }
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = dy / len, ny = -dx / len;
      const i0 = push(a[0], a[1], 0, nx, ny, 0);
      const i1 = push(b[0], b[1], 0, nx, ny, 0);
      const i2 = push(b[0], b[1], depth, nx, ny, 0);
      const i3 = push(a[0], a[1], depth, nx, ny, 0);
      indices.push(i0, i1, i2, i0, i2, i3);
    }
    const built = geo(positions, normals, uvs, indices);
    this.attributes = built.attributes;
    this.index = built.index;
  }
}
