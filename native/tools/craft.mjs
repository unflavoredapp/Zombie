// What is stencilled on the vehicles (tools/craft.cpp paints it on): numbers, what is not to be stepped on, what goes into which tank.
//   RESVG=<node_modules' directory> FONTS=<directory of .ttf> node tools/craft.mjs <raw dir>        writes craft-print.raw
// (the fonts, all of them free: Stardos Stencil and Roboto Condensed (OFL), from @fontsource)
import { writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Bin } from './bin.mjs';

const out = process.argv[2];
const { Resvg } = createRequire(path.join(process.env.RESVG || process.cwd(), 'x.js'))('@resvg/resvg-js');
const fonts = process.env.FONTS || path.join(process.cwd(), 'fonts');
const S = 'Stardos Stencil', R = 'Roboto Condensed';
const t = (x, y, s, size, o = {}) => `<text x="${x}" y="${y}" font-family="${o.f || S}" font-weight="${o.w || 700}" font-size="${size}" fill="${o.c || '#fff'}" text-anchor="${o.a || 'start'}" letter-spacing="${o.l || 0}">${s}</text>`;
const lines = (x, y, l, size, o = {}) => l.map((s, k) => t(x, y + k * size * 1.22, s, size, { f: R, ...o })).join('');
// the Humvee's instrument panel (the same numbers as DIAL in src/match/craft.h): its five faces, what is written on them, the lamp over them
const cluster = () => {
  const W = 340, H = 186, D = [[0, -18, 58, 225, -45], [-117, 45, 32, 155, 25], [-117, -45, 32, 155, 25], [117, 45, 32, 155, 25], [117, -45, 32, 155, 25]];
  const rad = Math.PI / 180, white = '#e9e6d8';
  let o = '';
  const at = (d, a, r) => [W / 2 + d[0] + Math.cos(a * rad) * r, H / 2 - d[1] - Math.sin(a * rad) * r];
  const tick = (d, a, r0, r1, w, c = white) => { const [x0, y0] = at(d, a, r0), [x1, y1] = at(d, a, r1); return `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="${c}" stroke-width="${w}"/>`; };
  const sweep = (d, a0, a1, r, w, c) => { const [x0, y0] = at(d, a0, r), [x1, y1] = at(d, a1, r); return `<path d="M${x0} ${y0}A${r} ${r} 0 ${Math.abs(a0 - a1) > 180 ? 1 : 0} 1 ${x1} ${y1}" fill="none" stroke="${c}" stroke-width="${w}"/>`; };
  const word = (d, x, y, s, size, c = white, l = 0) => t(W / 2 + d[0] + x, H / 2 - d[1] - y, s, size, { f: R, a: 'middle', c, l });
  const of = (d, u) => d[3] + (d[4] - d[3]) * u;
  // speed: miles an hour outside, kilometres inside
  let d = D[0];
  for (let v = 0; v <= 80; v += 2.5) { const a = of(d, v / 80), big = v % 10 === 0; o += tick(d, a, d[2] - (big ? 9 : v % 5 === 0 ? 6 : 3.6), d[2] - 1.5, big ? 1.5 : 0.8); if (big) { const [x, y] = at(d, a, d[2] - 15.5); o += t(x, y + 3.4, String(v), 9.6, { f: R, a: 'middle', c: white }); } }
  for (let v = 0; v <= 120; v += 10) { const a = of(d, v / 1.609344 / 80), big = v % 20 === 0; o += tick(d, a, d[2] - 26, d[2] - (big ? 23 : 24.4), 0.7, '#b9a35a'); if (big && v % 40 === 0) { const [x, y] = at(d, a, d[2] - 31); o += t(x, y + 2, String(v), 5.4, { f: R, a: 'middle', c: '#b9a35a' }); } }
  o += word(d, 0, 12, 'MPH', 6.4) + word(d, 0, -40, 'km/h', 5.2, '#b9a35a') + `<rect x="${W / 2 + d[0] - 15}" y="${H / 2 - d[1] + 20}" width="30" height="8" fill="#1a1a18" stroke="#55554c" stroke-width="0.5"/>` + word(d, 0, -26.6, '0 1 9 8 4 3', 6.6);
  // the four small ones
  const small = (k, name, nums, zones) => {
    const e = D[k], n = nums.length - 1;
    for (const [a, b, c] of zones) o += sweep(e, of(e, a), of(e, b), e[2] - 3, 2.6, c);
    for (let i = 0; i <= n * 2; i++) o += tick(e, of(e, i / (n * 2)), e[2] - (i & 1 ? 6 : 8.6), e[2] - 1.6, i & 1 ? 0.7 : 1.2);
    nums.forEach((s, i) => { if (s === '') return; const [x, y] = at(e, of(e, i / n), e[2] - 13.2); o += t(x, y + 2.4, s, 6.6, { f: R, a: 'middle', c: white }); });
    o += word(e, 0, -14, name[0], 6.2) + word(e, 0, -20.6, name[1], 5);
  };
  small(1, ['OIL', 'PSI'], ['0', '20', '40', '60', '80'], [[0, 0.125, '#b0221a']]);
  small(2, ['FUEL', ''], ['E', '', '1/2', '', 'F'], [[0, 0.1, '#b0221a']]);
  small(3, ['TEMP', '\u00b0F'], ['100', '', '180', '', '260'], [[0.8, 1, '#b0221a']]);
  small(4, ['VOLTS', ''], ['18', '', '25', '', '32'], [[0, 0.25, '#b0221a'], [0.25, 0.5, '#c79a1c'], [0.5, 0.82, '#3f8f3a'], [0.82, 1, '#b0221a']]);
  o += `<circle cx="${W / 2}" cy="23" r="5.4" fill="#3a3a36"/><circle cx="${W / 2}" cy="23" r="3.8" fill="#16305e"/>`;
  for (const x of [10, W - 10]) for (const y of [10, H - 10]) o += `<circle cx="${x}" cy="${y}" r="3.2" fill="#4a4a42"/><path d="M${x - 2.4} ${y}H${x + 2.4}" stroke="#141412" stroke-width="0.9"/>`;
  return { w: W, h: H, k: 3, svg: o };
};
// name: how large (mm), how fine (dots a mm), what is on it
const PRINTS = {
  n27: { w: 400, h: 250, k: 2.4, svg: t(8, 238, '27', 318, { l: 6 }) },
  n14: { w: 400, h: 250, k: 2.4, svg: t(8, 238, '14', 318, { l: 6 }) },
  n08: { w: 400, h: 250, k: 2.4, svg: t(8, 238, '08', 318, { l: 6 }) },
  n51: { w: 400, h: 250, k: 2.4, svg: t(8, 238, '51', 318, { l: 6 }) },
  nostep: { w: 330, h: 60, k: 4, svg: t(4, 50, 'NO STEP', 62, { l: 4 }) },
  fuel: { w: 340, h: 66, k: 5, svg: t(170, 28, 'DIESEL FUEL', 32, { a: 'middle', l: 2 }) + t(170, 58, 'ONLY', 28, { a: 'middle', l: 2 }) },
  jp8: { w: 260, h: 70, k: 5, svg: t(130, 30, 'JP-8 FUEL', 34, { a: 'middle', l: 2 }) + t(130, 62, '64 GAL', 28, { a: 'middle', l: 2 }) },
  psi: { w: 250, h: 40, k: 5, svg: t(4, 32, 'TP 45 PSI', 40, { l: 2 }) },
  danger: { w: 620, h: 110, k: 3.2, svg: `<path d="M0 55L70 0V32H620V78H70V110Z" fill="#b5201a"/>${t(330, 72, 'DANGER', 50, { a: 'middle', l: 14, f: R })}` },
  rescue: { w: 300, h: 90, k: 4, svg: `<path d="M0 45L60 0V26H300V64H60V90Z" fill="#d9a514"/>${t(178, 59, 'RESCUE', 38, { a: 'middle', l: 6, f: R, c: '#141414' })}` },
  small: { w: 190, h: 74, k: 7, svg: `<rect width="190" height="74" fill="#d8d6cc"/>` + lines(6, 16, ['CAUTION', 'CHECK OIL BEFORE STARTING.', 'DO NOT OPEN WHILE ENGINE RUNS.', 'FF 9-2350-3112-10'], 13, { c: '#111' }) },
  plate: { w: 160, h: 90, k: 7, svg: `<rect width="160" height="90" rx="4" fill="#b9b7ac"/><rect x="3" y="3" width="154" height="84" rx="3" fill="none" stroke="#222" stroke-width="1.6"/>` + lines(10, 20, ['CREW STATION', 'SERIAL FF-311226', 'WT EMPTY 1406 LB', 'INSPECTED 12-26'], 15, { c: '#111' }) },
  exhaust: { w: 420, h: 60, k: 4, svg: t(4, 48, 'HOT EXHAUST', 54, { l: 4 }) },
  intake: { w: 560, h: 70, k: 3.4, svg: `<path d="M0 35L42 0V70Z" fill="#b5201a"/>${t(300, 53, 'JET INTAKE', 54, { a: 'middle', l: 6, c: '#b5201a' })}<path d="M560 35L518 0V70Z" fill="#b5201a"/>` },
  chevron: { w: 410, h: 360, k: 2.4, svg: '<path d="M205 0L410 360H322L205 150L88 360H0Z" fill="#fff"/>' },
  b14: { w: 360, h: 80, k: 4, svg: t(4, 64, 'B-14', 78, { l: 6 }) },
  cluster: cluster(),
  ground: { w: 150, h: 34, k: 6, svg: t(4, 26, 'GROUND HERE', 24, { l: 1 }) },
};
const files = readdirSync(fonts).filter((f) => f.endsWith('.ttf')).map((f) => path.join(fonts, f));
const b = new Bin();
b.raw(Buffer.from('OGPR')).u32(Object.keys(PRINTS).length);
for (const [name, p] of Object.entries(PRINTS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(p.w * p.k)}" height="${Math.round(p.h * p.k)}" viewBox="0 0 ${p.w} ${p.h}">${p.svg}</svg>`;
  const r = new Resvg(svg, { font: { fontFiles: files, loadSystemFonts: false, defaultFontFamily: R }, background: 'rgba(0,0,0,0)' }).render();
  b.str(name).f32(p.w / 1000, p.h / 1000).u32(r.width).u32(r.height).raw(Buffer.from(r.pixels));
  if (process.env.LOOK) writeFileSync(path.join(process.env.LOOK, `craft-${name}.png`), r.asPng());
}
writeFileSync(path.join(out, 'craft-print.raw'), b.done());
console.log(Object.keys(PRINTS).length, 'prints');
