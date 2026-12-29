// Whoever runs the game is known by the tag before their name: a name nobody can pick has neither bracket in it (server/auth.js USERNAME_RE,
// Game.handleJoin), so what begins with this has it from the server. The client draws the tag red (client/ui/dom.js).
export const GM = '[GM] ';
export const shownName = (p) => (p.gm ? GM + p.name : p.name);
export const plainName = (name) => (String(name).startsWith(GM) ? String(name).slice(GM.length) : String(name));
