// Rocketbox soldier (FBX) -> our skeleton's rest pose, our bone order, one atlas: a .glb a soldier, near and far
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
globalThis.window = globalThis; globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }) };
const THREE = await import('three'); const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const { MeshoptSimplifier } = await import('/tmp/bake/t/node_modules/meshoptimizer/index.js').catch(() => import('/tmp/bake/t/node_modules/meshoptimizer/meshopt_simplifier.js')); await MeshoptSimplifier.ready;
const S = await import('/home/claude/zombie/client/render/models/characters/skeleton.js');
const { humanP } = S; const V = (x, y, z) => new THREE.Vector3(x, y, z);
const B = '/tmp/dl/rb/Assets/Avatars/Professions/', OUT = process.env.OUT || '/home/claude/zombie/client/models/soldiers/';
export const SOLDIER_P = { hipY: 0.925, hipW: 0.1, thighLen: 0.398, shinLen: 0.395, spineLen: 0.13, chestLen: 0.2, neckOff: 0.223, neckLen: 0.105, headR: 0.11, shoulderW: 0.21, uarmLen: 0.286, farmLen: 0.271, handLen: 0.17, depth: 0.14 };
const P = humanP({ ...SOLDIER_P });
const names = ['__fx', 'root', 'hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'clavL', 'uarmL', 'farmL', 'handL', 'clavR', 'uarmR', 'farmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'twistL', 'twistR'];
const parent = [-1, 0, 1, 2, 3, 4, 5, 6, 4, 8, 9, 10, 4, 12, 13, 14, 2, 16, 17, 2, 19, 20, 10, 14];
const at = [[0, 0, 0], [0, 0, 0], [0, P.hipY, 0], [0, P.spineY, 0], [0, P.chestY, 0], [0, P.neckY, 0], [0, P.headY, 0], [0, P.headY + P.headR * 0.42, -P.headR * 0.12]];
for (const s of [-1, 1]) at.push([s * 0.04, P.shoulderY + 0.01, 0], [s * P.shoulderW, P.shoulderY, 0], [s * P.shoulderW, P.elbowY, 0], [s * P.shoulderW, P.wristY, 0]);
for (const s of [-1, 1]) at.push([s * P.hipW, P.thighY, 0], [s * P.hipW, P.kneeY, 0], [s * P.hipW, P.ankleY, 0]);
for (const s of [-1, 1]) at.push([s * P.shoulderW, P.elbowY - P.farmLen * 0.6, 0]); // (the forearm's turn: soldiers.js)
// three joints a finger, thumb first: where they are is taken from the first soldier (the bones are everybody's)
const FING = (s, f, q) => 24 + (s < 0 ? 0 : 15) + f * 3 + q;
for (const s of [-1, 1]) for (let f = 0; f < 5; f++) for (let q = 0; q < 3; q++) names.push(`f${s < 0 ? 'L' : 'R'}${f}${q}`), parent.push(q ? FING(s, f, q - 1) : s < 0 ? 11 : 15), at.push(null);
const DOWN = V(0, -1, 0);
// atlas cells (of 2048): [x, y, w, h] by the material's part
const CELL = { body: [0, 0, 1024, 1024], head: [1024, 0, 1024, 1024], equipment: [0, 1024, 1024, 512], vest: [0, 1536, 1024, 512], helmet: [1024, 1024, 1024, 512], pistol: [1024, 1536, 512, 512], combat_knife: [1024, 1536, 512, 512], opacity: [1536, 1536, 512, 512] };
const partOf = (n) => n.replace(/^[a-z]+\d+_/, '');

const { tris } = await import('/tmp/bake/tris.mjs');
const VEST = (await tris('/tmp/bake/src/vest.glb'))[0];
// the vest (client/models/guns/CREDITS.txt) over a body: brought to size, let out wherever the body is wider, hung on the trunk's bones
function vest(g, keep) {
  const H = 0.585, TOP = 1.512, CZ = 0.012, n = VEST.pos.length / 3, bins = 48, rows = 30, Y0 = TOP - H - 0.02, YS = (H + 0.04) / rows;
  const P0 = VEST.pos, pos = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([-P0[i * 3] * H * 0.98, TOP - (1 - P0[i * 3 + 1]) * H, -P0[i * 3 + 2] * H * 0.84 + 0.0], i * 3);
  const cell = (x, y, z) => [((Math.atan2(x, -(z - CZ)) / (2 * Math.PI) + 1) % 1) * bins, (y - Y0) / YS];
  const body = new Float32Array(bins * (rows + 1)), inner = new Float32Array(bins * (rows + 1)).fill(9);
  const scan = (P, idx, fn) => { for (let t = 0; t < idx.length; t += 3) for (let u = 0; u <= 6; u++) for (let v = 0; v <= 6 - u; v++) { const a = u / 6, b = v / 6, c = 1 - a - b, q = [0, 1, 2].map((k) => P[idx[t] * 3 + k] * a + P[idx[t + 1] * 3 + k] * b + P[idx[t + 2] * 3 + k] * c); const [i, j] = cell(...q); if (j < 0 || j >= rows) continue; fn(((i | 0) % bins) + (j | 0) * bins, Math.hypot(q[0], q[2] - CZ)); } };
  const trunk = []; for (let t = 0; t < g.idx.length; t += 3) { const w = [0, 0, 0]; let ok = true; for (let q = 0; q < 3; q++) { const i = g.idx[t + q]; let s = 0; for (let k = 0; k < 4; k++) if ([2, 3, 4, 5].includes(g.ji[i * 4 + k])) s += g.jw[i * 4 + k]; if (s < 0.75) ok = false; } if (ok) trunk.push(g.idx[t], g.idx[t + 1], g.idx[t + 2]); }
  scan(g.pos, trunk, (c, r) => (body[c] = Math.max(body[c], r))); scan(pos, VEST.idx, (c, r) => (inner[c] = Math.min(inner[c], r)));
  let need = new Float32Array(body.length); for (let c = 0; c < need.length; c++) need[c] = inner[c] < 9 && body[c] > 0 ? Math.max(0, body[c] + 0.007 - inner[c]) : 0;
  for (let k = 0; k < 3; k++) { const o = need.slice(); for (let j = 0; j < rows; j++) for (let i = 0; i < bins; i++) { let m = need[i + j * bins], s = 0, w = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const jj = j + dj; if (jj < 0 || jj >= rows) continue; const v = need[((i + di + bins) % bins) + jj * bins]; s += v; w++; } o[i + j * bins] = Math.max(m * 0.85, s / w); } need = o; }
  console.log('   vest let out by up to', Math.max(...need).toFixed(3));
  const at2 = (i, j) => need[((Math.floor(i) % bins) + bins) % bins + Math.max(0, Math.min(rows - 1, j)) * bins];
  for (let i = 0; i < n; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let [a, b] = cell(x, y, z); a -= 0.5; b -= 0.5; const ia = Math.floor(a), ib = Math.floor(b), fa = a - ia, fb = b - ib; const d = (at2(ia, ib) * (1 - fa) + at2(ia + 1, ib) * fa) * (1 - fb) + (at2(ia, ib + 1) * (1 - fa) + at2(ia + 1, ib + 1) * fa) * fb; const r = Math.hypot(x, z - CZ) || 1; pos[i * 3] = x * (1 + d / r); pos[i * 3 + 2] = CZ + (z - CZ) * (1 + d / r); }
  // lighter: corners in one place welded for the count, its picture's seams kept
  const [si] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(VEST.idx), new Float32Array(pos), 3, new Float32Array(VEST.uv), 2, [0.6, 0.6], null, keep * 3, 0.05, []);
  const use = new Map(), base = g.pos.length / 3, c = CELL.vest, tri = []; const V3 = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const norm = new Map(), key = (i) => [0, 1, 2].map((k) => Math.round(pos[i * 3 + k] * 5e3)).join();
  for (let t = 0; t < si.length; t += 3) { const A = V3(si[t]), n2 = V3(si[t + 1]).sub(A).cross(V3(si[t + 2]).sub(A)); for (let q = 0; q < 3; q++) { const k = key(si[t + q]); (norm.get(k) || norm.set(k, new THREE.Vector3()).get(k)).add(n2); } }
  for (const i of si) { let id = use.get(i); if (id === undefined) { use.set(i, (id = base + use.size)); const y = pos[i * 3 + 1], nn = norm.get(key(i)).clone().normalize(); g.pos.push(pos[i * 3], y, pos[i * 3 + 2]); g.nor.push(nn.x, nn.y, nn.z); const u = VEST.uv[i * 2], v = VEST.uv[i * 2 + 1]; g.uv.push((c[0] + 2 + (u - Math.floor(u)) * (c[2] - 4)) / 2048, (c[1] + 2 + (v - Math.floor(v)) * (c[3] - 4)) / 2048);
      const top = Math.min(1, Math.max(0, (y - 1.1) / 0.16)), low = Math.min(1, Math.max(0, (1.06 - y) / 0.12)); g.ji.push(4, 3, 2, 0); g.jw.push(top, (1 - top) * (1 - low), (1 - top) * low, 0); } tri.push(id); }
  g.idx.push(...tri); console.log('   vest tris', tri.length / 3);
}

function bake(id, vested) {
  const b = readFileSync(`${B}${id}/Export/${id}.fbx`);
  const o = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  o.updateMatrixWorld(true);
  let mesh; o.traverse((m) => m.isSkinnedMesh && (mesh = m));
  const toOurs = new THREE.Matrix4().makeRotationY(Math.PI).scale(V(0.01, 0.01, 0.01));
  const J = {}; for (const bn of mesh.skeleton.bones) J[bn.name.replace('Bip01_', '')] = bn.getWorldPosition(V()).applyMatrix4(toOurs);
  o.traverse((q) => { if (q.isBone) J[q.name.replace('Bip01_', '')] ||= q.getWorldPosition(V()).applyMatrix4(toOurs); });
  const M = {}; // rocketbox bone -> [our bone, matrix from its bind pose (ours' space) to our rest pose]
  const I = new THREE.Matrix4();
  const about = (from, R, to) => new THREE.Matrix4().makeTranslation(to).multiply(new THREE.Matrix4().makeRotationFromQuaternion(R)).multiply(new THREE.Matrix4().makeTranslation(from.clone().negate()));
  Object.assign(M, { '': [2, I], Pelvis: [2, I], Spine: [3, I], Spine1: [3, I], Spine2: [4, I], Neck: [5, I] });
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R', k = s < 0 ? 0 : 4, g = s < 0 ? 0 : 3;
    const j = (x) => J[`${n}_${x}`], A = V(...at[9 + k]), E = V(...at[10 + k]), W = V(...at[11 + k]);
    M[`${n}_Clavicle`] = [8 + k, I];
    const Ru = new THREE.Quaternion().setFromUnitVectors(j('Forearm').clone().sub(j('UpperArm')).normalize(), DOWN);
    M[`${n}_UpperArm`] = [9 + k, about(j('UpperArm'), Ru, A)];
    const fd = j('Hand').clone().sub(j('Forearm')).normalize().applyQuaternion(Ru);
    const Rf = new THREE.Quaternion().setFromUnitVectors(fd, DOWN).multiply(Ru);
    // the hand: fingers down, the thumb's side ahead (-z), the palm to the thigh
    const fing = j('Finger2').clone().sub(j('Hand')).normalize(), idx = j('Finger1').clone().sub(j('Finger4')).normalize();
    const basis = (d, th) => { const y = d.clone().negate(), z = th.clone().negate().addScaledVector(y, th.dot(y)).normalize(), x = y.clone().cross(z); return new THREE.Matrix4().makeBasis(x, y, z); };
    const Rh = new THREE.Quaternion().setFromRotationMatrix(basis(DOWN, V(0, 0, -1)).multiply(basis(fing, idx).invert()));
    // what is left of the turn between them, half of it in the forearm
    const d = Rh.clone().multiply(Rf.clone().invert()); let tw = 2 * Math.atan2(d.y, d.w); tw = Math.atan2(Math.sin(tw), Math.cos(tw));
    const Rf2 = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), tw * 0.5).multiply(Rf);
    console.log(id, n, 'forearm twist', (tw * 57.3).toFixed(0));
    M[`${n}_Forearm`] = [10 + k, about(j('Forearm'), Rf2, E)];
    M[`${n}_Hand`] = [11 + k, about(j('Hand'), Rh, W)];
    // the fingers at rest, a little bent toward the palm (at -s x), the thumb beside them: the game closes them (render/models/characters/fingers.js)
    for (let f = 0; f < 5; f++) {
      let R = Rh.clone(), where = about(j('Hand'), Rh, W);
      for (let q = 0; q < 3; q++) {
        const name = `${n}_Finger${f}${q || ''}`, src = J[name], id2 = FING(s, f, q); if (!src) { console.log('no', name); break; }
        const to = src.clone().applyMatrix4(where);
        const turn = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -s * [0.35, 0.45, 0.3][q]);
        if (!f) {
          const next = J[`${n}_Finger0${q + 1}`], along = (next ? next.clone().sub(src) : J[`${n}_Finger02`].clone().sub(J[`${n}_Finger01`])).normalize().applyQuaternion(R);
          const l = [[0.35, -0.66, -0.66], [0.5, -0.66, -0.55], [0.5, -0.7, -0.5]][q]; turn.setFromUnitVectors(along, V(-s * l[0], l[1], l[2]).normalize());
        }
        R = turn.multiply(R); at[id2] ||= to.toArray(); const o = V(...at[id2]); if (o.distanceTo(to) > 0.004) console.log('   joint off by', name, o.distanceTo(to).toFixed(4));
        where = about(src, R, to); M[name] = [id2, where];
      }
    }
    const T = V(...at[16 + g]), K = V(...at[17 + g]), F = V(...at[18 + g]);
    const Rt = new THREE.Quaternion().setFromUnitVectors(j('Calf').clone().sub(j('Thigh')).normalize(), DOWN);
    const Rc = new THREE.Quaternion().setFromUnitVectors(j('Foot').clone().sub(j('Calf')).normalize(), DOWN);
    M[`${n}_Thigh`] = [16 + g, about(j('Thigh'), Rt, T)]; M[`${n}_Calf`] = [17 + g, about(j('Calf'), Rc, K)];
    const Fq = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -s * -0.14);
    M[`${n}_Foot`] = M[`${n}_Toe0`] = [18 + g, about(j('Foot'), Fq, F)];
  }
  const G = mesh.geometry, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, pa = G.attributes.position, na = G.attributes.normal, ua = G.attributes.uv;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const bones = mesh.skeleton.bones.map((x) => { const n = x.name.replace(/^Bip01_?/, ''); return M[n] || [/Jaw|Tongue|Bottom(?!.*Eye)|MouthBottom/.test(n) && !/Eye/.test(n) ? 7 : 6, I]; });
  const bind = mesh.matrixWorld.clone().premultiply(toOurs), nm = new THREE.Matrix3().getNormalMatrix(bind);
  const mat = new Array(pa.count).fill(0); for (const g of G.groups) for (let i = g.start; i < g.start + g.count; i++) mat[i] = g.materialIndex;
  const pos = [], nor = [], uv = [], ji = [], jw = [], idx = [], seen = new Map();
  const p = V(), q = V(), nn = V(), acc = V(), an = V(), m3 = new THREE.Matrix3();
  for (let i = 0; i < pa.count; i++) {
    const part = partOf(mats[mat[i]].name), c = CELL[part];
    if (vested && part === 'equipment') { const t0 = i - (i % 3); let s = 0; for (let v = 0; v < 3; v++) for (let k = 0; k < 4; k++) if ([2, 3, 4].includes(bones[si.getComponent(t0 + v, k)][0])) s += sw.getComponent(t0 + v, k); if (s > 1.5) continue; } // (what hung on the old one)
 if (!c) throw new Error('no cell for ' + part);
    const tri = i - (i % 3); const cu = Math.floor((ua.getX(tri) + ua.getX(tri + 1) + ua.getX(tri + 2)) / 3), cv = Math.floor((ua.getY(tri) + ua.getY(tri + 1) + ua.getY(tri + 2)) / 3);
    const cl = (x) => Math.min(0.998, Math.max(0.002, x)), u = (c[0] + cl(ua.getX(i) - cu) * c[2]) / 2048, v = (c[1] + (1 - cl(ua.getY(i) - cv)) * c[3]) / 2048;
    p.fromBufferAttribute(pa, i).applyMatrix4(bind); nn.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
    acc.set(0, 0, 0); an.set(0, 0, 0); const w = {}; let sum = 0;
    for (let k = 0; k < 4; k++) { const wt = sw.getComponent(i, k); if (!wt) continue; const [bi, m] = bones[si.getComponent(i, k)]; sum += wt; acc.addScaledVector(q.copy(p).applyMatrix4(m), wt); an.addScaledVector(q.copy(nn).applyMatrix3(m3.setFromMatrix4(m)), wt); w[bi] = (w[bi] || 0) + wt; }
    // the forearm's lower half goes round with the hand
    for (const [fa, tw] of [[10, 22], [14, 23]]) if (w[fa]) { const y = acc.y / (sum || 1), t = Math.min(1, Math.max(0, (P.elbowY - 0.05 - y) / (P.farmLen * 0.72))), m = w[fa] * t; w[tw] = m; w[fa] -= m; }
    acc.divideScalar(sum || 1); an.normalize();
    const e = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), es = e.reduce((a, x) => a + x[1], 0) || 1; while (e.length < 4) e.push([0, 0]);
    const key = [acc.x, acc.y, acc.z, an.x, an.y, an.z, u, v].map((x) => x.toFixed(4)).join();
    let id2 = seen.get(key); if (id2 === undefined) { seen.set(key, (id2 = pos.length / 3)); pos.push(acc.x, acc.y, acc.z); nor.push(an.x, an.y, an.z); uv.push(u, v); for (const [b2, wt] of e) ji.push(+b2), jw.push(wt / es); }
    idx.push(id2);
  }
  const g = { pos, nor, uv, ji, jw, idx };
  if (vested) vest(g, 8500);
  return g;
}
function glb(id, near, far, image) {
  const bufs = [], views = [], acc = []; let off = 0;
  const add = (arr, type, comp, target, minmax) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); const pad = (4 - (b.length % 4)) % 4; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type]; const a = { bufferView: views.length - 1, componentType: comp, count: arr.length / n, type }; if (minmax) { a.min = [Infinity, Infinity, Infinity]; a.max = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < arr.length; i++) { a.min[i % 3] = Math.min(a.min[i % 3], arr[i]); a.max[i % 3] = Math.max(a.max[i % 3], arr[i]); } } acc.push(a); return acc.length - 1; };
  const g = near, attr = { POSITION: add(new Float32Array(g.pos), 'VEC3', 5126, 34962, true), NORMAL: add(new Float32Array(g.nor), 'VEC3', 5126, 34962), TEXCOORD_0: add(new Float32Array(g.uv), 'VEC2', 5126, 34962), JOINTS_0: add(new Uint8Array(g.ji), 'VEC4', 5121, 34962), WEIGHTS_0: add(new Float32Array(g.jw), 'VEC4', 5126, 34962) };
  const i0 = add(new Uint32Array(near.idx), 'SCALAR', 5125, 34963), i1 = add(new Uint32Array(far), 'SCALAR', 5125, 34963);
  const inv = new Float32Array(names.length * 16); at.forEach((a, i) => new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2]).toArray(inv, i * 16));
  const ib = add(inv, 'MAT4', 5126);
  views.push({ buffer: 0, byteOffset: off, byteLength: image.length }); bufs.push(image, Buffer.alloc((4 - (image.length % 4)) % 4)); off += image.length + ((4 - (image.length % 4)) % 4);
  const nodes = names.map((n, i) => ({ name: n, translation: parent[i] < 0 ? at[i] : at[i].map((x, k) => x - at[parent[i]][k]), children: parent.map((p, k) => (p === i ? k : -1)).filter((k) => k >= 0) })).map((n) => (n.children.length ? n : (delete n.children, n)));
  nodes.push({ name: id, mesh: 0, skin: 0 }, { name: id + '_far', mesh: 1, skin: 0 });
  const doc = { asset: { version: '2.0', generator: 'bake.mjs', copyright: 'Microsoft Rocketbox avatar library, (c) 2020 Microsoft, MIT License' }, scene: 0, scenes: [{ nodes: [0, names.length] }], nodes, skins: [{ joints: names.map((_, i) => i), inverseBindMatrices: ib, skeleton: 0 }], meshes: [{ name: 'near', primitives: [{ attributes: attr, indices: i0, material: 0}] }, { name: 'far', primitives: [{ attributes: attr, indices: i1, material: 0}] }], materials: [{ name: id, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.85 } }], textures: [{ source: 0, sampler: 0 }], samplers: [{ magFilter: 9729, minFilter: 9987 }], images: [{ mimeType: 'image/jpeg', bufferView: views.length - 1 }], accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] };
  let js = Buffer.from(JSON.stringify(doc)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); const bin = Buffer.concat(bufs); const h = Buffer.alloc(20); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + bin.length, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16); const h2 = Buffer.alloc(8); h2.writeUInt32LE(bin.length, 0); h2.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, js, h2, bin]);
}
execFileSync('mkdir', ['-p', OUT]);
for (const [id, name, vested] of [['Military_Male_01', 'ranger', false], ['Military_Male_03', 'rifleman', true], ['Military_Male_04', 'scout', true], ['Police_Male_02', 'operator', true]]) {
  const g = bake(id, vested);
  const [far, err] = MeshoptSimplifier.simplify(new Uint32Array(g.idx), new Float32Array(g.pos), 3, 4200 * 3, 0.05, []);
  execFileSync('python3', ['/tmp/bake/atlas.py', id, `/tmp/bake/${name}.jpg`], { stdio: 'inherit' });
  const out = glb(name, g, far, readFileSync(`/tmp/bake/${name}.jpg`)); writeFileSync(`${OUT}${name}.glb`, out);
  console.log(name, 'verts', g.pos.length / 3, 'tris', g.idx.length / 3, 'far', far.length / 3, err.toFixed(4), (out.length / 1e6).toFixed(2), 'MB');
}
