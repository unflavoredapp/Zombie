// What the bots do besides fight and follow (server/bots.js): the day's work, and the place the team holds at night.
//
//   guard    stays with whoever it follows, whatever the hour
//   runner   goes for the parts the escape takes, one after another, and fits them; its escort goes with it
//   builder  picks a building near the team that can be shut, clears it, searches it, breaks up what is in it for
//            planks and scrap, and before dark boards its doors, bars its gaps, lays spikes and lights it
//   looter   searches and breaks up what is round the team
//
// All of it is done as a player does it - the same hold on a cupboard, the same swing of a knife, the same recipe, the
// same hammer (Game.holdBegin, the melee swing, Game.craft, Game.build, Game.repair) - and paid for out of one pool of
// materials the bots share. What they find that people use (medicine, weapons, rounds) is put down at their feet.
// At dusk everybody works on the base or walks to it; at night each holds a post in it and what is broken is mended.
// People can tell them in chat: "bots follow", "bots base", "bots parts", "bots loot".
import { SERVER_TICK_RATE, PHASE, SLOT_MELEE, SLOT_BUILD } from '../shared/constants.js';
import { ITEM, ITEM_DEFS, STRUCT, STRUCT_DEFS, repairCostOf } from '../shared/defs.js';
import { ENT, CAR_ID } from '../shared/protocol.js';
import { COL, groundAt } from '../shared/collision.js';
import { scrapOf } from '../shared/scrap.js';
import { wreckUnit } from '../shared/wrecks.js';
import { addItem, countItem, removeItem } from './inventory.js';

const ROLES = ['guard', 'runner', 'builder', 'escort', 'looter', 'looter'];
const DUSK = 95; // s before dark that everybody but the runner's pair is at the base...
const DUSK_FAR = 150; // ...and those two start back
const LOOT_R = 55; // how far from the middle of its work a bot looks for something to search or break up
const GIVE_UP = 14; // s without getting any nearer before a job is dropped for another
const BASE_R = 170; // how far from the team a building may be to be its base
const DAILY = [[ITEM.WOOD, 24], [ITEM.NAILS, 24], [ITEM.SCRAP, 4], [ITEM.CLOTH, 2]]; // what the bots bring to a day's work themselves
const RES = (item) => ITEM_DEFS[item]?.cat === 'res';
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class BotJobs {
  constructor(game, bots) {
    this.g = game;
    this.bots = bots;
    this.reset();
  }
  reset() {
    this.pool = new Map(); // item -> how many: the materials they share
    this.bag = []; // [item, count, mag]: what is to be put down by people
    this.claims = new Map(); // what somebody is on its way to -> when it was claimed
    this.shut = new Set(); // what nobody could get to today
    this.base = null;
    this.day = -1;
    this.world = null;
    this.order = '';
    this.gaveT = 0;
  }
  role(k) {
    if (this.order === 'follow') return 'guard';
    if (this.order === 'parts' && k > 0) return k % 2 ? 'runner' : 'escort';
    if (this.order === 'loot' && k > 0) return 'looter';
    if (this.order === 'base' && k > 0) return 'builder';
    return ROLES[k] || 'looter';
  }
  // something said in chat: is it for them? (Game.handleChat)
  hear(p, text) {
    const m = /\bbots?\b[^a-z]*(follow|base|build|parts|loot|search|work)\b/i.exec(text);
    if (!m || p.bot) return;
    const o = m[1].toLowerCase();
    this.order = { build: 'base', search: 'loot', work: '' }[o] ?? o;
    if (this.order === 'base') this.base = null; // (picked again, by where the team is now)
    for (const b of this.bots.list()) b.bot.job = null;
    this.bots.saidAt = -99;
    this.bots.say(this.bots.list()[0], { follow: 'follow', base: 'base', parts: 'parts', loot: 'loot', '': 'work' }[this.order]);
  }

  // ---------------------------------------------------------------- the pool
  have(item) {
    return this.pool.get(item) || 0;
  }
  stow(item, n) {
    this.pool.set(item, Math.min(400, this.have(item) + n));
  }
  can(cost) {
    return Object.keys(cost).every((k) => this.have(+k) >= cost[k]);
  }
  // hands a bot what a thing costs, for the game to take from it as it does from anybody
  lend(p, cost) {
    for (const k in cost) {
      this.pool.set(+k, this.have(+k) - cost[k]);
      addItem(p.inv, +k, cost[k]);
    }
  }
  // empties its pack: materials to the pool, the rest to be handed over. What it lives on itself, and the plane's parts, stay
  unload(p) {
    for (let i = 0; i < p.inv.length; i++) {
      const it = p.inv[i];
      if (!it || ITEM_DEFS[it.item]?.cat === 'part') continue;
      if (it.item === ITEM.BANDAGE && !p.bot.kept) {
        p.bot.kept = true;
        if (it.count === 1) continue;
        this.bag.push([it.item, it.count - 1, 0]);
        it.count = 1;
        continue;
      }
      if (RES(it.item)) this.stow(it.item, it.count);
      else this.bag.push([it.item, it.count, it.mag]);
      p.inv[i] = null;
    }
    p.bot.kept = false;
    if (this.bag.length > 60) this.bag.splice(0, this.bag.length - 60);
  }

  // once a second: a new day, a new world, hands to people what is theirs, crafts what is short
  tick(list) {
    const g = this.g;
    if (this.world !== g.world) {
      this.reset();
      this.world = g.world;
    }
    if (this.day !== g.day) {
      this.day = g.day;
      this.shut.clear();
      this.claims.clear();
      for (const [item, n] of DAILY) this.stow(item, n);
      this.base?.no?.clear();
    }
    for (const [k, t] of this.claims) if (g.time - t > 45) this.claims.delete(k);
    for (const p of list) if (p.alive && !p.zombie && !p.downed) this.unload(p);
    // ---- what people can use, at their feet
    if (this.bag.length && g.time - this.gaveT > 3) {
      for (const p of list) {
        const q = [...g.players.values()].find((o) => !o.bot && o.alive && !o.zombie && !o.downed && d2(o, p) < 6 && Math.abs(o.y - p.y) < 1.5);
        if (!q || !p.alive || p.downed || p.bot.foe) continue;
        // (two stacks of a thing are plenty: past that the bots keep it, or a dozen of them fill a survivor's pack with bandages)
        const want = [];
        while (this.bag.length && want.length < 4) {
          const it = this.bag.shift();
          const lot = ITEM_DEFS[it[0]]?.stack || 1;
          const got = countItem(q.inv, it[0]) + want.reduce((n, x) => n + (x[0] === it[0] ? x[1] : 0), 0);
          if (lot === 1 || got < lot * 2) want.push(it);
        }
        if (!want.length) break;
        for (const [item, n, mag] of want) g.dropItem(item, n, q.x, q.y, q.z, { spread: 1.1, life: 300, mag });
        this.gaveT = g.time;
        this.bots.say(p, 'found');
        break;
      }
    }
    const b = this.base;
    if (b && !b.dead) {
      b.bench = g.structures.some((e) => e.stype === STRUCT.WORKBENCH && d2(e, b) < 30);
      this.plan(b);
    }
  }

  // ---------------------------------------------------------------- the base
  // every way into a building that a body can walk through: its outline walked a half metre at a time
  // -> [{ x, z (on the wall's line), nx, nz (out), w }]
  waysIn(r) {
    const nav = this.g.nav;
    const ry = Math.atan2(r.s, r.c);
    const at = (lx, lz) => [r.x + r.c * lx + r.s * lz, r.z - r.s * lx + r.c * lz];
    const out = [];
    const hx = r.hx - 0.4;
    const hz = r.hz - 0.4;
    for (const [ax, az, bx, bz, nx, nz] of [[-hx, -hz, hx, -hz, 0, -1], [-hx, hz, hx, hz, 0, 1], [-hx, -hz, -hx, hz, -1, 0], [hx, -hz, hx, hz, 1, 0]]) {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.round(len / 0.5);
      let from = -1;
      for (let i = 0; i <= n + 1; i++) {
        const t = i / n;
        const lx = ax + (bx - ax) * t;
        const lz = az + (bz - az) * t;
        let open = false;
        if (i <= n && i > 0) {
          const [ix, iz] = at(lx - nx * 1.3, lz - nz * 1.3);
          const [ox, oz] = at(lx + nx * 1.3, lz + nz * 1.3);
          open = nav.segClear(ix, iz, ox, oz) && !nav.isBlocked(ox, oz);
        }
        if (open && from < 0) from = i;
        if (!open && from >= 0) {
          const m = (from + i - 1) / 2 / n;
          const [x, z] = at(ax + (bx - ax) * m, az + (bz - az) * m);
          out.push({ x, z, nx: r.c * nx + r.s * nz, nz: -r.s * nx + r.c * nz, w: (i - from) * 0.5 + 0.4, ry: nx ? ry + Math.PI / 2 : ry });
          from = -1;
        }
      }
    }
    return out;
  }
  // the building near (x, z) that is easiest to shut and big enough for everybody
  pick(x, z) {
    const g = this.g;
    let best = null;
    let bs = Infinity;
    const near = g.world.roofs.filter((r) => Math.hypot(r.x - x, r.z - z) < BASE_R && r.hx * r.hz > 9 && r.hx * r.hz < 190 && Math.min(r.hx, r.hz) > 2.4);
    near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    for (const r of near.slice(0, 14)) {
      if (g.nav.isBlocked(r.x, r.z) && g.nav.isBlocked(r.x + 1.5, r.z + 1.5)) continue;
      const ways = this.waysIn(r);
      const wide = ways.reduce((s, w) => s + w.w, 0);
      if (!ways.length || ways.length > 6 || wide > 20) continue; // (none: nobody gets in; too many: it is no shelter)
      const area = r.hx * r.hz * 4;
      const score = Math.hypot(r.x - x, r.z - z) * 0.5 + wide * 6 + ways.length * 6 + Math.max(0, 110 - area) * 0.5;
      if (score < bs) {
        bs = score;
        best = { r, ways };
      }
    }
    if (!best) return null;
    const { r, ways } = best;
    const y = groundAt(g.world, r.x, r.z, r.y - 0.5, 0.3);
    return { x: r.x, z: r.z, y, c: r.c, s: r.s, hx: r.hx, hz: r.hz, r: Math.hypot(r.hx, r.hz), ways, todo: null, posts: [], bench: false };
  }
  inBase(p, pad = 0) {
    const b = this.base;
    if (!b) return false;
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    return Math.abs(b.c * dx - b.s * dz) < b.hx + pad && Math.abs(b.s * dx + b.c * dz) < b.hz + pad;
  }
  // what is still to be put up: door boards in the doorways, barricades across the gaps (two deep, a third by metal when
  // the team knows how), spikes and wire in front of them, a bench, a fire, torches
  plan(b) {
    const g = this.g;
    const has = (type, x, z, r) => g.structures.some((e) => e.stype === type && Math.hypot(e.x - x, e.z - z) < r);
    const want = [];
    const rot = (ry) => Math.round((((ry % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 256) & 255;
    const add = (type, x, z, ry, r = 1.2) => !has(type, x, z, r) && !b.no?.has(`${type}:${x.toFixed(1)}:${z.toFixed(1)}`) && want.push({ type, x, z, rot8: rot(ry) });
    for (const w of b.ways) {
      const door = w.w <= 2.4 && g.world.openingNear(w.x, w.z, 1.4);
      if (door) add(STRUCT.DOOR, door.x, door.z, w.ry, 0.8);
      else {
        const n = Math.max(1, Math.ceil((w.w - 0.4) / 3));
        const [tx, tz] = [w.nz, -w.nx];
        for (const deep of [0.75, 1.65]) for (let k = 0; k < n; k++) {
          const o = (k - (n - 1) / 2) * 3;
          add(STRUCT.BARRICADE, w.x - w.nx * deep + tx * o, w.z - w.nz * deep + tz * o, w.ry);
        }
      }
    }
    // (a thing that can stand anywhere inside: the first spot that has not been found wanting)
    const inside = (type, r) => {
      if (g.structures.some((e) => e.stype === type && Math.hypot(e.x - b.x, e.z - b.z) < b.r + 1)) return;
      for (let i = 0; i < 24; i++) {
        const lx = (((i * 7) % 11) / 10 - 0.5) * (b.hx * 2 - 3.4);
        const lz = (((i * 5) % 9) / 8 - 0.5) * (b.hz * 2 - 3.4);
        const x = b.x + b.c * lx + b.s * lz;
        const z = b.z - b.s * lx + b.c * lz;
        if (b.no?.has(`${type}:${x.toFixed(1)}:${z.toFixed(1)}`) || g.nav.isBlocked(x, z) || b.ways.some((w) => Math.hypot(w.x - x, w.z - z) < 3)) continue;
        return add(type, x, z, Math.atan2(b.s, b.c), r);
      }
    };
    inside(STRUCT.WORKBENCH, 6);
    for (const w of b.ways) {
      add(STRUCT.SPIKES, w.x + w.nx * 2.2, w.z + w.nz * 2.2, w.ry, 1.6);
      if (w.w > 2.4) add(STRUCT.BARBED_WIRE, w.x + w.nx * 4.2, w.z + w.nz * 4.2, w.ry, 1.6);
    }
    // ...a second line outside: barricades the big ones have to break before they are at the door, spikes between
    for (const w of b.ways) {
      const [tx, tz] = [w.nz, -w.nx];
      for (const o of [-1.7, 1.7]) add(STRUCT.BARRICADE, w.x + w.nx * 5.6 + tx * o, w.z + w.nz * 5.6 + tz * o, w.ry);
      for (const o of [-2.6, 2.6]) add(STRUCT.SPIKES, w.x + w.nx * 3.6 + tx * o, w.z + w.nz * 3.6 + tz * o, w.ry, 1.4);
    }
    inside(STRUCT.CAMPFIRE, 8);
    for (const w of b.ways.slice(0, 3)) add(STRUCT.TORCH, w.x - w.nx * 2.6 + w.nz * 1.6, w.z - w.nz * 2.6 - w.nx * 1.6, 0, 2);
    if (g.unlocked) for (const w of b.ways) if (w.w > 2.4) add(STRUCT.METAL_WALL, w.x + w.nx * 1, w.z + w.nz * 1, w.ry);
    b.todo = want;
    b.shut = !want.some((t) => t.type === STRUCT.DOOR || t.type === STRUCT.BARRICADE);
  }

  // ---------------------------------------------------------------- one bot's work: sets what it does next
  // returns true when it has some (false: it follows its leader, as a guard does)
  think(p, k, lead) {
    const g = this.g;
    const b = p.bot;
    const role = this.role(k);
    const night = g.phase === PHASE.NIGHT || g.escape.active;
    if (role === 'guard' || g.escape.active) return this.drop(p);
    const left = night ? 0 : g.timeLeft;
    // ---- the base is picked by the builder, once people have got somewhere
    if (!this.base && lead && !lead.under && g.time - (this.triedT ?? -99) > 9 && (role === 'builder' || left < DUSK_FAR)) {
      this.triedT = g.time;
      this.base = this.pick(lead.x, lead.z);
      if (this.base) {
        p.waypoint = { x: this.base.x, z: this.base.z, zone: 255 };
        g.playersDirty = true;
        this.plan(this.base);
        this.bots.say(p, 'claim');
      }
    }
    const B = this.base;
    // (the people are holding out somewhere else tonight: with them, then)
    if (night && lead && (!B || (d2(lead, B) > B.r + 28 && (b.awayT = (b.awayT || 0) + 0.25) > 10))) return this.drop(p);
    if (night || left < DUSK) b.awayT = night ? b.awayT || 0 : 0;

    // (the day's work is put down when it is time to be inside)
    if (b.job && B && (night || left < DUSK) && !['build', 'mend', 'craft', 'post'].includes(b.job.kind) && !(b.job.kind === 'part' && b.job.fit && d2(p, b.job) < 60) && d2(p, B) > B.r + 25) this.finish(p);
    if (b.job) {
      if (this.work(p, b.job)) return true;
      this.finish(p);
    }
    if (B && (night || left < DUSK || ((role === 'runner' || role === 'escort') && left < DUSK_FAR))) {
      return this.start(p, this.build(p, B) || this.mend(p, B) || (night ? this.post(p, k, B) : this.craft(p, B) || this.near(p, B, 26) || this.post(p, k, B)));
    }
    if (role === 'runner') return this.start(p, this.part(p) || this.near(p, lead || p, LOOT_R));
    if (role === 'escort') {
      const r = this.bots.list().find((q, i) => this.role(i) === 'runner' && q.alive && !q.downed && q !== p);
      if (r && r.bot.job?.kind === 'part') return this.start(p, { kind: 'with', q: r, until: g.time + 2 });
      return this.start(p, this.near(p, lead || p, LOOT_R));
    }
    if (role === 'builder' && B) return this.start(p, this.build(p, B) || this.mend(p, B) || this.craft(p, B) || this.near(p, B, LOOT_R) || this.near(p, B, LOOT_R * 2));
    return this.start(p, (B && lead && d2(lead, B) < 60 && k % 2 ? this.build(p, B) : null) || this.near(p, lead || p, LOOT_R) || this.near(p, lead || p, LOOT_R * 2));
  }
  drop(p) {
    if (p.bot.job) this.finish(p);
    return false;
  }
  start(p, job) {
    if (!job) return false;
    const g = this.g;
    job.t0 = job.nearT = g.time;
    job.best = Infinity;
    p.bot.job = job;
    if (job.key !== undefined) this.claims.set(job.key, g.time);
    return this.work(p, job);
  }
  finish(p) {
    const j = p.bot.job;
    if (j?.key !== undefined) this.claims.delete(j.key);
    p.bot.job = null;
    p.bot.swing = null;
    if (p.hold && j?.kind !== 'revive') p.hold = null;
  }
  // goes to (x, y, z) of a job; true once within r. A job nobody gets any nearer to is given up
  reach(p, j, r) {
    const g = this.g;
    const d = Math.hypot(j.x - p.x, j.z - p.z);
    const b = p.bot;
    if (d <= r && Math.abs(j.y - p.y) < 2.6) {
      b.go = false;
      return true;
    }
    if (d < j.best - 0.7 || b.foe) {
      j.best = Math.min(d, j.best);
      j.nearT = g.time;
    } else if (g.time - j.nearT > GIVE_UP + (d > 90 ? 20 : 0)) j.lost = true;
    b.go = true;
    b.run = d > 7;
    b.tx = j.x;
    b.tz = j.z;
    b.ty = j.y;
    return false;
  }

  // ---------------------------------------------------------------- picking jobs
  // the nearest thing to search or to break up round `c`
  near(p, c, R) {
    const g = this.g;
    let best = null;
    let bd = Infinity;
    const free = (key) => !this.claims.has(key) && !this.shut.has(key);
    const here = g.nav.partOf(p.x, p.z); // (the cave: nothing it would have to swim for)
    for (const e of g.caches) {
      if (here && g.nav.partOf(e.x, e.z) !== here) continue;
      if (e.state !== 0 || e.removed || Math.hypot(e.x - c.x, e.z - c.z) > R || !free(e.id)) continue;
      const d = d2(e, p) + Math.abs(e.y - p.y - 0.8) * 6;
      if (d < bd) {
        bd = d;
        best = { kind: 'search', key: e.id, x: e.x, y: e.y - 0.6, z: e.z };
      }
    }
    // (planks and scrap: more wanted the less there is. A thing already searched is broken up, one that is not is not)
    const short = this.have(ITEM.WOOD) < 60 || this.have(ITEM.SCRAP) < 16;
    if (short || !best) {
      const seen = new Set();
      for (const c0 of g.world.staticGrid.query(p.x, p.z, 26, [])) {
        if (!(c0.flags & (COL.SALVAGE | COL.TREE))) continue;
        const col = wreckUnit(c0);
        if (seen.has(col)) continue;
        seen.add(col);
        const row = scrapOf(col);
        const wood = col.flags & COL.TREE || (row && row[0] === ITEM.WOOD);
        if (!wood && best && this.have(ITEM.SCRAP) > 40) continue; // (scrap enough: something to search is worth more)
        if (col.tag?.live || !free(col) || (g.gather.get(col)?.left ?? 1) <= 0 || g.gather.get(col)?.top !== undefined || Math.hypot(col.x - c.x, col.z - c.z) > R + 8 || Math.abs(col.y0 - p.y) > 1.6) continue;
        const d = Math.hypot(col.x - p.x, col.z - p.z) * (wood && this.have(ITEM.WOOD) < 60 ? 0.4 : 1) + (col.flags & COL.TREE ? 14 : 5);
        if (d < bd) {
          bd = d;
          best = { kind: 'scrap', key: col, col, x: col.x, y: p.y, z: col.z };
        }
      }
    }
    return best;
  }
  // the next of the parts the escape still wants: one that lies somewhere, or - carrying some - to the car or the plane
  part(p) {
    const g = this.g;
    const car = g.world.car;
    const items = g.sup.items;
    const mine = items.some((it) => countItem(p.inv, it) > 0);
    const goal = () => ({ kind: 'part', fit: true, x: car.x, y: car.y ?? groundAt(g.world, car.x, car.z, 200, 0.3), z: car.z });
    let best = null;
    let bd = Infinity;
    items.forEach((it, i) => {
      if (g.supplies[i] + countItem(p.inv, it) >= g.sup.need[i]) return;
      for (const e of g.items) {
        if (e.item !== it || e.removed || this.claims.has(e.id) || this.shut.has(e.id)) continue;
        if (g.world.cave && g.nav.partOf(e.x, e.z) !== g.nav.partOf(p.x, p.z)) continue; // (past the water: somebody else's to fetch)
        const d = d2(e, p);
        if (d < bd) {
          bd = d;
          best = { kind: 'part', key: e.id, x: e.x, y: e.y, z: e.z };
        }
      }
    });
    if (mine && (!best || bd > d2(car, p) || bd > 260 || items.reduce((n, it) => n + countItem(p.inv, it), 0) >= 2)) return goal();
    // (one it could not get back from before dark is left for tomorrow)
    if (best && !mine && this.base && (bd + Math.hypot(best.x - this.base.x, best.z - this.base.z)) / 4.6 > g.timeLeft - 40) return null;
    return best || (mine ? goal() : null);
  }
  build(p, B) {
    const t = (B.todo || []).find((q) => !this.claims.has(q.key ??= `b${q.type}:${q.x.toFixed(1)}:${q.z.toFixed(1)}`) && this.can(STRUCT_DEFS[q.type].cost));
    if (!t) return null;
    // (put up from inside, but for what lies out in front)
    return { kind: 'build', key: t.key, what: t, x: t.x + (B.x - t.x) * 0.25, y: B.y, z: t.z + (B.z - t.z) * 0.25 };
  }
  mend(p, B) {
    const g = this.g;
    let best = null;
    for (const e of g.structures) {
      if (d2(e, B) > B.r + 7 || (e.hp > e.maxHp * 0.68 && !(e.fire > 0)) || STRUCT_DEFS[e.stype].trap || e.stype === STRUCT.TORCH || e.stype === STRUCT.CAMPFIRE || this.claims.has(e.id)) continue;
      if (!(e.fire > 0) && !this.can(repairCostOf(e.stype))) continue;
      if (!best || e.hp / e.maxHp < best.hp / best.maxHp) best = e;
    }
    return best && { kind: 'mend', key: best.id, e: best, x: best.x + (B.x - best.x) * 0.2, y: B.y, z: best.z + (B.z - best.z) * 0.2 };
  }
  craft(p, B) {
    const want = [];
    if (this.have(ITEM.WOOD) < 24 && this.have(ITEM.STICK) >= 3) want.push(ITEM.WOOD);
    if (B.bench && this.have(ITEM.NAILS) < 24 && this.have(ITEM.SCRAP) >= 3) want.push(ITEM.NAILS);
    if (this.have(ITEM.CLOTH) >= 6) want.push(ITEM.BANDAGE);
    if (this.have(ITEM.ALCOHOL) >= 1 && this.have(ITEM.CLOTH) >= 3) want.push(ITEM.MOLOTOV);
    if (B.bench && this.have(ITEM.POWDER) >= 4 && this.have(ITEM.SCRAP) >= 6) want.push(ITEM.AMMO_762);
    if (!want.length) return null;
    return { kind: 'craft', out: want[0], x: B.x, y: B.y, z: B.z };
  }
  post(p, k, B) {
    // (a place inside, a step back from one of the ways in, looking out of it)
    const w = B.ways[k % B.ways.length];
    const side = ((k / B.ways.length) | 0) % 2 ? 1.3 : -1.3;
    return { kind: 'post', x: w.x - w.nx * 3.2 + w.nz * side, y: B.y, z: w.z - w.nz * 3.2 - w.nx * side, face: Math.atan2(-w.nx, -w.nz), until: this.g.time + 3 };
  }

  // ---------------------------------------------------------------- doing them. true: still at it
  work(p, j) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    b.swing = null;
    b.slot = 255;
    if (j.lost) {
      if (j.key !== undefined) this.shut.add(j.key);
      return false;
    }
    if (j.key !== undefined) this.claims.set(j.key, g.time);
    switch (j.kind) {
      case 'with':
        if (g.time > j.until || !j.q.alive) return false;
        j.x = j.q.x + 2;
        j.y = j.q.y;
        j.z = j.q.z + 1.5;
        this.reach(p, j, 3.5);
        j.lost = false;
        return true;
      case 'search': {
        const e = g.ents[j.key];
        if (!e || e.removed || e.kind !== ENT.CACHE || e.state !== 0) return false;
        if (p.hold) return true;
        if (!this.reach(p, j, 1.6)) return true;
        g.holdBegin(p, e.id);
        if (p.hold) return true;
        // (not from here: a step closer, and if it is not to be had, something else)
        j.x += (e.x - p.x) * 0.2;
        if ((j.tries = (j.tries || 0) + 1) > 6) j.lost = true;
        b.go = true;
        b.tx = e.x;
        b.tz = e.z;
        return true;
      }
      case 'scrap': {
        const left = g.gather.get(j.col);
        if (left && (left.left <= 0 || left.top !== undefined)) return false;
        if (g.time - j.t0 > 26) {
          j.lost = true;
          return true;
        }
        const r = Math.max(j.col.hx || 0, j.col.hz || 0, j.col.r && !j.col.hx ? j.col.r : 0);
        const d = Math.hypot(j.col.x - p.x, j.col.z - p.z);
        if (d > r + 1.0 && !this.reach(p, j, r + 1.0) && d > r + 1.5) return true;
        b.go = d > r + 0.75;
        b.tx = j.col.x;
        b.tz = j.col.z;
        b.slot = SLOT_MELEE;
        b.swing = { x: j.col.x, z: j.col.z, y: Math.min(j.col.y0 + 0.5, (j.col.y0 + j.col.y1) / 2) };
        if (j.col.flags & COL.TREE) b.swing.y = s.y + 1.1;
        return true;
      }
      case 'part': {
        if (j.fit) {
          if (!this.reach(p, j, 5.2)) return true;
          const before = g.supplies.reduce((a, n) => a + n, 0);
          g.interact(p, CAR_ID);
          const now = g.supplies.reduce((a, n) => a + n, 0);
          if (now > before) this.bots.say(p, g.allSuppliesIn() ? 'ready' : 'fitted');
          return now === before && g.time - j.t0 < 4 ? true : false;
        }
        const e = g.ents[j.key];
        if (!e || e.removed || e.kind !== ENT.ITEM) return false;
        j.x = e.x;
        j.y = e.y;
        j.z = e.z;
        if (!this.reach(p, j, 1.5)) return true;
        g.interact(p, e.id);
        if (e.removed) this.bots.say(p, 'part');
        else if ((j.tries = (j.tries || 0) + 1) > 25) j.lost = true;
        return !e.removed;
      }
      case 'build': {
        if (!this.reach(p, j, 2.4)) return true;
        b.slot = SLOT_BUILD;
        b.face = Math.atan2(-(j.what.x - p.x), -(j.what.z - p.z));
        if (s.slot !== SLOT_BUILD || g.time - p.actionT < 0.7) return true;
        const cost = STRUCT_DEFS[j.what.type].cost;
        if (!this.can(cost)) return false;
        const n = g.structures.length;
        this.lend(p, cost);
        g.build(p, j.what.type, j.what.x, j.what.z, j.what.rot8);
        this.unload(p);
        if (g.structures.length === n && (j.tries = (j.tries || 0) + 1) < 5) {
          j.t0 = g.time;
          return true; // (somebody in the way: again in a moment)
        }
        const B = this.base;
        if (B) {
          // (it does not go there: it is not asked for again)
          if (g.structures.length === n) (B.no ||= new Set()).add(`${j.what.type}:${j.what.x.toFixed(1)}:${j.what.z.toFixed(1)}`);
          const was = B.shut;
          this.plan(B);
          if (B.shut && !was && g.time - (B.saidT ?? -999) > 200) {
            B.saidT = g.time;
            this.bots.say(p, 'shut');
          }
        }
        return false;
      }
      case 'mend': {
        if (j.e.removed || (j.e.hp >= j.e.maxHp * 0.98 && !(j.e.fire > 0))) return false;
        if (!this.reach(p, j, 2.6)) return true;
        b.slot = SLOT_BUILD;
        b.face = Math.atan2(-(j.e.x - p.x), -(j.e.z - p.z));
        if (s.slot !== SLOT_BUILD || g.time - p.actionT < 0.7) return true;
        const cost = j.e.fire > 0 ? {} : repairCostOf(j.e.stype);
        if (!this.can(cost)) return false;
        this.lend(p, cost);
        g.repair(p, j.e.id);
        this.unload(p);
        return true;
      }
      case 'craft':
        if (!this.reach(p, j, 3.4)) return true;
        if (g.time - j.t0 < 1.4) return true;
        this.craftNow(p, j.out);
        return false;
      case 'post':
        if (g.time > j.until) return false;
        if (this.reach(p, j, 0.9)) b.face = j.face;
        return true;
      default:
        return false;
    }
  }
  craftNow(p, out) {
    const cost = { [ITEM.WOOD]: { [ITEM.STICK]: 3 }, [ITEM.NAILS]: { [ITEM.SCRAP]: 1 }, [ITEM.BANDAGE]: { [ITEM.CLOTH]: 2 }, [ITEM.MOLOTOV]: { [ITEM.ALCOHOL]: 1, [ITEM.CLOTH]: 1 }, [ITEM.AMMO_762]: { [ITEM.SCRAP]: 2, [ITEM.POWDER]: 4 } }[out];
    if (!cost || !this.can(cost)) return;
    this.lend(p, cost);
    if (out === ITEM.AMMO_762) {
      // (rounds go straight into a reserve: a bot has its own, these are the team's)
      for (const k in cost) removeItem(p.inv, +k, cost[k]);
      this.bag.push([out, 20, 0]);
    } else this.g.craft(p, out);
    this.unload(p);
  }
}

// ---------------------------------------------------------------- long ways
// From one end of the map to the other: over a coarse grid (CELL m), round the water, dear where a wall is crossed (the
// last of a way is found by the dead's own fine grid: Bots.way). -> [[x, z], ...], a point every few cells
const CELL = 8;
export function longWay(g, ax, az, bx, bz) {
  const half = g.world.half;
  const n = Math.ceil((half * 2) / CELL);
  const ci = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + half) / CELL)));
  const mid = (i) => -half + (i + 0.5) * CELL;
  const s0 = ci(az) * n + ci(ax);
  const goal = ci(bz) * n + ci(bx);
  const gi = goal % n;
  const gj = (goal / n) | 0;
  // (round the crowds, not through them)
  const dead = new Map();
  for (const z of g.zombies) {
    if (z.dead || z.den) continue;
    const i = ci(z.x);
    const j = ci(z.z);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) dead.set((j + b) * n + i + a, (dead.get((j + b) * n + i + a) || 0) + 1);
  }
  const cost = new Map([[s0, 0]]);
  const prev = new Map();
  const heap = [[0, s0]];
  const push = (e) => {
    let i = heap.push(e) - 1;
    while (i > 0) {
      const q = (i - 1) >> 1;
      if (heap[q][0] <= e[0]) break;
      heap[i] = heap[q];
      i = q;
    }
    heap[i] = e;
  };
  const pop = () => {
    const top = heap[0];
    const e = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let l = i * 2 + 1;
        if (l >= heap.length) break;
        if (l + 1 < heap.length && heap[l + 1][0] < heap[l][0]) l++;
        if (heap[l][0] >= e[0]) break;
        heap[i] = heap[l];
        i = l;
      }
      heap[i] = e;
    }
    return top;
  };
  for (let guard = 0; heap.length && guard < 9000; guard++) {
    const [, c] = pop();
    if (c === goal) break;
    const i = c % n;
    const j = (c / n) | 0;
    const g0 = cost.get(c);
    for (const [di, dj, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
      const m = nj * n + ni;
      const x = mid(ni);
      const z = mid(nj);
      if (g.world.isDeepWater(x, z)) continue;
      const nc = g0 + w * (g.nav.isBlocked(x, z) ? 3 : 1) * (g.nav.segClear(mid(i), mid(j), x, z) ? 1 : 5) + Math.min(14, dead.get(m) || 0) * 0.7;
      if (nc >= (cost.get(m) ?? Infinity)) continue;
      cost.set(m, nc);
      prev.set(m, c);
      push([nc + Math.hypot(ni - gi, nj - gj) * 1.05, m]);
    }
  }
  if (!prev.has(goal)) return null;
  const pts = [];
  for (let c = goal; c !== undefined; c = prev.get(c)) pts.push([mid(c % n), mid((c / n) | 0)]);
  pts.reverse();
  return pts.filter((_, k) => k % 3 === 2 || k === pts.length - 1);
}
