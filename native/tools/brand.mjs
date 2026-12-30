// The game's name and its mark, drawn: the name cut from slabs, Force in steel and Fire in flames, its I a round; the mark two Fs back to back on
// the round that is the stem of both. icons.mjs packs them with the other signs; the .exe's icon is made here:
//   RESVG=<node_modules' directory> node tools/brand.mjs data/icon.ico
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export const NAME = ['Force', 'Fire'];
// the letters: how wide, their outline in a cell 100 high (every end is cut the same way)
const L = {
  F: [62, 'M13 0H62L55 25H25V40H50L43.500 63H25V100H0V13Z'],
  O: [67, 'M13 0H54L67 13V87L54 100H13L0 87V13ZM29 25L25 29V71L29 75H38L42 71V29L38 25Z'],
  R: [67, 'M13 0H54L67 13V50L56 62L69 100H42L31 66H25V100H0V13ZM25 24V44H38L42 40V28L38 24Z'],
  C: [62, 'M13 0H62L55 25H29L25 29V71L29 75H62L55 100H13L0 87V13Z'],
  E: [60, 'M13 0H60L53 25H25V39H49L42.500 61H25V75H60L53 100H13L0 87V13Z'],
  I: [25, 'M0 100V24C0 12 6 3 12.500 -7C19 3 25 12 25 24V80H0V84.500H25V100Z'],
};
const word = (w, x) => { let s = ''; for (const c of w.toUpperCase()) { s += `<path transform="translate(${x} 0)" d="${L[c][1]}"/>`; x += L[c][0] + 8.5; } return [s, x - 8.5]; };
const [force, x1] = word(NAME[0], 0), [fire, W] = word(NAME[1], x1 + 16);
const runs = (id, x2, y1, y2, ...at) => `<linearGradient id="${id}" x1="${x2 ? 51 : 0}" y1="${y1}" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse">${at.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
export const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -9 ${W + 21} 111"><defs>
${runs('s', 0, 0, 100, [0, '#ffffff'], [0.46, '#e3edf4'], [0.52, '#b9cbd8'], [1, '#8fa6b7'])}${runs('f', 0, -7, 100, [0, '#fff0b0'], [0.3, '#ffc93a'], [0.62, '#ff8f1c'], [1, '#f0480f'])}
<mask id="m" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 160}" height="240"><rect x="-60" y="-60" width="${W + 160}" height="240" fill="#fff"/><path d="M-60 72.500L${W + 60} 64.500V67.500L-60 77.500Z" fill="#000"/></mask></defs>
<g transform="matrix(1 0 -.176 1 17.600 0)"><g mask="url(#m)" fill-rule="evenodd"><g fill="url(#s)">${force}</g><g fill="url(#f)">${fire}</g></g></g></svg>`;

const top = 'M71.500 33C86 32 99 24 111 7C116 33 101 57 71.500 58Z', low = 'M71.500 65.500C84 65 95 61 102.500 52.500C101.500 70.500 90 85.500 71.500 86.500Z';
const round = 'M60 3C66.500 11 68.500 19 68.500 29V96H51.500V29C51.500 19 53.500 11 60 3ZM51.500 100.500H68.500V113L66 116H54L51.500 113Z';
// (o.icon: on a plate of its own, the size it is for)
export function mark(o = {}) {
  const small = o.icon && o.icon <= 32, k = small ? 0.93 : 0.79;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs>${runs('g', 0, 8, 84, [0, '#ffe07a'], [0.4, '#ffb02e'], [0.75, '#ff7a1a'], [1, '#e8420f'])}${runs('h', 0, 8, 84, [0, '#ffffff'], [0.5, '#c9d8e3'], [1, '#7f98ab'])}
${runs('r', 69, 0, 0, [0, '#c3d2de'], [0.35, '#ffffff'], [1, '#93a9b9'])}${runs('k', 0, 0, 120, [0, '#26394a'], [1, '#0a1118'])}</defs>
${o.icon ? `<rect x="${small ? 0 : 2}" y="${small ? 0 : 2}" width="${small ? 120 : 116}" height="${small ? 120 : 116}" rx="${small ? 18 : 21}" fill="url(#k)"/>${small ? '' : '<rect x="4" y="4" width="112" height="112" rx="19" fill="none" stroke="#ffb02e" stroke-width="4"/>'}` : ''}
<g transform="translate(60 60) scale(${o.icon ? k : 1}) translate(-60 -60)"><g fill="url(#h)" transform="matrix(-1 0 0 1 120 0)"><path d="${top}"/><path d="${low}"/></g><g fill="url(#g)"><path d="${top}"/><path d="${low}"/></g><path d="${round}" fill="url(#r)"/></g></svg>`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const { Resvg } = createRequire(path.join(process.env.RESVG || process.cwd(), 'x.js'))('@resvg/resvg-js');
  const S = [16, 24, 32, 48, 64, 128, 256], png = S.map((s) => new Resvg(mark({ icon: s }), { fitTo: { mode: 'width', value: s } }).render().asPng());
  const head = Buffer.alloc(6 + 16 * S.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(S.length, 4);
  let at = head.length;
  S.forEach((s, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = s & 255; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(png[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += png[i].length; });
  fs.writeFileSync(process.argv[2], Buffer.concat([head, ...png]));
  if (process.argv[3]) fs.writeFileSync(process.argv[3], new Resvg(logo, { fitTo: { mode: 'width', value: 1400 }, background: '#0b131b' }).render().asPng());
}
