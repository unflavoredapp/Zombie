// The medic of a match and coming back beside a teammate (server/medic.js, server/conquest.js beside): usage: node scripts/test-medic.js
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { AT } from '../shared/conquest.js';
import { MEDIC, PVP_XP } from '../shared/pvp.js';
import { KILLER } from '../shared/defs.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';

let bad = 0;
const check = (what, ok, more = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${more ? ` (${more})` : ''}`);
};
const g = new Game({ seed: 4242, startAct: WORLD.FRONT, mode: MODE.CONQUEST, bots: 0, maxPlayers: 48, log: () => {} });
const join = (name) => {
  const s = g.onOpen({ send() {}, close() {}, end() {} });
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str(name);
  g.onMessage(s, w.bytes().slice());
  return s;
};
join('Ann');
join('Bea');
g.update();
const M = g.match;
M.level = () => {};
const [ann, bea] = ['Ann', 'Bea'].map((n) => [...g.players.values()].find((p) => p.name === n));
ann.team = bea.team = 0;
const F = g.world.front.flags[0];
const put = (p, x, z) => {
  Object.assign(p.state, { x, z, y: F.y, vx: 0, vy: 0, vz: 0 });
  g.fillHistory(p);
};
const still = () => {
  for (const p of g.players.values()) if (p.bot && p.alive) Object.assign(p.state, { x: -300 - p.id * 3, z: 300, y: g.world.heightAt(-300 - p.id * 3, 300) });
};
const run = (s, each = still) => {
  for (let k = 0; k < s * 20; k++) {
    each();
    g.update();
  }
};
M.pick(ann, { gun: 0, side: 0, camo: 0, perk: 1 });
M.pick(bea, { gun: 1, side: 0, camo: 0, perk: 0 });
check('the medic is one, the other carries more', ann.kit.perk === 1 && bea.kit.perk === 0 && bea.state.ammo.some((n) => n === 225));
const fall = () => {
  bea.arriving = null;
  bea.tdm.guard = 0;
  g.killPlayer(bea, { kind: KILLER.WORLD, force: true });
};
run(0.1);
put(ann, F.x, F.z);
put(bea, F.x + 1.6, F.z);
fall();
const before = M.score[0], paid = ann.pvp;
check('she is down', !bea.alive);
check('the paddles go on', M.shock(ann, bea.id));
run(MEDIC.CHARGE + 0.15, () => {
  still();
  put(ann, F.x, F.z);
});
check('...and she is up where she lay', bea.alive && Math.hypot(bea.state.x - F.x - 1.6, bea.state.z - F.z) < 0.6 && bea.hp >= MEDIC.HP && bea.hp < 70, `${bea.hp} hp`);
check('...and the medic is paid 200 for it', ann.pvp === paid + PVP_XP.REVIVE && PVP_XP.REVIVE === 200, ann.pvp - paid);
check('...her ticket given back', M.score[0] >= before + 1 || before === 300);
run(MEDIC.AGAIN + 0.2);
put(ann, F.x + 6, F.z);
fall();
check('not from six metres off', !M.shock(ann, bea.id));
put(ann, F.x, F.z);
put(bea, F.x + 1.6, F.z);
check('nor by somebody who is no medic', !M.shock(bea, ann.id));
M.spawnAt(bea, AT.AUTO); // (she has clicked where to come back)
run(7);
check('with a medic beside her she waits', !bea.alive);
run(MEDIC.WINDOW - 7 + 1.5);
check('...but no longer than the time there is', bea.alive);
fall();
M.spawnAt(bea, AT.MATE, ann.id);
put(ann, F.x + 14, F.z);
run(6.2, () => {
  still();
  put(ann, F.x + 14, F.z);
});
check('she comes back beside her teammate', bea.alive && Math.hypot(bea.state.x - ann.state.x, bea.state.z - ann.state.z) < 4, `${Math.hypot(bea.state.x - ann.state.x, bea.state.z - ann.state.z).toFixed(1)} m`);
put(ann, F.x + 14, F.z - 14);
ann.kit.perk = 0; // (nobody to wait for)
const foe = [...g.players.values()].find((p) => p.team === 1 && p.alive);
fall();
M.spawnAt(bea, AT.MATE, foe.id);
run(6.2);
check('never beside an enemy', bea.alive && Math.hypot(bea.state.x - foe.state.x, bea.state.z - foe.state.z) > 20);
// the bots by themselves
let ups = 0;
const up = M.bringBack;
M.bringBack = function (q, by) {
  ups++;
  return up.call(this, q, by);
};
run(120, () => {});
check('the bots bring their own back', ups > 3, `${ups} in two minutes`);
process.exit(bad ? 1 : 0);
