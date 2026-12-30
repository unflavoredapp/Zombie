// The soldiers and how they move, as the current version has them, written down once: their meshes (four fineness each), their pictures, their
// bones, and every gait, stance, aim, reload, blow and fall as the turns of those bones, frame by frame, with where the weapon in their hands is.
// usage: node native/tools/bodies.mjs <out dir>
import './hook.mjs';
import '../../scripts/clip/dom-stub.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { Bin } from './bin.mjs';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

globalThis.document.createElementNS ||= () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} });
const THREE = await import('three');
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const jpgs = [];
GLTFLoader.prototype.loadAsync = function (u) {
  const b = readFileSync(fileURLToPath(u)), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), v = j.bufferViews[j.images[0].bufferView], at = 28 + jl + (v.byteOffset || 0);
  jpgs.push(Buffer.from(b.subarray(at, at + v.byteLength)));
  this.register(() => ({ name: 'none', loadTexture: () => Promise.resolve(new THREE.Texture()) }));
  return new Promise((ok, no) => this.parse(buf, '', ok, no));
};
const S = await import('../../client/render/models/soldiers.js');
await S.loadSoldiers();
if (!S.soldiersReady()) throw new Error('no soldiers');
const { createSurvivor } = await import('../../client/render/models/characters.js');
const { ITEM, WEAPONS } = await import('../../shared/defs.js');
const out = process.argv[2];
const b = new Bin();
b.raw(Buffer.from('OGBD'));

// ---------------------------------------------------------------- the bones
const rig0 = S.soldierRig(0);
const make = () => createSurvivor(3, 0)._inst;
const one = make();
const NB = one.nb;
b.u32(NB);
const names = [];
for (const [n, i] of rig0.names) names[i] = n;
one.object.updateMatrixWorld(true);
for (let i = 0; i < NB; i++) {
  const o = one.bones[i], p = one.bones.indexOf(o.parent), inv = one.skeleton.boneInverses[i].elements;
  b.str(names[i] || `b${i}`).i32(p).f32(o.position.x, o.position.y, o.position.z).f32(-inv[12], -inv[13], -inv[14]);
}
// ---------------------------------------------------------------- the meshes
await MeshoptSimplifier.ready;
b.u32(3);
for (let k = 0; k < 3; k++) {
  const r = S.soldierRig(k), g = r.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
  const n = P.count, own = Uint32Array.from(g.index.array.slice(r.parts[0][0], r.parts[0][0] + r.parts[0][1])), far = Uint32Array.from(g.index.array.slice(r.parts[2][0], r.parts[2][0] + r.parts[2][1]));
  b.u32(n);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3);
    b.f32(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), U.getX(i), U.getY(i));
    const w = [0, 1, 2, 3].map((q) => W.getComponent(i, q)), t = w.reduce((a, c) => a + c, 0) || 1;
    for (let q = 0; q < 4; q++) b.u8(J.getComponent(i, q));
    for (let q = 0; q < 4; q++) b.f32(w[q] / t);
  }
  const mid = MeshoptSimplifier.simplify(own, pos, 3, 9000 * 3, 0.05)[0], least = MeshoptSimplifier.simplify(far, pos, 3, 1400 * 3, 0.2, ['LockBorder'])[0];
  // (and far off, where the big war is fought: about as many as a finger has joints, and hardly any)
  const small = MeshoptSimplifier.simplifySloppy(Uint32Array.from(far), pos, 3, null, 620 * 3, 1)[0], dot = MeshoptSimplifier.simplifySloppy(Uint32Array.from(far), pos, 3, null, 190 * 3, 1)[0];
  const lists = [own, mid, far, least, small, dot];
  b.u32(lists.length);
  for (const l of lists) b.list(Uint32Array.from(l));
  console.log('soldier', k, 'corners', n, 'triangles', lists.map((l) => l.length / 3).join(' '));
  writeFileSync(join(out, `soldier${k}.jpg`), jpgs[k]);
}
// ---------------------------------------------------------------- how they move
const DT = 1 / 60;
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
let time = 0;
const clips = [];
function frame(I) {
  I.object.updateMatrixWorld(true);
  const f = { root: I.bones[1].position.toArray(), rq: I.bones[1].quaternion.toArray(), q: [], gun: [0, 0, 0, 0, 0, 0, 1] };
  for (const o of I.bones) f.q.push(o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w);
  if (I.weapon) {
    m1.copy(I.bones[15].matrixWorld).invert().multiply(I.weapon.matrixWorld).decompose(v, q, sc);
    f.gun = [v.x, v.y, v.z, q.x, q.y, q.z, q.w];
  }
  void m2;
  return f;
}
const base = { onGround: true, speed: 0, pitch: 0 };
function step(I, s, f = 0, r = 0, dt = DT) {
  time += dt;
  I.object.position.x += r * dt;
  I.object.position.z -= f * dt;
  I._seen = true;
  I.near = true;
  I.update(dt, { ...base, ...s, speed: Math.hypot(f, r), time });
}
const run = (I, secs, s, f, r) => { for (let i = 0; i < secs / DT; i++) step(I, s, f, r); };
const add = (item, name, secs, F) => clips.push({ item, name, secs, F });
// one turn of the legs, in n pictures
function cycle(I, s, f, r, n) {
  run(I, 1.6, s, f, r);
  const F = [], TAU = Math.PI * 2, back = () => I.mBack;
  // (from where the phase next comes round)
  let last = I.phase;
  for (let i = 0; i < 600; i++) { step(I, s, f, r, DT / 4); const a = Math.floor(last / TAU), c = Math.floor(I.phase / TAU); last = I.phase; if (a !== c) break; }
  const from = last;
  let t = 0, k = 0;
  const t0 = time;
  while (k < n && t < 4000) {
    const want = from + (back() * TAU * k) / n;
    if (back() > 0 ? I.phase >= want : I.phase <= want) { F.push(frame(I)); k++; continue; }
    step(I, s, f, r, DT / 6);
    t++;
  }
  return { F, secs: (time - t0) * (n / Math.max(1, n - 1)), back: back() };
}
const fresh = (item) => { const I = make(); I.setWeapon(item); I.object.rotation.y = 0; run(I, 1, {}, 0, 0); return I; };
// ---- whichever weapon it is: the legs
{
  const I = fresh(ITEM.AK47);
  const F = [];
  for (let i = 0; i < 40; i++) { F.push(frame(I)); run(I, 0.1, {}, 0, 0); }
  add(0, 'stand', 4, F);
  const dirs = 8;
  for (let d = 0; d < dirs; d++) {
    const a = (d * Math.PI * 2) / dirs, f = Math.cos(a), r = Math.sin(a);
    for (const [name, sp, s] of [['walk', 4.6, {}], ['sneak', 2.8, { crouch: true }], ['slow', 2.4, {}]]) { const c = cycle(I, s, f * sp, r * sp, 16); add(0, `${name}${d}`, c.secs * c.back, c.F); }
  }
  for (const [d, a] of [[0, 0], [1, 0.6], [7, -0.6]]) { const c = cycle(I, { sprint: true }, Math.cos(a) * 7.5, Math.sin(a) * 7.5, 16); add(0, `run${d}`, c.secs * c.back, c.F); }
  for (const [d, f] of [[0, 1], [4, -1]]) { const c = cycle(I, { prone: true }, f * 1.5, 0, 16); add(0, `crawl${d}`, c.secs * c.back, c.F); }
  run(I, 2, { crouch: true }, 0, 0), add(0, 'kneel', 0, [frame(I)]);
  run(I, 2, { prone: true }, 0, 0), add(0, 'lie', 0, [frame(I)]);
  run(I, 1.5, {}, 0, 0);
  run(I, 1.2, { onGround: false }, 3, 0), add(0, 'air', 0, [frame(I)]);
  run(I, 1.5, {}, 0, 0);
  run(I, 1.2, { crouch: true }, 8, 0), add(0, 'slide', 0, [frame(I)]);
  I.setWeapon(0);
  run(I, 2, { swim: true }, 0, 0);
  { const G = []; for (let i = 0; i < 32; i++) { G.push(frame(I)); run(I, 0.1, { swim: true }, 0, 0); } add(0, 'tread', 3.2, G); }
  run(I, 1, { swim: true }, 2, 0);
  { const G = []; for (let i = 0; i < 32; i++) { G.push(frame(I)); run(I, 0.066, { swim: true }, 2, 0); } add(0, 'swim', 2.1, G); }
}
// ---- falls
{
  const kinds = [['back', 0, 1, 1.6, 1.3, false], ['face', 0, -1, 1.6, 1.3, false], ['head', 0, 1, 1, 1.7, true], ['left', 1, 0.25, 1.8, 1.2, false], ['right', -1, 0.25, 1.8, 1.2, false], ['blown', 0, 1, 4, 1.1, false]];
  for (const [name, dx, dz, power, up, head] of kinds) {
    const I = fresh(ITEM.AK47);
    I.struck(dx, dz, power, up, head, true);
    const F = [];
    for (let i = 0; i <= 54; i++) { F.push(frame(I)); step(I, { dead: true }); step(I, { dead: true }); }
    add(0, `dead_${name}`, 1.8, F);
  }
}
// ---- what each weapon does to the arms
const held = { AK47: 1, M4A1: 1, MP5: 1, SHOTGUN: 1, DB_SHOTGUN: 1, HUNTING_RIFLE: 1, CROSSBOW: 1, AA12: 1, SAK21: 1, HONEY_BADGER: 1, H6: 1, PISTOL: 1, REVOLVER: 1, DEAGLE: 1, G34: 1, RPG: 1, AT_RIFLE: 1, KNIFE: 2, BAT: 2, MACHETE: 2, SPIKED_BAT: 2, FISTS: 2, NUNCHAKU: 2, GRENADE: 3, MOLOTOV: 3, PIPEBOMB: 3, CLAYMORE: 3, BETTY: 3, HP_SHOT: 4, SP_SHOT: 4 };
for (const [key, kind] of Object.entries(held)) {
  const item = ITEM[key];
  if (!item) { console.log('no', key); continue; }
  const I = fresh(item);
  for (const [name, s, ps] of [['aim', {}, [-1.3, -0.95, -0.6, -0.3, 0, 0.3, 0.6, 0.95, 1.3]], ['aimlow', { crouch: true }, [-1.3, -0.95, -0.6, -0.3, 0, 0.3, 0.6, 0.95, 1.3]], ['aimlie', { prone: true }, [-0.4, -0.2, 0, 0.25, 0.5]]]) {
    const F = [];
    for (const p of ps) { run(I, F.length ? 0.7 : 1.6, { ...s, pitch: p }, 0, 0); F.push(frame(I)); }
    add(item, name, 0, F);
  }
  run(I, 1, {}, 0, 0);
  { const c = cycle(I, { sprint: true }, 7.5, 0, 16); add(item, 'run', c.secs, c.F); }
  run(I, 1, {}, 0, 0);
  if (kind === 1) {
    I.fire();
    const F = [];
    for (let i = 0; i <= 12; i++) { F.push(frame(I)); step(I, {}); }
    add(item, 'fire', 0.2, F);
    run(I, 1, {}, 0, 0);
    const secs = WEAPONS[item]?.reload || 2, G = [], each = WEAPONS[item]?.reloadEach;
    const all = each ? Math.max(secs * 2, 1.2) : secs;
    for (let i = 0; i <= all * 30; i++) { G.push(frame(I)); step(I, { reloading: true }), step(I, { reloading: true }); }
    add(item, 'reload', all, G);
    run(I, 1, {}, 0, 0);
  }
  if (kind !== 4) {
    for (const [name, go] of kind === 3 ? [['throw', () => I.throwAnim()], ['set', () => I.setDown()]] : [['blow', () => I.melee()], ['blow2', () => I.melee()]]) {
      go();
      const F = [];
      for (let i = 0; i <= (name === 'set' ? 36 : 20); i++) { F.push(frame(I)); step(I, {}), step(I, {}); }
      add(item, name, (F.length - 1) / 30, F);
      run(I, 1, {}, 0, 0);
    }
  }
}
b.u32(clips.length);
let frames = 0;
for (const c of clips) {
  b.i32(c.item).str(c.name).f32(c.secs).u32(c.F.length);
  for (const f of c.F) { b.f32(...f.root).f32(...f.gun); for (const x of f.q) b.u16(Math.round(Math.max(-1, Math.min(1, x)) * 32767) & 0xffff); }
  frames += c.F.length;
}
writeFileSync(join(out, 'bodies.raw'), b.done());
console.log(clips.length, 'clips,', frames, 'frames,', NB, 'bones,', (b.n / 1e6).toFixed(2), 'MB');
