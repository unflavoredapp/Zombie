// Fit a hand pose to an item with the hand the player sees: the modelled one (client/assets/hands/hand.glb,
// weapons/handmodel.js), vertex by vertex. fit-grip.js measures the hand built in code, whose gloved fingers are thicker:
// a pose fitted with it leaves the modelled fingers hanging off the grip.
//
// The palm is seated on the item (the grip center moved, and with --turn the hand turned a little), then each finger is
// bent to lie along it, its last joints bent like a real finger's, and the thumb laid on it. Prints the pose for the item's
// `poses` (and the grip's quaternion with --turn) and how far off the item every part of the hand is, in mm.
//
// usage: node scripts/clip/fit-hand.js <item> [--side R|L] [--base pose] [--act reload --t 0.6]
//          [--turn 0.2] [--trigger x,y,z] [--under y] [--thumb keep] [--press 0.8] [--check]
//   --turn     let the hand turn by up to so much (rad) as it is seated
//   --trigger  weapon space: the index finger's pad goes there, not round the grip
//   --under    weapon space: the other three fingers stay below that height (a trigger guard's underside)
//   --check    measure the pose as it is, fit nothing
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, REPO } from './lib.js';
import { posedVM, itemGrid, THREE, W, DEFS, HAND_POSES } from './grip-lib.js';
const HM = await import(pathToFileURL(join(REPO, 'client/render/models/weapons/handmodel.js')).href);
const HD = await import(pathToFileURL(join(REPO, 'client/render/models/weapons/hands.js')).href);
const file = readFileSync(join(REPO, 'client/assets/hands/hand.glb'));
const hand = HM.useHand(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

const args = parseArgs(process.argv.slice(2), { side: 'R' });
const id = /^\d+$/.test(args._[0]) ? +args._[0] : DEFS.ITEM[String(args._[0]).toUpperCase()];
const side = String(args.side).toUpperCase();
const sgn = side === 'L' ? -1 : 1;
const cfg = W.VM_DEBUG.VM[id];
const vm = posedVM(id, { act: args.act || '', t: args.t !== undefined ? +args.t : 1 });
const arm = side === 'L' ? vm.armL : vm.armR;
const baseName = args.base || arm.pose;
const base = HAND_POSES[baseName];
const root = vm.cur.root;
// the item in its own space (and the other hand, when the two hold one grip)
const extra = [];
if (args.with === 'R') extra.push(vm.armR.hand('normal', vm.armR.pose));
const box = [[-0.12, 0.12], [-0.32, 0.17], [-0.48, 0.12]];
const grid = itemGrid({ armR: { wrist: root }, cur: { root }, kit: vm.kit }, 'R', { res: 0.0016, box, extra });
const sdf = grid.sample;

// the hand's vertices by part: 0 the palm, 1 the thumb, 2-5 the fingers; and the phalanx each belongs to
const nV = hand.P.length / 3;
const part = new Int8Array(nV), seg = new Int8Array(nV);
for (let i = 0; i < nV; i++) {
  let b = 0, bw = 0;
  for (let k = 0; k < 4; k++) if (hand.W[i * 4 + k] > bw) [bw, b] = [hand.W[i * 4 + k], hand.joints[i * 4 + k]];
  if (b === 0) part[i] = 0;
  else if (b < 5) [part[i], seg[i]] = [1, Math.min(2, b - 1)];
  else if ((b - 5) % 5 === 0) part[i] = 0;
  else [part[i], seg[i]] = [2 + Math.floor((b - 5) / 5), Math.min(2, ((b - 5) % 5) - 1)];
}
const lists = [0, 1, 2, 3, 4, 5].map((p) => [...Array(nV).keys()].filter((i) => part[i] === p));

const wrist0 = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(arm.wrist.matrixWorld);
const q0 = new THREE.Quaternion().setFromRotationMatrix(wrist0);
const p0 = new THREE.Vector3(base.center[0] * sgn, base.center[1], base.center[2]).applyMatrix4(wrist0);
/** hand space (right hand) -> weapon space, for a grip center and a turn of the hand about its own axes */
function place(center, turn) {
  const q = q0.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(turn[0], turn[1], turn[2])));
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  m.setPosition(p0.clone().sub(new THREE.Vector3(center[0] * sgn, center[1], center[2]).applyQuaternion(q)));
  if (sgn < 0) m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
  return { m, q };
}
const { P, W: WT, joints } = hand;
/** least distance to the item of each of a part's phalanges; `each` is called with every vertex (weapon space) */
function clear(M, pl, p, each) {
  const E = M.map((m) => new THREE.Matrix4().multiplyMatrices(pl.m, m).elements);
  const out = [0.05, 0.05, 0.05];
  for (const i of lists[p]) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    let X = 0, Y = 0, Z = 0;
    for (let k = 0; k < 4; k++) {
      const w = WT[i * 4 + k];
      if (!w) continue;
      const e = E[joints[i * 4 + k]];
      X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
      Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
      Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
    const d = sdf(X, Y, Z);
    if (d < out[seg[i]]) out[seg[i]] = d;
    if (each) each(i, X, Y, Z, d);
  }
  return out;
}
const bones = (pose) => HM.handBones(HD.poseDigits(pose)).M;
const press = (args.press !== undefined ? +args.press : 0.8) / 1000; // how far flesh may give
const over = (d) => (d < -press ? (-press - d) * 40 : 0); // (what goes in costs far more than a gap)
const cost = (c, w = [1, 1, 1.4]) => c.reduce((s, d, k) => s + w[k] * Math.min(0.02, Math.max(0, d)) + over(d), 0);

const spreadsOf = (p) => p.spreads || [0, 1, 2, 3].map((i) => (i - 1.5) * (p.spread || 0));
const trig = args.trigger ? String(args.trigger).split(',').map(Number) : null;
const tipOf = new THREE.Vector3();
function fingerCost(pose, i, pl) {
  const M = bones(pose);
  let pad = 1, c;
  if (i === 0 && trig) {
    c = clear(M, pl, 2, (v, X, Y, Z) => {
      if (seg[v] === 2) pad = Math.min(pad, Math.hypot(X - trig[0], Y - trig[1], Z - trig[2]));
    });
    return pad * 3 + c.reduce((s, d) => s + over(d), 0);
  }
  let up = 0; // --under y: the three that hold stay below that height ahead of the grip (a trigger guard's underside)
  const under = i > 0 && args.under !== undefined ? +args.under : null;
  c = clear(M, pl, 2 + i, under === null ? null : (v, X, Y) => {
    if (seg[v] > 0) up = Math.max(up, Y - under);
  });
  return cost(c) + up * 6;
}
function fitFinger(pose, i, pl, fine) {
  const best = { s: Infinity, a: pose.curl[i], sp: spreadsOf(pose)[i] };
  const at = (a, sp) => {
    const curl = pose.curl.slice();
    curl[i] = a;
    const spreads = spreadsOf(pose).slice();
    spreads[i] = sp;
    // (a finger's last two joints bend together: a little is charged for bending them apart)
    const s = fingerCost({ ...pose, curl, spreads }, i, pl) + 0.0016 * Math.abs(a[2] - 0.65 * a[1]) + 0.004 * Math.abs(sp - (i - 1.5) * 0.04);
    if (s < best.s) Object.assign(best, { s, a, sp });
  };
  const trigF = i === 0 && trig;
  if (!fine) for (let a0 = trigF ? 0 : 0.1; a0 <= 1.65; a0 += 0.15) for (let a1 = 0.1; a1 <= 1.75; a1 += 0.15) for (const r of [0.4, 0.75]) for (const sp of trigF ? [-0.3, -0.1, 0.1] : [spreadsOf(pose)[i]]) at([a0, a1, a1 * r], sp);
  for (let st = 0.08; st > 0.008; st *= 0.6) {
    for (let go = true; go; ) {
      const s0 = best.s;
      const [a, sp] = [best.a.slice(), best.sp];
      for (let k = 0; k < 3; k++) for (const d of [-st, st]) at(a.map((v, n) => (n === k ? Math.min([1.65, 1.8, 1.2][n], Math.max(0.02, v + d)) : v)), sp);
      for (const d of [-st, st]) at(a, Math.max(-wide(i), Math.min(wide(i), sp + d)));
      go = best.s < s0 - 1e-6;
    }
  }
  return best;
}
// how far a finger may lean to the side (the index further: out along a guard, or to a trigger)
function wide(i) {
  return i === 0 ? 0.3 : 0.07;
}
const nrm = (d) => { const l = Math.hypot(...d); return d.map((v) => v / l); };
function fitThumb(pose, pl) {
  const ref = pose.thumb.map(nrm);
  const best = { s: Infinity, th: ref, tm: pose.tmcp || HD.THUMB_MCP };
  const at = (th, tm) => {
    const c = clear(bones({ ...pose, thumb: th, tmcp: tm }), pl, 1);
    const bend = Math.acos(Math.min(1, th[0][0] * th[1][0] + th[0][1] * th[1][1] + th[0][2] * th[1][2]));
    const far = Math.hypot(...tm.map((v, k) => v - HD.THUMB_MCP[k]));
    const s = cost(c, [0.5, 1, 1.4]) + 0.02 * Math.max(0, bend - 0.7) + 0.05 * Math.max(0, far - 0.022) + 0.004 * (2 - th.reduce((q, t, k) => q + t[0] * ref[k][0] + t[1] * ref[k][1] + t[2] * ref[k][2], 0));
    if (s < best.s) Object.assign(best, { s, th, tm });
  };
  at(best.th, best.tm);
  let rs = 7;
  const rnd = () => ((rs = (rs * 48271) % 2147483647) / 2147483647) * 2 - 1;
  for (let k = 0; k < 900; k++) {
    const st = 0.6 * (1 - k / 1000);
    at(best.th.map((t) => nrm(t.map((v) => v + rnd() * st))), pose.fixT ? best.tm : best.tm.map((v) => v + rnd() * 0.008 * (1 - k / 1000)));
  }
  return best;
}
const palmCost = (pose, pl) => {
  // the middle of the palm on the item, and as much of it as will go
  let n = 0, near = 0, deep = 0;
  clear(bones(pose), pl, 0, (i, X, Y, Z, d) => {
    if (d < -press) deep = Math.max(deep, -d - press);
    if (hand.N[i * 3] < -0.3) {
      n++;
      near += Math.min(0.02, Math.max(0, d));
    }
  });
  return near / n + deep * 30;
};
const mm = (v) => (v * 1000).toFixed(1);
function report(name, pose, pl) {
  const M = bones(pose);
  let palm = 1;
  clear(M, pl, 0, (i, X, Y, Z, d) => (palm = Math.min(palm, d)));
  console.log(`  ${name.padEnd(7)} palm ${mm(palm)} | fingers ${[2, 3, 4, 5].map((p) => clear(M, pl, p).map(mm).join('/')).join('  ')} | thumb ${clear(M, pl, 1).map(mm).join('/')}`);
}

console.log(`== ${args._[0]} ${side} hand, from '${baseName}'${args.act ? `, ${args.act} at ${args.t} s` : ''}`);
let pose = { ...base, spreads: spreadsOf(base).map((v, i) => Math.max(-wide(i), Math.min(wide(i), v))) };
delete pose.spread;
let pl = place(base.center, [0, 0, 0]);
report('before', pose, pl);
if (!args.check) {
  // seat the palm and the three fingers that hold: center and turn by a search downhill, the fingers refitted as it goes
  const T = args.turn ? +args.turn : 0;
  const holds = [1, 2, 3].concat(trig ? [] : [0]);
  let x = [...base.center, 0, 0, 0];
  if (args.dz) x[2] += +args.dz; // (--dz: start with the hand slid that far down the grip)
  const stage = (x) => {
    const pl = place(x, x.slice(3));
    let s = palmCost(pose, pl) * 3 + 0.004 * (Math.abs(x[3]) + Math.abs(x[4]) + Math.abs(x[5]));
    // where the knuckles are matters to how the fingers can close: how far the first joints are off or in
    for (const i of holds) s += fitFinger(pose, i, pl, true).s * 0.35;
    if (trig) s += fingerCost(pose, 0, pl) * 0.3;
    return s;
  };
  for (let round = 0; round < 2; round++) {
    pl = place(x, x.slice(3));
    for (let i = 0; i < 4; i++) {
      const f = fitFinger(pose, i, pl, false);
      pose.curl = pose.curl.map((c, k) => (k === i ? f.a : c));
      pose.spreads = pose.spreads.map((c, k) => (k === i ? f.sp : c));
    }
    let s = stage(x);
    for (let st = 1; st > 0.12; st *= 0.55) {
      for (let k = 0; k < (T ? 6 : 3); k++) for (const d of [-1, 1]) {
        const y = x.slice();
        y[k] += d * st * (k < 3 ? 0.008 : 0.1);
        if (k >= 3) y[k] = Math.max(-T, Math.min(T, y[k]));
        const sy = stage(y);
        if (sy < s - 1e-6) [s, x] = [sy, y];
      }
    }
  }
  pl = place(x, x.slice(3));
  for (let i = 0; i < 4; i++) {
    const f = fitFinger(pose, i, pl, false);
    pose.curl = pose.curl.map((c, k) => (k === i ? f.a : c));
    pose.spreads = pose.spreads.map((c, k) => (k === i ? f.sp : c));
  }
  if (args.thumb !== 'keep') {
    const t = fitThumb(pose, pl);
    pose.thumb = t.th;
    pose.tmcp = t.tm;
  }
  const r = (v, n = 3) => +v.toFixed(n);
  pose = { curl: pose.curl.map((c) => c.map((v) => r(v, 2))), spreads: pose.spreads.map((v) => r(v)), thumb: pose.thumb.map((t) => t.map((v) => r(v))), tmcp: pose.tmcp.map((v) => r(v, 4)), ...(pose.tback && { tback: pose.tback }), ...(pose.thumbL && { thumbL: pose.thumbL }), center: x.slice(0, 3).map((v) => r(v, 4)) };
  report('after', pose, pl);
  console.log(`  ${baseName}: ${JSON.stringify(pose).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ')},`);
  if (T) console.log(`  q: new THREE.Quaternion(${[pl.q.x, pl.q.y, pl.q.z, pl.q.w].map((v) => v.toFixed(4)).join(', ')})`);
}
