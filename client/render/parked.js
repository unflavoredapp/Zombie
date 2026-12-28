// The cars that stand in the streets of a match (world.cars: shared/cars.js), each from a model of its own (client/models/cars, CREDITS.md there): u32 the
// length of a JSON header, then what it points into - a mesh a material, and the pictures on them. Fetched when a map has any; all of one kind are
// drawn at once, near by from the good meshes and further off from the plain ones.
import * as THREE from 'three';
import { PAINTS } from '../../shared/cars.js';

const URLS = import.meta.glob('../models/cars/*.bin', { query: '?url', import: 'default', eager: true });
const FAR = 26; // m to where the plain ones begin
const DUST = [0.86, 0.79, 0.66];
const got = {};
async function load(name) {
  const b = await (await fetch(URLS[`../models/cars/${name}.bin`])).arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = 4 + n;
  const tex = {};
  for (const [k, [o, l]] of Object.entries(H.tex)) {
    const t = (tex[k] = new THREE.Texture(await createImageBitmap(new Blob([new Uint8Array(b, at + o, l)], { type: 'image/webp' }))));
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
  return H.groups.filter((g) => g.when !== 'open').map((g) => {
    const G = new THREE.BufferGeometry(), part = (T, k, s, norm) => new THREE.BufferAttribute(new T(b.slice(at + g[k][0], at + g[k][0] + g[k][1])), s, norm);
    G.setAttribute('position', part(Float32Array, 'p', 3));
    G.setAttribute('normal', part(Int8Array, 'n', 3, true));
    G.setAttribute('uv', part(Float32Array, 'uv', 2));
    G.setIndex(part(Uint16Array, 'i', 1));
    const dust = new THREE.Color(...DUST), over = g.over ? { polygonOffset: true, polygonOffsetFactor: -g.over, polygonOffsetUnits: -g.over * 2 } : {};
    const mat = g.mat === 'glass' ? new THREE.MeshLambertMaterial({ color: 0x15171a, transparent: true, opacity: 0.55, depthWrite: false })
      : g.mat === 'clear' ? new THREE.MeshLambertMaterial({ map: tex[g.tex], transparent: true, side: THREE.DoubleSide, depthWrite: false })
      : g.mat === 'solid' ? new THREE.MeshLambertMaterial({ color: new THREE.Color(...g.c) }) : new THREE.MeshLambertMaterial({ color: dust, ...(g.tex ? { map: tex[g.tex] } : {}), ...over });
    return { geometry: G, material: mat, paint: g.mat === 'paint', solid: g.mat !== 'glass' && g.mat !== 'clear', lod: g.lod ? 1 : 0 };
  });
}

// the dark under a car: soft at the edges, so it stands on the street on any quality
let under = null;
function shade() {
  if (under) return under;
  const S = 64, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const e = (v) => Math.min(1, (1 - Math.abs((v + 0.5) / S - 0.5) * 2) / 0.35), k = e(x) * e(y);
    d[(y * S + x) * 4 + 3] = 200 * k * (2 - k);
  }
  const map = new THREE.DataTexture(d, S, S);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return (under = { g: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m: new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) });
}

export class Parked {
  constructor(scene, world) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'parked';
    scene.add(this.group);
    this.kinds = [];
    if (world.cars?.length) {
      const U = shade(), m = (this.under = new THREE.InstancedMesh(U.g, U.m, world.cars.length));
      world.cars.forEach((c, i) => m.setMatrixAt(i, new THREE.Matrix4().makeRotationY(c.ry).scale(new THREE.Vector3(2.5, 1, 5.7)).setPosition(c.x, c.y + 0.03, c.z)));
      m.frustumCulled = false;
      this.group.add(m);
    }
    const by = new Map();
    for (const c of world.cars || []) by.set(c.model, [...(by.get(c.model) || []), c]);
    for (const [name, list] of by) (got[name] ||= load(name).catch((err) => (console.warn('no car', name, err), null))).then((parts) => {
      if (!parts || this.gone) return;
      const lods = parts.some((p) => p.lod), at = list.map((c) => new THREE.Matrix4().makeRotationY(c.ry).setPosition(c.x, c.y, c.z)), tint = new THREE.Color();
      const ms = parts.map((p) => {
        const m = new THREE.InstancedMesh(p.geometry, p.material, list.length);
        m.castShadow = p.solid && (p.lod === 1 || !lods);
        m.receiveShadow = true;
        m.frustumCulled = false;
        if (p.paint) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
        this.group.add(m);
        return { m, lod: p.lod, paint: p.paint, casts: m.castShadow };
      });
      this.kinds.push({ list, at, ms, lods, key: '', tint });
      this.eye = null;
    });
  }
  // who is near enough to be drawn well
  update(eye) {
    if (this.eye && this.eye.distanceToSquared(eye) < 1) return;
    (this.eye ||= new THREE.Vector3()).copy(eye);
    for (const K of this.kinds) {
      const near = K.list.map((c) => !K.lods || Math.hypot(c.x - eye.x, c.z - eye.z) < FAR), key = near.join();
      if (key === K.key) continue;
      K.key = key;
      for (const { m, lod, paint } of K.ms) {
        let n = 0;
        K.list.forEach((c, i) => {
          if (K.lods && near[i] === !!lod) return;
          m.setMatrixAt(n, K.at[i]);
          if (paint) m.setColorAt(n, K.tint.setRGB(...PAINTS[c.paint]).multiplyScalar(1.6));
          n++;
        });
        m.count = n;
        m.instanceMatrix.needsUpdate = true;
        if (paint) m.instanceColor.needsUpdate = true;
        m.castShadow = true;
      }
    }
  }
  dispose() {
    this.gone = true;
    this.scene.remove(this.group);
    this.under?.dispose();
    for (const K of this.kinds) for (const { m } of K.ms) m.dispose(); // (their meshes and pictures are kept for the next match)
  }
}
