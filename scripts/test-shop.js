// The shop (shared/pvp.js SHOP, server/progress.js buy), over the records kept in a file and in PGlite: a match's XP pays as much Dinar; a thing is
// sold once, for its price, from its level; nobody spends what they have not got, twice at once included; what somebody had before there was a
// shop stays theirs; a guest's things go onto their account; and in a match nobody carries what they do not own.
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../server/db/index.js';
import { migrate } from '../server/db/migrate.js';
import { DbStats } from '../server/dbstats.js';
import { PlayerStats, idKey } from '../server/stats.js';
import { Progress } from '../server/progress.js';
import { Game } from '../server/game.js';
import { WORLD } from '../shared/acts.js';
import { ITEM, AREA } from '../shared/defs.js';
import { C2S, PROTOCOL_VERSION, Writer } from '../shared/protocol.js';
import { SHOP, GUNS, SIDEARMS, MELEES, CAMOS, ownedAt, pvpNeed, isOpen, allowed, withExtra, PVP_XP, PACKS, bundleOf, ARM_GUN, ARM_SIDE, widened } from '../shared/pvp.js';

let bad = 0;
const check = (name, ok, detail = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` ${detail}`}`);
};
const xpAt = (level) => {
  let xp = 0;
  for (let l = 1; l < level; l++) xp += pvpNeed(l);
  return xp;
};
const no = async (p, status) => p.then(() => false, (e) => e.status === status);

// ---- what is sold
check('everything sold has a price, a level and a key of its own', SHOP.size > 70 && [...SHOP].every(([key, i]) => i.key === key && i.o.price > 0 && i.o.level >= 1));
check('the starting guns are free, one of them for long range', [ITEM.AK47, ITEM.M4A1, ITEM.MP5, ITEM.SHOTGUN, ITEM.H6].every((id) => GUNS.some((o) => o.gun === id && !o.price)) && !SIDEARMS[0].price);
check('a level opens nothing that is sold: owning it does', !isOpen(GUNS[4], 50, { ids: null, own: new Set() }) && isOpen(GUNS[4], 1, { ids: null, own: new Set(['gun4']) }));

// ---- both kinds of record
const db = await openDb('pglite:memory');
await migrate(db);
const dir = mkdtempSync(join(tmpdir(), 'shop-'));
for (const [name, stats] of [['file', new PlayerStats({ file: join(dir, 'a.json') })], ['database', new DbStats({ db })]]) {
  const guestId = randomUUID(), told = [], shop = new Progress({ stats, changed: (_key, m) => told.push(m) });
  const rec = stats.enter(guestId, 'Ann');
  stats.bump(rec, 'pvp', xpAt(3));
  stats.bump(rec, 'dinar', 6000);
  let v = await shop.view({ guestId });
  check(`${name}: a new player owns nothing yet and has what they earned`, v.pvp.level === 3 && v.pvp.dinar === 6000 && v.pvp.own.length === 0, JSON.stringify(v.pvp));
  check(`${name}: nothing above their level`, await no(shop.buy({ guestId }, 'gun5'), 409));
  check(`${name}: nothing that is not sold`, (await no(shop.buy({ guestId }, 'gun0'), 400)) && (await no(shop.buy({ guestId }, { toString: 0 }), 400)));
  v = await shop.buy({ guestId }, 'gun4');
  check(`${name}: bought: the price off, the thing theirs, the match told`, v.pvp.dinar === 6000 - GUNS[4].price && v.pvp.own.join() === 'gun4' && [].concat(told.at(-1).bought).join() === 'gun4' && told.at(-1).spent === GUNS[4].price, JSON.stringify(v.pvp));
  check(`${name}: not twice`, await no(shop.buy({ guestId }, 'gun4'), 409));
  const two = await Promise.allSettled([shop.buy({ guestId }, 'round1'), shop.buy({ guestId }, 'round1')]);
  v = await shop.view({ guestId });
  check(`${name}: two at once buy one`, two.filter((r) => r.status === 'fulfilled').length <= 1 && v.pvp.dinar >= 0 && v.pvp.own.length <= 2, JSON.stringify(v.pvp));
  check(`${name}: not without the Dinar`, await no(shop.buy({ guestId }, 'camo1'), 409), JSON.stringify(v.pvp));
  const p = await stats.progress(rec);
  check(`${name}: a match hears of both as they join`, p.dinar === v.pvp.dinar && p.own.includes('gun4'));
  {
    // a pack: what of it is theirs is not paid for again
    const g2 = randomUUID(), r2 = stats.enter(g2, 'Pat'), pk = PACKS[0];
    stats.bump(r2, 'pvp', xpAt(pk.level));
    stats.bump(r2, 'dinar', 50000);
    await shop.buy({ guestId: g2 }, pk.items[0]);
    const had = (await shop.view({ guestId: g2 })).pvp, cost = bundleOf('pack0', new Set(had.own)).price, got = (await shop.buy({ guestId: g2 }, 'pack0')).pvp;
    check(`${name}: a pack gives all in it, for what is missing`, pk.items.every((k) => got.own.includes(k)) && new Set(got.own).size === got.own.length && got.dinar === had.dinar - cost && cost < pk.price, JSON.stringify([had, got, cost]));
    check(`${name}: ...and not twice`, await no(shop.buy({ guestId: g2 }, 'pack0'), 409));
  }
  if (name === 'database') {
    const user = randomUUID();
    await db.query(`INSERT INTO users (id, email, username, password_hash) VALUES ($1, 'ann@example.com', 'Ann', 'x')`, [user]);
    const mine = stats.enter(randomUUID(), 'Ann', user);
    stats.bump(mine, 'dinar', 100);
    await stats.flush();
    await db.query(`UPDATE player_stats SET owned = '{gun4,pic4}' WHERE user_id = $1`, [user]);
    await stats.claimGuest(user, 'Ann', guestId);
    const a = await stats.progressOf({ userId: user });
    check('a guest\'s Dinar and things go onto the account, each thing once', a.dinar === v.pvp.dinar + 100 && a.own.filter((k) => k === 'gun4').length === 1 && a.own.includes('pic4') && v.pvp.own.every((k) => a.own.includes(k)), JSON.stringify(a));
  } else {
    stats.saveSync();
    const again = new PlayerStats({ file: join(dir, 'a.json') }).progressOf({ guestId });
    check('file: read back as it was', again.dinar === v.pvp.dinar && again.own.join() === v.pvp.own.join(), JSON.stringify(again));
  }
}
// ---- from before the shop
{
  const sql = readFileSync(new URL('../server/db/migrations/031_dinar.sql', import.meta.url), 'utf8');
  const old = [1, 2, 6, 12, 50], then = (level) => Array.from({ length: level - 1 }, (_, i) => 1000 + 450 * (i + 1) + 10 * (i + 1) ** 2).reduce((a, b) => a + b, 0); // (what a level took then)
  for (const l of old) await db.query(`INSERT INTO player_stats (key, name, pvp_xp) VALUES ($1, 'Old', $2)`, [`g:old${l}`, then(l) + 1]);
  await db.query(sql.slice(sql.indexOf('UPDATE')));
  const rows = (await db.query(`SELECT key, owned FROM player_stats WHERE key LIKE 'g:old%'`)).rows;
  check('what a level had opened stays theirs (the migration, by level)', old.every((l) => rows.find((r) => r.key === `g:old${l}`).owned.sort().join() === ownedAt(l).sort().join()));
  const id = randomUUID(), file = join(dir, 'old.json');
  writeFileSync(file, JSON.stringify({ v: 1, players: { [idKey(id)]: { name: 'Old', pvp: xpAt(6) } } }));
  check('...and in the file', new PlayerStats({ file }).progressOf({ guestId: id }).own.join() === ownedAt(6).join());
}
// ---- in a match
{
  const g = new Game({ seed: 4, startAct: WORLD.ARENA, bots: 0, log: () => {} });
  const session = g.onOpen({ send() {}, close() {}, end() {} });
  const w = new Writer(96);
  w.u8(C2S.JOIN);
  w.u8(PROTOCOL_VERSION);
  w.str('Bob');
  g.onMessage(session, w.bytes().slice());
  const bob = [...g.players.values()].find((p) => p.name === 'Bob');
  for (let i = 0; i < 60; i++) g.update();
  const kept = { pvp: 0, dinar: 0 };
  g.records = { bump: (_r, k, n = 1) => (kept[k] = (kept[k] || 0) + n), leave() {} };
  bob.rec = {};
  const holds = (gun) => {
    g.match.pick(bob, { gun });
    g.match.equip(bob);
    return bob.state.weapons[0] === GUNS[gun].gun;
  };
  check('in a match: nobody carries a gun they have not bought', !holds(7) && !holds(4) && holds(10) && holds(1));
  const was = bob.dinar;
  g.match.reward(bob, PVP_XP.KILL, 0);
  check('...a kill pays Dinar with its XP, kept with it', bob.dinar === was + PVP_XP.KILL / 10 && kept.dinar === PVP_XP.KILL / 10 && kept.pvp === PVP_XP.KILL);
  bob.dinar = 20000;
  g.setProgress(bob, { bought: 'gun7', spent: 15000 });
  check('...and what is bought while it is on is theirs from the next life', bob.dinar === 5000 && holds(7));
  // the places that are bought, and what goes into them
  const extra = withExtra(withExtra(withExtra(0, 0, 1), 1, 6), 2, 4), carry = () => {
    bob.tdm.shotT = undefined;
    g.match.pick(bob, { gun: 1, extra });
    g.match.spawn(bob);
    return bob.inv.filter(Boolean).map((i) => `${i.item}x${i.count}`).join();
  };
  check('nothing goes into a place that is not theirs', carry() === `${ITEM.GRENADE}x2` && bob.armorItem === ITEM.KEVLAR, carry());
  for (const k of ['slot0', 'slot1', 'extra1', 'extra4', 'extra6']) bob.own.add(k);
  check('...two places: two more grenades and the vest, and the Molotov stays home', carry() === `${ITEM.GRENADE}x2,${ITEM.GRENADE}x2` && bob.armorItem === ITEM.RIOT && bob.armorMax === 75, carry());
  bob.own.add('slot2');
  check('...the third takes it, and it is one of what they can throw', carry().endsWith(`${ITEM.MOLOTOV}x1`));
  const ammo = bob.state.ammo.join();
  bob.own.add('extra3');
  g.match.pick(bob, { gun: 1, extra: withExtra(0, 0, 3) });
  g.match.spawn(bob);
  check('...a pouch is half again the ammo', bob.state.ammo.reduce((a, b) => a + b, 0) > 1.4 * ammo.split(',').reduce((a, b) => a + +b, 0), `${ammo} ${bob.state.ammo}`);
  check('one of a kind: in another place, it leaves the one it was in', withExtra(withExtra(0, 0, 3), 2, 3) === 3 << 16);
  // a weapon in one of them
  for (const k of ['gun8', 'side3']) bob.own.add(k);
  const at = [{ camo: 0, round: 0, parts: 0 }, { camo: 0, round: 0, parts: 0 }, null];
  g.match.pick(bob, { gun: 1, extra: withExtra(withExtra(0, 0, ARM_GUN + 8), 1, ARM_SIDE + 3), arms: at });
  g.match.spawn(bob);
  const s = bob.state, hold = () => `${s.weapons[0] === GUNS[1].gun ? 'main' : s.weapons[0] === GUNS[8].gun ? 'other' : '?'} ${s.weapons[1] === SIDEARMS[3].gun ? 'other' : 'main'} ${s.slot}`;
  s.mags[0] = 7;
  const full = bob.rack[5].mag;
  g.match.arm(bob, 5);
  check('a weapon in a place comes up with its own magazine', hold() === 'other main 0' && s.mags[0] === full && full !== 7, hold());
  g.match.arm(bob, 6);
  check('...a sidearm too, into its own slot', hold() === 'other other 1', hold());
  g.match.arm(bob, 0);
  check('...and the first goes back as it was left', hold() === 'main other 0' && s.mags[0] === 7, `${hold()} ${s.mags[0]}`);
  g.match.arm(bob, 7), g.match.arm(bob, 200);
  check('...an empty place gives nothing', hold() === 'main other 0');
  check('the gun in hand is not in a place as well, and none that is not theirs', allowed({ gun: 1, extra: ARM_GUN + 1 }, 50).extra === 0 && !bob.own.has('gun6') && allowed({ gun: 1, extra: ARM_GUN + 6 }, 50, { ids: null, own: bob.own }).extra === 0);
  check('a kit from before reads the same', widened(1 | (6 << 4) | (4 << 8)) === extra);
  g.match.pick(bob, { gun: 1, extra: 0 });
  g.match.spawn(bob);
  // fire on the ground
  const foe = [...g.players.values()].find((p) => p.bot && p.alive && g.match.enemies(bob, p)), mate = [...g.players.values()].find((p) => p.bot && p.alive && !g.match.enemies(bob, p));
  if (foe && mate) {
    for (const p of [foe, mate]) (p.tdm.guard = 0), (p.armor = 0), (p.state.x = bob.state.x + 3), (p.state.z = bob.state.z), (p.state.y = bob.state.y);
    const hp = [foe.hp, mate.hp];
    g.combat.spawnArea(AREA.FIRE, foe.state.x, foe.state.y, foe.state.z, 2, 8, bob, 40);
    g.combat.updateAreas(0.25);
    check('a Molotov\'s fire hurts the other side and not one\'s own', foe.hp < hp[0] && mate.hp === hp[1], `${hp} ${foe.hp} ${mate.hp}`);
  }
  const bots = [...g.players.values()].filter((p) => p.bot);
  const kinds = (f) => new Set(bots.map(f)).size;
  check('every bot is dealt its own: camo, gun, sidearm, what it swings', bots.length > 5 && bots.every((b) => b.kit.gun === b.wish.gun && b.kit.camo === b.wish.camo && b.kit.parts === b.wish.parts) && kinds((b) => b.kit.camo) === Math.min(bots.length, CAMOS.length - 1) && kinds((b) => b.kit.gun) >= 6 && kinds((b) => b.kit.side) === SIDEARMS.length && kinds((b) => b.kit.melee) === MELEES.length, `${bots.length} ${kinds((b) => b.kit.camo)} ${kinds((b) => b.kit.gun)}`);
  g.match.pick(bob, { gun: 1, melee: 2 });
  g.match.spawn(bob);
  const knife = bob.state.weapons[2] === ITEM.KNIFE;
  bob.own.add('melee2');
  g.match.spawn(bob);
  check('a machete in the third place, once it is theirs', knife && bob.state.weapons[2] === ITEM.MACHETE);
}
await db.close();
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
