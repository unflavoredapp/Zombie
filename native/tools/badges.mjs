// What the clans' emblems are put together from: fields, what they are divided into, signs. Each a mask of its own, all of them in one list of pictures.
//   RESVG=<node_modules> node tools/badges.mjs <out.tex> [preview.png]
// The signs come from game-icons.net (data/signs.json says whose they are); fields and divisions are ours.
import fs from 'fs';
import { createRequire } from 'module';
const { Resvg } = createRequire((process.env.RESVG || '.') + '/x.js')('@resvg/resvg-js');
const S = 192, OVER = 4, MIPS = 5, RIM = 9;
const J = JSON.parse(fs.readFileSync(new URL('../data/signs.json', import.meta.url)));
const mask = (body) => {
  const r = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S * OVER}" height="${S * OVER}">${body}</svg>`).render(), p = r.pixels, w = S * OVER, o = new Float32Array(S * S);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) o[((y / OVER) | 0) * S + ((x / OVER) | 0)] += p[(y * w + x) * 4 + 3] / 255 / (OVER * OVER);
  return o;
};
const fill = (d) => `<path fill="#fff" d="${d}"/>`;
const ngon = (n, r, turn, cx = 96, cy = 96) => 'M' + Array.from({ length: n }, (_, i) => { const a = turn + (i * 2 * Math.PI) / n; return `${(cx + r * Math.sin(a)).toFixed(2)} ${(cy - r * Math.cos(a)).toFixed(2)}`; }).join('L') + 'Z';
const round = (d, r) => `<path fill="#fff" stroke="#fff" stroke-width="${2 * r}" stroke-linejoin="round" d="${d}"/>`;
const FIELDS = [
  fill('M96 7C74 17 46 20 21 15V92C21 141 56 171 96 187C136 171 171 141 171 92V15C146 20 118 17 96 7Z'),
  round('M28 14H164V104C164 146 132 170 96 180C60 170 28 146 28 104Z', 4),
  '<circle cx="96" cy="96" r="89" fill="#fff"/>',
  round(ngon(6, 86, 0), 5),
  round('M96 9L183 96L96 183L9 96Z', 5),
  round('M28 10H164V180L96 150L28 180Z', 3),
  round('M46 11H146L181 46V146L146 181H46L11 146V46Z', 3),
  round('M20 14H172V112L96 180L20 112Z', 5),
];
const stripes = (n, odd, turn = 0) => { let s = `<g transform="rotate(${turn} 96 96)">`; const w = 280 / n; for (let i = odd; i < n; i += 2) s += `<rect x="${-44 + i * w}" y="-60" width="${w}" height="312" fill="#fff"/>`; return s + '</g>'; };
const CUTS = [
  '', fill('M96 0H192V192H96Z'), fill('M0 94H192V192H0Z'), fill('M0 0L192 192H0Z'),
  fill('M0 -6L26 -26L218 166V198L192 218L0 26Z'), fill('M96 58L200 150V206L96 114L-8 206V150Z'), fill('M96 0H192V94H96ZM0 94H96V192H0Z'), stripes(11, 1),
  stripes(11, 1, 90), stripes(11, 1, 45), '<circle cx="96" cy="90" r="56" fill="#fff"/>', Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4, b = a + Math.PI / 8, p = (t) => `${96 + 200 * Math.sin(t)} ${92 - 200 * Math.cos(t)}`; return fill(`M96 92L${p(a)}L${p(b)}Z`); }).join(''),
  fill('M0 0H192V58H0Z'), fill('M8 0H184L96 176Z'), Array.from({ length: 16 }, (_, i) => ((i + (i >> 2)) & 1 ? `<rect x="${(i & 3) * 48}" y="${(i >> 2) * 48}" width="48" height="48" fill="#fff"/>` : '')).join(''), fill('M60 0H132V192H60Z'),
];
// how far it is from every dot to the nearest one outside (exactly, along one way and then along the other)
function depth(m) {
  const INF = 1e9, d = new Float32Array(S * S), f = new Float32Array(S + 2), v = new Int32Array(S + 2), z = new Float32Array(S + 3);
  for (let i = 0; i < S * S; i++) d[i] = m[i] > 0.5 ? INF : 0;
  const pass = (n, get, set) => { for (let q = 0; q < n; q++) f[q] = get(q); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } v[++k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + f[v[k]]); } };
  for (let x = 0; x < S; x++) { const c = Float32Array.from({ length: S }, (_, y) => Math.min(d[y * S + x], 1e8)); pass(S, (y) => c[y], (y, r) => (d[y * S + x] = r)); }
  for (let y = 0; y < S; y++) { const c = Float32Array.from({ length: S }, (_, x) => Math.min(d[y * S + x], 1e8)); pass(S, (x) => c[x], (x, r) => (d[y * S + x] = r)); }
  return d.map(Math.sqrt);
}
const layers = [];
const rims = [], shades = [];
for (const F of FIELDS) {
  const m = mask(F), d = depth(m), rim = new Float32Array(S * S), h = new Float32Array(S * S), light = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    rim[i] = m[i] * Math.min(1, Math.max(0, RIM + 0.5 - d[i]));
    // (the rim is round, the field inside it lies deeper and rises a little to its middle)
    h[i] = d[i] <= RIM ? 5.2 * Math.sin((Math.PI * Math.min(d[i], RIM)) / RIM) : 3.4 * (1 - Math.exp(-(d[i] - RIM) / 26));
  }
  const b = h.slice();
  for (let t = 0; t < 2; t++) { const s = b.slice(); for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { let q = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) q += s[(y + j) * S + x + i]; b[y * S + x] = q / 9; } }
  const L = [-0.46, -0.68, 0.57], flat = L[2];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const g = (a, c) => b[Math.min(S - 1, Math.max(0, c)) * S + Math.min(S - 1, Math.max(0, a))], nx = -(g(x + 1, y) - g(x - 1, y)) / 2, ny = -(g(x, y + 1) - g(x, y - 1)) / 2, n = Math.hypot(nx, ny, 1); light[y * S + x] = Math.min(1, Math.max(0, 0.5 + 0.62 * ((nx * L[0] + ny * L[1] + L[2]) / n - flat))); }
  layers.push(m); rims.push(rim); shades.push(light);
}
layers.push(...rims, ...shades);
for (const C of CUTS) layers.push(C ? mask(C) : new Float32Array(S * S));
for (const [, body] of J.signs) layers.push(mask(`<g transform="translate(6 6) scale(${(S - 12) / 512})" color="#fff" fill="#fff">${body.replaceAll('currentColor', '#fff')}</g>`));

// one channel, four by four dots in eight bytes
function bc4(a, n) {
  const w = n >> 2, o = Buffer.alloc(w * w * 8);
  for (let by = 0; by < w; by++) for (let bx = 0; bx < w; bx++) {
    let lo = 255, hi = 0; const t = [];
    for (let i = 0; i < 16; i++) { const v = Math.round(Math.min(1, Math.max(0, a[(by * 4 + (i >> 2)) * n + bx * 4 + (i & 3)])) * 255); t.push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const p = (by * w + bx) * 8;
    o[p] = hi; o[p + 1] = lo;
    if (hi === lo) continue;
    const pal = [hi, lo]; for (let i = 1; i < 7; i++) pal.push(((7 - i) * hi + i * lo) / 7);
    let bits = 0n; t.forEach((v, i) => { let k = 0, e = 1e9; pal.forEach((q, j) => { if (Math.abs(q - v) < e) e = Math.abs(q - v), k = j; }); bits |= BigInt(k) << BigInt(3 * i); });
    for (let i = 0; i < 6; i++) o[p + 2 + i] = Number((bits >> BigInt(8 * i)) & 255n);
  }
  return o;
}
const head = Buffer.alloc(12); head.write('OGSG'); head.writeUInt16LE(S, 4); head.writeUInt16LE(layers.length, 6); head.writeUInt16LE(MIPS, 8); head.writeUInt16LE(J.signs.length, 10);
const out = [head];
for (const l of layers) { let a = l, n = S; for (let k = 0; k < MIPS; k++) { out.push(bc4(a, n)); const m = n >> 1, b = new Float32Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) b[y * m + x] = (a[2 * y * n + 2 * x] + a[2 * y * n + 2 * x + 1] + a[(2 * y + 1) * n + 2 * x] + a[(2 * y + 1) * n + 2 * x + 1]) / 4; a = b; n = m; } }
fs.writeFileSync(process.argv[2], Buffer.concat(out));
console.log(layers.length, 'layers,', FIELDS.length, 'fields,', CUTS.length, 'cuts,', J.signs.length, 'signs,', Buffer.concat(out).length, 'bytes');
