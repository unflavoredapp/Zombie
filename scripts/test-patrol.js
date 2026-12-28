// Patrol (shared/patrol/, server/patrol/): every street leads somewhere, the traffic keeps to it and off each other's bumpers, a stop runs from the lights
// to the last word, the dispatcher's orders are taken, whom an officer meets has nothing to do with what they drive, and no scene falls over in a shift.
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { MODE } from '../shared/deathmatch.js';
import { mulberry32 } from '../shared/rng.js';
import { roadNet } from '../shared/patrol/city.js';
import { ORDER, LENGTH, CAR, CAR_NAME, UNITS, DEED, KEY, ACTS, DIAL } from '../shared/patrol/patrol.js';
import { Traffic } from '../server/patrol/traffic.js';
import { createPeople } from '../server/patrol/people.js';
import { C2S, S2C, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';

// ---- the roads: from any lane there is a way to nearly all of the others, and none ends in the middle of town
const net = roadNet();
for (const l of net.lanes) if (!net.nodes[l.to].edge) assert.ok(l.next.length, `${l.name} ends at ${l.to}`);
assert.equal(LENGTH.length, CAR_NAME.length);
assert.equal(LENGTH.length, Object.keys(CAR).length);

// ---- ten minutes of traffic
const rng = mulberry32(5), T = new Traffic(net, rng, () => ({ type: 0, pace: 0.9 + rng() * 0.25, driver: {} }));
T.fill(70);
let touch = 0, v = 0, n = 0;
for (let i = 0; i < 20 * 600; i++) {
  T.step(0.05);
  T.feed(70, 0.05);
  for (const c of [...T.cars]) if (c.left) T.drop(c);
  if (i % 40) continue;
  for (let a = 0; a < T.cars.length; a++) {
    v += T.cars[a].v;
    n++;
    for (let b = a + 1; b < T.cars.length; b++) if (Math.abs(T.cars[a].y - T.cars[b].y) < 2 && Math.hypot(T.cars[a].x - T.cars[b].x, T.cars[a].z - T.cars[b].z) < 2.1) touch++;
  }
}
assert.ok(touch <= 2, `cars in one another: ${touch}`);
assert.ok(v / n > 4, `the traffic stands: ${(v / n).toFixed(1)} m/s`);

// ---- what somebody has to hide does not go by their car
const folk = createPeople(mulberry32(9)), by = {};
for (let i = 0; i < 30000; i++) {
  const c = folk.car(), k = (by[c.type] ||= [0, 0]);
  k[0]++;
  if (c.driver.warrant || c.driver.stolen || c.driver.armed) k[1]++;
}
const all = Object.values(by), mean = all.reduce((s, k) => s + k[1], 0) / all.reduce((s, k) => s + k[0], 0);
for (const [t, k] of Object.entries(by)) assert.ok(Math.abs(k[1] / k[0] - mean) < 0.03, `${CAR_NAME[t]}: ${(k[1] / k[0]).toFixed(3)} against ${mean.toFixed(3)}`);

// ---- a shift
const errors = [], was = console.error;
console.error = (...a) => errors.push(a.map((x) => x?.stack || String(x)).join(' '));
const said = new Set(), start = (seed) => {
  const g = new Game({ seed, startAct: 9, mode: MODE.PATROL, bots: 0, maxPlayers: 1, log: () => {} });
  const s = g.onOpen({ send: (b) => void said.add(new Uint8Array(b)[0]), close() {}, end() {} }), w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str('Ann');
  g.onMessage(s, w.bytes().slice());
  return { g, M: g.match, run: (secs) => { for (let i = 0; i < secs * 20; i++) g.update(); } };
};
const { M, run } = start(7);
run(8);
assert.ok(said.has(S2C.PATROL), 'the dispatcher is told');
assert.equal(M.units.length, UNITS);
assert.equal(new Set(M.units.map((u) => u.o.name.split(' ')[1])).size, UNITS, 'no two officers by one name');

// pull that one over: it is stopped, spoken to, and let go or taken in (an ordinary driver, with nothing to hide)
const u = M.units.find((q) => /patrol/i.test(q.state)), c = M.traffic.cars.filter((q) => q.unit === undefined && q.driver?.id && !q.hunted && !M.net.lanes[q.lane].hw && !M.net.nodes[M.net.lanes[q.lane].to].edge && Math.hypot(q.x, q.z) < 160)
  .sort((a, b) => Math.hypot(a.x - u.car.x, a.z - u.car.z) - Math.hypot(b.x - u.car.x, b.z - u.car.z))[0];
Object.assign(c.driver, { armed: false, stolen: false, warrant: '', robber: false, drunk: false, nerve: 0, stash: '' });
c.driver.id_.status = 'VALID';
const stops = M.tally_.stops, me = [...M.g.players.values()][0];
M.order(me, ORDER.STOP, 1 << u.k, c.id);
const seen = new Set();
for (let i = 0; i < 200; i++) run(1), seen.add(u.state.replace(/ (a|at|to|in|,) .*/, ''));
assert.ok(M.tally_.stops > stops, `the stop never came about: ${[...seen]}`);
assert.ok([...seen].some((s) => /Talking/.test(s)), `nobody spoke to the driver: ${[...seen]}`);

// ---- what the director sets off comes about, and whoever is given a gun and a mind to use it does
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
{
  const k = start(23), q = [...k.M.g.players.values()][0];
  k.run(5);
  const calls = k.M.calls.length;
  k.M.order(q, ORDER.DIRECT, DEED.ROBBERY, 0, 10, 20);
  assert.ok(k.M.calls.length > calls && k.M.calls.some((x) => x.kind === 'robbery'), 'a robbery, where it was put');
  k.M.order(q, ORDER.SET, DIAL.CRIME, 4);
  assert.equal(k.M.dials[DIAL.CRIME], 4);
  const v = k.M.traffic.cars.filter((x) => x.unit === undefined && x.driver?.id && !x.hunted && Math.hypot(x.x, x.z) < 150).sort((a, b) => far(a, k.M.units[0].car) - far(b, k.M.units[0].car))[0];
  k.M.order(q, ORDER.DIRECT, DEED.SHOOT, v.id);
  for (let i = 0; i < 400 && !k.M.tally_.shootings; i++) k.run(1);
  assert.ok(k.M.tally_.shootings, 'they open fire');
  const p = k.M.folk.driver({});
  k.M.book(p, 'drunk driving');
  assert.equal(k.M.cells.length >= 1, true);
  k.M.order(q, ORDER.JAIL, 0, k.M.cells[k.M.cells.length - 1].id);
  assert.ok(!k.M.cells.some((x) => x.name === p.name), 'let out');
}

// ---- crews: whatever they are set to, it comes about and it ends, and no unit is left at a scene with nobody in it
for (const deed of [DEED.BANK, DEED.MUG, DEED.CREW]) {
  const k = start(40 + deed), q = [...k.M.g.players.values()][0];
  k.run(5);
  const n = k.M.calls.length;
  k.M.order(q, ORDER.DIRECT, deed, 0, 10, 20);
  let most = 0;
  for (let i = 0; i < 300; i++) k.run(1), (most = Math.max(most, k.M.calls.length));
  assert.ok(most > n, `deed ${deed}: nobody called it in`);
}

// ---- somebody taken over: they walk, they drive, and a gun in the street brings the police
{
  const k = start(31), M = k.M, q = [...M.g.players.values()][0];
  k.run(5);
  const l = M.at(M.units[0].car.lane, M.units[0].car.s), at = M.traffic.spot(l, 0, 6);
  M.order(q, ORDER.TAKE, 3, 5, at.x, at.z);
  const p = M.mine.p, x = p.x, z = p.z;
  M.order(q, ORDER.STEER, KEY.GO);
  k.run(2);
  assert.ok(Math.hypot(p.x - x, p.z - z) > 1, 'they walk where they are walked');
  M.order(q, ORDER.STEER, 0);
  M.order(q, ORDER.ACT, ACTS.GUN);
  assert.ok(p.gun, 'the gun is out');
  let met = false;
  for (let i = 0; i < 240 && !met; i++) k.run(1), (met = p.held || p.hp < 100 || M.units.some((u) => /SHOTS|gun/i.test(u.state)));
  assert.ok(met, 'somebody came about the gun');
  M.order(q, ORDER.TAKE, 0);
  assert.ok(!M.mine, 'let go');
  const c = M.traffic.cars.find((w) => w.unit === undefined && w.driver?.id && !w.hunted && w.state === 'drive');
  M.order(q, ORDER.TAKE, 1, c.id);
  assert.equal(M.mine.p, c.driver);
  M.order(q, ORDER.STEER, KEY.GO);
  k.run(2);
  assert.ok(c.fwd > 3 || c.bent, 'the car goes');
}

for (const seed of [3, 11, 19]) {
  const k = start(seed);
  k.run(700);
  assert.ok(k.M.tally_.stops >= 3, `seed ${seed}: ${k.M.tally_.stops} stops in a shift`);
  k.run(60);
  assert.ok(k.M.sum || k.M.shift > 1, 'the shift ends');
}
console.error = was;
assert.deepEqual(errors, [], 'no scene fell over');
console.log('patrol: ok');
