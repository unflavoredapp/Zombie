// What a gun is loaded with (shared/rounds.js) and an admin's switches (server/game/commands.js POWERS), against a real match: each kind of round does
// what it says and gives something up for it, only the levels that open one may load it, and nobody but an admin turns a switch on.
import { Game } from '../server/game.js';
import { NAMES } from '../server/bots.js';
import { WORLD } from '../shared/acts.js';
import { ITEM, WEAPONS, KILLER } from '../shared/defs.js';
import { C2S, ACT, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
import { ROUNDS, biteOf } from '../shared/rounds.js';
import { vestStops } from '../shared/ballistics.js';
import { allowed, pvpInfo, GUNS } from '../shared/pvp.js';
import { PARTS, packParts, unpackParts, partsFx, magOf } from '../shared/attach.js';
import { shotClimb } from '../shared/playersim.js';
import { TDM } from '../shared/deathmatch.js';
import { eyeHeight } from '../shared/playersim.js';

let bad = 0;
const check = (name, ok, detail = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` ${detail}`}`);
};
const g = new Game({ seed: 4, startAct: WORLD.ARENA, noBots: true, log: () => {} });
const join = (name) => {
  const session = g.onOpen({ send() {}, close() {}, end() {} });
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
const act = (p, ...b) => {
  const w = new Writer(16);
  w.u8(C2S.ACTION);
  for (const v of b) w.u8(v);
  g.onMessage(p.session, w.bytes().slice());
};
const chat = (p, text) => g.handleChat(p, text);

// ---- what may be loaded
check('ball for everybody, the rest by level', ROUNDS[0].level === 1 && ROUNDS.slice(1).every((r) => r.level > 1) && allowed({ round: 1 }, 1).round === 0 && allowed({ round: 1 }, 3).round === 1 && allowed({ round: 9 }, 50).round === 0);
check('none is ball and more: each gives something up', ROUNDS.slice(1).every((r) => r.dmg < 1 || r.pen < 0 || r.wall < 1));
act(ann, ACT.CLASS, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0);
check('a level 1 asks for red tips and is given ball', ann.round === 0, String(ann.round));

// ---- what each does: Ann shoots Bob from 6 m, through Combat.fire as her commands would
const face = (round, weapon = ITEM.AK47, armor = 0) => {
  for (const p of [ann, bob]) {
    p.hp = p.maxHp = 100;
    p.alive = true;
    p.tdm.guard = 0;
    p.lit = null;
    p.state.stamina = 100;
    p.state.exhausted = 0;
    p.lastDamageT = g.time;
  }
  bob.armor = bob.armorMax = armor;
  bob.armorItem = armor ? ITEM.KEVLAR : 0;
  const at = g.world.arena.spawns[0][0];
  Object.assign(ann.state, { x: at.x, z: at.z, y: g.world.arena.level, vx: 0, vz: 0, yaw: at.yaw, pitch: 0 });
  Object.assign(bob.state, { x: at.x - Math.sin(at.yaw) * 3, z: at.z - Math.cos(at.yaw) * 3, y: g.world.arena.level, vx: 0, vz: 0 });
  g.fillHistory(ann);
  g.fillHistory(bob);
  ann.round = round;
  ann.state.weapons[0] = weapon;
  ann.state.slot = 0;
  const s = ann.state, ey = s.y + eyeHeight(s);
  g.combat.fire(ann, { type: 'fire', weapon, x: s.x, y: ey, z: s.z, yaw: s.yaw, pitch: Math.atan2(1.1 - eyeHeight(s), 3), recoilPitch: 0, spread: 0, seed: 7, aiming: true });
  return 100 - bob.hp;
};
const d = ROUNDS.map((_, k) => face(k));
check('a body with no vest: ball full, hollow point more, the rest less', d[3] > d[0] && d[1] < d[0] && d[2] < d[0] && d[4] < d[0] && d[0] > 0, d.map((v) => v.toFixed(1)).join());
const v = ROUNDS.map((_, k) => face(k, ITEM.AK47, 200));
check('...in a vest black tip does the most and hollow point the least', Math.max(...v) === v[2] && Math.min(...v) === v[3], v.map((x) => x.toFixed(1)).join());
check('a vest never gives anything back', [-0.45, 0, 0.6, 2].every((m) => vestStops(0.5, ITEM.AT_RIFLE, false, m) >= 0));
face(1);
const h0 = bob.hp;
check('red tip: partly on fire', !!bob.lit && bob.lit.by === ann.id);
run(biteOf(ITEM.AK47).s + 0.6);
const burned = h0 - bob.hp;
check('...it burns for as long as it says, then it is out', !bob.lit && Math.abs(burned - biteOf(ITEM.AK47).s * biteOf(ITEM.AK47).dps) < 4, burned.toFixed(1));
face(0);
check('ball sets nobody on fire', !bob.lit);
face(4);
check('blue tip: some of their breath gone', bob.state.stamina <= 100 - biteOf(ITEM.AK47).wind + 1 && bob.state.stamina > 0, bob.state.stamina);
face(4, ITEM.HUNTING_RIFLE);
check('...all of it from the hunting rifle', bob.alive === false || bob.state.stamina < 2, bob.state.stamina);
face(1);
bob.hp = 1;
bob.lit.next = 0;
const k0 = ann.kills;
run(0.1);
check('a fire that finishes them is a kill for whoever lit it', !bob.alive && ann.kills === k0 + 1 && !bob.lit);
run(TDM.RESPAWN + 0.5);
check('...and they come back not burning', bob.alive && !bob.lit);
{
  // ---- the bots go up as anybody does
  let kept = null;
  const m = new Game({ seed: 5, startAct: WORLD.ARENA, bots: 0, maxPlayers: 12, log: () => {}, botXp: Object.fromEntries(NAMES.filter((_, k) => k % 2).map((n) => [n, 50000])), keepBots: (a) => (kept = a) });
  m.onOpen({ send() {}, close() {}, end() {} });
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str('Eve');
  const ses = m.onOpen({ send() {}, close() {}, end() {} });
  m.onMessage(ses, w.bytes().slice());
  for (let i = 0; i < 40; i++) m.update();
  const bots = [...m.players.values()].filter((p) => p.bot), riley = bots.find((p) => NAMES.indexOf(p.bot.who) % 2), dana = bots.find((p) => !(NAMES.indexOf(p.bot.who) % 2)); // (whoever of the known has come, and of the others)
  check('a bot starts at level 1, or where it got to', pvpInfo(dana.pvp).level === 1 && riley.pvp === 50000 && pvpInfo(riley.pvp).level > 1, `${dana.pvp} ${riley.pvp}`);
  m.match.reward(dana, 300, 0);
  m.bots.bank();
  check('...earns as a person does, and it is kept', dana.pvp === 300 && kept?.[dana.bot.who] === 300 && !kept[riley.bot.who], JSON.stringify(kept));
  m.bots.bank();
  check('...once', dana.bot.earned === 0);
}

// ---- the switches
const POW = ['god', 'noclip', 'wallhack', 'aimbot', 'endless'];
for (const k of POW) chat(bob, `/${k} on`);
g.setAdminPower(bob, 'aimbot', true);
check('nobody but an admin turns anything on', POW.every((k) => !bob[k] && !bob.state[k]));
ann.admin = true;
check('an admin starts with everything off', POW.every((k) => !ann[k]));
for (const k of POW) chat(ann, `/${k} on`);
check('...and turns on what they like', POW.every((k) => ann[k] === true && ann.state[k] === 1));
const xp = ann.pvp;
g.creditPvp(ann, 100);
check('an admin earns with one on, as anybody does', ann.pvp === xp + 100, ann.pvp - xp);
ann.state.mags[0] = 2;
run(0.1);
check('endless: the magazine is full again before it is out', ann.state.mags[0] === WEAPONS[ann.state.weapons[0]].mag, ann.state.mags[0]);
chat(ann, '/kill');
run(TDM.RESPAWN + 0.5);
check('...still on in the next life', ann.alive && ann.state.wallhack === 1 && ann.state.god === 1);
ann.admin = false;
g.armAdminPowers(ann);
check('somebody whose admin is taken away loses all of it', POW.every((k) => !ann[k] && !ann.state[k]));
ann.admin = true;
g.creditPvp(ann, 100);
check('...and with them off', ann.pvp === xp + 200, ann.pvp - xp);
// ---- what goes on a gun (shared/attach.js)
{
  const bits = packParts({ optic: 3, muzzle: 2, grip: 1, mag: 2 });
  const got = (done) => unpackParts(allowed({ gun: 0, parts: bits }, 50, { ids: new Set(done), own: new Set(['grip1']) }).parts);
  check('nothing on a gun that is neither bought nor earned, whatever the level', allowed({ gun: 0, parts: bits }, 50, { ids: null, own: new Set() }).parts === 0);
  check('each by itself: bought, or given for that gun\'s own kills', JSON.stringify(got(['g_ak47_15', 'g_m4a1_60'])) === JSON.stringify({ optic: 0, muzzle: 2, grip: 1, mag: 0 }));
  check('a gun has what it comes with', unpackParts(allowed({ gun: 1 }, 1).parts).muzzle === 1 && unpackParts(allowed({ gun: 0 }, 1).parts).optic === 1);
  check('what does not go on a gun does not', allowed({ gun: 3, parts: packParts({ optic: 0, muzzle: 1, grip: 2, mag: 2 }) }, 999).parts === 0);
  const def = WEAPONS[GUNS[0].gun], on = { slot: 0, vx: 0, vz: 0, recoil: 8, onGround: 1, crouch: 0, fit: 0 };
  check('an extended magazine holds more, a fast one fewer and goes in sooner', magOf(def, packParts({ mag: 2 })) === 40 && magOf(def, packParts({ mag: 1 })) === 24 && partsFx(packParts({ mag: 1 })).reload < 1);
  check('a compensator holds the climb down', shotClimb({ ...on, parts: packParts({ muzzle: 2 }) }, def, true) < shotClimb({ ...on, parts: 0 }, def, true) * 0.8);
  check('...on the gun it is on, not on the sidearm', shotClimb({ ...on, slot: 1, parts: packParts({ muzzle: 2 }) }, def, true) === shotClimb({ ...on, slot: 1, parts: 0 }, def, true));
  check('everything but the red dot costs something', Object.values(PARTS).flat().every((p) => !p.kills || p.name === 'Red dot' || Object.entries(p.fx).some(([k, v]) => (k === 'mag' || k === 'dmg' ? v < 1 : v > 1))));
}
chat(ann, '/gun hunting_rifle');
check('/gun puts one in their hands, loaded', ann.state.weapons[0] === ITEM.HUNTING_RIFLE && ann.state.mags[0] === WEAPONS[ITEM.HUNTING_RIFLE].mag);
chat(ann, '/round 2');
check('/round loads any of them', ann.round === 2);
chat(ann, '/level 10');
check('/level sets the rank', g.match && ann.pvp > 0 && allowed({ round: 3 }, 10).round === 3);
bob.tdm.guard = 0;
chat(ann, '/wipeout');
check('/wipeout: the other side falls', !bob.alive && ann.alive);
chat(ann, '/endmatch');
check('/endmatch ends it', g.match.over > 0);
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
