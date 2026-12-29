// The medic of a match (shared/pvp.js PERKS): two shots a life that give all of their own health back, on [5], and the SP shots. A person's are things in
// their pack like any other (Deathmatch.pockets, game/equipment.js useItem); a bot's, which has no pack, are counted here. Laid onto Deathmatch.
import { SOUND } from '../shared/defs.js';
import { PERKS, MEDIC } from '../shared/pvp.js';

export const isMedic = (p) => !!PERKS[p.kit?.perk]?.medic;

export const medics = {
  // a bot that is hurt, with nobody in its sight for a moment
  dose(p, foe) {
    const g = this.g, b = p.bot;
    if (foe) return void (b.sawT = g.time);
    if (!b.shots || p.hp >= MEDIC.BOT_AT || g.time - (b.sawT || 0) < 1.2) return;
    b.shots--;
    p.hp = p.maxHp;
    p.selfSync = true;
    g.sound(SOUND.HEAL, p.state.x, p.state.y + 1, p.state.z, 12);
  },
};
