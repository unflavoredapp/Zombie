// What the owner of this PC wants done to its accounts, once: a file beside the database (SETUP_FILE, desktop/run.mjs), read as the server
// starts and put aside when it is done. { accounts: [{ id, username, admin }] }: an account that is there gets this name, and is an admin or not.
// Passwords and sign-ins stay as they are.
import { readFileSync, renameSync, existsSync } from 'node:fs';
import { USERNAME_RE } from './auth.js';

export async function setUp(db, file, log = () => {}) {
  if (!existsSync(file)) return false;
  try {
    const { accounts = [] } = JSON.parse(readFileSync(file, 'utf8'));
    await db.tx(async (t) => {
      for (const { id, username, admin } of accounts) {
        if (username && !USERNAME_RE.test(username)) throw new Error(`${username} is no name for an account`);
        const r = await t.query('UPDATE users SET username = COALESCE($2, username), is_admin = COALESCE($3, is_admin) WHERE id = $1 RETURNING username, is_admin', [id, username || null, typeof admin === 'boolean' ? admin : null]);
        if (!r.rows[0]) throw new Error(`no account ${id}`);
        await t.query('UPDATE player_stats SET name = $2 WHERE user_id = $1', [id, r.rows[0].username]);
        log(`setup: ${r.rows[0].username}${r.rows[0].is_admin ? ' is an admin' : ''}`);
      }
    });
    renameSync(file, `${file}.done`);
    return true;
  } catch (err) {
    log(`setup: not done (${err.message})`);
    return false;
  }
}
