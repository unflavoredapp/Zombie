// Pictures of the airport (map 3) in the real game, for looking at it and for a pull request. The browser is
// scripts/clip/lib.js's launchChrome (CLAUDE.md). usage: node scripts/airport-shots.js [--only a,b] [--seed 5] [--build]
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { REPO, parseArgs, sleep, startGame, launchChrome, LIFE_MAX, CHEAP_SETTINGS } from './clip/lib.js';
import { createAirport } from '../shared/airport.js';
import { STATION } from '../shared/airport/underground.js';
import { LEVEL, DOWN, CONC_A, CONC_C, CONC_D, POD } from '../shared/airport/layout.js';

const args = parseArgs(process.argv.slice(2), { out: join(REPO, 'shots', 'airport'), seed: '5' });
const w = createAirport(+args.seed);
const G = LEVEL;
const U = LEVEL - DOWN + 1.65;
const along = (c, s, off = 0) => [c.at[0] + c.dir[0] * s + c.dir[1] * off, c.at[1] + c.dir[1] * s - c.dir[0] * off];
const st = (lx, lz) => [STATION.x + Math.cos(STATION.ry) * lx + Math.sin(STATION.ry) * lz, STATION.z - Math.sin(STATION.ry) * lx + Math.cos(STATION.ry) * lz];
const gal = w.mine.rooms.find((r) => r.kind === 'gallery');
// name: [eye x, y, z, look x, y, z]
const V = {
  front: [585, G + 9, -96, 512, G + 5, -132],
  apron: [400, G + 26, -90, 500, G + 2, -140],
  aerial: [330, G + 170, 160, 520, G, -110],
  hall: [512, G + 1.7, -90, 512, G + 1.6, -150],
  gates: [...((p) => [p[0], G + 1.7, p[1]])(along(CONC_C, 18, 2)), ...((p) => [p[0], G + 1.5, p[1]])(along(CONC_C, 70, 0))],
  pod: [POD.x - 14, G + 1.7, POD.z + 6, POD.x + 8, G + 1.6, POD.z - 8],
  stationdown: [530, G + 1.7, -151, 545, G - 3, -143.4],
  platform: [...((p) => [p[0], U, p[1]])(st(-2.6, -18)), ...((p) => [p[0], U - 0.4, p[1]])(st(1.5, 14))],
  walkway: [gal.x - gal.dx * 13, U, gal.z - gal.dz * 13, gal.x + gal.dx * 10, U + 0.2, gal.z + gal.dz * 10],
  concd: [...((p) => [p[0], G + 1.7, p[1]])(along(CONC_D, 8)), ...((p) => [p[0], G + 1.5, p[1]])(along(CONC_D, 60))],
  tower: [100, G + 8, 350, 56, G + 18, 396],
  expo: [-120, G + 2, 624, -176, G + 6, 596],
  plane: [w.car.x + 26, G + 4, w.car.z + 6, w.car.x, G + 1.5, w.car.z],
  start: [785, G + 2.4, -200, 740, G + 1.5, -192],
  cargo: [330, G + 12, 440, 380, G, 360],
  ops: [676, G + 4, -216, 692, G + 1.5, -235],
  security: [496, G + 1.7, -150, 478, G + 1.5, -168],
  conca: [...((p) => [p[0], G + 1.7, p[1]])(along(CONC_A, 20, 1)), ...((p) => [p[0], G + 1.5, p[1]])(along(CONC_A, 80))],
  lab: [-690, G + 16, -240, -750, G, -305],
};
const names = args.only ? String(args.only).split(',') : Object.keys(V);
mkdirSync(String(args.out), { recursive: true });
let game = null;
let chrome = null;
try {
  game = await startGame(REPO, { seed: +args.seed, build: !!args.build });
  chrome = await launchChrome({ width: 1100, height: 620, life: LIFE_MAX, storage: { 'stn.settings': CHEAP_SETTINGS } });
  const p = chrome.page;
  await p.goto(game.url, { waitUntil: 'load', timeout: 60000 });
  await sleep(3500);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^\s*(quick )?join/i.test(x.textContent))?.click());
  for (let i = 0; i < 160 && !(await p.evaluate(() => !!(window.__game && window.__game.myId && window.__game.vm))); i++) await sleep(250);
  await sleep(1500);
  const chat = (t) => p.evaluate((x) => window.__game.conn.chat(x), t);
  await chat('/map3');
  for (let i = 0; i < 160 && !(await p.evaluate(() => window.__game.world?.kind === 3 && !!window.__game.staticWorld)); i++) await sleep(500);
  await sleep(6000);
  await chat('/god');
  await p.addStyleTag({ content: '.shot #ui { visibility: hidden !important; }' });
  await p.evaluate(() => {
    const g = window.__game;
    document.body.classList.add('shot');
    g.input.locked = true;
    g.input.requestLock = () => {};
    g.ui.showPause?.(false);
    if (g.weather) {
      g.weather.force = { kind: 'clear', wind: 0.3, fog: 1, rain: 0, cloud: 0, bolts: 0, dir: 1, noBolts: true };
      Object.assign(g.weather.state, { fog: 1, windBase: 0.3, rain: 0, cloud: 0, bolts: 0 });
    }
    const R = g.renderer;
    const draw = R.render.bind(R);
    R.render = (post, vm) => {
      const s = window.__shot;
      if (s) {
        R.camera.position.set(s[0], s[1], s[2]);
        R.camera.lookAt(s[3], s[4], s[5]);
        R.camera.updateMatrixWorld();
      }
      return draw(post, s ? false : vm);
    };
  });
  for (const n of names) {
    if (n === 'map') {
      const url = await p.evaluate(async () => {
        const g = window.__game;
        const cv = g.ui.mapScreen?.canvas || g.mapCanvas || null;
        return cv ? cv.toDataURL('image/jpeg', 0.7) : Object.keys(g.ui).filter((k) => /map/i.test(k)).join();
      });
      if (url.startsWith('data:')) writeFileSync(join(String(args.out), 'map.jpg'), Buffer.from(url.split(',')[1], 'base64'));
      else console.log('map?', url);
      continue;
    }
    const v = V[n];
    await chat(`/tp ${v[0].toFixed(1)} ${v[2].toFixed(1)}`);
    await p.evaluate((s) => (window.__shot = s), v);
    await sleep(4500);
    await p.screenshot({ path: join(String(args.out), `${n}.png`) });
    process.stdout.write(`${n} `);
  }
  console.log('');
} finally {
  if (chrome) await chrome.close();
  if (game) game.stop();
}
