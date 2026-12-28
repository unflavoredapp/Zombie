// "spectate" in the chat of a match (server/game/commands.js lookOn): at once behind the eyes of somebody on one's own side, out of everybody's
// way and aim, the next one with each word after it, and back in with "spectate off".
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { BOMB, PH } from '../shared/bomb.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
let bad = 0;
const check = (name, ok, info = '') => (console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`), ok || bad++);
for (const mode of [MODE.TDM, MODE.BOMB]) {
  const g = new Game({ seed: 77, startAct: mode === MODE.BOMB ? WORLD.BOMB : WORLD.ARENA, mode, bots: 0, maxPlayers: 16, log: () => {} });
  const session = g.onOpen({ send() {}, close() {}, end() {} }), w = new Writer(96);
  w.u8(C2S.JOIN), w.u8(PROTOCOL_VERSION), w.str('Ann');
  g.onMessage(session, w.bytes().slice());
  const run = (s) => { for (let i = 0; i < s * 20; i++) g.update(); };
  run(mode === MODE.BOMB ? 12 : 3);
  const ann = [...g.players.values()].find((p) => !p.bot), of = () => g.players.get(ann.spectateId), M = g.match, m = mode === MODE.BOMB ? 'S&D' : 'TDM';
  if (mode === MODE.BOMB && M.bomb.is === BOMB.CARRIED && ann.team === M.atk) M.bomb.by = ann.id;
  const up = mode === MODE.BOMB ? M.up(ann.team) : 0, had = mode === MODE.BOMB && M.bomb.by === ann.id;
  g.handleChat(ann, 'spectate');
  check(`${m}: at once, one of her own side`, of()?.team === ann.team && of() !== ann);
  check(`${m}: she is where they are, nobody can hurt her, nobody aims at her`, Math.hypot(ann.state.x - of().state.x, ann.state.z - of().state.z) < 0.1 && M.safe(ann) && [...g.players.values()].every((q) => !M.enemies(q, ann)));
  if (mode === MODE.BOMB) check(`${m}: her side counts one fewer, and has not lost the bomb with her`, M.phase !== PH.LIVE || (M.up(ann.team) === up - 1 && (!had || M.bomb.by !== ann.id)));
  const one = ann.spectateId;
  g.handleChat(ann, '/spectate next');
  check(`${m}: the next one, another`, ann.spectateId !== one && of()?.team === ann.team);
  g.killPlayer(of(), { kind: 0, force: true });
  run(0.2);
  check(`${m}: whoever she watched falls: on to another of her side`, !ann.spectateId || (of()?.alive && of().team === ann.team));
  g.handleChat(ann, 'spectate off');
  run(1);
  check(`${m}: back in${mode === MODE.BOMB ? ' with the next round' : ''}`, !ann.spectateId && (mode === MODE.BOMB ? !ann.alive || M.phase === PH.PREP : ann.alive));
  g.handleChat(ann, 'I spectate a lot');
  check(`${m}: a word in a sentence is only that`, !ann.spectateId);
}
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
