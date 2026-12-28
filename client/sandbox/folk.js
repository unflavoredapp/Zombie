// The people of the city on a bare floor: ?set=line|poses. window.ready once they stand.
import * as THREE from 'three';
import { Body, CIVIL } from '../patrol/folk.js';
import { settle } from '../patrol/people.js';
const set = new URLSearchParams(location.search).get('set') || 'line', R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 100);
R.setSize(1280, 720);
document.body.append(R.domElement);
S.background = new THREE.Color(0x8fa4b4);
S.add(new THREE.HemisphereLight(0xffffff, 0x8a8078, 2.2));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.position.set(-3, 6, -5);
S.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8b8e90 }));
S.add(floor);
const l = [];
if (set === 'line') CIVIL.concat('officer_m', 'officer_m2', 'officer_m3', 'officer_f', 'medical_male_02', 'medical_female_03').forEach((k, i) => {
  const b = new Body(S, k), row = Math.floor(i / 16);
  b.object.position.set((i % 16) * 0.85 - 6.4, 0, row * 2.2);
  l.push([b, { pose: 0, kind: 1 }]);
});
else Object.entries(window.POSES = { stand: { kind: 0, pose: 0 }, talk: { kind: 0, pose: 0, talk: 1 }, window: { kind: 0, pose: 0, window: 1 }, write: { kind: 0, pose: 9 }, aim: { kind: 0, pose: 3, gun: 1 }, cover: { kind: 0, pose: 11, gun: 1 }, run: { kind: 0, pose: 2, v: 4.6, gun: 1 }, hands: { kind: 1, pose: 4 }, kneel: { kind: 1, pose: 8 }, cuffed: { kind: 1, pose: 5 }, down: { kind: 1, pose: 7, fellT: 9 }, drive: { kind: 1, pose: 10, car: 1 }, asked: { kind: 1, pose: 10, car: 1, parked: 1, asked: 1, talk: 1 }, give: { kind: 1, pose: 10, car: 1, parked: 1, asked: 1, giving: 1 }, seataim: { kind: 1, pose: 10, car: 1, parked: 1, gun: 1, aimAt: 1 }, sit: { kind: 1, pose: 6, car: 1, seat: 1 }, limp: { kind: 1, pose: 1, v: 0.8, hurt: 1, gun: 1 } }).forEach(([n, p], i) => {
  const b = new Body(S, p.kind === 0 ? ['officer_m', 'officer_f', 'officer_m2', 'officer_m3'][i % 4] : CIVIL[(i * 7) % CIVIL.length]);
  b.object.position.set((i % 6) * 1.35 - 3.4, 0, Math.floor(i / 6) * 2.6);
  l.push([b, { id: i, ...p, n }]);
});
cam.position.set(0, set === 'line' ? 3.4 : 3.6, set === 'line' ? -14.5 : -10);
cam.lookAt(0, 0.7, 2);
let t = 0;
window.view = (x, y, z, a, b, c, f = 30) => (cam.position.set(x, y, z), cam.lookAt(a, b, c), (cam.fov = f), cam.updateProjectionMatrix());
window.step = (dt) => {
  t += dt;
  for (const [b, p] of l) if (b.ready) settle(b, p, dt, t);
  R.render(S, cam);
};
window.all = () => l.every(([b]) => b.ready);
