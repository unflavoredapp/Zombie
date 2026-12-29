// Holes in walls and cover, as this client shows them (shared/breach.js does it to the world; the server says what, in order: EVT.BREACH as
// it happens, S2C.BREACHES for what was done before we came). The wall is cut out of the drawn world (StaticWorld.lift), and what is left of
// it is drawn here, all the pieces of one stuff in one place as one mesh, with rubble at the foot of the hole.
//
// And the holes of single bullets that went through a wall (punch): holes too, that one sees through. The bit of wall round them is drawn by
// itself, with a mask over either face of it that says where it is gone: one can look in at the one side and out at the other.
import * as THREE from 'three';
import { breach, breachOf, mend } from '../../shared/breach.js';
import { surfaceOfMat, surfaceOfProp, soundFor, BLOW } from '../../shared/surfaces.js';
import { boxGeo } from '../render/worldparts.js';
import { getMaterial } from '../render/materials.js';
import { staticSurface } from '../render/surfaceshading.js';

const RUBBLE = 7; // lumps left lying under a hole
const PLOT = 16; // m: how far apart pieces may lie that are drawn as one
const TILE = 2.4; // m: how much of a wall is drawn by itself for the holes in it
const PX = 84; // of a mask, a metre
const NEAR = 32; // m from the eye: further off a hole is a mark like any other
const TILES = 150; // so many bits of wall with holes in them at once: the oldest is whole again
const MARGIN = 0.25; // m off a wall's face: what hangs on it

const alongOf = (p) => {
  const long = p.sx >= p.sz, c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0);
  return { ux: long ? c : s, uz: long ? -s : c, half: Math.max(p.sx, p.sz) / 2, thick: Math.min(p.sx, p.sz) };
};
// what fades a wall round a hole, and leaves it out in the hole
function holed(mat, tex) {
  const m = mat.clone();
  m.defines = { ...mat.defines };
  m.userData = { ...mat.userData };
  m.name = mat.name;
  m.side = THREE.DoubleSide;
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    was?.call(m, sh, r);
    sh.uniforms.tHoles = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aHole;\nvarying vec3 vHole;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHole = aHole;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tHoles;\nvarying vec3 vHole;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfloat hole = 0.0;\nif ( vHole.z != 0.0 ) { vec4 hq = texture2D( tHoles, vHole.xy ); hole = vHole.z > 0.0 ? hq.r : hq.g; if ( hole > 0.5 ) discard; }\ndiffuseColor.rgb *= 1.0 - 0.62 * smoothstep( 0.04, 0.46, hole );\nif ( ! gl_FrontFacing ) diffuseColor.rgb *= 0.09;');
  };
  m.customProgramCacheKey = () => `${key}|holed`;
  return m;
}

export class Breaches {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.name = 'breaches';
    game.scene.add(this.group);
    this.world = null;
    this.reset();
  }
  reset() {
    this.pieces = new Map(); // part or prop -> [{ geo, mat, key }]: what is drawn of it, or in its place
    this.plots = new Map(); // stuff and place -> { mat, list, mesh, dirty }
    this.cut = []; // (pieces of what was laid on a wall: skins)
    this.shot = new Map(); // part with bullet holes in it -> { holes, tiles }
    this.tiles = []; // the bits of wall that have holes in them, the oldest first
    this.near = new Map(); // wall -> what hangs on it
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
      this.flat = null;
    }
    const log = breachOf(world).log;
    if (log.length > list.length || (log.length && list.length && log[0] !== list[0]) || (!list.length && this.shot.size)) {
      mend(world, (d) => this.undo(d));
      for (const p of this.shot.keys()) g.staticWorld.drop(p);
      this.clear();
    }
    while (log.length < list.length) {
      const e = list[log.length], d = breach(world, e);
      if (d) this.show(d, quiet || log.length < list.length, e.r < 16);
    }
    this.draw();
  }
  // (small: a piece knocked out by bullets)
  show(d, quiet, small) {
    const g = this.g;
    if (d.glass) return g.impacts.paneOut(d.part, quiet);
    const key = d.part || d.prop, h = d.hole;
    this.off(key);
    for (const c of d.gone) g.impacts.gone?.(c);
    g.impacts.marks.pool.removeOwner(key);
    const was = this.shot.get(key)?.holes;
    this.shot.delete(key);
    for (const p of d.parts || []) {
      this.add(p, this.geo(p), p.mat);
      this.carry(was, p);
    }
    const surf = d.part ? surfaceOfMat(d.part.mat) : surfaceOfProp(d.prop.type);
    if (d.part) {
      this.skins(d, h);
      for (const geo of this.rubble(d.part, h, small ? 2 : RUBBLE)) this.add(d.part, geo, d.part.mat);
    }
    if (quiet) return;
    g.impacts.fx.collapse(surf, h.x, h.y, h.z, h.hw, h.hh, h.nx, h.nz);
    g.impacts.sound(soundFor(surf, BLOW.BLAST), h.x, h.y, h.z, small ? 0.5 : 0.9);
  }
  // what stands or hangs on a wall and stops nothing: panelling, paint, frames, pictures, shutters
  onWall(w) {
    let list = this.near.get(w);
    if (list) return list;
    this.flat ||= this.world.parts.filter((q) => q.skin && q.shape === 'box' && !q.rx && !q.rz && q.mat !== 'glass');
    const { ux, uz, half, thick } = alongOf(w), y0 = w.y - w.sy / 2, y1 = w.y + w.sy / 2;
    list = [];
    for (const p of [...this.flat, ...this.cut]) {
      const dx = p.x - w.x, dz = p.z - w.z;
      if (p.gone || Math.abs(dx) + Math.abs(dz) > half * 1.5 + 30) continue;
      const c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0), turn = c * ux - s * uz;
      const x = Math.abs(turn) > 0.985, along = x ? p.sx : p.sz, across = x ? p.sz : p.sx;
      if ((!x && Math.abs(turn) > 0.17) || across > thick + 0.4 || Math.abs(dx * uz - dz * ux) > thick / 2 + MARGIN) continue;
      const m = dx * ux + dz * uz;
      if (Math.abs(m) > half + along / 2 || p.y - p.sy / 2 > y1 || p.y + p.sy / 2 < y0) continue;
      list.push({ p, x, m, half: along / 2 });
    }
    this.near.set(w, list);
    return list;
  }
  skins(d, h) {
    const g = this.g, w = d.part, { ux, uz } = alongOf(w), at = (h.x - w.x) * ux + (h.z - w.z) * uz;
    const lo = h.y - h.hh, hi = h.y + h.hh, a = at - h.hw, b = at + h.hw;
    d.skins = [];
    for (const { p, x, m, half } of this.onWall(w)) {
      const y0 = p.y - p.sy / 2, y1 = p.y + p.sy / 2;
      if (p.gone || m - half > b - 0.02 || m + half < a + 0.02 || y0 > hi - 0.02 || y1 < lo + 0.02) continue;
      this.off(p);
      p.gone = true;
      const was = this.shot.get(p)?.holes;
      this.shot.delete(p);
      g.impacts.marks.pool.removeOwner(p);
      d.skins.push(p);
      const put = (l, r, u, t) => {
        if (r - l < 0.03 || t - u < 0.03) return;
        const c = (l + r) / 2, q = { ...p, gone: false, x: p.x + ux * (c - m), z: p.z + uz * (c - m), y: (u + t) / 2, sy: t - u, sx: x ? r - l : p.sx, sz: x ? p.sz : r - l };
        this.cut.push(q);
        this.add(q, this.geo(q), q.mat);
        this.carry(was, q);
      };
      put(m - half, a, y0, y1);
      put(b, m + half, y0, y1);
      put(Math.max(m - half, a), Math.min(m + half, b), y0, lo);
      put(Math.max(m - half, a), Math.min(m + half, b), hi, y1);
    }
    this.near.clear();
    // (the sashes of a window that has nothing to stand in any more)
    for (const q of breachOf(this.world).panes) {
      const p = q.w.part, dx = p.x - h.x, dz = p.z - h.z;
      if (p.sash && Math.abs(dx * h.nx + dz * h.nz) < 0.4 && Math.abs(dx * ux + dz * uz) < h.hw + p.sx / 2 - 0.1 && Math.abs(p.y - h.y) < h.hh + p.sy / 2 - 0.1 && h.hw > 0.6 && g.staticWorld.lift(p.sash)) d.skins.push(p.sash);
    }
  }
  undo(d) {
    const { staticWorld: w, impacts } = this.g;
    if (d.glass) impacts.paneIn(d.part);
    w.drop(d.part || d.prop);
    for (const p of d.skins || []) (p.gone = false), w.drop(p);
  }

  // ---------------------------------------------------------------- what is drawn
  // no more of it: out of the world as it was built, or what we drew ourselves
  off(key) {
    this.g.staticWorld.lift(key);
    this.drop(key);
  }
  add(key, geo, mat) {
    const l = this.pieces.get(key) || [];
    this.pieces.set(key, l);
    const p = geo.attributes.position, k = `${mat}|${Math.floor(p.getX(0) / PLOT)}|${Math.floor(p.getZ(0) / PLOT)}`;
    let plot = this.plots.get(k);
    if (!plot) this.plots.set(k, (plot = { mat, list: new Set(), mesh: null, dirty: true }));
    const e = { geo, plot };
    plot.list.add(e);
    plot.dirty = this.stale = true;
    l.push(e);
  }
  drop(key) {
    for (const e of this.pieces.get(key) || []) {
      e.plot.list.delete(e);
      e.plot.dirty = this.stale = true;
    }
    this.pieces.delete(key);
    const s = this.shot.get(key);
    if (s) for (const t of [...s.tiles.values()]) t.mesh && this.untile(t);
  }
  untile(t) {
    this.group.remove(t.mesh);
    t.mesh.geometry.dispose();
    t.mesh.material.dispose();
    t.tex.dispose();
    this.tiles = this.tiles.filter((q) => q !== t);
    t.mesh = null;
  }
  // the plots that have changed, put together again
  draw() {
    if (!this.stale) return;
    this.stale = false;
    for (const [k, plot] of this.plots) {
      if (!plot.dirty) continue;
      plot.dirty = false;
      if (plot.mesh) {
        this.group.remove(plot.mesh);
        plot.mesh.geometry.dispose();
        plot.mesh = null;
      }
      if (!plot.list.size) {
        this.plots.delete(k);
        continue;
      }
      let n = 0;
      for (const { geo } of plot.list) n += geo.attributes.position.count;
      const all = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aGround', 1], ['aTint', 3], ['color', 3]]) {
        const out = new Float32Array(n * size);
        let o = 0;
        for (const { geo } of plot.list) {
          out.set(geo.attributes[name].array, o);
          o += geo.attributes[name].array.length;
        }
        all.setAttribute(name, new THREE.BufferAttribute(out, size));
      }
      plot.mesh = this.mesh(all, staticSurface(getMaterial(plot.mat)));
    }
  }
  mesh(geo, mat) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    this.group.add(m);
    return m;
  }
  clear() {
    for (const t of [...(this.tiles || [])]) this.untile(t);
    for (const { mesh } of this.plots.values()) if (mesh) this.group.remove(mesh), mesh.geometry.dispose();
    this.reset();
  }
  // a part of the world, baked into the world's own frame
  geo(p, dressed = true) {
    const geo = boxGeo(p.sx, p.sy, p.sz).toNonIndexed();
    geo.applyMatrix4(new THREE.Matrix4().makeRotationY(p.ry || 0).setPosition(p.x, p.y, p.z));
    return dressed ? this.dress(geo, true) : geo;
  }
  // ...with everything the static world's materials ask of a vertex
  dress(geo, wall) {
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
    return geo;
  }
  rubble(p, h, count) {
    const out = [];
    const thick = Math.min(p.sx, p.sz);
    const world = this.world, foot = world.arena.up && h.y - h.hh > world.arena.up.y - 0.4 ? world.arena.up.y : world.arena.level;
    for (let k = 0; k < count; k++) {
      const s = Math.abs(Math.sin(h.x * 12.9 + h.z * 78.2 + h.y * 31.1 + k * 37.7) * 43758.5) % 1;
      const s2 = (s * 7.31) % 1, s3 = (s * 17.9) % 1;
      const size = 0.12 + s2 * (count < RUBBLE ? 0.1 : 0.3);
      const along = (s * 2 - 1) * h.hw, off = (s3 * 2 - 1) * (0.5 + thick);
      const x = h.x - h.nz * along + h.nx * off, z = h.z + h.nx * along + h.nz * off;
      const geo = boxGeo(size * 1.4, Math.min(size, 0.22), size).toNonIndexed();
      geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((s2 - 0.5) * 0.7, s * 6.28, (s3 - 0.5) * 0.7)).setPosition(x, foot + 0.05, z));
      out.push(this.dress(geo, false));
    }
    return out;
  }

  // ---------------------------------------------------------------- the holes of bullets
  // A round has gone in at a and out at b of the wall this collider is: a hole right through it, and through what hangs on it. False: not
  // a wall that is drawn so
  punch(col, a, b, scale = 1) {
    const world = this.world, w = world?.arena && breachOf(world).walls[breachOf(world).indexOf.get(col)];
    if (!w || w.gone || !w.part) return false;
    const eye = this.g.camera.position;
    if (Math.abs(a.x - eye.x) + Math.abs(a.z - eye.z) > NEAR * 1.3) return false;
    const p = w.part, { ux, uz } = alongOf(p), side = (q) => (q.x - p.x) * uz - (q.z - p.z) * ux;
    if (side(a) * side(b) >= 0) return false; // (it went in at the edge of it)
    const front = side(a) > side(b), r = 0.021 * scale;
    this.bore(p, { a: { ...a, r }, b: { ...b, r: r * 1.55 }, front });
    for (const { p: q, m, half } of this.onWall(p)) {
      if (q.gone) continue;
      const near = side(q) > 0 === side(a) > 0 ? a : b, at = (near.x - p.x) * ux + (near.z - p.z) * uz;
      if (Math.abs(at - m) < half && Math.abs(near.y - q.y) < q.sy / 2) this.bore(q, { a: { ...near, r: near === a ? r : r * 1.55 }, b: { ...near, r: near === a ? r : r * 1.55 }, front });
    }
    return true;
  }
  // the holes a wall had, in what is left of it
  carry(holes, p) {
    if (!holes) return;
    const { ux, uz, half } = alongOf(p);
    for (const h of holes) if (Math.abs((h.a.x - p.x) * ux + (h.a.z - p.z) * uz) < half && Math.abs(h.a.y - p.y) < p.sy / 2) this.bore(p, h);
  }
  bore(p, h) {
    let s = this.shot.get(p);
    if (!s) {
      s = { holes: [], tiles: new Map() };
      this.off(p);
      // (the wall in bits, a mask for each that has a hole in it)
      const { ux, uz, half } = alongOf(p), long = p.sx >= p.sz, nx = Math.max(1, Math.ceil((half * 2) / TILE - 0.2)), ny = Math.max(1, Math.ceil(p.sy / TILE - 0.2));
      const [lw, lh] = [(half * 2) / nx, p.sy / ny];
      Object.assign(s, { nx, ny, lw, lh });
      this.shot.set(p, s);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const m = (i + 0.5) * lw - half, part = { ...p, x: p.x + ux * m, z: p.z + uz * m, y: p.y - p.sy / 2 + (j + 0.5) * lh, sy: lh, sx: long ? lw : p.sx, sz: long ? p.sz : lw };
        const before = this.pieces.get(p)?.length || 0;
        this.add(p, this.geo(part), p.mat);
        s.tiles.set(i * 100 + j, { part, of: p, e: this.pieces.get(p)[before], mesh: null });
      }
    }
    s.holes.push(h);
    if (s.holes.length > 200) s.holes.shift();
    const { ux, uz, half } = alongOf(p);
    // (on either face: in the bit it is in, and in the next where it reaches over)
    for (const [q, face] of [[h.a, h.front ? 0 : 1], [h.b, h.front ? 1 : 0]]) {
      const u = (q.x - p.x) * ux + (q.z - p.z) * uz + half, v = q.y - p.y + p.sy / 2;
      for (const t of s.tiles.values()) this.stamp(t, u, v, q.r, face, s);
    }
  }
  stamp(t, u, v, r, face, s) {
    const p = t.part, { ux, uz, half } = alongOf(p), of = t.of, m = (p.x - of.x) * ux + (p.z - of.z) * uz + alongOf(of).half - half;
    const x = u - m, y = v - (p.y - p.sy / 2 - (of.y - of.sy / 2)), R = r * 2.1;
    if (x < -R || y < -R || x > half * 2 + R || y > p.sy + R) return;
    if (!t.mesh) this.tile(t);
    const { w, h, data } = t, kx = w / (half * 2), ky = h / p.sy;
    const n = Math.floor(Math.abs(Math.sin(u * 91.7 + v * 47.3)) * 1000), i0 = Math.max(0, Math.floor((x - R) * kx)), i1 = Math.min(w - 1, Math.ceil((x + R) * kx)), j0 = Math.max(0, Math.floor((y - R) * ky)), j1 = Math.min(h - 1, Math.ceil((y + R) * ky));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) / kx - x, dy = (j + 0.5) / ky - y, a = Math.atan2(dy, dx);
      const e = r * (1 + 0.1 * Math.sin(a * 3 + n) + 0.1 * Math.sin(a * 5 + n * 1.7) + 0.07 * Math.sin(a * 9 + n * 2.3)), d = Math.hypot(dx, dy) / e; // (ragged)
      const k = Math.round(255 * Math.max(0, Math.min(1, d < 1 ? 1 - d * 0.5 : 0.5 - (d - 1) * 0.5))), o = (j * w + i) * 2 + face;
      if (k > data[o]) data[o] = k;
    }
    t.tex.needsUpdate = true;
  }
  tile(t) {
    if (this.tiles.length >= (this.g.renderer?.quality === 'low' ? TILES / 3 : TILES)) {
      const old = this.tiles[0];
      this.untile(old);
      old.e.plot.list.add(old.e);
      old.e.plot.dirty = this.stale = true;
    }
    t.e.plot.list.delete(t.e);
    t.e.plot.dirty = this.stale = true;
    const p = t.part, { ux, uz, half } = alongOf(p);
    t.w = Math.max(4, Math.round(half * 2 * PX));
    t.h = Math.max(4, Math.round(p.sy * PX));
    t.data = new Uint8Array(t.w * t.h * 2);
    t.tex = new THREE.DataTexture(t.data, t.w, t.h, THREE.RGFormat, THREE.UnsignedByteType);
    t.tex.magFilter = t.tex.minFilter = THREE.LinearFilter;
    t.tex.unpackAlignment = 1;
    const geo = t.e.geo.clone(), pos = geo.attributes.position, nrm = geo.attributes.normal, at = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      at[i * 3] = ((pos.getX(i) - p.x) * ux + (pos.getZ(i) - p.z) * uz) / (half * 2) + 0.5;
      at[i * 3 + 1] = (pos.getY(i) - p.y) / p.sy + 0.5;
      const out = nrm.getX(i) * uz - nrm.getZ(i) * ux;
      at[i * 3 + 2] = Math.abs(out) > 0.7 ? Math.sign(out) : 0;
    }
    geo.setAttribute('aHole', new THREE.BufferAttribute(at, 3));
    t.mesh = this.mesh(geo, holed(staticSurface(getMaterial(p.mat)), t.tex));
    this.tiles.push(t);
  }
}
