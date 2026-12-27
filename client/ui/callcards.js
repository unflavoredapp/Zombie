// The calling cards (shared/pvp.js CARDS): the strip under a name on the kill cam and in the armory. Drawn here, all of them ours.
const W = 360, H = 72;
const wrap = (body, a, b) => `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g${a.slice(1)}${b.slice(1)}" x1="0" x2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g${a.slice(1)}${b.slice(1)})"/>${body}</svg>`;
const many = (n, f) => Array.from({ length: n }, (_, k) => f(k)).join('');
const jet = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0 10Q4 4 16 4H74L58-18H68L92 4H128L142-12H150L143 6L146 12L128 15H92L62 42H51L72 16H14Q3 16 0 10Z"/>`;
const ART = [
  () => wrap(many(9, (k) => `<path d="M${k * 46 - 30} 72L${k * 46 + 6} 0h14L${k * 46 - 16} 72z" fill="#fff" opacity="${0.03 + (k % 3) * 0.03}"/>`), '#24313d', '#435a6b'),
  () => wrap(many(7, (k) => `<path d="M${20 + k * 50 + (k % 2) * 14} ${10 + ((k * 23) % 50)}h${70 - k * 5}" stroke="#ffcf6b" stroke-width="${1.5 + (k % 3)}" opacity="${0.35 + (k % 3) * 0.25}"/>`) + '<circle cx="322" cy="30" r="5" fill="#fff3cf"/><circle cx="322" cy="30" r="13" fill="#ffcf6b" opacity=".3"/>', '#1a1410', '#5b2f16'),
  () => wrap('<path d="M-10 50H96L132 22H236L268 50H370" fill="none" stroke="#e0413a" stroke-width="9"/>' + [40, 184, 316].map((x, k) => `<circle cx="${x}" cy="${k === 1 ? 22 : 50}" r="9" fill="#f4efe4" stroke="#17181a" stroke-width="4"/>`).join(''), '#e8e1d2', '#c9c0ac'),
  () => wrap('<circle cx="300" cy="66" r="42" fill="#ffd08a" opacity=".85"/>' + jet(96, 26, 1.05, '#141a26') + '<path d="M0 66H360V72H0z" fill="#141a26"/>', '#2a3f6b', '#e8804c'),
  () => wrap(many(14, (k) => `<path d="M${k * 30 - 24} 72L${k * 30 + 12} 36h15L${k * 30 - 9} 72z" fill="#15120c"/>`) + '<path d="M0 0H360V34H0z" fill="#17181a"/><path d="M18 17H120M136 17H168" stroke="#f2b91d" stroke-width="5"/>', '#f2b91d', '#d99a0c'),
  () => wrap(many(16, (k) => `<rect x="${k * 24 - 4}" y="${72 - 14 - ((k * 37) % 40)}" width="21" height="80" fill="#0b1020"/>`) + many(26, (k) => `<rect x="${(k * 53) % 356}" y="${40 + ((k * 17) % 28)}" width="3" height="4" fill="#ffd778" opacity=".85"/>`) + '<circle cx="306" cy="20" r="11" fill="#eef2ff"/>', '#1b2450', '#4a3a78'),
  () => wrap(many(6, (r) => many(24, (c) => ((r + c) % 2 ? '' : `<rect x="${c * 15}" y="${r * 12}" width="15" height="12" fill="#f4f1ea" opacity="${0.12 + c * 0.034}"/>`))), '#101113', '#26292e'),
  () => wrap('<path d="M-6 38H92L104 38L112 16L126 62L138 6L150 50L158 38H366" fill="none" stroke="#eafff4" stroke-width="3.5"/><path d="M300 22h12v-12h14v12h12v14h-12v12h-14v-12h-12z" fill="#eafff4" opacity=".9"/>', '#0f5a4a', '#1f9d78'),
  () => wrap(many(9, (k) => `<path d="M${180 + Math.cos(k * 0.7) * 14} ${36 + Math.sin(k * 0.7) * 14}L${180 + Math.cos(k * 0.7 - 0.16) * 260} ${36 + Math.sin(k * 0.7 - 0.16) * 260}L${180 + Math.cos(k * 0.7 + 0.16) * 260} ${36 + Math.sin(k * 0.7 + 0.16) * 260}z" fill="#ffb03a" opacity=".5"/>`) + '<circle cx="180" cy="36" r="17" fill="#fff0c4"/>', '#7d1410', '#c93a18'),
  () => wrap(many(5, (k) => `<path d="M${-20 + k * 84} 72L${22 + k * 84} ${16 + (k % 2) * 14}L${64 + k * 84} 72z" fill="#e9c46a" opacity="${0.35 + k * 0.13}"/>`) + '<path d="M0 6H360M0 66H360" stroke="#ffe9ad" stroke-width="2.5"/>', '#2b2110', '#8a6414'),
];
export const cardArt = (k) => (ART[k] || ART[0])();
