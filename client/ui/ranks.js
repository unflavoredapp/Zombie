// The badges of the PvP ranks (shared/pvp.js RANKS), drawn here: flat insignia in one or two solid colors inside a dark outline, one
// more mark for each of a rank's five steps, and under it six dashes that fill on the way to the next. They read by outline first
// (bars, chevrons, a star over them, pips, wings, a wreath), then by color.
import { rankOf, DASHES } from '../../shared/pvp.js';

const WHITE = '#f1f3f4';
const YELLOW = '#ffcb2e';
const ORANGE = '#ff8a1f';
const RED = '#e8322c';
const BLUE = '#4aa3ff';
const GREEN = '#5fb548';
const INK = '#0b0c0e';
const LIT = '#ffcb2e';

const n1 = (v) => +v.toFixed(1);
const star = (x, y, r, k = 0.42) => {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * k : r;
    p.push(`${n1(x + Math.cos(a) * q)} ${n1(y + Math.sin(a) * q)}`);
  }
  return `<path d="M${p.join('L')}Z"/>`;
};
const chevron = (y, w = 24, h = 11, t = 6.6) => `<path d="M${32 - w} ${n1(y + h)}L32 ${n1(y)}L${32 + w} ${n1(y + h)}V${n1(y + h + t)}L32 ${n1(y + t)}L${32 - w} ${n1(y + h + t)}Z"/>`;
const rocker = (y, w = 24, d = 6, t = 6) => `<path d="M${32 - w} ${y}Q32 ${y + d * 2} ${32 + w} ${y}V${y + t}Q32 ${y + d * 2 + t} ${32 - w} ${y + t}Z"/>`;
const bar = (x, y, w, h) => `<rect x="${n1(x)}" y="${n1(y)}" width="${w}" height="${h}"/>`;
const gem = (x, y, r) => `<path d="M${n1(x)} ${n1(y - r)}L${n1(x + r * 0.8)} ${n1(y)}L${n1(x)} ${n1(y + r)}L${n1(x - r * 0.8)} ${n1(y)}Z"/>`;
const ROWS = { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3] };
// n of something in a pyramid round (32, y)
const pile = (n, y, dx, dy, one) => ROWS[n].map((k, j, rows) => Array.from({ length: k }, (_, i) => one(32 + (i - (k - 1) / 2) * dx, y + (j - (rows.length - 1) / 2) * dy)).join('')).join('');
const row = (n, y, dx, one) => Array.from({ length: n }, (_, i) => one(32 + (i - (n - 1) / 2) * dx, y)).join('');
const wings = (y) => [-1, 1].map((s) => `<path d="M${32 + s * 8} ${y + 4}L${32 + s * 31} ${y - 9}L${32 + s * 27} ${y - 1}L${32 + s * 25} ${y}L${32 + s * 23} ${y + 5}L${32 + s * 20} ${y + 6}L${32 + s * 17} ${y + 11}L${32 + s * 8} ${y + 13}Z"/>`).join('');
const wreath = () => [-1, 1].map((s) => Array.from({ length: 6 }, (_, i) => {
  const a = Math.PI / 2 - s * (0.36 + i * 0.41);
  const x = 32 + Math.cos(a) * 26;
  const y = 31 + Math.sin(a) * 25;
  return `<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="3.4" ry="7" transform="rotate(${n1((a * 180) / Math.PI + (s > 0 ? -26 : 26))} ${n1(x)} ${n1(y)})"/>`;
}).join('')).join('');

// each rank: what step s of it wears, as [color, shapes] laid one over the other
const DRAW = [
  (s) => [[WHITE, Array.from({ length: s }, (_, i) => bar(12, 28.5 + (s - 1) * 5 - i * 10, 40, 6)).join('')]],
  (s) => [[YELLOW, Array.from({ length: Math.min(3, s) }, (_, i) => chevron((s > 3 ? 3 : 13) + (3 - Math.min(3, s)) * 5 + i * 10.5)).join('') + (s > 3 ? rocker(43, 24, 4, 5.4) : '') + (s > 4 ? rocker(52, 15, 3, 4.6) : '')]],
  (s) => [[YELLOW, Array.from({ length: Math.min(3, s) }, (_, i) => chevron(20 + (3 - Math.min(3, s)) * 4 + i * 10.5, 24, 10, 6.4)).join('')], [RED, s > 3 ? row(s - 1, 10, 12.4, (x, y) => star(x, y, 6.6)) : star(32, 11.5, 9)]],
  (s) => [[YELLOW, chevron(2, 25, 11, 6.4) + chevron(12.5, 25, 11, 6.4) + rocker(48, 24, 4, 6)], [ORANGE, pile(s, 38, 11.4, 9, (x, y) => gem(x, y, 5.6))]],
  (s) => [[BLUE, row(s, 32, 12, (x) => bar(x - 4, 10, 8, 44))]],
  (s) => [[BLUE, bar(8, 4, 48, 6) + bar(8, 54, 48, 6)], [WHITE, pile(s, 32, 16.4, 17.5, (x, y) => gem(x, y, s > 2 ? 9.4 : 12))]],
  (s) => [[WHITE, wings(25)], [BLUE, pile(s, 32, 12.4, 13.6, (x, y) => gem(x, y, s > 1 ? 8.4 : 13))]],
  (s) => [[YELLOW, wings(25)], [RED, pile(s, 32, 13.6, 13.6, (x, y) => star(x, y, s > 1 ? 8.2 : 14))]],
  (s) => [[GREEN, wreath()], [YELLOW, pile(s, 31, 14, 14, (x, y) => star(x, y, s > 1 ? 8.4 : 16))]],
  (s) => [[YELLOW, wreath()], [RED, star(32, 32, 23)], [WHITE, pile(s, 33, 7, 7, (x, y) => gem(x, y, 3.6))]],
];

// the badge of a level, as an SVG to be put into the page (as itemIcon's are). dashes: how many of the six under it are lit; left off, there are none
export function rankIcon(level, dashes = -1) {
  const { rank, step } = rankOf(level);
  const marks = DRAW[rank](step).map(([c, d]) => `<g fill="${INK}" stroke="${INK}" stroke-width="4.4" stroke-linejoin="round">${d}</g><g fill="${c}">${d}</g>`).join('');
  const under = dashes < 0 ? '' : Array.from({ length: DASHES }, (_, i) => `<rect x="${n1(2 + i * 10.2)}" y="68" width="8.6" height="4.6" fill="${i < dashes ? LIT : '#565b63'}" stroke="${INK}" stroke-width="1"/>`).join('');
  return `<svg viewBox="${dashes < 0 ? '-1 -1 66 66' : '-1 -1 66 76'}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${marks}${under}</svg>`;
}
