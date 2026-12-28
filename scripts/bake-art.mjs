// Makes the pictures of client/sandbox/art-bake.js again and keeps them in client/ui/art. usage: node scripts/bake-art.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { REPO, launchChrome } from './clip/lib.js';
const v = await createServer({ root: join(REPO, 'client'), configFile: join(REPO, 'vite.config.js'), server: { port: 5199, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await v.listen();
const c = await launchChrome({ width: 600, height: 400, life: 3 * 60000 });
try {
  c.page.on('pageerror', (e) => console.log('error', e.message));
  await c.page.goto(`http://127.0.0.1:${v.config.server.port}/sandbox/art-bake.html`, { waitUntil: 'load' });
  await c.page.waitForFunction('window.done', { timeout: 90000 });
  for (const [name, url] of Object.entries(await c.page.evaluate(() => window.out))) writeFileSync(join(REPO, 'client/ui/art', name), Buffer.from(url.split(',')[1], 'base64')), console.log(name);
} finally {
  await c.close();
  await v.close();
}
process.exit(0);
