// The hands and the eyes of a bot in a match (Bots.play for the campaign's; what it has decided to do: deathmatch.js,
// conquestbots.js). It is to be fought as a person is: it is a moment late to see you, its aim comes round fast and settles, goes
// past you when you change direction, and wanders; close up it holds the trigger down and sprays, far off it taps; the gun climbs
// and it pulls it down more or less well; it goes on firing at where you were. Each has a hand of its own (b.skill).
import { SERVER_TICK_RATE, CMD_RATE, BTN, SLOT_PRIMARY, SLOT_PISTOL } from '../shared/constants.js';
import { WEAPONS, ITEM } from '../shared/defs.js';
import { eyeHeight, shotClimb } from '../shared/playersim.js';
import { wrapAngle } from '../shared/rng.js';
import { COL } from '../shared/collision.js';

const CMDS = CMD_RATE / SERVER_TICK_RATE;
const DT = 1 / SERVER_TICK_RATE;
const STUCK = 0.8;
const _near = [];

// how each kind of player fights: how far off they like it, whether they aim down the sights, how they move in it
export const STYLES = {
  assault: { ads: 13, strafe: 0.8, duck: 0.25, hop: 0.04, run: 1, sight: 78, close: 0 },
  rusher: { ads: 26, strafe: 1, duck: 0.08, hop: 0.3, run: 1, sight: 60, close: 0.75 },
  support: { ads: 10, strafe: 0.55, duck: 0.5, hop: 0.02, run: 0.8, sight: 85, close: -0.1 },
  sniper: { ads: 6, strafe: 0.15, duck: 0.85, hop: 0, run: 0.9, sight: 170, close: -0.5 },
  camper: { ads: 9, strafe: 0.25, duck: 0.8, hop: 0, run: 0.7, sight: 70, close: -0.2 },
  flanker: { ads: 18, strafe: 0.9, duck: 0.15, hop: 0.12, run: 1, sight: 66, close: 0.4 },
  driver: { ads: 13, strafe: 0.8, duck: 0.2, hop: 0.05, run: 1, sight: 74, close: 0 },
  pilot: { ads: 13, strafe: 0.8, duck: 0.2, hop: 0.05, run: 1, sight: 95, close: 0 },
};

// what a bot is like for as long as it plays: good hands or bad, twitchy or slow
export function temper(b, rng) {
  const r = (rng() + rng() + rng()) / 3;
  b.skill = 0.15 + r * 0.85; // (most in the middle)
  b.lag = 0.26 - b.skill * 0.13; // s its aim is behind what it sees
  b.react = 0.52 - b.skill * 0.28;
  b.turn = 5 + b.skill * 5; // rad/s at the most
  b.pull = 0.25 + b.skill * 0.6; // how much of the gun's climb it holds down
  b.phase = rng() * 100;
  b.lane = (rng() - 0.5) * 3.4; // m it keeps to one side of the way everybody takes
}

export function playMatch(bots, p) {
  const g = bots.g;
  const b = p.bot;
  const s = p.state;
  const t = g.time;
  if (b.skill === undefined) temper(b, g.rng);
  const style = STYLES[b.role] || STYLES.assault;
  const eye = s.y + eyeHeight(s);
  let foe = b.foe ? g.ents[b.foe] : null;
  if (foe && !foe.alive) foe = null;
  const gun = WEAPONS[s.weapons[s.slot]];
  const seated = !!s.pass;

  // ---- where it looks
  const want = b.go && !seated ? bots.way(p, b.tx, b.tz, b.ty) : null;
  let yaw = s.yaw;
  let pitch = s.pitch * 0.85;
  let d = 0;
  let on = false; // near enough on them to fire
  let fast = 0.55; // how hard it swings the mouse, of what it can
  const sees = foe && b.sees;
  if (foe) {
    const f = foe.state;
    // (what it aims at runs after where they are: whoever changes direction is out of it for a moment)
    if (b.trId !== foe.id) {
      b.trId = foe.id;
      b.tr = { x: f.x, y: f.y, z: f.z };
      const far = Math.hypot(f.x - s.x, f.z - s.z);
      // (the first swing at somebody goes past them, or stops short)
      b.offX = (g.rng() < 0.65 ? 1 : -1) * Math.sign(wrapAngle(Math.atan2(-(f.x - s.x), -(f.z - s.z)) - s.yaw) || 1) * (0.03 + g.rng() * 0.11) * (1.25 - b.skill);
      b.offY = (g.rng() - 0.35) * 0.07 * (1.3 - b.skill);
      b.high = g.rng() < 0.12 + b.skill * 0.25 && far < 45 ? 1 : 0; // (goes for the head)
    }
    const k = Math.min(1, DT / b.lag);
    b.tr.x += (f.x - b.tr.x) * k;
    b.tr.y += (f.y - b.tr.y) * k;
    b.tr.z += (f.z - b.tr.z) * k;
    const settle = Math.exp(-DT / (0.5 - b.skill * 0.25));
    b.offX *= settle;
    b.offY *= settle;
    const dx = b.tr.x - s.x, dz = b.tr.z - s.z;
    d = Math.hypot(dx, dz) || 1;
    const sp = Math.hypot(s.vx, s.vz);
    const shake = (0.0045 + (1 - b.skill) * 0.011) * (1 + Math.min(1, sp / 4) * 1.3) * (s.crouch ? 0.65 : 1) * (t - p.lastDamageT < 0.6 ? 2.2 : 1);
    const w = t * 2.1 + b.phase;
    yaw = Math.atan2(-dx, -dz) + b.offX + shake * (Math.sin(w * 1.3) + 0.7 * Math.sin(w * 2.9 + 1));
    const aimY = b.tr.y + (f.crouch === 2 ? (b.high ? 0.36 : 0.24) : f.crouch ? (b.high ? 1.1 : 0.75) : b.high ? 1.58 : 1.12);
    pitch = Math.atan2(aimY - eye, d) + b.offY + shake * 0.8 * (Math.sin(w * 1.7 + 2) + 0.6 * Math.sin(w * 3.3));
    if (gun && !gun.melee) pitch -= shotClimb(s, gun, !!(s.lastBtn & BTN.ALT)) * b.pull;
    fast = 1;
    // (it does not wait to be dead on: about on them will do, the nearer the wilder)
    on = Math.abs(wrapAngle(yaw - s.yaw)) < 0.035 + 0.55 / d + (1 - b.skill) * 0.03 && Math.abs(pitch - s.pitch) < 0.09 + 0.4 / d;
  } else if (b.last && t - b.last.t < 2.6) {
    // (they went behind something: it keeps the sights on where)
    const dx = b.last.x - s.x, dz = b.last.z - s.z;
    d = Math.hypot(dx, dz) || 1;
    yaw = Math.atan2(-dx, -dz) + Math.sin(t * 2.4 + b.phase) * 0.05;
    pitch = Math.atan2((b.last.y ?? s.y) + 1.1 - eye, d);
    fast = 0.8;
  } else {
    // nobody: along the way, with a look to one side or the other every so often; holding a spot, over what it watches
    if (t > (b.lookT || 0)) {
      b.lookT = t + 0.7 + g.rng() * 2.2;
      b.look = g.rng() < 0.45 ? (g.rng() - 0.5) * (want ? 1.7 : 1.5) : (g.rng() - 0.5) * 0.25;
      b.lookY = (g.rng() - 0.5) * 0.14;
    }
    const base = want ? Math.atan2(-want.x, -want.z) : b.face ?? s.yaw;
    if (want || b.face !== null) yaw = base + b.look * (b.run && want ? 0.45 : 1);
    pitch = b.lookY || 0;
    fast = 0.4;
  }
  // (quick to begin with, easing onto it)
  const max = b.turn * fast * DT;
  const step = (a) => Math.max(-max, Math.min(max, a * Math.min(1, (6 + b.skill * 8) * DT)));
  const face = wrapAngle(s.yaw + step(wrapAngle(yaw - s.yaw)));
  const tilt = Math.max(-1.3, Math.min(1.3, s.pitch + step(pitch - s.pitch)));

  // ---- its feet
  let btn = 0;
  let mx = want ? want.x : 0;
  let mz = want ? want.z : 0;
  if (sees && !seated && style.strafe > 0.1) {
    // side to side, never for as long twice; in or out as it likes it
    if (t > (b.strT || 0)) {
      b.strT = t + 0.22 + g.rng() * 0.75;
      b.str = g.rng() < style.strafe ? (b.str > 0 ? (g.rng() < 0.75 ? -1 : 1) : g.rng() < 0.75 ? 1 : -1) : 0;
      b.push = g.rng() < 0.35 ? style.close + (d < 5 ? -0.6 : d > 30 ? 0.35 : 0) : 0;
      b.duck = g.rng() < style.duck * (d > 11 ? 1 : 0.35);
      if (g.rng() < style.hop && s.onGround) b.hopT = t + g.rng() * 0.2;
    }
    const ux = (foe.state.x - s.x) / d, uz = (foe.state.z - s.z) / d;
    mx = -uz * b.str + ux * b.push;
    mz = ux * b.str + uz * b.push;
    // (not into a wall)
    if ((mx || mz) && !g.nav.segClear(s.x, s.z, s.x + mx * 1.1, s.z + mz * 1.1)) b.str = -b.str, (mx = mz = 0);
  } else if (want && b.lane && !b.foe) {
    // (its own line, not everybody's)
    const o = (b.lane / 9) * (0.6 + 0.4 * Math.sin(t * 0.6 + b.phase));
    const nx = mx - mz * o, nz = mz + mx * o;
    if (g.nav.segClear(s.x, s.z, s.x + nx * 2.5, s.z + nz * 2.5)) {
      mx = nx;
      mz = nz;
    }
  }
  if (t < b.sideT) {
    const ox = mx;
    mx = mx * 0.2 - mz * b.side;
    mz = mz * 0.2 + ox * b.side;
  }
  const ml = Math.hypot(mx, mz);
  if (ml > 0.2 && !seated) {
    const f = (-Math.sin(face) * mx - Math.cos(face) * mz) / ml;
    const r = (Math.cos(face) * mx - Math.sin(face) * mz) / ml;
    if (f > 0.38) btn |= BTN.FWD;
    if (f < -0.38) btn |= BTN.BACK;
    if (r > 0.38) btn |= BTN.RIGHT;
    if (r < -0.38) btn |= BTN.LEFT;
    // (it runs, gets its breath back at a walk, and runs again)
    if (s.stamina < 12) b.puff = true;
    else if (s.stamina > 45 + 40 * (1 - style.run)) b.puff = false;
    if (b.run && !sees && f > 0.6 && !b.puff) btn |= BTN.SPRINT;
    const moved = Math.hypot(s.x - b.lx, s.z - b.lz);
    if (moved > 0.5) {
      b.still = t;
      b.lx = s.x;
      b.lz = s.z;
    } else if (t - b.still > STUCK) {
      b.still = t;
      b.side = g.rng() < 0.5 ? 1 : -1;
      b.sideT = t + 0.4 + g.rng() * 0.6;
      b.wpT = 0;
      btn |= BTN.JUMP;
    }
    if (g.tick % 6 === 0 && s.onGround && [g.world.structGrid, g.world.staticGrid].some((grid) => grid.query(s.x + (mx / ml) * 0.65, s.z + (mz / ml) * 0.65, 0.15, _near).some((c) => !(c.flags & (COL.NOBLOCK | COL.HUMANPASS)) && c.y0 < s.y + 0.6 && c.y1 > s.y + 0.5 && c.y1 < s.y + 1.4))) btn |= BTN.JUMP | BTN.FWD;
    // (caught at a run by somebody near: into a slide. And now and then on the way, because it can)
    if (s.sprinting && s.slideT === 0 && ((foe && !b.slid && d < 24 && g.rng() < 0.12 * (1 + style.close)) || (!foe && g.rng() < 0.0009 * (1 + style.close * 2)))) {
      b.slid = true;
      b.duckT = t + 0.7;
    }
    if (!foe) b.slid = false;
  } else {
    b.still = t;
    b.lx = s.x;
    b.lz = s.z;
  }
  if (!seated) {
    if (t < (b.duckT || 0) || (sees && b.duck) || (!foe && b.low && ml < 0.2)) btn |= BTN.CROUCH;
    if (b.hopT && t > b.hopT) {
      b.hopT = 0;
      btn |= BTN.JUMP;
      btn &= ~BTN.CROUCH;
    }
  }

  // ---- its trigger
  let slot = 255;
  const pri = s.weapons[SLOT_PRIMARY];
  const dry = s.mags[SLOT_PRIMARY] === 0;
  // (dry with somebody near: the sidearm, sooner than a reload)
  const best = pri && !(dry && foe && d < 14 && s.mags[SLOT_PISTOL] > 0) ? SLOT_PRIMARY : SLOT_PISTOL;
  if (s.slot !== best) slot = best;
  else if (gun && !gun.melee) {
    const ads = (foe || (b.last && t - b.last.t < 1.5)) && d > style.ads && s.reloadT <= 0;
    if (ads || (b.low && ml < 0.2 && b.role === 'sniper')) btn |= BTN.ALT;
    if (sees && on && t > (b.restT2 || 0) && !(t < b.fireT)) {
      // one pull: a spray close in, a burst further off, a tap at a distance
      const n = gun.auto ? (d < 11 ? 7 + g.rng() * 15 : d < 28 ? 3 + g.rng() * 6 : 1 + g.rng() * 3) : 1;
      b.fireT = t + Math.max(0.05, n * gun.rate);
      b.restT2 = b.fireT + (gun.auto ? (d < 11 ? 0.08 : d < 28 ? 0.18 : 0.3) + g.rng() * 0.35 : gun.rate * 0.2 + (gun.damage >= 100 ? 0.35 + g.rng() * 0.7 : 0.05 + g.rng() * 0.22));
      // (a rifle that gets one shot a second is lined up first)
      if (gun.damage >= 100 && Math.abs(b.offX) > 0.012) b.fireT = 0;
    }
    // (they broke away in the middle of a burst: it goes on at where they went, and may keep the corner under fire)
    if (!foe && b.last && gun.auto && t - b.last.t < 0.9 && s.mags[s.slot] > 9 && !b.kept && g.rng() < 0.16) {
      b.kept = true;
      b.fireT = t + 0.25 + g.rng() * 0.6;
    }
    if (foe) b.kept = false;
    if (t < b.fireT && s.reloadT <= 0) btn |= BTN.ATTACK;
    // reloads when it is quiet, as everybody does: sooner than it has to
    if (s.mags[s.slot] === 0 || (!foe && s.mags[s.slot] < gun.mag * (0.45 + b.skill * 0.3) && t - (b.last?.t ?? -9) > 1.1)) btn |= BTN.RELOAD;
  }

  // ---- a grenade, over what they went behind or onto the flag they hold
  if (!seated && !foe && b.nades > 0 && t > (b.nadeT || 0)) {
    b.nadeT = t + 0.5;
    const at = b.last && t - b.last.t > 0.7 && t - b.last.t < 4 ? b.last : b.lob;
    const far = at ? Math.hypot(at.x - s.x, at.z - s.z) : 0;
    if (far > 9 && far < 24 && g.rng() < 0.22) {
      b.nades--;
      b.nadeT = t + 7;
      const [y0, p0] = [s.yaw, s.pitch];
      s.yaw = Math.atan2(-(at.x - s.x), -(at.z - s.z)) + (g.rng() - 0.5) * 0.12;
      s.pitch = 0.5 * Math.asin(Math.min(1, far / 25)) - 0.1 + (g.rng() - 0.5) * 0.08;
      g.combat.throwProjectile(p, ITEM.GRENADE);
      s.yaw = y0;
      s.pitch = p0;
    }
  }

  // the tick's commands, the look moving through them
  const y0 = s.yaw, p0 = s.pitch;
  const dy = wrapAngle(face - y0), dp = tilt - p0;
  for (let i = 0; i < CMDS; i++) {
    b.seq = (b.seq + 1) & 0xffff;
    const last = i === CMDS - 1;
    const bt = last ? btn & ~(BTN.JUMP | BTN.RELOAD) & (gun?.auto ? ~0 : ~BTN.ATTACK) : btn;
    const k = (i + 1) / CMDS;
    p.cmdQueue.push({ seq: b.seq, buttons: bt, yaw: wrapAngle(y0 + dy * k), pitch: p0 + dp * k, slot, hash: -1, renderTick: g.tick & 0xffff, renderFrac: 0 });
    p.recvSeq = b.seq;
  }
}
