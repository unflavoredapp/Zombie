// The rope of the cave's shafts (client/game/ropes.js): the bolt it hangs from, the line itself, and our own hands on it.
// createAnchor()                   an iron stake with an eye, leaning away from the drop (the drop at +Z)
// createRopeLine(from, lip, y1)    the rope: from the eye over the lip and straight down to height y1, a coil at its end
// createRopeView()                 the rope before the eye, the eye at the origin looking down -Z, and our two arms on
//                                  it (weapons/hands.js: the hands that hold everything else); userData.pose(v, trav, time): sliding (v < 0) the rope runs through them, the low one braking at the
//                                  hip; climbing they go hand over hand
import * as THREE from 'three';
import { MeshBuilder, partsToGroup } from '../materials.js';
import { ikTwoBone } from './skinning.js';
import { handQ } from './weapons/parts.js';
import { VMArm, ARM_L1, ARM_L2 } from './weapons/hands.js';

const HEMP = [0.5, 0.4, 0.24];
// how a hand closes on it: the thumb up, the palm to the rope from its own side, the fingers round the far side of it
const HOLD = [handQ(-1, [0.72, 0.16, -0.68], [0.7, 0, 0.72]), handQ(1, [-0.72, 0.1, -0.68], [-0.7, 0, 0.72])];
const SHOULDER = [new THREE.Vector3(-0.4, -0.26, -0.14), new THREE.Vector3(0.33, -0.4, -0.12)];
const POLE = [new THREE.Vector3(-1, -0.75, 0.2), new THREE.Vector3(1, -0.6, 0.2)];

export function createAnchor() {
  const b = new MeshBuilder(2201, { ao: false });
  b.cylBetween('rust', [0, -0.25, 0.05], [0, 0.72, -0.12], 0.022, 0.026, 8);
  b.cyl('rust', 0.045, 0.045, 0.03, 8, { p: [0, 0.73, -0.12] });
  b.torus('steel', 0.05, 0.011, 5, 12, Math.PI * 2, { p: [0, 0.6, -0.07] });
  b.box('wood', 0.5, 0.07, 0.16, { p: [0, 0.03, 0.42], c: [0.36, 0.27, 0.17] }); // (a plank for it to run over)
  // a rag tied to it, that shows it from across a room
  b.box('paint', 0.05, 0.2, 0.012, { p: [0.04, 0.46, -0.04], r: [0.1, 0.3, 0.12], c: [0.75, 0.12, 0.05] });
  return partsToGroup(b.build(), 'rope_anchor');
}

// a tube with the lay of the rope painted on it: darker and lighter along the twist
function twisted(points, r) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1);
  const len = curve.getLength();
  const geo = new THREE.TubeGeometry(curve, Math.max(8, Math.round(len * 4)), r, 6);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = 0.75 + 0.35 * (((i % 7) + Math.floor(i / 7) * 2) % 6 < 3 ? 1 : 0);
    for (let c = 0; c < 3; c++) col[i * 3 + c] = HEMP[c] * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

export function createRopeLine(from, lip, y1) {
  const [x, y, z] = lip;
  const pts = [from, [(from[0] + x) / 2, (from[1] + y) / 2 - 0.05, (from[2] + z) / 2], [x, y - 0.1, z]];
  for (let h = y - 2; h > y1; h -= 2) pts.push([x, h, z]);
  pts.push([x, y1 + 0.05, z], [x + 0.25, y1, z + 0.1], [x + 0.1, y1 + 0.02, z + 0.4], [x - 0.25, y1 + 0.03, z + 0.15]);
  const m = new THREE.Mesh(twisted(pts, 0.019), new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.name = 'rope_line';
  return m;
}

export function createRopeView() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.color.setScalar(1.7);
  const g = new THREE.Group();
  g.name = 'rope_view';
  const rope = new THREE.Mesh(twisted([[0, -1.1, -0.44], [0, -0.35, -0.47], [0, 0.3, -0.5], [0, 1.6, -0.52]], 0.0145), mat);
  g.add(rope);
  const arms = [new VMArm(-1), new VMArm(1)];
  for (const a of arms) {
    a.setPose('rope');
    g.add(a.shoulder);
  }
  const at = [new THREE.Vector3(), new THREE.Vector3()];
  const [c, qU, qL] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion()];
  // (a ladder's rails and rungs, in place of the rope)
  const steel = new THREE.MeshLambertMaterial({ color: 0x9aa3a8 });
  const rungs = new THREE.Group();
  for (const x of [-0.21, 0.21]) rungs.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 3, 0.04).translate(x, 0.2, -0.5), steel));
  const steps = new THREE.Group();
  for (let k = -3; k < 6; k++) steps.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.026, 0.026).translate(0, k * 0.3, -0.5), steel));
  rungs.add(steps);
  rungs.visible = false;
  g.add(rungs);
  g.userData.pose = (v, trav, time, ladder = false) => {
    rope.visible = !ladder;
    rungs.visible = ladder;
    steps.position.y = -(((v < 0 ? -trav : trav) % 0.3) || 0);
    const [L, R] = at;
    let open = -1; // (the hand that is off it, going up past the other)
    const zAt = (y) => -0.47 - y * 0.03;
    if (v > 0.3) {
      // hand over hand: one holds while the other goes up past it
      const u = (trav * 1.35) % 2;
      const go = (t) => (t < 1 ? 0.16 - 0.34 * t : -0.18 + 0.34 * (t - 1)); // (down with the rope, then up to it again)
      const a = go(u);
      const b = go((u + 1) % 2);
      const lift = (t) => (t > 1 ? 0.05 * Math.sin((t - 1) * Math.PI) : 0);
      if (lift(u) > 0.02) open = 0;
      else if (lift((u + 1) % 2) > 0.02) open = 1;
      L.set(-lift(u), a, zAt(a) + lift(u));
      R.set(lift((u + 1) % 2), b - 0.02, zAt(b) + lift((u + 1) % 2));
    } else {
      // the left holds high, the rope running through it; the right brakes, low
      const sl = v < -0.3 ? 1 : 0;
      const j = sl * Math.sin(time * 34) * 0.004;
      L.set(j, 0.07 + 0.015 * Math.sin(time * 2.1), zAt(0.07));
      R.set(-j, -0.13 - 0.02 * sl, zAt(-0.13) + 0.01);
    }
    if (ladder) {
      // hand over hand up the rails
      const u = Math.sin(trav * 3.2) * 0.14;
      L.set(-0.21, 0.02 + u, -0.5);
      R.set(0.21, -0.04 - u, -0.5);
      open = -1;
    }
    arms.forEach((arm, k) => {
      arm.setPose(k === open ? 'support' : 'rope');
      arm.gripCenter(c, 'rope').applyQuaternion(HOLD[k]);
      c.subVectors(at[k], c);
      arm.shoulder.position.copy(SHOULDER[k]);
      ikTwoBone(SHOULDER[k], c, ARM_L1, ARM_L2, POLE[k], qU, qL);
      arm.orient(qU, qL, HOLD[k]);
    });
    // (the lay of the rope goes by between the hands: a turn of it every 9 cm)
    rope.position.y = -(((v < 0 ? -trav : trav) % 0.0953) || 0);
  };
  g.userData.pose(0, 0, 0);
  return g;
}
