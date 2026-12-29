// The lobby's channel (client/ui/channel.js): what the people in the lobby write to each other, and who is there. In memory, this server's alone.
//   POST /api/channel { name, level, guestId?, say?, since } -> { lines: [{ n, name, text }], here: [{ name, level }] }
// Asked every few seconds while somebody is in the lobby: that is also how they are known to be there. Signed in, the name is the account's.
import { HttpError } from '../http.js';
import { COOKIE } from '../auth.js';
import { idKey } from '../stats.js';
import { cleanTitle } from '../room.js';
import { Allowance } from '../allowance.js';
import { GM } from '../../shared/gm.js';
import { PVP_CAP } from '../../shared/pvp.js';

const KEEP = 60, SAY_MAX = 120, AWAY_MS = 12_000, HERE_MAX = 60;

export function channelRoutes(route, { auth }) {
  const lines = [], here = new Map(), says = new Allowance(5, 3);
  let n = 0;
  route(
    'post',
    '/api/channel',
    async (ctx, b) => {
      const user = await auth?.userForToken(ctx.cookies[COOKIE]).catch(() => null);
      const name = (user?.isAdmin ? GM : '') + (user?.name || cleanTitle(b.name, 16)?.replace(/[\[\]]/g, '') || 'Player'), key = user ? `u:${user.id}` : `g:${idKey(b.guestId) || ctx.ip || name}`, now = Date.now();
      if (!here.has(key) && here.size >= 500) throw new HttpError(503, 'The channel is full.');
      here.set(key, { name, level: Math.max(1, Math.min(PVP_CAP, Math.floor(+b.level) || 1)), t: now });
      for (const [k, p] of here) if (now - p.t > AWAY_MS) here.delete(k);
      if (typeof b.say === 'string') {
        const text = b.say.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, SAY_MAX);
        if (text) {
          if (!says.take(key)) throw new HttpError(429, 'Slow down a moment.');
          lines.push({ n: ++n, name, text });
          if (lines.length > KEEP) lines.shift();
        }
      }
      const since = Math.floor(+b.since) || 0;
      return { body: { lines: lines.filter((l) => l.n > since || since > n), here: [...here.values()].slice(-HERE_MAX).reverse().map((p) => ({ name: p.name, level: p.level })) } };
    },
    { body: true }
  );
}
