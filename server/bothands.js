// The hands and the eyes of a bot in a match (Bots.play for the campaign's; what it has decided to do: deathmatch.js,
// conquestbots.js). It is to be fought as a person is: it is a moment late to see you, its aim comes round fast and settles, goes
// past you when you change direction, and wanders; close up it holds the trigger down and sprays, far off it taps; the gun climbs
// and it pulls it down more or less well; it goes on firing at where you were. Each has a hand of its own (b.skill).
import { SERVER_TICK_RATE, CMD_RATE, BTN, SLOT_PRIMARY, SLOT_PISTOL, SLOT_MELEE } from '../shared/constants.js';
import { WEAPONS, ITEM } from '../shared/defs.js';
import { eyeHeight, shotClimb, shotSide } from '../shared/playersim.js';
import { wrapAngle } from '../shared/rng.js';
import { COL, raycastWorld } from '../shared/collision.js';
import { pvpInfo } from '../shared/pvp.js';
import { hopFor } from './bothops.js';
import { feel, ashore, duckOut, unstick } from './botsense.js';

const CMDS = CMD_RATE / SERVER_TICK_RATE;
const DT = 1 / SERVER_TICK_RATE;
const STUCK = 0.8;
const _near = [];
const _view = { t: -1, col: null, terrain: false };

// how each kind of player fights: how far off they like it, whether they aim down the sights, how they move in it
export const STYLES = {
  assault: { ads: 8, strafe: 0.8, duck: 0.3, hop: 0.04, run: 1, sight: 78, close: 0 },
  rusher: { ads: 14, strafe: 1, duck: 0.08, hop: 0.3, run: 1, sight: 60, close: 0.75 },
  support: { ads: 6, strafe: 0.55, duck: 0.5, hop: 0.02, run: 0.8, sight: 85, close: -0.1 },
  sniper: { ads: 6, strafe: 0.15, duck: 0.85, hop: 0, run: 0.9, sight: 170, close: -0.5 },
  camper: { ads: 5, strafe: 0.25, duck: 0.8, hop: 0, run: 0.7, sight: 70, close: -0.2 },
  flanker: { ads: 10, strafe: 0.9, duck: 0.15, hop: 0.12, run: 1, sight: 66, close: 0.4 },
  driver: { ads: 13, strafe: 0.8, duck: 0.2, hop: 0.05, run: 1, sight: 74, close: 0 },
  pilot: { ads: 13, strafe: 0.8, duck: 0.2, hop: 0.05, run: 1, sight: 95, close: 0 },
};

// how good somebody of that name is, 0..1
export function gift(who, rng = Math.random) {
  let h = 2166136261;
  for (const c of who || '') h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  const r = who ? (h % 997) / 997 : rng();
  return r < 0.25 ? 0.04 + r * 0.8 : r < 0.72 ? 0.42 + (r - 0.25) * 0.6 : 0.82 + (r - 0.72) * 0.6;
}
// what a bot is like for as long as it plays: good hands or bad, twitchy or slow - always the same one, by its name - and a little better for
// every rank. One in four is no good at all, as many are somebody to look out for, and the rest are in between
export function temper(b, rng, level = 1) {
  const own = gift(b.who, rng);
  b.skill = Math.min(1, own + Math.min(0.2, (level - 1) * 0.008));
  b.wits = Math.min(1, own * 0.9 + 0.1 + Math.min(0.15, (level - 1) * 0.006)); // whether it thinks of cover, listens, sees a grenade (botsense.js)
  b.lag = 0.27 - b.skill * 0.17; // s its aim is behind what it sees
  b.react = 0.62 - b.skill * 0.42;
  b.turn = 4.4 + b.skill * 6.6; // rad/s at the most
  b.pull = 0.25 + b.skill * 0.6; // how much of the gun's climb it holds down
  b.phase = rng() * 100;
  b.lane = (rng() - 0.5) * 3.4; // m it keeps to one side of the way everybody takes
}

// is there anything to be seen from flat on the ground, the way it looks?
function view(g, s) {
  raycastWorld(g.world, s.x, s.y + 0.4, s.z, -Math.sin(s.yaw), 0, -Math.cos(s.yaw), 9, _view);
  return _view.t < 0;
}

// Somebody was there a moment ago and has gone behind something. b.peek: which side of it is open (dir), how many looks are left (n), and whether it is
// on the way out or back. The way its feet go now, or null: it does not, or is done with it. Good ones do it oftener, and quicker
function peek(bots, p, t) {
  const g = bots.g, b = p.bot, s = p.state, l = b.last;
  let k = b.peek;
  if (!l || t - l.t < 0.25 || t - l.t > 6 || t < (b.peekN || 0)) return (b.peek = null);
  const dx = l.x - s.x, dz = l.z - s.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  if (!k) {
    if (d < 5 || d > 40 || g.rng() > 0.05 + b.skill * 0.12) return null;
    const eye = s.y + 1.5, at = (o) => [s.x - uz * o, s.z + ux * o], see = (o) => bots.clear(...((q) => [q[0], eye, q[1]])(at(o)), l.x, (l.y ?? s.y) + 1.2, l.z);
    if (see(0)) return null; // (nothing in the way from here: there is no corner)
    const dir = [1, -1].find((o) => bots.nav(s.y).segClear(s.x, s.z, ...at(o * 1.3)) && see(o * 1.3));
    if (!dir) return void (b.peekN = t + 0.6), null;
    k = b.peek = { dir, n: 1 + Math.floor(g.rng() * 2.6), out: true, x: s.x, z: s.z, till: t + 1.1 };
  }
  const off = (-(s.x - k.x) * uz + (s.z - k.z) * ux) * k.dir;
  if (k.out ? off > 1.05 || t > k.till : off < 0.12 || t > k.till) {
    if (!k.out && --k.n <= 0) return (b.peekN = t + 3 + g.rng() * 4), (b.peek = null); // (seen enough: it goes)
    (k.out = !k.out), (k.till = t + (k.out ? 0.9 : 0.55)), (k.rest = !k.out ? 0 : t + 0.1 + g.rng() * 0.35 * (1.3 - b.skill));
  }
  if (k.rest > t) return { x: 0, z: 0 };
  const w = (k.out ? 1 : -1) * k.dir;
  return { x: -uz * w, z: ux * w };
}
// is there a corner on its way within a few strides, and which way does it look so as to have who is behind it on the sights? (b.bendAt)
function bend(g, p, want) {
  const b = p.bot, s = p.state;
  if (g.tick % 3 !== p.id % 3) return b.bentT > g.time - 0.2 && (b.bentT = g.time), b.bentT === g.time;
  b.bent = false;
  raycastWorld(g.world, s.x, s.y + 1.5, s.z, want.x, 0, want.z, 9, _view);
  const ahead = _view.t < 0 ? 9 : _view.t;
  // (to the side that opens up: far to see on that one, and a wall on it nearer by)
  let best = 0, at = 0;
  for (const a of [0.55, -0.55, 0.95, -0.95]) {
    const c = Math.cos(a), q = Math.sin(a), x = want.x * c - want.z * q, z = want.x * q + want.z * c;
    raycastWorld(g.world, s.x + want.x * 2, s.y + 1.5, s.z + want.z * 2, x, 0, z, 14, _view);
    const far = _view.t < 0 ? 14 : _view.t;
    raycastWorld(g.world, s.x, s.y + 1.5, s.z, x, 0, z, 14, _view);
    const now = _view.t < 0 ? 14 : _view.t;
    if (ahead > 2.2 && now < 6 && far - now > 5 && far > best) (best = far), (at = Math.atan2(-x, -z));
  }
  if (best) (b.bendAt = at), (b.bentT = g.time);
  return !!best;
}

export function playMatch(bots, p) {
  const g = bots.g;
  const b = p.bot;
  const s = p.state;
  const t = g.time;
  if (b.skill === undefined) temper(b, g.rng, pvpInfo(p.pvp).level);
  const style = STYLES[b.role] || STYLES.assault;
  const eye = s.y + eyeHeight(s);
  let foe = b.foe ? g.ents[b.foe] : null;
  if (foe && !foe.alive) foe = null;
  const spotted = foe;
  const gun = WEAPONS[s.weapons[s.slot]];
  const seated = !!s.pass;

  // ---- round a corner somebody has gone behind: out to look and back in, once or twice, and then round it (peek, below)
  const corner = !foe && !seated && !b.hide && !b.nest ? peek(bots, p, t) : (b.peek = null);

  // ---- where it looks
  const away = seated ? null : ashore(g, p) || duckOut(g, p); // (out of the water, off from a grenade: before anything else)
  let want = away || (b.go && !seated ? bots.way(p, b.tx, b.tz, b.ty) : null);
  if (away) want = { x: away.x, z: away.z };
  // (on its way behind something, hurt: it does not stop to look)
  const bolts = !!want && (!!away || (!!b.hide && !b.hide.in && !b.hide.dry && b.wits > 0.35));
  let yaw = s.yaw;
  let pitch = s.pitch * 0.85;
  let d = 0;
  let on = false; // near enough on them to fire
  let fast = 0.55; // how hard it swings the mouse, of what it can
  if (bolts) foe = null;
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
      // (somebody far off who is played by a person: the first of it goes past them, so that they know of it)
      b.pastT = !foe.bot && far > 24 ? t + 0.7 + Math.min(1.8, (far - 24) * 0.03) + g.rng() * 0.8 : 0;
      b.past = g.rng() < 0.5 ? 1 : -1;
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
    const shake = (0.0045 + (1 - b.skill) * 0.011) * (1 + Math.min(1, sp / 4) * 1.3) * (s.crouch ? 0.65 : 1) * (t - p.lastDamageT < 0.6 ? 2.2 : 1) * (t < (b.shookT || 0) ? 4 : 1);
    const w = t * 2.1 + b.phase;
    yaw = Math.atan2(-dx, -dz) + b.offX + shake * (Math.sin(w * 1.3) + 0.7 * Math.sin(w * 2.9 + 1));
    const aimY = b.tr.y + (f.crouch === 2 ? (b.high ? 0.36 : 0.24) : f.crouch ? (b.high ? 1.1 : 0.75) : b.high ? 1.58 : 1.12);
    pitch = Math.atan2(aimY - eye, d) + b.offY + shake * 0.8 * (Math.sin(w * 1.7 + 2) + 0.6 * Math.sin(w * 3.3));
    if (!foe.bot && (t < b.pastT || b.wild)) yaw += (b.past * (0.95 + 0.35 * Math.sin(w * 2.3))) / Math.max(8, d);
    if (gun && !gun.melee) (pitch -= shotClimb(s, gun, !!(s.lastBtn & BTN.ALT)) * b.pull), (yaw -= shotSide(s, gun, !!(s.lastBtn & BTN.ALT)) * b.pull);
    fast = 1;
    // (it does not wait to be dead on: about on them will do, the nearer the wilder)
    on = Math.abs(wrapAngle(yaw - s.yaw)) < 0.035 + 0.55 / d + (1 - b.skill) * 0.03 && Math.abs(pitch - s.pitch) < 0.09 + 0.4 / d;
  } else if (!bolts && b.last && t - b.last.t < 2.6) {
    // (they went behind something: it keeps the sights on where)
    const dx = b.last.x - s.x, dz = b.last.z - s.z;
    d = Math.hypot(dx, dz) || 1;
    yaw = Math.atan2(-dx, -dz) + Math.sin(t * 2.4 + b.phase) * 0.05;
    pitch = Math.atan2((b.last.y ?? s.y) + 1.1 - eye, d);
    fast = 0.8;
  } else if (!bolts && want && !corner && bend(g, p, want)) {
    // (a corner coming up on its way: the sights are on where somebody would come out of it, before it is round it)
    yaw = b.bendAt + Math.sin(t * 2 + b.phase) * 0.04;
    pitch = 0;
    fast = 0.75;
  } else {
    // nobody: along the way, with a look to one side or the other every so often; holding a spot, over what it watches
    if (t > (b.lookT || 0)) {
      b.lookT = t + 0.7 + g.rng() * 2.2;
      b.look = g.rng() < 0.45 ? (g.rng() - 0.5) * (want ? 1.7 : 1.5) : (g.rng() - 0.5) * 0.25;
      b.lookY = (g.rng() - 0.5) * 0.14;
    }
    if (bolts) b.look = b.lookY = 0;
    const base = want ? Math.atan2(-want.x, -want.z) : b.face ?? s.yaw;
    if (want || b.face !== null) yaw = base + b.look * (b.run && want ? 0.45 : 1);
    pitch = b.lookY || 0;
    fast = bolts ? 1 : 0.4;
  }
  // (quick to begin with, easing onto it)
  const max = b.turn * fast * DT;
  const step = (a) => Math.max(-max, Math.min(max, a * Math.min(1, (6 + b.skill * 8) * DT)));
  let face = wrapAngle(s.yaw + step(wrapAngle(yaw - s.yaw)));
  const tilt = Math.max(-1.3, Math.min(1.3, s.pitch + step(pitch - s.pitch)));

  // ---- its feet
  let btn = 0;
  let mx = want ? want.x : 0;
  let mz = want ? want.z : 0;
  if (b.nest?.in && !away && !b.go) mx = mz = 0; // (behind something, over which it shoots: botsense.js nests)
  else if (corner) (mx = corner.x), (mz = corner.z);
  else if (sees && !seated && !b.hide && !b.nest && !away && style.strafe > 0.1) {
    // side to side, never for as long twice; in or out as it likes it
    if (t > (b.strT || 0)) {
      b.strT = t + 0.22 + g.rng() * 0.75;
      b.str = g.rng() < style.strafe ? (b.str > 0 ? (g.rng() < 0.75 ? -1 : 1) : g.rng() < 0.75 ? 1 : -1) : 0;
      b.push = g.rng() < 0.35 ? style.close + (d < 5 ? -0.6 : d > 30 ? 0.35 : 0) : 0;
      b.duck = g.rng() < style.duck * (d > 11 ? 1 : 0.35);
      if (g.rng() < style.hop * (0.6 + b.skill) && s.onGround) b.hopT = t + g.rng() * 0.2;
      // (flat on its face in the middle of it: harder to hit, and steadier)
      if (d > 13 && b.wits > 0.45 && t > (b.flatN || 0) && g.rng() < 0.05 + style.duck * 0.3) (b.flatT = t + 1.1 + g.rng() * 1.6), (b.flatN = t + 9);
    }
    const ux = (foe.state.x - s.x) / d, uz = (foe.state.z - s.z) / d;
    mx = -uz * b.str + ux * b.push;
    mz = ux * b.str + uz * b.push;
    // (not into a wall)
    if (t < (b.flatT || 0)) mx = mz = 0;
  } else if (want && b.lane && !b.foe) {
    // (its own line, not everybody's)
    const o = (b.lane / 9) * (0.6 + 0.4 * Math.sin(t * 0.6 + b.phase));
    const nx = mx - mz * o, nz = mz + mx * o;
    if (bots.nav(s.y).segClear(s.x, s.z, s.x + nx * 2.5, s.z + nz * 2.5) && Math.hypot(b.tx - s.x, b.tz - s.z) > 4) {
      mx = nx;
      mz = nz;
    }
  }
  // (a window, a rail, a low wall it would be quicker over)
  const hop = !seated && !away && !corner && !(sees && d < 25) ? hopFor(g, p) : (b.hop = null);
  if (hop) (mx = hop.x), (mz = hop.z);
  if (hop && !hop.walk) (face = wrapAngle(s.yaw + Math.max(-0.5, Math.min(0.5, wrapAngle(Math.atan2(-hop.x, -hop.z) - s.yaw)))));
  if (!seated && !hop) {
    // (past what its shoulders would catch on; and if it is wedged for all that, out into the open first)
    const out = unstick(g, p, !!want && !sees && !s.rope);
    if (out) (mx = out.x), (mz = out.z);
    else {
      const by = feel(g, p, mx, mz);
      if (by) (mx = by.x), (mz = by.z);
    }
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
    if ((bolts || (b.run && (!sees || b.nest))) && !corner && f > 0.6 && !b.puff && !b.shore) btn |= BTN.SPRINT;
    const moved = Math.hypot(s.x - b.lx, s.z - b.lz);
    if (moved > 0.5) {
      b.still = t;
      b.lx = s.x;
      b.lz = s.z;
    } else if (t - b.still > STUCK) {
      b.still = t;
      b.wpT = 0;
      if (g.rng() < 0.5) btn |= BTN.JUMP;
    }
    if (g.tick % 6 === 0 && s.onGround && [g.world.structGrid, g.world.staticGrid].some((grid) => grid.query(s.x + (mx / ml) * 0.65, s.z + (mz / ml) * 0.65, 0.15, _near).some((c) => !(c.flags & (COL.NOBLOCK | COL.HUMANPASS)) && c.y0 < s.y + 0.6 && c.y1 > s.y + 0.5 && c.y1 < s.y + 1.4))) btn |= BTN.JUMP | BTN.FWD;
    // (caught at a run by somebody near: into a slide. And now and then on the way, because it can)
    if (s.sprinting && s.slideT === 0 && ((foe && !b.slid && d < 34 && g.rng() < 0.75 * (1 + style.close)) || (b.hide && !b.slid && Math.hypot(b.tx - s.x, b.tz - s.z) < 3.5) || (!foe && b.last && t - b.last.t < 5 && b.bentT === t && g.rng() < 0.3 + b.skill * 0.4) || (!foe && t > (b.slideN || 0) && g.rng() < (0.01 + b.skill * 0.02) * (1 + style.close)))) {
      b.slid = true;
      b.duckT = t + 0.7;
      b.slideN = t + 3.5 + g.rng() * 6;
    }
    // (a hop or two on a long run)
    if (s.sprinting && s.onGround && !foe && t > (b.skipT || 0) && g.rng() < 0.015 * (style.hop * 6 + b.skill)) (b.skipT = t + 5 + g.rng() * 9), (btn |= BTN.JUMP);
    if (!foe) b.slid = false;
    if (hop && !hop.walk) {
      b.still = t;
      btn &= ~BTN.CROUCH;
      if (f > 0.6) btn |= BTN.SPRINT;
      const near = (hop.ox - s.x) * hop.x + (hop.oz - s.z) * hop.z;
      if (near < 0.85 || !s.onGround) btn |= BTN.JUMP;
      b.duckT = b.flatT = 0;
    }
  } else {
    b.still = t;
    b.lx = s.x;
    b.lz = s.z;
  }
  if (!seated) {
    // holding a spot: some of them lie down to it, where there is something to be seen from down there
    const waits = !foe && b.low && ml < 0.2;
    if (!waits) b.lieT = b.lie = 0;
    else if (!b.lieT) (b.lieT = t + 1.5 + g.rng() * 3), (b.lie = (b.role === 'sniper' || b.role === 'support' || b.role === 'camper' || p.id % 4 === 0) && view(g, s));
    if (waits && b.lie && t > b.lieT && s.onGround) btn |= BTN.PRONE;
    if (t < (b.shookT || 0) && !sees && s.onGround && !b.shore) btn |= BTN.CROUCH; // (a shell has just come down by it)
    if (b.nest?.in && !away) btn |= b.nest.flat ? BTN.PRONE : t < b.nest.downT || s.reloadT > 0.2 ? BTN.CROUCH : 0;
    else if (t < (b.flatT || 0) && s.onGround && s.slideT <= 0 && sees) btn |= BTN.PRONE;
    else if (t < (b.duckT || 0) || (sees && b.duck) || (!foe && b.low && ml < 0.2)) btn |= BTN.CROUCH;
    if (b.hopT && t > b.hopT) {
      b.hopT = 0;
      btn |= BTN.JUMP;
      btn &= ~BTN.CROUCH;
    }
  }

  if (s.rope) {
    // (up a ladder, or down it)
    btn = b.ropeUp ? BTN.FWD : BTN.BACK;
    b.still = t;
    b.wk = null;
  }

  // ---- its trigger
  let slot = 255;
  const pri = s.weapons[SLOT_PRIMARY];
  const dry = s.mags[SLOT_PRIMARY] === 0;
  // (dry with somebody near: the sidearm, sooner than a reload)
  // (close enough to touch: some go for them with what they swing, more of them with an empty gun)
  if (!foe || d > 4.5) b.blade = 0;
  else if (!b.blade && d < 2.8 && sees) b.blade = g.rng() < (dry || s.reloadT > 0 ? 0.75 : b.role === 'rusher' || b.role === 'flanker' ? 0.35 : 0.12) ? 1 : -1;
  // (buckshot does nothing over there: the sidearm, till they are nearer)
  const buck = WEAPONS[pri]?.pellets > 1 && foe && s.mags[SLOT_PISTOL] > 0 && d > (s.slot === SLOT_PISTOL ? 17 : 23);
  const best = b.blade > 0 ? SLOT_MELEE : pri && !buck && !(dry && foe && d < 14 && s.mags[SLOT_PISTOL] > 0) ? SLOT_PRIMARY : SLOT_PISTOL;
  if (s.slot !== best) slot = best;
  else if (gun?.melee) {
    if (sees && d < gun.range + 0.3) btn |= g.tick % 40 < 32 ? BTN.ATTACK : 0;
  } else if (gun) {
    const ads = ((foe || (b.last && t - b.last.t < 1.5)) && d > style.ads * 0.75 && s.reloadT <= 0) || ((corner || (b.bentT === t && !s.sprinting && b.last && t - b.last.t < 8)) && s.reloadT <= 0);
    // (and holding a corner, most have the sights up already)
    if (ads || (b.low && ml < 0.2 && s.reloadT <= 0 && (b.role === 'sniper' || p.id % 3 !== 0))) btn |= BTN.ALT;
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
    if (s.mags[s.slot] === 0 || ((b.hide?.in || !foe) && s.mags[s.slot] < gun.mag * (0.45 + b.skill * 0.3) && t - (b.last?.t ?? -9) > 1.1)) btn |= BTN.RELOAD;
  }

  // ---- a rocket, for some of them: at the corner they have gone behind, or beside whoever is out there
  const tube = g.match.barrage;
  if (tube && !seated && !b.hide && !away && (b.role === 'support' || b.role === 'assault') && p.id % 3 === 0 && g.tick % 10 === p.id % 10) {
    const at = spotted && b.sees ? spotted.state : b.last && !b.last.heard && t - b.last.t < 5 ? b.last : null;
    if (at) tube.rocket(p, at, !!spotted && !spotted.bot);
  }

  // ---- a grenade, over what they went behind or onto the flag they hold
  if (!seated && !foe && !spotted && !b.hide && !away && b.nades > 0 && t > (b.nadeT || 0)) {
    b.nadeT = t + 0.5;
    const at = b.last && t - b.last.t > 0.7 && t - b.last.t < 4 ? b.last : b.lob;
    const far = at ? Math.hypot(at.x - s.x, at.z - s.z) : 0;
    if (far > 9 && far < 24 && g.rng() < 0.08 + b.wits * 0.3) {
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

  // ---- a charge, where it waits: looking the way somebody would come from
  if (!seated && !foe && b.mines > 0 && b.low && ml < 0.2 && s.onGround && !g.match.over && !(b.last && t - b.last.t < 4) && t > (b.mineT || 0)) {
    b.mineT = t + 6;
    const item = b.role === 'camper' || b.role === 'sniper' ? ITEM.CLAYMORE : ITEM.BETTY;
    if (g.rng() < 0.4 + b.wits * 0.5 && g.combat.throwProjectile(p, item)) b.mines--;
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
