// Conquest (map 6: shared/front.js, server/conquest.js), and what a match's guns, blasts and cars do to its walls (shared/breach.js):
// the flags can all be got to, are taken and bleed the other side; a helicopter flies; a car goes through a wall and over whoever is
// behind it; both ends of a match have the same holes, and a new one starts whole. The slide (shared/playersim.js) too.
import { Game } from '../server/game.js';
import { createFront } from '../shared/front.js';
import { createArena } from '../shared/arena.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { CQ, NOBODY, FLAG_NAMES } from '../shared/conquest.js';
import { ITEM, WEAPONS } from '../shared/defs.js';
import { BTN, CMD_DT, SLOT_PRIMARY } from '../shared/constants.js';
import { C2S, PROTOCOL_VERSION, S2C, VACT, Writer } from '../shared/protocol.js';
import { breach, breachOf, mend, pierce } from '../shared/breach.js';
import { VEH } from '../shared/vehicles.js';
import { COL, makeBox, raycastWorld } from '../shared/collision.js';
import { simulatePlayer, createPlayerState } from '../shared/playersim.js';
import { STYLES } from '../server/bothands.js';

let bad = 0;
const check = (name, ok, info = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`);
  if (!ok) bad++;
};
const told = [];
const g = new Game({ seed: 4242, startAct: WORLD.FRONT, mode: MODE.CONQUEST, bots: 0, maxPlayers: 48, log: () => {} });
const session = g.onOpen({ send: (b) => told.push(b.slice()), close() {}, end() {} });
const w0 = new Writer(96);
w0.u8(C2S.JOIN);
w0.u8(PROTOCOL_VERSION);
w0.str('Ann');
g.onMessage(session, w0.bytes().slice());
const ann = [...g.players.values()].find((p) => p.name === 'Ann');
const run = (s, each) => {
  for (let i = 0; i < s * 20; i++) {
    each?.();
    g.update();
  }
};
run(2);
const M = g.match;
const F = g.world.front;
const team = (t) => [...g.players.values()].filter((p) => p.team === t);
check('twenty-four a side, one of them her', team(0).length === CQ.SIDE && team(1).length === CQ.SIDE, `${team(0).length} v ${team(1).length}`);
check('she is told of the flags and of the walls', told.some((b) => b[0] === S2C.FRONT) && told.some((b) => b[0] === S2C.BREACHES));
check('three flags indoors, two in the tunnels', F.flags.filter((f) => f.under).length === 2 && F.flags.every((f) => f.under || (raycastWorld(g.world, f.x, f.y + 1.5, f.z, 0, 1, 0, 14).t >= 0)));
const far = (t) => F.flags.map((_, k) => Math.round(M.trek(k, F.bases[t].spawns[3].x, F.bases[t].spawns[3].z, false)));
const [a, b] = [far(0), far(1).reverse()];
check('every flag can be walked to from either base', [...a, ...b].every(Number.isFinite), `${a} | ${b}`);
const jet = F.flags.find((f) => f.up);
check('the jet stands on its wheels, and its cabin is walked up to', jet && jet.y > g.world.arena.level + 3.9 && jet.spawns.length >= 6 && jet.spawns.every((s) => Math.abs(s.y - jet.y) < 0.2));
{
  // from the hall, on foot, by the bridge: the only way in there is
  const R = M.routes, k = F.flags.indexOf(jet), from = [505, -142];
  check('...by the one bridge from the hall', R.dist(k, ...from) < 75 && R.dist(k, 457, -120) > R.dist(k, ...from) + 25, `${R.dist(k, ...from)} m, ${R.dist(k, 457, -120)} m from under its wing`);
}
check('...and neither side has the shorter way', Math.abs(a.reduce((x, y) => x + y) - b.reduce((x, y) => x + y)) < 90);
const roles = (t) => new Set(team(t).filter((p) => p.bot).map((p) => p.bot.role));
check('they do not all play the same', roles(0).size >= 5 && roles(1).size >= 5 && [...roles(0)].every((r) => STYLES[r]), [...roles(0)].join(' '));

// ---- a flag (the bots held off)
const stop = () => {
  for (const p of g.players.values()) if (p.bot && p.alive) Object.assign(p.state, { x: -300 - p.id * 3, z: 300, y: g.world.heightAt(-300 - p.id * 3, 300), vx: 0, vz: 0 }), (p.tdm.guard = g.time + 1); // (nobody to be shot at)
};
const put = (p, x, y, z) => {
  Object.assign(p.state, { x, y, z, vx: 0, vy: 0, vz: 0 });
  g.fillHistory(p);
};
run(0.2);
for (const f of M.flags) Object.assign(f, { owner: NOBODY, take: 0 });
const f = F.flags[1];
run(CQ.TAKE + 1, () => {
  stop();
  put(ann, f.x + 1, f.y, f.z);
});
check(`she takes ${FLAG_NAMES[1]} by standing on it`, M.flags[1].owner === ann.team);
put(ann, f.x + 1, g.world.arena.level, f.z);
M.raise(0.2);
check('...but not from the floor above it', M.flags[1].on[ann.team] === 0);
const t0 = [...M.score];
run(CQ.BLEED * 3 + 0.5, stop);
check('a flag held bleeds the other side and not hers', M.score[1 - ann.team] <= t0[1 - ann.team] - 2 && M.score[ann.team] === t0[ann.team], `${t0} -> ${M.score}`);
M.spawnAt(ann, 1);
const at = M.place(ann);
check('she can come back on it, down there', Math.hypot(at.x - f.x, at.z - f.z) < 12 && at.y < g.world.arena.level - 3);

// ---- the helicopter
const drive = (btn, s, yaw = null) => run(s, () => {
  stop();
  for (let i = 0; i < 3; i++) {
    ann.cmdQueue.push({ seq: (ann.seqT = ((ann.seqT || 900) + 1) & 0xffff), buttons: btn, yaw: yaw ?? ann.state.yaw, pitch: 0, slot: 255, hash: -1, renderTick: g.tick & 0xffff, renderFrac: 0 });
  }
});
// (there is nothing to drive on this map any more: the two for these are put down at her base by hand)
check('no vehicles at the airport', M.rides.length === 0 && !g.vehicles.list.length);
{
  const s = F.bases[ann.team].spawns;
  M.rides = [[VEH.HELI, s[20]], [VEH.CAR, s[3]]].map(([vk, at]) => ({ at: { vk, x: at.x, z: at.z, yaw: at.yaw }, team: ann.team, e: null, t: 0, left: 0 }));
  for (const r of M.rides) M.park(r);
}
const heli = M.rides.find((r) => r.team === ann.team && r.at.vk === VEH.HELI).e;
run(0.2, stop);
put(ann, heli.x + 2, heli.y, heli.z);
g.vehicles.act(ann, VACT.ENTER, heli.id);
check('she can get into the helicopter', ann.state.drive === heli.id);
const y0 = heli.y;
drive(BTN.JUMP, 4);
const y1 = heli.y;
drive(BTN.FWD, 4);
check('it goes up, and then ahead', y1 > y0 + 15 && Math.hypot(heli.vx, heli.vz) > 15, `${(y1 - y0).toFixed(1)} m, ${Math.hypot(heli.vx, heli.vz).toFixed(1)} m/s`);
const pod = heli.pod;
drive(BTN.HORN, 0.6);
check('...and fires its rockets', heli.pod < pod && g.projectiles.length > 0);
g.vehicles.act(ann, VACT.EXIT, 0);
let vy = 0;
for (let k = 0; k < 90; k++) {
  drive(0, 0.1);
  vy = Math.min(vy, ann.state.vy);
}
check('out of it in the air, she comes down by parachute and lives', ann.alive && vy > -11 && vy < -5, `${vy.toFixed(1)} m/s`);
check('...and it does not', heli.removed || heli.state !== 1);

// ---- a car through a wall
const B = breachOf(g.world);
const free = (x, z, r) => !g.world.staticGrid.query(x, z, r, []).some((c) => {
  if (c.flags & COL.NOBLOCK || c.y1 < g.world.arena.level + 0.3 || c.y0 > g.world.arena.level + 1.6) return false;
  const dx = x - c.x, dz = z - c.z;
  return Math.hypot(Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz)) < r;
});
let hit = null;
B.walls.some((q, i) => {
  const p = q.part;
  if (q.gone || p.y - p.sy / 2 > g.world.arena.level + 0.1 || p.sy < 2.4 || Math.max(p.sx, p.sz) < 2.6 || Math.abs(p.x) > 900) return false;
  const c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0);
  const [nx, nz] = p.sx >= p.sz ? [s, c] : [c, -s];
  for (const k of [1, -1]) {
    let ok = true;
    for (let d = 1.6; d < 6 && ok; d += 0.8) ok = free(p.x + nx * k * d, p.z + nz * k * d, 1.05) && Math.abs(g.world.heightAt(p.x + nx * k * d, p.z + nz * k * d) - g.world.arena.level) < 0.2;
    for (let d = 1.5; d < 3.6 && ok; d += 1) ok = free(p.x - nx * k * d, p.z - nz * k * d, 1.1);
    if (ok) return (hit = { i, p, nx: nx * k, nz: nz * k });
  }
  return false;
});
check('there is a wall to drive at', !!hit, hit && `${hit.p.mat} ${hit.p.x.toFixed(0)},${hit.p.z.toFixed(0)}`);
if (hit) {
  const car = M.rides.find((r) => r.team === ann.team && r.at.vk === VEH.CAR && r.e && !r.e.removed).e;
  g.vehicles.unpark(car);
  Object.assign(car, { x: hit.p.x + hit.nx * 4.4, z: hit.p.z + hit.nz * 4.4, vx: -hit.nx * 14, vz: -hit.nz * 14, y: g.world.arena.level, yaw: Math.atan2(hit.nx, hit.nz) });
  put(ann, car.x + 1.4, car.y, car.z);
  g.vehicles.sit(ann, car, 0);
  const foe = team(1 - ann.team).find((p) => p.alive);
  let past = false;
  const log = B.log.length;
  run(4, () => {
    stop();
    if (foe.alive) {
      put(foe, hit.p.x - hit.nx * 2.4, g.world.arena.level, hit.p.z - hit.nz * 2.4);
      foe.tdm.guard = 0;
    }
    for (let i = 0; i < 3; i++) ann.cmdQueue.push({ seq: (ann.seqT = (ann.seqT + 1) & 0xffff), buttons: past ? BTN.JUMP : BTN.FWD, yaw: 0, pitch: 0, slot: 255, hash: -1, renderTick: g.tick & 0xffff, renderFrac: 0 });
    if ((car.x - hit.p.x) * hit.nx + (car.z - hit.p.z) * hit.nz < -2) past = true;
  });
  check('a car at speed goes through it', past && B.log.length > log && B.walls[hit.i].gone);
  check('...and over whoever is behind it, which is her kill', !foe.alive && ann.kills > 0);
}

// ---- both ends have the same holes
g.combat.explode(F.flags[0].x + 4, g.world.arena.level + 1, F.flags[0].z, 5.5, { zombies: 1, weapon: ITEM.RPG, owner: ann });
const twin = createFront(4242);
for (const e of B.log) breach(twin, e);
const print = (w) => [...breachOf(w).walls.map(({ col: c, gone }) => (gone ? '-' : [c.x, c.z, c.y0, c.y1, c.hx, c.hz].map((v) => v.toFixed(4)).join())), ...[...w.breach.gone].map((p) => w.props.indexOf(p)).sort()].join('|');
check('the same log makes the same world', B.log.length > 2 && print(twin) === print(g.world), `${B.log.length} entries`);
mend(twin);
const whole = createFront(4242);
check('...and undone it is as it was built', print(twin) === print(whole) && twin.breach.walls.length === breachOf(whole).walls.length);

// ---- through walls
{
  const w = createArena(4);
  const near = (mat, thick) => ({ flags: 1, tag: mat, type: 0, x: 0, z: -5, y0: 0, y1: 3, hx: 2, hz: thick / 2, c: 1, s: 0, r: 2.1, id: 0 });
  const go = (mat, thick, gun) => pierce(w, 0, 1.5, 0, 0, 0, -1, 5 - thick / 2, near(mat, thick), WEAPONS[gun])?.keep ?? 0;
  const [plank, tin, brick, wall] = [go('planks', 0.1, ITEM.AK47), go('tin', 0.06, ITEM.AK47), go('brick', 0.22, ITEM.AK47), go('concrete', 0.4, ITEM.AK47)];
  check('a rifle round goes through planks and tin, slowed by brick, stopped by concrete', plank > 0.7 && tin > 0.6 && brick > 0.2 && brick < 0.6 && wall === 0, [plank, tin, brick, wall].map((v) => v.toFixed(2)).join(' '));
  check('...a pistol round less well, and buckshot not through brick', go('planks', 0.1, ITEM.PISTOL) < plank && go('brick', 0.22, ITEM.SHOTGUN) === 0);
}

// ---- the slide
{
  const w = createArena(4);
  const s = createPlayerState();
  Object.assign(s, { x: w.arena.spawns[0][3].x, z: w.arena.spawns[0][3].z, y: w.arena.level, weapons: [ITEM.AK47, ITEM.PISTOL, ITEM.KNIFE, 0, 0], slot: SLOT_PRIMARY });
  const yaw = w.arena.spawns[0][3].yaw;
  const go = (n, btn) => {
    let top = 0;
    for (let i = 0; i < n; i++) {
      simulatePlayer(s, { buttons: btn, yaw, pitch: 0, slot: 255 }, w, null, CMD_DT);
      top = Math.max(top, Math.hypot(s.vx, s.vz));
    }
    return top;
  };
  const ranAt = go(40, BTN.FWD | BTN.SPRINT);
  const slid = go(8, BTN.FWD | BTN.SPRINT | BTN.CROUCH);
  check('crouch at a run is a slide, faster than the run and low', slid > ranAt + 1 && s.slideT > 0 && s.crouch === 1, `${ranAt.toFixed(1)} -> ${slid.toFixed(1)} m/s`);
  go(70, BTN.FWD | BTN.SPRINT | BTN.CROUCH);
  check('...that runs out into a crouch', s.slideT <= 0 && Math.hypot(s.vx, s.vz) < 3);
  // over a wall as high as the chest with jump held, and not over one twice their height
  const over = (h) => {
    const at = { x: s.x, y: s.y, z: s.z };
    const wall = makeBox(s.x - Math.sin(yaw) * 2, s.z - Math.cos(yaw) * 2, s.y, s.y + h, 3, 0.3, yaw);
    w.structGrid.add(wall);
    s.stamina = 100;
    for (let i = 0; i < 70; i++) simulatePlayer(s, { buttons: BTN.FWD | (i > 6 ? BTN.JUMP : 0), yaw, pitch: 0, slot: 255 }, w, null, CMD_DT);
    w.structGrid.remove(wall);
    const went = Math.hypot(s.x - at.x, s.z - at.z);
    Object.assign(s, at, { vx: 0, vy: 0, vz: 0, onGround: 1 });
    return went;
  };
  const low = over(1.1), high = over(3.4);
  check('jump at a low wall goes over it, at a high one does not', low > 3 && high < 2, `${low.toFixed(1)} m, ${high.toFixed(1)} m`);
}

// ---- the end of it
M.pay(1, 999);
check('a side with no tickets left has lost', M.over > 0 && M.won === 0);
run(2);
run(M.over + 1); // (its replays first: server/replay.js)
check('...and the next match starts whole, on the same ground', !M.over && M.score[0] > CQ.TICKETS - 10 && breachOf(g.world).log.length < 3 && M.flags.length === 5);
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
