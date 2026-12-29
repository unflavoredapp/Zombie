// The medic's shots, and anybody's (server/medic.js, shared/pvp.js): usage: node scripts/test-medic.js
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { MEDIC, EXTRAS, allowed, extraIn, withExtra, EVERYTHING } from '../shared/pvp.js';
import { ITEM } from '../shared/defs.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';

let bad = 0;
const check = (what, ok, more = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${more !== '' ? ` (${more})` : ''}`);
};
const g = new Game({ seed: 4242, startAct: WORLD.ARENA, mode: MODE.TDM, bots: 0, maxPlayers: 12, log: () => {} });
const join = (name) => {
  const s = g.onOpen({ send() {}, close() {}, end() {} });
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str(name);
  g.onMessage(s, w.bytes().slice());
  return [...g.players.values()].find((p) => p.name === name);
};
const ann = join('Ann'), bea = join('Bea');
g.update();
const M = g.match;
M.level = () => {};
const far = () => {
  for (const p of g.players.values()) if (p.bot && p.alive) Object.assign(p.state, { x: -300 - p.id * 3, z: 300, y: g.world.heightAt(-300 - p.id * 3, 300) });
};
const run = (s) => {
  for (let k = 0; k < s * 20; k++) far(), g.update();
};
const count = (p, item) => p.inv.reduce((n, q) => n + (q?.item === item ? q.count : 0), 0);
const take = (p, item) => g.useItem(p, p.inv.findIndex((q) => q?.item === item));
M.pick(ann, { gun: 0, side: 0, camo: 0, perk: 1 });
M.pick(bea, { gun: 1, side: 0, camo: 0, perk: 0 });
run(0.1);
check('a medic has the HP shots, and SP shots besides', count(ann, ITEM.HP_SHOT) === MEDIC.SHOTS && count(ann, ITEM.SP_SHOT) === 2);
check('somebody else has neither, but more ammo', !count(bea, ITEM.HP_SHOT) && !count(bea, ITEM.SP_SHOT) && bea.state.ammo.some((n) => n === 225));

ann.hp = 30;
ann.regenT = g.time + 99;
take(ann, ITEM.HP_SHOT);
check('not all at once with the key', ann.hp < 60);
run(0.6);
check('half a second later all of their health is back', ann.hp === ann.maxHp, ann.hp);
check('...and one shot is gone', count(ann, ITEM.HP_SHOT) === MEDIC.SHOTS - 1);
take(ann, ITEM.HP_SHOT);
run(0.6);
check('none is wasted on somebody who is well', count(ann, ITEM.HP_SHOT) === MEDIC.SHOTS - 1);
ann.state.stamina = 3;
ann.state.exhausted = 1;
take(ann, ITEM.SP_SHOT);
run(0.6);
check('an SP shot gives all of their breath back', ann.state.stamina === 100 && !ann.state.exhausted && count(ann, ITEM.SP_SHOT) === 1, ann.state.stamina);

const sp = EXTRAS.findIndex((o) => o.item === ITEM.SP_SHOT), hp = EXTRAS.findIndex((o) => o.item === ITEM.HP_SHOT);
check('both are for sale', EXTRAS[sp].price > 0 && EXTRAS[hp].price > 0);
const own = withExtra(0, 0, 4), kit = allowed({ perk: 1, extra: own }, EVERYTHING);
check('what a medic has put in a place stays there: the SP shots go in the next', extraIn(kit.extra, 0) === 4 && extraIn(kit.extra, 1) === sp);
check('...and nobody else is given them', !extraIn(allowed({ perk: 0 }, EVERYTHING).extra, 0));

const bot = [...g.players.values()].find((p) => p.bot);
if (bot) {
  bot.kit = { ...bot.kit, perk: 1 };
  bot.bot.shots = 1;
  bot.hp = 20;
  bot.bot.sawT = -99;
  M.dose(bot, { id: 1 });
  check('a bot with somebody in its sight does not stop for one', bot.hp === 20);
  bot.bot.sawT = -99;
  M.dose(bot, null);
  check('one that is hurt and alone does, once', bot.hp === bot.maxHp && bot.bot.shots === 0);
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
