// How deep the hands at the bomb (client/render/models/bombhands.js) go into it, all through both sequences: every vertex of each hand against the
// solids of the case, the timer, the guard, the wires and the cutters' grips. Prints the worst of each for each hand, and when. No browser.
//   node scripts/clip/bomb-hands.js [--all]
import './dom-stub.js';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
const { useHand, LiveHand } = await import('../../client/render/models/weapons/handmodel.js');
const buf = readFileSync(new URL('../../client/assets/hands/hand.glb', import.meta.url));
useHand(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const { bombAt, HOLD } = await import('../../client/render/models/bombhands.js');
const { CASE, GUARD, KEYS, WIRES, OPEN, CUT_OPEN, keyAt } = await import('../../client/render/models/bombkit.js');
const { poseDigits } = await import('../../client/render/models/weapons/hands.js');
const { SND } = await import('../../shared/bomb.js');

const X = CASE.W / 2, Z = CASE.D / 2, T = CASE.T, F = CASE.FLOOR;
const box = (x0, x1, y0, y1, z0, z1) => ({ x0, x1, y0, y1, z0, z1 });
const inBox = (b, p) => Math.min(p.x - b.x0, b.x1 - p.x, p.y - b.y0, b.y1 - p.y, p.z - b.z0, b.z1 - p.z);
const inCaps = (a, b, r, p) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const u = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy + (p.z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
  return r - Math.hypot(p.x - a[0] - dx * u, p.y - a[1] - dy * u, p.z - a[2] - dz * u);
};
const solid = {
  case: [box(-X, X, 0, F, -Z, Z), box(-X, -X + T, 0, CASE.H, -Z, Z), box(X - T, X, 0, CASE.H, -Z, Z), box(-X, X, 0, CASE.H, -Z, -Z + T), box(-X, X, 0, CASE.H, Z - T, Z)],
  charges: [box(-0.138, -0.015, F, F + 0.0125, -0.058, 0.05)],
  timer: [box(0.012, X - T, F, F + 0.0095, -0.094, 0.092), box(0.024, 0.133, F, F + 0.0135, -0.086, -0.0425)],
};
export const depths = (what, end, step = 1 / 60) => {
  const hands = [new LiveHand(poseDigits({ curl: Array(4).fill([0.3, 0.3, 0.3]), spread: 0, thumb: [[0, -1, -1], [0, -1, 0]], center: [0, 0, 0] }), 1), new LiveHand(poseDigits({ curl: Array(4).fill([0.3, 0.3, 0.3]), spread: 0, thumb: [[0, -1, -1], [0, -1, 0]], center: [0, 0, 0] }), -1)];
  const worst = {}, p = new THREE.Vector3(), q = new THREE.Vector3();
  let S;
  const note = (hand, name, d, t) => {
    const k = `${hand} ${name}`;
    if (d > (worst[k]?.d ?? 0.0005)) worst[k] = { d, t };
  };
  for (let t = 0; t <= end + 1e-6; t += step) {
    S = bombAt(what, t, S);
    const K = S.kit;
    const lid = new THREE.Matrix4().makeTranslation(0, CASE.H, -Z).multiply(new THREE.Matrix4().makeRotationX(-K.lid * OPEN)).invert();
    const guard = new THREE.Matrix4().makeTranslation(GUARD.x, GUARD.y, GUARD.z - 0.024).multiply(new THREE.Matrix4().makeRotationX(-K.guard * 1.75)).invert();
    [['R', S.R], ['L', S.L]].forEach(([name, H], i) => {
      hands[i].set(poseDigits(H.pose));
      const P = hands[i].geometry.attributes.position.array;
      for (let k = 0; k < P.length; k += 3) {
        q.set(P[k], P[k + 1], P[k + 2]);
        if (i === 0 && what === 2) {
          // the grips, in the hand's own space
          for (const [s, a] of [[1, CUT_OPEN], [-1, CUT_OPEN - 2 * S.open]]) {
            const c = Math.cos(a), n = Math.sin(a), at = [[0.0088, 0.022], [0.0112, 0.05], [0.0104, 0.082], [0.0078, 0.114]].map(([x, z]) => [HOLD.x + s * x * c + z * n, HOLD.y, HOLD.z - s * x * n + z * c]);
            for (let j = 0; j < 3; j++) note('R', 'grips', inCaps(at[j], at[j + 1], 0.0054, q), t);
          }
        }
        p.copy(q).applyQuaternion(H.q).add(H.w);
        for (const s in solid) for (const b of solid[s]) note(name, s, inBox(b, p), t);
        for (let j = 0; j < 12; j++) {
          const [x, y, z] = keyAt(j), top = y - (j === K.pressed ? K.press * 0.0032 : 0);
          note(name, 'keys', inBox(box(x - KEYS.w / 2, x + KEYS.w / 2, F, top, z - KEYS.d / 2, z + KEYS.d / 2), p), t);
        }
        WIRES.forEach((w, j) => {
          if (K.cut[j] > 0) return;
          const top = 0.082 + K.lift[j] * 0.03, at = [[w.x, 0.052, -0.078], [w.x, 0.064, -0.075], [w.x, top - 0.011, -0.045], [w.x, top - 0.0025, -0.018], [w.x, top, 0], [w.x, top - 0.0025, 0.016], [w.x, top - 0.011, 0.038], [w.x, 0.064, 0.062], [w.x, 0.05, 0.067]];
          for (let n = 0; n < 8; n++) note(name, `wire ${j}`, inCaps(at[n], at[n + 1], 0.0021, p), t);
        });
        q.copy(p).applyMatrix4(guard);
        note(name, 'guard', inBox(box(-0.0105, 0.0105, 0, 0.0205, 0, 0.041), q), t);
        q.copy(p).applyMatrix4(lid);
        note(name, 'lid', inBox(box(-X, X, 0, CASE.LID, 0, CASE.D), q), t);
      }
    });
  }
  return worst;
};
if (process.argv[1]?.endsWith('bomb-hands.js')) for (const [n, w, e] of [['arming', 1, SND.ARM], ['cutting', 2, SND.CUT]]) {
  console.log(n);
  for (const [k, v] of Object.entries(depths(w, e)).sort((a, b) => b[1].d - a[1].d)) console.log(`  ${k.padEnd(12)} ${(v.d * 1000).toFixed(1)} mm at ${v.t.toFixed(2)} s`);
}
