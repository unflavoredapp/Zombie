// A round of each kind (shared/rounds.js), standing: a brass case and the bullet in its colour.
import { ROUNDS } from '../../shared/rounds.js';

export function roundIcon(k) {
  const r = ROUNDS[k] || ROUNDS[0];
  const c = `#${r.tip.toString(16).padStart(6, '0')}`;
  const edge = r.tip === 0x17191d ? '#8d949c' : '#15120c'; // (a black one has to be seen on black)
  return `<svg viewBox="0 0 20 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M5 19Q5 8 10 2Q15 8 15 19Z" fill="${c}" stroke="${edge}" stroke-width="1.2"/>${r.pen < 0 ? '<path d="M7.4 5.6L10 9L12.6 5.6L10 2Z" fill="#2a2d31"/>' : ''}<path d="M4.6 18H15.4L17 23V42H3V23Z" fill="#c79a45" stroke="#15120c" stroke-width="1.2"/><path d="M5.4 24V41" stroke="#f0d189" stroke-width="1.6"/><path d="M3.6 42.6H16.4M3 46H17" stroke="#8a6526" stroke-width="2.4"/></svg>`;
}
