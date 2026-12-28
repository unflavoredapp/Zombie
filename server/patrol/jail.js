// The cells behind the station, and what the director sets off (laid onto PatrolMatch). Whoever is brought in is booked, and sits there till they are let
// out, go to county, or make bail; whoever was shot comes later, from the hospital. A deed only begins: what comes of it is up to whoever it was given to.
import { CELLS, DEED, DIAL, POSE, WHO, CAR } from '../../shared/patrol/patrol.js';
import { feel } from './people.js';
import { line } from './lines.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const BAIL = { 'drunk driving': 150, 'talking back': 40, 'a street fight': 110, 'failing to appear': 200, 'driving without a license': 90, fleeing: 240, assault: 260, possession: 320, 'running from a stop': 240 };

export const jail = {
  book(p, what, hurt = 0) {
    const free = Array.from({ length: CELLS }, (_, i) => i).filter((i) => !this.cells.some((q) => q.cell === i));
    const q = { id: ++this.inmates, name: p.name, look: p.look, f: p.f ? 1 : 0, mood: p.mood || 'quiet', what, hurt, t: 0, bail: BAIL[what] || 900, cell: free.length ? free[0] : -1, no: `PA-${String(this.shift).padStart(2, '0')}${String(this.inmates).padStart(3, '0')}` };
    if (q.cell < 0) {
      // (no room: whoever has sat there longest goes to county)
      const old = [...this.cells].sort((a, b) => b.t - a.t)[0];
      this.free_(old, true);
      q.cell = old.cell;
    }
    this.cells.push(q);
    this.log(`${p.name} booked into cell ${q.cell + 1}: ${what}`, 'good');
    return q;
  },
  free_(q, county) {
    this.cells = this.cells.filter((k) => k !== q);
    this.log(county ? `${q.name} moved to county` : `${q.name} released`, 'note');
  },
  hold(dt) {
    for (const q of [...this.cells]) {
      q.t += dt;
      if (q.t > q.bail) this.free_(q, q.bail >= 900), q.bail < 900 && this.log(`${q.name} made bail`, 'note');
    }
    for (const h of [...this.ward]) {
      if ((h.t -= dt) > 0) continue;
      this.ward.splice(this.ward.indexOf(h), 1);
      this.log(`St. Brigid lets ${h.p.name} go, into our hands`, 'note');
      this.book(h.p, h.what, h.p.hurt || 2);
    }
  },
  // what dispatch does with somebody in there. how: 0 let out, 1 to county
  jailer(id, how) {
    const q = this.cells.find((k) => k.id === id);
    if (!q) return;
    this.free_(q, how === 1);
    if (how === 1) this.rate(0, 1);
    else this.rate(q.bail > 300 ? -3 : 1, q.bail > 300 ? -4 : -0.5);
  },

  // ---------------------------------------------------------------- the director
  set(what, v) {
    if (what > 5 || v > 4) return;
    const was = this.dials[what];
    this.dials[what] = v;
    if (what === DIAL.TEMPER) for (const u of this.units) feel(u.o, { calm: (was - v) * 0.16, warm: (was - v) * 0.15 });
  },
  direct(deed, id, x, z) {
    const T = this.traffic, c = T.get(id), d = c?.driver, rng = this.rng;
    if (deed <= DEED.CRASH && !(deed === DEED.STOLEN && c) && !(deed === DEED.DRUNK && c)) {
      const k = this.newCall(['robbery', 'stolen', 'drunk', 'argument', 'crash'][deed], { x, z });
      if (!k) this.log('Not there: no room on that street', 'bad');
      return;
    }
    if (deed === DEED.BANK || deed === DEED.MUG || deed === DEED.CREW) {
      if (!this.heist(deed, x || z ? { x, z } : null)) this.log(deed === DEED.BANK ? 'The bank is taken already, or its kerb is' : 'Not there: no room on that street', 'bad');
      return;
    }
    if (deed === DEED.WANTED) {
      // (somebody Records is looking for comes back into the city)
      const p = this.wanted.shift() || this.folk.driver({ warrant: 'armed robbery', armed: true, mood: 'quiet' }), l = T.ins[Math.floor(rng() * T.ins.length)], q = T.add({ ...this.folk.car(p), lane: l, s: 2 });
      this.seat(q);
      this.central(`All units, BOLO: ${p.name}, wanted for ${p.warrant}, ${this.looks(q)}, plate ${q.plate}.`, 0.5);
      return this.log(`${p.name} is back in the city: ${this.looks(q)}, ${q.plate}`, 'call', q);
    }
    if (deed >= DEED.CALM && deed <= DEED.REST) {
      const u = this.units[id];
      if (!u) return;
      feel(u.o, deed === DEED.CALM ? { calm: 0.35, warm: 0.3, hurt: -0.4 } : deed === DEED.TEMPER ? { calm: -0.3, warm: -0.45 } : { energy: 0.7, hurt: -0.3 });
      return;
    }
    if (!c || !d || c.unit !== undefined || c.type === CAR.AMBULANCE) return;
    const at = this.units.find((u) => u.scene === c && u.o.hp > 0);
    if (deed === DEED.STOLEN) Object.assign(d, { stolen: true }), (c.known = null);
    else if (deed === DEED.DRUNK) Object.assign(d, { drunk: true, wrong: 'weaving' }), (c.drunk = true);
    else if (deed === DEED.SPEED) (d.wrong = 'speeding'), (c.pace = 1.65), (c.jumps = true);
    else if (deed === DEED.GUN) (d.armed = true), (d.nerve = Math.max(d.nerve, 0.7)), this.mind(d);
    else if (deed === DEED.RUN) {
      d.runs = true;
      if (!at && c.state === 'drive') (c.pace = 1.5), (c.jumps = true), (d.wrong = 'speeding');
    } else if (deed === DEED.SHOOT || deed === DEED.AMBUSH) {
      d.armed = d.turns = true;
      d.nerve = 1;
      this.mind(d).fear = 0.05;
      if (!at && !c.hunted) {
        const [u] = this.nearest(c);
        if (u) this.begin_(u, this.stop(u, c, 'call', null, true)), this.speak(u.o, 'copy', {}, true);
      }
    }
    void WHO, void POSE, void far, void line;
  },
};
