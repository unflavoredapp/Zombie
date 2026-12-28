// The cells, as their cameras have them: a block on two floors (props/jail.bin), eight of its ground floor ours, and whoever is in them (state.jail) - on
// the bunk, at the bars, going up and down. It stands well under the city, where nothing else is; nothing of it is fetched until somebody looks.
import * as THREE from 'three';
import { POSE } from '../../shared/patrol/patrol.js';
import { Body, faceOf } from './folk.js';
import { settle } from './people.js';
import { thing } from './fleet.js';

const AT = new THREE.Vector3(0, -80, 0), _v = new THREE.Vector3();
// where each cell's middle is along the row; x: the bars, the bunk's edge, the open floor beside it
const ROW = [-16.975, -11.783, -6.59, -1.398, 3.795, 8.988, 14.18, 19.373], BARS = 7.75;
const IN = { sit: [3.9, 0.08, 0.2, Math.PI], bars: [7.35, 0, 1.75, -Math.PI / 2], stand: [5.0, 0, 1.6, -2.1], pace: [4, 0, 1.55, 0] };

export class Cells {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.copy(AT);
    this.group.visible = false;
    // (it has a light of its own: none of the sun's comes down here)
    this.light = new THREE.PointLight(0xf4f3e4, 0, 0, 0.75);
    this.light.position.set(AT.x + 13, AT.y + 5.4, AT.z + 1);
    scene.add(this.group, this.light);
    this.in = new Map();
  }
  // on: is it looked at; l: state.jail
  update(dt, on, l, time) {
    if (on && !this.asked) {
      this.asked = true;
      thing('jail').then((q) => q?.forEach((g) => {
        const m = new THREE.Mesh(g.geometry, new THREE.MeshLambertMaterial({ map: g.material.map, emissiveMap: g.material.map, emissive: 0xffffff, emissiveIntensity: 0.34 }));
        m.frustumCulled = false;
        this.group.add(m);
      }));
    }
    this.group.visible = on;
    this.light.intensity = on ? 11 : 0;
    const now = new Set();
    for (const q of l || []) {
      now.add(q.id);
      let p = this.in.get(q.id);
      if (!p) {
        if (!on) continue;
        const r = (q.id * 7919) % 100;
        p = { body: new Body(this.scene, faceOf(1, q.l, q.f)), z: ROW[q.c] ?? 0, way: r < 32 ? 'sit' : r < 60 ? 'pace' : r < 84 ? 'bars' : 'stand', s: r / 7, p: { id: q.id, kind: 1, f: q.f, mood: q.m, pose: POSE.STAND, v: 0, hurt: 0 } };
        this.in.set(q.id, p);
      }
      const o = p.body.object, [x, y, z, yaw] = IN[p.way];
      o.visible = on;
      if (!on) continue;
      p.s += dt;
      o.position.set(AT.x + x, AT.y + y, AT.z + p.z + z);
      if (p.way === 'sit') (p.p.car = 1), (p.p.pose = POSE.SIT), (o.rotation.y = yaw);
      else if (p.way === 'pace') {
        const u = (p.s % 14) / 14, k = u < 0.42 ? u / 0.42 : u < 0.5 ? 1 : u < 0.92 ? 1 - (u - 0.5) / 0.42 : 0, to = u < 0.46 ? -Math.PI / 2 : Math.PI / 2;
        p.p.v = u < 0.42 || (u >= 0.5 && u < 0.92) ? 0.78 : 0;
        o.position.x = AT.x + 2.6 + k * 4.4;
        o.rotation.y += Math.atan2(Math.sin(to - o.rotation.y), Math.cos(to - o.rotation.y)) * Math.min(1, dt * 4);
      } else o.rotation.y = yaw + 0.25 * Math.sin(p.s * 0.2);
      settle(p.body, p.p, dt, time + p.s);
    }
    for (const [id, p] of this.in) if (!now.has(id)) p.body.dispose(), this.in.delete(id);
  }
  // the camera on the guards' house, going slowly from one end to the other; or the one at a door
  see(cam, time, cell) {
    if (cell >= 0) {
      cam.position.set(AT.x + 11, AT.y + 2.0, AT.z + ROW[cell]);
      _v.set(AT.x + 3.6, AT.y + 1.05, AT.z + ROW[cell]);
    } else {
      cam.position.set(AT.x + 20.8, AT.y + 3.13, AT.z + 2.5);
      _v.set(AT.x + 5, AT.y + 1.5, AT.z + 2.5 + 11 * Math.sin(time * 0.16));
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(_v);
    return cell >= 0 ? 56 : 48;
  }
  dispose() {
    for (const p of this.in.values()) p.body.dispose();
    this.scene.remove(this.group, this.light);
  }
}
void BARS;
