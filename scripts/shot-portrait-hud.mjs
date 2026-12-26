// Portrait and landscape phone HUD, joined with touch. Writes shots under shots/pr/portrait-hordes/.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { startGame, launchChrome } from './clip/lib.js';

const out = join('shots', 'pr', 'portrait-hordes');
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const game = await startGame(process.cwd(), { seed: 7 });
  const chrome = await launchChrome({ width: 390, height: 844, life: 600_000 });
const p = chrome.page;
try {
  await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await p.goto(game.url, { waitUntil: 'load', timeout: 60000 });
  await sleep(3000);
  await p.evaluate(() => window.__game.ui._applySettings({ ...window.__game.ui.settings, renderScale: 0.5 }));
  const joinBtn = await p.evaluate(() => {
    const n = [...document.querySelectorAll('.sp-joinbtn')].find((x) => x.getBoundingClientRect().width);
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (!joinBtn) throw new Error('no join button');
  await p.touchscreen.tap(joinBtn.x, joinBtn.y);
  await p.evaluate(() => document.querySelector('.sp-joinbtn')?.click());
  for (let i = 0; i < 240 && !(await p.evaluate(() => window.__game?.state === 'playing' && window.__game?.touchpad?.on)); i++) await sleep(500);
  if (!(await p.evaluate(() => window.__game?.state === 'playing' && window.__game?.touchpad?.on))) throw new Error('never reached play');
  await sleep(800);
  const pistol = await p.evaluate(() => {
    const slot = document.querySelectorAll('.slots .slot')[1];
    if (!slot) return null;
    const r = slot.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (pistol) await p.touchscreen.tap(pistol.x, pistol.y);
  await sleep(600);
  const measure = () =>
    p.evaluate(() => {
      const box = (sel) => {
        const n = document.querySelector(sel);
        if (!n) return null;
        const r = n.getBoundingClientRect();
        const s = getComputedStyle(n);
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), show: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 };
      };
      return {
        touch: document.documentElement.classList.contains('touch'),
        portrait: innerHeight > innerWidth,
        w: innerWidth,
        h: innerHeight,
        turn: document.querySelector('.tp-turn')?.classList.contains('on') || false,
        turnDisplay: getComputedStyle(document.querySelector('.tp-turn') || document.body).display,
        pad: !!window.__game?.touchpad?.on,
        clock: box('.clock'),
        map: box('.mmap'),
        obj: box('.obj'),
        vitals: box('.vitals'),
        ammo: box('.ammo'),
        mag: box('.a-mag'),
        slots: box('.slots'),
        slotN: document.querySelectorAll('.slots .slot').length,
        fire: box('.tb-fire'),
        jump: box('.tb-jump'),
      };
    });
  const portrait = await measure();
  await p.screenshot({ path: join(out, 'portrait-play.png') });
  console.log('portrait', JSON.stringify(portrait));

  await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await sleep(1500);
  const landscape = await measure();
  await p.screenshot({ path: join(out, 'landscape-play.png') });
  console.log('landscape', JSON.stringify(landscape));
} finally {
  await chrome.close();
  game.stop();
}
