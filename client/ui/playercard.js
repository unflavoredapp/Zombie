// Somebody's calling card: their picture in its border, the strip they picked beside it, who they are under that, and in the corner the badge of
// their rank and their level. On the kill cam, for the MVP (ui/match.js) and as one's own is made up (ui/profilepage.js).
import { el } from './dom.js';
import { cardArt } from './callcards.js';
import { picArt, borderArt } from './avatars.js';
import { rankIcon } from './ranks.js';
import { rankName } from '../../shared/pvp.js';

// who: { name, color, level, card, pic, border }
export function playerCard(into, who) {
  into.textContent = '';
  into.style.setProperty('--team', who.color || '#ddd');
  const level = who.level || 1;
  el('i', 'match-kc-pic', into).innerHTML = picArt(who.pic || 0) + borderArt(who.border || 0);
  el('div', 'match-kc-art', into).innerHTML = cardArt(who.card || 0);
  const w = el('div', 'match-kc-who', into);
  el('b', '', w, who.name.replace(/ \[BOT\]$/, ''));
  if (/ \[BOT\]$/.test(who.name)) el('em', '', w, 'Bot');
  const at = el('div', 'match-kc-at', into);
  at.title = rankName(level);
  el('i', '', at).innerHTML = rankIcon(level);
  el('b', '', at, String(level));
}
