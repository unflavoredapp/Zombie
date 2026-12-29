// The ankle monitors in a match (monitors.js keeps who wears one): the word of who reports whom, where everybody who wears one is - told to all,
// twice a second - what the bots make of it, and an eye on shooting that no hand does.
import { S2C, CHATF, Writer, qpos } from '../shared/protocol.js';
import { WHYS } from './monitors.js';

const EVERY = 0.5; // s between two words of where they are
const SNAP = 0.8; // rad the view has gone over in SNAP_T before a shot to the head for it to be one
const SNAP_T = 0.1;
const SNAPS = 8; // so many of those in a match, and SHARE of all they have killed
const SHARE = 0.6;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Tagged {
  constructor(match) {
    this.m = match;
    this.g = match.g;
    this.on = new Map(Object.entries(match.g.monitors || {})); // key -> { why, until }
    this.nextT = 0;
    this.said = new Set();
  }
  // whose it is, from match to match
  key(p) {
    return p.account ? `u:${p.account}` : p.guestKey ? `g:${p.guestKey}` : `n:${p.name}`;
  }
  // theirs: { why, until }, or null
  of(p) {
    const m = this.on.get(this.key(p));
    return m && (!m.until || m.until > Date.now()) ? m : null;
  }
  // hours it stays on (1-254; 255: until an admin takes it off), 0: none
  hours(p) {
    const m = this.of(p);
    return !m ? 0 : !m.until ? 255 : Math.max(1, Math.min(254, Math.ceil((m.until - Date.now()) / 3600e3)));
  }
  // the network thread's word of who wears one now
  set(all) {
    this.on = new Map(Object.entries(all || {}));
    this.m.dirty = true;
  }
  keep(op, p, by, why) {
    this.g.keepMonitor?.({ op, target: this.key(p), by: by ? this.key(by) : '', why });
  }

  // /report <id> <why>: about somebody in this match
  report(by, id, why) {
    const g = this.g, say = (t) => g.sendChat(by, 0, CHATF.SYSTEM, t), q = g.players.get(+id);
    if (!q || q === by) return say('To report somebody: press Esc, then Report a player.');
    if (!WHYS[why] || why === 'admin') why = 'cheating';
    if (!by.account) return say('Sign in to report somebody: a report counts once for each account.');
    if (this.of(q)) return say(`${q.name} already wears an ankle monitor.`);
    by.reported ||= new Set();
    if (by.reported.has(q.id)) return say(`You have already reported ${q.name}.`);
    if (by.reported.size >= 5) return say('That is enough reports for one match.');
    by.reported.add(q.id);
    this.keep('report', q, by, why);
    say(`Report sent: ${q.name}, for ${WHYS[why]}. Three different players' reports put an ankle monitor on them.`);
  }
  // /monitor <id> [on|off]: an admin's
  order(by, id, how) {
    const q = this.g.players.get(+id) || [...this.g.players.values()].find((o) => o.name.toLowerCase() === String(id || '').toLowerCase());
    if (!q) return this.g.sendChat(by, 0, CHATF.SYSTEM, 'Nobody here goes by that.');
    const on = how ? how === 'on' : !this.of(q), key = this.key(q);
    // (at once here; every other game hears of it from the network thread)
    if (on) this.on.set(key, { why: 'admin', until: Date.now() + 3 * 86400e3 });
    else this.on.delete(key), this.said.delete(q.id);
    this.m.dirty = true;
    this.keep(on ? 'on' : 'off', q, by, 'admin');
    if (!on) this.g.systemChat(`${q.name}'s ankle monitor is off.`);
  }

  update() {
    const g = this.g;
    for (const p of g.players.values()) {
      const s = p.state, l = (p.looks ||= []);
      l.push(g.time, s.yaw);
      while (l.length > 2 && l[0] < g.time - SNAP_T - 0.03) l.splice(0, 2);
    }
    if (g.time < this.nextT || !this.on.size && !this.sent) return;
    this.nextT = g.time + EVERY;
    const list = [];
    for (const p of g.players.values()) {
      const m = this.of(p);
      if (!m) continue;
      if (!this.said.has(p.id)) {
        this.said.add(p.id);
        this.m.dirty = true;
        g.systemChat(`${p.name} is wearing an ankle monitor for ${WHYS[m.why] || 'cheating'}. Everybody can see where they are.`);
      }
      if (p.alive && !p.spectateId && !p.tdm?.staged) list.push(p);
    }
    if (!list.length && !this.sent) return;
    this.sent = list.length > 0;
    const w = new Writer(4 + list.length * 8);
    w.u8(S2C.TAGGED);
    w.u8(list.length);
    for (const p of list) w.u16(p.id), w.i16(qpos(p.state.x)), w.i16(qpos(p.state.y)), w.i16(qpos(p.state.z));
    g.broadcast(w.bytes());
    if (!this.m.over) this.hounds(list);
  }
  // the bots have the same map as anybody: the two nearest of the other side with nothing better to do go after them
  hounds(list) {
    const g = this.g;
    for (const p of list) {
      if (this.m.safe(p)) continue;
      const near = [...g.players.values()].filter((q) => q.bot && q.alive && !q.bot.foe && !q.bot.hide && this.m.enemies(p, q)).sort((a, b) => Math.hypot(a.state.x - p.state.x, a.state.z - p.state.z) - Math.hypot(b.state.x - p.state.x, b.state.z - p.state.z));
      for (const q of near.slice(0, 2)) if (!q.bot.last || g.time - q.bot.last.t > 2) q.bot.last = { x: p.state.x, y: p.state.y, z: p.state.z, t: g.time, heard: true };
    }
  }

  // by has killed with this shot: was their view somewhere else altogether a tenth of a second ago? A hand does that now and then, never most times
  shot(by, head) {
    if (!by || by.bot || by.admin || !by.tdm) return;
    const t = (by.tdm.snap ||= { n: 0, all: 0 });
    t.all++;
    if (head && by.looks && Math.abs(wrap(by.state.yaw - by.looks[1])) > SNAP) t.n++;
    if (t.n >= SNAPS && t.n >= t.all * SHARE && !t.told) (t.told = true), this.keep('watched', by, null, 'cheating');
  }
}
