// The world of a match's map (shared/acts.js WORLD), from the match's one seed. The server and every client call this and get the same world.
import { createArena } from './arena.js';
import { WORLD } from './acts.js';
import { createPelican } from './pelican.js';

export const worldFor = (seed, act = WORLD.ARENA) => (act === WORLD.ISLE ? createPelican(seed) : createArena(seed, act));
