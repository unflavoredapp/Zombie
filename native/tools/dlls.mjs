// The data dlls (gear, look, screens, textures, models, vehicles, sounds, map_*): each is one pack (src/base/pack.h) and nothing else. Taken apart again, and made.
//   node tools/dlls.mjs unpack <folder with the dlls> <folder for what is in them>
//   node tools/dlls.mjs list <a dll>
//   node tools/dlls.mjs make <out.dll> [name=]file ...        (GCC=<a mingw-w64 gcc>: none: x86_64-w64-mingw32-gcc-posix, on Windows gcc)
//   node tools/dlls.mjs all <folder with what is in them> <folder for the dlls> [gear look ...]       as build.sh does it: news and tips out of native/data. Only those older than what goes in
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const native = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GCC = process.env.GCC || (process.platform === 'win32' ? 'gcc' : 'x86_64-w64-mingw32-gcc-posix');

// ---- what is in one: 'OGPK', how many, then of each its hash, where, how long, where its name is
function packOf(file) {
  const b = fs.readFileSync(file);
  for (let at = b.indexOf('OGPK'); at >= 0; at = b.indexOf('OGPK', at + 1)) {
    const n = b.readUInt32LE(at + 4);
    if (!n || n > 4096) continue;
    const l = [];
    for (let k = 0; k < n; k++) {
      const e = at + 8 + k * 32, off = Number(b.readBigUInt64LE(e + 8)), size = Number(b.readBigUInt64LE(e + 16)), nm = at + b.readUInt32LE(e + 24);
      if (at + off + size > b.length || nm >= b.length) break;
      l.push({ name: b.toString('utf8', nm, b.indexOf(0, nm)), data: b.subarray(at + off, at + off + size) });
    }
    if (l.length === n) return l;
  }
  return null;
}
function unpack(from, to) {
  fs.mkdirSync(to, { recursive: true });
  // (in the order the game looks through them, src/game/main.cpp: what lies in two of them is taken from the first, the other one is old)
  const first = ['gear', 'look', 'screens', 'textures', 'models', 'vehicles', 'sounds'], at = (n) => { const k = first.indexOf(n.slice(0, -4).toLowerCase()); return k < 0 ? 99 : k; }, had = new Set();
  for (const f of fs.readdirSync(from).filter((n) => /\.dll$/i.test(n)).sort((x, y) => at(x) - at(y) || (x < y ? -1 : 1))) {
    const l = (packOf(path.join(from, f)) || []).filter((e) => !had.has(e.name));
    for (const e of l) { had.add(e.name); fs.writeFileSync(path.join(to, path.basename(e.name)), e.data); }
    if (l.length) console.log(f, '->', l.map((e) => e.name).join(' '));
  }
}

// ---- and one made: tools/pack.py's pack, as the one thing in a dll
const M = (1n << 64n) - 1n;
function hash(s) { let h = 14695981039346656037n; for (const c of Buffer.from(s)) h = ((h ^ BigInt(c)) * 1099511628211n) & M; return h; }
function pack(out, args) {
  const l = args.map((a) => { const k = a.search(/=(?![\\/]?$)/), name = k > 0 && !/^[a-z]:[\\/]/i.test(a) ? a.slice(0, k) : path.basename(a), file = name === path.basename(a) && k < 0 ? a : a.slice(k + 1); return { name, file, h: hash(name) }; }).sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0));
  const line = (v) => Math.floor((v + 63) / 64) * 64, names = Buffer.concat(l.map((e) => Buffer.from(e.name + '\0'))), head = 8 + 32 * l.length;
  const top = Buffer.alloc(line(head + names.length));
  top.write('OGPK'); top.writeUInt32LE(l.length, 4); names.copy(top, head);
  let off = top.length, nm = head;
  l.forEach((e, k) => { const at = 8 + k * 32; e.at = off; e.size = fs.statSync(e.file).size; top.writeBigUInt64LE(e.h, at); top.writeBigUInt64LE(BigInt(off), at + 8); top.writeBigUInt64LE(BigInt(e.size), at + 16); top.writeUInt32LE(nm, at + 24); nm += Buffer.byteLength(e.name) + 1; off = line(off + e.size); });
  const f = fs.openSync(out, 'w');
  fs.writeSync(f, top);
  for (const e of l) { fs.writeSync(f, fs.readFileSync(e.file)); const gap = line(e.at + e.size) - e.at - e.size; if (gap) fs.writeSync(f, Buffer.alloc(gap)); }
  fs.closeSync(f);
}
function make(dll, args) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ffdll-')), p = path.join(tmp, 'x.pak').replaceAll('\\', '/'), s = path.join(tmp, 'x.s'), o = path.join(tmp, 'x.o');
  pack(p, args);
  fs.writeFileSync(s, `.section .rdata,"dr"\n.globl pack\n.balign 64\npack:\n.incbin "${p}"\n.section .drectve\n.ascii " -export:pack,data"\n`);
  execFileSync(GCC, ['-c', s, '-o', o], { stdio: 'inherit' });
  execFileSync(GCC, ['-shared', '-nostdlib', '-s', '-Wl,--no-insert-timestamp', '-Wl,-e,0', '-o', dll, o], { stdio: 'inherit' });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(path.basename(dll), (fs.statSync(dll).size / 1e6).toFixed(1), 'MB');
}
// (what goes into which: build.sh says it, in its lines that begin with "data")
function all(cooked, out, only) {
  fs.mkdirSync(out, { recursive: true });
  const sh = fs.readFileSync(path.join(native, 'build.sh'), 'utf8'), jobs = [];
  for (const m of sh.matchAll(/^ {2}data (\w+) (.+)$/gm)) jobs.push([m[1], m[2].trim().split(/\s+/).map((a) => a.replace('$C/', cooked.replaceAll('\\', '/') + '/').replace(/=data\//, '=' + native.replaceAll('\\', '/') + '/data/'))]);
  for (const f of fs.readdirSync(cooked).filter((n) => n.endsWith('.map')).sort()) { const m = f.slice(0, -4); jobs.push(['map_' + m, ['map', 'sky', 'rooms'].map((x) => `${cooked}/${m}.${x}`).filter((x) => fs.existsSync(x))]); }
  for (const [name, args] of jobs) {
    if (only.length && !only.includes(name)) continue;
    const files = args.map((a) => (/^\w+\.json=/.test(a) ? a.slice(a.indexOf('=') + 1) : a)), gone = files.filter((f) => !fs.existsSync(f));
    if (gone.length) { console.log(name, 'not made: there is no', gone.join(', ')); continue; }
    const dll = path.join(out, name + '.dll');
    if (fs.existsSync(dll) && !only.length && files.every((f) => fs.statSync(f).mtimeMs <= fs.statSync(dll).mtimeMs)) continue;
    make(dll, args);
  }
}

const [what, a, b, ...more] = process.argv.slice(2);
if (what === 'unpack' && b) unpack(a, b);
else if (what === 'list' && a) for (const e of packOf(a) || []) console.log(String(e.data.length).padStart(11), e.name);
else if (what === 'make' && b) make(a, [b, ...more]);
else if (what === 'all' && b) all(a, b, more);
else console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 5).map((l) => l.slice(3)).join('\n'));
