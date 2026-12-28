// The world of a map (shared/acts.js): the yards of the small matches (arena.js), or Conquest's terminal (front.js), each from the match's one
// seed. The server and every client call this and get the same world.
import { createArena } from './arena.js';
import { createFront } from './front.js';
import { createValley } from './valley.js'; // (the big one, still being tried out)
import { createCity } from './patrol/city.js';
import { WORLD } from './acts.js';

export const worldFor = (seed, act = WORLD.ARENA) => (act === WORLD.PATROL ? createCity(seed) : act === WORLD.VALLEY ? createValley(seed) : act === WORLD.FRONT ? createFront(seed) : createArena(seed, act));
