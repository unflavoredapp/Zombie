// Deterministic player simulation: movement, stamina and weapon state machine.
// The client runs this for prediction (and replays unacknowledged commands on reconciliation);
// the server runs the exact same code as the authority.
import { partsInHand, partsFx, magOf } from './attach.js';
import {
  WATER_LEVEL,
  BTN,
  CMD_DT,
  PLAYER_RADIUS,
  STEP_HEIGHT,
  EYE_HEIGHT_PRONE,
  PLAYER_PRONE_HEIGHT,
  PRONE,
  PRONE_SPEED,
  PLAYER_HEIGHT,
  PLAYER_CROUCH_HEIGHT,
  EYE_HEIGHT,
  EYE_HEIGHT_CROUCH,
  WALK_SPEED,
  SPRINT_SPEED,
  CROUCH_SPEED,
  MATCH_CROUCH_SPEED,
  ZOMBIE_PLAYER_SPEED,
  GRAVITY,
  JUMP_VELOCITY,
  GROUND_ACCEL,
  AIR_ACCEL,
  FRICTION,
  STAMINA_MAX,
  STAMINA_DRAIN,
  STAMINA_REGEN_DELAY,
  STAMINA_JUMP_COST,
  SHOVE_PRESS,
  SHOVE_HOLD,
  SHOVE_SLIP,
  PIN_FACE,
  BLIND_SPEED,
  SHAKE_MIN,
  SHAKE_GAIN,
  SHAKE_CAP,
  SHAKE_SLIP,
  SLOT_THROW,
  SLOT_BUILD,
  SLOT_MELEE,
  SLOT_PRIMARY,
  SLOT_PISTOL,
  SLOT_RADIO,
  NUM_SLOTS,
  DOWN_CRAWL_SPEED,
  EYE_HEIGHT_DOWNED,
  GUN_CARRY_SPEED,
} from './constants.js';
import { ITEM, WEAPONS, CLAWS, FIT, fitBits, DOT_SPREAD, LASER_SPREAD } from './defs.js';
import { groundAt, resolveBody, deepWaterAt, footprintContains } from './collision.js';
import { mulberry32 } from './rng.js';
import { rideStep, rideCarry } from './fair.js';
import { ropeStep, ROPE_HANDS } from './ropes.js';
import { cartStep, cartCarry, CART_PUMP, LEVER_HANDS } from './handcar.js';
import { driveStep, DRIVE_HANDS } from './vehicles.js';
import { diving, submerged, diveTop, DIVE_BREATH, DIVE_TANK, DIVE_REST, DIVE_RISE, swimming, waterFloor, wadeDepth, riverCurrent, SWIM_HANDS, SWIM_SPEED, SWIM_FAST, SWIM_DOWNED, SWIM_ACCEL, SWIM_DRAG, SWIM_TREAD, SWIM_DRAIN, WADE_FROM, WADE_SLOW, CROUCH_WADE, SWIM_DEPTH } from './swim.js';
import { perkMods } from './progress.js';
import { DRAG } from './roles.js';
import { simNunchaku } from './nunchaku.js';
import { spendStamina, recoverStamina } from './stamina.js';

// the state itself, and copying, comparing, rounding and fingerprinting it (shared/playerstate.js)
export { createPlayerState, copyPlayerState, samePlayerState, snapPlayerState, hashPlayerState } from './playerstate.js';

export function eyeHeight(s) {
  return s.downed ? EYE_HEIGHT_DOWNED : s.crouch === PRONE ? EYE_HEIGHT_PRONE : s.crouch ? EYE_HEIGHT_CROUCH : EYE_HEIGHT;
}

// the item in hand (ITEM.WALKIE for the walkie-talkie slot, which holds nothing of its own)
export function currentWeapon(s) {
  if (s.zombie) return 0;
  if (s.slot === SLOT_RADIO) return ITEM.WALKIE;
  return s.weapons[s.slot] || 0;
}

export function canSelectSlot(s, slot) {
  if (s.zombie) return slot === SLOT_MELEE;
  if (slot === SLOT_RADIO) return true; // every survivor's walkie-talkie: down, it is how you call for help
  if (s.downed) return slot === SLOT_PISTOL && s.weapons[SLOT_PISTOL] !== 0;
  if (slot === SLOT_THROW) return s.weapons[SLOT_THROW] !== 0 && s.throwCount > 0;
  if (slot === SLOT_BUILD) return true; // build mode works with bare hands too (hammer optional)
  return s.weapons[slot] !== 0;
}

// Keying the walkie-talkie: it in hand and the fire button held (not while both arms are round the mounted gun, nor
// with an item being used in the hands). Voice then goes out to every survivor at any distance (the server lists
// who is on the air, PLF.ON_AIR), and they hear the static of it.
export function radioKeyed(s) {
  return !s.zombie && !s.hmg && !s.pet && !s.using && s.slot === SLOT_RADIO && (s.lastBtn & BTN.ATTACK) !== 0;
}

// ---------------------------------------------------------------- where a round goes
// s.recoil is the gun's heat: a round adds one (0.8 with Steady Grip), up to HEAT_MAX, and it cools HEAT_COOL a
// second from the moment the trigger is let go - so a burst of three is settled a third of a second later, and a
// whole magazine in just over one. Two things come of it, both worked out here for the server and for the client's
// prediction, view and crosshair alike:
//   - the cone (shotSpread): the gun's own spread, more of it for moving, and a bloom of up to BLOOM x the gun's
//     spread that the first rounds of a burst hardly have (it grows as heat ^ 1.5). Crouching and the sights tighten
//     all of it.
//   - the climb (shotClimb): how far over the aim the round goes. It grows the same way for CLIMB_FULL rounds and
//     stays there; the sights halve it. The client lifts the view by exactly this (Game.viewClimb), so a round goes
//     where the sights or the crosshair are when it is fired, and pulling the view down holds a burst on its mark.
export const HEAT_MAX = 10;
export const HEAT_COOL = 9;
export const BLOOM = 2.5;
export const CLIMB = 0.3; // x the gun's recoil a round, at full climb
export const CLIMB_FULL = 8;
export const AIM_SPREAD = 0.35; // the sights: x the cone
export const AIM_CLIMB = 0.5; // ...and x the climb
export const CROUCH_SPREAD = 0.7;
export const PRONE_SPREAD = 0.5;
export const AIR_SPREAD = 0.05;
const SPRINT_OUT = 0.14; // s from a run to the first round, in a match
const MATCH_UNLOCK = 15; // stamina at which somebody out of breath can run again, in a match

// is the survivor behind the sights with these buttons held (as simulatePlayer judges it)
export function aimingWith(s, buttons) {
  const def = WEAPONS[currentWeapon(s)];
  return !s.hmg && !s.pet && !!(buttons & BTN.ALT) && !!def && !def.melee && s.reloadT <= 0 && s.switchT <= 0; // (not with the cat in their arms)
}

// the cone of the next shot: its half-angle (radians)
export function shotSpread(s, def, aiming) {
  const on = partsInHand(s), fx = on ? partsFx(on, s.crouch === PRONE) : null; // (what is on the gun: attach.js)
  const sp = Math.hypot(s.vx, s.vz);
  const heat = Math.min(s.recoil, HEAT_MAX) / HEAT_MAX;
  let spread = def.spread * (1 + BLOOM * heat * Math.sqrt(heat)) + def.moveSpread * Math.min(1.6, sp / WALK_SPEED) * (fx ? fx.move : 1);
  if (def.hipSpread && !aiming) spread += def.hipSpread; // (a scoped rifle is no use without its scope)
  if (fx) spread *= aiming ? fx.aim : fx.hip;
  if (!s.onGround) spread += AIR_SPREAD;
  if (s.crouch) spread *= s.crouch === PRONE ? PRONE_SPREAD : CROUCH_SPREAD;
  if (aiming) spread *= AIM_SPREAD;
  // (a red dot, a laser: defs/mods.js)
  const fit = s.fit ? fitBits(s) : 0;
  if (fit & FIT.DOT && aiming) spread *= DOT_SPREAD;
  if (fit & FIT.LASER && !aiming) spread *= LASER_SPREAD;
  return spread;
}

// how far above the aim the next shot goes (radians)
export function shotClimb(s, def, aiming) {
  const r = Math.min(s.recoil, CLIMB_FULL);
  return def.recoil * CLIMB * r * Math.sqrt(r / CLIMB_FULL) * (aiming ? AIM_CLIMB : 1) * (s.parts ? partsFx(partsInHand(s), s.crouch === PRONE).kick : 1);
}

// ...and how far to the side of it: a held gun wanders, right and left again as the magazine goes, each gun in its own way and the same way
// every time, so that it can be learnt and held. Like the climb, the view goes with it: the round is always where the sights are
export const SIDE = 0.3; // x the climb it would have
export function shotSide(s, def, aiming) {
  if (!s.recoil) return 0;
  const n = (def.mag || 0) - (s.mags[def.slot] || 0);
  return shotClimb(s, def, aiming) * SIDE * (Math.sin(n * 0.52 + def.damage) + 0.45 * Math.sin(n * 0.23 + def.damage * 2));
}

// Deterministic pellet directions. Writes [dx,dy,dz,...] into out, returns pellet count.
export function shotDirections(yaw, pitch, recoilPitch, spread, pellets, seed, out) {
  const rnd = mulberry32(seed * 2654435761);
  const p0 = pitch + recoilPitch;
  for (let i = 0; i < pellets; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * spread;
    const yw = yaw + Math.cos(a) * r;
    const pt = p0 + Math.sin(a) * r;
    const cp = Math.cos(pt);
    out[i * 3] = -Math.sin(yw) * cp;
    out[i * 3 + 1] = Math.sin(pt);
    out[i * 3 + 2] = -Math.cos(yw) * cp;
  }
  return pellets;
}

export const DRAW_TIME = 0.42; // a weapon being brought out, before it can be used

// The item being used goes away unfinished, and the weapon in hand comes back out as from a switch
function putAwayItem(s, events) {
  s.using = 0;
  s.switchT = DRAW_TIME;
  if (events) events.push({ type: 'use_cancel' });
}

// Simulate one command (fixed CMD_DT). events: array to push {type,...} into (may be null).
// cmd = { seq, buttons, yaw, pitch, slot (255 = no change) }
// The command goes through the steps below in this order, each one a function of its own: the weapon asked for,
// what the body is in (a ride, a handcar, a vehicle, a seat, the water), stamina and pace, the shove meter, the
// steering, a jump, the move through the world, and last whatever the hands hold.
export function simulatePlayer(s, cmd, world, events, dt = CMD_DT) {
  let b = cmd.buttons;
  let pressed = b & ~s.lastBtn;
  // how fast the view turned this command (a crawler on the face is shaken off by it)
  const dyaw = cmd.yaw - s.yaw;
  const turn = Math.hypot(Math.atan2(Math.sin(dyaw), Math.cos(dyaw)), cmd.pitch - s.pitch) / dt;
  s.yaw = cmd.yaw;
  s.pitch = cmd.pitch;
  switchSlot(s, cmd.slot, events);

  // ------------------------------------------------ movement
  // in a seat of a ride the body goes where the seat does (fair.js): nothing below moves it, and it is put there
  // once the command is through
  const riding = s.ride !== 0 && rideStep(s, pressed, world, events);
  // ...and on a handcar where the car does (handcar.js). Working its lever takes both hands: the weapon in them
  // does nothing while they do
  const carted = s.cart !== 0 ? cartStep(s, b, pressed, world, events, dt) : 0;
  if (carted === CART_PUMP) {
    b &= ~LEVER_HANDS;
    pressed &= ~LEVER_HANDS;
  }
  // ...and on a rope down one of the cave's shafts up or down it (ropes.js): moving, both hands are on it
  const roped = s.rope !== 0 ? ropeStep(s, b, world, events, dt) : 0;
  if (roped === 2) {
    b &= ~ROPE_HANDS;
    pressed &= ~ROPE_HANDS;
  }
  // at the wheel of a vehicle (vehicles.js): the command drives it, and the body is where it is
  if (s.drive !== 0 && driveStep(s, b, world, events, dt)) return handsOnWheel(s, cmd, events, dt);
  // carried in one: the seat has them (the server puts them in it, wherever it goes). Their hands are their own
  const seated = s.pass !== 0 && !s.zombie && !s.downed && !s.pulled && !s.pinned;
  if (s.pass !== 0 && !seated) s.pass = s.passN = 0; // (pulled out of it, or down: the server puts the body beside it)
  const sx0 = s.x;
  const sy0 = s.y;
  const sz0 = s.z;
  // afloat in the lake or a pond (swim.js): both hands are swimming, and nothing in them works
  const swim = !riding && !carted && !seated && !roped && swimming(world, s);
  const sea = swim && !!world.ocean; // (off Pelican Rock one treads water with the gun up: nothing is taken out of the hands, and nobody tires)
  if (swim && !sea) {
    // (in the cave's still water one hand is free for a blade: what lives in it comes for a swimmer)
    const hands = world.cave && WEAPONS[currentWeapon(s)]?.melee ? BTN.RELOAD : SWIM_HANDS;
    b &= ~hands;
    pressed &= ~hands;
  }
  if (s.downed && world.arena) {
    // (hit down in Lockdown: they crawl, and that is all)
    const hands = BTN.ATTACK | BTN.ALT | BTN.RELOAD | BTN.JUMP;
    b &= ~hands;
    pressed &= ~hands;
  }
  const wade = swim || s.zombie ? 0 : wadeDepth(world, s.x, s.y, s.z);
  // (a crawler on the face blinds them but leaves them their feet: they stumble on, slowed)
  const face = s.pinned === PIN_FACE && !s.zombie;
  const disabled = (s.pinned && !face) || s.stunT > 0 || riding || carted || seated || !!roped;
  // the way the keys ask to go, on the ground (wx, wz: a unit vector, or none)
  let fwd = 0;
  let right = 0;
  if (!disabled) {
    if (b & BTN.FWD) fwd += 1;
    if (b & BTN.BACK) fwd -= 1;
    if (b & BTN.RIGHT) right += 1;
    if (b & BTN.LEFT) right -= 1;
  }
  const sy = Math.sin(s.yaw);
  const cy = Math.cos(s.yaw);
  let wx = -sy * fwd + cy * right;
  let wz = -cy * fwd - sy * right;
  const wl = Math.hypot(wx, wz);
  if (wl > 0) {
    wx /= wl;
    wz /= wl;
  }
  // (in one of the cave's crawls there is no standing up: cave/shape.js lowAt)
  const crawl = !!world.cave && !swim && !roped && world.cave.lowAt(s.x, s.z) && s.y - world.heightAt(s.x, s.z) < 1;
  const low = !!world.mine?.lowAt && !swim && !roped && s.y < world.arena.level - 3 && world.mine.lowAt(s.x, s.z); // (a cave's low places)
  // (nor in a match's air ducts, once in one)
  const duct = s.crouch && world.arena?.lowAt && world.arena.lowAt(s.x, s.z);
  // (in a match: nor where there is no room over them to stand up in, nor half way through a window)
  const under = !!world.arena && !!s.crouch && !s.downed && (!fits(world, s.x, s.y, s.z, PLAYER_HEIGHT) || tucks(s, world));
  s.crouch = !s.zombie && (s.downed || crawl || low || duct || under || (b & BTN.CROUCH && !disabled && !swim && wade < CROUCH_WADE)) ? 1 : 0; // (never ducking the eyes under the water)
  // flat on the ground: on their feet and free to, and not out of a slide
  if (!s.zombie && !s.downed && !crawl && b & BTN.PRONE && !disabled && !swim && !face && wade < CROUCH_WADE * 0.5 && s.onGround && s.slideT <= 0 && !s.hmg && !s.pet && !s.drag) s.crouch = PRONE;
  const weapon = currentWeapon(s);
  const wdef = WEAPONS[weapon];
  const aiming = aimingWith(s, b);
  const moving = wl > 0;
  const pm = perkMods(s.zombie ? 0 : s.perks);
  const sprint = stepStamina(world, s, b, fwd, moving, swim && !sea, aiming, face, pm, events, dt);
  const ran = s.sprinting; // (as of the last command)
  s.sprinting = sprint && moving ? 1 : 0;
  const wishSpeed = paceOf(s, sprint, swim, wade, aiming, face, moving, pm, !!world.arena) * (sea ? SEA_PACE : 1);

  if (s.stunT > 0) s.stunT -= dt;
  if (s.leapCd > 0) s.leapCd -= dt;
  // a screecher screamed right by them: both hands are over their ears until it lets up (the server sets it)
  const ears = s.ears > 0 && !s.zombie;
  if (s.ears > 0) s.ears = Math.max(0, s.ears - dt);
  const pinned = s.pinned && !s.zombie;
  stepShove(s, cmd.buttons, face, pinned, turn, events, dt);

  stepSlide(s, b, pressed, ran, disabled || swim || wade > WADE_FROM || s.downed || s.burning || s.hmg || s.pet || s.drag || s.pulled || s.pinned || s.zombie, pm, events, dt);
  if (s.slideT > 0 && s.onGround) slide(s, wx, wz, dt);
  else steer(s, wx, wz, wishSpeed, moving, swim, !!world.arena, dt);
  // an admin with noclip on flies through the world: no jump, no gravity, no colliders (moveNoclip)
  const clipping = s.noclip && !s.zombie && !riding && !carted && !seated;
  if (clipping) {
    moveNoclip(s, b, world, dt);
  } else {
    // jumping / zombie leap (not afloat: there is nothing to push off)
    if (!disabled && !face && !s.pulled && !s.downed && !swim && s.crouch !== PRONE) {
      // (in a match: at a sprint one goes over what is no higher than the hip without being asked)
      const over = world.arena && !s.zombie && !s.burning && fwd > 0;
      if (over && s.sprinting && s.onGround && !(b & BTN.JUMP)) vault(s, world, wx, wz, events, world.ocean ? SILL : 1.05);
      if (!(over && b & BTN.JUMP && (pressed & BTN.JUMP || !s.onGround) && vault(s, world, wx, wz, events)) && s.onGround) jumpOrLeap(s, b, pressed, sy, cy, events);
    }
    // (out of the sea on to whatever is low enough to be reached from it: a rock, a step, a jetty)
    if (sea && !disabled && !s.downed && fwd > 0) vault(s, world, wx, wz, events, ASHORE);
    if (swim && world.cave && diving(world, s)) dive(s, world, b, fwd, moving, dt);
    else {
      if (world.ocean && !s.onGround && s.vy < -6) glide(s, world, moving ? wx : 0, moving ? wz : 0, dt);
      moveBody(s, world, swim, riding, carted, events, dt);
    }
  }
  if (riding) rideCarry(s, world);
  else if (carted) cartCarry(s, world);
  else if (seated || roped) {
    s.x = sx0;
    s.y = sy0;
    s.z = sz0;
    s.vx = s.vy = s.vz = 0;
    s.onGround = 1;
  }

  // both hands on the leaper (pinned), or over the ears: an item in them is put away and a reload let go of
  if (pinned || ears) {
    if (s.using) putAwayItem(s, events);
    s.reloadT = 0;
    s.recoil = 0;
  }
  // both arms round the mounted gun or the cat, both hands shoving a leaper off or over the ears: no weapon goes off, reloads, throws
  // or swings (the clocks run on). The fire button with the cat in their arms strokes it, which is the server's
  // business (Cats.update), not this
  if (s.hmg || s.pet || pinned || ears) {
    if (s.switchT > 0) s.switchT -= dt;
    if (s.cooldown > 0) s.cooldown -= dt;
    s.lastBtn = cmd.buttons;
    return s;
  }

  stepWeapons(s, cmd, b, pressed, weapon, wdef, aiming, pm, events, dt);
  s.lastBtn = cmd.buttons; // (as held: hands that come off the lever onto a trigger held down have not clicked it)
  return s;
}

// ------------------------------------------------ slot switching
// The weapon slot the command asks for (255: none). Asking for a weapon puts away the item being used, and lets go
// of the mounted gun or the cat in their arms; then whatever the state allows in the hands is put there.
function switchSlot(s, slot, events) {
  if (s.using && slot !== 255) putAwayItem(s, events);
  if (slot !== 255 && slot !== s.slot && slot < NUM_SLOTS && canSelectSlot(s, slot)) {
    s.slot = slot;
    s.switchT = s.zombie ? 0.1 : DRAW_TIME;
    s.reloadT = 0;
    s.recoil = 0;
    if (events) events.push({ type: 'switch', slot: s.slot });
  }
  // carrying the mounted gun: reaching for any weapon lets go of it, and it drops where they stand (the server puts
  // it there: the event). The switch above goes ahead
  if (s.hmg && slot !== 255 && slot < NUM_SLOTS) {
    s.hmg = 0;
    if (events) events.push({ type: 'gun_drop' });
  }
  // ...and so does the cat in their arms, which is set down at their feet (the server: 'cat_drop')
  if (s.pet && slot !== 255 && slot < NUM_SLOTS) {
    s.pet = 0;
    if (events) events.push({ type: 'cat_drop' });
  }
  if (s.zombie) s.slot = SLOT_MELEE;
  if (s.downed && s.slot !== SLOT_PISTOL && s.slot !== SLOT_RADIO && s.weapons[SLOT_PISTOL]) {
    s.slot = SLOT_PISTOL;
    s.switchT = 0.3;
    s.reloadT = 0;
  }
  // lost the item in the active slot (dropped / used up)
  if (!s.zombie && !s.downed && s.slot !== SLOT_BUILD && !canSelectSlot(s, s.slot)) {
    s.slot = s.weapons[SLOT_PRIMARY] ? SLOT_PRIMARY : s.weapons[SLOT_PISTOL] ? SLOT_PISTOL : SLOT_MELEE;
    s.switchT = DRAW_TIME;
    s.reloadT = 0;
  }
}

// At the wheel (driveStep has moved the vehicle and them with it): both hands are on the bars or the wheel, so
// nothing in them works, and only the clocks run on. The rest of the command is over.
function handsOnWheel(s, cmd, events, dt) {
  if (s.using) putAwayItem(s, events);
  s.reloadT = 0;
  s.recoil = 0;
  if (s.stunT > 0) s.stunT -= dt;
  if (s.ears > 0) s.ears = Math.max(0, s.ears - dt);
  if (s.leapCd > 0) s.leapCd -= dt;
  if (s.switchT > 0) s.switchT -= dt;
  if (s.cooldown > 0) s.cooldown -= dt;
  s.shove = 0;
  s.lastBtn = cmd.buttons & ~DRIVE_HANDS;
  return s;
}

// ------------------------------------------------ stamina and pace
// Stamina for this command: drained by sprinting (and by any swimming), won back after STAMINA_REGEN_DELAY standing
// easy. -> whether they sprint (1 / 0)
function stepStamina(world, s, b, fwd, moving, swim, aiming, face, pm, events, dt) {
  let sprint = 0;
  if (s.zombie) {
    s.stamina = STAMINA_MAX;
    s.exhausted = 0;
  } else if (swim) {
    // in deep water stamina only goes: treading water, swimming, hard strokes at the sprinting rate. Run out and the
    // survivor is exhausted and drowning (the server: Game.updatePlayers) until their feet find the bottom again
    sprint = b & BTN.SPRINT && fwd > 0 && !s.exhausted && s.stamina > 0 && !s.downed ? 1 : 0;
    if (world.cave) {
      // the cave's still water: a breath under it, and the head out to win it back (swim.js)
      if (submerged(world, s)) s.stamina -= ((sprint && moving ? 1.6 : 1) * 100 * dt * pm.swimDrain) / (DIVE_BREATH * (s.tank ? DIVE_TANK : 1));
      else {
        s.stamina = Math.min(STAMINA_MAX, s.stamina + DIVE_REST * dt);
        if (s.stamina > 25) s.exhausted = 0;
      }
    } else s.stamina -= (sprint && moving ? STAMINA_DRAIN * pm.staminaDrain : (moving ? SWIM_DRAIN : SWIM_TREAD) * pm.swimDrain) * dt;
    s.staminaDelay = STAMINA_REGEN_DELAY;
    if (s.stamina <= 0) {
      s.stamina = 0;
      if (!s.exhausted && events) events.push({ type: 'exhausted' });
      s.exhausted = 1;
    }
  } else {
    const gun = world.arena && !s.zombie && WEAPONS[currentWeapon(s)] && !WEAPONS[currentWeapon(s)].melee;
    sprint = b & BTN.SPRINT && fwd > 0 && !s.crouch && !s.exhausted && s.stamina > 0 && !aiming && !s.downed && !face && !(gun && b & BTN.ATTACK) ? 1 : 0;
    if (sprint && moving && gun) s.cooldown = Math.max(s.cooldown, SPRINT_OUT); // (the gun comes up before it goes off)
    if (sprint && moving) spendStamina(s, STAMINA_DRAIN * pm.staminaDrain * dt, events);
    else recoverStamina(s, dt, world.arena ? MATCH_UNLOCK : undefined);
  }
  return sprint;
}

// the speed (m/s) they are trying to go at: their gait, then everything that slows it
function paceOf(s, sprint, swim, wade, aiming, face, moving, pm, match = false) {
  let wishSpeed = s.zombie ? ZOMBIE_PLAYER_SPEED : s.downed ? DOWN_CRAWL_SPEED : sprint ? SPRINT_SPEED * pm.sprint : s.crouch === PRONE ? PRONE_SPEED : s.crouch ? (match ? MATCH_CROUCH_SPEED : CROUCH_SPEED) : WALK_SPEED;
  if (swim) wishSpeed = s.downed ? SWIM_DOWNED : (sprint ? SWIM_FAST : SWIM_SPEED) * pm.swim;
  else if (wade > WADE_FROM) wishSpeed *= 1 - WADE_SLOW * Math.min(1, (wade - WADE_FROM) / (SWIM_DEPTH - WADE_FROM)); // wading in deeper
  if (aiming) wishSpeed *= 0.62;
  if (s.hmg) wishSpeed *= GUN_CARRY_SPEED;
  if (s.drag) wishSpeed *= DRAG.pace;
  if (face) wishSpeed *= BLIND_SPEED;
  if (!moving) wishSpeed = 0;
  return wishSpeed;
}

// Pinned by a leaper: both hands on it, shoving (SHOVE_*). Every press counts at once (the event: the client's early
// presses go into the first command they act in, inputbuffer.js); full, the server throws it off (Zombies.throwOff).
// A crawler on the face is shaken off instead (SHAKE_*): each fifth of the meter is a jolt (the 'shove' event).
// buttons: the command's, as held (not what the lever or the water leaves the hands)
function stepShove(s, buttons, face, pinned, turn, events, dt) {
  if (face) {
    const m0 = s.shove;
    if (turn > SHAKE_MIN) s.shove = Math.min(1, s.shove + SHAKE_GAIN * Math.min(turn - SHAKE_MIN, SHAKE_CAP) * dt);
    else s.shove = Math.max(0, s.shove - SHAKE_SLIP * dt);
    if (events && Math.floor(s.shove * 5) > Math.floor(m0 * 5)) events.push({ type: 'shove', v: s.shove });
  } else if (pinned) {
    if (buttons & BTN.JUMP & ~s.lastBtn) {
      s.shove = Math.min(1, s.shove + SHOVE_PRESS);
      if (events) events.push({ type: 'shove', v: s.shove });
    } else if (buttons & BTN.JUMP) s.shove = Math.min(1, s.shove + SHOVE_HOLD * dt);
    else s.shove = Math.max(0, s.shove - SHOVE_SLIP * dt);
  } else s.shove = 0;
}

// ------------------------------------------------ the body
// A slide: crouch pressed at a run. It goes off faster than they ran, low, and is spent in SLIDE.time; a jump out of it keeps its
// speed, standing up ends it, and there is no other for a moment
const QUICK = { ground: 15, friction: 9, air: 3 };
export const SLIDE = { time: 0.75, speed: 9.4, slow: 6.4, turn: 7, cost: 9, wait: 0.55, from: 5.6 };
function stepSlide(s, b, pressed, ran, barred, pm, events, dt) {
  if (s.slideT < 0) s.slideT = Math.min(0, s.slideT + dt);
  else if (s.slideT > 0) {
    s.slideT -= dt;
    if (s.slideT <= 0 || barred || !(b & BTN.CROUCH) || !s.onGround) s.slideT = -SLIDE.wait;
  } else if (pressed & BTN.CROUCH && ran && !barred && s.onGround && s.stamina >= SLIDE.cost) {
    const v = Math.hypot(s.vx, s.vz);
    if (v < SLIDE.from) return;
    s.slideT = SLIDE.time;
    const k = Math.max(1, (SLIDE.speed * Math.min(1.15, pm.sprint)) / v);
    s.vx *= k;
    s.vz *= k;
    spendStamina(s, SLIDE.cost, events);
    if (events) events.push({ type: 'slide' });
  }
}
function slide(s, wx, wz, dt) {
  const v = Math.hypot(s.vx, s.vz);
  if (v < 0.1) return;
  const ns = Math.max(2, v - SLIDE.slow * dt);
  const x = s.vx + wx * SLIDE.turn * dt;
  const z = s.vz + wz * SLIDE.turn * dt;
  const l = Math.hypot(x, z) || 1;
  s.vx = (x / l) * ns;
  s.vz = (z / l) * ns;
}

// The velocity: dragged by a roper's tongue towards it, or friction and acceleration on the ground (or in the water)
// towards wishSpeed along (wx, wz), or a little steering in the air
// quick: in a match everybody starts, stops and turns sharper, and has more say in the air
function steer(s, wx, wz, wishSpeed, moving, swim, quick, dt) {
  if (s.pulled) {
    const dx = s.pullX - s.x;
    const dz = s.pullZ - s.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.3) {
      s.vx = (dx / d) * 4.4;
      s.vz = (dz / d) * 4.4;
    } else {
      s.vx = 0;
      s.vz = 0;
    }
  } else if (s.onGround) {
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 0) {
      const drop = Math.max(sp, 1.6) * (swim ? SWIM_DRAG : quick ? QUICK.friction : FRICTION) * dt;
      const ns = Math.max(0, sp - drop);
      s.vx *= ns / sp;
      s.vz *= ns / sp;
    }
    const cur = s.vx * wx + s.vz * wz;
    const add = wishSpeed - cur;
    if (add > 0 && moving) {
      const acc = Math.min((swim ? SWIM_ACCEL : quick ? QUICK.ground : GROUND_ACCEL) * dt * wishSpeed, add);
      s.vx += acc * wx;
      s.vz += acc * wz;
    }
  } else if (moving) {
    const cur = s.vx * wx + s.vz * wz;
    const add = wishSpeed - cur;
    if (add > 0) {
      const acc = Math.min((quick ? QUICK.air : AIR_ACCEL) * dt * wishSpeed, add);
      s.vx += acc * wx;
      s.vz += acc * wz;
    }
  }
}

// On their feet and free to: a turned player's leap (ALT), or a jump (the press of it) - not while burning, and it
// costs a survivor stamina. sy, cy: the sine and cosine of their yaw
function jumpOrLeap(s, b, pressed, sy, cy, events) {
  if (s.zombie && b & BTN.ALT && s.leapCd <= 0) {
    const cp = Math.cos(Math.max(-0.2, s.pitch));
    s.vx = -sy * CLAWS.leapSpeed * cp;
    s.vz = -cy * CLAWS.leapSpeed * cp;
    s.vy = CLAWS.leapUp;
    s.onGround = 0;
    s.leapCd = CLAWS.leapCooldown;
    if (events) events.push({ type: 'leap' });
  } else if (pressed & BTN.JUMP && !s.burning && (s.zombie || s.stamina >= STAMINA_JUMP_COST)) {
    s.vy = JUMP_VELOCITY * (s.zombie ? 1.15 : 1);
    if (!s.zombie) {
      s.stamina -= STAMINA_JUMP_COST;
      s.staminaDelay = STAMINA_REGEN_DELAY;
    }
    s.onGround = 0;
    if (events) events.push({ type: 'jump' });
  }
}

// Up onto a ledge or over a low wall (in a match): jump at it going forward, or hold jump on the way past its edge. The hands
// do it: they go up just far enough to clear its top and on over it. Between VAULT.low (lower is a step) and VAULT.high over
// their feet, with room to be on it. All of it is in the speed they are given: there is nothing more to keep or to send
export const VAULT = { low: 0.5, high: 1.4, reach: 0.4, over: 0.14, speed: 3.6, cost: 5 };
const SILL = 1.25; // (on Pelican Rock a window's sill is no more than that, and gone over at a run)
const ASHORE = 2.4; // m over the feet of somebody afloat: about one over the water
const SEA_PACE = 1.25;
const _vault = { x: 0, y: 0, z: 0 };
function vault(s, world, wx, wz, events, high = VAULT.high) {
  const at = PLAYER_RADIUS + VAULT.reach;
  const x = s.x + wx * at;
  const z = s.z + wz * at;
  const top = groundAt(world, x, z, s.y + Math.max(high, VAULT.high) - STEP_HEIGHT, 0.05);
  const up = top - s.y;
  if (up < VAULT.low || up > high) return false;
  const vy = Math.sqrt(2 * GRAVITY * (up + VAULT.over));
  if (s.vy >= vy - 0.4) return false; // (on the way up already, and far enough)
  // room for them on top, crouched at least; and nothing over their head on the way
  _vault.x = x;
  _vault.y = top + 0.02;
  _vault.z = z;
  resolveBody(world, _vault, PLAYER_RADIUS * 0.6, PLAYER_CROUCH_HEIGHT);
  if (Math.hypot(_vault.x - x, _vault.z - z) > 0.12) return false;
  if (s.stamina < VAULT.cost) return false;
  s.stamina -= VAULT.cost;
  s.staminaDelay = STAMINA_REGEN_DELAY;
  s.vy = vy;
  const v = Math.max(VAULT.speed, Math.min(SPRINT_SPEED, Math.hypot(s.vx, s.vz)));
  s.vx = wx * v;
  s.vz = wz * v;
  s.onGround = 0;
  s.slideT = Math.min(s.slideT, 0);
  if (events) events.push({ type: 'vault' });
  return true;
}

// Noclip: WASD on the flat, jump rises, crouch drops, sprint is faster. The map edge still holds them.
const NOCLIP_SPEED = 7;
const NOCLIP_FAST = 14;
function moveNoclip(s, b, world, dt) {
  let fwd = 0;
  let right = 0;
  if (b & BTN.FWD) fwd += 1;
  if (b & BTN.BACK) fwd -= 1;
  if (b & BTN.RIGHT) right += 1;
  if (b & BTN.LEFT) right -= 1;
  const len = Math.hypot(fwd, right);
  if (len > 0) {
    fwd /= len;
    right /= len;
  }
  const sy = Math.sin(s.yaw);
  const cy = Math.cos(s.yaw);
  const speed = b & BTN.SPRINT ? NOCLIP_FAST : NOCLIP_SPEED;
  s.vx = (-sy * fwd + cy * right) * speed;
  s.vz = (-cy * fwd - sy * right) * speed;
  s.vy = ((b & BTN.JUMP ? 1 : 0) - (b & BTN.CROUCH ? 1 : 0)) * speed;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  const lim = world.half - 3;
  if (s.x < -lim) s.x = -lim;
  if (s.x > lim) s.x = lim;
  if (s.z < -lim) s.z = -lim;
  if (s.z > lim) s.z = lim;
  if (s.y < -40) s.y = -40;
  if (s.y > 180) s.y = 180;
  s.crouch = 0;
  s.onGround = 0;
}

const _pos = { x: 0, y: 0, z: 0 };
// is there room at (x, y, z) for a body h tall?
const _fit = { x: 0, y: 0, z: 0 };
function fits(world, x, y, z, h) {
  _fit.x = x;
  _fit.y = y;
  _fit.z = z;
  resolveBody(world, _fit, PLAYER_RADIUS - 0.01, h);
  return Math.abs(_fit.x - x) + Math.abs(_fit.z - z) < 1e-6;
}
// on a sill: whatever is under them is no wider than a step, with a drop the way they are going and one behind them
function perched(s, world) {
  const v = Math.hypot(s.vx, s.vz);
  if (v < 0.4) return false;
  const x = s.vx / v, z = s.vz / v;
  return groundAt(world, s.x + x * 1.05, s.z + z * 1.05, s.y, 0.05) < s.y - 0.35 && groundAt(world, s.x - x * 0.6, s.z - z * 0.6, s.y, 0.05) < s.y - 0.35;
}
// in the air, on the way through an opening that only a crouched body gets through: the knees come up by themselves
const AHEAD = [0.017, 0.07, 0.14]; // s
function tucks(s, world) {
  if (s.onGround && !(world.ocean && perched(s, world))) return false;
  for (const t of AHEAD) {
    const x = s.x + s.vx * t, z = s.z + s.vz * t;
    if (!fits(world, x, s.y, z, PLAYER_HEIGHT) && fits(world, x, s.y, z, PLAYER_CROUCH_HEIGHT)) return true;
  }
  return false;
}
// the underside of the lowest thing over a body at (x, z) whose head is at `from`
const _over = [];
function ceilingAt(world, x, z, from, r) {
  let c0 = Infinity;
  for (const g of world.colliderGrids) for (const c of g.query(x, z, r, _over)) if (!(c.flags & 12) && c.y0 >= from && c.y0 < c0 && footprintContains(c, x, z, r)) c0 = c.y0;
  return c0;
}

// In the cave's deep water: no weight, up and down at will, the bed under and the roof over (swim.js)
function dive(s, world, b, fwd, moving, dt) {
  const under = submerged(world, s);
  let want = (b & BTN.JUMP ? DIVE_RISE : 0) - (b & BTN.CROUCH ? DIVE_RISE : 0);
  // (they swim where they look, once they are under or looking well down)
  if (!want && moving && fwd && (under || s.pitch < -0.45)) want = Math.sin(s.pitch) * fwd * 2.6;
  if (!want && !under) want = 0.6; // (at the surface they float back up to it)
  if (s.downed) want = 0.8;
  s.vy += (want - s.vy) * Math.min(1, dt * 7);
  _pos.x = s.x + s.vx * dt;
  _pos.y = s.y;
  _pos.z = s.z + s.vz * dt;
  const hit = resolveBody(world, _pos, PLAYER_RADIUS, 1.7, true);
  let y = s.y + s.vy * dt;
  let top = diveTop(world, s, _pos.x, _pos.z);
  // under a roof that comes down to the water there is no going on but by diving
  if (y > top + 0.12 && top < diveTop(world, s, s.x, s.z) - 0.02) {
    _pos.x = s.x;
    _pos.z = s.z;
    s.vx = s.vz = 0;
    top = diveTop(world, s, s.x, s.z);
  } else if (hit) {
    s.vx = (_pos.x - s.x) / dt;
    s.vz = (_pos.z - s.z) / dt;
  }
  if (y > top) {
    y = top;
    if (s.vy > 0) s.vy = 0;
  }
  const bed = groundAt(world, _pos.x, _pos.z, y, PLAYER_RADIUS * 0.7, true);
  if (y < bed + 0.03) {
    y = bed + 0.03;
    if (s.vy < 0) s.vy = 0;
  }
  s.x = _pos.x;
  s.y = y;
  s.z = _pos.z;
  s.onGround = 1; // (the water holds them: steered and slowed as afloat)
}

// Over the island (world.ocean) one falls a long way before the parachute opens by itself, CHUTE m over what is below; both ways down are steered,
// the first of them the faster
export const CHUTE = 46;
export const chuted = (s, world) => s.y - Math.max(world.heightAt(s.x, s.z), WATER_LEVEL) < CHUTE;
function glide(s, world, wx, wz, dt) {
  const open = chuted(s, world), v = open ? 9.5 : 19, k = Math.min(1, dt * (open ? 1.6 : 1.1));
  s.vx += (wx * v - s.vx) * k;
  s.vz += (wz * v - s.vz) * k;
  if (!open && s.vy < -34) s.vy += (-34 - s.vy) * Math.min(1, dt * 4);
}

// Gravity, then the move through the world for this command: the river's current, the colliders, the water's edge
// for whoever may not swim, the map's edge, and the ground (or the water's surface) under the feet
function moveBody(s, world, swim, riding, carted, events, dt) {
  s.vy -= GRAVITY * dt;
  // (over the battlefield whoever falls far opens a parachute: out of a helicopter, off a roof)
  if (world.front && s.vy < -9.5 && !(world.ocean && !chuted(s, world))) s.vy += (-7 - s.vy) * Math.min(1, dt * 7);
  const ox = s.x;
  const oz = s.z;
  if (world.arena && !s.zombie && !s.crouch && tucks(s, world)) s.crouch = 1;
  const height = s.crouch === PRONE ? PLAYER_PRONE_HEIGHT : s.crouch ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT;
  _pos.x = s.x + s.vx * dt;
  _pos.y = s.y;
  _pos.z = s.z + s.vz * dt;
  // afloat in the mainland's river the current carries them on top of their own stroke (swim.js)
  if (swim) {
    const cur = riverCurrent(world, s.x, s.z);
    if (cur) {
      _pos.x += cur[0] * dt;
      _pos.z += cur[1] * dt;
    }
  }
  const human = !s.zombie;
  const v0 = Math.hypot(s.vx, s.vz);
  const hit = resolveBody(world, _pos, PLAYER_RADIUS, height, human);
  // a survivor swims where the water is deep (below); a turned one, like the rest of the dead, stops at its edge, and
  // so does one carrying the mounted gun or the cat, which nobody swims with (they wade as far as their feet keep the
  // bottom)
  if ((!human && deepWaterAt(world, _pos.x, _pos.z, s.y, PLAYER_RADIUS * 0.7, human)) || ((s.hmg || s.pet) && waterFloor(world, s, _pos.x, _pos.z) > groundAt(world, _pos.x, _pos.z, s.y, PLAYER_RADIUS * 0.7, human))) {
    _pos.x = ox;
    _pos.z = oz;
    s.vx = 0;
    s.vz = 0;
  }
  const lim = world.half - 3; // (the world being played: the mainland is twice the island across)
  if (_pos.x < -lim) _pos.x = -lim;
  if (_pos.x > lim) _pos.x = lim;
  if (_pos.z < -lim) _pos.z = -lim;
  if (_pos.z > lim) _pos.z = lim;
  if (hit && s.onGround) {
    s.vx = (_pos.x - ox) / dt;
    s.vz = (_pos.z - oz) / dt;
    const v1 = Math.hypot(s.vx, s.vz);
    if (world.arena && v1 > v0) (s.vx *= v0 / v1), (s.vz *= v0 / v1); // (being pushed out of something throws nobody)
  }
  let ground = groundAt(world, _pos.x, _pos.z, s.y, PLAYER_RADIUS * 0.7, human);
  // ...and where the water is deeper than they stand it holds them up (swim.js): a floor at the float height
  const water = human && !riding && !carted ? waterFloor(world, s, _pos.x, _pos.z) : -Infinity;
  const afloat = water > ground;
  if (afloat) ground = water;
  let ny = s.y + s.vy * dt;
  const wasGround = s.onGround;
  if (world.arena && s.vy > 0) {
    const top = ceilingAt(world, _pos.x, _pos.z, s.y + height - 0.05, PLAYER_RADIUS * 0.7) - 0.02;
    if (ny + height > top) (ny = Math.max(s.y, top - height)), (s.vy = 0);
  }
  if (ny <= ground) {
    if (!wasGround && afloat) {
      if (s.vy < -3 && events) events.push({ type: 'splash', v: -s.vy }); // into the water: no fall hurts there
    } else if (!wasGround && s.vy < -9 && events) events.push({ type: 'land', v: -s.vy });
    ny = ground;
    s.vy = 0;
    s.onGround = 1;
  } else if (wasGround && s.vy <= 0 && ny - ground < 0.4) {
    ny = ground;
    s.vy = 0;
    s.onGround = 1;
  } else {
    s.onGround = 0;
  }
  s.x = _pos.x;
  s.y = ny;
  s.z = _pos.z;
}

// ------------------------------------------------ weapons
// Whatever is in the hands for this command: the clocks, then an item being used, the claws, the throw, the
// nunchucks' moveset, a melee swing or a gun. b / pressed: the buttons the hands are free for (held / just pressed)
function stepWeapons(s, cmd, b, pressed, weapon, wdef, aiming, pm, events, dt) {
  if (s.switchT > 0) s.switchT -= dt;
  const cd0 = s.cooldown;
  if (s.cooldown > 0) s.cooldown -= dt;
  const attack = b & BTN.ATTACK;
  const attackPressed = pressed & BTN.ATTACK;

  if (s.using) {
    // The hands are busy with an item (Game.useItem) and nothing in them goes off: no shot, swing, throw or reload.
    // A click puts the item away and brings the weapon back out instead, and that click is not a shot. A button
    // held down since before the item came out is not a click.
    s.reloadT = 0;
    s.recoil = 0;
    if (attackPressed) putAwayItem(s, events);
  } else if (s.zombie) {
    if ((attack || attackPressed) && s.cooldown <= 0 && s.switchT <= 0) {
      s.cooldown = CLAWS.rate;
      s.fireCount = (s.fireCount + 1) & 255;
      if (events) events.push({ type: 'melee', weapon: 0, heavy: false });
    }
  } else if (s.downed && s.slot !== SLOT_PISTOL) {
    // downed without a pistol: nothing to do but wait
  } else if (s.slot === SLOT_BUILD) {
    // build mode: placement is a discrete action
  } else if (s.slot === SLOT_THROW) {
    if (attackPressed && s.cooldown <= 0 && s.switchT <= 0 && s.throwCount > 0) {
      s.cooldown = 1.1;
      s.throwCount--;
      s.fireCount = (s.fireCount + 1) & 255;
      if (events) events.push({ type: 'throw', item: s.weapons[SLOT_THROW] });
    }
  } else if (wdef && wdef.nunchaku) {
    // a moveset: combos, blows that land a set time into a move, a heavy attack that is wound up (shared/nunchaku.js).
    // Its combo step, its window and its wind-up ride in recoil, cooldown (below zero) and reloadT
    simNunchaku(s, b, cd0, weapon, events, dt);
  } else if (wdef && wdef.melee) {
    const alt = b & BTN.ALT;
    if ((attack || alt) && s.cooldown <= 0 && s.switchT <= 0) {
      const heavy = !attack && !!alt;
      s.cooldown = heavy ? wdef.altRate : wdef.rate;
      s.fireCount = (s.fireCount + 1) & 255;
      if (events) events.push({ type: 'melee', weapon, heavy });
    }
  } else if (wdef) {
    stepGun(s, cmd, attack, attackPressed, pressed, weapon, wdef, aiming, pm, events, dt);
  }
}

// A gun in the hands: the reload under way, a reload asked for (or an empty magazine's trigger pull), a shot, a dry
// click; and the heat (s.recoil) cooling while the trigger is let go
function stepGun(s, cmd, attack, attackPressed, pressed, weapon, wdef, aiming, pm, events, dt) {
  const mi = s.slot === SLOT_PRIMARY ? 0 : 1;
  const on = partsInHand(s), full = magOf(wdef, on);
  // reload progress
  if (s.reloadT > 0) {
    if (wdef.reloadEach && attackPressed && s.mags[mi] > 0) {
      s.reloadT = 0; // interrupt shotgun reload to shoot
    } else {
      s.reloadT -= dt;
      if (s.reloadT <= 0) {
        s.reloadT = 0;
        finishReload(s, wdef, mi, pm, events);
      }
    }
  }
  // an empty magazine reloads on the next trigger pull; autoReload weapons (crossbow) re-cock on their own
  const wantReload = (pressed & BTN.RELOAD) || (s.mags[mi] === 0 && (attackPressed || (wdef.autoReload && s.cooldown <= 0)));
  if (wantReload && s.reloadT <= 0 && s.switchT <= 0 && s.mags[mi] < full && s.ammo[wdef.ammo] > 0) {
    s.reloadT = wdef.reload * pm.reload * partsFx(on).reload;
    s.recoil = 0;
    if (events) events.push({ type: 'reload', each: !!wdef.reloadEach, time: s.reloadT });
  } else if ((wdef.auto ? attack : attackPressed) && s.cooldown <= 0 && s.switchT <= 0 && s.reloadT <= 0) {
    if (s.mags[mi] > 0) fireRound(s, cmd, mi, weapon, wdef, aiming, pm, events);
    else if (attackPressed) {
      s.cooldown = 0.25;
      if (events) events.push({ type: 'dry' });
    }
  }
  if (!attack && s.recoil > 0) s.recoil = Math.max(0, s.recoil - dt * HEAT_COOL);
}

// The reload's clock has run out: a whole magazine goes in from the reserve, or (reloadEach: shell by shell) one
// round, and the next one is started while there is room and rounds to fill it
function finishReload(s, wdef, mi, pm, events) {
  const reserve = s.ammo[wdef.ammo];
  if (wdef.reloadEach) {
    if (reserve > 0 && s.mags[mi] < wdef.mag) {
      s.mags[mi]++;
      s.ammo[wdef.ammo]--;
      if (events) events.push({ type: 'shell' });
    }
    if (s.mags[mi] < wdef.mag && s.ammo[wdef.ammo] > 0) {
      s.reloadT = wdef.reload * pm.reload;
      if (events) events.push({ type: 'reload', each: true, time: s.reloadT });
    } else if (events) events.push({ type: 'reload_done' });
  } else {
    const take = Math.max(0, Math.min(magOf(wdef, partsInHand(s)) - s.mags[mi], reserve));
    s.mags[mi] += take;
    s.ammo[wdef.ammo] -= take;
    if (events) events.push({ type: 'reload_done' });
  }
}

// One round out of magazine mi: its cone and climb as the gun stands now (before this round's heat), and the 'fire'
// event the server resolves the shot from (its seed draws the pellets: shotDirections)
function fireRound(s, cmd, mi, weapon, wdef, aiming, pm, events) {
  s.mags[mi]--;
  s.cooldown = Math.max(s.cooldown, -CMD_DT) + wdef.rate; // (what the last step ran over by is the next round's: a gun is as fast as it says)
  const spread = shotSpread(s, wdef, aiming);
  const recoilPitch = shotClimb(s, wdef, aiming), side = shotSide(s, wdef, aiming);
  s.recoil = Math.min(HEAT_MAX, s.recoil + pm.recoil);
  s.fireCount = (s.fireCount + 1) & 255;
  if (events) {
    events.push({
      type: 'fire',
      weapon,
      seed: ((cmd.seq * 7919) ^ (s.fireCount * 131)) & 0xffff,
      spread,
      recoilPitch,
      x: s.x,
      y: s.y + eyeHeight(s),
      z: s.z,
      yaw: s.yaw + side,
      pitch: s.pitch,
      aiming,
    });
  }
}
