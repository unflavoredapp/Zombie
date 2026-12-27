// The world of a map (shared/acts.js): the yards of the small matches (arena.js), or Conquest's terminal (front.js), each from the match's one
// seed. The server and every client call this and get the same world.
import { createArena } from './arena.js';
import { createFront } from './front.js';
import { WORLD } from './acts.js';

export const worldFor = (seed, act = WORLD.ARENA) => (act === WORLD.FRONT ? createFront(seed) : createArena(seed));
