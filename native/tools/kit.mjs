// What tools/kit.cpp cannot make itself: the print on what is held (labels, stencils), drawn here, and the hands round it, bent with the hands' own code.
//   RESVG=<node_modules' directory> FONTS=<directory of .ttf> node tools/kit.mjs <raw dir>        writes kit-print.raw, kit-hands.raw
// (the fonts, all of them free: Stardos Stencil and Roboto Condensed (OFL), Permanent Marker (Apache), from @fontsource)
import './hook.mjs';
import '../../scripts/clip/dom-stub.js';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Bin } from './bin.mjs';

const out = process.argv[2];
// ---------------------------------------------------------------- the print: name, how large (mm), how fine (dots a mm), what is on it
const { Resvg } = createRequire(path.join(process.env.RESVG || process.cwd(), 'x.js'))('@resvg/resvg-js');
const fonts = process.env.FONTS || path.join(process.cwd(), 'fonts');
const t = (x, y, s, size, o = {}) => `<text x="${x}" y="${y}" font-family="${o.f || 'Roboto Condensed'}" font-weight="${o.w || 700}" font-size="${size}" fill="${o.c || '#fff'}" text-anchor="${o.a || 'start'}" letter-spacing="${o.l || 0}"${o.r ? ` transform="rotate(${o.r} ${x} ${y})"` : ''}>${s}</text>`;
const PRINTS = {
  // the plate on the firing device: it is read along it
  label: { w: 37, h: 22, k: 14, svg: `<rect width="37" height="22" rx="1.1" fill="#101210"/><rect x="0.9" y="0.9" width="35.2" height="20.2" rx="0.7" fill="none" stroke="#d9d6c8" stroke-width="0.42"/>
    ${t(2.6, 5.9, 'FIRING DEVICE', 4.3, { c: '#e6e3d5', l: 0.12 })}${t(2.6, 10.2, 'ELECTRICAL FF&#8211;4', 4.0, { c: '#e6e3d5', l: 0.12 })}
    <rect x="2.6" y="11.5" width="31.8" height="0.28" fill="#d9d6c8"/>
    ${t(2.6, 14.1, 'SQUEEZE TO FIRE &#183; BAIL IN = SAFE', 1.95, { c: '#d9d6c8', w: 500 })}${t(2.6, 16.6, 'NSN 1375&#8211;FF&#8211;0826 &#183; LOT 31/12', 1.95, { c: '#d9d6c8', w: 500 })}${t(2.6, 19.1, 'DECRYPT ORDNANCE CO.', 1.95, { c: '#d9d6c8', w: 500 })}` },
  // what somebody has written on it
  scrawl: { w: 26, h: 12, k: 12, svg: t(1.2, 8.6, 'NO. 3', 8.2, { f: 'Permanent Marker', w: 400, r: -5 }) },
  plug: { w: 34, h: 6, k: 12, svg: t(17, 4.7, 'FF&#8211;310826', 5.2, { a: 'middle', l: 0.3, w: 500 }) },
  // the flare: along its tube, dark (the tube takes whatever colour it burns in)
  flare: { w: 66, h: 13, k: 11, svg: t(1, 5.6, 'SIGNAL, GROUND  FF&#8211;2', 5.0, { c: '#000', l: 0.35 }) + t(1, 10.6, 'STRIKE &#183; HOLD CLEAR &#183; LAY DOWN', 2.9, { c: '#000', w: 500, l: 0.25 }) + '<rect x="54" y="1.2" width="9.6" height="9.8" fill="none" stroke="#000" stroke-width="0.7"/>' + t(58.8, 9.2, '2', 8.6, { c: '#000', a: 'middle' }) },
  // the gas bottle: the band that says which way to open it, and whose gas it is
  gas: { w: 150, h: 92, k: 6, svg: `<rect width="150" height="16" y="6" fill="#eceae2"/><rect width="150" height="1.5" y="6.9" fill="#b3161c"/><rect width="150" height="1.5" y="19.6" fill="#b3161c"/>
    ${[4, 41, 78, 115].map((x) => `<path d="M${x} 14l6-4v2.5h4.6v3h-4.6V18z" fill="#c01820"/>${t(x + 12.2, 17.5, 'TURN', 9.6, { c: '#141414', l: 0.2 })}`).join('')}
    <rect width="150" height="64" y="24" fill="#0b0c0e"/><rect width="150" height="1.1" y="25" fill="#eceae2"/><rect width="150" height="1.1" y="86" fill="#eceae2"/>
    ${t(75, 53, 'FORCE', 32, { a: 'middle', l: 0.4 })}${t(75, 69, 'FUEL', 17, { a: 'middle', c: '#d8202a', l: 5.2 })}
    ${t(75, 76.5, 'BRAZING AND CUTTING GAS &#183; 14.1 OZ (400 g)', 4.4, { a: 'middle', w: 500 })}${t(75, 82.4, 'DANGER: EXTREMELY FLAMMABLE &#183; DECRYPT GAS CO.', 4.0, { a: 'middle', w: 500, c: '#f0c22a' })}
    <path d="M9 47l8-14 8 14z" fill="#f0c22a"/><path d="M17 37.5c2.6 2.6 3 4.2 2.2 5.8-.8 1.6-3.6 1.6-4.4 0-.6-1.3.2-2.4 1-3.1.2.7.6 1 .9 1 .5-.9.5-2.2.3-3.7z" fill="#0b0c0e"/>
    <path d="M125 47l8-14 8 14z" fill="#f0c22a"/><path d="M133 37.5c2.6 2.6 3 4.2 2.2 5.8-.8 1.6-3.6 1.6-4.4 0-.6-1.3.2-2.4 1-3.1.2.7.6 1 .9 1 .5-.9.5-2.2.3-3.7z" fill="#0b0c0e"/>` },
  // the canvas: stencilled
  charge: { w: 190, h: 44, k: 7, svg: t(2, 17, 'CHARGE, DEMOLITION', 15.6, { f: 'Stardos Stencil', l: 0.6 }) + t(2, 37, 'BLOCK 4 X 1.25 LB', 15.6, { f: 'Stardos Stencil', l: 0.6 }) },
  lot: { w: 90, h: 40, k: 7, svg: t(2, 16, 'LOT 0826', 15, { f: 'Stardos Stencil', l: 0.6 }) + t(2, 34, 'EXPL. 1.1D', 14.2, { f: 'Stardos Stencil', l: 0.6 }) },
  care: { w: 150, h: 20, k: 7, svg: t(2, 15.5, 'HANDLE WITH CARE', 14, { f: 'Stardos Stencil', l: 0.6 }) },
};
{
  const files = readdirSync(fonts).filter((f) => f.endsWith('.ttf')).map((f) => path.join(fonts, f));
  const b = new Bin();
  b.raw(Buffer.from('OGPR')).u32(Object.keys(PRINTS).length);
  for (const [name, p] of Object.entries(PRINTS)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${p.w * p.k}" height="${p.h * p.k}" viewBox="0 0 ${p.w} ${p.h}">${p.svg}</svg>`;
    const r = new Resvg(svg, { font: { fontFiles: files, loadSystemFonts: false, defaultFontFamily: 'Roboto Condensed' }, background: 'rgba(0,0,0,0)' }).render();
    b.str(name).f32(p.w / 1000, p.h / 1000).u32(r.width).u32(r.height).raw(Buffer.from(r.pixels));
    if (process.env.LOOK) writeFileSync(path.join(process.env.LOOK, `print-${name}.png`), r.asPng());
  }
  writeFileSync(path.join(out, 'kit-print.raw'), b.done());
}
// ---------------------------------------------------------------- the hands: each round one thing, as the hands' own code bends them. Where the thing is: about itself (tools/kit.cpp's
// places); the hand is told from there. A finger is closed on it joint by joint until its pads lie on it, then the whole hand's skin is held against it: nothing goes in.
const THREE = await import('three');
const hm = await import('../../client/render/models/weapons/handmodel.js');
const file = readFileSync(new URL('../../client/assets/hands/hand.glb', import.meta.url));
hm.useHand(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const { FINGERS, PHALANX_R, poseDigits } = await import('../../client/render/models/weapons/hands.js');
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const box = (p, c, h, r) => { const q = V(Math.abs(p.x - c.x) - h.x + r, Math.abs(p.y - c.y) - h.y + r, Math.abs(p.z - c.z) - h.z + r); return Math.hypot(Math.max(q.x, 0), Math.max(q.y, 0), Math.max(q.z, 0)) + Math.min(0, Math.max(q.x, q.y, q.z)) - r; };
const PIVOT = V(0.0250, 0.0312, 0), Z = V(0, 0, 1), Y = V(0, 1, 0), X = V(1, 0, 0), SMALL = 0.84;
const lever = (p, a, whole) => { const q = p.clone().sub(PIVOT).applyAxisAngle(Z, -a); return whole ? box(q, V(-0.0090, -0.0390, 0), V(0.0220, 0.0460, 0.0100), 0.0015) : box(q, V(0.0065, -0.039, 0), V(0.0066, 0.046, 0.0100), 0.0015); };
// (whole: what is between the lever and the rest is taken as filled, or a finger finds its way in there)
const clacker = (a, whole) => (p) => { const q = p.clone().divideScalar(SMALL); return SMALL * Math.min(box(q, V(-0.0058, 0.0007, 0), V(0.0192, 0.0448, 0.0127), 0.002), box(q, V(0.0220, 0.0315, 0), V(0.0125, 0.0125, 0.0120), 0.002), lever(q, a, whole), box(q, V(0.0030, 0.075, 0), V(0.0085, 0.035, 0.0085), 0.0084)); };
const pack = (p) => { const q = V(Math.max(0, Math.abs(p.x) - 0.1072), p.y, Math.max(0, Math.abs(p.z) - 0.0812)); return q.length() - 0.0240; };
// where a finger's joints are when it is bent like that
function chain(F, curl, spread) {
  const dl = Math.sqrt(1 + spread * spread), J = [V(0, F.y, F.z)];
  let a = 0;
  for (let j = 0; j < 3; j++) { a += curl[j]; const p = J[j]; J.push(V(p.x - (Math.sin(a) / dl) * F.L[j], p.y - (Math.cos(a) / dl) * F.L[j], p.z + (spread / dl) * F.L[j])); }
  return J;
}
// closes them on it. sd: how far a place is from it (m), in the hand's own space
function close(sd, spreads, o = {}) {
  return FINGERS.map((F, f) => {
    const cost = (c) => {
      const J = chain(F, c, spreads[f]);
      let e = 0;
      for (let j = 0; j < 3; j++) {
        const r = F.r * PHALANX_R[j] * 0.93;
        for (let k = 0; k <= 5; k++) {
          const d = sd(J[j].clone().lerp(J[j + 1], k / 5)) - r;
          e += d < 0 ? d * d * 60 : j === 0 ? 0 : d * d * (j === 2 ? 1.6 : 1);
        }
      }
      return e + 2e-6 * ((c[2] - 0.62 * c[1]) ** 2 * 8 + (c[0] - (o.first ?? 0.8)) ** 2) + (c[2] > 1.15 ? 1 : 0);
    };
    let best = null;
    for (let a = 0; a <= 1.75; a += 0.07) for (let b = 0.02; b <= 1.9; b += 0.07) for (let c = 0.02; c <= 1.15; c += 0.09) { const e = cost([a, b, c]); if (!best || e < best.e) best = { e, c: [a, b, c] }; }
    for (let s = 0.04; s > 0.0015; s *= 0.6) for (let it = 0; it < 14; it++) { let on = false; for (let k = 0; k < 3; k++) for (const g of [-1, 1]) { const c = [...best.c]; c[k] = Math.max(0, c[k] + g * s); const e = cost(c); if (e < best.e) best = { e, c }, (on = true); } if (!on) break; }
    return best.c;
  });
}
// the thumb: its end at a place, its joint out to a side
function thumbTo(mcp, tip, out, L = [0.036, 0.03]) {
  const u = tip.clone().sub(mcp), l = Math.min(L[0] + L[1] - 0.0008, u.length());
  u.normalize();
  const a = (L[0] ** 2 - L[1] ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, L[0] ** 2 - a * a)), o = out.clone().addScaledVector(u, -out.dot(u)).normalize();
  const j = mcp.clone().addScaledVector(u, a).addScaledVector(o, h), t = mcp.clone().addScaledVector(u, l);
  return [j.clone().sub(mcp).normalize().toArray(), t.clone().sub(j).normalize().toArray()];
}
// how deep the skin of it goes in, digit by digit (mm)
function deep(pose, sd) {
  const g = hm.poseHand(poseDigits(pose), 1), P = g.attributes.position, I = g.attributes.aHand.array, o = { palm: [0, 0], thumb: [0, 0], finger: [0, 0] };
  for (let i = 0; i < P.count; i++) { const d = sd(V(P.getX(i), P.getY(i), P.getZ(i))) * 1000, k = I[i * 3 + 2] ? 'thumb' : I[i * 3] >= 0 ? 'finger' : 'palm'; if (d < 0) o[k][1]++; o[k][0] = Math.min(o[k][0], d); }
  return Object.entries(o).map(([k, [d, n]]) => `${k} ${d.toFixed(1)} mm (${n})`).join(', ');
}
// a thing in a hand: its axes as the hand sees them, its middle (a left hand's space is a right one's in a mirror: x turned about)
const placed = (x, y, z, p) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(p);
const HOLDS = [];
const seen = (at, side, sdf) => { const m = at.clone().invert(), q = V(); return (p) => sdf(q.set(p.x * side, p.y, p.z).applyMatrix4(m)); };
// (into: where it is once the hand is bent the other way)
function hold(name, side, at, a, b, into = at) {
  const p = V(), q = new THREE.Quaternion(), s = V(), p2 = V(), q2 = new THREE.Quaternion();
  at.clone().invert().decompose(p, q, s); into.clone().invert().decompose(p2, q2, s);
  HOLDS.push({ name, side, p: p.toArray(), q: [q.x, q.y, q.z, q.w], p2: p2.toArray(), a: hm.handBones(poseDigits(a)).M, b: hm.handBones(poseDigits(b)).M });
}
const turn = (axis, a) => new THREE.Matrix4().makeRotationAxis(axis, a);
{
  // the firing device in the right hand: its lever in the palm, the fingers round behind it and over its far edge, the thumb across its face
  const REST = 0.125, SHUT = 0.015;
  // (it lies aslant in the hand, between flat in the palm and across it: that is `lean`)
  const lean = +(process.env.LEAN || 35) * Math.PI / 180, c = Math.cos(lean), n = Math.sin(lean), rest = V(-0.0290, -0.0480, 0.0010);
  const xc = V(n, c, 0), zc = V(-c, n, 0), mid = (a) => (0.0250 + 0.0104 + 0.055 * a) * SMALL;
  const put = (a) => placed(xc, V(0, 0, -1), zc, rest.clone().addScaledVector(xc, -mid(a))).multiply(turn(Z, 0.05));
  // (squeezed, it comes into the palm as the lever gives)
  const at = put(REST), into = put(SHUT);
  const sp = [-0.05, -0.01, 0.03, 0.07], mcp = V(-0.0170, -0.0340, -0.0320);
  const pose = (at, a, tip) => { const sd = seen(at, 1, clacker(a, true)); return { curl: close(sd, sp, { first: 1.2 }), spreads: sp, thumb: thumbTo(mcp, tip.clone().multiplyScalar(SMALL).applyMatrix4(at), zc.clone().add(V(0, 0, -0.4))), tmcp: mcp.toArray(), tback: [0.0, 0.75, -0.65], center: [0, 0, 0] }; };
  const A = pose(at, REST, V(-0.0060, 0.0120, 0.0292)), B = pose(into, SHUT, V(-0.0075, 0.0100, 0.0296));
  console.log('clacker, open:', deep(A, seen(at, 1, clacker(REST))), '| shut:', deep(B, seen(into, 1, clacker(SHUT))), A.curl.map((c) => c.map((v) => v.toFixed(2)).join(' ')).join(' / '));
  hold('squeeze', 1, at, A, B, into);
}
{
  // the pack in the left: its edge in the web of the thumb, the fingers flat under it
  const at = placed(V(0, -1, 0), X, Z, V(0.0440, -0.1850, 0.0080)).multiply(turn(Y, 0.0));
  const sd = seen(at, -1, pack), sp = [-0.10, -0.03, 0.04, 0.11], mcp = V(-0.0360, -0.0360, -0.0300);
  const A = { curl: close(sd, sp, { first: 0.1 }), spreads: sp, thumb: thumbTo(mcp, V(-0.0802, -0.0810, -0.0380), V(-1, 0.3, 0)), tmcp: mcp.toArray(), tback: [-0.8, 0.5, -0.3], center: [0, 0, 0] };
  // (and let go)
  const B = { curl: [[0.10, 0.22, 0.14], [0.06, 0.20, 0.14], [0.10, 0.22, 0.15], [0.16, 0.26, 0.18]], spreads: [-0.12, -0.04, 0.05, 0.13], thumb: [[-0.62, -0.42, -0.66], [-0.45, -0.72, -0.52]], tmcp: mcp.toArray(), tback: [-0.6, 0.4, -0.5], center: [0, 0, 0] };
  console.log('pack:', deep(A, sd), A.curl.map((c) => c.map((v) => v.toFixed(2)).join(' ')).join(' / '));
  hold('carry', -1, at, A, B);
}
{
  // the flare in the left: aslant through the fist, the thumb along it to the end that burns
  const lean = +(process.env.LEANF || 38) * Math.PI / 180, c = Math.cos(lean), n = Math.sin(lean);
  // (its own x: out of the fist by the thumb. Its y: to the wrist. Where the fist is on it: GRIP)
  const GRIP = -0.050, R = 0.0122, x = V(0, -n, -c), y = V(0, c, -n), mid = V(0.0290, -0.0710, 0.0020);
  const at = placed(x, y, X, mid.clone().addScaledVector(x, -GRIP)), rod = (p) => Math.hypot(p.y, p.z) - R;
  const sd = seen(at, -1, rod), sp = [-0.03, 0.0, 0.03, 0.06], mcp = V(-0.0155, -0.0340, -0.0340);
  // (its end: so far along the flare from the fist, so far round it from the side the wrist is on)
  const along = 0.052, round = 0.30, curl = close(sd, sp, { first: 1.1 });
  const pose = (off) => { const tip = V(GRIP + along, Math.cos(round) * off, Math.sin(round) * off).applyMatrix4(at); tip.x *= -1; return { curl, spreads: sp, thumb: thumbTo(mcp, tip, V(-0.3, 0.8, -0.2)), tmcp: mcp.toArray(), tback: [0.1, 0.85, -0.5], center: [0, 0, 0] }; };
  // (down on it, until its skin gives a little)
  let off = R + 0.011;
  for (; off > R; off -= 0.0005) if (parseFloat(/thumb (-?[\d.]+)/.exec(deep(pose(off), sd))[1]) < -0.7) break;
  const A = pose(off);
  const B = { curl: [[0.45, 0.55, 0.36], [0.40, 0.55, 0.38], [0.45, 0.58, 0.40], [0.55, 0.60, 0.42]], spreads: [-0.10, -0.03, 0.05, 0.12], thumb: [[-0.50, -0.45, -0.74], [-0.25, -0.72, -0.64]], tmcp: mcp.toArray(), tback: [0.1, 0.6, -0.6], center: [0, 0, 0] };
  console.log('flare:', deep(A, sd), A.curl.map((c) => c.map((v) => v.toFixed(2)).join(' ')).join(' / '), 'thumb', ((off - R) * 1000).toFixed(1), 'mm over it');
  hold('stick', -1, at, A, B);
}
{
  // the gas bottle in the right: the hand round it, a little aslant, the thumb across the front of it under the band
  const lean = 0.36, c = Math.cos(lean), n = Math.sin(lean), R = 0.0365, GRIP = -0.092;   // (GRIP: how high up it the middle of the fist is)
  const y = V(0, -n, -c), z = V(0, c, -n), mid = V(-0.0135 - R, -0.0640, 0.0060);
  const at = placed(X, y, z, mid.clone().addScaledVector(y, -GRIP)), rod = (p) => Math.hypot(p.x, p.z) - R;
  const sd = seen(at, 1, rod), sp = [-0.06, -0.01, 0.05, 0.10], mcp = V(-0.0175, -0.0340, -0.0330), curl = close(sd, sp, { first: 0.75 });
  const pose = (off) => { const a = 0.60, tip = V(-Math.sin(a) * off, GRIP + 0.040, Math.cos(a) * off).applyMatrix4(at); return { curl, spreads: sp, thumb: thumbTo(mcp, tip, V(-0.2, 1, -0.2)), tmcp: mcp.toArray(), tback: [0.0, 0.9, -0.4], center: [0, 0, 0] }; };
  let off = R + 0.013;
  for (; off > R; off -= 0.0005) if (parseFloat(/thumb (-?[\d.]+)/.exec(deep(pose(off), sd))[1]) < -0.6) break;
  const A = pose(off);
  console.log('bottle:', deep(A, sd), curl.map((c) => c.map((v) => v.toFixed(2)).join(' ')).join(' / '), 'thumb', ((off - R) * 1000).toFixed(1), 'mm over it');
  hold('bottle', 1, at, A, A);
}
{
  const b = new Bin();
  b.raw(Buffer.from('OGKH')).u32(HOLDS.length);
  for (const h of HOLDS) { b.str(h.name).f32(h.side, ...h.p, ...h.q, ...h.p2); for (const M of [h.a, h.b]) for (const m of M) { const e = m.elements; b.f32(e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], e[12], e[13], e[14]); } }
  writeFileSync(path.join(out, 'kit-hands.raw'), b.done());
}
