// The final stand: every supply in, the engine started (startEngine), its warm-up held at the car - on the mainland
// the fuel truck and then the plane, with a runway to keep clear - against the groups and bosses it draws
// (updateEscape), and somebody driving off (driveOff), which crosses to the mainland or wins the run.
import { PHASE, ESCAPE_TIME, ESCAPE_RADIUS } from '../../shared/constants.js';
import { ZTYPE, SOUND, NOTIFY } from '../../shared/defs.js';
import { HOLD } from '../../shared/protocol.js';
import { XP, XPS } from '../../shared/progress.js';
import { WORLD, RUNWAY, isPlaneAct } from '../../shared/acts.js';
import { MAX_ZOMBIES_ALIVE } from './phases.js';

// The final stand is sized from the night of the same number (hordeSize), so it follows the team the way the nightly
// waves do. Balance numbers, a first pass:
const FINAL_STAND_SIZE = 1.25; // its zombies, as a multiple of that night's horde (the ones that join at the start count)
const FINAL_STAND_ALIVE = 0.6; // at most this share of them is on its feet at once
const FINAL_STAND_SPREAD = ESCAPE_TIME - 30; // seconds they set out over: a walker needs the last 30 of the warm-up to reach the car
const FINAL_STAND_TANKS = 1; // Tanks among them, per survivor (the boss comes on top)
const FINAL_STAND_JOIN_RANGE = 95; // wanderers this close to a survivor join the stand (the same reach as at nightfall)
// The escape is the team's to make (the radius and the hold are ESCAPE_RADIUS and ESCAPE_DRIVE_TIME in constants.js).
// Also a first pass:
const ESCAPE_LINGER_PACE = 0.5; // once the engine is warm, groups keep coming at this share of the stand's pace until someone drives

export const methods = {
  allSuppliesIn() {
    const { items, need } = this.sup;
    for (let i = 0; i < items.length; i++) if (this.supplies[i] < need[i]) return false;
    return true;
  },

  // How many of the dead the final stand brings in all. It is read whenever a group is due (updateEscape), so it
  // follows the survivors still alive: a death shrinks what is still to come, a late joiner adds to it.
  finalStandSize() {
    return Math.round(FINAL_STAND_SIZE * this.diff.stand * (isPlaneAct(this.act) ? RUNWAY.SIZE : 1) * this.hordeSize(this.day, Math.max(1, this.humanCount())));
  },

  // How many Tanks the final stand may bring (the boss comes on top). At least one: Ember halves it, not to nothing.
  finalStandTanks() {
    return Math.max(1, Math.round(FINAL_STAND_TANKS * this.diff.standTanks * Math.max(1, this.humanCount())));
  },

  startEngine(p) {
    if (this.escape.active || !this.allSuppliesIn()) return;
    if (this.phase !== PHASE.DAY && this.phase !== PHASE.NIGHT) return;
    this.escape = { ...this.noEscape(), active: true, t: isPlaneAct(this.act) ? RUNWAY.FUEL_TIME : ESCAPE_TIME, spawnT: 3 };
    const car = this.world.car;
    this.notify(NOTIFY.ENGINE_START, p ? p.id : 0);
    this.sound(SOUND.ENGINE_CRANK, car.x, car.y + 0.8, car.z, 300);
    this.sound(SOUND.HORDE_HORN, 0, 0, 0, 0);
    this.hordeHpMul = 1 + 0.12 * this.day + 0.12 * (Math.max(1, this.humanCount()) - 1);
    // as at nightfall: the wanderers near the survivors join in, and count towards the stand's size; the rest drift
    // off, which leaves the stand its room under MAX_ZOMBIES_ALIVE (a day's valley can fill most of it)
    const hs = this.humans();
    for (const z of [...this.zombies]) {
      if (z.dead) continue;
      if (z.horde || z.boss || this.distToHumans(z.x, z.z, hs) < FINAL_STAND_JOIN_RANGE) {
        z.horde = true;
        if (!z.boss) {
          this.escape.sent++;
          if (z.ztype === ZTYPE.TANK) this.escape.tanks++;
        }
      } else {
        this._listRemove(this.zombies, z);
        this.removeEntity(z);
      }
    }
    this.globalDirty = true;
    this.track.engineStart(p);
    this.log('engine started - final stand');
  },

  // The escape's XP (and loadout reward) for everyone in the run: more to whoever is in the car - within ESCAPE_RADIUS
  // of it, not turned, as the end screen tells it - than to those it leaves. why: the reward's ledger tag (cross, victory)
  payEscape(why) {
    const car = this.world.car;
    for (const p of this.players.values()) {
      const aboard = p.alive && !p.zombie && Math.hypot(p.state.x - car.x, p.state.z - car.z) <= ESCAPE_RADIUS;
      this.award(p, XPS.escape, aboard ? XP.escape : XP.team);
      this.loadouts.escapeReward(p, aboard, `${why}:${this.worldPlayed || 0}:${p.id}`);
    }
  },

  // A survivor got in and drove (HOLD.DRIVE at the car, once the engine is warm). That wins the run for the whole
  // team, as victory always has: one phase and one restart for everybody. Whoever is not at the car is left
  // behind, which each client works out for its own end screen from ESCAPE_RADIUS.
  // On the island that is no longer the end: the car makes for the bridge, and the run goes on across it (cross).
  // On the mainland it is the plane, and it does not go while the dead stand on the runway ahead of it.
  driveOff(p) {
    if (!this.escape.active || !this.escape.ready) return;
    if (isPlaneAct(this.act)) {
      const n = this.onRunway();
      if (n > RUNWAY.CLEAR) return this.notify(NOTIFY.RUNWAY_BLOCKED, n, p.id);
      this.log('took off:', p.name);
      this.track.drove(p);
      this.ach.drove(p);
      return this.victory();
    }
    if (this.act === WORLD.CAVE) {
      // the way out of the cave is open, and somebody has gone up through it: that is the win
      this.log('climbed out:', p.name);
      this.track.drove(p);
      this.ach.drove(p);
      return this.victory();
    }
    this.log('drove off:', p.name);
    // map 1 is beaten: on the record of everybody in the run (as a win is), which opens map 2 games to them
    this.credit(this.players.values(), 'crossings');
    this.track.drove(p);
    this.ach.drove(p); // (the driver's feat is the car's, as it was)
    this.ach.leftIsland(); // (whoever has the cat in their arms took it with them)
    this.cross(p, this.phase === PHASE.NIGHT);
  },

  // how many of the dead stand on the runway ahead of the plane (acts.js RUNWAY: the strip it needs for its run)
  // (the strip runs from the plane's nose the way it faces: -Z turned by its heading, the runway's)
  onRunway() {
    const car = this.world.car;
    const fx = -Math.sin(car.ry);
    const fz = -Math.cos(car.ry);
    let n = 0;
    for (const z of this.zombies) {
      if (z.dead || z.def.flying) continue;
      const ahead = (z.x - car.x) * fx + (z.z - car.z) * fz;
      const side = (z.x - car.x) * -fz + (z.z - car.z) * fx;
      if (Math.abs(side) < RUNWAY.LANE && ahead > 4 && ahead < RUNWAY.STRIP) n++;
    }
    return n;
  },
  // the point AHEAD metres down the runway from the plane, where the runway stand's groups come from
  runwayAhead() {
    const car = this.world.car;
    return { x: car.x - Math.sin(car.ry) * RUNWAY.AHEAD, z: car.z - Math.cos(car.ry) * RUNWAY.AHEAD };
  },

};
