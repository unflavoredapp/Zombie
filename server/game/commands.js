// The admin chat commands (Game.handleChat hands them a '/' line from a player allowed them: users.is_admin, or
// DEV_ADMIN on a development server). For trying things out and for the tests: give, spawn, skip to night or dawn,
// teleport, set alarms off, cross to the mainland... Each says what it did in the chat.
import { PHASE, GAME_OVER_DELAY } from '../../shared/constants.js';
import { ITEM, ITEM_DEFS, ZTYPE, ZOMBIE_DEFS, SCHEMATICS, CONT, KILLER } from '../../shared/defs.js';
import { ENT, CHATF } from '../../shared/protocol.js';
import { perkMask, perkIds } from '../../shared/progress.js';
import { WORLD, isPlaneAct } from '../../shared/acts.js';
import { WRECK_SALVAGE, WRECK_ALARM, ALARM, ALARM_SAY, wreckOf, wreckUnit } from '../../shared/wrecks.js';
import { WEAPONS } from '../../shared/defs.js';
import { ROUNDS } from '../../shared/rounds.js';
import { pvpNeed, PVP_CAP } from '../../shared/pvp.js';
import { groundAt } from '../../shared/collision.js';
import { SUPPLY_HELP_AT } from '../../shared/supplyhelp.js';

// Debug commands take an item by id or by name: its ITEM key (`ammo_fuel`) or what the inventory calls it
// (`flamethrower fuel`). Case, spaces, underscores and dashes don't matter, and the start of a name will do as long
// as it fits one item only. A zombie type goes the same way: its ZTYPE key (`boss_hivequeen`) or its name
// (`hive queen`).
const ITEM_CAT_LABELS = { res: 'resources', cons: 'consumables', throw: 'throwables', armor: 'armor', pack: 'backpacks', gear: 'gear', weapon: 'weapons', ammo: 'ammo', part: 'car parts', schem: 'schematics', card: 'card packs' };
const itemKey = (text) => String(text).toLowerCase().replace(/[^a-z0-9]/g, '');
const ITEM_NAMES = Object.entries(ITEM)
  .filter(([, id]) => ITEM_DEFS[id])
  .map(([key, id]) => ({ id, name: key.toLowerCase(), keys: [itemKey(key), itemKey(ITEM_DEFS[id].name)] }));
const ZOMBIE_NAMES = Object.entries(ZTYPE).map(([key, id]) => ({ id, name: key.toLowerCase(), keys: [itemKey(key), itemKey(ZOMBIE_DEFS[id].name)] }));
// every one of `names` (ITEM_NAMES, ZOMBIE_NAMES) `text` could mean: exactly one if it is clear
function findNamed(names, text) {
  if (/^\d+$/.test(text)) return names.filter((it) => it.id === +text);
  const k = itemKey(text);
  if (!k) return [];
  for (const fits of [(key) => key === k, (key) => key.startsWith(k), (key) => key.includes(k)]) {
    const found = names.filter((it) => it.keys.some(fits));
    if (found.length) return found;
  }
  return [];
}

// Puts p down on whatever is under their x, z, from fromY down (from high up: the top of what stands there), at rest
function land(game, p, fromY = 200) {
  const s = p.state;
  s.y = groundAt(game.world, s.x, s.z, fromY, 0.3);
  s.vx = s.vy = s.vz = 0;
  game.fillHistory(p);
}

// what an admin can turn on for themselves (the menu's switches: client/ui/spawnmenu.js)
export const POWERS = ['god', 'noclip', 'wallhack', 'aimbot', 'endless'];

export const methods = {
  stopSpectate(p) {
    if (!p.spectateId) return;
    p.spectateId = 0;
    p.invDirty = true;
    this.sendChat(p, 0, CHATF.SYSTEM, 'Spectating off.');
  },

  // Somebody in a match who would rather look on (chat.js: "spectate"): out of the fight at once, and behind the eyes of the nearest of their own
  // side. word: '' or next: the next of them; off: back into it; or a name
  lookOn(p, word = '') {
    const say = (t) => this.sendChat(p, 0, CHATF.SYSTEM, t), key = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (p.team === undefined) return;
    if (/^(off|stop|back|play)$/.test(key)) {
      if (!p.spectateId) return;
      p.spectateId = 0;
      p.invDirty = p.selfSync = this.playersDirty = true;
      this.match.back(p);
      return say('You are back in the match.');
    }
    const s = p.state, all = this.match.mates(p).sort((a, b) => Math.hypot(a.state.x - s.x, a.state.z - s.z) - Math.hypot(b.state.x - s.x, b.state.z - s.z));
    if (!all.length) return say('Nobody on your side is up.');
    let to = all[0];
    if (key && key !== 'next') to = all.find((q) => q.name.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith(key));
    else if (p.spectateId) {
      const l = [...all].sort((a, b) => a.id - b.id);
      to = l[(l.findIndex((q) => q.id === p.spectateId) + 1) % l.length];
    }
    if (!to) return say(`Nobody on your side is called ${word}.`);
    const first = !p.spectateId;
    p.spectateId = to.id;
    p.invDirty = p.selfSync = this.playersDirty = true;
    if (first) this.match.leave(p);
    this.followSpectators();
    if (first) say('Looking on. Click for the next one, type "spectate off" to play again.');
  },

  // An admin watching someone else is put on that survivor each tick, so zombie sight and sound follow the watch.
  // If the one they were watching is gone, the watch moves to the next survivor still in the run, or ends.
  followSpectators() {
    for (const p of this.players.values()) {
      if (!p.spectateId) continue;
      let t = this.players.get(p.spectateId);
      if (!t || t === p || !t.alive || t.zombie) {
        const others = this.match && p.team !== undefined ? this.match.mates(p) : [...this.players.values()].filter((o) => o !== p && o.alive && !o.zombie).sort((a, b) => a.id - b.id);
        t = others[0] || null;
        p.spectateId = t ? t.id : 0;
        p.invDirty = true;
        if (!t && !this.match) this.sendChat(p, 0, CHATF.SYSTEM, 'Spectating off.');
        if (!t && this.match) this.match.back(p);
      }
      if (!t) continue;
      const s = p.state;
      const o = t.state;
      s.x = o.x;
      s.y = o.y;
      s.z = o.z;
      s.yaw = o.yaw;
      s.pitch = o.pitch;
      s.vx = s.vy = s.vz = 0;
      this.fillHistory(p);
    }
  },

  // First join of an admin: god mode and noclip on. After that the spawn menu (or /god, /noclip) is what changes them,
  // and a respawn or a resume puts the same choice back on the body.
  armAdminPowers(p) {
    if (!p.admin) {
      for (const k of POWERS) if (p[k]) this.setAdminPower(p, k, false);
      return;
    }
    if (p.powersArmed) {
      for (const k of POWERS) p.state[k] = p[k] ? 1 : 0;
      return;
    }
    if (this.match) return; // (a deathmatch: an admin can be shot like anybody else, unless they ask for it)
    p.powersArmed = true;
    this.setAdminPower(p, 'god', true);
    this.setAdminPower(p, 'noclip', true);
  },

  setAdminPower(p, key, on) {
    if (!POWERS.includes(key) || (on && !p.admin)) return;
    const was = !!p.noclip;
    p[key] = !!on;
    p.state[key] = on ? 1 : 0;
    p.powersArmed = true;
    // noclip off: put the feet back on whatever is under them, or they hang where they flew
    if (key === 'noclip' && was && !on && p.alive) land(this, p, p.state.y + 0.4);
    p.selfSync = true;
  },

  debugCommand(p, args) {
    const s = p.state;
    const [x0, z0] = [s.x, s.z];
    switch (args[0]) {
      case 'kill':
        if (p.alive) this.killPlayer(p, { kind: KILLER.WORLD, force: true });
        break;
      case 'god':
      case 'wallhack':
      case 'aimbot':
      case 'endless':
      case 'noclip': {
        // /god [on|off], /noclip [on|off]: an admin's own switches. No word toggles. Both start on the first time
        // that admin joins; the spawn menu sends these to turn them off.
        const key = args[0];
        const want = args[1] === 'on' ? true : args[1] === 'off' ? false : !p[key];
        this.setAdminPower(p, key, want);
        break;
      }
      case 'heal':
        // /heal: all their health, and a whole vest
        if (!p.alive) break;
        p.hp = p.maxHp;
        p.lit = null;
        p.armorItem = ITEM.KEVLAR;
        p.armor = p.armorMax = 50;
        break;
      case 'gun': {
        // /gun <item>: into its own slot, loaded, with rounds for it
        const found = findNamed(ITEM_NAMES, args.slice(1).join(' ')).filter((it) => WEAPONS[it.id]);
        if (found.length !== 1) return this.sendChat(p, 0, CHATF.SYSTEM, found.length ? `which one: ${found.map((it) => it.name).join(', ')}?` : 'no weapon called that');
        const w = WEAPONS[found[0].id];
        s.weapons[w.slot] = found[0].id;
        if (w.slot < 2 && w.mag) {
          s.mags[w.slot] = w.mag;
          s.ammo[w.ammo] = Math.max(s.ammo[w.ammo], w.mag * 6);
          if (w.slot === 0) s.fit = 0;
          s.parts &= w.slot ? 255 : 65280; // (as it comes)
        }
        s.slot = w.slot;
        s.reloadT = 0;
        p.selfSync = p.invDirty = p.styleDirty = true;
        break;
      }
      case 'unlock':
        // /unlock [on|off]: every camo and attachment theirs to put on, earned or not. Nothing is written to their record
        p.allOpen = args[1] !== 'off';
        break;
      case 'round': {
        // /round <0-4>: what their guns are loaded with until they die, whatever their level (shared/rounds.js)
        const k = +args[1];
        if (!ROUNDS[k] || !this.match) return this.sendChat(p, 0, CHATF.SYSTEM, `Usage: /round 0-${ROUNDS.length - 1} (${ROUNDS.map((r) => r.name).join(', ')})`);
        p.round = p.round2 = k;
        this.match.dirty = true;
        break;
      }
      case 'level': {
        // /level <1-50>: their PvP level, on their record
        const to = Math.max(1, Math.min(PVP_CAP, Math.floor(+args[1] || 0)));
        let xp = 0;
        for (let l = 1; l < to; l++) xp += pvpNeed(l);
        this.records.bump(p.rec, 'pvp', xp - p.pvp);
        p.pvp = xp;
        p.progDirty = true;
        if (this.match) this.match.dirty = true;
        break;
      }
      case 'team':
        // /team: over to the other side, from their next life
        if (!this.match || this.match.ffa) break;
        p.team = 1 - p.team;
        this.match.dirty = true;
        this.killPlayer(p, { kind: KILLER.WORLD, force: true });
        break;
      case 'bots':
        // /bots [on|off]: whether the bots move and shoot
        this.bots.still = args[1] === 'on' ? false : args[1] === 'off' ? true : !this.bots.still;
        break;
      case 'monitor':
        // /monitor <player's id or name> [on|off]: an ankle monitor on somebody, or off them
        this.match?.tags.order(p, args[1], args[2]);
        break;
      case 'wipeout':
        // /wipeout: everybody on the other side falls
        if (this.match) for (const q of [...this.players.values()]) if (q.alive && this.match.enemies(p, q)) this.killPlayer(q, { kind: KILLER.WORLD, force: true });
        break;
      case 'endmatch':
        // /endmatch: this match is over now, to whoever is ahead
        if (this.match && !this.match.over) this.match.end(this.match.leader());
        break;
      case 'down':
        if (p.alive && !p.zombie && !p.downed && !this.match?.knocks?.(p, { kind: KILLER.WORLD, x: s.x, z: s.z }) && !this.match) this.goDown(p);
        break;
      case 'spectate': {
        // /spectate [name|next|off]: watch another survivor. The body follows them, hidden, so the dead and the
        // sounds around that survivor are what the admin sees. No name, or next, steps to the next one.
        const word = (args[1] || 'next').toLowerCase();
        if (word === 'off' || word === 'stop') {
          this.stopSpectate(p);
          break;
        }
        const others = [...this.players.values()].filter((o) => o !== p && o.alive && !o.zombie).sort((a, b) => a.id - b.id);
        if (!others.length) {
          this.sendChat(p, 0, CHATF.SYSTEM, 'Nobody else is in the game to spectate.');
          break;
        }
        let target = null;
        if (word === 'next') {
          const at = others.findIndex((o) => o.id === p.spectateId);
          target = others[(at + 1) % others.length];
        } else {
          const key = word.replace(/[^a-z0-9]/g, '');
          const hits = others.filter((o) => o.name.toLowerCase().replace(/[^a-z0-9]/g, '').startsWith(key) || o.name.toLowerCase().includes(args[1].toLowerCase()));
          if (hits.length !== 1) {
            this.sendChat(p, 0, CHATF.SYSTEM, hits.length ? `which one: ${hits.map((o) => o.name).join(', ')}?` : `no survivor called "${args[1]}"`);
            break;
          }
          target = hits[0];
        }
        p.spectateId = target.id;
        p.invDirty = true;
        this.followSpectators();
        this.sendChat(p, 0, CHATF.SYSTEM, `Spectating ${target.name}. /spectate next, /spectate off.`);
        break;
      }
      case 'xp': {
        // /xp <n>: that much XP onto their record (progress.js), outside this run's tally: for trying levels and perks
        const n = Math.max(0, Math.min(1e6, Math.floor(+args[1] || 0)));
        if (!n) return this.sendChat(p, 0, CHATF.SYSTEM, 'Usage: /xp <amount>');
        p.xpBase += n;
        this.records.bump(p.rec, 'xp', n);
        p.progDirty = true;
        this.playersDirty = true;
        this.sendChat(p, 0, CHATF.SYSTEM, `+${n} XP: level ${this.levelOf(p)}${p.rec ? '' : ' (not kept: you have no record)'}.`);
        break;
      }
      case 'step':
        // /step on | off | <n>: hold this game's clock (room-worker.js runs a tick only when one is asked for), let
        // it go, or run n ticks while it is held. For filming a client frame by frame (scripts/clip/nunchaku-film.js):
        // a frame can take a second to draw and save, and the world must not run on meanwhile. Let go by itself
        // after 20 s with nothing asked (STEP_IDLE), so a game is never left standing
        if (args[1] === 'on') this.stepMode = true;
        else if (args[1] === 'off') this.stepMode = false;
        else if (this.stepMode) this.stepCredit = Math.min(200, this.stepCredit + Math.max(1, Math.floor(+args[1] || 1)));
        this.stepAsked = performance.now();
        break;
      case 'give': {
        // /give <item> [n]: the item by name or id (see findNamed); /items lists the names
        const words = args.slice(1);
        const n = words.length > 1 && /^\d+$/.test(words[words.length - 1]) ? +words.pop() : 1;
        const found = findNamed(ITEM_NAMES, words.join(' '));
        if (found.length !== 1) {
          this.sendChat(p, 0, CHATF.SYSTEM, found.length ? `which one: ${found.map((it) => it.name).join(', ')}?` : `no item called "${words.join(' ')}" (/items lists them)`);
          break;
        }
        const taken = this.giveItem(p, found[0].id, n);
        p.invDirty = true;
        this.sendChat(p, 0, CHATF.SYSTEM, `gave ${taken} x ${ITEM_DEFS[found[0].id].name}`);
        break;
      }
      case 'items': {
        // /items [text]: the names /give takes, by category (only the ones containing `text`)
        const k = itemKey(args.slice(1).join(' '));
        for (const cat in ITEM_CAT_LABELS) {
          const names = ITEM_NAMES.filter((it) => ITEM_DEFS[it.id].cat === cat && (!k || it.keys.some((key) => key.includes(k)))).map((it) => it.name);
          if (names.length) this.sendChat(p, 0, CHATF.SYSTEM, `${ITEM_CAT_LABELS[cat]}: ${names.join(' ')}`);
        }
        break;
      }
      case 'stuck':
        // /stuck [1-3]: the clock to that step of the help a team that has found no supply gets (shared/supplyhelp.js)
        this.supplyClock = SUPPLY_HELP_AT[Math.min(SUPPLY_HELP_AT.length, Math.max(1, +args[1] || 1)) - 1];
        break;
      case 'place': {
        // /place <zone id>: to the middle of that place of this map (the mainland's: 27 the bridgehead .. 34)
        const zn = this.world.zoneById[+args[1]];
        if (zn) {
          s.x = zn.x;
          s.z = zn.z - 3;
          land(this, p);
        }
        break;
      }
      case 'plane':
        // /plane: to the plane (the car, on the island), with every part of it in the backpack
        s.x = this.world.car.x - 6;
        s.z = this.world.car.z + 2;
        land(this, p);
        this.sup.items.forEach((it, i) => this.giveItem(p, it, this.sup.need[i] - this.supplies[i]));
        break;
      case 'wipe':
        // /wipe: every survivor dies (on the mainland the team goes back to the bridge: restartFromBridge)
        for (const q of [...this.players.values()]) if (q.alive && !q.zombie) this.killPlayer(q, { kind: KILLER.WORLD, force: true }, true);
        this.checkAllDead();
        break;
      case 'clash': {
        // /clash [tower]: (the big map) a fight inside a tower at once - one side's bots on the flag's floor of it and the one over, the
        // other's in its lobby and at its lift
        const t = this.match?.towers?.[Number(args[1]) || (this.match.flags.find((f) => f.tower >= 0)?.tower ?? 0)];
        if (!t) break;
        const n = [0, 0];
        for (const q of this.players.values()) {
          if (!q.bot || !q.alive || q.state.drive || q.state.pass || n[q.team] >= 11) continue;
          const i = n[q.team]++, k = q.team ? 3 + (i % 4 === 3 ? 1 : 0) : i % 5 === 4 ? 2 : 0;
          for (let j = 0; j < 80; j++) {
            const c = Math.floor(this.rng() * t.per);
            if (!t.open[k * t.per + c]) continue;
            const [wx, wz] = t.world2(-t.T.hw + ((c % t.w) + 0.5) * 0.5, -t.T.hd + (Math.floor(c / t.w) + 0.5) * 0.5);
            Object.assign(q.state, { x: wx, z: wz, y: t.T.lift.stops[k] + 0.05, vx: 0, vy: 0, vz: 0 });
            q.bot.flag = this.match.flags.findIndex((f) => f.tower === this.match.towers.indexOf(t));
            q.bot.flagT = this.time + 90;
            if (['sniper', 'driver', 'pilot', 'camper'].includes(q.bot.role)) q.bot.role = 'assault';
            this.fillHistory(q);
            break;
          }
        }
        break;
      }
      case 'tp': {
        // /tp x z [y]: onto whatever is highest there, or with a height onto what is under feet at it (down a drift)
        const x = +args[1];
        const z = +args[2];
        if (Number.isFinite(x) && Number.isFinite(z)) {
          s.x = x;
          s.z = z;
          land(this, p, Number.isFinite(+args[3]) && args[3] !== undefined ? +args[3] : 200);
        }
        break;
      }
      case 'where':
        this.systemChat(`pos ${s.x.toFixed(1)} ${s.y.toFixed(1)} ${s.z.toFixed(1)} zone ${this.world.zoneAt(s.x, s.z)}`);
        break;
      case 'veh':
      case 'vehicle':
        this.vehicles.debug(p, args);
        break;
    }
    // a command that took the player somewhere takes them out of a fair ride's seat, or the ride carries them back
    // (and off a handcar, which would too)
    if (s.ride && args[0] !== 'fair' && (s.x !== x0 || s.z !== z0)) s.ride = 0;
    if (s.rope && args[0] !== 'rope' && (s.x !== x0 || s.z !== z0)) s.rope = 0;
    if (s.cart && args[0] !== 'handcar' && (s.x !== x0 || s.z !== z0)) s.cart = 0;
    this.systemChat(`[debug] ${args.join(' ')}`);
  },
};
