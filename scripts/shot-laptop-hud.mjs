// Laptop browser HUD: a desktop-sized window, mouse and keyboard, no touch controls.
// Writes shots/pr/laptop-hud/laptop-play.png.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { startGame, launchChrome, CHEAP_SETTINGS } from './clip/lib.js';

const out = join('shots', 'pr', 'laptop-hud');
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const game = await startGame(process.cwd(), { seed: 7 });
const chrome = await launchChrome({ width: 1440, height: 900, life: 600_000, storage: { 'stn.settings': CHEAP_SETTINGS } });
const p = chrome.page;
try {
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.goto(game.url, { waitUntil: 'load', timeout: 60000 });
  await sleep(4000);
  const joinBtn = await p.evaluate(() => {
    const n = [...document.querySelectorAll('.sp-joinbtn')].find((x) => x.getBoundingClientRect().width);
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (!joinBtn) throw new Error('no join button');
  await p.mouse.click(joinBtn.x, joinBtn.y);
  for (let i = 0; i < 240 && !(await p.evaluate(() => window.__game?.state === 'playing')); i++) await sleep(500);
  if (!(await p.evaluate(() => window.__game?.state === 'playing'))) throw new Error('never reached play');
  await sleep(1200);
  const info = await p.evaluate(() => {
    const box = (sel) => {
      const n = document.querySelector(sel);
      if (!n) return null;
      const r = n.getBoundingClientRect();
      const s = getComputedStyle(n);
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), show: s.display !== 'none' && r.width > 0, opacity: s.opacity };
    };
    return {
      touch: document.documentElement.classList.contains('touch'),
      compact: document.querySelector('.stn-ui')?.classList.contains('hud-compact') || false,
      w: innerWidth,
      h: innerHeight,
      pad: !!window.__game?.touchpad?.on,
      vitals: box('.vitals'),
      hp: box('.v-hp'),
      batt: box('.v-flash'),
      slots: box('.slots'),
      ammo: box('.ammo'),
      ico: box('.w-ico'),
      weapon: document.querySelector('.w-name')?.textContent || '',
      mag: document.querySelector('.a-mag')?.textContent || '',
      reserve: document.querySelector('.a-res')?.textContent || '',
      ammoAboveSlots: (() => {
        const a = document.querySelector('.ammo')?.getBoundingClientRect();
        const s = document.querySelector('.slots')?.getBoundingClientRect();
        return !!(a && s && a.bottom <= s.top + 2);
      })(),
      steady: document.querySelector('.vitals')?.classList.contains('steady') || false,
    };
  });
  await p.screenshot({ path: join(out, 'laptop-play.png') });
  console.log('laptop', JSON.stringify(info));
  await p.keyboard.press('2');
  await sleep(800);
  const pistol = await p.evaluate(() => ({
    weapon: document.querySelector('.w-name')?.textContent || '',
    mag: document.querySelector('.a-mag')?.textContent || '',
    reserve: document.querySelector('.a-res')?.textContent || '',
    ico: getComputedStyle(document.querySelector('.w-ico')).display,
  }));
  await p.screenshot({ path: join(out, 'laptop-pistol.png') });
  console.log('pistol', JSON.stringify(pistol));
} finally {
  await chrome.close();
  game.stop();
}
