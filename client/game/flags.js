// Conquest's flags on the ground (shared/front.js, server/conquest.js): a pole each, its cloth in the colour of whoever has it, as
// far up the pole as it is taken; and a faint ring on the ground round what counts as being on it. S2C.FRONT says how they stand.
import * as THREE from 'three';
import { TEAMS } from '../../shared/deathmatch.js';
import { CQ, NOBODY } from '../../shared/conquest.js';

const POLE = 3.1; // (under a ceiling, all of them)
const PLAIN = new THREE.Color(0xd8d4c6);
const COLORS = TEAMS.map((t) => new THREE.Color(t.color));

export class FlagsView {
  constructor(scene, world) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'flags';
    this.list = world.front.flags.map((f) => {
      const g = new THREE.Group();
      g.position.set(f.x, f.y, f.z);
      const steel = new THREE.MeshStandardMaterial({ color: 0x8d9092, roughness: 0.5, metalness: 0.7 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, POLE, 10).translate(0, POLE / 2, 0), steel);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.28, 16).translate(0, 0.14, 0), new THREE.MeshStandardMaterial({ color: 0x6d6a63, roughness: 0.95 }));
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.8, 14, 4).translate(0.7, 0, 0), new THREE.MeshStandardMaterial({ color: PLAIN.clone(), roughness: 0.85, side: THREE.DoubleSide }));
      cloth.userData.rest = cloth.geometry.attributes.position.array.slice();
      for (const m of [pole, foot, cloth]) m.castShadow = true;
      const ring = new THREE.Mesh(new THREE.RingGeometry(CQ.RADIUS - 0.16, CQ.RADIUS, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PLAIN.clone(), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      ring.position.y = 0.05;
      g.add(pole, foot, cloth, ring);
      this.group.add(g);
      return { f, g, cloth, ring, up: 0.5 };
    });
    scene.add(this.group);
  }
  // front: how they stand (Connection.front), or null; near: where the eye is
  update(dt, time, front, near) {
    this.list.forEach((o, k) => {
      const s = front?.[k];
      const team = !s ? NOBODY : s.owner !== NOBODY ? s.owner : s.take < 0 ? 0 : s.take > 0 ? 1 : NOBODY;
      const c = COLORS[team] || PLAIN;
      const t = Math.min(1, dt * 6);
      o.cloth.material.color.lerp(c, t);
      o.ring.material.color.lerp(c, t);
      o.up += ((s ? Math.abs(s.take) / 100 : 0) - o.up) * Math.min(1, dt * 4);
      o.cloth.position.y = 1.2 + o.up * (POLE - 1.75);
      if (Math.hypot(near.x - o.f.x, near.z - o.f.z) > 180) return;
      const p = o.cloth.geometry.attributes.position;
      const r = o.cloth.userData.rest;
      for (let i = 0; i < p.count; i++) {
        const x = r[i * 3];
        p.setZ(i, Math.sin(x * 2.6 - time * 5.2 + k) * 0.13 * x * 0.6);
        p.setY(i, r[i * 3 + 1] - x * x * 0.035 + Math.sin(x * 1.7 - time * 4) * 0.03 * x);
      }
      p.needsUpdate = true;
      o.cloth.geometry.computeVertexNormals();
    });
  }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }
}
