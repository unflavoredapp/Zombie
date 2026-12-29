// Lockdown (server/lockdown.js, shared/lockdown.js) and the island it is on (shared/pelican.js): usage: node scripts/test-lockdown.js
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { LOCK, BUY, SHOP, RINGS } from '../shared/lockdown.js';
import { ITEM, WEAPONS } from '../shared/defs.js';
import { ACT, C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
import { WATER_LEVEL } from '../shared/constants.js';

let bad = 0;
const check = (what, ok, more = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${more !== '' ? ` (${more})` : ''}`);
};
const g = new Game({ seed: 7, startAct: WORLD.ISLE, mode: MODE.ISLE, bots: 0, maxPlayers: 40, log: () => {} }), M = g.match, W = g.world;
const join = (name) => {
  const s = g.onOpen({ send() {}, close() {}, end() {} }), w = new Writer(96);
  w.u8(C2S.JOIN), w.u8(PROTOCOL_VERSION), w.str(name);
  g.onMessage(s, w.bytes().slice());
  return [...g.players.values()].find((p) => p.name === name);
};
const ann = join('Ann'), run = (s) => { for (let k = 0; k < s * 20; k++) g.update(); };

// ---- the island
{
  const wet = W.lootSpawns.filter((s) => s.y < W.heightAt(s.x, s.z) - 0.6 && !W.mine.under(s.x, s.y + 0.3, s.z)).length;
  check('no loot is buried', wet === 0, wet);
  const deep = W.stations.filter((s) => W.heightAt(s.x, s.z) < WATER_LEVEL).length;
  check('every buy station is on land', deep === 0, W.stations.length);
  const inWall = (x, z, y) => W.staticGrid.query(x, z, 0.4, []).some((c) => c.y0 < y + 1.5 && c.y1 > y + 0.6 && (c.hx === undefined ? Math.hypot(c.x - x, c.z - z) < c.r + 0.3 : Math.abs((x - c.x) * c.c - (z - c.z) * c.s) < c.hx + 0.3 && Math.abs((x - c.x) * c.s + (z - c.z) * c.c) < c.hz + 0.3));
  // (one stands at the front of a station: its -Z)
  const shut = W.stations.filter((s) => [0, 0.5, -0.5].every((a) => inWall(s.x - Math.sin(s.ry + a) * 1.6, s.z - Math.cos(s.ry + a) * 1.6, s.y)));
  check('every buy station can be stood at', !shut.length, shut.map((s) => `${s.x},${s.z}`).join(' '));
  const stuck = W.rides.filter((r) => W.staticGrid.query(r.x, r.z, 1, []).some((c) => c.y1 > W.heightAt(r.x, r.z) + 0.9 && c.y0 < W.heightAt(r.x, r.z) + 1.2 && c.hx !== undefined && Math.abs((r.x - c.x) * c.c - (r.z - c.z) * c.s) < c.hx + 0.6 && Math.abs((r.x - c.x) * c.s + (r.z - c.z) * c.c) < c.hz + 0.6));
  check('no ride is parked inside anything', !stuck.length, stuck.map((r) => `${r.x},${r.z}`).join(' '));
}
// ---- coming down
run(1);
check('ten squads of four', g.players.size === LOCK.SQUADS * LOCK.SQUAD, g.players.size);
check('one comes in high up, with a pistol and a plate on', ann.state.y > 120 && !ann.state.weapons[0] && ann.armor === LOCK.PLATE, `${Math.round(ann.state.y)} m, ${ann.armor}`);
run(16);
{
  const b = [...g.players.values()].filter((p) => p.bot && p.alive && p.state.onGround).length;
  check('the bots are down unhurt', b > 25, b);
}
// (from here on nobody else counts)
const still = () => { for (const p of g.players.values()) if (p !== ann && p.alive && p.team !== ann.team) p.state.x = -600, p.state.z = 500, p.state.y = 400, p.state.vy = 0; };
const calm = (s) => { for (let k = 0; k < s * 20; k++) (still(), (ann.hp = 100), g.update()); };
const act = (id, arg) => { const w = new Writer(8); w.u8(C2S.ACTION), w.u8(id), id === ACT.INTERACT ? w.u16(arg) : w.u8(arg); g.onMessage(ann.session, w.bytes().slice()); };
const Q = M.squads[ann.team], st = W.stations[0];
const stand = (x, z, y) => (Object.assign(ann.state, { x, y, z, vx: 0, vy: 0, vz: 0, drive: 0 }), (ann.selfSync = true));
stand(st.x - Math.sin(st.ry) * 1.8, st.z - Math.cos(st.ry) * 1.8, st.y + 0.05);
Q.cash = 20000;
calm(0.3);
act(ACT.ISLE, BUY.ARMOR);
check('plates are bought', ann.plates === LOCK.PLATES && Q.cash === 20000 - SHOP.find((o) => o.id === BUY.ARMOR).price, `${ann.plates}, $${Q.cash}`);
ann.armor = 0;
act(ACT.ISLE, BUY.PLATE);
calm(LOCK.PLATE_S + 0.3);
check('and one is put on', ann.armor === LOCK.PLATE && ann.plates === LOCK.PLATES - 1, `${ann.armor}, ${ann.plates} left`);
act(ACT.ISLE, BUY.DROP);
const d = M.drops[M.drops.length - 1];
check('a loadout crate is on its way', !!d && d.squad === ann.team && Math.abs(d.y - st.y) < 1, d && `${d.y.toFixed(1)} by ${st.y.toFixed(1)}`);
calm(8);
stand(d.x + 1.2, d.z, d.y + 0.1);
calm(0.2);
act(ACT.INTERACT, 0);
check('it holds a gun of one’s own and full armour', !!WEAPONS[ann.state.weapons[0]] && ann.armor === LOCK.ARMOR, WEAPONS[ann.state.weapons[0]]?.name || ann.state.weapons[0]);
const c = M.cards[0];
stand(c.x + 0.6, c.z, c.y + 0.1);
calm(0.1);
act(ACT.INTERACT, 0);
check('a contract is taken', !!Q.job);
const cash = Q.cash;
g.spawnItem(ITEM.CASH, 700, ann.state.x, ann.state.y, ann.state.z, {});
calm(0.4);
check('money is picked up by walking over it', Q.cash >= cash + 700, Q.cash - cash);
// ---- down, and back
M.died(ann, null, false, 0);
ann.alive = false;
check('one is down', !ann.alive);
for (const p of M.squad(ann.team)) if (p !== ann) p.hp = 100;
for (let k = 0; k < 40 * 20 && !ann.alive; k++) (still(), M.squad(ann.team).forEach((p) => p !== ann && (p.hp = 100)), g.update());
check('and back by parachute while a mate is up', ann.alive && ann.state.y > 60, `${Math.round(ann.state.y)} m`);
// ---- out
M.ring.n = LOCK.REBIRTHS;
ann.alive = false;
M.died(ann, null, false, 0);
check('past the third circle nobody comes back', M.holds(ann));
check('the gas ends in nothing', RINGS[RINGS.length - 1][2] === 0);
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
