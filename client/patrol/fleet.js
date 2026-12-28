// The cars that came as models (models/*.bin, packed by hand; models/CREDITS.md): u32 the length of a JSON header, then what it points into - a mesh a
// material and the pictures on them. Fetched once, when Patrol is first played; until they are here the plain ones (cars.js) stand in.
import * as THREE from 'three';
import { modelOf as own } from '../../shared/patrol/patrol.js';

// Some of the models may only be used where the game makes no money (CREDITS.md says which). They are all in this one list: false here, and the game
// does without them - others drive in their stead.
const NONCOMMERCIAL = true;
const NC = NONCOMMERCIAL ? {
  muscle_a: new URL('./models/muscle_a.bin', import.meta.url).href, muscle_b: new URL('./models/muscle_b.bin', import.meta.url).href,
  charger: new URL('./models/charger.bin', import.meta.url).href, charger_police: new URL('./models/charger_police.bin', import.meta.url).href,
  ambulance: new URL('./models/ambulance.bin', import.meta.url).href,
} : {};
const URLS = {
  ...NC, charger_ev: new URL('./models/charger_ev.bin', import.meta.url).href, exotic: new URL('./models/exotic.bin', import.meta.url).href,
  saloon: new URL('./models/saloon.bin', import.meta.url).href, suv_a: new URL('./models/suv_a.bin', import.meta.url).href,
  suv_b: new URL('./models/suv_b.bin', import.meta.url).href, pickup: new URL('./models/pickup.bin', import.meta.url).href, coupe: new URL('./models/coupe.bin', import.meta.url).href,
};
// where the lamps are: L, w, the height of the head and the tail lamps, the bar's height and how far back it is, and where a dash camera is (ahead, up)
export const FIT = {
  saloon: { L: 5.05, w: 1.92, hy: 0.76, ty: 0.92, by: 1.6, bz: 0.02, dash: [1.0, 1.42] }, suv_a: { L: 4.75, w: 1.95, hy: 0.98, ty: 1.08, by: 1.79, bz: 0.32, dash: [1.15, 1.62] },
  suv_b: { L: 4.75, w: 1.95, hy: 0.98, ty: 1.08, by: 1.79, bz: 0.32, dash: [1.15, 1.62] }, pickup: { L: 5.2, w: 2.0, hy: 0.86, ty: 0.86 }, charger_police: { L: 4.95, w: 1.9, hy: 0.74, ty: 0.92, by: 1.53, bz: 0.25, dash: [0.95, 1.42] },
  ambulance: { L: 5.8, w: 1.95, hy: 0.8, ty: 1.95, by: 2.5, bz: -0.3 },
  muscle_a: { L: 4.85, w: 1.85, hy: 0.72, ty: 0.8 }, muscle_b: { L: 4.85, w: 1.85, hy: 0.72, ty: 0.8 }, charger: { L: 4.9, w: 1.9, hy: 0.72, ty: 0.9 }, charger_ev: { L: 4.95, w: 1.85, hy: 0.7, ty: 0.87 }, exotic: { L: 4.4, w: 1.9, hy: 0.62, ty: 0.75 },
  coupe: { L: 4.45, w: 1.7, hy: 0.62, ty: 0.78 },
};
const got = {};
async function fetchOne(name) {
  const b = await (await fetch(URLS[name])).arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = 4 + n;
  const tex = {};
  for (const [k, [o, l]] of Object.entries(H.tex)) {
    const t = (tex[k] = new THREE.Texture(await createImageBitmap(new Blob([new Uint8Array(b, at + o, l)], { type: 'image/webp' }))));
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
  return H.groups.map((g) => {
    const G = new THREE.BufferGeometry(), part = (T, k, s, norm) => new THREE.BufferAttribute(new T(b.slice(at + g[k][0], at + g[k][0] + g[k][1])), s, norm);
    G.setAttribute('position', part(Float32Array, 'p', 3));
    G.setAttribute('normal', part(Int8Array, 'n', 3, true));
    G.setAttribute('uv', part(Float32Array, 'uv', 2));
    G.setIndex(part(Uint16Array, 'i', 1));
    const over = g.over ? { polygonOffset: true, polygonOffsetFactor: -g.over, polygonOffsetUnits: -g.over * 2 } : {};
    const mat = g.mat === 'glass' ? new THREE.MeshLambertMaterial({ color: 0x0b1014, transparent: true, opacity: 0.42, depthWrite: false }) : g.mat === 'clear' ? new THREE.MeshLambertMaterial({ map: tex[g.tex], transparent: true, side: THREE.DoubleSide, depthWrite: false }) : g.mat === 'solid' ? new THREE.MeshLambertMaterial({ color: new THREE.Color(...g.c) }) : new THREE.MeshLambertMaterial({ ...(g.tex ? { map: tex[g.tex] } : {}), ...over });
    return { geometry: G, material: mat, paint: g.mat === 'paint', glass: g.mat === 'glass', when: g.when, lod: g.lod ? 1 : 0 };
  });
}
const THINGS = import.meta.glob('./props/*.bin', { query: '?url', import: 'default', eager: true });
for (const [f, u] of Object.entries(THINGS)) URLS['../' + f.slice(8, -4)] = u;
// one of the small things (props/): [{ geometry, material }]
export const thing = (name) => fleet('../' + name);
export const fleet = (name) => (got[name] ||= fetchOne(name).catch((err) => (console.warn('patrol: no', name, err), null)));
export const FLEET = Object.keys(URLS).filter((k) => k[0] !== '.');
// which of them a car is (shared/patrol/patrol.js), or what stands in for one that is not here
export const modelOf = (c, CAR) => {
  const k = own(c);
  return !k || URLS[k] ? k : c.type === CAR.POLICE ? 'saloon' : c.type === CAR.COUPE || c.type === CAR.SEDAN ? 'coupe' : '';
};
