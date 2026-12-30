// The five maps, as the current version lays them out (shared/), written down once for the native game: every part, every solid and which part
// it is of, every prop and its model, the ground, the lights and what the matches need to know. tools/cook.cpp makes the finished map of it.
// usage: node native/tools/maps.mjs <out dir> [map...]
import './hook.mjs';
import '../../scripts/clip/dom-stub.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Bin, Names } from './bin.mjs';

// (the maps the native game has of its own, by their numbers)
const { meridian, MERIDIAN } = await import('../maps/meridian.mjs');
globalThis.OWN_MAPS = { 1: { size: MERIDIAN, make: meridian } };
const { valleyWorld, BOULDERS } = await import('../maps/valley.mjs');
const { mulberry32 } = await import('../../shared/rng.js');

const { worldFor } = await import('../../shared/worlds.js');
const { mapOf, actOf, MODE, MAPS } = await import('../../shared/deathmatch.js');
const THREE = await import('three');
const { createProp, propVariant } = await import('../../client/render/models/props.js');
const { windowTrim, DOOR_TRIM, DOOR_TRIM_ISLE } = await import('../../client/render/worldparts.js');
const { collidersOf } = await import('../../shared/props.js');
const { PRINTS } = await import('./prints.mjs');
const printAt = new Map(PRINTS.map((p, i) => [p.name, i]));

const out = process.argv[2];
const only = process.argv.slice(3).map(Number);
mkdirSync(out, { recursive: true });
const SHAPE = { box: 0, cyl: 1, prism: 2, cone: 3, slice: 4 };
const FLAG = { SOLID: 1, SLANT: 2, GLASS: 4, TRIM: 8, BARE: 16 };

// ---------------------------------------------------------------- props' models, each once for all the maps
const mats = new Names();
const models = new Names();
const modelBin = [];
function modelOf(type, seed) {
  const own = type === 'boulder', v = own ? seed % 12 : propVariant(type, seed), key = `${type}:${v}`;
  if (models.at.has(key)) return models.at.get(key);
  const k = models.of(key);
  if (own) return (modelBin[k] = boulder(v)), k;
  const root = createProp(type, seed);
  root.updateMatrixWorld(true);
  const subs = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.visible === false) return;
    const g = o.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const groups = list.length > 1 && g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
    const nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (const grp of groups) {
      const m = list[grp.materialIndex] || list[0], pos = [], nrm = [], uv = [], col = [], ix = [], seen = new Map();
      const p = new THREE.Vector3(), q = new THREE.Vector3();
      for (let i = grp.start; i < Math.min(n, grp.start + grp.count); i++) {
        const vi = idx ? idx.getX(i) : i;
        let at = seen.get(vi);
        if (at === undefined) {
          seen.set(vi, (at = pos.length / 3));
          p.fromBufferAttribute(g.attributes.position, vi).applyMatrix4(o.matrixWorld);
          q.fromBufferAttribute(g.attributes.normal, vi).applyMatrix3(nm).normalize();
          pos.push(p.x, p.y, p.z), nrm.push(q.x, q.y, q.z);
          uv.push(g.attributes.uv ? g.attributes.uv.getX(vi) : 0, g.attributes.uv ? g.attributes.uv.getY(vi) : 0);
          const C = g.attributes.color;
          if (C && m.vertexColors) col.push(C.getX(vi), C.getY(vi), C.getZ(vi)); else col.push(1, 1, 1);
        }
        ix.push(at);
      }
      if (o.matrixWorld.determinant() < 0) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
      if (ix.length) subs.push({ mat: m.name || 'planks', pos, nrm, uv, col, ix });
    }
  });
  const c = collidersOf(type, seed);
  modelBin[k] = { subs, boxes: c.boxes || [], cyls: c.cyls || [] };
  return k;
}

// a boulder: a ball knocked flat on a dozen sides, weathered. v: which of three shapes, of four sizes (BOULDERS: how far it reaches)
function boulder(v) {
  const R = BOULDERS[Math.floor(v / 3)], rng = mulberry32(v * 77 + 5), g = new THREE.IcosahedronGeometry(1, R > 1.2 ? 4 : R > 0.7 ? 3 : 2), P = g.attributes.position, V = new THREE.Vector3(), cuts = [];
  for (let i = 0; i < 17; i++) { const n = new THREE.Vector3(rng() * 2 - 1, rng() * 1.7 - 0.7, rng() * 2 - 1).normalize(); cuts.push([n, 0.62 + rng() * 0.26]); }
  const at = new Map(), wide = [1, 0.62 + rng() * 0.22, 0.78 + rng() * 0.3];
  for (let i = 0; i < P.count; i++) {
    V.fromBufferAttribute(P, i);
    const key = `${V.x.toFixed(4)},${V.y.toFixed(4)},${V.z.toFixed(4)}`;
    let q = at.get(key);
    if (!q) {
      q = V.clone();
      const h = Math.sin(V.x * 7 + v) * Math.sin(V.y * 6 + v * 2) * Math.sin(V.z * 8 + v * 3) * 0.10 + Math.sin(V.x * 17 + V.y * 13 + v) * 0.022;
      q.multiplyScalar(1 + h);
      for (const [n, d] of cuts) { const over = q.dot(n) - d; if (over > 0) q.addScaledVector(n, -over * 0.93); }
      q.set(q.x * wide[0], q.y * wide[1], q.z * wide[2]).multiplyScalar(R);
      q.y += R * 0.24;
      at.set(key, q);
    }
    P.setXYZ(i, q.x, q.y, q.z);
  }
  // (its edges sharp, its faces a little round)
  const smooth = new Map(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), face = [];
  for (let i = 0; i < P.count; i += 3) {
    A.fromBufferAttribute(P, i); B.fromBufferAttribute(P, i + 1); C.fromBufferAttribute(P, i + 2);
    N.copy(B).sub(A).cross(V.copy(C).sub(A)); face.push(N.clone());
    for (const q of [A, B, C]) { const key = `${q.x.toFixed(4)},${q.y.toFixed(4)},${q.z.toFixed(4)}`; if (!smooth.has(key)) smooth.set(key, new THREE.Vector3()); smooth.get(key).add(N); }
  }
  const pos = [], nrm = [], uv = [], col = [], ix = [];
  for (let i = 0; i < P.count; i++) {
    V.fromBufferAttribute(P, i);
    const f = face[Math.floor(i / 3)].clone().normalize(), s = smooth.get(`${V.x.toFixed(4)},${V.y.toFixed(4)},${V.z.toFixed(4)}`).clone().normalize(), n = f.lerp(s, 0.45).normalize(), w = face[Math.floor(i / 3)], ax = Math.abs(w.x) > Math.abs(w.y) ? (Math.abs(w.x) > Math.abs(w.z) ? 0 : 2) : Math.abs(w.y) > Math.abs(w.z) ? 1 : 2;
    pos.push(V.x, V.y, V.z); nrm.push(n.x, n.y, n.z); ix.push(i);
    uv.push(...(ax === 0 ? [V.z, V.y] : ax === 1 ? [V.x, V.z] : [V.x, V.y]).map((q) => 1 + q / 2.6 + v * 0.13));
    // (moss on what looks up, in the shade)
    const k = 0.92 + 0.1 * Math.sin(V.x * 3 + V.z * 5); col.push(k, k, k * 0.98);
  }
  return { subs: [{ mat: 'stone_rough', pos, nrm, uv, col, ix }], boxes: [], cyls: [[0, 0, R * 0.84, R * (0.24 + wide[1] * 0.80), 0]] };
}

const want = [[MODE.BOMB, 0, 'harrow'], [MODE.BOMB, 1, 'meridian'], [MODE.DEMO, 2, 'kestrel'], [MODE.TAGS, 3, 'frostpeak'], [MODE.ISLE, 4, 'pelican'], [0, 5, 'valley', valleyWorld, 'Stonewater']];
for (const [mode, map, id, own, title] of want) {
  if (only.length && !only.includes(map)) continue;
  let seed = 7;
  while (!own && mapOf(seed, mode) !== map) seed++;
  const W = own ? own() : worldFor(seed, actOf(mode));
  const b = new Bin();
  // ---- what it is
  const plain = (o) => JSON.parse(JSON.stringify(o ?? null, (k, v) => (typeof v === 'function' ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v)));
  const meta = { id, name: title || MAPS[map], map, size: W.size, half: W.half, arena: plain(W.arena), cars: plain(W.cars), sea: plain(W.sea), zones: plain(W.zones?.map((z) => ({ ...z, props: undefined }))), chests: plain(W.chests), ladders: plain(W.ladders), rides: plain(W.rides), stations: plain(W.stations), towers: plain(W.towers), ships: plain(W.ships), roads: plain((W.roads || []).map((r) => ({ kind: r.kind, width: r.width, name: r.name, pts: r.pts, hs: r.hs }))), homes: plain(W.homes), tunnels: plain(W.tunnels), landmarks: plain(W.landmarks) };
  b.raw(Buffer.from('OGMR')).text(JSON.stringify(meta));
  // ---- the ground
  b.u32(W.gridN).f32(W.size / (W.gridN - 1), W.half).raw(Float32Array.from(W.heights));
  // ---- the parts, and the joinery round panes and doors that is drawn with them
  const parts = W.parts.map((p, i) => ({ ...p, owner: -1, flags: 0, i }));
  const solids = new Set();
  for (const cell of W.staticGrid.cells) for (const c of cell) solids.add(c);
  for (const c of solids) if (c.part !== undefined && c.part >= 0 && typeof c.tag === 'string') {
    const p = parts[c.part];
    if (p.mat === c.tag) p.flags |= p.rx || p.rz || p.shape === 'cone' || p.shape === 'prism' ? FLAG.SOLID | FLAG.SLANT : FLAG.SOLID;
    else c.part = -1;
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const trimOf = (host, mat, frame, [lx, ly, lz, sx, sy, sz], ry) => {
    V.set(lx, ly, lz).applyMatrix4(frame);
    parts.push({ shape: 'box', x: V.x, y: V.y, z: V.z, sx, sy, sz, rx: 0, ry, rz: 0, mat, owner: host, flags: FLAG.TRIM });
  };
  for (const p of W.parts.map((q, i) => parts[i])) {
    if (p.pane) { p.flags |= FLAG.GLASS; continue; }
    if (p.tilt) p.flags |= FLAG.SOLID | FLAG.SLANT;
    const glass = p.shape === 'box' && p.mat === 'glass' && !p.rx && !p.rz && p.sy > 0.3;
    if (!glass) continue;
    M.compose(V.set(p.x, p.y, p.z).clone(), Q.setFromEuler(new THREE.Euler(0, p.ry || 0, 0)), one);
    const mat = parts[p.i - 1]?.mat === 'clapboard' ? 'sash' : 'trim', t = p.sz;
    for (const q of windowTrim(p.sx, p.sy, t)) trimOf(p.i, mat, M, q, p.ry || 0);
    p.sz = 0.04; // (the pane itself is thin, set back in its opening)
    p.flags |= FLAG.GLASS;
  }
  const casing = W.ocean ? DOOR_TRIM_ISLE : DOOR_TRIM, lintels = new Map();
  for (const p of W.parts.map((q, i) => parts[i])) if (p.shape === 'box' && casing[p.mat]) {
    const key = `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
    lintels.set(key, [...(lintels.get(key) || []), p]);
  }
  for (const o of W.openings) {
    const l = (lintels.get(`${o.x.toFixed(2)},${o.z.toFixed(2)}`) || []).find((q) => q.y > o.y + o.h && Math.abs(Math.sin(q.ry - o.ry)) < 0.01);
    if (!l) continue;
    M.compose(V.set(o.x, o.y, o.z).clone(), Q.setFromEuler(new THREE.Euler(0, o.ry, 0)), one);
    const t = l.sz, mat = casing[l.mat];
    trimOf(l.i, mat, M, [-(o.w / 2 + 0.05), o.h / 2 + 0.03, 0, 0.1, o.h + 0.06, t + 0.05], o.ry);
    trimOf(l.i, mat, M, [o.w / 2 + 0.05, o.h / 2 + 0.03, 0, 0.1, o.h + 0.06, t + 0.05], o.ry);
    trimOf(l.i, mat, M, [0, o.h + 0.07, 0, o.w + 0.32, 0.14, t + 0.06], o.ry);
  }
  if (process.env.PARTS) writeFileSync(`${process.env.PARTS}-${id}.json`, JSON.stringify(parts));   // (for looking into)
  const names = new Names();
  const partBin = new Bin();
  partBin.u32(parts.length);
  for (const p of parts) {
    Q.setFromEuler(new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0, 'XYZ'));
    // (a picture on it: which stands where a cylinder has its sides, and its sheet is what it is made of)
    const pr = p.print ? printAt.get(p.print) : undefined;
    if (p.print && pr === undefined) throw new Error(`no print ${p.print}`);
    partBin.u8(SHAPE[p.shape]).u8(p.flags | (p.bare ? FLAG.BARE : 0)).u16(names.of(p.print ? `print${PRINTS[pr].sheet}` : p.mat)).i32(p.owner).u32(p.fix || 0).u32(p.print ? 1000 + pr : p.sides || 12).f32(p.x, p.y, p.z, p.sx, p.sy, p.sz, Q.x, Q.y, Q.z, Q.w);
    if (p.shape === 'slice') { partBin.u32(p.pts.length); for (const L of [p.pts, p.top || p.pts]) for (const [x, z] of L) partBin.f32(x, z); }
  }
  // ---- the solids: which part or prop each is of
  const propAt = new Map(W.props.map((p, i) => [p, i]));
  const solidBin = new Bin();
  solidBin.u32(solids.size);
  for (const c of solids) {
    const prop = typeof c.tag === 'object' && c.tag ? (propAt.get(c.tag) ?? -1) : -1, slant = c.part >= 0 && parts[c.part].flags & FLAG.SLANT;
    solidBin.u8(c.type).u8(slant ? 1 : 0).u16(names.of(typeof c.tag === 'string' ? c.tag : c.tag?.type ? 'prop' : 'none')).u32(c.flags).i32(c.part ?? -1).i32(prop).f32(c.x, c.z, c.y0, c.y1, c.hx, c.hz, c.yaw);
  }
  // ---- the props
  const propBin = new Bin();
  propBin.u32(W.props.length);
  for (const p of W.props) propBin.u32(modelOf(p.type, p.seed)).u32(p.seed >>> 0).f32(p.x, p.y, p.z, p.ry);
  names.write(b);
  b.raw(partBin.done()).raw(solidBin.done()).raw(propBin.done());
  // ---- the lights
  b.u32(W.lights.length);
  for (const l of W.lights) b.str(l.kind || '').f32(l.x, l.y, l.z, ...(l.color || [0, 0, 0]), ...(l.way || [0, 0, 0]), l.full ?? 1, l.ends ?? 0).u32(l.fix || 0);
  // ---- what grows, and the rocks
  for (const k of ['trees', 'rocks', 'crags', 'bushes']) b.list(Float32Array.from(W[k] || []));
  // ---- what the ground is of, where that differs from place to place: two pictures of four numbers a dot (native/maps/valley.mjs)
  for (const c of W.cover || []) b.list(c);
  if (W.far) b.list(W.far);   // (and what lies beyond it)
  writeFileSync(join(out, `${id}.raw`), b.done());
  console.log(id, 'parts', parts.length, 'solids', solids.size, 'props', W.props.length, 'lights', W.lights.length, (b.n / 1e6).toFixed(2) + ' MB', 'unlinked', [...solids].filter((c) => typeof c.tag === 'string' && !(c.part >= 0)).length);
}
// ---------------------------------------------------------------- the models
const b = new Bin();
b.raw(Buffer.from('OGPR')).u32(modelBin.length);
const body = new Bin();
let verts = 0;
modelBin.forEach((m, k) => {
  body.str(models.list[k]).u32(m.subs.length);
  for (const s of m.subs) {
    verts += s.pos.length / 3;
    body.u16(mats.of(s.mat)).u16(0).u32(s.pos.length / 3).u32(s.ix.length).raw(Float32Array.from(s.pos)).raw(Float32Array.from(s.nrm)).raw(Float32Array.from(s.uv)).raw(Float32Array.from(s.col)).raw(Uint32Array.from(s.ix));
  }
  body.u32(m.boxes.length);
  for (const q of m.boxes) body.f32(q[0], q[1], q[2], q[3], q[4], q[5]).u32(q[6] || 0);
  body.u32(m.cyls.length);
  for (const q of m.cyls) body.f32(q[0], q[1], q[2], q[3], q[4] || 0).u32(q[5] || 0);
});
mats.write(b).raw(body.done());
writeFileSync(join(out, 'props.raw'), b.done());
console.log('models', modelBin.length, 'verts', verts, (b.n / 1e6).toFixed(2) + ' MB', mats.list.join(' '));
