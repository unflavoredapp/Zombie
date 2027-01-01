// What is stamped and written on the guns (tools/smith.cpp puts it there): makers' marks, calibres, which way the lever goes.
//   RESVG=<node_modules' directory> FONTS=<directory of .ttf> node tools/smith.mjs <raw dir>        writes gun-print.raw
// (the font, free: Roboto Condensed (OFL), from @fontsource)
import { writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Bin } from './bin.mjs';

const out = process.argv[2];
const { Resvg } = createRequire(path.join(process.env.RESVG || process.cwd(), 'x.js'))('@resvg/resvg-js');
const fonts = process.env.FONTS || path.join(process.cwd(), 'fonts');
const R = 'Roboto Condensed', S = 'Stardos Stencil';
const t = (x, y, s, size, o = {}) => `<text x="${x}" y="${y}" font-family="${o.f || R}" font-weight="${o.w || 700}" font-size="${size}" fill="${o.c || '#fff'}" text-anchor="${o.a || 'start'}" letter-spacing="${o.l || 0}">${s}</text>`;
const lines = (x, y, l, size, o = {}) => l.map((s, k) => t(x, y + k * size * 1.25, s, size, o)).join('');
// name: how large (mm), how fine (dots a mm), what is on it
const PRINTS = {
  m4left: { w: 62, h: 32, k: 14, svg: t(1, 5.2, 'FORCEFIRE ARMS', 5.2, { l: 0.5 }) + lines(1, 11.6, ['CARBINE, M4A1', 'CAL. 5.56 MM', 'SER. NO. W 390117'], 4.1, { l: 0.3 }) },
  m4right: { w: 62, h: 26, k: 14, svg: `<path d="M8 2L14 5V11C14 15 11 17.6 8 19C5 17.6 2 15 2 11V5Z" fill="none" stroke="#fff" stroke-width="1.1"/><path d="M8 5.4L9.3 9H12.4L9.9 11.1L10.8 14.8L8 12.6L5.2 14.8L6.1 11.1L3.6 9H6.7Z" fill="#fff"/>` + lines(18, 8, ['FF-15', 'MULTI CAL.'], 4.6, { l: 0.4 }) },
  selector: { w: 30, h: 16, k: 16, svg: t(1, 3.4, 'SAFE', 3.3, { l: 0.2 }) + t(13, 3.4, 'SEMI', 3.3, { l: 0.2 }) + t(22, 12.5, 'AUTO', 3.3, { l: 0.2 }) },
};
const b = new Bin();
b.raw(Buffer.from('OGPR')).u32(Object.keys(PRINTS).length);
for (const [name, p] of Object.entries(PRINTS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${p.w * p.k}" height="${p.h * p.k}" viewBox="0 0 ${p.w} ${p.h}">${p.svg}</svg>`;
  const r = new Resvg(svg, { font: { fontFiles: readdirSync(fonts).filter((f) => f.endsWith('.ttf')).map((f) => path.join(fonts, f)), loadSystemFonts: false, defaultFontFamily: R } }).render();
  const px = Buffer.from(r.pixels);
  // (its colours have been multiplied by how much is there: undone)
  for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (a && a < 255) for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, Math.round(px[i + c] * 255 / a)); }
  b.str(name).f32(p.w, p.h).u32(r.width).u32(r.height).raw(px);
}
writeFileSync(path.join(out, 'gun-print.raw'), b.done());
console.log(Object.keys(PRINTS).length, 'prints');
