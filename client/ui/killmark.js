// The mark that comes up in the middle for a kill in a match: a flat emblem, by how it was done (a gun, to the head, a blade, a
// blast), with a blade more at its sides for each kill in a row and the count of it under them.
import { glyph, itemIcon } from './icons.js';
import { ITEM } from '../../shared/defs.js';

const INK = '#0b0c0e';
const KIND = {
  gun: { plate: '#d8322a', mark: '#ffffff', art: () => glyph('skull') },
  head: { plate: '#ffc21f', mark: '#16130a', art: () => glyph('headshot') },
  blade: { plate: '#2f7fe0', mark: '#ffffff', art: () => itemIcon(ITEM.KNIFE) },
  blast: { plate: '#ff7a1a', mark: '#ffffff', art: () => itemIcon(ITEM.GRENADE) },
};
// n: which kill in a row it is (1..6 drawn)
export function killMark(kind, n = 1) {
  const k = KIND[kind] || KIND.gun;
  n = Math.min(6, n);
  const fins = Array.from({ length: n - 1 }, (_, i) => [-1, 1].map((s) => `<path d="M${80 + s * (30 + i * 9)} ${26 + i * 3}L${80 + s * (37 + i * 9)} ${20 + i * 3}V${52 - i * 3}L${80 + s * (30 + i * 9)} ${58 - i * 3}Z"/>`).join('')).join('');
  const hex = '<path d="M80 6L108 21V55L80 70L52 55V21Z"/>';
  const art = k.art().replace(/^<svg[^>]*?viewBox="([^"]+)"[^>]*>/, (all, box) => `<svg x="60" y="18" width="40" height="40" viewBox="${box}"${(all.match(/ (?:fill|stroke|stroke-[a-z]+)="[^"]*"/g) || []).join('')}>`);
  const count = n > 1 ? `<g font-family="Oswald, Impact, Arial Narrow, sans-serif" font-weight="700" font-size="21" text-anchor="middle"><text x="80" y="88" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round">${n}</text><text x="80" y="88" fill="#fff">${n}</text></g>` : '';
  return `<svg viewBox="0 0 160 92" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="${INK}" stroke="${INK}" stroke-width="7" stroke-linejoin="round">${hex}${fins}</g><g fill="${k.plate}">${hex}${fins}</g><path d="M80 12L103 24.5V51.5L80 64L57 51.5V24.5Z" fill="none" stroke="${k.mark}" stroke-width="2" opacity="0.55"/><g class="km-art" style="color:${k.mark}">${art}</g>${count}</svg>`;
}
