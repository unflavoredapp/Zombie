// What a bot in a match makes of the ground it stands on and of what is about to happen to it (hands: bothands.js; where it is going:
// deathmatch.js, conquestbots.js): a way past what its body would catch on, out of the water, out of a corner it has got itself wedged
// in, behind something when it is hurt or dry, away from a grenade.
import { raycastWorld, groundAt } from '../shared/collision.js';
import { swimming } from '../shared/swim.js';
import { WATER_LEVEL } from '../shared/constants.js';
import { PROJ } from '../shared/defs.js';
import { eyeHeight } from '../shared/playersim.js';

const BODY = 0.33; // m to either side of its middle that has to fit through
const FEEL = 0.8; // m ahead that it feels for walls
const TURNS = [0.4, 0.8, 1.25, 1.75, 2.3];
const _ray = { t: -1, col: null, terrain: false };
const _out = { x: 0, z: 0 };

// nothing in the way of a body for `far` m that it could not step onto or vault
function open(g, s, x, z, far) {
  for (const o of [-BODY, BODY]) {
    raycastWorld(g.world, s.x - z * o, s.y + 0.62, s.z + x * o, x, 0, z, far, _ray);
    if (_ray.t >= 0 && !_ray.terrain && !(_ray.col && _ray.col.y1 < s.y + 1.4)) return false;
  }
  return true;
}
// deep water a stride further on, and nothing over it to walk on
export function wetAhead(g, s, x, z, far = 0.9) {
  const w = g.world, ax = s.x + x * far, az = s.z + z * far;
  return s.y < WATER_LEVEL + 6 && w.heightAt(ax, az) < WATER_LEVEL - 0.95 && groundAt(w, ax, az, s.y + 0.5, 0.2) < WATER_LEVEL - 0.5;
}
// the way (x, z), or the nearest to it that its body goes through and that is not into the water. It keeps to the side it has picked
export function feel(g, p, x, z) {
  const s = p.state, b = p.bot, l = Math.hypot(x, z);
  if (l < 0.05 || s.rope || s.drive || s.pass) return null;
  x /= l;
  z /= l;
  const dry = !swimming(g.world, s);
  const ok = (a, c) => open(g, s, a, c, FEEL) && !(dry && wetAhead(g, s, a, c));
  if (ok(x, z)) return null;
  const first = g.time < (b.feelT || 0) ? b.feelS : g.rng() < 0.5 ? 1 : -1;
  for (const side of [first, -first]) for (const a of TURNS) {
    if (side !== first && g.time < (b.feelT || 0) - 0.6 && a < 1) continue;
    const c = Math.cos(a), n = Math.sin(a) * side, nx = x * c - z * n, nz = z * c + x * n;
    if (!ok(nx, nz)) continue;
    if (g.time >= (b.feelT || 0) || side !== b.feelS) b.feelS = side;
    b.feelT = g.time + 0.9;
    _out.x = nx * l;
    _out.z = nz * l;
    return _out;
  }
  return null;
}

// Afloat: to the nearest bank it can stand on, whatever else it had in mind. null: it is not in the water
export function ashore(g, p) {
  const s = p.state, b = p.bot, w = g.world, nav = g.nav;
  const deckAt = (x, z) => nav.deck.get(nav._cellIndex(x, z));
  // (nor under a bridge, where the ways think it is on it)
  const over = !p.under && deckAt(s.x, s.z) - s.y > 2;
  if (!swimming(w, s) && !over) {
    if (!b.shore) return null;
    // (a few strides up it before anything else)
    if (g.time > b.shoreT || s.y > WATER_LEVEL + 0.4) return void (b.shore = null);
  } else {
    b.shoreT = g.time + 2.5;
    if (!b.shore || g.time > b.shoreN) {
      b.shoreN = g.time + 4;
      let best = null, bv = Infinity;
      for (let r = 2; r < 130 && r < bv + 12; r += r < 24 ? 2 : 5) for (let k = 0; k < 20; k++) {
        const a = k * 0.3142 + r, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r, h = w.heightAt(x, z);
        if (h < WATER_LEVEL - 0.3 || nav.isBlocked(x, z) || deckAt(x, z) !== undefined) continue;
        // (a gentle bank rather than the near one)
        const v = r + Math.max(0, h - WATER_LEVEL - 1.2) * 5;
        if (v < bv) [bv, best] = [v, { x, z }];
      }
      b.shore = best || b.shore;
    }
  }
  if (!b.shore) return null;
  const dx = b.shore.x - s.x, dz = b.shore.z - s.z, d = Math.hypot(dx, dz);
  if (d < 0.7) return void (b.shore = null);
  _out.x = dx / d;
  _out.z = dz / d;
  return _out;
}

// Somewhere near, a run away, that whoever is at (fx, fy, fz) does not see: { x, y, z }, or null
export function cover(g, p, fx, fy, fz) {
  const s = p.state, w = g.world, d0 = Math.hypot(fx - s.x, fz - s.z) || 1, ux = (fx - s.x) / d0, uz = (fz - s.z) / d0;
  let best = null, bv = Infinity;
  const a0 = g.rng() * 6.283;
  for (const r of [2.2, 3.6, 5.5, 8, 11]) {
    if (best) break;
    for (let k = 0; k < 11; k++) {
      const a = a0 + k * 0.571, sx = Math.sin(a), sz = Math.cos(a), x = s.x + sx * r, z = s.z + sz * r;
      const toward = sx * ux + sz * uz;
      if (toward > 0.75 && r > 3) continue;
      const y = groundAt(w, x, z, s.y + 0.6, 0.2);
      if (Math.abs(y - s.y) > 1 || (g.floors?.isUp(s.y) && g.floors.isBlocked(x, z)) || y < WATER_LEVEL - 0.4) continue;
      raycastWorld(w, s.x, s.y + 0.62, s.z, sx, 0, sz, r + 0.35, _ray);
      if (_ray.t >= 0) continue;
      const ex = x - fx, ey = y + 1.05 - fy, ez = z - fz, l = Math.hypot(ex, ey, ez) || 1;
      raycastWorld(w, fx, fy, fz, ex / l, ey / l, ez / l, l - 0.2, _ray);
      if (_ray.t < 0) continue;
      const v = r + toward * 3 + g.rng();
      if (v < bv) [bv, best] = [v, { x, y, z }];
    }
  }
  return best;
}

// Hurt, or dry with somebody shooting: out of it, till it is better. True while that is what it is doing (b.tx.. set)
export function hides(g, p, foe) {
  const b = p.bot, s = p.state, t = g.time, wits = b.wits ?? 0.5;
  if (b.hide) {
    const well = b.hide.dry ? s.reloadT <= 0 && s.mags[s.slot] > 0 : p.hp > 78;
    // (found out in there: it fights)
    if (t > b.hide.till || (b.hide.in && (well || (foe && b.sees)))) {
      b.hide = null;
      b.hideT = t + 5;
      return false;
    }
    const d = Math.hypot(b.hide.x - s.x, b.hide.z - s.z);
    if (d < 0.7) b.hide.in = true;
    b.go = !b.hide.in;
    b.run = true;
    b.low = b.hide.in;
    b.along = null;
    b.tx = b.hide.x;
    b.ty = b.hide.y;
    b.tz = b.hide.z;
    b.tu = !!p.under;
    if (b.hide.in) b.face = Math.atan2(-(b.hide.fx - s.x), -(b.hide.fz - s.z));
    return true;
  }
  if (!foe || t < (b.hideT || 0) || s.pass || s.drive) return false;
  const f = foe.state, d = Math.hypot(f.x - s.x, f.z - s.z);
  const dry = d > 6 && (s.mags[s.slot] === 0 || s.reloadT > 0.5);
  if (!dry && !(p.hp < 30 + wits * 25 && d > 4)) return false;
  b.hideT = t + 1.2;
  // (the slow ones often do not think of it)
  if (g.rng() > 0.05 + wits * 0.95) return false;
  const at = cover(g, p, f.x, f.y + eyeHeight(f), f.z);
  if (!at) return false;
  b.hide = { ...at, dry, fx: f.x, fz: f.z, till: t + (dry ? 4.5 : 8), in: false };
  return hides(g, p, foe);
}

// Somewhere near to fight from: with something solid in front of it that covers a body crouched, and that is seen over standing up - whatever
// that is, for it is the shapes that are asked - or else a corner, a trunk or a wreck's end, and a step to the side of it (sx, sz) that is not
// covered. foe at (fx, fy, fz): { x, y, z, sx, sz }, or null
export function parapet(g, p, fx, fy, fz) {
  const s = p.state, w = g.world, nav = g.bots.nav(s.y);
  let best = null, bv = Infinity;
  const a0 = g.rng() * 6.283;
  for (const r of [0, 1.6, 3.2, 5.2, 7.6, 10.5, 14]) {
    if (bv < r) break;
    for (let k = 0; k < (r ? 12 : 1); k++) {
      const a = a0 + r + k * 0.5236, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r;
      if (r && (nav.isBlocked(x, z) || !nav.segClear(s.x, s.z, x, z))) continue;
      const y = groundAt(w, x, z, s.y + 0.6, 0.2);
      if (Math.abs(y - s.y) > 1.2 || y < WATER_LEVEL - 0.2) continue;
      const dx = fx - x, dz = fz - z, d = Math.hypot(dx, dz) || 1, low = fy - (y + 0.75), l = Math.hypot(dx, low, dz);
      raycastWorld(w, x, y + 0.75, z, dx / l, low / l, dz / l, Math.min(1.9, l), _ray);
      if (_ray.t < 0) continue;
      const up = fy - (y + 1.55), m = Math.hypot(dx, up, dz);
      raycastWorld(w, x, y + 1.55, z, dx / m, up / m, dz / m, m - 0.4, _ray);
      let sx = x, sz = z, worse = 0;
      if (_ray.t >= 0) {
        const way = g.rng() < 0.5 ? 1 : -1;
        for (const side of [way, -way]) {
          const qx = x + (dz / d) * side, qz = z - (dx / d) * side, ex = fx - qx, ez = fz - qz, n = Math.hypot(ex, up, ez);
          if (nav.isBlocked(qx, qz) || !nav.segClear(x, z, qx, qz)) continue;
          raycastWorld(w, qx, y + 1.55, qz, ex / n, up / n, ez / n, n - 0.4, _ray);
          if (_ray.t < 0) {
            [sx, sz, worse] = [qx, qz, 1.2];
            break;
          }
        }
        if (!worse) continue;
      }
      const v = r + worse + Math.max(0, 14 - d) * 0.5 + g.rng() * 0.8;
      if (v < bv) [bv, best] = [v, { x, y, z, sx, sz }];
    }
  }
  return best;
}
// A soldier under orders (commandmatch.js) in a fight: behind the nearest thing that will do, up to fire and down again; flat on the ground where
// there is nothing. True while that is what it is doing
export function nests(g, p, foe) {
  const b = p.bot, s = p.state, t = g.time;
  if (b.nest) {
    const n = b.nest, seen = b.last ? t - b.last.t : 99;
    // (they have come round it, or it has been hit there: somewhere else)
    const round = foe && Math.cos(Math.atan2(foe.state.x - n.x, foe.state.z - n.z) - n.a) < 0.55;
    if (t > n.till || seen > 5 || round || p.under !== n.under || (n.in && p.hp < n.hp - 45)) {
      b.nest = null;
      b.nestT = t + (round ? 0.3 : 1.2);
      return false;
    }
    if (!n.in && Math.hypot(n.x - s.x, n.z - s.z) < 0.55) (n.in = true), (n.hp = p.hp), (n.downT = t + 0.3), (n.upT = t + 1.6 + g.rng() * 1.6);
    if (n.in && t > n.upT) (n.downT = t + 0.6 + g.rng() * 1.1), (n.upT = n.downT + 1.4 + g.rng() * 2.2);
    // (round the end of it and back: for those a step to the side of it)
    const out = n.in && t > n.downT && s.reloadT <= 0.2, x = out ? n.sx : n.x, z = out ? n.sz : n.z;
    b.go = !n.in || Math.hypot(x - s.x, z - s.z) > 0.3;
    b.run = !n.in;
    b.along = b.wp = null;
    [b.tx, b.ty, b.tz, b.tu] = [x, n.y, z, !!p.under];
    if (n.in) b.face = n.a + Math.PI;
    return true;
  }
  if (!foe || !b.sees || t < (b.nestT || 0) || s.pass || s.drive || s.rope) return false;
  const f = foe.state, d = Math.hypot(f.x - s.x, f.z - s.z);
  b.nestT = t + 1.5;
  if (d < 11) return false;
  const at = parapet(g, p, f.x, f.y + 1.3, f.z), flat = !at && d > 30 && !p.under && g.rng() < 0.3;
  if (!at && !flat) return false;
  b.nest = { ...(at || { x: s.x, y: s.y, z: s.z, sx: s.x, sz: s.z }), a: Math.atan2(f.x - s.x, f.z - s.z), flat, in: flat, hp: p.hp, under: p.under, till: t + (flat ? 4 : 9) + g.rng() * 5, downT: 0, upT: t + 2 };
  return nests(g, p, foe);
}

// a live grenade by its feet, seen or heard coming: the way off from it, or null
export function duckOut(g, p) {
  const b = p.bot, s = p.state;
  if (g.time < (b.fleeT || 0)) return b.flee;
  if (!g.projectiles.length) return null;
  for (const e of g.projectiles) {
    if (e.ptype !== PROJ.GRENADE || e.t < 0.35 + (1 - (b.wits ?? 0.5)) * 0.9) continue;
    const dx = s.x - e.x, dz = s.z - e.z, d = Math.hypot(dx, dz);
    if (d > 6.5 || Math.abs(e.y - s.y) > 2.5 || (b.missed === e.id) || (g.rng() > 0.15 + (b.wits ?? 0.5) && (b.missed = e.id))) continue;
    const a = d > 0.3 ? Math.atan2(dx, dz) : g.rng() * 6.283;
    b.flee = { x: Math.sin(a), z: Math.cos(a) };
    b.fleeT = g.time + 1.1;
    return b.flee;
  }
  return null;
}

// what a mate near by has just seen, or somebody of theirs heard shooting: something to go and look at
export function listens(g, m, p) {
  const b = p.bot, s = p.state, t = g.time;
  if (b.last && t - b.last.t < 2.5) return;
  const wits = b.wits ?? 0.5;
  if (g.rng() > 0.03 + wits * 0.2) return;
  let best = null, bd = 34;
  for (const q of m.about(s.x, s.z, bd)) {
    if (q === p || !q.alive || q.team === undefined) continue;
    const d = Math.hypot(q.state.x - s.x, q.state.z - s.z);
    if (d >= bd || Math.abs(q.state.y - s.y) > 6 || !!q.under !== !!p.under) continue;
    if (m.enemies(p, q)) {
      if (m.safe(q) || t - (q.tdm.shotT ?? -9) > 0.7 || d > (q.silenced ? 11 : 30)) continue;
      const off = 1 + d * 0.12;
      [bd, best] = [d, { x: q.state.x + (g.rng() - 0.5) * off, y: q.state.y, z: q.state.z + (g.rng() - 0.5) * off, t, heard: true }];
    } else if (q.bot && q.bot.foe && q.bot.sees && q.bot.last && t - q.bot.last.t < 0.6) [bd, best] = [d, { ...q.bot.last, t, heard: true }];
  }
  if (best) b.last = best;
}

// Wedged, for all that: how long it has got nowhere, and what it does about it, more of it the longer. Returns a way to go, or null
export function unstick(g, p, going) {
  const b = p.bot, s = p.state, t = g.time;
  if (!b.wk || !going || Math.hypot(s.x - b.wk.x, s.z - b.wk.z) > 1.1 || Math.abs(s.y - b.wk.y) > 1.6) {
    b.wk = { x: s.x, y: s.y, z: s.z, t };
    if (!b.out) return null;
  }
  if (b.out) {
    const dx = b.out.x - s.x, dz = b.out.z - s.z, d = Math.hypot(dx, dz);
    if (t < b.outT && d > 0.3) return (_out.x = dx / d), (_out.z = dz / d), _out;
    b.out = null;
  }
  const n = t - b.wk.t;
  if (n < 1.6 || t < (b.outN || 0)) return null;
  b.outN = t + 1.5;
  b.post = b.via = b.spot = b.stand = null; // (whatever it was after there: something else)
  if (b.last?.heard || n > 3) b.last = null;
  b.wpT = 0;
  if (n > 5) b.sneak = null;
  // the middle of an open bit of floor near by that it can get to in a line
  let best = null, bv = Infinity;
  for (const r of [0.8, 1.4, 2.2, 3.2]) for (let k = 0; k < 10; k++) {
    const a = k * 0.6283 + r, x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r;
    const y = groundAt(g.world, x, z, s.y + 0.6, 0.2);
    if (Math.abs(y - s.y) > 0.9 || (y < s.y + 0.6 && s.y - g.world.heightAt(s.x, s.z) < 1 && !p.under && g.nav.isBlocked(x, z))) continue;
    if (!open(g, s, Math.sin(a), Math.cos(a), r)) continue;
    let room = 0;
    for (let q = 0; q < 4; q++) {
      raycastWorld(g.world, x, y + 0.8, z, Math.sin(q * 1.571), 0, Math.cos(q * 1.571), 1.2, _ray);
      room += _ray.t < 0 ? 1.2 : _ray.t;
    }
    const v = r * 0.5 - room + g.rng() * 1.5;
    if (v < bv) [bv, best] = [v, { x, z }];
  }
  if (!best) return null;
  b.out = best;
  b.outT = t + 1.3;
  return unstick(g, p, going);
}
