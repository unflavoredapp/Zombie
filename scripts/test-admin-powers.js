// An admin plays a match like anybody else until they turn a power on. /god off and /noclip off turn them off, damage respects god,
// and noclip walks through a wall the same body cannot cross with it off.
import { Game } from '../server/game.js';
import { createPlayerState, simulatePlayer } from '../shared/playersim.js';
import { BTN, CMD_DT } from '../shared/constants.js';
import { makeBox, COL } from '../shared/collision.js';

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ` ${detail}`}`);
}

const game = new Game({ seed: 7, dayLength: 600, log: () => {} });
game.startGame();
const session = { conn: { user: { isAdmin: true }, send() {}, slot: 0 }, ip: 'test' };
const p = game.createPlayer(session, 'Admin');
p.admin = true;
p.arriving = null;
game.armAdminPowers(p);
game.spawnHuman(p);
p.arriving = null;
check('an admin starts a match like anybody else: no god, no noclip', !p.god && !p.noclip && !p.state.god && !p.state.noclip);
game.debugCommand(p, ['god', 'on']);
game.debugCommand(p, ['noclip', 'on']);
check('...and turns them on for themselves', p.state.god === 1 && p.state.noclip === 1);

const hp = p.hp;
game.damagePlayer(p, 40, { kind: 0 });
check('god mode ignores damage', p.hp === hp && p.alive);

game.debugCommand(p, ['god', 'off']);
check('/god off clears the switch', !p.god && p.state.god === 0);
p.tdm.guard = 0;
game.damagePlayer(p, 15, { kind: 0 });
check('with god off, damage lands', p.hp < hp);

game.debugCommand(p, ['god', 'on']);
game.killPlayer(p, { kind: 0 });
check('god mode stops a death', p.alive);
game.killPlayer(p, { kind: 0, force: true });
check('/kill still ends a god body', !p.alive);

// noclip: a wall across the path
const world = game.world;
const s = createPlayerState();
s.x = 0;
s.z = 0;
s.y = world.heightAt(0, 0);
s.yaw = 0; // forward is -Z
const wall = makeBox(0, -1.2, s.y - 1, s.y + 3, 4, 0.4, 0, COL.STATIC);
world.colliderGrids[0].add(wall);
const before = s.z;
for (let i = 0; i < 30; i++) simulatePlayer(s, { seq: i, buttons: BTN.FWD, yaw: 0, pitch: 0, slot: 255 }, world, null, CMD_DT);
const blocked = s.z;
check('without noclip the wall stops them', blocked > before - 1.1, `z ${blocked.toFixed(2)}`);

s.x = 0;
s.z = 0;
s.y = world.heightAt(0, 0);
s.noclip = 1;
s.vx = s.vz = 0;
for (let i = 0; i < 30; i++) simulatePlayer(s, { seq: i, buttons: BTN.FWD, yaw: 0, pitch: 0, slot: 255 }, world, null, CMD_DT);
check('noclip walks through the wall', s.z < -1.6, `z ${s.z.toFixed(2)}`);

const y0 = s.y;
for (let i = 0; i < 20; i++) simulatePlayer(s, { seq: 40 + i, buttons: BTN.JUMP, yaw: 0, pitch: 0, slot: 255 }, world, null, CMD_DT);
check('noclip jump rises', s.y > y0 + 1, `y ${s.y.toFixed(2)}`);

game.debugCommand(p, ['noclip', 'off']);
check('/noclip off clears the switch', !p.noclip && p.state.noclip === 0);

// a later join keeps the choice
p.powersArmed = true;
p.god = false;
p.noclip = false;
game.armAdminPowers(p);
check('a later arm keeps god off', !p.god);
check('a later arm keeps noclip off', !p.noclip);

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log('admin powers ok');
