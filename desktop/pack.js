// Puts the desktop game together, but for what is Windows' own (Electron, node.exe, node_modules): node desktop/pack.js <folder>
// <folder>/resources/app the launcher, <folder>/game the server and the built page, with files.json: what the launcher checks. Build first (npm run build).
import { cpSync, rmSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('..', import.meta.url)), to = process.argv[2], game = join(to, 'game');
for (const d of ['server', 'shared', 'dist', 'credits']) rmSync(join(game, d), { recursive: true, force: true });
rmSync(join(to, 'resources', 'app'), { recursive: true, force: true });
mkdirSync(game, { recursive: true });
for (const d of ['server', 'shared', 'dist', 'package.json', 'LICENSE']) cpSync(join(from, d), join(game, d), { recursive: true });
for (const [f, name] of [['client/audio/radio/CREDITS.md', 'radio.md'], ['client/audio/samples/CREDITS.md', 'sounds.md'], ['client/models/guns/CREDITS.txt', 'guns.txt'], ['client/models/cars/CREDITS.md', 'cars.md'], ['client/ui/fonts/michroma-LICENSE.txt', 'font-michroma.txt'], ['client/ui/art/CREDITS.md', 'pictures.md']]) cpSync(join(from, f), join(game, 'credits', name));
cpSync(join(from, 'desktop', 'run.mjs'), join(game, 'run.mjs'));
cpSync(join(from, 'desktop', 'app'), join(to, 'resources', 'app'), { recursive: true });
const list = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else list.push([relative(game, p).replaceAll('\\', '/'), statSync(p).size, createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16)]);
  }
};
for (const d of ['server', 'shared', 'dist']) walk(join(game, d));
for (const f of ['run.mjs', 'package.json']) list.push([f, statSync(join(game, f)).size, createHash('sha256').update(readFileSync(join(game, f))).digest('hex').slice(0, 16)]);
writeFileSync(join(game, 'files.json'), JSON.stringify(list));
console.log(`${list.length} files, ${(list.reduce((s, f) => s + f[1], 0) / 1e6).toFixed(1)} MB`);
