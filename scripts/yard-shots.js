// Pictures of the team deathmatch in Breaker's Yard (map 5), in the real game: scripts/clip/lib.js's launchChrome (CLAUDE.md).
// usage: node scripts/yard-shots.js [--build]
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { REPO, parseArgs, sleep, startGame, launchChrome, LIFE_MAX, CHEAP_SETTINGS } from './clip/lib.js';

const args = parseArgs(process.argv.slice(2), { out: join(REPO, 'shots', 'yard'), seed: 5, mode: 'tdm' });
const V = { above: [-30, 26, 27, 0, 3, 0], hull: [-9.6, 4.7, 4, 6, 4, -3], north: [-20, 4.7, -15.5, 10, 4.2, -9], end: [-24.5, 4.7, 1.5, -10, 4.3, -2] };
mkdirSync(String(args.out), { recursive: true });
let game = null;
let chrome = null;
try {
  game = await startGame(REPO, { seed: +args.seed || 5, build: !!args.build, env: { GODMODE: '0' } });
  chrome = await launchChrome({ width: 1100, height: 620, life: LIFE_MAX, storage: { 'stn.settings': CHEAP_SETTINGS } });
  const p = chrome.page;
  p.on('pageerror', (e) => console.log('[page]', e.message));
  p.on('console', (m) => m.type() === 'error' && console.log('[console]', m.text().slice(0, 300)));
  await p.goto(game.url, { waitUntil: 'load', timeout: 60000 });
  await sleep(3500);
  const shot = (n) => p.screenshot({ path: join(String(args.out), `${n}.png`) });
  const press = (t) => p.evaluate((x) => { const b = [...document.querySelectorAll('button')].filter((q) => q.offsetParent && q.textContent.trim().toLowerCase() === x).pop(); b?.click(); return !!b; }, t);
  await sleep(9000); // (the yard behind the menu)
  await shot('menu');
  await p.evaluate((m) => document.querySelectorAll('.lby-tile')[m === 'ffa' ? 1 : 0].click(), args.mode);
  await p.evaluate(() => document.querySelector('.lby-kit').click());
  await sleep(700);
  await shot('armory');
  await p.evaluate(() => document.querySelector('.arm-panel .set-close').click());
  await p.evaluate(() => document.querySelector('.lby-create').click());
  await sleep(700);
  await shot('create');
  await press('cancel');
  await p.evaluate(() => document.querySelector('.sp-joinbtn').click());
  for (let i = 0; i < 160 && (await p.evaluate(() => window.__game?.state !== 'playing')); i++) await sleep(400);
  await p.evaluate(() => { const g = window.__game; g.input.locked = true; g.input.requestLock = () => {}; g.ui.showPause?.(false); });
  await sleep(1500);
  await shot('start');
  // (a while of it from our own eyes, turned to whoever is nearest)
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 24; i++) {
      const seen = await p.evaluate(() => {
        const g = window.__game;
        let best = null;
        for (const e of g.entities.ents.values()) if (e.kind === 1 && g.isEnemy(e.id) && !(e.q[5] & 4)) {
          const d = Math.hypot(e.rx - g.renderPos.x, e.rz - g.renderPos.z);
          if (!best || d < best.d) best = { d, x: e.rx, z: e.rz };
        }
        if (best) { g.input.yaw = Math.atan2(-(best.x - g.renderPos.x), -(best.z - g.renderPos.z)); g.input.pitch = 0; }
        return best && g.self.alive ? best.d : 99;
      });
      if (seen < 13) break;
      await sleep(250);
    }
    await shot(`fight${k + 1}`);
    await sleep(900);
  }
  await p.evaluate(() => window.__game.ui.setRosterOpen(true));
  await sleep(500);
  await shot('board');
  await p.evaluate(() => {
    // (what kills of ours say, without having to make them)
    const g = window.__game;
    g.ui.setRosterOpen(false);
    const foes = [...g.players.keys()].filter((id) => g.isEnemy(id));
    g.matchKill(g.myId, foes[0], 61, false);
    g.matchKill(g.myId, foes[1], 61, false);
    g.matchHud.gain(75);
    g.matchHud.mark = null;
    g.matchHud.rankUp(6);
    g.pvpXp = 3600;
  });
  await sleep(350);
  await shot('kills');
  await p.evaluate(() => { const g = window.__game; g.matchHud.up?.remove(); g.matchHud.pops.textContent = ''; const foes = [...g.players.keys()].filter((id) => g.isEnemy(id)); g.multi = 3; g.lastKill = g.time; g.matchKill(g.myId, foes[2], 61, true); g.matchHud.gain(200); });
  await sleep(350);
  await shot('quadra');
  for (let i = 0; i < 400 && (await p.evaluate(() => window.__game.self.alive)); i++) await sleep(150);
  await sleep(900);
  await shot('dead');
  await sleep(3500);
  // (how the end looks; the end itself is scripts/test-deathmatch.js's)
  await p.evaluate(() => { const m = window.__game.conn.match; Object.defineProperty(window.__game.conn, 'match', { configurable: true, get: () => ({ ...m, score: [75, 61], over: true, won: 0 }), set() {} }); });
  await sleep(500);
  await shot('over');
  console.log(await p.evaluate(() => { const g = window.__game; const e = [...g.entities.ents.values()].filter((o) => o.kind === 1); return JSON.stringify({ seen: e.length, match: g.conn.match && [g.conn.match.score, g.conn.match.teams.size], others: [...g.entities.ents.values()].filter((o) => o.kind !== 1).map((o) => [o.kind, o.ztype, Math.round(o.rx), Math.round(o.rz)]) }); }));
  await p.addStyleTag({ content: '.shot .stn-ui { visibility: hidden !important; }' });
  for (const [n, v] of Object.entries(V)) {
    await p.evaluate((q) => {
      const R = window.__game.renderer;
      document.body.classList.add('shot');
      R.__draw ||= R.render.bind(R);
      R.render = (post) => { R.camera.position.set(q[0], q[1], q[2]); R.camera.lookAt(q[3], q[4], q[5]); R.camera.updateMatrixWorld(); return R.__draw(post, false); };
    }, v);
    await sleep(1500);
    await shot(n);
  }
} finally {
  if (chrome) await chrome.close();
  if (game) game.stop();
}
