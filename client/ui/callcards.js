// The calling cards (shared/pvp.js CARDS): the strip under a name on the kill cam and on the profile, made from models (scripts/bake-cards.mjs,
// art/CREDITS.md). A light goes across each now and then (ux-match.css .cc: still for whoever has asked for less motion).
const ART = import.meta.glob('./art/strip-*.webp', { query: '?url', import: 'default', eager: true });
export const cardArt = (k) => `<span class="cc"><img src="${ART[`./art/strip-${k}.webp`] || ART['./art/strip-0.webp']}" alt="" draggable="false"></span>`;
