// Lighter versions of any mesh, for when it is far off: made here as the game runs (lighterworker.js: meshoptimizer), so that whatever is modelled for
// close by does not need a second model made by hand. They stand on the corners of the whole one and only take fewer triangles between them: what is
// added on the graphics card is a list of numbers.
import * as THREE from 'three';

const made = new WeakMap(); // whole geometry -> its lighter ones, the heaviest first (empty while they are being made)
const whole = new WeakMap(); // a lighter one -> the whole
const waiting = new Map();
let worker, next = 0;

function hand() {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./lighterworker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const done = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) console.warn('lighter:', data.error);
      done?.(data.out || []);
    };
    worker.onerror = () => {
      worker = null; // (without it everything is drawn whole)
      for (const done of waiting.values()) done([]);
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

/** geometry's triangles cut down to each of keep (0..1 of them), as lists over its own corners. error: how far off its shape may go, of its size.
 *  loose: from which of keep on its hard edges may go too */
export function lighten(geometry, keep, error = 0.05, loose = 9) {
  const w = hand();
  if (!w) return Promise.resolve([]);
  const p = geometry.attributes.position, pos = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) (pos[i * 3] = p.getX(i)), (pos[i * 3 + 1] = p.getY(i)), (pos[i * 3 + 2] = p.getZ(i));
  const index = geometry.index ? Uint32Array.from(geometry.index.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
  return new Promise((done) => {
    waiting.set(++next, done);
    w.postMessage({ id: next, pos, index, keep, error, loose }, [pos.buffer, index.buffer]);
  });
}

/** A geometry of the same corners with other triangles between them */
export function over(geometry, index) {
  const g = new THREE.BufferGeometry();
  for (const a in geometry.attributes) g.setAttribute(a, geometry.attributes[a]);
  g.setIndex(new THREE.BufferAttribute(geometry.attributes.position.count < 65536 ? Uint16Array.from(index) : index, 1));
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  g.boundingSphere = geometry.boundingSphere.clone();
  g.boundingBox = geometry.boundingBox.clone();
  return g;
}

const KEEP = [0.38, 0.12], SMALL = 500; // (triangles: not worth it under that many)
/** The whole geometry behind one that may be a lighter one of it */
export const wholeOf = (g) => whole.get(g) || g;
/**
 * The geometry to draw mesh with at level (0 whole, 1 lighter, 2 lightest), put on it. The first time that one is asked for it is made; until then the
 * whole one stays.
 */
export function atLevel(mesh, level) {
  const g = wholeOf(mesh.geometry);
  let l = made.get(g);
  if (level && !l) {
    made.set(g, (l = []));
    const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (n > SMALL) lighten(g, KEEP, 0.03, 1).then((lists) => lists.forEach((list, k) => {
      const f = (l[k] = over(g, list));
      whole.set(f, g);
    }));
  }
  const want = (level && l[Math.min(level, l.length) - 1]) || g;
  if (mesh.geometry !== want) mesh.geometry = want;
}
