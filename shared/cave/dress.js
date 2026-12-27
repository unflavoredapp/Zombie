// What stands and lies in the cave: the rock's own shapes (forms: drawn by client/render/cave.js, solid here), the camps
// of whoever went down before, the saltpetre works of 1812 in the Rotunda and at Booth's, the huts of the doctor's
// patients, the lamps of the old tour, and where the dead wait.
import { CONT, ZONE } from '../defs.js';
import { WATER_LEVEL } from '../constants.js';
import { mulberry32 } from '../rng.js';
import { makeCyl, makeBox, footprintContains } from '../collision.js';
import { ROOMS, WAYS, WELLS, PIT, START, FALL, PART_SPOTS, room } from './layout.js';

// forms: [x, y, z, r, h, kind, seed]. kind 0 a stalagmite, 1 a stalactite, 2 a column floor to roof, 3 a boulder,
// 4 flowstone against the wall
export const FORM = { MITE: 0, TITE: 1, COLUMN: 2, BOULDER: 3, FLOW: 4 };

export function dressCave({ seed, kit, shape }) {
  const rng = mulberry32((seed ^ 0x51c3a7) >>> 0);
  const { Builder, staticGrid, partSpots } = kit;
  const { heightAt, roofAt, sdf } = shape;
  const forms = [];
  const keep = [[FALL.x, FALL.z, 9], [START.x, START.z, 7], ...WELLS.flatMap((w) => [[w.stand.x, w.stand.z, 3.4], [w.foot.x, w.foot.z, 3.4]])];
  const clear = (x, z, r) => sdf(x, z) < -r - 0.35 && !keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + r) && !staticGrid.query(x, z, r, []).some((c) => footprintContains(c, x, z, r + 0.5));
  const form = (x, z, r, h, kind) => {
    const y = kind === FORM.TITE ? roofAt(x, z) : heightAt(x, z);
    forms.push([x, y, z, r, h, kind, rng.int(0, 9999)]);
    if (kind === FORM.TITE) return;
    const c = makeCyl(x, z, y - 1, y + h * (kind === FORM.MITE ? 0.8 : 0.9), kind === FORM.MITE ? r * 0.62 : r * 0.85);
    c.tag = 'rock';
    staticGrid.add(c);
  };
  // a place on a passage or in a room: a builder there, its props on the ground
  const at = (x, z, ry, zone) => {
    const b = new Builder(x, z, ry, heightAt(x, z));
    b.zone = zone;
    b.ground = true;
    return b;
  };
  const inRoom = (name, ry = 0) => {
    const r = room(name);
    return at(r.x, r.z, ry, r.zone);
  };
  const sd = () => rng.int(0, 9999);
  const lamp = (x, z, up = 1.9) => kit.lights.push({ x, y: heightAt(x, z) + up, z, kind: 'lamp' });

  // ---- the way along each passage: which way it runs, how wide
  const walk = (w, step, fn) => {
    let n = 0;
    for (let s = 0; s + 1 < w.pts.length; s++) {
      const [ax, az, , aw] = w.pts[s];
      const [bx, bz, , bw] = w.pts[s + 1];
      const len = Math.hypot(bx - ax, bz - az);
      for (let d = step * 0.5; d < len; d += step) {
        const t = d / len;
        fn(ax + (bx - ax) * t, az + (bz - az) * t, Math.atan2(bx - ax, bz - az), aw + (bw - aw) * t, n++, w);
      }
    }
  };
  const roomNear = (x, z, pad) => ROOMS.some((r) => Math.hypot(x - r.x, z - r.z) < r.r + pad);

  // ---- the fall of rock that shuts the entrance, and what the blast will go in: the way out
  const fy = heightAt(FALL.x, FALL.z);
  for (const [dx, dz, r, h] of [[-4.6, -1, 2.5, 3.4], [-1.6, -2.4, 2.9, 5], [2.2, -2.2, 2.8, 4.6], [5.2, -0.4, 2.4, 3.2], [0.4, -4.6, 3.2, 6], [-3.6, 2.2, 1.1, 1.1], [4, 2.6, 1.3, 1.2]]) form(FALL.x + dx, FALL.z + dz, r, h, FORM.BOULDER);
  const mouth = at(FALL.x, FALL.z, FALL.ry, ZONE.CV_ENTRANCE);
  mouth.prop('rubble_pile', 7.4, 1.4, 0.4, { seed: 1 });
  mouth.box(-2.1, 0, 0.6, 0.24, 3, 0.24, 'planks', { rz: 0.24 });
  mouth.box(2.3, 0, 0.4, 0.24, 2.7, 0.24, 'planks', { rz: -0.3 });
  lamp(FALL.x - 1, FALL.z + 5.4, 2.6);

  // ---- the first camp, just inside
  {
    const b = at(START.x, START.z, 0.25, ZONE.CV_ENTRANCE);
    b.prop('generator', 3, -3.4, 0.4, { seed: 0 });
    b.prop('barrel', -3.2, 2.6, 0, { seed: 2 });
    b.light(-3.2, 1, 2.6, 'embers');
    b.cont(CONT.CRATE, 3, 2.8, { prop: 'crate', ry: 0.2, seed: sd() });
    b.prop('field_cot', -3.1, -2.6, 0.2, { seed: 0 });
    b.loot(1, 1.6);
    b.loot(-1.4, 3.1);
  }
  // ---- the saltpetre vats: plank boxes in the Rotunda and at Booth's, and the bored logs that carried the water
  for (const [name, spots] of [['rotunda', [[-9, 7], [-3.4, 10], [3, 11.4]]], ['booth', [[-7, -7], [0, -9.6], [7, -8]]]]) {
    const b = inRoom(name, name === 'booth' ? 0.4 : 1.1);
    for (const [lx, lz] of spots) {
      const x = b.wx(lx, lz);
      const z = b.wz(lx, lz);
      const v = at(x, z, b.ry, b.zone);
      v.ground = false;
      for (const s of [-1, 1]) {
        v.box(s * 1.7, -0.2, 0, 0.16, 1.5, 3, 'planks');
        v.box(0, -0.2, s * 1.42, 3.4, 1.5, 0.16, 'planks');
      }
      v.box(0, -0.2, 0, 3.2, 1.05, 2.7, 'dirt', { collide: false });
    }
  }
  walk(WAYS.find((w) => w.name === 'broadway'), 9, (x, z, ry, hw, n) => {
    const b = at(x, z, ry, ZONE.CV_CHURCH);
    const lx = -hw * 0.62;
    if (clear(b.wx(lx, 0), b.wz(lx, 0), 0.6) && n % 5 !== 4) b.sub(0, 0).box(lx, 0.12, 0, 0.32, 0.3, 8.4, 'planks');
  });
  // ---- the Methodist Church: log benches before a ledge of rock
  {
    const b = inRoom('church', 0.5);
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) b.prop('log_bench', s * 3, k * 2.3 - 1, 0, { seed: k });
    b.prop('altar', 0, -7, 0, { seed: 0 });
    b.prop('skeleton', 1.8, -5.6, 1, { nocollide: true, seed: 0 });
  }
  // ---- the Giant's Coffin: one rock, 14 m long, 5.5 wide, 4.6 high, the way down behind it
  {
    const r = room('coffin');
    const [x, z] = [r.x + 4.5, r.z + 5.5];
    for (const [d, w, h] of [[-4.4, 2.7, 4.3], [0, 3, 4.7], [4.4, 2.8, 4.2]]) form(x + d * 0.93, z + d * 0.36, w, h, FORM.BOULDER);
  }
  // ---- Dr. Croghan's huts: rough stone, roofless, where he put his consumptives in 1842
  {
    const b = inRoom('huts', 0.7);
    for (const lz of [-5.6, 4.4]) {
      b.sub(0, lz).room(0, 0, 5.4, 3.6, 2.2, 'concrete', { n: [{ at: 2.7, w: 1.3, y0: 0, y1: 2.05 }] }, { roof: false, floor: false });
      b.prop('field_cot', -1.7, lz + 0.4, 0, { seed: 1 });
      b.cont(CONT.CABINET, 1.9, lz + 1.1, { prop: 'cabinet', ry: Math.PI, seed: sd() });
      b.loot(0.4, lz + 0.8);
    }
  }
  // ---- camps: whoever went down before you. [room, lx, lz, ry]: tents, a fire, what they carried
  const CAMPS = [['chief', 8, 12, 0.4], ['chief', -14, -12, 2], ['wright', 6, 6, 1.1], ['star', -5, 6, 0.3], ['rafinesque', -4, 4, 1.2], ['relief', 2, -7, 2.4], ['river', 4, 9, 0.7], ['cascade', 5, -8, 1.9], ['bull', -4, -6, 0.2], ['croghan', -3, 2, 1], ['gothic', 2, 6, 2.2]];
  for (const [name, lx, lz, ry] of CAMPS) {
    const r = room(name);
    const [cx, cz] = [r.x + lx, r.z + lz];
    if (!clear(cx, cz, 3)) continue;
    const b = at(cx, cz, ry, r.zone);
    b.prop('campfire', 0, 0, 0, { seed: sd() });
    b.light(0, 0.5, 0, 'embers');
    if (clear(b.wx(3.4, 0.6), b.wz(3.4, 0.6), 1.5)) b.prop('tent', 3.4, 0.6, -Math.PI / 2 + 0.2, { seed: sd() });
    if (clear(b.wx(-3, 1.4), b.wz(-3, 1.4), 1)) b.prop('field_cot', -3, 1.4, 0.4, { seed: sd() });
    for (const [kind, prop, x, z, solid] of [[CONT.CRATE, 'crate', -2.4, -2.6, 1], [CONT.DUFFEL, 'duffel_bag', 1.8, 2.8, 0], [rng.chance(0.5) ? CONT.AMMO_BOX : CONT.TOOLBOX, null, 2.6, -2.4, 1]]) {
      if (sdf(b.wx(x, z), b.wz(x, z)) > -0.8) continue;
      b.cont(kind, x, z, { prop: prop || (kind === CONT.AMMO_BOX ? 'military_crate' : 'toolbox'), ry: rng.range(0, 6), nocollide: !solid, seed: sd() });
    }
    b.prop(rng.pick(['skeleton', 'corpse', 'body_bag', 'bones']), -1.2, 2.4, rng.range(0, 6), { nocollide: true, seed: sd() });
    b.loot(1.4, -1.6);
    b.loot(-1.8, 0.8);
  }
  // ---- River Hall's benches, and the boats that took the tours down Echo River
  {
    const b = inRoom('river', 0.4);
    for (let k = 0; k < 4; k++) b.prop('street_bench', -7 + k * 3.2, -5, 0, { seed: k });
    b.cont(CONT.LOCKER, -9, -10, { prop: 'locker', ry: 0.6, seed: sd() });
    b.cont(CONT.STRONGBOX, 8, -9, { prop: 'strongbox', ry: 0, seed: 0 });
  }
  for (const [x, z, ry] of [[28, 291, 1.4], [-52, 282, 1.7], [-398, 268, 0.4], [214, 184, 0.2]]) if (clear(x, z, 1.6)) at(x, z, ry, ZONE.CV_ECHO).prop('boat', 0, 0, 0, { seed: sd() });
  // the divers' dump on the sand of the Great Walk, and one in Cascade Hall: tanks (ITEM.AIR_TANK: defs/loot.js 'dive')
  for (const [x, z, zone] of [[4, 291, ZONE.CV_ECHO], [-22, 287, ZONE.CV_ECHO], [-418, 262, ZONE.CV_CASCADE], [-172, 74, ZONE.CV_MAELSTROM], [219, 171, ZONE.CV_STYX],
    // (...and by the shafts: rope to go down them, ITEM.ROPE)
    [244, -254, ZONE.CV_ROTUNDA], [-46, -142, ZONE.CV_COFFIN], [-386, -120, ZONE.CV_CHIEF], [-88, -338, ZONE.CV_GOTHIC], [356, 356, ZONE.CV_CRYSTAL], [38, 370, ZONE.CV_HADES]]) {
    const b = at(x, z, 0.3, zone);
    b.cont(CONT.DIVE, 0, 0, { prop: 'military_crate', ry: 0.3, seed: sd() });
    b.prop('duffel_bag', 1.2, 0.8, 1, { nocollide: true, seed: sd() });
  }
  // ---- the hoist over the pit: a plank bridge short cut across a corner of the rim is not there any more
  lamp(PIT.x + 12, PIT.z - 12.6, 1.8);

  // ---- what a lost expedition had with it, where hardly anybody gets to; and rounds in every room worth holding
  for (const [name, lx, lz] of [['grotto', 5, -5], ['crystal', 11, 9], ['hades', -9, -6], ['snowball', -5, 5], ['marion', -6, -4], ['roaring', 12, -10], ['cascade', -9, 10], ['bull', 8, 9], ['maelstrom', 20, -18], ['thule', -3, 3]]) {
    const r = room(name);
    const [x, z] = [r.x + lx, r.z + lz];
    if (sdf(x, z) > -1.2) continue;
    at(x, z, 0, r.zone).cont(CONT.CACHE, 0, 0, { prop: 'military_crate', ry: rng.range(0, 6), seed: sd() });
    keep.push([x, z, 1.8]);
    lamp(x + 1.3, z + 0.6, 1.1);
  }
  for (const r of ROOMS) if (r.r > 11 && r.y > 0 && r.name !== 'mouth') {
    const a = rng.range(0, 6.283);
    const [x, z] = [r.x + Math.cos(a) * r.r * 0.6, r.z + Math.sin(a) * r.r * 0.6];
    if (clear(x, z, 1)) at(x, z, 0, r.zone).cont(CONT.AMMO_BOX, 0, 0, { prop: 'military_crate', ry: rng.range(0, 6), seed: sd() });
  }

  // ---- where the parts of the blast lie
  for (const [supply, name, lx, lz] of PART_SPOTS) {
    const r = room(name);
    let [x, z] = [r.x + lx, r.z + lz];
    // (off whatever stands there: toward the middle till there is room)
    for (let k = 0; k < 12 && !clear(x, z, 0.7); k++) {
      x += (r.x - x) * 0.14 + rng.range(-0.8, 0.8);
      z += (r.z - z) * 0.14 + rng.range(-0.8, 0.8);
    }
    const b = at(x, z, 0, r.zone);
    b.partSpot(0, 0);
    partSpots[partSpots.length - 1].supply = supply;
    keep.push([x, z, 1.6]);
  }

  // ---- Frozen Niagara: a curtain of flowstone down the wall of its shaft, all round but where it is come in at
  {
    const w = WELLS.find((q) => q.name === 'niagara');
    for (let k = 0; k < 26; k++) {
      const a = w.dir + 0.75 + (k / 25) * (Math.PI * 2 - 1.5);
      const r = w.r - 0.7 - (k % 3) * 0.55;
      const [x, z] = [w.x + Math.cos(a) * r, w.z + Math.sin(a) * r];
      const [rad, h] = [rng.range(1, 1.8), rng.range(5, 17)];
      if (!WAYS.some((q) => q.pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 6.5)) && !keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + rad)) form(x, z, rad, h, FORM.FLOW);
    }
  }
  // ---- down the passages: the tour's lamps (some still burn), what was dropped, breakdown off the roof
  for (const w of WAYS) {
    const wet = (x, z) => heightAt(x, z) < WATER_LEVEL + 0.3;
    walk(w, 7, (x, z, ry, hw, n) => {
      if (w.lit && n % 3 === 1 && rng.chance(0.72)) lamp(x, z);
      if (wet(x, z)) return;
      const b = at(x, z, ry, w.zone);
      const side = rng.chance(0.5) ? 1 : -1;
      const edge = (r) => side * (hw - r - 0.9);
      const roll = rng();
      const [px, pz] = [b.wx(edge(0.6), 0), b.wz(edge(0.6), 0)];
      if (hw > 3 && clear(px, pz, 0.6)) {
        if (roll < 0.1) b.cont(CONT.DUFFEL, edge(0.6), 0, { prop: 'duffel_bag', ry: rng.range(0, 6), nocollide: true, seed: sd() });
        else if (roll < 0.17) b.cont(CONT.CRATE, edge(0.6), 0, { prop: 'crate', ry: rng.range(0, 6), seed: sd() });
        else if (roll < 0.4) b.loot(edge(0.6), 0);
        else if (roll < 0.52) b.prop(rng.pick(['skeleton', 'corpse', 'bones', 'debris', 'blood_pool']), edge(0.6), 0, rng.range(0, 6), { nocollide: true, seed: sd() });
      }
      if (hw > 3.6 && !roomNear(x, z, 0)) for (let k = 0; k < 2; k++) {
        const o = rng.pick([-1, 1]) * rng.range(hw * 0.66, hw - 0.4);
        const [fx, fz] = [b.wx(o, rng.range(-3, 3)), b.wz(o, rng.range(-3, 3))];
        if (rng.chance(0.55) && sdf(fx, fz) < -0.4) form(fx, fz, rng.range(0.4, 1.5), rng.range(0.4, 1.7), FORM.BOULDER);
      }
    });
  }
  // ---- the rooms: columns and stalagmites round their walls, breakdown in the big ones, their lamps
  const TITLES = new Set(['mouth', 'bell1', 'bell2', 'bell3', 'dome']);
  for (const r of ROOMS) {
    if (r.lit || r.name === 'crystal' || r.name === 'hades') for (let k = 0; k < Math.max(2, Math.round(r.r / 5)); k++) {
      const a = (k / Math.max(2, Math.round(r.r / 5))) * 6.283 + 0.4;
      const [x, z] = [r.x + Math.cos(a) * r.r * 0.68, r.z + Math.sin(a) * r.r * 0.68];
      if (sdf(x, z) < -1 && rng.chance(0.8)) lamp(x, z);
    }
    if (TITLES.has(r.name)) continue;
    const deep = r.y < 12;
    for (let k = Math.round(r.r * (deep ? 1.5 : 0.9)); k > 0; k--) {
      const a = rng.range(0, 6.283);
      const d = r.r * Math.sqrt(rng.range(deep ? 0.35 : 0.5, 1));
      const [x, z] = [r.x + Math.cos(a) * d, r.z + Math.sin(a) * d];
      const y = heightAt(x, z);
      const room_ = roofAt(x, z) - y;
      const roll = rng();
      const rad = rng.range(0.25, 0.85);
      if (!clear(x, z, rad + 0.25)) continue;
      if (roll < 0.16 && room_ < 9) form(x, z, rad, room_, FORM.COLUMN);
      else if (roll < (deep ? 0.6 : 0.38) && y > WATER_LEVEL - 3) form(x, z, rad, Math.min(room_ * 0.6, rng.range(0.7, 3.4)), FORM.MITE);
      else if (y > WATER_LEVEL) form(x, z, rng.range(0.5, r.r > 25 ? 2.6 : 1.7), rng.range(0.5, r.r > 25 ? 2.2 : 1.4), FORM.BOULDER);
    }
    for (let k = Math.round(r.r * (deep ? 2.4 : 1)); k > 0; k--) {
      const a = rng.range(0, 6.283);
      const d = r.r * Math.sqrt(rng());
      const [x, z] = [r.x + Math.cos(a) * d, r.z + Math.sin(a) * d];
      const h = roofAt(x, z) - Math.max(WATER_LEVEL, heightAt(x, z));
      if (sdf(x, z) < -0.5 && h > 4) form(x, z, rng.range(0.12, 0.45), Math.min(h - 3, rng.range(0.6, 3.6)), FORM.TITE);
    }
  }
  // ---- where the dead stand about; where the drowned lie on the riverbeds; what hangs from the roof; the thing below
  const dens = [];
  const swimmers = [];
  const perches = [];
  for (const w of WAYS) walk(w, 12, (x, z, ry, hw, n) => {
    if (Math.hypot(x - START.x, z - START.z) < 60) return;
    if (heightAt(x, z) < WATER_LEVEL - 2.2) {
      if (n % 2 === 0) swimmers.push({ x, z });
    } else if (heightAt(x, z) > WATER_LEVEL - 0.6) {
      if (rng.chance(0.5)) dens.push({ x, y: heightAt(x, z), z });
      if (n % 3 === 2 && hw > 2.4) perches.push({ x, z });
    }
  });
  for (const w of WELLS) {
    if (w.floor > 0) for (let i = 0; i < 2; i++) perches.push({ x: w.x - Math.cos(w.dir + i - 0.5) * w.r * 0.5, z: w.z - Math.sin(w.dir + i - 0.5) * w.r * 0.5 });
    lamp(w.stand.x + Math.sin(w.dir) * 2.4, w.stand.z - Math.cos(w.dir) * 2.4, 1.8);
  }
  for (const [name, k] of [['bell4', 1], ['bell5', 1], ['deadsea', 2], ['lethe', 4], ['bell1', 1], ['bell2', 1], ['bell3', 1]]) for (let i = 0; i < k; i++) swimmers.push({ x: room(name).x + i * 3 - k, z: room(name).z + (i % 2) * 5 - 2 });
  swimmers.push({ x: PIT.x + 3, z: PIT.z - 2 });
  for (const r of ROOMS) if (r.y > 0 && r.r > 11 && r.name !== 'maelstrom') for (let k = 0; k < 2; k++) {
    const a = rng.range(0, 6.283);
    const [x, z] = [r.x + Math.cos(a) * r.r * 0.5, r.z + Math.sin(a) * r.r * 0.5];
    if (Math.hypot(x - START.x, z - START.z) > 60) perches.push({ x, z });
  }
  const crowds = [];
  for (const [name, n, r] of [['crystal', 10, 13], ['roaring', 12, 15], ['hades', 8, 10], ['chief', 15, 16], ['wright', 11, 13], ['church', 7, 8], ['booth', 7, 9], ['rafinesque', 7, 8], ['river', 9, 11], ['relief', 6, 8], ['star', 6, 8], ['cascade', 9, 10], ['bull', 8, 9], ['croghan', 5, 6], ['maelstrom', 10, 20], ['dome', 6, 9], ['gothic', 5, 7]]) crowds.push({ x: room(name).x, z: room(name).z, n, r, zone: room(name).zone });
  void makeBox;
  void fy;
  return { forms, dens, swimmers, perches, crowds, lair: { x: room('maelstrom').x, z: room('maelstrom').z } };
}
