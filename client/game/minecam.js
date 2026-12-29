// Where a kill by something that was left on the ground is seen from, in a replay (killcam.js, matchreplay.js): not out of the eyes of whoever set it, who
// was somewhere else by then, but from over the thing itself, with the one who walks into it before it. And the thing, drawn as it lay.
import { ITEM, PROJ } from '../../shared/defs.js';
import { raycastWorld } from '../../shared/collision.js';
import { createProjectile } from '../render/models/misc.js';

export const LEFT = { [ITEM.CLAYMORE]: PROJ.CLAYMORE, [ITEM.BETTY]: PROJ.BETTY }; // the weapon of such a kill: what it is on the ground
const _ray = { t: -1, col: null, terrain: false };
// m: { x, y, z } the thing; p: { x, y, z, yaw } who it had, as it went off. { x, y, z, at: [x, y, z] looked at }
export function overMine(world, m, p) {
  let dx = m.x - p.x, dz = m.z - p.z;
  // (stood on it: from ahead of them)
  if (Math.hypot(dx, dz) < 0.7) (dx = -Math.sin(p.yaw)), (dz = -Math.cos(p.yaw));
  const from = Math.atan2(dx, dz), near = Math.hypot(m.x - p.x, m.z - p.z) < 1.4 ? 2.4 : 1.35;
  let a = from, far = -1;
  for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, Math.PI]) {
    raycastWorld(world, m.x, m.y + 0.6, m.z, Math.sin(from + o), 0.2, Math.cos(from + o), near + 0.3, _ray);
    const room = (_ray.t < 0 ? near + 0.3 : _ray.t) - 0.3;
    if (room > far + 0.25) [far, a] = [room, from + o];
  }
  far = Math.max(0.3, far);
  return { x: m.x + Math.sin(a) * far, y: m.y + 0.9, z: m.z + Math.cos(a) * far, at: [m.x + (p.x - m.x) * 0.55, m.y + 0.42, m.z + (p.z - m.z) * 0.55] };
}
export function seeMine(cam, v) {
  cam.position.set(v.x, v.y, v.z);
  cam.lookAt(...v.at);
}
// something that flew or lay there, made again; put: where it is at the moment shown (moved: it is on its way)
export function madeAgain(g, type) {
  const o = createProjectile(type);
  g.scene.add(o);
  return o;
}
export function put(g, o, type, x, y, z, face, moved, at) {
  const rest = o.userData.rest;
  o.visible = true;
  if (!rest?.set) {
    o.position.set(x, y, z);
    if (moved) o.rotation.set(at * 0.45, 0, at * 0.25);
    return;
  }
  o.position.set(x, y + rest.y, z);
  if (type === PROJ.CLAYMORE) {
    o.rotation.y = face || 0;
    if (!o.userData.lit) (o.userData.lit = true), g.entities.beams({ obj: o, rx: x, ry: y, rz: z, face });
  } else if (moved) o.rotation.y = at * 1.1;
}
