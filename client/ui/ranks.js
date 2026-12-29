// The badges of the PvP ranks (shared/pvp.js SETS), one a level, drawn here: a square plate in the color of the step with the rank's sign on it in
// white - bars, chevrons, gems, rosettes, stars, shields, crowns, one more of them each rank - and under it six dashes that fill on the way to the next.
import { rankOf, DASHES } from '../../shared/pvp.js';

const INK = '#0b0c0e';
const LIT = '#ffcb2e';
// a plate's color at its top and at its foot. The steps of a rank go through the first eight in this order
const PLATE = [['#9b9b9b', '#575757'], ['#a8202f', '#5c0c16'], ['#c76a1f', '#74360a'], ['#e3bd06', '#997400'], ['#5f9138', '#305414'], ['#38a0a2', '#17595d'], ['#6054d2', '#332a8a'], ['#9344d8', '#55208a']];
// ...and the shields and crowns past them through three of their own, in a gold frame and with rays behind the sign
const HIGH = [['#ff5aa8', '#5a1a9c'], ['#35c8ff', '#123a9e'], ['#4a4e58', '#050507']];
const GOLD = ['#ffe58a', '#c98a14'];

const n1 = (v) => +v.toFixed(1);
const poly = (l) => `M${l.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}Z`;
// a sign: [its outline, the half of its faces that lie in the shade]
const bar = (y) => [poly([[10, y - 3.4], [54, y - 3.4], [54, y + 3.4], [10, y + 3.4]]), poly([[10, y + 0.6], [54, y + 0.6], [54, y + 3.4], [10, y + 3.4]])];
const chevron = (y, t = 6.4) => [poly([[10, y - 5], [32, y + 3.5], [54, y - 5], [54, y - 5 + t], [32, y + 3.5 + t], [10, y - 5 + t]]), poly([[10, y - 5 + t * 0.6], [32, y + 3.5 + t * 0.6], [54, y - 5 + t * 0.6], [54, y - 5 + t], [32, y + 3.5 + t], [10, y - 5 + t]])];
const gem = (x, y, r) => [poly([[x, y - r], [x + r * 0.6, y], [x, y + r], [x - r * 0.6, y]]), poly([[x, y], [x + r * 0.6, y], [x, y + r]]) + poly([[x, y - r], [x + r * 0.6, y], [x + r * 0.2, y - r * 0.12]])];
const points = (x, y, r, k, n) => Array.from({ length: n * 2 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r * k : r;
  return [x + Math.cos(a) * q, y + Math.sin(a) * q];
});
// (each point of it folded down its middle: the one side light, the other dark)
const star = (x, y, r, k = 0.44, n = 5) => {
  const p = points(x, y, r, k, n);
  return [poly(p), p.map((q, i) => (i % 2 ? '' : poly([q, p[(i + 1) % p.length], [x, y]]))).join('')];
};
const rosette = (x, y, r) => star(x, y, r, 0.56, 8);
// a shield with its rim, and a star on it; a crown with its band and three stones. third: what of it is in color, [path, color]
const shield = (x, y, r) => {
  const at = (k) => [[0, -1], [0.42, -0.8], [0.84, -0.74], [0.84, 0.08], [0.56, 0.6], [0, 1], [-0.56, 0.6], [-0.84, 0.08], [-0.84, -0.74], [-0.42, -0.8]].map(([a, b]) => [x + a * r * k, y + b * r * k]);
  const p = at(1), q = at(0.78);
  return [poly(p), poly(p.slice(0, 6)), [[poly(q), GOLD[1]], [poly([...q.slice(5), q[0]]), GOLD[0]], [poly(points(x, y - r * 0.08, r * 0.46, 0.44, 5)), '#fff']]];
};
const crown = (x, y, r) => {
  const q = (l) => poly(l.map(([a, b]) => [x + a * r, y + b * r])), stone = (a, b, k, c) => [poly([[0, -1], [0.8, 0], [0, 1], [-0.8, 0]].map(([u, v]) => [x + (a + u * k) * r, y + (b + v * k) * r])), c];
  return [
    q([[-1, -0.46], [-0.5, 0.04], [-0.3, -0.5], [0, -0.92], [0.3, -0.5], [0.5, 0.04], [1, -0.46], [0.8, 0.8], [-0.8, 0.8]]),
    q([[0, -0.92], [0.3, -0.5], [0.5, 0.04], [0, 0.4]]) + q([[1, -0.46], [0.8, 0.8], [0.4, 0.4]]),
    [[q([[-0.86, 0.4], [0.86, 0.4], [0.8, 0.8], [-0.8, 0.8]]), GOLD[1]], [q([[-0.86, 0.4], [0.86, 0.4], [0.84, 0.56], [-0.84, 0.56]]), GOLD[0]], stone(0, -0.14, 0.27, '#e8203a'), stone(-0.66, 0.08, 0.17, '#1f9bff'), stone(0.66, 0.08, 0.17, '#1f9bff')],
  ];
};
const TWO = [[-1, 0], [1, 0]], THREE = [[0, -1], [-1, 0.8], [1, 0.8]], FOUR = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
const set = (l, dx, dy, one) => l.map(([x, y]) => one(32 + x * dx, 32 + y * dy));
// what each rank wears
const SIGN = [
  [bar(32)],
  [bar(27), bar(37)],
  [bar(22), bar(32), bar(42)],
  [bar(16.5), bar(26.8), bar(37.2), bar(47.5)],
  [chevron(30)],
  [chevron(24.5), chevron(35.5)],
  [chevron(18), chevron(29), chevron(40)],
  [gem(32, 32, 20)],
  set(TWO, 11.5, 0, (x, y) => gem(x, y, 19)),
  set(THREE, 10, 11.5, (x, y) => gem(x, y, 14)),
  [rosette(32, 32, 20)],
  set(TWO, 12.6, 0, (x, y) => rosette(x, y, 13)),
  set(THREE, 12.6, 11, (x, y) => rosette(x, y, 12.4)),
  [star(32, 33.5, 23.5)],
  set(TWO, 12.6, 0, (x, y) => star(x, y + 1, 13.4)),
  set(THREE, 12.6, 11, (x, y) => star(x, y + 1, 12.8)),
  set(FOUR, 12, 11, (x, y) => star(x, y + 1, 12.4)),
  [shield(32, 31.5, 23)],
  set(TWO, 12, 0, (x, y) => shield(x, y, 15)),
  set(THREE, 11.8, 12, (x, y) => shield(x, y + 1, 12.8)),
  [crown(32, 33, 23)],
  set(TWO, 12.6, 0, (x, y) => crown(x, y, 12.2)),
  set(THREE, 12.2, 10.5, (x, y) => crown(x, y + 1, 12)),
];

const plate = ([a, b]) => {
  let out = `<rect x="0" y="0" width="64" height="64" fill="${b}"/>`;
  // (in strips and not a gradient: one of those is looked up by its name, and is not found while the first badge that has it is hidden)
  for (let i = 0; i < 8; i++) out += `<rect x="0" y="0" width="64" height="${64 - i * 8}" fill="${a}" opacity="${(0.1 + i * 0.045).toFixed(2)}"/>`;
  return `${out}<path d="M0 0H64L60 4H4V60L0 64Z" fill="#fff" opacity="0.28"/><path d="M64 0V64H0L4 60H60V4Z" fill="#000" opacity="0.32"/><rect x="0" y="0" width="64" height="64" fill="none" stroke="#b9bcc0" stroke-width="1.6"/>`;
};
// the same with rays from its middle, in a gold frame with a stud at each corner
const fine = (c) => {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6, p = (d) => [32 + Math.cos(a + d) * 46, 32 + Math.sin(a + d) * 46];
    return poly([[32, 32], p(-0.13), p(0.13)]);
  }).join('');
  const studs = [[4, 4], [60, 4], [4, 60], [60, 60]].map(([x, y]) => poly([[x, y - 5.6], [x + 5.6, y], [x, y + 5.6], [x - 5.6, y]])).join('');
  return `<svg x="0" y="0" width="64" height="64" viewBox="0 0 64 64">${plate(c)}<path d="${rays}" fill="#fff" opacity="0.13"/></svg><path d="M-1.500 -1.500H65.500V65.500H-1.500ZM3.500 3.500V60.500H60.500V3.500Z" fill="${GOLD[1]}" fill-rule="evenodd"/><path d="M-1.500 -1.500H65.500L62 2H2V62L-1.500 65.500Z" fill="${GOLD[0]}"/><path d="${studs}" fill="${GOLD[0]}" stroke="#7a4d06" stroke-width="1"/>`;
};
const drawn = new Map();
function badge(level) {
  if (!drawn.has(level)) {
    const { rank, step } = rankOf(level), parts = SIGN[rank], color = (rank > 16 ? HIGH : PLATE)[step - 1];
    const line = parts.map((p) => p[0]).join(''), dark = parts.map((p) => p[1]).join('');
    drawn.set(level, `${rank > 16 ? fine(color) : plate(color)}<g><path d="${line}" fill="#000" opacity="0.5" transform="translate(1.2 2)" stroke="#000" stroke-width="1.6"/><path d="${line}" fill="#fff"/><path d="${dark}" fill="#7f8893" opacity="0.42"/>${parts.flatMap((q) => q[2] || []).map(([d, c]) => `<path d="${d}" fill="${c}"/>`).join('')}</g>`);
  }
  return drawn.get(level);
}

// the badge of a level, as an SVG to be put into the page (as itemIcon's are). dashes: how many of the six under it are lit; left off, there are none
export function rankIcon(level, dashes = -1) {
  const under = dashes < 0 ? '' : Array.from({ length: DASHES }, (_, i) => `<rect x="${n1(0.5 + i * 10.8)}" y="69" width="9" height="4.6" fill="${i < dashes ? LIT : '#565b63'}" stroke="${INK}" stroke-width="1"/>`).join('');
  return `<svg viewBox="${dashes < 0 ? '-2 -2 68 68' : '-2 -2 68 78'}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${badge(level)}${under}</svg>`;
}
