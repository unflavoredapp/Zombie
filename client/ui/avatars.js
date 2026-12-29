// The profile pictures and the borders round them (shared/pvp.js PICS, BORDERS), on somebody's calling card (playercard.js) and on the profile. The pictures
// are made from models (scripts/bake-cards.mjs, art/CREDITS.md); the borders are drawn here, 64 x 64, and those of the later ones move (ux-match.css .pf).
const INK = '#0b0d10';

const PIC = import.meta.glob('./art/pic-*.webp', { query: '?url', import: 'default', eager: true });
// the borders: what goes over the picture's edge
const line = (c, w, more = '') => `<rect x="${w / 2}" y="${w / 2}" width="${64 - w}" height="${64 - w}" fill="none" stroke="${c}" stroke-width="${w}" ${more}/>`;
const corners = (c, d) => [0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 32 32)" fill="${c}" stroke="${INK}" stroke-width="1">${d}</g>`).join('');
const EDGE = [
  () => line('#3b434d', 3),
  () => line('#7d868f', 4) + corners('#c9d0d6', '<path d="M0 0H15L11 4H4V11L0 15Z"/>'),
  () => line('#4d5a35', 6) + `<g>${line('#a9b46a', 3, 'stroke-dasharray="7 5" stroke-dashoffset="2"')}</g>`,
  () => line('#14161a', 6) + line('#f2b91d', 6, 'stroke-dasharray="6 6"').replace('<rect', '<rect class="pf-march"') + line(INK, 1),
  () => line('#7a4a1e', 6) + line('#e0a15a', 2) + corners('#e0a15a', '<path d="M0 0H12V3L7 7L3 12H0Z"/><circle cx="5" cy="5" r="2" fill="#5a3110"/>'),
  () => line('#0a2a33', 5) + `<g class="pf-glow">${line('#2ff3e0', 3)}</g>`,
  () => line('#aeb9c4', 6) + line('#f4f8fb', 1.600) + corners('#f4f8fb', '<path d="M-2-2H16L12 3L6 5L5 6L3 12L-2 16Z"/>'),
  () => line('#5a0a08', 6) + `<g class="pf-glow">${line('#ff4a1e', 3)}</g>` + corners('#ff8d1f', '<path class="pf-lick" d="M0 0H20C14 2 14 6 9 5C9 9 6 9 5 9C6 14 2 14 0 20Z"/>'),
  () => line('#8a5d08', 7) + line('#ffd23e', 4) + line('#fff3b8', 1) + corners('#ffd23e', '<path d="M-1-1H18L14 4L9 5L5 9L4 14L-1 18Z"/><circle cx="5.500" cy="5.500" r="2.600" fill="#c8201c"/>') + '<rect class="pf-run" x="2" y="2" width="60" height="60" fill="none" stroke="#fff" stroke-width="3" pathLength="100" stroke-dasharray="10 90"/>',
  () => line('#1b0b36', 7) + '<rect class="pf-run two" x="3" y="3" width="58" height="58" fill="none" stroke="#b06bff" stroke-width="5" pathLength="100" stroke-dasharray="30 20"/><rect class="pf-run" x="3" y="3" width="58" height="58" fill="none" stroke="#ffe08a" stroke-width="2.500" pathLength="100" stroke-dasharray="8 42"/>' + corners('#ffcf5a', '<path d="M-1-1H17L12 4L7 5L5 7L4 12L-1 17Z"/>'),
];
export const picArt = (k) => `<img class="pf-pic" src="${PIC[`./art/pic-${k}.webp`] || PIC['./art/pic-0.webp']}" alt="" draggable="false">`;
export const borderArt = (k) => `<svg class="pf" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${(EDGE[k] || EDGE[0])()}</svg>`;
