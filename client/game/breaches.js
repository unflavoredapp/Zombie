// Holes in walls and cover blown away, as this client shows them (shared/breach.js does it to the world; the server says what, in
// order: EVT.BREACH as it happens, S2C.BREACHES for what was done before we came). The wall is cut out of the drawn world
// (StaticWorld.lift) and what is left of it is drawn here, a mesh a piece, with rubble at the foot of the hole.
import * as THREE from 'three';
import { breach, breachOf, mend } from '../../shared/breach.js';
import { surfaceOfMat, surfaceOfProp, soundFor, BLOW } from '../../shared/surfaces.js';
import { boxGeo } from '../render/worldparts.js';
import { getMaterial } from '../render/materials.js';
import { staticSurface } from '../render/surfaceshading.js';

const RUBBLE = 7; // lumps left lying under a hole

export class Breaches {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.name = 'breaches';
    game.scene.add(this.group);
    this.meshes = new Map(); // part or prop -> [mesh]
    this.world = null;
  }
  // up to where the server is (conn.breaches: every entry, in order). quiet: no dust and noise for each
  sync(quiet = true) {
    const g = this.g;
    const world = g.world;
    const list = g.conn.breaches;
    if (!world?.arena || !g.staticWorld || g.halfBuilt) return;
    if (this.world !== world) {
      this.clear();
      this.world = world;
    }
    const log = breachOf(world).log;
    if (log.length > list.length || (log.length && list.length && log[0] !== list[0])) {
      mend(world, (d) => this.undo(d));
      this.clear();
    }
    while (log.length < list.length) {
      const d = breach(world, list[log.length]);
      if (d) this.show(d, quiet || log.length < list.length);
    }
  }
  show(d, quiet) {
    const g = this.g;
    const key = d.part || d.prop;
    if (!g.staticWorld.lift(key)) this.drop(key); // (a piece of an earlier hole is ours)
    for (const c of d.gone) g.impacts.gone?.(c);
    g.impacts.marks.pool.removeOwner(key);
    for (const p of d.parts || []) this.add(p, this.piece(p));
    const h = d.hole;
    const surf = d.part ? surfaceOfMat(d.part.mat) : surfaceOfProp(d.prop.type);
    if (d.part) this.add(d.part, ...this.rubble(d.part, h));
    if (quiet) return;
    g.impacts.fx.collapse(surf, h.x, h.y, h.z, h.hw, h.hh, h.nx, h.nz);
    g.impacts.sound(soundFor(surf, BLOW.BLAST), h.x, h.y, h.z, 0.9);
  }
  undo(d) {
    this.g.staticWorld.drop(d.part || d.prop);
  }
  add(key, ...meshes) {
    const l = this.meshes.get(key) || [];
    this.meshes.set(key, l);
    for (const m of meshes) {
      this.group.add(m);
      l.push(m);
    }
  }
  drop(key) {
    for (const m of this.meshes.get(key) || []) {
      this.group.remove(m);
      m.geometry.dispose();
    }
    this.meshes.delete(key);
  }
  clear() {
    for (const k of [...this.meshes.keys()]) this.drop(k);
  }
  piece(p) {
    const geo = boxGeo(p.sx, p.sy, p.sz).toNonIndexed();
    geo.applyMatrix4(new THREE.Matrix4().makeRotationY(p.ry || 0).setPosition(p.x, p.y, p.z));
    return this.mesh(geo, p.mat, true);
  }
  // baked into the world's own frame, with everything the static world's materials ask of a vertex
  mesh(geo, matName, wall) {
    const world = this.world;
    const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
    const n = pos.count;
    const ground = new Float32Array(n);
    const one = new Float32Array(n * 3).fill(1);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      ground[i] = y - world.floorAt(x, z, y + 0.3);
      if (!wall) continue;
      const tx = nrm.getX(i), tz = nrm.getZ(i);
      const l = Math.hypot(tx, tz);
      if (l > 0.5) uv.setXY(i, (x * tz - z * tx) / l, y); // (its courses run on from the walls beside it)
    }
    geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 1));
    geo.setAttribute('aTint', new THREE.BufferAttribute(one, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(one, 3));
    const m = new THREE.Mesh(geo, staticSurface(getMaterial(matName)));
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  }
  rubble(p, h) {
    const out = [];
    const thick = Math.min(p.sx, p.sz);
    const world = this.world;
    for (let k = 0; k < RUBBLE; k++) {
      const s = Math.abs(Math.sin(h.x * 12.9 + h.z * 78.2 + k * 37.7) * 43758.5) % 1;
      const s2 = (s * 7.31) % 1, s3 = (s * 17.9) % 1;
      const size = 0.12 + s2 * 0.3;
      const along = (s * 2 - 1) * h.hw, off = (s3 * 2 - 1) * (0.5 + thick);
      const x = h.x - h.nz * along + h.nx * off, z = h.z + h.nx * along + h.nz * off;
      const y = world.floorAt(x, z, h.y - h.hh + 0.6);
      if (Math.abs(y - (h.y - h.hh)) > 0.8) continue;
      const geo = boxGeo(size * 1.4, Math.min(size, 0.22), size).toNonIndexed();
      geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((s2 - 0.5) * 0.7, s * 6.28, (s3 - 0.5) * 0.7)).setPosition(x, y + 0.05, z));
      out.push(this.mesh(geo, p.mat, false));
    }
    return out;
  }
}
