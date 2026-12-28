// The classes (the deploy screen's tabs, the name on the panel in play): the guns each goes in with, and the medic, who has the paddles
import { ITEM } from '../../shared/defs.js';
import { GUNS, PERKS } from '../../shared/pvp.js';

const MEDIC = PERKS.findIndex((p) => p.medic);
const ICO = {
  Assault: '<svg viewBox="0 0 24 24"><path d="M3 5h15l3 2-3 2H3zM3 10.500h15l3 2-3 2H3zM3 16h15l3 2-3 2H3z"/></svg>',
  Scout: '<svg viewBox="0 0 24 24"><path d="M14 2L4 14h6l-1 8 11-13h-7z"/></svg>',
  Medic: '<svg viewBox="0 0 24 24"><path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/></svg>',
  Sniper: '<svg viewBox="0 0 24 24"><path d="M11 1h2v3.100A8 8 0 0 1 19.900 11H23v2h-3.100A8 8 0 0 1 13 19.900V23h-2v-3.100A8 8 0 0 1 4.100 13H1v-2h3.100A8 8 0 0 1 11 4.100zm1 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 3.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z" fill-rule="evenodd"/></svg>',
  Heavy: '<svg viewBox="0 0 24 24"><path d="M21 3l-7 2-9.500 9.500 5 5L19 10zM3.500 16L2 22l6-1.500z"/></svg>',
};
export const CLASSES = [
  ['Assault', [ITEM.AK47, ITEM.M4A1, ITEM.SAK21]],
  ['Scout', [ITEM.MP5, ITEM.HONEY_BADGER]],
  ['Medic', [ITEM.MP5, ITEM.M4A1, ITEM.HONEY_BADGER]],
  ['Sniper', [ITEM.HUNTING_RIFLE, ITEM.H6, ITEM.CROSSBOW]],
  ['Heavy', [ITEM.SHOTGUN, ITEM.AA12, ITEM.DB_SHOTGUN]],
].map(([name, l]) => ({ name, items: l, ico: ICO[name], perk: name === 'Medic' ? MEDIC : 0, guns: l.map((id) => GUNS.findIndex((g) => g.gun === id)).filter((k) => k >= 0) }));
// whose it is that goes in with this gun; a medic is one whatever they carry
export const classOf = (item, medic) => CLASSES.find((c) => (medic ? c.name === 'Medic' : c.name !== 'Medic' && c.items.includes(item))) || CLASSES[0];
