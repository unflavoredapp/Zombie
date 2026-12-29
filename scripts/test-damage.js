// How many rounds it takes in a match (server/combat.js PVP_HIT, HEAD, LEG_MUL; what a vest takes: server/game/harm.js): five to eight of anything that fires
// fast, by where they land and what is worn. Shot for shot through the game itself, from ten metres.
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { ITEM, WEAPONS } from '../shared/defs.js';
import { GUNS, SIDEARMS } from '../shared/pvp.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
let bad = 0;
const g = new Game({ seed: 76, startAct: WORLD.ARENA, mode: MODE.TDM, bots: 0, maxPlayers: 16, log: () => {} });
const s = g.onOpen({ send() {}, close() {}, end() {} }), w = new Writer(96);
w.u8(C2S.JOIN), w.u8(PROTOCOL_VERSION), w.str('Ann');
g.onMessage(s, w.bytes().slice());
for (let i = 0; i < 20; i++) g.update();
g.bots.still = true;
const ann = [...g.players.values()].find((p) => !p.bot), foe = [...g.players.values()].find((p) => p.team !== ann.team), Y = 60;
for (const p of g.players.values()) if (p !== ann && p !== foe) Object.assign(p.state, { x: 40, z: 38 });
const shots = (gun, at, vest) => {
  if (!foe.alive) g.spawnHuman(foe);
  foe.hp = 100;
  [foe.armorItem, foe.armor, foe.armorMax] = vest ? [ITEM.KEVLAR, 50, 50] : [0, 0, 0];
  for (let n = 1; n < 40; n++) {
    Object.assign(ann.state, { x: 0, y: Y, z: 0, yaw: 0, pitch: 0 }), Object.assign(foe.state, { x: 0, y: Y, z: -10, crouch: 0, vx: 0, vz: 0, onGround: true, yaw: 0 });
    ann.tdm.guard = foe.tdm.guard = 0;
    g.fillHistory(foe);
    const y = Y + { head: 1.68, body: 1.2, legs: 0.4 }[at];
    g.combat.fire(ann, { weapon: gun, x: 0, y: Y + 1.6, z: 0, yaw: 0, pitch: Math.atan2(y - Y - 1.6, 10), spread: 0, recoilPitch: 0, seed: n });
    if (!foe.alive) return n;
  }
  return 99;
};
const SLOW = new Set([ITEM.HUNTING_RIFLE, ITEM.CROSSBOW, ITEM.SHOTGUN, ITEM.DB_SHOTGUN, ITEM.H6]);
for (const o of [...GUNS, ...SIDEARMS]) {
  const [h, b, v, l] = [shots(o.gun, 'head', true), shots(o.gun, 'body', false), shots(o.gun, 'body', true), shots(o.gun, 'legs', false)];
  const ok = SLOW.has(o.gun) ? b >= 2 && v <= 5 : h >= 5 && b >= 5 && v <= 8 && l <= 8 && h <= b && b <= v;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${o.name.padEnd(15)} head ${h}  body ${b}  body in Kevlar ${v}  legs ${l}   (${((v - 1) * (WEAPONS[o.gun].rate || 0)).toFixed(2)} s)`);
}
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
