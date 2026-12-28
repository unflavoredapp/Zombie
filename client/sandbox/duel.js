// Two soldiers face to face, taking turns to shoot and reload each gun while the camera goes round whoever is at it: how hands, arms and guns
// look to everybody else, from every side. window.__frame(t): draws the picture at t seconds. ?guns=137,136,...
import * as THREE from 'three';
import { createSurvivor } from '../render/models/characters.js';
import { loadSoldiers } from '../render/models/soldiers.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { ITEM_DEFS, WEAPONS } from '../../shared/defs.js';
import { GUNS } from '../../shared/pvp.js';
const q = new URLSearchParams(location.search), guns = (q.get('guns') || '137,136,138,135,60,61,63,64,134,62').split(',').map(Number);
await loadSoldiers();
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
R.setSize(innerWidth, innerHeight);
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 1.15;
R.shadowMap.enabled = true;
document.body.prepend(R.domElement);
const S = new THREE.Scene();
S.background = new THREE.Color(0x9aa6b4);
S.fog = new THREE.Fog(0x9aa6b4, 9, 26);
S.add(new THREE.HemisphereLight(0xe4ecf8, 0x7a6a56, 2.1));
const sun = new THREE.DirectionalLight(0xfff0dc, 2.8);
sun.position.set(-3, 6, 2.5);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
S.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshLambertMaterial({ color: 0x77736a }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
S.add(floor);
const C = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 60);
const men = [createSurvivor(3, 1), createSurvivor(4, 3)];
men.forEach((m, k) => {
  m.object.position.set(0, 0, k ? -1.9 : 1.9);
  m.object.rotation.y = k ? Math.PI : 0;
  m.setTeam(TEAMS[k].tint);
  m.object.traverse((o) => (o.castShadow = o.isMesh));
  S.add(m.object);
});
const POSE = [{}, {}, { crouch: true }, {}, {}, { crouch: true }, {}, {}, { crouch: true }, {}];
const relOf = (g) => (WEAPONS[g].reloadEach ? WEAPONS[g].reload * 3 : WEAPONS[g].reload), LEAD = 2.0; // (three shells of a tube; s of shooting first)
// the muzzle's flash
const cv = document.createElement('canvas');
cv.width = cv.height = 128;
const cx = cv.getContext('2d'), gr = cx.createRadialGradient(64, 64, 2, 64, 64, 62);
gr.addColorStop(0, '#fffbe6'), gr.addColorStop(0.25, '#ffd070'), gr.addColorStop(0.6, 'rgba(255,120,30,0.35)'), gr.addColorStop(1, 'rgba(255,80,0,0)');
cx.fillStyle = gr;
for (let i = 0; i < 6; i++) cx.save(), cx.translate(64, 64), cx.rotate((i * Math.PI) / 3), cx.scale(1, 0.32), cx.translate(-64, -64), cx.fillRect(0, 0, 128, 128), cx.restore();
const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
fire.scale.setScalar(0.34);
const light = new THREE.PointLight(0xffb050, 3, 4);
fire.visible = light.visible = false;
S.add(fire, light);
let lit = 0, time = 0, gun = -1, shot = 0, who = -1;
const DT = 1 / 48, spans = guns.map((g) => LEAD + relOf(g) + 0.4), starts = [0];
for (const s of spans) starts.push(starts[starts.length - 1] + s * 2);
window.__length = starts[starts.length - 1];
const v = new THREE.Vector3(), look = new THREE.Vector3(0, 1.3, 0), eye = new THREE.Vector3(0, 1.6, 6);
function tick() {
  time += DT;
  const k = Math.min(guns.length - 1, starts.findIndex((s, i) => time < starts[i + 1])), g = guns[k], D = WEAPONS[g];
  if (k !== gun) {
    gun = k;
    const kit = GUNS.find((x) => x.gun === g);
    for (const m of men) m.setWeapon(g), m.setStyle(kit?.fit || 0, 0, 0, 0), m.object.traverse((o) => (o.castShadow = o.isMesh));
    document.getElementById('t').textContent = ITEM_DEFS[g].name;
  }
  const at = (time - starts[k]) % spans[k], w = time - starts[k] < spans[k] ? 0 : 1;
  const cut = w !== who;
  if (cut) (who = w), (shot = 0);
  // one shot, the safety going off before it; then the rest
  const firing = shot ? at > 1.05 + (shot - 1) * Math.max(D.rate, 0.09) && at < (D.auto ? 1.6 : 1.1) : at > 0.42;
  if (firing) {
    shot++;
    men[w].fire();
    men[w]._inst.mount.updateWorldMatrix(true, true);
    men[w].getMuzzleWorld(fire.position);
    fire.material.rotation = Math.random() * 6.3;
    fire.visible = light.visible = true;
    light.position.copy(fire.position);
    lit = 0.045;
  } else if ((lit -= DT) < 0) fire.visible = light.visible = false;
  men.forEach((m, i) => {
    m._inst._seen = m._inst.now = true;
    const st = { speed: 0, sprint: false, crouch: false, pitch: 0, onGround: true, reloading: i === w && at > LEAD && at < LEAD + relOf(g), dead: false, ...(i === w ? POSE[k % POSE.length] : {}) };
    m.update(DT, { ...st, time });
  });
  // round whoever is at it: from their left, by the front, to their right
  const u = at / spans[k], m = men[w], yaw = m.object.rotation.y + (w ? -1 : 1) * (1.9 - 3.8 * u), low = POSE[k % POSE.length].crouch ? 0.42 : 0;
  v.set(0, 1.3 - low, -0.34).applyMatrix4(m.object.matrixWorld);
  // (first close on the trigger hand: the first of them from his left, the other from his right)
  if (at < 0.95) {
    const side = w ? 1 : -1;
    v.set(0, 0.012, -0.03).applyMatrix4(m._inst.weapon.matrixWorld);
    look.lerp(v, cut ? 1 : 0.3);
    v.add(new THREE.Vector3(side * 0.4, 0.05, -0.12).applyQuaternion(m.object.quaternion));
    eye.lerp(v, cut ? 1 : 0.3);
    C.position.copy(eye);
    C.lookAt(look);
    return;
  }
  look.lerp(v, cut ? 1 : 0.12);
  v.add(new THREE.Vector3(-Math.sin(yaw) * 1.42, 0.1, -Math.cos(yaw) * 1.42));
  eye.lerp(v, cut ? 1 : 0.1);
  C.position.copy(eye);
  C.lookAt(look);
}
window.__frame = (t) => {
  while (time < t) tick();
  S.updateMatrixWorld(true);
  R.render(S, C);
};
window.__frame(0.05);
window.__ready = true;
