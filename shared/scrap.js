// What the furniture and the fittings of a place come apart into under a melee weapon. A wreck gives scrap as it always
// has (shared/wrecks.js); these give what they are plainly made of, a few blows' worth a day each, and are as they were
// at sunrise. type of prop -> [what every blow gives, what one now and then gives besides, how often, how many blows]
import { ITEM } from './defs/itemdefs.js';

const { WOOD, STICK, CLOTH, SCRAP, NAILS, TAPE, WIRE, BATTERY, CHEM } = ITEM;
const wood = [WOOD, NAILS, 0.45, 2];
const metal = [SCRAP, NAILS, 0.4, 2];
const works = [SCRAP, WIRE, 0.4, 3];
const soft = [CLOTH, STICK, 0.4, 2];
export const SCRAP_OF = {
  table: wood, kitchen_table: wood, picnic_table: wood, bookshelf: wood, wardrobe: wood, dresser: wood, crate: wood, pallet: wood, log_bench: [STICK, WOOD, 0.4, 2], barricade: wood, door_barricade: wood, bed: wood, pew: wood,
  office_desk: wood, reception_desk: [WOOD, SCRAP, 0.5, 3], checkout_counter: wood, kitchen_counter: wood, school_desk: wood,
  locker: metal, filing_cabinet: metal, cabinet: metal, shelf: metal, shop_gondola: metal, waiting_chairs: metal, street_bench: metal, baggage_cart: [SCRAP, NAILS, 0.5, 3], trash_bin: metal, dumpster: [SCRAP, NAILS, 0.5, 4],
  turnstiles: [SCRAP, WIRE, 0.4, 4], bus_shelter: metal, shipping_container: [SCRAP, NAILS, 0.5, 4], fuel_tank: [SCRAP, NAILS, 0.4, 4], jersey_barrier: null, road_sign: metal, boom_gate: metal, shopping_cart: metal, newspaper_box: metal, mail_dropbox: metal,
  vending_machine: works, display_fridge: works, fridge: works, stove: works, tv_set: works, phone_booth: works, floodlight_tower: [SCRAP, BATTERY, 0.35, 4], satellite_dish: works, radio_set: [WIRE, BATTERY, 0.5, 3], power_transformer: [WIRE, SCRAP, 0.6, 4], streetlight: [SCRAP, WIRE, 0.3, 2], parking_meter: works, saw_table: works,
  gurney: metal, hospital_bed: [SCRAP, CLOTH, 0.5, 3], medical_cart: [SCRAP, CHEM, 0.3, 2], field_cot: soft, sofa: [CLOTH, WOOD, 0.4, 3], armchair: soft, double_bed: [CLOTH, WOOD, 0.4, 3], military_tent: [CLOTH, STICK, 0.4, 4], triage_tent: [CLOTH, TAPE, 0.3, 4], tent: soft,
};
for (const k of Object.keys(SCRAP_OF)) if (!SCRAP_OF[k]) delete SCRAP_OF[k];
// the furniture a collider is a solid of ({ type }: worldkit.js tags its colliders): its row, or null
export const scrapOf = (col) => (col && col.tag && typeof col.tag === 'object' && SCRAP_OF[col.tag.type]) || null;
