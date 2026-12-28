// a glb's triangles in world space: { parts: [{ node, mat, color, pos:[...], uv }] } (skinned: as posed)
import { readFileSync, writeFileSync } from 'node:fs';
globalThis.self = globalThis; globalThis.window = globalThis;
const THREE = await import('three'); const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
export async function tris(file) {
  const b = readFileSync(file); const L = new GLTFLoader(); // (pictures are not wanted here)
  L.register((p) => { p.loadTexture = async () => new THREE.Texture(); return { name: 'nopic' }; });
  const g = await L.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  g.scene.updateMatrixWorld(true); const out = [], v = new THREE.Vector3();
  g.scene.traverse((m) => { if (!m.isMesh) return; const G = m.geometry, n = G.attributes.position.count, pos = []; for (let i = 0; i < n; i++) { v.fromBufferAttribute(G.attributes.position, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); pos.push(v.x, v.y, v.z); }
    const j = m.isSkinnedMesh ? Array.from({ length: n }, (_, i) => m.skeleton.bones[G.attributes.skinIndex.getX(i)].name) : null;
    out.push({ node: m.parent.name, name: m.name, mat: m.material.name, color: m.material.color.toArray(), pos, idx: G.index ? Array.from(G.index.array) : Array.from({ length: n }, (_, i) => i), uv: G.attributes.uv ? Array.from(G.attributes.uv.array) : null, joint: j }); });
  return out;
}
if (process.argv[2]) for (const f of process.argv.slice(2)) { const t = await tris(`/tmp/bake/src/${f}.glb`); writeFileSync(`/tmp/bake/${f}.json`, JSON.stringify(t)); const bb = new THREE.Box3(); for (const p of t) for (let i = 0; i < p.pos.length; i += 3) bb.expandByPoint(new THREE.Vector3(p.pos[i], p.pos[i + 1], p.pos[i + 2])); console.log(f, bb.min.toArray().map((x) => x.toFixed(3)).join(), bb.max.toArray().map((x) => x.toFixed(3)).join()); for (const p of t) { const c = new THREE.Box3(); for (let i = 0; i < p.pos.length; i += 3) c.expandByPoint(new THREE.Vector3(p.pos[i], p.pos[i + 1], p.pos[i + 2])); console.log('  ', p.node, p.name, p.mat, p.joint ? [...new Set(p.joint)].join('/') : '', c.min.toArray().map((x) => x.toFixed(2)).join(), '..', c.max.toArray().map((x) => x.toFixed(2)).join()); } }
