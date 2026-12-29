// The end of a match (server/replay.js, shared/replaywire.js): everybody is sent the same two replays - the kill that ended it, then the best
// play of whoever did most - each with the star in it all the way through, the shots that made it, and time enough on the clock to watch them.
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { ITEM, KILLER } from '../shared/defs.js';
import { AT, HOLD_MAX } from '../shared/comeback.js';
import { C2S, S2C, ACT, PROTOCOL_VERSION, Writer, Reader } from '../shared/protocol.js';
import { readReplay, CLIP, REV, HOW, CARD_S } from '../shared/replaywire.js';
import { PVP_XP, multiXp } from '../shared/pvp.js';

let bad = 0;
const check = (name, ok, detail = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` ${detail}`}`);
};
const got = { Ann: [], Bob: [] };
const g = new Game({ seed: 4, startAct: WORLD.ARENA, bots: 0, log: () => {} });
const sessions = {};
const join = (name) => {
  const session = (sessions[name] = g.onOpen({ send: (b) => b[0] === S2C.REPLAY && got[name].push(b.slice()), close() {}, end() {} }));
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str(name);
  g.onMessage(session, w.bytes().slice());
  return [...g.players.values()].find((p) => p.name === name);
};
const run = (s) => {
  for (let i = 0; i < s * 20; i++) g.update();
};
const ann = join('Ann'), bob = join('Bob');
run(3);
check('two people, bots in the rest', g.players.size === 16, g.players.size);
g.bots.still = true;
run(12);
const had = ann.pvp, pts = ann.tdm.pts || 0;
const down = (by, q, head) => {
  q.tdm.guard = 0;
  q.lastDamageT = g.time;
  g.match.replay.shot(by, ITEM.AK47, { yaw: by.state.yaw, pitch: 0, seed: 1, spread: 0, recoilPitch: 0 }, by.state.x, by.state.y + 1.6, by.state.z);
  g.damagePlayer(q, 900, { kind: KILLER.PLAYER, id: by.id, weapon: ITEM.AK47, headshot: head, x: 0, z: 0 });
};
const foes = (p) => [...g.players.values()].filter((q) => q.bot && q.alive && g.match.enemies(p, q));
const F = foes(ann);
down(ann, F[0], false);
run(0.5);
down(ann, F[1], true);
run(0.5);
down(ann, F[2], false);
check('a kill is 500, one to the head 1,000, a double 1,000 more and a triple 1,500 more', ann.pvp - had === 500 + 1000 + multiXp(2) + 500 + multiXp(3) && multiXp(2) === 1000 && multiXp(3) === 1500 && multiXp(1) === 0, ann.pvp - had);
check('a teammate brought back is 2,000', PVP_XP.REVIVE === 2000);
check('it counts towards the MVP', ann.tdm.pts - pts === ann.pvp - had);
// whoever is dead and watches the kill cam again is not put back until they are done, and not for ever
{
  const ask = (at) => {
    const w = new Writer(8);
    w.u8(C2S.ACTION);
    w.u8(ACT.SPAWN_AT);
    w.u8(at);
    g.onMessage(bob.session ?? sessions.Bob, w.bytes().slice());
  };
  const fall = () => {
    bob.tdm.guard = 0;
    bob.lastDamageT = g.time;
    g.damagePlayer(bob, 900, { kind: KILLER.PLAYER, id: foes(bob)[0].id, weapon: ITEM.AK47, x: 0, z: 0 });
  };
  fall();
  run(1);
  ask(AT.HOLD);
  run(6);
  const held = !bob.alive;
  ask(AT.GO);
  run(0.3);
  check('dead and watching it again: not put back until they are done', held && bob.alive);
  run(3);
  fall();
  ask(AT.HOLD);
  run(HOLD_MAX + 1);
  check('...nor for longer than that', bob.alive);
}
run(9);
const last = foes(bob)[0];
down(bob, last, true);
g.match.end(0);
const over = g.match.over;
run(0.2);
check('nothing goes out before the last of it has been played', !got.Ann.length);
run(2);
check('everybody is sent the replays, the same ones', got.Ann.length === 1 && got.Bob.length === 1 && Buffer.compare(Buffer.from(got.Ann[0]), Buffer.from(got.Bob[0])) === 0);
const r = new Reader(got.Ann[0].buffer.slice(got.Ann[0].byteOffset, got.Ann[0].byteOffset + got.Ann[0].length));
r.u8();
const [fin, mvp] = readReplay(r);
check('...in less than 100 KB', got.Ann[0].length < 100000, got.Ann[0].length);
check('first the kill that ended it', fin.kind === CLIP.FINAL && fin.star === bob.id && fin.kills === 1 && fin.heads === 1);
check('then the MVP, whoever earned the most', mvp.kind === CLIP.MVP && mvp.star === ann.id && mvp.best.kills === 3 && mvp.best.pts === ann.tdm.pts, JSON.stringify(mvp.best));
check('...in their best play: the three of them, one to the head', mvp.kills === 3 && mvp.heads === 1 && mvp.evs.filter((e) => e.k === REV.KILL && e.by === ann.id).length === 3);
for (const [n, c, id] of [['last kill', fin, bob.id], ['best play', mvp, ann.id]]) {
  const s = c.actors.find((a) => a.id === id);
  check(`${n}: the star is there every tick of it`, s?.at.length === c.ticks && c.ticks > 60 && s.at.every((a) => !(a[6] & HOW.GONE)), `${s?.at.length} of ${c.ticks}`);
  const kills = c.evs.filter((e) => e.k === REV.KILL && e.by === id);
  check(`${n}: some of what led to it, and a moment after`, kills[0].t > 30 && kills[kills.length - 1].t < c.ticks - 8, `${kills.map((k) => k.t)} of ${c.ticks}`);
  check(`${n}: whoever fell is in it, up before and down after`, kills.every((k) => { const v = c.actors.find((a) => a.id === k.id); return v && !(v.at[Math.floor(k.t / 2) - 2][6] & HOW.DEAD) && v.at[Math.floor(k.t / 2) + 2][6] & HOW.DEAD; }));
  check(`${n}: the shots are`, c.evs.some((e) => e.k === REV.SHOT && e.by === id));
}
check('the break lasts until they have been watched', g.match.over > (fin.ticks + mvp.ticks) / 20 + CARD_S && over < 30, g.match.over);
run(g.match.over + 1);
check('then the next match, with nothing kept of this one', g.match.over <= 0 && !(g.match.replay.best.get(ann.id)?.worth > 3) && g.match.replay.last?.star !== bob.id);
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
