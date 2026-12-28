// The jumbo jet at the terminal of Conquest's map, from the outside: its hull with the windows and the open door cut out of it, the bubble of
// its upper deck, the wings, four engines, the tail and the wheels. How it stands and where its openings are: shared/airport/jumbo.js, which
// also has what of it is solid and all of what is inside. Everything is in the jet's own frame: nose to -Z, y 0 the cabin's floor.
import * as THREE from 'three';
import { JET, windowsAt } from '../../shared/airport/jumbo.js';

const { R, MID, NOSE, TAIL, DOOR, WIN, WING, ENGINES, F } = JET;
const WHITE = [0.6, 0.62, 0.65], GREY = [0.43, 0.46, 0.5], BLUE = [0.045, 0.13, 0.32], GOLD = [0.85, 0.5, 0.06], DARK = [0.03, 0.035, 0.045], METAL = [0.5, 0.52, 0.55], TIRE = [0.025, 0.025, 0.027];
const clamp = (v) => Math.max(0, Math.min(1, v));

// the hull at z: its radius and the height of its middle
function hull(z) {
  if (z < -24) {
    const t = clamp((z - NOSE) / (-24 - NOSE));
    return [R * Math.max(0.02, (1 - (1 - t) ** 2.2) ** 0.52), MID - (1 - t) ** 2 * 1.15];
  }
  if (z > 19) {
    const t = clamp((z - 19) / (TAIL - 19));
    return [R * (1 - 0.95 * t ** 1.55), MID + 2.7 * t ** 1.5];
  }
  return [R, MID];
}
// ...and the bubble over it
function bubble(z) {
  const a = clamp((z + 32.5) / 7), b = clamp((-6 - z) / 11);
  return [2.75 * Math.max(0.02, (1 - (1 - a) ** 2) ** 0.55) * (b * b * (3 - 2 * b)) ** 0.35, MID + 2.75 - (1 - a) ** 2 * 1.3 - (1 - b) ** 2 * 1.2];
}

class Mesh {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
  }
  tri(a, b, c, na, nb, nc, col) {
    for (const [v, n] of [[a, na], [b, nb], [c, nc]]) {
      this.p.push(...v);
      this.n.push(...n);
      this.c.push(...col);
    }
  }
  quad(a, b, c, d, col, n = null) {
    if (!n) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x) || 1;
      const m = x.map((q) => q / l);
      n = [m, m, m, m];
    }
    this.tri(a, b, c, n[0], n[1], n[2], col);
    this.tri(a, c, d, n[0], n[2], n[3], col);
  }
  add(geo, col) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i));
      this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.c.push(...col);
    }
  }
  build(mat) {
    const g = new THREE.BufferGeometry();
    for (const [k, v] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
// a point on a round body at z, at the angle a from straight out to the right, up; out: that much off it
const on = (body, z, a, out = 0) => {
  const [r, y] = body(z);
  return [Math.cos(a) * (r + out), y + Math.sin(a) * (r + out), z];
};
const normal = (body, z, a) => {
  const [r0] = body(z - 0.2), [r1] = body(z + 0.2), s = -(r1 - r0) / 0.4, l = Math.hypot(1, s);
  return [Math.cos(a) / l, Math.sin(a) / l, s / l];
};
// a piece of the skin between two z's and two angles
function patch(m, body, z0, z1, a0, a1, col, out = 0) {
  if (a1 < a0) [a0, a1] = [a1, a0]; // (always the same way round, so that its outside is its outside on either side of the jet)
  const at = [[z0, a0], [z0, a1], [z1, a1], [z1, a0]];
  m.quad(...at.map(([z, a]) => on(body, z, a, out)), col, at.map(([z, a]) => normal(body, z, a)));
}
// ...or a strip laid on it, in as many steps as it needs to follow it
function strip(m, body, z0, z1, a0, a1, col, out) {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 0.16)), k = Math.max(1, Math.ceil(Math.abs(z1 - z0) / 1.5));
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) patch(m, body, z0 + ((z1 - z0) * j) / k, z0 + ((z1 - z0) * (j + 1)) / k, a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n, col, out);
}
const side = (sx, y) => { // the angle of a height over the floor, on the straight of the hull
  const a = Math.asin(Math.max(-1, Math.min(1, (y - MID) / R)));
  return sx > 0 ? a : Math.PI - a;
};

function fuselage(m) {
  const wins = windowsAt();
  // the heights where one colour, or an opening, begins and ends
  const heights = [-2.93, -2.6, -2, -1.4, -0.75, -0.35, 0, 0.3, 0.62, WIN.y0, WIN.y1, DOOR.h, 2.6, 3.3, 3.9, 4.5, 4.95, 5.25, 5.43];
  const zs = new Set();
  for (let k = 0; k <= 16; k++) zs.add(NOSE + (-24 - NOSE) * (k / 16) ** 1.7);
  for (let z = -23; z < 19; z += 2) zs.add(z);
  for (let k = 0; k <= 14; k++) zs.add(19 + ((TAIL - 19) * k) / 14);
  for (const z of wins) zs.add(z - WIN.w / 2), zs.add(z + WIN.w / 2);
  zs.add(DOOR.z - DOOR.w / 2), zs.add(DOOR.z + DOOR.w / 2);
  const Z = [...zs].sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > 0.004);
  for (const sx of [1, -1]) for (let i = 0; i + 1 < Z.length; i++) {
    const z0 = Z[i], z1 = Z[i + 1], zm = (z0 + z1) / 2;
    const door = sx < 0 && Math.abs(zm - DOOR.z) < DOOR.w / 2;
    const win = wins.some((z) => Math.abs(z - zm) < WIN.w / 2) && !(sx < 0 && Math.abs(zm - DOOR.z) < DOOR.w / 2 + 0.6);
    for (let k = 0; k + 1 < heights.length; k++) {
      const y0 = heights[k], y1 = heights[k + 1], ym = (y0 + y1) / 2;
      if (door && ym > 0 && ym < DOOR.h) continue;
      if (win && ym > WIN.y0 && ym < WIN.y1) continue;
      const col = ym < -0.75 ? GREY : ym < -0.35 ? GOLD : ym < 0.3 ? BLUE : WHITE;
      patch(m, hull, z0, z1, side(sx, y0), side(sx, y1), col);
    }
  }
  // the frames of the doors, the open one's and those that are shut; and of the windows
  const frame = (sx, z0, z1, y0, y1, w, col, out) => {
    for (const z of [z0, z1]) strip(m, hull, z - w / 2, z + w / 2, side(sx, y0), side(sx, y1), col, out);
    for (const y of [y0, y1]) strip(m, hull, z0, z1, side(sx, y - w / 2), side(sx, y + w / 2), col, out);
  };
  for (const [sx, z] of [[-1, DOOR.z], [1, DOOR.z], [-1, -9.2], [1, -9.2], [-1, 17.3], [1, 17.3]]) frame(sx, z - DOOR.w / 2, z + DOOR.w / 2, 0, DOOR.h, 0.05, METAL, 0.012);
  for (const sx of [1, -1]) for (const z of wins) if (sx > 0 || Math.abs(z - DOOR.z) > DOOR.w / 2 + 0.6) frame(sx, z - WIN.w / 2, z + WIN.w / 2, WIN.y0, WIN.y1, 0.05, METAL, 0.01);
}
function upperDeck(m) {
  const Z = [];
  for (let k = 0; k <= 10; k++) Z.push(-32.5 + 7 * (k / 10) ** 1.6);
  for (let z = -24; z <= -6; z += 1.5) Z.push(z);
  for (let i = 0; i + 1 < Z.length; i++) for (let k = 0; k < 22; k++) patch(m, bubble, Z[i], Z[i + 1], -0.35 + (3.84 * k) / 22, -0.35 + (3.84 * (k + 1)) / 22, WHITE);
  for (const sx of [1, -1]) for (let z = -25; z < -13; z += 1.1) {
    const a = sx > 0 ? 0.16 : Math.PI - 0.16;
    strip(m, bubble, z - 0.18, z + 0.18, a, a + sx * 0.17, DARK, 0.04);
  }
  // the cockpit: six panes round the front of it
  for (const sx of [1, -1]) for (const [a0, a1] of [[1.14, 1.53], [0.72, 1.1], [0.3, 0.68]]) {
    const f = (a) => (sx > 0 ? a : Math.PI - a);
    strip(m, bubble, -31.55 + (1.53 - a1) * 0.45, -30.65 + (1.53 - a1) * 0.6, f(a0), f(a1), DARK, 0.07);
  }
}
// a wing, a tailplane or a fin out of cross-sections: [{ p: the front edge, chord, t: how thick }], along: which way is up from its flat
function lifting(m, secs, up, colOf) {
  const foil = [[0, 0], [0.03, 0.4], [0.12, 0.8], [0.32, 1], [0.62, 0.66], [1, 0.05], [0.62, -0.42], [0.32, -0.62], [0.12, -0.52], [0.03, -0.3]];
  const ring = (s) => foil.map(([u, v]) => [s.p[0] + up[0] * v * s.t, s.p[1] + up[1] * v * s.t, s.p[2] + u * s.chord]);
  for (let i = 0; i + 1 < secs.length; i++) {
    const A = ring(secs[i]), B = ring(secs[i + 1]);
    for (let k = 0; k < foil.length; k++) {
      const j = (k + 1) % foil.length;
      m.quad(A[k], A[j], B[j], B[k], colOf(i, k));
    }
  }
  const last = ring(secs[secs.length - 1]);
  for (let k = 1; k + 1 < last.length; k++) m.tri(last[0], last[k], last[k + 1], [Math.sign(last[0][0]) || 0, 0.4, 0], [Math.sign(last[0][0]) || 0, 0.4, 0], [Math.sign(last[0][0]) || 0, 0.4, 0], colOf(secs.length - 2, 1));
}
function wings(m) {
  const { z, chord, tipZ, tipChord, span, y, tipY } = WING;
  const at = (x) => {
    const t = (x - 2.5) / (span - 2.5);
    return { p: [x, y + (tipY - y) * t, z + (tipZ - z) * t], chord: chord * (1 - t) ** 1.25 + tipChord * (1 - (1 - t) ** 1.25), t: 0.72 - 0.52 * t };
  };
  for (const sx of [1, -1]) {
    const mir = (s) => ({ ...s, p: [s.p[0] * sx, s.p[1], s.p[2]] });
    lifting(m, [2.5, 6, 10, 14, 18.5, 23, span].map((x) => mir(at(x))), [0, 1], (i, k) => (k < 2 || k > 7 ? METAL : GREY));
    // the winglet
    const e = at(span);
    lifting(m, [mir(e), mir({ p: [span + 0.5, e.p[1] + 1, e.p[2] + 1.2], chord: 2.2, t: 0.12 }), mir({ p: [span + 0.8, e.p[1] + 2.3, e.p[2] + 2.6], chord: 1.1, t: 0.07 })], [0.8 * sx, 0.3], () => BLUE);
    // the fairings under the flaps
    for (const x of [6.5, 14, 21]) {
      const s = at(x);
      const g = new THREE.SphereGeometry(1, 10, 8).scale(0.2, 0.26, 1.7).translate(x * sx, s.p[1] - s.t * 0.55, s.p[2] + s.chord * 0.86);
      m.add(g, GREY);
    }
    for (const [ex, ez] of ENGINES) engine(m, ex * sx, -F + 1.72, ez, at(ex));
    // the tailplane
    lifting(m, [[1, 3.5, 28.5, 5.2, 0.34], [5.5, 4.1, 31.4, 3.5, 0.22], [10.2, 4.75, 34.4, 1.9, 0.1]].map(([x, h, q, c, t]) => ({ p: [x * sx, h, q], chord: c, t })), [0, 1], () => GREY);
  }
  // the fin
  lifting(m, [[4.2, 24.2, 11.6, 0.34], [7.4, 27.4, 8.8, 0.3], [10.6, 30.6, 6.3, 0.22], [13.6, 33.6, 4.2, 0.14]].map(([h, q, c, t]) => ({ p: [0, h, q], chord: c, t })), [1, 0], (i) => (i === 1 ? GOLD : BLUE));
}
function engine(m, x, y, z, wing) {
  const turn = (pts, col, seg = 28) => m.add(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).rotateX(Math.PI / 2).translate(x, y, z), col);
  turn([[1.06, 0.35], [1.14, 0.05], [1.24, 0], [1.32, 0.12], [1.36, 0.4]], METAL);
  turn([[1.36, 0.4], [1.4, 1.3], [1.34, 2.4], [1.14, 3.3]], WHITE);
  turn([[1.14, 3.3], [1.02, 3.3], [0.84, 3.1]], DARK);
  turn([[0.84, 2.9], [0.8, 3.6], [0.56, 4.4], [0.5, 4.4]], METAL);
  turn([[0.34, 4.2], [0.24, 4.8], [0.01, 5.2]], DARK);
  turn([[1.1, 0.3], [1.08, 0.95]], DARK);
  // the fan: a dark disc, its blades and its nose
  m.add(new THREE.CircleGeometry(1.08, 28).rotateY(Math.PI).translate(x, y, z + 0.95), DARK);
  for (let k = 0; k < 20; k++) m.add(new THREE.BoxGeometry(0.1, 0.74, 0.03).rotateY(0.5).translate(0, 0.68, 0).rotateZ((k * Math.PI) / 10).translate(x, y, z + 0.86), GREY);
  turn([[0.01, 0.42], [0.18, 0.6], [0.32, 0.9]], METAL, 18);
  // the pylon, up and back to the wing
  const top = wing.p[1] - 0.05, front = wing.p[2] + 0.4;
  for (const s of [1, -1]) m.quad([x + s * 0.14, y + 1.25, z + 1.1], [x + s * 0.14, y + 1, z + 4.2], [x + s * 0.14, top - 0.15, front + 3.4], [x + s * 0.14, top + 0.12, front], GREY);
  m.quad([x - 0.14, y + 1.25, z + 1.1], [x + 0.14, y + 1.25, z + 1.1], [x + 0.14, top + 0.12, front], [x - 0.14, top + 0.12, front], GREY);
}
function gear(m) {
  const cyl = (r, h, x, y, z, col, turn = false) => m.add((turn ? new THREE.CylinderGeometry(r, r, h, 20).rotateZ(Math.PI / 2) : new THREE.CylinderGeometry(r, r, h, 12)).translate(x, y, z), col);
  const wheel = (x, z, r, w) => {
    cyl(r, w, x, -F + r, z, TIRE, true);
    cyl(r * 0.52, w + 0.03, x, -F + r, z, METAL, true);
  };
  for (const sx of [1, -1]) {
    for (const z of [5.9, 7.5, 9]) for (const dx of [-0.5, 0.5]) wheel(sx * 3.1 + dx, z - 0.8, 0.6, 0.42);
    m.add(new THREE.BoxGeometry(0.24, 0.24, 3.4).translate(sx * 3.1, -F + 0.62, 6.7), METAL);
    cyl(0.17, 2.3, sx * 3.1, -F + 1.7, 6.7, METAL);
    m.add(new THREE.BoxGeometry(0.06, 1, 2.6).translate(sx * 3.75, -F + 2.35, 6.7), WHITE);
  }
  for (const dx of [-0.36, 0.36]) wheel(dx, -25.5, 0.52, 0.3);
  cyl(0.13, 1.9, 0, -F + 1.4, -25.5, METAL);
  for (const sx of [1, -1]) m.add(new THREE.BoxGeometry(0.05, 0.9, 1.9).translate(sx * 0.62, -F + 1.85, -26.2), WHITE);
  // the belly between the wings
  m.add(new THREE.SphereGeometry(1, 26, 14).scale(3.7, 1.25, 9.6).translate(0, -1.95, 1.4), GREY);
}
// the name along the hull, over the windows
function letters() {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 128;
  const c = cv.getContext('2d');
  c.font = 'italic 700 118px Oswald, "Arial Narrow", Arial, sans-serif';
  c.fillStyle = '#12264f';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('MYTRIGGER AIR', 512, 68, 1000);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshPhongMaterial({ map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, specular: 0x222222 });
  const g = new THREE.Group(), z0 = -8, z1 = 4, n = 6;
  for (const sx of [1, -1]) {
    const p = [], uv = [], nn = [], ix = [];
    for (let i = 0; i <= n; i++) for (const [e, z] of [[0, sx > 0 ? z1 : z0], [1, sx > 0 ? z0 : z1]]) {
      const a = side(sx, 2.05 + (1.35 * i) / n);
      p.push(...on(hull, z, a, 0.02));
      nn.push(...normal(hull, z, a));
      uv.push(e, i / n);
    }
    for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(ix);
    g.add(new THREE.Mesh(q, mat));
  }
  return g;
}

/** The jet, where it stands. at: world.front.jet { x, z, ry, y } */
export function createAirliner(at) {
  const m = new Mesh();
  fuselage(m);
  upperDeck(m);
  wings(m);
  gear(m);
  // (both sides: one looks along the skin from the cabin, through its windows. It shines a little, being painted)
  const g = new THREE.Group();
  g.name = 'airliner';
  g.add(m.build(new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: 0x3a3e44, shininess: 38 })), letters());
  g.position.set(at.x, at.y, at.z);
  g.rotation.y = at.ry;
  g.updateMatrixWorld(true);
  g.traverse((o) => (o.matrixAutoUpdate = false));
  return g;
}
export function dropAirliner(g) {
  g.removeFromParent();
  g.traverse((o) => {
    o.geometry?.dispose();
    o.material?.map?.dispose();
    o.material?.dispose();
  });
}
