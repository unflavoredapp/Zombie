// The bots' names, what they write and what the places on each map are called, as one table (words.json in the pack).
//   node tools/words.mjs <out>
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..');
const { NAMES } = await import(path.join(root, 'server/bots.js'));
const src = fs.readFileSync(path.join(root, 'server/botchat.js'), 'utf8');
const LINES = new Function(`return ${src.match(/const LINES = (\{[\s\S]*?\n\});/)[1]}`)();
const TEAM = new Function(`return ${src.match(/const TEAM = new Set\((\[[^\]]*\])\)/)[1]}`)();
const SORE = new Function(`return ${src.match(/const SORE = new Set\((\[[^\]]*\])\)/)[1]}`)();
const places = {};
for (const id of ['harrow', 'meridian', 'kestrel', 'frostpeak']) places[id] = (await import(path.join(root, `shared/${id}.js`))).PLACES;
fs.writeFileSync(process.argv[2], JSON.stringify({ names: NAMES, lines: LINES, team: TEAM, sore: SORE, places }));
console.log(NAMES.length, 'names,', Object.values(LINES).flat().length, 'lines');
process.exit(0);
