// The cave (map 4: shared/cave.js), on the world and on the Game itself: every room of it can be reached, the deep half
// only through the water; nothing stands in the rock; a survivor swims, dives, runs out of breath and drowns, and gets
// through every sump on one breath with an air tank; the four that live there do what they do; the horde comes by the
// passages; and the run can be won: the parts found, the charges set, the hold held, and out.
// usage: node scripts/test-cave.js [seed ...]
import { randomUUID } from 'node:crypto';
import { Game } from '../server/game.js';
import { worldFor } from '../shared/worlds.js';
import { WORLD } from '../shared/acts.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
import { BTN, WATER_LEVEL, PHASE, ESCAPE_TIME } from '../shared/constants.js';
import { ITEM, ZTYPE, CONT } from '../shared/defs.js';
import { groundAt, raycastWorld, COL } from '../shared/collision.js';
import { createPlayerState, simulatePlayer } from '../shared/playersim.js';
import { addItem, countItem } from '../server/inventory.js';
import { submerged, swimming } from '../shared/swim.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${ok ? '' : detail}`);
};
const seeds = process.argv.slice(2).map(Number).filter(Boolean);
for (const seed of seeds.length ? seeds : [5, 77]) {
  const w = worldFor(seed, WORLD.CAVE);
  const c = w.cave;
  const H = w.half;
  const S = w.size;
  // wet: swimming too; ropes: and down the shafts (cave.drops)
  const reach = (wet, ropes = wet) => {
    const seen = new Uint8Array(S * S);
    const flood = (q) => {
     seen[q[0]] = 1;
     while (q.length) {
      const k = q.pop();
      for (const n of [k - 1, k + 1, k - S, k + S]) {
        const x = (n % S) - H;
        const z = Math.floor(n / S) - H;
        if (seen[n] || c.sdf(x, z) > -0.62 || c.sheer(x, z) || (!wet && w.heightAt(x, z) < WATER_LEVEL - 1.2)) continue;
        seen[n] = 1;
        q.push(n);
      }
     }
    };
    flood([Math.round(w.start.z + H) * S + Math.round(w.start.x + H)]);
    const near = (x, z) => {
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (seen[(Math.round(z + H) + b) * S + Math.round(x + H) + a]) return true;
      return false;
    };
    for (let more = ropes; more; ) {
      more = false;
      for (const d of c.drops) for (const [a, b] of [[d.stand, d.foot], [d.foot, d.stand]]) if (near(a.x, a.z) && !near(b.x, b.z)) {
        flood([Math.round(b.z + H) * S + Math.round(b.x + H)]);
        more = true;
      }
    }
    return near;
  };
  const dry = reach(false);
  const any = reach(true);
  const deep = ['cascade', 'bull', 'croghan', 'maelstrom'];
  check(`seed ${seed}: every room can be reached`, c.rooms.every((r) => any(r.x, r.z)), c.rooms.filter((r) => !any(r.x, r.z)).map((r) => r.name).join());
  check(`seed ${seed}: the deep half only through the water or on a rope`, deep.every((n) => { const r = c.rooms.find((q) => q.name === n); return !dry(r.x, r.z); }) && c.rooms.filter((r) => r.y > 4 && r.name !== 'grotto').every((r) => dry(r.x, r.z)));
  const roped = reach(false, true);
  check(`seed ${seed}: ...and by the ropes and the crawls alone, with no swim, as far as the bottom`, roped(c.lair.x, c.lair.z) && ['snowball', 'grotto', 'marion', 'croghan'].every((n) => { const r = c.rooms.find((q) => q.name === n); return roped(r.x, r.z); }));
  check(`seed ${seed}: every shaft is a sheer drop, clear of its ledge`, c.drops.every((d) => d.top - d.bottom > 14 && Math.abs(w.heightAt(d.stand.x, d.stand.z) - d.top) < 0.5 && c.sdf(d.hang.x, d.hang.z) < -2));
  check(`seed ${seed}: the crawls are low`, c.lines.filter((l) => l.crawl).every((l) => { let n = 0; for (let i = 0; i < l.pts.length; i += 2) n += c.lowAt(l.pts[i], l.pts[i + 1]); return n >= 4; }));
  const inRock = (list) => list.filter((o) => c.sdf(o.x, o.z) > -0.25).length;
  check(`seed ${seed}: nothing to find lies in the rock`, !inRock(w.lootSpawns) && !inRock(w.containers) && !inRock(w.partSpots), `${inRock(w.lootSpawns)} ${inRock(w.containers)} ${inRock(w.partSpots)}`);
  const stuck = w.partSpots.filter((p) => w.staticGrid.query(p.x, p.z, 0.3, []).some((o) => !(o.flags & COL.NOBLOCK) && Math.hypot(o.x - p.x, o.z - p.z) < 0.5));
  check(`seed ${seed}: no part of the blast is inside a rock`, !stuck.length, stuck.length);
  check(`seed ${seed}: each part has a place, the last two past the water`, [0, 1, 2, 3, 4].every((k) => w.partSpots.some((p) => p.supply === k)) && w.partSpots.filter((p) => p.supply === 2 || p.supply === 3).every((p) => !dry(p.x, p.z)) && w.partSpots.filter((p) => p.supply < 2).every((p) => dry(p.x, p.z)));
  check(`seed ${seed}: there is air to dive with before the water, and past it`, w.containers.filter((o) => o.ctype === CONT.DIVE && dry(o.x, o.z)).length >= 1 && w.containers.some((o) => o.ctype === CONT.DIVE && !dry(o.x, o.z)));
  const ray = {};
  raycastWorld(w, w.start.x, w.heightAt(w.start.x, w.start.z) + 1.6, w.start.z, 0, 1, 0, 80, ray);
  check(`seed ${seed}: there is a roof`, ray.t > 1.5 && ray.t < 30, ray.t);

  // ---- the water
  const sim = (x, z, y) => Object.assign(createPlayerState(), { x, z, y });
  let seq = 0;
  const step = (s, buttons, yaw, pitch, n = 1, ev = []) => {
    for (let i = 0; i < n; i++) simulatePlayer(s, { seq: (seq = (seq + 1) & 0xffff), buttons, yaw, pitch, slot: 255 }, w, ev);
    return ev;
  };
  const lethe = c.rooms.find((r) => r.name === 'lethe');
  let s = sim(lethe.x, lethe.z, 1);
  step(s, 0, 0, 0, 180);
  check(`seed ${seed}: a survivor floats in Lake Lethe`, swimming(w, s) && !submerged(w, s), s.y.toFixed(2));
  step(s, BTN.CROUCH, 0, 0, 90);
  check(`seed ${seed}: ...goes under holding crouch`, submerged(w, s) && s.y < -5, s.y.toFixed(2));
  const breath = s.stamina;
  step(s, 0, 0, 0, 120);
  check(`seed ${seed}: ...with a breath that runs out`, s.stamina < breath - 3 && submerged(w, s), `${breath} ${s.stamina}`);
  const low = s.stamina;
  s.y = w.heightAt(s.x, s.z);
  step(s, 0, 0, 0, 60);
  check(`seed ${seed}: ...on the river's bed too`, s.stamina < low - 1 && submerged(w, s), `${low} ${s.stamina}`);
  step(s, BTN.JUMP, 0, 0, 240);
  check(`seed ${seed}: ...and comes up for air, and gets it back`, !submerged(w, s) && s.stamina > 95, `${s.y.toFixed(2)} ${s.stamina.toFixed(0)}`);
  // through every sump, both ways: down at its mouth, along it, up at the other end
  for (const name of ['sump1', 'sump2', 'sump3', 'sump4', 'sump5', 'sump6', 'sump7', 'drain1', 'drain2']) {
    const l = c.lines.find((o) => o.name === name).pts;
    const pts = [];
    for (let i = 0; i < l.length; i += 2) pts.push([l[i], l[i + 1]]);
    for (const way of [pts, pts.slice().reverse()]) {
      const [ax, az] = way[0];
      const [bx, bz] = way[1];
      const k = 5 / Math.hypot(bx - ax, bz - az);
      s = sim(ax - (bx - ax) * k, az - (bz - az) * k, WATER_LEVEL - 1.4);
      s.tank = name === 'drain2' ? 1 : 0; // (the long way up into the pit is for whoever has a tank)
      let i = 0;
      let t = 0;
      let worst = 100;
      // (one that ends at an air bell: on through the last point)
      const last = way[way.length - 1];
      const prev = way[way.length - 2];
      const m = 5 / Math.hypot(last[0] - prev[0], last[1] - prev[1]);
      const goals = [...way, [last[0] + (last[0] - prev[0]) * m, last[1] + (last[1] - prev[1]) * m]];
      while (i < goals.length && t < 60 * 60) {
        const dx = goals[i][0] - s.x;
        const dz = goals[i][1] - s.z;
        if (Math.hypot(dx, dz) < 1.6) {
          i++;
          continue;
        }
        step(s, BTN.FWD | (s.y > -6.4 ? BTN.CROUCH : 0), Math.atan2(-dx, -dz), 0);
        worst = Math.min(worst, s.stamina);
        t++;
      }
      check(`seed ${seed}: ${name} is one breath through${way === pts ? '' : ', and back'}`, i === goals.length && worst > 5, `${i}/${goals.length} at ${s.x.toFixed(0)} ${s.z.toFixed(0)} y ${s.y.toFixed(1)}, breath ${worst.toFixed(0)}`);
    }
  }
  // the pit: down the ledge from the rim to its pool on foot
  s = sim(w.cave.pit.x + 17, w.cave.pit.z, 24);
  step(s, 0, 0, 0, 30);
  check(`seed ${seed}: the pit's rim is stood on`, s.y > 22, s.y.toFixed(1));
}

// ---------------------------------------------------------------- the game
const make = (o = {}) => new Game({ log: () => {}, seed: 5, maxPlayers: 4, dayLength: 6000, startAct: WORLD.CAVE, ...o });
function join(game, name) {
  const session = game.onOpen({ ip: name, send() {} });
  const wr = new Writer(64);
  wr.u8(C2S.JOIN);
  wr.u8(PROTOCOL_VERSION);
  wr.str(name);
  wr.str(randomUUID());
  game.onMessage(session, wr.bytes());
  return session.player;
}
const run = (g, s, each = () => {}) => {
  for (let i = 0; i < s * 20; i++) {
    each(i);
    g.update();
  }
};
const put = (g, p, x, z, y = 200) => {
  Object.assign(p.state, { x, z, y: y === 200 ? groundAt(g.world, x, z, 80, 0.3) : y, vx: 0, vy: 0, vz: 0 });
  p.selfSync = true;
};
const count = (g, t) => g.zombies.filter((z) => z.ztype === t && !z.dead).length;
{
  const g = make();
  const p = join(g, 'ann');
  run(g, 1);
  check('a game made in the cave begins there, at the camp', g.world.kind === WORLD.CAVE && Math.hypot(p.state.x - g.world.start.x, p.state.z - g.world.start.z) < 14, `${p.state.x} ${p.state.z}`);
  check('what lives there is there', count(g, ZTYPE.HANGER) > 8 && count(g, ZTYPE.LISTENER) > 5 && count(g, ZTYPE.DROWNED) > 12 && count(g, ZTYPE.BOSS_SIGHTLESS) === 1, [ZTYPE.HANGER, ZTYPE.LISTENER, ZTYPE.DROWNED, ZTYPE.BOSS_SIGHTLESS].map((t) => count(g, t)).join());
  check('...and its crowds', g.zombies.filter((z) => z.crowd).length > 50, g.zombies.length);
  check('nothing of it stands in the rock', g.zombies.every((z) => g.world.cave.sdf(z.x, z.z) < 0), g.zombies.filter((z) => g.world.cave.sdf(z.x, z.z) >= 0).length);
  check('the parts of the blast are out', g.items.filter((e) => g.sup.items.includes(e.item)).length === 7, g.items.filter((e) => g.sup.items.includes(e.item)).length);

  const only = (z) => {
    for (const o of [...g.zombies]) if (o !== z && Math.hypot(o.x - z.x, o.z - z.z) < 60) {
      g._listRemove(g.zombies, o);
      g.removeEntity(o);
    }
  };
  p.god = false;
  // the Hanger: stays up till somebody is under it, then grit, then it drops
  const h = g.zombies.find((z) => z.ztype === ZTYPE.HANGER);
  only(h);
  run(g, 2);
  check('a Hanger hangs from the roof', h.hang === 1 && h.y > groundAt(g.world, h.x, h.z, h.y, 0.2) + 1, `${h.hang} ${h.y}`);
  h.specialCd = 0;
  put(g, p, h.x + 1.2, h.z);
  const hp0 = (p.hp = 100);
  run(g, 0.3);
  check('...warns before it drops', h.windT > 0 && p.hp === hp0, `${h.windT} ${p.hp}`);
  run(g, 3);
  check('...and comes down on whoever stayed under it', h.hang === 0 && p.hp < hp0, `${h.hang} ${p.hp}`);

  // the Listener: past one that stands still, and at one that runs
  p.hp = 100;
  const l = g.zombies.find((z) => z.ztype === ZTYPE.LISTENER && !z.dead);
  only(l);
  put(g, p, l.x + 6, l.z);
  l.target = 0;
  l.alertT = 0;
  run(g, 3, () => { p.hp = 100; });
  check('a Listener does not find a survivor who stands still 6 m off', !l.target || l.dead, l.target);
  run(g, 1.5, () => { p.state.vx = 7; p.state.sprinting = 1; p.hp = 100; if (Math.hypot(p.state.x - l.x, p.state.z - l.z) > 14) put(g, p, l.x + 5, l.z); });
  check('...and does one who runs', l.target === p.id || l.alertT > 0, `${l.target}`);

  // the Drowned: takes hold of a swimmer
  const d = g.zombies.find((z) => z.ztype === ZTYPE.DROWNED && Math.hypot(z.x - 68, z.z - 286) < 30);
  only(d);
  put(g, p, d.x + 5, d.z, -4);
  p.hp = 100;
  run(g, 6);
  check('one of the Drowned bites whoever swims by', p.hp < 100, `${p.hp} ${Math.hypot(d.x - p.state.x, d.z - p.state.z).toFixed(1)}`);
  check('...and stays in the water', g.world.heightAt(d.x, d.z) < WATER_LEVEL && d.y < WATER_LEVEL, d.y);

  // the Sightless keeps to its hall; it screams the roof down; it dies once
  const b = g.zombies.find((z) => z.ztype === ZTYPE.BOSS_SIGHTLESS);
  const lair = g.world.cave.lair;
  put(g, p, lair.x + 15, lair.z);
  p.god = true;
  let rocks = 0;
  run(g, 20, () => {
    put(g, p, lair.x + 15, lair.z);
    rocks = Math.max(rocks, g.combat.projectiles ? g.combat.projectiles.length : 0);
  });
  check('the Sightless comes for whoever is in its hall', b.target === p.id || b.dazedT > 0 || b.state, b.target);
  put(g, p, -330, 38);
  run(g, 30);
  check('...and does not leave it', Math.hypot(b.x - lair.x, b.z - lair.z) < 48, Math.hypot(b.x - lair.x, b.z - lair.z));
  g.combat.killZombie(b, p, {});
  put(g, p, g.world.start.x, g.world.start.z);
  g.timeLeft = 0.1;
  run(g, 2);
  check('night falls', g.phase === PHASE.NIGHT, g.phase);
  let horde = 0;
  let bad = 0;
  run(g, 60, () => {
    p.hp = 100;
    for (const z of g.zombies) if (z.horde && !z.dead) {
      if (!z.counted) horde++;
      z.counted = true;
      if (g.world.cave.sdf(z.x, z.z) > 0.2) bad++;
    }
  });
  check('the horde comes, by the passages', horde > 8 && !bad, `${horde} ${bad}`);
  g.timeLeft = 0.1;
  run(g, 3);
  check('the next day: the Sightless is not back', g.phase === PHASE.DAY && !count(g, ZTYPE.BOSS_SIGHTLESS) && g.deepSlain);

  // ---- the way out
  const car = g.world.car;
  put(g, p, car.x - 1, car.z + 4);
  check('the rockfall can be stood at', Math.hypot(p.state.x - car.x, p.state.z - car.z) < 8 && g.world.cave.sdf(p.state.x, p.state.z) < 0);
  g.supplies = g.sup.need.slice();
  g.startEngine(p);
  check('with every part in, the charges are set', g.escape.active);
  run(g, ESCAPE_TIME + 4, () => { put(g, p, car.x - 1, car.z + 5); p.hp = 100; });
  check('...the hold runs out, and the way is open', g.escape.ready, g.escape.t);
  g.driveOff(p);
  check('climbing out wins the run', g.phase === PHASE.VICTORY, g.phase);
}
{
  const g = make({ bots: 6 });
  const p = join(g, 'bob');
  p.god = true;
  run(g, 2);
  const bots = [...g.players.values()].filter((o) => o.bot);
  check('six bots in the cave', bots.length === 6, bots.length);
  run(g, 150);
  check('they get about: some of them have found something, or are far from the camp', bots.some((o) => Math.hypot(o.state.x - g.world.start.x, o.state.z - g.world.start.z) > 40) || g.caches.some((c) => c.state), bots.map((o) => `${o.state.x | 0},${o.state.z | 0}`).join(' '));
  check('none of them is in the rock', bots.every((o) => g.world.cave.sdf(o.state.x, o.state.z) < 0));
  // down the pit's passage with whoever leads
  put(g, p, -13, -36);
  run(g, 45);
  const T = performance.now();
  run(g, 20);
  const per = (performance.now() - T) / 400;
  check(`a tick is ${per.toFixed(1)} ms with six bots`, per < 14, per);
  // the ropes: rigged once with a coil, gone down, climbed again; and the bots come down after
  {
    const d = g.world.cave.drops[1];
    put(g, p, d.stand.x, d.stand.z);
    const before = countItem(p.inv, ITEM.ROPE);
    g.roping.use(p, 1);
    check('no rope, nothing to rig', before > 0 || !g.ropes, g.ropes);
    addItem(p.inv, ITEM.ROPE, 1);
    run(g, 0.3);
    g.roping.use(p, 1);
    check('a coil of rope is rigged at a shaft', g.ropes === 2 && countItem(p.inv, ITEM.ROPE) === 0, g.ropes);
    for (const o of bots) if (o.alive) put(g, o, d.stand.x + (d.stand.x - d.hang.x) * 0.5, d.stand.z + (d.stand.z - d.hang.z) * 0.5);
    run(g, 0.3);
    g.roping.use(p, 1);
    check('...and got on to', p.state.rope === 2 && p.state.y > d.top - 1.2, p.state.y);
    const cmd = (buttons, s, stop = () => false) => {
      let t = 0;
      for (; t < s * 60 && !stop(); t++) simulatePlayer(p.state, { seq: 0, buttons, yaw: 0, pitch: 0, slot: 255 }, g.world, null);
      return t / 60;
    };
    const t1 = cmd(BTN.BACK, 20, () => !p.state.rope);
    check(`...and slid down: ${(d.top - d.bottom).toFixed(0)} m in ${t1.toFixed(1)} s, on to the floor`, !p.state.rope && Math.abs(p.state.y - d.bottom) < 0.4 && t1 > 3 && t1 < 9, p.state.y);
    const live = bots.filter((o) => o.alive);
    let hung = 0;
    p.state.yaw = 0;
    run(g, 40, () => { hung = Math.max(hung, live.filter((o) => o.state.rope).length); });
    const down = live.filter((o) => o.alive && Math.abs(o.state.y - d.bottom) < 4 && Math.hypot(o.state.x - d.hang.x, o.state.z - d.hang.z) < 40);
    check('the bots come down the rope after', hung > 0 && down.length >= 2, `${hung} on it, ${down.length}/${live.length} down: ${live.map((o) => `${o.state.x | 0},${o.state.y | 0},${o.state.z | 0}`).join(' ')}`);
    put(g, p, d.foot.x, d.foot.z);
    run(g, 0.3);
    g.roping.use(p, 1);
    p.state.stamina = 100;
    const t2 = cmd(BTN.FWD, 40, () => !p.state.rope);
    check(`...and up it again, on one bar of stamina (${t2.toFixed(0)} s)`, !p.state.rope && Math.abs(p.state.y - d.top) < 0.6 && p.state.stamina > 5, `${p.state.y} ${p.state.stamina}`);
    const w = g.world.cave.drops[4];
    put(g, p, w.stand.x, w.stand.z);
    g.ropes |= 16;
    run(g, 0.3);
    g.roping.use(p, 4);
    cmd(BTN.BACK, 20, () => !p.state.rope);
    check('a rope into water lets go at the water', swimming(g.world, p.state) && p.state.y > WATER_LEVEL - 2, p.state.y);
    const l = g.world.cave.lines.find((q) => q.name === 'corkscrew').pts;
    put(g, p, l[14], l[15]);
    cmd(0, 0.2);
    check('nobody stands up in a crawl', p.state.crouch === 1, p.state.crouch);
  }
  // the leader has swum the rivers: they are with them again on the far shore
  const far = g.world.cave.rooms.find((r) => r.name === 'cascade');
  put(g, p, far.x, far.z);
  run(g, 110, () => { p.state.yaw += 0.01; }); // (some by the ropes: a long way round)
  check('the bots come after whoever goes past the water', bots.filter((o) => o.alive && Math.hypot(o.state.x - far.x, o.state.z - far.z) < 60).length >= 3, bots.map((o) => `${o.alive ? '' : 'dead '}${o.state.x | 0},${o.state.z | 0}`).join(' '));
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
