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
