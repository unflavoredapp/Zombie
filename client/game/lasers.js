// The laser sights' beams (shared/defs/mods.js): a thin red line from under the barrel to the first thing it meets and a
// bright point there. Our own, and those of the nearest few others; nobody's comes through a wall.
import * as THREE from 'three';
import { raycastWorld } from '../../shared/collision.js';

const MOST = 5;
const REACH = 60;
const _ray = { t: -1, col: null, terrain: false };
const _d = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);

export class Lasers {
  constructor(scene) {
    this.line = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.25, '#ff5040');
    gr.addColorStop(1, 'rgba(255,0,0,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 32, 32);
    this.dotMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.group = new THREE.Group();
    this.group.name = 'lasers';
    scene.add(this.group);
    this.pool = [];
    this.n = 0;
  }
  begin() {
    this.n = 0;
  }
  // from: where the beam leaves the gun; eye, dir: the line it is laid along (what the shot would follow)
  add(world, from, eye, dir) {
    if (this.n >= MOST) return;
    raycastWorld(world, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, REACH, _ray);
    const hit = _ray.t >= 0;
    const t = hit ? Math.max(0.2, _ray.t - 0.03) : REACH;
    let b = this.pool[this.n];
    if (!b) {
      b = { beam: new THREE.Mesh(this.line, this.beamMat), dot: new THREE.Sprite(this.dotMat) };
      b.beam.frustumCulled = false;
      this.group.add(b.beam, b.dot);
      this.pool.push(b);
    }
    this.n++;
    b.dot.position.set(eye.x + dir.x * t, eye.y + dir.y * t, eye.z + dir.z * t);
    b.dot.scale.setScalar(0.05 + t * 0.006);
    b.dot.visible = hit;
    _d.copy(b.dot.position).sub(from);
    const len = _d.length();
    b.beam.visible = len > 0.3;
    b.beam.position.copy(from);
    b.beam.quaternion.setFromUnitVectors(_z, _d.divideScalar(len || 1));
    b.beam.scale.set(1, 1, len);
  }
  end() {
    for (let i = this.n; i < this.pool.length; i++) this.pool[i].beam.visible = this.pool[i].dot.visible = false;
  }
}
