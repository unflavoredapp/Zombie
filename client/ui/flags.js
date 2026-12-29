// Each team's own sign (shared/deathmatch.js TEAMS): the Cutters' hawk, the Salvors' three points. One drawing for the page and the maps' canvases
import { TEAMS } from '../../shared/deathmatch.js';

export const SIGNS = [
  'M57 33L74 29L98 17L95 32L89 32L90 44L82 42L81 54L72 50L69 62L61 56L58 66L67 84L57 80L50 94L43 80L33 84L42 66L39 56L31 62L28 50L19 54L18 42L10 44L11 32L5 32L2 17L26 29L43 33L45 27L33 25L43 17Q50 10 57 17Q60 24 57 33Z',
  'M50.0 3.0L68.0 27.0L59.0 42.0L50.0 33.0L41.0 42.0L32.0 27.0ZM90.7 73.5L60.9 77.1L52.4 61.8L64.7 58.5L61.4 46.2L78.9 45.9ZM9.3 73.5L21.1 45.9L38.6 46.2L35.3 58.5L47.6 61.8L39.1 77.1Z',
];
// the sign by itself, in the light of its own side (.sign: ux-duty.css; --team is set where it stands)
export const signArt = (team) => `<svg class="sign" viewBox="0 0 100 100" aria-hidden="true"><path fill-rule="evenodd" d="${SIGNS[team]}"/></svg>`;

const paths = typeof Path2D === 'undefined' ? [] : SIGNS.map((d) => new Path2D(d));
// a side's sign over (x, y) on a map, lit in its colour; u: px a unit, 24 of them high. text: a letter beside it (a site's)
export function drawFlag(g, team, x, y, u, text = '') {
  const s = 24 * u, top = y - s - 2 * u, color = TEAMS[team].color;
  g.fillStyle = 'rgba(0, 0, 0, 0.45)';
  g.beginPath(), g.ellipse(x, y, 5 * u, 2.4 * u, 0, 0, 7), g.fill();
  g.save();
  g.translate(x - s / 2, top), g.scale(s / 100, s / 100);
  g.lineJoin = 'round', g.lineWidth = 16, g.strokeStyle = 'rgba(8, 12, 15, 0.8)';
  g.stroke(paths[team]);
  g.shadowColor = color, g.shadowBlur = 12 * u, g.lineWidth = 7, g.strokeStyle = color;
  g.stroke(paths[team]);
  g.fillStyle = '#fff';
  g.fill(paths[team], 'evenodd');
  g.restore();
  if (!text) return;
  g.font = `700 ${17 * u}px Oswald, 'Arial Narrow', Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 3.5 * u;
  g.strokeStyle = 'rgba(8, 12, 15, 0.9)';
  g.strokeText(text, x - 20 * u, top + s / 2);
  g.fillStyle = '#fff';
  g.fillText(text, x - 20 * u, top + s / 2);
}
