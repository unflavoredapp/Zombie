// What a gun does, in the numbers the shop and the inventory show (armory.js). They are the game's own: the cone and the climb come out of the functions
// that aim a shot (shared/playersim.js), so what is said to be better here is better in a match.
import { WEAPONS, FIT } from '../../shared/defs.js';
import { shotSpread, shotClimb } from '../../shared/playersim.js';
import { packParts, partsFx, magOf } from '../../shared/attach.js';
import { ROUNDS } from '../../shared/rounds.js';

const score = (x, worst) => Math.max(1, Math.min(99, Math.round(100 * (1 - Math.sqrt(x / worst)))));
const n1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
const whole = (v) => String(Math.round(v)), part = (v) => v / 100;
// name, what it reads as, how full its bar is (0..1), and whether less of it is better
export const ROWS = [
  ['Damage', whole, (v) => Math.sqrt(v / 200)],
  ['Fire rate', whole, (v) => v / 850],
  ['Accuracy', whole, part],
  ['Handling', whole, part], // (from the hip and on the move)
  ['Recoil control', whole, part],
  ['Reload', (v) => `${n1(v)} s`, (v) => 1 - v / 5, true],
  ['Magazine', whole, (v) => v / 40],
];
// o: an entry of GUNS or SIDEARMS; at: what is on it (net/pvpkit.js setOf). One number a row
export function gunNumbers(o, at) {
  const w = WEAPONS[o.gun], bits = packParts(at), fx = partsFx(bits), rd = ROUNDS[at.round || 0];
  const s = { slot: w.slot, parts: bits << (w.slot * 8), fit: at.optic ? FIT.DOT << (w.slot * 2) : 0, crouch: 0, vx: 0, vz: 0, onGround: true, recoil: 0 };
  const mag = magOf(w, bits), rate = w.pellets > 1 && !w.auto ? Math.max(w.rate, 0.2) : w.rate;
  return [
    w.damage * w.pellets * rd.dmg * fx.dmg,
    60 / rate,
    score(shotSpread(s, w, true), 0.04),
    (score(shotSpread(s, w, false), 0.13) + score(shotSpread({ ...s, vx: 4 }, w, false), 0.16)) / 2,
    score(shotClimb({ ...s, recoil: 8 }, w, true), 0.12),
    w.reload * fx.reload * (w.reloadEach ? mag : 1),
    mag,
  ];
}
