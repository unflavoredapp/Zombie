// What the bots have earned: XP by name, the same XP for the same things as a person's (Deathmatch.earn), kept from match to match. A
// game gets a copy as it is made (Room: opts.botXp) and posts what its bots earned (room-worker.js 'bots'). In the database when
// there is one; without, for as long as the server runs.
export class BotRanks {
  constructor({ db = null, log = () => {} } = {}) {
    this.db = db;
    this.log = log;
    this.xp = new Map();
  }
  async load() {
    if (!this.db) return;
    for (const r of (await this.db.query('SELECT name, xp FROM bot_ranks')).rows) this.xp.set(r.name, (this.xp.get(r.name) || 0) + r.xp);
  }
  all() {
    return Object.fromEntries(this.xp);
  }
  // add: { name: XP }
  add(add) {
    for (const [name, n] of Object.entries(add || {}).slice(0, 200)) {
      const xp = Math.floor(+n);
      if (!(xp > 0) || !name || name.length > 40) continue;
      this.xp.set(name, (this.xp.get(name) || 0) + xp);
      this.db?.query('INSERT INTO bot_ranks (name, xp) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET xp = bot_ranks.xp + excluded.xp', [name, xp]).catch((err) => this.log(`bots: what ${name} earned could not be kept (${err.message})`));
    }
  }
}
