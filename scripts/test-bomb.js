// Search and Destroy (shared/bomb.js, server/bombmatch.js) and its map (shared/harrow.js): every way of ending a round, one life, the sides
// changing over, the bomb handed on, and that whoever it is can walk to where it is played.
import { Game } from '../server/game.js';
import { Nav } from '../server/nav.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { KILLER } from '../shared/defs/events.js';
import { SND, PH, BOMB, BY, DOING, attackers } from '../shared/bomb.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';

let bad = 0;
const check = (name, ok, info = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`);
  if (!ok) bad++;
};
const g = new Game({ seed: +(process.argv[2] || 77), startAct: WORLD.BOMB, mode: MODE.BOMB, bots: 0, maxPlayers: 16, log: () => {} });
const session = g.onOpen({ send() {}, close() {}, end() {} });
const w = new Writer(96);
w.u8(C2S.JOIN);
w.u8(PROTOCOL_VERSION);
w.str('Ann');
g.onMessage(session, w.bytes().slice());
const ann = [...g.players.values()].find((p) => !p.bot);
const M = g.match, A = g.world.arena.bomb;
const until = (f, s = 60, each) => {
  for (let i = 0; i < s * 20; i++) {
    if (f()) return true;
    each?.();
    g.update();
  }
  return f();
};
const at = (p, x, z) => Object.assign(p.state, { x, z, y: g.world.floorAt(x, z, 20), vx: 0, vy: 0, vz: 0 });
// nobody but her does anything: the bots stand where they came in, and nothing hurts
const quiet = () => {
  for (const p of g.players.values()) if (p.bot) (p.bot.go = false), (p.bot.foe = 0);
};
const think = M.think;
const still = (on) => (M.think = on ? (p) => ((p.bot.go = false), (p.bot.foe = 0), (p.bot.sees = false)) : think);

// ---- the map
const nav = new Nav(g.world);
const walk = (x0, z0, x1, z1) => {
  const way = { x: 0, z: 0, cost: 0 };
  nav.computeField(-5, x1, z1);
  let x = x0, z = z0, d = 0;
  for (let i = 0; i < 1200; i++) {
    if (Math.hypot(x - x1, z - z1) < 1.5) return d;
    if (!nav.flowDir(-5, x, z, way, 3)) return NaN;
    x += way.x * 0.15;
    z += way.z * 0.15;
    d += 0.15;
  }
  return NaN;
};
const [atk, def] = g.world.arena.spawns.map((l) => l[3]);
A.sites.forEach((s, k) => {
  const a = walk(atk.x, atk.z, s.x, s.z), d = walk(def.x, def.z, s.x, s.z);
  check(`${s.name}: both sides can walk there, the defenders the shorter way`, d < a - 8 && a < 80, `${a.toFixed(0)} m, ${d.toFixed(0)} m`);
  check(`${s.name}: every spot the bots use is open ground`, [...A.plan[k].hold, ...A.plan[k].keep, ...A.plan[k].ways.flat()].every(([x, z]) => !nav.isBlocked(x, z)));
  for (const way of A.plan[k].ways) {
    let from = [atk.x, atk.z], ok = true;
    for (const q of way) (ok &&= walk(...from, ...q) < 70), (from = q);
    check(`${s.name}: a way in can be walked from end to end`, ok);
  }
});
check('everybody starts on the ground, eight a side', g.world.arena.spawns.every((l) => l.length === SND.SIDE && l.every((q) => Math.abs(q.y - g.world.floorAt(q.x, q.z, 20)) < 0.1 && !nav.isBlocked(q.x, q.z))));

// ---- a round
still(true);
check('sixteen in it', until(() => g.players.size === 16, 5), `${g.players.size}`);
check('it begins, and has five minutes', until(() => M.phase === PH.LIVE, 40) && g.timeLeft > 298 && g.timeLeft <= SND.TIME, g.timeLeft.toFixed(0));
const hers = () => M.atk === ann.team;
const end = (why) => until(() => M.phase === PH.END, 60, quiet) && M.last.by === why;
const next = () => until(() => M.phase === PH.LIVE, 40, quiet);
// arm it, by whoever of the attackers is to hand
const arm = (k, left) => {
  const p = hers() ? ann : [...g.players.values()].find((q) => q.alive && q.team === M.atk);
  M.bomb.is === BOMB.CARRIED && (M.bomb.by = p.id);
  at(p, A.sites[k].x, A.sites[k].z);
  g.update();
  const can = M.could(p) === DOING.ARM;
  M.hands(p, true);
  if (left) g.timeLeft = left;
  return can && until(() => M.bomb.is === BOMB.SET, SND.ARM + 1, quiet) && p;
};
const first = M.atk;
const armer = arm(0, SND.ARM + 1);
check('armed with a second on the clock, the bomb has all of its own time', !!armer && g.timeLeft > SND.FUSE - 1, g.timeLeft.toFixed(0));
check('left alone it goes off, and the attackers have the round', until(() => M.phase === PH.END, SND.FUSE + 2, quiet) && M.last.by === BY.BLAST && M.last.won === first && M.score[first] === 1);
next();
arm(1);
{
  const p = [...g.players.values()].find((q) => q.alive && q.team !== M.atk);
  at(p, M.bomb.x + 0.5, M.bomb.z + 0.5);
  g.update();
  M.hands(p, true);
  const half = until(() => false, SND.CUT / 2, quiet);
  M.hands(p, false);
  g.update();
  check('let go of half way, it is still armed', !half && M.bomb.is === BOMB.SET);
  M.hands(p, true);
  check('the wires cut, the defenders have it', end(BY.CUT) && M.last.won !== M.atk);
}
next();
g.timeLeft = 0.2;
check('nothing armed when the time is up: the defenders', end(BY.TIME) && M.last.won !== M.atk);
next();
const side = M.atk, victims = [...g.players.values()].filter((q) => q.team !== side);
g.killPlayer(victims[0], { kind: KILLER.WORLD, force: true });
until(() => false, 12, quiet);
check('out is out until the round is over', !victims[0].alive);
for (const p of victims) if (p.alive) g.killPlayer(p, { kind: KILLER.WORLD, force: true });
check('a side all down has lost it', end(BY.KILLS) && M.last.won === side);
next();
check('everybody is up again', [...g.players.values()].every((p) => p.alive));
check(`the sides change over after ${SND.SWAP} rounds`, M.round === SND.SWAP && M.atk !== first && attackers(M.round) === M.atk);
check('the attackers have the bomb, and come in at their own end', M.bomb.is === BOMB.CARRIED && g.players.get(M.bomb.by).team === M.atk && [...g.players.values()].every((p) => p.state.z > 0 === (p.team === M.atk)));
{
  const p = g.players.get(M.bomb.by);
  g.killPlayer(p, { kind: KILLER.WORLD, force: true });
  g.update();
  check('whoever has it drops it as they go down', M.bomb.is === BOMB.DOWN);
}
for (let r = 0; r < 9 && !M.over; r++) {
  if (M.phase !== PH.LIVE && !until(() => M.phase === PH.LIVE || M.over, 40, quiet)) break;
  if (M.over) break;
  for (const p of g.players.values()) if (p.alive && p.team !== first) g.killPlayer(p, { kind: KILLER.WORLD, force: true });
  until(() => M.phase !== PH.LIVE || M.over, 5, quiet);
}
until(() => M.over, 15, quiet);
check(`first to ${SND.WIN} has the match, in nine rounds at the most`, M.over && Math.max(...M.score) === SND.WIN && M.score[0] + M.score[1] <= SND.WIN * 2 - 1, `${M.score}`);

console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
