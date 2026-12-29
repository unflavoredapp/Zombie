// Module worker: the lighter versions of a mesh (lighter.js), worked out off the main thread. In: where its corners are and which make a triangle.
// (loose: from this one of keep on, corners that lie on one another count as one - the hard edges go, and with them what kept it heavy.)
// Out: for each wish (how much of it to keep) the triangles that are left, over the same corners.
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

function joined(index, pos) {
  const at = new Map();
  return index.map((v) => {
    const k = `${Math.round(pos[v * 3] * 2e3)},${Math.round(pos[v * 3 + 1] * 2e3)},${Math.round(pos[v * 3 + 2] * 2e3)}`, was = at.get(k);
    if (was === undefined) at.set(k, v);
    return was ?? v;
  });
}

self.onmessage = async (e) => {
  const { id, pos, index, keep, error, loose } = e.data;
  try {
    await MeshoptSimplifier.ready;
    let one = null;
    const out = keep.map((k, i) => {
      const n = Math.max(12, Math.floor((index.length * k) / 3)) * 3;
      if (i < loose) return MeshoptSimplifier.simplify(index, pos, 3, n, error, ['Prune'])[0];
      const l = MeshoptSimplifier.simplify((one ||= joined(index, pos)), pos, 3, n, error * 4, ['Prune'])[0];
      return l.length < n * 1.5 ? l : MeshoptSimplifier.simplifySloppy(one, pos, 3, null, n, 1)[0]; // (too many small parts to go on neatly)
    });
    self.postMessage({ id, out }, out.map((a) => a.buffer));
  } catch (err) {
    self.postMessage({ id, error: String((err && err.stack) || err) });
  }
};
