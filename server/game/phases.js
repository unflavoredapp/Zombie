// The clock of a game, which is its match's (updatePhase), and how a run ends.
import { PHASE, dayLength, NIGHT_LENGTH, DUSK_WARNING, NIGHT_WAVES, WAVE_TIMES, TANK_BOSS_HP, BOSS_WAVE, BOSS_HP_PER_PLAYER, BOSS_HP_PER_NIGHT, MOON, BLOOD_MOON_HORDE, GAME_OVER_DELAY, HORDE_SPAWN_MIN, HORDE_SPAWN_MAX } from '../../shared/constants.js';
import { ZTYPE, CONT_DEFS, SOUND, EVT, NOTIFY, KILLER } from '../../shared/defs.js';
import { ENT } from '../../shared/protocol.js';
import { WORLD, ARRIVAL_DAY, MAINLAND_DAY_MORE, TAKEOFF_TIME, isPlaneAct, isLateAct } from '../../shared/acts.js';
import { regrowTrees } from '../../shared/felling.js';
import { supplyHelpLevel, SUPPLY_HELP } from '../../shared/supplyhelp.js';
import { nightBoss, hasJoined } from '../../shared/nights.js';

// the most of the dead a game has at once (game.zombies): what would spawn past it waits, or by day idle wanderers far
// from everyone make room (makeZombieRoom). (server/cemetery.js keeps a copy of it)
export const MAX_ZOMBIES_ALIVE = 120;

export const methods = {
  // how long today is, horn included: the first two days are long, then they shorten (dayLength).
  // A pinned length (DAY_SECONDS, the tests) is not stretched. The horn itself stays a minute either way.
  // (on the mainland every walk is twice as far: the day the team arrives is long, the rest a little longer than
  // the island's - acts.js - and the difficulty stretches those as it does the island's)
  get dayLen() {
    if (this.dayLenOverride) return this.dayLenOverride;
    if (isLateAct(this.act)) return Math.round((this.checkpoint && this.day === this.checkpoint.day ? ARRIVAL_DAY : dayLength(this.day) + MAINLAND_DAY_MORE) * this.diff.day);
    return Math.round(dayLength(this.day) * this.diff.day);
  },

  scheduleSupplyDrops() {
    const len = this.dayLen;
    const n = this.day >= 2 ? 2 : 1;
    this.supplyAt = [];
    if (this.world.cave) return; // (nothing is dropped to the bottom of a cave)
    for (let i = 0; i < n; i++) this.supplyAt.push(len * (0.2 + (i + this.rng()) * (0.6 / n))); // timeLeft thresholds
  },

  // How many of the dead night n brings for this many survivors. The final stand is sized from the same number
  // (finalStandSize), so a change here moves both.
  hordeSize(n, humans) {
    const base = Math.round((10 + 6 * n + 1.3 * n * n) * (0.6 + 0.4 * humans));
    return Math.max(NIGHT_WAVES, Math.round(base * this.diff.zombies));
  },

  // has kind t of the dead joined the run yet (today, and tonight): walkers and runners from the start, then one more
  // special a night in an order drawn from the seed (shared/nights.js joinNight)
  joined(t) {
    return hasJoined(this.seed, t, this.day, this.act);
  },

  victory() {
    this.track.finish('victory'); // (first: who is where as the car leaves)
    this.ach.victory();
    this.cards.runEnded(); // (the matches being played are void: the bets go back)
    this.phase = PHASE.VICTORY;
    this.restartT = GAME_OVER_DELAY + 6 + (isPlaneAct(this.act) ? TAKEOFF_TIME : 0); // (the take-off is watched first)
    this.checkpoint = null;
    this.escape.active = false;
    this.credit(this.players.values(), 'wins'); // the run is the team's: won by everybody in it, the turned and the left-behind too
    // ...but the XP for the escape is for whoever is in the car (as the end screen tells it: ESCAPE_RADIUS)
    this.payEscape('victory');
    this.notify(NOTIFY.VICTORY, this.day);
    this.sound(SOUND.CAR_START, this.world.car.x, 0.5, this.world.car.z, 0);
    this.globalDirty = true;
    this.log('victory!');
  },

  gameOver() {
    this.track.finish('wipe');
    this.cards.runEnded();
    this.phase = PHASE.GAMEOVER;
    this.restartT = GAME_OVER_DELAY;
    this.escape.active = false;
    this.notify(NOTIFY.GAME_OVER, this.day);
    this.globalDirty = true;
    this.log('game over on day', this.day);
  },

  checkAllDead() {
    if (this.match) return;
    if (this.phase !== PHASE.DAY && this.phase !== PHASE.NIGHT) return;
    if (this.players.size === 0) return;
    for (const p of this.players.values()) if (p.alive && !p.zombie && !p.downed) return;
    // nobody left standing to revive the fallen
    for (const p of this.players.values()) if (p.alive && !p.zombie && p.downed) this.killPlayer(p, p.lastSrc || { kind: KILLER.WORLD }, true);
    this.gameOver();
  },

  hordeAlive() {
    let n = 0;
    for (const z of this.zombies) if (z.horde && !z.dead) n++;
    return n;
  },

  updatePhase(dt) {
    this.match.update(dt);
  },

};
