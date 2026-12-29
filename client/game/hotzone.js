// The hot zone of a team deathmatch, this end of it (shared/hotzone.js): the ring on the ground with a low curtain of light standing on it, its
// mark over the world, and what the score's own line and the maps say of it. Where it is comes of the seed and the clock: the server sends nothing.
import * as THREE from 'three';
import { hotZone, inHot, HOT } from '../../shared/hotzone.js';
import { MODE } from '../../shared/deathmatch.js';

const TALL = 1.5; // m of the curtain

// (faint at the top and full at the foot, with a thin line along it; brighter as somebody nears its edge from either side is not worth the sum)
function ring() {
  const g = new THREE.CylinderGeometry(HOT.R, HOT.R, TALL, 72, 1, true), foot = new THREE.RingGeometry(HOT.R - 0.16, HOT.R + 0.06, 96).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, on: { value: 0 } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float t, on; varying vec2 u; void main() { float f = (1.0 - u.y); float b = 0.55 + 0.45 * step(0.5, fract(u.x * 36.0 - t * 0.25)); gl_FragColor = vec4(vec3(1.0, 0.42, 0.08) * f * f * b * 0.55 * on, 1.0); }',
  });
  const group = new THREE.Group(), wall = new THREE.Mesh(g, m), line = new THREE.Mesh(foot, new THREE.MeshBasicMaterial({ color: 0xff7a1e, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  wall.position.y = TALL / 2;
  line.position.y = 0.05;
  wall.renderOrder = 3;
  group.add(wall, line);
  return { group, m };
}

export class HotGame {
  constructor(game) {
    this.g = game;
    this.now = null;
    this.was = -1;
  }
  update(dt) {
    const g = this.g, m = g.match, on = m && m.mode === MODE.TDM && !m.over && g.world?.arena ? hotZone(g.world, g.seed, g.global.timeLeft) : null;
    this.now = on;
    if (on && !this.ring) (this.ring = ring()), g.scene.add(this.ring.group);
    if (this.ring) this.ring.group.visible = !!on;
    if (!on) return void (this.was = -1);
    if (on.k !== this.was) {
      this.was = on.k;
      this.at = g.time;
      this.ring.group.position.set(on.x, g.world.arena.level + 0.02, on.z);
      if (g.state === 'playing') g.audio.playLocal('notify', { volume: 0.6 });
    }
    const u = this.ring.m.uniforms;
    u.t.value += dt;
    // (it comes up, and flickers in its last seconds)
    u.on.value = Math.min(1, (g.time - this.at) * 1.5) * (on.left < 5 ? 0.6 + 0.4 * Math.sin(g.time * 14) : 1);
  }
  // are we in it?
  get inside() {
    return !!this.g.self.alive && inHot(this.now, this.g.renderPos.x, this.g.renderPos.z);
  }
  // for the score's line (ui/match.js)
  hud() {
    const h = this.now;
    return h && { name: h.name, left: Math.ceil(h.left), inside: this.inside, fresh: this.g.time - this.at < 4 };
  }
}
