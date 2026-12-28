// The armory: the PvP rank and what it has opened (shared/pvp.js) - the gun, the sidearm and the camo to go into a match with.
// Opened from the splash; the death card (match.js) changes the same three between lives.
import { el, svgEl, button } from './dom.js';
import { Panel } from './panel.js';
import { itemIcon, glyph } from './icons.js';
import { cardArt } from './callcards.js';
import { picArt, borderArt } from './avatars.js';
import { playerCard } from './playercard.js';
import { roundIcon } from './roundicon.js';
import { rankIcon } from './ranks.js';
import { SKINS } from '../../shared/defs/mods.js';
import { ITEM } from '../../shared/defs.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { ACH_BY_ID } from '../../shared/achievements.js';
import { onAchievements } from '../net/achievements.js';
import { GUNS, SIDEARMS, CAMOS, PERKS, CARDS, PICS, BORDERS, ROUNDS, pvpInfo, rankName, nextOpen, opensAt, dashesOf, isOpen } from '../../shared/pvp.js';
import { kitAt, setKit, challenges } from '../net/pvpkit.js';
import { fetchProgress, lastProgress, onProgress } from '../net/progress.js';

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
export const camoSwatch = (c) => (c.item ? hex(SKINS[c.item].color) : `linear-gradient(135deg, ${TEAMS[0].color} 50%, ${TEAMS[1].color} 50%)`);
export const pvpXp = () => lastProgress()?.pvp?.xp || 0;

export class Armory extends Panel {
  constructor(ui, parent) {
    super(ui, parent, 'arm-panel', 'Armory');
    const top = el('div', 'arm-top', this.body);
    this.badge = el('i', 'arm-badge', top);
    const t = el('div', 'arm-rank', top);
    this.rank = el('b', '', t, '');
    this.xp = el('span', '', t, '');
    this.next = el('span', 'arm-next', t, '');
    this.own = el('div', 'match-kc-card arm-own', this.body); // (as the others see it when we have put them down)
    this.rows = [
      ['gun', 'Gun', GUNS],
      ['side', 'Sidearm', SIDEARMS],
      ['round', 'Rounds', ROUNDS],
      ['camo', 'Camo', CAMOS],
      ['perk', 'Perk', PERKS],
      ['pic', 'Profile picture', PICS],
      ['border', 'Picture border', BORDERS],
      ['card', 'Calling card', CARDS],
    ].map(([key, title, list]) => {
      el('h3', 'arm-h', this.body, title);
      const grid = el('div', 'arm-grid ' + key, this.body);
      const cards = list.map((o, k) => {
        const b = button('arm-card', grid);
        const i = el('i', 'arm-ico', b);
        if (key === 'card') i.innerHTML = cardArt(k);
        else if (key === 'pic') i.innerHTML = picArt(k);
        else if (key === 'border') i.innerHTML = borderArt(k);
        else if (key === 'round') i.innerHTML = roundIcon(k);
        else if (key === 'camo') i.style.background = camoSwatch(o);
        else i.innerHTML = key === 'perk' ? itemIcon(o.medic ? ITEM.MEDKIT : ITEM.AMMO_762) : itemIcon(o.gun);
        el('b', '', b, o.name);
        el('span', '', b, o.blurb || '');
        const lock = el('em', 'arm-lock', b);
        svgEl('i', '', lock, glyph('lock'));
        el('span', '', lock, o.by ? ACH_BY_ID.get(o.by).name : `Level ${o.level}`);
        if (o.by) b.title = `${ACH_BY_ID.get(o.by).desc} (an achievement: ${ACH_BY_ID.get(o.by).name})`;
        b.addEventListener('click', () => {
          setKit({ [key]: k });
          this.sync();
        });
        return b;
      });
      return { key, list, cards };
    });
    onProgress(() => this.visible && this.sync());
    onAchievements(() => this.visible && this.sync());
  }

  show() {
    super.show();
    this.sync();
    fetchProgress().catch(() => {});
  }

  sync() {
    const { level, into, need } = pvpInfo(pvpXp());
    const mine = kitAt(pvpXp()), done = challenges();
    playerCard(this.own, { name: this.ui.splash?.playerName?.() || 'You', color: TEAMS[0].color, level, card: mine.card, pic: mine.pic, border: mine.border });
    this.badge.innerHTML = rankIcon(level, dashesOf(pvpXp()));
    this.rank.textContent = rankName(level);
    this.xp.textContent = need ? `Level ${level} · ${into} / ${need} XP to ${rankName(level + 1)}` : `Level ${level} · the top`;
    const n = nextOpen(level);
    this.next.textContent = n ? `Level ${n} opens: ${opensAt(n).join(', ')}` : 'Everything is open';
    for (const { key, list, cards } of this.rows) list.forEach((o, k) => {
      // (each border round the picture that is worn)
      if (key === 'border') cards[k].querySelector('.arm-ico').innerHTML = picArt(mine.pic) + borderArt(k);
      cards[k].disabled = !isOpen(o, level, done);
      cards[k].classList.toggle('on', mine[key] === k);
      cards[k].setAttribute('aria-pressed', String(mine[key] === k));
    });
  }
}
