// The ankle monitor on a player's right leg (server/tagged.js): a black strap round the shin over the boot with a box on the outside of it and a
// light that blinks. The strap is laid on the leg it is for, as far out as the cloth or the boot goes all the way round, so it goes through neither.
import * as THREE from 'three';
import { SHIN_R as SHIN } from './characters/skeleton.js';

const N = 28, H = 0.034, UP = 0.115; // the strap: its corners, its height, how far over the ankle's joint
const shapes = new Map();
let black, box, lamp;

function shapeOf(rig) {
  if (shapes.has(rig.soldier)) return shapes.get(rig.soldier);
  const { P } = rig, G = rig.geometry, p = G.attributes.position, j = G.attributes.skinIndex, w = G.attributes.skinWeight;
  const by = P.kneeY, y = P.ankleY + UP, near = [];
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getY(i) - y) > H * 0.5 + 0.022) continue;
    let own = 0;
    for (let q = 0; q < 4; q++) if (j.getComponent(i, q) >= SHIN && j.getComponent(i, q) <= SHIN + 1) own += w.getComponent(i, q);
    if (own > 0.4) near.push([p.getX(i), p.getZ(i)]);
  }
  const mid = (k) => (near.length ? (Math.min(...near.map((v) => v[k])) + Math.max(...near.map((v) => v[k]))) / 2 : 0), cx = mid(0), cz = mid(1);
  const far = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    let r = 0.05;
    // (how far the leg goes this way: its corners between here and either neighbour count)
    for (const [x, z] of near) {
      const d = Math.hypot(x - cx, z - cz);
      if (d > 1e-4 && ((x - cx) * c + (z - cz) * s) / d > Math.cos((Math.PI * 2.6) / N)) r = Math.max(r, d);
    }
    return r + 0.004;
  });
  const pos = [], ix = [];
  // rings: inside low, outside low, outside high, inside high
  for (const [dr, dy] of [[0, -H / 2], [0.0065, -H / 2 + 0.002], [0.0065, H / 2 - 0.002], [0, H / 2]]) for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    pos.push(cx + Math.cos(a) * (far[i] + dr), y + dy, cz + Math.sin(a) * (far[i] + dr));
  }
  for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) {
    const a = k * N + i, b = k * N + ((i + 1) % N);
    ix.push(a, a + N, b, b, a + N, b + N);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  // where the box sits: outside of the leg (+X is its right)
  const shape = { g, at: [cx + far[0] + 0.0165, y, cz], by };
  shapes.set(rig.soldier, shape);
  return shape;
}

// sv: a Survivor that is a soldier. on: they wear one
export function wearMonitor(sv, on) {
  if (!on || !sv.soldier || sv.zombie) return void (sv.monitor && (sv.monitor.visible = false));
  black ||= new THREE.MeshLambertMaterial({ color: 0x17181a, side: THREE.DoubleSide });
  box ||= new THREE.BoxGeometry(0.03, 0.058, 0.072);
  if (!sv.monitor) {
    const m = (sv.monitor = new THREE.Group());
    m.name = 'monitor';
    m.strap = new THREE.Mesh(undefined, black);
    m.box = new THREE.Mesh(box, new THREE.MeshLambertMaterial({ color: 0x2a2c30 }));
    lamp ||= new THREE.BoxGeometry(0.004, 0.012, 0.02);
    m.lamp = new THREE.Mesh(lamp, new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
    m.add(m.strap, m.box, m.lamp);
    sv.bones[SHIN].add(m);
  }
  const m = sv.monitor, s = shapeOf(sv.soldier); // (its shapes are where the body stands at rest: the bone is at the knee)
  m.position.set(-sv.soldier.P.hipW, -sv.soldier.P.kneeY, 0);
  m.strap.geometry = s.g;
  m.box.position.set(...s.at);
  m.lamp.position.set(s.at[0] + 0.0162, s.at[1] + 0.012, s.at[2]);
  m.lamp.onBeforeRender = () => m.lamp.material.color.setHex(performance.now() % 1000 < 500 ? 0xff2a1a : 0x4a0d08);
  m.visible = true;
}
