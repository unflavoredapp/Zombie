// Game: the keys and buttons - what a key going down or up does in play (binds.js says which action it is).
import { zoomMap } from '../../ui/matchmap.js';
import { BTN, SLOT_THROW, SLOT_BUILD, SLOT_PRIMARY, SLOT_PISTOL, SLOT_MELEE } from '../../../shared/constants.js';
import { ITEM, ITEM_DEFS, THROW_ITEMS, CONSUMABLES } from '../../../shared/defs.js';
import { SLOTS, EXTRAS, extraIn } from '../../../shared/pvp.js';
import { ACT, ENT, HOLD } from '../../../shared/protocol.js';
import { LOCK, BUY } from '../../../shared/lockdown.js';
import { SPAWN_KEY } from '../../ui/spawnmenu.js';
import { actionsOf, bindTag, bindLabel } from '../binds.js';
import { DROP_HOLD, TAP_HINT } from '../drophold.js';
import { gunOf } from '../doubles.js';
import { BUILD_ROT_STEP, BUILD_ROT_FINE, BUILD_ROT_WHEEL } from './build.js';

export const methods = {
  setupInputHandlers() {
    const inp = this.input;
    inp.handlers.isTyping = () => this.ui.isTyping();
    inp.handlers.onLockChange = (locked) => {
      if (this.state !== 'playing') {
        if (locked && !this.joinHold) inp.exitLock(); // (asked for on the click on Join, landing after the join failed)
        return;
      }
      if (!locked && (this.overlay === 'gameover' || this.overlay === 'victory')) {
        inp.enabled = false; // (the run's end screen let the pointer go, for its poll: no pause menu over it)
      } else if (!locked && !this.ui.isTyping() && !this.screenUp()) {
        // (the browser kept the Esc for itself: back from the menu, the hammer is out with no piece up)
        this.dropBuildPick();
        this.ui.showPause(true);
        inp.enabled = false;
      } else if (locked) {
        this.ui.showPause(false);
        // A lock lands a moment after it is asked for, and a screen can open in that moment (I straight after the click
        // that takes the mouse back, the pause menu's way back with the map up, a chat line sent from the inventory). Held
        // over it the pointer can't click the screen and the input is off: the trigger is dead and, with Esc the page's
        // under fullscreen's keyboard lock, only leaving fullscreen got out. The screen keeps the pointer.
        inp.enabled = !this.screenUp();
        if (!inp.enabled) inp.exitLock();
      }
    };
    inp.handlers.onKey = (code, acts) => this.onKey(code, acts);
    // acts: what the key went down as (rebound since or not: what was started by it is what stops)
    inp.handlers.onKeyUp = (code, acts, cancelled) => {
      for (const a of acts) {
        if (a === 'talk' && this.settings.pushToTalk !== false) {
          this.pttHeld = false;
          if (!this.radio.keyed) this.voice.setTransmit(false); // (still keying the walkie-talkie: still talking)
        } else if (a === 'interact') {
          this.bombs.release();
          this.endHold();
          this.power.release();
          this.vehicles.release();
          this.gun.keyUp();
        } else if (a === 'players' && !this.ui.rosterPinned) this.showRoster(false);
        else if (a === 'drop' && this.dropHold.release(cancelled) === 'tap') this.cancelHoldRing(`Hold ${bindLabel('drop')} to drop`, TAP_HINT); // (let go too soon: the ring says to hold it)
      }
    };
    inp.handlers.onBlur = () => this.ui.rosterPinned || this.showRoster(false);
  },

  // A key (or mouse button) went down: code, and the actions it is bound to (binds.js). Most keys are one action; a key
  // of the hands and a key of building can be the same one, and then which it is depends on the hammer being out.
  onKey(code, acts = actionsOf(code)) {
    if (this.state !== 'playing') return;
    const s = this.prediction.state;
    const ui = this.ui;
    const has = (a) => acts.includes(a);
    if (code === 'Escape') {
      if (ui.pledgeOpen) this.togglePledge(false);
      else if (ui.rosterPinned) this.pinRoster(false);
      else if (ui.mapOpen) this.toggleMap(false);
      else if (ui.boardOpen) this.toggleBoard(false);
      else if (ui.bestiaryOpen) this.toggleBestiary(false);
      else if (this.perksUp) this.togglePerks(false);
      else if (this.achUp) this.toggleAchievements(false);
      else if (ui.cardsOpen) {
        if (!ui.cards.back()) this.toggleCards(false); // (a view inside it first: a card picked, the chooser, a deck)
      } else if (ui.spawnOpen) this.toggleSpawn(false);
      else if (ui.pauseOpen) {
        if (ui.fieldNotes.visible) ui.fieldNotes.hide(); // (its own keys missed it: the focus was elsewhere, or a panel was up)
        else this.resumeFromPause();
      }
      // (the deploy screen has no way out of its own: the menu does)
      else if (this.deployUp) ui.showPause(true);
      // (Esc only gets here with the mouse still taken under fullscreen's keyboard lock, keyguard.js: it shuts the ring,
      // then puts the piece down, and only then lets go of the mouse for the menu - whatever the input is doing: the
      // browser no longer lets go of the mouse on Esc itself, so this is the only way out short of leaving fullscreen)
      else if (this.input.locked) {
        if (this.buildMenu) this.closeBuildMenu(true);
        else if (!this.dropBuildPick(true)) this.input.exitLock();
      }
      return;
    }
    // (an admin's: it takes over the key from any bind on it)
    if (code === SPAWN_KEY && this.admin) {
      if (!ui.inventoryOpen && !ui.isTyping()) this.toggleSpawn(!ui.spawnOpen);
      return;
    }
    if (this.homeT > 0 && (code === 'Enter' || code === 'NumpadEnter') && !ui.isTyping()) return void this.goHome();
    // the deathmatch: the class to come back as, picked while dead
    if (this.killcam.live && !ui.isTyping() && (has('fire') || has('aim') || code === 'Space')) return void this.nextEyes(has('aim') ? -1 : 1);
    if (this.killcam.replaying !== false && this.killcam.on && code === 'Space') return void this.killcam.stop();
    if (this.match && code === 'KeyR' && !ui.isTyping()) {
      const cam = this.match.over ? this.endReplay : this.killcam;
      if (cam.more) return void cam.replay();
    }
    if (this.match && !this.self.alive && /^Digit[1-9]$/.test(code)) return void this.matchKey(+code[5]);
    if (this.match && !ui.isTyping() && /^(Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(code)) return void zoomMap(/Equal|Add/.test(code));
    if (this.match && has('map') && !ui.isTyping()) return void document.body.classList.toggle('big-map');
    if (has('pledge') && !ui.isTyping()) {
      if (ui.pledgeOpen) this.togglePledge(false);
      else if (ui.pledge.view.open && !ui.pauseOpen) this.togglePledge(true);
      return;
    }
    if (has('players')) {
      if (ui.cardsOpen || this.perksUp || this.achUp) return; // (Tab is no key of the card table or the perks: the list would only sit under it)
      if (ui.boardOpen) this.sheetGo('players');
      else if (ui.rosterPinned) this.pinRoster(false);
      else this.showRoster(true);
      return;
    }
    // a click with the player list held up keeps it there, with the pointer free to pick someone out of it
    if (ui.rosterOpen && !ui.rosterPinned && !this.match && this.input.locked && (has('fire') || has('aim'))) {
      this.pinRoster(true);
      return;
    }
    // (whatever else takes the screen or the keys lets go of a pinned list first)
    if (ui.rosterPinned && ['inventory', 'map', 'board', 'bestiary', 'cards', 'perks', 'achievements', 'chat'].some(has)) this.pinRoster(false, false);
    // The kit screens, [I] [M] [P] [U] (ui/screentabs.js): one modal with a tab each. The open tab's key shuts it,
    // another's goes to its tab. Over the pause menu (the map, its Perks or its Achievements up) they only go between
    // those three
    const kit = ['inventory', 'map', 'perks', 'achievements'].find(has);
    if (kit) {
      if (kit !== 'inventory' && ui.isTyping()) return;
      const panel = kit === 'perks' ? ui.progress : kit === 'achievements' ? ui.achPanel : null;
      if (ui.pauseOpen && (ui.mapOpen || ui.progress.visible || ui.achPanel.visible)) {
        if (kit === 'inventory') return;
        if (kit === 'map' && ui.mapOpen) this.toggleMap(false);
        else if (panel?.visible) panel.hide();
        else this.screenGo(kit);
      } else if (kit === 'inventory' || kit === 'map') {
        if (kit === 'inventory' ? ui.inventoryOpen : ui.mapOpen) kit === 'inventory' ? this.toggleInventory(false) : this.toggleMap(false);
        else this.screenGo(kit);
      } else if (ui.pauseOpen) return;
      else if (kit === 'perks' ? this.perksUp : this.achUp) panel.hide(); // (its onHide hands the pointer back)
      else this.screenGo(kit);
      return;
    }
    if (this.achUp && ['board', 'bestiary', 'cards'].some(has)) this.toggleAchievements(false, false);
    if (this.perksUp && ['board', 'bestiary', 'cards'].some(has)) this.togglePerks(false, false);
    if (has('board')) {
      if (ui.inventoryOpen || ui.isTyping()) return;
      this.toggleBoard(!ui.boardOpen);
      return;
    }
    // Y as in Half-Life. Input only passes it on while in play; Enter also gets through from the inventory.
    if (has('chat')) {
      // (not from the map: the chat box is hidden under it and could never take the focus, which left
      // every key dead until a reload)
      if (!ui.isTyping() && !ui.mapOpen && !ui.boardOpen && !ui.bestiaryOpen && !ui.cardsOpen) {
        ui.openChat();
        this.input.releaseAll();
        this.inputBuffer.clear();
      }
      return;
    }
    if (!this.input.enabled) return;
    if (this.shotUp === ITEM.PLATE && has('fire')) return void this.plateOn(true);
    if (this.shotUp && has('fire')) return void this.shoot(this.shotUp);
    const digit = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6'].findIndex(has);
    // in a match the weapons' places are more than the hands' slots: whatever is at home there comes up (the server hands it over: arm)
    const spot = this.match ? digit === 0 || digit === 1 ? digit : ['place6', 'place7', 'place8'].findIndex(has) + 5 : -1;
    if (this.match && digit === 4) return void this.takePlace(4, s); // (the medic's own)
    if (spot >= 0 && spot !== 4) return void this.takePlace(spot, s);
    if (digit >= 0) {
      // (the mounted gun in their arms: any weapon key reaches for that weapon, and the gun drops where they stand)
      if (digit === SLOT_THROW && s.slot === SLOT_THROW && !s.hmg) {
        // cycle to the next throwable we carry
        const counts = this.invCounts();
        const i = THROW_ITEMS.indexOf(s.weapons[SLOT_THROW]);
        for (let k = 1; k <= THROW_ITEMS.length; k++) {
          const it = THROW_ITEMS[(i + k) % THROW_ITEMS.length];
          if (counts[it] && it !== s.weapons[SLOT_THROW]) {
            this.conn.action(ACT.SELECT_THROWABLE, it);
            break;
          }
        }
        return;
      }
      // the hammer's key again with the hammer out: the ring of structures, to pick another (or put it away again)
      if (digit === SLOT_BUILD && s.slot === SLOT_BUILD && !s.zombie && !s.hmg && !s.using && this.self.alive && !s.downed) {
        if (this.buildMenu) this.closeBuildMenu(true);
        else this.openBuildMenu();
        return;
      }
      if (digit !== s.slot) this.lastSlot = s.slot;
      this.prediction.requestSlot(digit);
      return;
    }
    // hammer out: fire opens the ring of structures and fire in it picks the one pointed at (aim shuts it). With one
    // picked, fire places it and aim turns the piece. The build keys step through the structures (Q back, R / E on) -
    // but the interact key still interacts whenever the prompt offers it, and the ring is not up
    if (s.slot === SLOT_BUILD && !s.zombie) {
      const menu = this.buildMenu;
      const offered = !menu && has('interact') && !!this.prompt?.startsWith(bindTag('interact'));
      if (!offered) {
        if (has('buildPrev')) return this.cycleBuild(-1);
        if (has('buildNext')) return this.cycleBuild(1);
        if (has('demolish')) {
          if (this.lookTarget && this.lookTarget.kind === ENT.STRUCTURE) this.conn.action(ACT.DEMOLISH, this.lookTarget.id);
          return;
        }
      }
      if (this.self.alive && !s.downed && (has('fire') || has('aim'))) {
        // (with an item in the hands the click puts it away, as it does with a weapon out: asking for the slot we are on is
        // what does that here, the build mode's clicks being no fire button)
        if (menu) {
          if (has('fire')) this.pickStructure(menu.hover);
          else this.closeBuildMenu(true);
        } else if (has('fire') && s.using) this.prediction.requestSlot(SLOT_BUILD);
        else if (has('fire')) {
          if (this.buildPicked) this.tryBuild();
          else this.openBuildMenu();
        } else if (this.buildPicked) {
          // clockwise seen from above (+yaw is counter-clockwise): 45°, or 15° with the fine-rotate key held
          this.buildRot = (this.buildRot - (this.input.held('buildFine') ? BUILD_ROT_FINE : BUILD_ROT_STEP)) & 255;
          this.audio.playLocal('ui_click', { volume: 0.4 });
        }
        return;
      }
    }
    for (const a of acts) {
      switch (a) {
        case 'lastWeapon': {
          if (this.match) {
            const all = this.places(s), at = all.findIndex((o) => o.on), t = this.lastPlace ?? 1;
            if (at >= 0 && t !== at && all[t]?.item) this.takePlace(t, s);
            break;
          }
          const t = this.lastSlot;
          this.lastSlot = s.slot;
          this.prediction.requestSlot(t);
          break;
        }
        case 'flashlight': {
          if (this.vehicles.lightsKey()) break; // (in a vehicle the key is its headlamp)
          if (s.zombie) break;
          this.localFlash = !this.localFlash;
          if (this.localFlash && this.self.battery <= 1) this.localFlash = false;
          this.localFlashT = 0.6;
          this.conn.action(ACT.FLASHLIGHT, this.gunLight ? (this.localFlash ? 2 : 3) : this.localFlash ? 1 : 0);
          this.audio.playLocal('flashlight');
          break;
        }
        case 'interact':
          if (this.bombs.press()) break;
          this.interact();
          break;
        case 'ping':
          this.ping();
          break;
        case 'drop':
          this.pressDrop();
          break;
        case 'heal':
          this.quickHeal();
          break;
        case 'drink':
          this.quickDrink();
          break;
        case 'talk':
          if (this.settings.pushToTalk !== false) {
            this.pttHeld = true;
            this.voice.setTransmit(true);
          } else this.voice.setTransmit(!this.voice.transmitting);
          break;
      }
    }
  },

  // The drop key: the weapon in the hands goes on the ground once the key has been held a moment (drophold.js), or
  // at once with "Hold to drop weapon" off. Never a throwable (those are thrown), never as a zombie.
  pressDrop() {
    const s = this.prediction.state;
    if (s.hmg) return void this.gun.drop(); // the mounted gun in their arms goes down first, at a press (carrying it is all they do)
    if (s.pet) return void this.cat.put(); // ...and so does the cat
    if (s.zombie || s.slot === SLOT_THROW || !s.weapons[s.slot]) return;
    if (this.match && (!this.match.isle || s.slot > 1 || this.shotUp || s.downed)) return; // (in a match: a gun that was found, and nobody's own)
    if (this.settings.holdToDrop === false) this.conn.action(ACT.DROP_WEAPON, s.slot);
    else {
      this.dropHold.start(s.slot);
      this.startHoldRing('drop', 0, { label: `Dropping ${ITEM_DEFS[s.weapons[s.slot]]?.name || 'it'}…`, need: DROP_HOLD });
    }
  },

  // dev builds only: preview the weather locally. /weather fog|gale|rain|storm|clear|auto, /lightning [meters]
  devCommand(text) {
    if (!import.meta.env?.DEV) return false;
    const [cmd, arg] = text.trim().split(/\s+/);
    if (cmd === '/weather') {
      this.weather.force = !arg || arg === 'auto' ? null : arg === 'clear' ? { rain: 0, bolts: 0, cloud: 0, fog: 1, wind: 0.3 } : { kind: arg };
      this.ui.notify(`Weather: ${arg || 'auto'}`, 'toast', 2);
      return true;
    }
    if (cmd === '/lightning') {
      this.weather.strikeNear(this.camera.position, +arg || 150, true, this.input.yaw + Math.PI);
      return true;
    }
    return false;
  },

  // (places) every place there is, for the list on the screen (ui/duty.js) and the wheel: the four everybody has and the three that are filled in the
  // inventory (the fifth is the medic's own): { item, n: how many (-1: not counted), on, k: its number, arm: a weapon, up: can it be taken in hand }
  // An injector in the hand (this.shotUp: ITEM.HP_SHOT, SP_SHOT, or 0): taken out like a weapon, fired into one's own arm with the fire button.
  // Only our own hands know of it: the weapon is put aside, and its buttons are dead until the click that fired it is let go
  holdShot(item) {
    if (item === (this.shotUp || 0)) return;
    this.shotUp = item;
    if (item === ITEM.PLATE) this.vm.holdShot(0);
    this.vm.holdPlate(item === ITEM.PLATE);
    if (item !== ITEM.PLATE) this.vm.holdShot(CONSUMABLES[item]?.shot || 0);
    this.input.clearToggle('aim');
    if (item && !this.self.useItem && !(this.time < (this.shotEnd || 0))) this.audio.playLocal('switch');
  },
  tendShot(s) {
    // (getting somebody up in Lockdown is done with the HP gun, whether one has a shot of one's own or not)
    const aid = !!this.match?.isle && !!this.holding && this.holdRing.kind === HOLD.REVIVE;
    if (aid && (!this.shotUp || this.shotUp === ITEM.PLATE)) (this.aidShot = true), this.holdShot(ITEM.HP_SHOT);
    else if (!aid && this.aidShot) (this.aidShot = false), this.audio.playLocal('injector'), this.holdShot(0);
    if (this.vm.cue) this.audio.playLocal(this.vm.cue), (this.vm.cue = '');
    if (this.shotUp === ITEM.PLATE) this.tendPlate(s);
    else if (this.shotUp && (!this.match || !this.self.alive || s.downed || s.zombie || (this.self.useItem && !CONSUMABLES[this.self.useItem]?.shot) || (!this.aidShot && !this.invCounts()[this.shotUp]))) this.holdShot(0);
    if (this.shotUp || this.time < (this.shotEnd || 0)) this.shotLock = true;
    else if (this.shotLock && !(this.input.buttons & BTN.ATTACK)) this.shotLock = false;
    this.input.handsFull = !!this.shotLock && this.self.alive;
  },
  // An armour plate in the hands (Lockdown; this.shotUp is ITEM.PLATE): the fire button puts it on, and the next as long as it is held. The weapon
  // comes back when there is none left, or nothing more to put on. plateBack: the key for one was pressed, and it comes back after that one
  tendPlate(s) {
    const L = this.match?.isle ? this.lock.s : null, busy = !!L?.plating || this.time < (this.plateWait || 0), full = (this.self.armor || 0) >= LOCK.ARMOR - 1;
    const was = this.plateBusy;
    this.plateBusy = busy;
    if (!L || !this.self.alive || s.downed || s.drive || s.pass || this.self.useItem || (!busy && (!(L.plates > 0) || (was && (full || this.plateBack))))) return void this.holdShot(0);
    if (!this.plateBack && !busy && !full && this.input.enabled && this.input.buttons & BTN.ATTACK) this.plateOn(false);
  },
  plateOn(told) {
    const L = this.lock.s, full = (this.self.armor || 0) >= LOCK.ARMOR - 1;
    if (!L || L.plating || this.time < (this.plateWait || 0)) return;
    if (full || !(L.plates > 0)) return void (told && this.ui.notify(full ? 'Your armour is full' : 'No plates left', 'warning', 1.5));
    this.plateWait = this.time + 0.35 + this.conn.rtt / 1000; // (a moment before the server says it is so)
    this.conn.action(ACT.ISLE, BUY.PLATE);
  },
  // [5]: one on, whatever is in the hands, and back to that
  quickPlate() {
    const L = this.lock.s, s = this.prediction.state;
    if (!L || !this.self.alive || s.downed || s.using || this.self.useItem || this.holding || L.plating) return;
    if (this.shotUp !== ITEM.PLATE && L.plates > 0 && (this.self.armor || 0) < LOCK.ARMOR - 1) (this.plateBack = true), this.holdShot(ITEM.PLATE);
    this.plateOn(true);
  },
  places(s) {
    const counts = this.invCounts(), rack = this.conn.rack || [], W = s.weapons;
    const want = this.time - (this.wantThrowT ?? -9) < 0.6 ? this.wantThrow : W[SLOT_THROW], thrown = s.slot === SLOT_THROW ? want : 0;
    const held = this.time - (this.wantArmT ?? -9) < 0.4 ? this.wantArm : s.slot < 2 ? W[s.slot] : 0;
    const arm = (item) => ({ item: item || 0, n: -1, on: !!item && held === item, arm: true, up: !!item, look: item ? gunOf(this, this.myId, item) : null });
    const out = [arm(rack[0] ?? W[0]), arm(rack[1] ?? W[1]), { item: W[SLOT_MELEE] || 0, n: -1, on: !held && s.slot === SLOT_MELEE, up: true }];
    const thing = (item) => ({ item, n: counts[item] || 0, on: thrown === item, up: counts[item] > 0 });
    out.push(thing(ITEM.GRENADE));
    if (this.match?.isle) {
      // (Lockdown: what one has is what one has found)
      const shot = (item) => ({ item, n: counts[item] || 0, on: false, up: counts[item] > 0, use: true });
      out[0] = arm(W[0]), out[1] = arm(W[1]);
      out.push({ item: ITEM.PLATE, n: this.lock.s?.plates || 0, on: false, up: this.lock.s?.plates > 0 }, shot(ITEM.HP_SHOT), shot(ITEM.SP_SHOT));
      return out.map((o, i) => ({ ...o, on: this.shotUp ? o.item === this.shotUp : o.on, k: i + 1 }));
    }
    out.push(this.medic ? { item: ITEM.HP_SHOT, n: counts[ITEM.HP_SHOT] || 0, on: false, up: counts[ITEM.HP_SHOT] > 0, use: true } : { item: 0, n: -1, on: false, up: false });
    SLOTS.forEach((_, i) => {
      if (rack[i + 2]) return out.push(arm(rack[i + 2]));
      const o = EXTRAS[extraIn(this.kitNow?.extra, i)], item = o?.item || 0;
      if (THROW_ITEMS.includes(item) && item !== ITEM.GRENADE) return out.push(thing(item));
      out.push({ item, n: item ? (o.vest || o.ammo ? -1 : counts[item] || 0) : -1, on: false, up: !!CONSUMABLES[item]?.shot && counts[item] > 0, use: !!item && !o.vest && !o.ammo && item !== ITEM.GRENADE });
    });
    const shot = this.shotUp;
    return out.map((o, i) => ({ ...o, on: shot ? o.item === shot : o.on, k: i + 1 }));
  },
  // the key of a place (0..7): what is in it comes up, or is used
  takePlace(place, s) {
    let all = this.places(s), o = all[place];
    if (!o?.item || !this.self.alive) return;
    if (o.item === ITEM.PLATE) {
      if (o.on || s.using || this.self.useItem) return;
      if (!(o.n > 0)) return void this.ui.notify('No plates left', 'warning', 1.5);
      const now = all.findIndex((q) => q.on);
      if (now >= 0) this.lastPlace = now;
      this.plateBack = this.plateBusy = false;
      return void this.holdShot(ITEM.PLATE);
    }
    if (o.use && CONSUMABLES[o.item]?.shot) {
      if (o.on || s.using || this.self.useItem) return;
      if (!(o.n > 0)) return void this.ui.notify(`No ${ITEM_DEFS[o.item].name} left`, 'warning', 1.5);
      const now = all.findIndex((q) => q.on);
      if (now >= 0) this.lastPlace = now;
      return void this.holdShot(o.item);
    }
    if (this.shotUp && (o.up || o.item === ITEM.GRENADE)) {
      const now = all.findIndex((q) => q.on);
      this.holdShot(0);
      all = this.places(s);
      o = all[place];
      this.lastPlace = now;
      if (o.on) return;
    }
    if (o.use && o.n > 0) return void this.useConsumable(this.inventory.findIndex((q) => q?.item === o.item), o.item);
    if (o.on || !(o.up || o.item === ITEM.GRENADE)) return;
    const was = all.findIndex((q) => q.on);
    if (was >= 0) this.lastPlace = was;
    if (o.arm) {
      const slot = s.weapons[0] === o.item ? 0 : s.weapons[1] === o.item ? 1 : -1;
      if (slot >= 0) return this.prediction.requestSlot(slot);
      (this.wantArm = o.item), (this.wantArmT = this.time); // (what the server is asked for: it is a moment before it is so)
      return this.conn.action(ACT.ARM, place);
    }
    if (place === 2) return this.prediction.requestSlot(SLOT_MELEE);
    if (s.weapons[SLOT_THROW] !== o.item) {
      (this.wantThrow = o.item), (this.wantThrowT = this.time);
      this.conn.action(ACT.SELECT_THROWABLE, o.item);
    }
    if (s.slot !== SLOT_THROW) this.prediction.requestSlot(SLOT_THROW);
  },

  // The mouse wheel: with the hammer out it steps round the structures, or with a piece picked and the fine-rotate key
  // held it turns the piece (down clockwise, as a right click does); otherwise it cycles the weapons carried
  onWheel(wheel, s) {
    if (s.slot === SLOT_BUILD && !s.zombie && this.buildPicked && !this.buildMenu && this.input.held('buildFine')) this.buildRot = (this.buildRot - wheel * BUILD_ROT_WHEEL) & 255;
    else if (s.slot === SLOT_BUILD) this.cycleBuild(wheel > 0 ? 1 : -1);
    else if (!s.zombie) {
      if (this.match) {
        // (in a match every kind of thing to throw or set down is a place of its own: ui/duty.js)
        const all = this.places(s).filter((o) => o.up), at = all.findIndex((o) => o.on), o = all[(at + (wheel > 0 ? 1 : -1) + all.length) % all.length];
        if (o) this.takePlace(o.k - 1, s);
        return;
      }
      const order = [SLOT_PRIMARY, SLOT_PISTOL, SLOT_MELEE, SLOT_THROW];
      let i = order.indexOf(s.slot);
      for (let k = 0; k < 4; k++) {
        i = (i + (wheel > 0 ? 1 : -1) + 4) % 4;
        const sl = order[i];
        if (sl === SLOT_THROW ? s.throwCount > 0 && s.weapons[SLOT_THROW] : s.weapons[sl]) {
          this.prediction.requestSlot(sl);
          break;
        }
      }
    }
  },
};
