// Makes the profile pictures and calling cards of client/sandbox/cards-bake.js again and keeps them in client/ui/art. They are drawn from free models
// that are not in here (client/ui/art/CREDITS.md: where each is from). usage: node scripts/bake-cards.mjs <the folder they are in> [only: 3,c5]
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { REPO, launchChrome } from './clip/lib.js';
const src = resolve(process.argv[2]), only = process.argv[3];
const v = await createServer({ root: join(REPO, 'client'), configFile: join(REPO, 'vite.config.js'), server: { port: 5198, host: '127.0.0.1', hmr: false, fs: { allow: [REPO, src] } }, logLevel: 'error' });
await v.listen();
const c = await launchChrome({ width: 600, height: 400, life: 6 * 60000 });
try {
  c.page.on('pageerror', (e) => console.log('error', e.stack || e.message));
  c.page.on('console', (m) => m.type() === 'error' && console.log(m.text()));
  await c.page.goto(`http://127.0.0.1:${v.config.server.port}/sandbox/cards-bake.html?src=${src}${only ? `&only=${only}` : ''}`, { waitUntil: 'load' });
  await c.page.waitForFunction('window.done', { timeout: 280000 });
  for (const [name, url] of Object.entries(await c.page.evaluate(() => window.out))) writeFileSync(join(REPO, 'client/ui/art', name), Buffer.from(url.split(',')[1], 'base64')), console.log(name, Math.round(url.length * 0.75));
} finally {
  await c.close();
  await v.close();
}
process.exit(0);
