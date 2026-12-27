// Pictures of Conquest (map 6) in the real game: the start, a car, the helicopter from inside and from the air, the flags, the
// death card and the map. Through scripts/clip/lib.js's launchChrome (CLAUDE.md).
// usage: node scripts/front-shots.js [--build] [--only cam]
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { REPO, parseArgs, sleep, startGame, launchChrome, LIFE_MAX, CHEAP_SETTINGS } from './clip/lib.js';

const args = parseArgs(process.argv.slice(2), { out: join(REPO, 'shots', 'front') });
mkdirSync(String(args.out), { recursive: true });
let game = null;
let chrome = null;
try {
  game = await startGame(REPO, { seed: 4242, build: !!args.build, env: { GODMODE: '0' } });
  chrome = await launchChrome({ width: 1100, height: 620, life: LIFE_MAX, storage: { 'stn.settings': CHEAP_SETTINGS } });
  const p = chrome.page;
  p.on('pageerror', (e) => console.log('[page]', e.message, (e.stack || '').split('\n')[1]));
  p.on('console', (m) => m.type() === 'error' && console.log('[console]', m.text().slice(0, 300)));
  await p.goto(game.url, { waitUntil: 'load', timeout: 60000 });
  await sleep(4000);
  const shot = (n) => p.screenshot({ path: join(String(args.out), `${n}.png`) });
  const till = async (fn, n = 100, ...a) => { for (let i = 0; i < n; i++) { if (await p.evaluate(fn, ...a)) return true; await sleep(250); } return false; };
  await shot('menu');
  await p.evaluate(() => document.querySelectorAll('.lby-tile')[0].click());
  await p.evaluate(() => document.querySelector('.sp-joinbtn').click());
  console.log('in', await till(() => window.__game?.state === 'playing', 400));
  await p.evaluate(() => { const g = window.__game; g.input.locked = true; g.input.requestLock = () => {}; g.ui.showPause?.(false); });
  await sleep(2500);
  await shot('start');
  await p.mouse.down({ button: 'right' });
  await sleep(1400);
  await shot('aim');
  await p.mouse.up({ button: 'right' });
  // to one of our base's vehicles on our own feet, and into it
  const ride = async (kind) => {
    const go = () => p.evaluate((k) => {
      const g = window.__game;
      if (g.prediction.state.drive) return 'in';
      let best = null;
      for (const e of g.vehicles.list.values()) if (e.vk === k && !e.veh.seats.some(Boolean) && e.veh.state === 1) {
        const d = Math.hypot(e.veh.x - g.renderPos.x, e.veh.z - g.renderPos.z);
        if (!best || d < best.d) best = { d, e };
      }
      if (!best) return 'none';
      g.input.yaw = Math.atan2(-(best.e.veh.x - g.renderPos.x), -(best.e.veh.z - g.renderPos.z));
      g.input.pitch = -0.25;
      if (best.d < 3.4) g.conn.action(38, 0, best.e.id);
      return best.d.toFixed(1);
    }, kind);
    let r;
    await p.keyboard.down('KeyW');
    for (let i = 0; i < 90 && !['in'].includes((r = await go())); i++) await sleep(200);
    await p.keyboard.up('KeyW');
    return r;
  };
  if (!args.only) {
    console.log('heli', await ride(4));
    await sleep(1500);
    await shot('cockpit');
    await p.keyboard.down('Space');
    await sleep(4500);
    await p.keyboard.up('Space');
    await p.keyboard.down('KeyW');
    await sleep(3500);
    await shot('flying');
    await p.mouse.down();
    await sleep(500);
    await shot('rockets');
    await p.mouse.up();
    await p.keyboard.up('KeyW');
    console.log(await p.evaluate(() => { const g = window.__game, s = g.prediction.state; return JSON.stringify({ y: s.y, drive: s.drive, hud: g.vehicles.hud, corr: g.prediction.corrections ?? g.prediction.stats }); }));
    await p.evaluate(() => window.__game.ui.setRosterOpen(true));
    await sleep(400);
    await shot('board');
    await p.evaluate(() => window.__game.ui.setRosterOpen(false));
    console.log('perf', await p.evaluate(() => JSON.stringify({ calls: window.__game.renderer.stats.calls, tris: window.__game.renderer.stats.tris })));
  }
  const cam = async (name, q) => {
    await p.addStyleTag({ content: '.shot .stn-ui { visibility: hidden !important; }' });
    await p.evaluate((v) => {
      const G = window.__game, R = G.renderer;
      document.body.classList.add('shot');
      R.__draw ||= R.render.bind(R);
      window.__cam = v;
      R.render = (post) => {
        let c = window.__cam;
        if (c.follow) {
          const e = [...G.vehicles.list.values()].filter((o) => o.vk === c.follow).sort((a, b) => b.veh.y - a.veh.y)[c.n || 0];
          if (!e) return R.__draw(post, false);
          const o = e.veh;
          const a = o.yaw + c.a;
          c = { at: [o.x + Math.sin(a) * c.r, o.y + c.h, o.z + Math.cos(a) * c.r], to: [o.x, o.y + 1.2, o.z] };
        }
        R.camera.position.set(...c.at); R.camera.lookAt(...c.to); R.camera.updateMatrixWorld(); return R.__draw(post, false);
      };
    }, q);
    await sleep(1800);
    await shot(name);
  };
  // the wall nearest to a flag, before and after a rocket's worth of blast on it (the admin's /boom is not used: the hole is made here)
  const hit = await p.evaluate(async () => {
    const g = window.__game;
    const f = g.world.front.flags;
    const B = g.world.breach;
    let best = null;
    B.walls.forEach((w, i) => {
      if (w.gone || w.part.mat === 'concrete' || w.part.sy < 2.4 || w.part.y - w.part.sy / 2 > g.world.arena.level + 0.4 || Math.max(w.part.sx, w.part.sz) < 4) return;
      const d = Math.min(...f.map((q) => Math.hypot(q.x - w.part.x, q.z - w.part.z)));
      if (!best || d < best.d) best = { d, i, p: { x: w.part.x, y: w.part.y, z: w.part.z, ry: w.part.ry, sx: w.part.sx, sy: w.part.sy, sz: w.part.sz, mat: w.part.mat } };
    });
    return best;
  });
  console.log('wall', JSON.stringify(hit));
  if (hit) {
    const w = hit.p;
    const L = w.sx >= w.sz;
    const n = L ? [Math.sin(w.ry), Math.cos(w.ry)] : [Math.cos(w.ry), -Math.sin(w.ry)];
    const y0 = w.y - w.sy / 2;
    const v = { at: [w.x + n[0] * 6 + n[1] * 2, y0 + 1.7, w.z + n[1] * 6 - n[0] * 2], to: [w.x, y0 + 1.3, w.z] };
    await cam('wall_before', v);
    await p.evaluate((h) => { const g = window.__game; g.conn.breaches.push({ i: h.i, along: 0, y: Math.round((h.p.y - h.p.sy / 2 + 1) * 100), r: 25 }); const part = g.world.breach.walls[h.i].part; const had = g.staticWorld.lifts.get(part)?.length; g.breaches.sync(false); return JSON.stringify({ had, lifted: g.staticWorld.lifted.has(part), log: g.world.breach.log.length, conn: g.conn.breaches.length, last: !!g.world.breach.done.at(-1), gone: g.world.breach.walls[h.i].gone, n: g.breaches.group.children.length }); }, hit).then((r) => console.log('hole', r));
    await sleep(500);
    await shot('wall_blast');
    await sleep(5000);
    await shot('wall_after');
  }
  await cam('heli_side', { follow: 4, a: 2.4, r: 9, h: 1.6 });
  await cam('heli_front', { follow: 4, a: 3.5, r: 6.5, h: 1.4, n: 1 });
  await cam('car', { follow: 2, a: 2.5, r: 7, h: 2 });
  const F = await p.evaluate(() => window.__game.world.front.flags.map((f) => [f.x, f.y, f.z]));
  const eyes = await p.evaluate(() => window.__game.world.front.flags.map((f) => { const s = [...f.spawns].sort((a, b) => Math.hypot(b.x - f.x, b.z - f.z) - Math.hypot(a.x - f.x, a.z - f.z))[0]; return [s.x, s.y + 1.65, s.z]; }));
  for (const [k, f] of F.entries()) await cam(`flag${k}`, { at: eyes[k], to: [f[0], f[1] + 1.5, f[2]] });
  await cam('over', { at: [640, 62, 210], to: [500, 6, 10] });
} finally {
  if (chrome) await chrome.close();
  if (game) game.stop();
}
