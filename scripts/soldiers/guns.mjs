// The guns made by others (client/models/guns/CREDITS.txt), from their glb to weapon space (docs/clippy.md): grip at the origin, barrel along -Z, metres.
// Out: client/render/models/weapons/packed/<name>.js, the triangles of each moving part, near and light
import { writeFileSync, mkdirSync } from 'node:fs';
import { tris } from '/tmp/bake/tris.mjs';
const THREE = await import('three'); const { MeshoptSimplifier } = await import('/tmp/bake/t/node_modules/meshoptimizer/index.js').catch(() => import('/tmp/bake/t/node_modules/meshoptimizer/meshopt_simplifier.js')); await MeshoptSimplifier.ready;
const OUT = '/home/claude/zombie/client/render/models/weapons/packed/'; mkdirSync(OUT, { recursive: true });
const FDE = [2.6, 2.0, 1.3], OD = [1.25, 1.45, 0.85];
// s: metres a unit; g: where the palm wraps the grip; part(node, joint, mat, centre): the moving part, or null for what lies beside it; mat -> [cell, color]
const GUN = {
  g34: { s: 0.102, g: [-0.5, -0.11], low: 3200, part: (n) => (/^919|17rnd_mag_2/.test(n) ? null : /slide_0|cover/.test(n) ? 'slide' : /empty_mag/.test(n) ? 'mag' : /trigga/.test(n) ? 'trigger' : 'body'),
    mat: { 'h-190': ['G', [0.62, 0.62, 0.66]], polymer: ['P', [0.8, 0.8, 0.82]], stell: ['S', [0.7, 0.7, 0.72]], tritium: ['F', [1, 0.1, 0.05]], brass: ['S', [1.05, 0.78, 0.35]], copper: ['S', [0.95, 0.5, 0.3]] } },
  badger: { s: 0.0914, g: [-1.66, -0.56], low: 6500, part: (n) => (/^300blk|300blk\)_13/.test(n) ? null : /mag_empty/.test(n) ? 'mag' : /charging/.test(n) ? 'charge' : /iron_sights/.test(n) ? null : 'body'),
    mat: { stell: ['G', [2.3, 1.9, 1.25]], brass: ['G', [1.6, 1.25, 0.6]], clear_anod: ['G', [2.5, 2.05, 1.35]], 'h-190': ['G', [0.62, 0.62, 0.65]], gray: ['P', [1.6, 1.6, 1.6]], copper: ['S', [0.95, 0.5, 0.3]], polymer: ['P', [0.85, 0.85, 0.87]] } },
  sak21: { s: 0.186, g: [-0.72, 0.0], low: 5200, part: (n, j) => (/^Cylinder/.test(n) ? null : j === 'mag_02' ? 'mag' : /bullet/.test(j) ? null : j === 'bolt_01' ? 'charge' : 'body'),
    mat: { 'Material.014': ['G', [0.62, 0.62, 0.65]], 'Material.012': ['P', [0.85, 0.85, 0.87]], 'Material.015': ['G', [2.2, 1.7, 1.15]], material_0: ['G', [2.1, 1.45, 0.95]], 'Material.011': ['G', [2.9, 2.15, 1.3]], 'Material.016': ['P', [3.4, 2.5, 1.6]], 'Material.002': ['G', [0.6, 0.6, 0.62]], Material: ['G', [0.7, 0.7, 0.72]], 'Material.001': ['P', [1.1, 1.1, 1.1]], 'Material.004': ['G', [0.55, 0.55, 0.57]], 'Material.003': ['G', [0.75, 0.75, 0.77]], 'Material.005': ['P', [0.8, 0.8, 0.8]], 'Material.006': ['P', [0.75, 0.75, 0.77]], 'Material.007': ['P', [0.7, 0.7, 0.72]] } },
  h6: { s: 0.19, g: [-0.93, -0.12], low: 5200, part: (n, j) => (j === 'mag_01' ? 'mag' : /bullet/.test(j) ? null : /cocking|bolt/.test(j) ? 'bolt' : 'body'),
    mat: { 'Material.005': ['G', [0.7, 0.7, 0.72]], 'Material.006': ['P', [0.95, 0.95, 0.97]], 'Material.009': ['P', [0.9, 0.9, 0.9]], 'Material.007': ['S', [0.7, 0.7, 0.72]], 'Material.004': ['P', [1.9, 2.5, 1.5]], 'Material.008': ['G', [0.68, 0.68, 0.7]], 'Material.010': ['G', [0.85, 0.85, 0.87]], 'Material.011': ['G', [0.75, 0.75, 0.77]], 'Material.013': ['L', [1, 1, 1]], 'Material.012': ['G', [0.6, 0.6, 0.62]] } },
};
for (const [name, G] of Object.entries(GUN)) {
  const T = await tris(`/tmp/bake/src/${name}.glb`), groups = new Map(); const box = {};
  for (const p of T) {
    const byPart = (i) => { const c = p.joint ? p.joint[i] : ''; return G.part(p.node, c, p.mat); };
    for (let t = 0; t < p.idx.length; t += 3) {
      const part = byPart(p.idx[t]); if (!part) continue; const m = G.mat[p.mat]; if (!m) throw new Error(name + ' ' + p.mat);
      const k = part + '|' + m[0] + '|' + m[1].join(); let g = groups.get(k); if (!g) groups.set(k, (g = { part, m, pos: [], b: [] }));
      const P = [0, 1, 2].map((q) => { const i = p.idx[t + q] * 3; return new THREE.Vector3(p.pos[i + 2] * G.s, (p.pos[i + 1] - G.g[1]) * G.s, -(p.pos[i] - G.g[0]) * G.s); });
      if (name === 'h6' && p.joint?.[p.idx[t]] === 'mag_01') for (const v of P) [v.x, v.y] = [-(v.y - 0.0505), 0.052 + v.x]; // (it lies on its side in the file)
      if (P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).length() < 1e-10) continue;
      g.pos.push(...P); (box[part] ||= new THREE.Box3()).expandByPoint(P[0]).expandByPoint(P[1]).expandByPoint(P[2]);
    }
  }
  const total = [...groups.values()].reduce((n, g) => n + g.pos.length / 3, 0), out = { near: [], far: [] };
  for (const g of groups.values()) {
    // creased normals: a corner's faces within 38 degrees are smoothed together
    const key = (v) => `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`; const fn = [], at = new Map();
    for (let f = 0; f < g.pos.length; f += 3) { const n = g.pos[f + 1].clone().sub(g.pos[f]).cross(g.pos[f + 2].clone().sub(g.pos[f])); fn.push(n); for (let q = 0; q < 3; q++) { const k = key(g.pos[f + q]); (at.get(k) || at.set(k, []).get(k)).push(f / 3); } }
    const vs = [], seen = new Map(), idx = [], far = [], fp = [], fs = new Map();
    for (let i = 0; i < g.pos.length; i++) {
      const f = (i / 3) | 0, me = fn[f].clone().normalize(), n = new THREE.Vector3(); for (const o of at.get(key(g.pos[i]))) if (fn[o].clone().normalize().dot(me) > 0.79) n.add(fn[o]); n.normalize();
      const v = [Math.round(g.pos[i].x * 4e4), Math.round(g.pos[i].y * 4e4), Math.round(g.pos[i].z * 4e4), Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127)], k = v.join();
      let id = seen.get(k); if (id === undefined) seen.set(k, (id = vs.length)), vs.push(v); idx.push(id);
      const pk = key(g.pos[i]); let q = fs.get(pk); if (q === undefined) fs.set(pk, (q = fp.length / 3)), fp.push(g.pos[i].x, g.pos[i].y, g.pos[i].z); far.push(q);
    }
    const want = Math.min(far.length, Math.max(24, Math.round((G.low * g.pos.length) / 3 / total)) * 3); const [si] = MeshoptSimplifier.simplify(new Uint32Array(far), new Float32Array(fp), 3, want, 0.012, []);
    const u = new Map(), sp = []; const sidx = [...si].map((i) => { let q = u.get(i); if (q === undefined) u.set(i, (q = sp.length / 3)), sp.push(...[0, 1, 2].map((a) => Math.round(fp[i * 3 + a] * 4e4))); return q; });
    const b64 = (a) => Buffer.from(a.buffer).toString('base64');
    if (vs.length > 65535) throw new Error('too many');
    out.near.push([g.part, g.m[0], g.m[1], b64(new Int16Array(vs.flatMap((v) => v.slice(0, 3)))), b64(new Uint16Array(idx)), b64(new Int8Array(vs.flatMap((v) => v.slice(3))))]);
    if (sidx.length) out.far.push([g.part, g.m[0], g.m[1], b64(new Int16Array(sp)), b64(new Uint16Array(sidx))]);
    g.n = [idx.length / 3, sidx.length / 3];
  }
  const js = `// ${name}: packed by scripts/soldiers/guns.mjs (client/models/guns/CREDITS.txt)\nexport default ${JSON.stringify(out)};\n`; writeFileSync(OUT + name + '.js', js);
  console.log(name, 'tris', total, 'far', [...groups.values()].reduce((n, g) => n + g.n[1], 0), (js.length / 1000).toFixed(0) + ' kB'); for (const k in box) console.log('   ', k, box[k].min.toArray().map((x) => x.toFixed(3)).join(' '), '..', box[k].max.toArray().map((x) => x.toFixed(3)).join(' '));
}
