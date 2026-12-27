// A survivor's backpack is theirs: what is in it, and the pack itself, is still theirs after a death, after a run and in
// the next match (Game built with opts.packs, which only a real server is; the store is the network thread's: userpacks.js).
// Not in it: what was in the hands, worn or in the ammunition reserves - that is dropped, as ever - nor what belongs to
// the run (car, plane and blasting parts, schematics), nor their starting kit, which stays with the run (parkKit).
//
// Nothing is written before what they came with has been read (p.packIn), so a slow answer can never empty a pack.
import { ITEM_DEFS, inventoryCap, PACK_TOTAL } from '../shared/defs.js';
import { CHATF } from '../shared/protocol.js';
import { INVENTORY_MAX } from '../shared/constants.js';
import { addItem, invCap } from './inventory.js';
import { isLoadoutStack, isLoadoutBackpack } from './loadouts.js';

const SAVE_EVERY = 20; // s between two looks at whether a pack has changed
const RUN_ONLY = new Set(['part', 'schem']);
const keeps = (it) => it && !isLoadoutStack(it) && ITEM_DEFS[it.item] && !RUN_ONLY.has(ITEM_DEFS[it.item].cat);

export class Packs {
  // post: ({ tok, data }) => void to the network thread; none: packs are not kept (tests, tools)
  constructor(game, post) {
    this.g = game;
    this.post = typeof post === 'function' ? post : null;
  }

  // what is kept of what p carries now: { pack, items: [[item, count, mag?]], lens, dye }
  of(p) {
    const items = [];
    for (const it of p.inv || []) if (keeps(it)) items.push(it.mag ? [it.item, it.count, it.mag] : [it.item, it.count]);
    return { pack: p.backpackItem && !isLoadoutBackpack(p) ? p.backpackItem : 0, items, lens: p.lens || 0, dye: p.dye || 0 };
  }

  // Taken off them before a death drops the rest, or a new body is made: held on them (p.kept) till give
  keep(p) {
    if (!this.post || p.bot || !p.inv) return;
    const now = this.of(p);
    if (!p.kept) p.kept = now;
    else {
      p.kept.items.push(...now.items);
      if ((PACK_TOTAL[now.pack] || 0) > (PACK_TOTAL[p.kept.pack] || 0)) {
        if (p.kept.pack) p.kept.items.push([p.kept.pack, 1]);
        p.kept.pack = now.pack;
      } else if (now.pack) p.kept.items.push([now.pack, 1]);
    }
    for (let i = 0; i < p.inv.length; i++) if (keeps(p.inv[i])) p.inv[i] = null;
    if (now.pack) p.backpackItem = 0;
  }

  // ...and back on them, alive
  give(p) {
    const k = p.kept;
    if (!k) return;
    p.kept = null;
    p.lens = k.lens || p.lens || 0;
    p.dye = k.dye || p.dye || 0;
    if (k.pack && inventoryCap(k.pack) > invCap(p)) {
      if (p.backpackItem && !isLoadoutBackpack(p)) k.items.push([p.backpackItem, 1]);
      p.backpackItem = k.pack;
    } else if (k.pack) k.items.push([k.pack, 1]);
    for (const [item, n, mag] of k.items) {
      let left = n;
      if (mag) {
        const i = p.inv.findIndex((x, j) => !x && j < invCap(p));
        if (i >= 0) {
          p.inv[i] = { item, count: 1, mag };
          left = 0;
        }
      } else left = addItem(p.inv, item, n, invCap(p));
      if (left > 0) this.g.dropItem(item, left, p.state.x, p.state.y, p.state.z, { spread: 1, mag });
    }
    p.invDirty = p.styleDirty = true;
  }

  // the network thread's answer: what they came with (busy: it is with them in another game)
  arrived(tok, data, busy) {
    if (!this.post) return; // (a deathmatch: it stays where it is)
    for (const p of this.g.players.values()) {
      if (!p.rec || p.rec.tok !== tok || p.packIn) continue;
      if (busy) {
        this.g.sendChat(p, 0, CHATF.SYSTEM, 'Your backpack is still in the last game you were in. It will be on your back here once your place there is given up.');
        return;
      }
      p.packIn = true;
      const d = clean(data);
      if (!d) return;
      if (p.kept) {
        p.kept.items.push(...d.items);
        if (d.pack) p.kept.pack ? p.kept.items.push([d.pack, 1]) : (p.kept.pack = d.pack);
        p.kept.lens ||= d.lens;
        p.kept.dye ||= d.dye;
      } else p.kept = d;
      if (p.alive && !p.zombie) this.give(p);
      if (d.items.length || d.pack) this.g.sendChat(p, 0, CHATF.SYSTEM, `Your backpack is as you left it: ${d.items.length} stack${d.items.length === 1 ? '' : 's'} in it.`);
    }
  }

  save(p) {
    if (!this.post || !p.packIn || !p.rec || p.bot) return;
    const d = p.kept || this.of(p);
    const key = JSON.stringify(d);
    if (key === p.packKey) return;
    p.packKey = key;
    this.post({ tok: p.rec.tok, data: d });
  }

  // they leave the game: kept, and off them (what is left on them is dropped: removePlayer)
  leave(p) {
    if (!this.post || p.bot || !p.packIn) return;
    if (p.alive && !p.zombie) this.keep(p);
    this.save(p);
  }

  tick() {
    if (!this.post || this.g.tick % 20 !== 0) return;
    for (const p of this.g.players.values()) if (!p.bot && (this.g.tick / 20 + p.id) % SAVE_EVERY === 0) this.save(p);
  }
}

// what a store gave back, made sure of: items there still are, in stacks there may be
export function clean(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.items)) return null;
  const items = [];
  for (const row of d.items.slice(0, INVENTORY_MAX * 2)) {
    if (!Array.isArray(row)) continue;
    const [item, n, mag] = row;
    const def = ITEM_DEFS[item];
    if (!def || RUN_ONLY.has(def.cat) || !(n > 0)) continue;
    items.push([item | 0, Math.min(n | 0, def.stack || 1), ...(mag > 0 ? [Math.min(255, +mag)] : [])]);
  }
  return { pack: PACK_TOTAL[d.pack] ? d.pack : 0, items, lens: ITEM_DEFS[d.lens] ? d.lens : 0, dye: ITEM_DEFS[d.dye] ? d.dye : 0 };
}
