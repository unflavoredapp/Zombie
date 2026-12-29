// Everybody began again (server/db/migrations/034): what this browser kept of what was unlocked goes too, once. Imported before anything reads it (main.js).
const KEY = 'stn.again', NOW = '34';
try {
  if (localStorage.getItem(KEY) !== NOW) {
    for (const k of ['stn.allopen', 'stn.pvpkit', 'stn.achievements']) localStorage.removeItem(k);
    localStorage.setItem(KEY, NOW);
  }
} catch {
  // (no storage: nothing was kept)
}
