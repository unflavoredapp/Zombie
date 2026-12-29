// The bots on the microphone (shared/botvoice.js: what there is to say, in whose voice): who speaks up about what has just happened to them, one at a
// time; two who have it in for each other shouting it out turn about, momma jokes and all; whoever wants a one on one, and then goes for it; and whoever
// has had enough and leaves the match. What would help the other side is heard by their own alone. The server only says which clip.
import { SAID, FIGHTS, LINES, VOICES, clipOf, voiceOf } from '../shared/botvoice.js';
import { VOX } from '../shared/voxindex.js';
import { S2C, Writer } from '../shared/protocol.js';

const OWN = new Set(['hurt', 'dry', 'see', 'badly', 'bomb', 'lost']);
// what the chat calls it (botchat.js LINES) -> what it is here
const AS = { got: 'got', gotAt: 'got', head: 'head', double: 'double', spree: 'spree', rage: 'rage', again: 'rage', camped: 'camped', spawned: 'spawned', nades: 'nades', gloat: 'gloat', pay: 'gloat', back: 'back', hurt: 'hurt', dry: 'dry', see: 'see', seeMany: 'see', carry: 'bomb', arming: 'bomb', set: 'bomb', cutting: 'bomb', goCut: 'bomb', won: 'won', lost: 'lost', over: 'over', badly: 'badly' };
const ONLY = { carry: 0, arming: 1, set: 2, cutting: 3, goCut: 4 }; // (what the bomb is doing is not any line about it)
const GAP = 2.2, FIGHT_GAP = 38, MOMMA_GAP = 45, SQUEAK_GAP = 50, QUIT_GAP = 110; // s
const DUEL = 18; // s they go for each other
const dur = (v, c) => VOX[v]?.[c]?.[2] ?? 0.4 + LINES[c].text.length * 0.06;

export class BotVoice {
  constructor(match) {
    this.m = match;
    this.g = match.g;
    this.line = []; // { p, text, at, team, then }
    this.till = 0; // when whoever is speaking is done
    this.fightT = this.mommaT = this.squeakT = 0;
    this.quitT = 60;
    this.duels = [];
    this.last = new Map(); // what -> the last line of it, not to be said twice running
  }
  pick(what) {
    const l = SAID[what].filter((t) => t !== this.last.get(what)), t = l[Math.floor(this.g.rng() * l.length)];
    this.last.set(what, t);
    return t;
  }
  has(p) {
    return !!p?.bot && this.g.players.get(p.id) === p;
  }
  squeaks(p) {
    return !!VOICES[voiceOf(p.name)].squeak;
  }
  // after whatever is being said. wait: s more; then: called as it is over
  put(p, text, { wait = 0, team = false, then = null, script = 0 } = {}) {
    const g = this.g, at = Math.max(g.time + 0.35, this.till) + wait;
    this.till = at + dur(voiceOf(p.name), clipOf(text));
    this.line.push({ p, text, at, team, then, end: this.till, script });
  }
  // p has something to say of this kind (botchat.js say): true if it says it, and need not write it
  speak(p, what) {
    const g = this.g, k = AS[what];
    if (!k || !this.has(p) || g.time < this.till + GAP || this.line.length) return false;
    // (some have no microphone, or never use it)
    if ((p.id * 3571) % 100 > 78 && !this.squeaks(p)) return false;
    if (g.rng() > (k === 'rage' || k === 'camped' || k === 'spawned' ? 0.8 : k === 'gloat' || k === 'bomb' ? 0.65 : 0.42)) return false;
    this.put(p, k === 'bomb' ? SAID.bomb[ONLY[what]] : this.pick(k), { team: OWN.has(k) });
    if (this.squeaks(p) && !OWN.has(k)) this.mock(p);
    return true;
  }
  // somebody has a word to say about that voice
  mock(p) {
    const g = this.g;
    if (g.time < this.squeakT || g.rng() > 0.5) return;
    const l = [...g.players.values()].filter((q) => q.bot && q !== p && !this.squeaks(q) && !(q.alive && q.bot.foe));
    if (!l.length) return;
    this.squeakT = g.time + SQUEAK_GAP;
    this.put(l[Math.floor(g.rng() * l.length)], this.pick('squeaker'), { wait: 0.25 });
    this.put(p, this.pick('squeakBack'));
  }
  // p has been got by this one, and it was one too many. -> have they gone for each other?
  fell(p, by) {
    const g = this.g;
    for (const d of this.duels) if ((d.a === p && d.b === by) || (d.a === by && d.b === p)) {
      this.duels.splice(this.duels.indexOf(d), 1);
      if (this.has(by)) this.put(by, this.pick('duelWon'));
      if (this.has(p)) this.put(p, this.pick('duelLost'));
      return true;
    }
    if (!this.has(p) || !by || by === p || this.line.length || g.time < this.till + 1) return false;
    const sore = Math.max(0, (p.tdm?.deaths || 0) - (p.kills || 0)), times = this.m.chat.nemesis.get(`${p.id}:${by.id}`) || 0;
    if (by.bot && g.time > this.fightT && g.rng() < 0.1 + sore * 0.05 + times * 0.12) {
      this.fightT = g.time + FIGHT_GAP;
      if (g.time > this.mommaT && g.rng() < 0.4) {
        this.mommaT = g.time + MOMMA_GAP;
        this.put(p, this.pick('rage'));
        this.put(by, this.pick('momma'));
        this.put(p, this.pick('mommaBack'));
        if (g.rng() < 0.6) this.put(by, this.pick('momma')), this.put(p, this.pick('duel'), { then: () => this.duel(p, by) });
        return true;
      }
      const f = FIGHTS[Math.floor(g.rng() * FIGHTS.length)];
      const quits = f.end === 'quit' && sore >= 3 && g.time > this.quitT;
      f.say.forEach((t, i) => {
        const last = i === f.say.length - 1;
        this.put(i % 2 ? by : p, t, { script: 1, then: !last ? null : quits ? () => this.quit(p) : f.end === 'duel' ? () => this.duel(p, by) : null });
        this.till -= t[0] === '!' ? 0.3 : 0.05; // (nobody lets the other finish)
      });
      return true;
    }
    if (sore >= 7 && g.time > this.quitT && g.rng() < 0.35) {
      this.put(p, this.pick('quit'), { then: () => this.quit(p) });
      return true;
    }
    if (times >= 3 && g.rng() < 0.45 && !this.duels.length) {
      this.put(p, this.pick('duel'), { then: () => this.duel(p, by) });
      return true;
    }
    return false;
  }
  duel(a, b) {
    if (this.has(a) && this.g.players.get(b.id) === b && this.m.enemies(a, b)) this.duels.push({ a, b, till: this.g.time + DUEL });
  }
  // out of the match, and somebody else comes in for them (bots.js fight makes the side up again)
  quit(p) {
    const g = this.g;
    if (!this.has(p) || this.m.over) return;
    this.quitT = g.time + QUIT_GAP;
    g.bots.bank();
    // (the bomb stays behind)
    if (this.m.bomb?.by === p.id && this.m.drop) this.m.drop(p.state);
    g.systemChat(`${p.name} left the match.`);
    this.line = this.line.filter((l) => l.p !== p);
    g.dismissBot(p);
    this.m.dirty = true;
    const l = [...g.players.values()].filter((q) => q.bot);
    if (l.length) this.put(l[Math.floor(g.rng() * l.length)], this.pick('quitter'), { wait: 0.8 });
  }
  // somebody writes in the chat: asked for a one on one, one of the other side is up for it
  hear(from, text) {
    if (!/\b1\s*v\s*1\b|one v one/i.test(text)) return false;
    const l = [...this.g.players.values()].filter((q) => q.bot && this.m.enemies(q, from));
    if (!l.length) return false;
    const q = l[Math.floor(this.g.rng() * l.length)];
    this.put(q, this.pick('duel'), { then: () => this.duel(q, from) });
    return true;
  }

  update() {
    const g = this.g;
    while (this.line.length && this.line[0].at <= g.time) {
      const l = this.line.shift();
      // (one of them has gone: that is the end of it)
      if (!this.has(l.p)) {
        this.line = [];
        this.till = g.time;
        break;
      }
      this.send(l.p, clipOf(l.text), l.team);
      if (l.then) this.after = { f: l.then, at: l.end };
    }
    if (this.after && g.time >= this.after.at) {
      const { f } = this.after;
      this.after = null;
      f();
    }
    if (g.tick % 10 === 3) for (const d of [...this.duels]) {
      if (g.time > d.till || g.players.get(d.a.id) !== d.a || g.players.get(d.b.id) !== d.b) {
        this.duels.splice(this.duels.indexOf(d), 1);
        continue;
      }
      for (const [p, q] of [[d.a, d.b], [d.b, d.a]]) if (p.bot && p.alive && q.alive && !p.bot.foe) p.bot.last = { x: q.state.x, y: q.state.y, z: q.state.z, t: g.time, heard: true };
    }
  }
  send(p, clip, team) {
    const w = new Writer(8);
    w.u8(S2C.BOT_VOICE);
    w.u16(p.id);
    w.u8(voiceOf(p.name));
    w.u16(clip);
    const bytes = w.bytes().slice();
    for (const q of this.g.players.values()) if (!q.bot && q.session?.conn && (!team || !this.m.enemies(p, q))) q.session.conn.send(bytes);
  }
}
