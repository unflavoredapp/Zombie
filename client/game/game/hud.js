// Game: the HUD's state, gathered once a frame for ui/hud.js.
import { PSTATUS } from './players.js';
import { bindTag } from '../binds.js';
import { GUNS, PERKS, MEDIC, MULTI_S, isOpen, pvpInfo } from '../../../shared/pvp.js';
import { magOf, partsInHand } from '../../../shared/attach.js';
import { kit, setKit, onKit, challenges, allOpen } from '../../net/pvpkit.js';
import { submerged, swimming } from '../../../shared/swim.js';
import { PRONE, SLOT_PRIMARY, SLOT_THROW, SLOT_RADIO, WATER_LEVEL } from '../../../shared/constants.js';
import { ITEM, ITEM_DEFS, WEAPONS, STRUCT_DEFS, ZOMBIE_DEFS, CONSUMABLES } from '../../../shared/defs.js';
import { ACT, ENT, PFLAG } from '../../../shared/protocol.js';
import { trackedRecipe } from '../tracked.js';
import { SUPPLIES, SUPPLY_NEED } from '../act.js';
import { shotSpread, currentWeapon } from '../../../shared/playersim.js';
import { el } from '../../ui/dom.js';
import { AT } from '../../../shared/comeback.js';
import { TDM, MODES } from '../../../shared/deathmatch.js';
import { CLASSES, classOf } from '../../ui/classes.js';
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
    if (!cam.watch || !this.match) return;
    if (asked) {
      if (this.entities.ents.get(asked)?.samples) cam.watch(asked);
    } else if (!this.bombs.live) {
      const free = !this.self.alive && !this.deployUp && (this.gone || this.deadFor > 2) && !this.match.over && !cam.wait && !cam.replaying && this.deadFor > 1.1;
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
        el('b', '', this.eyesTag, this.name(id)).style.color = this.teamColor(id);
        el('em', '', this.eyesTag, asked ? 'click: next · type "spectate off" to play' : 'click: next');
      }
    }
  },

  // what is played and where, and what it takes to win: over the list of players, and on the Esc menu
  whatPlayed() {
    const M = this.match && MODES[this.match.mode];
    return M ? [`${M.name} · ${this.world?.arena?.name || ''}`, M.goal] : ['', ''];
  },
  // the nearest of our own who are up; with everybody for themselves, whoever did it, and then the rest
  watchable() {
    const ffa = this.isEnemy([...this.match.teams.keys()].find((id) => id !== this.myId) || 0) && ![...this.match.teams.keys()].some((id) => id !== this.myId && !this.isEnemy(id));
    const by = this.killedBy?.id, at = this.renderPos, out = [];
    for (const id of this.match.teams.keys()) {
      const e = id !== this.myId && (ffa || !this.isEnemy(id)) && this.entities.ents.get(id);
      if (e?.samples && !e.dead && !(e.q[5] & PFLAG.DEAD)) out.push([id === by ? -1 : Math.hypot(e.rx - at.x, e.rz - at.z), id]);
    }
    return out.sort((a, b) => a[0] - b[0]).map((o) => o[1]);
  },
  // a click: the next one's
  nextEyes(d = 1) {
    if (this.inventory.spectate) return void this.conn.chat('spectate next');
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
    this.deployNow(m);
    this.matchHud.onKit ||= (n) => this.matchKey(n);
    // (whatever is picked, here, the server hears of at once)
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
    this.matchHud.what ||= () => this.whatPlayed();
    this.matchHud.update(m, { hot: this.hotzone.hud(), tagged: this.tags.hud(), tape: this.killcam.tape || null, home: Math.ceil(this.homeT || 0), me: this.myId, alive: this.self.alive, left: this.global.timeLeft, dead: this.deadFor, replay: this.endReplay.show, talking: (id) => !!this.talkPeers?.includes(id), deploy: this.deployUp ? this.deployData(m) : null, again: m?.over ? this.endReplay.more : this.killcam.more, best, killer: this.self.alive ? null : this.killedBy, players: this.players, board: this.ui.rosterOpen, xp: this.pvpXp || 0, kit: this.kitNow, medic: this.medicBy(), cam: this.killcam.on && !this.killcam.live, eyes: !!this.killcam.live && !!m?.lives });
    this.bombs.update(dt);
    if (this.match && this.prediction?.state) (this.hud || {}).places = this.places(this.prediction.state);
    this.hotzone.update(dt);
    this.tags.update(dt);
    (this.bombHud ||= new BombHud(this.ui.hud.root)).update(this.bombs.hud());
    this.watchOn();
    document.body.classList.toggle('snd-hands', this.bombs.busy);
    document.body.classList.toggle('snd-watch', !!this.killcam.live);
    this.admins.draw();
  },

  // the deploy screen (ui/deploy.js): as we come into a match, and after each fall once the kill cam is done. In Search and Destroy whoever
  // falls watches the rest of the round instead
  deployNow(m) {
    const D = this.matchHud.deploy;
    D.on ||= {
      go: () => {
        this.gone = true;
        this.sendKit();
        this.conn.action(ACT.SPAWN_AT, AT.GO);
        this.ready = true;
        this.audio.playLocal('ui_click', { volume: 0.5 });
        this.input.requestLock(); // (on their click, or the browser says no)
      },
      xp: () => this.pvpXp || 0,
    };
    if (!m || !m.teams.has(this.myId) || this.state !== 'playing') this.ready = this.staged = false;
    else if (this.self.alive && !this.ready && !this.staged) {
      this.staged = true;
      this.stagedT = this.time;
      this.conn.action(ACT.SPAWN_AT, AT.HOLD);
    }
    const cam = this.killcam;
    // (alive and not yet gone in; the server lets nobody pick for ever)
    const first = this.self.alive && this.staged && !this.ready;
    if (first && this.time - this.stagedT > 39) this.ready = true;
    if (!this.self.alive && this.deadFor < 0.3) this.asked = this.gone = false;
    const fell = !!m && !m.bomb && !this.self.alive && (!cam.on || cam.live) && !cam.wait && this.deadFor > 0.7 && !this.gone;
    if (fell && !this.asked) (this.asked = true), this.conn.action(ACT.SPAWN_AT, AT.HOLD);
    const up = !!m && !m.over && this.state === 'playing' && m.teams.has(this.myId) && !this.ui.pauseOpen && !this.inventory.spectate && ((first && !this.ready) || fell);
    if (up === !!this.deployUp) return;
    this.deployUp = up;
    if (up) this.shutScreens('map', 'board', 'bestiary', 'roster', 'inventory');
    if (!this.ui.pauseOpen) this.pointerForPanel(up, true);
  },
  deployData(m) {
    const side = this.sideOf(this.myId), classes = CLASSES.map(() => 0);
    // (of ours; alone, of everybody)
    for (const [, t] of m.teams) if (m.ffa || t.team === side) classes[CLASSES.indexOf(classOf(GUNS[t.klass]?.gun, t.medic))]++;
    return { world: this.world, m, side, classes, back: this.self.alive ? 0 : Math.max(0, TDM.RESPAWN - this.deadFor), atk: this.bombs.on?.atk };
  },

  // what we go into the match with, or come back with (net/pvpkit.js): all of it is asked for, the server gives what the level opens
  sendKit() {
    const k = (this.kitNow = kit());
    this.kitSent = true;
    this.conn.action(ACT.CLASS, k.gun, k.side, k.camo, k.perk, k.card, k.round, k.pic, k.border, k.camo2, k.round2, k.parts, k.parts2, k.light, k.lcamo, k.extra & 255, (k.extra >> 8) & 255, k.extra >> 16, ...k.arms.flatMap((q) => (q ? [q.camo, q.round, q.parts] : [0, 0, 0])), k.melee);
  },
  // just come in: looking the way that place looks, onto the field and not at whatever we last looked at
  faceField() {
    const s = this.prediction.state;
    const A = this.world?.arena;
    if (!A) return;
    let best = null;
    let bd = 2.5;
    for (const at of A.spawns.flat()) {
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
  matchKey(n) {
    if (GUNS[n - 1] && isOpen(GUNS[n - 1], pvpInfo(this.pvpXp).level, challenges())) setKit({ gun: n - 1 });
    this.audio.playLocal('ui_click', { volume: 0.4 });
  },

  // the kill feed says who (Game events killfeed): a kill of ours goes up under the crosshair, and who had us is on the death card
  matchKill(killerId, victimId, gun, head) {
    if (victimId === this.myId) {
      this.streak = this.multi = 0;
      const was = this.entities.ents.get(killerId)?.q;
      this.killedBy = killerId && killerId !== this.myId ? { left: was ? Math.max(1, Math.round((was[7] / 255) * 100)) : 0, id: killerId, name: this.name(killerId), color: this.teamColor(killerId), gun, head, m: this.farFrom(killerId), ...this.match?.teams.get(killerId) } : null;
      this.owes = killerId !== this.myId ? killerId : 0; // (whom we have a bone to pick with)
      this.killcam.died(killerId, gun);
      return;
    }
    if (killerId !== this.myId) return;
    this.multi = this.time - (this.lastKill ?? -99) < MULTI_S ? (this.multi || 0) + 1 : 1;
    this.lastKill = this.time;
    this.streak = (this.streak || 0) + 1;
    const foe = this.match?.teams.get(victimId), m = this.farFrom(victimId), kind = WEAPONS[gun]?.melee ? 'blade' : WEAPONS[gun] ? 'gun' : 'blast';
    this.audio.playLocal('kill_ding', { rate: 0.87 + 0.13 * Math.min(7, this.multi) }); // (higher with each)
    this.matchHud?.kill(this.name(victimId), this.teamColor(victimId), { gun, head, multi: this.multi, streak: this.streak, kind, m, foe, medals: this.medalsOf(victimId, { head, m, kind }) });
    this.firstDown = true;
    if (this.owes === victimId) this.owes = 0;
  },
  // what there is to be said of a kill of ours besides who and with what (ui/killpop.js)
  medalsOf(id, { head, m, kind }) {
    const out = [], s = this.prediction?.state, up = this.match?.lives ? this.bombs.hud()?.up : null;
    const all = [...this.players.values()].reduce((n, p) => n + (p.kills || 0), 0);
    if (!all) this.firstDown = false; // (a match that has just begun)
    if (!this.firstDown && this.match && all <= 1) out.push('First blood');
    if (this.owes === id) out.push('Revenge');
    if (kind === 'gun' && m >= 40) out.push('Long shot');
    else if (kind === 'gun' && m <= 3) out.push('Point blank');
    if (this.self.hp > 0 && this.self.hp <= 25) out.push('Close call');
    if (s && !s.onGround) out.push('In the air');
    else if (s?.slideT > 0) out.push('Sliding');
    if (this.hotzone.inside) out.push('Hot zone');
    if (up && up[0][0] === 1 && up[0][1] > 1) out.push('Last one standing');
    return out;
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
    h.duty = !!this.match;
    h.medic = !!this.medic;
    h.crouch = !!this.prediction.state.crouch;
    h.prone = this.prediction.state.crouch === PRONE;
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
