// The match kept as it goes, for its end (server/deathmatch.js): the last few seconds of where everybody was and what was fired, in a ring;
// out of it, the best few seconds each player has had so far, and the last kill there was. When the match is over everybody is sent the
// same two (shared/replaywire.js): the kill that ended it, then the best play of whoever did most.
// A clip is a slice of the ring's own frames, so keeping one for everybody costs next to nothing; it is only put into bytes at the end.
import { SERVER_TICK_RATE, BTN } from '../shared/constants.js';
import { WEAPONS, PROJ } from '../shared/defs.js';
import { S2C } from '../shared/protocol.js';
import { currentWeapon } from '../shared/playersim.js';
import { writeReplay, CLIP, REV, HOW, STEP, CARD_S, THINGS } from '../shared/replaywire.js';

const RATE = SERVER_TICK_RATE;
const LEAD = 2.6 * RATE; // ticks before the first of what a clip is about...
const TAIL = 1.1 * RATE; // ...and after the last
const FINAL_LEAD = 4 * RATE;
const RUN = 7 * RATE; // what is within this of each other is one play
const RING = LEAD + RUN + TAIL + 2 * RATE;
const NEAR = 48; // m from the star: who else is in it
const CAST = 20; // the most of them
export const WORTH = { KILL: 1, HEAD: 0.35, REVIVE: 1.4, TAKE: 1.2 };

export class Replay {
  constructor(game) {
    this.g = game;
    this.clear();
  }
  clear() {
    this.frames = []; // [tick, Map id -> [x, y, z, yaw, pitch, item, how, team], what lies about and flies: [id, type, x, y, z, yaw]]
    this.evs = [];
    this.due = []; // clips whose tail has not been played yet
    this.last = null; // the last kill's
    this.best = new Map(); // id -> { worth, clip }
    this.runs = new Map(); // id -> [{ tick, worth, kill, head }]
  }

  // every tick
  record() {
    const g = this.g, now = g.tick, who = new Map();
    for (const p of g.players.values()) {
      if (p.team === undefined) continue;
      const s = p.state;
      who.set(p.id, [s.x, s.y, s.z, s.yaw, s.pitch, p.alive ? currentWeapon(s) || 0 : 0, (s.crouch === 2 ? HOW.PRONE : s.crouch ? HOW.CROUCH : 0) | (p.alive ? 0 : HOW.DEAD) | (s.reloadT > 0 ? HOW.RELOAD : 0) | (s.lastBtn & BTN.ALT && !(s.reloadT > 0) && !WEAPONS[currentWeapon(s)]?.melee ? HOW.AIM : 0) | (s.slideT > 0 ? HOW.SLIDE : 0) | (s.onGround ? 0 : HOW.AIR), p.team]);
    }
    this.frames.push([now, who, g.projectiles.filter((e) => e.ptype !== PROJ.SKYFLARE && e.ptype !== PROJ.ROPE).map((e) => [e.id, e.ptype, e.x, e.y, e.z, e.yaw || 0])]);
    while (this.frames[0][0] < now - RING) this.frames.shift();
    while (this.evs.length && this.evs[0].tick < now - RING) this.evs.shift();
    if (!this.due.length) return;
    this.due = this.due.filter((c) => {
      if (now < c.to) return true;
      this.cut(c);
      return false;
    });
  }
  cut(c) {
    c.frames = this.frames.filter(([t]) => t >= c.from && t <= c.to);
    c.evs = this.evs.filter((e) => e.tick >= c.from && e.tick <= c.to);
  }
  note(k, e) {
    e.k = k;
    e.tick = this.g.tick;
    this.evs.push(e);
  }

  shot(p, weapon, ev, x, y, z) {
    this.note(REV.SHOT, { by: p.id, weapon, x, y, z, yaw: ev.yaw, pitch: ev.pitch, seed: ev.seed, spread: ev.spread, recoilPitch: ev.recoilPitch });
  }
  wound(p, x, y, z, dx, dy, dz, weapon, flags) {
    this.note(REV.WOUND, { id: p.id, x, y, z, dx, dy, dz, weapon, flags });
  }
  blast(x, y, z, r, kind) {
    this.note(REV.BLAST, { x, y, z, r, kind });
  }
  kill(by, p, weapon, head) {
    this.note(REV.KILL, { by: by.id, id: p.id, weapon, head });
    const now = this.g.tick;
    this.last = { star: by.id, team: by.team, from: now - FINAL_LEAD, to: now + TAIL, kills: 1, heads: head ? 1 : 0 };
    this.due.push(this.last);
    this.did(by, WORTH.KILL + (head ? WORTH.HEAD : 0), true, head);
  }
  // somebody has done something: with what else they did just now, is it the best they have done?
  did(p, worth, kill = false, head = false) {
    const now = this.g.tick;
    const run = (this.runs.get(p.id) || []).filter((r) => now - r.tick < RUN);
    run.push({ tick: now, worth, kill, head });
    this.runs.set(p.id, run);
    const sum = run.reduce((n, r) => n + r.worth, 0);
    if (sum <= (this.best.get(p.id)?.worth || 0)) return;
    const clip = { star: p.id, team: p.team, from: run[0].tick - LEAD, to: now + TAIL, kills: run.filter((r) => r.kill).length, heads: run.filter((r) => r.head).length };
    this.due = this.due.filter((c) => c !== this.best.get(p.id)?.clip || c === this.last);
    this.best.set(p.id, { worth: sum, clip });
    this.due.push(clip);
  }

  // the match is over and its last moments have been played: both clips to everybody. mvp: who did most, or null.
  // Returns how long they take to watch, in s
  send(mvp) {
    for (const c of this.due) this.cut(c);
    this.due = [];
    const out = [];
    if (this.last?.frames?.length > 10) out.push(this.pack(CLIP.FINAL, this.last, this.last.star));
    if (mvp) {
      const c = this.best.get(mvp.id)?.clip;
      out.push(c?.frames?.length > 10 ? this.pack(CLIP.MVP, c, mvp.id) : { ...this.empty(CLIP.MVP, mvp.id), actors: this.pack(CLIP.MVP, { frames: this.frames.slice(-1), evs: [], from: this.g.tick, kills: 0, heads: 0 }, mvp.id).actors });
    }
    if (!out.length) return 0;
    const bytes = writeReplay(S2C.REPLAY, out);
    for (const p of this.g.players.values()) if (!p.bot) p.session?.conn.send(bytes);
    return out.reduce((s, c) => s + c.ticks / RATE + (c.kind === CLIP.MVP ? CARD_S : 0.6), 0);
  }
  empty(kind, star) {
    const p = this.g.players.get(star), d = p?.tdm || {};
    return { kind, star, ticks: 0, kills: 0, heads: 0, best: { pts: d.pts || 0, kills: p?.kills || 0, deaths: d.deaths || 0, revives: d.revives || 0, takes: d.takes || 0 }, actors: [], things: [], evs: [] };
  }
  pack(kind, c, star) {
    const F = c.frames, t0 = F[0]?.[0] || 0;
    // who is near enough to the star at any moment of it: the nearest CAST
    const far = new Map();
    for (let k = 0; k < F.length; k += 5) {
      const s = F[k][1].get(star);
      if (s) for (const [id, a] of F[k][1]) far.set(id, Math.min(far.get(id) ?? 1e9, Math.hypot(a[0] - s[0], (a[1] - s[1]) * 2, a[2] - s[2])));
    }
    far.set(star, -1);
    // (and always whoever falls in it by the star's hand)
    for (const e of c.evs) if (e.k === REV.KILL && e.by === star) far.set(e.id, 0);
    const ids = [...far].filter(([, d]) => d < NEAR).sort((a, b) => a[1] - b[1]).slice(0, CAST).map(([id]) => id);
    const actors = ids.map((id) => {
      const at = [];
      let was = null, team = 0;
      for (let k = 0; k < F.length; k += id === star ? 1 : STEP) {
        const a = F[k][1].get(id);
        if (a) [was, team] = [a, a[7]];
        at.push(a ? a.slice(0, 7) : [...(was || [0, -50, 0, 0, 0, 0]).slice(0, 6), HOW.GONE]);
      }
      return { id, team, at };
    });
    // what lay about and flew near any of it, the nearest to the star first
    const lay = new Map();
    F.forEach(([, who, list], k) => {
      const s = who.get(star);
      for (const [id, type, x, y, z, yaw] of list) {
        let q = lay.get(id);
        if (!q) lay.set(id, (q = { type, face: yaw, from: k, to: k, d: 1e9, at: [] }));
        q.face = yaw;
        q.to = k;
        if ((k - q.from) % STEP === 0) q.at.push([x, y, z]);
        if (s) q.d = Math.min(q.d, Math.hypot(x - s[0], z - s[2]));
      }
    });
    const things = [...lay.values()].filter((q) => q.d < NEAR * 1.5).sort((a, b) => a.d - b.d).slice(0, THINGS);
    for (const q of things) if (q.at.every((a) => a.every((v, i) => Math.abs(v - q.at[0][i]) < 0.005))) q.at.length = 1;
    const set = new Set(ids);
    const evs = c.evs.filter((e) => e.k === REV.BLAST || set.has(e.by ?? e.id)).slice(0, 1500).map((e) => ({ ...e, t: Math.max(0, e.tick - t0) }));
    return { ...this.empty(kind, star), ticks: F.length, kills: c.kills, heads: c.heads, actors, things, evs };
  }
}
