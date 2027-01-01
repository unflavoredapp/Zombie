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
// ---- what is on the arms: a name on the glove's tab, the face of the watch and the ring round it
{
  const turn = (a, r) => [16 + r * Math.sin(a), 16 - r * Math.cos(a)].map((v) => v.toFixed(3));
  const lume = '#dbe6c6';
  let d = '';
  for (let k = 0; k < 60; k++) { const a = k / 60 * Math.PI * 2, big = k % 5 === 0, [x0, y0] = turn(a, big ? 12.95 : 13.6), [x1, y1] = turn(a, 14.35); d += `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="${big ? lume : '#9aa095'}" stroke-width="${big ? 0.62 : 0.20}"/>`; }
  for (let k = 1; k <= 12; k++) { const [x, y] = turn(k / 12 * Math.PI * 2, k > 9 ? 10.25 : 10.6); d += t(x, +y + 1.42, k, 4.05, { a: 'middle', c: lume }); }
  for (let k = 13; k <= 24; k++) { const [x, y] = turn((k - 12) / 12 * Math.PI * 2, 7.05); d += t(x, +y + 0.55, k, 1.55, { a: 'middle', c: '#8c9186', w: 400 }); }
  d += `<path d="M15.1 1.75H16.9L16 3.4Z" fill="${lume}"/>` + t(16, 13.1, 'FORCEFIRE', 1.55, { a: 'middle', c: '#d4d6d0', l: 0.12 }) + t(16, 20.4, 'AUTOMATIC', 1.0, { a: 'middle', c: '#aab0a4', w: 400, l: 0.08 }) + t(16, 21.7, '200 m', 1.0, { a: 'middle', c: '#aab0a4', w: 400, l: 0.05 });
  PRINTS.dial = { w: 32, h: 32, k: 26, svg: d };
  let z = '';
  const on = (a, r) => [21 + r * Math.sin(a), 21 - r * Math.cos(a)].map((v) => v.toFixed(3));
  for (let k = 0; k < 60; k++) { if (k === 0 || (k % 10 === 0)) continue; const a = k / 60 * Math.PI * 2, five = k % 5 === 0; if (k > 15 && !five) { const [x0, y0] = on(a, 18.3), [x1, y1] = on(a, 18.95); z += `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="#c9ccc6" stroke-width="0.22"/>`; continue; } const [x0, y0] = on(a, five ? 16.6 : 17.5), [x1, y1] = on(a, 18.95); z += `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="#e6e8e2" stroke-width="${five ? 0.62 : 0.30}"/>`; }
  for (const k of [10, 20, 30, 40, 50]) { const a = k / 60 * 360; z += `<g transform="rotate(${a} 21 21)">${t(21, 4.62, k, 3.1, { a: 'middle', c: '#eceee8' })}</g>`; }
  z += `<path d="M19.4 2.2H22.6L21 5.1Z" fill="#eceee8"/><circle cx="21" cy="3.15" r="0.62" fill="#101113"/>`;
  PRINTS.bezel = { w: 42, h: 42, k: 22, svg: z };
  PRINTS.glove = { w: 30, h: 8, k: 20, svg: t(0.4, 5.2, 'FORCEFIRE', 4.9, { l: 0.35 }) + `<path d="M0.4 6.7H24" stroke="#fff" stroke-width="0.5"/>` };
}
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
