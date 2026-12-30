// Lockdown (server/lockdown.js, lockloot.js, locklife.js, shared/lockdown.js) and the island it is on (shared/pelican.js): usage: node scripts/test-lockdown.js
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { LOCK, BUY, SHOP, RINGS, TIERS, TAKE_ALL, gunWire, readGun } from '../shared/lockdown.js';
import { ITEM, WEAPONS, KILLER, isFirearm } from '../shared/defs.js';
import { ACT, C2S, HOLD, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
import { BTN, SLOT_PRIMARY, WATER_LEVEL } from '../shared/constants.js';
import { createPlayerState } from '../shared/playerstate.js';
import { simulatePlayer } from '../shared/playersim.js';
import { swimming } from '../shared/swim.js';
import { breachOf } from '../shared/breach.js';
import { CHEST } from '../shared/pelican/chests.js';

const { PI } = Math;
let bad = 0;
const check = (what, ok, more = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}${more !== '' ? ` (${more})` : ''}`);
};
const g = new Game({ seed: 7, startAct: WORLD.ISLE, mode: MODE.ISLE, bots: 0, maxPlayers: LOCK.SQUADS * LOCK.SQUAD, log: () => {} }), M = g.match, W = g.world;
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
// ---- moving about on it, with the game's own simulation
{
  let seq = 1;
  const body = (x, y, z, more = {}) => Object.assign(createPlayerState(), { x, y, z, stamina: 100, hp: 100, onGround: 1 }, more);
  const go = (s, buttons, yaw, n, ev = null) => {
    for (let k = 0; k < n; k++) simulatePlayer(s, { seq: seq++, buttons, yaw, pitch: 0, slot: 255 }, W, ev);
    return s;
  };
  const bad_ = [];
  W.ladders.forEach((d, i) => {
    const up = body(d.hang.x, d.bottom + 0.1, d.hang.z, { rope: i + 1 });
    for (let k = 0; k < 1800 && up.rope; k++) go(up, BTN.FWD | BTN.SPRINT, 0, 1);
    go(up, 0, 0, 60);
    const down = body(d.hang.x, d.top - 0.3, d.hang.z, { rope: i + 1 });
    for (let k = 0; k < 1800 && down.rope; k++) go(down, BTN.BACK, 0, 1);
    const at = down.y;
    go(down, 0, 0, 90);
    if (Math.abs(up.y - d.top) > 0.4 || at - down.y > 1.5) bad_.push(d.name);
  });
  check('every ladder goes up to where one stands, and down to where one stands', !bad_.length && W.ladders.length > 40, bad_.join(', ') || W.ladders.length);
  // (the yard's two gates: down the steps outside each and up again)
  const steps = [[-49, 40, PI, -49, 89, 6.6], [-88, 6, PI / 2, -108, 6, 24]].filter(([x, z, yaw, tx, tz, ty]) => {
    const d = go(body(x, 29.1, z), BTN.FWD | BTN.SPRINT, yaw, 60 * 12), low = d.y, on = Math.hypot(d.x - x, d.z - z) > Math.hypot(tx - x, tz - z);
    const u = go(body(tx, ty + 0.1, tz), BTN.FWD | BTN.SPRINT, yaw + PI, Math.round(60 * (Math.hypot(tx - x, tz - z) / 5.4)));
    return !on || low > ty + 1.5 || Math.abs(u.y - 29.05) > 0.3;
  });
  check('steps lead down from both gates of the yard, and up to it', !steps.length, steps.map((s) => s.slice(0, 2)).join(' '));
  // (windows with a sill no higher than the hip, from the side one stands on: sampled)
  let through = 0, tried = 0;
  for (const q of breachOf(W).panes.filter((_, k) => k % 9 === 0)) for (const o of [-1, 1]) {
    const x = q.x + q.nx * o * 1.7, z = q.z + q.nz * o * 1.7, sill = q.y - q.hh;
    let y = W.floorAt(x, z, sill);
    for (const c of W.staticGrid.query(x, z, 0.05, [])) if (c.y1 <= sill + 0.1 && c.y1 > y && c.hx !== undefined && Math.abs((x - c.x) * c.c - (z - c.z) * c.s) < c.hx && Math.abs((x - c.x) * c.s + (z - c.z) * c.c) < c.hz) y = c.y1;
    if (sill - y > 1.2 || W.staticGrid.query(x, z, 0.4, []).some((c) => c.y1 > y + 0.5 && c.y0 < y + 1.6)) continue;
    tried++;
    const p = body(x, y + 0.02, z), yaw = Math.atan2(q.nx * o, q.nz * o);
    for (let k = 0; k < 150; k++) {
      go(p, BTN.FWD | BTN.SPRINT, yaw, 1);
      if (((p.x - q.x) * q.nx + (p.z - q.z) * q.nz) * o < -0.5) {
        through++;
        break;
      }
    }
  }
  check('windows are gone through at a run', tried > 60 && through / tried > 0.94, `${through} of ${tried}`);
  // (off the quay, in the open sea: afloat, a rifle in the hands, and it fires)
  const s = body(110, WATER_LEVEL - 1.5, -240, { weapons: [ITEM.AK47, ITEM.PISTOL, 0, 0, 0], mags: [30, 12], slot: SLOT_PRIMARY }), ev = [];
  s.ammo[WEAPONS[ITEM.AK47].ammo] = 90;
  go(s, 0, 0, 60);
  const wet = swimming(W, s), x0 = s.x, z0 = s.z;
  go(s, BTN.FWD | BTN.ATTACK, 0, 90, ev);
  check('one swims in the sea', wet && Math.hypot(s.x - x0, s.z - z0) > 2, `${Math.hypot(s.x - x0, s.z - z0).toFixed(1)} m in 1.5 s`);
  check('...and shoots from it', s.mags[0] < 30 && ev.some((e) => e.type === 'fire'), `${30 - s.mags[0]} rounds`);
  // (whoever stands on what is drawn: the crane's jib, the ship's deck, a roof)
  const lands = [['the crane’s jib', 166, 60, -205], ['the ship’s bow', 142, 40, -217.5], ['the power house’s roof', -349, 40, -47], ['a water tower', -129, 90, -29], ['the lighthouse', 118, 90, 12]].filter(([, x, y, z]) => {
    const p = body(x, y, z, { onGround: 0 });
    go(p, 0, 0, 60 * 12);
    return p.y < W.heightAt(x, z) + 4;
  });
  check('one lands on the crane, the ship, a roof, the towers', !lands.length, lands.map((l) => l[0]).join(', '));
}
// ---- the chests
{
  const C = W.chests, shut = C.filter((c) => {
    const x = c.x - Math.sin(c.ry) * 0.95, z = c.z - Math.cos(c.ry) * 0.95;
    return W.staticGrid.query(x, z, 0.3, []).some((o) => o.y1 > c.y + 0.5 && o.y0 < c.y + 1.6 && (o.hx === undefined ? Math.hypot(o.x - x, o.z - z) < o.r + 0.25 : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hx + 0.25 && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hz + 0.25));
  });
  check('there are plenty of chests, and room before each', C.length > 380 && !shut.length, `${C.length}, ${shut.length} blocked`);
  check('no gun lies about before one is opened', !g.items.some((e) => isFirearm(e.item)), g.items.length);
  const odds = [0, 0, 0, 0], N = 6000;
  for (let k = 0; k < N; k++) odds[M.roll(TIERS.map((t, i) => [i, t.odds]), 1)[0]]++;
  check('common finds are common and legendary ones are not', odds[0] > odds[1] && odds[1] > odds[2] && odds[2] > odds[3] && odds[3] > 0, odds.map((n) => `${Math.round((n / N) * 100)}%`).join(' '));
  const parts = [0, 1, 2, 3].map((t) => Array.from({ length: 300 }, () => M.gunFind(t)).reduce((n, o) => n + [0, 2, 4, 6].filter((b) => (o.parts >> b) & 3).length, 0) / 300);
  check('the better the find the more there is on the gun', parts[0] === 0 && parts[1] < parts[2] && parts[2] < parts[3], parts.map((n) => n.toFixed(1)).join(' '));
  const o = readGun(gunWire(173, 3, 17));
  check('what a gun is like survives the wire', o.parts === 173 && o.tier === 3 && o.camo === 17);
}
// ---- coming down
run(1);
check('twenty-six squads of four', g.players.size === LOCK.SQUADS * LOCK.SQUAD, g.players.size);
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
// ---- a chest
const bot = M.squad(ann.team).find((p) => p !== ann), foe = [...g.players.values()].find((p) => p.team !== ann.team);
{
  const c = W.chests.find((q) => !M.isOpen(q) && W.zoneAt(q.x, q.z) && q.y > 5), fx = -Math.sin(c.ry), fz = -Math.cos(c.ry), had = new Set(g.items);
  const open = new Writer(8);
  stand(c.x + fx * 6, c.z + fz * 6, c.y);
  open.u8(C2S.ACTION), open.u8(ACT.CHEST), open.u16(c.i);
  g.onMessage(ann.session, open.bytes().slice());
  check('a chest is not opened from across the room', !M.isOpen(c));
  stand(c.x + fx, c.z + fz, c.y + 0.02);
  ann.state.weapons[0] = 0;
  g.onMessage(ann.session, open.bytes().slice());
  const out = g.items.filter((e) => !had.has(e));
  check('[E] at it opens it, and what was in it lies before it', M.isOpen(c) && out.length >= 2 && out.every((e) => Math.hypot(e.x - c.x, e.z - c.z) < CHEST.reach && Math.abs(e.y - c.y) < 0.7), out.length);
  calm(1.2);
  const n = M.shut;
  g.onMessage(ann.session, open.bytes().slice());
  check('and only once', M.shut === n);
}
// ---- the gun of a find: all of it into the hands, and out of them again
{
  const e = M.lay({ item: ITEM.M4A1, count: 1, parts: 0b01010101, tier: 3, camo: 6, round: 1, mag: 20 }, ann.state.x, ann.state.y, ann.state.z);
  M.grab(ann, e);
  const s = ann.state;
  check('a legendary gun comes with what is on it', s.weapons[0] === ITEM.M4A1 && (s.parts & 255) === 0b01010101 && ann.tier[0] === 3 && ann.round === 1 && ann.paint[0] > 0, `${s.parts & 255}, tier ${ann.tier[0]}`);
  M.toss(ann, 0);
  const l = g.items.filter((q) => q.item === ITEM.M4A1 && q.tier === 3).pop();
  check('and is the same one when it is put down', !!l && l.parts === 0b01010101 && l.camo === 6 && readGun(l.wire).tier === 3);
  if (l) g.removeItemEnt(l);
  // (let go of: on the ground as it was, and the sidearm comes up)
  M.wield(ann, 0, { item: ITEM.SAK21, parts: 0b01, tier: 2, camo: 5, round: 0, mag: 17 });
  const drop = new Writer(8);
  drop.u8(C2S.ACTION), drop.u8(ACT.DROP_WEAPON), drop.u8(0);
  g.onMessage(ann.session, drop.bytes().slice());
  const on = g.items.filter((q) => q.item === ITEM.SAK21 && q.tier === 2).pop();
  check('a gun can be dropped', !s.weapons[0] && s.slot === 1 && on?.mag === 17 && on.parts === 0b01, `slot ${s.slot}`);
  calm(3);
  check('...and stays on the ground till it is taken', !s.weapons[0] && g.items.includes(on));
  M.grab(ann, on);
}
// ---- hit down, and got up
const hit = (p, by, n = 400) => ((p.tdm.guard = 0), (p.armor = 0), g.damagePlayer(p, n, { kind: KILLER.PLAYER, id: by.id, weapon: ITEM.AK47, x: by.state.x, z: by.state.z }));
const near = (p) => Object.assign(p.state, { x: ann.state.x + 0.8, y: ann.state.y, z: ann.state.z, vx: 0, vy: 0, vz: 0, onGround: 1 });
{
  for (const p of M.squad(ann.team)) if (!p.alive) (p.respawnT = 0), g.spawnHuman(p);
    else if (p.downed) M.raise(p);
  near(bot);
  hit(ann, foe);
  check('with a mate up one only goes down', ann.alive && ann.downed && ann.state.downed === 1, `${ann.bleed} s`);
  const was = [...ann.state.mags];
  Object.assign(ann.state, { weapons: [ITEM.AK47, ITEM.PISTOL, 0, 0, 0], mags: [30, 12] });
  const ev = [];
  for (let k = 0; k < 60; k++) simulatePlayer(ann.state, { seq: k, buttons: BTN.ATTACK, yaw: 0, pitch: 0, slot: 255 }, W, ev);
  check('and does not shoot from there', !ev.some((e) => e.type === 'fire') && was.length > 0);
  const b0 = ann.bleed;
  hit(ann, foe, 40);
  check('a round more costs time, not a life at once', ann.alive && ann.bleed < b0 && ann.bleed > b0 - 25, `${b0.toFixed(0)} -> ${ann.bleed.toFixed(0)} s`);
  ann.bleed = 25;
  for (const p of M.squad(ann.team)) if (p !== ann && p !== bot) p.state.x = -600, p.state.z = 500;
  let held = false;
  for (let k = 0; k < 20 * 14 && ann.downed; k++) (still(), (bot.hp = 100), g.update(), (held ||= bot.hold?.kind === HOLD.REVIVE));
  check('a bot of the squad comes and gets one up', held && ann.alive && !ann.downed && ann.hp >= LOCK.REVIVE_HP - 1, `${ann.hp} hp`);
  // ...and we them: held, and with a shot
  near(bot);
  hit(bot, foe);
  check('a bot goes down too', bot.downed);
  ann.state.yaw = Math.atan2(-(bot.state.x - ann.state.x), -(bot.state.z - ann.state.z));
  g.holdBegin(ann, bot.id);
  check('one of ours can be knelt by', ann.hold?.kind === HOLD.REVIVE && ann.hold.need === LOCK.REVIVE_S);
  calm(LOCK.REVIVE_S + 0.2);
  check('and is up when it is done', !bot.downed && bot.alive);
  near(bot);
  hit(bot, foe);
  ann.inv[0] = { item: ITEM.HP_SHOT, count: 1 };
  ann.hp = 100;
  g.useItem(ann, 0);
  for (let k = 0; k < 40; k++) (still(), (ann.hp = 100), (ann.state.using = 1), g.update());
  check('the HP gun fired at them gets them up at once', !bot.downed && bot.alive && !ann.inv.some((q) => q?.item === ITEM.HP_SHOT));
}
// ---- dead: what they had, and whose eyes
{
  Object.assign(ann.state, { weapons: [0, ITEM.PISTOL, ann.state.weapons[2], 0, 0] });
  M.wield(ann, 0, { item: ITEM.SAK21, parts: 1, tier: 2, camo: 5, round: 0, mag: 20 });
  ann.plates = 3;
  for (const p of M.squad(ann.team)) if (p !== ann) p.state.x = -600, p.state.z = 500;
  hit(ann, foe);
  ann.bleed = 0.01;
  calm(0.1);
  const e = M.packs[M.packs.length - 1];
  check('a body keeps what they had on them', !ann.alive && !!e?.body && e.body.who === ann.id && e.body.things.some((t) => t.item === ITEM.SAK21 && t.tier === 2) && e.body.things.some((t) => t.item === ITEM.PLATE && t.count === 3), e?.body?.things.length);
  const near2 = M.eyes(ann);
  check('the dead look out of the eyes of whoever got them', near2 === foe.id || !foe.alive, `${near2} for ${foe.id}`);
  Object.assign(bot, { alive: true, downed: false, hp: 100, plates: 0 });
  Object.assign(bot.state, { x: e.x + 0.6, y: e.y, z: e.z, downed: 0, vx: 0, vy: 0, vz: 0, weapons: [0, ITEM.PISTOL, bot.state.weapons[2], 0, 0] });
  bot.body = e.id;
  M.strip(bot, TAKE_ALL);
  check('and it is looked through by whoever comes by', bot.state.weapons[0] === ITEM.SAK21 && bot.plates === 3 && bot.tier[0] === 2, `${bot.plates} plates`);
  for (let k = 0; k < 40 * 20 && !ann.alive; k++) (still(), M.squad(ann.team).forEach((p) => p !== ann && (p.hp = 100)), g.update());
  check('and back by parachute while a mate is up', ann.alive && ann.state.y > 60, `${Math.round(ann.state.y)} m`);
}
// ---- the last one standing takes those who are down along
{
  const t = M.squads.findIndex((_, k) => k !== ann.team && M.up(k).length > 1), l = M.squad(t).filter((p) => p.alive);
  for (const p of l) Object.assign(p.state, { x: 200 + l.indexOf(p) * 3, y: W.heightAt(200, 0), z: 0, onGround: 1 }), (p.downed = false), (p.state.downed = 0), (p.hp = 100);
  l.forEach((p) => p.alive && !p.downed && hit(p, ann));
  check('when the last of a squad falls the others go too', l.length > 1 && l.every((p) => !p.alive), `${l.filter((p) => p.alive).length} of ${l.length} left`);
}
// ---- out
M.ring.n = LOCK.REBIRTHS;
for (const p of M.squad(ann.team)) if (p !== ann) p.alive = false;
g.killPlayer(ann, { kind: KILLER.WORLD, x: 0, z: 0 });
check('past the third circle nobody comes back', M.holds(ann));
check('the gas ends in nothing', RINGS[RINGS.length - 1][2] === 0);
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
