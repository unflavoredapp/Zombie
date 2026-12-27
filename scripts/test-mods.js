// What is made to go on gear (shared/defs/mods.js), the packs made one out of another, and the backpack a survivor keeps
// between lives and matches (server/packs.js, server/userpacks.js).
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Game } from '../server/game.js';
import { PackStore } from '../server/userpacks.js';
import { ITEM, ITEM_DEFS, RECIPES, FIT, SKINS, LENSES, DYES, PACK_TOTAL, CONT, CONT_DEFS, CONT_TABLES, ZOMBIE_LOOT, SPECIAL_LOOT, inventoryCap } from '../shared/defs.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
import { shotSpread } from '../shared/playersim.js';
import { WEAPONS } from '../shared/defs.js';
import { countItem } from '../server/inventory.js';

let bad = 0;
const check = (name, ok, info = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`);
  if (!ok) bad++;
};
const sent = [];
const game = new Game({ seed: 7, godMode: false, dayLength: 3600, log: () => {}, packs: (m) => sent.push(m) });
let nth = 0;
function join1(g, name) {
  const session = g.onOpen({ send() {}, close() {}, end() {} });
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str(name);
  g.onMessage(session, w.bytes().slice());
  const p = [...g.players.values()].find((q) => q.name === name);
  p.rec = p.rec || { tok: ++nth };
  p.rec.tok ??= ++nth;
  g.ach.bump = () => {}; // (no record behind her here)
  return p;
}
const run = (n, g = game) => {
  for (let i = 0; i < n; i++) g.update(0.05);
};
const p = join1(game, 'Ann');
run(4);
const s = p.state;
game.nearStation = () => true; // (standing at a bench)
const recipe = (out) => RECIPES.find((r) => r.out === out);
const give = (cost) => Object.entries(cost).forEach(([k, n]) => game.giveItem(p, +k, n));
const put = (item) => {
  const i = p.inv.findIndex((x) => !x);
  p.inv[i] = { item, count: 1 };
  return i;
};
const use = (item) => game.useItem(p, p.inv.findIndex((x) => x?.item === item));

check('each fitting, paint, lens and dye is made at the bench', [ITEM.RED_DOT, ITEM.LASER, ...[SKINS, LENSES, DYES].flatMap((o) => Object.keys(o).map(Number))].every((i) => recipe(i)?.station === 'bench' && ITEM_DEFS[i]));

s.weapons[0] = ITEM.AK47;
s.slot = 0;
const cone = (aim) => shotSpread(s, WEAPONS[ITEM.AK47], aim);
const [hip0, aim0] = [cone(false), cone(true)];
p.inv.fill(null);
[ITEM.RED_DOT, ITEM.LASER, ITEM.SKIN_GOLD, ITEM.SKIN_TOXIC].forEach(put);
use(ITEM.RED_DOT);
use(ITEM.LASER);
use(ITEM.SKIN_GOLD);
check('a red dot and a laser go on the gun in hand, and tighten it aimed and from the hip', s.fit === (FIT.DOT | FIT.LASER) && cone(true) < aim0 && cone(false) < hip0, `${aim0.toFixed(4)}->${cone(true).toFixed(4)} ${hip0.toFixed(4)}->${cone(false).toFixed(4)}`);
use(ITEM.SKIN_TOXIC);
check('a second paint gives the first back', p.paint[0] === ITEM.SKIN_TOXIC && countItem(p.inv, ITEM.SKIN_GOLD) === 1);
game.returnSilencer(p, 0);
check('they come off with the gun, back into the pack', s.fit === 0 && p.paint[0] === 0 && [ITEM.RED_DOT, ITEM.LASER, ITEM.SKIN_TOXIC].every((i) => countItem(p.inv, i) === 1));
put(ITEM.LENS_BLUE);
use(ITEM.LENS_BLUE);
check('a lens goes on the flashlight', p.lens === ITEM.LENS_BLUE && countItem(p.inv, ITEM.LENS_BLUE) === 0);

// up through the packs: each made out of the one worn
p.inv.fill(null);
p.backpackItem = ITEM.BACKPACK;
const chain = [ITEM.PACK_TRAIL, ITEM.PACK_RUCK, ITEM.PACK_EXPEDITION, ITEM.PACK_VAULT, ITEM.PACK_ABYSS];
let was = ITEM.BACKPACK;
let ok = true;
for (const out of chain) {
  const { [was]: _, ...rest } = recipe(out).cost;
  give(rest);
  game.craft(p, recipe(out).id);
  ok = ok && p.backpackItem === out && p.inv.every((x) => !x);
  was = out;
}
check('the packs are made one out of another on the back, up to 400 slots, for exactly their cost', ok && inventoryCap(p.backpackItem) === 400 && PACK_TOTAL[ITEM.PACK_ABYSS] === 400, `${p.backpackItem} ${JSON.stringify(p.inv.filter(Boolean))}`);
// everything they are made of is to be found down in the cave: what its containers hold, what its dead drop, and what is made of those
{
  const found = new Set([...ZOMBIE_LOOT, ...SPECIAL_LOOT].map((r) => r[0]));
  for (const c of [CONT.CRATE, CONT.LOCKER, CONT.DIVE, CONT.CACHE, CONT.DUFFEL, CONT.TOOLBOX, CONT.CABINET]) {
    const d = CONT_DEFS[c];
    for (const r of [...(CONT_TABLES[d.table] || []), ...(d.also || [])]) found.add(r[0]);
  }
  for (let more = true; more; ) {
    more = false;
    for (const r of RECIPES) if (!found.has(r.out) && Object.keys(r.cost).every((k) => found.has(+k))) more = !!found.add(r.out);
  }
  const want = [ITEM.RED_DOT, ITEM.LASER, ITEM.SILENCER, ...chain, ...[SKINS, LENSES, DYES].flatMap((o) => Object.keys(o).map(Number))];
  check('everything they are made of is found in the cave', want.every((i) => found.has(i)), want.filter((i) => !found.has(i)).map((i) => ITEM_DEFS[i].name).join());
}

// a death
game.packs.arrived(p.rec.tok, null);
game.giveItem(p, ITEM.PLATE, 3);
game.giveItem(p, ITEM.BANDAGE, 4);
const part = Object.keys(ITEM_DEFS).map(Number).find((i) => ITEM_DEFS[i].cat === 'part');
put(part);
const loose = () => game.items.filter((e) => e && !e.removed && [ITEM.PLATE, ITEM.BANDAGE, ITEM.PACK_ABYSS].includes(e.item)).length;
const lying = loose();
game.killPlayer(p, { force: true });
if (p.alive) check('she dies', false);
check('a death drops nothing out of the backpack, but the car part', p.kept?.pack === ITEM.PACK_ABYSS && loose() === lying && !p.inv.some(Boolean) && !p.kept.items.some((r) => r[0] === part), JSON.stringify(p.kept));
game.spawnHuman(p, { mag: 0, ammo: 0, items: [] });
check('...and it is on her back again when she is back', p.backpackItem === ITEM.PACK_ABYSS && countItem(p.inv, ITEM.PLATE) === 3 && countItem(p.inv, ITEM.BANDAGE) === 4 && !p.kept);
game.spawnHuman(p, { mag: 0, ammo: 0, items: [] });
check('a new run keeps it too, once', countItem(p.inv, ITEM.PLATE) === 3 && countItem(p.inv, ITEM.BANDAGE) === 4);

// leaving, and the next match
sent.length = 0;
const had = new Set(game.items);
game.removePlayer(p);
const fell = game.items.filter((e) => !had.has(e)).map((e) => ITEM_DEFS[e.item]?.name);
const last = sent.at(-1)?.data;
check('leaving saves it and leaves none of it behind', last?.pack === ITEM.PACK_ABYSS && last.items.some((r) => r[0] === ITEM.PLATE && r[1] === 3) && !fell.length, `${JSON.stringify(last)} fell: ${fell}`);
const g2 = new Game({ seed: 8, dayLength: 3600, log: () => {}, packs: (m) => sent.push(m) });
const q = join1(g2, 'Ann');
sent.length = 0;
run(460, g2);
check('nothing is written before what she has is known', sent.length === 0);
g2.packs.arrived(q.rec.tok, JSON.parse(JSON.stringify(last)));
g2.packs.arrived(q.rec.tok, JSON.parse(JSON.stringify(last)));
check('the next match gives it back, once', q.backpackItem === ITEM.PACK_ABYSS && countItem(q.inv, ITEM.PLATE) === 3 && q.lens === ITEM.LENS_BLUE, `${q.backpackItem}, plates ${countItem(q.inv, ITEM.PLATE)}`);
const g3 = new Game({ seed: 9, dayLength: 3600, log: () => {} });
const plain = join1(g3, 'Bo');
g3.giveItem(plain, ITEM.PLATE, 2);
g3.packs.keep(plain);
check('a game with no store keeps none', !plain.kept && countItem(plain.inv, ITEM.PLATE) === 2);

// the store
{
  const file = join(mkdtempSync(join(tmpdir(), 'packs-')), 'packs.json');
  const st = new PackStore({ file });
  const room = { closed: false, recs: new Map([[1, {}]]) };
  const other = { closed: false, recs: new Map([[5, {}]]) };
  check('a new survivor has none', (await st.take('k', room, 1)).data === null);
  st.put('k', room, 1, last);
  check('a second game cannot have it while the first does', (await st.take('k', other, 5)).busy === true);
  st.put('k', other, 5, { items: [] });
  st.release('k', room, 1);
  check('...and gets it as it was left, once they are out', (await st.take('k', other, 5)).data === last);
  await st.close();
  check('it is on disk, and read back', JSON.parse(readFileSync(file, 'utf8')).k.pack === ITEM.PACK_ABYSS && (await new PackStore({ file }).take('k', room, 1)).data.items.length === last.items.length);
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
