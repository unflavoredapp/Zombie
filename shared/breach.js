// What a match's blasts and bullets do to its walls and cover. A bullet goes on through what is thin or soft enough, with what is
// left of it (pierce). A blast knocks a hole a body fits through in a wall (hole), or takes a crate, a bench, a tyre pile with
// it (smash). Only on the maps of matches (world.arena): the campaign's walls stand.
//
// A window's pane is one of them too (a bullet through it is enough, or a body): nothing stands in its way, so it stops nothing and hides
// nobody, but it goes, and is heard (server/breach.js).
//
// Both ends hold the same world and do the same to it in the same order. A wall that is holed is gone from it, and what stands to
// either side of the hole, over it and under it is in its place, as walls of their own that can be holed again. Everything done is
// kept in order (log): somebody who joins is told it and does it all at once; a new match undoes it (mend).
import { makeBox, rayCollider, COL } from './collision.js';
import { surfaceOf, surfaceOfProp, SURF, LIGHT_PROPS } from './surfaces.js';

// ---------------------------------------------------------------- bullets
// share of a rifle round lost to each metre of it, by surface: a plank or a sheet of tin hardly slows one, a brick wall takes
// two thirds, a foot of concrete all of it
const LOSS = { [SURF.WOOD]: 1.9, [SURF.STONE]: 2.9, [SURF.METAL]: 4.2, [SURF.GLASS]: 0.5, [SURF.CLOTH]: 0.9, [SURF.RUBBER]: 1.4, [SURF.EARTH]: 9 };
const SOFT = 1.2;
const HOLLOW = 0.5; // (furniture and crates are mostly air)
const MOST = 1.3; // m of anything
const LEAST = 0.18; // less than this left of it, and it stays in there
// how well a round gets through: 1 for the rifles, less for a pistol round, least for shot
export const drive = (def) => (def.pellets > 1 ? 0.45 : def.damage >= 100 ? 1.7 : def.headMul >= 2.6 && def.auto ? 1 : 0.6);
// A pellet that has gone t m from o along d and met col: { t (where it comes out), keep (of its damage) }, or null
const _out = { t: 0, keep: 0 };
// (push: how well this kind of round gets through, of a ball round's: shared/rounds.js)
export function pierce(world, ox, oy, oz, dx, dy, dz, t, col, def, push = 1) {
  if (!world.arena || !col || def.flame || def.rocket || col.flags & (COL.TREE | COL.STRUCT) || col.id) return null;
  const f = t + MOST;
  // (from beyond it, back)
  const back = rayCollider(col, ox + dx * f, oy + dy * f, oz + dz * f, -dx, -dy, -dz, MOST);
  if (back <= 0) return null;
  const thick = MOST - back;
  const prop = col.tag && typeof col.tag === 'object' ? col.tag : null;
  const surf = prop ? surfaceOfProp(prop.type) : surfaceOf(col, false, '');
  // (a wall that comes down is no bunker: rifles go through it, and mostly a pistol)
  const loss = !prop && breachOf(world).indexOf.has(col) ? Math.min(LOSS[surf], SOFT) : LOSS[surf];
  const keep = 1 - (thick * loss * (prop ? HOLLOW : 1)) / (drive(def) * push);
  if (!(keep >= LEAST)) return null;
  _out.t = t + thick + 0.01;
  _out.keep = keep;
  return _out;
}

// ---------------------------------------------------------------- blasts
export const POWER = { GRENADE: 1, ROCKET: 2 };
const NEED = { planks: 1, clapboard: 1, barn: 1, wood: 1, plaster: 1, plaster_a: 1, plaster_b: 1, rubble: 1, tin: 1, tin_rust: 1, frost_wall: 1, lab_white: 1, brick: 1, aircraft: 1, duct: 1, hall_white: 1, hall_block: 1, hall_panel: 1, hall_dark: 1, town_sand: 1, town_clay: 1, town_pale: 1, town_ochre: 1, town_brick: 1, concrete: 2, concrete_pale: 2, metal: 2 };
export const HOLE_H = 2.35; // m: how tall a hole at the foot of a wall is
export const REACH = { [POWER.GRENADE]: 2.3, [POWER.ROCKET]: 2.8 };
export const HALF = { [POWER.GRENADE]: 1.05, [POWER.ROCKET]: 1.45 };
const WIDE = 28; // (e.r)
export const CHIP = 16; // (e.r under this: chipped out by bullets)
const SCRAP = 0.28; // a strip narrower than this does not stay up
export const PROP = 0x8000; // (an entry of the log that is a prop: its place in world.props, with this bit)
const LOOSE = 4.6; // m: a heap of rubble comes down for a blast from further off, any blast
// props a blast takes with it, besides the light ones a blow can rock (surfaces.js)
export const BLOWN = new Set([...Object.keys(LIGHT_PROPS), 'suitcases', 'baggage_cart', 'stroller', 'sandbags', 'sandbag_nest', 'triage_tent', 'shopping_cart', 'reception_desk', 'traffic_cones']);
for (const k of ['streetlight', 'traffic_light', 'satellite_dish', 'fence_chain', 'fence']) BLOWN.delete(k); // (what fences a map in, or stands high over it)

const keyOf = (tag, x, z, y0) => `${tag}|${x.toFixed(3)}|${z.toFixed(3)}|${y0.toFixed(3)}`;
// the walls of a world that can be holed, in an order both ends have, and what has been done so far
export function breachOf(world) {
  if (world.breach) return world.breach;
  const B = (world.breach = { walls: [], log: [], done: [], indexOf: new Map(), props: null, gone: new Set(), panes: [] });
  const cols = new Map();
  const seen = new Set();
  for (const cell of world.staticGrid.cells) for (const c of cell) {
    if (typeof c.tag !== 'string' || seen.has(c)) continue;
    seen.add(c);
    cols.set(keyOf(c.tag, c.x, c.z, c.y0), c);
  }
  const { hx, hz } = world.arena;
  for (const p of world.parts) {
    if (p.shape !== 'box' || p.rx || p.rz || !NEED[p.mat] || Math.min(p.sx, p.sz) > 0.6 || Math.max(p.sx, p.sz) < 0.8 || p.sy < 0.8) continue;
    if (Math.abs(p.x) > hx - 0.9 || Math.abs(p.z) > hz - 0.9) continue; // (what fences the map in stands)
    const col = cols.get(keyOf(p.mat, p.x, p.z, p.y - p.sy / 2));
    if (!col || col.flags & COL.NOBLOCK) continue;
    B.indexOf.set(col, B.walls.length);
    B.walls.push({ part: p, col });
  }
  for (const p of world.parts) {
    if (p.mat !== 'glass' || p.shape !== 'box' || p.rx || p.rz || p.sy < 0.5) continue;
    B.panes.push({ i: B.walls.length, w: { part: p, glass: true }, x: p.x, y: p.y, z: p.z, hw: p.sx / 2, hh: p.sy / 2, nx: Math.sin(p.ry || 0), nz: Math.cos(p.ry || 0) });
    B.walls.push(B.panes[B.panes.length - 1].w);
  }
  return B;
}
// the panes still in that a line from o along d crosses within far: each(pane, how far on)
export function panesOn(world, ox, oy, oz, dx, dy, dz, far, each) {
  for (const p of breachOf(world).panes) {
    if (p.w.gone) continue;
    const dn = dx * p.nx + dz * p.nz;
    if (Math.abs(dn) < 0.02) continue;
    const t = ((p.x - ox) * p.nx + (p.z - oz) * p.nz) / dn;
    if (t < 0 || t > far || Math.abs(oy + dy * t - p.y) > p.hh || Math.abs((ox + dx * t - p.x) * p.nz - (oz + dz * t - p.z) * p.nx) > p.hw) continue;
    each(p, t);
  }
}
// ...and the entry of the log for one of them gone
export const paneGone = (p) => ({ i: p.i, along: 0, y: 0, r: 0 });

// Bullets wear a wall: how much more of it this one, of damage dmg at (x, y, z), has taken there, and once it is enough the entry of the log
// for the piece that falls out of it, else null. worn: a Map the server keeps
const WEAR = 330, SPOT = 0.45; // (damage a piece takes, a patch so many m across)
export function chipped(world, worn, col, x, y, z, dmg) {
  const B = breachOf(world), i = B.indexOf.get(col);
  if (i === undefined || B.walls[i].glass || NEED[B.walls[i].part.mat] > 1) return null;
  const p = B.walls[i].part, { ux, uz, half } = lineOf(p), at = (x - p.x) * ux + (z - p.z) * uz;
  const list = worn.get(i) || [];
  worn.set(i, list);
  let q = list.find((o) => Math.hypot(o.at - at, o.y - y) < SPOT);
  if (!q) list.push((q = { at, y, n: 0 }));
  q.n += dmg;
  if (q.n < WEAR) return null;
  worn.delete(i);
  return { i, along: Math.round(Math.max(-half, Math.min(half, q.at)) * 100), y: Math.round(q.y * 100), r: 7 };
}
// a wall's own line along the ground: a unit vector, half its length, its thickness
function lineOf(p) {
  const c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0);
  return p.sx >= p.sz ? { ux: c, uz: -s, half: p.sx / 2, thick: p.sz } : { ux: s, uz: c, half: p.sz / 2, thick: p.sx };
}

// What a blast of this power at (x, y, z) breaks: [{ i, along (cm), y (cm), r (1/20 m) }] of walls and [{ i }] of props,
// nearest first, in the units they go over the wire in
export function broken(world, x, y, z, power) {
  const B = breachOf(world);
  const reach = REACH[power];
  const walls = [];
  const props = new Map();
  if (!B.props) B.props = new Map(world.props.map((p, k) => [p, k]));
  for (const c of world.staticGrid.query(x, z, LOOSE + 0.5, [])) {
    if (y < c.y0 - reach || y > c.y1 + reach) continue;
    const dx = x - c.x, dz = z - c.z;
    const lx = Math.max(0, Math.abs(dx * c.c - dz * c.s) - c.hx), lz = Math.max(0, Math.abs(dx * c.s + dz * c.c) - c.hz);
    const d = Math.hypot(lx, lz);
    const heap = c.tag === 'rubble';
    if (d > (heap ? LOOSE : reach)) continue;
    if (typeof c.tag === 'object' && c.tag) {
      const k = BLOWN.has(c.tag.type) ? B.props.get(c.tag) : undefined;
      if (k !== undefined && k < PROP) props.set(k, Math.min(d, props.get(k) ?? 99));
      continue;
    }
    const i = B.indexOf.get(c);
    if (i === undefined || NEED[B.walls[i].part.mat] > power) continue;
    const { ux, uz, half } = lineOf(B.walls[i].part);
    if (heap) {
      walls.push({ i, along: 0, y: Math.round(((c.y0 + c.y1) / 2) * 100), r: 50, d }); // (it comes down whole)
      continue;
    }
    const along = Math.max(-half, Math.min(half, dx * ux + dz * uz));
    walls.push({ i, along: Math.round(along * 100), y: Math.round(Math.max(c.y0, Math.min(c.y1, y)) * 100), r: Math.round(HALF[power] * 20), d });
  }
  walls.sort((a, b) => a.d - b.d);
  const panes = B.panes.filter((p) => !p.w.gone && Math.hypot(p.x - x, p.y - y, p.z - z) < reach * 2.6).map(paneGone);
  return { walls: [...walls.slice(0, 3), ...panes], props: [...props].sort((a, b) => a[1] - b[1]).slice(0, 8).map(([k]) => ({ i: k | PROP })) };
}

// What a car going v m/s that has struck col at (x, y, z) goes through: an entry for the log, or null (it is too slow for it, or
// that does not break)
const RAM_V = { 1: 6.5, 2: 12 };
export function rammed(world, col, x, y, z, v) {
  const B = breachOf(world);
  if (!B.props) B.props = new Map(world.props.map((p, k) => [p, k]));
  if (typeof col.tag === 'object' && col.tag) {
    const k = BLOWN.has(col.tag.type) ? B.props.get(col.tag) : undefined;
    return k !== undefined && v > 4.5 ? { i: k | PROP } : null;
  }
  const i = B.indexOf.get(col);
  if (i === undefined) return null;
  const p = B.walls[i].part;
  if (v < RAM_V[NEED[p.mat]] || col.y0 > y + 1.3) return null;
  const { ux, uz, half } = lineOf(p);
  const along = Math.max(-half, Math.min(half, (x - p.x) * ux + (z - p.z) * uz));
  return { i, along: Math.round(along * 100), y: Math.round((y + 1) * 100), r: 32 };
}

// One entry of the log done to the world. Returns { gone: [colliders], added: [colliders], part / parts (the wall that went, what is
// in its place) or prop, hole: { x, y, z, hw, hh, nx, nz } }, or null when there is nothing there to break any more
export function breach(world, e) {
  const B = breachOf(world);
  const grid = world.staticGrid;
  let done = null;
  if (e.i & PROP) {
    const prop = world.props[e.i & ~PROP];
    if (prop && !B.gone.has(prop)) {
      B.gone.add(prop);
      const gone = grid.query(prop.x, prop.z, 8, []).filter((c) => c.tag === prop);
      const top = Math.max(prop.y + 0.4, ...gone.map((c) => c.y1));
      done = { prop, gone, added: [], hole: { x: prop.x, y: (prop.y + top) / 2, z: prop.z, hw: Math.max(0.4, ...gone.map((c) => c.r)) * 0.7, hh: (top - prop.y) / 2, nx: 0, nz: 0 } };
    }
  } else {
    const w = B.walls[e.i];
    if (w?.glass) {
      if (!w.gone) {
        w.gone = true;
        const p = w.part;
        done = { gone: [], added: [], part: p, parts: [], n: 0, w, glass: true, hole: { x: p.x, y: p.y, z: p.z, hw: p.sx / 2, hh: p.sy / 2, nx: Math.sin(p.ry || 0), nz: Math.cos(p.ry || 0) } };
      }
    } else if (w && !w.gone) {
      const p = w.part;
      const { ux, uz, half, thick } = lineOf(p);
      const y0 = p.y - p.sy / 2, y1 = p.y + p.sy / 2;
      const r = e.r / 20;
      let a = Math.max(-half, e.along / 100 - r), b = Math.min(half, e.along / 100 + r);
      if (a + half < SCRAP) a = -half;
      if (half - b < SCRAP) b = half;
      const chip = e.r < CHIP; // (a piece of it that bullets have knocked out: as high as it is wide)
      let lo = e.y / 100 - (chip ? r : HOLE_H / 2);
      if (lo - y0 < (chip ? SCRAP : e.r >= WIDE ? 2.2 : 0.75)) lo = y0; // (a rocket's, or a car's, is one to walk through)
      let hi = Math.min(y1, chip ? e.y / 100 + r : Math.max(lo + HOLE_H, e.y / 100 + 0.8));
      if (y1 - hi < SCRAP) hi = y1;
      const added = [];
      const parts = [];
      const put = (l0, l1, b0, b1) => {
        if (l1 - l0 < SCRAP || b1 - b0 < 0.15) return;
        const m = (l0 + l1) / 2, len = l1 - l0;
        const flat = p.sx >= p.sz;
        const part = { ...p, x: p.x + ux * m, y: (b0 + b1) / 2, z: p.z + uz * m, sx: flat ? len : thick, sy: b1 - b0, sz: flat ? thick : len };
        const col = makeBox(part.x, part.z, b0, b1, part.sx, part.sz, p.ry || 0, w.col.flags);
        col.tag = p.mat;
        B.indexOf.set(col, B.walls.length);
        B.walls.push({ part, col });
        added.push(col);
        parts.push(part);
      };
      put(-half, a, y0, y1);
      put(b, half, y0, y1);
      put(a, b, hi, y1);
      put(a, b, y0, lo);
      w.gone = true;
      const m = (a + b) / 2;
      done = { gone: [w.col], added, part: p, parts, n: parts.length, w, hole: { x: p.x + ux * m, y: (lo + hi) / 2, z: p.z + uz * m, hw: (b - a) / 2, hh: (hi - lo) / 2, nx: uz, nz: -ux } };
    }
  }
  B.log.push(e);
  if (!done) return void B.done.push(null) ?? null;
  for (const c of done.gone) grid.remove(c);
  for (const c of done.added) grid.add(c);
  B.done.push(done);
  return done;
}

// Everything done to the world undone, the last first. each(done): told of each as it is
export function mend(world, each) {
  const B = world.breach;
  if (!B) return;
  while (B.done.length) {
    const d = B.done.pop();
    if (!d) continue;
    for (const c of d.added) {
      world.staticGrid.remove(c);
      B.indexOf.delete(c);
    }
    for (const c of d.gone) world.staticGrid.add(c);
    if (d.prop) B.gone.delete(d.prop);
    else {
      B.walls.length -= d.n;
      d.w.gone = false;
    }
    each?.(d);
  }
  B.log.length = 0;
}
