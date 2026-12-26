// Admin spectate, the 45 s down clock, a scavenged defibrillator and armour tiers, and a crafted silencer.
// usage: node scripts/test-spectate-scavenge.js [seed]
import { Game } from '../server/game.js';
import { C2S, PROTOCOL_VERSION, Writer, Reader, S2C } from '../shared/protocol.js';
import { DOWN_TIME, SERVER_DT } from '../shared/constants.js';
import { ITEM, ITEM_DEFS, LOOT_TABLES, CONT_TABLES, RECIPES, CONSUMABLES, isFirearm } from '../shared/defs.js';
import { ZONE } from '../shared/defs.js';

const seed = +(process.argv[2] || 4242);
const fails = [];
const check = (name, ok, info = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`);
  if (!ok) fails.push(name);
};

const has = (table, item) => table.some(([id]) => id === item);
check('downed survivors have 45 seconds', DOWN_TIME === 45);
check('a defibrillator is a consumable that revives', !!CONSUMABLES[ITEM.DEFIB]?.revive);
check('clinics, cabinets and medical searches can turn up a defibrillator', has(LOOT_TABLES[ZONE.CLINIC], ITEM.DEFIB) && has(CONT_TABLES.cabinet, ITEM.DEFIB) && has(CONT_TABLES.medical, ITEM.DEFIB));
check('padded jackets, kevlar and riot vests are all scavenged', has(LOOT_TABLES[ZONE.MOTEL], ITEM.JACKET) && has(LOOT_TABLES[ZONE.CHECKPOINT], ITEM.KEVLAR) && has(LOOT_TABLES[ZONE.MILITARY], ITEM.RIOT) && has(CONT_TABLES.military, ITEM.RIOT));
check('riot armour is heavier than kevlar', ITEM_DEFS[ITEM.RIOT].armor > ITEM_DEFS[ITEM.KEVLAR].armor && ITEM_DEFS[ITEM.RIOT].absorb > ITEM_DEFS[ITEM.KEVLAR].absorb);
check('a silencer is crafted at the bench', RECIPES.some((r) => r.out === ITEM.SILENCER && r.station === 'bench'));

function client(game, name) {
  const c = { name, id: 0 };
  c.conn = {
    send(bytes) {
      const r = new Reader(bytes.slice ? bytes.slice().buffer : bytes);
      if (r.u8() === S2C.WELCOME) c.id = r.u16();
    },
  };
  c.session = game.onOpen(c.conn);
  const w = new Writer(64);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str(name);
  game.onMessage(c.session, w.bytes().slice());
  c.p = () => game.players.get(c.id);
  return c;
}

const game = new Game({ seed, dayLength: 3600, devAdmin: true, log: () => {} });
const tick = (n = 2) => {
  for (let i = 0; i < n; i++) game.update();
};
const A = client(game, 'Admin');
const B = client(game, 'Briar');
tick();
const admin = A.p();
const briar = B.p();
check('both joined', !!admin && !!briar);
check('the down clock starts at 45 s', (game.goDown(briar), briar.bleed === DOWN_TIME * game.diff.down), `bleed ${briar.bleed}`);
game.revive(briar, admin);

admin.inv.fill(null);
admin.inv[0] = { item: ITEM.SILENCER, count: 1 };
const pistol = admin.state.weapons.find((id) => isFirearm(id));
check('the admin starts with a gun to fit', !!pistol, admin.state.weapons.join(','));
if (pistol) {
  admin.state.slot = admin.state.weapons.indexOf(pistol);
  game.useItem(admin, 0);
  check('using the silencer fits it to the gun in hand', !!(admin.silenced & (1 << admin.state.slot)) && !admin.inv[0], `silenced ${admin.silenced}`);
}

briar.state.x += 40;
briar.state.z += 12;
game.debugCommand(admin, ['spectate', 'Briar']);
tick(1);
check('spectate puts the admin on that survivor', admin.spectateId === briar.id && Math.hypot(admin.state.x - briar.state.x, admin.state.z - briar.state.z) < 0.01, `at ${admin.state.x.toFixed(1)},${admin.state.z.toFixed(1)}`);
game.debugCommand(admin, ['spectate', 'off']);
check('spectate off ends the watch', !admin.spectateId);

// a downed player left alone lasts the full clock when nothing hits them
game.goDown(briar);
const start = briar.bleed;
tick(Math.round(10 / SERVER_DT));
check('ten seconds later about 35 s of the clock remains', briar.downed && briar.bleed < start - 9 && briar.bleed > start - 11, `bleed ${briar.bleed.toFixed(1)}`);

console.log(fails.length ? `\n${fails.length} FAILED` : '\nall passed');
process.exit(fails.length ? 1 : 0);
