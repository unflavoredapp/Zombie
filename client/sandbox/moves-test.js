// The small movements laid over a soldier's walk (models/characters/moves.js), each acted out: a row a movement, a column a moment of it.
//   ?rows=stop,turn,... &item=ID &cam=ANGLE
import * as THREE from 'three';
import { createSurvivor } from '../render/models/characters.js';
import { loadSoldiers } from '../render/models/soldiers.js';
const q = new URLSearchParams(location.search);
await loadSoldiers();
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
R.setSize(innerWidth, innerHeight);
R.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(R.domElement);
const S = new THREE.Scene();
S.background = new THREE.Color(0x8a93a0);
S.add(new THREE.HemisphereLight(0xe4ecf8, 0x6a5a48, 2));
const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
sun.position.set(-2, 4, -3);
S.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x6d6a60 }));
floor.rotation.x = -Math.PI / 2;
S.add(floor);
// t: s into it, from when it has stood for 3 s. -> what the body is told
const ACTS = {
  stand: [[0, 1.2, 2.4, 3.6, 4.8, 6], () => ({})],
  stop: [[-0.1, 0.08, 0.18, 0.3, 0.45, 0.7], (t) => (t < 0 ? { speed: 7.2, sprint: true } : { speed: 0 })],
  go: [[-0.05, 0.06, 0.14, 0.24, 0.36, 0.5], (t) => (t < 0 ? {} : { speed: 4.6 })],
  turn: [[-0.05, 0.15, 0.3, 0.45, 0.6, 0.9], (t) => ({ yaw: Math.max(0, Math.min(1.5, t * 4)) })],
  walk: [[0, 0.12, 0.24, 0.36, 0.48, 0.6], () => ({ speed: 4.6 })],
  run: [[0, 0.08, 0.16, 0.24, 0.32, 0.4], () => ({ speed: 7.5, sprint: true })],
  jump: [[0.04, 0.12, 0.3, 0.55, 0.72, 0.85], (t) => ({ speed: 4.6, onGround: t < 0 || t > 0.67, y: t > 0 && t < 0.67 ? 5.2 * t - 7.8 * t * t : 0 })],
  shoot: [[-0.05, 0.02, 0.06, 0.12, 0.4, 0.9], (t) => ({ fire: t > 0 && t < 0.8 && Math.floor(t * 10) !== Math.floor((t - 1 / 60) * 10) })],
  crouch: [[-0.05, 0.06, 0.14, 0.24, 0.36, 0.6], (t) => ({ crouch: t > 0 })],
  draw: [[0.02, 0.1, 0.18, 0.28, 0.38, 0.5], () => ({})],
  reload: [[0.1, 0.4, 0.8, 1.2, 1.6, 2], (t) => ({ reloading: t > 0 && t < 2.1 })],
  side: [[0, 0.12, 0.24, 0.36, 0.48, 0.6], () => ({ speed: 4.6, dir: 1.57 })],
};
const rows = (q.get('rows') || Object.keys(ACTS).join()).split(','), n = 6, w = innerWidth / n, h = innerHeight / rows.length, C = new THREE.PerspectiveCamera(30, w / h, 0.05, 50), a = +(q.get('cam') || -0.9);
R.setScissorTest(true);
rows.forEach((name, r) => {
  const [at, act] = ACTS[name];
  const sv = createSurvivor(3 + r, 0);
  sv.setWeapon(+(q.get('item') || 61));
  S.add(sv.object);
  let shown = 0, z = 0, x = 0;
  for (let i = -240; shown < n && i < 600; i++) {
    const t = i / 60, s = { speed: 0, sprint: false, crouch: false, pitch: 0, onGround: true, reloading: false, dead: false, time: 3 + t + 100, ...act(t) };
    if (name === 'draw' && i === 0) sv.setWeapon(62);
    const d = s.dir || 0;
    z -= (s.speed / 60) * Math.cos(d), (x += (s.speed / 60) * Math.sin(d));
    sv.object.position.set(x, s.y || 0, z);
    sv.object.rotation.y = s.yaw || 0;
    if (s.fire) sv.fire();
    sv.object.updateMatrixWorld(true);
    sv._inst._seen = sv._inst.now = true;
    sv.update(1 / 60, s);
    if (t + 1e-6 < at[shown]) continue;
    C.position.set(x + Math.sin(a) * 4.4, 1.35, z - Math.cos(a) * 4.4);
    C.lookAt(x, 0.95, z);
    const X = shown * w, Y = innerHeight - (r + 1) * h;
    R.setViewport(X, Y, w, h), R.setScissor(X, Y, w, h);
    sv.object.updateMatrixWorld(true);
    R.render(S, C);
    shown++;
  }
  S.remove(sv.object);
  const l = document.createElement('span');
  l.textContent = name, (l.style.cssText = `left:4px;top:${r * h + 2}px`);
  document.body.append(l);
});
window.done = true;
