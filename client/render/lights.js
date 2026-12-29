// Fixed-size light pool (the scene's light count changes with the quality alone -> no shader recompiles in play).
// Every lit pixel on the screen works through every lamp here, lit or dark, so there are no more of them than a match can
// show: our own torch, the nearest other torches, the nearest fires, a muzzle flash and an explosion (LAMPS).
// Pooled lights are assigned to the nearest / brightest sources each frame.
import * as THREE from 'three';
import { comfort } from './comfort.js';

// how many torches of others and how many fires light the world, by quality
const LAMPS = { low: [1, 1], medium: [2, 2], high: [2, 4], ultra: [2, 4] };

export class Lights {
  constructor(scene, camera, quality, name = 'medium') {
    this.scene = scene;
    // local flashlight follows the camera
    const fl = new THREE.SpotLight(0xfff0d8, 0, 58, 0.5, 0.55, 0.55);
    fl.position.set(0.25, -0.2, 0.1);
    fl.target.position.set(0.15, -0.1, -10);
    camera.add(fl);
    camera.add(fl.target);
    fl.castShadow = !!quality.flashShadows;
    fl.shadow.mapSize.set(1024, 1024);
    fl.shadow.camera.near = 0.3;
    fl.shadow.camera.far = 55;
    fl.shadow.bias = -0.0005;
    this.flashlight = fl;

    this.remote = [];
    for (let i = 0; i < 2; i++) {
      const s = new THREE.SpotLight(0xfff0d8, 0, 45, 0.45, 0.6, 0.6);
      scene.add(s);
      scene.add(s.target);
      this.remote.push(s);
    }
    this.fires = [];
    for (let i = 0; i < 4; i++) {
      const p = new THREE.PointLight(0xff8a3a, 0, 16, 1.6);
      scene.add(p);
      this.fires.push(p);
    }
    this._fireCol = new THREE.Color(0xff8a3a);
    this.muzzle = new THREE.PointLight(0xffb060, 0, 14, 1.8);
    scene.add(this.muzzle);
    this.muzzleT = 0;
    this.fx = new THREE.PointLight(0xff9040, 0, 40, 1.5);
    scene.add(this.fx);
    this.fxT = 0;
    this.fxMax = 1;
    this.fxPower = 0;
    this._tmp = [];
    this.setLamps(name);
  }

  // the flashlight casts shadows (quality.flashShadows)
  setShadows(flash) {
    this.flashlight.castShadow = flash;
  }

  // as many lamps as this quality has (one that is not in the scene is in no shader)
  setLamps(name) {
    const [torches, fires] = LAMPS[name] || LAMPS.medium;
    const keep = (L, on) => (on ? L.parent || this.scene.add(L) : L.removeFromParent());
    this.remote.forEach((L, i) => (keep(L, i < torches), keep(L.target, i < torches)));
    this.fires.forEach((L, i) => keep(L, i < fires));
  }

  flashMuzzle(pos, power = 1, time = 0.05) {
    this.muzzle.position.copy(pos);
    this.muzzle.intensity = 22 * power * comfort.flash; // (Settings > Accessibility: Reduce flashes)
    this.muzzleT = time;
  }

  flashFx(x, y, z, power, duration) {
    this.fx.position.set(x, y + 1, z);
    this.fxPower = power * comfort.flash;
    this.fxT = duration;
    this.fxMax = duration;
  }

  // sources: [{x,y,z, intensity, color?, big?}] fire-ish point sources (campfires, torches, fires, flares)
  // remoteFlash: [{pos: Vector3, dir: Vector3}] remote players with flashlight on (sorted by distance)
  update(dt, time, camPos, localFlashOn, sources, remoteFlash, night) {
    // (reach: how much of the torch's throw is left - all of it, but down in the cave: Game.updateSurroundings)
    const reach = this.reach ?? 1;
    // (clamped to the gun it throws further, in a tighter beam, from under the barrel: this.onGun)
    const gun = this.onGun ? 1 : 0;
    this.flashlight.intensity = localFlashOn ? (16 + night * 8) * (0.25 + 0.75 * reach) * (gun ? 2.1 : 1) : 0;
    this.flashlight.distance = (gun ? 92 : 58) * reach;
    this.flashlight.angle = gun ? 0.3 : 0.5;
    this.flashlight.position.set(gun ? 0.14 : 0.25, gun ? -0.16 : -0.2, gun ? -0.45 : 0.1);
    // a dark flashlight lights nothing, so its shadow map (high / ultra) is not rendered either. This runs
    // before the frame is drawn, so the frame it comes on has a fresh map; castShadow stays as it is
    // (toggling that would recompile every program). The map has to exist though: with none, three binds
    // a placeholder its shadow samplers reject, and every lit draw fails.
    const sh = this.flashlight.shadow;
    sh.autoUpdate = localFlashOn || !sh.map;
    // nearest (big fires count as closer) fire sources
    const tmp = this._tmp;
    tmp.length = 0;
    for (const s of sources) {
      if (!(s.intensity > 0)) continue;
      s.d = ((s.x - camPos.x) ** 2 + (s.z - camPos.z) ** 2) / (s.big ? 2.2 : 1);
      tmp.push(s);
    }
    tmp.sort((a, b) => a.d - b.d);
    for (let i = 0; i < this.fires.length; i++) {
      const L = this.fires[i];
      const s = tmp[i];
      if (s && s.d < 100 * 100) {
        const f = s.steady ? 0.95 : 0.82 + Math.sin(time * 11 + i * 3) * 0.07 + Math.sin(time * 23.7 + i) * 0.06 + Math.sin(time * 5.3 + i * 2) * 0.06;
        L.position.set(s.x, s.y + (s.big ? 0.9 : 1.2), s.z);
        L.intensity = (s.big ? 42 : 18) * s.intensity * f;
        L.distance = s.big ? 14 + 14 * s.intensity : 10 + 8 * s.intensity;
        L.color.set(s.color ?? 0xff8a3a);
      } else L.intensity = 0;
    }
    for (let i = 0; i < this.remote.length; i++) {
      const L = this.remote[i];
      const r = remoteFlash[i];
      if (r) {
        L.color.setHex(r.color || 0xfff0d8);
        L.position.copy(r.pos);
        L.target.position.set(r.pos.x + r.dir.x * 10, r.pos.y + r.dir.y * 10, r.pos.z + r.dir.z * 10);
        // (a vehicle's headlamp - game/vehicles.js lampCands - is no hand torch: it lights the road and what is on it)
        L.intensity = r.lamp ? r.power || 46 : r.gun ? 30 : 15;
        L.distance = r.lamp ? 110 : r.gun ? 80 : 45;
        L.angle = r.lamp ? r.wide || 0.6 : r.gun ? 0.3 : 0.45;
      } else L.intensity = 0;
    }
    if (this.muzzleT > 0) {
      this.muzzleT -= dt;
      if (this.muzzleT <= 0) this.muzzle.intensity = 0;
    }
    if (this.fxT > 0) {
      this.fxT -= dt;
      this.fx.intensity = Math.max(0, this.fxT / this.fxMax) * this.fxPower;
      if (this.fxT <= 0) this.fx.intensity = 0;
    }
  }
}
