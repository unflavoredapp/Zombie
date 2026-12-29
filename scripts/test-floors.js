// The second storey of the matches' maps, the glass in their windows and the walls that come down (shared/arena.js world.arena.up,
// shared/breach.js, server/floornav.js, server/lifts.js, server/breach.js).
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { MODE } from '../shared/deathmatch.js';
import { breachOf, broken, panesOn, POWER } from '../shared/breach.js';
import { groundAt } from '../shared/collision.js';
import { Writer, C2S, PROTOCOL_VERSION } from '../shared/protocol.js';

let bad = 0;
const ok = (what, yes, more = '') => {
  console.log(`${yes ? 'ok  ' : 'FAIL'}  ${what}${yes ? '' : ' ' + JSON.stringify(more)}`);
  if (!yes) bad++;
};
for (const [seed, startAct, mode] of [[77, WORLD.BOMB, MODE.BOMB], [76, WORLD.BOMB, MODE.BOMB], [77, WORLD.TAGS, MODE.TAGS]]) {
  const g = new Game({ seed, startAct, mode, bots: 0, maxPlayers: 16, log: () => {} });
  const s = g.onOpen({ send() {}, close() {}, end() {} }), w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str('Ann');
  g.onMessage(s, w.bytes().slice());
  for (let i = 0; i < 40; i++) g.update();
  const { world } = g, A = world.arena, U = A.up, F = g.floors, name = A.name;
  ok(`${name}: it has an upstairs`, F.ready());
  // every flight walks up from the ground to it
  for (const f of U.stairs) {
    let y = A.level, most = 0;
    const L = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    for (let t = 0; t <= L; t += 0.05) {
      const h = groundAt(world, f.a[0] + ((f.b[0] - f.a[0]) * t) / L, f.a[1] + ((f.b[1] - f.a[1]) * t) / L, y, 0.2);
      most = Math.max(most, Math.abs(h - y));
      y = h;
    }
    ok(`${name}: the flight at ${f.a.map((q) => q.toFixed(0))} goes up`, Math.abs(y - U.y) < 0.1 && most < 0.45, [y - A.level, most]);
    ok(`${name}: ...and is come to from the ground`, !g.nav.isBlocked(...f.a), f.a);
  }
  const field = (x, z) => ((F.made = 0), F.field(F.cell(x, z)));
  const tops = F.ports.map((p) => field(...p.b));
  for (const [x, z] of U.spots) ok(`${name}: ${x}, ${z} upstairs is walked to`, !F.isBlocked(x, z) && tops.some((d) => d[F.cell(x, z)] < 90), x);
  // nothing opens the map's own border
  const out = breachOf(world).walls.filter((q) => Math.abs(q.part.x) > A.hx - 0.9 || Math.abs(q.part.z) > A.hz - 0.9);
  ok(`${name}: the walls round it stand`, !out.length, out.length);
  // a grenade opens a wall, upstairs and down
  for (const y of [A.level, U.y]) {
    const q = breachOf(world).walls.find((v) => !v.glass && !v.gone && Math.abs(v.part.y - v.part.sy / 2 - y) < 0.3 && v.part.sy > 2.4 && Math.max(v.part.sx, v.part.sz) > 2.5);
    ok(`${name}: a grenade opens a wall at ${(y - A.level).toFixed(1)} m`, !!q && broken(world, q.part.x, y + 0.5, q.part.z, POWER.GRENADE).walls.length > 0);
  }
  // bullets wear a wall through: a piece as big as a head falls out of it, and no more of it
  {
    const B = breachOf(world), q = B.walls.find((v) => !v.glass && !v.gone && v.part.mat !== 'concrete_pale' && v.part.sy > 2.4 && Math.max(v.part.sx, v.part.sz) > 2.5), left = B.walls.length;
    let n = 0;
    while (!q.gone && n < 60) n++, g.breaches.shot(q.col, 36, null, q.part.x, q.part.y, q.part.z);
    ok(`${name}: a burst knocks a piece out of a wall`, q.gone && n > 5 && n < 20, n);
    ok(`${name}: ...and the rest of it stands`, B.walls.length === left + 4, B.walls.length - left);
    g.breaches.reset();
  }
  // glass: a line through a pane takes it out, and marks whoever did it for the other side
  const P = breachOf(world).panes, one = P[0], ann = [...g.players.values()].find((p) => !p.bot), foe = [...g.players.values()].find((p) => p.bot && g.match.enemies(p, ann) && p.alive);
  ok(`${name}: it has windows`, P.length > 10, P.length);
  ann.alive = true;
  Object.assign(ann.state, { x: one.x, y: one.y - 1, z: one.z + 9 });
  Object.assign(foe.state, { x: one.x, y: one.y - 1, z: one.z - 9 });
  foe.bot.foe = 0;
  foe.bot.last = null;
  const d = [one.nx, one.nz];
  g.breaches.glass(ann, one.x - d[0] * 2, one.y, one.z - d[1] * 2, d[0], 0, d[1], 4);
  ok(`${name}: a shot takes a pane out`, one.w.gone);
  ok(`${name}: ...and their bots know of it`, foe.bot.last?.heard && Math.abs(foe.bot.last.x - ann.state.x) < 0.01);
  let n = 0;
  panesOn(world, one.x - d[0] * 2, one.y, one.z - d[1] * 2, d[0], 0, d[1], 4, () => n++);
  ok(`${name}: ...once`, n === 0);
  g.breaches.reset();
  ok(`${name}: and it is in again for the next match`, !one.w.gone);
  // a lift takes who stands in it to the other floor, and back
  for (const l of U.lifts) {
    Object.assign(ann.state, { x: l.x, y: l.low, z: l.z, vx: 0, vz: 0 });
    ann.rode = undefined;
    for (let i = 0; i < 60; i++) {
      ann.alive = true;
      g.lifts.update(0.05);
    }
    ok(`${name}: the lift at ${l.x} goes up`, Math.abs(ann.state.y - l.top) < 0.1, ann.state.y);
  }
}
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
