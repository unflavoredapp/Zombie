// The hot zone of a team deathmatch (shared/hotzone.js: a kill from inside it counts for two, and it moves), and what a side two rounds behind
// gets in Search and Destroy (server/bombmatch.js look: once a round, where the others are, for them alone).
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE, TDM } from '../shared/deathmatch.js';
import { SND, PH, NONE } from '../shared/bomb.js';
import { HOT, hotZone } from '../shared/hotzone.js';
import { ITEM, KILLER } from '../shared/defs.js';
import { C2S, S2C, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
let bad = 0;
const check = (name, ok, info = '') => (console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`), ok || bad++);
const play = (mode, seed) => {
  const g = new Game({ seed, startAct: mode === MODE.BOMB ? WORLD.BOMB : WORLD.ARENA, mode, bots: 0, maxPlayers: 16, log: () => {} }), told = [];
  const s = g.onOpen({ send: (b) => told.push(b.slice()), close() {}, end() {} }), w = new Writer(96);
  w.u8(C2S.JOIN), w.u8(PROTOCOL_VERSION), w.str('Ann');
  g.onMessage(s, w.bytes().slice());
  return { g, told, run: (t) => { for (let i = 0; i < t * 20; i++) g.update(); }, ann: [...g.players.values()].find((p) => !p.bot) };
};
{
  const { g, run, ann } = play(MODE.TDM, 76), M = g.match;
  run(2);
  check('none in the first seconds', !M.hot);
  for (const seed of [76, 77, 78, 9001]) {
    const z = [];
    for (let t = HOT.FIRST; t < TDM.TIME; t += HOT.STAY) z.push(hotZone(g.world, seed, TDM.TIME - t - 1));
    check(`seed ${seed}: never the same place twice running, and all of them come round`, z.every((q, k) => q && (!k || q.name !== z[k - 1].name)) && new Set(z.map((q) => q.name)).size === g.world.arena.hot.length);
  }
  for (const [x, z, name] of g.world.arena.hot) {
    let free = 0;
    for (let a = 0; a < 60; a++) { const r = HOT.R * Math.sqrt(a / 60), t = a * 2.4; if (!g.nav.isBlocked(x + Math.cos(t) * r, z + Math.sin(t) * r)) free++; }
    const far = [0, 1].map((k) => Math.min(...g.world.arena.spawns[k].map((s) => Math.hypot(s.x - x, s.z - z))));
    check(`${name}: room to stand in it, and nobody comes back into the match inside it`, free > 24 && Math.min(...far) > HOT.R + 6, `${free}/60, ${far.map((v) => v.toFixed(0))} m from the ends`);
  }
  g.timeLeft = TDM.TIME - HOT.FIRST - 5;
  const h = M.hot, foe = [...g.players.values()].find((p) => p.team !== ann.team && p.alive);
  const kill = (at) => {
    if (!foe.alive) g.spawnHuman(foe);
    foe.tdm.guard = 0;
    Object.assign(ann.state, at);
    const was = M.score[ann.team];
    g.killPlayer(foe, { kind: KILLER.PLAYER, id: ann.id, weapon: ITEM.RIFLE });
    return M.score[ann.team] - was;
  };
  check('a kill from inside it counts for two', kill({ x: h.x + 2, z: h.z }) === 2);
  check('...from outside it for one', kill({ x: h.x + HOT.R + 3, z: h.z }) === 1);
  M.score[ann.team] = TDM.KILLS - 1;
  kill({ x: h.x, z: h.z });
  check('the last one is not counted past the end', M.score[ann.team] === TDM.KILLS && M.over > 0 && !M.hot);
}
{
  const { g, told, run, ann } = play(MODE.BOMB, 76), M = g.match;
  const last = () => told.filter((b) => b[0] === S2C.BOMB).pop();
  // (a telling's tail: who is behind, how many they see, x and z of each, whether they have looked)
  const tail = (b) => ({ behind: b[23], n: b[24] });
  run(3);
  check('nobody is behind at the start', M.behind === NONE && tail(last()).behind === NONE);
  for (const us of [true, false]) {
    M.score = us ? (ann.team ? [2, 0] : [0, 2]) : ann.team ? [0, 2] : [2, 0];
    M.round = 2;
    M.start();
    for (const p of g.players.values()) p.maxHp = p.hp = 1e6; // (nobody falls before it)
    const who = us ? 'ours' : 'theirs';
    check(`two rounds down, ${who}: said before the round`, M.behind === (us ? ann.team : 1 - ann.team) && tail(last()).behind === M.behind);
    told.length = 0;
    run(SND.PREP + SND.LOOK - 1);
    check(`...${who}: nothing seen before it is time`, M.phase === PH.LIVE && !M.seen);
    run(1.5);
    const t = tail(last());
    check(us ? '...then where each of the others is, to us' : '...and when it is their look, we are told nobody\'s place', !!M.seen && t.n === (us ? M.up(1 - ann.team) : 0), `${t.n}`);
    run(SND.SEEN + 1);
    M.shout();
    check(`...${who}: and no more of it that round`, tail(last()).n === 0);
  }
  M.score = [2, 1];
  M.start();
  check('one round behind is no help', M.behind === NONE && !M.seen);
}
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
