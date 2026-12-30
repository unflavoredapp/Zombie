// The ropes down the cave's shafts (map 4: world.cave.drops, laid out in cave/layout.js WELLS). A coil of rope
// (ITEM.ROPE) is rigged at the ledge once, by anybody, and hangs there for the rest of the run for everybody (the server:
// server/ropes.js; Game.ropes is a bit per shaft). On one (s.rope: the shaft + 1), as part of a survivor's simulated
// state: [back] or [crouch] slides down, faster on [sprint]; [forward] or [jump] climbs, hand over hand, on stamina. Still, one
// hand is free: they can shoot. At the bottom the feet find the ground, or the water; at the top, the ledge.
import { BTN } from './constants.js';
import { floatY } from './swim.js';

export const ROPE = { down: 4.4, fast: 8.6, up: 2.1, drain: 5.5, reach: 2.6 };
export const ROPE_HANDS = BTN.ATTACK | BTN.ALT | BTN.RELOAD;

// the big valley's ladders are climbed by the same rules, quicker and for nothing (world.ladders: `ladder`)
export const dropsOf = (world) => world.cave?.drops || world.ladders || [];
export const dropOf = (world, s) => (s.rope ? dropsOf(world)[s.rope - 1] || null : null);

// where the rope's bottom end lets go of them: the floor, or the water over it
export const ropeEnd = (d, s) => Math.max(d.bottom + 0.05, d.bottom < floatY(s) ? floatY(s) : -Infinity);

// The start of a command for a survivor on a rope. Returns 0 (off it: this command is walked as any other), 1 (hanging)
// or 2 (moving: both hands are on it). It has moved them
export function ropeStep(s, b, world, events, dt) {
  const d = dropOf(world, s);
  if (!d || s.zombie || s.downed || s.pinned || s.pulled) {
    s.rope = 0;
    return 0;
  }
  const down = b & (BTN.BACK | BTN.CROUCH);
  const up = !down && b & (BTN.FWD | (d.ladder ? 0 : BTN.JUMP)) && !s.exhausted;
  // (off a ladder: a push away from it)
  if (d.ladder && b & BTN.JUMP && !(s.lastBtn & BTN.JUMP)) {
    const x = d.foot.x - d.hang.x, z = d.foot.z - d.hang.z, l = Math.hypot(x, z) || 1;
    s.rope = 0;
    s.vx = (x / l) * 3.2;
    s.vz = (z / l) * 3.2;
    s.vy = 2.4;
    s.onGround = 0;
    if (events) events.push({ type: 'rope_off', v: 0 });
    return 0;
  }
  let v = 0;
  if (down) v = -(b & BTN.SPRINT ? ROPE.fast : ROPE.down);
  else if (up) {
    v = d.ladder ? (b & BTN.SPRINT ? 4.4 : 3) : ROPE.up;
    if (!d.ladder) s.stamina -= ROPE.drain * dt;
    s.staminaDelay = 0.6;
    if (s.stamina <= 0) {
      s.stamina = 0;
      s.exhausted = 1;
    }
  }
  s.x = d.hang.x;
  s.z = d.hang.z;
  s.y += v * dt;
  s.crouch = 0;
  if (v > 0 && s.y >= d.top - 0.05) {
    // over the lip, and on to the ledge
    s.x = d.stand.x;
    s.z = d.stand.z;
    s.y = d.top + 0.02;
    s.rope = 0;
    s.vy = 0;
    if (events) events.push({ type: 'rope_off', v: 1 });
    return 1;
  }
  const end = ropeEnd(d, s);
  if (s.y <= end) {
    s.y = end;
    if (v < 0) {
      s.rope = 0;
      if (events) events.push({ type: 'rope_off', v: v < -6 ? 2 : 0 });
    }
  }
  return v ? 2 : 1;
}

// is a body drawn at (x, y, z) on a shaft's rope? (what a client knows of anybody else: nobody can be there otherwise)
export function onRopeAt(world, x, y, z) {
  for (const d of dropsOf(world)) if (Math.abs(x - d.hang.x) < 0.2 && Math.abs(z - d.hang.z) < 0.2 && y > d.bottom + 0.4 && y < d.top + 0.4) return d;
  return null;
}
