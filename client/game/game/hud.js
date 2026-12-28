// Game: the HUD's state, gathered once a frame for ui/hud.js.
import { AT, CQ, LETTERS, NOBODY } from '../../../shared/conquest.js';
import { PSTATUS } from './players.js';
import { bindTag } from '../binds.js';
import { GUNS, SIDEARMS, CAMOS, PERKS, ROUNDS, MEDIC, MULTI_S, allowed, isOpen, pvpInfo } from '../../../shared/pvp.js';
import { magOf, partsInHand } from '../../../shared/attach.js';
import { kit, setKit, onKit, challenges, allOpen } from '../../net/pvpkit.js';
import { submerged, swimming } from '../../../shared/swim.js';
import { SLOT_PRIMARY, SLOT_THROW, SLOT_RADIO, WATER_LEVEL } from '../../../shared/constants.js';
import { ITEM, ITEM_DEFS, WEAPONS, STRUCT_DEFS, ZOMBIE_DEFS, CONSUMABLES } from '../../../shared/defs.js';
import { ACT, ENT, PFLAG } from '../../../shared/protocol.js';
import { trackedRecipe } from '../tracked.js';
import { SUPPLIES, SUPPLY_NEED } from '../act.js';
import { shotSpread, currentWeapon } from '../../../shared/playersim.js';
import { el } from '../../ui/dom.js';
import { MatchHud } from '../../ui/match.js';
import { BombHud } from '../../ui/bombhud.js';
import { crosshairGap } from '../aimview.js';
import { perkMods } from '../../../shared/progress.js';
import { ROLE, GUARD, DRAG } from '../../../shared/roles.js';
import { HEAL_ITEMS } from './inventory.js';
import { updateMeters } from '../hudmeters.js';

const HOME_S = 9; // s of the final board before the main menu comes back

export const methods = {
  // A match is played out: once the replays are through and the board has been up a while, back to the main menu
  homeward(m, dt) {
    if (!m?.over) {
      // (the next one has begun with them still here)
      if (this.wasOver && m) this.goHome();
      this.wasOver = false;
      this.homeT = 0;
      this.boardT = 0;
      return;
    }
    this.wasOver = true;
    if (this.endReplay.on) return void (this.homeT = 0);
    // (the replays take a moment to come: server/deathmatch.js HOLD)
    this.boardT = (this.boardT || 0) + dt;
    if (!this.endReplay.last && this.boardT < 4) return;
    this.homeT = (this.homeT || HOME_S) - dt;
    if (this.homeT <= 0) this.goHome();
  },
  // Whose eyes we look out of while we are not on our feet (Search and Destroy has its own: bomb.js), or, an admin, whom we have asked to see
  watchOn() {
    const cam = this.killcam, asked = this.match && this.inventory.spectate;
    if (!cam.watch || !this.match || this.match.command || this.match.patrol) return;
    if (asked) {
      if (this.entities.ents.get(asked)?.samples) cam.watch(asked);
    } else if (!this.bombs.live) {
      const free = !this.self.alive && !this.match.over && !cam.wait && !cam.replaying && this.deadFor > 1.1;
      if (!free) {
        if (cam.live) cam.watch(0);
        this.eyesOf = 0;
      } else {
        const l = this.watchable();
        if (!l.includes(this.eyesOf)) this.eyesOf = l[0] || 0;
        cam.watch(this.eyesOf);
      }
    }
    // (whose they are; Search and Destroy says it itself)
    const id = this.bombs.live && !asked ? 0 : cam.live || 0;
    this.eyesTag ||= el('div', 'snd-eyes low', this.ui.hud.root);
    if (id !== this.eyesTagOf) {
      this.eyesTagOf = id;
      this.eyesTag.hidden = !id;
      this.eyesTag.textContent = '';
      if (id) {
        el('span', '', this.eyesTag, 'Watching');
        el('b', '', this.eyesTag, this.name(id).replace(/ \[BOT\]$/, '')).style.color = this.teamColor(id);
        el('em', '', this.eyesTag, 'click: next');
      }
    }
  },
  // the nearest of our own who are up; with everybody for themselves, whoever did it, and then the rest
  watchable() {
    const ffa = !this.match.conquest && this.isEnemy([...this.match.teams.keys()].find((id) => id !== this.myId) || 0) && ![...this.match.teams.keys()].some((id) => id !== this.myId && !this.isEnemy(id));
    const by = this.killedBy?.id, at = this.renderPos, out = [];
    for (const id of this.match.teams.keys()) {
      const e = id !== this.myId && (ffa || !this.isEnemy(id)) && this.entities.ents.get(id);
      if (e?.samples && !e.dead && !(e.q[5] & PFLAG.DEAD)) out.push([id === by ? -1 : Math.hypot(e.rx - at.x, e.rz - at.z), id]);
    }
    return out.sort((a, b) => a[0] - b[0]).map((o) => o[1]);
  },
  // a click: the next one's
  nextEyes(d = 1) {
    if (this.inventory.spectate) return void this.conn.chat('/spectate next');
    if (this.bombs.live) return void this.killcam.watch(this.bombs.nextEyes(d));
    const l = this.watchable().sort((a, b) => a - b), i = l.indexOf(this.eyesOf);
    if (l.length) this.killcam.watch((this.eyesOf = l[(i + d + l.length) % l.length]));
  },
  goHome() {
    this.homeT = 0;
    this.wasOver = false;
    this.onMatchDone?.();
  },
  // the deathmatch's score, clock and class cards (ui/match.js)
  updateMatch(dt) {
    const m = this.match;
    if (!m && !this.matchHud) return;
    this.matchHud ||= new MatchHud(this.ui.hud.root);
    this.watchFallen(m);
    if ((!m || m.over) && this.loadout?.visible) this.toggleLoadout(false);
    this.deployNow(m);
    // (whatever is picked, here or in the loadout, the server hears of at once)
    this.kitWatch ||= onKit(() => this.match?.teams.has(this.myId) && this.sendKit());
    if (m && !this.kitSent && m.teams.has(this.myId)) {
      if (this.admin && allOpen()) this.conn.chat('/unlock on');
      this.sendKit();
    }
    if (m && this.self.alive && !this.faced) this.faceField();
    else if (!this.self.alive) this.faced = false;
    this.deadFor = this.self.alive ? 0 : (this.deadFor || 0) + dt;
    let best = null;
    if (m?.over) for (const [id, p] of this.players) if (!best || p.kills > best.kills) best = { name: p.name, kills: p.kills, mine: id === this.myId };
    this.homeward(m, dt);
    this.matchHud.update(m, { tape: this.killcam.tape || null, home: Math.ceil(this.homeT || 0), me: this.myId, alive: this.self.alive, left: this.global.timeLeft, dead: this.deadFor, replay: this.endReplay.show, talking: (id) => !!this.talkPeers?.includes(id), deploy: this.deployUp ? this.deployData() : null, again: m?.over ? this.endReplay.more : this.killcam.more, best, killer: this.self.alive ? null : this.killedBy, players: this.players, board: this.ui.rosterOpen, xp: this.pvpXp || 0, kit: this.kitNow, front: this.world?.front ? this.conn.front : null, area: this.world?.front?.area, spots: this.world?.front?.flags, here: this.renderPos, spawnAt: this.spawnAt ?? AT.AUTO, mate: this.spawnMate ? this.name(this.spawnMate) : '', medic: this.medicBy(), cam: this.killcam.on && !this.killcam.live, eyes: (!!this.killcam.live && !!m?.bomb) || !!m?.command || !!m?.patrol });
    this.cmd.draw(dt);
    this.patrol.draw(dt);
    this.bombs.update(dt);
    (this.bombHud ||= new BombHud(this.ui.hud.root)).update(this.bombs.hud());
    this.watchOn();
    document.body.classList.toggle('snd-hands', this.bombs.busy);
    document.body.classList.toggle('snd-watch', !!this.killcam.live);
    this.admins.draw();
    this.flags?.update(dt, this.time, this.conn.front, this.camera.position);
    this.lifts?.update(dt, this.camera.position);
    this.warHud?.update(dt);
    this.valley?.update(this.time);
  },

  // the deploy screen of Conquest (ui/deploy.js): once the kill cam is done with us, and as we come in, before we have set foot anywhere
  deployNow(m) {
    const H = this.matchHud;
    H.onKit ||= (n) => this.matchKey(n);
    H.onLoadout ||= () => this.toggleLoadout(true);
    H.onDeploy ||= (at, id = 0) => {
      this.spawnAt = at;
      this.conn.action(ACT.SPAWN_AT, at, id);
      this.audio.playLocal('ui_click', { volume: 0.5 });
      this.fresh = false;
      this.input.requestLock(); // (on their click, or the browser says no; the screen gives it back if it is still up)
    };
    if (!m || m.over || !m.conquest || m.command || !m.teams.has(this.myId)) {
      this.fresh = m?.conquest && !m.command ? true : undefined; // (a match about to begin: they pick where)
      this.staged = false;
    } else if (this.fresh !== false && !this.staged && this.self.alive) {
      this.staged = this.fresh = true;
      this.conn.action(ACT.SPAWN_AT, AT.HOLD);
    }
    const cam = this.killcam;
    const up = !!m?.conquest && !m.command && !m.over && this.state === 'playing' && (this.self.alive ? !!this.fresh : !cam.on && !cam.wait && this.deadFor > 0.9);
    if (up === !!this.deployUp) return;
    this.deployUp = up;
    if (up) this.shutScreens('map', 'board', 'bestiary', 'roster', 'inventory');
    this.pointerForPanel(up, true);
  },
  deployData() {
    const side = this.sideOf(this.myId);
    const mates = [];
    for (const e of this.entities.ents.values()) {
      const t = this.match.teams.get(e.id);
      if (!t || e.id === this.myId || t.team !== side || e.q[5] & PFLAG.DEAD) continue;
      mates.push({ id: e.id, name: this.name(e.id), x: e.rx, y: e.ry, z: e.rz, hot: t.hot });
    }
    return { world: this.world, side, front: this.conn.front, mates, back: Math.max(0, Math.ceil((this.self.alive ? 0 : CQ.RESPAWN) - this.deadFor)), again: this.killcam.more };
  },

  // what we go into the match with, or come back with (net/pvpkit.js): all of it is asked for, the server gives what the level opens
  sendKit() {
    const k = (this.kitNow = kit());
    this.kitSent = true;
    this.conn.action(ACT.CLASS, k.gun, k.side, k.camo, k.perk, k.card, k.round, k.pic, k.border, k.camo2, k.round2, k.parts, k.parts2, k.light, k.lcamo);
  },
  // just come in: looking the way that place looks, onto the field and not at whatever we last looked at
  faceField() {
    const s = this.prediction.state;
    const A = this.world?.arena;
    if (!A) return;
    let best = null;
    let bd = 2.5;
    for (const at of [...A.spawns.flat(), ...(this.world.front?.flags.flatMap((f) => f.spawns) || [])]) {
      const d = Math.hypot(at.x - s.x, at.z - s.z);
      if (d < bd) [bd, best] = [d, at];
    }
    if (!best) return void (this.faceT = (this.faceT || 0) + 1) > 90 && (this.faced = true, this.faceT = 0);
    this.faced = true;
    this.faceT = 0;
    this.input.yaw = best.yaw;
    this.input.pitch = 0;
  },
  farFrom(id) {
    const e = this.entities.ents.get(id);
    return e ? Math.round(Math.hypot(e.rx - this.renderPos.x, e.ry - this.renderPos.y, e.rz - this.renderPos.z)) : 0;
  },
  // how far off the nearest medic of ours is while we lie there and can still be brought back, or -1
  medicBy() {
    if (this.self.alive || !this.match || this.match.ffa || (this.deadFor || 0) > MEDIC.WINDOW) return -1;
    let best = 30;
    for (const [id, t] of this.match.teams) {
      const e = t.medic && id !== this.myId && t.team === this.sideOf(this.myId) && this.players.get(id)?.status === PSTATUS.ALIVE && this.entities.ents.get(id);
      if (e && Math.abs(e.ry - this.renderPos.y) < 2.5) best = Math.min(best, Math.hypot(e.rx - this.renderPos.x, e.rz - this.renderPos.z));
    }
    return best < 30 ? Math.round(best) : -1;
  },
  // who has fallen of ours and since when: how long a medic has (server/medic.js)
  watchFallen(m) {
    const was = this.fallen || new Map();
    this.fallen = new Map();
    if (!m || m.ffa || m.over) return;
    const mine = this.sideOf(this.myId);
    for (const [id, p] of this.players) if (p.status === PSTATUS.DEAD && this.sideOf(id) === mine) this.fallen.set(id, was.get(id) ?? this.time);
    this.medic = !!PERKS[this.kitNow?.perk]?.medic;
    if (this.shocking && (this.time > this.shocking.t + MEDIC.CHARGE + 0.15 || !this.self.alive)) this.shocking = null;
  },
  // the paddles: the one of ours who lies nearest within reach. Sets lookTarget and the prompt, and returns true
  lookAtFallen() {
    if (!this.medic || !this.fallen?.size) return false;
    let best = null, bd = MEDIC.REACH - 0.2;
    for (const [id, t] of this.fallen) {
      const e = id !== this.myId && this.time - t < MEDIC.WINDOW - 0.3 && this.entities.ents.get(id);
      const d = e ? Math.hypot(e.rx - this.renderPos.x, e.rz - this.renderPos.z) : 99;
      if (d < bd && Math.abs(e.ry - this.renderPos.y) < 1.5) [bd, best] = [d, e];
    }
    if (!best) return false;
    this.lookTarget = { shock: best.id };
    const left = this.shocking ? Math.max(0, 1 - (this.time - this.shocking.t) / MEDIC.CHARGE) : 1;
    this.prompt = this.shocking ? `Charging ${'▮'.repeat(Math.round((1 - left) * 8)).padEnd(8, '▯')} stay close` : `${bindTag('interact')} Shock ${this.name(best.id)} back up`;
    return true;
  },
  // [0] in Conquest: the next place to come back to - the best one, the base, each flag that is ours, then beside one of ours who is up
  // (the nearest few to where we fell)
  nextSpawn() {
    const mine = this.sideOf(this.myId);
    const far = (id) => {
      const e = this.entities.ents.get(id);
      return e ? Math.hypot(e.rx - this.renderPos.x, e.rz - this.renderPos.z) : 9999;
    };
    const bot = (id) => (/ \[BOT\]$/.test(this.players.get(id)?.name || '') ? 1 : 0);
    const mates = [...this.players].filter(([id, p]) => id !== this.myId && p.status === PSTATUS.ALIVE && this.sideOf(id) === mine).map(([id]) => id).sort((a, b) => bot(a) - bot(b) || far(a) - far(b)).slice(0, 5);
    const open = [[AT.AUTO], [AT.BASE], ...(this.conn.front || []).flatMap((f, k) => (f.owner === mine ? [[k]] : [])), ...mates.map((id) => [AT.MATE, id])];
    const now = open.findIndex(([k, id]) => k === (this.spawnAt ?? AT.AUTO) && (k !== AT.MATE || id === this.spawnMate));
    [this.spawnAt, this.spawnMate] = open[(now + 1) % open.length];
    this.conn.action(ACT.SPAWN_AT, this.spawnAt, this.spawnMate);
    this.audio.playLocal('ui_click', { volume: 0.4 });
  },
  // a flag has changed hands (Connection.front)
  onFront(now, was) {
    const mine = this.sideOf(this.myId);
    if (!was || mine === undefined || now.length !== was.length || this.match?.over) return;
    now.forEach((f, k) => {
      if (f.owner === was[k].owner) return;
      const name = `${LETTERS[k]} · ${this.world.front.flags[k].name}`;
      if (f.owner === mine) this.ui.notify(`${name} is ours`, 'toast', 3);
      else if (f.owner !== NOBODY) this.ui.notify(`${name} is theirs`, 'toast', 3);
      else if (was[k].owner === mine) this.ui.notify(`We are losing ${name}`, 'toast', 3);
      if (f.owner !== NOBODY) this.audio.playLocal(f.owner === mine ? 'kill_ding' : 'notify', { volume: 0.6 });
    });
  },
  matchKey(n) {
    if (GUNS[n - 1]?.level <= pvpInfo(this.pvpXp).level) setKit({ gun: n - 1 });
    this.audio.playLocal('ui_click', { volume: 0.4 });
  },

  // the kill feed says who (Game events killfeed): a kill of ours goes up under the crosshair, and who had us is on the death card
  matchKill(killerId, victimId, gun, head) {
    if (victimId === this.myId) {
      this.streak = this.multi = 0;
      this.killedBy = killerId && killerId !== this.myId ? { id: killerId, name: this.name(killerId), color: this.teamColor(killerId), gun, head, m: this.farFrom(killerId), ...this.match?.teams.get(killerId) } : null;
      this.killcam.died(killerId);
      return;
    }
    if (killerId !== this.myId) return;
    this.multi = this.time - (this.lastKill ?? -99) < MULTI_S ? (this.multi || 0) + 1 : 1;
    this.lastKill = this.time;
    this.streak = (this.streak || 0) + 1;
    if (this.multi > 1) this.audio.playLocal('kill_ding', { rate: 1 + 0.13 * Math.min(6, this.multi) }); // (higher with each)
    this.matchHud?.kill(this.name(victimId), this.teamColor(victimId), { head, multi: this.multi, streak: this.streak, kind: WEAPONS[gun]?.melee ? 'blade' : WEAPONS[gun] ? 'gun' : 'blast' });
  },

  updateHud(dt, s, aiming, wdef) {
    const self = this.self;
    const g = this.global;
    const rp = this.renderPos;
    const h = this.hud || (this.hud = { crosshair: { spread: 10, visible: true }, weapons: [0, 0, 0, 0, 0, 0] });
    h.hp = self.hp;
    h.maxHp = self.maxHp;
    h.armor = self.armor;
    h.armorMax = self.armorMax;
    h.stamina = s.stamina;
    h.exhausted = !!s.exhausted;
    if (this.world.cave) s.tank = this.inventory.slots.some((it) => it && it.item === ITEM.AIR_TANK) ? 1 : 0; // (as the server has it: survivors.js)
    h.o2 = this.world.cave && (swimming(this.world, s) || s.y < WATER_LEVEL) ? s.stamina : -1; // (its gauge: only in the water)
    h.air = submerged(this.world, s) ? (s.tank ? 2 : 1) : 0; // (under the cave's water the bar is breath: 2 with an air tank)
    h.veh = this.vehicles.hud; // (in a vehicle: its speed, its tank, how sound it is)
    h.flashlight = self.battery;
    h.flashlightOn = this.localFlash;
    h.gunLight = !!this.gunLight;
    h.zombie = !!s.zombie;
    h.ability = s.zombie ? Math.max(0, Math.min(1, 1 - s.leapCd / 4.5)) : 1;
    h.slot = s.slot;
    for (let i = 0; i < 5; i++) h.weapons[i] = s.weapons[i];
    h.weapons[SLOT_RADIO] = s.zombie ? 0 : ITEM.WALKIE; // (everyone's)
    h.radioKeyed = this.radio.keyed;
    h.throwItem = s.weapons[SLOT_THROW];
    h.throwCount = s.throwCount;
    // the mash meter: pinned by a leaper or a crawler, or a fire to beat out (hudmeters.js)
    updateMeters(this, s, h);
    const w = currentWeapon(s);
    const def = WEAPONS[w];
    if (def && !def.melee) {
      h.mag = s.mags[s.slot === SLOT_PRIMARY ? 0 : 1];
      h.magFull = WEAPONS[s.weapons[s.slot]] ? magOf(WEAPONS[s.weapons[s.slot]], partsInHand(s)) : 0; // (with what is on it: attach.js)
      h.reserve = s.ammo[def.ammo];
      h.reloading = s.reloadT > 0 ? 1 - s.reloadT / (def.reload * perkMods(s.perks).reload) : -1;
    } else if (s.slot === SLOT_THROW) {
      h.mag = s.throwCount;
      h.reserve = null;
      h.reloading = -1;
    } else {
      h.mag = null;
      h.reserve = null;
      h.reloading = -1;
    }
    this.gun.hud(h); // (manning the mounted gun: its belt)
    h.cat = !!s.pet; // (the stray cat in their arms: no weapon, no rounds)
    if (h.cat) {
      h.mag = h.reserve = null;
      h.reloading = -1;
    }
    h.phase = g.phase;
    h.day = g.day;
    h.timeLeft = g.timeLeft;
    h.night = this.env.night;
    h.hordeLeft = g.hordeLeft;
    h.wave = g.wave;
    h.waves = g.waves;
    h.finale = g.finale;
    h.escapeT = g.escapeT;
    h.escapeReady = g.escapeReady;
    h.escapeStalled = g.escapeStalled;
    h.standWarm = g.standWarm; // (the plane's stand: the truck is done, the engines are warming)
    h.runwayBlocked = g.runwayBlocked;
    h.escapeLeaving = g.escapeLeaving;
    h.tonight = this.tonight(g);
    const boss = g.bossId ? this.entities.ents.get(g.bossId) : null;
    h.boss = boss ? { name: ZOMBIE_DEFS[boss.ztype].name, hp: boss.q[5] / 255 } : null;
    this.updateMatch(dt);
    h.prompt = h.shove >= 0 || (this.match && !this.lookTarget?.vehicle && !this.lookTarget?.shock) ? null : this.prompt; // (pinned: nothing in reach can be used, and the meter is there)
    // dynamic crosshair
    // the ticks stand on the edge of the cone the next round is drawn from (shotSpread, as the server draws it), at
    // this field of view: what is inside them can be struck, what is outside cannot
    let spread = 10;
    if (def && !def.melee) spread = crosshairGap(shotSpread(s, def, false), this.camera.fov, window.innerHeight);
    h.crosshair.spread = spread;
    h.crosshair.visible = !aiming && !s.rope && !(def && !def.melee && this.vm.adsT > 0.3) && self.alive && !this.ui.inventoryOpen && !this.ui.mapOpen;
    // progress ring: a held key's (holdring.js: from its press, red for a moment when it is broken off), or an item in use
    const ring = this.holdRing.hud(this.ringOut);
    h.useCancel = ring.cancelled ? ring.cancelFor : 0;
    if (ring.progress >= 0) {
      h.useProgress = ring.progress;
      h.useLabel = ring.label;
    } else {
      // (put away by a click, it is gone at once: the server's word on it is a round trip off)
      h.useProgress = self.useItem && this.prediction.state.using ? self.useProgress : -1;
      const c = CONSUMABLES[self.useItem];
      h.useLabel = self.useItem ? `${c?.food ? 'Eating' : c?.drink ? 'Drinking' : 'Using'} ${ITEM_DEFS[self.useItem]?.name || ''}` : '';
      // ([E] held meanwhile: the hold is next, the moment the hands are free)
      if (self.useItem && this.holdWait?.kind) h.useLabel += ` · then ${this.holdInfo(this.holdWait.kind, this.holdWait.id).label.replace('…', '')}`;
    }
    // context panel
    const counts = this.invCounts();
    h.heals = HEAL_ITEMS.reduce((n, it) => n + (counts[it] || 0), 0);
    h.drinks = counts[ITEM.ENERGY_DRINK] || 0; // what the drink key has left
    // the recipe tracked on the HUD (game/tracked.js), against what we carry and the stations in reach
    const tracked = !s.zombie && self.alive ? trackedRecipe() : null;
    if (tracked && (!this.trackNear || this.frame % 20 === 5)) this.trackNear = this.craftContext();
    h.tracked = tracked ? { r: tracked, counts, near: this.trackNear, unlocked: g.unlocked | 0 } : null;
    if (this.lookTarget && this.lookTarget.kind === ENT.STRUCTURE) h.context = !s.zombie && currentWeapon(s) === ITEM.HAMMER ? { type: 'structure', name: STRUCT_DEFS[this.lookTarget.stype].name, hp: this.lookTarget.q[3] / 255 } : null;
    else h.context = this.fair.hud();
    h.ping = Math.round(this.conn.rtt);
    h.stalled = performance.now() - (this.snapAt || 0) > 1000; // nothing from the server for a second
    h.fps = this.fps || 0;
    h.players = { alive: g.humansAlive, total: g.playersTotal };
    if (!h.team || this.frame % 10 === 3) h.team = this.hudTeam(rp); // (the team over the vitals, a few times a second)
    // objective tracker
    const carried = {};
    let anyCarried = false;
    SUPPLIES.forEach((it, i) => {
      if (counts[it] && g.supplies[i] < SUPPLY_NEED[i]) {
        carried[it] = counts[it];
        anyCarried = true;
      }
    });
    const loose = {};
    for (const p of this.looseParts()) loose[p.item] = (loose[p.item] || 0) + 1;
    h.objective = { supplies: g.supplies, hints: g.hints, found: g.found, carried, loose, anyCarried, phase: g.phase, timeLeft: Math.ceil(g.timeLeft), finale: g.finale, escapeT: Math.ceil(g.escapeT), escapeReady: g.escapeReady, escapeStalled: g.escapeStalled, escapeLeaving: g.escapeLeaving, standWarm: g.standWarm, runwayBlocked: g.runwayBlocked, suppliesDone: g.suppliesDone, wave: g.wave, waves: g.waves };
    // downed overlay
    h.downed = self.alive && s.downed ? { bleed: self.bleed || 0, reviving: !!self.beingRevived, mate: this.closestMate(rp), medic: this.closestMate(rp, ROLE.MEDIC), guard: this.roleNear(rp, ROLE.GUARDIAN, GUARD.range), dragged: s.pulled ? this.roleNear(rp, ROLE.RUNNER, DRAG.slip) : null } : null;
    // compass + world markers
    h.yaw = this.input.yaw;
    this.buildMarkers(h, rp);
    // the minimap: only while it is on screen (the leaderboard, and Friends docked over it, are a side sheet in a
    // game, with the minimap still in view beside them)
    h.minimap = !h.zombie && !this.ui.inventoryOpen && !this.ui.mapOpen && !(this.ui.boardOpen && this.ui.board.lobbyMode) && !this.ui.bestiaryOpen && !this.ui.cardsOpen ? this.mapData(counts) : null;
    h.cards = this.cards.hud(); // (Dead Hand under way with its screen shut, or a teammate's ask)
    this.ui.updateHud(h);
    this.pushInventoryToUI(false);
    if (this.ui.inventoryOpen && this.frame % 20 === 0) this.ui.setCraftContext(this.craftContext());
    if (this.ui.rosterOpen && this.frame % 20 === 10) this.pushRoster(); // health moves between player lists
  },
};
