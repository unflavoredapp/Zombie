// What lives in the cave (map 4: shared/cave.js), and nowhere else. None of them joins a night's horde: they are where
// they are, from the start of the run (stockCave), and are made up again at sunrise where nobody is near to see it.
//   the Listener (ZTYPE.LISTENER)  blind. It hears: a run from far off, a walk from close by, a shot from anywhere near.
//                                  Crouched or standing still, a survivor can let it go by
//   the Hanger (ZTYPE.HANGER)      hangs from the roof, and drops on whoever comes under it. Grit falls first
//   the Drowned (ZTYPE.DROWNED)    in the rivers: it swims after whoever is in the water, and drags them down
//   the Sightless (ZTYPE.BOSS_SIGHTLESS)  the thing at the bottom, in the Maelstrom. It does not leave its hall
import { WATER_LEVEL } from '../../shared/constants.js';
import { ZTYPE, ZANIM, SOUND, KILLER, PROJ, EVT, IMPACT } from '../../shared/defs.js';
import { groundAt } from '../../shared/collision.js';
import { swimming } from '../../shared/swim.js';
import { qpos } from '../../shared/protocol.js';
import { turn, nearestHuman, humanWithin, GRAV } from './util.js';

// ---- the Listener's ears (m): what a survivor gives away, by what they are doing
const HEAR_RUN = 26;
const HEAR_WALK = 10;
const HEAR_SWIM = 14;
const HEAR_STILL = 1.6;
const FORGET = 3; // s of quiet, and it has lost them: it goes on to where it last heard them, and listens there
// ---- the Hanger
const DROP_REACH = 3.4; // m off to the side a survivor sets it off from
const DROP_WARN = 0.55; // s between the grit and the drop
const DROP_HURT = 26;
const HANG_BACK = 16; // s with nobody about, and it goes back up
// ---- the Drowned
const SWIM_SENSE = 24;
const GRAB = 1.5;
// ---- the Sightless
const LEASH = 40; // m from the middle of the Maelstrom
const FALL_WARN = 1.1;

const inWater = (w, s) => w.heightAt(s.x, s.z) < WATER_LEVEL - 1.4 && s.y < WATER_LEVEL - 0.4;

export const methods = {
  // whom a blind thing hears (chooseTarget, for def.blind)
  listen(z, humans) {
    const g = this.g;
    let best = null;
    let bd = Infinity;
    for (const h of humans) {
      if (g.safe(h)) continue;
      const s = h.state;
      const d = Math.hypot(s.x - z.x, s.z - z.z);
      const v = Math.hypot(s.vx, s.vz);
      let range = swimming(g.world, s) ? HEAR_SWIM : v < 0.6 ? HEAR_STILL : s.crouch || h.downed ? HEAR_STILL * 1.6 : s.sprinting ? HEAR_RUN : HEAR_WALK;
      if (z.def.boss) range = z.lairD < LEASH ? 60 : 0; // (its own hall it knows by heart)
      if (z.aggroId === h.id && z.aggroT > 0) range = Math.max(range, 22); // (hurt, it has the direction for a while)
      if (d < range && d < bd) {
        bd = d;
        best = h;
      }
    }
    if (best) {
      z.heardT = FORGET;
      z.target = best.id;
      return;
    }
    // quiet: it keeps after them a moment, then makes for where it had them last
    z.heardT = (z.heardT || 0) - 0.5;
    if (z.heardT > 0) return;
    const was = z.target && g.players.get(z.target);
    if (was) {
      z.alertX = was.state.x + (g.rng() - 0.5) * 4;
      z.alertZ = was.state.z + (g.rng() - 0.5) * 4;
      z.alertT = 6;
      z.alertLvl = 5;
      z.alertRush = 0.3;
      z.alertU = false;
    }
    z.target = 0;
  },

  // ---- a Hanger's turn while it hangs, drops or climbs. True: nothing else of it moves
  hang(z, dt) {
    const g = this.g;
    const cave = g.world.cave;
    if (!cave) return false;
    if (z.hang === undefined) z.hang = 1; // 1 up there, 2 dropping, 0 down and hunting, 3 going back up
    if (z.hang === 0) {
      z.upT = nearestHuman(this.humansCache, z.x, z.z) < 30 ? 0 : (z.upT || 0) + dt;
      if (z.upT > HANG_BACK && !z.legs) z.hang = 3;
      return false;
    }
    z.vx = z.vz = 0;
    z.perched = z.hang === 1; // (its hitbox: upside down, shared/hitbox.js)
    const top = cave.roofAt(z.x, z.z) - z.def.height - 0.1;
    if (z.hang === 3) {
      z.y = Math.min(top, z.y + 4.5 * dt);
      z.anim = ZANIM.AIRBORNE;
      if (z.y >= top - 0.05) z.hang = 1;
      return true;
    }
    if (z.hang === 1) {
      z.y = top;
      z.vy = 0;
      z.anim = ZANIM.FROZEN;
      z.target = 0;
      if (z.windT > 0) {
        z.windT -= dt;
        z.anim = ZANIM.SPECIAL;
        if (z.windT <= 0) z.hang = 2;
        return true;
      }
      // (shot where it hangs, it lets go)
      if (z.hp < z.maxHp * 0.98) {
        z.hang = 2;
        z.perched = false;
        return true;
      }
      if (z.specialCd > 0) return true;
      for (const h of this.humansCache) {
        const s = h.state;
        if (g.safe(h) || s.y > z.y || Math.hypot(s.x - z.x, s.z - z.z) > DROP_REACH) continue;
        if (!this.clearLine(z.x, z.y, z.z, s.x, s.y + 1.2, s.z)) continue;
        z.windT = DROP_WARN;
        z.windOn = h.id;
        g.sound(SOUND.CRAWLER_CHITTER, z.x, z.y, z.z, 30);
        for (let k = 0; k < 3; k++) g.impact(IMPACT.DIRT, z.x + (g.rng() - 0.5), s.y + 0.05, z.z + (g.rng() - 0.5));
        break;
      }
      return true;
    }
    // dropping: it turns to them in the air
    const p = g.players.get(z.windOn);
    if (p?.alive) {
      const dx = p.state.x - z.x;
      const dz = p.state.z - z.z;
      const l = Math.hypot(dx, dz) || 1;
      const step = Math.min(l, 4.2 * dt);
      z.x += (dx / l) * step;
      z.z += (dz / l) * step;
      z.yaw = Math.atan2(-dx, -dz);
    }
    z.vy -= GRAV * 1.3 * dt;
    z.y += z.vy * dt;
    z.anim = ZANIM.AIRBORNE;
    const gy = groundAt(g.world, z.x, z.z, z.y, 0.2, false);
    if (z.y <= gy) {
      z.y = gy;
      z.vy = 0;
      z.hang = 0;
      z.upT = 0;
      z.attackCd = 0.7;
      z.specialCd = 6;
      for (const h of this.humansCache) {
        const s = h.state;
        if (Math.hypot(s.x - z.x, s.z - z.z) > 1.7 || Math.abs(s.y - z.y) > 2) continue;
        g.damagePlayer(h, DROP_HURT * (1 + 0.04 * g.day), { kind: KILLER.ZOMBIE, ztype: z.ztype, x: z.x, z: z.z });
        this.knock(h, z.x, z.z, 5, 3, 0.35);
      }
      z.target = z.windOn;
      z.targetT = 1.5;
    }
    return true;
  },

  // ---- the Drowned's whole life is in the water: up, down and along it
  swim(z, dt) {
    const g = this.g;
    const w = g.world;
    const cave = w.cave;
    if (!cave) return false;
    let prey = null;
    let bd = SWIM_SENSE;
    for (const h of this.humansCache) {
      if (g.safe(h) || !inWater(w, h.state)) continue;
      const d = Math.hypot(h.state.x - z.x, h.state.y + 0.8 - z.y, h.state.z - z.z);
      if (d < bd && this.clearLine(z.x, z.y + 0.5, z.z, h.state.x, h.state.y + 0.9, h.state.z)) {
        bd = d;
        prey = h;
      }
    }
    let gx = z.homeX;
    let gy = Math.max(w.heightAt(z.x, z.z) + 0.4, WATER_LEVEL - 5.5);
    let gz = z.homeZ;
    let speed = z.def.speed * g.diff.speed;
    if (prey) {
      const s = prey.state;
      gx = s.x;
      gy = s.y + 0.4;
      gz = s.z;
      z.target = prey.id;
    } else {
      z.target = 0;
      z.wanderT -= dt;
      if (z.wanderT <= 0) {
        z.wanderT = 4 + g.rng() * 6;
        z.wanderX = z.homeX + (g.rng() - 0.5) * 14;
        z.wanderZ = z.homeZ + (g.rng() - 0.5) * 14;
      }
      gx = z.wanderX;
      gz = z.wanderZ;
      speed *= 0.3;
    }
    const dx = gx - z.x;
    const dy = gy - z.y;
    const dz = gz - z.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    // (it holds off a little once it has bitten)
    const hold = prey && l < 1 ? 0 : z.attackCd > 0.5 && prey && l < 2.4 ? -0.4 : 1;
    const k = Math.min(1, dt * 3.4);
    z.vx += ((dx / l) * speed * hold - z.vx) * k;
    z.vy += ((dy / l) * speed * hold - z.vy) * k;
    z.vz += ((dz / l) * speed * hold - z.vz) * k;
    const wet = (x, zz) => cave.sdf(x, zz) < -0.7 && w.heightAt(x, zz) < WATER_LEVEL - 1.3;
    const nx = z.x + z.vx * dt;
    const nz = z.z + z.vz * dt;
    if (wet(nx, z.z)) z.x = nx;
    else z.vx *= -0.3;
    if (wet(z.x, nz)) z.z = nz;
    else z.vz *= -0.3;
    const top = Math.min(WATER_LEVEL - 1, cave.roofAt(z.x, z.z) - 1.2);
    z.y = Math.min(top, Math.max(w.heightAt(z.x, z.z) + 0.15, z.y + z.vy * dt));
    if (Math.hypot(z.vx, z.vz) > 0.15) z.yaw = turn(z.yaw, Math.atan2(-z.vx, -z.vz), dt * 6);
    z.anim = z.animT > 0 ? z.anim : prey ? ZANIM.RUN : ZANIM.WALK;
    if (prey && l < GRAB && z.attackCd <= 0) {
      z.attackCd = z.def.rate;
      z.anim = ZANIM.ATTACK;
      z.animT = 0.5;
      const s = prey.state;
      g.damagePlayer(prey, z.def.dmg * (1 + 0.04 * g.day), { kind: KILLER.ZOMBIE, ztype: z.ztype, x: z.x, z: z.z });
      // it takes some of their breath, and pulls them under
      s.stamina = Math.max(0, s.stamina - 14);
      s.vy = -2.4;
      s.y = Math.max(w.heightAt(s.x, s.z) + 0.1, s.y - 0.5);
      g.sound(SOUND.ZOMBIE_GROWL, z.x, z.y, z.z, 26);
    }
    return true;
  },

  // the cave's own, put where they belong. humans: whoever may be near enough to see them appear
  stockCave(humans) {
    const g = this.g;
    const cave = g.world.cave;
    if (!cave) return;
    const n = { [ZTYPE.HANGER]: 0, [ZTYPE.LISTENER]: 0, [ZTYPE.DROWNED]: 0 };
    const near = (list, x, z) => g.zombies.some((o) => !o.dead && list === o.ztype && Math.hypot(o.homeX - x, o.homeZ - z) < 6);
    const put = (type, x, z, y) => {
      if (humanWithin(humans, x, z, 45) || near(type, x, z)) return null;
      const e = this.spawn(type, x, z, { y, hpMul: 1 + 0.05 * (g.day - 1) });
      if (!e) return null;
      e.homeX = x;
      e.homeZ = z;
      e.den = false;
      e.lurk = true; // (it is not one of the day's wanderers: keepDayPopulation, zombieLoad)
      n[type]++;
      return e;
    };
    const share = g.diff.specials * g.diff.zombies;
    cave.perches.forEach((p, k) => {
      if ((k * 7919 + g.seed) % 100 < 34 * share) put(ZTYPE.HANGER, p.x, p.z, cave.roofAt(p.x, p.z) - 2);
    });
    // (the Listeners: one or two to each of the great rooms, more of them the deeper it is)
    cave.rooms.forEach((r, k) => {
      if (r.r < 13 || r.y < -3 || r.name === 'maelstrom' || r.name === 'rotunda' || r.name === 'mouth') return;
      const want = r.y < 12 ? 2 : (k + g.seed) % 2;
      for (let i = 0; i < Math.round(want * Math.min(1.5, share + 0.2)); i++) {
        const a = g.rng() * 6.283;
        const [x, z] = [r.x + Math.cos(a) * r.r * 0.55, r.z + Math.sin(a) * r.r * 0.55];
        put(ZTYPE.LISTENER, x, z, groundAt(g.world, x, z, 80, 0.2, false));
      }
    });
    for (const s of cave.swimmers) put(ZTYPE.DROWNED, s.x, s.z, g.world.heightAt(s.x, s.z) + 1);
    if (!g.deepSlain && !g.zombies.some((z) => z.ztype === ZTYPE.BOSS_SIGHTLESS && !z.dead) && !humanWithin(humans, cave.lair.x, cave.lair.z, 60)) {
      const hp = 1 + 0.55 * (Math.max(1, g.humanCount()) - 1);
      const b = this.spawn(ZTYPE.BOSS_SIGHTLESS, cave.lair.x, cave.lair.z, { hpMul: hp });
      if (b) b.lurk = true;
    }
    return n;
  },

  // the roof coming down where the Sightless has them: rock, a second after the grit
  roofFall(z, x, zz) {
    const g = this.g;
    const top = g.world.cave ? g.world.cave.roofAt(x, zz) - 0.6 : z.y + 14;
    const y = g.world.heightAt(x, zz);
    const T = Math.sqrt((2 * Math.max(4, top - y)) / GRAV);
    g.impact(IMPACT.DIRT, x, y + 0.05, zz);
    g.combat.lob(PROJ.ROCK, z, x, top, zz, x, y, zz, T, GRAV);
  },
};

export const moves = {
  [ZTYPE.HANGER](z, dt) {
    return this.hang(z, dt);
  },
  [ZTYPE.DROWNED](z, dt) {
    return this.swim(z, dt);
  },
  // it does not leave its hall: past the edge of it, it goes back to the middle
  [ZTYPE.BOSS_SIGHTLESS](z, dt) {
    const c = this.g.world.cave;
    if (!c) return false;
    z.lairD = Math.hypot(z.x - c.lair.x, z.z - c.lair.z);
    if (z.lairD < LEASH && !(z.goHome && z.lairD > 12)) {
      z.goHome = false;
      return false;
    }
    z.goHome = true;
    z.target = 0;
    const l = z.lairD || 1;
    const v = z.def.speed;
    this.integrate(z, dt, ((c.lair.x - z.x) / l) * v, ((c.lair.z - z.z) / l) * v, this.humansCache);
    z.yaw = turn(z.yaw, Math.atan2(-(c.lair.x - z.x), -(c.lair.z - z.z)), dt * 4);
    z.anim = ZANIM.WALK;
    return true;
  },
};

export const triggers = {
  [ZTYPE.BOSS_SIGHTLESS](z, target, tx, ty, tz, dist) {
    const def = z.def;
    // close: both arms into the floor (the Abomination's slam, act 5)
    if (z.specialCd <= 0 && dist < 7) {
      this.windup(z, 0.9, 5, SOUND.BOSS_ROAR);
      return true;
    }
    // it screams at the roof, and the roof comes down (act 30)
    if (z.rockCd <= 0) {
      z.rockCd = def.fallRate;
      this.windup(z, FALL_WARN, 30, SOUND.SCREECHER_SCREAM);
      return true;
    }
    // badly hurt, once: what hears it comes
    if (!z.enraged && z.hp < z.maxHp * 0.5) {
      z.enraged = true;
      this.windup(z, 1.2, 31, SOUND.BOSS_ROAR);
      return true;
    }
    return false;
  },
};

export const acts = {
  30(z) {
    const g = this.g;
    for (const h of this.humansCache) {
      const s = h.state;
      if (Math.hypot(s.x - z.x, s.z - z.z) > 45) continue;
      const n = z.enraged ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const a = g.rng() * 6.283;
        const r = i ? 2.5 + g.rng() * 5 : 0.4;
        const [x, zz] = [s.x + s.vx * 0.8 + Math.cos(a) * r, s.z + s.vz * 0.8 + Math.sin(a) * r];
        if (!g.world.cave || g.world.cave.sdf(x, zz) < -0.5) this.roofFall(z, x, zz);
      }
    }
    g.emit(
      (w) => {
        w.u8(EVT.EXPLOSION);
        w.i16(qpos(z.x));
        w.i16(qpos(z.y));
        w.i16(qpos(z.z));
        w.u8(40);
        w.u8(1);
      },
      { x: z.x, z: z.z, r: 90 },
    );
    this.reel(z, z.def.screamReel); // (out of breath, its throat open: the window)
  },
  31(z) {
    const g = this.g;
    const n = Math.min(4, 1 + this.humansCache.length);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const [x, zz] = [z.x + Math.cos(a) * 24, z.z + Math.sin(a) * 24];
      if (g.world.cave && g.world.cave.sdf(x, zz) > -1.5) continue;
      this.spawn(ZTYPE.LISTENER, x, zz, { hpMul: 0.7 });
    }
  },
};

export const deaths = {
  [ZTYPE.BOSS_SIGHTLESS]() {
    this.g.deepSlain = true; // (it is not there again in this run)
    this.g.track?.deepSlain?.();
  },
};
