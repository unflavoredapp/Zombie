const COMP = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function readAccessor(json, bin, index) {
  const acc = json.accessors[index];
  const view = json.bufferViews[acc.bufferView];
  const Type = COMP[acc.componentType];
  const comps = SIZE[acc.type];
  const stride = view.byteStride || comps * Type.BYTES_PER_ELEMENT;
  const base = (view.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Float32Array(acc.count * comps);
  if (stride === comps * Type.BYTES_PER_ELEMENT) {
    const src = new Type(bin, base, acc.count * comps);
    out.set(src);
    return out;
  }
  const bytes = new DataView(bin);
  for (let i = 0; i < acc.count; i++) {
    for (let c = 0; c < comps; c++) {
      const at = base + i * stride + c * Type.BYTES_PER_ELEMENT;
      if (acc.componentType === 5126) out[i * comps + c] = bytes.getFloat32(at, true);
      else if (acc.componentType === 5123) out[i * comps + c] = bytes.getUint16(at, true);
      else if (acc.componentType === 5125) out[i * comps + c] = bytes.getUint32(at, true);
      else if (acc.componentType === 5121) out[i * comps + c] = bytes.getUint8(at);
      else out[i * comps + c] = bytes.getInt16(at, true);
    }
  }
  return out;
}

function ident() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

function mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function nodeMatrix(node) {
  const t = node.translation || [0, 0, 0];
  const s = node.scale || [1, 1, 1];
  const q = node.rotation || [0, 0, 0, 1];
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;
  const m = ident();
  m[0] = (1 - 2 * (yy + zz)) * s[0];
  m[1] = (2 * (xy + wz)) * s[0];
  m[2] = (2 * (xz - wy)) * s[0];
  m[4] = (2 * (xy - wz)) * s[1];
  m[5] = (1 - 2 * (xx + zz)) * s[1];
  m[6] = (2 * (yz + wx)) * s[1];
  m[8] = (2 * (xz + wy)) * s[2];
  m[9] = (2 * (yz - wx)) * s[2];
  m[10] = (1 - 2 * (xx + yy)) * s[2];
  m[12] = t[0];
  m[13] = t[1];
  m[14] = t[2];
  return m;
}

function transformPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function transformNormal(m, x, y, z) {
  const nx = m[0] * x + m[4] * y + m[8] * z;
  const ny = m[1] * x + m[5] * y + m[9] * z;
  const nz = m[2] * x + m[6] * y + m[10] * z;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

async function loadImage(json, bin, image) {
  const view = json.bufferViews[image.bufferView];
  const bytes = new Uint8Array(bin, view.byteOffset || 0, view.byteLength);
  const blob = new Blob([bytes], { type: image.mimeType || "image/png" });
  return createImageBitmap(blob);
}

export async function loadGlb(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Model missing: " + url);
  const buffer = await res.arrayBuffer();
  const view = new DataView(buffer);
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset < buffer.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, start, length)));
    if (type === 0x004e4942) bin = buffer.slice(start, start + length);
    offset = start + length;
  }
  const images = await Promise.all((json.images || []).map((image) => loadImage(json, bin, image)));
  const parts = [];
  const roots = json.scenes?.[json.scene || 0]?.nodes || json.nodes.map((_, i) => i);

  function visit(index, parent) {
    const node = json.nodes[index];
    const world = mul(parent, nodeMatrix(node));
    if (node.mesh != null) {
      for (const prim of json.meshes[node.mesh].primitives) {
        const pos = readAccessor(json, bin, prim.attributes.POSITION);
        const nrm = prim.attributes.NORMAL != null ? readAccessor(json, bin, prim.attributes.NORMAL) : null;
        const uv = prim.attributes.TEXCOORD_0 != null ? readAccessor(json, bin, prim.attributes.TEXCOORD_0) : null;
        const idx = prim.indices != null ? readAccessor(json, bin, prim.indices) : null;
        const count = idx ? idx.length : pos.length / 3;
        const packed = new Float32Array(count * 8);
        for (let i = 0; i < count; i++) {
          const vi = idx ? idx[i] : i;
          const p = transformPoint(world, pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]);
          const n = nrm ? transformNormal(world, nrm[vi * 3], nrm[vi * 3 + 1], nrm[vi * 3 + 2]) : [0, 1, 0];
          packed.set([p[0], p[1], p[2], n[0], n[1], n[2], uv ? uv[vi * 2] : 0, uv ? uv[vi * 2 + 1] : 0], i * 8);
        }
        const mat = json.materials?.[prim.material] || {};
        const pbr = mat.pbrMetallicRoughness || {};
        const texIndex = pbr.baseColorTexture ? json.textures[pbr.baseColorTexture.index].source : -1;
        parts.push({
          data: packed,
          count,
          color: pbr.baseColorFactor ? pbr.baseColorFactor.slice(0, 3) : [1, 1, 1],
          image: texIndex >= 0 ? images[texIndex] : null,
          cutout: mat.alphaMode === "MASK" || mat.alphaMode === "BLEND" || mat.name === "Needles",
        });
      }
    }
    for (const child of node.children || []) visit(child, world);
  }

  for (const root of roots) visit(root, ident());
  return parts;
}

export async function loadModels() {
  const names = ["pine", "pine_b", "rifle", "walker", "corpse", "cabin", "sedan", "crate", "rock_a"];
  const loaded = {};
  await Promise.all(names.map(async (name) => {
    loaded[name] = await loadGlb("./models/" + name + ".glb");
  }));
  return loaded;
}
