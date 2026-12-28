// Who is in Patrol: the officers, with a temper, nerves and a night behind them that changes them, and the drivers, who are what they are whatever they
// look like - what somebody has to hide is dealt apart from their looks and their car, and nobody in it is stopped for either.
import { CAR, PAINT, DIAL } from '../../shared/patrol/patrol.js';
import { STORIES, LIES } from './stories.js';

const FIRST = ['Rosa', 'Dale', 'Imani', 'Wes', 'Tomas', 'June', 'Hank', 'Priya', 'Cole', 'Nadia', 'Otis', 'Mei', 'Frank', 'Lena', 'Marcus', 'Ivy', 'Saul', 'Greta', 'Andre', 'Kit', 'Yara', 'Boyd', 'Elsa', 'Ravi', 'Dot', 'Miles', 'Paula', 'Zeke', 'Nora', 'Theo', 'Carmen', 'Abe', 'Tess', 'Victor', 'Joan', 'Amir'];
const LAST = ['Vance', 'Okafor', 'Reyes', 'Lindqvist', 'Marsh', 'Castellan', 'Boone', 'Achebe', 'Tran', 'Doyle', 'Kowalski', 'Ferro', 'Hale', 'Nakamura', 'Pruitt', 'Salas', 'Whitlock', 'Bauer', 'Singh', 'Moreau', 'Quill', 'Adeyemi', 'Rourke', 'Stone', 'Varga', 'Ellison', 'Haddad', 'Crane', 'Molina', 'Finch'];
const PLATE = 'ABCDEFGHJKLMNPRSTUVWXYZ';

const ROADS = ['Harbor Ave', 'Linden Ave', 'Main St', 'Foundry Ave', 'Quarry Rd', 'Alder St', 'Birch St', 'Cannery St', 'Dover St', 'Orchard Ln', 'Mill Ln'], EYES = ['BRO', 'BRO', 'BLU', 'GRN', 'HAZ'];
export const createPeople = (rng, dial = () => 2) => {
  const pick = (l) => l[Math.floor(rng() * l.length)];
  const between = (a, b) => a + rng() * (b - a);
  const used = new Set();
  const HERS = new Set(['Rosa', 'Imani', 'June', 'Priya', 'Nadia', 'Mei', 'Lena', 'Ivy', 'Greta', 'Kit', 'Yara', 'Elsa', 'Dot', 'Paula', 'Nora', 'Carmen', 'Tess', 'Joan']);
  const name = (f) => {
    for (let k = 0; ; k++) {
      const n = `${pick(f === undefined ? FIRST : FIRST.filter((q) => HERS.has(q) === f))} ${pick(LAST)}`;
      if (!used.has(n) || k > 30) return used.add(n), used.size > 500 && used.clear(), n;
    }
  };
  const plate = () => `${1 + Math.floor(rng() * 9)}${pick(PLATE)}${pick(PLATE)}${pick(PLATE)}${100 + Math.floor(rng() * 900)}`;
  // (their look: a seed for the client to dress; f: which voice)
  const person = (f = rng() < 0.5) => ({ name: name(f), look: 1 + Math.floor(rng() * 60000), f });
  const date = (y, m = 1 + Math.floor(rng() * 12), d = 1 + Math.floor(rng() * 28)) => `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`;
  // their licence: what is printed on it, and what Records has to say of it
  const papers = (p) => {
    const r = rng(), status = r < 0.86 ? 'VALID' : r < 0.92 ? 'EXPIRED' : r < 0.97 ? 'SUSPENDED' : 'NONE', born = 2026 - 19 - Math.floor(rng() * rng() * 55), t = p.f ? 60 + Math.floor(rng() * 10) : 65 + Math.floor(rng() * 11);
    return { no: `${pick(PLATE)}${1000000 + Math.floor(rng() * 8999999)}`, born: date(born), addr: `${100 + Math.floor(rng() * 899)} ${pick(ROADS)}`, sex: p.f ? 'F' : 'M', tall: `${Math.floor(t / 12)}'${String(t % 12).padStart(2, '0')}"`, eyes: pick(EYES), exp: status === 'EXPIRED' ? date(2025) : date(2027 + Math.floor(rng() * 5)), status, points: Math.floor(rng() * rng() * 9) };
  };

  // a driver: how they take things, how they drive, and what a check of them turns up
  const driver = (o = {}) => {
    const r = rng(), d = {
      ...person(o.f), mood: pick(['polite', 'polite', 'nervous', 'chatty', 'rude', 'quiet', 'polite', 'nervous']),
      drunk: false, stolen: false, warrant: '', armed: false, wrong: '', nerve: rng(), hp: 100, stops: 0, ...o,
    };
    d.id_ = papers(d);
    d.stash = '';
    if (!Object.keys(o).length) {
      const crime = [0.15, 0.55, 1, 1.9, 3.4][dial(DIAL.CRIME)], guns = [0, 0.5, 1, 1.9, 3.2][dial(DIAL.GUNS)];
      if (r < 0.035 * crime) d.warrant = pick(['failing to appear', 'burglary', 'assault', 'fraud', 'armed robbery']);
      else if (r < 0.06 * crime) d.stolen = true;
      else if (r < 0.085 * crime) d.drunk = true;
      if ((d.warrant && rng() < 0.4 * guns) || (d.stolen && rng() < 0.35 * guns) || rng() < 0.012 * guns) d.armed = true;
      if (rng() < 0.055 * crime + (d.stolen ? 0.2 : 0)) d.stash = rng() < 0.6 ? 'pack' : 'pile';
      const w = rng();
      if (d.drunk) d.wrong = 'weaving';
      else if (w < 0.13) d.wrong = 'speeding';
      else if (w < 0.19) d.wrong = 'a tail light out';
      else if (w < 0.235) d.wrong = 'on the phone';
      else if (w < 0.265) d.wrong = 'expired plates';
      else if (w < 0.295) d.wrong = 'ran a red light';
    }
    const lie = d.robber ? LIES.robber : d.stolen ? LIES.stolen : d.drunk ? LIES.drunk : d.warrant ? LIES.warrant : null;
    d.story = lie ? pick(lie) : pick(d.mood === 'rude' ? [...STORIES, STORIES[STORIES.length - 1], STORIES[STORIES.length - 1], STORIES[STORIES.length - 1]] : STORIES.slice(0, -1));
    return d;
  };
  const car = (who = driver()) => {
    const r = rng(), type = r < 0.3 ? CAR.SEDAN : r < 0.77 ? CAR.COUPE : CAR.PICKUP;
    // who else is in it, and whose it is
    const room = type === CAR.COUPE || type === CAR.PICKUP || type === CAR.TRUCK || type === CAR.VAN ? 1 : 3, q = rng(), n = type === CAR.TAXI ? (q < 0.55 ? 1 : 0) : Math.min(room, q < 0.45 ? 0 : q < 0.76 ? 1 : q < 0.92 ? 2 : 3);
    const riders = Array.from({ length: n }, (_, i) => ({ ...driver({}), warrant: rng() < 0.03 ? pick(['failing to appear', 'burglary', 'assault']) : '', armed: false, drunk: false, stolen: false, wrong: '', seat: type === CAR.TAXI ? 3 : i + 1 }));
    const mine = !who.stolen && rng() < 0.8;
    return {
      riders, reg: { owner: mine ? who.name : name(), exp: who.wrong === 'expired plates' ? date(2026, 1 + Math.floor(rng() * 5)) : date(2027), insured: rng() > 0.07 },
      type, tint: type === CAR.TAXI ? 9 : type === CAR.TRUCK ? pick([0, 2, 5]) : Math.floor(rng() * (PAINT.length - 1)), plate: plate(), driver: who,
      pace: who.wrong === 'speeding' ? between(1.36, 1.7) : who.drunk ? between(0.7, 0.95) : between(0.86, 1.1), drunk: who.drunk, jumps: who.wrong === 'ran a red light', known: null,
    };
  };
  // (no two of them by the same name: they are called by it)
  const force = new Set();
  const cop = () => {
    for (let k = 0; ; k++) {
      const p = person(), last = p.name.split(' ')[1];
      if (!force.has(last) || k > 40) return force.add(last), force.size > 12 && force.clear(), p;
    }
  };
  const officer = (k) => ({
    ...cop(), k, years: Math.floor(1 + rng() * rng() * 24), hp: 100,
    calm: between(0.3, 0.95), warm: between(0.15, 0.95), energy: between(0.55, 1), eager: between(0.3, 1), hurt: 0, // (hurt: what tonight has done to them)
    stats: { stops: 0, tickets: 0, warnings: 0, arrests: 0 },
  });
  return { pick, between, name, plate, person, driver, car, officer };
};

// what one would say of an officer, looking at them
export function moodOf(o) {
  if (o.hurt > 0.5) return 'Shaken';
  if (o.energy < 0.3) return 'Worn out';
  if (o.calm - o.hurt * 0.4 < 0.38) return 'On edge';
  if (o.warm < 0.32) return 'Short-tempered';
  if (o.warm > 0.72 && o.energy > 0.55) return 'Good mood';
  return 'Steady';
}
// ...and which way of talking that is (lines.js)
export const toneOf = (o) => ({ Shaken: 'edge', 'On edge': 'edge', 'Short-tempered': 'hard', 'Worn out': 'tired', 'Good mood': 'warm', Steady: 'plain' })[moodOf(o)];
// something has happened to them
export function feel(o, { calm = 0, warm = 0, energy = 0, hurt = 0 }) {
  const c = (v) => Math.max(0, Math.min(1, v));
  (o.calm = c(o.calm + calm)), (o.warm = c(o.warm + warm)), (o.energy = c(o.energy + energy)), (o.hurt = c(o.hurt + hurt));
}
