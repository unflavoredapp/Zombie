// Breaker's Yard (map 5: shared/arena.js) and the team deathmatch on it (server/deathmatch.js): the map is the same from either
// end and all of it can be walked to; the bots fill both teams, find each other and fight; and a match is won, and played again.
import { createArena } from '../shared/arena.js';
import { Game } from '../server/game.js';
import { Nav } from '../server/nav.js';
import { TDM, CLASSES } from '../shared/deathmatch.js';
import { WORLD } from '../shared/acts.js';
import { ITEM, KILLER } from '../shared/defs.js';
import { ACT, C2S, PROTOCOL_VERSION, S2C, Writer } from '../shared/protocol.js';
import { worldPrint } from '../server/handoff.js';
import { footprintContains } from '../shared/collision.js';

let bad = 0;
const check = (name, ok, info = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`);
  if (!ok) bad++;
};
// ---- the map
{
  const w = createArena(5);
  check('the same yard twice', JSON.stringify(worldPrint(w)) === JSON.stringify(worldPrint(createArena(5))));
  const solid = (x, z) => w.staticGrid.query(x, z, 0.01, []).some((c) => c.y1 > w.arena.level + 0.6 && c.y0 < w.arena.level + 1.5 && footprintContains(c, x, z, 0));
  let odd = 0;
  for (let x = -26.5; x <= 26.5; x += 0.25) for (let z = -18.5; z <= 18.5; z += 0.25) if (solid(x, z) !== solid(-x, -z)) odd++;
  check('neither end is the better one: it is the same turned about', odd < 12, `${odd} spots differ`);
  const nav = new Nav(w);
  const S = nav.size;
  const cell = (x, z) => Math.floor(z + w.half) * S + Math.floor(x + w.half);
  const seen = new Uint8Array(S * S);
  const q = [cell(w.arena.spawns[0][3].x, w.arena.spawns[0][3].z)];
  seen[q[0]] = 1;
  while (q.length) {
    const c = q.pop();
    for (const m of [c - 1, c + 1, c - S, c + S]) if (!seen[m] && !nav.blocked[m]) seen[m] = 1, q.push(m);
  }
  const lost = [...w.arena.spawns.flat(), ...w.arena.posts].filter((p) => !seen[cell(p.x, p.z)]);
  check('every way in and every post can be walked to from the others', !lost.length, JSON.stringify(lost));
  let out = 0;
  for (let k = 0; k < S * S; k++) if (seen[k]) {
    const x = (k % S) - w.half + 0.5;
    const z = Math.floor(k / S) - w.half + 0.5;
    if (Math.abs(x) > w.arena.hx + 1 || Math.abs(z) > w.arena.hz + 1) out++;
  }
  check('...and there is no way out of it', out === 0, `${out} cells`);
}
// ---- a match
const told = [];
const g = new Game({ seed: 5, startAct: WORLD.ARENA, bots: 0, maxPlayers: 12, log: () => {}, packs: () => check('no pack is touched', false) });
const enter = (name) => {
  const session = g.onOpen({ send: (b) => told.push(b.slice()), close() {}, end() {} });
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str(name);
  g.onMessage(session, w.bytes().slice());
  return [...g.players.values()].find((p) => p.name === name);
};
const run = (s, each) => {
  for (let i = 0; i < s * 20; i++) {
    g.update();
    each?.();
  }
};
const ann = enter('Ann');
run(2);
const team = (t) => [...g.players.values()].filter((p) => p.team === t);
check('it is the yard, and bots make up both teams to six', g.world.kind === WORLD.ARENA && team(0).length === 6 && team(1).length === 6, `${team(0).length} v ${team(1).length}`);
check('nothing of the campaign is there', !g.zombies.length && !g.items.length && !g.caches.length);
check('she has her class\'s gun, two grenades and no way to build', ann.state.weapons[0] === CLASSES[0].gun && ann.inv[0].item === ITEM.GRENADE && !ann.state.weapons[4]);
check('she is told the teams', told.some((b) => b[0] === S2C.MATCH));
const foe = team(1 - ann.team)[0];
const mate = team(ann.team).find((p) => p !== ann);
run(2);
const hits = [];
g.combat.forTargets(ann, (e) => hits.push(e));
check('a shot of hers can hurt the other team and nobody else', hits.length > 0 && hits.every((e) => e.team !== ann.team) && !hits.includes(mate));
const s0 = g.match.score[ann.team];
foe.tdm.guard = 0;
g.damagePlayer(foe, 500, { kind: KILLER.PLAYER, id: ann.id, weapon: ITEM.AK47, x: 0, z: 0 });
check('a kill is a point: they are dead, not down, and drop nothing', !foe.alive && !foe.downed && g.match.score[ann.team] === s0 + 1 && !g.items.length && ann.kills === 1);
run(TDM.RESPAWN + 0.2);
check('...and back in three seconds, a survivor, covered for a moment', foe.alive && !foe.zombie && foe.hp > 0);
const cls = new Writer(8);
cls.u8(C2S.ACTION);
cls.u8(ACT.CLASS);
cls.u8(3);
g.onMessage(ann.session, cls.bytes().slice());
ann.tdm.guard = 0;
g.damagePlayer(ann, 500, { kind: KILLER.PLAYER, id: foe.id, weapon: ITEM.AK47, x: 0, z: 0 });
run(TDM.RESPAWN + 0.2);
check('she comes back as the class she picked', ann.state.weapons[0] === CLASSES[3].gun);
// the bots by themselves
g.match.begin();
let stuck = 0;
const at = new Map();
let outside = 0;
run(60, () => {
  for (const p of g.players.values()) if (Math.abs(p.state.x) > g.world.arena.hx || Math.abs(p.state.z) > g.world.arena.hz) outside++;
  if (g.tick % 200 === 0) for (const p of g.players.values()) if (p.bot && p.alive) {
    const o = at.get(p.id);
    if (o && Math.hypot(o[0] - p.state.x, o[1] - p.state.z) < 0.5) stuck++;
    at.set(p.id, [p.state.x, p.state.z]);
  }
});
const [a, b] = g.match.score;
check('...and none of it earns XP', [...g.players.values()].every((p) => !p.xpRun.some((n) => n)));
check('no zombie, cat or deer has walked in on them', !g.zombies.length, g.zombies.length);
check('left to it, both teams of bots find each other and score', a >= 4 && b >= 4, `${a}-${b} in a minute`);
check('...without standing about, or leaving the yard', stuck <= 6 && !outside, `${stuck} times stuck, ${outside} outside`);
g.match.score = [TDM.KILLS - 1, 3];
const won = team(0)[0];
const lost = team(1).find((p) => p.alive);
lost.tdm.guard = 0;
g.damagePlayer(lost, 500, { kind: KILLER.PLAYER, id: won.id, weapon: ITEM.AK47, x: 0, z: 0 });
check('the last kill ends the match', g.match.over > 0 && g.match.won === 0);
run(TDM.BREAK + 1);
check('...and another begins, from nothing', g.match.over === 0 && g.match.won === -1 && g.match.score[0] + g.match.score[1] < 5 && g.timeLeft > TDM.TIME - 5);
const bob = enter('Bob');
run(3);
check('a second person goes on the other team, in a bot\'s place', bob.team !== ann.team && team(0).length === 6 && team(1).length === 6, `${team(0).length} v ${team(1).length}`);
console.log(`tick ${g.stats.tickMs.toFixed(2)} ms`);
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
