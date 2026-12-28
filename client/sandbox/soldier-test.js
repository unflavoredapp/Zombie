// The soldiers (models/soldiers.js) as everybody else sees them, on one sheet: a row a pose, a column a side.
//   ?item=ID &who=0..9 (a look) &side=0|1 &poses=idle,walk,... &cams=front,left,... &t=SECONDS &close=1 (round the hands)
import * as THREE from 'three';
import { createSurvivor } from '../render/models/characters.js';
import { loadSoldiers } from '../render/models/soldiers.js';
import { TEAMS } from '../../shared/deathmatch.js';
const q = new URLSearchParams(location.search), list = (k, d) => (q.get(k) || d).split(',');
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
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshLambertMaterial({ color: 0x6d6a60 }));
floor.rotation.x = -Math.PI / 2;
S.add(floor);
const POSES = {
  ease: { ease: 1, look: 0.3 }, idle: {}, walk: { speed: 4.3 }, run: { speed: 7.5, sprint: true }, crouch: { crouch: true }, crouchwalk: { crouch: true, speed: 2 }, prone: { prone: true }, crawl: { prone: true, speed: 0.9 },
  slide: { crouch: true, speed: 7 }, reload: { reloading: true }, up: { pitch: 0.7 }, down: { pitch: -0.7 }, fire: { shoot: 1 }, air: { onGround: false },
};
const CAMS = { front: [0.35, 0.12], left: [1.57, 0.08], right: [-1.57, 0.08], back: [2.8, 0.15], top: [0.8, 0.8], frontr: [-0.6, 0.1] };
const poses = list('poses', 'idle,walk,run,crouch,prone,slide'), cams = list('cams', 'front,left,right'), T = +(q.get('t') || 1.3), close = q.get('close') === '1';
const across = q.get('across') === '1'; // (poses along the top)
const cols = across ? poses.length : cams.length, rows = across ? cams.length : poses.length, w = innerWidth / cols, h = innerHeight / rows, C = new THREE.PerspectiveCamera(30, w / h, 0.05, 50);
R.setScissorTest(true);
const v = new THREE.Vector3();
poses.forEach((full, r) => {
  const [name, at] = full.split('@');
  const sv = createSurvivor(3, +(q.get('who') || 0));
  sv.setWeapon(+(q.get('item') || 137));
  sv.setStyle?.(+(q.get('fit') || 0), 0, 0, 0);
  if (q.has('side')) sv.setTeam(TEAMS[+q.get('side')].tint);
  S.add(sv.object);
  const st = { speed: 0, sprint: false, crouch: false, pitch: 0, onGround: true, reloading: false, dead: false, ...POSES[name] };
  let time = 0;
  for (; time < (at ? +at + 0.6 : T); ) {
    time += 1 / 60;
    sv.object.position.z -= (st.speed || 0) / 60;
    if (st.shoot && time >= 0.6 && time < 0.6 + 1 / 60) sv.fire(); // (fire@S: S seconds after a first shot)
    sv.object.updateMatrixWorld(true);
    sv._inst._seen = sv._inst.now = true;
    sv.update(1 / 60, { ...st, ...(at && st.reloading && time < 0.6 ? { reloading: false } : {}), time });
  }
  sv.object.updateMatrixWorld(true);
  cams.forEach((cn, c) => {
    const [yaw, pitch] = CAMS[cn], low = /prone|crawl/.test(name), i = sv._inst;
    if (close) (i.weapon || i.bones[15]).getWorldPosition(v), v.add(new THREE.Vector3(0, 0, +(q.get('z') || -0.12)).applyQuaternion(i.weapon.getWorldQuaternion(new THREE.Quaternion())));
    else v.set(0, low ? 0.35 : /slide|crouch/.test(name) ? 0.65 : 0.95, low ? 0.2 : 0).applyMatrix4(sv.object.matrixWorld);
    const d = close ? +(q.get('d') || 1.35) : low ? 4.2 : 4.1;
    C.position.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(d).add(v);
    C.lookAt(v);
    const cx = across ? r : c, cy = across ? c : r;
    R.setViewport(cx * w, innerHeight - (cy + 1) * h, w, h);
    R.setScissor(cx * w, innerHeight - (cy + 1) * h, w, h);
    R.render(S, C);
    const b = document.createElement('b');
    b.style.cssText = `left:${cx * w + 6}px;top:${cy * h + 4}px`;
    b.textContent = `${full} · ${cn}`;
    document.getElementById('l').append(b);
  });
  S.remove(sv.object);
});
window.__ready = true;
