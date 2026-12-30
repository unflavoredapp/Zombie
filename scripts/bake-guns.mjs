// Makes the plain pictures of what one carries (client/sandbox/guns-bake.js) again and keeps them in client/ui/art/guns. usage: node scripts/bake-guns.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { REPO, launchChrome } from './clip/lib.js';
const v = await createServer({ root: join(REPO, 'client'), configFile: join(REPO, 'vite.config.js'), server: { port: 5199, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
await v.listen();
const c = await launchChrome({ width: 600, height: 400, life: 4 * 60000 });
const to = join(REPO, 'client/ui/art/guns');
mkdirSync(to, { recursive: true });
try {
  c.page.on('pageerror', (e) => console.log('error', e.message));
  c.page.on('console', (m) => /no picture/.test(m.text()) && console.log(m.text()));
  await c.page.goto(`http://127.0.0.1:${v.config.server.port}/sandbox/guns-bake.html`, { waitUntil: 'load' });
  await c.page.waitForFunction('window.done', { timeout: 200000 });
  // (as webp: a quarter of what they are as png)
  const all = await c.page.evaluate(async () => {
    const l = {};
    for (const [k, url] of Object.entries(window.out)) {
      const im = await createImageBitmap(await (await fetch(url)).blob()), cv = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height });
      cv.getContext('2d').drawImage(im, 0, 0);
      l[k] = cv.toDataURL('image/webp', 0.9);
    }
    return l;
  });
  let n = 0;
  for (const [name, url] of Object.entries(all)) {
    const b = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(join(to, `${name}.webp`), b);
    n += b.length;
  }
  console.log(Object.keys(all).length, 'pictures', Math.round(n / 1024), 'KB');
} finally {
  await c.close();
  await v.close();
}
process.exit(0);
