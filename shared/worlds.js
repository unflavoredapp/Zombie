// The world of an act (shared/acts.js): the island for act 1, the mainland for act 2, the airport for map 3, each from the run's one seed.
// The server and every client call this and get the same world, as they always have from createWorld.
import { createWorld } from './world.js';
import { createMainland } from './mainland.js';
import { createAirport } from './airport.js';
import { createCave } from './cave.js';
import { createArena } from './arena.js';
import { createFront } from './front.js';
import { WORLD } from './acts.js';

export const worldFor = (seed, act = WORLD.ISLAND) => (act === WORLD.FRONT ? createFront(seed) : act === WORLD.ARENA ? createArena(seed) : act === WORLD.CAVE ? createCave(seed) : act === WORLD.AIRPORT ? createAirport(seed) : act === WORLD.MAINLAND ? createMainland(seed) : createWorld(seed));
