// Draws the profile pictures and the calling cards (shared/pvp.js PICS, CARDS, in their order) from models: the game's own soldiers and guns, and
// free ones that are not kept here, only what is made of them is (client/ui/art/CREDITS.md says whose they are and where to get them again).
// scripts/bake-cards.mjs keeps them as files in client/ui/art.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSurvivor } from '../render/models/characters.js';
import { loadSoldiers } from '../render/models/soldiers.js';
import { gunOnShow } from '../render/models/weapons.js';
import { fitView } from '../render/models/fittings.js';
import { createProjectile } from '../render/models/misc.js';
import { ITEM, PROJ } from '../../shared/defs.js';
const q = new URLSearchParams(location.search), SRC = q.get('src'), only = q.get('only')?.split(',');
const out = (window.out = {});
const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
R.toneMapping = THREE.ACESFilmicToneMapping;
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
const G = new GLTFLoader(), V = (...a) => new THREE.Vector3(...a);
const get = async (p) => (await G.loadAsync(`/@fs${SRC}/${p}`)).scene;
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
// something to shine: a soft box over it, a strip either side
const env = (() => {
  const s = new THREE.Scene(), P = new THREE.PMREMGenerator(R), wall = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: 0x20242a, side: THREE.BackSide }));
  const strip = (x, y, z, w, h, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide })); m.position.set(x, y, z), m.lookAt(0, 0, 0), s.add(m); };
  s.add(wall), strip(0, 9, 4, 9, 5, 7), strip(-9, 2, 3, 2, 9, 5), strip(9, 2, -2, 2, 9, 6), strip(0, -8, 5, 8, 3, 0.7);
  return P.fromScene(s, 0.03).texture;
})();
function stage() {
  const S = new THREE.Scene();
  S.environment = env;
  S.environmentIntensity = 0.55;
  return S;
}
const light = (S, color, k, x, y, z, shadow) => {
  const l = new THREE.DirectionalLight(color, k);
  l.position.set(x, y, z);
  if (shadow) (l.castShadow = true), l.shadow.mapSize.set(2048, 2048), Object.assign(l.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 60 }), (l.shadow.bias = -0.0006), (l.shadow.normalBias = 0.02);
  S.add(l, l.target);
  return l;
};
const shade = (o) => (o.traverse((m) => m.isMesh && ((m.castShadow = m.receiveShadow = true), (m.frustumCulled = false))), o);
const bounds = (o) => { const b = new THREE.Box3(), v = V(); o.updateMatrixWorld(true); o.traverse((m) => { const P = m.visible && m.isMesh && m.geometry.attributes.position; if (P) for (let i = 0; i < P.count; i += 2) b.expandByPoint((m.isSkinnedMesh ? m.getVertexPosition(i, v) : v.fromBufferAttribute(P, i)).applyMatrix4(m.matrixWorld)); }); return b; };
// the drawing over a painted ground, with what is put on after: glow, sparks, dark edges
function keep(name, S, C, w, h, back, over) {
  R.setSize(w * 2, h * 2);
  C.aspect = w / h;
  C.updateProjectionMatrix();
  R.setClearColor(0, 0);
  R.render(S, C);
  const cv = document.createElement('canvas');
  cv.width = w, cv.height = h;
  const g = cv.getContext('2d');
  g.imageSmoothingQuality = 'high';
  back(g, w, h);
  g.drawImage(R.domElement, 0, 0, w, h);
  over?.(g, w, h);
  out[name] = cv.toDataURL('image/webp', 0.86);
}
const ground = (a, b, c = '#07080a', at = [0.5, 0.4]) => (g, w, h) => {
  const r = g.createRadialGradient(w * at[0], h * at[1], 0, w * at[0], h * at[1], Math.max(w, h) * 0.75);
  r.addColorStop(0, a), r.addColorStop(0.5, b), r.addColorStop(1, c);
  g.fillStyle = r, g.fillRect(0, 0, w, h);
};
const glow = (g, x, y, r, c, k = 1) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c), q.addColorStop(1, 'rgba(0,0,0,0)'); g.save(), (g.globalCompositeOperation = 'lighter'), (g.globalAlpha = k), (g.fillStyle = q), g.fillRect(x - r, y - r, r * 2, r * 2), g.restore(); };
const edges = (g, w, h, k = 0.55) => { const q = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.56); q.addColorStop(0, 'rgba(0,0,0,0)'), q.addColorStop(1, `rgba(0,0,0,${k})`); g.fillStyle = q, g.fillRect(0, 0, w, h); };
const rays = (g, w, h, c, n, x = w / 2, y = h / 2, turn = 0) => { g.save(), g.translate(x, y), (g.fillStyle = c); for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI * 2, d = Math.PI / n / 2, r = Math.hypot(w, h); g.beginPath(), g.moveTo(0, 0), g.lineTo(Math.cos(a - d) * r, Math.sin(a - d) * r), g.lineTo(Math.cos(a + d) * r, Math.sin(a + d) * r), g.fill(); } g.restore(); };
const sparks = (g, w, h, n, c, from = 0.4) => { g.save(), (g.globalCompositeOperation = 'lighter'); for (let i = 0; i < n; i++) { const x = rnd() * w, y = h * (from + rnd() * (1 - from)), r = 0.6 + rnd() ** 3 * 3.4; glow(g, x, y, r * 4, c, 0.8), (g.fillStyle = '#fff2cf'), g.beginPath(), g.arc(x, y, r * 0.45, 0, 7), g.fill(); } g.restore(); };

// ---- a soldier, posed
await loadSoldiers();
function soldier(id, look, st = {}, item = ITEM.AK47) {
  const sv = createSurvivor(id, look);
  sv.setWeapon(item);
  for (let i = 0; i < 90; i++) {
    sv.object.updateMatrixWorld(true);
    sv._inst._seen = sv._inst.now = true;
    if (st.aim && i % 6 === 0) sv.fire();
    if (st.aim && i > 60) sv._inst.pulseFire = 9;
    sv.update(1 / 60, { speed: 0, pitch: 0, onGround: true, time: 5 + i / 60, ...st });
  }
  return shade(sv.object);
}
const gun = (id, skin = 0, fit = 0) => { const v = gunOnShow(id); fitView(v, fit, skin); return shade(v.root); };

// ---- the pictures: head and shoulders, 256 a side
const P = 256;
const face = async (name, o, back, { at, r, from = V(0.55, 0.12, 1), rim = 0xffffff, key = 0xffffff, rimK = 5, keyK = 2.4, over, amb = 0.55, fov = 22, roll = 0 }) => {
  if (only && !only.includes(name)) return;
  const S = stage(), C = new THREE.PerspectiveCamera(fov, 1, 0.01, 200);
  S.environmentIntensity = amb;
  S.add(shade(o));
  const b = bounds(o), s = b.getSize(V()), m = V(b.min.x + s.x * at[0], b.min.y + s.y * at[1], b.min.z + s.z * at[2]), R0 = s.y * r;
  C.position.copy(m).addScaledVector(from.clone().normalize(), R0 / Math.tan((fov * Math.PI) / 360));
  C.lookAt(m), C.rotateZ(roll);
  const c = C.position.clone().sub(m), side = V(c.z, 0, -c.x).normalize(), D = c.length();
  const L = (col, k, x, y, z, sh) => { const l = light(S, col, k, 0, 0, 0, sh); l.position.copy(m).addScaledVector(side, x * R0 * 4).addScaledVector(c.clone().normalize(), z * R0 * 4), (l.position.y += y * R0 * 4), l.target.position.copy(m); if (sh) Object.assign(l.shadow.camera, { left: -R0 * 3, right: R0 * 3, top: R0 * 3, bottom: -R0 * 3, near: R0 * 0.1, far: R0 * 14 }); };
  L(key, keyK, 0.9, 1.1, 1.2, true), L(rim, rimK, -1.3, 0.5, -0.9), L(rim, rimK * 0.7, 1.4, 0.7, -1);
  C.near = D * 0.02, C.far = D * 8;
  keep(`pic-${name}.webp`, S, C, P, P, back, (g, w, h) => (over?.(g, w, h), edges(g, w, h, 0.5)));
};
const burst = (a, b, c, ray) => (g, w, h) => (ground(a, b, c)(g, w, h), rays(g, w, h, ray, 14, w / 2, h * 0.45, 0.2));
const boneMat = (o) => (o.traverse((m) => m.isMesh && (m.material = new THREE.MeshStandardMaterial({ color: 0xe6d9bd, roughness: 0.55, normalMap: m.material.normalMap }))), o);
// (they come with their arms straight out: down to their sides)
const atEase = (o) => {
  o.updateMatrixWorld(true);
  o.traverse((b) => {
    if (!b.isBone || !/^upperarm/i.test(b.name)) return;
    const side = b.getWorldPosition(V()).x > 0 ? -1 : 1, q = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    b.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1).applyQuaternion(q), side * 1.25));
  });
  return o;
};
const strip = (o, re) => atEase(o) && ( o.traverse((m) => re.test(m.name) && (m.visible = false)), o);
const LOOK = { at: [0.5, 0.9, 0.5], r: 0.17 };
const S0 = soldier(3, 1), S1 = soldier(5, 0);
await face('0', S0, burst('#a9b987', '#4c5a34', '#12170c', 'rgba(255,255,230,.07)'), { ...LOOK, from: V(0.45, 0.05, -1), rim: 0xffe2b0 });
await face('1', S1, burst('#d3a26a', '#6b4320', '#180e06', 'rgba(255,240,210,.07)'), { ...LOOK, from: V(-0.5, 0.02, -1), rim: 0xffb066 });
await face('2', await get('FlightHelmet/FlightHelmet.gltf'), burst('#8fd0ff', '#235083', '#081322', 'rgba(255,255,255,.08)'), { at: [0.5, 0.66, 0.5], r: 0.4, from: V(0.5, 0.05, 1), rim: 0x9fd4ff, keyK: 3 });
await face('3', boneMat(await get('ScatteringSkull.glb')), burst('#ff6a4a', '#7d1a10', '#170303', 'rgba(255,200,160,.09)'), { at: [0.5, 0.5, 0.5], r: 0.6, from: V(0.45, 0.08, 1), rim: 0xff6a3a, keyK: 2.6 });
await face('4', await get('Fox.glb'), burst('#ffd9a0', '#9a4d17', '#1c0c04', 'rgba(255,255,255,.08)'), { at: [0.5, 0.79, 0.83], r: 0.34, from: V(0.75, 0.16, 1), rim: 0xffd9a0, keyK: 3.4 });
await face('5', strip(await get('Rogue_Hooded.glb'), /Crossbow|Knife|Throw/i), burst('#8a5cff', '#2c1660', '#0a0518', 'rgba(210,190,255,.08)'), { at: [0.5, 0.72, 0.5], r: 0.3, from: V(0.35, 0.02, 1), rim: 0xa883ff, keyK: 1.6, rimK: 7, amb: 0.3 });
await face('6', await get('SciFiHelmet/SciFiHelmet.gltf'), burst('#6ff0e0', '#0f5a60', '#031416', 'rgba(255,255,255,.08)'), { at: [0.5, 0.5, 0.5], r: 0.56, from: V(0.55, 0.05, 1), rim: 0x6ff0ff, keyK: 3 });
await face('7', strip(await get('Skeleton_Warrior.glb'), /Shield|Axe|Blade|Sword/i), burst('#f0dcb4', '#7e6038', '#1a1208', 'rgba(255,255,255,.08)'), { at: [0.5, 0.72, 0.5], r: 0.32, from: V(-0.4, 0.04, 1), rim: 0xffd08a, keyK: 2.8 });
await face('8', strip(await get('Knight.glb'), /Sword|Shield/i), burst('#c8d6e6', '#4b5f78', '#0d131b', 'rgba(255,255,255,.09)'), { at: [0.5, 0.74, 0.5], r: 0.31, from: V(0.45, 0.04, 1), rim: 0xcfe4ff, keyK: 3 });
await face('9', strip(await get('Barbarian.glb'), /Axe|Shield|Mug/i), burst('#ff9a5a', '#8a2b12', '#1c0704', 'rgba(255,235,200,.08)'), { at: [0.5, 0.74, 0.5], r: 0.32, from: V(-0.4, 0.04, 1), rim: 0xffb070, keyK: 2.8 });
await face('10', strip(await get('Skeleton_Mage.glb'), /Staff|Crossbow/i), burst('#7dff9a', '#14613a', '#03140b', 'rgba(210,255,220,.08)'), { at: [0.5, 0.75, 0.5], r: 0.34, from: V(0.4, 0.0, 1), rim: 0x7dffb0, keyK: 1.8, rimK: 7, amb: 0.35 });
{
  // a skull of gold, and the crown on it
  const k = await get('ScatteringSkull.glb'), gold = new THREE.MeshStandardMaterial({ color: 0xf2b43c, metalness: 1, roughness: 0.27 }), o = new THREE.Group();
  k.traverse((m) => m.isMesh && (m.material = Object.assign(gold.clone(), { normalMap: m.material.normalMap })));
  o.add(k);
  const b = bounds(k), s = b.getSize(V()), r = s.x * 0.44, h = s.y * 0.2, n = 72, pts = [], idx = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, t = Math.abs(((i / n) * 8) % 1 - 0.5) * 2, x = Math.sin(a), z = Math.cos(a); pts.push(x * r, 0, z * r * 1.12, x * r * 1.09, h * (0.42 + 0.75 * t), z * r * 1.22); if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
  const c = new THREE.BufferGeometry();
  c.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), c.setIndex(idx), c.computeVertexNormals();
  const crown = new THREE.Group(), cm = gold.clone();
  (cm.side = THREE.DoubleSide), (cm.color = new THREE.Color(0xffc94a));
  crown.add(new THREE.Mesh(c, cm));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, g = new THREE.Mesh(new THREE.SphereGeometry(r * 0.1, 14, 10), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xd01228 : 0x1f7be0, roughness: 0.12, metalness: 0.1, emissive: i % 2 ? 0x500008 : 0x042a5a }));
    g.position.set(Math.sin(a + Math.PI / 8) * r * 1.03, h * 0.24, Math.cos(a + Math.PI / 8) * r * 1.15), crown.add(g);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.075, 12, 8), cm);
    tip.position.set(Math.sin(a) * r * 1.09, h * 1.2, Math.cos(a) * r * 1.22), crown.add(tip);
  }
  crown.position.set((b.min.x + b.max.x) / 2, b.max.y - s.y * 0.13, (b.min.z + b.max.z) / 2 - s.z * 0.02), (crown.rotation.x = -0.1);
  o.add(crown);
  await face('11', o, burst('#fff0a8', '#a87410', '#241503', 'rgba(255,255,255,.14)'), { at: [0.5, 0.52, 0.5], r: 0.56, from: V(0.4, 0.1, 1), rim: 0xffe9a0, keyK: 3.2, over: (g, w, h) => sparks(g, w, h, 10, 'rgba(255,220,120,.5)', 0.05) });
}

// ---- the cards: five times as wide as high
const W = 1000, H = 200;
const card = (k, S, C, back, over) => (only && !only.includes(`c${k}`)) || keep(`strip-${k}.webp`, S, C, W, H, back, (g, w, h) => (over?.(g, w, h), edges(g, w, h, 0.35)));
const cam = (x, y, z, tx, ty, tz, fov) => { const c = new THREE.PerspectiveCamera(fov, 5, 0.01, 300); c.position.set(x, y, z), c.lookAt(tx, ty, tz); return c; };
const put = (S, o, x, y, z, ry = 0, s = 1, rz = 0) => (o.position.set(x, y, z), o.rotation.set(0, ry, rz), o.scale.setScalar(s), S.add(o), o);
const lay = (S, id, x, y, z, s = 1, skin = 0, rz = 0, ry = Math.PI / 2) => { const h = new THREE.Group(), g = gun(id, skin), b = bounds(g), c = b.getCenter(V()); g.position.sub(c), h.add(g); return put(S, h, x, y, z, ry, s, rz); };
{ // Plain Steel: the rifles in their rack
  const S = stage();
  light(S, 0xffffff, 3, 1.5, 3, 4, true), light(S, 0x9fc8ff, 3, -4, 1, -2);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshStandardMaterial({ color: 0x4d5a66, metalness: 0.9, roughness: 0.42 }));
  wall.position.z = -0.12, (wall.receiveShadow = true), S.add(wall);
  [[ITEM.M4A1, -1.12], [ITEM.AK47, -0.14], [ITEM.HUNTING_RIFLE, 0.94]].forEach(([id, x]) => lay(S, id, x, 0, 0, 0.94));
  card(0, S, cam(0, 0.02, 3, 0, 0, 0, 12.4), ground('#6b7c8a', '#36424d', '#12171c'), (g, w, h) => { for (let i = 0; i < 4; i++) { const x = i % 2 ? w - 18 : 18, y = i > 1 ? h - 18 : 18; (g.fillStyle = '#1a2026'), g.beginPath(), g.arc(x, y, 8, 0, 7), g.fill(), (g.fillStyle = '#9fb0bd'), g.beginPath(), g.arc(x, y, 5.5, 0, 7), g.fill(); } });
}
{ // Tracer: a burst at night
  const S = stage();
  S.environmentIntensity = 0.12;
  light(S, 0xff8a2e, 7, -2, 1.6, 2, true), light(S, 0x6a90ff, 6, 4, 2, -3);
  put(S, soldier(3, 1, { aim: true, crouch: true }), 1.15, 0, 0, Math.PI / 2 + 0.12);
  put(S, soldier(8, 0, { aim: true }), 2.35, 0, -0.9, Math.PI / 2 + 0.05);
  const C = cam(0, 0.95, 6, 0, 0.98, 0, 15);
  card(1, S, C, (g, w, h) => { ground('#3a1a0c', '#12101a', '#05060b', [0.2, 0.5])(g, w, h); g.fillStyle = '#0a0b12'; for (let i = 0; i < 26; i++) { const x = i * 42 - 10, a = 40 + rnd() * 60; g.fillRect(x, h - a, 34 + rnd() * 12, a); } },
    (g, w, h) => { const x = 560, y = 84; for (let i = 0; i < 9; i++) { const a = -0.05 + rnd() * 0.1, d = 80 + rnd() * 380, l = 60 + rnd() * 90, q = g.createLinearGradient(x - d - l, 0, x - d, 0); q.addColorStop(0, 'rgba(255,120,20,0)'), q.addColorStop(1, '#fff0b8'); g.save(), g.translate(x, y), g.rotate(a), g.translate(-x, -y), (g.globalCompositeOperation = 'lighter'), (g.fillStyle = q), g.fillRect(x - d - l, y - 1.6, l, 3.2), g.restore(); } glow(g, x - 6, y, 120, 'rgba(255,170,60,.95)'), glow(g, x - 6, y, 34, 'rgba(255,255,220,1)'); });
}
{ // Red Line: one long rifle across it
  const S = stage();
  light(S, 0xffffff, 3.4, 2, 3, 4, true), light(S, 0xff5040, 4, -4, 0.5, -2);
  lay(S, ITEM.HUNTING_RIFLE, 0.32, -0.01, 0, 1.2, 0, 0.07);
  card(2, S, cam(0, 0, 3, 0, 0, 0, 10.4), (g, w, h) => { (g.fillStyle = '#e9e0cc'), g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) (g.fillStyle = 'rgba(120,100,70,.12)'), g.fillRect(rnd() * w, rnd() * h, 2, 2); (g.fillStyle = '#c51f1a'), g.beginPath(), g.moveTo(-40, h), g.lineTo(220, 0), g.lineTo(470, 0), g.lineTo(210, h), g.fill(); g.beginPath(), g.moveTo(240, h), g.lineTo(500, 0), g.lineTo(530, 0), g.lineTo(270, h), g.fill(); }, (g, w, h) => { (g.strokeStyle = '#d3201a'), (g.lineWidth = 4), g.beginPath(), g.arc(120, h / 2, 56, 0, 7), g.moveTo(40, h / 2), g.lineTo(92, h / 2), g.moveTo(148, h / 2), g.lineTo(200, h / 2), g.moveTo(120, h / 2 - 80), g.lineTo(120, h / 2 - 28), g.moveTo(120, h / 2 + 28), g.lineTo(120, h / 2 + 80), (g.strokeStyle = '#f7efe0'), g.stroke(); });
}
{ // Short Final: a patrol coming home, the sun going down behind them
  const S = stage();
  S.environmentIntensity = 0.1;
  light(S, 0xffb060, 9, 0.4, 0.9, -4), light(S, 0x7a4a9a, 0.7, 0, 2, 5);
  [[-2.1, -0.2], [-1.2, 0.3], [-0.35, -0.4], [0.6, 0.1], [1.55, -0.3], [2.4, 0.3]].forEach(([x, z], i) => put(S, soldier(3 + i * 2, i % 3, { speed: 1.6 + (i % 3) * 0.2, time: i }), x, 0, z, 0.1 - Math.PI * 0.03));
  card(3, S, cam(0, 0.85, 9, 0, 0.98, 0, 13.4), (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#2a1a4a'), q.addColorStop(0.55, '#c2453f'), q.addColorStop(1, '#ffb35a'); g.fillStyle = q, g.fillRect(0, 0, w, h); glow(g, w * 0.5, h * 0.72, 260, 'rgba(255,190,90,.9)'); g.fillStyle = '#fff0b8', g.beginPath(), g.arc(w * 0.5, h * 0.74, 62, 0, 7), g.fill(); (g.fillStyle = 'rgba(60,18,40,.55)'), g.beginPath(), g.moveTo(0, h); for (let i = 0; i <= 40; i++) g.lineTo((i / 40) * w, h * (0.72 - 0.12 * Math.sin(i * 0.7) * rnd())); g.lineTo(w, h), g.fill(); }, (g, w, h) => { (g.fillStyle = '#12080f'), g.fillRect(0, h - 9, w, 9); });
}
{ // Keep Clear: what one keeps clear of
  const S = stage();
  light(S, 0xffffff, 3.4, 2, 5, 5, true), light(S, 0xffc040, 4, -4, 1, -2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 8).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }));
  (floor.receiveShadow = true), S.add(floor);
  [PROJ.GRENADE, PROJ.PIPEBOMB, PROJ.GRENADE, PROJ.PIPEBOMB, PROJ.GRENADE].forEach((t, i) => { const h = new THREE.Group(), o = shade(createProjectile(t)), b = bounds(o), s = b.getSize(V()), k = 0.5 / Math.max(s.y, s.x, s.z), c = b.getCenter(V()); o.position.sub(c), h.add(o); put(S, h, (i - 2) * 0.72 + 0.75, (s.y * k) / 2, 0, 0.5 + i * 0.9, k); });
  card(4, S, cam(0, 0.62, 4.4, 0, 0.27, 0, 9.4), (g, w, h) => { (g.fillStyle = '#1b1e22'), g.fillRect(0, 0, w, h); for (const y of [0, h - 26]) { g.save(), g.beginPath(), g.rect(0, y, w, 26), g.clip(), (g.fillStyle = '#f2b91d'), g.fillRect(0, y, w, 26), (g.fillStyle = '#14161a'); for (let x = -40; x < w + 40; x += 52) g.beginPath(), g.moveTo(x, y + 26), g.lineTo(x + 26, y), g.lineTo(x + 52, y), g.lineTo(x + 26, y + 26), g.fill(); g.restore(); } g.translate(120, h / 2 + 4), (g.fillStyle = '#f2b91d'), (g.strokeStyle = '#f2b91d'), (g.lineJoin = 'round'), (g.lineWidth = 12), g.beginPath(), g.moveTo(0, -46), g.lineTo(52, 42), g.lineTo(-52, 42), g.closePath(), g.fill(), g.stroke(), (g.fillStyle = '#14161a'), g.beginPath(), g.moveTo(-8, -22), g.lineTo(8, -22), g.lineTo(5, 16), g.lineTo(-5, 16), g.fill(), g.beginPath(), g.arc(0, 30, 6.5, 0, 7), g.fill(), g.setTransform(1, 0, 0, 1, 0, 0); });
}
{ // Night Shift: the block, late
  const S = stage();
  S.environmentIntensity = 0.1;
  light(S, 0x5f7dff, 1.3, -3, 6, 4, true);
  const names = 'ABCDEFGH';
  for (let i = 0; i < 11; i++) put(S, shade(await get(`city/building_${names[(i * 3) % 8]}.gltf`)), (i - 5) * 2, 0, -2, 0);
  for (let i = 0; i < 11; i++) put(S, shade(await get('city/road_straight.gltf')), (i - 5) * 2, 0, 0, Math.PI / 2);
  for (const [n, x, z, r] of [['police', -1.2, 0.28, Math.PI / 2], ['sedan', 3.3, -0.3, -Math.PI / 2], ['taxi', -5.2, 0.28, Math.PI / 2]]) put(S, shade(await get(`city/car_${n}.gltf`)), x, 0.02, z, r);
  for (const x of [-6.4, -3, 1, 5]) { put(S, shade(await get('city/streetlight.gltf')), x, 0, -0.75, 0); const l = new THREE.PointLight(0xffc06a, 6, 4, 1.6); l.position.set(x, 1.2, -0.4), S.add(l); }
  for (const [c, x] of [[0xff2020, -1.5], [0x2050ff, -0.9]]) { const l = new THREE.PointLight(c, 14, 4.5, 1.5); l.position.set(x, 0.75, 0.5), S.add(l); }
  const C = cam(0, 1.3, 9, 0, 0.98, 0, 15);
  card(5, S, C, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#0a0f2a'), q.addColorStop(1, '#4a3a78'); g.fillStyle = q, g.fillRect(0, 0, w, h); glow(g, 800, 40, 90, 'rgba(200,210,255,.7)'); g.fillStyle = '#eef2ff', g.beginPath(), g.arc(800, 40, 17, 0, 7), g.fill(); }, (g, w, h) => { const p = V(-1.2, 0.62, 0.28).project(C), x = ((p.x + 1) / 2) * w, y = ((1 - p.y) / 2) * h; glow(g, x - 9, y, 46, 'rgba(255,40,40,.95)'), glow(g, x + 9, y, 46, 'rgba(60,110,255,.95)'); (g.strokeStyle = 'rgba(190,205,255,.28)'), (g.lineWidth = 1.2); for (let i = 0; i < 90; i++) { const a = rnd() * w, b = rnd() * h; g.beginPath(), g.moveTo(a, b), g.lineTo(a - 6, b + 22), g.stroke(); } });
}
{ // Checkered: first over the line
  const S = stage();
  light(S, 0xffffff, 3.2, 2, 6, 6, true), light(S, 0xff7a3a, 4, -6, 2, -3);
  const cv = document.createElement('canvas'), g2 = cv.getContext('2d');
  (cv.width = cv.height = 64), (g2.fillStyle = '#e8e8e8'), g2.fillRect(0, 0, 64, 64), (g2.fillStyle = '#121314'), g2.fillRect(0, 0, 32, 32), g2.fillRect(32, 32, 32, 32);
  const t = new THREE.CanvasTexture(cv);
  (t.wrapS = t.wrapT = THREE.RepeatWrapping), t.repeat.set(26, 10), (t.colorSpace = THREE.SRGBColorSpace), (t.magFilter = THREE.NearestFilter), (t.anisotropy = 16);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(26, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
  (f.receiveShadow = true), S.add(f);
  for (const [n, x, z] of [['sedan', 1.7, 0.35], ['hatchback', -0.1, -0.25], ['taxi', -1.7, 0.3]]) put(S, shade(await get(`city/car_${n}.gltf`)), x, 0.02, z, Math.PI / 2, 1.5);
  card(6, S, cam(1.4, 0.75, 6, 0.3, 0.42, 0, 9.6), ground('#ffb27a', '#b8401c', '#2a0d08', [0.7, 0.5]), (g, w, h) => { (g.fillStyle = 'rgba(255,255,255,.35)'); for (let i = 0; i < 16; i++) g.fillRect(rnd() * w * 0.75, 20 + rnd() * h * 0.7, 60 + rnd() * 150, 1.6); });
}
{ // Last Rites: a shelf of them, by candlelight
  const S = stage();
  S.environmentIntensity = 0.1;
  light(S, 0x3a5cff, 1.4, -3, 4, 3), light(S, 0xffa050, 1.6, 2, 2, 5, true);
  const list = ['skull_candle', 'candle_triple', 'skull', 'candle_melted', 'skull_candle', 'pumpkin_orange_jackolantern', 'skull', 'candle_triple', 'skull_candle'];
  let x = -2.6;
  const flames = [];
  for (const n of list) {
    const o = shade(await get(`hal/${n}.gltf`)), b = bounds(o), s = b.getSize(V()), k = 0.78 / Math.max(s.y, s.x);
    x += (s.x * k) / 2, put(S, o, x, -b.min.y * k, 0, (rnd() - 0.5) * 0.7, k), (x += (s.x * k) / 2 + 0.08);
    if (/candle/.test(n)) { const l = new THREE.PointLight(0xff9a3c, 1.6, 2.4, 1.6); l.position.set(o.position.x, s.y * k + 0.08, 0.22), S.add(l), flames.push(V(o.position.x, s.y * k + 0.02, 0)); }
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 3).translate(0, -0.1, 0), new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.8 }));
  (shelf.receiveShadow = true), S.add(shelf);
  const C = cam((x - 2.6) / 2, 0.55, 6, (x - 2.6) / 2, 0.4, 0, 9.4);
  card(7, S, C, ground('#4a2a16', '#160d18', '#050409'), (g, w, h) => { for (const f of flames) { const p = f.clone().project(C); glow(g, ((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h, 60, 'rgba(255,150,50,.75)'); } });
}
{ // Flashpoint: a skull coming up out of the fire
  const S = stage();
  S.environmentIntensity = 0.2;
  light(S, 0xff7a1a, 3, 0, -3, 3), light(S, 0xffb050, 3.4, -4, 2, -2), light(S, 0xffb050, 3.4, 4, 2, -2), light(S, 0xffe0c0, 0.7, 1, 3, 4, true);
  const k = shade(boneMat(await get('ScatteringSkull.glb'))), b = bounds(k), s = b.getSize(V()), c = b.getCenter(V());
  for (const [x, z, sc, ry] of [[0, 0, 1, 0], [-1.35, -0.7, 0.72, 0.4], [1.35, -0.7, 0.72, -0.4], [-2.4, -1.2, 0.5, 0.6], [2.4, -1.2, 0.5, -0.6]]) { const o = new THREE.Group(), q = k.clone(); q.position.copy(c).negate(), o.add(q); put(S, o, x, -0.08 - (1 - sc) * 0.18, z, ry, (sc * 1.02) / s.y); }
  const fire = (g, w, h, n, a, y0) => { g.save(), (g.globalCompositeOperation = 'lighter'); for (let i = 0; i < n; i++) { const x = rnd() * w, r = 26 + rnd() * 46, y = h + 10 - rnd() * y0, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,${120 + rnd() * 90},40,${a})`), q.addColorStop(1, 'rgba(255,40,0,0)'); g.fillStyle = q, g.save(), g.translate(x, y), g.scale(0.55, 1.5), g.translate(-x, -y), g.fillRect(x - r, y - r, r * 2, r * 2), g.restore(); } g.restore(); };
  card(8, S, cam(0, 0, 6, 0, 0, 0, 9.6), (g, w, h) => { ground('#ff9a3a', '#8a1c06', '#1a0402', [0.5, 0.75])(g, w, h), rays(g, w, h, 'rgba(255,220,150,.10)', 22, w / 2, h * 0.7), fire(g, w, h, 70, 0.35, 90); }, (g, w, h) => (fire(g, w, h, 60, 0.32, 34), sparks(g, w, h, 34, 'rgba(255,170,60,.7)', 0)));
}
{ // High Command: the gold, and the crowned head over it
  const S = stage();
  light(S, 0xfff0c8, 3, 2, 4, 5, true), light(S, 0xb070ff, 7, -4, 2, -2), light(S, 0xb070ff, 5, 4, 1, -3);
  const kn = strip(await get('Knight.glb'), /Shield/i), wa = strip(await get('Skeleton_Warrior.glb'), /Shield/i), la = strip(await get('Skeleton_Mage.glb'), /x^/), ba = strip(await get('Barbarian.glb'), /Mug|Shield/i), ro = strip(await get('Rogue_Hooded.glb'), /Throw/i);
  [[wa, 0, 0, 1.12], [kn, -1.35, -0.4, 1], [ba, 1.35, -0.4, 1], [la, -2.6, -0.9, 0.95], [ro, 2.6, -0.9, 0.95]].forEach(([o, x, z, s]) => put(S, shade(o), x, 0, z, -x * 0.12, s));
  card(9, S, cam(0, 1.6, 9, 0, 1.62, 0, 12.6), (g, w, h) => (ground('#7a48c8', '#2a1452', '#0a0418', [0.5, 0.6])(g, w, h), rays(g, w, h, 'rgba(255,220,130,.13)', 26, w / 2, h * 0.9), glow(g, w / 2, h * 0.5, 180, 'rgba(255,210,110,.55)')), (g, w, h) => { const q = g.createLinearGradient(0, h - 5, w, h - 5); q.addColorStop(0, 'rgba(255,210,90,0)'), q.addColorStop(0.5, '#ffd45e'), q.addColorStop(1, 'rgba(255,210,90,0)'); g.fillStyle = q, g.fillRect(0, h - 4, w, 4), g.fillRect(0, 0, w, 4), sparks(g, w, h, 16, 'rgba(255,215,120,.6)', 0); });
}
window.done = true;
