// What the bots of a match write: about what has just happened to them and to nobody else - who they got, who got them and where, what they
// see, what they are about to do. A line is thought of as it happens and sent as long after as it takes to type, or not at all if it is
// no longer so. What would help the other side (where somebody is, what the bomb is doing) goes to their own side only. Each writes in a
// manner of its own, few write much, and nobody writes with an enemy in front of them.
import { PLACES as TOWN } from '../shared/harrow.js';
import { PLACES as HALL } from '../shared/meridian.js';
import { PLACES as DEPOT } from '../shared/kestrel.js';
import { PLACES as PEAK } from '../shared/frostpeak.js';
import { S2C, Writer } from '../shared/protocol.js';
import { ITEM_DEFS, WEAPONS } from '../shared/defs.js';
import { BOMB, PH } from '../shared/bomb.js';
import { BotVoice } from './botvoice.js';

const GAP = 3.4, OWN_GAP = 16; // s between two lines of any of them, and of one
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// {n} who, {p} where, {g} the gun, {k} how many
const LINES = {
  got: ['got {n}', '{n} down', 'dropped {n}', '{n} is down', 'one down'],
  gotAt: ['got {n} {p}', '{n} down {p}', 'one down {p}'],
  head: ['headshot lol', 'right in the head', '{n} sit down', 'one tap'],
  double: ['got two', 'two down', 'thats 2'],
  spree: ['{k} in a row', 'im on {k}, dont stop me', '{k} and counting'],
  pay: ['thats for earlier {n}', 'got you back {n}', 'finally got {n}'],
  died: ['{n} got me {p}', '{n} {p}, hes with a {g}', 'dead, {n} is {p}', 'im down, one {p}'],
  diedHurt: ['{n} is weak, finish him', 'hit {n} a few times, hes low', '{n} is one shot'],
  diedFar: ['where was he shooting from', '{n} got me from miles away', 'long shot from {n}, watch it'],
  again: ['{n} again...', 'ok {n} is good', 'someone get {n} pls', 'why is it always {n}'],
  self: ['lol that was my own nade', 'forget you saw that', 'oops'],
  see: ['one {p}', 'contact {p}', 'see one {p}', 'hes {p}'],
  seeMany: ['{k} of them {p}', '{k} {p}!!', 'need help {p}, {k} here'],
  hurt: ['im low', 'need a sec, {h} hp', 'hiding, {h} health left', 'one shot, falling back'],
  dry: ['reloading cover me', 'im dry', 'out of ammo, one sec'],
  thanks: ['ty {n}', 'thanks {n}', 'cheers'],
  carry: ['i have the bomb', 'got the bomb, cover me', 'bomb on me, going {p}'],
  arming: ['arming {p}, cover me', 'planting {p}'],
  set: ['its down, hold {p}', 'planted {p}', 'bomb is down {p}, dont peek'],
  dropped: ['bomb is down {p}', 'someone get the bomb {p}', 'dropped the bomb {p} sry'],
  cutting: ['cutting it, watch me', 'im on the bomb', 'defusing'],
  goCut: ['its armed {p}, go go', 'everyone {p}, its armed'],
  last: ['just me left', '1v{k}, wish me luck', 'ok 1v{k}'],
  lastMate: ['you got this {n}', 'come on {n}', '{n} {k} left'],
  won: ['nice', 'gg that round', 'lets go', 'good job', 'ez'],
  lost: ['unlucky', 'nt', 'we got them next one', 'stop going alone', 'that was close'],
  ace: ['who has the last shot of that', 'no way', '{n} is cracked'],
  flag: ['on {p}', 'taking {p}', 'got {p}, one stay here'],
  // (sore about it: who was sat in a corner, who got them as they came in, and just being got)
  rage: ['are you fucking kidding me', 'oh fuck off {n}', 'bullshit', 'how the fuck did that hit', '{n} you lucky bastard', 'what the fuck was that', 'ffs', 'fuck me', 'i shot first wtf', 'my ass that hit me', 'goddamn it {n}', 'shit aim shit game', 'son of a bitch', '{n} can kiss my ass', 'i swear to god {n}', 'who the hell is {n}'],
  camped: ['{n} is camping like a little bitch', 'fucking camper', 'move your ass {n}', 'nice corner {n}, you live there?', '{n} pays rent {p}', 'grow some balls and move {n}', 'sat {p} the whole game, pathetic', 'get out of the damn corner {n}', 'camping ass bitch', '{n} hasnt moved in a year', 'wow what skill, sitting on your ass {p}'],
  spawned: ['just fucking spawned', 'spawn killing piece of shit', 'let me fucking spawn {n}', 'two seconds. i was alive two seconds', 'oh come on i just got here', '{n} hangs around spawns, what an asshole', 'cool spawn. great. fuck this'],
  nades: ['nade spamming bitch', 'wow a grenade, so skilled', 'fuck your nades {n}', 'who the fuck throws that', 'got blown the hell up'],
  gloat: ['sit your ass down {n}', 'get fucked {n}', 'lmao {n} got smoked', 'bitch please', 'hold that shit {n}', 'too damn easy', 'your aim is ass {n}', 'stay down', 'clean as fuck', 'back to the lobby dumbass', '{n} got his ass handed to him', 'skill issue'],
  badly: ['we are getting our asses kicked', 'can anyone on this team fucking aim', 'this team i swear', 'wake the hell up guys', 'im carrying you clowns'],
  back: ['shut up {n}', 'cry about it', 'talk shit get hit', 'say that when im not on {k}', 'lol mad', 'cope {n}', 'stay mad'],
  over: ['gg', 'gg wp', 'good game', 'gg all', 'one more?'],
  hello: ['hey', 'yo', 'sup {n}', 'hi'],
  well: ['ty', 'lol ty', 'got lucky'],
};
const TEAM = new Set(['died', 'diedHurt', 'gotAt', 'see', 'seeMany', 'hurt', 'dry', 'carry', 'arming', 'set', 'dropped', 'cutting', 'goCut', 'last', 'lastMate', 'flag', 'thanks', 'lost', 'diedFar']);

const SORE = new Set(['rage', 'camped', 'spawned', 'nades', 'back', 'gloat']);

export class BotChat {
  constructor(match) {
    this.m = match;
    this.g = match.g;
    this.voice = new BotVoice(match); // (and what they say aloud)
    this.said = 0;
    this.queue = [];
    this.nemesis = new Map(); // `${dead}:${by}` -> times
    this.stood = new Map(); // id -> { x, z, t } since when somebody has hardly moved
    this.seen = new Map(); // side -> when it last called somebody out
  }
  // where that is, as they would say it; '' where nothing has a name
  place(x, z, y = 0) {
    const w = this.g.world, at = { x, z };
    if (w.arena) {
      if (w.ocean) return w.mine.under(x, y + 0.3, z) ? 'the tunnels' : w.zoneById[w.zoneAt(x, z)]?.name || '';
      const at = [TOWN, HALL, DEPOT, PEAK][w.arena.map].find(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d)?.[4] || '';
      return at && this.g.floors?.up && y > this.g.floors.y - 0.5 ? `upstairs ${at}` : at;
    }
    const flags = this.m.flags || w.front?.flags;
    if (flags) {
      let best = null, d = 45;
      for (const f of flags) if (near(f, at) < d) (d = near(f, at)), (best = f);
      return best?.name ? `near ${best.name}` : '';
    }
    void y;
    return '';
  }
  gun(p) {
    const n = ITEM_DEFS[p.state.weapons[p.state.slot]]?.name || 'gun';
    return /[A-Z]{2}|\d/.test(n) ? n : n.toLowerCase();
  }
  /** p has something to say. what: of LINES; v: what goes in it; odds: how likely it bothers; still: is it still so, when it is typed? */
  say(p, what, v = {}, odds = 0.3, still = null) {
    const g = this.g, b = p?.bot;
    // (somebody who is sore does not wait their turn)
    const hot = SORE.has(what);
    if (!b || this.queue.length > (hot ? 5 : 3) || g.time < (b.talkT || 0) - (hot ? OWN_GAP * 0.7 : 0)) return false;
    // (how much of a talker it is: always the same one, by its name)
    b.talks ??= 0.25 + (((p.id * 7919) % 97) / 97) * 1.1;
    if (g.rng() > odds * b.talks) return false;
    if (this.voice.speak(p, what)) return (b.talkT = g.time + OWN_GAP * 0.6), true;
    const lines = LINES[what].filter((l) => !(l.includes('{p}') && !v.p) && l !== b.lastLine);
    if (!lines.length) return false;
    const line = lines[Math.floor(g.rng() * lines.length)];
    b.lastLine = line;
    b.talkT = g.time + OWN_GAP * (0.6 + g.rng());
    let text = line.replace(/\{(\w)\}/g, (_, k) => (k === 'n' ? this.short(v.n) : v[k] ?? ''));
    // (its manner: a capital and a full stop, all small, shouting)
    const manner = p.id % 7;
    if (manner === 0) text = `${text[0].toUpperCase()}${text.slice(1)}${/[.!?]$/.test(text) ? '' : '.'}`;
    else if (manner === 3 && g.rng() < 0.35) text = text.toUpperCase();
    this.queue.push({ p, text, team: TEAM.has(what), at: Math.max(this.said + GAP, g.time + 0.7 + text.length * (0.045 + g.rng() * 0.03)), still });
    this.said = this.queue[this.queue.length - 1].at;
    return true;
  }
  short(name) {
    // (nobody types out all of a name: the word in it)
    const s = String(name || 'him'), w = s.match(/^[a-z]{4,}|[a-z]{5,}/i)?.[0];
    return (w && w.length < s.length ? w : s).toLowerCase().slice(0, 12);
  }
  send(p, text, team) {
    const g = this.g, w = new Writer(text.length * 3 + 24);
    w.u8(S2C.CHAT);
    w.u16(p.id);
    w.u8(0);
    w.str(team ? `[Team] ${text}` : text);
    const bytes = w.bytes().slice();
    for (const q of g.players.values()) if (!q.bot && q.session?.conn && (!team || !this.m.enemies(p, q))) q.session.conn.send(bytes);
  }

  // ---------------------------------------------------------------- once a tick
  update() {
    const g = this.g;
    this.voice.update();
    while (this.queue.length && this.queue[0].at <= g.time) {
      const q = this.queue.shift();
      if (!g.players.has(q.p.id) || (q.still && !q.still())) continue;
      // (fighting: it has no hand free. It is let go)
      if (q.p.alive && q.p.bot.foe && q.p.bot.sees) continue;
      this.send(q.p, q.text, q.team);
    }
    if (g.tick % 10 === 0) this.settle();
    if (g.tick % 10 === 0 && !this.m.over) this.look();
  }
  // who has been sat in the one place, and for how long
  settle() {
    const g = this.g;
    for (const p of g.players.values()) {
      const at = this.stood.get(p.id);
      if (!p.alive) this.stood.delete(p.id);
      else if (!at || near(at, p.state) > 5) this.stood.set(p.id, { x: p.state.x, z: p.state.z, t: g.time });
    }
  }
  // what there is to be said without anything having happened
  look() {
    const g = this.g;
    for (const p of g.players.values()) {
      const b = p.bot;
      if (!b || !p.alive || g.time < (b.talkT || 0)) continue;
      const s = p.state;
      if (b.foe && b.sees && b.calledFoe !== b.foe) {
        b.calledFoe = b.foe;
        const foe = g.players.get(b.foe);
        if (!foe || g.time - (this.seen.get(p.team) ?? -9) < 9) continue;
        const pl = this.place(foe.state.x, foe.state.z, foe.state.y);
        let k = 0;
        for (const q of g.players.values()) if (q.alive && this.m.enemies(p, q) && near(q.state, foe.state) < 9) k++;
        if (pl && this.say(p, k > 1 ? 'seeMany' : 'see', { p: pl, k }, 0.5)) this.seen.set(p.team, g.time);
      } else if (b.hide && p.hp < 40 && !b.toldHurt) {
        b.toldHurt = true;
        this.say(p, 'hurt', { h: Math.ceil(p.hp) }, 0.35, () => p.alive && p.hp < 60);
      } else if (p.hp > 80) b.toldHurt = false;
      else if (s.reloadT > 1 && g.time - p.lastDamageT < 2) this.say(p, 'dry', {}, 0.12, () => p.alive);
    }
  }

  // ---------------------------------------------------------------- what happens
  // p is down, by this one (null: by nobody)
  fell(p, by, head) {
    const g = this.g;
    this.runs ||= new Map(); // (how many each has got since they last went down)
    this.runs.delete(p.id);
    if (by && by !== p) this.runs.set(by.id, (this.runs.get(by.id) || 0) + 1);
    if (!by || by === p) return void (by === p && this.say(p, 'self', {}, 0.6));
    const d = near(p.state, by.state), v = { n: by.name, g: this.gun(by) };
    v.p = this.place(by.state.x, by.state.z, by.state.y);
    const key = `${p.id}:${by.id}`, times = (this.nemesis.get(key) || 0) + 1;
    this.nemesis.set(key, times);
    if (this.voice.fell(p, by)) return;
    const sat = g.time - (this.stood.get(by.id)?.t ?? g.time), blast = !WEAPONS[p.lastSrc?.weapon];
    const sore = this.sore(p);
    if (g.time - (p.tdm?.bornT ?? -99) < 5 && this.say(p, 'spawned', v, 0.55 + sore)) this.answer(by, p);
    else if (sat > 9 && this.say(p, 'camped', v, 0.55 + sore)) this.answer(by, p);
    else if (times >= 3 && this.say(p, 'again', v, 0.5)) this.nemesis.set(key, 0);
    else if (blast && this.say(p, 'nades', v, 0.3 + sore)) void 0;
    else if (g.rng() < 0.3 + sore && this.say(p, 'rage', v, 0.45)) this.answer(by, p);
    else if (by.hp < 35 && by.alive) this.say(p, 'diedHurt', v, 0.6, () => by.alive && by.hp < 60);
    else if (d > 45) this.say(p, 'diedFar', v, 0.35);
    else if (v.p) this.say(p, 'died', v, 0.45, () => by.alive);
    // ...and whoever did it
    const back = `${by.id}:${p.id}`, k = by.tdm, w = { n: p.name, p: this.place(p.state.x, p.state.z, p.state.y), k: this.runs.get(by.id) || 0 };
    if ((this.nemesis.get(back) || 0) >= 2 && this.say(by, 'pay', w, 0.6)) this.nemesis.set(back, 0);
    else if ((k?.multi || 0) === 2) this.say(by, 'double', w, 0.35);
    else if (w.k >= 5 && w.k % 5 === 0) this.say(by, 'spree', w, 0.7);
    else if (g.rng() < 0.4 && this.say(by, 'gloat', w, 0.14)) void 0;
    else if (head) this.say(by, 'head', w, 0.16);
    else this.say(by, w.p ? 'gotAt' : 'got', w, 0.16);
    void g;
  }
  // how hard they take it (0..0.5): some never do, and all of them worse each time they fall without getting anybody
  sore(p) {
    return Math.min(0.5, (((p.id * 5011) % 89) / 89) * 0.25 + Math.max(0, (p.tdm?.deaths || 0) - (p.kills || 0)) * 0.04);
  }
  // ...and whoever it was meant for may have something to say to that
  answer(by, p) {
    if (by.bot) this.say(by, 'back', { n: p.name, k: this.runs.get(by.id) || 1 }, 0.35, () => !this.m.over);
  }
  // a person has written something: whoever is not busy may answer
  hear(from, text) {
    if (this.voice.hear(from, text)) return;
    const g = this.g, said = text.toLowerCase();
    const what = /^(hi|hey|yo|hello|sup)\b/.test(said) ? 'hello' : /\b(nice|good shot|ns|gj|good job|wp)\b/.test(said) ? 'well' : /^(gg)\b/.test(said) ? 'over' : /\b(fuck|shit|bitch|ass|trash|noob|suck|camper?|ez)\b/.test(said) ? 'back' : null;
    if (!what) return;
    const free = [...g.players.values()].filter((p) => p.bot && !(p.alive && p.bot.foe));
    if (free.length) this.say(free[Math.floor(g.rng() * free.length)], what, { n: from.name, k: 5 }, 4);
  }
  // one of a side, not busy with anybody
  one(team, f = () => true) {
    const l = [...this.g.players.values()].filter((p) => p.bot && p.team === team && !(p.alive && p.bot.foe && p.bot.sees) && f(p));
    return l[Math.floor(this.g.rng() * l.length)];
  }
  // Search and Destroy: a round is over; what the bomb is doing has changed
  round(won) {
    for (const team of [0, 1]) this.say(this.one(team), team === won ? 'won' : 'lost', {}, 0.55);
    this.lone = false;
  }
  bomb(is, was) {
    const m = this.m, b = m.bomb, p = this.g.players.get(b.by), pl = b.site < 2 ? `at ${'AB'[b.site]}` : this.place(b.x, b.z);
    if (is === BOMB.SET) {
      this.say(p?.bot ? p : this.one(m.atk, (q) => q.alive), 'set', { p: pl }, 1.2);
      this.say(this.one(1 - m.atk, (q) => q.alive), 'goCut', { p: pl }, 1, () => m.bomb.is === BOMB.SET);
    } else if (is === BOMB.DOWN && m.phase === PH.LIVE) this.say(this.one(m.atk), 'dropped', { p: this.place(b.x, b.z) }, 0.9, () => m.bomb.is === BOMB.DOWN);
    void was;
  }
  // somebody has begun on it
  hands(p, arming) {
    this.say(p, arming ? 'arming' : 'cutting', { p: this.place(p.state.x, p.state.z) }, 1.1, () => p.alive);
  }
  // a side is down to one
  alone(team, left) {
    const last = [...this.g.players.values()].find((p) => p.team === team && p.alive);
    if (!last || !left) return;
    if (last.bot) this.say(last, 'last', { k: left }, 0.8, () => last.alive);
    else this.say(this.one(team, (p) => !p.alive), 'lastMate', { n: last.name, k: left }, 1.2, () => last.alive);
  }
  over() {
    const l = [...this.g.players.values()].filter((p) => p.bot);
    for (let i = 0; i < 3 && l.length; i++) this.say(l.splice(Math.floor(this.g.rng() * l.length), 1)[0], 'over', {}, 0.9);
  }
}
