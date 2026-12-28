// A gun modelled outside the game (client/models/guns/CREDITS.txt), as scripts/soldiers/guns.mjs packs it: each moving part's triangles, near for the
// hands, light for everybody else's.
import * as THREE from 'three';
import { WR } from '../charTextures.js';

const CELL = { G: WR.GUNMETAL, P: WR.POLYMER, S: WR.STEEL, F: WR.PLAIN, L: WR.GLASS };
const bytes = (b64) => {
  const s = atob(b64), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a.buffer;
};

/** Puts its parts into P (parts.js PartSet). */
export function unpack(P, data) {
  for (const [part, cell, color, pos, idx, nor] of P.hi ? data.near : data.far) {
    const q = new Int16Array(bytes(pos)), p = new Float32Array(q.length), uv = new Float32Array((q.length / 3) * 2);
    for (let i = 0; i < q.length; i++) p[i] = q[i] / 4e4;
    for (let i = 0; i < q.length / 3; i++) {
      uv[i * 2] = Math.min(0.99, Math.max(0.01, 0.35 - p[i * 3 + 2])); // (the finish runs along the gun)
      uv[i * 2 + 1] = Math.min(0.99, Math.max(0.01, 0.3 + p[i * 3 + 1] + p[i * 3]));
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(idx)), 1));
    if (nor) g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(bytes(nor)), (v) => v / 127), 3));
    else g = g.toNonIndexed(); // (the light one is flat, face by face)
    P.get(part).geom(0, g, { region: CELL[cell], color, mottle: 0.02, keepNormals: !!nor, ...(cell === 'F' ? { glow: 0.6, ao: false } : {}) });
  }
}
