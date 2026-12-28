// The game's server as the desktop app runs it: it ends when the app does (its input closes), however that came about
process.stdin.resume();
const end = () => {
  setTimeout(() => process.exit(0), 5000).unref();
  if (!process.emit('SIGTERM')) process.exit(0);
};
process.stdin.on('end', end);
process.stdin.on('error', end);
await import('./server/index.js');
