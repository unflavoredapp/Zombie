// A player's level and perks through the API (server/http/progress.js /api/progress...): what they have, spending a perk point
// on the tree, taking one back and starting over. The XP itself is earned in the games (Game.award) and kept with the
// rest of a player's record, in the database (dbstats.js) or the file (stats.js): both give this the same
// progressOf / setPerks.
//
// Who is asking is their account (the session cookie) or, for a guest, the browser's id from the request's body:
// the id is what proves who a guest is, so it is only ever posted, and goes no further than progressOf.
import { pvpInfo, SHOP, noSale, bundleOf } from '../shared/pvp.js';
import { progressView, perkLock, perkDependents, levelOf, PERK_BY_ID, PERK_POINTS, LEVEL_CAP, PRESTIGE_MAX, canPrestige, prestigeAt } from '../shared/progress.js';
import { HttpError } from './http.js';

// what perkLock's answer means to someone trying to take the perk
const REFUSED = {
  owned: () => 'You have that perk already.',
  level: (p) => (p.prestige ? `${p.name} opens at prestige ${p.prestige}, level ${p.level}.` : `${p.name} opens at level ${p.level}.`),
  needs: (p) => (p.keystone ? `${p.name} needs a tier 3 perk first.` : `${p.name} needs ${p.req.map((r) => PERK_BY_ID[r].name).join(' and ')} first.`),
  keystone: () => 'You have a keystone already: one per survivor.',
  points: (p, level) => (level >= LEVEL_CAP ? 'Every perk point of this climb is spent.' : 'You have no perk point to spend: earn the next level first.'),
};

// What view() answers for record p, with the picks and the respec count it has now (or after a write)
const viewOf = (p, perks = p.perks, respecs = p.respecs) => ({ ...progressView(p.xp, perks, p.prestige || 0), respecs, map1: !!p.map1, pvp: { xp: p.pvp || 0, ...pvpInfo(p.pvp), dinar: p.dinar || 0, own: p.own || [] } });

export class Progress {
  // stats: PlayerStats or DbStats. changed(key, perks): a player's picks are different now (Lobby.progressChanged
  // tells the games they are in)
  constructor({ stats, changed = () => {} }) {
    this.stats = stats;
    this.changed = changed;
  }

  async get(who) {
    const p = await this.stats.progressOf(who);
    if (!p) throw new HttpError(400, 'Nobody to look up: sign in, or play a game first.');
    return p;
  }

  async write(p, perks, respecs) {
    if (!(await this.stats.setPerks(p, perks, respecs))) throw new HttpError(409, 'Your picks changed meanwhile: look again.');
    this.changed(p.key, { perks });
    return viewOf(p, perks, respecs);
  }

  // -> { xp, level, into, need, frac, perks, picks, points, pending, nextPick, respecs, map1 } (map1: they have beaten
  // map 1, and may make and join games that start on the mainland)
  async view(who) {
    const p = await this.get(who);
    return viewOf(p);
  }

  // Something from the shop (shared/pvp.js SHOP), for Dinar: at the level it is sold from, once -> what view() says afterwards
  async buy(who, item) {
    const p = await this.get(who), it = SHOP.get(item);
    const why = noSale(item, { level: pvpInfo(p.pvp).level, dinar: p.dinar || 0, own: new Set(p.own) });
    if (why) throw new HttpError(why === 'none' ? 400 : 409, { none: 'That is not for sale.', owned: 'You have that already.', level: `${it?.o.name} is sold from level ${it?.o.level}.`, dinar: 'You do not have enough Dinar.' }[why]);
    const { items, price } = bundleOf(item, new Set(p.own)); // (a pack: what of it they have not got)
    if (!(await this.stats.buy(p, items, price))) throw new HttpError(409, 'Your Dinar changed meanwhile: look again.');
    this.changed(p.key, { bought: items, spent: price });
    return viewOf({ ...p, dinar: p.dinar - price, own: [...p.own, ...items] });
  }

  // A point on a perk of the tree they can take (its level reached, what it needs taken, a point to spend) -> what
  // view() says afterwards
  async pick(who, perk) {
    const p = await this.get(who);
    if (!Number.isInteger(perk) || !PERK_BY_ID[perk]) throw new HttpError(400, 'No such perk.');
    const level = levelOf(p.xp);
    const why = perkLock(p.perks, perk, level, p.prestige || 0);
    if (why) throw new HttpError(409, REFUSED[why](PERK_BY_ID[perk], level));
    return this.write(p, [...p.perks, perk], p.respecs);
  }

  // The point on one perk back, to spend again: only a perk nothing else they have needs
  async unpick(who, perk) {
    const p = await this.get(who);
    if (!Number.isInteger(perk) || !PERK_BY_ID[perk]) throw new HttpError(400, 'No such perk.');
    if (!p.perks.includes(perk)) throw new HttpError(409, 'You do not have that perk.');
    const need = perkDependents(p.perks, perk);
    if (need.length) throw new HttpError(409, `${need.map((id) => PERK_BY_ID[id].name).join(' and ')} need${need.length === 1 ? 's' : ''} it: take ${need.length === 1 ? 'that' : 'those'} back first.`);
    return this.write(p, p.perks.filter((id) => id !== perk), p.respecs);
  }

  // Every point back, to be spent again. Free: a player who wants to try other perks should
  async respec(who) {
    const p = await this.get(who);
    if (!p.perks.length) return viewOf(p);
    return this.write(p, [], p.respecs + 1);
  }

  // At the next hundred levels, and not yet at the last prestige: the count goes up, the level and the picks stay.
  async prestige(who) {
    const p = await this.get(who);
    const prestige = p.prestige || 0;
    if (!canPrestige(p.xp, prestige)) throw new HttpError(409, prestige >= PRESTIGE_MAX ? 'You are at the last prestige.' : `Prestige opens at level ${prestigeAt(prestige)}.`);
    if (!(await this.stats.prestige(p))) throw new HttpError(409, 'Your progress changed meanwhile: look again.');
    const next = { ...p, prestige: prestige + 1 };
    this.changed(p.key, { perks: p.perks, xp: p.xp, prestige: next.prestige, prestigeUp: true });
    return viewOf(next);
  }
}
