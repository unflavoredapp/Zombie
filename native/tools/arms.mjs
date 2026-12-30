// Everything a player holds, and the arms that hold it, as the current version draws and moves them, written down once: each weapon's parts, the
// hand and its joints, and every reload, blow and throw frame by frame (where the gun is, its parts, both hands, both elbows).
// usage: node native/tools/arms.mjs <out dir>
import './hook.mjs';
import '../../scripts/clip/dom-stub.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Bin, Names } from './bin.mjs';

const THREE = await import('three');
const hm = await import('../../client/render/models/weapons/handmodel.js');
const file = readFileSync(new URL('../../client/assets/hands/hand.glb', import.meta.url));
hm.useHand(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const W = await import('../../client/render/models/weapons.js');
const { VM } = await import('../../client/render/models/weapons/index.js');
const { ITEM, WEAPONS } = await import('../../shared/defs.js');
const { WEAPON_LIST } = await import('../../shared/weapons/index.js');
const { fitView, loose } = await import('../../client/render/models/fittings.js');
const { PARTS, PART_SLOTS, goesOn, packParts } = await import('../../shared/attach.js');
const { SKINS } = await import('../../shared/defs/mods.js');
const pvp = await import('../../shared/pvp.js');
const out = process.argv[2];

const REGION = ['gun_wood', 'gun_walnut', 'gun_metal', 'gun_steel', 'gun_polymer', 'gun_tape', 'gun_rust', 'gun_glass', 'gun_rag', 'gun_leather', 'gun_ash', 'gun_blood', 'gun_skin', 'gun_sleeve', 'gun_glove', 'gun_plain'];
const regionAt = (u, v) => Math.min(3, Math.max(0, Math.floor(u * 4))) + 4 * (3 - Math.min(3, Math.max(0, Math.floor(v * 4))));
const body = new Bin();
let tris = 0;
// a mesh: its corners with where, which way, what of, what colour; three at a time
// (paint: what it is of and its colour, where its corners do not say)
function mesh(g, move = null, paint = null) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, G = g.attributes.aGlow;
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: P.count }, (_, i) => i);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), nm = move && new THREE.Matrix3().getNormalMatrix(move);
  body.u32(P.count).u32(idx.length);
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i), q.fromBufferAttribute(N, i);
    if (move) p.applyMatrix4(move), q.applyMatrix3(nm).normalize();
    body.f32(p.x, p.y, p.z, q.x, q.y, q.z);
    if (paint) body.f32(...paint.color, paint.glow).u32(paint.region);
    else body.f32(C ? C.getX(i) : 1, C ? C.getY(i) : 1, C ? C.getZ(i) : 1).f32(G ? G.getX(i) : 0).u32(U ? regionAt(U.getX(i), U.getY(i)) : 15);
  }
  body.raw(Uint32Array.from(idx));
  tris += idx.length / 3;
}
// ---------------------------------------------------------------- how hands are bent
const poses = [], poseAt = new Map();
function poseOf(g) {
  return digitsAt(g.userData.digits);
}
function digitsAt(d) {
  if (!d) return -1;
  const key = JSON.stringify(d.map((D) => [D.J.map((a) => a.map((v) => +v.toFixed(5))), D.back.map((a) => a.map((v) => +v.toFixed(4)))]));
  let k = poseAt.get(key);
  if (k === undefined) {
    poseAt.set(key, (k = poses.length));
    poses.push(hm.handBones(d).M.map((m) => m.elements));
  }
  return k;
}
// ---------------------------------------------------------------- the arms at work
const vm = new W.ViewModel();
const inv = new THREE.Matrix4(), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
const rel = (o) => (m4.multiplyMatrices(inv, o.matrixWorld).decompose(v3, qt, sc), [v3.x, v3.y, v3.z, qt.x, qt.y, qt.z, qt.w]);
function shot(names) {
  vm.group.updateMatrixWorld(true);
  inv.copy(vm.sway.matrixWorld).invert();
  const f = { root: vm.cur ? rel(vm.weaponRoot) : [0, 0, 0, 0, 0, 0, 1], parts: [], arms: [] };
  if (vm.cur) for (const n of names) {
    const o = vm.cur.parts[n];
    const b = o.userData.base || { x: 0, y: 0, z: 0 };
    f.parts.push([o.visible && vm.cur.root.visible ? 1 : 0, o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w]);
    void b;
  }
  for (const a of [vm.armR, vm.armL]) {
    const h = a.sets.normal.hands[a.pose];
    const on = a.visible && a.style === 'normal' && h?.visible;
    const e = rel(a.elbow);
    f.arms.push([on ? poseOf(h.geometry) : -1, ...(h ? rel(h) : [0, 0, 0, 0, 0, 0, 1]), e[0], e[1], e[2]]);
  }
  return f;
}
const FPS = 60, DT = 1 / FPS;
const still = { time: 0, speed: 0, onGround: true, loaded: true };
const step = (o = {}) => vm.update(DT, { ...still, ...o });
const clips = [];
function record(item, name, secs, names, o = {}, go = null) {
  if (go) go();
  const F = [];
  const n = Math.round(secs * FPS);
  for (let i = 0; i <= n; i++) { step(typeof o === 'function' ? o(i / n) : o); F.push(shot(names)); }
  clips.push({ item, name, secs, F });
}
const settle = (o = {}, n = 90) => { for (let i = 0; i < n; i++) step(o); };

const names = {};
for (const [k, v] of Object.entries(ITEM)) names[v] ??= k;
const all = Object.keys(VM).map(Number);
const meta = [];
body.u32(all.length);
for (const id of all) {
  const cfg = VM[id];
  vm.setItem(id, { instant: true });
  const cur = vm.cur;
  const key = names[id];
  const partNames = cur ? Object.keys(cur.parts) : [];
  body.str(key).u32(id).u32(partNames.length);
  for (const n of partNames) { const b = cur.parts[n].userData.base; body.str(n).f32(b.x, b.y, b.z); mesh(cur.parts[n].geometry); }
  // as others see it
  const w = W.createWorldWeapon(id);
  w.updateMatrixWorld(true);
  const wm = [];
  w.traverse((o) => { if (o.isMesh && o.geometry?.attributes.position) wm.push(o); });
  body.u32(wm.length);
  for (const o of wm) mesh(o.geometry, o.matrixWorld);
  const M = cur?.meta || {}, P = (v) => (v ? [v.x, v.y, v.z] : null);
  meta.push({ key, id, name: undefined, kind: cfg.kind, cfg: { ...cfg, rGrip: cfg.rGrip && { p: cfg.rGrip.p, q: cfg.rGrip.q && [cfg.rGrip.q.x, cfg.rGrip.q.y, cfg.rGrip.q.z, cfg.rGrip.q.w] }, lGrip: undefined, poleL: P(cfg.poleL), poleR: P(cfg.poleR), swingPoleL: undefined }, muzzle: P(M.muzzle), leftHand: P(M.leftHand), sight: P(M.sight), eject: P(M.eject), magAt: P(M.mag), parts: partNames });
  if (!cur && !cfg.fists) continue;
  // ---- its clips. (Its kick is worked out as it is played: left out here)
  const kick = cfg.recoil;
  if (kick) cfg.recoil = { z: 0, rx: 0, ry: 0 };
  const def = WEAPONS[id];
  const gun = cfg.kind === 'rifle' || cfg.kind === 'shotgun' || cfg.kind === 'pistol';
  settle();
  record(id, 'idle', 0, partNames);
  if (cfg.nunchaku) { if (kick) cfg.recoil = kick; continue; }
  if (gun) {
    record(id, 'fire', cfg.bolt || cfg.kind === 'shotgun' ? 1 : 0.35, partNames, {}, () => vm.fire());
    settle();
    const each = !!def?.reloadEach, secs = def?.reload || 2;
    if (each) {
      record(id, 'shell1', secs, partNames, {}, () => vm.reload(secs, true));
      record(id, 'shell', secs, partNames, {}, () => vm.reload(secs, true));
      record(id, 'shut', 0.5, partNames);
    } else {
      record(id, 'reload', secs, partNames, {}, () => vm.reload(secs, false));
      record(id, 'after', 0.35, partNames);
      settle();
      // ...and from empty
      vm.fire();
      settle({ loaded: false }, 40);
      record(id, 'dry', 0, partNames, { loaded: false });
      record(id, 'reload0', secs, partNames, (u) => ({ loaded: u > 0.97 }), () => vm.reload(secs, false));
      record(id, 'after0', 0.35, partNames);
    }
    settle();
    record(id, 'butt', 0.55, partNames, {}, () => vm.melee(false));
  } else if (cfg.fists) {
    record(id, 'blow', 0.42, partNames, {}, () => vm.melee(false));
    settle();
    vm.melee(false);
    settle();
    record(id, 'blow2', 0.42, partNames, {}, () => vm.melee(false));
    settle();
    record(id, 'heavy', 0.64, partNames, {}, () => vm.melee(true));
  } else if (cfg.kind === 'melee') {
    record(id, 'blow', 0.68, partNames, {}, () => vm.melee(false));
    settle();
    record(id, 'heavy', 0.7, partNames, {}, () => vm.melee(true));
  } else if (cfg.kind === 'throw') {
    record(id, 'throw', cfg.set ? 1.32 : 1.17, partNames, {}, () => vm.throwItem());
  }
  settle();
  if (kick) cfg.recoil = kick;
}
// ---------------------------------------------------------------- the injector (red for health, blue for wind), and plates
const things = [];
const useful = (o) => o && o.isMesh;
for (const [name, shotN, item] of [['HP_SHOT', 1, ITEM.HP_SHOT], ['SP_SHOT', 2, ITEM.SP_SHOT]]) {
  vm.setItem(ITEM.PISTOL, { instant: true });
  settle();
  vm.holdShot(shotN);
  settle();
  const list = [];
  vm.kit.traverse((o) => { if (useful(o)) list.push(o); });
  const F = [];
  const grab = () => {
    vm.group.updateMatrixWorld(true);
    inv.copy(vm.sway.matrixWorld).invert();
    const arms = [vm.armR, vm.armL].map((a) => { const h = a.sets.normal.hands[a.pose]; const e = rel(a.elbow); return [a.visible && h?.visible ? poseOf(h.geometry) : -1, ...(h ? rel(h) : [0, 0, 0, 0, 0, 0, 1]), e[0], e[1], e[2]]; });
    let vis = (o) => { for (let q = o; q && q !== vm.sway; q = q.parent) if (!q.visible) return false; return true; };
    return { root: [0, 0, 0, 0, 0, 0, 1], parts: list.map((o) => [vis(o) ? 1 : 0, ...rel(o), ...(m4.multiplyMatrices(inv, o.matrixWorld).decompose(v3, qt, sc), [sc.x, sc.y, sc.z])]), arms };
  };
  const first = grab();
  clips.push({ item: -1, name: `${name}_hold`, secs: 0, F: [first], sized: true });
  const dur = 1.6;
  vm.useItem(dur, item);
  for (let i = 0; i <= Math.round((dur + 0.35) * FPS); i++) { step(); F.push(grab()); }
  clips.push({ item: -1, name: `${name}_use`, secs: dur + 0.35, F, sized: true });
  things.push({ name, list });
  vm.holdShot(0);
  settle();
}
{  // a claymore as it stands: its legs apart
  const g = W.createSetClaymore(), list = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => { if (useful(o)) list.push(o); });
  things.push({ name: 'CLAYMORE_SET', list, stood: true });
}
// ---------------------------------------------------------------- the bomb: its parts, and the two hands on it (one holds it, one types)
let c4;
{
  const C = await import('../../client/render/models/c4pack.js');
  const { poseDigits } = await import('../../client/render/models/weapons/hands.js');
  const { BOMB_POSES: P } = await import('../../client/render/models/bombhands.js');
  const { handQ } = await import('../../client/render/models/weapons/parts.js');
  const plain = { vertexColors: true, transparent: false }, S = C.packShapes();
  const add = (name, geometry) => things.push({ name, list: [{ geometry, material: plain }] });
  add('C4_BODY', S.body); add('C4_LCD', S.lcd); add('C4_LAMP', S.lamp);
  S.keys.forEach((g, k) => add(`C4_K${k}`, g));
  for (const [ch, g] of Object.entries(S.letters)) add(`C4_L${ch}`, g);
  // where the end of the forefinger is, from the wrist, in the hand's own space
  const tip = (pose) => { const i = poseDigits(pose)[1]; return new THREE.Vector3(i.J[3][0] - i.back[2][0] * 0.0055, i.J[3][1] - i.back[2][1] * 0.0055 - 0.004, i.J[3][2]); };
  const q4 = (q) => [q.x, q.y, q.z, q.w], hand = (pose, side, f, n) => ({ pose: digitsAt(poseDigits(pose)), q: q4(handQ(side, f, n)) });
  // the right: from the lower right, its forefinger down onto the keys. The left: along the pack's side, the thumb up over its edge
  const F = [-0.46, -0.66, -0.6], N = [-0.3, -0.62, 0.72];
  const typing = (pose) => ({ ...hand(pose, 1, F, N), tip: tip(pose).applyQuaternion(handQ(1, F, N)).toArray() });
  const hold = { curl: [[0.3, 0.42, 0.28], [0.3, 0.44, 0.3], [0.34, 0.46, 0.3], [0.4, 0.5, 0.32]], spread: 0.03, thumb: [[-0.5, -0.5, -0.71], [-0.86, -0.46, -0.22]], center: [-0.026, -0.095, 0] };
  const LF = [0.2, -0.22, -0.96], LN = [0.93, -0.32, 0.18], lq = handQ(-1, LF, LN), at = new THREE.Vector3(-C.PACK.W / 2 - 0.004, 0.026, 0.004);
  const lw = at.clone().sub(new THREE.Vector3(-hold.center[0], hold.center[1], hold.center[2]).applyQuaternion(lq));
  c4 = { keys: Array.from({ length: 12 }, (_, k) => C.keyAt(k)), line: C.LINE, size: C.PACK, point: typing(P.point), press: typing(P.press), left: { ...hand(hold, -1, LF, LN), p: lw.toArray() }, flat: { pose: digitsAt(poseDigits(P.flat)) } };
}
body.u32(things.length);
for (const t of things) {
  body.str(t.name).u32(t.list.length);
  for (const o of t.list) { const m = o.material, c = m.vertexColors ? new THREE.Color(1, 1, 1) : m.color || new THREE.Color(1, 1, 1); body.f32(c.r, c.g, c.b).u8(m.vertexColors ? 1 : 0).u8(m.transparent ? 1 : 0).u16(0); mesh(o.geometry, t.stood ? o.matrixWorld : null); }
}
// ---------------------------------------------------------------- arms and hand
for (const a of [vm.armR, vm.armL]) { mesh(a.sets.normal.upper.geometry); mesh(a.sets.normal.fore.geometry); }
{
  const { P, N, joints, W: wt, index } = hm.handData();
  const g = hm.poseHand((() => { for (const h of Object.values(vm.armR.sets.normal.hands)) if (h.geometry.userData.digits) return h.geometry.userData.digits; })(), 1), info = g.attributes.aHand.array, fat = g.userData.fat;
  const n = P.length / 3;
  body.u32(n).u32(index.length);
  for (let i = 0; i < n; i++) {
    body.f32(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], fat[i], info[i * 3], info[i * 3 + 1], info[i * 3 + 2]);
    for (let k = 0; k < 4; k++) body.u8(joints[i * 4 + k]);
    for (let k = 0; k < 4; k++) body.f32(wt[i * 4 + k]);
  }
  body.raw(Uint32Array.from(index));
}
// (how its nodes are joined, for whoever bends it further)
body.u32(poses.length);
for (const p of poses) for (const e of p) body.f32(e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], e[12], e[13], e[14]);
body.u32(clips.length);
let frames = 0;
for (const c of clips) {
  const np = c.F[0].parts.length;
  body.i32(c.item).str(c.name).f32(c.secs).u32(c.F.length).u32(np).u8(c.sized ? 1 : 0);
  for (const f of c.F) {
    body.f32(...f.root);
    for (const p of f.parts) body.f32(...p);
    for (const a of f.arms) body.i32(a[0]).f32(...a.slice(1));
  }
  frames += c.F.length;
}
// ---------------------------------------------------------------- what goes on the guns: sights, muzzles, grips, magazines, a torch
// (kind 0 solid, 1 clear glass, 2 what shines in a sight while it is looked through)
function paintOf(m) {
  const c = m.color, basic = m.isMeshBasicMaterial, s = m.shininess || 0;
  if (m.transparent && !basic) return { kind: 1, color: [1, 1, 1], glow: 0, region: 7 };
  if (basic && c.r > 0.5 && c.g < 0.3) return { kind: 0, color: [c.r, c.g, c.b], glow: 6, region: 15 };
  if (basic && c.r > 0.5) return { kind: 0, color: [c.r, c.g, c.b], glow: 0.4, region: 15 };
  if (basic) return { kind: 0, color: [0.004, 0.004, 0.004], glow: 0, region: 15 };
  if (s === 60) return { kind: 0, color: [0.9, 0.92, 0.95], glow: 0, region: 3 };
  if (s === 46) return { kind: 0, color: [0.8, 0.82, 0.88], glow: 0, region: 2 };
  if (s === 120) return { kind: 0, color: [0.05, 0.08, 0.13], glow: 0, region: 7 };
  return { kind: 0, color: [0.55, 0.55, 0.57], glow: 0, region: 4 };
}
function group(g, lit) {
  const all = [];
  const keep = g.parent, was = g.matrix.clone();
  g.updateMatrixWorld(true);
  const base = new THREE.Matrix4().copy(keep ? keep.matrixWorld : new THREE.Matrix4()).invert();
  const shines = (o) => { for (let q = o; q && q !== g; q = q.parent) if ((lit || []).includes(q)) return true; return false; };
  g.traverse((o) => { if (o.isMesh) all.push([o, shines(o)]); });
  body.u32(all.length);
  for (const [o, on] of all) {
    const p = on ? { kind: 2, color: [1, 0.07, 0.03], glow: o.material.opacity < 0.5 ? 3 : 14, region: 15 } : paintOf(o.material);
    body.u8(p.kind);
    mesh(o.geometry, m4.multiplyMatrices(base, o.matrixWorld).clone(), p);
  }
  void was;
}
{
  const guns = all.filter((id) => ['rifle', 'shotgun', 'pistol'].includes(VM[id].kind));
  body.u32(guns.length);
  for (const id of guns) {
    vm.setItem(id, { instant: true });
    const v = vm.cur, on = [];
    const partOf = (o) => Object.keys(v.parts).find((n) => v.parts[n] === o) || '';
    v.root.updateMatrixWorld(true);
    let at = null;
    for (const slot of PART_SLOTS) for (let k = 1; k < PARTS[slot].length; k++) {
      if (!goesOn(id, slot, k)) continue;
      const bits = packParts({ optic: 0, muzzle: 0, grip: 0, mag: 0, [slot]: k });
      const fit = (slot === 'optic' ? 1 : 0) | (slot === 'muzzle' && k === 1 ? 4 : 0) | (bits << 8);
      const r = fitView(v, fit, 0);
      if (r) at = r;
      const f = v.fittings;
      const g = slot === 'optic' ? (k === 1 ? f.dot : f.hung[`optic${k}`]) : slot === 'muzzle' && k === 1 ? f.can : f.hung[slot + k];
      if (g) on.push([slot, k, g]);
    }
    if (v.meta.muzzle) { fitView(v, 8, 0); on.push(['light', 1, v.fittings.torch]); }
    const f = v.fittings, cut = at ? Object.keys(f.cut).filter((n) => f.cut[n] !== f.plain[n]) : [];
    body.u32(id).f32(at ? 1 : 0, at?.y || 0, at?.z || 0, at?.view || 0).u32(cut.length);
    for (const n of cut) { body.str(n); mesh(f.cut[n]); }
    body.u32(on.length);
    for (const [slot, k, g] of on) { body.str(slot).u32(k).str(partOf(g.parent)); group(g, g.userData.lit); }
    fitView(v, 0, 0);
  }
  // ...and each by itself, for the shop
  const shown = [];
  for (const slot of PART_SLOTS) for (let k = 1; k < PARTS[slot].length; k++) shown.push([slot, k]);
  shown.push(['light', 1]);
  body.u32(shown.length);
  for (const [slot, k] of shown) { const h = new THREE.Group(); h.add(loose(slot, k)); body.str(slot).u32(k); group(h.children[0]); }
}
const b = new Bin();
const json = JSON.stringify({
  c4,
  parts: PARTS, takes: Object.fromEntries(all.map((id) => [id, Object.fromEntries(PART_SLOTS.map((s) => [s, PARTS[s].map((_, k) => k).filter((k) => goesOn(id, s, k))]))])),
  skins: Object.entries(SKINS).map(([id, s]) => ({ id: +id, key: names[id], camo: s.camo, color: s.color })),
  pvp: Object.fromEntries(Object.entries(pvp).filter(([, v]) => typeof v !== 'function').map(([k, v]) => [k, v instanceof Set ? [...v] : v instanceof Map ? [...v] : v])),
   weapons: meta, stats: Object.fromEntries(all.map((id) => [id, WEAPONS[id] || null])), names: Object.fromEntries(WEAPON_LIST.map((w) => [w.id, w.def.name])), list: WEAPON_LIST.map((w) => ({ id: w.id, key: w.key, name: w.def.name, desc: w.def.desc, hole: w.hole, shotSound: w.shotSound })), region: REGION });
b.raw(Buffer.from('OGAR')).text(json).raw(body.done());
writeFileSync(join(out, 'arms.raw'), b.done());
console.log(all.length, 'things held,', tris, 'triangles,', clips.length, 'clips,', frames, 'frames,', poses.length, 'ways a hand is bent,', (b.n / 1e6).toFixed(2), 'MB');
