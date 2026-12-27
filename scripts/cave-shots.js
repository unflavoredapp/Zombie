// Pictures of the cave (map 4) in the real game, for looking at it and for a pull request. The browser is
// scripts/clip/lib.js's launchChrome (CLAUDE.md). usage: node scripts/cave-shots.js [--only a,b] [--seed 5] [--build]
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { REPO, parseArgs, sleep, startGame, launchChrome, LIFE_MAX, CHEAP_SETTINGS } from './clip/lib.js';
import { createCave } from '../shared/cave.js';
import { ITEM, ZTYPE } from '../shared/defs.js';


const args = parseArgs(process.argv.slice(2), { out: join(REPO, 'shots', 'cave'), seed: '5' });
const w = createCave(+args.seed);
const R = Object.fromEntries(w.cave.rooms.map((r) => [r.name, r]));
const eye = (x, z, up = 1.6) => [x, w.heightAt(x, z) + up, z];
const see = (x, z, tx, tz, up = 1.6, tup = 1.6) => [...eye(x, z, up), ...eye(tx, tz, tup)];
const P = w.cave.pit;
// a creature: gone to where it lives, and looked at from in front of it [d m off, up m, the height looked at]
const beast = (type, x, z, d, up, look) => Object.assign(eye(x, z), { track: { type, d, up, look } });
const sw = w.cave.swimmers.find((q) => Math.hypot(q.x - 68, q.z - 286) < 30);
const pr = w.cave.perches[3];
const V = {
  church: see(R.church.x - 8, R.church.z + 7, R.church.x + 5, R.church.z - 4, 1.8, 3),
  chief: see(R.chief.x + 20, R.chief.z + 14, R.chief.x - 10, R.chief.z - 8, 2.4, 5),
  relief: see(R.relief.x + 9, R.relief.z + 9, R.relief.x - 6, R.relief.z - 5, 1.8, 3),
  grotto: see(R.grotto.x + 8, R.grotto.z + 6, R.grotto.x - 7, R.grotto.z - 6, 1.8, 1.6),
  hades: see(R.hades.x + 9, R.hades.z + 8, R.hades.x - 8, R.hades.z - 7, 1.8, 2),
  snowball: see(R.snowball.x + 7, R.snowball.z + 5, R.snowball.x - 6, R.snowball.z - 5, 1.8, 2),
  start: see(w.start.x - 3, w.start.z + 9, w.car.x, w.car.z, 2, 2),
  rotunda: see(R.rotunda.x - 14, R.rotunda.z + 10, R.rotunda.x + 6, R.rotunda.z - 6, 2.4, 4),
  star: see(R.star.x - 10, R.star.z + 8, R.star.x + 6, R.star.z - 4, 1.8, 4),
  pit: see(P.x + P.r + 3, P.z, P.x - P.r, P.z, 3, -4),
  dome: see(R.dome.x + 10, R.dome.z + 8, R.dome.x - 4, R.dome.z - 4, 1.8, 12),
  river: see(R.lethe.x + 12, R.lethe.z - 8, R.lethe.x - 8, R.lethe.z + 6, 10.6, 8),
  under: [-122, -5, 265.5, -140, -5.2, 264],
  maelstrom: see(R.maelstrom.x + 24, R.maelstrom.z - 8, w.cave.lair.x, w.cave.lair.z, 2, 3),
  listener: beast(ZTYPE.LISTENER, R.star.x + 6, R.star.z, 2.6, 1.7, 1.25),
  hanger: beast(ZTYPE.HANGER, pr.x + 6, pr.z, 3.4, -0.6, 0.7),
  drowned: beast(ZTYPE.DROWNED, sw.x + 4, sw.z, 2.6, 0.5, 0.45),
  crystal: see(R.crystal.x + 8, R.crystal.z + 14, R.crystal.x - 6, R.crystal.z - 8, 2, 4),
  roaring: see(R.roaring.x + 16, R.roaring.z + 6, R.roaring.x - 14, R.roaring.z - 4, 2, 4),
  shaft: (() => { const d = w.cave.drops[1]; return [d.stand.x + (d.stand.x - d.hang.x) * 0.2, d.top + 2.4, d.stand.z + (d.stand.z - d.hang.z) * 0.2, d.hang.x + (d.hang.x - d.stand.x) * 1.4, d.top - 12, d.hang.z + (d.hang.z - d.stand.z) * 1.4]; })(),
  sightless: beast(ZTYPE.BOSS_SIGHTLESS, w.cave.lair.x + 14, w.cave.lair.z, 7.5, 2.2, 2.5),
};
const names = args.only ? String(args.only).split(',') : [...Object.keys(V), 'ledge', 'rappel', 'botrope', 'crawl', 'dive', 'map'];
mkdirSync(String(args.out), { recursive: true });
let game = null;
let chrome = null;
try {
  game = await startGame(REPO, { seed: +args.seed, build: !!args.build });
  chrome = await launchChrome({ width: 1100, height: 620, life: LIFE_MAX, storage: { 'stn.settings': CHEAP_SETTINGS } });
  const p = chrome.page;
  p.on('pageerror', (e) => console.log('[page]', e.message));
  p.on('console', (m) => m.type() === 'error' && console.log('[console]', m.text().slice(0, 700)));
  await p.evaluateOnNewDocument(() => { const e = console.error.bind(console); console.error = (...a) => e(...a, new Error().stack.split('\n').slice(2, 8).join(' | ')); });
  await p.goto(game.url, { waitUntil: 'load', timeout: 60000 });
  await sleep(3500);
  // (a game made in the menu, as anybody makes one: map 4, twelve bots)
  const press = (t) => p.evaluate((x) => { const b = [...document.querySelectorAll('button')].filter((q) => q.offsetParent && q.textContent.trim().toLowerCase() === x).pop(); b?.click(); return !!b; }, t);
  for (const t of ['create game', 'map 4: cave', '12', 'create & join']) {
    if (!(await press(t))) throw new Error(`no button "${t}"`);
    await sleep(700);
  }
  for (let i = 0; i < 160 && !(await p.evaluate(() => !!(window.__game && window.__game.myId && window.__game.vm))); i++) await sleep(250);
  await sleep(1500);
  const chat = (t) => p.evaluate((x) => window.__game.conn.chat(x), t);
  for (let i = 0; i < 120 && !(await p.evaluate(() => !!window.__game.staticWorld)); i++) await sleep(500);
  if (!(await p.evaluate(() => window.__game.world?.kind === 4))) {
    console.log('(the menu did not make a cave)');
    await chat('/map4');
  }
  for (let i = 0; i < 160 && !(await p.evaluate(() => window.__game.world?.kind === 4 && !!window.__game.staticWorld)); i++) await sleep(500);
  await sleep(6000);
  for (let i = 0; i < 120 && (await p.evaluate(() => window.__game.state !== 'playing')); i++) await sleep(500);
  await sleep(1500);
  if (names.includes('brief')) await p.screenshot({ path: join(String(args.out), 'brief.png') });
  await p.evaluate(() => window.__game.briefing?.hide());
  await chat('/god');
  await p.keyboard.press('KeyF'); // (the torch on)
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
      if (s && s.worn) {
        const e = g.entities.ents.get(window.__worn);
        if (e) {
          e.view.setBackpack(true);
          const a = e.ryaw + 0.7;
          R.camera.position.set(e.rx + Math.sin(a) * 2.4, e.ry + 1.7, e.rz + Math.cos(a) * 2.4);
          R.camera.lookAt(e.rx, e.ry + 1.1, e.rz);
          R.camera.updateMatrixWorld();
        }
      } else if (s && s.rope) {
        const e = [...g.entities.ents.values()].find((o) => o.kind === 1 && o.id !== g.myId && Math.hypot(o.rx - s.rope.x, o.rz - s.rope.z) < 0.3 && o.ry > 4);
        if (e) {
          const a = e.ryaw + 2.2;
          R.camera.position.set(e.rx - Math.sin(a) * 3, e.ry + 1.2, e.rz - Math.cos(a) * 3);
          R.camera.lookAt(e.rx, e.ry + 1.0, e.rz);
          R.camera.updateMatrixWorld();
        }
      } else if (s && s.type !== undefined) {
        let e = null;
        let bd = 1e9;
        for (const o of g.entities.ents.values()) {
          const d = Math.hypot(o.rx - g.renderPos.x, o.rz - g.renderPos.z);
          if (o.ztype === s.type && !o.dead && d < bd) [e, bd] = [o, d];
        }
        if (e) {
          const a = e.ryaw + 0.5;
          R.camera.position.set(e.rx - Math.sin(a) * s.d, e.ry + s.up, e.rz - Math.cos(a) * s.d);
          R.camera.lookAt(e.rx, e.ry + s.look, e.rz);
          R.camera.updateMatrixWorld();
        }
        window.__seen = e ? `${e.rx.toFixed(1)},${e.ry.toFixed(1)},${e.rz.toFixed(1)}` : 'none';
      } else if (s) {
        R.camera.position.set(s[0], s[1], s[2]);
        R.camera.lookAt(s[3], s[4], s[5]);
        R.camera.updateMatrixWorld();
      }
      if (s) {
        g.lights.flashlight.intensity = 24; // (the torch in our hand, on)
        g.lights.flashlight.updateMatrixWorld();
      }
      return draw(post, s ? false : vm);
    };
  });
  // a gun with everything on it, a great pack and the makings of more (gear: aimed from the hip; aim: down the red dot; bag, craft: the
  // inventory screen; worn: a survivor from behind in them)
  const act = (item, a = 5) => p.evaluate(([it, k]) => { const g = window.__game; const i = g.inventory.slots.findIndex((x) => x?.item === it); if (i >= 0) g.conn.action(k, i); return i; }, [item, a]);
  let dressed = false;
  const dress = async () => {
    if (dressed) return;
    dressed = true;
    await chat('/give pack_abyss');
    await sleep(400);
    await act(ITEM.PACK_ABYSS, 10);
    await sleep(300);
    for (const t of ['ak47', 'red_dot', 'laser', 'skin_gold', 'lens_blue', 'dye_crimson', 'leather 60', 'plate 30', 'gunparts 40', 'wire 50', 'rope 20', 'cloth 60', 'medkit 3', 'chem 12', 'skin_abyss 2', 'lens_red', 'pack_vault', 'juggernaut', 'grenade 4', 'ammo_762 120']) {
      await chat(`/give ${t}`);
      await sleep(180);
    }
    await act(ITEM.AK47);
    await sleep(500);
    await p.keyboard.press('Digit1');
    await sleep(900);
    for (const it of [ITEM.RED_DOT, ITEM.LASER, ITEM.SKIN_GOLD, ITEM.LENS_BLUE, ITEM.DYE_CRIMSON]) {
      await act(it);
      await sleep(350);
    }
  };
  for (const n of names) {
    if (n === 'brief' || n.startsWith('climb')) continue;
    // every camouflage, on the gun in hand: camo-<gun item>-<paint item>, everything fitted (camos: all of them on one gun)
    if (n.startsWith('camo-')) {
      const [, gun, paint, aim] = n.split('-'); // (-aim: down its sights)
      await p.evaluate(() => { window.__shot = null; document.body.classList.add('shot'); });
      await chat(`/tp ${R.rotunda.x - 14} ${R.rotunda.z + 10}`);
      await sleep(900);
      await dress();
      await p.evaluate(([g0, sk, ads]) => {
        const g = window.__game;
        window.__aim = ads === true;
        // (left, right: looked at from beside that hand)
        const V = g.renderer.vmCamera;
        V.position.set(...(ads === 'left' ? [-0.3, 0.12, -0.42] : ads === 'right' ? [0.5, 0.1, -0.12] : [0, 0, 0]));
        if (typeof ads === 'string') V.lookAt(...(ads === 'left' ? [0.14, -0.16, -0.62] : [0.16, -0.2, -0.3]));
        else V.rotation.set(0, 0, 0);
        const up = g.vm.update.bind(g.vm);
        g.vm.__up ||= up;
        g.vm.update = (dt, s) => { if (g.vm.itemId !== g0) g.vm.setItem(g0); g.vm.drawT = 1; g.vm.__up(dt, { ...s, fit: sk ? 7 : 0, skin: sk, speed: 0, sprint: false, aiming: !!window.__aim, wallDist: 99 }); g.vm.adsT = window.__aim ? 1 : 0; g.renderer.vmHemi.intensity = Math.max(g.renderer.vmHemi.intensity, 1.6); };
      }, [ITEM[gun], ITEM[paint] || 0, aim === 'aim' || aim || false].map((x) => (x === 'aim' ? true : x)));
      await sleep(1300);
      await p.screenshot({ path: join(String(args.out), `${n}.png`), clip: aim ? { x: 190, y: 100, width: 720, height: 420 } : { x: 380, y: 200, width: 720, height: 420 } });
      process.stdout.write(`${n} `);
      continue;
    }
    if (['gear', 'aim', 'bag', 'worn'].includes(n)) {
      await p.evaluate(() => { window.__shot = null; document.body.classList.remove('shot'); });
      await chat(`/tp ${R.rotunda.x - 14} ${R.rotunda.z + 10}`);
      await sleep(1500);
      await dress();
      if (n === 'bag') await p.evaluate(() => window.__game.toggleInventory(true));
      if (n === 'aim') await p.evaluate(() => { window.__game.input.keys?.add?.('x'); window.__aim = true; });
      if (n === 'aim') await p.mouse.down({ button: 'right' });
      if (n === 'worn') await p.evaluate(() => { const g = window.__game; const st = g.conn.styles.get(g.myId); for (const e of g.entities.ents.values()) if (e.kind === 1 && e.id !== g.myId && e.view && Math.hypot(e.rx - g.renderPos.x, e.rz - g.renderPos.z) < 60) { g.conn.styles.set(e.id, st); e.packOn = true; e.view.setBackpack(true); window.__worn = e.id; break; } window.__shot = { rope: null, type: undefined, worn: true }; });
      await sleep(2500);
      await p.screenshot({ path: join(String(args.out), `${n}.png`) });
      if (n === 'bag') await p.evaluate(() => window.__game.toggleInventory(false));
      if (n === 'aim') await p.mouse.up({ button: 'right' });
      await p.evaluate(() => { window.__shot = null; document.body.classList.add('shot'); });
      process.stdout.write(`${n} `);
      continue;
    }
    if (n === 'rappel' || n === 'ledge' || n === 'botrope' || n === 'crawl') {
      const d = w.cave.drops[1];
      await p.evaluate(() => { window.__shot = null; document.body.classList.remove('shot'); });
      const [cx, cz] = [w.cave.lines.find((l) => l.name === 'corkscrew').pts[12], w.cave.lines.find((l) => l.name === 'corkscrew').pts[13]];
      if (n === 'crawl') await chat(`/tp ${cx} ${cz}`);
      else await chat('/rope 2');
      await sleep(2500);
      await p.evaluate((a) => { window.__game.input.yaw = a[0]; window.__game.input.pitch = a[1]; }, n === 'crawl' ? [2.7, -0.05] : [Math.atan2(-(d.hang.x - d.stand.x), -(d.hang.z - d.stand.z)), -0.45]);
      if (n === 'rappel' || n === 'botrope') {
        await p.evaluate(() => window.__game.conn.action(40, 1));
        await sleep(700);
        await p.keyboard.down('KeyS');
        await sleep(1700);
        if (n === 'rappel') await p.screenshot({ path: join(String(args.out), `${n}.png`) });
        if (names.includes('climb')) {
          await p.keyboard.up('KeyS');
          await p.keyboard.down('KeyW');
          await sleep(900);
          for (const k of [1, 2]) await p.screenshot({ path: join(String(args.out), `climb${k}.png`) }), await sleep(260);
          await p.keyboard.up('KeyW');
          await p.keyboard.down('KeyS');
        }
        await sleep(4500);
        await p.keyboard.up('KeyS');
        if (n === 'botrope') {
          // (from below, till one of the bots is on its way down)
          await p.evaluate(() => document.body.classList.add('shot'));
          for (let i = 0; i < 120; i++) {
            const at = await p.evaluate((q) => {
              const g = window.__game;
              for (const e of g.entities.ents.values()) if (e.kind === 1 && e.id !== g.myId && Math.hypot(e.rx - q.x, e.rz - q.z) < 0.3 && e.ry > 6 && e.ry < 24) return [e.rx, e.ry, e.rz];
              return null;
            }, d.hang);
            if (at) {
              await p.evaluate((q) => { window.__shot = { rope: q, type: undefined }; }, { ...d.hang });
              await sleep(250);
              break;
            }
            await sleep(250);
          }
        }
      } else await sleep(2000);
      if (n !== 'rappel') await p.screenshot({ path: join(String(args.out), `${n}.png`) });
      await p.evaluate(() => { window.__shot = null; document.body.classList.add('shot'); });
      process.stdout.write(`${n} `);
      continue;
    }
    if (n === 'dive' || n === 'map') {
      // (as it is played: under Lake Lethe with the HUD up; then the map)
      await p.evaluate(() => { window.__shot = null; document.body.classList.remove('shot'); });
      await chat(`/tp ${R.lethe.x} ${R.lethe.z}`);
      await sleep(2500);
      if (n === 'dive') await p.keyboard.down('ControlLeft');
      else await p.keyboard.press('KeyM');
      await sleep(4500);
      await p.screenshot({ path: join(String(args.out), `${n}.png`) });
      if (n === 'dive') await p.keyboard.up('ControlLeft');
      await p.evaluate(() => document.body.classList.add('shot'));
      process.stdout.write(`${n} `);
      continue;
    }
    const v = V[n];
    await chat(`/tp ${v[0].toFixed(1)} ${v[2].toFixed(1)}`);
    await p.evaluate((s) => (window.__shot = s.track || s.v), { v: [...v], track: v.track });
    await sleep(5000);
    await p.screenshot({ path: join(String(args.out), `${n}.png`) });
    process.stdout.write(`${n}${v.track ? ` (${await p.evaluate(() => window.__seen)})` : ''} `);
  }
  console.log('');
} finally {
  if (chrome) await chrome.close();
  if (game) game.stop();
}
