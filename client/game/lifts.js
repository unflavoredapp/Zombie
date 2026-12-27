// The lifts of Conquest's map as they are seen (shared/front.js front.lifts, server/lifts.js): on both floors a car lined in steel, a
// frame round its door, two leaves that slide shut (EVT.LIFT), and the way it goes over the door.
import * as THREE from 'three';

const TALL = 2.4;
const SPEED = 2.2; // of the way shut, a second

export class LiftsView {
  constructor(scene, world) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'lifts';
    const steel = new THREE.MeshLambertMaterial({ color: 0x9ea3a6 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x4c5154 });
    const lit = new THREE.MeshBasicMaterial({ color: 0xfff2d0 });
    const mark = new THREE.MeshBasicMaterial({ color: 0xffc23a });
    const cube = new THREE.BoxGeometry(1, 1, 1);
    const box = (to, m, x, y, z, sx, sy, sz) => {
      const o = new THREE.Mesh(world.towers ? cube : new THREE.BoxGeometry(sx, sy, sz), m);
      if (world.towers) o.scale.set(sx, sy, sz);
      o.position.set(x, y, z);
      to.add(o);
      return o;
    };
    this.near = []; // (a tower's: a hundred of them, drawn only by whoever stands by them)
    this.list = world.front.lifts.map((l) => {
      const leaves = [];
      for (const [y, up] of l.stops ? l.stops.map((y, k) => [y, k ? 0 : 1]) : [[l.top, 0], [l.low, 1]]) {
        const g = new THREE.Group();
        g.position.set(l.x, y, l.z);
        g.rotation.y = l.ry; // (its +Z is the way out)
        const r = l.r;
        for (const s of [-1, 1]) {
          box(g, steel, s * (r - 0.03), 1.45, 0, 0.05, 2.9, r * 2);
          box(g, dark, s * (r - 0.09), 1, 0, 0.05, 0.08, r * 1.7); // the rail
          box(g, dark, s * (r - 0.12), TALL / 2, r + 0.08, 0.26, TALL, 0.14); // the frame
          leaves.push([box(g, steel, s * r * 1.45, TALL / 2, r + 0.06, r - 0.1, TALL, 0.05), s, r, world.towers ? r - 0.1 : 1]);
        }
        box(g, steel, 0, 1.45, -r + 0.03, r * 2, 2.9, 0.05);
        box(g, steel, 0, 2.86, 0, r * 2, 0.06, r * 2);
        box(g, lit, 0, 2.82, 0, 0.9, 0.03, 0.9);
        box(g, dark, 0, TALL + 0.25, r + 0.08, r * 2, 0.5, 0.14);
        const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.17, 3), mark);
        arrow.position.set(0, TALL + 0.27, r + 0.16);
        arrow.rotation.z = up ? Math.PI / 2 : -Math.PI / 2;
        g.add(arrow);
        this.group.add(g);
        if (l.stops) this.near.push(g);
      }
      return { leaves, shut: 0, k: 0 };
    });
    this.pose();
    scene.add(this.group);
  }
  set(k, shut) {
    if (this.list[k]) this.list[k].shut = shut;
  }
  update(dt, eye) {
    if (eye) for (const g of this.near) g.visible = Math.abs(g.position.y - eye.y + 1.5) < 3.4 && Math.hypot(g.position.x - eye.x, g.position.z - eye.z) < 32;
    for (const o of this.list) {
      if (o.k === o.shut) continue;
      o.k += Math.max(-dt * SPEED, Math.min(dt * SPEED, o.shut - o.k));
      this.pose(o);
    }
  }
  pose(only = null) {
    for (const o of only ? [only] : this.list) for (const [m, s, r, wide] of o.leaves) {
      // (open, each stands behind its side of the frame)
      const w = r - 0.1;
      m.scale.x = (0.12 + 0.88 * o.k) * wide;
      m.position.x = s * (o.k * (w / 2) + (1 - o.k) * (w - 0.06));
    }
  }
  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }
}
