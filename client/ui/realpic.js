// What one carries, as it looks: never a white shape. Of everything there is a plain picture (art/guns, made from the models by scripts/bake-guns.mjs);
// a gun with something on it, or in paint, is drawn from its own model as it is wanted (gunstage.js), and the plain one stands in till it is there.
import { FIT, ITEM } from '../../shared/defs.js';
import { CAMOS } from '../../shared/pvp.js';
import { packParts, unpackParts } from '../../shared/attach.js';
import { itemIcon } from './icons.js';

const FILES = import.meta.glob('./art/guns/*.webp', { eager: true, query: '?url', import: 'default' });
const plain = (item) => FILES[`./art/guns/${item}.webp`];
const img = (url) => `<img class="real" src="${url}" alt="" draggable="false">`;
/** The plain picture of a thing, as markup (what has none keeps its sign: a fist). */
export const realIcon = (item) => (plain(item) ? img(plain(item)) : itemIcon(item));

// How a gun looks: { fit, skin, round }. s: how it is set up (net/pvpkit.js setOf); (a silencer: fittings.js CAN)
const fitOf = (p, bits) => (p.optic ? FIT.DOT : 0) | (p.muzzle === 1 ? 4 : 0) | (bits << 8);
export const lookOf = (s) => ({ fit: fitOf(s, packParts(s)), skin: CAMOS[s.camo || 0].item || 0, round: s.round || 0 });
/** ...one that lies about, or is on a body (shared/lockdown.js readGun). */
export const lying = ({ parts = 0, camo = 0 }) => ({ fit: fitOf(unpackParts(parts), parts), skin: CAMOS[camo]?.item || 0, round: 0 });

const had = new Map(); // key -> address, of those that have been drawn
const queue = [];
let busy = false;
const keyOf = (item, look) => `${item}|${look.fit | 0}|${look.skin | 0}|${look.round | 0}`;
// (one at a time, when there is a moment for it: a match goes on meanwhile)
function work() {
  if (busy || !queue.length) return;
  busy = true;
  const next = () => {
    const job = queue.shift();
    import('./gunstage.js').then((m) => m.gunSoon(job.item, job.look.fit | 0, job.look.skin | 0, job.look.round | 0)).then((url) => {
      if (url) had.set(job.key, url);
      for (const fn of job.then) fn(url);
    }).catch((err) => console.warn('no picture of it', err)).finally(() => {
      busy = false;
      work();
    });
  };
  if (window.requestIdleCallback) requestIdleCallback(next, { timeout: 350 });
  else setTimeout(next, 30);
}
/** Has the picture of this gun made (look: { fit, skin, round }, game/doubles.js gunOf), and calls back with its address. */
export function drawn(item, look, fn = () => {}) {
  const key = keyOf(item, look), url = had.get(key);
  if (url) return fn(url);
  let job = queue.find((j) => j.key === key);
  if (!job) queue.push((job = { key, item, look: { ...look }, then: [] }));
  job.then.push(fn);
  work();
}
/** A gun, with all that is on it, into an element; the plain one until that is drawn. look: null for a plain one, or what is no gun. */
export function realGun(into, item, look = null) {
  const key = look && plain(item) ? keyOf(item, look) : `${item}`;
  if (into.realKey === key) return;
  into.realKey = key;
  const url = look && had.get(key);
  into.innerHTML = item ? (url ? img(url) : realIcon(item)) : '';
  if (!look || url || !plain(item) || !(look.fit || look.skin || look.round)) return;
  drawn(item, look, (u) => {
    if (u && into.realKey === key) into.innerHTML = img(u);
  });
}
/** Gets what draws them ready while a match is being loaded: a gun in paint, once. */
export const warmPics = () => drawn(ITEM.M4A1, { fit: FIT.DOT, skin: CAMOS[2].item });
