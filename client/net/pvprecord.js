// One's own PvP record (server/publicstats.js profile): { enabled, total, average, weapons, recent }
import { playerId } from './identity.js';
import { post } from './api.js';
export const fetchRecord = () => post('/api/pvp/me', { guestId: playerId() }, 6000);
