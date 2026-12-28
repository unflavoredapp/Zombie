// Commander (shared/command.js, server/commandmatch.js): the squads are of six and stay so, they go where they are sent and nowhere else, what a
// person has sent is not sent elsewhere by the server, the shells keep their time, and whoever commands is nobody on the field.
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { CMD, DO } from '../shared/command.js';
import { C2S, S2C, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';

const said = [];
const g = new Game({ seed: 7, startAct: WORLD.VALLEY, mode: MODE.COMMAND, bots: 0, maxPlayers: 2, log: () => {} });
const s = g.onOpen({ send: (b) => void said.push(new Uint8Array(b)[0]), close() {}, end() {} });
const w = new Writer(96);
w.u8(C2S.JOIN);
w.u8(PROTOCOL_VERSION);
w.str('Ann');
g.onMessage(s, w.bytes().slice());
const M = g.match, run = (secs) => { for (let i = 0; i < secs * 20; i++) g.update(); };
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
run(4);
const me = [...g.players.values()].find((p) => !p.bot), t = me.team;
assert.equal(M.mode, MODE.COMMAND);
assert.equal(me.alive, false, 'whoever commands is not on the field');
assert.ok(said.includes(S2C.COMMAND), 'and is told how it stands');
for (const side of [0, 1]) for (let k = 0; k < CMD.SQUADS; k++) assert.equal(M.men(side, k).length, CMD.MEN, 'squads of six');

// to open ground, and there they stay
const base = g.world.front.bases[t].spawns[3], goal = { x: base.x + 60, z: base.z + 50 };
M.command(me, DO.GO, 1, goal.x, goal.z);
const o = M.squads[t][0];
assert.equal(o.k, -1);
assert.equal(o.auto, false);
run(60);
const walk = M.men(t, 0).filter((p) => p.alive && !p.state.drive && !p.state.pass), there = walk.filter((p) => near(p.state, o) < 25).length;
assert.ok(there >= Math.min(4, walk.length), `sent to open ground: ${there} of ${walk.length} are there`);
assert.deepEqual([M.squads[t][0].x, M.squads[t][0].z], [o.x, o.z], 'nobody but the commander sends them');
assert.ok(M.squads[t][1].auto && M.squads[t][1].k >= 0, 'a squad without orders finds its own work');

// to a flag: every man of it wants that one
const f = g.world.front.flags[0];
M.command(me, DO.CHARGE, 2, f.x + 5, f.z);
assert.equal(M.squads[t][1].k, 0, 'near a flag is the flag');
run(8);
for (const p of M.men(t, 1)) if (p.alive) assert.equal(p.bot.flag, 0);

// the shells, once, and not again till they are ready
const n = () => M.shells.length;
M.command(me, DO.SHELLS, 0, 0, 0);
assert.equal(n(), CMD.SHELLS.n);
M.command(me, DO.SHELLS, 0, 0, 0);
assert.equal(n(), CMD.SHELLS.n, 'no second salvo');

// left to themselves again
M.command(me, DO.AUTO, 15, 0, 0);
run(1);
assert.ok(M.squads[t].every((q) => q.auto && q.k >= 0));
// what comes over the wire is not trusted
M.command(me, 77, 15, 1e9, NaN);
M.command(me, DO.GO, 255, 1e9, -1e9);
run(5);
assert.equal(me.alive, false);
console.log('commander: all good');
process.exit(0);
