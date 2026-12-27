// The backpacks survivors keep between matches (server/packs.js is the game's half). The network thread's. By the key their
// record goes by (stats.js: an account, or a browser's id hashed): in Postgres (db/migrations/027_packs.sql), or
// without a database in a file beside the leaderboard's. One game at a time has a pack: the one it was handed to, until
// that player leaves it, so nobody carries the same things into two at once.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SOON_MS = 500;
const RETRY_MS = 5000;

export class PackStore {
  constructor({ db = null, file = '', log = () => {} }) {
    this.db = db;
    this.file = file;
    this.log = log;
    this.q = new Map(); // key -> data not written yet
    this.held = new Map(); // key -> { room, tok }
    this.timer = null;
    this.flushing = null;
    this.all = {};
    if (!db && file) {
      try {
        this.all = JSON.parse(readFileSync(file, 'utf8')) || {};
      } catch (err) {
        if (err.code !== 'ENOENT') log(`packs: ${file} could not be read (${err.message}): starting empty`);
      }
    }
  }

  // -> { data } or { busy: true }
  async take(key, room, tok) {
    const h = this.held.get(key);
    if (h && !(h.room === room && h.tok === tok) && !h.room.closed && h.room.recs.has(h.tok)) return { busy: true };
    this.held.set(key, { room, tok });
    if (this.q.has(key)) return { data: this.q.get(key) };
    if (!this.db) return { data: this.all[key] || null };
    await this.flushing;
    const r = await this.db.query('SELECT data FROM packs WHERE owner = $1', [key]);
    return { data: r.rows[0]?.data || null };
  }

  put(key, room, tok, data) {
    const h = this.held.get(key);
    if (!h || h.room !== room || h.tok !== tok) return; // (not the game that has it)
    this.q.set(key, data);
    this.soon(SOON_MS);
  }

  release(key, room, tok) {
    const h = this.held.get(key);
    if (h && h.room === room && h.tok === tok) this.held.delete(key);
  }

  soon(ms) {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush().catch(() => {});
    }, ms);
    this.timer.unref?.();
  }

  async flush() {
    if (this.flushing) return this.flushing;
    if (!this.q.size) return;
    const batch = this.q;
    this.q = new Map();
    let failed = false;
    this.flushing = this.write(batch)
      .catch((err) => {
        failed = true;
        this.log(`packs: could not write ${batch.size} (${err.message}); trying again`);
        for (const [k, d] of batch) if (!this.q.has(k)) this.q.set(k, d);
      })
      .finally(() => {
        this.flushing = null;
        if (this.q.size) this.soon(failed ? RETRY_MS : SOON_MS);
      });
    return this.flushing;
  }

  async write(batch) {
    if (this.db) {
      const rows = [...batch].map(([owner, data]) => ({ owner, data }));
      await this.db.query(
        `INSERT INTO packs (owner, data, updated_at) SELECT x.owner, x.data, now() FROM jsonb_to_recordset($1::jsonb) AS x(owner text, data jsonb)
         ON CONFLICT (owner) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
        [JSON.stringify(rows)]
      );
      return;
    }
    for (const [k, d] of batch) this.all[k] = d;
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.all));
    renameSync(`${this.file}.tmp`, this.file);
  }

  async close() {
    clearTimeout(this.timer);
    this.timer = null;
    await this.flushing;
    await this.flush();
  }
}
