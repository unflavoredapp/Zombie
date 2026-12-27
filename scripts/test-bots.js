// Bots (server/bots.js), on the Game itself, on the island and at the airport: a game made with them has them once
// somebody plays, and no longer; they take no seat; they keep up with whoever they follow, through the terminal and down
// into the station; they shoot what comes and get people back up; they pick nothing up; a deploy brings them back.
// usage: node scripts/test-bots.js
import { randomUUID } from 'node:crypto';
import { Game } from '../server/game.js';
import { C2S, PROTOCOL_VERSION, LEFT_CODE, ENT, Writer } from '../shared/protocol.js';
import { PHASE } from '../shared/constants.js';

import { WORLD } from '../shared/acts.js';
import { MOUTHS } from '../shared/airport/layout.js';
import { envelope, encode, decode } from '../server/handoff.js';
import { groundAt } from '../shared/collision.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${ok ? '' : detail}`);
};
const make = (o = {}) => new Game({ log: () => {}, seed: 5, maxPlayers: 4, dayLength: 6000, ...o });
function join(game, name) {
  const session = game.onOpen({ ip: name, send() {} });
  const w = new Writer(64);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str(name);
  w.str(randomUUID());
  game.onMessage(session, w.bytes());
  return { session, p: session.player };
}
const run = (game, s, each = () => {}) => {
  for (let i = 0; i < s * 20; i++) {
    each(i);
    game.update();
  }
};
const bots = (g) => [...g.players.values()].filter((p) => p.bot);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const put = (g, p, x, z, y = 200) => {
  Object.assign(p.state, { x, z, y: groundAt(g.world, x, z, y, 0.3), vx: 0, vy: 0, vz: 0 });
  p.selfSync = true;
};
const spread = (g, p) => bots(g).map((b) => (b.alive ? dist(b, p).toFixed(0) : 'dead')).join(' ');

{
  const g = make({ bots: 5 });
  run(g, 3);
  check('nobody in it: no bots', bots(g).length === 0);
  const a = join(g, 'ann');
  run(g, 3);
  check('five bots once somebody plays', bots(g).length === 5, bots(g).length);
  check('they take no seat', g.humanSeats() === 1);
  for (const n of ['bob', 'cat', 'dan']) join(g, n);
  check('all four seats can be taken by people', g.humanSeats() === 4, g.humanSeats());
  const e = join(g, 'eve');
  check('...and no more than four', !e.p);
  a.p.god = true;
  // the dead come: they are shot
  put(g, a.p, a.p.x, a.p.z);
  const at = { x: a.p.x, z: a.p.z };
  for (let k = 0; k < 10; k++) g.zm.spawn(0, at.x + 16 * Math.sin(k), at.z + 16 * Math.cos(k));
  const before = g.zombies.length;
  run(g, 25);
  const dead = bots(g).reduce((n, b) => n + b.kills + b.zkills, 0);
  check('they put the dead down', dead >= 5, `${dead} kills, ${before} -> ${g.zombies.length}`);
  // one goes down: a bot gets them up
  a.p.god = false;
  a.p.state.god = 0;
  for (const z of [...g.zombies]) if (dist(z, a.p) < 60) g.zm.remove?.(z) ?? (z.hp = 0);
  g.goDown(a.p);
  check('down', a.p.downed);
  run(g, 20);
  check('a bot gets a survivor back up', !a.p.downed && a.p.alive, JSON.stringify({ downed: a.p.downed, alive: a.p.alive, d: spread(g, a.p) }));
  // nothing the team finds is taken
  const b = bots(g)[0];
  const inv = JSON.stringify(b.inv);
  const it = g.spawnItem(24, 5, b.x, b.y, b.z, { permanent: true });
  run(g, 1);
  check('they pick nothing up', !it || !it.removed, inv);
  // a deploy
  const env = decode(encode(envelope(g)));
  check('a save holds the people and no bot', env.game.players.length === 4 && !env.game.players.some((q) => /BOT/.test(q.name)), env.game.players.map((q) => q.name).join());
  const g2 = make({ bots: 5, restore: env });
  g2.thawAt = 0; // (it stands still until somebody is back: let go here)
  run(g2, 3);
  check('...and the game made of it has its bots again', bots(g2).length === 5 && g2.humanSeats() === 4, `${bots(g2).length} ${g2.humanSeats()}`);
  // everybody goes: so do they
  for (const s of [...g.sessions]) g.onClose(s, LEFT_CODE);
  check('they do not hold a game open', g.players.size === 0 && g.phase === PHASE.WAITING, `${g.players.size} ${g.phase}`);
  run(g, 2);
  const c = join(g, 'fay');
  run(g, 3);
  check('...and are there for the next player', !!c.p && bots(g).length === 5);
}
{
  const g = make({ bots: 6, startAct: WORLD.AIRPORT });
  const { p } = join(g, 'ann');
  run(g, 3);
  check('the airport: a game on it, day 3, six bots, crates', g.world.kind === 3 && g.day === 3 && bots(g).length === 6 && g.all.some((e) => e.kind === ENT.CRATE), `${g.world.kind} ${g.day}`);
  check('...with vehicles', g.vehicles.list.length > 5, g.vehicles.list.length);
  p.god = true;
  p.state.god = 1;
  for (const b of bots(g)) b.god = b.state.god = true; // (whether they keep up is what is asked here, not whether the walk kills one)
  const t0 = performance.now();
  g.handleChat(p, 'bots follow'); // (all of them with her: said in chat, as anybody says it)
  // a walk: the drive, the ticket hall, through security, out to a concourse - and then down to the trains
  const m = MOUTHS.station;
  const stops = [[640, -218], [540, -120], [512, -120], [487, -160], [488.8, -200], [500, -240]];
  let from = { x: p.x, z: p.z };
  const walk = (pts, y) => {
    for (const [x, z] of pts) {
      const n = Math.ceil(Math.hypot(x - from.x, z - from.z) / 0.22);
      for (let i = 1; i <= n; i++) {
        put(g, p, from.x + ((x - from.x) * i) / n, from.z + ((z - from.z) * i) / n, y ?? 7.4);
        if (g.world.mine.inHole(p.x, p.z) || p.under) p.state.y = g.world.mine.floorOf(p.x, p.z);
        p.under = !!g.mineNav?.under(p);
        g.update();
      }
      from = { x, z };
    }
  };
  walk(stops);
  run(g, 25);
  check('they keep up through the terminal', bots(g).filter((b) => b.alive && dist(b, p) < 14).length >= 5, spread(g, p));
  // (by the station's own mouth)
  from = { x: m.x - m.d[0] * 5, z: m.z - m.d[1] * 5 };
  // (the drive cleared first: this is about the way down, not the fight for it)
  const clear = (r) => {
    for (const z of [...g.zombies]) if (dist(z, p) < r) {
      g._listRemove(g.zombies, z);
      g.removeEntity(z);
    }
  };
  put(g, p, from.x, from.z, 7.4);
  clear(90);
  run(g, 16);
  const near = bots(g).filter((b) => b.alive && dist(b, p) < 30).length;
  const n = 200;
  for (let i = 1; i <= n; i++) {
    const s = -5 + (i / n) * 45;
    const x = m.x + m.d[0] * s;
    const z = m.z + m.d[1] * s;
    Object.assign(p.state, { x: x + m.d[1] * -1.4 * (s > 20 ? 1 : 0), z: z + m.d[0] * 1.4 * (s > 20 ? 1 : 0), y: s > 0 ? g.world.mine.floorOf(x, z) : groundAt(g.world, x, z, 7.4, 0.3) });
    g.update();
  }
  run(g, 25);
  check('they follow down into the station', bots(g).filter((b) => b.alive && b.under && dist(b, p) < 16).length >= 4, `${near} near at the top; ${bots(g).map((b) => `${b.alive ? '' : 'dead '}${b.under ? 'under' : 'up'} ${dist(b, p).toFixed(0)}`)}`);
  // a day's work: a building picked, shut and stocked, things searched, a part brought home or on its way
  clear(150);
  put(g, p, 700, -215, 7.4);
  clear(60);
  g.handleChat(p, 'bots work');
  const open0 = g.caches.filter((c) => c.state).length;
  let carried = 0;
  run(g, 200, (i) => {
    if (i % 20 === 0 && bots(g).some((b) => b.inv.some((it) => it && g.sup.items.includes(it.item)))) carried++;
  });
  const base = g.bots.jobs.base;
  check('they pick a building and shut it', !!base && base.shut, base && JSON.stringify(base.todo.map((q) => q.type)));
  check('...with a bench, a fire and spikes', g.structures.length >= 6, g.structures.length);
  check('they search and scavenge', g.caches.filter((c) => c.state).length > open0 + 8 && g.bots.jobs.have(24) >= 0, g.caches.filter((c) => c.state).length - open0);
  check('they go for the parts', carried > 0 || g.supplies.some((n2) => n2 > 0), carried);
  put(g, p, base ? base.x : 690, base ? base.z + 1 : -234, 7.4);
  g.timeLeft = 1;
  run(g, 3);
  check('night falls', g.phase === PHASE.NIGHT);
  g.tickStats.roll?.();
  let worst = 0;
  let sum = 0;
  let ticks = 0;
  run(g, 90);
  for (let i = 0; i < 600; i++) {
    const t = performance.now();
    g.update();
    const ms = performance.now() - t;
    worst = Math.max(worst, ms);
    sum += ms;
    ticks++;
  }
  const kills = bots(g).reduce((n2, b) => n2 + b.zkills + b.kills, 0);
  console.log(`      a night with six bots: ${(sum / ticks).toFixed(2)} ms a tick, ${worst.toFixed(1)} at worst, ${g.zombies.length} of the dead; the bots' kills ${kills}; ${bots(g).filter((b) => b.alive).length} standing; ${((performance.now() - t0) / 1000).toFixed(0)} s in all`);
  check('they fight the night', kills >= 15, kills);
  check('a tick stays well inside its 50 ms', sum / ticks < 20, (sum / ticks).toFixed(1));
  g.timeLeft = 0.5;
  for (let i = 0; i < 200 && g.phase !== PHASE.DAY; i++) g.update();
  g.update();
  check('all of them are back at sunrise', g.phase === PHASE.DAY && bots(g).every((b) => b.alive && !b.zombie), `${g.phase} ${spread(g, p)}`);
}
console.log(failed ? `${failed} FAILED` : 'bots: all passed');
process.exit(failed ? 1 : 0);
