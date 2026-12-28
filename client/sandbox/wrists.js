// How far each wrist bends and turns in every pose with every gun (radians to degrees), and how far the left palm is off what it holds (mm)
import * as THREE from 'three';
import { createSurvivor } from '../render/models/characters.js';
import { loadSoldiers } from '../render/models/soldiers.js';
import { WEAPONS, ITEM_DEFS } from '../../shared/defs.js';
await loadSoldiers();
const POSES = { idle: {}, walk: { speed: 4.3 }, run: { speed: 7.5, sprint: true }, crouch: { crouch: true }, cwalk: { crouch: true, speed: 2 }, prone: { prone: true }, slide: { crouch: true, speed: 7 }, ease: { ease: 1 }, up: { pitch: 0.7 }, down: { pitch: -0.7 }, reload: { reloading: true } };
const out = [], S = new THREE.Scene(), d = (r) => Math.round(r * 57.3);
for (const g of [137, 136, 138, 135, 61, 63, 64, 134, 60, 62]) for (const [n, st] of Object.entries(POSES)) {
  const m = createSurvivor(3, 1), i = m._inst;
  m.setWeapon(g);
  S.add(m.object);
  let R = 0, L = 0, tR = 0, tL = 0, iR = 0, iL = 0, off = 0, aim = 0;
  const T = n === 'reload' ? WEAPONS[g].reload + 0.4 : 1.5, v = new THREE.Vector3(), q = new THREE.Quaternion(), w = new THREE.Vector3();
  for (let t = 0; t < T; t += 1 / 60) {
    m.object.position.z -= (st.speed || 0) / 60;
    m.object.updateMatrixWorld(true);
    i._seen = i.now = true;
    m.update(1 / 60, { speed: 0, sprint: false, crouch: false, pitch: 0, onGround: true, reloading: false, dead: false, ...st, time: t });
    if (t < (n === 'reload' ? 0.1 : 1)) continue;
    m.object.updateMatrixWorld(true);
    const [l, r] = i.wrist || [];
    if (r) iR = Math.max(iR, r.in);
    if (l) iL = Math.max(iL, l.in);
    if (r) (R = Math.max(R, r.s)), (tR = Math.max(tR, Math.abs(r.t)));
    if (l) (L = Math.max(L, l.s)), (tL = Math.max(tL, Math.abs(l.t)));
    if (i.leftGrip && n !== 'reload' && g !== 135) {
      i.reach = (i.reach || 0);
      // how far back along the gun the hand is from where it belongs
      i.weapon.worldToLocal(i.bones[11].localToWorld(w.set(0.055, -0.1, 0)));
      off = Math.max(off, w.z - i.leftGrip.z);
    }
    if (!/run|ease|reload|prone/.test(n)) aim = Math.max(aim, Math.abs(Math.asin(new THREE.Vector3(0, 0, -1).applyQuaternion(i.weapon.getWorldQuaternion(q)).y) - (st.pitch || 0)));
  }
  S.remove(m.object);
  out.push([i.stockZ.toFixed(2), ITEM_DEFS[g].name.slice(0, 9), n, `R ${d(R)}/${d(tR)}`, `L ${d(L)}/${d(tL)}`, `palm ${Math.round(off * 1000)}`, `aim ${d(aim)}`, `in R ${Math.round(iR * 1000)} L ${Math.round(iL * 1000)}`].join('\t'));
}
window.__out = out.join('\n');
window.__ready = true;
