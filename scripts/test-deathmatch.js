// The maps of the matches (map 5: shared/arena.js) and the matches on them (server/deathmatch.js): the map is the same from either
// end and all of it can be walked to; the bots fill both teams, find each other and fight; and a match is won, and played again.
import { createArena } from '../shared/arena.js';
import { Game } from '../server/game.js';
import { Nav } from '../server/nav.js';
import { TDM, MODE, MAPS, mapOf } from '../shared/deathmatch.js';
import { GUNS, CAMOS, PVP_XP, multiXp, pvpInfo, dashesOf, playedXp } from '../shared/pvp.js';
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
for (const seed of [5, 4]) {
  const w = createArena(seed);
  console.log(`---- ${w.arena.name}`);
  check('the same twice', JSON.stringify(worldPrint(w)) === JSON.stringify(worldPrint(createArena(seed))));
  const solid = (x, z) => w.staticGrid.query(x, z, 0.01, []).some((c) => c.y1 > w.arena.level + 0.6 && c.y0 < w.arena.level + 1.5 && footprintContains(c, x, z, 0));
  let odd = 0;
  for (let x = 0.5 - w.arena.hx; x <= w.arena.hx - 0.5; x += 0.25) for (let z = -18.5; z <= 18.5; z += 0.25) if (solid(x, z) !== solid(-x, -z)) odd++;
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
check('she has her class\'s gun, two grenades and no way to build', ann.state.weapons[0] === GUNS[0].gun && ann.inv[0].item === ITEM.GRENADE && !ann.state.weapons[4]);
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
let up = false; // (a medic of theirs may have them up sooner, and they may be down again by now)
run(TDM.RESPAWN + 3.2, () => (up ||= foe.alive && !foe.zombie && foe.hp > 0));
check('...and back in three seconds, or a little more where a medic is on the way', up);
const cls = new Writer(20);
cls.u8(C2S.ACTION);
cls.u8(ACT.CLASS);
cls.u8(3); // the shotgun, and what her level does not open yet
cls.u8(2);
cls.u8(6);
cls.u8(0);
cls.u8(0);
cls.u8(0);
cls.u8(0); // (the picture, and its border)
cls.u8(0);
for (let k = 0; k < 6; k++) cls.u8(0); // (the sidearm's camo and rounds, what is on either, the light)
g.onMessage(ann.session, cls.bytes().slice());
ann.tdm.guard = 0;
g.damagePlayer(ann, 500, { kind: KILLER.PLAYER, id: foe.id, weapon: ITEM.AK47, x: 0, z: 0 });
run(TDM.RESPAWN + 0.2);
check('she comes back as the class she picked', ann.state.weapons[0] === GUNS[3].gun);
check('...without what her level has not opened', ann.kit.side === 0 && ann.kit.camo === 0);
check('her kill earned PvP XP and nothing of the campaign\'s', ann.pvp === PVP_XP.KILL && !ann.xpRun.some((n) => n), ann.pvp);
ann.pvp = 1e5;
for (const k of ['gun5', 'side2', 'camo6']) ann.own.add(k); // (bought: shared/pvp.js SHOP)
g.match.pick(ann, { gun: 5, side: 2, camo: 6 });
ann.tdm.guard = 0;
g.damagePlayer(ann, 500, { kind: KILLER.PLAYER, id: foe.id, weapon: ITEM.AK47, x: 0, z: 0 });
run(TDM.RESPAWN + 0.2);
check('who has bought them carries the rifle, the big pistol and gold', ann.state.weapons[0] === ITEM.HUNTING_RIFLE && ann.state.weapons[1] === ITEM.DEAGLE && ann.paint[0] === CAMOS[6].item, pvpInfo(ann.pvp).level);
check('nobody brings the campaign\'s perks', [...g.players.values()].every((p) => !p.state.perks));
ann.pvp = 0;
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
run(2);
run(g.match.over + 1); // (its replays first: server/replay.js)
check('...the next is on the other map, everybody standing in it', mapOf(g.seed) === 1 && g.world.arena.name === MAPS[1] && [...g.players.values()].every((p) => p.alive && Math.abs(p.state.x) < g.world.arena.hx && Math.abs(p.state.z) < g.world.arena.hz) && told.some((b) => b[0] === S2C.WORLD_RESET));
check('...and another begins, from nothing', g.match.over === 0 && g.match.won === -1 && g.match.score[0] + g.match.score[1] < 5 && g.timeLeft > TDM.TIME - 5);
const bob = enter('Bob');
run(3);
check('a second person goes on the other team, in a bot\'s place', bob.team !== ann.team && team(0).length === 6 && team(1).length === 6, `${team(0).length} v ${team(1).length}`);
run(60);
check('the bots fight there too', g.match.score[0] >= 4 && g.match.score[1] >= 4, g.match.score.join('-'));
console.log(`tick ${g.stats.tickMs.toFixed(2)} ms`);
// ---- leaving and coming back in: a loadout is not a kit to keep (it once took the whole match down)
{
  const m = new Game({ seed: 9, startAct: WORLD.ARENA, bots: 0, log: () => {} });
  const join = (name) => {
    const session = m.onOpen({ send() {}, close() {}, end() {} });
    const w = new Writer(96);
    w.u8(C2S.JOIN);
    w.u8(PROTOCOL_VERSION);
    w.str(name);
    m.onMessage(session, w.bytes().slice());
    return [...m.players.values()].find((p) => p.name === name);
  };
  const steps = (n) => {
    for (let i = 0; i < n; i++) m.update();
  };
  join('Stays');
  const dee = join('Dee');
  steps(60);
  m.removePlayer(dee);
  steps(5);
  let threw = '';
  let back = null;
  try {
    back = join('Dee');
    steps(60);
  } catch (e) {
    threw = e.message;
  }
  check('somebody who leaves a match can come back into it', !threw && !!back && back.alive && back.state.weapons[0] > 0, threw);
}
// ---- ranks: six dashes to each, and the next after the sixth
{
  check('kills in a row pay more, up to a point', multiXp(1) === 0 && multiXp(2) === 100 && multiXp(4) === 200 && multiXp(20) === multiXp(6));
  const need = pvpInfo(0).need;
  check('six dashes under a rank, then the next rank with none', dashesOf(0) === 0 && dashesOf(need / 2) === 3 && dashesOf(need - 1) === 5 && dashesOf(need) === 0 && pvpInfo(need).level === 2);
}
// ---- free-for-all
{
  const f = new Game({ seed: 4, startAct: WORLD.ARENA, mode: MODE.FFA, bots: 0, maxPlayers: TDM.FFA_MAX, log: () => {} });
  const session = f.onOpen({ send() {}, close() {}, end() {} });
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str('Cy');
  f.onMessage(session, w.bytes().slice());
  const go = (n) => {
    for (let i = 0; i < n * 20; i++) f.update();
  };
  go(2);
  const cy = [...f.players.values()].find((p) => p.name === 'Cy');
  const rest = [...f.players.values()].filter((p) => p !== cy);
  check('free-for-all: eight in it, and everybody is against everybody', rest.length === TDM.FFA_SIDE - 1 && rest.every((p) => f.match.enemies(cy, p) && f.match.enemies(p, rest.find((q) => q !== p))), rest.length + 1);
  go(60);
  const kills = rest.map((p) => p.kills);
  check('...the bots with each other as well', kills.reduce((a, b) => a + b, 0) >= 6, kills.join());
  cy.kills = TDM.FFA_KILLS - 1;
  const had = cy.pvp;
  const v = rest.find((p) => p.alive);
  v.tdm.guard = 0;
  f.damagePlayer(v, 500, { kind: KILLER.PLAYER, id: cy.id, weapon: ITEM.AK47, x: 0, z: 0 });
  check('...and whoever is first to the count wins it, and is paid', f.match.over > 0 && f.match.won === cy.id && cy.pvp === had + PVP_XP.KILL + PVP_XP.MATCH + PVP_XP.WIN + playedXp({ place: [...f.players.values()].filter((p) => p.tdm.pts > cy.tdm.pts).length, kills: TDM.FFA_KILLS, deaths: cy.tdm.deaths, assists: cy.tdm.assists }), cy.pvp - had);
  go(2);
  go(f.match.over + 2);
  check('...then the next one starts, with nobody ahead', !f.match.over && cy.kills === 0 && mapOf(f.seed) === 0);
}
{
  // hurt by one, finished by another: an assist for the first, unless it was too long ago
  const f = new Game({ seed: 4, startAct: WORLD.ARENA, bots: 0, log: () => {} });
  const add = (name) => {
    const session = f.onOpen({ send() {}, close() {}, end() {} });
    const w = new Writer(96);
    w.u8(C2S.JOIN);
    w.u8(PROTOCOL_VERSION);
    w.str(name);
    f.onMessage(session, w.bytes().slice());
    return [...f.players.values()].find((p) => p.name === name);
  };
  const a = add('Ada');
  for (let i = 0; i < 120; i++) f.update();
  f.bots.still = true;
  for (let i = 0; i < 260; i++) f.update();
  const mate = [...f.players.values()].find((p) => p.bot && p.team === a.team && p.alive);
  const foe = () => [...f.players.values()].find((p) => p.bot && p.team !== a.team && p.alive);
  const hit = (q, by, n) => {
    q.tdm.guard = 0;
    f.damagePlayer(q, n, { kind: KILLER.PLAYER, id: by.id, weapon: ITEM.AK47, x: 0, z: 0 });
  };
  const q = foe(), had = a.pvp;
  hit(q, a, 40);
  hit(q, mate, 900);
  check('hurt by her, finished by a teammate: an assist, and paid', a.tdm.assists === 1 && a.pvp === had + PVP_XP.ASSIST && !a.kills, a.pvp - had);
  const r = foe();
  hit(r, a, 40);
  for (let i = 0; i < 9 * 20; i++) f.update();
  hit(r, mate, 900);
  check('...but not for a scratch nine seconds old', a.tdm.assists === 1);
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
