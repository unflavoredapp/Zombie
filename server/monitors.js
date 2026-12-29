// Ankle monitors: somebody reported by enough other players, or caught by an admin, goes on playing with one on their leg, and everybody in the
// match sees where they are for as long as they wear it (server/tagged.js, in the match). This is the network thread's end: who has reported whom,
// who wears one and until when. A game gets a copy as it is made (Room: opts.monitors) and is told as it changes (Lobby.monitorsChanged).
//
// It takes NEED reports by different signed-in people within WINDOW: one person's word, said however often, is one report. What the match itself
// has seen that no hand does (tagged.js watch) counts as WATCHED of them - never enough on its own. An admin puts one on or takes it off at a word.
export const NEED = 3;
export const WATCHED = 2;
export const WINDOW = 7 * 86400e3;
export const LASTS = 3 * 86400e3;
export const WHYS = { cheating: 'cheating', abuse: 'abusive chat', griefing: 'ruining matches', admin: 'an admin’s decision' };
const WATCH = 'watch'; // who the match's own report is by

export class Monitors {
  constructor({ db = null, log = () => {}, changed = () => {}, now = Date.now } = {}) {
    Object.assign(this, { db, log, changed, now });
    this.reports = new Map(); // target -> Map(by -> { why, at })
    this.worn = new Map(); // target -> { why, until (ms, 0: until it is taken off) }
  }
  async load() {
    if (!this.db) return;
    for (const r of (await this.db.query("SELECT target, by, why, at FROM player_reports WHERE at > now() - interval '7 days'")).rows) this.put(r.target, r.by, r.why, +new Date(r.at));
    for (const r of (await this.db.query('SELECT target, why, until FROM ankle_monitors WHERE until IS NULL OR until > now()')).rows) this.worn.set(r.target, { why: r.why, until: r.until ? +new Date(r.until) : 0 });
  }
  put(target, by, why, at) {
    if (!this.reports.has(target)) this.reports.set(target, new Map());
    this.reports.get(target).set(by, { why, at });
  }
  save(sql, args) {
    this.db?.query(sql, args).catch((err) => this.log(`monitors: not kept (${err.message})`));
  }
  // { key: { why, until } }, for a game
  all() {
    const t = this.now();
    for (const [k, m] of this.worn) if (m.until && m.until <= t) this.worn.delete(k);
    return Object.fromEntries(this.worn);
  }
  report(target, by, why) {
    if (!target || !by || target === by || !WHYS[why] || why === 'admin') return;
    const t = this.now();
    this.put(target, by, why, t);
    this.save('INSERT INTO player_reports (target, by, why, at) VALUES ($1, $2, $3, now()) ON CONFLICT (target, by) DO UPDATE SET why = excluded.why, at = now()', [target, by, why]);
    const l = this.reports.get(target);
    let n = 0;
    const says = {};
    for (const [who, r] of l) {
      if (t - r.at > WINDOW) l.delete(who);
      else (n += who === WATCH ? WATCHED : 1), (says[r.why] = (says[r.why] || 0) + 1);
    }
    if (n >= NEED && !this.worn.has(target)) this.set(target, Object.entries(says).sort((a, b) => b[1] - a[1])[0][0], t + LASTS);
  }
  watched(target) {
    this.report(target, WATCH, 'cheating');
  }
  set(target, why, until) {
    this.worn.set(target, { why, until });
    this.save('INSERT INTO ankle_monitors (target, why, until) VALUES ($1, $2, $3) ON CONFLICT (target) DO UPDATE SET why = excluded.why, until = excluded.until', [target, why, until ? new Date(until) : null]);
    this.changed(this.all());
  }
  // taken off, and what was said of them with it: they start clean
  clear(target) {
    this.reports.delete(target);
    this.save('DELETE FROM player_reports WHERE target = $1', [target]);
    if (!this.worn.delete(target)) return;
    this.save('DELETE FROM ankle_monitors WHERE target = $1', [target]);
    this.changed(this.all());
  }
  // from a game: { op: 'report' | 'watched' | 'on' | 'off', target, by, why }
  take(m) {
    const key = (v) => (typeof v === 'string' ? v.slice(0, 100) : '');
    const target = key(m.target);
    if (!target) return;
    if (m.op === 'report') this.report(target, key(m.by), m.why);
    else if (m.op === 'watched') this.watched(target);
    else if (m.op === 'on') this.set(target, 'admin', this.now() + LASTS);
    else if (m.op === 'off') this.clear(target);
  }
}
