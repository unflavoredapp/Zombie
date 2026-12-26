import { BufferAttribute, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Texture } from "./core.js";
import { Quaternion } from "./math.js";

const COMP = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export class GLTFLoader {
  async loadAsync(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Model missing: ${url}`);
    const buffer = await res.arrayBuffer();
    return parseGlb(buffer);
  }
}

export async function parseGlb(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("Not a GLB file");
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
  if (!json || !bin) throw new Error("GLB is missing a chunk");
  const images = await Promise.all((json.images || []).map((image) => loadImage(json, bin, image)));
  const textures = (json.textures || []).map((tex) => {
    const texture = new Texture(images[tex.source]);
    texture.flipY = false;
    texture.wrapS = 1000;
    texture.wrapT = 1000;
    texture.colorSpace = "srgb";
    texture.needsUpdate = true;
    return texture;
  });
  const materials = (json.materials || []).map((mat) => makeMaterial(mat, textures));
  const meshes = (json.meshes || []).map((mesh) => makeMesh(json, bin, mesh, materials));
  const nodes = (json.nodes || []).map((node) => makeNode(node, meshes));
  (json.nodes || []).forEach((node, i) => {
    for (const child of node.children || []) nodes[i].add(nodes[child]);
  });
  const scene = new Group();
  scene.name = "Scene";
  const roots = json.scenes?.[json.scene || 0]?.nodes || [];
  for (const index of roots) scene.add(nodes[index]);
  return { scene };
}

function makeMaterial(mat, textures) {
  const pbr = mat.pbrMetallicRoughness || {};
  const material = new MeshStandardMaterial({
    name: mat.name || "",
    roughness: pbr.roughnessFactor ?? 1,
    metalness: pbr.metallicFactor ?? 1,
    side: mat.doubleSided ? DoubleSide : 0,
  });
  const base = pbr.baseColorFactor || [1, 1, 1, 1];
  material.color.setRGB(base[0], base[1], base[2]);
  if (pbr.baseColorTexture) material.map = textures[pbr.baseColorTexture.index];
  if (mat.emissiveFactor) {
    const strength = mat.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    material.emissive.setRGB(mat.emissiveFactor[0] * strength, mat.emissiveFactor[1] * strength, mat.emissiveFactor[2] * strength);
  }
  if (mat.alphaMode === "BLEND" || mat.alphaMode === "MASK") {
    material.alphaTest = mat.alphaCutoff ?? 0.35;
    material.transparent = false;
  }
  return material;
}

function makeMesh(json, bin, mesh, materials) {
  const parts = mesh.primitives.map((prim) => {
    const geometry = readGeometry(json, bin, prim);
    const material = materials[prim.material] || new MeshStandardMaterial();
    const part = new Mesh(geometry, material);
    part.name = material.name || "";
    return part;
  });
  if (parts.length === 1) return parts[0];
  const group = new Group();
  for (const part of parts) group.add(part);
  return group;
}

function makeNode(node, meshes) {
  const object = node.mesh !== undefined ? meshes[node.mesh] : new Group();
  object.name = node.name || object.name || "";
  if (node.translation) object.position.set(node.translation[0], node.translation[1], node.translation[2]);
  if (node.rotation) {
    object.quaternion.set(node.rotation[0], node.rotation[1], node.rotation[2], node.rotation[3]);
    object.rotation.setFromQuaternion(object.quaternion);
  }
  if (node.scale) object.scale.set(node.scale[0], node.scale[1], node.scale[2]);
  return object;
}

function readGeometry(json, bin, prim) {
  const geometry = { attributes: {}, index: null };
  const position = readAccessor(json, bin, prim.attributes.POSITION);
  geometry.attributes.position = new Float32BufferAttribute(position, 3);
  if (prim.attributes.NORMAL !== undefined) geometry.attributes.normal = new Float32BufferAttribute(readAccessor(json, bin, prim.attributes.NORMAL), 3);
  if (prim.attributes.TEXCOORD_0 !== undefined) geometry.attributes.uv = new Float32BufferAttribute(readAccessor(json, bin, prim.attributes.TEXCOORD_0), 2);
  if (prim.indices !== undefined) {
    const raw = readAccessor(json, bin, prim.indices);
    const Index = raw.length > 65535 ? Uint32Array : Uint16Array;
    geometry.index = new BufferAttribute(new Index(raw), 1);
  }
  geometry.id = (readGeometry.seq = (readGeometry.seq || 1) + 1);
  geometry.getAttribute = (name) => geometry.attributes[name];
  geometry.getIndex = () => geometry.index;
  if (!geometry.attributes.normal) {
    // renderer tolerates missing normals
  }
  return geometry;
}

function readAccessor(json, bin, index) {
  const acc = json.accessors[index];
  const view = json.bufferViews[acc.bufferView];
  const Type = COMP[acc.componentType];
  const comps = SIZE[acc.type];
  const stride = view.byteStride || comps * Type.BYTES_PER_ELEMENT;
  const base = (view.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Float32Array(acc.count * comps);
  const src = new Type(bin, base, stride === comps * Type.BYTES_PER_ELEMENT ? acc.count * comps : undefined);
  if (stride === comps * Type.BYTES_PER_ELEMENT) {
    out.set(src.subarray(0, acc.count * comps));
    return out;
  }
  const bytes = new DataView(bin);
  for (let i = 0; i < acc.count; i++) {
    for (let c = 0; c < comps; c++) {
      const at = base + i * stride + c * Type.BYTES_PER_ELEMENT;
      out[i * comps + c] = readComponent(bytes, at, acc.componentType);
    }
  }
  return out;
}

function readComponent(view, at, type) {
  if (type === 5126) return view.getFloat32(at, true);
  if (type === 5123) return view.getUint16(at, true);
  if (type === 5125) return view.getUint32(at, true);
  if (type === 5121) return view.getUint8(at);
  if (type === 5122) return view.getInt16(at, true);
  return view.getInt8(at);
}

async function loadImage(json, bin, image) {
  const view = json.bufferViews[image.bufferView];
  const bytes = new Uint8Array(bin, view.byteOffset || 0, view.byteLength);
  const blob = new Blob([bytes], { type: image.mimeType || "image/png" });
  return createImageBitmap(blob);
}
