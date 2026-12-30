// Bots: survivors the server plays, in a game somebody made with them (the "Bots" row of the new-game panel, opts.bots).
// A bot is a player like any other to the rest of the game - it is in Game.players, the dead hunt it, it goes down and
// is revived - with nobody at the other end: its commands are made here, a tick at a time, and run through the same
// simulation as everybody's (Game.processInputs). What it is not: it takes no seat, picks nothing up, keeps no record,
// earns nobody anything, and never holds a game open on its own (p.bot is what the rest of the server asks).
//
// What it does, in this order: gets a teammate who is down back up; shoots what comes near; patches itself up; keeps
// with the survivor it follows, or does the day's work it has been dealt (server/botjobs.js: parts, searching, building).
// They follow different people as far as there are people, and stand spread round them.
import { playMatch, gift } from './bothands.js';
import { SERVER_TICK_RATE, CMD_RATE, BTN, PHASE, SLOT_PRIMARY, SLOT_PISTOL, SLOT_MELEE } from '../shared/constants.js';
import { ENT } from '../shared/protocol.js';
import { ITEM, ZTYPE, WEAPONS } from '../shared/defs.js';
import { raycastWorld, groundAt, COL } from '../shared/collision.js';
import { eyeHeight, currentWeapon } from '../shared/playersim.js';
import { wrapAngle } from '../shared/rng.js';
import { BotJobs, longWay } from './botjobs.js';
import { MORE_NAMES } from './botnames.js';
import { botsOf } from './botcount.js';
import { countItem, addItem } from './inventory.js';

// what they go by, as anybody would call themselves; who is good and who is not goes by it too (bothands.js gift)
export const NAMES = ['vantagee', 'Kr0na', 'notDaryl', 'sleepyfox', 'Ozzy_77', 'mothballs', 'qwertz', 'HalfPint', 'D3lta_J', 'jaxonn', 'bricktop', 'LilMenace', 'tobi.exe', 'Wraithh', 'coldbrew', 'ch1mera', 'PapaSmoke', 'NovaKane', 'stuntman3r', 'Zer0Chill', 'riverrat', 'Mandem44', 'xo_lena', 'FragDaddy', 'okayRyan', 'grimjaw', 'Tuckk', 'luvbyte', 'SaltMiner', 'vexed', 'JuanTap', 'brokenAC', 'hushh', 'Rooster91', 'cheeseburgr', 'Nyxie', 'dusty_dan', 'TTVmarlo', 'b00mstick', 'offbrand', 'Skarlet', 'iPeek', 'GasStationJoe', 'Kovacs', 'yungmoss', 'ratking', 'Tango_D', 'peachpit', 'Lurkz', 'big_steve', 'Ashfall', 'm1ller', 'drywall', 'ToastR', 'evie_k', 'Hexx', 'uncle_rico', 'JinxTheCat', 'sober.ish', 'Ghostwood', 'nadeplz', 'Raffa', 'TwoTap', 'mild_sauce',
  'k1mbo', 'SirLagsAlot', 'papercut', 'Vexxa', 'Dutch_oven', 'm0nday', 'kiwi.exe', 'Bandit77', 'flicknife', 'Tommy_G', 'lowbattery', 'Krakenn', 'soupcan', 'El_Pablo', 'wetsocks', 'r3tro', 'AuntCarol', 'Fizzgig', 'NoScopeNed', 'pocketlint', 'Sable', 'Jimothy', 'xXduskXx', 'tacoTues', 'Bigfoot_irl', 'zaneyy', 'Murkk', 'burntoast', 'Halcyon', 'dirt_nap', 'Wizkid04', 'snacks', 'Ravenholm', '2late2care', 'Mr_Pickles', 'hollowpt', 'crispyduck', 'Yeti', 'Slugger', 'neonrain', 'ferret', 'OldManJenks', 'spork', 'Vandal_', 'Tw1tchy', 'gravyboat', 'Jonesy', 'Mako', 'bubbleguts', 'Sn1ffles', 'Reckless', 'cornbread', 'Drizz', 'HotMic', 'Paz', 'lawnchair', 'Echo_7', 'stubtoe', 'Marlowe', 'KevinFrmHR', 'Vodkaa', 'ghosted', 'Bishop', 'sleepdeprvd', 'Tater', 'Omen', 'chinstrap', 'Zephyrr', 'plankton', 'Doc_Holiday', 'muffinman', 'Quill', 'Sarge_', 'blinkk', 'Torque', 'WrongLobby', 'Nova_9', 'crouton', 'hexcode', 'Dingo', 'latenight', 'Maverik', 'Pebbles', 'trashpanda', 'Juno', 'slowmo', 'Boomer', 'Cricket_', 'justdave', 'Onyxx', 'wafflez', 'Sawbuck', 'Zigzag', 'Rookie_mistake', 'tinfoil', 'Casper', ...MORE_NAMES];
const CMDS = CMD_RATE / SERVER_TICK_RATE;
const THINK = 5; // ticks between two looks round (each bot on its own beat)
const SIGHT = 34; // how far off one of the dead is shot at...
const NOTICE = 14; // ...and how near it is dealt with before anything else but a teammate who is down
const TURN = 7.5; // how fast one turns (rad/s)
const RING = [2.6, 4.6]; // how far from whoever it follows a bot stands
const LOST = 48; // further than this from them, out of everybody's sight for LOST_FOR s, a bot catches up at once
const LOST_FOR = 6;
const STUCK = 1.1; // s of walking into something before it tries another way
const HEAL_AT = 55;
const CHAT_EVERY = 40; // s between two things any of them says...
const NEWS = new Set(['claim', 'shut', 'part', 'fitted', 'ready', 'follow', 'base', 'parts', 'loot', 'work', 'dusk']); // ...but for these, which are said at once
// the gun one carries by the day: it keeps up with the team without outdoing it
const GUNS = [[1, 0], [2, ITEM.MP5], [3, ITEM.AK47], [5, ITEM.M4A1]];
const SAYS = {
  contact: ['Contact!', 'Got one coming in.', 'Dead ahead!', 'On our flank!'],
  down: ["I'm down!", 'I need a hand here!', 'Get me up!'],
  revive: ['Hold on, I have you.', 'Coming to get you up.', 'Stay with me.'],
  dusk: ['Here they come. Stay close.', 'Getting dark. Check your ammo.'],
  dawn: ['We made it. Who is hurt?', 'Sun is up. Back to work.'],
  found: ['Found you something.', 'Here, take these.', 'This was in a locker. Yours.'],
  claim: ['That building will do for tonight. Marked it on the map.', 'Good walls on that one. I am boarding it up: see the map.'],
  shut: ['The base is shut up tight. Get inside before dark.', 'Doors are boarded. We can hold this.'],
  part: ['Got a part. Taking it back.', 'Found one of the parts!'],
  fitted: ['Another part fitted.', 'That one is in. Going for the next.'],
  ready: ['That is all of them. Say when, and start it up.'],
  follow: ['With you.'],
  base: ['On it: finding us a place to hold.'],
  parts: ['Going for the parts.'],
  loot: ['Searching everything round here.'],
  work: ['Back to work.'],
};
// (nobody at the other end: nothing is sent, and `congested` has the snapshots not even made: Game.sendSnapshots)
const NOBODY = { send() {}, close() {}, congested: () => true, closed: false, slot: -1, user: null, ip: '' };

const _near = [];
const _way = { x: 0, z: 0, cost: 0 };
const _ray = { t: -1, col: null, terrain: false };

const freshBot = () => ({ out: null, hide: null, seq: 0, foe: 0, foeT: 0, tx: 0, tz: 0, go: false, run: false, side: 0, sideT: 0, still: 0, lostT: 0, lx: 0, lz: 0, burst: 0, err: 0, errT: 0, pitch: 0, mate: 0, healT: 0, ty: 0, tu: false, job: null, skip: new Map(), at0: 0, hp0: 0, since: 0, swing: null, slot: 255, face: null, route: null, awayT: 0, kept: false });

export class Bots {
  constructor(game, want, none = false) {
    this.g = game;
    this.want = botsOf(want);
    this.none = !!none;
    this.still = false; // (an admin's /bots off: they stand where they are) // (tests: a match with nobody made up)
    this.saidAt = -99;
    this.xp = new Map(Object.entries(game.botXp || {})); // what each has earned so far, by name (botranks.js)
    this.phase = -1;
    this.jobs = new BotJobs(game, this);
  }

  list() {
    return this.want ? [...this.g.players.values()].filter((p) => p.bot) : [];
  }

  // Once a tick, before the commands are run
  update() {
    const g = this.g;
    if (g.match) return this.fight();
    if (!this.want) return;
    if (g.phase !== PHASE.DAY && g.phase !== PHASE.NIGHT) return;
    if (g.tick % SERVER_TICK_RATE === 0) this.muster();
    const bots = this.list();
    if (!bots.length) return;
    if (g.tick % SERVER_TICK_RATE === 7) this.jobs.tick(bots);
    if (g.phase !== this.phase) {
      // (sunrise: whoever of them fell is back, whatever the game does with people who died)
      if (g.phase === PHASE.DAY) for (const p of bots) if (!p.alive || p.zombie) g.spawnHuman(p, undefined, true);
      if (this.phase >= 0) this.say(bots[g.tick % bots.length], g.phase === PHASE.NIGHT ? 'dusk' : 'dawn');
      this.phase = g.phase;
    }
    bots.forEach((p, k) => this.play(p, k));
  }

  // the deathmatch (deathmatch.js): each team made up to its six, and every one of them playing to win
  fight() {
    const g = this.g;
    if (g.phase !== PHASE.DAY || !(g.humanSeats() || g.standing) || this.none) return;
    if (g.tick % SERVER_TICK_RATE === 0) {
      const want = g.match.want();
      for (let t = 0; t < want.length; t++) {
        const have = [...g.players.values()].filter((p) => p.bot && p.team === t);
        for (let n = have.length; n < want[t]; n++) this.recruit(t);
        if (have.length > want[t]) this.bank();
        for (const p of have.slice(want[t])) g.dismissBot(p);
        if (!t && g.tick % (SERVER_TICK_RATE * 60) === 0) this.bank();
      }
    }
    let k = 0;
    for (const p of [...g.players.values()]) if (p.bot) {
      if (p.alive) {
        for (const slot of [SLOT_PRIMARY, SLOT_PISTOL]) {
          const w = WEAPONS[p.state.weapons[slot]];
          if (w) p.state.ammo[w.ammo] = Math.max(p.state.ammo[w.ammo], w.mag * 2);
        }
      }
      if (this.still) p.state.vx = p.state.vz = 0;
      else this.play(p, k++);
    }
  }

  // what they have earned since the last time, put by
  bank() {
    const add = {};
    for (const p of this.g.players.values()) {
      if (!p.bot?.earned) continue;
      add[p.bot.who] = (add[p.bot.who] || 0) + p.bot.earned;
      this.xp.set(p.bot.who, p.pvp);
      p.bot.earned = 0;
    }
    if (Object.keys(add).length) this.g.keepBots?.(add);
  }

  // one more of them, in a game that has an id to spare (null: none)
  recruit(team) {
    const g = this.g;
    const taken = new Set([...g.players.values()].map((p) => p.name));
    // (in a match others every time, and the sides made up so that they are about as good as each other)
    // (the matches that are always on have each their own people, and the others who is left: nobody plays in two at once)
    const { crew } = g, free = NAMES.filter((s, i) => !taken.has(s) && (!crew || (crew[0] < 0 ? i % crew[1] >= crew[1] - 2 : i % crew[1] === crew[0])));
    let name = free[0] || `Bot ${g.nextId}`;
    if (team !== undefined && free.length) {
      const own = [...g.players.values()].filter((p) => p.bot && p.team === team).map((p) => gift(p.bot.who)), sum = own.reduce((a, b) => a + b, 0);
      const off = (s) => Math.abs((sum + gift(s)) / (own.length + 1) - 0.55);
      name = Array.from({ length: 4 }, () => free[Math.floor(g.rng() * free.length)]).sort((a, b) => off(a) - off(b))[0];
    }
    const session = { conn: NOBODY, player: null, ip: '', msgCount: 0, msgWindow: 0 };
    const p = g.createPlayer(session, name);
    if (!p) return null; // (no id left: tried again in a second)
    session.player = p;
    p.bot = freshBot();
    p.xpLoaded = true;
    p.bot.who = name;
    p.pvp = this.xp.get(p.bot.who) || 0;
    if (team !== undefined) {
      p.team = g.match.ffa ? 0 : team;
      g.match.enlist(p, true);
      g.spawnHuman(p);
      g.playersDirty = true;
    }
    return p;
  }

  // as many of them as the game was made with, once somebody is playing
  muster() {
    const g = this.g;
    if (!g.humanSeats()) return;
    const have = this.list();
    for (let n = have.length; n < this.want; n++) {
      const p = this.recruit();
      if (!p) return;
      g.spawnHuman(p, undefined, true);
      this.arm(p);
      g.log(`bot ${p.name} joined`);
    }
    for (const p of have) {
      // (dead: back with the team at sunrise as anybody is, and never one of the dead)
      if (!p.alive) p.respawnT = 0;
      else if (!p.zombie) this.arm(p);
    }
    g.playersDirty = true;
  }

  // the gun of the day, rounds for it, a bandage: a bot lives off nothing the team finds
  arm(p) {
    const s = p.state;
    const gun = GUNS.filter(([d]) => this.g.day >= d).pop()[1];
    if (gun && (!s.weapons[SLOT_PRIMARY] || (s.weapons[SLOT_PRIMARY] !== gun && GUNS.some(([, w]) => w === s.weapons[SLOT_PRIMARY])))) {
      s.weapons[SLOT_PRIMARY] = gun;
      s.mags[SLOT_PRIMARY] = WEAPONS[gun].mag;
    }
    if (!s.weapons[SLOT_PISTOL]) s.weapons[SLOT_PISTOL] = ITEM.PISTOL;
    if (!s.weapons[SLOT_MELEE]) s.weapons[SLOT_MELEE] = ITEM.KNIFE;
    for (const slot of [SLOT_PRIMARY, SLOT_PISTOL]) {
      const w = WEAPONS[s.weapons[slot]];
      if (w && s.ammo[w.ammo] < w.mag * 2) s.ammo[w.ammo] = w.mag * 2;
    }
    if (countItem(p.inv, ITEM.BANDAGE) < 1 && this.g.time - p.bot.healT > 40) addItem(p.inv, ITEM.BANDAGE, 1);
    // (a vest, whole again whenever it has had a while to itself)
    if (this.g.day >= 2 && !p.bot.foe && this.g.time - p.lastDamageT > 25 && p.armor < 60) {
      p.armorItem = ITEM.KEVLAR;
      p.armor = p.armorMax = 80;
    }
    p.battery = 100;
  }

  say(p, what) {
    const g = this.g;
    if (!p || !p.alive || (g.time - this.saidAt < CHAT_EVERY && !NEWS.has(what))) return;
    this.saidAt = g.time;
    const lines = SAYS[what];
    g.handleChat(p, lines[Math.floor(g.rng() * lines.length)]);
  }

  // who bot k follows: the people, dealt round; the bots with nobody left standing keep with each other's leader
  leader(p, k) {
    const people = [...this.g.players.values()].filter((q) => !q.bot && q.alive && !q.zombie && !q.away);
    return people.length ? people[k % people.length] : null;
  }

  // the map of the floor that feet at y are on
  nav(y) {
    const { floors, nav } = this.g;
    return floors?.isUp(y) ? floors : nav;
  }
  clear(ax, ay, az, bx, by, bz) {
    const d = Math.hypot(bx - ax, by - ay, bz - az);
    if (d < 0.6) return true;
    raycastWorld(this.g.world, ax, ay, az, (bx - ax) / d, (by - ay) / d, (bz - az) / d, d - 0.4, _ray);
    return _ray.t < 0;
  }

  // One tick of one bot
  play(p, k) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    if (!p.alive || p.zombie) return;
    const down = g.mineNav;
    p.under = !!down && down.under(p);
    if ((g.tick + k) % THINK === 0) this.look(p, k);
    if (s.drive && g.match?.steer) {
      const h = g.match.steer(p); // (at the controls of something: conquestbots.js)
      return this.send(p, h.btn, h.yaw, h.pitch, 255);
    }
    if (g.match) return playMatch(this, p);
    const eye = s.y + eyeHeight(s);
    let foe = b.foe ? g.ents[b.foe] : null;
    if (foe && (foe.dead || foe.removed || (g.match && !foe.alive))) foe = null;

    // ---- which way it faces: what it shoots at, else the way it walks
    const want = b.go ? this.way(p, b.tx, b.tz, b.ty) : null;
    const swing = !foe && b.swing;
    let yaw = s.yaw;
    let pitch = 0;
    let aimed = false;
    if (foe) {
      const dx = foe.x - s.x;
      const dz = foe.z - s.z;
      const d = Math.hypot(dx, dz) || 1;
      // (its hand is not perfect: off by a little that wanders, worse at a run and far off)
      if (g.time > b.errT) {
        b.errT = g.time + 0.35 + g.rng() * 0.5;
        b.err = (g.rng() - 0.5) * (g.match ? 2.4 : 1) * (0.055 + (Math.hypot(s.vx, s.vz) > 3 ? 0.05 : 0));
        b.pitch = (g.rng() - 0.5) * 0.05;
      }
      yaw = Math.atan2(-dx, -dz) + b.err;
      const h = (foe.def?.height || (foe.state?.crouch ? 1.25 : 1.8)) * (foe.crawl ? 0.25 : 0.66);
      pitch = Math.atan2(foe.y + h - eye, d) + b.pitch;
      aimed = Math.abs(wrapAngle(yaw - s.yaw)) < 0.09;
    } else if (swing) {
      const dx = swing.x - s.x;
      const dz = swing.z - s.z;
      yaw = Math.atan2(-dx, -dz);
      pitch = Math.atan2(swing.y - eye, Math.max(0.5, Math.hypot(dx, dz) - 0.4));
      aimed = Math.abs(wrapAngle(yaw - s.yaw)) < 0.25;
    } else if (want) yaw = Math.atan2(-want.x, -want.z);
    else if (b.face !== null) yaw = b.face;
    const step = TURN / SERVER_TICK_RATE;
    const turn = wrapAngle(yaw - s.yaw);
    const face = s.yaw + Math.max(-step, Math.min(step, turn));

    // ---- its feet: along the way it wants, whichever way it faces
    let btn = 0;
    let mx = want ? want.x : 0;
    let mz = want ? want.z : 0;
    if (foe && !p.downed && !g.match) {
      const dx = s.x - foe.x;
      const dz = s.z - foe.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d < (b.pack > 3 ? 6 : 3.2) && currentWeapon(s) !== s.weapons[SLOT_MELEE]) {
        mx = dx / d + mx * 0.3; // (it gives ground to what is on it)
        mz = dz / d + mz * 0.3;
      }
    }
    if (g.time < b.sideT) {
      const ox = mx;
      mx = mx * 0.2 - mz * b.side;
      mz = mz * 0.2 + ox * b.side;
    }
    const ml = Math.hypot(mx, mz);
    const busy = !!p.hold || !!p.useItem;
    if (ml > 0.2 && !p.hold) {
      const f = (-Math.sin(face) * mx - Math.cos(face) * mz) / ml;
      const r = (Math.cos(face) * mx - Math.sin(face) * mz) / ml;
      if (f > 0.38) btn |= BTN.FWD;
      if (f < -0.38) btn |= BTN.BACK;
      if (r > 0.38) btn |= BTN.RIGHT;
      if (r < -0.38) btn |= BTN.LEFT;
      if (b.run && !foe && f > 0.6 && s.stamina > 15) btn |= BTN.SPRINT;
      // stuck: a hop, then a step to one side
      const moved = Math.hypot(s.x - b.lx, s.z - b.lz);
      if (moved > 0.5) {
        b.still = g.time;
        b.lx = s.x;
        b.lz = s.z;
      } else if (g.time - b.still > STUCK) {
        b.still = g.time;
        b.side = g.rng() < 0.5 ? 1 : -1;
        b.sideT = g.time + 0.5 + g.rng() * 0.5;
        btn |= BTN.JUMP;
      }
      // (a barricade in the way is vaulted)
      if (g.tick % 6 === 0 && s.onGround && g.world.structGrid.query(s.x + (mx / ml) * 0.9, s.z + (mz / ml) * 0.9, 0.3, _near).some((c) => !(c.flags & (COL.NOBLOCK | COL.HUMANPASS)) && c.y1 > s.y + 0.5 && c.y1 < s.y + 1.4)) btn |= BTN.JUMP | BTN.FWD;
    } else b.still = g.time;
    if (s.rope) {
      btn = b.ropeUp ? BTN.FWD : BTN.BACK; // (down or up a shaft: way)
      b.ropeT = b.still = g.time;
    }
    if (s.pinned) btn |= g.tick % 2 ? BTN.JUMP : 0; // (shaking off what has it pinned)

    // ---- its hands
    let slot = 255;
    if (!busy || s.pinned) {
      const w = WEAPONS[s.weapons[s.slot]];
      const best = !foe && !p.downed && b.slot !== 255 ? b.slot : p.downed ? SLOT_PISTOL : s.weapons[SLOT_PRIMARY] && (s.mags[SLOT_PRIMARY] > 0 || !foe || !s.mags[SLOT_PISTOL]) ? SLOT_PRIMARY : SLOT_PISTOL;
      if (s.slot !== best) slot = best;
      else if (foe && aimed && b.sees && w) {
        // (a squeeze of the trigger: a short burst of an automatic, one round of anything else)
        if (g.time > b.burst + (w.auto ? 0.75 : 0.42 + (w.pellets > 1 ? 0.4 : 0))) b.burst = g.time;
        if (g.time - b.burst < (w.auto ? 0.32 : 0.06)) btn |= BTN.ATTACK;
      } else if (swing && aimed && s.slot === SLOT_MELEE) {
        // (a swing, and the arm back)
        if (g.tick % 12 < 2) btn |= BTN.ATTACK;
      } else if (w && !w.melee && !foe && s.mags[s.slot] < w.mag * 0.6) btn |= BTN.RELOAD;
      if (w && !w.melee && s.mags[s.slot] === 0) btn |= BTN.RELOAD;
    }
    this.send(p, btn, face, pitch, slot);
  }

  // a tick's commands of it
  send(p, btn, face, pitch, slot) {
    const g = this.g;
    const b = p.bot;
    const s = p.state;
    for (let i = 0; i < CMDS; i++) {
      b.seq = (b.seq + 1) & 0xffff;
      // (a press is let go within the tick: the next one counts again)
      const last = i === CMDS - 1;
      const bt = last ? btn & ~(BTN.JUMP | BTN.RELOAD) & (WEAPONS[s.weapons[s.slot]]?.auto ? ~0 : ~BTN.ATTACK) : btn;
      p.cmdQueue.push({ seq: b.seq, buttons: bt, yaw: wrapAngle(face), pitch: Math.max(-1.2, Math.min(1.2, pitch)), slot, hash: -1, renderTick: g.tick & 0xffff, renderFrac: 0 });
      p.recvSeq = b.seq;
    }
  }

  // Looks round and makes up its mind: what it shoots at, where it goes
  look(p, k) {
    const g = this.g;
    if (g.match) return g.match.think(p, this);
    const b = p.bot;
    const s = p.state;
    const eye = s.y + eyeHeight(s);
    // ---- the nearest of the dead it can see (what is at its throat first)
    let foe = null;
    let fd = SIGHT;
    let pack = 0; // (how many are on it: it gives ground sooner to a crowd)
    for (const z of g.zombies) {
      if (z.dead || z.removed) continue;
      const d = Math.hypot(z.x - s.x, z.z - s.z);
      if (d < 11 && z.target) pack++;
      if (d >= fd || Math.abs(z.y - s.y) > 12) continue;
      // (one that has not stirred is left alone unless it is close: nobody wants a bot waking the whole hall)
      if (d > NOTICE && !z.target) continue;
      if (z.ztype === ZTYPE.BOOMER && d < 5) continue; // (not in its own face)
      if (!this.clear(s.x, eye, s.z, z.x, z.y + (z.state?.crawl || z.legless ? 0.35 : 1.15), z.z)) continue;
      if (g.time < (b.skip.get(z.id) || 0) && d > 2.5) continue;
      foe = z;
      fd = d;
    }
    // (one it has shot at for a while and not hurt - a shade in the light, something behind a sill - is let be)
    if (foe && (b.at0 !== foe.id || foe.hp < b.hp0 - 1)) {
      b.at0 = foe.id;
      b.hp0 = foe.hp;
      b.since = g.time;
    } else if (foe && g.time - b.since > 6) {
      b.skip.set(foe.id, g.time + 15);
      if (b.skip.size > 40) b.skip.clear();
      b.at0 = 0;
    }
    if (foe && !b.foe) this.say(p, 'contact');
    b.face = null;
    b.foe = foe ? foe.id : 0;
    b.sees = !!foe;
    b.pack = pack;
    if (p.downed) {
      b.go = false;
      this.say(p, 'down');
      return;
    }
    const lead = this.leader(p, k);

    // ---- a teammate down: the nearest free bot goes, unless the dead are on top of it
    let mate = null;
    let md = 45;
    for (const q of g.players.values()) {
      if (q === p || !q.alive || !q.downed || q.zombie || (q.revivedBy && q.revivedBy !== p.id)) continue;
      const d = Math.hypot(q.x - s.x, q.z - s.z);
      if (d >= md) continue;
      let nearer = false;
      for (const o of g.players.values()) if (o !== p && o.bot && o.alive && !o.downed && !o.zombie && Math.hypot(q.x - o.x, q.z - o.z) < d - 0.5) nearer = true;
      if (nearer) continue;
      mate = q;
      md = d;
    }
    if (p.hold) {
      // (getting somebody up is seen through: begun again, it would start from nothing)
      if (g.ents[p.hold.target]?.kind === ENT.PLAYER && !(foe && fd < 1.6)) return void (b.go = false);
      if (foe && fd < 3) p.hold = null; // (it is no use to anybody dead)
      else if (!b.job) return void (b.go = false);
    }
    if (mate && !(foe && fd < 2.4)) {
      if (md < 1.7) {
        b.go = false;
        g.endUse(p);
        g.holdBegin(p, mate.id);
      } else {
        b.go = b.run = true;
        b.tx = mate.x;
        b.tz = mate.z;
        b.ty = mate.y;
      }
      if (b.mate !== mate.id) this.say(p, 'revive');
      b.mate = mate.id;
      return;
    }
    b.mate = 0;

    // ---- hurt, and nothing near: a bandage
    if (p.hp < HEAL_AT && !p.useItem && (!foe || fd > 11)) {
      const i = p.inv.findIndex((it) => it && it.item === ITEM.BANDAGE);
      if (i >= 0) {
        b.healT = g.time;
        g.useItem(p, i);
      }
    }

    b.tu = false;
    // ---- the day's work, or its post for the night. A fight comes first
    b.swing = null;
    b.slot = 255;
    if (!(foe && fd < (b.job && (b.job.kind === 'part' || b.job.kind === 'with' || Math.hypot(b.job.x - s.x, b.job.z - s.z) > 30) ? 4.5 : NOTICE)) && this.jobs.think(p, k, lead)) return void (b.lostT = 0);
    if (foe && b.job) {
      b.go = false; // (it stands and shoots, and goes on with it after)
      p.hold = null;
      return;
    }

    const down0 = g.mineNav;
    // ---- keep with whoever it follows: a place of its own round them, held loosely
    if (!lead) return void (b.go = false);
    const L = lead.state;
    const a = k * 2.4 + 0.7 + Math.floor(g.time / 9 + k * 0.37) * 1.3;
    const r = RING[0] + ((k * 0.37) % 1) * (RING[1] - RING[0]);
    let tx = L.x + Math.sin(a) * r;
    let tz = L.z + Math.cos(a) * r;
    if (!this.clear(L.x, L.y + 1, L.z, tx, L.y + 1, tz)) {
      tx = L.x;
      tz = L.z;
    }
    const d = Math.hypot(L.x - s.x, L.z - s.z);
    const off = Math.hypot(tx - s.x, tz - s.z);
    const level = Math.abs(L.y - s.y);
    b.go = d > r + 3.5 || off > (b.go ? 0.9 : 2.6) || level > 2.2;
    b.run = d > 9;
    b.tx = tx;
    b.tz = tz;
    b.ty = L.y;
    b.tu = !!down0 && down0.under(lead); // (whoever it follows is under the ground: it goes there, whatever the spot beside them is)
    if (b.tu && !p.under) {
      b.tx = L.x;
      b.tz = L.z;
    }
    // left behind (a vehicle, a way it cannot find): it catches up, where nobody is looking
    if (g.time - (b.ropeT || -9) < 2) b.lostT = 0; // (on its way by a rope)
    else if (d > LOST || level > 6) {
      const hid = d > LOST * 2.5 || ![...g.players.values()].some((q) => !q.bot && q.alive && Math.hypot(q.x - s.x, q.z - s.z) < 60 && this.clear(q.x, q.state.y + 1.6, q.z, s.x, eye, s.z));
      b.lostT = hid || L.drive || L.pass ? b.lostT + THINK / SERVER_TICK_RATE : 0;
      if (b.lostT > LOST_FOR && !L.drive && !L.pass && !L.noclip && lead.alive && !lead.downed) this.catchUp(p, lead);
    } else if (g.time - b.still < 0.3 || d < 14) b.lostT = 0;
  }

  // behind whoever it follows, on the same floor, out of their sight
  catchUp(p, lead) {
    const g = this.g;
    const L = lead.state;
    const s = p.state;
    for (let tries = 0; tries < 14; tries++) {
      const a = L.yaw + Math.PI + (g.rng() - 0.5) * 1.8; // (yaw's own forward is -sin, -cos)
      const r = 5 + g.rng() * 9;
      const x = L.x - Math.sin(a) * r;
      const z = L.z - Math.cos(a) * r;
      const y = groundAt(g.world, x, z, L.y + 0.6, 0.3);
      if (Math.abs(y - L.y) > 1.2 || !this.clear(L.x, L.y + 1, L.z, x, y + 1, z)) continue;
      if (!lead.under && g.nav.isBlocked(x, z)) continue;
      Object.assign(s, { x, y, z, vx: 0, vy: 0, vz: 0, yaw: L.yaw });
      p.bot.lostT = 0;
      p.bot.still = g.time;
      g.fillHistory(p);
      p.selfSync = true;
      return true;
    }
    return false;
  }

  // the unit way from p to (tx, ty, tz): straight when nothing is between, else by the dead's own map of the ground,
  // and from far off by a coarse one first (longWay)
  way(p, tx, tz, ty) {
    const g = this.g;
    const s = p.state;
    const b = p.bot;
    let dx = tx - s.x;
    let dz = tz - s.z;
    let d = Math.hypot(dx, dz);
    const known = d >= 0.4 ? g.match?.way?.(p) : null; // (Conquest: the ways to its flags are worked out already)
    if (known) return known;
    const floor = d >= 0.4 || Math.abs((ty ?? s.y) - s.y) > 1.5 ? g.floors?.way(p, tx, tz, ty, this) : undefined; // (a map with an upstairs)
    if (floor !== undefined) return floor;
    if (d < 0.4) return null;
    // (the cave: along its passages, and only as far as it can go dry. Past water it follows by catching up: catchUp)
    const cave = g.world.cave;
    if (cave) {
      const here = g.nav.partOf(s.x, s.z);
      if (d < 34 && here === g.nav.partOf(tx, tz)) return this.field(p, tx, tz);
      const r = cave.route(s.x, s.z, tx, tz);
      if (!r || g.nav.partOf(r.x, r.z) !== here) {
        // a drop between: by a rope that is rigged, if there is one that way
        const there = g.nav.partOf(tx, tz);
        const hop = here && there && here !== there ? g.roping.hop(here, there) : null;
        if (!hop) return null;
        const drop = cave.drops[hop.k];
        const at = hop.top ? drop.stand : drop.foot;
        b.ropeT = g.time;
        b.ropeUp = !hop.top;
        if (Math.hypot(at.x - s.x, at.z - s.z) < 2 && g.roping.board(p, hop.k, hop.top)) return null;
        return Math.hypot(at.x - s.x, at.z - s.z) > 34 && cave.route(s.x, s.z, at.x, at.z) ? this.way(p, at.x, at.z) : this.field(p, at.x, at.z);
      }
      return this.field(p, r.x, r.z);
    }
    const down = g.mineNav;
    const tu = !!down && (b.tu || down.under({ x: tx, y: ty ?? s.y, z: tz }));
    let far = !p.under && d > 62;
    let gx = tx;
    let gz = tz;
    if (tu && !p.under) {
      // (down there: by the mouth that is nearest to it)
      const m = down.between(tx, tz, s.x, s.z).portal;
      const q = m.p;
      const at = (s.x - q.x) * q.dx + (s.z - q.z) * q.dz;
      const md = Math.hypot(m.out.x - s.x, m.out.z - s.z);
      if (md < 45 || at > -4) far = false;
      else {
        gx = m.out.x;
        gz = m.out.z;
        far = md > 62;
        if (!far) return this.field(p, gx, gz);
      }
    }
    if (far && g.match?.routes) {
      // (a match: by the ways that are worked out already, to the flag nearest to where it is bound)
      const m = g.match, to = g.time < (b.nearT || 0) ? b.nearK : (b.nearT = g.time + 3, (b.nearK = m.flags.reduce((k, f, i) => (f.under || (k >= 0 && Math.hypot(f.x - gx, f.z - gz) >= Math.hypot(m.flags[k].x - gx, m.flags[k].z - gz)) ? k : i), -1)));
      const n = to >= 0 && m.routes.dist(to, s.x, s.z) > 30 ? m.routes.next(to, s.x, s.z, 9, false, (b.nearWp ||= {})) : null;
      const [ax, az] = n ? [n.x, n.z] : [s.x + ((gx - s.x) / d) * 40, s.z + ((gz - s.z) / d) * 40];
      if (!n) return this.field(p, ax, az);
      const l = Math.hypot(ax - s.x, az - s.z) || 1;
      _way.x = (ax - s.x) / l;
      _way.z = (az - s.z) / l;
      return _way;
    }
    if (far) {
      let R = b.route;
      if (!R || Math.hypot(R.x - gx, R.z - gz) > 12 || g.time - R.t > 40) {
        R = b.route = { x: gx, z: gz, t: g.time, pts: longWay(g, s.x, s.z, gx, gz) || [], i: 0 };
      }
      while (R.i < R.pts.length - 1 && Math.hypot(R.pts[R.i][0] - s.x, R.pts[R.i][1] - s.z) < 13) {
        R.i++;
        R.t = g.time;
      }
      const w = R.pts[R.i];
      if (w) return this.field(p, w[0], w[1]);
    }
    if (p.under || tu) {
      const w = g.zm.wayBetween(p, tx, tz, tu);
      if (w) return w;
    } else if (d > 12 || !g.nav.segClear(s.x, s.z, tx, tz)) return this.field(p, tx, tz);
    _way.x = dx / d;
    _way.z = dz / d;
    return _way;
  }
  // over the ground to a spot within a field's reach: whoever is there has one already (the dead's), else one of its own
  field(p, tx, tz) {
    const g = this.g;
    const s = p.state;
    const dx = tx - s.x;
    const dz = tz - s.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > 5 || !g.nav.segClear(s.x, s.z, tx, tz)) {
      const key = -1000 - p.id;
      // (a blocked spot - in a desk, in a wall - is come at from beside it)
      let gx = tx;
      let gz = tz;
      if (g.nav.isBlocked(tx, tz)) {
        let bd = Infinity;
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
          const q = Math.hypot(i, j) * 1.5 + Math.hypot(tx + i - s.x, tz + j - s.z) * 0.1;
          if (q < bd && !g.nav.isBlocked(tx + i, tz + j) && g.nav.segClear(tx + i, tz + j, tx + i * 0.6, tz + j * 0.6)) {
            bd = q;
            gx = tx + i;
            gz = tz + j;
          }
        }
      }
      // (made again only when the goal has moved a stride, or something was built)
      const F = p.bot.at || (p.bot.at = { x: 1e9, z: 1e9 });
      if (Math.hypot(F.x - gx, F.z - gz) > 1.4) {
        F.x = gx;
        F.z = gz;
      }
      // (a wall down makes every one of these again: a few a tick, and until its turn comes a bot goes by the one it has)
      if (this.fieldT !== g.tick) [this.fieldT, this.fieldN] = [g.tick, 0];
      const f = g.nav.fields.get(key), old = !f || f.ver !== g.nav.structVer || f.cx !== F.x || f.cz !== F.z;
      if (!g.match || !old || this.fieldN < 3) {
        if (old) this.fieldN++;
        g.nav.computeField(key, F.x, F.z);
      }
      if (g.nav.flowDir(key, s.x, s.z, _way, s.y)) return _way;
    }
    _way.x = dx / d;
    _way.z = dz / d;
    return _way;
  }
}
