// The game's own drawn signs (ranks, teams, classes, small marks) as plain dots, for tools/pics.cpp to pack with the painted pictures.
//   node tools/icons.mjs <dir of pics.py's ui>      (needs @resvg/resvg-js: npm i in any directory, RESVG=<its node_modules>)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { logo, mark } from './brand.mjs';
const req = createRequire(path.join(process.env.RESVG || process.cwd(), 'x.js'));
const { Resvg } = req('@resvg/resvg-js');
const out = process.argv[2], root = path.resolve(import.meta.dirname, '../..');
const src = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const lines = fs.readFileSync(path.join(out, 'list.txt'), 'utf8').split('\n').filter((l) => l && !/^((rank|sign|ico|cls|border|take|mark)-|bag)/.test(l) && !/^(emblem|logo|vipcrown) /.test(l));
let n = 0;
function draw(name, svg, w, pad = 0) {
  // (white where the page would have had its own colour)
  svg = svg.replace(/<!--.*?-->/gs, '').replaceAll('currentColor', '#ffffff');
  if (!/xmlns=/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/[ ,]+/).map(Number);
  const p = pad * Math.max(vb[2], vb[3]);
  svg = svg.replace(/viewBox="[^"]+"/, `viewBox="${vb[0] - p} ${vb[1] - p} ${vb[2] + 2 * p} ${vb[3] + 2 * p}"`);
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: w }, background: 'rgba(0,0,0,0)' }).render();
  const d = Buffer.from(r.pixels);
  // (out of its own alpha again; and under what is clear the colour of what is beside it, so that nothing dark shows at an edge)
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a) for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, Math.round((d[i + k] * 255) / a)); else d[i] = d[i + 1] = d[i + 2] = 255; }
  const file = `${name}.rgba`;
  fs.writeFileSync(path.join(out, file), d);
  lines.push(`${name} ${r.width} ${r.height} ${file}`);
  n++;
}
const { rankIcon } = await import(path.join(root, 'client/ui/ranks.js'));
const { PVP_CAP } = await import(path.join(root, 'shared/pvp.js'));
for (let l = 1; l <= PVP_CAP; l++) draw(`rank-${l}`, rankIcon(l), 112);
const signs = src('client/ui/flags.js').match(/SIGNS = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
signs.forEach((d, k) => draw(`sign-${k}`, `<svg viewBox="0 0 100 100"><path fill="#fff" fill-rule="evenodd" d="${d}"/></svg>`, 160, 0.04));
draw('emblem', mark(), 320); draw('logo', logo, 1132);
const ico = src('client/ui/classes.js').match(/const ICO = \{([\s\S]*?)\};/)[1];
for (const m of ico.matchAll(/(\w+): '(<svg[^']+)'/g)) draw(`cls-${m[1].toLowerCase()}`, m[2].replace('<svg', '<svg fill="#fff"'), 72, 0.04);
draw('vipcrown', '<svg viewBox="0 0 24 14"><path fill="#fff" d="M2 3L7.500 7L12 1L16.500 7L22 3L20 13H4Z"/></svg>', 96, 0.03);
{  // the borders round a player's picture (avatars.js: its pictures are vite's to load, so only the drawing is taken from it)
  const a = src('client/ui/avatars.js'), body = a.slice(a.indexOf('const EDGE'), a.indexOf('export const picArt'));
  const pre = [...a.matchAll(/^const (?!PIC\b|EDGE\b)[\w{, }]+ = [\s\S]*?;$/gm)].map((m) => m[0]).filter((t) => !/import\.meta|glob/.test(t) && a.indexOf(t) < a.indexOf('const EDGE')).join('\n');
  const EDGE = new Function(`${pre}\n${body}\nreturn EDGE;`)();
  EDGE.forEach((f, k) => draw(`border-${k}`, `<svg viewBox="0 0 64 64">${f(`e${k}`)}</svg>`, 128));
}
{  // what goes on a weapon, and the two halves of the shop (armory.js)
  const a = src('client/ui/armory.js'), T = new Function(`return ${a.match(/const TAKES = (\{[\s\S]*?\n\});/)[1]}`)();
  for (const k in T) draw(`take-${k}`, T[k].replace('<svg ', '<svg fill="#fff" '), 48);
  draw('bag', a.match(/const BAG = '(.*?)';/)[1].replace('<svg ', '<svg color="#fff" '), 64);
}
{  // how somebody was brought down
  const { killMark } = await import('../../client/ui/killmark.js');
  for (const k of ['gun', 'head', 'blade', 'blast']) draw(`mark-${k}`, killMark(k).replace('viewBox="0 0 160 92"', 'viewBox="46 0 68 76"'), 136);
}
const { glyph, GLYPH_NAMES } = await import(path.join(root, 'client/ui/icons.js'));
for (const g of GLYPH_NAMES) { const s = glyph(g).match(/<svg[\s\S]*<\/svg>/); if (s) draw(`ico-${g}`, s[0].replace('<svg', '<svg color="#fff"'), 72, 0.04); }
fs.writeFileSync(path.join(out, 'list.txt'), lines.join('\n') + '\n');
console.log(n, 'signs');
