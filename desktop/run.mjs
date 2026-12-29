// The game's server as the desktop app runs it: it ends when the app does (its input closes), however that came about
import { availableParallelism, totalmem } from 'node:os';
import { fileURLToPath } from 'node:url';
process.stdin.resume();
const end = () => {
  setTimeout(() => process.exit(0), 5000).unref();
  if (!process.emit('SIGTERM')) process.exit(0);
};
process.stdin.on('end', end);
process.stdin.on('error', end);
// the matches that are always on, as many as this PC has room for beside the game itself (server/rooms.js keepStanding)
const cores = availableParallelism(), gb = totalmem() / 2 ** 30;
process.env.STANDING_GAMES ??= cores >= 6 && gb > 7 ? '5' : cores >= 4 && gb > 5 ? '4' : '3';
process.env.SETUP_FILE ??= fileURLToPath(new URL('../data/setup.json', import.meta.url));
await import('./server/index.js');
