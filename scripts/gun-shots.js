// The held guns, photographed in the sandbox: node scripts/gun-shots.js <mode> [--items a,b] [--out dir]
//   side: from its left, flat, in the studio's light. hip / ads: in the hands, in the game's light. reload: a strip of it
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { REPO, parseArgs, startVite, launchChrome, shoot, LIFE_MAX } from './clip/lib.js';
import { ITEM, WEAPONS } from '../shared/defs.js';
const args = parseArgs(process.argv.slice(2), { out: join(REPO, 'shots', 'guns') });
const mode = args._?.[0] || process.argv[2] || 'side';
const ALL = ['PISTOL', 'REVOLVER', 'DEAGLE', 'MP5', 'AK47', 'M4A1', 'SHOTGUN', 'DB_SHOTGUN', 'HUNTING_RIFLE', 'AT_RIFLE', 'CROSSBOW', 'RPG', 'FLAREGUN', 'FLAMETHROWER'].filter((k) => ITEM[k]);
const items = args.items ? String(args.items).split(',') : ALL;
mkdirSync(String(args.out), { recursive: true });
const vite = await startVite(REPO);
let chrome;
try {
  chrome = await launchChrome({ width: 1100, height: 620, life: LIFE_MAX });
  for (const k of items) {
    const id = ITEM[k];
    const base = `${vite.url}/sandbox/models-test.html?vm=${id}`;
    const pistol = ['PISTOL', 'REVOLVER', 'DEAGLE', 'FLAREGUN'].includes(k);
    const f = (n) => join(String(args.out), `${k}-${n}.png`);
    if (mode === 'side') await shoot(chrome.page, `${base}&light=game&ldir=${args.right ? 1 : -1},1.3,0.5&act=idle&t=0.5&hide=LR&wcam=${args.yaw || (args.right ? 1.5708 : -1.5708)},${args.pitch || 0},1.2,0,${pistol ? 0.01 : 0.03},${k === 'DEAGLE' ? -0.112 : pistol ? -0.075 : k === 'AT_RIFLE' ? -0.35 : -0.14}&ortho=${pistol ? 0.095 : k === 'AT_RIFLE' ? 0.45   : 0.3}`, { file: f(args.right ? 'right' : 'side'), w: 1100, h: 620, wait: 1500 });
    if (mode === 'hip' || mode === 'fire') await shoot(chrome.page, `${base}&light=game&act=${mode === 'fire' ? 'fire' : 'idle'}&t=${args.t || (mode === 'fire' ? 0.02 : 0.5)}`, { file: f(mode), w: 1100, h: 620, wait: 1500 });
    if (mode === 'reload') {
      const T = WEAPONS[id].reload;
      await shoot(chrome.page, `${base}&light=game&act=reload&ts=${[0.08, 0.18, 0.28, 0.38, 0.48, 0.58, 0.68, 0.78, 0.9].map((q) => (q * T).toFixed(2)).join()}`, { file: f('reload'), w: 1200, h: 760, wait: 2500 });
    }
    process.stdout.write(k + ' ');
  }
} finally {
  if (chrome) await chrome.close();
  vite.stop();
}
