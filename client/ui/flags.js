// Each team's own sign and flag (shared/deathmatch.js TEAMS): the Cutters' saw blade, the Salvors' hook. One drawing for the page and the maps' canvases
import { TEAMS } from '../../shared/deathmatch.js';

const SIGNS = [
  'M50.0 4.0L60.0 17.5L74.9 11.3L76.0 28.1L91.8 30.9L83.7 45.6L95.5 56.5L80.7 64.6L84.8 80.1L68.0 78.9L63.0 94.1L49.5 84.0L37.0 94.1L31.2 78.3L15.2 80.1L18.9 63.7L4.5 56.5L16.4 44.7L8.2 30.9L24.6 27.4L25.1 11.3L40.9 17.2ZM50.0 31.0L54.7 43.5L68.1 44.1L57.6 52.5L61.2 65.4L50.0 58.0L38.8 65.4L42.4 52.5L31.9 44.1L45.3 43.5Z',
  'M43 6H57V13A9 9 0 0 1 55 28V37C69 40 78 51 78 64C78 81 65 94 49 94C34 94 23 83 21 69L16 73L19 52L38 60L31 64C33 74 40 81 49 81C58 81 65 74 65 64C65 54 58 48 45 48V28A9 9 0 0 1 43 13Z',
];
// green and yellow, and what the sign on each is drawn in
const CLOTH = ['#1c8f68', '#f0a913'], INK = ['#ffffff', '#1b1508'];

// the sign alone, in the team's colour
export const emblem = (team) => `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill-rule="evenodd" fill="${TEAMS[team].color}" d="${SIGNS[team]}"/></svg>`;
// ...and on its cloth
export const flagSvg = (team) => `<svg viewBox="0 0 150 100" aria-hidden="true"><path fill="${CLOTH[team]}" stroke="#eef2f4" stroke-width="5" d="M3 3H147V97H3Z"/><path transform="translate(35 10) scale(0.8)" fill-rule="evenodd" fill="${INK[team]}" d="${SIGNS[team]}"/></svg>`;

const paths = [];
// a flag on its pole, planted at (x, y); u: px a unit, 34 of them high. text: a letter beside it (a site's)
export function drawFlag(g, team, x, y, u, text = '') {
  const top = y - 34 * u, w = 30 * u, h = 20 * u;
  g.strokeStyle = '#f2f4f5';
  g.lineWidth = 2.4 * u;
  g.beginPath(), g.moveTo(x, y), g.lineTo(x, top), g.stroke();
  g.fillStyle = '#f2f4f5';
  g.beginPath(), g.arc(x, y, 5 * u, 0, 7), g.fill();
  g.fillStyle = CLOTH[team];
  g.fillRect(x, top, w, h);
  g.lineWidth = 1.5 * u;
  g.strokeRect(x, top, w, h);
  g.save();
  g.translate(x + w / 2 - 8 * u, top + 2 * u);
  g.scale(0.16 * u, 0.16 * u);
  g.fillStyle = INK[team];
  g.fill((paths[team] ||= new Path2D(SIGNS[team])), 'evenodd');
  g.restore();
  if (!text) return;
  g.font = `700 ${17 * u}px Oswald, 'Arial Narrow', Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 3.5 * u;
  g.strokeStyle = 'rgba(8, 12, 15, 0.9)';
  g.strokeText(text, x - 11 * u, top + h / 2);
  g.fillStyle = '#fff';
  g.fillText(text, x - 11 * u, top + h / 2);
}
