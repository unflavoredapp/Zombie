// Is any of a hand inside the gun? For every gun and pose: how many corners of the hands' mesh are in it, how deep the deepest (mm), and which bone's.
import * as THREE from 'three';
import { createSurvivor } from '../render/models/characters.js';
import { loadSoldiers } from '../render/models/soldiers.js';
import { gunApart } from '../render/models/weapons.js';
import { WEAPONS, ITEM_DEFS } from '../../shared/defs.js';
await loadSoldiers();
const q = new URLSearchParams(location.search), out = [], v = new THREE.Vector3(), c = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), T = new THREE.Triangle();
const guns = (q.get('guns') || '137,136,138,135,60,61,63,64,134,62').split(',').map(Number);
const POSES = { safe: { t: 1 }, fire: { t: 1.2, fire: 1 }, run: { t: 1, speed: 7.5, sprint: true }, ease: { t: 1, ease: 1 }, prone: { t: 1, prone: true } };
for (const u of [0.13, 0.25, 0.4, 0.5, 0.65, 0.74, 0.8, 0.84, 0.9]) POSES['rel' + u] = { rel: u };
const NAME = (i) => (i === 11 ? 'palmL' : i === 15 ? 'palmR' : `${i < 39 ? 'L' : 'R'} ${['thumb', 'index', 'middle', 'ring', 'little'][Math.floor(((i - 24) % 15) / 3)]}${(i - 24) % 3}`);
for (const g of guns)
  for (const [name, st] of Object.entries(POSES)) {
    const m = createSurvivor(3, 1), i = m._inst, D = WEAPONS[g], S = new THREE.Scene();
    m.setWeapon(g);
    i.now = true;
    S.add(m.object);
    let t = 0;
    const end = st.rel ? 0.8 + st.rel * D.reload * 0.97 : st.t;
    for (; t < end; t += 1 / 60) {
      i._seen = true;
      if (st.fire && t > 0.8 && Math.floor(t * 8) !== Math.floor((t - 1 / 60) * 8)) m.fire();
      m.update(1 / 60, { speed: 0, sprint: false, crouch: false, pitch: 0, onGround: true, dead: false, ...st, reloading: !!st.rel && t > 0.8, time: t });
    }
    S.updateMatrixWorld(true);
    // the gun's triangles as they are drawn now, in the gun's space
    const inv = i.weapon.matrixWorld.clone().invert(), tris = [];
    i.weapon.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const M = inv.clone().multiply(o.matrixWorld), p = o.geometry.attributes.position, ix = o.geometry.index, N = ix ? ix.count : p.count;
      for (let k = 0; k < N; k += 3) for (let e = 0; e < 3; e++) v.fromBufferAttribute(p, ix ? ix.getX(k + e) : k + e).applyMatrix4(M), tris.push(v.x, v.y, v.z);
    });
    const G = i.mesh.geometry, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, hit = {};
    let count = 0, worst = 0, who = '';
    i.mesh.skeleton.update();
    for (let k = 0; k < si.count; k++) {
      let bo = -1, bw = 0;
      for (let e = 0; e < 4; e++) if (sw.getComponent(k, e) > bw) (bw = sw.getComponent(k, e)), (bo = si.getComponent(k, e));
      if (!(bo === 11 || bo === 15 || bo >= 24)) continue;
      i.mesh.getVertexPosition(k, v).applyMatrix4(i.mesh.matrixWorld).applyMatrix4(inv);
      if (Math.abs(v.x) > 0.06) continue;
      let wind = 0, near = 1;
      for (let e = 0; e < tris.length; e += 9) {
        // a line along x: how often it goes in more than out
        const y1 = tris[e + 1] - v.y, z1 = tris[e + 2] - v.z, y2 = tris[e + 4] - v.y, z2 = tris[e + 5] - v.z, y3 = tris[e + 7] - v.y, z3 = tris[e + 8] - v.z;
        const A = y1 * z2 - y2 * z1, B = y2 * z3 - y3 * z2, C = y3 * z1 - y1 * z3;
        if (!((A > 0 && B > 0 && C > 0) || (A < 0 && B < 0 && C < 0))) continue;
        if ((A * tris[e + 6] + B * tris[e] + C * tris[e + 3]) / (A + B + C) > v.x) wind += Math.sign(A);
      }
      if (!wind) continue;
      for (let e = 0; e < tris.length; e += 9) {
        T.a.set(tris[e], tris[e + 1], tris[e + 2]), T.b.set(tris[e + 3], tris[e + 4], tris[e + 5]), T.c.set(tris[e + 6], tris[e + 7], tris[e + 8]);
        if (T.getArea() > 1e-9) near = Math.min(near, T.closestPointToPoint(v, c).distanceTo(v));
      }
      if (near < 0.0025) continue;
      count++;
      hit[NAME(bo)] = Math.max(hit[NAME(bo)] || 0, near * 1000);
      if (near > worst) worst = near;
    }
    out.push([ITEM_DEFS[g].name.slice(0, 9), name, count, Object.entries(hit).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, d]) => `${k} ${d.toFixed(0)}`).join(', ')].join('\t'));
  }
window.__out = out.join('\n');
window.__ready = true;
