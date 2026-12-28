// The patch on a soldier's sleeves: the badge of their rank and nothing else (client/ui/ranks.js), laid on the cloth of either upper arm and going
// with the bone. Its shape is taken off the body it is for, once; its picture is made once for each level.
import * as THREE from 'three';
import { rankIcon } from '../../ui/ranks.js';

const UARM = [9, 13]; // (the bones: characters/skeleton.js, the left and the right)
const TOP = -0.075, SIZE = 0.088, OFF = 0.0035; // m below the shoulder's joint, m across, m off the cloth
const N = 5;
const FAR = 32; // m: past this it is not drawn

const shapes = new Map(), looks = new Map();

function shapeOf(rig, k) {
  const key = rig.soldier * 2 + k;
  if (shapes.has(key)) return shapes.get(key);
  const { P } = rig, p = rig.geometry.attributes.position, j = rig.geometry.attributes.skinIndex, w = rig.geometry.attributes.skinWeight;
  const s = k ? 1 : -1, bx = s * P.shoulderW, by = P.shoulderY, near = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) - by, x = (p.getX(i) - bx) * s, z = p.getZ(i);
    if (y < TOP - SIZE - 0.05 || y > TOP + 0.05 || x < -0.02) continue;
    let own = 0;
    for (let q = 0; q < 4; q++) if (j.getComponent(i, q) >= UARM[k] - 1 && j.getComponent(i, q) <= UARM[k]) own += w.getComponent(i, q);
    if (own > 0.4) near.push([x, y, z]);
  }
  // (how far out the cloth is, looked for in from the side at every corner of a small sheet)
  const at = (y, z) => {
    let sum = 0, all = 0;
    for (const v of near) {
      const d2 = (v[1] - y) ** 2 + (v[2] - z) ** 2, f = Math.exp(-d2 / 0.00022) * Math.exp(v[0] * 60);
      sum += f * v[0];
      all += f;
    }
    return all > 1e-9 ? sum / all : 0.055;
  };
  const zs = near.map((v) => v[2]).sort((a, b) => a - b), mid = zs.length ? (zs[Math.floor(zs.length * 0.05)] + zs[Math.floor(zs.length * 0.95)]) / 2 : 0;
  const pos = [], uv = [], ix = [];
  for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) {
    const y = TOP - (SIZE * b) / N, z = mid + SIZE * (a / N - 0.5);
    pos.push(s * (at(y, z) + OFF), y, z);
    uv.push(s > 0 ? 1 - a / N : a / N, 1 - b / N);
    if (a < N && b < N) {
      const q = b * (N + 1) + a;
      ix.push(...(s > 0 ? [q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1] : [q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  shapes.set(key, g);
  return g;
}
function lookOf(level) {
  let m = looks.get(level);
  if (m) return m;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  m = new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  looks.set(level, m);
  const img = new Image();
  img.onload = () => {
    c.getContext('2d').drawImage(img, 4, 4, 120, 120);
    map.needsUpdate = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rankIcon(level).replace('<svg ', '<svg width="256" height="256" '))}`;
  return m;
}

// sv: a Survivor that is a soldier. level 0: none
export function wearRank(sv, level) {
  if (!level || !sv.soldier || sv.zombie) {
    for (const m of sv.rankPatch || []) m.visible = false;
    return;
  }
  sv.rankPatch ||= UARM.map((b) => {
    const m = new THREE.Mesh();
    m.name = 'rank';
    m.castShadow = false;
    m.renderOrder = 1;
    sv.bones[b].add(m);
    return m;
  });
  sv.rankPatch.forEach((m, k) => {
    m.geometry = shapeOf(sv.soldier, k);
    m.material = lookOf(level);
    m.visible = true;
  });
}
export const rankSeen = (sv, d) => {
  if (sv.rankPatch) for (const m of sv.rankPatch) m.visible = d < FAR && !!sv.rank && !sv.zombie;
};
