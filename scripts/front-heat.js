// How much of a Conquest match is a fight: bots alone, for some minutes of play. Prints, sampled each second, how often some flag has
// at least three of each side within 40 m of it on its floor, how many are round the busiest one, the kills a minute and the score.
// usage: node scripts/front-heat.js [seconds] [seed]
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
const secs = +process.argv[2] || 240;
const g = new Game({ seed: +process.argv[3] || 4242, startAct: WORLD.FRONT, mode: MODE.CONQUEST, bots: 0, maxPlayers: 48, log: () => {} });
// (somebody has to be there for the bots to come: they stand at their base)
const who = g.onOpen({ send() {}, close() {}, end() {} });
const w = new Writer(96);
w.u8(C2S.JOIN);
w.u8(PROTOCOL_VERSION);
w.str('Ann');
g.onMessage(who, w.bytes().slice());
g.update();
let fights = 0, busy = 0, n = 0, dead = 0;
const falls = []; // [when, at which flag]
const was = new Map(), at = [0, 0, 0, 0, 0];
const { flags } = g.world.front;
for (let t = 0; t < secs * 20; t++) {
  g.update();
  for (const p of g.players.values()) {
    if (was.get(p.id) && !p.alive) {
      dead++;
      const k = flags.findIndex((f) => Math.hypot(p.state.x - f.x, p.state.z - f.z) < 30 && Math.abs(p.state.y - f.y) < 3);
      if (k >= 0) falls.push([t / 20, k]);
    }
    was.set(p.id, p.alive);
  }
  if (t % 20 || t < 500) continue;
  n++;
  const c = flags.map((f) => {
    const q = [0, 0];
    for (const p of g.players.values()) if (p.alive && Math.hypot(p.state.x - f.x, p.state.z - f.z) < 40 && Math.abs(p.state.y - f.y) < 3) q[p.team]++;
    return q;
  });
  const k = c.findIndex(([a, b]) => Math.min(a, b) >= 3);
  if (k >= 0) fights++, at[k]++;
  busy += Math.max(...c.map(([a, b]) => a + b));
}
// the hottest twenty seconds
let hot = [0, 0, 0];
for (const [t0, k] of falls) {
  const m = falls.filter(([t, q]) => q === k && t >= t0 && t < t0 + 20).length;
  if (m > hot[0]) hot = [m, Math.round(t0), k];
}
console.log(`${falls.length} of ${dead} fell by a flag; the hottest 20 s: ${hot[0]} at flag ${hot[2]}, from ${hot[1]} s`);
console.log(`a fight at a flag ${((fights / n) * 100).toFixed(0)}% of the time (by flag ${at.join(' ')}), ${(busy / n).toFixed(1)} round the busiest, ${((dead / secs) * 60).toFixed(0)} deaths a minute, players ${g.players.size}, tickets ${g.match?.score?.map(Math.round)}`);
process.exit(0);
