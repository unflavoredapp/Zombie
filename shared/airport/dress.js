// The last pass over the airport (airport.js), once everything that has a place of its own stands: every hall, shop,
// office and shed is filled along its walls and across its floor with what people left (dressRooms), the ramp with what
// worked there (dressRamp), then whatever looks as if it could be searched can be (searchables), and the crowds
// are set down where people were waiting when it happened (crowdSpots).
import { ZONE, CONT } from '../defs.js';
import { COL, footprintContains } from '../collision.js';
import { LEVEL, PAVED } from './layout.js';

const PI = Math.PI;
const FL = 0.12;

// what stands along the walls and out on the floor, by what became of the room
const WALLS = {
  gate: ['waiting_chairs', 'vending_machine', 'trash_bin', 'newspaper_box', 'phone_booth', 'waiting_chairs', 'filing_cabinet', 'waiting_chairs', 'locker', 'display_fridge'],
  aid: ['field_cot', 'iv_stand', 'hospital_bed', 'medical_cart', 'field_cot', 'locker', 'gurney', 'field_cot', 'body_bag', 'privacy_curtain'],
  held: ['sandbags', 'military_crate', 'field_cot', 'locker', 'barrel', 'sandbags', 'crate', 'door_barricade', 'shelf', 'generator'],
  shops: ['shop_gondola', 'display_fridge', 'checkout_counter', 'vending_machine', 'shelf', 'shop_gondola', 'crate', 'trash_bin', 'tv_set', 'bookshelf'],
  office: ['filing_cabinet', 'office_desk', 'bookshelf', 'cabinet', 'locker', 'sofa', 'tv_set', 'table', 'vending_machine', 'fridge'],
  shed: ['shelf', 'crate', 'barrel', 'pallet', 'locker', 'tire_pile', 'generator', 'fuel_tank', 'crate', 'saw_table'],
};
const FLOOR = {
  gate: ['waiting_chairs', 'baggage_cart', 'waiting_chairs', 'stroller', 'trash_bin', 'shopping_cart'],
  aid: ['field_cot', 'hospital_bed', 'gurney', 'iv_stand', 'medical_cart', 'wheelchair'],
  held: ['sandbags', 'field_cot', 'crate', 'jersey_barrier', 'table', 'concertina'],
  shops: ['shop_gondola', 'shop_gondola', 'shopping_cart', 'checkout_counter', 'stock_spill', 'crate_small'],
  office: ['office_desk', 'table', 'chair', 'office_chair', 'office_desk', 'sofa'],
  shed: ['crate', 'pallet', 'baggage_cart', 'barrel', 'crate_small', 'cart'],
};
const LIES = ['suitcases', 'suitcases', 'paper_scatter', 'litter', 'glass_shards', 'ceiling_debris', 'skeleton', 'corpse', 'blood_pool', 'debris', 'body_bag', 'stroller'];
const BIG = new Set([ZONE.AP_TERMINAL, ZONE.AP_CONC_A, ZONE.AP_CONC_B, ZONE.AP_CONC_C, ZONE.AP_CONC_D]);

export function dressRooms({ rng, kit, ck }) {
  // is there a wall at (lx, lz) of builder b's frame, y m up it
  const _on = [];
  const onWall = (b, lx, y, lz) => {
    const x = b.wx(lx, lz), z = b.wz(lx, lz);
    return kit.staticGrid.query(x, z, 0.5, _on).some((c) => typeof c.tag === 'string' && c.y0 <= b.y0 + y && c.y1 >= b.y0 + y && footprintContains(c, x, z, 0.12));
  };
  const { Builder, zoneOf } = kit;
  for (const R of ck.rooms) {
    const b = new Builder(R.x, R.z, R.ry, R.y);
    b.zone = zoneOf(R.x, R.z);
    const long = Math.max(R.w, R.d);
    const kind = () => (BIG.has(b.zone) ? rng.pick(['gate', 'gate', 'gate', 'aid', 'held', 'shops']) : long > 30 ? 'shed' : rng.pick(['office', 'office', 'held']));
    const put = (type, x, z, ry) => ck.extra(b, type, x, z, ry, { ly: FL });
    // (a stretch of 14 m of a long hall is of one kind, then another)
    const alongZ = R.d >= R.w;
    const kinds = Array.from({ length: Math.ceil(long / 14) + 1 }, kind);
    const kindAt = (x, z) => kinds[Math.max(0, Math.min(kinds.length - 1, Math.floor(((alongZ ? z : x) + long / 2) / 14)))];
    for (let s = -R.d / 2 + 1.6; s < R.d / 2 - 1.4; s += rng.range(2.3, 3.6)) for (const sx of [-1, 1]) if (rng.chance(0.74)) put(rng.pick(WALLS[kindAt(sx * R.w / 2, s)]), sx * (R.w / 2 - 0.85), s, sx * PI / 2);
    for (let s = -R.w / 2 + 1.6; s < R.w / 2 - 1.4; s += rng.range(2.3, 3.6)) for (const sz of [-1, 1]) if (rng.chance(0.7)) put(rng.pick(WALLS[kindAt(s, sz * R.d / 2)]), s, sz * (R.d / 2 - 0.85), sz > 0 ? 0 : PI);
    // (across the floor: a thing every 22 square metres or so, never where it shuts the hall: a clear way is kept each side)
    for (let n = Math.round((R.w * R.d) / 22); n > 0; n--) {
      const x = rng.range(-1, 1) * (R.w / 2 - 2.4);
      const z = rng.range(-1, 1) * (R.d / 2 - 2.4);
      if (rng.chance(0.42)) put(rng.pick(FLOOR[kindAt(x, z)]), x, z, rng.int(0, 3) * (PI / 2) + rng.range(-0.25, 0.25));
      else b.prop(rng.pick(LIES), x, z, rng.range(0, 6), { nocollide: true, ly: FL, seed: rng.int(0, 5) });
      if (rng.chance(0.13)) b.loot(x + 0.7, z + 0.5, FL + 0.02);
    }
    // marks on the walls: what the army sprayed, what the damp left
    for (const [w, len, ry, off] of [[0, R.w, 0, R.d / 2], [1, R.d, PI / 2, R.w / 2]]) for (let s = -len / 2 + 4; s < len / 2 - 3; s += rng.range(9, 17)) for (const side of [-1, 1]) {
      if (!rng.chance(0.5)) continue;
      const cell = rng.pick(['xcode_a', 'xcode_b', 'rust_a', 'rust_b']);
      const face = off - 0.16;
      // (on a wall: not across a window or a doorway in it)
      const [px, pz] = w ? [side * off, s] : [s, side * off];
      if ([-0.55, 0, 0.55].some((o) => [1.4, 2, 2.6].some((h) => !onWall(b, w ? px : px + o, h, w ? pz + o : pz)))) continue;
      if (w) ck.signAt(b, side * face, 2, s, side * PI / 2, 1.2, 1.2, cell, { grime: cell[0] === 'r' });
      else ck.signAt(b, s, 2, side * face, side > 0 ? 0 : PI, 1.2, 1.2, cell, { grime: cell[0] === 'r' });
    }
  }
}

// out on the ramp and the pads: trains of carts, trucks, containers, cones, what was dropped by whoever ran for a plane
export function dressRamp({ rng, plan, kit, ck }) {
  const { Builder, zoneOf, levelRoad } = kit;
  const THINGS = ['baggage_cart', 'baggage_cart', 'baggage_cart', 'traffic_cones', 'traffic_cones', 'shipping_container', 'box_truck', 'pickup_truck', 'army_truck', 'car_wreck', 'van_wreck', 'barrel', 'pallet', 'crate', 'jersey_barrier', 'floodlight_tower', 'fuel_tank', 'generator', 'tire_pile', 'sandbag_nest', 'triage_tent', 'ambulance', 'dumpster', 'city_bus'];
  for (const p of PAVED) {
    const b = new Builder(p.x, p.z, p.ry, LEVEL);
    for (let n = Math.min(64, Math.round((p.hx * p.hz * 4) / 230)); n > 0; n--) {
      const lx = rng.range(-0.95, 0.95) * p.hx;
      const lz = rng.range(-0.95, 0.95) * p.hz;
      const [x, z] = [b.wx(lx, lz), b.wz(lx, lz)];
      b.zone = zoneOf(x, z);
      if (levelRoad(x, z) < 6.5 || Math.hypot(x - plan.head.x, z - plan.head.z) < 26 || kit.keep.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r)) continue;
      const t = rng.pick(THINGS);
      const ry = rng.range(0, 6.28);
      if (!ck.extra(b, t, lx, lz, ry, { ly: 0 })) continue;
      // (a train of carts: two or three behind the first)
      if (t === 'baggage_cart') for (let k = 1; k <= rng.int(1, 3); k++) ck.extra(b, t, lx + Math.sin(ry) * 3.3 * k, lz + Math.cos(ry) * 3.3 * k, ry + rng.range(-0.1, 0.1), { ly: 0 });
      b.prop(rng.pick(LIES), lx + 3, lz + 1, ry, { nocollide: true, ly: 0.01, seed: rng.int(0, 5) });
      if (rng.chance(0.2)) b.loot(lx - 3, lz + 1.4, 0.04);
    }
  }
}

// ---- what can be searched: everything somebody would look in. type -> [container kind, how high it is reached at, share
// of them that hold anything (the rest were gone through by whoever was here before: nothing is offered)]
const SEARCH = {
  suitcases: [CONT.DUFFEL, 0.3, 0.55], baggage_cart: [CONT.CRATE, 0.9, 0.7], reception_desk: [CONT.CABINET, 0.9, 0.7], checkout_counter: [CONT.CABINET, 0.9, 0.8], office_desk: [CONT.CABINET, 0.7, 0.8],
  filing_cabinet: [CONT.CABINET, 0.8, 0.8], cabinet: [CONT.CABINET, 0.6, 1], locker: [CONT.LOCKER, 1, 0.9], shelf: [CONT.SHELF, 1, 0.9], shop_gondola: [CONT.SHELF, 0.9, 0.85], bookshelf: [CONT.SHELF, 1, 0.6], wardrobe: [CONT.LOCKER, 1, 0.9], dresser: [CONT.CABINET, 0.6, 0.9],
  vending_machine: [CONT.FRIDGE, 1, 0.85], display_fridge: [CONT.FRIDGE, 1, 0.9], fridge: [CONT.FRIDGE, 1, 1], trash_bin: [CONT.DUMPSTER, 0.8, 0.5], dumpster: [CONT.DUMPSTER, 0.9, 0.9], medical_cart: [CONT.MEDICINE, 0.8, 0.8], hospital_bed: [CONT.DUFFEL, 0.6, 0.35], gurney: [CONT.DUFFEL, 0.7, 0.35],
  corpse: [CONT.DUFFEL, 0.25, 0.35], skeleton: [CONT.DUFFEL, 0.25, 0.22], body_bag: [CONT.DUFFEL, 0.25, 0.3], crate: [CONT.CRATE, 0.6, 0.8], military_crate: [CONT.AMMO_BOX, 0.45, 0.6], shipping_container: [CONT.FREIGHT, 1.2, 0.5], kitchen_counter: [CONT.CABINET, 0.7, 0.9],
  tv_set: null, stroller: [CONT.DUFFEL, 0.5, 0.5], shopping_cart: [CONT.CRATE, 0.6, 0.6], ambulance: [CONT.MEDICINE, 1, 0.8], van_wreck: [CONT.CRATE, 0.9, 0.6], box_truck: [CONT.FREIGHT, 1.1, 0.7], army_truck: [CONT.AMMO_BOX, 1.1, 0.5], city_bus: [CONT.DUFFEL, 1, 0.8], fire_truck: [CONT.TOOLBOX, 1, 0.8], semi_truck: [CONT.FREIGHT, 1.2, 0.8],
  field_cot: [CONT.DUFFEL, 0.4, 0.3], sofa: [CONT.DUFFEL, 0.5, 0.3], phone_booth: null, newspaper_box: null, mail_dropbox: [CONT.DUFFEL, 0.9, 0.7], tent: [CONT.DUFFEL, 0.3, 0.8], camper: [CONT.CABINET, 1, 1],
};
export const SEARCH_MAX = 1250; // (each is an entity of the game's: as many as the mainland has)
export function searchables({ rng, kit, zoneOf }) {
  const { props, containers, heightAt } = kit;
  const cells = new Map();
  const key = (x, z) => Math.floor(x / 4) * 8192 + Math.floor(z / 4);
  const add = (c) => {
    const k = key(c.x, c.z);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(c);
  };
  containers.forEach(add);
  const near = (x, y, z, r) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of cells.get(key(x + i * 4, z + j * 4)) || []) if (Math.abs(c.y - y) < 2 && Math.hypot(c.x - x, c.z - z) < r) return true;
    return false;
  };
  // (dealt over the whole map, not first come first served: every prop draws, and the draw ranks it)
  const found = [];
  for (const p of props) {
    const row = SEARCH[p.type];
    const roll = rng();
    if (!row || p.live || roll > row[2] || p.y > heightAt(p.x, p.z) + 1.4) continue;
    found.push([roll / row[2], p, row]);
  }
  found.sort((a, b) => a[0] - b[0]);
  for (const [, p, [ctype, h]] of found) {
    if (containers.length >= SEARCH_MAX) break;
    const y = p.y + h;
    if (near(p.x, y, p.z, 1.1)) continue;
    // (a long thing is searched at its end: at its middle no hand reaches it through its own solid)
    const long = { shipping_container: 3.25, box_truck: 4.0, semi_truck: 8.6, army_truck: 4.0, van_wreck: 2.7, ambulance: 3.1, city_bus: 0, fire_truck: 4.3, camper: 3.5 }[p.type] ?? 0;
    const side = p.type === 'city_bus' ? 1.5 : 0;
    const c = { x: p.x + Math.sin(p.ry) * long + Math.cos(p.ry) * side, y, z: p.z + Math.cos(p.ry) * long - Math.sin(p.ry) * side, ry: p.ry, ctype, zone: zoneOf(p.x, p.z) };
    containers.push(c);
    add(c);
  }
}

// ---- where the crowds stand: { x, z, n, r }: n of them within r of a spot, inside and out, where people were packed
export function crowdSpots({ rng, kit, ck, zoneOf, start }) {
  const out = [];
  const solid = (x, z) => kit.staticGrid.query(x, z, 0.5, []).some((c) => !(c.flags & COL.NOBLOCK) && c.y1 > LEVEL + 0.6 && c.y0 < LEVEL + 1.6 && footprintContains(c, x, z, 0.4));
  const put = (x, z, n, r) => Math.hypot(x - start.x, z - start.z) > 75 && !solid(x, z) && out.push({ x, z, n, r, zone: zoneOf(x, z) });
  for (const R of ck.rooms) {
    const [c, s] = [Math.cos(R.ry), Math.sin(R.ry)];
    const big = BIG.has(zoneOf(R.x, R.z));
    for (let n = Math.max(1, Math.round((R.w * R.d) / (big ? 125 : 260))); n > 0; n--) {
      const lx = rng.range(-1, 1) * (R.w / 2 - 3);
      const lz = rng.range(-1, 1) * (R.d / 2 - 4);
      put(R.x + c * lx + s * lz, R.z - s * lx + c * lz, big ? rng.int(4, 9) : rng.int(2, 4), big ? 5 : 3.5);
    }
  }
  for (const [x, z, n, r] of [[534, -110, 12, 9], [545, -170, 10, 8], [560, -90, 9, 9], [616, -112, 9, 14], [704, -46, 9, 18], [440, -230, 9, 12], [430, -110, 10, 14], [420, -60, 8, 12], [500, 130, 7, 12], [370, 64, 10, 9], [-166, 600, 16, 26], [-140, 580, 12, 20], [-190, 620, 12, 20], [124, -4, 10, 16], [352, 390, 8, 14]]) put(x, z, n, r);
  return out;
}
