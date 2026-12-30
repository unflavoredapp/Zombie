// What a world is built with: the collider grids, the lists a world hands on (parts, props, containers, loot and
// supply spots, doorways, roofs...) and the Builder that fills them in a place's own frame. world.js builds the island
// with one, mainland.js the mainland: the same walls, rooms, roofs, props and placement rules in both.
import { ZONE, CONT } from './defs.js';
import { PROPS, collidersOf, planOf, unitOf } from './props.js';
import { SCRAP_OF } from './scrap.js';
import { ColliderGrid, makeBox, makeCyl, footprintContains, COL } from './collision.js';

const PI = Math.PI;

// what is turned about its own X and Z first and then with the house it is of (ry), as the renderer's Euler angles (X, then Y, then Z)
function eulerOf(ry, rx, rz) {
  const c = Math.cos(ry), s = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
  const m13 = s * cx, y = Math.asin(Math.max(-1, Math.min(1, m13)));
  if (Math.abs(m13) > 0.9999999) return [Math.atan2(s * sz + c * sx * cz, cx * cz), y, 0];
  return [Math.atan2(sx, c * cx), y, Math.atan2(c * sz - s * sx * cz, c * cz + s * sx * sz)];
}
const LEDGE = 0.28; // m: how much higher each of the steps is that a slope is to whoever walks on it

// rng: the world's seeded stream (a prop without a seed of its own draws one from it). heightAt(x, z): the terrain,
// read as it is when something is put down. half: half the side of the map (m).
// whole: a world one may come down on anywhere (Pelican Rock). What stands on a slant turns with its house, and it, the roofs and whatever runs to a
// point are as solid as they look: rows of upright boxes (the only solids there are), none higher over the last than a step
export function createKit({ rng, heightAt, half, whole = false, turned = whole }) { // (turned: a slant is told in its house's frame - the native game's own maps as well)
  const staticGrid = new ColliderGrid(half + 20, 8);
  const structGrid = new ColliderGrid(half + 20, 8);
  const planGrid = new ColliderGrid(half + 20, 8); // what the world is laid out by, of the props that have a `plan` (laid)
  const unplanned = new Set(); // ...and the colliders of those props, which planning does not look at
  const parts = []; // visual primitives {shape, x,y,z, sx,sy,sz, rx,ry,rz, mat, sides}
  const props = []; // {type, x,y,z, ry, seed}
  const lootSpawns = []; // floor items {x,y,z, zone}
  const containers = []; // searchable containers {x,y,z, ry, ctype, zone}
  const partSpots = []; // hidden car-supply spots {x,y,z, zone}
  const openings = []; // doorways structures snap into {x,y,z, ry, w, h}
  const extraTrees = []; // [x,z,variant,scale]
  const lights = []; // decorative static light spots (client may use): {x,y,z,kind}
  const roofs = []; // roof footprints (client keeps rain out): {x,z, c,s (local->world like Builder), hx,hz, y (eaves), rise (+ ridge along local z, - along local x)}
  const clears = []; // [x, z, r] keep vegetation out

  // prop: the entry of `props` these are the solids of (a collider's tag: what a blow or a bullet struck, and which
  // wreck is being taken apart - shared/surfaces.js, shared/wrecks.js); a prop put down without one is named by type
  const bare = {};
  const addPropColliders = (type, x, y, z, ry, prop = null) => {
    const def = PROPS[type];
    if (!def) return;
    const tag = prop || (bare[type] ||= { type, bare: true });
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const flags = COL.STATIC | (def.salvage || SCRAP_OF[type] ? COL.SALVAGE : 0);
    // (the colliders of the variant that is drawn: props.js `vary`)
    const cols = collidersOf(type, prop ? prop.seed : 0);
    // a wreck is stripped as one thing, or as its few units, whichever of its boxes is struck: every collider of a
    // unit names the first of them (col.main: shared/wrecks.js wreckUnit)
    const mains = [];
    let k = 0;
    const put = (col) => {
      col.tag = tag;
      if (def.salvage || SCRAP_OF[type]) {
        const u = def.salvage ? unitOf(type, k) : 0; // (furniture is one thing to take apart, whatever its boxes)
        col.main = mains[u] ||= col;
      }
      k++;
      staticGrid.add(col);
      // (where the world is laid out by something else than these: the grid that planning asks - `laid`)
      if (def.plan) unplanned.add(col);
    };
    for (const b of cols.boxes || []) {
      const [lx, ly, lz, sx, sy, sz, more = 0] = b;
      put(makeBox(x + c * lx + s * lz, z - s * lx + c * lz, y + ly - sy / 2, y + ly + sy / 2, sx, sz, ry, flags | more));
    }
    for (const cy of cols.cyls || []) {
      const [lx, lz, r, h, base = 0, more = 0] = cy;
      put(makeCyl(x + c * lx + s * lz, z - s * lx + c * lz, y + base, y + base + h, r, flags | more));
    }
    if (def.plan) {
      for (const [lx, ly, lz, sx, sy, sz] of def.plan.boxes || []) planGrid.add(makeBox(x + c * lx + s * lz, z - s * lx + c * lz, y + ly - sy / 2, y + ly + sy / 2, sx, sz, ry, flags));
      for (const [lx, lz, r, h] of def.plan.cyls || []) planGrid.add(makeCyl(x + c * lx + s * lz, z - s * lx + c * lz, y, y + h, r, flags));
    }
  };
  // Is there a collider's footprint within r of (x, z), as the world is laid out (a prop by its plan)? For what world
  // generation decides by where things stand: it gives the same answer whatever shape the colliders are given later.
  const _lq = [];
  const laid = (x, z, r) => {
    for (const c of staticGrid.query(x, z, r, _lq)) if (!unplanned.has(c) && footprintContains(c, x, z, r)) return true;
    for (const c of planGrid.query(x, z, r, _lq)) if (footprintContains(c, x, z, r)) return true;
    return false;
  };

  // Where a prop touches the ground, [x0, x1, z0, z1] in its own frame: the collision boxes that reach down to its
  // base and its cylinders. null for things that only lie there (a corpse, a duffel bag: no collider).
  const FOOT = {};
  const footprint = (type) => {
    if (type in FOOT) return FOOT[type];
    const def = planOf(type) || {};
    let f = null;
    const grow = (x0, x1, z0, z1) => {
      f = f ? [Math.min(f[0], x0), Math.max(f[1], x1), Math.min(f[2], z0), Math.max(f[3], z1)] : [x0, x1, z0, z1];
    };
    for (const [lx, ly, lz, sx, sy, sz] of def.boxes || []) if (ly - sy / 2 < 0.3) grow(lx - sx / 2, lx + sx / 2, lz - sz / 2, lz + sz / 2);
    for (const [lx, lz, r] of def.cyls || []) grow(lx - r, lx + r, lz - r, lz + r);
    return (FOOT[type] = f);
  };
  // Base height of a prop standing on open ground. Props are always upright (colliders only turn about Y), so on a
  // slope it is the ground under the lowest corner of the footprint: the uphill side digs in, nothing hangs in the air.
  const seatY = (type, x, z, ry) => {
    const f = footprint(type);
    if (!f) return heightAt(x, z);
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    let y = Infinity;
    for (const lx of [f[0], f[1]]) for (const lz of [f[2], f[3]]) y = Math.min(y, heightAt(x + c * lx + s * lz, z - s * lx + c * lz));
    return y;
  };

  // Does a prop of this type at (x, z, ry) stand in a solid prop already placed (their colliders, seen from above)?
  // For what is scattered along the roads after the places and the sites are built: a power pole or a sign that
  // would come up through a wreck, a crate or a shed is left out.
  const solidsOf = (type, x, z, ry) => {
    const def = planOf(type);
    if (!def) return [];
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const out = [];
    for (const [lx, , lz, sx, , sz] of def.boxes || []) out.push({ x: x + c * lx + s * lz, z: z - s * lx + c * lz, hx: sx / 2, hz: sz / 2, c, s, r: 0 });
    for (const [lx, lz, r] of def.cyls || []) out.push({ x: x + c * lx + s * lz, z: z - s * lx + c * lz, hx: 0, hz: 0, c: 1, s: 0, r });
    return out;
  };
  // separating axes for two boxes swept by a radius each (a cylinder is a box of no size and a radius)
  const solidsMeet = (a, b) => {
    for (const o of [a, b]) {
      for (const [ax, az] of [[o.c, -o.s], [o.s, o.c]]) {
        const ext = (q) => q.hx * Math.abs(q.c * ax - q.s * az) + q.hz * Math.abs(q.s * ax + q.c * az) + q.r;
        if (Math.abs((a.x - b.x) * ax + (a.z - b.z) * az) >= ext(a) + ext(b)) return false;
      }
    }
    // two cylinders: the axes above are only X and Z, measure them centre to centre
    if (!a.hx && !b.hx) return Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r;
    return true;
  };
  // (the props are found by 16 m cells, indexed as they are asked for: props is only ever pushed to while a world is
  // built, and a scan of all of them for every pole, sign and wreck tried was most of the mainland's dressing time)
  const PC = 16;
  const propCells = new Map();
  let propsIndexed = 0;
  const propsNear = (x, z, out) => {
    if (props.length < propsIndexed) {
      propCells.clear();
      propsIndexed = 0;
    }
    for (; propsIndexed < props.length; propsIndexed++) {
      const p = props[propsIndexed];
      const key = Math.floor(p.x / PC) * 4096 + Math.floor(p.z / PC);
      let arr = propCells.get(key);
      if (!arr) propCells.set(key, (arr = []));
      arr.push(propsIndexed);
    }
    out.length = 0;
    for (let i = Math.floor((x - 12) / PC); i <= Math.floor((x + 12) / PC); i++) for (let j = Math.floor((z - 12) / PC); j <= Math.floor((z + 12) / PC); j++) for (const k of propCells.get(i * 4096 + j) || []) out.push(k);
    return out;
  };
  const _near = [];
  const propBlocked = (type, x, z, ry) => {
    const mine = solidsOf(type, x, z, ry);
    for (const k of propsNear(x, z, _near)) {
      const p = props[k];
      if (Math.abs(p.x - x) > 12 || Math.abs(p.z - z) > 12) continue;
      for (const b of solidsOf(p.type, p.x, p.z, p.ry)) for (const a of mine) if (solidsMeet(a, b)) return true;
    }
    return false;
  };

  // the upright boxes that a slanted one of this size about (x, y, z) is made solid by
  const run = (x, y, z, ry, rx, rz, size, tag, flags = COL.STATIC) => {
    const c = Math.cos(ry), s = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
    // (its own three axes in the world)
    const turn = (vx, vy, vz) => {
      const ax = cz * vx - sz * vy, ay = sz * vx + cz * vy, by = cx * ay - sx * vz, bz = sx * ay + cx * vz;
      return [c * ax + s * bz, by, -s * ax + c * bz];
    };
    const ax = [turn(1, 0, 0), turn(0, 1, 0), turn(0, 0, 1)].map((d, i) => ({ d, l: size[i] }));
    ax.sort((a, b) => Math.abs(b.d[1]) * b.l - Math.abs(a.d[1]) * a.l);
    const L = ax[0], [H, N] = Math.abs(ax[1].d[1]) < Math.abs(ax[2].d[1]) ? [ax[1], ax[2]] : [ax[2], ax[1]];
    const hl = Math.hypot(H.d[0], H.d[2]) || 1, hx = H.d[0] / hl, hz = H.d[2] / hl; // (level, and along its length another way: the boxes' own X)
    const n = Math.max(1, Math.ceil((Math.abs(L.d[1]) * L.l) / LEDGE)), step = L.l / n, across = (d) => Math.abs(-hz * d[0] + hx * d[2]);
    const wide = across(L.d) * step + across(N.d) * N.l, rise = Math.abs(L.d[1]) * step, half_ = (Math.abs(N.d[1]) * N.l) / 2;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * step - L.l / 2, my = y + L.d[1] * t, col = makeBox(x + L.d[0] * t, z + L.d[2] * t, my - half_ - rise / 2, my + half_ + rise * 0.25, H.l, wide, Math.atan2(-hz, hx), flags);
      col.tag = tag;
      staticGrid.add(col);
    }
  };
  // ...and a roof's triangle or a point, layer on layer
  const layers = (h, each) => {
    const n = Math.max(1, Math.ceil(h / LEDGE));
    for (let i = 0; i < n; i++) each((i * h) / n, h / n, 1 - (i + 0.35) / n);
  };

  class Builder {
    constructor(ox, oz, ry, y0) {
      this.ox = ox;
      this.oz = oz;
      this.ry = ry;
      this.y0 = y0;
      this.c = Math.cos(ry);
      this.s = Math.sin(ry);
      this.zone = ZONE.FOREST;
      this.ground = false; // props follow the terrain (roadside sites)
      this.yard = null; // the place being built: its props follow the terrain beyond the levelled radius (yard.flat)
    }
    wx(lx, lz) {
      return this.ox + this.c * lx + this.s * lz;
    }
    wz(lx, lz) {
      return this.oz - this.s * lx + this.c * lz;
    }
    sub(lx, lz, ry = 0, ly = 0) {
      const b = new Builder(this.wx(lx, lz), this.wz(lx, lz), this.ry + ry, this.y0 + ly);
      b.zone = this.zone;
      b.ground = this.ground;
      b.yard = this.yard;
      return b;
    }
    // ly = bottom of box (relative to builder base height)
    box(lx, ly, lz, sx, sy, sz, mat, o = {}) {
      const x = this.wx(lx, lz);
      const z = this.wz(lx, lz);
      const y = this.y0 + ly;
      const ry = this.ry + (o.ry || 0), slant = !!(o.rx || o.rz), [ex, ey, ez] = turned && slant ? eulerOf(ry, o.rx || 0, o.rz || 0) : [o.rx || 0, ry, o.rz || 0];
      parts.push({ shape: 'box', x, y: y + sy / 2, z, sx, sy, sz, rx: ex, ry: ey, rz: ez, mat, skin: o.collide === false }); // (skin: drawn, and stops nothing)
      if (o.print) parts.at(-1).print = o.print; // (a picture on it, in the native game: native/tools/prints.mjs)
      if (o.pane) parts.at(-1).pane = true; // (glass that goes at a blow, there: native/maps)
      if (o.fix) parts.at(-1).fix = o.fix; // (which lamp's own light it is the lens of, there)
      if (o.tilt) parts.at(-1).tilt = true; // (solid though it lies at a slant, there)
      if (whole && slant && o.collide !== false) run(x, y + sy / 2, z, ry, o.rx || 0, o.rz || 0, [sx, sy, sz], mat, o.flags);
      else if (o.collide !== false && !slant) {
        const col = makeBox(x, z, y, y + sy, sx, sz, ry, o.flags || COL.STATIC);
        col.tag = mat;
        staticGrid.add(col);
      }
    }
    // a box about a middle, its three sides lying any way at all (axes: its own x, y and z in the world); solid as it lies, in the native game
    piece(cx, cy, cz, sx, sy, sz, [u, v, w], mat, o = {}) {
      const m13 = Math.max(-1, Math.min(1, w[0])), y = Math.asin(m13), level = Math.abs(m13) > 0.9999999;
      parts.push({ shape: 'box', x: cx, y: this.y0 + cy, z: cz, sx, sy, sz, rx: level ? Math.atan2(v[2], v[1]) : Math.atan2(-w[1], w[2]), ry: y, rz: level ? 0 : Math.atan2(-v[0], u[0]), mat, skin: o.collide === false });
      if (o.fix) parts.at(-1).fix = o.fix;
      if (o.collide !== false) parts.at(-1).tilt = true;
    }
    // what stops a body and a shot, and is drawn elsewhere
    solid(lx, ly, lz, sx, sy, sz, tag) {
      const col = makeBox(this.wx(lx, lz), this.wz(lx, lz), this.y0 + ly, this.y0 + ly + sy, sx, sz, this.ry, COL.STATIC);
      col.tag = tag;
      staticGrid.add(col);
      return col;
    }
    // ...an upright one turned by ry, of what is drawn as something finer (a rail): flags as it is to be taken by
    wallOf(lx, ly, lz, sx, sy, sz, ry, flags, tag) {
      const col = makeBox(this.wx(lx, lz), this.wz(lx, lz), this.y0 + ly, this.y0 + ly + sy, sx, sz, this.ry + ry, flags);
      col.tag = tag;
      staticGrid.add(col);
      return col;
    }
    // a slice of something round or pointed seen from above: the outline [[x, z]...] from ly up by h, or up to another outline (top) as many points long.
    // bare: its sides alone. Drawn only: what it stops is put down beside it
    slice(lx, ly, lz, h, pts, mat, { top = pts, bare = false } = {}) {
      parts.push({ shape: 'slice', x: this.wx(lx, lz), y: this.y0 + ly + h / 2, z: this.wz(lx, lz), sx: 1, sy: h, sz: 1, rx: 0, ry: this.ry, rz: 0, mat, pts, top, bare, skin: true });
    }
    cyl(lx, ly, lz, r, h, mat, o = {}) {
      const x = this.wx(lx, lz);
      const z = this.wz(lx, lz);
      const y = this.y0 + ly;
      const ry = this.ry + (o.ry || 0), slant = !!(o.rx || o.rz), [ex, ey, ez] = turned && slant ? eulerOf(ry, o.rx || 0, o.rz || 0) : [o.rx || 0, ry, o.rz || 0];
      parts.push({ shape: 'cyl', x, y: y + h / 2, z, sx: r * 2, sy: h, sz: r * 2, rx: ex, ry: ey, rz: ez, mat, sides: o.sides || 14 });
      if (whole && slant && o.collide !== false) run(x, y + h / 2, z, ry, o.rx || 0, o.rz || 0, [r * 1.8, h, r * 1.8], mat);
      else if (o.collide !== false && !slant) {
        const col = makeCyl(x, z, y, y + h, r, COL.STATIC);
        col.tag = mat;
        staticGrid.add(col);
      }
    }
    cone(lx, ly, lz, r, h, mat, sides = 4, o = {}) {
      const x = this.wx(lx, lz);
      const z = this.wz(lx, lz);
      parts.push({ shape: 'cone', x, y: this.y0 + ly + h / 2, z, sx: r * 2, sy: h, sz: r * 2, rx: 0, ry: this.ry + (o.ry ?? PI / 4), rz: 0, mat, sides });
      if (whole && o.collide !== false) layers(h, (at, t, k) => {
        const col = makeCyl(x, z, this.y0 + ly + at, this.y0 + ly + at + t, r * k * (sides < 6 ? 0.8 : 0.96), COL.STATIC);
        col.tag = mat;
        staticGrid.add(col);
      });
    }
    // triangular prism: triangle in local XY (width sx, height sy), extruded along Z (sz)
    prism(lx, ly, lz, sx, sy, sz, mat, o = {}) {
      const x = this.wx(lx, lz);
      const z = this.wz(lx, lz);
      parts.push({ shape: 'prism', x, y: this.y0 + ly + sy / 2, z, sx, sy, sz, rx: 0, ry: this.ry + (o.ry || 0), rz: 0, mat });
      if (whole && o.collide !== false) layers(sy, (at, t, k) => {
        const col = makeBox(x, z, this.y0 + ly + at, this.y0 + ly + at + t, sx * k, sz, this.ry + (o.ry || 0), COL.STATIC);
        col.tag = mat;
        staticGrid.add(col);
      });
    }
    // a bar w wide and h high from one point to another
    beam([ax, ay, az], [bx, by, bz], w, h, mat, o = {}) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz);
      this.box((ax + bx) / 2, (ay + by) / 2 - h / 2, (az + bz) / 2, w, h, l, mat, { ry: Math.atan2(dx, dz), rx: -Math.asin(dy / l), ...o });
    }
    // is (x,z) off this builder's levelled base? (a roadside site: everywhere; a place: outside its yard, where the
    // ground is whatever the hills are - a field or a traffic queue that runs on past the yard must not keep its height)
    open(x, z) {
      return this.ground || (this.yard !== null && Math.hypot(x - this.yard.x, z - this.yard.z) > this.yard.flat);
    }
    baseY(type, x, z, ry, o) {
      if (o.y !== undefined) return o.y;
      if (o.ly !== undefined) return this.y0 + o.ly;
      return o.ground || (o.ground !== false && this.open(x, z)) ? seatY(type, x, z, ry) : this.y0;
    }
    prop(type, lx, lz, ry = 0, o = {}) {
      const x = this.wx(lx, lz);
      const z = this.wz(lx, lz);
      const wry = this.ry + ry;
      const y = this.baseY(type, x, z, wry, o);
      const pr = { type, x, y, z, ry: wry, seed: o.seed ?? rng.int(0, 9999) };
      props.push(pr);
      if (!o.nocollide) addPropColliders(type, x, y, z, wry, pr);
      return { x, y, z, ry: wry };
    }
    loot(lx, lz, ly = 0.02) {
      const x = this.wx(lx, lz);
      const z = this.wz(lx, lz);
      const y = this.ground ? heightAt(x, z) + ly : this.y0 + ly;
      lootSpawns.push({ x, y, z, zone: this.zone });
    }
    // searchable container, optionally with its prop. h = interaction point height above the base.
    cont(ctype, lx, lz, o = {}) {
      const x = this.wx(lx, lz);
      const z = this.wz(lx, lz);
      const y = this.baseY(o.prop, x, z, this.ry + (o.ry || 0), o);
      if (o.prop) this.prop(o.prop, lx, lz, o.ry || 0, { y, seed: o.seed, nocollide: o.nocollide });
      containers.push({ x, y: y + (o.h ?? CONT_H[ctype] ?? 0.5), z, ry: this.ry + (o.ry || 0), ctype, zone: o.zone ?? this.zone });
    }
    // container attached to a prop point (e.g. the trunk of a wreck)
    contAt(ctype, x, y, z, ry, zone) {
      containers.push({ x, y, z, ry, ctype, zone: zone ?? this.zone });
    }
    partSpot(lx, lz, ly = 0.02) {
      const x = this.wx(lx, lz);
      const z = this.wz(lx, lz);
      partSpots.push({ x, y: (this.ground ? heightAt(x, z) : this.y0) + ly, z, zone: this.zone });
    }
    tree(lx, lz, variant, scale = 1) {
      extraTrees.push([this.wx(lx, lz), this.wz(lx, lz), variant, scale]);
    }
    clear(lx, lz, r) {
      clears.push([this.wx(lx, lz), this.wz(lx, lz), r]);
    }
    light(lx, ly, lz, kind) {
      lights.push({ x: this.wx(lx, lz), y: this.y0 + ly, z: this.wz(lx, lz), kind });
    }
    // a wreck with a searchable trunk
    wreck(type, lx, lz, ry, o = {}) {
      const p = this.prop(type, lx, lz, ry, o);
      if (o.trunk === false) return p;
      const back = type === 'pickup_truck' ? 2.9 : type === 'camper' ? 3.5 : 2.45;
      const tx = p.x + Math.sin(p.ry) * back;
      const tz = p.z + Math.cos(p.ry) * back;
      this.contAt(CONT.TRUNK, tx, p.y + 0.8, tz, p.ry, o.zone ?? (this.zone === ZONE.FOREST ? ZONE.ROADSIDE : this.zone));
      return p;
    }
    // wall from (x0,z0) to (x1,z1) local; openings: [{at, w, y0, y1, glass}]. more.skirt: [how high, of what] along its foot, both sides
    wall(x0, z0, x1, z1, h, t, mat, openings_ = [], ly = 0, more = null) {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const L = Math.hypot(dx, dz);
      const ux = dx / L;
      const uz = dz / L;
      const wry = Math.atan2(-dz, dx);
      const seg = (s0, s1, y0, y1, m = mat, collide = true) => {
        if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return;
        const sc = (s0 + s1) / 2;
        this.box(x0 + ux * sc, ly + y0, z0 + uz * sc, s1 - s0, y1 - y0, t, m, { ry: wry, collide });
        if (more?.skirt && y0 === 0 && collide) this.box(x0 + ux * sc, ly + 0.005, z0 + uz * sc, s1 - s0 + 0.012, Math.min(y1, more.skirt[0]), t + 0.03, more.skirt[1], { ry: wry, collide: false });
      };
      const ops = openings_.slice().sort((a, b) => a.at - b.at);
      let cur = 0;
      for (const o of ops) {
        const a = o.at - o.w / 2;
        const b = o.at + o.w / 2;
        seg(cur, a, 0, h);
        if (o.y0 > 0) seg(a, b, 0, o.y0);
        if (o.y1 < h) seg(a, b, o.y1, h);
        if (o.glass) seg(a, b, o.y0, o.y1, 'glass', false);
        cur = b;
        // doorways: door boards snap into these
        if (o.y0 === 0 && !o.glass && o.w <= 1.75) {
          const lx = x0 + ux * o.at;
          const lz = z0 + uz * o.at;
          openings.push({ x: this.wx(lx, lz), y: this.y0 + ly, z: this.wz(lx, lz), ry: this.ry + wry, w: o.w, h: Math.min(o.y1, h) });
        }
      }
      seg(cur, L, 0, h);
    }
    // rectangular building shell centered at (cx,cz) local, w along X, d along Z, doors/windows per side
    // sides: n (-Z front), s (+Z back), w (-X), e (+X): arrays of openings with `at` measured from the side's start corner
    room(cx, cz, w, d, h, mat, sides = {}, o = {}) {
      const t = o.t || 0.25;
      const x0 = cx - w / 2;
      const x1 = cx + w / 2;
      const z0 = cz - d / 2;
      const z1 = cz + d / 2;
      this.wall(x0, z0, x1, z0, h, t, mat, sides.n || []);
      this.wall(x1, z1, x0, z1, h, t, mat, sides.s || []);
      this.wall(x0, z1, x0, z0, h, t, mat, sides.w || []);
      this.wall(x1, z0, x1, z1, h, t, mat, sides.e || []);
      if (o.floor !== false) this.box(cx, 0, cz, w, 0.12, d, o.floorMat || 'planks', { collide: true });
      this.roof(cx, cz, w, d, h, mat, o);
      this.clear(cx, cz, Math.hypot(w, d) / 2 + 1.5);
    }
    roofSpan(cx, cz, hx, hz, h, rise = 0) {
      roofs.push({ x: this.wx(cx, cz), z: this.wz(cx, cz), c: this.c, s: this.s, hx, hz, y: this.y0 + h, rise });
    }
    roof(cx, cz, w, d, h, mat, o) {
      const t = o.t || 0.25;
      if (o.roof === 'gable') this.roofSpan(cx, cz, w / 2 + 0.35, d / 2 + 0.45, h, o.roofH || w * 0.35);
      else if (o.roof === 'gableZ') this.roofSpan(cx, cz, w / 2 + 0.45, d / 2 + 0.35, h, -(o.roofH || d * 0.35));
      else if (o.roof === 'flat') this.roofSpan(cx, cz, w / 2 + 0.3, d / 2 + 0.3, h, 0.3);
      if (o.roof === 'gable') {
        const rh = o.roofH || w * 0.35;
        if (whole) for (const q of [-1, 1]) this.prism(cx, h, cz + q * (d / 2 - t / 2 + 0.03), w + 0.02, rh, t + 0.02, mat);
        else this.prism(cx, h, cz, w + 0.1, rh, d + 0.1, mat);
        const ang = Math.atan2(rh, w / 2);
        const slab = Math.hypot(w / 2, rh) + 0.45;
        const off = (Math.hypot(w / 2, rh) + 0.45) / 2 - 0.2;
        const rmat = o.roofMat || 'shingles';
        // two slopes (rotate about local Z)
        this.box(cx - Math.cos(ang) * off, h + rh - Math.sin(ang) * off - 0.05, cz, slab, 0.14, d + 0.9, rmat, { rz: ang, collide: whole });
        this.box(cx + Math.cos(ang) * off, h + rh - Math.sin(ang) * off - 0.05, cz, slab, 0.14, d + 0.9, rmat, { rz: -ang, collide: whole });
      } else if (o.roof === 'gableZ') {
        // ridge along X: build prism rotated 90deg
        const rh = o.roofH || d * 0.35;
        if (whole) for (const q of [-1, 1]) this.prism(cx + q * (w / 2 - t / 2 + 0.03), h, cz, d + 0.02, rh, t + 0.02, mat, { ry: PI / 2 });
        else this.prism(cx, h, cz, d + 0.1, rh, w + 0.1, mat, { ry: PI / 2 });
        const ang = Math.atan2(rh, d / 2);
        const slab = Math.hypot(d / 2, rh) + 0.45;
        const off = slab / 2 - 0.2;
        const rmat = o.roofMat || 'shingles';
        this.box(cx, h + rh - Math.sin(ang) * off - 0.05, cz - Math.cos(ang) * off, slab, 0.14, w + 0.9, rmat, { ry: PI / 2, rz: -ang, collide: whole });
        this.box(cx, h + rh - Math.sin(ang) * off - 0.05, cz + Math.cos(ang) * off, slab, 0.14, w + 0.9, rmat, { ry: PI / 2, rz: ang, collide: whole });
      } else if (o.roof === 'flat') {
        this.box(cx, h, cz, w + 0.6, 0.3, d + 0.6, o.roofMat || 'concrete', { collide: true });
      }
    }
    // open-sided shelter: posts + roof slab
    shelter(cx, cz, w, d, h, roofMat = 'tin', postMat = 'planks') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.cyl(cx + sx * (w / 2 - 0.2), 0, cz + sz * (d / 2 - 0.2), 0.11, h, postMat, { sides: 6 });
      this.box(cx, h, cz, w + 0.5, 0.14, d + 0.5, roofMat, { collide: false });
      this.roofSpan(cx, cz, w / 2 + 0.25, d / 2 + 0.25, h, 0.14);
    }
  }

  const door = (at, w = 1.3) => ({ at, w, y0: 0, y1: 2.2 });
  const win = (at, w = 1.2, y0 = 1.05, y1 = 2.0) => ({ at, w, y0, y1, glass: true });
  const gap = (at, w, y1) => ({ at, w, y0: 0, y1 });

  return { staticGrid, structGrid, parts, props, lootSpawns, containers, partSpots, openings, extraTrees, lights, roofs, clears, addPropColliders, laid, footprint, seatY, solidsOf, solidsMeet, propBlocked, Builder, door, win, gap };
}

// interaction point height of each container kind (above its base)
const CONT_H = {
  [CONT.CRATE]: 0.6,
  [CONT.AMMO_BOX]: 0.45,
  [CONT.TRUNK]: 0.8,
  [CONT.DUFFEL]: 0.22,
  [CONT.LOCKER]: 1.0,
  [CONT.CABINET]: 0.6,
  [CONT.TOOLBOX]: 0.2,
  [CONT.SHELF]: 1.0,
  [CONT.DUMPSTER]: 0.9,
  [CONT.LOGPILE]: 0.8,
  [CONT.FRIDGE]: 1.0,
  [CONT.STRONGBOX]: 0.5,
};

// one of a weighted list [[what, weight], ...], drawn with one number from rng
export function pickWeighted(rng, list) {
  let total = 0;
  for (const [, w] of list) total += w;
  let r = rng() * total;
  for (const [what, w] of list) {
    r -= w;
    if (r <= 0) return what;
  }
  return list[0][0];
}
