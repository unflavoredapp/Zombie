// What moves and what hangs over the big valley (shared/valley.js): the blades of its wind turbines, turning at the same angle for
// everybody (off the match's clock), and the wires of its power line. Drawn only: nothing stands on them.
import * as THREE from 'three';
import { SPIN, BLADE } from '../../shared/turbine.js';

export class ValleyView {
  constructor(scene, world) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'valley';
    const white = new THREE.MeshLambertMaterial({ color: 0xe6e8e6 });
    const hub = new THREE.SphereGeometry(0.95, 14, 10);
    // a blade: broad near its root, drawn out to a point
    const shape = new THREE.Shape();
    shape.moveTo(-0.35, 0);
    shape.lineTo(-0.95, BLADE * 0.16);
    shape.lineTo(-0.16, BLADE);
    shape.lineTo(0.12, BLADE);
    shape.lineTo(0.5, BLADE * 0.16);
    shape.lineTo(0.35, 0);
    const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
    this.rotors = world.turbines.map((t) => {
      const r = new THREE.Group();
      r.position.set(t.x + Math.sin(t.ry) * 3.2, t.y, t.z + Math.cos(t.ry) * 3.2);
      r.rotation.y = t.ry;
      const spin = new THREE.Group();
      spin.add(new THREE.Mesh(hub, white));
      for (let k = 0; k < 3; k++) {
        const b = new THREE.Mesh(blade, white);
        b.rotation.z = (k * Math.PI * 2) / 3;
        b.castShadow = true;
        spin.add(b);
      }
      r.add(spin);
      this.group.add(r);
      return spin;
    });
    // the wires, each a hanging curve of a dozen straights
    const at = [];
    for (const [ax, ay, az, bx, by, bz] of world.wires) {
      const sag = Math.hypot(bx - ax, bz - az) * 0.03, S = 12;
      for (let k = 0; k < S; k++) for (const t of [k / S, (k + 1) / S]) at.push(ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x20242a })));
    scene.add(this.group);
  }
  update(time) {
    this.rotors.forEach((r, k) => (r.rotation.z = time * SPIN + k * 1.3));
  }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }
}
