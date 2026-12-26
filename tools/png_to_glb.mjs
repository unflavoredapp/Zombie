#!/usr/bin/env node
/**
 * PNG asset engine.
 * Turns one PNG into a textured GLB by cutting the subject out,
 * inflating the silhouette, and projecting the image onto the front.
 */
import fs from "node:fs";
import zlib from "node:zlib";

export function decodePng(buffer) {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error("Not a PNG");
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[12] !== 0) throw new Error("Interlaced PNG is not supported");
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    offset += 12 + length;
  }
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error("PNG must be 8-bit RGB or RGBA");
  }
  const inflated = zlib.inflateSync(Buffer.concat(idat));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const rgba = Buffer.alloc(width * height * 4);
  let src = 0;
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = inflated[src++];
    const row = Buffer.from(inflated.subarray(src, src + stride));
    src += stride;
    for (let i = 0; i < stride; i++) {
      const left = i >= bpp ? row[i - bpp] : 0;
      const up = prev[i];
      const upLeft = i >= bpp ? prev[i - bpp] : 0;
      if (filter === 1) row[i] = (row[i] + left) & 255;
      else if (filter === 2) row[i] = (row[i] + up) & 255;
      else if (filter === 3) row[i] = (row[i] + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) row[i] = (row[i] + paeth(left, up, upLeft)) & 255;
      else if (filter !== 0) throw new Error("Bad PNG filter");
    }
    for (let x = 0; x < width; x++) {
      const s = x * bpp;
      const d = (y * width + x) * 4;
      rgba[d] = row[s];
      rgba[d + 1] = row[s + 1];
      rgba[d + 2] = row[s + 2];
      rgba[d + 3] = bpp === 4 ? row[s + 3] : 255;
    }
    prev = row;
  }
  return { width, height, rgba };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4);
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function colorDist(rgba, i, ref) {
  const o = i * 4;
  const dr = rgba[o] - ref[0];
  const dg = rgba[o + 1] - ref[1];
  const db = rgba[o + 2] - ref[2];
  return dr * dr + dg * dg + db * db;
}

function keyAndErode(image) {
  const { width, height, rgba } = image;
  // Studio shots arrive as RGB with a flat backdrop, or as RGBA with a keyed alpha.
  // Flood the backdrop in from the border so a black or white plate is removed
  // without eating dark clothing that is not connected to the edge.
  const corners = [0, width - 1, (height - 1) * width, height * width - 1];
  const ref = [0, 0, 0];
  for (const i of corners) {
    ref[0] += rgba[i * 4];
    ref[1] += rgba[i * 4 + 1];
    ref[2] += rgba[i * 4 + 2];
  }
  ref[0] = Math.round(ref[0] / 4);
  ref[1] = Math.round(ref[1] / 4);
  ref[2] = Math.round(ref[2] / 4);
  const limit = 42 * 42;
  const backdrop = new Uint8Array(width * height);
  const stack = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = y * width + x;
    if (backdrop[i]) return;
    const a = rgba[i * 4 + 3];
    if (a > 20 && colorDist(rgba, i, ref) > limit) return;
    backdrop[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < width; x++) {
    visit(x, 0);
    visit(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    visit(0, y);
    visit(width - 1, y);
  }
  while (stack.length) {
    const i = stack.pop();
    const x = i % width;
    const y = (i - x) / width;
    visit(x - 1, y);
    visit(x + 1, y);
    visit(x, y - 1);
    visit(x, y + 1);
  }
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const a = rgba[o + 3];
    const white = r > 236 && g > 236 && b > 236 && Math.abs(r - g) < 12 && Math.abs(g - b) < 12;
    mask[i] = !backdrop[i] && a > 20 && !white ? 1 : 0;
  }
  const eroded = new Uint8Array(mask);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (!mask[i]) continue;
      if (!mask[i - 1] || !mask[i + 1] || !mask[i - width] || !mask[i + width]) eroded[i] = 0;
    }
  }
  for (let i = 0; i < width * height; i++) rgba[i * 4 + 3] = eroded[i] ? 255 : 0;
  return eroded;
}

function distanceField(mask, width, height) {
  const dist = new Float32Array(width * height);
  const inf = 1e6;
  for (let i = 0; i < dist.length; i++) dist[i] = mask[i] ? inf : 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!mask[i]) continue;
      let best = dist[i];
      if (x > 0) best = Math.min(best, dist[i - 1] + 1);
      if (y > 0) best = Math.min(best, dist[i - width] + 1);
      if (x > 0 && y > 0) best = Math.min(best, dist[i - width - 1] + 1.414);
      if (x + 1 < width && y > 0) best = Math.min(best, dist[i - width + 1] + 1.414);
      dist[i] = best;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (!mask[i]) continue;
      let best = dist[i];
      if (x + 1 < width) best = Math.min(best, dist[i + 1] + 1);
      if (y + 1 < height) best = Math.min(best, dist[i + width] + 1);
      if (x + 1 < width && y + 1 < height) best = Math.min(best, dist[i + width + 1] + 1.414);
      if (x > 0 && y + 1 < height) best = Math.min(best, dist[i + width - 1] + 1.414);
      dist[i] = best;
    }
  }
  return dist;
}

export function buildAsset(pngBuffer, options = {}) {
  const heightM = options.height ?? 1.78;
  const step = Math.max(2, options.step ?? 5);
  const thickness = options.thickness ?? 0.16;
  const image = decodePng(pngBuffer);
  const mask = keyAndErode(image);
  const { width, height, rgba } = image;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX <= minX || maxY <= minY) throw new Error("PNG has no subject to build");
  const dist = distanceField(mask, width, height);
  const cols = Math.ceil((maxX - minX + 1) / step);
  const rows = Math.ceil((maxY - minY + 1) / step);
  const occupied = (cx, cy) => {
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return false;
    const x = Math.min(width - 1, minX + cx * step + Math.floor(step / 2));
    const y = Math.min(height - 1, minY + cy * step + Math.floor(step / 2));
    return mask[y * width + x] === 1;
  };
  const sample = (cx, cy) => {
    const x = Math.min(width - 1, minX + cx * step + Math.floor(step / 2));
    const y = Math.min(height - 1, minY + cy * step + Math.floor(step / 2));
    return dist[y * width + x];
  };
  const spanX = maxX - minX + 1;
  const spanY = maxY - minY + 1;
  const scale = heightM / spanY;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const addVertex = (x, y, z, nx, ny, nz, u, v) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };
  const quad = (a, b, c, d) => indices.push(a, b, c, a, c, d);
  const point = (cx, cy) => {
    const px = minX + cx * step;
    const py = minY + cy * step;
    const x = (px - (minX + maxX) / 2) * scale;
    const y = (maxY - py) * scale;
    const u = px / (width - 1);
    // glTF and Blender both treat v=0 as the top of the image.
    const v = py / (height - 1);
    const depth = Math.min(thickness, sample(Math.min(cols - 1, cx), Math.min(rows - 1, cy)) * scale * 1.15);
    return { x, y, u, v, depth: Math.max(0.012, depth) };
  };

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      if (!occupied(cx, cy)) continue;
      const p00 = point(cx, cy);
      const p10 = point(cx + 1, cy);
      const p11 = point(cx + 1, cy + 1);
      const p01 = point(cx, cy + 1);
      const f0 = addVertex(p00.x, p00.y, p00.depth, 0, 0, 1, p00.u, p00.v);
      const f1 = addVertex(p10.x, p10.y, p10.depth, 0, 0, 1, p10.u, p10.v);
      const f2 = addVertex(p11.x, p11.y, p11.depth, 0, 0, 1, p11.u, p11.v);
      const f3 = addVertex(p01.x, p01.y, p01.depth, 0, 0, 1, p01.u, p01.v);
      quad(f0, f1, f2, f3);
      const b0 = addVertex(p00.x, p00.y, -p00.depth * 0.72, 0, 0, -1, p00.u, p00.v);
      const b1 = addVertex(p10.x, p10.y, -p10.depth * 0.72, 0, 0, -1, p10.u, p10.v);
      const b2 = addVertex(p11.x, p11.y, -p11.depth * 0.72, 0, 0, -1, p11.u, p11.v);
      const b3 = addVertex(p01.x, p01.y, -p01.depth * 0.72, 0, 0, -1, p01.u, p01.v);
      quad(b0, b3, b2, b1);
      const sides = [
        [!occupied(cx, cy - 1), p00, p10, 0, 1, 0],
        [!occupied(cx + 1, cy), p10, p11, 1, 0, 0],
        [!occupied(cx, cy + 1), p11, p01, 0, -1, 0],
        [!occupied(cx - 1, cy), p01, p00, -1, 0, 0],
      ];
      for (const [open, a, b, nx, ny, nz] of sides) {
        if (!open) continue;
        const s0 = addVertex(a.x, a.y, a.depth, nx, ny, nz, a.u, a.v);
        const s1 = addVertex(b.x, b.y, b.depth, nx, ny, nz, b.u, b.v);
        const s2 = addVertex(b.x, b.y, -b.depth * 0.72, nx, ny, nz, b.u, b.v);
        const s3 = addVertex(a.x, a.y, -a.depth * 0.72, nx, ny, nz, a.u, a.v);
        quad(s0, s1, s2, s3);
      }
    }
  }

  const png = encodePng(width, height, rgba);
  const glb = packGlb(positions, normals, uvs, indices, png);
  return {
    glb,
    png,
    triangles: indices.length / 3,
    width: spanX * scale,
    height: heightM,
  };
}

function packGlb(positions, normals, uvs, indices, png) {
  const pos = Buffer.from(new Float32Array(positions).buffer);
  const nor = Buffer.from(new Float32Array(normals).buffer);
  const uv = Buffer.from(new Float32Array(uvs).buffer);
  const idx = Buffer.from(new Uint32Array(indices).buffer);
  const chunks = [pos, nor, uv, idx, png];
  const offsets = [];
  let binLength = 0;
  for (const chunk of chunks) {
    const pad = (4 - (binLength % 4)) % 4;
    binLength += pad;
    offsets.push(binLength);
    binLength += chunk.length;
  }
  const binPad = (4 - (binLength % 4)) % 4;
  const bin = Buffer.alloc(binLength + binPad);
  chunks.forEach((chunk, i) => chunk.copy(bin, offsets[i]));

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  }
  const json = {
    asset: { version: "2.0", generator: "survive-png-asset-engine" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: "PngAsset" }],
    meshes: [{
      primitives: [{
        attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
        indices: 3,
        material: 0,
      }],
    }],
    materials: [{
      name: "PngSkin",
      doubleSided: true,
      alphaMode: "MASK",
      alphaCutoff: 0.4,
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicFactor: 0,
        roughnessFactor: 0.82,
      },
    }],
    textures: [{ source: 0 }],
    images: [{ bufferView: 4, mimeType: "image/png", name: "png" }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: "VEC3", min, max },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count: uvs.length / 2, type: "VEC2" },
      { bufferView: 3, componentType: 5125, count: indices.length, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: offsets[0], byteLength: pos.length, target: 34962 },
      { buffer: 0, byteOffset: offsets[1], byteLength: nor.length, target: 34962 },
      { buffer: 0, byteOffset: offsets[2], byteLength: uv.length, target: 34962 },
      { buffer: 0, byteOffset: offsets[3], byteLength: idx.length, target: 34963 },
      { buffer: 0, byteOffset: offsets[4], byteLength: png.length },
    ],
    buffers: [{ byteLength: bin.length }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json));
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const total = 12 + 8 + jsonBuf.length + 8 + bin.length;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonBuf.copy(out, 20);
  const binHead = 20 + jsonBuf.length;
  out.writeUInt32LE(bin.length, binHead);
  out.writeUInt32LE(0x004e4942, binHead + 4);
  bin.copy(out, binHead + 8);
  return out;
}

const input = process.argv[2];
const output = process.argv[3];
if (input && output) {
  const built = buildAsset(fs.readFileSync(input), {
    step: Number(process.env.PNG_STEP || 5),
    height: Number(process.env.PNG_HEIGHT || 1.78),
  });
  fs.writeFileSync(output, built.glb);
  console.log(JSON.stringify({ output, triangles: built.triangles, bytes: built.glb.length }));
}
